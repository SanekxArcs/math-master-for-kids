import type { ReactNode } from "react";
import { ToneGradients, usePaint, type Paint, type Tone } from "./paint";

/**
 * The wardrobe, drawn in the same plush light as the pets. Each accessory is
 * drawn once, around (0, 0); a species' anchor moves, turns and scales it into
 * place (see parts.tsx).
 *
 * - Hats have a rim that wraps the brow: it meets the head at x = ±30 on
 *   y = 0, dips to about y = 7 in the middle, and the hat rises above it.
 * - The headset has its cups at x = ±25 on y = 0, the band over the top.
 * - Neckwear is a band round the neck, from (±28, −4) dipping to y = 7, with
 *   anything that hangs below it. The chin covers the top of it.
 * - Glasses have their lenses at x = ±11.
 * - Back items have the middle of the shoulders at the origin, at full size.
 *   Seen from the front most of one is `behind` the pet, with only straps or
 *   a clasp in front. The horses stand side-on and get the `side` drawing,
 *   whose origin is the top of the back, and which hangs over the near flank.
 */

interface Drawing {
  tones: Record<string, Tone>;
  /** What goes over the pet. `reach` is explained on Anchor in parts.tsx. */
  front?: (paint: Paint, reach: number) => ReactNode;
  /** What the pet, or a unicorn's horn, stands in front of. */
  behind?: (paint: Paint) => ReactNode;
  /** The same pair for a pet standing side-on. */
  side?: (paint: Paint) => ReactNode;
  sideBehind?: (paint: Paint) => ReactNode;
}

export type Layer = "front" | "behind" | "side" | "sideBehind";

const GOLD: Tone = ["#fff0a3", "#fbbf24", "#c26a08"];
const RED: Tone = ["#ff8f86", "#e5343d", "#981530"];
const WHITE: Tone = ["#ffffff", "#f6f4fb", "#cdc6de"];
const SHADE = "#2b1535";
const INK = "#241a33";

/** The soft shadow a hat's rim drops on the brow. */
const RimShadow = ({ half = 31 }: { half?: number }) => (
  <path d={`M${-half} 0Q0 ${half * 0.62} ${half} 0Q0 ${half * 0.3} ${-half} 0z`} fill={SHADE} opacity="0.2" />
);

/** A band round the neck, `thick` deep, with the shadow it drops on the chest. */
function Band({ fill, thick = 7, light }: { fill: string; thick?: number; light?: string }) {
  return (
    <>
      <path d={bandPath(thick + 3)} fill={SHADE} opacity="0.18" />
      <path d={bandPath(thick)} fill={fill} />
      {light && <path d="M-25-1.5Q0 17 25-1.5" stroke={light} strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.7" />}
    </>
  );
}
const bandPath = (thick: number) =>
  `M-28-4Q0 17 28-4q2.5 ${thick * 0.45} .5 ${thick * 0.85}Q0 ${17 + thick * 1.15} -28.5 ${-4 + thick * 0.85}q-2-${thick * 0.4} .5-${thick * 0.85}z`;

/** Points along the front of the neck, `t` from 0 to 1, hanging `dip` low. */
const along = (t: number, half: number, top: number, dip: number) => ({
  x: (2 * t - 1) * half,
  y: top + 4 * t * (1 - t) * (dip - top),
});

function Flower({ x, y, size = 1, fill, turn = 0 }: { x: number; y: number; size?: number; fill: string; turn?: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn}) scale(${size})`}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse key={angle} cy="-4.4" rx="3.5" ry="4.3" fill={fill} transform={`rotate(${angle})`} />
      ))}
      <circle r="2.8" fill="#ffc93c" />
      <circle cx="-.8" cy="-.9" r="1" fill="#fff3b0" />
    </g>
  );
}

/** A five-pointed star centred on (cx, cy), point up. */
function star(cx: number, cy: number, outer: number, inner = outer * 0.48): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + r * Math.cos(angle)).toFixed(2)} ${(cy + r * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${points.join("L")}z`;
}

const FLOWER_TONES: Record<string, Tone> = {
  rose: ["#ffd0e6", "#fb7fb8", "#d64a8e"],
  sun: ["#fff6bd", "#ffd84a", "#eda21c"],
  lilac: ["#ece2ff", "#b79bfa", "#7f5fd6"],
  coral: ["#ffdccb", "#ff9a7c", "#dd5f4c"],
  leaf: ["#a6ec8b", "#46b854", "#1f7d3f"],
};

/** Both lenses of a pair of glasses, and arms that stop at the side of the head. */
function Glasses({ reach, frame, lens, bridge = "M-3.8-1.5q3.8-3.2 7.6 0", hinge = 18.3 }: {
  reach: number;
  frame: string;
  lens: (side: -1 | 1) => ReactNode;
  bridge?: string;
  /** Where the arm leaves the frame. */
  hinge?: number;
}) {
  return (
    <g>
      <path
        d={`${reach > hinge ? `M${-hinge}-2L${-reach}-3.5M${hinge}-2L${reach}-3.5` : ""}${bridge}`}
        stroke={frame}
        strokeWidth="1.9"
        fill="none"
        strokeLinecap="round"
      />
      <g transform="translate(-11 0)">{lens(-1)}</g>
      <g transform="translate(11 0)">{lens(1)}</g>
    </g>
  );
}

/** One wing, out to the right of the shoulder; mirrored for the other. */
const FairyWing = ({ paint }: { paint: Paint }) => (
  <g strokeLinejoin="round">
    <path d="M10 10C34 6 74 14 74 34 74 52 46 54 32 40 22 31 14 20 10 10z" fill={paint("lower")} stroke="#fff" strokeWidth="1.6" />
    <path d="M8 6C22-26 58-62 84-56 104-50 98-14 76 4 56 18 26 14 8 6z" fill={paint("upper")} stroke="#fff" strokeWidth="1.8" />
    <path d="M18 2C36-18 58-38 80-44M26 6C46-4 66-14 84-28M26 16c14 4 28 10 38 20" stroke="#fff" strokeWidth="1.7" fill="none" strokeLinecap="round" opacity="0.75" />
    <path d="M62-40c8-7 18-9 22-4 3 5 0 12-5 17-2-8-8-13-17-13z" fill="#fff" opacity="0.35" />
    <circle cx="82" cy="-14" r="3" fill="#fff" opacity="0.9" />
    <circle cx="72" cy="-4" r="2" fill="#fff" opacity="0.9" />
    <circle cx="62" cy="38" r="2.6" fill="#fff" opacity="0.9" />
  </g>
);

