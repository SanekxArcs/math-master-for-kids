// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { readSession, writeSession } from "./useLocalSession";
import { readStable } from "./useStable";

const T0 = 1_700_000_000_000;

const snapshot = {
  score: {
    rawPoints: 85,
    goodStreak: 3,
    badStreak: 0,
    bestStreak: 4,
    correct: 9,
    wrong: 2,
  },
  won: false,
  lost: false,
  stopped: false,
  halfHalfReadyAt: T0 + 5000,
  question: {
    problem: {
      op: "mul" as const,
      a: 8,
      b: 7,
      factA: 8,
      factB: 7,
      prompt: "8 × 7",
      answer: 56,
      hint: { groups: 7, perGroup: 8 },
    },
    options: [56, 48, 63, 54],
    mode: "choice" as const,
  },
  usedHalfHalf: true,
  usedVisualHint: false,
  hidden: [1, 3],
  savedAt: T0,
};

describe("the stored session", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips a session saved a moment ago", () => {
    writeSession(snapshot);
    expect(readSession(T0 + 30_000)).toEqual(snapshot);
  });

  it.each(["add", "sub", "mul", "div"] as const)("brings back a saved %s question", (op) => {
    const question = { ...snapshot.question, problem: { ...snapshot.question.problem, op } };
    writeSession({ ...snapshot, question });
    expect(readSession(T0)?.question).toEqual(question);
  });

  it("drops a question with an unknown operation, but keeps the score", () => {
    const question = { ...snapshot.question, problem: { ...snapshot.question.problem, op: "mod" } };
    writeSession({ ...snapshot, question } as never);
    const restored = readSession(T0);
    expect(restored?.question).toBeNull();
    expect(restored?.score).toEqual(snapshot.score);
  });

  it("keeps yesterday's points, but not its streak or its question", () => {
    // A big goal takes several days. Starting from zero each morning made the
    // level impossible for a child who plays ten minutes at a time.
    writeSession(snapshot);
    const later = readSession(T0 + 7 * 60 * 60 * 1000);
    expect(later?.stale).toBe(true);
    expect(later?.score.rawPoints).toBe(snapshot.score.rawPoints);
    expect(later?.score.goodStreak).toBe(0);
    expect(later?.question).toBeNull();
  });

  it("forgets a lost game after a few hours", () => {
    writeSession({ ...snapshot, lost: true });
    expect(readSession(T0 + 7 * 60 * 60 * 1000)).toBeNull();
  });

  it("keeps a won level after a day, before the child taps next level", () => {
    writeSession({ ...snapshot, won: true });
    expect(readSession(T0 + 24 * 60 * 60 * 1000)?.won).toBe(true);
  });

  it("stamps progress for score changes but not a resume timestamp alone", () => {
    writeSession(snapshot);
    const savedAt = readStable().savedAt;
    expect(savedAt).toBeGreaterThan(0);
    writeSession({ ...snapshot, savedAt: T0 + 1000 });
    expect(readStable().savedAt).toBe(savedAt);
    writeSession({ ...snapshot, score: { ...snapshot.score, correct: 10 } });
    expect(readStable().savedAt).toBeGreaterThan(savedAt);
  });

  it("ignores junk rather than letting it reach the game", () => {
    localStorage.setItem("math_master_session", "not json");
    expect(readSession(T0)).toBeNull();

    localStorage.setItem("math_master_session", JSON.stringify({ savedAt: T0 }));
    expect(readSession(T0)?.score.rawPoints).toBe(0);
  });

  it("drops a half-written question rather than asking an unanswerable one", () => {
    // A missing answer, a text operand, tiles that are not numbers: each one
    // would reach the board as a question the child cannot get right.
    const broken = [
      { ...snapshot.question, problem: { ...snapshot.question.problem, answer: null } },
      { ...snapshot.question, problem: { ...snapshot.question.problem, op: "power" } },
      { ...snapshot.question, options: [56, "48", 63, 54] },
      { ...snapshot.question, mode: "guess" },
    ];

    for (const question of broken) {
      writeSession({ ...snapshot, question } as never);
      const restored = readSession(T0);
      expect(restored?.score.rawPoints).toBe(85);
      expect(restored?.question).toBeNull();
    }
  });

  it("forgets the spent lifelines along with the question they belonged to", () => {
    // Otherwise the next question would come up with two of its tiles already
    // hidden and 50:50 greyed out, for no reason the child can see.
    writeSession({ ...snapshot, question: null });

    const restored = readSession(T0);
    expect(restored?.usedHalfHalf).toBe(false);
    expect(restored?.hidden).toEqual([]);
  });
});
