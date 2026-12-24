"use node";

import { pbkdf2Sync, randomBytes, randomInt } from "node:crypto";
import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { AVATARS, LOCALES, NAME_MAX } from "./auth";
import { sha256 } from "./sha256.js";
import type { ActionCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

/**
 * Everything that needs the Node runtime, in one file.
 *
 * Convex runs `"use node"` modules separately from the V8 runtime that queries
 * and mutations use, and such a module may only export actions — so the key
 * derivation helpers live here beside the two actions that need them rather
 * than in a shared module the V8 bundle would try to pull in.
 */

const ITERATIONS = 210_000;
const KEY_LENGTH = 32;
const PARENT_SESSION_MS = 1000 * 60 * 60 * 12;

/** No O/0, I/1 or S/5 — this code gets read aloud and written on a fridge. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRTUVWXYZ2346789";

function generatePairCode(): string {
  return Array.from(
    randomBytes(6),
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length],
  ).join("");
}

function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashPin(pin: string, salt: string): string {
  return pbkdf2Sync(pin, salt, ITERATIONS, KEY_LENGTH, "sha256").toString("base64");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** New PINs. Profiles made with four digits keep working until they change it. */
const NEW_PIN = /^\d{6,8}$/;
const ANY_PIN = /^\d{4,8}$/;

function pinMatches(profile: { pinHash: string; pinSalt: string }, pin: string): boolean {
  return ANY_PIN.test(pin) && safeEqual(profile.pinHash, hashPin(pin, profile.pinSalt));
}

/** For a parent already signed in: checks the PIN again, counting the attempt first. */
async function confirmPin(ctx: ActionCtx, token: string, pin: string) {
  const current = await ctx.runQuery(internal.parent.pinForSession, { token });
  const key = `session:${current.profileId}`;
  const wait: number = await ctx.runMutation(internal.profiles.countAttempt, { key });
  if (wait > 0) throw new ConvexError(`TOO_MANY_TRIES:${wait}`);
  if (!pinMatches(current, pin)) throw new ConvexError("The current PIN is not right");
  await ctx.runMutation(internal.profiles.pinAccepted, { key });
  return current;
}

/**
 * Creates a kid profile and returns the two credentials the app then holds: the
 * pairing code a parent types on another machine, and the device token this
 * tablet keeps so it can post attempts. The PIN never leaves this call.
 */
export const createProfile = action({
  args: {
    name: v.string(),
    avatarEmoji: v.optional(v.string()),
    pin: v.string(),
    locale: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ profileId: Id<"profiles">; pairCode: string; deviceToken: string }> => {
    if (!NEW_PIN.test(args.pin)) throw new ConvexError("PIN must be 6 to 8 digits");
    const name = args.name.trim().slice(0, NAME_MAX);
    if (name.length === 0) throw new ConvexError("Name is required");
    const avatarEmoji = args.avatarEmoji ?? "🦊";
    if (!AVATARS.includes(avatarEmoji)) throw new ConvexError("Unknown buddy");
    const locale = args.locale ?? "pl";
    if (!LOCALES.includes(locale)) throw new ConvexError("Unsupported language");

    const pinSalt = randomBytes(16).toString("base64");
    const pinHash = hashPin(args.pin, pinSalt);
    const deviceToken = generateToken();

    // Retry the astronomically unlikely code collision rather than handing the
    // user an error they can do nothing about.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const { profileId, pairCode } = await ctx.runMutation(internal.profiles.insert, {
          name,
          avatarEmoji,
          pairCode: generatePairCode(),
          pinHash,
          pinSalt,
          deviceTokenHash: sha256(deviceToken),
          locale,
        });
        return { profileId, pairCode, deviceToken };
      } catch (error) {
        if (!String((error as ConvexError<string>)?.data ?? error).includes("PAIR_CODE_TAKEN")) {
          throw error;
        }
      }
    }
    throw new ConvexError("Could not allocate a pairing code, please try again");
  },
});

/**
 * Pairing code plus PIN, exchanged for a session token.
 *
 * The code alone is deliberately not enough: it gets written on a fridge and
 * read out over calls, and it unlocks both the child's history and the settings
 * that govern their game.
 */
