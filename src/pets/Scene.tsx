import { memo, useId } from "react";
import { cn } from "@/lib/utils";
import { Beach, Candy, Castle, GROUND, Seoul, Snow, Space, Stage } from "./homes";
import "./scene.css";

/**
 * Where a pet lives: the meadow everyone starts in, or one of the homes from
 * the wardrobe. Drawn as one wide SVG behind the pet, cropped from the bottom
 * so the ground always meets the pet's feet whatever the width of the screen.
 *
 * Bedtime and the vet's take over from any home: that the pet is asleep, or
 * being looked after, matters more than where.
 */

const HOMES = ["meadow", "beach", "snow", "candy", "castle", "space", "seoul", "stage"] as const;
type Home = (typeof HOMES)[number];

function toHome(id: string | undefined): Home {
  return HOMES.find((home) => home === id) ?? "meadow";
}

export function Scene({
  home,
  night = false,
  gone = false,
  className,
  children,
}: {
  home?: string | undefined;
  night?: boolean;
  gone?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const place = toHome(home);
  return (
    <div
      className={cn(
        "relative flex flex-col items-center overflow-hidden px-6 pt-6",
        night ? "bg-indigo-900" : gone ? "bg-teal-100 dark:bg-teal-950" : "bg-sky-200 dark:bg-sky-950",
        className,
      )}
    >
      <svg
        className="scene pointer-events-none absolute inset-0 size-full dark:brightness-75"
        viewBox="0 0 400 300"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden
      >
        {night ? <Night /> : gone ? <Clinic /> : <MemoBackdrop home={place} />}
      </svg>
      {!night && !gone && place === "meadow" && (
        <span
          className="scene-cloud pointer-events-none absolute left-0 top-8 h-6 w-20 rounded-full bg-white/80 shadow-[14px_-8px_0_-2px_rgb(255_255_255/0.8),-12px_-4px_0_-4px_rgb(255_255_255/0.8)]"
          aria-hidden
        />
      )}
      {children}
    </div>
  );
}

/** A home on its own, for the wardrobe's tile. */
export function ScenePreview({ home, className }: { home: string; className?: string }) {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className={cn("scene scene--still", className)} aria-hidden>
      <Backdrop home={toHome(home)} />
    </svg>
  );
}

const MemoBackdrop = memo(Backdrop);

function Backdrop({ home }: { home: Home }) {
  switch (home) {
    case "beach":
      return <Beach />;
    case "snow":
      return <Snow />;
    case "candy":
      return <Candy />;
    case "castle":
      return <Castle />;
    case "space":
      return <Space />;
    case "seoul":
      return <Seoul />;
    case "stage":
      return <Stage />;
    default:
      return <Meadow />;
  }
}

/** A sunny day: hills fading into the distance, trees, and flowers in the grass. */
function Meadow() {
  const uid = useId();
  const paint = (name: string) => `url(#${uid}-${name})`;
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#6cc5f7" /><stop offset="0.6" stopColor="#c4ebfe" /><stop offset="1" stopColor="#fdf6dc" />
        </linearGradient>
        <linearGradient id={`${uid}-grass`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#a5dd4e" /><stop offset="1" stopColor="#5fb33a" />
        </linearGradient>
        <radialGradient id={`${uid}-sun`}>
          <stop offset="0.25" stopColor="#fff3b0" /><stop offset="0.42" stopColor="#ffe27a" stopOpacity="0.55" /><stop offset="1" stopColor="#ffe27a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-tree`} cx="0.36" cy="0.25" r="0.9">
          <stop stopColor="#a9e069" /><stop offset="0.6" stopColor="#5fb552" /><stop offset="1" stopColor="#358a4a" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill={paint("sky")} />
      {/* Between the pet's name and the star button, which cover both corners. */}
      <circle cx="146" cy="46" r="70" fill={paint("sun")} />
      <circle cx="146" cy="46" r="20" fill="#ffd95a" />
      <g fill="#fff" opacity="0.75">
        <path d="M284 112q4-14 18-10 8-14 22-4 14-2 14 14z" />
        <path d="M70 110q3-9 12-7 6-9 15-2 9-1 9 9z" opacity="0.8" />
      </g>
      <path d="M-20 226q60-62 140-22 70-58 150-6 70-36 150 14v90H-20z" fill="#b5e2b0" />
      <path d="M-20 244q90-46 180-14 110-40 260 6v70H-20z" fill="#8fd37a" />
      {([[52, 206, 1], [84, 218, 0.7], [352, 206, 1.1], [318, 220, 0.72]] as const).map(([x, y, size]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
          <path d="M-4 6h8l2 34H-6z" fill="#9a6a43" />
          <path d="M0-34c14 0 20 9 19 18 9 5 8 22-5 24-9 5-20 5-28 0-13-2-14-19-5-24-1-9 5-18 19-18z" fill={paint("tree")} />
        </g>
      ))}
      <path d={GROUND} fill={paint("grass")} />
      <path d="M-20 262Q200 226 420 262" stroke="#d4f28a" strokeWidth="4" fill="none" />
      <path
        d="M30 276q-2-9-7-13M32 276q0-10 1-15M34 276q2-8 7-12M118 268q-2-8-6-11M120 268q0-8 2-13M288 266q-2-8-6-11M290 266q0-9 2-13M372 280q-2-9-7-13M374 280q0-10 2-15"
        stroke="#4c9a34"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
      {([[62, 272, "#ff9ec4"], [98, 284, "#fff"], [306, 282, "#ff9ec4"], [340, 268, "#fff"], [16, 288, "#c9a4ff"], [388, 290, "#c9a4ff"]] as const).map(([x, y, color]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 0v10" stroke="#4c9a34" strokeWidth="2" strokeLinecap="round" />
          <path d="M0-6.500a3 3 0 0 1 3 3.5 3 3 0 0 1 .5 5.500A3 3 0 0 1 0 5a3 3 0 0 1-3.5-2.500A3 3 0 0 1-3-3a3 3 0 0 1 3-3.500z" fill={color} />
          <circle r="2" fill="#ffc93c" />
        </g>
      ))}
    </g>
  );
}

