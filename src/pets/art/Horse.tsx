import { AccessoryShape, HATS_WORN_ASIDE, OPEN_HATS } from "./accessories";
import { MudSplats, Rumble, Sparkles, Tear, VetSign, Wear, Zzz, origin, placed, type Anchor, type SpeciesArtProps } from "./parts";
import { Both, Brows, Cheeks, GroundShadow, PlushEyes, PlushMouth, PlushPaints, usePaint, type Paint, type Tone } from "./plush";

/**
 * The foal and the unicorn: one plush toy in two sets of colours. It stands
 * side-on, so its back carries a saddle, and turns its head to look at us.
 */

interface Look {
  tones: Record<string, Tone>;
  iris: Tone;
  /** Fine locks drawn over the mane and tail. */
  strands: readonly [string, string, string];
  brow: string;
  mouth: string;
  nostril: string;
}

const FOAL: Look = {
  tones: {
    coat: ["#f4bd84", "#d08a50", "#9c5a32"],
    far: ["#b87545", "#9c5e37", "#7a4527"],
    mane: ["#8a5242", "#5a3029", "#371b1a"],
    muzzle: ["#fff3e0", "#f7dcb9", "#dcb083"],
    white: ["#ffffff", "#fff6e8", "#ecd6b8"],
    hoof: ["#8a6b60", "#58403a", "#33221f"],
    pink: ["#f6bfa6", "#d98c78", "#b0604f"],
  },
  iris: ["#e0954d", "#8a4a20", "#35190c"],
  strands: ["#a9705a", "#bd8468", "#2b1314"],
  brow: "#5a3029",
  mouth: "#6e3b2c",
  nostril: "#a86a50",
};

const UNICORN: Look = {
  tones: {
    coat: ["#ffffff", "#f3ecff", "#cbb9ee"],
    far: ["#e3d8f8", "#cfc0ee", "#ae9bdb"],
    mane: ["#ffc2e6", "#f58cc8", "#b46be0"],
    muzzle: ["#fff6fa", "#ffe0ee", "#f0b4d3"],
    white: ["#ffffff", "#ffffff", "#e6dcfa"],
    hoof: ["#ffe9a0", "#fbbf4a", "#d98a1e"],
    pink: ["#ffd3e6", "#f7a0c8", "#d874aa"],
  },
  iris: ["#7fe3ff", "#6b7df0", "#3a2a8c"],
  strands: ["#8fe0ff", "#ffe48a", "#c9a4ff"],
  brow: "#b58ad8",
  mouth: "#a04a7c",
  nostril: "#e092bb",
};

/** The middle of the face. */
const FACE = 128;
const EYE = { x: FACE, y: 70, gap: 21 };

const ANCHORS: Record<"hat" | "hatAside" | "headset" | "face" | "neck" | "back" | "wings", Anchor> = {
  hat: { x: FACE, y: 37, scale: 0.92 },
  hatAside: { x: FACE + 23, y: 40, rotate: 24, scale: 0.74 },
  // The cups cover the sides of the head, clear of the eyes.
  headset: { x: FACE, y: 66, scale: 1.52, reach: 20 },
  face: { x: FACE, y: EYE.y, scale: EYE.gap / 11, reach: 20 },
  neck: { x: 126, y: 124, scale: 0.88 },
  // Side-on: the top of the back, just behind the mane.
  back: { x: 74, y: 105 },
  wings: { x: 88, y: 112 },
};

const MUD_SPOTS = [
  "M54 122c4-5 12-3 12 3s-7 8-11 6-5-5-1-9z",
  "M88 134c3-4 10-3 11 2s-5 7-9 6-5-4-2-8z",
  "M108 130c3-3 9-2 9 2s-4 6-7 5-4-4-2-7z",
  "M68 140c3-3 8-2 8 2s-4 5-7 4-3-3-1-6z",
];

const SPARKLES = [
  [30, 60, 0],
  [186, 48, 0.6],
  [184, 142, 1.2],
] as const;

const GLITTER = [
  [44, 82, 0.3],
  [182, 100, 1.1],
  [72, 40, 1.8],
] as const;

export function Horse(props: SpeciesArtProps) {
  return <Foal {...props} look={FOAL} />;
}

export function Unicorn(props: SpeciesArtProps) {
  return <Foal {...props} look={UNICORN} horned />;
}

