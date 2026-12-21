import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexToJson, type Value } from "convex/values";
import { deleteProfileRows, purgeHistory } from "../../convex/admin";
import { record } from "../../convex/attempts";
import { overview, updateSettings } from "../../convex/parent";
import { sha256 } from "../../convex/sha256.js";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { call, fakeConvex } from "./fakeConvex";

const NOW = Date.UTC(2026, 8, 25, 12, 0);
const DAY = 86_400_000;
const WARSAW = -120;

let counter = 0;
const answer = (overrides: Record<string, unknown> = {}) => ({
  clientId: `c${++counter}`, op: "mul", a: 7, b: 8, factA: 7, factB: 8, prompt: "7 × 8", answer: 56, given: 56,
  isCorrect: true, mode: "choice", optionsShown: [54, 56, 63, 48], ms: 2000, usedHalfHalf: false,
  usedVisualHint: false, comboAt: 1, pointsDelta: 10, difficulty: "medium", createdAt: NOW - 1000, ...overrides,
});
type Overview = { stats: {
  capped: boolean; sampled: number; correct: number; averageMs: number; streakDays: number;
  byOperation: Record<string, { correct: number; total: number }>;
  weakest: { fact: string; total: number; wrongAnswers: number[] }[];
  daily: { day: string; total: number }[]; tuned: { total: number; correct: number };
} };

async function setup(profile: Record<string, unknown> = {}) {
  const fake = fakeConvex();
  const profileId = await fake.db.insert("profiles", {
    name: "Ada", avatarEmoji: "🦊", pairCode: "ABC234", pinHash: "h", pinSalt: "s",
    deviceTokenHash: sha256("tablet"), locale: "pl", createdAt: NOW - 30 * DAY, ...profile,
  }) as Id<"profiles">;
  await fake.db.insert("settings", { profileId, ops: ["add", "mul"], difficulty: "medium", updatedAt: 1, updatedBy: "device" });
  await fake.db.insert("parentSessions", { profileId, tokenHash: sha256("parent"), expiresAt: NOW + 40 * DAY, createdAt: NOW });
  const send = (records: unknown[], tzOffsetMinutes: number | undefined = WARSAW) => call<{ inserted: number }>(record, fake.ctx,
    { profileId, deviceToken: "tablet", records, ...(tzOffsetMinutes === undefined ? {} : { tzOffsetMinutes }) });
  const stats = async () => (await call<Overview>(overview, fake.ctx, { token: "parent", tzOffsetMinutes: WARSAW })).stats;
  const days = () => fake.rows<Doc<"dailyStats">>("dailyStats");
  const facts = () => fake.rows<Doc<"factStats">>("factStats");
  /** Answers as an older backend left them, without totals. */
  const old = async (count: number, at: (i: number) => number) => {
    for (let i = 0; i < count; i++) await fake.db.insert("attempts", { profileId, ...answer({ createdAt: at(i) }) });
  };
  return { ...fake, profileId, send, stats, days, facts, old };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); });
afterEach(() => vi.useRealTimers());

describe("recording answers", () => {
  it("counts a batch once, however often it is sent", async () => {
    const t = await setup();
    const batch = [answer(), answer({ isCorrect: false, given: 54 }), answer({ op: "add", a: 2, b: 3, factA: 2, factB: 3 })];
    expect((await t.send(batch)).inserted).toBe(3);
    await t.settle();
    expect((await t.send(batch)).inserted).toBe(0);
    await t.settle();
    expect(t.days()).toHaveLength(1);
    expect(t.days()[0]).toMatchObject({ day: "2026-09-25", total: 3, correct: 2, ms: 6000,
      groups: { "mul:medium": { total: 2, correct: 1, ms: 4000 }, "add:medium": { total: 1, correct: 1, ms: 2000 } },
      facts: { "mul:7:8": { total: 2, correct: 1, wrong: [54] } } });
    // Convex limits the characters allowed in a record's keys.
    expect(() => convexToJson(t.days()[0]!.facts as Value)).not.toThrow();
  });

  it("puts an answer on the child's own day", async () => {
    const t = await setup();
    await t.send([answer({ createdAt: Date.UTC(2026, 8, 24, 22, 30) })]);
    expect(t.days()[0]?.day).toBe("2026-09-25");
  });

  it("builds up mastery in the order the answers were given", async () => {
    const answers = [true, true, false, true, false, false].map((isCorrect, i) => ({ isCorrect, createdAt: NOW - 60_000 + i * 1000 }));
    const inOrder = await setup();
    const shuffled = await setup();
    await inOrder.send(answers.map((a) => answer(a)));
    await shuffled.send([3, 0, 5, 1, 4, 2].map((i) => answer(answers[i])));
    expect(shuffled.facts()[0]).toMatchObject({ strength: inOrder.facts()[0]!.strength, lastSeenAt: NOW - 55_000 });
  });

  it("never moves the last practice back for an answer that arrives late", async () => {
    const t = await setup();
    await t.send([answer({ createdAt: NOW - 1000 })]);
    await t.send([answer({ createdAt: NOW - 3 * DAY })]);
    expect(t.facts()[0]).toMatchObject({ attempts: 2, lastSeenAt: NOW - 1000 });
  });

  it("does not believe a clock running ahead, and keeps the order", async () => {
    const t = await setup();
    await t.send([answer({ createdAt: NOW + 9 * DAY, prompt: "second" }), answer({ createdAt: NOW + 8 * DAY, prompt: "first" })]);
    const rows = t.rows<Doc<"attempts">>("attempts").sort((a, b) => a.createdAt - b.createdAt);
    expect(rows.map((row) => row.prompt)).toEqual(["first", "second"]);
    expect(rows[1]!.createdAt).toBe(NOW + 5 * 60_000);
    expect(t.facts()[0]!.lastSeenAt).toBeLessThanOrEqual(NOW + 5 * 60_000);
  });

  it("drops what the game could not have sent and keeps the rest", async () => {
    const t = await setup();
    const result = await t.send([answer({ op: "pow" }), answer({ difficulty: "x" }), answer({ mode: "voice" }), answer({ a: Infinity }), answer()]);
    expect(result).toMatchObject({ accepted: 5, inserted: 1 });
  });

  it("takes everything the current game sends, and refuses an oversized batch", async () => {
    const t = await setup();
    const all = ["add", "sub", "mul", "div"].flatMap((op) => ["easy", "medium", "hard", "expert"].flatMap((difficulty) =>
      ["choice", "type"].map((mode) => answer({ op, difficulty, mode, given: null, isCorrect: false }))));
    expect((await t.send(all)).inserted).toBe(all.length);
    await expect(t.send(Array.from({ length: 101 }, () => answer()))).rejects.toThrow("BATCH_TOO_LARGE");
  });

  it("asks a blocked child's device to keep its answers", async () => {
    const t = await setup({ blocked: true });
    await expect(t.send([answer()])).rejects.toThrow("ACCOUNT_BLOCKED");
    expect(t.rows("attempts")).toHaveLength(0);
  });
});

