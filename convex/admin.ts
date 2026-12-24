import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { loginKey, sessionKey } from "./profiles";
import { localDay } from "./attempts";
import { sha256 } from "./sha256.js";

const DAY = 86_400_000;
/** How far back the activity numbers look, and how many answers they read at most. */
const WINDOW_DAYS = 30;
const SAMPLE = 6000;
/** Deletions per mutation, well inside Convex's per-transaction limits. */
const BATCH = 500;

/**
 * Every admin function goes through here. The page itself is public; this is
 * what makes it useless without the password.
 */
async function isAdmin(ctx: QueryCtx | MutationCtx, token: string): Promise<boolean> {
  const session = await ctx.db
    .query("adminSessions")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", sha256(token)))
    .unique();
  const credentials = await ctx.db.query("adminCredentials").first();
  return session !== null && session.expiresAt >= Date.now() && !session.setupOnly &&
    credentials !== null && session.credentialVersion === credentials.passwordHash;
}

async function requireAdmin(ctx: QueryCtx | MutationCtx, token: string): Promise<void> {
  if (!(await isAdmin(ctx, token))) throw new ConvexError("ADMIN_SIGNED_OUT");
}

export const openSession = internalMutation({
  args: { tokenHash: v.string(), expiresAt: v.number(), setupOnly: v.boolean(), credentialVersion: v.string() },
  handler: async (ctx, args) => {
    const credentials = await ctx.db.query("adminCredentials").first();
    if (args.setupOnly ? credentials !== null : credentials?.passwordHash !== args.credentialVersion) throw new ConvexError("ADMIN_WRONG");
    // Drop expired sessions as new ones open, so the table never grows.
    for (const stale of await ctx.db.query("adminSessions").collect()) {
      if (stale.expiresAt < Date.now()) await ctx.db.delete(stale._id);
    }
    await ctx.db.insert("adminSessions", { ...args, createdAt: Date.now() });
  },
});

export const logout = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await ctx.db
      .query("adminSessions")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", sha256(token)))
      .unique();
    if (session) await ctx.db.delete(session._id);
  },
});

/** Sign-in attempts allowed per window, and how long a lock lasts. */
const LOGIN_ATTEMPTS = 10;
const LOGIN_WINDOW_MS = 15 * 60_000;

/**
 * Counts an admin sign-in attempt and says whether it may go ahead. A
 * mutation, so concurrent attempts are serialised and every one is counted:
 * a burst of parallel guesses cannot slip past the limit together.
 */
export const beginLogin = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const guard = await ctx.db.query("adminGuard").first();
    if (!guard) {
      await ctx.db.insert("adminGuard", { attempts: 1, windowStart: now, lockedUntil: 0 });
      return { locked: false };
    }
    if (guard.lockedUntil > now) return { locked: true };
    const fresh = now - guard.windowStart > LOGIN_WINDOW_MS;
    const attempts = fresh ? 1 : guard.attempts + 1;
    const lock = attempts > LOGIN_ATTEMPTS;
    await ctx.db.patch(guard._id, {
      attempts: lock ? 0 : attempts,
      windowStart: fresh || lock ? now : guard.windowStart,
      lockedUntil: lock ? now + LOGIN_WINDOW_MS : 0,
    });
    return { locked: lock };
  },
});

/** A right password clears the count, so the owner is never locked out by their own typos. */
export const loginSucceeded = internalMutation({
  args: {},
  handler: async (ctx) => {
    const guard = await ctx.db.query("adminGuard").first();
    if (guard) await ctx.db.patch(guard._id, { attempts: 0, windowStart: Date.now(), lockedUntil: 0 });
  },
});

/**
 * Everything the admin page shows, in one read: headline numbers, a daily
 * activity series, the latest answers across everyone, and a row per user.
 *
 * Bounded like the parent dashboard: the last 30 days of answers, capped, so
 * the page keeps working however long the app has been running.
 */
