import type { CSSProperties } from "react";
import type { Mood, Slot, Worn } from "@/engine";
import { AccessoryShape, type Layer } from "./accessories";

/**
 * The pieces every species is drawn from, and the contract between them.
 *
 * A species component returns the contents of a 200×200 box (PetArt owns the
 * <svg> around it) and follows three rules:
 *
 * 1. Moving parts carry one of the class names animated in pet-art.css
 *    (`pet-bob`, `pet-body`, `pet-head`, `pet-tail`, `pet-eye`, `pet-ear`, …)
 *    and say where they pivot with `origin(x, y)` — a point in the drawing's
 *    own coordinates, so the numbers can be read off the shapes around them.
 * 2. A moving part never carries an SVG `transform` attribute of its own: the
 *    CSS animation replaces it. Anything that needs placing is wrapped in a
 *    <g> that does the placing.
 * 3. Accessories go on with <Wear>, inside the part they should move with —
 *    a hat inside the head, so it nods with it.
 */

export interface SpeciesArtProps {
  mood: Mood;
  /** Mud splats, 0–4. */
  mud: number;
  worn: Worn;
}

/** Where an accessory sits on a species, as a transform of its unit drawing. */
export interface Anchor {
  x: number;
  y: number;
  rotate?: number;
  scale?: number;
  /**
   * How far the part that adjusts has to reach, in the drawing's own units:
   * out to the side of the head for the arms of glasses, down to the mouth for
   * the headset's microphone.
   */
  reach?: number;
}

export function origin(x: number, y: number): CSSProperties {
  return { transformOrigin: `${x}px ${y}px` };
}

export const MUD = "#6b4423";
export const TEAR = "#60a5fa";

export function placed(at: Anchor): string {
  return `translate(${at.x} ${at.y}) rotate(${at.rotate ?? 0}) scale(${at.scale ?? 1})`;
}

/**
 * One layer of an accessory from the wardrobe, if one is worn in this slot.
 * What sits behind the pet, or behind a horn, is a layer of its own.
 */
export function Wear({ slot, worn, at, layer = "front" }: { slot: Exclude<Slot, "home">; worn: Worn; at: Anchor; layer?: Layer }) {
  const id = worn[slot];
  if (!id) return null;
  return (
    <g transform={placed(at)} data-worn={id} data-layer={layer}>
      <AccessoryShape id={id} layer={layer} reach={at.reach} />
    </g>
  );
}

/** One splat per quarter of cleanliness lost, where the species says they land. */
export function MudSplats({ spots, count }: { spots: readonly string[]; count: number }) {
  return (
    <>
      {spots.slice(0, Math.max(0, Math.min(4, count))).map((d) => (
        <path key={d} d={d} fill={MUD} opacity="0.8" />
      ))}
    </>
  );
}

/** Three z's drifting up and away, one after another. */
export function Zzz({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="#8b7cf6" fontWeight="900" fontFamily="system-ui, sans-serif">
      {[0, 1, 2].map((i) => (
        <text
          key={i}
          className="pet-z"
          x={i * 8}
          y={-i * 11}
          style={{ animationDelay: `${i * 0.9}s` }}
          fontSize={14 + i * 5}
        >
          z
        </text>
      ))}
    </g>
  );
}

/** The vet's sign over a pet that is staying at the clinic. */
export function VetSign({ x, y }: { x: number; y: number }) {
  return (
    <g className="pet-vet" style={origin(x, y)}>
      <circle cx={x} cy={y + 2} r="11" fill="#fff" stroke="#ef4444" strokeWidth="2.5" />
      <path d={`M${x} ${y - 4}v12M${x - 6} ${y + 2}h12`} stroke="#ef4444" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

/** A tear running down from just under an eye. */
export function Tear({ x, y }: { x: number; y: number }) {
  return (
    <path
      className="pet-tear"
      d={`M${x} ${y}c0 0-4 6-2 9 2 2.5 5 1 4.5-2-.5-3-2.5-7-2.5-7z`}
      fill={TEAR}
    />
  );
}

/** A tummy rumbling, drawn as two wavy lines under the belly. */
export function Rumble({ x, y, color = "#6b3a22" }: { x: number; y: number; color?: string }) {
  return (
    <g className="pet-rumble" style={origin(x + 9, y + 3)} stroke={color} strokeWidth="2" fill="none" strokeLinecap="round">
      <path d={`M${x} ${y}c3-3 6 3 9 0s6 3 9 0`} />
      <path d={`M${x + 4} ${y + 6}c3-3 6 3 9 0`} />
    </g>
  );
}

const STAR = "M0-7l1.8 5.2L7 0l-5.2 1.8L0 7l-1.8-5.2L-7 0l5.2-1.8z";

/** Twinkles around a happy pet. Each point is [x, y, delay in seconds]. */
export function Sparkles({ points, color = "#fbbf24" }: { points: readonly (readonly [number, number, number])[]; color?: string }) {
  return (
    <>
      {points.map(([x, y, delay]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <path className="pet-sparkle" style={{ animationDelay: `${delay}s` }} d={STAR} fill={color} />
        </g>
      ))}
    </>
  );
}

/** A thermometer poking out of a poorly mouth, pointing along +x from (x, y). */
export function Thermometer({ x, y, flip = false }: { x: number; y: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})${flip ? " scale(-1 1)" : ""}`}>
      <rect x="0" y="-1.8" width="15" height="3.6" rx="1.8" fill="#fff" stroke="#cbd5e1" strokeWidth="0.8" />
      <circle cx="15" cy="0" r="2.6" fill="#ef4444" />
    </g>
  );
}