/** Bedtime: a moon, slow stars, and the hills gone blue. */
function Night() {
  const uid = useId();
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#231d63" /><stop offset="0.7" stopColor="#4c47a6" /><stop offset="1" stopColor="#8a78c9" />
        </linearGradient>
        <radialGradient id={`${uid}-moon`}>
          <stop offset="0.3" stopColor="#fff6cf" stopOpacity="0.5" /><stop offset="1" stopColor="#fff6cf" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill={`url(#${uid}-sky)`} />
      <circle cx="138" cy="60" r="62" fill={`url(#${uid}-moon)`} />
      <path d="M146 34a27 27 0 1 0 18 42 23 23 0 0 1-18-42z" fill="#fff3c4" />
      {([[40, 40, 0, 2.2], [80, 92, 0.8, 1.6], [330, 60, 1.6, 2], [196, 66, 0.4, 1.6], [246, 28, 1.2, 2.2], [270, 112, 2, 1.5], [376, 128, 2.4, 1.8], [64, 132, 1, 1.5]] as const).map(([x, y, delay, size]) => (
        <circle key={x} className="scene-star" style={{ animationDelay: `${delay}s` }} cx={x} cy={y} r={size} fill="#fff" />
      ))}
      <path d="M-20 228q70-58 150-20 80-52 150-4 70-30 140 12v90H-20z" fill="#3d3a8c" />
      <path d={GROUND} fill="#2c2a6b" />
      <path d="M-20 262Q200 226 420 262" stroke="#6f69c4" strokeWidth="3" fill="none" />
    </g>
  );
}

/** The vet's: a bright room with a window, a shelf and a soft rug. */
function Clinic() {
  return (
    <g>
      <rect width="400" height="300" fill="#d3f2ea" />
      <path d="M0 190h400v60H0z" fill="#bfe8de" />
      <path d="M0 190h400" stroke="#fff" strokeWidth="5" />
      <rect x="34" y="50" width="82" height="80" rx="10" fill="#fff" />
      <rect x="42" y="58" width="66" height="64" rx="5" fill="#9adcf8" />
      <path d="M42 108q18-16 34-4 16-14 32 0v13a5 5 0 0 1-5 5H47a5 5 0 0 1-5-5z" fill="#93d67f" />
      <path d="M75 58v64M42 88h66" stroke="#fff" strokeWidth="5" />
      <path d="M284 118h88" stroke="#c98f5c" strokeWidth="8" strokeLinecap="round" />
      <rect x="292" y="86" width="20" height="28" rx="5" fill="#ff9aa8" />
      <rect x="294" y="80" width="16" height="8" rx="3" fill="#fff" />
      <rect x="318" y="94" width="18" height="20" rx="5" fill="#8cc6ff" />
      <rect x="320" y="88" width="14" height="8" rx="3" fill="#fff" />
      <path d="M348 114c-8-10 0-22 0-22s9 12 1 22z" fill="#5fb552" />
      <circle cx="152" cy="52" r="19" fill="#fff" />
      <path d="M152 41v22M141 52h22" stroke="#ef5a67" strokeWidth="7" strokeLinecap="round" />
      <path d={GROUND} fill="#e9c9a2" />
      <ellipse cx="200" cy="272" rx="112" ry="18" fill="#ff9aa8" />
      <ellipse cx="200" cy="271" rx="96" ry="13" fill="#ffc3cb" />
    </g>
  );
}