const DragonWing = ({ paint }: { paint: Paint }) => (
  <g strokeLinejoin="round">
    <path d="M8 10C20-24 48-54 78-60c10 14 16 34 18 58-8-6-16-6-22 0-2 8-4 14-6 22-8-8-16-9-22-3-4 5-6 9-8 15C28 28 14 24 8 10z" fill={paint("skin")} />
    <path d="M78-60C76-40 75-20 74-2M78-60C62-36 52-10 46 17M78-60C50-40 26-14 14 12" stroke="#14693f" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.55" />
    <path d="M8 10C18-24 46-56 78-60" stroke={paint("bone")} strokeWidth="6.5" fill="none" strokeLinecap="round" />
    <path d="M12-2C24-28 48-52 72-58" stroke="#d5ffb8" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.7" />
    <path d="M75-58c-1-7 2-12 8-14 0 6 0 11-2 16z" fill={paint("claw")} />
  </g>
);

const Mirrored = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="scale(-1 1)">{children}</g>
  </>
);

/** The hunter's sword in its sheath, lying along x with the hilt at the right. */
const Sword = ({ paint }: { paint: Paint }) => (
  <g>
    <path d="M-74-3.5Q-82 0-74 3.5z" fill={paint("gold")} />
    <rect x="-75" y="-5.5" width="106" height="11" rx="4" fill={paint("sheath")} />
    <path d="M-68-2.5H24" stroke="#d8b4ff" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
    <rect x="-70" y="-6.5" width="7" height="13" rx="2" fill={paint("gold")} />
    <rect x="22" y="-6.5" width="7" height="13" rx="2" fill={paint("gold")} />
    {[-52, -36].map((x) => <path key={x} d={star(x, 0, 4)} fill="#ffe27a" />)}
    <rect x="31" y="-12" width="6.5" height="24" rx="3.2" fill={paint("gold")} />
    <rect x="37" y="-4.5" width="27" height="9" rx="3" fill={paint("grip")} />
    <path d="M42-4l5 8M49-4l5 8M56-4l5 8" stroke="#f4a8ff" strokeWidth="1.8" />
    <circle cx="67" r="6" fill={paint("gold")} />
    <circle cx="67" r="2.6" fill="#f472d0" />
  </g>
);
const SWORD_TONES: Record<string, Tone> = {
  gold: GOLD,
  sheath: ["#b98cff", "#7c3aed", "#43189b"],
  grip: ["#6b5a8f", "#352a52", "#1a1230"],
};