function Foal({ mood, mud, worn, look, horned = false }: SpeciesArtProps & { look: Look; horned?: boolean }) {
  const { id, paint } = usePaint();
  const winged = worn.back === "wings" || worn.back === "dragonWings";
  const back = winged ? ANCHORS.wings : ANCHORS.back;
  const aside = horned && worn.hat !== undefined && HATS_WORN_ASIDE.has(worn.hat);
  const hat = aside ? ANCHORS.hatAside : worn.hat === "micHeadset" ? ANCHORS.headset : ANCHORS.hat;
  // The horn stands up inside a crown, and pokes out of the top of a closed hat.
  const lift = worn.hat === "crown" ? 9 : worn.hat !== undefined && !OPEN_HATS.has(worn.hat) ? 15 : 0;

  return (
    <>
      <PlushPaints id={id} tones={look.tones} iris={look.iris} />
      <GroundShadow paint={paint} x={98} rx={72} />

      <g className="pet-bob" style={origin(98, 178)}>
        <Wear slot="back" layer="sideBehind" worn={worn} at={back} />

        <g className="pet-tail" style={origin(48, 116)}>
          <path d="M56 112c-20-15-41-2-39 23 1 16-5 24-12 28 9 7 24 5 32-6 9-13 2-24 19-32z" fill={paint("mane")} />
          <path d="M44 113c-14 0-21 11-19 27 1 10-1 17-5 22" stroke={look.strands[0]} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M49 117c-13 2-17 12-16 24 1 8-1 13-4 17" stroke={look.strands[1]} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </g>

        {/* The far legs, in shade so the near pair reads in front. */}
        <Leg x={70} paint={paint} coat="far" />
        <Leg x={108} paint={paint} coat="far" />

        <g className="pet-body" style={origin(96, 176)}>
          {/* A chubby barrel, with the chest rising into the neck. */}
          <path d="M42 130c-1-19 14-28 34-26 12 1 20-1 26-8l44 2c6 14 5 34-2 45-8 11-26 13-50 13-32 0-51-5-52-26z" fill={paint("coat")} />
          <ellipse cx="70" cy="113" rx="22" ry="7" fill={paint("glow")} opacity="0.6" />
          <path d="M56 148c14 9 52 11 76 3-10 8-28 8-44 8-14 0-26-3-32-11z" fill="#2b1535" opacity="0.1" />
          {horned && (
            <g fill={look.strands[1]}>
              <path d="M88 122l1.8 4 4.2.5-3.2 2.8.9 4.2-3.7-2.2-3.7 2.2.9-4.2-3.2-2.8 4.2-.5z" />
              <path d="M99 135l1.2 2.5 2.7.4-2 1.8.5 2.7-2.4-1.4-2.4 1.4.5-2.7-2-1.8 2.7-.4z" fill={look.strands[2]} />
            </g>
          )}
          <MudSplats spots={MUD_SPOTS} count={mud} />
          <ellipse cx={FACE} cy="122" rx="34" ry="14" fill={paint("shade")} />
        </g>

        <Leg x={50} paint={paint} coat="coat" sock />
        {/* Over the back and the near flank, breathing with the body under it. */}
        <g className="pet-body" style={origin(96, 176)}>
          <Wear slot="back" layer="side" worn={worn} at={back} />
        </g>
        <g className="horse-foreleg" style={origin(134, 142)}>
          <Leg x={126} paint={paint} coat="coat" sock />
        </g>
        {mood === "hungry" && <Rumble x={84} y={146} color={look.mouth} />}
        <Wear slot="neck" worn={worn} at={ANCHORS.neck} />

        <g className="pet-head" style={origin(FACE, 114)}>
          {/* The mane falls behind the head and over the near shoulder. */}
          <path
            d="M124 22c-22-7-43 8-43 31-8 8-9 20-4 28-6 11-2 24 9 28-2 9 6 17 17 15 6-1 10-5 12-10l24-20z"
            fill={paint("mane")}
          />
          <path d="M104 28c-13 6-19 18-15 32M88 62c-7 9-7 20-1 28M89 92c-3 10 1 19 10 24" stroke={look.strands[0]} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M97 40c-7 9-6 20 0 29M93 74c-5 8-4 17 2 24" stroke={look.strands[1]} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M158 42c10 7 12 20 8 30 3 8 2 15-3 20l-9-12z" fill={paint("mane")} />

          <g className="pet-ear" style={origin(106, 38)}>
            <Ear paint={paint} />
          </g>
          <g transform={`translate(${FACE * 2} 0) scale(-1 1)`}>
            <g className="pet-ear-alt" style={origin(106, 38)}>
              <Ear paint={paint} />
            </g>
          </g>

          {/* A long face that is still round: wide at the brow, full at the muzzle. */}
          <path
            d="M128 26c25 0 39 16 39 38 0 13-6 20-7 29-1 18-13 29-32 29s-31-11-32-29c-1-9-7-16-7-29 0-22 14-38 39-38z"
            fill={paint("coat")}
          />
          <path d="M128 34c8 6 9 18 8 30 0 10 4 16 9 22h-34c5-6 9-12 9-22-1-12 0-24 8-30z" fill={paint("white")} />
          <ellipse cx="112" cy="46" rx="18" ry="10" fill={paint("glow")} opacity="0.6" />

          <Cheeks x={FACE} y={88} gap={28} mood={mood} paint={paint} size={0.95} />
          <PlushEyes {...EYE} size={1.08} mood={mood} paint={paint} lashes={horned} />
          <Brows x={FACE} y={53} gap={22} mood={mood} color={look.brow} />

          <path d="M128 85c20 0 31 8 31 20 0 13-13 20-31 20s-31-7-31-20c0-12 11-20 31-20z" fill={paint("muzzle")} />
          <ellipse cx="117" cy="92" rx="13" ry="4" fill="#fff" opacity="0.55" />
          <Both axis={FACE}>
            <path d="M113 96c3-3 8-1 8 3s-5 5-7 3-3-4-1-6z" fill={look.nostril} />
          </Both>
          <g className="horse-mouth" style={origin(FACE, 110)}>
            <PlushMouth x={FACE} y={mood === "happy" ? 106 : 108} mood={mood} paint={paint} color={look.mouth} width={12} philtrum={0} />
          </g>

          {/* The forelock, swept to one side between the ears. */}
          <path d="M108 30c5-14 30-18 40-3 6 9 4 20-3 28 0-8-3-14-8-17 0 9-5 17-14 21 3-7 3-13 0-18-6 1-11-1-15-11z" fill={paint("mane")} />
          <path d="M116 27c8-5 19-4 25 3 3 5 4 10 3 15M126 31c5 4 6 10 4 17" stroke={look.strands[0]} strokeWidth="2.3" fill="none" strokeLinecap="round" />
          {horned && <path d="M121 28c6-3 13-1 17 4" stroke={look.strands[1]} strokeWidth="2.2" fill="none" strokeLinecap="round" />}

          {mood === "sad" && <Tear x={101} y={80} />}
          {mood === "vacation" && !worn.face && (
            <g transform={placed(ANCHORS.face)}>
              <AccessoryShape id="sunglasses" reach={ANCHORS.face.reach} />
            </g>
          )}
          <Wear slot="face" worn={worn} at={ANCHORS.face} />
          <Wear slot="hat" layer="behind" worn={worn} at={hat} />
          {horned && !aside && <g transform={lift ? `translate(0 ${-lift})` : undefined}><Horn /></g>}
          <Wear slot="hat" worn={worn} at={hat} />
          {aside && <Horn />}
        </g>

        {mood === "asleep" && <Zzz x={176} y={62} />}
        {mood === "gone" && <VetSign x={176} y={34} />}
        {mood === "happy" && <Sparkles points={SPARKLES} />}
        {horned && mood !== "gone" && mood !== "asleep" && <Sparkles points={GLITTER} color="#f0a5ff" />}
      </g>
    </>
  );
}

