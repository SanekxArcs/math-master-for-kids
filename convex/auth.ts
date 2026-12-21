import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { safeEqual, sha256 } from "./sha256.js";

export const PARENT_SESSION_MS = 1000 * 60 * 60 * 12;

export const AVATARS = ["🦊", "🐼", "🦁", "🐸", "🦄", "🐙", "🐝", "🦖"];
/** Read straight back as the app's language, so nothing outside this list. */
export const LOCALES = ["pl", "en", "uk"];
export const NAME_MAX = 24;

/**
 * Every parent-facing function goes through here.
 *
 * Access control lives on the server, not in the router: hiding the /parent
 * route would stop nobody, least of all the child whose settings and score are
 * on the other side of it.
 */
export async function requireParent(
  ctx: QueryCtx | MutationCtx,
  token: string,
): Promise<Doc<"profiles">> {
  const session = await ctx.db
    .query("parentSessions")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", sha256(token)))
    .unique();

  if (!session) throw new ConvexError("Not signed in");
  if (session.expiresAt < Date.now()) throw new ConvexError("Session expired");

  const profile = await ctx.db.get(session.profileId);
  if (!profile) throw new ConvexError("Profile no longer exists");
  if (profile.blocked) throw new ConvexError("ACCOUNT_BLOCKED");
  return profile;
}

/**
 * Non-throwing device check.
 *
 * A device can legitimately hold credentials for a profile that no longer
 * exists — deleted from the dashboard, or a deployment wiped between sessions.
 * Throwing from a subscribed query in that case takes down the whole app, so
 * reads report the situation instead and let the client re-enrol.
 */
export async function checkDevice(
  ctx: QueryCtx | MutationCtx,
  profileId: Id<"profiles">,
  deviceToken: string,
): Promise<Doc<"profiles"> | null> {
  const access = await deviceAccess(ctx, profileId, deviceToken);
  return access.status === "ok" ? access.profile : null;
}

export type DeviceAccess =
  | { status: "ok"; profile: Doc<"profiles"> }
  | { status: "blocked" }
  | { status: "unlinked" };

/**
 * The same check, telling a blocked profile from a device that is not linked:
 * blocking can be undone, so the device must keep its credentials.
 */
export async function deviceAccess(
  ctx: QueryCtx | MutationCtx,
  profileId: Id<"profiles">,
  deviceToken: string,
): Promise<DeviceAccess> {
  const profile = await ctx.db.get(profileId);
  if (!profile) return { status: "unlinked" };
  const known: DeviceAccess = profile.blocked ? { status: "blocked" } : { status: "ok", profile };
  const tokenHash = sha256(deviceToken);
  if (safeEqual(profile.deviceTokenHash, tokenHash)) return known;

  // A device linked later with its child game code (or a legacy PIN link).
  const linked = await ctx.db
    .query("devices")
    .withIndex("by_profile_token", (q) => q.eq("profileId", profileId).eq("tokenHash", tokenHash))
    .unique();
  return linked ? known : { status: "unlinked" };
}

/** The kid's device proves itself with a secret issued when the profile was made. */
export async function requireDevice(
  ctx: QueryCtx | MutationCtx,
  profileId: Id<"profiles">,
  deviceToken: string,
): Promise<Doc<"profiles">> {
  if (!(await ctx.db.get(profileId))) throw new ConvexError("Unknown profile");
  const profile = await checkDevice(ctx, profileId, deviceToken);
  if (!profile) throw new ConvexError("Device is not linked to this profile");
  return profile;
}
