import { useId, type ReactNode } from "react";
import type { Mood } from "@/engine";
import { Thermometer, origin } from "./parts";

/**
 * What makes the six pets one family of plush toys: the same light, the same
 * eyes, the same way of smiling.
 *
 * The light comes from the top left. A `coat` gradient is sized to whatever
 * shape it fills, so every paw, ear and belly is rounded by it on its own.
 * Soft shadows are gradients that fade out, never SVG filters: a blur is
 * redrawn on every frame of an animation, and an old tablet cannot afford it.
 */

/** Light, middle and shaded tones of one material. */
export type Tone = readonly [light: string, base: string, dark: string];

export type Paint = (name: string) => string;

/** Names gradients per drawing, so an avatar and a scene can share a page. */
export function usePaint(): { id: (name: string) => string; paint: Paint } {
  const uid = useId();
  const id = (name: string) => `pet-${uid}-${name}`;
  return { id, paint: (name) => `url(#${id(name)})` };
}

export function PlushPaints({ id, tones, iris }: { id: (name: string) => string; tones: Record<string, Tone>; iris: Tone }) {
  return (
    <defs>
      {Object.entries(tones).map(([name, [light, base, dark]]) => (
        <radialGradient key={name} id={id(name)} cx="0.36" cy="0.2" r="0.92">
          <stop stopColor={light} />
          <stop offset="0.48" stopColor={base} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      ))}
      <linearGradient id={id("iris")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.1" stopColor={iris[2]} />
        <stop offset="0.55" stopColor={iris[1]} />
        <stop offset="1" stopColor={iris[0]} />
      </linearGradient>
      <radialGradient id={id("shade")}>
        <stop stopColor="#2b1535" stopOpacity="0.42" />
        <stop offset="0.55" stopColor="#2b1535" stopOpacity="0.2" />
        <stop offset="1" stopColor="#2b1535" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("glow")}>
        <stop stopColor="#fff" stopOpacity="0.75" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("blush")}>
        <stop stopColor="#ff6f7d" stopOpacity="0.62" />
        <stop offset="1" stopColor="#ff6f7d" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("queasy")}>
        <stop stopColor="#6fbf5f" stopOpacity="0.7" />
        <stop offset="1" stopColor="#6fbf5f" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={id("mouth")} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#5b1626" />
        <stop offset="1" stopColor="#a33a4a" />
      </linearGradient>
      {/* What a lid leaves of the eye: slanting outwards when unhappy, pushed up from below by a smile. */}
      <clipPath id={id("lid-left")}><path d="M-12 .8Q1-6.4 12-5.7V13h-24z" /></clipPath>
      <clipPath id={id("lid-right")}><path d="M12 .8Q-1-6.4-12-5.7V13h24z" /></clipPath>
      <clipPath id={id("smile")}><path d="M-12-14h24V8.200Q0 3.6-12 8.200z" /></clipPath>
    </defs>
  );
}

/** Draws something on both sides of a front-facing pet. */
export function Both({ axis = 100, children }: { axis?: number; children: ReactNode }) {
  return (
    <>
      {children}
      <g transform={`translate(${axis * 2} 0) scale(-1 1)`}>{children}</g>
    </>
  );
}

export function GroundShadow({ paint, x = 100, rx = 66 }: { paint: Paint; x?: number; rx?: number }) {
  return <ellipse className="pet-shadow" style={origin(x, 181)} cx={x} cy="181" rx={rx} ry="10" fill={paint("shade")} />;
}

const INK = "#1d0f16";

/** The eyes are open unless the pet sleeps, wherever it does that. */
const shut = (mood: Mood) => mood === "asleep" || mood === "gone";

/**
 * A pair of big glossy eyes. `gap` is from the middle of the face to the
 * middle of an eye.
 */
