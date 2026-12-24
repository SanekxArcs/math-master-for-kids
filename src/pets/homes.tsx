import type { ReactNode } from "react";
import { ToneGradients, usePaint, type Paint, type Tone } from "./art/paint";

/**
 * The homes from the wardrobe, each a 400×300 view drawn in the same soft light
 * as the meadow and the pets.
 *
 * Where things go matters as much as how they look. The pet fills the middle,
 * from about x = 100 to 300. On a phone its name covers the top left corner,
 * the star the top right, and the stat bars everything below y = 165 at both
 * sides. So what makes a place itself stands at the sides between y = 68 and
 * 165, and a wide screen, which crops the top off, still shows its foot.
 */

/** The ground line every home keeps, so the pet stands at the same height in all of them. */
export const GROUND = "M-20 262Q200 226 420 262V320H-20z";
const GROUND_EDGE = "M-20 262Q200 226 420 262";

/** Top-to-bottom gradients: [offset, colour] pairs. */
type Fade = readonly (readonly [number, string])[];

/** A view with its own gradients; `glow` is a light that fades out to nothing. */
function View({ fades, tones = {}, glow = "#fff3b0", children }: {
  fades: Record<string, Fade>;
  tones?: Record<string, Tone>;
  glow?: string;
  children: (paint: Paint) => ReactNode;
}) {
  const { id, paint } = usePaint();
  return (
    <g>
      <defs>
        {Object.entries(fades).map(([name, stops]) => (
          <linearGradient key={name} id={id(name)} x1="0" y1="0" x2="0" y2="1">
            {stops.map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
          </linearGradient>
        ))}
        <radialGradient id={id("glow")}>
          <stop offset="0.2" stopColor={glow} stopOpacity="0.8" /><stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <ToneGradients id={id} tones={tones} />
      </defs>
      <rect width="400" height="300" fill={paint("sky")} />
      {children(paint)}
    </g>
  );
}

function Ground({ paint, edge }: { paint: Paint; edge: string }) {
  return (
    <>
      <path d={GROUND} fill={paint("ground")} />
      <path d={GROUND_EDGE} stroke={edge} strokeWidth="4" fill="none" />
    </>
  );
}

function Cloud({ x, y, size = 1, fill = "#fff", opacity = 0.8 }: { x: number; y: number; size?: number; fill?: string; opacity?: number }) {
  return <path d="M-28 10q-2-13 11-12 5-14 19-8 12-6 16 6 12-1 11 14z" fill={fill} opacity={opacity} transform={`translate(${x} ${y}) scale(${size})`} />;
}

/** Twinkling stars: [x, y, delay, radius]. */
function Stars({ at }: { at: readonly (readonly [number, number, number, number])[] }) {
  return at.map(([x, y, delay, r]) => (
    <circle key={`${x}-${y}`} className="scene-star" style={{ animationDelay: `${delay}s` }} cx={x} cy={y} r={r} fill="#fff" />
  ));
}

const STAR = "M0-9L2.6-3 9-2.6 4.2 1.8 5.6 8 0 4.7-5.6 8-4.2 1.8-9-2.6-2.6-3z";

export function Beach() {
  return (
    <View
      fades={{
        sky: [[0, "#58bdf5"], [0.35, "#b5e8fd"], [0.55, "#fff0d2"]],
        sea: [[0, "#4cc3ea"], [0.5, "#1f9bd8"], [1, "#6fe0dc"]],
        ground: [[0, "#ffe9ae"], [1, "#f0bd6a"]],
        trunk: [[0, "#c98d52"], [1, "#8b5529"]],
      }}
      tones={{ leaf: ["#a4e36a", "#3fae4f", "#1d7440"], nut: ["#b07a4a", "#74431f", "#43230d"], sail: ["#ffffff", "#fff3e4", "#f3c9a8"], hull: ["#ff9b86", "#ea4f4a", "#a52a3a"], star: ["#ffc48a", "#ff8f4d", "#dd5f2a"], shell: ["#ffe3ea", "#fda4b8", "#dd6f8e"] }}
    >
      {(paint) => (
        <>
          <circle cx="146" cy="46" r="70" fill={paint("glow")} />
          <circle cx="146" cy="46" r="20" fill="#ffd95a" />
          <Cloud x={286} y={52} size={0.8} />
          <Cloud x={366} y={88} size={0.6} opacity={0.65} />
          <path d="M262 156q18-20 40-12 16-14 34 0 20-2 30 12z" fill="#7cc6a4" />
          <rect y="154" width="400" height="120" fill={paint("sea")} />
          <path d="M100 166h38M176 172h46M286 168h30M20 176h34M336 184h44M120 190h30" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
          {/* A little boat out at sea. */}
          <g className="scene-bob" style={{ animationDuration: "3.4s" }}>
            <path d="M346 86v66" stroke="#9a6a43" strokeWidth="3" strokeLinecap="round" />
            <path d="M350 90q26 24 27 50-14 5-27 2z" fill={paint("sail")} />
            <path d="M342 98q-18 18-20 41 11 4 20 2z" fill={paint("hull")} />
            <path d="M314 149h68q-6 18-18 18h-34q-11 0-16-18z" fill={paint("hull")} />
            <path d="M318 154h60" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity="0.7" />
          </g>
          <path d="M312 170q12 5 24 0t24 0 24 0" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.7" />
          <path className="scene-wave" d="M-40 216q20-9 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0v50h-480z" fill="#5fd3e2" opacity="0.75" />
          <path className="scene-wave scene-wave--slow" d="M-40 232q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0v40h-480z" fill="#e9fbfb" opacity="0.85" />
          <Ground paint={paint} edge="#fff4d0" />
          {/* The palm, its crown above the bars. */}
          <path d="M20 272c18-44 28-100 26-158l10-1c6 60-4 118-18 159z" fill={paint("trunk")} />
          <path d="M46 136l11-3M46 154l11-3M44 172l12-3M41 190l12-3M37 208l12-3M32 226l12-3M27 244l12-3" stroke="#7a4722" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
          <path d="M50 114C32 92 8 92-8 108 12 106 32 108 50 114zM50 114C44 88 26 74 6 74 22 84 38 98 50 114zM50 114C54 88 74 74 94 78 76 86 62 98 50 114zM50 114C68 94 94 98 106 116 86 110 66 110 50 114zM50 114C32 112 14 124 10 144 24 130 38 120 50 114zM50 114C68 112 86 124 90 146 76 132 64 122 50 114z" fill={paint("leaf")} />
          <circle cx="45" cy="119" r="6" fill={paint("nut")} /><circle cx="56" cy="121" r="6.5" fill={paint("nut")} />
          <path d={STAR} transform="translate(284 280) rotate(14) scale(1.3)" fill={paint("star")} stroke={paint("star")} strokeWidth="4" strokeLinejoin="round" />
          <g transform="translate(112 282)">
            <path d="M0 8C-16 4-14-10 0-12 14-10 16 4 0 8z" fill={paint("shell")} />
            <path d="M0 6V-9M-3 5L-9-6M3 5L9-6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
          </g>
        </>
      )}
    </View>
  );
}

function Fir({ x, y, size, paint }: { x: number; y: number; size: number; paint: Paint }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-5-14h10V4H-5z" fill="#8b5a37" />
      <path d="M0-74Q18-46 38-12 0 2-38-12-18-46 0-74z" fill={paint("fir")} />
      <path d="M0-104Q14-80 29-52 0-40-29-52-14-80 0-104z" fill={paint("fir")} />
      <path d="M0-130Q10-112 20-90 0-80-20-90-10-112 0-130z" fill={paint("fir")} />
      <path d="M0-131Q8-116 13-104 7-107 3-101-2-107-7-101-9-105-13-104-7-116 0-131zM-29-52Q-23-62-18-71-12-60-4-66 2-56 10-65 15-60 18-71 24-62 29-52 20-46 14-52 4-42-6-49-16-43-29-52zM-38-12Q-32-23-26-33-18-20-8-27 0-16 10-26 18-20 26-33 33-22 38-12 28-6 20-12 8-1-4-8-18-1-38-12z" fill="#fff" opacity="0.92" />
    </g>
  );
}

