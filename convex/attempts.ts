import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { checkDevice, deviceAccess } from "./auth";
import { EMPTY_FACT, factId, updateFact } from "../src/engine/mastery.ts";
import { clampAttemptMs } from "../src/engine/timing.ts";
import { DIFFICULTIES, OPS, type Difficulty, type Op } from "../src/engine/types.ts";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

const attemptFields = {
  clientId: v.string(),
  op: v.string(),
  a: v.number(),
  b: v.number(),
  factA: v.number(),
  factB: v.number(),
  prompt: v.string(),
  answer: v.number(),
  given: v.union(v.number(), v.null()),
  isCorrect: v.boolean(),
  mode: v.string(),
  optionsShown: v.array(v.number()),
  ms: v.number(),
  usedHalfHalf: v.boolean(),
  usedVisualHint: v.boolean(),
  comboAt: v.number(),
  pointsDelta: v.number(),
  difficulty: v.string(),
  createdAt: v.number(),
};

/** Twice what the app sends at once, and well inside one transaction's limits. */
const MAX_BATCH = 100;
/** How far ahead of the server a device clock is believed. */
const MAX_AHEAD_MS = 5 * 60_000;

// Records arrive with plain strings, so the lists are widened to look them up.
const KNOWN_OPS: readonly string[] = OPS;
const KNOWN_DIFFICULTIES: readonly string[] = DIFFICULTIES;
const MODES = ["choice", "type"];

type Answer = Pick<
  Doc<"attempts">,
  "op" | "a" | "b" | "factA" | "factB" | "difficulty" | "isCorrect" | "given" | "ms" | "createdAt"
>;
type Day = Omit<Doc<"dailyStats">, "_id" | "_creationTime" | "profileId" | "day">;
type Tally = { total: number; correct: number; ms: number };
type Tuning = Pick<Doc<"settings">, "difficulty" | "difficultyChangedAt"> | null;

/**
 * Whether an answer is something the game could have produced. One that is not
 * is dropped rather than thrown: a throw would leave the device resending the
 * same batch forever, with every good answer behind it stuck.
 */
function plausible(record: Omit<Doc<"attempts">, "_id" | "_creationTime" | "profileId">): boolean {
  const numbers = [record.a, record.b, record.factA ?? 0, record.factB ?? 0, record.answer,
    record.given ?? 0, record.comboAt, record.pointsDelta, ...record.optionsShown];
  return KNOWN_OPS.includes(record.op) && KNOWN_DIFFICULTIES.includes(record.difficulty) &&
    MODES.includes(record.mode) && record.clientId.length > 0 && record.clientId.length <= 64 &&
    record.prompt.length <= 64 && record.optionsShown.length <= 12 &&
    Number.isFinite(record.createdAt) && record.createdAt > 0 &&
    numbers.every((value) => Number.isFinite(value) && Math.abs(value) <= 1e6);
}

/**
 * Milliseconds to add to UTC for the viewer's local day: the browser's
 * `getTimezoneOffset()`, sign flipped. Clamped, since it arrives from the client.
 */
export function localShift(tzOffsetMinutes: number | undefined): number {
  const offset = Number.isFinite(tzOffsetMinutes) ? (tzOffsetMinutes as number) : 0;
  return -Math.max(-14 * 60, Math.min(14 * 60, Math.round(offset))) * 60_000;
}

export function localDay(at: number, tzOffsetMinutes: number | undefined): string {
  return new Date(at + localShift(tzOffsetMinutes)).toISOString().slice(0, 10);
}

export const emptyDay = (): Day => ({ total: 0, correct: 0, ms: 0, groups: {}, facts: {} });

function count(tallies: Record<string, Tally>, key: string, answer: Answer): void {
  const entry = (tallies[key] ??= { total: 0, correct: 0, ms: 0 });
  entry.total++;
  if (answer.isCorrect) entry.correct++;
  entry.ms += answer.ms;
}

/** More distinct sums than any child does in a day; keeps the row small. */
const FACTS_PER_DAY = 300;

/** Adds one answer to its day, in place. Shared by live answers, the backfill and the fallback. */
export function addToDay(day: Day, answer: Answer, tuning: Tuning): void {
  day.total++;
  if (answer.isCorrect) day.correct++;
  day.ms += answer.ms;
  count(day.groups, `${answer.op}:${answer.difficulty}`, answer);

  // The canonical cell, so a division lands with its multiplication rather
  // than under its dividend. Older rows predate these fields.
  const key = `${answer.op}:${answer.factA ?? answer.a}:${answer.factB ?? answer.b}`;
  if (day.facts[key] || Object.keys(day.facts).length < FACTS_PER_DAY) {
    const fact = (day.facts[key] ??= { total: 0, correct: 0, wrong: [] });
    fact.total++;
    if (answer.isCorrect) fact.correct++;
    else if (answer.given !== null && fact.wrong.length < 5 && !fact.wrong.includes(answer.given)) {
      fact.wrong.push(answer.given);
    }
  }

  const changedAt = tuning?.difficultyChangedAt;
  if (changedAt !== undefined && answer.createdAt >= changedAt && answer.difficulty === tuning?.difficulty) {
    if (day.since?.at !== changedAt) day.since = { at: changedAt, groups: {} };
    count(day.since.groups, answer.op, answer);
  }
}