export function PlushEyes({
  x = 100,
  y,
  gap,
  size = 1,
  mood,
  paint,
  lashes = false,
}: {
  x?: number;
  y: number;
  gap: number;
  size?: number;
  mood: Mood;
  paint: Paint;
  lashes?: boolean;
}) {
  return (
    <>
      {([-1, 1] as const).map((side) => (
        <g key={side} transform={`translate(${x + side * gap} ${y}) scale(${size})`}>
          {shut(mood) ? (
            <g stroke={INK} fill="none" strokeLinecap="round">
              <path d="M-8.5 0q8.5 7.5 17 0" strokeWidth="2.8" />
              <path d={side < 0 ? "M-7.4 2l-2.6 2.6M-3.4 4.2l-1.4 3" : "M7.4 2l2.6 2.6M3.4 4.2l1.4 3"} strokeWidth="1.8" />
            </g>
          ) : (
            <OpenEye mood={mood} side={side} paint={paint} lashes={lashes} />
          )}
        </g>
      ))}
    </>
  );
}

function OpenEye({ mood, side, paint, lashes }: { mood: Mood; side: -1 | 1; paint: Paint; lashes: boolean }) {
  const droopy = mood === "sad" || mood === "sick";
  // Looking up at whoever holds the food; looking down when sad.
  const look = mood === "hungry" ? -1.8 : droopy ? 1.4 : 0;
  const mirror = side > 0 ? "scale(-1 1)" : undefined;
  const clip = droopy ? paint(side < 0 ? "lid-left" : "lid-right") : mood === "happy" ? paint("smile") : undefined;
  return (
    <g className="pet-eye" style={origin(0, 0)}>
      <g clipPath={clip}>
      <ellipse rx="9.6" ry="11.2" fill={INK} />
      <ellipse cy={1 + look * 0.5} rx="8.1" ry="9.2" fill={paint("iris")} />
      <ellipse cx={side * -0.5} cy={look} rx="4.9" ry="6" fill={INK} />
      {/* Light coming through the bottom of the iris. */}
      <path d="M-5.6 5.2q5.6 6 11.2 0-5.6 2.4-11.2 0z" fill="#fff" opacity="0.45" />
      <ellipse cx="3" cy={-4.6 + look * 0.4} rx="3.5" ry="3.9" fill="#fff" />
      <circle cx="-3.4" cy={3.6 + look * 0.4} r="1.7" fill="#fff" opacity="0.9" />
      {mood === "happy" && <circle cx="-3" cy="-4.8" r="1.3" fill="#fff" opacity="0.9" />}
      </g>
      <g transform={mirror}>
        {mood === "happy" && <path d="M-6.5 6.300Q0 4.6 6.5 6.3" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />}
        {droopy && <path d="M-10.6 0Q1-6.4 10-5.7" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
        {!droopy && <path d="M-9.8-3.4C-8-12.4 7-13 9.4-4.6" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
        {lashes && !droopy && <path d="M-9.4-4.6l-4-2.4M-7.2-8.4l-3-3.6" stroke={INK} strokeWidth="1.9" fill="none" strokeLinecap="round" />}
      </g>
    </g>
  );
}

/** Short brows that say worried, or raise a little in delight. */
export function Brows({ x = 100, y, gap, mood, color }: { x?: number; y: number; gap: number; mood: Mood; color: string }) {
  if (shut(mood) || mood === "vacation") return null;
  const worried = mood === "sad" || mood === "sick" || mood === "hungry";
  const up = mood === "happy" ? y - 2.5 : y;
  return (
    <Both axis={x}>
      <path
        d={worried ? `M${x - gap - 6} ${up + 2.5}q6-1 11-5.5` : `M${x - gap - 5.5} ${up}q5-4 10.5-1`}
        stroke={color}
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
    </Both>
  );
}

export function Cheeks({ x = 100, y, gap, mood, paint, size = 1 }: { x?: number; y: number; gap: number; mood: Mood; paint: Paint; size?: number }) {
  if (mood === "gone") return null;
  const fill = paint(mood === "sick" ? "queasy" : "blush");
  return (
    <>
      <ellipse cx={x - gap} cy={y} rx={10 * size} ry={7 * size} fill={fill} />
      <ellipse cx={x + gap} cy={y} rx={10 * size} ry={7 * size} fill={fill} />
    </>
  );
}

/** A mouth in every mood, hanging from (x, y), the bottom of the nose. */
export function PlushMouth({
  x = 100,
  y,
  mood,
  paint,
  color,
  width = 9,
  teeth,
  philtrum = 3.5,
}: {
  x?: number;
  y: number;
  mood: Mood;
  paint: Paint;
  color: string;
  /** Half the width of a wide-open smile. */
  width?: number;
  teeth?: "buck" | "fangs";
  /** Length of the line from the nose to the lips; 0 for a horse. */
  philtrum?: number;
}) {
  const w = width;
  const line = { stroke: color, strokeWidth: 2.2, fill: "none", strokeLinecap: "round" } as const;
  const lip = philtrum > 0 ? <path d={`M0 0v${philtrum}`} {...line} /> : null;
  const buck = <path d={`M-3.4 ${philtrum}h6.8v3.4a1.7 1.7 0 0 1-3.4 0 1.7 1.7 0 0 1-3.4 0z`} fill="#fff" stroke="#e4d6d6" strokeWidth="0.6" />;
  const shape = () => {
    switch (mood) {
      case "happy":
        return (
          <g transform={`translate(0 ${philtrum - 0.5})`}>
            <path d={`M${-w} 0Q0 4 ${w} 0C${w * 0.95} ${w * 1.35} ${-w * 0.95} ${w * 1.35} ${-w} 0z`} fill={paint("mouth")} />
            <ellipse cy={w * 0.82} rx={w * 0.52} ry={w * 0.26} fill="#ff8fa0" />
            {teeth === "fangs" && <path d={`M${-w * 0.72} 1l1.7 4 2.2-3.2zM${w * 0.72} 1l-1.7 4-2.2-3.2z`} fill="#fff" />}
            {teeth === "buck" && <path d="M-3.4 1.6h6.8v3a1.7 1.7 0 0 1-3.4 0 1.7 1.7 0 0 1-3.4 0z" fill="#fff" />}
            <path d={`M${-w - 1}-.6Q0 4 ${w + 1}-.6`} {...line} />
          </g>
        );
      case "hungry":
        return (
          <>
            <ellipse cy={philtrum + 3.6} rx="4" ry="4.8" fill={paint("mouth")} />
            <path d={`M${w * 0.62} ${philtrum + 1.5}s-2.8 4.4-1.4 6.6c1.4 1.8 3.6.8 3.3-1.4-.3-2.2-1.9-5.2-1.9-5.2z`} fill="#bfe6ff" stroke="#7cc4f5" strokeWidth="0.7" />
          </>
        );
      case "sad":
        return <path d={`M${-w * 0.75} ${philtrum + 5}q${w * 0.75}-7 ${w * 1.5} 0`} {...line} />;
      case "sick":
        return (
          <>
            <path d={`M${-w * 0.8} ${philtrum + 3}q${w * 0.4}-4 ${w * 0.8} 0t${w * 0.8} 0`} {...line} />
            <Thermometer x={5} y={philtrum + 3} />
          </>
        );
      case "gone":
        return <path d={`M${-w * 0.5} ${philtrum + 2}h${w}`} {...line} />;
      default:
        return (
          <>
            {teeth === "buck" && buck}
            <path d={`M0 ${philtrum}q${-w * 0.42} ${w * 0.55} ${-w * 0.95} ${w * 0.06}M0 ${philtrum}q${w * 0.42} ${w * 0.55} ${w * 0.95} ${w * 0.06}`} {...line} />
          </>
        );
    }
  };
  return (
    <g transform={`translate(${x} ${y})`}>
      {lip}
      {shape()}
    </g>
  );
}

/** A round paw seen from the front. */
export function Paw({ x, y, rx = 13, ry = 8.5, fill, line }: { x: number; y: number; rx?: number; ry?: number; fill: string; line: string }) {
  return (
    <>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={fill} />
      <path d={`M${x - rx * 0.33} ${y + 1}v${ry * 0.6}M${x + rx * 0.33} ${y + 1}v${ry * 0.6}`} stroke={line} strokeWidth="1.8" strokeLinecap="round" />
    </>
  );
}