export function Snow() {
  return (
    <View
      fades={{
        sky: [[0, "#8fb4f3"], [0.5, "#d3e1fd"], [0.8, "#ffeaf1"]],
        ground: [[0, "#ffffff"], [1, "#cfdcf8"]],
        peak: [[0, "#a9bce9"], [1, "#d8e2fb"]],
        hill: [[0, "#f4f8ff"], [1, "#d0def9"]],
        logs: [[0, "#c98955"], [1, "#8e5530"]],
      }}
      tones={{ fir: ["#6fc79a", "#2b8a66", "#12564a"], snow: ["#ffffff", "#f5f8ff", "#c2d0f0"], red: ["#ff9086", "#e5343d", "#981530"] }}
      glow="#ffe7a8"
    >
      {(paint) => (
        <>
          <path d="M-30 236L62 92q8-10 16 0l52 76 62-62q8-10 16 0l66 66 50-72q8-9 16 0l100 136z" fill={paint("peak")} />
          <path d="M62 92q8-10 16 0l22 32-12-3-9 12-11-10-12 12-6-10-12 5zM192 106q8-10 16 0l22 32-12-3-9 12-11-10-12 12-6-10-12 5zM324 100q8-9 16 0l20 27-11-2-8 10-11-9-11 10-5-9-10 2z" fill="#fff" />
          <path d="M-20 214q70-60 150-14 60 20 110 0 90-60 180 0v90H-20z" fill={paint("hill")} />
          {/* A cabin on the hill with a fire in the hearth. */}
          <circle cx="338" cy="140" r="52" fill={paint("glow")} />
          <path d="M358 84h12v30h-12z" fill="#9b6a5a" /><path d="M355 82q9-7 18 0v5h-18z" fill="#fff" />
          <path className="scene-star" d="M364 76c-8-6 4-12-2-20 12 4 4 12 8 20z" fill="#fff" />
          <path d="M306 126h64v44h-64z" fill={paint("logs")} />
          <path d="M306 137h64M306 148h64M306 159h64" stroke="#7a4526" strokeWidth="1.6" opacity="0.5" />
          <path d="M296 130L338 88l42 42q2 8-6 6l-36-33-36 33q-8 2-6-6z" fill={paint("snow")} />
          <rect x="314" y="136" width="18" height="17" rx="3" fill="#ffd977" /><path d="M323 136v17M314 144.5h18" stroke="#8e5530" strokeWidth="2" />
          <path d="M344 170v-22q8-10 16 0v22z" fill={paint("red")} /><circle cx="356" cy="160" r="1.7" fill="#ffe27a" />
          <path d="M288 172q50-10 100 0-10 10-50 10t-50-10z" fill="#fff" />
          <Fir x={96} y={214} size={0.56} paint={paint} />
          <Fir x={46} y={244} size={1.15} paint={paint} />
          <Fir x={2} y={232} size={0.74} paint={paint} />
          <Fir x={394} y={236} size={0.8} paint={paint} />
          <Ground paint={paint} edge="#ffffff" />
          <circle cx="342" cy="250" r="20" fill={paint("snow")} /><circle cx="342" cy="221" r="14" fill={paint("snow")} />
          <path d="M330 231q12 7 24 0l1 6q-13 7-26 0z" fill={paint("red")} />
          <path d="M342 221l-13 4 13 1z" fill="#ff9234" /><circle cx="337" cy="216" r="2" fill="#241a33" /><circle cx="347" cy="216" r="2" fill="#241a33" />
          <path d="M96 284q14-7 28 0M272 282q16-7 32 0M190 290q12-5 24 0" stroke="#b9caf0" strokeWidth="3" fill="none" strokeLinecap="round" />
          {([[40, 40, 0], [124, 66, 1.4], [206, 24, 0.6], [270, 80, 2.2], [318, 40, 1], [92, 116, 2.8], [378, 124, 1.8], [160, 100, 3.6], [240, 130, 4.4]] as const).map(([x, y, delay]) => (
            <circle key={x} className="scene-snow" style={{ animationDelay: `${delay}s` }} cx={x} cy={y} r="3.2" fill="#fff" />
          ))}
        </>
      )}
    </View>
  );
}

