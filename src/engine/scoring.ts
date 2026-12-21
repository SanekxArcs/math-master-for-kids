import type { Difficulty, GameSettings } from "./types.ts";

export interface ScoreState {
  /** True running total. May go negative; see `displayPoints`. */
  rawPoints: number;
  goodStreak: number;
  badStreak: number;
  bestStreak: number;
  correct: number;
  wrong: number;
}

export const INITIAL_SCORE: ScoreState = {
  rawPoints: 0,
  goodStreak: 0,
  badStreak: 0,
  bestStreak: 0,
  correct: 0,
  wrong: 0,
};

/** Harder input is worth more: six tiles can be guessed, a typed answer cannot. */
export const BASE_POINTS: Record<Difficulty, number> = {
  easy: 5,
  medium: 10,
  hard: 15,
  expert: 25,
};

/** Checked high-to-low; the first tier the streak reaches wins. */
const COMBO_TIERS = [
  { from: 30, multiplier: 4 },
  { from: 15, multiplier: 3 },
  { from: 5, multiplier: 2 },
  { from: 0, multiplier: 1 },
] as const;

/**
 * What each wrong answer in a row costs; the last entry repeats as the cap.
 *
 * Scaled to what a right answer earns, so one slip never costs more than one
 * right answer and a bad run at most two. A flat table made Easy, the mode for
 * children who are still learning, the easiest one to lose.
 */
const PENALTIES: Record<Difficulty, readonly number[]> = {
  easy: [3, 5, 8, 10],
  medium: [5, 10, 15, 20],
  hard: [8, 15, 23, 30],
  expert: [13, 25, 38, 50],
};

const FAST_FACTOR = 1.25;

export function comboMultiplier(goodStreak: number): number {
  for (const tier of COMBO_TIERS) {
    if (goodStreak >= tier.from) return tier.multiplier;
  }
  return 1;
}

/** `badStreak` is 1-based: the first wrong answer in a row is 1. */
export function penaltyFor(badStreak: number, difficulty: Difficulty): number {
  if (badStreak <= 0) return 0;
  const table = PENALTIES[difficulty];
  return table[Math.min(badStreak, table.length) - 1] as number;
}

/** Streak length that unlocks the next multiplier, or null at the cap. */
export function nextTierAt(goodStreak: number): number | null {
  const ascending = [...COMBO_TIERS].reverse();
  for (const tier of ascending) {
    if (goodStreak < tier.from) return tier.from;
  }
  return null;
}

export interface AttemptInput {
  isCorrect: boolean;
  difficulty: Difficulty;
  usedHalfHalf: boolean;
  usedVisualHint: boolean;
  /** Answered in under half the allotted time. Only ever true with the timer on. */
  fast: boolean;
  /** Nobody answered in time. Ends the combo, but costs no points. */
  timedOut?: boolean;
}

export interface AttemptResult {
  state: ScoreState;
  /** Signed points change, already rounded. */
  delta: number;
  /** Multiplier that was applied (1 for a wrong answer). */
  multiplier: number;
  /** The multiplier just went up — the moment worth celebrating. */
  tierUp: boolean;
  /** The penalty just got worse than last time. */
  tierDown: boolean;
}

/**
 * The single place where a score changes. Pure: same input, same output, no
 * clock, no storage, no DOM.
 */
export function applyAttempt(
  state: ScoreState,
  input: AttemptInput,
): AttemptResult {
  const previousMultiplier = comboMultiplier(state.goodStreak);
  const previousPenalty = penaltyFor(state.badStreak, input.difficulty);

  if (input.isCorrect) {
    /**
     * The picture hint is the expensive one: it scores nothing *and* ends the
     * run, because being shown the answer laid out in dots is a different kind
     * of help from having two wrong tiles removed. It still costs no points —
     * a child who needs to see it should reach for it without being punished
     * into a deficit — and a correct answer still clears a bad run.
     */
    if (input.usedVisualHint) {
      return {
        state: {
          rawPoints: state.rawPoints,
          goodStreak: 0,
          badStreak: 0,
          bestStreak: state.bestStreak,
          correct: state.correct + 1,
          wrong: state.wrong,
        },
        delta: 0,
        multiplier: 1,
        tierUp: false,
        tierDown: false,
      };
    }

    const goodStreak = state.goodStreak + 1;
    const multiplier = comboMultiplier(goodStreak);

    let modifier = 1;
    if (input.fast) modifier *= FAST_FACTOR;

    // 50:50 costs the whole question's points but never the streak. Halving
    // them made the lifeline a small tax on a good run; zeroing them makes it a
    // real choice — keep the combo alive, or score. Either way the answer still
    // counts as correct, so a child who needs the help is not knocked back to
    // the start of their run for using it.
    const delta = input.usedHalfHalf
      ? 0
      : Math.round(BASE_POINTS[input.difficulty] * multiplier * modifier);

    return {
      state: {
        rawPoints: state.rawPoints + delta,
        goodStreak,
        badStreak: 0, // a correct answer is the only way out of a bad run
        bestStreak: Math.max(state.bestStreak, goodStreak),
        correct: state.correct + 1,
        wrong: state.wrong,
      },
      delta,
      multiplier,
      tierUp: multiplier > previousMultiplier,
      tierDown: false,
    };
  }

  // Running out of time is not a wrong answer: it may be a slow thinker, or a
  // tablet left on the sofa. It neither costs points nor feeds a bad run.
  const badStreak = input.timedOut ? state.badStreak : state.badStreak + 1;
  const delta = input.timedOut ? 0 : -penaltyFor(badStreak, input.difficulty);

  return {
    state: {
      rawPoints: state.rawPoints + delta,
      goodStreak: 0, // one mistake ends the combo outright
      badStreak,
      bestStreak: state.bestStreak,
      correct: state.correct,
      wrong: state.wrong + 1,
    },
    delta,
    multiplier: 1,
    tierUp: false,
    tierDown: -delta > previousPenalty,
  };
}

/**
 * The total that counts towards the goal and the coins, floored at zero so a
 * bad run can never cost more than the points it earned. The screen shows the
 * true `rawPoints`, negative included, so a mistake is seen to cost something.
 */
export function displayPoints(state: ScoreState): number {
  return Math.max(0, state.rawPoints);
}

export function isGoalReached(
  state: ScoreState,
  settings: GameSettings,
): boolean {
  return settings.goalEnabled && displayPoints(state) >= settings.goalTarget;
}
