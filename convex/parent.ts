import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { deleteProfileRows, purgeHistory } from "./admin";
import { addToDay, emptyDay, localDay } from "./attempts";
import { LOCALES, requireParent } from "./auth";
import { AVATARS, CHILD_NAME_MAX } from "../src/engine/account.ts";
import { NEW_STABLE, setVacation } from "../src/engine/pet";
import { settingsPatchFields } from "./schema";
import { sha256 } from "./sha256.js";

export const openSession = internalMutation({
  args: { profileId: v.id("profiles"), tokenHash: v.string(), expiresAt: v.number() },
  handler: async (ctx, args) => {
    const profile = await ctx.db.get(args.profileId);
    if (!profile || profile.blocked) throw new ConvexError("ACCOUNT_BLOCKED");
    // Opportunistically drop this profile's expired sessions so the table does
    // not grow without bound.
    const stale = await ctx.db
      .query("parentSessions")
      .withIndex("by_profile", (q) => q.eq("profileId", args.profileId))
      .collect();
    for (const session of stale) {
      if (session.expiresAt < Date.now()) await ctx.db.delete(session._id);
    }

    await ctx.db.insert("parentSessions", { ...args, createdAt: Date.now() });
  },
});

export const logout = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const session = await ctx.db
      .query("parentSessions")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", sha256(token)))
      .unique();
    if (session) await ctx.db.delete(session._id);
  },
});

const DAY = 86_400_000;
/** What the dashboard's figures cover, and what it says they cover. */
const RANGE_DAYS = 14;
/** Raw answers read for a profile whose daily totals are not built yet. */
const SAMPLE = 500;

type DayTotals = ReturnType<typeof emptyDay>;

const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - DAY).toISOString().slice(0, 10);

/**
 * Days of practice, newest first: the range on show, and further back only for
 * as long as the run of days practised goes on.
 *
 * Read from the daily totals once they are complete. Before that — no answer
 * has arrived since totals were introduced — the same totals are worked out
 * from the latest raw answers; `capped` then says the range was cut short.
 */
async function practiceDays(
  ctx: QueryCtx,
  profile: Doc<"profiles">,
  settings: Doc<"settings"> | null,
  tzOffsetMinutes: number | undefined,
  now: number,
) {
  const today = localDay(now, tzOffsetMinutes);
  const yesterday = dayBefore(today);
  const oldest = localDay(now - (RANGE_DAYS - 1) * DAY, tzOffsetMinutes);
  const days = new Map<string, DayTotals>();
  let streakDays = 0;
  // A run counts back from today, or from yesterday, so it is not shown as
  // broken before today has had a chance.
  let expected: string | null = null;
  let broken = false;
  /** Returns false once nothing further back is of interest. */
  const take = (day: string, totals: DayTotals): boolean => {
    if (day >= oldest) days.set(day, totals);
    if (!broken && day <= today) {
      if (expected === null ? day === today || day === yesterday : day === expected) {
        streakDays++;
        expected = dayBefore(day);
      } else broken = true;
    }
    return !broken || day > oldest;
  };

  if (profile.statsReady) {
    let read = 0;
    const rows = ctx.db
      .query("dailyStats")
      .withIndex("by_profile_day", (q) => q.eq("profileId", profile._id))
      .order("desc");
    for await (const row of rows) if (!take(row.day, row) || ++read >= 366) break;
    return { days, streakDays, today, capped: false };
  }

  const recent = await ctx.db
    .query("attempts")
    .withIndex("by_profile_created", (q) => q.eq("profileId", profile._id))
    .order("desc")
    .take(SAMPLE);
  const built = new Map<string, DayTotals>();
  for (const attempt of recent) {
    const day = localDay(attempt.createdAt, tzOffsetMinutes);
    let totals = built.get(day);
    if (!totals) built.set(day, (totals = emptyDay()));
    addToDay(totals, attempt, settings);
  }
  for (const [day, totals] of built) take(day, totals);
  const last = recent.at(-1);
  return {
    days, streakDays, today,
    capped: recent.length === SAMPLE && last !== undefined && localDay(last.createdAt, tzOffsetMinutes) >= oldest,
  };
}