function Lollipop({ x, y, r, tone, paint }: { x: number; y: number; r: number; tone: string; paint: Paint }) {
  return (
    <g>
      <path d={`M${x} ${y}V262`} stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <path d={`M${x + 2} ${y}V262`} stroke="#efc3dd" strokeWidth="2.4" strokeLinecap="round" />
      <g transform={`translate(${x} ${y}) scale(${r / 30})`}>
        <circle r="30" fill={paint(tone)} />
        {[0, 60, 120, 180, 240, 300].map((turn) => (
          <path key={turn} d="M0 0C10-3 17-12 14-26 9-28 4-29.5 0-30 5-18 6-8 0 0z" fill="#fff" opacity="0.8" transform={`rotate(${turn})`} />
        ))}
        <path d="M-20-13Q-14-22-4-24" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
      <path d={`M${x} ${y + r + 7}l-13-8v16zM${x} ${y + r + 7}l13-8v16z`} fill={paint("bow")} strokeLinejoin="round" />
    </g>
  );
}

export function Candy() {
  return (
    <View
      fades={{
        sky: [[0, "#ff9fcf"], [0.45, "#ffd3e6"], [0.8, "#fff3da"]],
        ground: [[0, "#d9c4ff"], [1, "#a98bf0"]],
        far: [[0, "#ffc0dc"], [1, "#ff9cc8"]],
        near: [[0, "#bff0dc"], [1, "#86dcc0"]],
        cup: [[0, "#ffb765"], [1, "#e58a37"]],
      }}
      tones={{ pink: ["#ffb3d6", "#fb5fa6", "#c42a78"], blue: ["#a8e6ff", "#38b4f2", "#1673c4"], bow: ["#ffe58a", "#fbb93c", "#d9831a"], mint: ["#c5f9d2", "#55d38a", "#219a62"], lemon: ["#fff4a8", "#ffd23f", "#e39a14"], berry: ["#dcb8ff", "#a566f2", "#6a30b8"], cream: ["#ffffff", "#fff0f6", "#f7bfd8"] }}
    >
      {(paint) => (
        <>
          <circle cx="146" cy="50" r="66" fill={paint("glow")} />
          <Cloud x={142} y={52} size={1.2} fill="#ffe9f4" opacity={0.95} />
          <Cloud x={292} y={46} size={0.9} fill="#e6dbff" opacity={0.95} />
          <Cloud x={8} y={92} size={0.8} fill="#e6dbff" opacity={0.9} />
          <path d="M-20 212q60-66 128-14 56-54 130-2 70-60 182 10v90H-20z" fill={paint("far")} />
          <path d="M60 176l5 3M88 190l5-3M250 190l5 3M280 176l5-3M322 178l5 3M160 184l5 3" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" opacity="0.8" />
          <path d="M-20 236q90-44 190-10 120-40 250 4v70H-20z" fill={paint("near")} />
          {/* A cupcake as big as a house. */}
          <path d="M66 178h58l-8 62H74z" fill={paint("cup")} />
          <path d="M77 180l5 58M88 180l3 58M101 180l-1 58M113 180l-5 58" stroke="#c46f22" strokeWidth="2.2" opacity="0.45" />
          <path d="M60 180c-4-16 8-22 14-22-2-14 10-18 14-17 4-14 14-12 14 0 10 0 14 10 12 17 10 2 18 10 14 22-10 8-58 8-68 0z" fill={paint("cream")} />
          <circle cx="95" cy="129" r="8" fill={paint("pink")} />
          <path d="M80 160l5 3M104 156l-5 4M92 172l6-1M114 172l-5-3M73 173l5 2" stroke="#7bc8f7" strokeWidth="3" strokeLinecap="round" />
          <Ground paint={paint} edge="#f4eaff" />
          <Lollipop x={36} y={112} r={30} tone="pink" paint={paint} />
          <Lollipop x={356} y={112} r={30} tone="blue" paint={paint} />
          {/* A candy cane, and gumdrops in the grass. */}
          <path d="M306 262V158q0-16 14-16t14 16" stroke="#fff" strokeWidth="11" fill="none" strokeLinecap="round" />
          <path d="M306 262V158q0-16 14-16t14 16" stroke="#f0436f" strokeWidth="11" fill="none" strokeDasharray="8 11" />
          {([[84, 280, "lemon"], [280, 282, "mint"], [308, 288, "berry"], [112, 290, "blue"], [380, 270, "lemon"], [10, 274, "mint"]] as const).map(([x, y, tone]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M-13 6C-14-18 14-18 13 6 8 10-8 10-13 6z" fill={paint(tone)} />
              <path d="M-7-3Q-6-9-1-10" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.8" />
            </g>
          ))}
        </>
      )}
    </View>
  );
}