export const overview = query({
  args: { token: v.string(), tzOffsetMinutes: v.optional(v.number()) },
  handler: async (ctx, { token, tzOffsetMinutes }) => {
    const dayKey = (at: number) => localDay(at, tzOffsetMinutes);
    // Null rather than a throw: a subscribed query that throws takes the page
    // down, where a session that ran out should just mean "sign in again".
    if (!(await isAdmin(ctx, token))) return null;
    const now = Date.now();
    const since = now - WINDOW_DAYS * DAY;

    // Well under Convex's per-query document limit in total (about 16k), so
    // a growing app degrades to a capped sample instead of failing outright.
    const profiles = await ctx.db.query("profiles").take(1000);
    const progress = await ctx.db.query("progress").take(1000);
    const devices = await ctx.db.query("devices").take(2000);
    const recent = await ctx.db
      .query("attempts")
      .withIndex("by_created", (q) => q.gte("createdAt", since))
      .order("desc")
      .take(SAMPLE);

    const progressBy = new Map(progress.map((row) => [row.profileId, row]));
    const devicesBy = new Map<Id<"profiles">, number>();
    for (const device of devices) devicesBy.set(device.profileId, (devicesBy.get(device.profileId) ?? 0) + 1);

    type Usage = { last: number; answers: number; correct: number; week: number };
    const usage = new Map<Id<"profiles">, Usage>();
    const byDay = new Map<string, { total: number; correct: number }>();
    const weekAgo = now - 7 * DAY;
    const activeToday = new Set<Id<"profiles">>();
    let answersWeek = 0;
    let correctWeek = 0;

    // One pass: every figure below is read off this loop, not a re-scan of the sample.
    for (const attempt of recent) {
      const entry = usage.get(attempt.profileId) ?? { last: 0, answers: 0, correct: 0, week: 0 };
      entry.last = Math.max(entry.last, attempt.createdAt);
      entry.answers++;
      if (attempt.isCorrect) entry.correct++;
      if (attempt.createdAt >= weekAgo) {
        entry.week++;
        answersWeek++;
        if (attempt.isCorrect) correctWeek++;
      }
      if (attempt.createdAt >= now - DAY) activeToday.add(attempt.profileId);
      usage.set(attempt.profileId, entry);

      const key = dayKey(attempt.createdAt);
      const bucket = byDay.get(key) ?? { total: 0, correct: 0 };
      bucket.total++;
      if (attempt.isCorrect) bucket.correct++;
      byDay.set(key, bucket);
    }

    // Dense, oldest first: a quiet day shows as a gap, not as nothing.
    const daily = Array.from({ length: 14 }, (_, i) => {
      const day = dayKey(now - (13 - i) * DAY);
      const bucket = byDay.get(day);
      return { day, total: bucket?.total ?? 0, correct: bucket?.correct ?? 0 };
    });

    const names = new Map(profiles.map((profile) => [profile._id, profile]));

    return {
      totals: {
        users: profiles.length,
        newThisWeek: profiles.filter((profile) => profile.createdAt >= weekAgo).length,
        activeToday: activeToday.size,
        activeWeek: [...usage.values()].filter((entry) => entry.week > 0).length,
        activeMonth: usage.size,
        answersWeek,
        accuracyWeek: answersWeek === 0 ? null : correctWeek / answersWeek,
        devices: profiles.length + devices.length,
        sampled: recent.length,
        capped: recent.length === SAMPLE,
      },
      daily,
      feed: recent.slice(0, 40).map((attempt) => ({
        id: attempt._id,
        profileId: attempt.profileId,
        name: names.get(attempt.profileId)?.name ?? "?",
        avatarEmoji: names.get(attempt.profileId)?.avatarEmoji ?? "❔",
        prompt: attempt.prompt,
        answer: attempt.answer,
        given: attempt.given,
        isCorrect: attempt.isCorrect,
        createdAt: attempt.createdAt,
      })),
      users: profiles
        .map((profile) => {
          const used = usage.get(profile._id);
          const saved = progressBy.get(profile._id);
          return {
            id: profile._id,
            name: profile.name,
            blocked: profile.blocked ?? false,
            avatarEmoji: profile.avatarEmoji,
            pairCode: profile.pairCode,
            locale: profile.locale,
            createdAt: profile.createdAt,
            lastActiveAt: used?.last ?? null,
            answersMonth: used?.answers ?? 0,
            answersWeek: used?.week ?? 0,
            accuracy: used && used.answers > 0 ? used.correct / used.answers : null,
            level: saved?.level ?? 1,
            coins: saved?.coins ?? null,
            pets: saved?.pets.length ?? 0,
            devices: 1 + (devicesBy.get(profile._id) ?? 0),
          };
        })
        .sort((a, b) => (b.lastActiveAt ?? b.createdAt / 1e6) - (a.lastActiveAt ?? a.createdAt / 1e6)),
    };
  },
});