/** A short, sturdy leg, from inside the body down to its hoof. */
function Leg({ x, paint, coat, sock = false }: { x: number; paint: Paint; coat: "coat" | "far"; sock?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M-1 132c0-6 22-6 22 0 1 11-1 19-1 28l1 14H0l1-14c0-9-3-17-2-28z" fill={paint(coat)} />
      {sock && <path d="M.6 158c6-3 13-3 19 0l1.4 16H-.4z" fill={paint("white")} />}
      <path d="M0 170c6 2 15 2 21 0l2.5 9c-6 3-20 3-26 0z" fill={paint("hoof")} />
    </g>
  );
}

function Ear({ paint }: { paint: Paint }) {
  return (
    <>
      <path d="M99 46C89 32 88 15 95 6c2-3 5-3 7-1 10 8 17 20 17 34z" fill={paint("coat")} />
      <path d="M102 38c-6-9-7-19-4-26 7 6 12 14 13 24z" fill={paint("pink")} />
    </>
  );
}

/** A spiralled golden horn, up out of the forelock. */
function Horn() {
  return (
    <g>
      <path d="M120 35L129 1l8 33c-4 4-13 4.5-17 1z" fill="#fcc94a" />
      <path d="M129 1l8 33c-2 2-5 3-7 3z" fill="#e99a22" opacity="0.55" />
      <path d="M121.5 30q8 3 14.5-1M123.5 22.500q6 2.5 11-1M125.5 15q4 2 7-.5M127.3 8.500q2 1 3.7 0" stroke="#fff2b8" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>
  );
}