/** This week's answers at the difficulty now set, and only since it was set. */
function tunedTotals(week: DayTotals[], settings: Doc<"settings"> | null) {
  const byOperation: Record<string, { correct: number; total: number }> = {};
  let total = 0;
  let correct = 0;
  let ms = 0;
  const changedAt = settings?.difficultyChangedAt;
  for (const day of week) {
    const groups = changedAt === undefined
      ? Object.entries(day.groups).filter(([key]) => key.endsWith(`:${settings?.difficulty}`))
      : day.since?.at === changedAt ? Object.entries(day.since.groups) : [];
    for (const [key, group] of groups) {
      const op = (byOperation[key.split(":")[0] as string] ??= { correct: 0, total: 0 });
      op.total += group.total;
      op.correct += group.correct;
      total += group.total;
      correct += group.correct;
      ms += group.ms;
    }
  }
  return { total, correct, averageMs: total === 0 ? 0 : Math.round(ms / total), byOperation };
}

export const overview = query({
  // The viewer's time zone, so "today" and the day buckets are their days:
  // counted in UTC, a sum solved just after midnight in Warsaw or Kyiv landed
  // on the day before.
  args: { token: v.string(), tzOffsetMinutes: v.optional(v.number()) },
  handler: async (ctx, { token, tzOffsetMinutes }) => {
    const profile = await requireParent(ctx, token);

    const settings = await ctx.db
      .query("settings")
      .withIndex("by_profile", (q) => q.eq("profileId", profile._id))
      .unique();

    const progress = await ctx.db
      .query("progress")
      .withIndex("by_profile", (q) => q.eq("profileId", profile._id))
      .unique();

    const now = Date.now();
    const { days, streakDays, today, capped } = await practiceDays(ctx, profile, settings, tzOffsetMinutes, now);
    const last = await ctx.db
      .query("attempts")
      .withIndex("by_profile_created", (q) => q.eq("profileId", profile._id))
      .order("desc")
      .first();

    // A dense window, oldest first: days with no practice must appear as gaps,
    // because "they did nothing on Tuesday" is exactly what the parent is
    // looking for.
    const window: { day: string; totals: DayTotals }[] = [];
    for (let day = today; window.length < RANGE_DAYS; day = dayBefore(day)) {
      window.unshift({ day, totals: days.get(day) ?? emptyDay() });
    }

    const byOperation: Record<string, { correct: number; total: number }> = {};
    const byFact: Record<string, { correct: number; total: number; wrongAnswers: number[] }> = {};
    let total = 0;
    let correct = 0;
    let totalMs = 0;
    // Newest first, so the wrong answers listed are the latest ones.
    for (const { totals } of [...window].reverse()) {
      total += totals.total;
      correct += totals.correct;
      totalMs += totals.ms;
      for (const [key, group] of Object.entries(totals.groups)) {
        const op = (byOperation[key.split(":")[0] as string] ??= { correct: 0, total: 0 });
        op.total += group.total;
        op.correct += group.correct;
      }
      for (const [key, seen] of Object.entries(totals.facts)) {
        const fact = (byFact[key] ??= { correct: 0, total: 0, wrongAnswers: [] });
        fact.total += seen.total;
        fact.correct += seen.correct;
        fact.wrongAnswers.push(...seen.wrong);
      }
    }

    // The facts worth practising: most-missed first, ties broken by attempts.
    const weakest = Object.entries(byFact)
      .filter(([, stats]) => stats.total - stats.correct > 0)
      .sort((a, b) => {
        const missedA = a[1].total - a[1].correct;
        const missedB = b[1].total - b[1].correct;
        return missedB - missedA || b[1].total - a[1].total;
      })
      .slice(0, 8)
      .map(([key, stats]) => ({ fact: key, ...stats }));

    return {
      profile: {
        id: profile._id,
        name: profile.name,
        avatarEmoji: profile.avatarEmoji,
        pairCode: profile.pairCode,
        locale: profile.locale,
      },
      settings,
      // What the child has to show for it, from the device's backup. Null
      // until the device has sent one.
      progress: progress
        ? {
            level: progress.level,
            coins: progress.coins,
            pets: progress.pets,
            savedAt: progress.savedAt,
          }
        : null,
      stats: {
        lastPlayedAt: last?.createdAt ?? null,
        streakDays,
        // Every figure below covers the last RANGE_DAYS days, unless `capped`:
        // then only the latest `sampled` answers of them.
        rangeDays: RANGE_DAYS,
        capped,
        sampled: total,
        correct,
        accuracy: total === 0 ? 0 : correct / total,
        averageMs: total === 0 ? 0 : Math.round(totalMs / total),
        byOperation,
        weakest,
        daily: window.map(({ day, totals }) => ({ day, total: totals.total, correct: totals.correct, ms: totals.ms })),
        /** What the suggestions go by. */
        tuned: tunedTotals(window.slice(-7).map(({ totals }) => totals), settings),
      },
    };
  },
});

