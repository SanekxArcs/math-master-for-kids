import { memo, useRef, type CSSProperties } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/useI18n";
import { Burst } from "./Burst";

interface OptionGridProps {
  /** Bumped per question: what re-paints the tiles and drops the new numbers in. */
  questionId: number;
  options: number[];
  answer: number;
  hidden: number[];
  revealed: boolean;
  chosen: number | null;
  /** One short row, to leave the screen to the picture hint. */
  compact?: boolean;
  /** `from` is where the tapped tile is, so the answer can fly out of it. */
  onPick: (value: number, from: DOMRect) => void;
  /** Set after a miss: the right tile waits for a tap before the game goes on. */
  onNext?: (() => void) | undefined;
}

type TileState = "correct" | "wrong" | "dim" | "hidden" | undefined;

const HUES = 6;

/**
 * How far the palette turns for a question. The step between one question and
 * the next is 1..5 places, never a whole turn, so every tile is guaranteed
 * a new colour, and the varying step keeps the pattern from feeling mechanical.
 * Closed form of summing `1 + (k % 5)` for k = 1..q.
 */
function paletteShift(questionId: number): number {
  const q = Math.max(0, questionId);
  const r = q % 5;
  return (q + 10 * Math.floor(q / 5) + (r * (r + 1)) / 2) % HUES;
}

/**
 * The answers, as chunky candy tiles in their own colours. The look and every
 * movement live in `.answer-tile` in index.css: this is the one part of the
 * screen that changes on every question, and an old tablet can only keep up
 * with animations the compositor runs by itself.
 *
 * Nothing but the number goes inside a tile as text, the badge and sparks are
 * icons and shapes, so a tile's text is always exactly its value.
 *
 * The tiles stay mounted from question to question; the numbers swap in the
 * same frame as the sum, never after it.
 */
export const OptionGrid = memo(function OptionGrid({
  questionId,
  options,
  answer,
  hidden,
  revealed,
  chosen,
  compact = false,
  onPick,
  onNext,
}: OptionGridProps) {
  const { t } = useI18n();
  const shift = paletteShift(questionId);
  const firstQuestion = useRef(questionId);

  return (
    <div
      className={cn(
        "grid",
        compact
          ? options.length > 4
            ? "grid-cols-6 gap-1.5 sm:gap-2.5 flat:[@media(min-height:340px)]:grid-cols-3 flat:gap-y-3"
            : "grid-cols-4 gap-2.5"
          : "grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-5 short:gap-y-3 wide:gap-y-4 flat:h-full flat:w-full flat:auto-rows-fr flat:gap-3 flat:pb-1.5",
        !compact && (options.length > 2 ? "flat:max-h-80" : "flat:max-h-40"),
      )}
    >
      {options.map((value, index) => {
        const isHidden = hidden.includes(index);
        const isAnswer = value === answer;
        const isChosen = chosen === value;

        const state: TileState = revealed
          ? isAnswer
            ? "correct"
            : isChosen
              ? "wrong"
              : "dim"
          : isHidden
            ? "hidden"
            : undefined;
        const goesOn = isAnswer && onNext !== undefined;

        return (
          <button
            key={index}
            type="button"
            disabled={(revealed && !goesOn) || isHidden}
            onClick={(event) =>
              goesOn ? onNext() : onPick(value, event.currentTarget.getBoundingClientRect())
            }
            aria-label={goesOn ? t("tapToGoOn", { answer: value }) : t("answerN", { value })}
            data-state={state}
            data-next={goesOn || undefined}
            // Dealt in like cards, one after another, when the board first opens.
            data-deal={questionId === firstQuestion.current || undefined}
            className={cn(
              "answer-tile font-display font-black tabular-nums disabled:cursor-default",
              compact
                ? "min-h-14 px-0 py-2 text-2xl"
                : options.length > 4
                  ? "py-7 text-4xl sm:py-9 sm:text-5xl short:min-h-[max(3.75rem,11dvh)] short:py-2 wide:py-4 wide:text-4xl flat:py-2 flat:text-4xl"
                  : "py-7 text-4xl sm:py-9 sm:text-5xl wide:py-7 flat:py-2",
            )}
            style={
              {
                "--tile": `var(--option-${(index + shift) % HUES})`,
                // The numbers drop in across the grid as a wave, not all at once.
                "--stagger": `${index * 0.05}s`,
              } as CSSProperties
            }
          >
            <span key={questionId} className="tile-number relative inline-block">
              {value}
            </span>

            {(state === "correct" || state === "wrong") && (
              <span
                className={cn(
                  "tile-badge absolute -right-2 -top-2 flex size-8 items-center justify-center rounded-full border-[3px] border-card shadow-md",
                  state === "correct" ? "bg-correct text-correct-foreground" : "bg-wrong text-wrong-foreground",
                )}
                aria-hidden
              >
                {state === "correct" ? (
                  <Check className="size-4" strokeWidth={4} />
                ) : (
                  <X className="size-4" strokeWidth={4} />
                )}
              </span>
            )}

            {/* Sparks only off the tile the child actually tapped. */}
            {state === "correct" && isChosen && <Burst distance={80} />}
          </button>
        );
      })}
    </div>
  );
});