/** The day rows one transaction touches: each read once and written once. */
function dayWriter(ctx: MutationCtx, profileId: Id<"profiles">, tuning: Tuning) {
  const open = new Map<string, { row: Doc<"dailyStats"> | null; day: Day }>();
  return {
    async add(day: string, answer: Answer) {
      let entry = open.get(day);
      if (!entry) {
        const row = await ctx.db
          .query("dailyStats")
          .withIndex("by_profile_day", (q) => q.eq("profileId", profileId).eq("day", day))
          .unique();
        const { total, correct, ms, groups, facts, since } = row ?? emptyDay();
        // Copied: rows from the database must not be changed in place.
        entry = { row, day: JSON.parse(JSON.stringify({ total, correct, ms, groups, facts, since })) as Day };
        open.set(day, entry);
      }
      addToDay(entry.day, answer, tuning);
    },
    async save() {
      for (const [day, entry] of open) {
        if (entry.row) await ctx.db.patch(entry.row._id, entry.day);
        else await ctx.db.insert("dailyStats", { profileId, day, ...entry.day });
      }
    },
  };
}

const settingsOf = (ctx: MutationCtx, profileId: Id<"profiles">) =>
  ctx.db.query("settings").withIndex("by_profile", (q) => q.eq("profileId", profileId)).unique();

/** Long enough that a running backfill is never doubled up on, even by mistake. */
const BACKFILL_RETRY_MS = 10 * 60_000;

/**
 * Adds answers from before `dailyStats` existed to their days, a batch at a
 * time. `statDay` marks what has been added, so running it twice, or alongside
 * new answers, counts nothing twice.
 */
export const backfillDays = internalMutation({
  args: { profileId: v.id("profiles"), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { profileId, cursor }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile || profile.statsReady) return;
    const page = await ctx.db
      .query("attempts")
      .withIndex("by_profile_created", (q) => q.eq("profileId", profileId))
      .paginate({ cursor, numItems: 200 });
    const days = dayWriter(ctx, profileId, await settingsOf(ctx, profileId));
    for (const row of page.page) {
      if (row.statDay !== undefined) continue;
      const statDay = localDay(row.createdAt, profile.tzOffsetMinutes);
      await days.add(statDay, row);
      await ctx.db.patch(row._id, { statDay });
    }
    await days.save();
    if (page.isDone) await ctx.db.patch(profileId, { statsReady: true });
    else await ctx.scheduler.runAfter(0, internal.attempts.backfillDays, { profileId, cursor: page.continueCursor });
  },
});

/**
 * Accepts a batch from the device outbox.
 *
 * Idempotent on `clientId`: replaying a queue after a flaky reconnect — which
 * is the normal case on a tablet, not the exception — can never double-count an
 * answer or inflate the score the parent sees. This is the single property that
 * makes offline sync trustworthy rather than merely present.
 */
export const record = mutation({
  args: {
    profileId: v.id("profiles"),
    deviceToken: v.string(),
    records: v.array(v.object(attemptFields)),
    /** The device's `getTimezoneOffset()`, so answers land on the child's own day. */
    tzOffsetMinutes: v.optional(v.number()),
  },
  handler: async (ctx, { profileId, deviceToken, records, tzOffsetMinutes }) => {
    // Same reasoning as the query: a device whose profile has gone should be
    // told so once, rather than retrying the same rejected batch every 30
    // seconds for the life of the install.
    const access = await deviceAccess(ctx, profileId, deviceToken);
    if (access.status === "unlinked") {
      return { accepted: records.length, inserted: 0, unlinked: true as const };
    }
    // Thrown, so the device keeps both the answers and its credentials.
    if (access.status === "blocked") throw new ConvexError("ACCOUNT_BLOCKED");
    if (records.length > MAX_BATCH) throw new ConvexError("BATCH_TOO_LARGE");

    const { profile } = access;
    const now = Date.now();
    const tz = tzOffsetMinutes ?? profile.tzOffsetMinutes;
    const days = dayWriter(ctx, profileId, await settingsOf(ctx, profileId));

    // Oldest first: each answer builds on the strength the one before it left.
    const ordered = records.filter(plausible).sort((a, b) => a.createdAt - b.createdAt);

    let inserted = 0;
    for (const [index, record] of ordered.entries()) {
      const existing = await ctx.db
        .query("attempts")
        .withIndex("by_client", (q) =>
          q.eq("profileId", profileId).eq("clientId", record.clientId),
        )
        .unique();

      if (existing) continue;

      const row = {
        ...record,
        // The device already caps this, but the cap is enforced here too: it is
        // the last point before a wild response time — an old build, a wrong
        // clock — becomes part of an average the parent reads as fact.
        ms: clampAttemptMs(record.ms),
        // A clock running ahead. A millisecond apart, so the order survives.
        createdAt: Math.min(record.createdAt, now + MAX_AHEAD_MS - (ordered.length - 1 - index)),
      };
      // Without a time zone the day is unknown; the backfill adds it later.
      const statDay = tz === undefined ? undefined : localDay(row.createdAt, tz);
      await ctx.db.insert("attempts", { profileId, ...row, ...(statDay ? { statDay } : {}) });
      if (statDay) await days.add(statDay, row);
      await foldIntoFact(ctx, profileId, row, now);
      inserted++;
    }
    await days.save();

    if (inserted > 0 && tz !== undefined && !profile.statsReady &&
        now - (profile.statsStartedAt ?? 0) > BACKFILL_RETRY_MS) {
      await ctx.db.patch(profileId, { statsStartedAt: now, tzOffsetMinutes: tz });
      await ctx.scheduler.runAfter(0, internal.attempts.backfillDays, { profileId, cursor: null });
    }

    return { accepted: records.length, inserted, unlinked: false as const };
  },
});

