import { AccessoryShape } from "./accessories";
import { MudSplats, Rumble, Sparkles, Tear, VetSign, Wear, Zzz, origin, placed, type Anchor, type SpeciesArtProps } from "./parts";
import { Both, Brows, Cheeks, GroundShadow, Paw, PlushEyes, PlushMouth, PlushPaints, usePaint, type Tone } from "./plush";

/**
 * The tiger: a chunky blue one with amber eyes, bold navy stripes, round ears
 * and a huge silly grin. Its tail curls up on the left, the other way from the
 * cat's.
 */

const TONES: Record<string, Tone> = {
  coat: ["#a9d2ff", "#5f9bf5", "#2f62cf"],
  cream: ["#ffffff", "#f3f8ff", "#c3d6f7"],
  pink: ["#ffc1d3", "#f58aa9", "#cf5a82"],
};
const IRIS: Tone = ["#ffe45c", "#f5a81c", "#a14d08"];
const STRIPE = "#1b2f7d";
const MOUTH = "#1e2a5e";

const EYE = { y: 71, gap: 23 };

const ANCHORS: Record<"hat" | "headset" | "face" | "neck" | "wings" | "capeL" | "capeR" | "sword", Anchor> = {
  hat: { x: 100, y: 34, scale: 1.12 },
  // The headset hugs the sides of the big head, so the boom reaches the grin.
  headset: { x: 100, y: 46, scale: 1.72 },
  face: { x: 100, y: EYE.y, scale: EYE.gap / 11 },
  neck: { x: 100, y: 122, scale: 1.2 },
  wings: { x: 100, y: 118, scale: 1.75 },
  // The cape is drawn side-on, hanging off one shoulder; from the front it
  // shows on both sides, so it goes on twice, once mirrored.
  capeL: { x: 86, y: 114, rotate: 6, scale: 1.45 },
  capeR: { x: 114, y: 114, rotate: -6, scale: 1.45, flip: true },
  sword: { x: 100, y: 146, scale: 0.95 },
};

const MUD_SPOTS = [
  "M58 142c4-5 11-3 11 3s-7 8-10 6-5-5-1-9z",
  "M126 128c3-4 10-3 10 2s-5 7-8 6-5-4-2-8z",
  "M94 130c3-3 8-2 8 2s-4 5-7 4-3-3-1-6z",
  "M130 156c3-3 9-2 9 2s-4 6-7 5-4-4-2-7z",
];

const SPARKLES = [
  [22, 44, 0],
  [178, 40, 0.6],
  [174, 142, 1.2],
] as const;

