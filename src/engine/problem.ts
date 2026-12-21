import { randInt, pick, type Rng } from "./rng.ts";
import type { FactChoice } from "./mastery.ts";
import type { AnswerMode, Difficulty, GameSettings, Op, Problem, Question } from "./types.ts";

const OPTION_COUNT: Record<Difficulty, number> = {
  easy: 2,
  medium: 4,
  hard: 6,
  expert: 0,
};

export function optionCount(difficulty: Difficulty): number {
  return OPTION_COUNT[difficulty];
}

export function answerMode(difficulty: Difficulty): AnswerMode {
  return difficulty === "expert" ? "type" : "choice";
}

/** How many tiles 50:50 removes. Always leaves the answer plus an equal number
 *  of decoys, so Hard drops to three. Easy has no 50:50: taking one of its two
 *  tiles away would leave only the answer. */
export function halfHalfRemoves(difficulty: Difficulty): number {
  const n = optionCount(difficulty);
  return n <= 2 ? 0 : Math.floor(n / 2);
}

function operandRange(settings: GameSettings, which: 1 | 2): [number, number] {
  const limit = which === 1 ? settings.limit1 : settings.limit2;
  const min = settings.includeZeroOne ? 0 : 2;
  // A limit below the floor would otherwise produce operands above the limit,
  // or a reversed range that throws. Clamp instead of trusting the input.
  const max = Math.max(min, Math.floor(limit));
  return [min, max];
}

/** Numbers to 20 are the first subtraction table, so 15 - 7 belongs even with limits of 9. */
const SUB_WITHIN = 20;

/**
 * Subtraction is asked as the way back from an addition: a sum, minus one of
 * its parts. Two operands drawn from 2..9 could never make 15 - 7, and half of
 * what they did make had an answer of 0, 1 or 2.
 *
 * Limits above twenty stay a ceiling on the number taken from.
 */
export function subtractionBounds(settings: GameSettings) {
  const [min, max1] = operandRange(settings, 1);
  const [, max2] = operandRange(settings, 2);
  const cap = Math.max(max1, max2, Math.min(SUB_WITHIN, max1 + max2), min * 2);
  return {
    min,
    /** The largest number that can be taken away. */
    maxB: Math.min(max2, cap - min),
    /** The largest number to take `b` from. */
    maxA: (b: number) => Math.min(cap, max1 + b),
  };
}

export function generateProblem(settings: GameSettings, rng: Rng): Problem {
  const op: Op = settings.ops.length > 0 ? pick(rng, settings.ops) : "add";
  const [min1, max1] = operandRange(settings, 1);
  const [min2, max2] = operandRange(settings, 2);
  if (op === "sub") {
    const { min, maxB, maxA } = subtractionBounds(settings);
    const b = randInt(rng, min, maxB);
    return buildProblem({ op, a: randInt(rng, b + min, maxA(b)), b });
  }
  return buildProblem({
    op,
    a: randInt(rng, min1, max1),
    b: randInt(rng, min2, max2),
  });
}

/**
 * Turns a chosen fact into the question as it will be shown.
 *
 * `factA`/`factB` always come back unchanged, so the answer lands in the same
 * grid cell however it was asked.
 */
export function buildProblem(choice: FactChoice): Problem {
  const { op } = choice;
  let { a, b } = choice;

  switch (op) {
    case "add":
      return { op, a, b, factA: a, factB: b, prompt: `${a} + ${b}`, answer: a + b, hint: null };

    case "sub": {
      // Keep the result non-negative: a 7-year-old has not met negatives yet.
      if (a < b) [a, b] = [b, a];
      return { op, a, b, factA: a, factB: b, prompt: `${a} − ${b}`, answer: a - b, hint: null };
    }

    case "mul":
      return {
        op,
        a,
        b,
        factA: a,
        factB: b,
        prompt: `${a} × ${b}`,
        answer: a * b,
        hint: { groups: b, perGroup: a },
      };

    case "div": {
      // Built from a known product so the division is always exact.
      // b is the divisor, so it can never be 0 even when 0/1 are enabled.
      if (b === 0) b = 1;
      const product = a * b;
      return {
        op,
        a: product,
        b,
        factA: a,
        factB: b,
        prompt: `${product} ÷ ${b}`,
        answer: a,
        hint: { groups: b, perGroup: a },
      };
    }
  }
}

/**
 * Could this question have been asked under these settings?
 *
 * Two callers, one question. A reload restores the question that was on screen,
 * and a settings change arrives mid-round: both need to know whether what is
 * there still belongs there. Anything the answer does not depend on — the
 * timer, the goal, the sound — deliberately does not appear here, so a parent
 * turning the sound off does not throw away the round in progress.
 */
export function questionFitsSettings(question: Question, settings: GameSettings): boolean {
  const { problem, options, mode } = question;

  if (mode !== answerMode(settings.difficulty)) return false;
  if (mode === "choice") {
    if (options.length !== optionCount(settings.difficulty)) return false;
    // A tile set without the answer in it cannot be answered at all; this is
    // the one thing storage can hand back that would strand the child.
    if (!options.includes(problem.answer)) return false;
  }
  if (!settings.ops.includes(problem.op)) return false;
  if (problem.op === "sub") {
    const { min, maxB, maxA } = subtractionBounds(settings);
    const { factA: a, factB: b } = problem;
    return b >= min && b <= maxB && a - b >= min && a <= maxA(b);
  }

  // The fact, not the display: "28 ÷ 7" is inside a 9×9 table even though 28
  // is not. Both limits are pooled rather than matched to their own operand,
  // because division shows a product — pairing them up would reject questions
  // that are perfectly legal.
  const [min1, max1] = operandRange(settings, 1);
  const [min2, max2] = operandRange(settings, 2);
  const min = Math.min(min1, min2);
  const max = Math.max(max1, max2);
  return [problem.factA, problem.factB].every((value) => value >= min && value <= max);
}