export const parentLogin = action({
  args: { pairCode: v.string(), pin: v.string() },
  handler: async (
    ctx,
    { pairCode, pin },
  ): Promise<{
    token: string;
    profileId: Id<"profiles">;
    name: string;
    expiresAt: number;
  }> => {
    const code = pairCode.trim().toUpperCase();
    // Neither could ever match, so there is nothing to count or to work out.
    if (code.length !== 6 || !ANY_PIN.test(pin)) {
      throw new ConvexError("That pairing code and PIN do not match");
    }
    const { waitMinutes, key, profile } = await ctx.runMutation(internal.profiles.beginParentLogin, {
      pairCode: code,
    });
    if (waitMinutes > 0) throw new ConvexError(`TOO_MANY_TRIES:${waitMinutes}`);

    // Identical rejection either way, and the same work done, so probing codes
    // cannot be told apart from probing PINs.
    if (!pinMatches(profile ?? { pinHash: "", pinSalt: "nobody" }, pin) || !profile) {
      throw new ConvexError("That pairing code and PIN do not match");
    }
    await ctx.runMutation(internal.profiles.pinAccepted, { key });

    if (profile.blocked) throw new ConvexError("ACCOUNT_BLOCKED");
    const token = generateToken();
    const expiresAt = Date.now() + PARENT_SESSION_MS;
    await ctx.runMutation(internal.parent.openSession, {
      profileId: profile._id,
      tokenHash: sha256(token),
      expiresAt,
    });

    return { token, profileId: profile._id, name: profile.name, expiresAt };
  },
});

/** Admin sessions last a working day, like the parents'. */
const ADMIN_SESSION_MS = 1000 * 60 * 60 * 12;
/** Anything shorter is too easy to guess for the key to every child's data. */
const ADMIN_PASSWORD_MIN = 12;

/**
 * The owner's way in. The password lives only in the Convex environment
 * (`npx convex env set ADMIN_PASSWORD …`), never in the app bundle, so the
 * page can be public without the power behind it being.
 */
export const adminLogin = action({
  args: { password: v.string() },
  handler: async (ctx, { password }): Promise<{ token: string; expiresAt: number; mustChangePassword: boolean }> => {
    const gate = await ctx.runMutation(internal.admin.beginLogin, {});
    if (gate.locked) throw new ConvexError("ADMIN_LOCKED");
    await new Promise(resolve => setTimeout(resolve, 600));
    const credentials = await ctx.runQuery(internal.admin.credentials, {});
    const bootstrap = process.env.ADMIN_PASSWORD ?? "";
    if (!credentials && bootstrap.length < ADMIN_PASSWORD_MIN) throw new ConvexError("ADMIN_NOT_SET_UP");
    const valid = credentials
      ? safeEqual(hashPin(password, credentials.passwordSalt), credentials.passwordHash)
      : safeEqual(sha256(password), sha256(bootstrap));
    if (!valid) throw new ConvexError("ADMIN_WRONG");
    await ctx.runMutation(internal.admin.loginSucceeded, {});
    const token = generateToken();
    const expiresAt = Date.now() + ADMIN_SESSION_MS;
    await ctx.runMutation(internal.admin.openSession, { tokenHash: sha256(token), expiresAt,
      setupOnly: !credentials, credentialVersion: credentials?.passwordHash ?? "bootstrap" });
    return { token, expiresAt, mustChangePassword: !credentials };
  },
});