export function Tiger({ mood, mud, worn }: SpeciesArtProps) {
  const { id, paint } = usePaint();
  const back = worn.back;

  return (
    <>
      <PlushPaints id={id} tones={TONES} iris={IRIS} />
      <GroundShadow paint={paint} rx={70} />

      <g className="pet-bob" style={origin(100, 178)}>
        {/* Wings and cape sit behind the body, poking out on either side. */}
        {back === "wings" && <Wear slot="back" worn={worn} at={ANCHORS.wings} />}
        {back === "cape" && (
          <>
            <Wear slot="back" worn={worn} at={ANCHORS.capeL} />
            <Wear slot="back" worn={worn} at={ANCHORS.capeR} />
          </>
        )}

        {/* A long, thick tail curling up beside the body, ringed in navy. */}
        <g className="pet-tail" style={origin(68, 170)}>
          <g fill="none">
            <path d="M72 169c-32 6-52-14-50-40 2-18 18-26 28-14" stroke="#2f62cf" strokeWidth="19" strokeLinecap="round" />
            <path d="M72 168c-31 5-50-14-48-39 2-16 16-23 25-13" stroke="#5f9bf5" strokeWidth="14" strokeLinecap="round" />
            <path d="M72 169c-32 6-52-14-50-40 2-18 18-26 28-14" stroke={STRIPE} strokeWidth="19" strokeDasharray="7 13" strokeDashoffset="-14" />
          </g>
          <circle cx="49.5" cy="116" r="10" fill={STRIPE} />
          <path d="M44 112q3-4 8-3" stroke="#6d86d8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>

        <g className="pet-body" style={origin(100, 178)}>
          <path d="M100 102c-28 0-42 22-45 47-2 20 13 29 45 29s47-9 45-29c-3-25-17-47-45-47z" fill={paint("coat")} />
          <Both>
            <path d="M61 128c8-1 14 2 18 7-8 2-14 1-20-1zM57 142c7-1 13 1 16 5-6 3-12 2-17 0z" fill={STRIPE} />
            <path d="M52 160c-1-16 10-25 21-22 10 3 13 20 7 38-15 3-27-3-28-16z" fill={paint("coat")} />
            <path d="M54 154c7-2 12 0 15 4-6 3-11 3-15 1zM56 164c5-1 9 0 12 3-4 2-8 2-11 1z" fill={STRIPE} />
            <Paw x={63} y={174} rx={15} ry={7.5} fill={paint("coat")} line={STRIPE} />
          </Both>
          <MudSplats spots={MUD_SPOTS} count={mud} />
          <path
            d="M100 106c-16 0-25 11-24 25 2-1 4-1 5 0 0 6 2 10 5 14 2-2 4-2 6-1 1 6 4 10 8 14 4-4 7-8 8-14 2-1 4-1 6 1 3-4 5-8 5-14 1-1 3-1 5 0 1-14-8-25-24-25z"
            fill={paint("cream")}
          />
          <Both>
            <path d="M77 143c-2 12-2 21-1 29h21c1-12 1-21-1-30-4-7-15-7-19 1z" fill={paint("coat")} />
            <path d="M77 150c6-1 11 1 14 4-6 3-10 3-14 1zM76 160c5 0 8 1 11 3-4 2-8 2-11 1z" fill={STRIPE} />
            <Paw x={86.5} y={172} rx={14.5} ry={9} fill={paint("cream")} line="#93aede" />
          </Both>
          <ellipse cx="100" cy="119" rx="44" ry="13" fill={paint("shade")} />
        </g>

        {mood === "hungry" && <Rumble x={91} y={160} color={MOUTH} />}
        {back === "hunterSword" && <Wear slot="back" worn={worn} at={ANCHORS.sword} />}
        <Wear slot="neck" worn={worn} at={ANCHORS.neck} />

        <g className="pet-head" style={origin(100, 114)}>
          <g className="pet-ear" style={origin(66, 48)}>
            <Ear paint={paint} />
          </g>
          <g transform="translate(200 0) scale(-1 1)">
            <g className="pet-ear-alt" style={origin(66, 48)}>
              <Ear paint={paint} />
            </g>
          </g>

          <path
            d="M100 27c34 0 54 19 56 46 0 6 3 10 8 14-5 1-8 3-10 6 2 3 2 5 1 8-10 13-29 19-55 19s-45-6-55-19c-1-3-1-5 1-8-2-3-5-5-10-6 5-4 8-8 8-14 2-27 22-46 56-46z"
            fill={paint("coat")}
          />
          <ellipse cx="80" cy="43" rx="26" ry="11" fill={paint("glow")} opacity="0.6" />

          <path d="M95.5 27.500h9c2 8 1 16-4.5 23-5.5-7-6.5-15-4.5-23z" fill={STRIPE} />
          <Both>
            <path
              d="M80 30l8-2c0 8 2 13 5 18-8-3-13-8-13-16zM64 38l7-4c-1 7 0 12 3 17-7-3-10-7-10-13zM45 69c8-2 14-1 18 3-7 3-13 4-18 2zM45 82c7-1 12 1 15 4-5 3-10 3-16 1z"
              fill={STRIPE}
            />
          </Both>

          <Cheeks y={89} gap={38} mood={mood} paint={paint} />
          <PlushEyes {...EYE} size={1.2} mood={mood} paint={paint} />
          <Brows y={52} gap={25} mood={mood} color={STRIPE} />

          <ellipse cx="100" cy="104" rx="19" ry="12" fill={paint("cream")} />
          <Both>
            <ellipse cx="87.5" cy="95" rx="18" ry="12.5" fill={paint("cream")} />
          </Both>
          {/* The grin is there even on an ordinary day. */}
          <PlushMouth y={92} mood={mood === "ok" || mood === "vacation" ? "happy" : mood} paint={paint} color={MOUTH} width={mood === "happy" ? 17 : 13} teeth="fangs" />
          <path d="M92 85c0-4 16-4 16 0 0 4.5-5 8-8 8s-8-3.5-8-8z" fill={paint("pink")} />
          <ellipse cx="97" cy="84.5" rx="3.2" ry="1.3" fill="#fff" opacity="0.75" />
          <Both>
            <path d="M75 94q-15-5-31-2M75 99q-15 1-28 7" stroke="#eaf2ff" strokeWidth="1.7" fill="none" strokeLinecap="round" />
            <path d="M79.5 95h.1M76.5 99.500h.1M82 100h.1" stroke="#6d86c8" strokeWidth="2.2" strokeLinecap="round" />
          </Both>

          {mood === "sad" && <Tear x={70} y={82} />}
          {mood === "vacation" && !worn.face && (
            <g transform={placed(ANCHORS.face)}>
              <AccessoryShape id="sunglasses" />
            </g>
          )}
          <Wear slot="face" worn={worn} at={ANCHORS.face} />
          <Wear slot="hat" worn={worn} at={worn.hat === "micHeadset" ? ANCHORS.headset : ANCHORS.hat} />
        </g>

        {mood === "asleep" && <Zzz x={150} y={30} />}
        {mood === "gone" && <VetSign x={100} y={12} />}
        {mood === "happy" && <Sparkles points={SPARKLES} />}
      </g>
    </>
  );
}

function Ear({ paint }: { paint: (name: string) => string }) {
  return (
    <>
      <circle cx="59" cy="34" r="19" fill={paint("coat")} />
      <path d="M41.5 40A19 19 0 0 1 72 20.500l-4 6A13 13 0 0 0 47.5 37z" fill={STRIPE} />
      <circle cx="61" cy="37" r="10.5" fill={paint("cream")} />
    </>
  );
}