export const history = query({
  args: {
    token: v.string(),
    limit: v.optional(v.number()),
    before: v.optional(v.number()),
  },
  handler: async (ctx, { token, limit, before }) => {
    const profile = await requireParent(ctx, token);
    const take = Math.max(1, Math.min(Math.floor(limit ?? 50), 200));

    const rows = await ctx.db
      .query("attempts")
      .withIndex("by_profile_created", (q) =>
        before === undefined
          ? q.eq("profileId", profile._id)
          : q.eq("profileId", profile._id).lt("createdAt", before),
      )
      .order("desc")
      .take(take);

    return {
      rows,
      nextBefore: rows.length === take ? rows[rows.length - 1]?.createdAt : null,
    };
  },
});

/**
 * Every tracked table cell at one difficulty.
 *
 * One subscription feeds all four grids; splitting by operation client-side is
 * cheaper than four queries, and the row count is bounded by the configured
 * limits rather than by how long the child has been practising.
 */
export const tables = query({
  args: { token: v.string(), difficulty: v.string() },
  handler: async (ctx, { token, difficulty }) => {
    const profile = await requireParent(ctx, token);

    const rows = await ctx.db
      .query("factStats")
      .withIndex("by_profile_difficulty", (q) =>
        q.eq("profileId", profile._id).eq("difficulty", difficulty),
      )
      .take(4000);

    return rows.map((row) => ({
      op: row.op,
      a: row.a,
      b: row.b,
      attempts: row.attempts,
      correct: row.correct,
      totalMs: row.totalMs,
      bestMs: row.bestMs,
      strength: row.strength,
      lastSeenAt: row.lastSeenAt,
    }));
  },
});

/** The child's name and buddy, as shown in the game and on this dashboard. */
export const updateProfile = mutation({
  args: { token: v.string(), name: v.optional(v.string()), avatarEmoji: v.optional(v.string()) },
  handler: async (ctx, { token, name, avatarEmoji }) => {
    const profile = await requireParent(ctx, token);
    const patch: { name?: string; avatarEmoji?: string } = {};
    if (name !== undefined) {
      const trimmed = name.trim().slice(0, CHILD_NAME_MAX);
      if (trimmed.length === 0) throw new ConvexError("Name is required");
      patch.name = trimmed;
    }
    if (avatarEmoji !== undefined) {
      if (!AVATARS.includes(avatarEmoji)) throw new ConvexError("Unknown buddy");
      patch.avatarEmoji = avatarEmoji;
    }
    await ctx.db.patch(profile._id, patch);
  },
});

/** For the PIN change, which runs in the Node runtime and cannot use requireParent itself. */
export const pinForSession = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const profile = await requireParent(ctx, token);
    return { profileId: profile._id, pinHash: profile.pinHash, pinSalt: profile.pinSalt };
  },
});

/**
 * Stores a new PIN and signs out every other dashboard session. The child's
 * devices stay linked: they were linked with the game code, not the PIN, and
 * the PIN was never enough to link one.
 */
export const setPin = internalMutation({
  args: {
    profileId: v.id("profiles"),
    pinHash: v.string(),
    pinSalt: v.string(),
    keepToken: v.string(),
  },
  handler: async (ctx, { profileId, pinHash, pinSalt, keepToken }) => {
    await ctx.db.patch(profileId, { pinHash, pinSalt });
    const keep = sha256(keepToken);
    const sessions = await ctx.db
      .query("parentSessions")
      .withIndex("by_profile", (q) => q.eq("profileId", profileId))
      .collect();
    for (const session of sessions) {
      if (session.tokenHash !== keep) await ctx.db.delete(session._id);
    }
  },
});