export function Castle() {
  return (
    <View
      fades={{
        sky: [[0, "#74bdf7"], [0.5, "#cdeafe"], [0.8, "#ffeef5"]],
        ground: [[0, "#a5dd4e"], [1, "#5fb33a"]],
        far: [[0, "#b9e6bd"], [1, "#93d695"]],
        hill: [[0, "#a4dd78"], [1, "#74c25a"]],
        wall: [[0, "#fff4fb"], [1, "#dcc4f0"]],
        roof: [[0, "#ff9ccb"], [1, "#c7479a"]],
        spire: [[0, "#a99bff"], [1, "#6a4fd0"]],
        road: [[0, "#fff1cf"], [1, "#ebc98d"]],
      }}
      tones={{ tree: ["#a9e069", "#5fb552", "#358a4a"], balloon: ["#ffd39a", "#ff8a5c", "#d14a52"], gold: ["#fff0a3", "#fbbf24", "#c26a08"] }}
    >
      {(paint) => (
        <>
          <circle cx="146" cy="46" r="70" fill={paint("glow")} />
          <circle cx="146" cy="46" r="20" fill="#ffd95a" />
          <Cloud x={272} y={44} size={0.9} />
          <Cloud x={12} y={104} size={0.7} opacity={0.7} />
          <path d="M-20 216q80-50 170-12 100-60 270-6v90H-20z" fill={paint("far")} />
          <path d="M-20 222q74-76 160-20 60 28 120 16 90-30 160 0v80H-20z" fill={paint("hill")} />
          {/* The castle on its hill, turrets clear of the name above and the bars below. */}
          <g>
            <path d="M34 128h46v66H34z" fill={paint("wall")} />
            <path d="M14 118h22v78H14zM78 118h22v78H78zM46 96h22v40H46z" fill={paint("wall")} />
            <path d="M34 128v-6h7v6h6v-6h7v6h6v-6h7v6h6v-6h7v6z" fill="#efdcf8" />
            <path d="M10 120L25 84l15 36zM74 120l15-36 15 36z" fill={paint("roof")} />
            <path d="M42 98L57 66l15 32z" fill={paint("spire")} />
            <path d="M57 68V56l12 4-12 5M25 86V75l10 4-10 4M89 86V75l10 4-10 4" stroke="#fff" strokeWidth="1.6" fill="#ff6fae" strokeLinejoin="round" />
            <path d="M47 194v-24q10-14 20 0v24z" fill="#8a5a9e" /><path d="M57 164v30M47 180h20" stroke="#6b4180" strokeWidth="1.6" />
            <path d="M52 118v-7q5-7 10 0v7zM21 142v-8q4-6 8 0v8zM85 142v-8q4-6 8 0v8zM39 152v-7q4-5 7 0v7zM68 152v-7q4-5 7 0v7z" fill="#7fb8f5" />
            <path d="M16 124v64M36 134v54M80 124v64" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
          </g>
          <path d="M47 194h20c6 16 48 20 66 44 8 14 2 30 6 66H70c14-34 26-50 14-66-10-14-38-22-37-44z" fill={paint("road")} />
          {/* A balloon out for a ride. */}
          <g className="scene-bob" style={{ animationDuration: "5s" }}>
            <path d="M334 132l6 22M362 132l-6 22" stroke="#a9744a" strokeWidth="1.8" />
            <path d="M348 74c20 0 31 14 30 30-1 14-12 22-20 31h-20c-8-9-19-17-20-31-1-16 10-30 30-30z" fill={paint("balloon")} />
            <path d="M348 74c-11 6-14 18-13 30 1 13 6 22 8 31h10c2-9 7-18 8-31 1-12-2-24-13-30z" fill="#fff3d6" opacity="0.85" />
            <path d="M326 98q2-12 11-17" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.7" />
            <path d="M338 152h20l-3 13h-14z" fill="#b97a45" /><path d="M337 153h22" stroke="#e0a970" strokeWidth="3" strokeLinecap="round" />
          </g>
          {([[312, 214, 0.8], [348, 208, 1.1], [384, 214, 0.9], [6, 216, 0.7]] as const).map(([x, y, size]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
              <path d="M-4 6h8l2 34H-6z" fill="#9a6a43" />
              <path d="M0-34c14 0 20 9 19 18 9 5 8 22-5 24-9 5-20 5-28 0-13-2-14-19-5-24-1-9 5-18 19-18z" fill={paint("tree")} />
            </g>
          ))}
          <path d={GROUND} fill={paint("ground")} />
          <path d={GROUND_EDGE} stroke="#d4f28a" strokeWidth="4" fill="none" />
          <path d="M122 242q34-5 60-6-2 30-18 70H60q50-34 62-64z" fill={paint("road")} opacity="0.75" />
          {([[36, 284, "#ff9ec4"], [108, 262, "#fff"], [290, 284, "#ff9ec4"], [318, 270, "#c9a4ff"], [262, 290, "#fff"], [378, 280, "#fff"]] as const).map(([x, y, color]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M0 0v10" stroke="#4c9a34" strokeWidth="2" strokeLinecap="round" />
              {[0, 72, 144, 216, 288].map((turn) => <circle key={turn} cy="-4" r="3.2" fill={color} transform={`rotate(${turn})`} />)}
              <circle r="2.2" fill={paint("gold")} />
            </g>
          ))}
        </>
      )}
    </View>
  );
}

