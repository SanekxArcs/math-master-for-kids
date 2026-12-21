import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/useI18n";

interface TimerBarProps {
  /** Epoch ms the question was asked. */
  askedAt: number;
  seconds: number;
  running: boolean;
  className?: string;
}

const TICK_MS = 250;

/**
 * A few updates per second, using the real deadline so a busy tablet cannot
 * make the countdown drift. In between, a linear transition on transform keeps
 * the bar gliding without any work on the main thread.
 *
 * Calm, then warm, then urgent: the colour tells the child how much time is
 * left without them having to judge a bar's length mid-sum.
 */
export function TimerBar({ askedAt, seconds, running, className }: TimerBarProps) {
  const { t } = useI18n();
  const [fraction, setFraction] = useState(1);

  useEffect(() => {
    if (!running) return;

    const total = seconds * 1000;
    const tick = () => {
      const remaining = Math.max(0, askedAt + total - Date.now());
      setFraction(total > 0 ? Math.min(1, remaining / total) : 0);
      if (remaining <= 0) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, TICK_MS);
    tick();

    return () => window.clearInterval(timer);
  }, [askedAt, seconds, running]);

  const urgent = fraction < 0.25;
  const warm = fraction < 0.5;

  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden bg-muted", className)}
      role="timer"
      aria-label={t("timeRemaining")}
    >
      <div
        className={cn("h-full rounded-r-full", urgent ? "bg-wrong" : warm ? "bg-combo" : "bg-primary")}
        style={{
          transform: `scaleX(${Math.max(0, fraction)})`,
          transformOrigin: "left",
          transition: `transform ${TICK_MS}ms linear`,
        }}
      />
    </div>
  );
}
