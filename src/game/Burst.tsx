import type { CSSProperties } from "react";
import { isLite } from "@/lib/lite";
import { useReducedMotion } from "@/lib/motionPreference";

const COLORS = ["#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#60a5fa"];

/**
 * A ring of sparks thrown off whatever it sits in: the tile a right answer was
 * tapped on, the slot the answer lands in. Local and small on purpose: the
 * full-screen confetti is saved for combo tiers and wins, so it keeps meaning
 * something.
 *
 * Plain CSS (`.spark` in index.css), so the compositor moves the sparks and
 * the main thread is free for the next tap. Mount it with a fresh key to fire
 * it again.
 */
export function Burst({ distance = 56, delay = 0 }: { distance?: number; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const count = isLite() ? 6 : 10;

  return (
    <span
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
      aria-hidden
    >
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.3;
        const reach = distance * (i % 2 ? 0.75 : 1);
        return (
          <span
            key={i}
            className="spark absolute size-2 rounded-full"
            style={
              {
                backgroundColor: COLORS[i % COLORS.length],
                "--dx": `${(Math.cos(angle) * reach).toFixed(1)}px`,
                "--dy": `${(Math.sin(angle) * reach).toFixed(1)}px`,
                animationDelay: `${delay}s`,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}