export function Space() {
  return (
    <View
      fades={{
        sky: [[0, "#17124a"], [0.5, "#3b2a86"], [0.85, "#8a55b8"]],
        ground: [[0, "#dcd6ff"], [1, "#8f86dc"]],
        far: [[0, "#8478d4"], [1, "#6a5dbd"]],
        crater: [[0, "#7a70c8"], [1, "#b1a9ef"]],
        flame: [[0, "#fff3a0"], [0.5, "#ffab3d"], [1, "#ff5a4a"]],
      }}
      tones={{ planet: ["#ffd0b0", "#ff7fa0", "#a83a8c"], earth: ["#b8f0ff", "#3f9ff0", "#1c4fae"], hull: ["#ffffff", "#f1f1fb", "#b3b2d6"], red: ["#ff9b8c", "#ee4550", "#9c1b3c"], glass: ["#d4f6ff", "#55bdf5", "#1c6bbd"] }}
      glow="#e08be8"
    >
      {(paint) => (
        <>
          <ellipse cx="90" cy="70" rx="130" ry="80" fill={paint("glow")} opacity="0.35" />
          <ellipse cx="330" cy="150" rx="120" ry="80" fill={paint("glow")} opacity="0.3" />
          <Stars at={[[126, 24, 0, 2], [170, 40, 0.8, 1.5], [214, 18, 1.6, 2.2], [250, 52, 0.4, 1.6], [312, 26, 1.2, 1.8], [112, 78, 2, 1.6], [16, 92, 2.4, 2], [104, 146, 1, 1.8], [290, 96, 0.2, 2], [388, 76, 1.8, 1.6], [300, 166, 1.4, 1.8], [12, 158, 0.6, 1.6], [384, 172, 2.2, 1.8]]} />
          <path d="M258 78l30-14" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.5" /><path d={STAR} fill="#ffe27a" transform="translate(256 79) scale(.6)" />
          {/* The ringed planet: its ring passes behind, then in front. */}
          <g transform="translate(346 112) rotate(-16)">
            <path d="M-50 0C-50-14 50-14 50 0" stroke="#e9b45c" strokeWidth="7" fill="none" />
            <circle r="30" fill={paint("planet")} />
            <path d="M-28-9Q0-1 28-10M-29 7Q0 17 28 9" stroke="#fff" strokeWidth="4" fill="none" opacity="0.28" />
            <path d="M-50 0C-50 15 50 15 50 0" stroke="#ffe09a" strokeWidth="7" fill="none" strokeLinecap="round" />
          </g>
          <circle cx="282" cy="36" r="13" fill={paint("earth")} />
          <path d="M273 31q6-6 12-3 0 6-6 7-5 1-6-4zM284 41q6-4 9 0-3 6-8 5z" fill="#6fd08a" />
          {/* A rocket on its way past. */}
          <g transform="translate(56 114) rotate(38)">
            <path className="scene-star" d="M-9 38Q-10 58 0 72 10 58 9 38z" fill={paint("flame")} />
            <path d="M-14 12Q-29 20-27 42-18 32-10 32zM14 12Q29 20 27 42 18 32 10 32z" fill={paint("red")} />
            <path d="M0-46C20-26 20 8 12 36h-24C-20 8-20-26 0-46z" fill={paint("hull")} />
            <path d="M0-46C9-37 14-26 16-15Q0-9-16-15C-14-26-9-37 0-46z" fill={paint("red")} />
            <circle cy="2" r="9" fill="#8f8cc0" /><circle cy="2" r="6.5" fill={paint("glass")} />
            <path d="M-12 30h24v7h-24z" fill="#8f8cc0" />
          </g>
          <path d="M-20 238q50-26 96-8 60-30 118-6 70-28 116 2 50-24 110 6v80H-20z" fill={paint("far")} />
          <Ground paint={paint} edge="#f3f0ff" />
          {([[112, 276, 24], [292, 280, 28], [44, 284, 20], [364, 272, 18], [226, 292, 16]] as const).map(([x, y, r]) => (
            <g key={x}>
              <ellipse cx={x} cy={y} rx={r} ry={r * 0.28} fill={paint("crater")} />
              <path d={`M${x - r} ${y + 1}q${r} ${r * 0.52} ${r * 2} 0`} stroke="#f3f0ff" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.8" />
            </g>
          ))}
          <path d="M310 262v-60" stroke="#f1f1fb" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M312 203q12-7 22 0t20-1v24q-10 6-20 0t-22 1z" fill={paint("glass")} /><path d="M0 7C-6 3-8 0-8-3-7-7-2-7 0-4 2-7 7-7 8-3 8 0 6 3 0 7z" fill="#fff" transform="translate(333 215)" />
        </>
      )}
    </View>
  );
}