describe("daily totals", () => {
  it("adds older answers once, alongside new ones", async () => {
    const t = await setup();
    await t.old(450, (i) => NOW - 2 * DAY + i);
    await t.send([answer()]);
    // Another batch lands while the older answers are still being added.
    await t.send([answer()]);
    expect(t.scheduled).toHaveLength(1);
    await t.settle();
    expect(t.rows<Doc<"profiles">>("profiles")[0]?.statsReady).toBe(true);
    expect(Object.fromEntries(t.days().map((row) => [row.day, row.total]))).toEqual({ "2026-09-23": 450, "2026-09-25": 2 });
    await t.send([answer()]);
    expect(t.scheduled).toHaveLength(0);
    expect((await t.stats()).sampled).toBe(453);
  });

  it("covers answers from a device that does not send its time zone", async () => {
    const t = await setup();
    await call(record, t.ctx, { profileId: t.profileId, deviceToken: "tablet", records: [answer()] });
    expect(t.days()).toHaveLength(0);
    await t.send([answer()]);
    await t.settle();
    expect(t.days()[0]?.total).toBe(2);
  });

  it("goes with the history and the profile", async () => {
    const t = await setup();
    await t.send([answer()]);
    await deleteProfileRows(t.ctx, t.profileId);
    await purgeHistory(t.ctx, t.profileId);
    for (const name of ["dailyStats", "attempts", "factStats", "profiles", "settings"]) expect(t.rows(name)).toHaveLength(0);
  });
});

describe("the overview", () => {
  it("covers the whole fortnight, reading days instead of answers", async () => {
    const t = await setup();
    await t.old(900, (i) => NOW - 3 * DAY + i);
    const before = await t.stats();
    expect(before).toMatchObject({ capped: true, sampled: 500 });
    await t.send([answer({ isCorrect: false, given: 54 })]);
    await t.settle();
    t.reads.count = 0;
    const after = await t.stats();
    expect(after).toMatchObject({ capped: false, sampled: 901, correct: 900, averageMs: 2000,
      byOperation: { mul: { total: 901, correct: 900 } }, weakest: [{ fact: "mul:7:8", total: 901, wrongAnswers: [54] }] });
    expect(after.daily).toHaveLength(14);
    expect(t.reads.count).toBeLessThan(15);
  });

  it("gives the same figures before and after the totals are built", async () => {
    const t = await setup();
    await t.old(120, (i) => NOW - (i % 4) * DAY - i);
    const before = await t.stats();
    await t.send([answer({ createdAt: NOW - 1 })]);
    await t.settle();
    const after = await t.stats();
    expect(before).toMatchObject({ capped: false, streakDays: 4, sampled: 120 });
    expect(after).toMatchObject({ streakDays: 4, sampled: 121 });
    expect(after.daily.slice(0, 13)).toEqual(before.daily.slice(0, 13));
  });

  it("judges only the answers given since the difficulty was changed", async () => {
    const t = await setup();
    await t.send(Array.from({ length: 40 }, () => answer()));
    await t.settle();
    expect((await t.stats()).tuned).toMatchObject({ total: 40, correct: 40 });

    const set = (difficulty: string) => call(updateSettings, t.ctx, { token: "parent", patch: { difficulty } });
    await set("hard");
    expect((await t.stats()).tuned.total).toBe(0);
    vi.setSystemTime(NOW + 60_000);
    // One left over from before the change, two after it.
    await t.send([answer({ createdAt: NOW - 1 }), answer({ difficulty: "hard", createdAt: NOW + 1000 }),
      answer({ difficulty: "hard", createdAt: NOW + 2000, isCorrect: false })]);
    expect((await t.stats()).tuned).toMatchObject({ total: 2, correct: 1 });

    // Back to where it was: last week's answers there do not count again.
    await set("medium");
    expect((await t.stats()).tuned.total).toBe(0);
  });
});