/** Deletes up to BATCH of a profile's answers, fact stats and daily totals; says whether any are left. */
export async function purgeHistory(ctx: MutationCtx, profileId: Id<"profiles">): Promise<boolean> {
  const attempts = await ctx.db
    .query("attempts")
    .withIndex("by_profile_created", (q) => q.eq("profileId", profileId))
    .take(BATCH);
  for (const row of attempts) await ctx.db.delete(row._id);
  const facts = await ctx.db
    .query("factStats")
    .withIndex("by_profile_fact", (q) => q.eq("profileId", profileId))
    .take(BATCH);
  for (const row of facts) await ctx.db.delete(row._id);
  const days = await ctx.db
    .query("dailyStats")
    .withIndex("by_profile_day", (q) => q.eq("profileId", profileId))
    .take(BATCH);
  for (const row of days) await ctx.db.delete(row._id);
  return attempts.length === BATCH || facts.length === BATCH || days.length === BATCH;
}

/**
 * Deletes the profile row and everything small hanging off it — sessions,
 * progress, settings, linked devices — but not the answer history, which can
 * be long and is cleared separately. Shared with `testing:purgeProfile`, so
 * both ways of removing a user remove the same things.
 */
export async function deleteProfileRows(ctx: MutationCtx, profileId: Id<"profiles">): Promise<void> {
  for (const table of ["parentSessions", "progress", "settings"] as const) {
    const rows = await ctx.db
      .query(table)
      .withIndex("by_profile", (q) => q.eq("profileId", profileId))
      .collect();
    for (const row of rows) await ctx.db.delete(row._id);
  }
  const linked = await ctx.db
    .query("devices")
    .withIndex("by_profile_token", (q) => q.eq("profileId", profileId))
    .collect();
  for (const row of linked) await ctx.db.delete(row._id);
  for (const key of [loginKey(profileId), sessionKey(profileId)]) {
    const guard = await ctx.db.query("loginGuards").withIndex("by_key", (q) => q.eq("key", key)).unique();
    if (guard) await ctx.db.delete(guard._id);
  }
  await ctx.db.delete(profileId);
}

/** The leftover history of a deleted profile, cleared in the background a batch at a time. */
export const purgeRemaining = internalMutation({
  args: { profileId: v.id("profiles") },
  handler: async (ctx, { profileId }) => {
    if (await purgeHistory(ctx, profileId)) {
      await ctx.scheduler.runAfter(0, internal.admin.purgeRemaining, { profileId });
    }
  },
});

/**
 * Deletes a user and everything attached to them.
 *
 * The name must be typed back exactly — the same guard as the command-line
 * purge, which exists because deleting by id alone once took the wrong child.
 * The profile goes at once, so it vanishes from every list and its devices
 * are signed out; a long history is then cleared in batches behind it.
 */