/** A tower block: [x, top, width], with lit windows in a grid. */
function Block({ x, top, width, fill, seed }: { x: number; top: number; width: number; fill: string; seed: number }) {
  const windows = [];
  for (let row = 0; top + 10 + row * 13 < 236; row++) {
    for (let column = 0; column < Math.floor((width - 6) / 10); column++) {
      if ((row * 7 + column * 5 + seed) % 3 !== 0) windows.push(`M${x + 6 + column * 10} ${top + 9 + row * 13}h5v7h-5z`);
    }
  }
  return (
    <>
      <path d={`M${x} 256V${top + 4}q0-4 4-4h${width - 8}q4 0 4 4v${252 - top}z`} fill={fill} />
      <path d={windows.join("")} fill="#ffdf8f" opacity="0.85" />
    </>
  );
}

function Lantern({ x, y, tone, paint }: { x: number; y: number; tone: string; paint: Paint }) {
  return (
    <g>
      <circle cx={x} cy={y} r="24" fill={paint("glow")} opacity="0.6" />
      <path d={`M${x} ${y - 14}v28M${x} ${y + 14}v11`} stroke="#ffd977" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx={x} cy={y} rx="12" ry="11.5" fill={paint(tone)} />
      <path d={`M${x - 5} ${y - 10}q-5 10 0 20M${x + 5} ${y - 10}q5 10 0 20`} stroke="#fff" strokeWidth="1.3" fill="none" opacity="0.4" />
      <path d={`M${x - 6} ${y - 12}h12M${x - 6} ${y + 12}h12`} stroke="#ffd977" strokeWidth="3.2" strokeLinecap="round" />
    </g>
  );
}