/**
 * Keeps the per-fact record in step with the attempt just written.
 *
 * Runs inside the same idempotency guard as the insert, so a replayed batch
 * cannot count an answer twice here either — that guarantee is what lets the
 * dashboard grid be trusted rather than merely indicative.
 *
 * The maths is imported from the same engine module the device uses, so the
 * strength a parent sees can never drift from the one driving the child's
 * question selection.
 */
async function foldIntoFact(
  ctx: MutationCtx,
  profileId: Id<"profiles">,
  record: {
    op: string;
    factA: number;
    factB: number;
    difficulty: string;
    isCorrect: boolean;
    ms: number;
    usedHalfHalf: boolean;
    usedVisualHint: boolean;
    createdAt: number;
  },
  now: number,
) {
  const factKey = factId(
    record.op as Op,
    record.factA,
    record.factB,
    record.difficulty as Difficulty,
  );

  const existing = await ctx.db
    .query("factStats")
    .withIndex("by_profile_fact", (q) =>
      q.eq("profileId", profileId).eq("factKey", factKey),
    )
    .unique();

  // An answer synced late, from another device, still counts but never moves
  // "last seen" back. The upper bound heals rows an unclamped clock once wrote.
  const lastSeenAt = Math.min(existing?.lastSeenAt ?? 0, now + MAX_AHEAD_MS);

  const next = updateFact(
    existing
      ? {
          attempts: existing.attempts,
          correct: existing.correct,
          totalMs: existing.totalMs,
          bestMs: existing.bestMs,
          strength: existing.strength,
          lastSeenAt,
        }
      : EMPTY_FACT,
    {
      isCorrect: record.isCorrect,
      ms: record.ms,
      difficulty: record.difficulty as Difficulty,
      aided: record.usedHalfHalf || record.usedVisualHint,
    },
    Math.max(record.createdAt, lastSeenAt),
  );

  if (existing) {
    await ctx.db.patch(existing._id, next);
    return;
  }

  await ctx.db.insert("factStats", {
    profileId,
    factKey,
    op: record.op,
    a: record.factA,
    b: record.factB,
    difficulty: record.difficulty,
    ...next,
  });
}

/** Restore adaptive practice on a linked device without streaming every fact. */
export const factsForDevice = query({
  args: { profileId: v.id("profiles"), deviceToken: v.string() },
  handler: async (ctx, { profileId, deviceToken }) => {
    if (!(await checkDevice(ctx, profileId, deviceToken))) return [];
    const rows = await ctx.db.query("factStats")
      .withIndex("by_profile_difficulty", (q) => q.eq("profileId", profileId)).collect();
    return rows.map(({ factKey, attempts, correct, totalMs, bestMs, strength, lastSeenAt }) => ({
      id: factKey, attempts, correct, totalMs, bestMs, strength, lastSeenAt,
    }));
  },
});

/** Live settings for the kid's device. Parent edits arrive through this. */
export const settingsForDevice = query({
  args: { profileId: v.id("profiles"), deviceToken: v.string() },
  handler: async (ctx, { profileId, deviceToken }) => {
    const access = await deviceAccess(ctx, profileId, deviceToken);
    // Reported, not thrown: this query is subscribed for the life of the app,
    // and a profile deleted from the dashboard would otherwise crash the game
    // a child is in the middle of.
    if (access.status !== "ok") return { status: access.status };
    const { profile } = access;

    const row = await ctx.db
      .query("settings")
      .withIndex("by_profile", (q) => q.eq("profileId", profileId))
      .unique();
    let settings = null;
    if (row) {
      // The dashboard's own bookkeeping; the game has no use for it.
      const { difficultyChangedAt: _changed, ...fields } = row;
      settings = { ...fields, locale: profile.locale };
    }

    // The locale rides along on the same subscription, so a language change
    // made by the parent reaches the tablet without a second round trip.
    return {
      status: "ok" as const,
      settings,
      // Follows a new code made on the dashboard, so the one shown in the game works.
      pairCode: profile.pairCode,
    };
  },
});