export const deleteProfile = mutation({
  args: { token: v.string(), profileId: v.id("profiles"), confirmName: v.string() },
  handler: async (ctx, { token, profileId, confirmName }) => {
    await requireAdmin(ctx, token);
    const profile = await ctx.db.get(profileId);
    if (!profile) return { deleted: false as const };
    if (profile.name.trim() !== confirmName.trim()) throw new ConvexError("NAME_MISMATCH");

    await deleteProfileRows(ctx, profileId);
    if (await purgeHistory(ctx, profileId)) {
      await ctx.scheduler.runAfter(0, internal.admin.purgeRemaining, { profileId });
    }
    return { deleted: true as const, name: profile.name };
  },
});

export const credentials = internalQuery({
  args: {}, handler: async ctx => ctx.db.query("adminCredentials").first(),
});

export const passwordForSession = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await ctx.db.query("adminSessions").withIndex("by_tokenHash", q => q.eq("tokenHash", sha256(token))).unique();
    const credentials = await ctx.db.query("adminCredentials").first();
    if (!session || session.expiresAt < Date.now() || (session.setupOnly ? credentials !== null : (!credentials || session.credentialVersion !== credentials.passwordHash))) throw new ConvexError("ADMIN_SIGNED_OUT");
    return { credentials, setupOnly: session.setupOnly === true };
  },
});

export const setPassword = internalMutation({
  args: { token: v.string(), passwordHash: v.string(), passwordSalt: v.string(), nextTokenHash: v.string(), expiresAt: v.number() },
  handler: async (ctx, args) => {
    const session = await ctx.db.query("adminSessions").withIndex("by_tokenHash", q => q.eq("tokenHash", sha256(args.token))).unique();
    const credentials = await ctx.db.query("adminCredentials").first();
    if (!session || session.expiresAt < Date.now() || (session.setupOnly ? credentials !== null : (!credentials || session.credentialVersion !== credentials.passwordHash))) throw new ConvexError("ADMIN_SIGNED_OUT");
    const fields = { passwordHash: args.passwordHash, passwordSalt: args.passwordSalt, updatedAt: Date.now() };
    if (credentials) await ctx.db.patch(credentials._id, fields);
    else await ctx.db.insert("adminCredentials", fields);
    for (const old of await ctx.db.query("adminSessions").collect()) await ctx.db.delete(old._id);
    await ctx.db.insert("adminSessions", { tokenHash: args.nextTokenHash, expiresAt: args.expiresAt, createdAt: Date.now(), setupOnly: false, credentialVersion: args.passwordHash });
  },
});

/**
 * A new PIN for a parent who forgot theirs. Signs out every dashboard of that
 * child and lifts any lock their wrong guesses caused. Game devices stay
 * linked, as with a PIN change made by the parent.
 */
export const setParentPin = internalMutation({
  args: { token: v.string(), profileId: v.id("profiles"), pinHash: v.string(), pinSalt: v.string() },
  handler: async (ctx, { token, profileId, pinHash, pinSalt }) => {
    await requireAdmin(ctx, token);
    if (!(await ctx.db.get(profileId))) throw new ConvexError("Unknown profile");
    await ctx.db.patch(profileId, { pinHash, pinSalt });
    const sessions = await ctx.db
      .query("parentSessions")
      .withIndex("by_profile", (q) => q.eq("profileId", profileId))
      .collect();
    for (const session of sessions) await ctx.db.delete(session._id);
    for (const key of [loginKey(profileId), sessionKey(profileId)]) {
      const guard = await ctx.db.query("loginGuards").withIndex("by_key", (q) => q.eq("key", key)).unique();
      if (guard) await ctx.db.delete(guard._id);
    }
  },
});

export const setBlocked = mutation({
  args: { token: v.string(), profileId: v.id("profiles"), blocked: v.boolean() },
  handler: async (ctx, { token, profileId, blocked }) => {
    await requireAdmin(ctx, token);
    const profile = await ctx.db.get(profileId);
    if (!profile) throw new ConvexError("Unknown profile");
    await ctx.db.patch(profileId, { blocked });
  },
});