export const changeAdminPassword = action({
  args: { token: v.string(), currentPassword: v.string(), newPassword: v.string() },
  handler: async (ctx, { token, currentPassword, newPassword }): Promise<{ token: string; expiresAt: number; mustChangePassword: boolean }> => {
    if (newPassword.length < ADMIN_PASSWORD_MIN || newPassword.length > 200) throw new ConvexError("ADMIN_PASSWORD_LENGTH");
    const current = await ctx.runQuery(internal.admin.passwordForSession, { token });
    if (current.credentials && !safeEqual(hashPin(currentPassword, current.credentials.passwordSalt), current.credentials.passwordHash)) throw new ConvexError("ADMIN_WRONG");
    if (newPassword === (process.env.ADMIN_PASSWORD ?? "") ||
        (current.credentials && safeEqual(hashPin(newPassword, current.credentials.passwordSalt), current.credentials.passwordHash))) throw new ConvexError("ADMIN_PASSWORD_SAME");
    const passwordSalt = randomBytes(16).toString("base64");
    const nextToken = generateToken();
    const expiresAt = Date.now() + ADMIN_SESSION_MS;
    await ctx.runMutation(internal.admin.setPassword, { token, passwordSalt, passwordHash: hashPin(newPassword, passwordSalt), nextTokenHash: sha256(nextToken), expiresAt });
    return { token: nextToken, expiresAt, mustChangePassword: false };
  },
});

/**
 * The owner resetting a forgotten parent PIN. The PIN is random and returned
 * only here: just its hash is stored, so it cannot be looked up again.
 */
export const resetParentPin = action({
  args: { token: v.string(), profileId: v.id("profiles") },
  handler: async (ctx, { token, profileId }): Promise<{ pin: string }> => {
    const pin = String(randomInt(1_000_000)).padStart(6, "0");
    const pinSalt = randomBytes(16).toString("base64");
    await ctx.runMutation(internal.admin.setParentPin, { token, profileId, pinHash: hashPin(pin, pinSalt), pinSalt });
    return { pin };
  },
});

/**
 * A new PIN, from inside the dashboard. The current PIN is asked for again
 * even though the parent is signed in: a dashboard left open on a shared
 * laptop should not be enough to lock the parent out of their own child's
 * profile.
 */
export const changePin = action({
  args: { token: v.string(), currentPin: v.string(), newPin: v.string() },
  handler: async (ctx, { token, currentPin, newPin }): Promise<void> => {
    if (!NEW_PIN.test(newPin)) throw new ConvexError("PIN must be 6 to 8 digits");
    const current = await confirmPin(ctx, token, currentPin);
    const pinSalt = randomBytes(16).toString("base64");
    await ctx.runMutation(internal.parent.setPin, {
      profileId: current.profileId,
      pinHash: hashPin(newPin, pinSalt),
      pinSalt,
      keepToken: token,
    });
  },
});

/**
 * A new pairing code, for when the old one has got around. It stops the old
 * code from linking anything new; devices already linked hold their own tokens
 * and keep working.
 */
export const newPairCode = action({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<{ pairCode: string }> => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const pairCode = generatePairCode();
      const taken: boolean = await ctx.runMutation(internal.parent.setPairCode, { token, pairCode });
      if (!taken) return { pairCode };
    }
    throw new ConvexError("Could not allocate a pairing code, please try again");
  },
});

/** The parent deleting their child's profile and all its data. PIN and typed name, both. */
export const deleteChild = action({
  args: { token: v.string(), pin: v.string(), confirmName: v.string() },
  handler: async (ctx, { token, pin, confirmName }): Promise<void> => {
    await confirmPin(ctx, token, pin);
    await ctx.runMutation(internal.parent.deleteOwnProfile, { token, confirmName });
  },
});

/** The shared game code grants child/device access, never a parent session. */
export const linkChildDevice = action({
  args: { pairCode: v.string() },
  handler: async (ctx, { pairCode }): Promise<{
    profileId: Id<"profiles">; pairCode: string; deviceToken: string; name: string;
  }> => {
    const code = pairCode.trim().toUpperCase();
    if (!/^[ABCDEFGHJKLMNPQRTUVWXYZ2346789]{6}$/.test(code)) {
      throw new ConvexError("That game code was not found");
    }
    const profile = await ctx.runQuery(internal.profiles.findByPairCode, { pairCode: code });
    if (!profile) throw new ConvexError("That game code was not found");
    if (profile.blocked) throw new ConvexError("ACCOUNT_BLOCKED");
    const deviceToken = generateToken();
    await ctx.runMutation(internal.profiles.addDevice, {
      profileId: profile._id, tokenHash: sha256(deviceToken),
    });
    return { profileId: profile._id, pairCode: profile.pairCode, deviceToken, name: profile.name };
  },
});