/** Swaps the pairing code; true when the new one is already somebody else's. */
export const setPairCode = internalMutation({
  args: { token: v.string(), pairCode: v.string() },
  handler: async (ctx, { token, pairCode }): Promise<boolean> => {
    const profile = await requireParent(ctx, token);
    const taken = await ctx.db
      .query("profiles")
      .withIndex("by_pairCode", (q) => q.eq("pairCode", pairCode))
      .unique();
    if (taken) return true;
    await ctx.db.patch(profile._id, { pairCode });
    return false;
  },
});

/** Reached only through `secure:deleteChild`, which has checked the PIN again. */
export const deleteOwnProfile = internalMutation({
  args: { token: v.string(), confirmName: v.string() },
  handler: async (ctx, { token, confirmName }): Promise<void> => {
    const { _id: profileId, name } = await requireParent(ctx, token);
    if (name.trim() !== confirmName.trim()) throw new ConvexError("NAME_MISMATCH");
    await deleteProfileRows(ctx, profileId);
    if (await purgeHistory(ctx, profileId)) {
      await ctx.scheduler.runAfter(0, internal.admin.purgeRemaining, { profileId });
    }
  },
});

export const updateLocale = mutation({
  args: { token: v.string(), locale: v.string() },
  handler: async (ctx, { token, locale }) => {
    const profile = await requireParent(ctx, token);
    // Allow-list rather than free text: the value is read straight back as the
    // app's language, and an unknown one would fall through to a blank UI.
    if (!LOCALES.includes(locale)) {
      throw new ConvexError("Unsupported language");
    }
    await ctx.db.patch(profile._id, { locale });
  },
});

export const updateSettings = mutation({
  args: { token: v.string(), patch: v.object(settingsPatchFields) },
  handler: async (ctx, { token, patch }) => {
    const profile = await requireParent(ctx, token);

    const current = await ctx.db
      .query("settings")
      .withIndex("by_profile", (q) => q.eq("profileId", profile._id))
      .unique();
    if (!current) throw new ConvexError("Settings row is missing");

    const next = { ...patch };
    if (next.ops !== undefined && next.ops.length === 0) {
      throw new ConvexError("Pick at least one operation");
    }
    for (const [key, bounds] of Object.entries(LIMITS)) {
      const value = next[key as keyof typeof next];
      if (typeof value === "number") {
        (next as Record<string, unknown>)[key] = Math.min(
          bounds.max,
          Math.max(bounds.min, Math.round(value)),
        );
      }
    }

    await ctx.db.patch(current._id, {
      ...next,
      ...(next.difficulty !== undefined && next.difficulty !== current.difficulty
        ? { difficultyChangedAt: Date.now() } : {}),
      updatedAt: Date.now(),
      updatedBy: "parent" as const,
    });
  },
});

/** Server-side clamps, so a hand-crafted request cannot set limit1 to -5. */
const LIMITS = {
  limit1: { min: 1, max: 100 },
  limit2: { min: 1, max: 100 },
  timerSec: { min: 3, max: 120 },
  goalTarget: { min: 20, max: 10000 },
  halfHalfCooldownSec: { min: 0, max: 600 },
} as const;

/** Pause care without deleting ownership, supplies or progress. */
export const vacation = mutation({
  args: { token: v.string(), on: v.boolean() },
  handler: async (ctx, { token, on }) => {
    const profile = await requireParent(ctx, token);
    const row = await ctx.db.query("progress").withIndex("by_profile", q => q.eq("profileId", profile._id)).unique();
    if (!row) throw new ConvexError("No pet backup yet");
    const now = Date.now();
    const pets = row.pets.map(pet => ({ ...pet, lastPlayedAt: pet.lastPlayedAt ?? 0,
      owned: pet.owned ?? [], worn: pet.worn ?? {} }));
    const next = setVacation({ ...NEW_STABLE, pets }, on, now);
    await ctx.db.patch(row._id, { pets: next.pets, savedAt: Math.max(now, row.savedAt + 1),
      updatedAt: now, revision: (row.revision ?? 0) + 1,
      // Lets a device in the middle of a round add this to its own save,
      // instead of being asked which of the two games to keep.
      parentBase: row.parentBase ?? row.revision ?? 0,
      // When each switch happened, for a device that hears of it days later.
      holidays: [...(row.parentBase === undefined ? [] : row.holidays ?? []), { on, at: now }] });
  },
});
