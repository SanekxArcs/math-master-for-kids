import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { deviceAccess } from "./auth";
import { progressFields } from "./schema";

/** Splits a stored row into the save itself and what the server keeps about it. */
function unpack(row: Doc<"progress">) {
  const { _id, _creationTime, profileId, updatedAt, revision, saveId, parentBase, holidays, ...progress } = row;
  return { progress, revision: revision ?? 0, saveId, parentBase, holidays };
}

/**
 * The backed-up progress, for the device to restore from.
 *
 * Subscribed for the whole visit, so a save written by the caller itself
 * (`self`, the prefix of its save ids) comes back as a bare revision rather
 * than the entire save it has just sent.
 */
export const forDevice = query({
  args: { profileId: v.id("profiles"), deviceToken: v.string(), self: v.optional(v.string()) },
  handler: async (ctx, { profileId, deviceToken, self }) => {
    const access = await deviceAccess(ctx, profileId, deviceToken);
    if (access.status !== "ok") return { status: access.status };
    const row = await ctx.db
      .query("progress")
      .withIndex("by_profile", (q) => q.eq("profileId", profileId))
      .unique();
    if (!row) return { status: "ok" as const, progress: null, revision: null };
    const { progress, revision, saveId, parentBase, holidays } = unpack(row);
    if (self && saveId?.startsWith(`${self}:`) && parentBase === undefined) {
      return { status: "ok" as const, progress: null, revision, saveId, unchanged: true as const };
    }
    return { status: "ok" as const, progress, revision, saveId, parentBase, holidays };
  },
});

/**
 * Backs up the device's progress.
 *
 * Modern clients supply the server revision they read. Competing saves return
 * a conflict; device clocks cannot overwrite a different revision. The level
 * remains part of the complete snapshot, including an intentional reset to 1.
 * Legacy clients can update legacy rows only, until the first modern save.
 *
 * A conflict also returns the stored `saveId`: a device whose reply was lost
 * recognises its own save there and carries on from that revision.
 */
export const save = mutation({
  args: {
    profileId: v.id("profiles"),
    deviceToken: v.string(),
    progress: v.object(progressFields),
    baseRevision: v.optional(v.union(v.number(), v.null())),
    saveId: v.optional(v.string()),
  },
  handler: async (ctx, { profileId, deviceToken, progress, baseRevision, saveId }) => {
    const access = await deviceAccess(ctx, profileId, deviceToken);
    if (access.status !== "ok") return { status: access.status };
    if (saveId !== undefined && saveId.length > 100) throw new ConvexError("BAD_SAVE_ID");

    const incoming = {
      ...progress,
      coins: Math.max(0, Math.floor(progress.coins)),
      level: Math.max(1, Math.floor(progress.level)),
    };

    const existing = await ctx.db
      .query("progress")
      .withIndex("by_profile", (q) => q.eq("profileId", profileId))
      .unique();

    const revision = existing ? existing.revision ?? 0 : null;
    if (baseRevision !== undefined && baseRevision !== revision) {
      if (!existing) return { status: "conflict" as const, progress: null, revision: null };
      // The same save sent again: it is already here.
      if (saveId !== undefined && existing.saveId === saveId && existing.parentBase === undefined) {
        return { status: "ok" as const, applied: true, revision: revision ?? 0 };
      }
      return { status: "conflict" as const, ...unpack(existing) };
    }
    // An old app cannot erase the new portable state after a modern save.
    if (baseRevision === undefined && existing?.revision !== undefined) {
      return { status: "upgrade_required" as const };
    }
    const nextRevision = (revision ?? 0) + 1;

    if (!existing) {
      await ctx.db.insert("progress", { profileId, ...incoming, updatedAt: Date.now(),
        ...(baseRevision === undefined ? {} : { revision: nextRevision, ...(saveId ? { saveId } : {}) }) });
      return { status: "ok" as const, applied: true, revision: baseRevision === undefined ? 0 : nextRevision };
    }

    if (baseRevision === undefined && incoming.savedAt <= existing.savedAt) {
      return { status: "ok" as const, applied: false };
    }

    await ctx.db.patch(existing._id, { ...incoming, updatedAt: Date.now(),
      // An undefined `saveId` clears the last one: this save is not that device's.
      ...(baseRevision === undefined ? {} : { revision: nextRevision, saveId, parentBase: undefined, holidays: undefined }) });
    return { status: "ok" as const, applied: true, revision: baseRevision === undefined ? 0 : nextRevision };
  },
});