export function Seoul() {
  return (
    <View
      fades={{
        sky: [[0, "#1c1656"], [0.45, "#53379c"], [0.8, "#ef7fae"]],
        ground: [[0, "#8a7fb8"], [1, "#4f4784"]],
        far: [[0, "#5a429e"], [1, "#8a55a8"]],
        near: [[0, "#352a78"], [1, "#4a3488"]],
        hill: [[0, "#3c3a86"], [1, "#2c2a6b"]],
        tower: [[0, "#ffffff"], [1, "#b9b4e4"]],
        tiles: [[0, "#5d6a94"], [1, "#2a3054"]],
        wood: [[0, "#c9583f"], [1, "#85301f"]],
      }}
      tones={{ red: ["#ffb199", "#f0464a", "#a81f3a"], blue: ["#b5e6ff", "#4a9df2", "#234fb0"] }}
      glow="#ffe2a0"
    >
      {(paint) => (
        <>
          <Stars at={[[118, 20, 0, 1.8], [188, 24, 1, 2], [230, 48, 0.5, 1.5], [270, 20, 1.6, 2], [318, 58, 2.2, 1.5], [108, 88, 0.8, 1.6], [16, 84, 1.4, 1.8], [388, 88, 2, 1.5]]} />
          <circle cx="146" cy="48" r="58" fill={paint("glow")} /><circle cx="146" cy="48" r="20" fill="#fff3c4" />
          <circle cx="140" cy="43" r="4" fill="#f3dc9a" opacity="0.7" /><circle cx="152" cy="54" r="3" fill="#f3dc9a" opacity="0.7" />
          {([[92, 172, 34, 1], [130, 150, 30, 2], [164, 176, 36, 0], [204, 158, 30, 1], [238, 180, 34, 2], [270, 146, 28, 0]] as const).map(([x, top, width, seed]) => <Block key={x} x={x} top={top} width={width} seed={seed} fill={paint("far")} />)}
          {/* The tower on its hill. */}
          <path d="M-20 200q34-44 76-48 46 8 72 60v50H-20z" fill={paint("hill")} />
          <path d="M53 156l2-56h6l2 56z" fill={paint("tower")} />
          <path d="M44 156h28l-4-9H48z" fill={paint("tower")} />
          <path d="M43 98h30l-4 12H47z" fill={paint("tower")} /><path d="M46 88h24l3 9H43z" fill={paint("blue")} />
          <path d="M55.5 88L58 68l2.5 20z" fill="#fff" /><circle className="scene-star" cx="58" cy="68" r="3.6" fill="#ff7fb8" />
          {/* The tallest one, tapering into the sky. */}
          <path d="M334 256C334 180 340 120 350 74q3-5 6 0 10 46 10 182z" fill={paint("tower")} opacity="0.92" />
          <path d="M353 78v176M346 112h14M343 132h18M341 152h22M339 172h25M337 192h28M336 212h30" stroke="#8f86cc" strokeWidth="1.6" opacity="0.7" />
          <path className="scene-star" d="M349 90h8" stroke="#ffdf8f" strokeWidth="4" strokeLinecap="round" />
          {([[-6, 196, 34, 0], [26, 182, 30, 1], [60, 204, 38, 2], [290, 172, 34, 2], [322, 190, 28, 0], [362, 158, 42, 1]] as const).map(([x, top, width, seed]) => <Block key={x} x={x} top={top} width={width} seed={seed} fill={paint("near")} />)}
          <Lantern x={24} y={128} tone="red" paint={paint} />
          <Lantern x={308} y={128} tone="red" paint={paint} />
          <Lantern x={384} y={124} tone="blue" paint={paint} />
          <path d="M-10 108Q8 116 24 113M308 113Q346 124 384 109L410 100" stroke="#ffd977" strokeWidth="1.6" fill="none" opacity="0.8" />
          {/* A hanok at the edge of the square, its roof curling up at the corners. */}
          <path d="M304 234h100v34H304z" fill={paint("wood")} />
          <path d="M312 240h20v24h-20zM340 240h20v24h-20zM368 240h20v24h-20z" fill="#ffe6ad" />
          <path d="M322 240v24M350 240v24M378 240v24M312 252h20M340 252h20M368 252h20" stroke="#a8482f" strokeWidth="1.5" />
          <path d="M286 224q24 2 42-20h90v34H306q-16 0-20-14z" fill={paint("tiles")} />
          <path d="M330 206l-14 28M346 206l-8 28M362 206l-3 28M378 206v28M394 206v28" stroke="#8f9cc8" strokeWidth="1.8" opacity="0.5" />
          <path d="M326 204h90" stroke="#8f9cc8" strokeWidth="4" strokeLinecap="round" />
          <Ground paint={paint} edge="#c3b8ea" />
          <path d="M60 254l-34 50M130 246l-20 58M200 244v60M270 246l20 58M340 254l34 50M-10 278Q200 246 410 278" stroke="#3f3873" strokeWidth="2" fill="none" opacity="0.4" />
        </>
      )}
    </View>
  );
}

/** A screen at the side of the stage, above the speakers. */
function Screen({ x, art, paint }: { x: number; art: ReactNode; paint: Paint }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M12 70h8v100h-8zM68 70h8v100h-8z" fill="#3a2a72" />
      <rect y="74" width="88" height="74" rx="9" fill="#120a35" />
      <rect x="5" y="79" width="78" height="64" rx="6" fill={paint("screen")} />
      <g transform="translate(44 104)">{art}</g>
      <path d="M12 143v-7M20 143v-14M28 143v-9M36 143v-5M44 143v-12M52 143v-8M60 143v-14M68 143v-6M76 143v-10" stroke="#fff" strokeWidth="4" opacity="0.55" />
      <path d="M10 98L24 82h12L10 112z" fill="#fff" opacity="0.18" />
    </g>
  );
}

const Speaker = ({ x, y, paint }: { x: number; y: number; paint: Paint }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width="50" height="50" rx="6" fill={paint("box")} />
    <circle cx="25" cy="28" r="17" fill="#120a35" /><circle cx="25" cy="28" r="12" fill={paint("cone")} /><circle cx="25" cy="28" r="4.5" fill="#120a35" />
    <circle cx="9" cy="8" r="2.5" fill="#f0abfc" /><circle cx="41" cy="8" r="2.5" fill="#67e8f9" />
  </g>
);