const DRAWINGS: Record<string, Drawing> = {
  // ---------------------------------------------------------------- hats
  bow: {
    tones: { silk: ["#ffc3e0", "#f762a8", "#c02672"], knot: ["#ff9ccc", "#e0408c", "#a01a60"] },
    // Pinned by one ear, which also keeps it clear of a unicorn's horn.
    front: (paint) => (
      <g transform="translate(20 -9) rotate(14)">
        <path d="M-3 3l-9 12 7-1 4 5 4-14zM3 3l9 12-7-1-4 5-4-14z" fill={paint("knot")} />
        <path d="M-2-1C-9-15-27-18-28-6c-1 13 14 19 26 8zM2-1C9-15 27-18 28-6 29 7 14 13 2 2z" fill={paint("silk")} />
        <path d="M-5 0c-6-5-12-7-17-6M5 0c6-5 12-7 17-6" stroke="#b01f68" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.6" />
        <path d="M-24-8c2-4 7-5 11-3M14-11c4-2 8-1 10 1" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.65" />
        <rect x="-6" y="-7" width="12" height="14" rx="5.5" fill={paint("knot")} />
        <path d="M-2.5-4v6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
      </g>
    ),
  },
  cap: {
    tones: { cloth: ["#7fc4ff", "#2f83ee", "#1748a8"], bill: ["#ff9d8c", "#ee4444", "#a51d35"], gold: GOLD },
    front: (paint) => (
      <g>
        <RimShadow />
        <path d="M-31 1C-32-20-18-31 0-31S32-20 31 1Q0 14-31 1z" fill={paint("cloth")} />
        <path d="M0-31C-9-22-12-8-11 6M0-31C9-22 12-8 11 6" stroke="#174a9f" strokeWidth="1.4" fill="none" opacity="0.5" />
        <circle cy="-31" r="3.6" fill={paint("bill")} />
        <path d="M-27 0Q0-9 27 0 29 9 17 12 0 16-17 12-29 9-27 0z" fill={paint("bill")} />
        <path d="M-20 1Q0-5 20 1" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.55" />
        <path d={star(0, -14, 8)} fill={paint("gold")} stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
      </g>
    ),
  },
  partyHat: {
    tones: { card: ["#d9c2ff", "#9a6bf5", "#5a2bb8"], puff: ["#fffbd0", "#ffd84a", "#e59b18"], pink: ["#ffc7e2", "#fb6fb0", "#c9367f"] },
    front: (paint) => (
      <g>
        <RimShadow half={21} />
        <path d="M-21 0L-2.5-45h5L21 0Q0 12-21 0z" fill={paint("card")} />
        <path d="M-17.5-9Q0 2 15-15l3.3 8Q0 9-20.5-1.2zM-10.5-26Q0-19 7.5-33l3.5 8.5Q0-9-14-17.5z" fill={paint("pink")} />
        <path d="M-15.5-3L-5-34" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.4" />
        {[-17, -8.5, 0, 8.5, 17].map((x) => <circle key={x} cx={x} cy={5 - (x * x) / 68} r="5" fill={paint("puff")} />)}
        <circle cy="-46" r="7.5" fill={paint("puff")} />
      </g>
    ),
  },
  flowerCrown: {
    tones: FLOWER_TONES,
    front: (paint) => (
      <g>
        <RimShadow half={33} />
        <path d="M-33-3Q0 16 33-3" stroke="#2f9445" strokeWidth="4" fill="none" strokeLinecap="round" />
        {[0.02, 0.17, 0.33, 0.5, 0.67, 0.83, 0.98].map((t, i) => {
          const at = along(t, 32, -4, 6);
          return (
            <path key={t} d="M0 0C-7-3-9-10-7-15 0-13 3-7 0 0zM0 0C7-2 11 1 13 6 6 8 1 6 0 0z" fill={paint("leaf")} transform={`translate(${at.x} ${at.y}) rotate(${i * 9 - 27})`} />
          );
        })}
        {(["coral", "lilac", "sun", "rose", "lilac", "sun", "coral"] as const).map((tone, i) => {
          const at = along(i / 6, 31, -5, 5);
          return <Flower key={i} x={at.x} y={at.y} size={i === 3 ? 1.15 : i % 2 ? 0.8 : 0.95} fill={paint(tone)} turn={i * 25} />;
        })}
      </g>
    ),
  },
  santaHat: {
    tones: { felt: RED, fluff: WHITE },
    front: (paint) => (
      <g>
        <RimShadow half={33} />
        <path d="M-29 0C-28-24-14-40 8-38 30-36 45-22 46-2 38-6 33-12 27-15 30-9 31-4 29 2Q0 12-29 0z" fill={paint("felt")} />
        <path d="M27-15C22-21 14-24 7-24M-16-6c0-10 4-18 10-22" stroke="#8c1230" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.5" />
        <circle cx="46" cy="0" r="8.5" fill={paint("fluff")} />
        <path d="M-33-6c4-4 8-2 9 0 4-2 8 0 9 2 4-2 8-1 10 1 3-2 8-2 10 0 3-3 8-3 10-1 2-3 7-4 9-2 4-2 9 0 9 4 1 4-2 7-5 7-1 4-6 5-9 3-2 4-7 5-10 3-3 3-8 3-10 1-3 2-8 1-9-2-4 2-9 0-9-3-5 1-9-1-9-4-5-1-8-5-5-9z" fill={paint("fluff")} />
      </g>
    ),
  },
  cowboyHat: {
    tones: { felt: ["#e8a765", "#b06a2f", "#6d3816"], brim: ["#d8924f", "#9a5624", "#5a2c10"], gold: GOLD },
    front: (paint) => (
      <g>
        <RimShadow half={34} />
        <path d="M-51-11C-42-1-26 0 0 0S42-1 51-11C53 4 30 12 0 12S-53 4-51-11z" fill={paint("brim")} />
        <path d="M-25 2C-27-16-23-36-13-38-7-39-5-33 0-33S7-39 13-38C23-36 27-16 25 2 12 8-12 8-25 2z" fill={paint("felt")} />
        <path d="M-7-32q7 10 14 0" stroke="#6d3816" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M-25.5-7Q0 3 25.5-7L25 2Q0 11-25 2z" fill="#4a2110" />
        <path d="M-47-5C-34 7-16 9 0 9S34 7 47-5" stroke="#f1bd83" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d={star(0, 1, 7.5)} fill={paint("gold")} stroke="#a85a08" strokeWidth=".8" strokeLinejoin="round" />
      </g>
    ),
  },
  pirateHat: {
    tones: { felt: ["#6d6690", "#352f52", "#17132b"], gold: GOLD, white: WHITE },
    front: (paint) => (
      <g>
        <RimShadow half={34} />
        <path d="M-50-6C-38-10-32-34 0-37 32-34 38-10 50-6 46 8 24 12 0 12S-46 8-50-6z" fill={paint("felt")} />
        <path d="M-48-5C-36-8-30-31 0-34 30-31 36-8 48-5" stroke={GOLD[1]} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M-41 5Q0 16 41 5" stroke="#8a82b5" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.7" />
        {/* A friendly crew: a paw print where the skull would be. */}
        <g fill={paint("white")}>
          <path d="M0-13c6 0 10 6 9 10-1 5-6 3-9 3s-8 2-9-3c-1-4 3-10 9-10z" />
          <ellipse cx="-10.5" cy="-13" rx="3.2" ry="4.2" transform="rotate(-24 -10.5 -13)" />
          <ellipse cx="-3.9" cy="-19" rx="3.2" ry="4.4" />
          <ellipse cx="3.9" cy="-19" rx="3.2" ry="4.4" />
          <ellipse cx="10.5" cy="-13" rx="3.2" ry="4.2" transform="rotate(24 10.5 -13)" />
        </g>
      </g>
    ),
  },
  wizardHat: {
    tones: { felt: ["#8f86ff", "#4b3fd6", "#241a86"], brim: ["#7a70f5", "#3d32bd", "#1e1670"], gold: GOLD },
    front: (paint) => (
      <g>
        <RimShadow half={34} />
        <ellipse cy="1" rx="46" ry="10.5" fill={paint("brim")} />
        <path d="M-26 1C-19-14-14-34-2-46 8-55 25-51 28-39 20-43 13-41 12-35 14-22 20-10 26 1Q0 12-26 1z" fill={paint("felt")} />
        <path d="M12-35C7-34 3-31 0-27M19-14C13-10 7-9 1-10" stroke="#1e1670" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.5" />
        <path d="M-22-7Q0 3 21.5-7L26 1Q0 12-26 1z" fill={paint("gold")} />
        <path d={star(-3, -17, 7)} fill="#ffe27a" />
        <path d={star(9, -23, 3.6)} fill="#ffe27a" />
        <circle cx="4" cy="-36" r="1.8" fill="#ffe27a" />
        <circle cx="29" cy="-37" r="5" fill={paint("gold")} />
        <path d="M-40 1Q0 17 40 1" stroke="#b3abff" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.6" />
      </g>
    ),
  },
  crown: {
    tones: { gold: GOLD, inside: ["#d98a1e", "#b3640a", "#7c3d05"], ruby: RED, blue: ["#a9dcff", "#3b8df5", "#1a4bb0"], velvet: ["#c04a7a", "#8f1f52", "#5c0f35"] },
    behind: (paint) => (
      <g>
        <path d="M-28-1l-1-20 13 8L-7-25 0-13 7-25l9 12 13-8-1 20z" fill={paint("inside")} />
        <ellipse cy="-2" rx="27" ry="6" fill={paint("velvet")} />
      </g>
    ),
    front: (paint) => (
      <g>
        <RimShadow />
        <path d="M-29-1L-34-28-18-13-11-31 0-11 11-31 18-13 34-28 29-1Q0 15-29-1z" fill={paint("gold")} strokeLinejoin="round" />
        <path d="M-30-7Q0 9 30-7L29-1Q0 15-29-1z" fill="#c26a08" opacity="0.55" />
        <path d="M-29-10Q0 6 29-10" stroke="#fff0a3" strokeWidth="1.7" fill="none" strokeLinecap="round" />
        <path d="M-30-22l2.5 10M-11-25l-3 9" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        {([[-34, -29, "blue"], [-11, -32, "ruby"], [11, -32, "ruby"], [34, -29, "blue"]] as const).map(([x, y, tone]) => (
          <circle key={x} cx={x} cy={y} r="4" fill={paint(tone)} />
        ))}
        <path d="M0-7l5.5 6L0 6l-5.5-7z" fill={paint("ruby")} />
        <circle cx="-15" cy="-1.5" r="3.2" fill={paint("blue")} />
        <circle cx="15" cy="-1.5" r="3.2" fill={paint("blue")} />
      </g>
    ),
  },
  micHeadset: {
    tones: { band: ["#ffb3f5", "#d946ef", "#8a1aa6"], cup: ["#766a94", "#3a3054", "#1a1330"], pad: ["#ffd6fb", "#ee7df5", "#a92bc0"] },
    front: (paint, reach) => (
      <g>
        <path d="M-25-2C-26-31 26-31 25-2" stroke={paint("band")} strokeWidth="4.6" fill="none" strokeLinecap="round" />
        <path d="M-20-13C-13-24 2-25 9-22" stroke="#fff" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.6" />
        {/* The boom keeps to the cheek, so the eyes and the smile stay clear. */}
        <path d={`M25 4C25 ${reach * 0.8} 20 ${reach} 12 ${reach}`} stroke="#8d86a5" strokeWidth="1.7" fill="none" strokeLinecap="round" />
        <ellipse cx="11" cy={reach} rx="3.7" ry="2.9" fill={paint("cup")} />
        <circle cx="10" cy={reach - 1} r=".9" fill="#fff" opacity="0.7" />
        {[-1, 1].map((side) => (
          <g key={side}>
            <rect x={side * 25 - 4.7} y="-7" width="9.4" height="15" rx="4.6" fill={paint("cup")} />
            <ellipse cx={side * 25.5} cy=".5" rx="2.9" ry="4.6" fill={paint("pad")} />
          </g>
        ))}
      </g>
    ),
  },
  gat: {
    tones: { hair: ["#5d5870", "#2a2638", "#0f0d18"], amber: ["#ffe08a", "#f59e0b", "#a85408"], ruby: RED },
    // A scholar's hat of fine black horsehair: see-through brim, tall crown, beads.
    front: (paint) => (
      <g>
        <ellipse cy="1" rx="47" ry="10.5" fill={paint("hair")} opacity="0.82" />
        <path d="M-38 1Q0 14 38 1M-30-3Q0 6 30-3" stroke="#8d88a3" strokeWidth="1" fill="none" opacity="0.6" />
        <ellipse cy="1" rx="47" ry="10.5" fill="none" stroke="#0f0d18" strokeWidth="1.8" />
        <path d="M-19 0L-16-33Q0-38 16-33L19 0Q0 8-19 0z" fill={paint("hair")} />
        <path d="M-11-30L-13-6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.3" />
        <path d="M-18.5-6Q0 2 18.5-6L19 0Q0 8-19 0z" fill="#7c3aed" />
        <circle cy="0" r="3.4" fill={paint("amber")} />
        {[-1, 1].map((side) => [0, 1, 2, 3, 4].map((i) => (
          <circle key={`${side}${i}`} cx={side * (42 - i * 0.4)} cy={7 + i * 5.6} r={i === 4 ? 3.4 : 2.7} fill={paint(i % 2 ? "ruby" : "amber")} />
        )))}
      </g>
    ),
  },
  magpie: {
    tones: { black: ["#5b5f86", "#23243d", "#0c0c18"], blue: ["#8fd0ff", "#2f7df0", "#143f9c"], white: WHITE, beak: ["#ffd98a", "#f59e0b", "#b45f06"] },
    // A cheeky magpie friend perched up top, in its own tiny gat.
    front: (paint) => (
      <g transform="translate(0 5)">
        <ellipse cx="1" cy="1" rx="17" ry="3.5" fill={SHADE} opacity="0.2" />
        <path d="M-9-13L-36-6l3 5 25-4z" fill={paint("blue")} />
        <path d="M-9-14L-34-13l-1 5 26 3z" fill={paint("black")} />
        <ellipse cy="-13" rx="16" ry="13" fill={paint("black")} />
        <path d="M2-22c8 0 13 6 12 13C13-3 7 0 1 0-4 0-6-4-5-9c0-7 2-13 7-13z" fill={paint("white")} />
        <path d="M-15-15C-9-22 3-20 5-11-1-3-11-4-15-15z" fill={paint("blue")} />
        <path d="M-10-14Q-3-15 2-10M-9-11Q-4-11 0-8" stroke="#0f3180" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.7" />
        <circle cx="9" cy="-28" r="10.5" fill={paint("black")} />
        <path d="M17-30Q26-29 28-25 21-23 17-24z" fill={paint("beak")} />
        <circle cx="12.5" cy="-29" r="3.7" fill="#fff" />
        <circle cx="13.3" cy="-29" r="2.4" fill={INK} />
        <circle cx="14.1" cy="-30" r=".9" fill="#fff" />
        <path d="M-2 0v3M5 0v3" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round" />
        <g transform="translate(8 -36.5) rotate(-8)">
          <ellipse rx="14" ry="3.4" fill="#0f0d18" opacity="0.88" />
          <path d="M-6 0L-5-10Q0-12 5-10L6 0Q0 2-6 0z" fill={paint("black")} />
          <path d="M-6-2Q0 0 6-2L6 0Q0 2-6 0z" fill="#e5343d" />
        </g>
      </g>
    ),
  },

  // ---------------------------------------------------------------- neck
  bandana: {
    tones: { cloth: RED, fold: ["#ff7a78", "#cf2436", "#86102a"] },
    front: (paint) => (
      <g>
        <path d="M-25 0Q0 18 25 0 18 22 2 38 0 40-2 38-18 22-25 0z" fill={SHADE} opacity="0.18" transform="translate(0 2.5)" />
        <path d="M-26-1Q0 17 26-1 18 21 2 36 0 38-2 36-18 21-26-1z" fill={paint("cloth")} />
        <path d="M-15 13Q0 30 15 13M-3 32Q-7 24-15 16" stroke="#86102a" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.4" />
        {([[-14, 13], [-5, 17], [5, 17], [14, 13], [-8, 24], [2, 25], [9, 22], [0, 32]] as const).map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.9" fill="#fff" />
        ))}
        <Band fill={paint("fold")} thick={6} light="#ffc2bd" />
      </g>
    ),
  },
  scarf: {
    tones: { wool: ["#8ff0dc", "#22b8a0", "#0c7468"], stripe: ["#fff4c4", "#ffd257", "#e09a1e"] },
    front: (paint) => (
      <g>
        <path d="M9 8Q17 10 23 6L27 41Q19 45 12 42z" fill={SHADE} opacity="0.18" transform="translate(2 2)" />
        <path d="M9 8Q17 11 23 5L27 38Q19 42 12 39z" fill={paint("wool")} />
        <path d="M10.5 21Q18 24 24.5 19L25.2 25Q18 30 11 27zM11.6 33Q19 36 26 31L26.5 35Q19 39 12 37z" fill={paint("stripe")} />
        <path d="M13.5 40v5M17.5 41v5M21.5 40.5v5M25 39.5v5" stroke="#17988a" strokeWidth="2.4" strokeLinecap="round" />
        <path d={bandPath(16)} fill={SHADE} opacity="0.16" />
        <path d={bandPath(13)} fill={paint("wool")} />
        <path d="M-20 1.5l-2 10.5q3 2.5 6.5 3.7L-13 5zM-3 8l-1 11q4 .7 8 0L3 8z" fill={paint("stripe")} />
        <path d="M8 6Q19 5 23 0q4 7 0 13-6 6-14 5-4-5-1-12z" fill={paint("wool")} />
        <path d="M12 9q6 0 10-4M11 14q7 0 11-4" stroke="#0c7468" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.5" />
      </g>
    ),
  },
  bell: {
    tones: { strap: RED, gold: GOLD },
    front: (paint) => (
      <g>
        <Band fill={paint("strap")} thick={8} light="#ffc2bd" />
        <circle cy="21" r="11" fill={SHADE} opacity="0.18" />
        <circle cy="12" r="3.6" fill="none" stroke="#c26a08" strokeWidth="2" />
        <circle cy="19" r="10" fill={paint("gold")} />
        <path d="M-9.8 19Q0 24 9.8 19" stroke="#a85a08" strokeWidth="1.7" fill="none" />
        <circle cy="24" r="2" fill="#5a2c10" />
        <path d="M0 25v3.5" stroke="#5a2c10" strokeWidth="1.7" strokeLinecap="round" />
        <ellipse cx="-3.7" cy="13.8" rx="2.8" ry="1.8" fill="#fff" opacity="0.8" transform="rotate(-28 -3.7 13.8)" />
      </g>
    ),
  },
  bowTie: {
    tones: { silk: ["#8fc7ff", "#2f74f0", "#173c9e"], knot: ["#6aa9fb", "#1f56cc", "#112c78"] },
    front: (paint) => (
      <g>
        <Band fill={paint("knot")} thick={5} />
        <path d="M-3 13C-10 3-20 1-23 5-26 11-26 19-23 24-18 28-9 25-3 17zM3 13C10 3 20 1 23 5 26 11 26 19 23 24 18 28 9 25 3 17z" fill={SHADE} opacity="0.2" transform="translate(0 2.5)" />
        <path d="M-3 12C-10 2-20 0-23 4-26 10-26 18-23 23-18 27-9 24-3 16zM3 12C10 2 20 0 23 4 26 10 26 18 23 23 18 27 9 24 3 16z" fill={paint("silk")} />
        {([[-18, 8], [-18, 18], [-11, 13], [18, 8], [18, 18], [11, 13]] as const).map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="1.9" fill="#fff" />
        ))}
        <rect x="-5.5" y="7" width="11" height="14" rx="4.5" fill={paint("knot")} />
        <path d="M-2.5 10v6" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" opacity="0.55" />
      </g>
    ),
  },
  lei: {
    tones: FLOWER_TONES,
    front: (paint) => (
      <g>
        <path d="M-27-3Q0 49 27-3" stroke={SHADE} strokeWidth="9" fill="none" strokeLinecap="round" opacity="0.15" />
        <path d="M-27-4Q0 45 27-4" stroke={paint("leaf")} strokeWidth="6" fill="none" strokeLinecap="round" />
        {Array.from({ length: 9 }, (_, i) => {
          const at = along(i / 8, 27, -4, 21);
          return <Flower key={i} x={at.x} y={at.y} size={0.92} fill={paint((["rose", "sun", "coral", "lilac"] as const)[(i < 5 ? i : 8 - i) % 4]!)} turn={i * 31} />;
        })}
      </g>
    ),
  },
  pearls: {
    tones: { pearl: ["#ffffff", "#f7ecfb", "#c3a9d6"], drop: ["#ffe3f6", "#f59fd8", "#b8559c"], gold: GOLD },
    front: (paint) => (
      <g>
        <path d="M-27-2Q0 30 27-2" stroke={SHADE} strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.18" />
        {Array.from({ length: 13 }, (_, i) => {
          const at = along(i / 12, 27.5, -4, 11);
          return <circle key={i} cx={at.x} cy={at.y} r={2.7 + Math.sin((i / 12) * Math.PI)} fill={paint("pearl")} />;
        })}
        <path d="M-3.5 16h7l-1 4h-5z" fill={paint("gold")} />
        <path d="M0 17c5 6 7 9 7 12a7 7 0 0 1-14 0c0-3 2-6 7-12z" fill={paint("drop")} />
        <ellipse cx="-2.4" cy="27" rx="1.6" ry="2.6" fill="#fff" opacity="0.85" />
      </g>
    ),
  },
  medal: {
    tones: { blue: ["#8fc7ff", "#2f74f0", "#173c9e"], red: RED, gold: GOLD, deep: ["#ffd75a", "#f0a516", "#b86206"] },
    front: (paint) => (
      <g>
        <path d="M-24-2L-14 4 5 24-4 26zM24-2L14 4-5 24 4 26z" fill={SHADE} opacity="0.15" transform="translate(0 2.5)" />
        <path d="M24-3L13 3-6 23 4 26z" fill={paint("red")} />
        <path d="M-24-3L-13 3 6 23-4 26z" fill={paint("blue")} />
        <path d="M-18-.5L1 23.5M18-.5L-1 23.5" stroke="#fff" strokeWidth="1.8" opacity="0.75" />
        <circle cy="33" r="14" fill={SHADE} opacity="0.2" />
        <circle cy="31" r="13.5" fill={paint("gold")} />
        <circle cy="31" r="10" fill={paint("deep")} />
        <path d={star(0, 31.5, 7.6)} fill="#fff6c9" stroke="#fff6c9" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M-10.5 25a12 12 0 0 1 6-5.5" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.8" />
      </g>
    ),
  },
  goldenNecklace: {
    tones: { gold: GOLD, gem: ["#ffd6fb", "#ee5fe0", "#9a1fa0"] },
    front: (paint) => (
      <g>
        <path d="M-27-2Q0 30 27-2" stroke={SHADE} strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.18" />
        {Array.from({ length: 15 }, (_, i) => {
          const at = along(i / 14, 27.5, -4, 11);
          return <ellipse key={i} cx={at.x} cy={at.y} rx="2.9" ry="2" fill={paint("gold")} transform={`rotate(${(0.5 - i / 14) * 80} ${at.x} ${at.y})`} />;
        })}
        <path d={star(0, 26.5, 13.5, 7)} fill={SHADE} opacity="0.2" />
        <path d={star(0, 24, 12.5, 6.6)} fill={paint("gold")} stroke="#e08d10" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cy="24.5" r="4.2" fill={paint("gem")} />
        <circle cx="-1.3" cy="23" r="1.3" fill="#fff" />
      </g>
    ),
  },

  // ---------------------------------------------------------------- face
  roundGlasses: {
    tones: {},
    front: (_paint, reach) => (
      <Glasses
        reach={reach}
        frame="#7a3b1c"
        lens={() => (
          <>
            <circle r="7.3" fill="#dff4ff" fillOpacity="0.16" stroke="#7a3b1c" strokeWidth="1.7" />
            <path d="M-6.7-2.9A7.3 7.3 0 0 1-.5-7.2" stroke="#e39a5c" strokeWidth=".8" fill="none" strokeLinecap="round" />
            <path d="M2.2 5.1Q5 3.8 5.5.8" stroke="#fff" strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.85" />
          </>
        )}
      />
    ),
  },
  sunglasses: {
    tones: { lens: ["#6f6a9c", "#2f2a4a", "#120f22"] },
    front: (paint, reach) => (
      <Glasses
        reach={reach}
        frame="#17132b"
        bridge="M-3.5-3.5q3.5-2 7 0"
        hinge={18.7}
        lens={(side) => (
          <g>
            <path d="M-7.8-6.2Q0-7.6 7.8-6.2 9-1.5 6.3 3.6 4 7 0 7T-6.3 3.6Q-9-1.5-7.8-6.2z" fill={paint("lens")} stroke="#17132b" strokeWidth="1.5" strokeLinejoin="round" transform={`scale(${side} 1)`} />
            <path d="M-5.3-3.7L-2.4-4.2-4.8 1.5Q-6-1-5.3-3.7zM-.8-4.4L.4-4.5-3 3.6-3.9 2.7z" fill="#fff" opacity="0.5" />
          </g>
        )}
      />
    ),
  },
  goggles: {
    tones: { glass: ["#ffe27a", "#ff7a59", "#8a35c9"], rim: ["#ffffff", "#e9e6f5", "#a9a2c4"] },
    front: (paint, reach) => (
      <g>
        <path d={`M-18-4.5L${-reach}-5.5V1.5L-18 3.5zM18-4.5L${reach}-5.5V1.5L18 3.5z`} fill="#2f83ee" />
        <path d="M-14-8.5H14Q20.5-8.5 20.5-1.5 20 7 12 7.3 6 7.5 3.5 3.7 0 .5-3.5 3.7-6 7.5-12 7.3-20 7-20.5-1.5-20.5-8.5-14-8.5z" fill={paint("rim")} />
        <path d="M-13.5-6.5H13.5Q18.5-6.5 18.5-1.5 18 5 12 5.3 7.5 5.4 5 2 0-2.7-5 2-7.5 5.4-12 5.3-18 5-18.5-1.5-18.5-6.5-13.5-6.5z" fill={paint("glass")} />
        <path d="M-12-5L-7.5-5-11.5 3Q-15 2.5-15.5 0zM-5-5L-3-5-6-.2-7.8 1z" fill="#fff" opacity="0.5" />
      </g>
    ),
  },
  heartGlasses: {
    tones: { lens: ["#ffa3b5", "#f0325c", "#a30f3f"] },
    front: (paint, reach) => (
      <Glasses
        reach={reach}
        frame="#a30f3f"
        bridge="M-3-3.5q3-2 6 0"
        lens={() => (
          <>
            <path d="M0 8.2C-5 4.5-8.8 1-8.6-3-8.3-7.6-2.8-8.7 0-5 2.8-8.7 8.3-7.6 8.6-3 8.8 1 5 4.5 0 8.2z" fill={paint("lens")} stroke="#a30f3f" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M-6.2-2.5Q-5.8-5.3-3.3-5" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.85" />
          </>
        )}
      />
    ),
  },
  starShades: {
    tones: { lens: ["#ffc4fb", "#dd45ea", "#7c1a9e"] },
    front: (paint, reach) => (
      <Glasses
        reach={reach}
        frame="#7c1a9e"
        bridge="M-4-2q4-2.6 8 0"
        hinge={19}
        lens={() => (
          <>
            <path d={star(0, 0.4, 9.2, 5.7)} fill={paint("lens")} stroke="#7c1a9e" strokeWidth="2.2" strokeLinejoin="round" />
            <path d={star(0, 0.4, 8.6, 5.3)} fill={paint("lens")} />
            <path d="M-4-1.5L-1.2-5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
          </>
        )}
      />
    ),
  },

  // ---------------------------------------------------------------- back
  saddle: {
    tones: { leather: ["#d98f55", "#96501f", "#5a2a0e"], cloth: RED, gold: GOLD, steel: ["#ffffff", "#c3c8d6", "#7b8196"] },
    side: (paint) => (
      <g>
        <path d="M12 6Q15 34 11 50" stroke="#5a2a0e" strokeWidth="5" fill="none" />
        {/* The blanket, over the back and down the flank. */}
        <path d="M-28 5Q-14-3 2-3T28-8Q33 12 31 31 2 38-28 30-32 16-28 5z" fill={paint("cloth")} />
        <path d="M-28.5 26Q2 34 30.5 27" stroke={GOLD[1]} strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M-24 31v4M-14 33v4M-4 34v4M6 34v4M16 33v4M26 31.5v4" stroke={GOLD[1]} strokeWidth="2.2" strokeLinecap="round" />
        {/* The seat, with a raised back and a pommel. */}
        <path d="M-7 2h20q5 12 1 20-8 5-18 1-6-9-3-21z" fill={paint("leather")} />
        <path d="M-25 0Q-29-13-20-15-13-14-10-7 0-3 11-9 14-19 21-18 27-15 24-5 20 5 0 6T-25 0z" fill={paint("leather")} />
        <path d="M-19-10Q-10 0 2-1T20-12" stroke="#f3bd8a" strokeWidth="1.7" fill="none" strokeLinecap="round" opacity="0.8" />
        <circle cx="3.5" cy="16" r="2.6" fill={paint("gold")} />
        <path d="M4 20v11" stroke="#5a2a0e" strokeWidth="3.2" />
        <path d="M-2 40Q-3 30 4 30T10 40z" fill="none" stroke={paint("steel")} strokeWidth="3" strokeLinejoin="round" />
      </g>
    ),
  },
  cape: {
    tones: { silk: RED, lining: ["#d42a45", "#9d1737", "#5f0a26"], gold: GOLD },
    behind: (paint) => (
      <g>
        <path d="M-24-8C-40 8-58 38-65 61-56 66-49 61-42 65-28 70-14 67 0 67S28 70 42 65C49 61 56 66 65 61 58 38 40 8 24-8z" fill={paint("silk")} />
        <path d="M-20-6C-32 14-44 40-47 63L47 63C44 40 32 14 20-6z" fill={paint("lining")} />
        <path d="M-65 61C-56 66-49 61-42 65-28 70-14 67 0 67S28 70 42 65C49 61 56 66 65 61" stroke={GOLD[1]} strokeWidth="3.6" fill="none" strokeLinecap="round" />
        <path d="M-34 9Q-48 32-54 54M34 9Q48 32 54 54" stroke="#ffb1a8" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.6" />
      </g>
    ),
    front: (paint) => (
      <g>
        <path d="M-28-6Q0 14 28-6 34 0 33 6 20 17 0 17T-33 6Q-34 0-28-6z" fill={SHADE} opacity="0.16" transform="translate(0 2.5)" />
        <path d="M-28-6Q0 14 28-6 34 0 33 6 20 16 0 16T-33 6Q-34 0-28-6z" fill={paint("silk")} />
        <path d="M-32 6Q-20 15 0 15T32 6" stroke={GOLD[1]} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <circle cy="13" r="8" fill={paint("gold")} />
        <path d={star(0, 13.3, 5)} fill="#fff6c9" />
      </g>
    ),
    side: (paint) => (
      <g>
        <path d="M30-12C18-3 8-1-4-2-18-3-30 3-36 15-42 28-50 38-55 48-48 53-42 48-35 51-26 55-18 50-10 52 0 55 8 50 16 51 24 53 31 49 38 49 42 30 40 4 36-10z" fill={paint("silk")} />
        <path d="M-28 8Q-38 28-42 44M-14 3Q-22 26-22 46M14 0Q12 26 14 46" stroke="#7e0f2c" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.4" />
        <path d="M-55 48C-48 53-42 48-35 51-26 55-18 50-10 52 0 55 8 50 16 51 24 53 31 49 38 49" stroke={GOLD[1]} strokeWidth="3.6" fill="none" strokeLinecap="round" />
        <path d="M-32 5Q-20-1-6 0" stroke="#ffc2bd" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d={star(-4, 25, 11.5, 5.8)} fill={paint("gold")} stroke="#fff0a3" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
    ),
  },
  backpack: {
    tones: { cloth: ["#ffd98a", "#f59a23", "#b45309"], pocket: ["#8fd0ff", "#3b8df5", "#1a4bb0"], strap: ["#7fb8ff", "#2f74e0", "#173c9e"], gold: GOLD },
    behind: (paint) => (
      <g>
        <path d="M-12-14Q0-30 12-14" stroke="#1a4bb0" strokeWidth="5" fill="none" />
        <rect x="-60" y="18" width="24" height="34" rx="10" fill={paint("pocket")} />
        <rect x="36" y="18" width="24" height="34" rx="10" fill={paint("pocket")} />
        <path d="M-57 27h18M39 27h18" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        <rect x="-49" y="-18" width="98" height="76" rx="26" fill={paint("cloth")} />
        <path d="M-43 6Q-42-10-28-12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.6" />
      </g>
    ),
    front: (paint) => (
      <g>
        <path d="M-27-5C-31 8-31 22-36 34M27-5C31 8 31 22 36 34" stroke={SHADE} strokeWidth="10" fill="none" strokeLinecap="round" opacity="0.15" />
        <path d="M-26-6C-29 8-29 22-35 33M26-6C29 8 29 22 35 33" stroke={paint("strap")} strokeWidth="8.5" fill="none" strokeLinecap="round" />
        <path d="M-28 10Q0 17 28 10" stroke="#173c9e" strokeWidth="4" fill="none" />
        <rect x="-6" y="8.5" width="12" height="9.5" rx="3" fill={paint("gold")} />
      </g>
    ),
    side: (paint) => (
      <g transform="translate(-5 0)">
        <path d="M-2-2Q8 26 3 48" stroke="#173c9e" strokeWidth="5.5" fill="none" />
        <path d="M-15-33Q-7-44 2-33" stroke="#1a4bb0" strokeWidth="4.5" fill="none" />
        <rect x="-32" y="-36" width="48" height="44" rx="14" fill={paint("cloth")} />
        <path d="M-32-20Q-32-36-18-36H2Q16-36 16-20 -8-10-32-20z" fill="#ffc163" />
        <path d="M-32-19Q-8-9 16-19" stroke="#b45309" strokeWidth="1.8" fill="none" opacity="0.6" />
        <rect x="-22" y="-12" width="28" height="17" rx="6" fill={paint("pocket")} />
        <path d="M-17-6.5h18" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        <circle cx="-8" cy="-16" r="3.2" fill={paint("gold")} />
        <path d="M-26-24Q-25-31-17-32" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
      </g>
    ),
  },
  wings: {
    tones: { upper: ["#ffd9f6", "#c9a7fb", "#8a7df0"], lower: ["#d9fbff", "#8fdcf8", "#6aa8f0"] },
    behind: (paint) => <Mirrored><FairyWing paint={paint} /></Mirrored>,
    side: (paint) => <g transform="scale(-.82 .82)"><FairyWing paint={paint} /></g>,
    sideBehind: (paint) => <g transform="translate(12 -4) rotate(24) scale(-.78 .78)" opacity="0.85"><FairyWing paint={paint} /></g>,
  },
  dragonWings: {
    tones: { skin: ["#c5f7a0", "#4cc978", "#157a5c"], bone: ["#8df0a8", "#23a062", "#0d5c42"], claw: ["#ffffff", "#ffedc2", "#d9a95a"] },
    behind: (paint) => <Mirrored><DragonWing paint={paint} /></Mirrored>,
    side: (paint) => <g transform="scale(-.82 .82)"><DragonWing paint={paint} /></g>,
    sideBehind: (paint) => <g transform="translate(12 -4) rotate(24) scale(-.78 .78)"><DragonWing paint={paint} /></g>,
  },
  hunterSword: {
    tones: SWORD_TONES,
    // Slung across the back: the hilt over one shoulder, the tip by the other hip.
    behind: (paint) => <g transform="translate(4 18) rotate(-36) scale(1.12)"><Sword paint={paint} /></g>,
    front: (paint) => (
      <g>
        <path d="M27-3Q12 24-35 40" stroke={SHADE} strokeWidth="9" fill="none" opacity="0.15" transform="translate(0 2)" />
        <path d="M27-4Q12 23-35 38" stroke={paint("sheath")} strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M26-1Q11 23-32 37" stroke="#e3c8ff" strokeWidth="1.2" fill="none" strokeDasharray="3 3" opacity="0.8" />
        <path d={star(3, 22, 7)} fill={paint("gold")} stroke="#fff0a3" strokeWidth="1" strokeLinejoin="round" />
      </g>
    ),
    side: (paint) => (
      <g>
        <path d="M2-3Q12 24 6 50" stroke={paint("sheath")} strokeWidth="6.5" fill="none" />
        <g transform="translate(-4 15) scale(-1 1) rotate(-34) scale(.76)"><Sword paint={paint} /></g>
        <circle cx="8" cy="22" r="5" fill={paint("gold")} />
      </g>
    ),
  },
};

