import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, type MutationCtx } from "./_generated/server";
import { checkDevice } from "./auth";
import { sha256 } from "./sha256.js";

const DEFAULTS = {
  ops: ["add", "mul"] as ("add" | "sub" | "mul" | "div")[],
  limit1: 9,
  limit2: 9,
  includeZeroOne: false,
  difficulty: "medium" as const,
  timerEnabled: false,
  timerSec: 10,
  goalEnabled: true,
  goalTarget: 200,
  halfHalfEnabled: true,
  halfHalfCooldownSec: 30,
  visualHintEnabled: true,
  soundEnabled: true,
  adaptive: true,
};

export const findByPairCode = internalQuery({
  args: { pairCode: v.string() },
  handler: async (ctx, { pairCode }) =>
    ctx.db
      .query("profiles")
      .withIndex("by_pairCode", (q) => q.eq("pairCode", pairCode))
      .unique(),
});

/** Wrong PINs allowed in a window before the first lock, and how long locks last. */
const PIN_ATTEMPTS = 5;
const PIN_WINDOW_MS = 15 * 60_000;
const PIN_LOCK_MINUTES = [5, 15, 30, 60];
/** A day without a lock and the next one is short again. */
const PIN_FORGET_MS = 86_400_000;

/**
 * Counts a PIN attempt and returns how many minutes to wait, or 0 to go ahead.
 *
 * Counted before the PIN is checked, in a mutation, so a burst of parallel
 * guesses cannot slip past together. Attempts made during a lock do not extend
 * it, and no lock is longer than an hour: a guesser cannot shut a parent out
 * for good.
 */
async function countPinAttempt(ctx: MutationCtx, key: string): Promise<number> {
  const now = Date.now();
  // Codes that belong to nobody are counted too, so sweep up a few old rows.
  const stale = await ctx.db
    .query("loginGuards")
    .withIndex("by_window", (q) => q.lt("windowStart", now - 2 * PIN_FORGET_MS))
    .take(5);
  for (const row of stale) if (row.key !== key) await ctx.db.delete(row._id);

  const guard = await ctx.db
    .query("loginGuards")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
  if (!guard) {
    await ctx.db.insert("loginGuards", { key, attempts: 1, windowStart: now, lockedUntil: 0, locks: 0 });
    return 0;
  }
  if (guard.lockedUntil > now) return Math.ceil((guard.lockedUntil - now) / 60_000);

  const fresh = now - guard.windowStart > PIN_WINDOW_MS;
  const attempts = fresh ? 1 : guard.attempts + 1;
  const quiet = now - Math.max(guard.windowStart, guard.lockedUntil) > PIN_FORGET_MS;
  const locks = quiet ? 0 : guard.locks;
  if (attempts <= PIN_ATTEMPTS) {
    await ctx.db.patch(guard._id, { attempts, locks, windowStart: fresh ? now : guard.windowStart });
    return 0;
  }
  const minutes = PIN_LOCK_MINUTES[Math.min(locks, PIN_LOCK_MINUTES.length - 1)] ?? 60;
  await ctx.db.patch(guard._id, {
    attempts: 0,
    windowStart: now,
    lockedUntil: now + minutes * 60_000,
    locks: locks + 1,
  });
  return minutes;
}

/** Guard keys. A signed-in parent has a count of their own, which strangers cannot use up. */
export const loginKey = (profileId: string) => `login:${profileId}`;
export const sessionKey = (profileId: string) => `session:${profileId}`;

/** An unknown code is counted and locked like a real one, so a lock gives nothing away. */
export const beginParentLogin = internalMutation({
  args: { pairCode: v.string() },
  handler: async (ctx, { pairCode }) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_pairCode", (q) => q.eq("pairCode", pairCode))
      .unique();
    const key = profile ? loginKey(profile._id) : `code:${pairCode}`;
    return { waitMinutes: await countPinAttempt(ctx, key), key, profile };
  },
});

export const countAttempt = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => countPinAttempt(ctx, key),
});

/** The right PIN clears the count, so a parent's own typos never add up. */
export const pinAccepted = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const guard = await ctx.db
      .query("loginGuards")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (guard) await ctx.db.delete(guard._id);
  },
});

export const insert = internalMutation({
  args: {
    name: v.string(),
    avatarEmoji: v.string(),
    pairCode: v.string(),
    pinHash: v.string(),
    pinSalt: v.string(),
    deviceTokenHash: v.string(),
    locale: v.string(),
  },
  handler: async (ctx, args) => {
    const clash = await ctx.db
      .query("profiles")
      .withIndex("by_pairCode", (q) => q.eq("pairCode", args.pairCode))
      .unique();
    if (clash) throw new ConvexError("PAIR_CODE_TAKEN");

    const profileId = await ctx.db.insert("profiles", {
      ...args,
      createdAt: Date.now(),
    });

    await ctx.db.insert("settings", {
      profileId,
      ...DEFAULTS,
      updatedAt: Date.now(),
      updatedBy: "device",
    });

    return { profileId, pairCode: args.pairCode };
  },
});

export const addDevice = internalMutation({
  args: { profileId: v.id("profiles"), tokenHash: v.string() },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId);
    if (!profile || profile.blocked) throw new ConvexError("ACCOUNT_BLOCKED");
    await ctx.db.insert("devices", { ...args, createdAt: Date.now() });
  },
});

/**
 * A device signing itself out: its token stops working here and now, rather
 * than lingering valid on a tablet that has been handed on.
 *
 * A linked device's token is simply deleted. The device that made the profile
 * holds the profile's own token, which cannot be deleted — so it is replaced
 * with one nobody holds. Every other linked device keeps working either way.
 */
export const signOutDevice = mutation({
  args: { profileId: v.id("profiles"), deviceToken: v.string() },
  handler: async (ctx, { profileId, deviceToken }) => {
    const profile = await checkDevice(ctx, profileId, deviceToken);
    if (!profile) return;
    const tokenHash = sha256(deviceToken);
    if (profile.deviceTokenHash === tokenHash) {
      await ctx.db.patch(profileId, { deviceTokenHash: `revoked:${crypto.randomUUID()}` });
      return;
    }
    const linked = await ctx.db
      .query("devices")
      .withIndex("by_profile_token", (q) => q.eq("profileId", profileId).eq("tokenHash", tokenHash))
      .unique();
    if (linked) await ctx.db.delete(linked._id);
  },
});
