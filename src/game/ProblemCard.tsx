import { Fragment, memo, useLayoutEffect, useRef, type CSSProperties } from "react";
import { Check, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/motionPreference";
import { useI18n } from "@/i18n/useI18n";
import { Burst } from "./Burst";
import type { Outcome } from "./useGame";

interface ProblemCardProps {
  questionId: number;
  prompt: string;
  answer: number;
  /** Digits typed so far on the numpad; null for multiple choice. */
  typed: string | null;
  outcome: Outcome | null;
  /** Where the tapped right answer sits on screen, so it can jump from there into the slot. */
  flyFrom: DOMRect | null;
  /** Shorter, to leave the screen to the picture hint. */
  compact?: boolean;
  /** After a miss: the board waits for a tap on the right answer. */
  waiting?: boolean;
}

const OPERATOR = /^[+−×÷]$/;

const delay = (seconds: number) => ({ animationDelay: `${seconds}s` }) as CSSProperties;

/**
 * The sum, on its own stage.
 *
 * It is written out as a full equation, `7 × 8 = ?`, and the answer lands in
 * the slot: flipped in green when the child had it, shown plainly when they
 * did not, so every question ends with the right fact on screen. On the numpad
 * the slot fills as they type, which keeps their eyes on the sum instead of on
 * a separate display box.
 *
 * A right tile's number does not just appear there: it jumps out of the tile
 * and lands in the slot, so the child sees their answer complete the sum.
 *
 * All movement is CSS or the Web Animations API on transform and opacity, so
 * it stays smooth while the main thread is busy.
 */
export const ProblemCard = memo(function ProblemCard({
  questionId,
  prompt,
  answer,
  typed,
  outcome,
  flyFrom,
  compact = false,
  waiting = false,
}: ProblemCardProps) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const tokens = prompt.split(" ");
  const verdict = outcome ? (outcome.isCorrect ? "correct" : "wrong") : null;

  return (
    <section
      data-verdict={verdict ?? undefined}
      className={cn(
        "problem-card relative flat:col-start-1 flat:row-start-3 z-10 rounded-xl border bg-card/85 px-4 shadow-[0_12px_32px_-16px_oklch(0.4_0.16_295/0.45)] backdrop-blur-md",
        compact ? "py-3 flat:py-2" : "py-8 short:py-2 flat:row-span-2 flat:self-center flat:py-2",
        verdict === "correct" && "border-correct/60 ring-4 ring-correct/20",
        verdict === "wrong" && "border-wrong/50 ring-4 ring-wrong/15",
        !verdict && "border-border/70",
      )}
    >
      <div
        className={cn(
          "relative flex items-center justify-center gap-[0.25em] font-display font-black leading-none tabular-nums tracking-tight",
          compact ? "text-4xl flat:text-3xl" : "text-[clamp(2.25rem,10vw,4.5rem)] flat:text-[clamp(2rem,5vw,3rem)]",
        )}
      >
        {/* Keyed, so the heading remounts in the same frame as the tiles and
            the two can never disagree. An exit animation here once left the
            previous question on screen above the next question's answers.

            The tokens are separate spans so each can arrive on its own beat,
            with real spaces between them so the heading still reads "7 × 8". */}
        <h1 key={questionId} className="whitespace-nowrap">
          {tokens.map((token, i) => (
            <Fragment key={i}>
              {i > 0 && " "}
              <span
                className={cn("token-in inline-block", OPERATOR.test(token) && "text-primary")}
                style={delay(i * 0.07)}
              >
                {token}
              </span>
            </Fragment>
          ))}
        </h1>

        <span className="text-muted-foreground" aria-hidden>
          =
        </span>

        <AnswerSlot
          key={`slot-${questionId}`}
          answer={answer}
          typed={typed}
          verdict={verdict}
          flyFrom={verdict === "correct" ? flyFrom : null}
        />
      </div>

      {/* The whole fact, for whoever cannot see the colours. */}
      <p className="sr-only" role="status">
        {outcome &&
          t(outcome.isCorrect ? "verdictRight" : outcome.timedOut ? "verdictTime" : "verdictWrong", {
            sum: `${prompt} = ${answer}`,
          })}
      </p>

      {/* The verdict hangs off the card's bottom edge like a badge, rather than
          holding an empty row open inside it that pushed the sum off centre. */}
      <div className="pointer-events-none absolute inset-x-0 -bottom-4 flex justify-center">
        {outcome && (
          <div
            key={`${questionId}-fb`}
            // After the landing, when the answer flew there.
            style={delay(flyFrom && outcome.isCorrect && !reduceMotion ? FLIGHT_S : 0)}
            className={cn(
              "pop-in flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border-2 bg-card px-4 font-display text-lg font-black tabular-nums shadow-md",
              outcome.isCorrect ? "border-correct/40 text-correct" : "border-wrong/35 text-wrong",
            )}
          >
            {outcome.timedOut ? (
              <Clock className="size-4" aria-hidden />
            ) : outcome.isCorrect ? (
              <Check className="size-4" strokeWidth={3.5} aria-hidden />
            ) : (
              <X className="size-4" strokeWidth={3.5} aria-hidden />
            )}
            <p>
              {outcome.timedOut
                ? t("timeUp")
                : outcome.isCorrect
                  ? `+${outcome.delta}${outcome.multiplier > 1 ? ` ×${outcome.multiplier}!` : ""}`
                  : `${outcome.delta}`}
            </p>
            {waiting && typed === null && (
              <p className="border-l-2 border-border pl-2 text-base text-foreground">
                {t("tapToGoOn", { answer })}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
});

/** How long the answer's jump from tile to slot takes. */
const FLIGHT_S = 0.55;

/**
 * Where the answer goes. A breathing "?" while the child thinks, their digits
 * as they type, and the answer itself once the question is settled.
 */
function AnswerSlot({
  answer,
  typed,
  verdict,
  flyFrom,
}: {
  answer: number;
  typed: string | null;
  verdict: "correct" | "wrong" | null;
  flyFrom: DOMRect | null;
}) {
  const typing = typed !== null && typed !== "" && !verdict;
  const reduce = useReducedMotion();
  const slot = useRef<HTMLSpanElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const flying = verdict === "correct" && flyFrom !== null && !reduce;

  /**
   * The jump, as a FLIP: the number is laid out in the slot, then sent back to
   * where the tile is and animated home along an arc. Done before paint, so it
   * is never seen sitting in the slot first. No portal or copy of the tile is
   * needed: the card sits above the tiles, so the number passes over them.
   */
  useLayoutEffect(() => {
    if (!flying || !flyFrom || !slot.current || !number.current?.animate) return;
    const to = slot.current.getBoundingClientRect();
    const dx = flyFrom.left + flyFrom.width / 2 - (to.left + to.width / 2);
    const dy = flyFrom.top + flyFrom.height / 2 - (to.top + to.height / 2);
    // The peak of the arc: a little above the straight line, like a hop.
    const peak = dy * 0.35 - 70;
    number.current.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.85)`, easing: "ease-out" },
        { transform: `translate(${dx * 0.4}px, ${peak}px) scale(1.35) rotate(-14deg)`, easing: "ease-in" },
        { transform: "none" },
      ],
      { duration: FLIGHT_S * 1000 },
    );
    // Only on arrival: it lands, and the slot takes the hit.
    slot.current.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.2)" }, { transform: "scale(0.95)" }, { transform: "scale(1)" }],
      { duration: 350, delay: FLIGHT_S * 1000 },
    );
  }, [flying, flyFrom]);

  return (
    <span
      ref={slot}
      className={cn(
        "relative inline-flex min-w-[1.5em] items-center justify-center rounded-2xl border-[3px] px-[0.2em] py-[0.08em] transition-colors duration-200",
        verdict === "correct" && "border-correct bg-correct text-correct-foreground",
        verdict === "wrong" && "border-correct border-dashed bg-correct/10 text-correct",
        !verdict && "border-dashed border-primary/40 bg-primary/5 text-primary",
      )}
      // The slot turns green as the number lands, not as it takes off.
      style={{ transitionDelay: flying ? `${FLIGHT_S * 0.85}s` : "0s" }}
      // On the numpad this is the display, so it has to be heard as it fills.
      {...(typed !== null && !verdict ? { "aria-live": "polite" as const } : { "aria-hidden": true })}
    >
      {verdict ? (
        flying ? (
          // Coloured in flight like the tile it left, until the slot turns
          // green under it.
          <span ref={number} className="relative z-20 inline-block">
            {answer}
          </span>
        ) : (
          <span className="pop-in inline-block">{answer}</span>
        )
      ) : typing ? (
        <span className="inline-flex items-center">
          {typed}
          <span className="loop-blink ml-0.5 inline-block h-[0.8em] w-[0.08em] rounded-full bg-primary" aria-hidden />
        </span>
      ) : (
        <span className="loop-breathe inline-block opacity-60">?</span>
      )}
      {verdict === "correct" && <Burst distance={64} delay={flying ? FLIGHT_S : 0} />}
    </span>
  );
}