/** Hats a horn stands up out of, rather than one it would have to go through. */
export const OPEN_HATS: ReadonlySet<string> = new Set(["bow", "flowerCrown", "crown", "micHeadset"]);
/** Pointed or perching things a unicorn wears to one side of its horn. */
export const HATS_WORN_ASIDE: ReadonlySet<string> = new Set(["partyHat", "wizardHat", "magpie"]);

export function AccessoryShape({ id, layer = "front", reach = 0 }: { id: string; layer?: Layer; reach?: number | undefined }) {
  const { id: name, paint } = usePaint();
  const drawing = DRAWINGS[id];
  const draw = drawing?.[layer];
  if (!drawing || !draw) return null;
  return (
    <>
      <defs><ToneGradients id={name} tones={drawing.tones} /></defs>
      {draw(paint, reach)}
    </>
  );
}

/** How to frame each wearable slot for a shop tile, as a viewBox around the unit drawing. */
const PREVIEW_BOX = {
  hat: "-54 -58 108 78",
  neck: "-36 -10 72 58",
  face: "-25 -17 50 34",
  back: "-102 -78 204 164",
} as const;
/** Things too unlike the rest of their slot to share its frame. */
const PREVIEW_BOX_OF: Record<string, string> = {
  bow: "-15 -34 70 52",
  partyHat: "-42 -57 84 71",
  cap: "-40 -42 80 62",
  flowerCrown: "-42 -30 84 54",
  crown: "-42 -42 84 62",
  magpie: "-42 -46 76 60",
  santaHat: "-42 -46 102 68",
  micHeadset: "-34 -30 68 52",
  saddle: "-40 -28 80 84",
  cape: "-74 -22 148 98",
  backpack: "-68 -34 136 98",
  dragonWings: "-100 -80 200 126",
  wings: "-100 -66 200 126",
  hunterSword: "-76 -46 160 132",
};

/** One accessory on its own, framed for the wardrobe grid. */
export function AccessoryPreview({
  id,
  slot,
  className,
}: {
  id: string;
  slot: keyof typeof PREVIEW_BOX;
  className?: string;
}) {
  // On its own the sword is the thing to see, not the strap across it.
  const layers: Layer[] = id === "saddle" ? ["side"] : id === "hunterSword" ? ["behind"] : ["behind", "front"];
  return (
    <svg viewBox={PREVIEW_BOX_OF[id] ?? PREVIEW_BOX[slot]} className={className} aria-hidden>
      {layers.map((layer) => <AccessoryShape key={layer} id={id} layer={layer} reach={slot === "face" ? 23 : 15} />)}
    </svg>
  );
}