export function Stage() {
  return (
    <View
      fades={{
        sky: [[0, "#1d0b4a"], [0.55, "#5a1f94"], [0.85, "#c0408f"]],
        ground: [[0, "#6a45b8"], [1, "#2a1766"]],
        screen: [[0, "#5b6cf5"], [0.55, "#c04fe0"], [1, "#ff7fb0"]],
        box: [[0, "#5a4a92"], [1, "#2a1c5a"]],
        gold: [[0, "#fff3b0"], [0.5, "#fbbf24"], [1, "#e0871a"]],
      }}
      tones={{ cone: ["#a89be0", "#5d4c9c", "#2c1f5e"], heart: ["#ffd3e4", "#ff5f9e", "#c0246c"], star: ["#fff8c8", "#ffd23f", "#e8961a"] }}
      glow="#ffd977"
    >
      {(paint) => (
        <>
          <circle cx="200" cy="170" r="170" fill={paint("glow")} opacity="0.4" />
          {/* The golden arch the hunters sing to keep up, shimmering behind the stage. */}
          <path d="M84 256V160a116 116 0 0 1 232 0v96" stroke="#fbbf24" strokeWidth="22" fill="none" opacity="0.22" />
          <path d="M84 256V160a116 116 0 0 1 232 0v96" stroke={paint("gold")} strokeWidth="10" fill="none" />
          <path className="scene-star" d="M84 256V160a116 116 0 0 1 232 0v96" stroke="#fffbe0" strokeWidth="3" fill="none" />
          {/* Spotlights sweeping from the rig above. */}
          {([[70, "#f0abfc", 0], [200, "#fde68a", 1.3], [330, "#67e8f9", 0.6]] as const).map(([x, color, delay]) => (
            <g key={x} className="scene-beam" style={{ animationDelay: `${delay}s`, transformOrigin: `${x}px 0px` }}>
              <path d={`M${x - 8} 0h16l52 262h-120z`} fill={color} opacity="0.16" />
              <path d={`M${x - 5} 0h10l28 262h-66z`} fill={color} opacity="0.16" />
            </g>
          ))}
          <path d="M-4 8h408M-4 22h408" stroke="#6a55b0" strokeWidth="3" />
          <path d={Array.from({ length: 18 }, (_, i) => `M${i * 24 - 8} 22l12-14 12 14`).join("")} stroke="#6a55b0" strokeWidth="2" fill="none" />
          {[112, 156, 200, 244, 288].map((x) => (
            <g key={x}><path d={`M${x - 8} 22h16l3 12h-22z`} fill="#2a1c5a" /><ellipse cx={x} cy="34" rx="11" ry="4" fill="#fff6cf" /></g>
          ))}
          <Screen x={4} paint={paint} art={<path d="M0 17C-13 8-20 1-19-8-17-19-5-20 0-10 5-20 17-19 19-8 20 1 13 8 0 17z" fill={paint("heart")} />} />
          <Screen x={308} paint={paint} art={<path d={STAR} transform="scale(2)" fill={paint("star")} stroke={paint("star")} strokeWidth="2" strokeLinejoin="round" />} />
          <Speaker x={-6} y={162} paint={paint} /><Speaker x={-6} y={214} paint={paint} /><Speaker x={46} y={208} paint={paint} />
          <Speaker x={356} y={162} paint={paint} /><Speaker x={356} y={214} paint={paint} /><Speaker x={304} y={208} paint={paint} />
          <Ground paint={paint} edge="#ff9be0" />
          <ellipse cx="200" cy="258" rx="104" ry="13" fill="#f3b8ff" opacity="0.35" />
          {Array.from({ length: 11 }, (_, i) => {
            const x = 20 + i * 36;
            return <circle key={x} cx={x} cy={262 - 18 * (1 - ((x - 200) / 220) ** 2) + 9} r="3" fill={["#fde68a", "#f0abfc", "#67e8f9"][i % 3]} />;
          })}
          {/* A crowd of lightsticks waving in the dark. */}
          {Array.from({ length: 13 }, (_, i) => {
            const x = 8 + i * 32;
            const y = 300 + (i % 2) * 5;
            const color = ["#f0abfc", "#67e8f9", "#fde68a"][i % 3];
            return (
              <g key={x} className="scene-bob" style={{ animationDelay: `${(i % 4) * 0.3}s` }}>
                <path d={`M${x} ${y + 8}v-18`} stroke="#d8ccff" strokeWidth="3" strokeLinecap="round" />
                <circle cx={x} cy={y - 15} r="9" fill={color} opacity="0.3" /><circle cx={x} cy={y - 15} r="5.5" fill={color} />
                <circle cx={x - 1.6} cy={y - 17} r="1.7" fill="#fff" />
              </g>
            );
          })}
        </>
      )}
    </View>
  );
}
