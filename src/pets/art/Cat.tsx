import { AccessoryShape } from "./accessories";
import { MudSplats, Rumble, Sparkles, Tear, VetSign, Wear, Zzz, origin, placed, type Anchor, type SpeciesArtProps } from "./parts";
import { Both, Brows, Cheeks, GroundShadow, Paw, PlushEyes, PlushMouth, PlushPaints, usePaint, type Tone } from "./plush";

/** The cat: a ginger tabby kitten with green eyes, a fluffy bib and a ringed tail. */

const TONES: Record<string, Tone> = {
  coat: ["#ffc97e", "#f79a3e", "#d86a1f"],
  cream: ["#ffffff", "#fff1dc", "#f0cfa6"],
  pink: ["#ffc6cf", "#f798ab", "#d86a86"],
};
const IRIS: Tone = ["#c9f26b", "#5cb342", "#1f5a34"];
const STRIPE = "#bf5315";
const MOUTH = "#7a3a22";

const EYE = { y: 76, gap: 23 };

const ANCHORS: Record<"hat" | "headset" | "face" | "neck" | "wings" | "capeL" | "capeR", Anchor> = {
  hat: { x: 100, y: 37, scale: 1.05 },
  // The headset hugs the sides of the big head, so the boom reaches the mouth.
  headset: { x: 100, y: 52, scale: 1.66 },
  face: { x: 100, y: EYE.y, scale: EYE.gap / 11 },
  neck: { x: 100, y: 118, scale: 1.12 },
  wings: { x: 100, y: 118, scale: 1.6 },
  // The cape is drawn side-on, hanging off one shoulder; from the front it
  // shows on both sides, so it goes on twice, once mirrored.
  capeL: { x: 88, y: 112, rotate: 6, scale: 1.4 },
  capeR: { x: 112, y: 112, rotate: -6, scale: 1.4, flip: true },
};

const MUD_SPOTS = [
  "M64 142c4-5 11-3 11 3s-7 8-10 6-5-5-1-9z",
  "M124 130c3-4 10-3 10 2s-5 7-8 6-5-4-2-8z",
  "M94 128c3-3 9-2 9 2s-4 6-8 5-4-4-1-7z",
  "M128 156c3-3 9-2 9 2s-4 6-7 5-4-4-2-7z",
];

const SPARKLES = [
  [26, 52, 0],
  [176, 34, 0.6],
  [28, 138, 1.2],
] as const;

export function Cat({ mood, mud, worn }: SpeciesArtProps) {
  const { id, paint } = usePaint();
  const back = worn.back;

  return (
    <>
      <PlushPaints id={id} tones={TONES} iris={IRIS} />
      <GroundShadow paint={paint} />

      <g className="pet-bob" style={origin(100, 178)}>
        {/* Wings and cape sit behind the body, poking out on either side. */}
        {back === "wings" && <Wear slot="back" worn={worn} at={ANCHORS.wings} />}
        {back === "cape" && (
          <>
            <Wear slot="back" worn={worn} at={ANCHORS.capeL} />
            <Wear slot="back" worn={worn} at={ANCHORS.capeR} />
          </>
        )}

        <g className="pet-tail" style={origin(130, 170)}>
          <g fill="none">
            <path d="M126 169c30 6 48-14 46-38-1-16-16-24-24-14" stroke="#d86a1f" strokeWidth="17" strokeLinecap="round" />
            <path d="M126 168c29 5 46-14 44-37-1-14-14-22-21-13" stroke="#f79a3e" strokeWidth="13" strokeLinecap="round" />
            <path d="M126 169c30 6 48-14 46-38-1-16-16-24-24-14" stroke={STRIPE} strokeWidth="17" strokeDasharray="6 12" strokeDashoffset="-16" opacity="0.8" />
            <path d="M146 163c13-5 20-17 19-31" stroke="#ffd9a0" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
          </g>
          <circle cx="149" cy="118" r="8.5" fill={paint("cream")} />
        </g>

        <g className="pet-body" style={origin(100, 178)}>
          <path d="M100 100c-25 0-37 22-40 47-2 20 11 31 40 31s42-11 40-31c-3-25-15-47-40-47z" fill={paint("coat")} />
          <Both>
            <path d="M66 126c7 0 12 3 15 8-7 1-12 0-16-2zM62 141c6-1 11 1 14 5-6 2-11 2-15 0z" fill={STRIPE} opacity="0.85" />
            {/* The thigh, with a paw peeping out from under it. */}
            <path d="M58 160c-1-15 8-24 18-22 10 3 12 20 7 38-14 3-24-3-25-16z" fill={paint("coat")} />
            <path d="M60 154c6-1 10 0 13 3-5 3-9 3-13 2z" fill={STRIPE} opacity="0.7" />
            <Paw x={65} y={174} rx={14} ry={7} fill={paint("coat")} line="#b3551a" />
          </Both>
          <MudSplats spots={MUD_SPOTS} count={mud} />
          {/* The bib, ending in tufts of fur. */}
          <path
            d="M100 104c-15 0-23 10-22 23 2-1 4-1 5 0-1 6 1 10 3 14 2-2 4-2 6-1 1 6 4 11 8 15 4-4 7-9 8-15 2-1 4-1 6 1 2-4 4-8 3-14 1-1 3-1 5 0 1-13-7-23-22-23z"
            fill={paint("cream")}
          />
          <Both>
            <path d="M80 142c-2 12-2 22-1 30h18c1-12 1-22-1-31-4-6-13-6-16 1z" fill={paint("coat")} />
            <path d="M80 150c5 0 9 1 12 4-5 2-9 2-12 1z" fill={STRIPE} opacity="0.75" />
            <Paw x={88} y={172} fill={paint("cream")} line="#dcb48b" />
          </Both>
          {/* The head's own shadow, which is what lifts it off the chest. */}
          <ellipse cx="100" cy="116" rx="40" ry="13" fill={paint("shade")} />
        </g>

        {mood === "hungry" && <Rumble x={91} y={158} color={MOUTH} />}
        {/* The hunter's sword, slung across the chest from its strap. */}
        {back === "hunterSword" && <Wear slot="back" worn={worn} at={{ x: 100, y: 144, scale: 0.85 }} />}
        <Wear slot="neck" worn={worn} at={ANCHORS.neck} />

        <g className="pet-head" style={origin(100, 112)}>
          <g className="pet-ear" style={origin(72, 46)}>
            <Ear paint={paint} />
          </g>
          <g transform="translate(200 0) scale(-1 1)">
            <g className="pet-ear-alt" style={origin(72, 46)}>
              <Ear paint={paint} />
            </g>
          </g>

          <path
            d="M100 31c32 0 52 18 53 45 0 6 3 11 9 15-6 1-10 3-13 7-9 14-27 20-49 20s-40-6-49-20c-3-4-7-6-13-7 6-4 9-9 9-15 1-27 21-45 53-45z"
            fill={paint("coat")}
          />
          <ellipse cx="82" cy="46" rx="25" ry="11" fill={paint("glow")} opacity="0.6" />

          {/* Tabby markings: three on the brow, two on each cheek. */}
          <path d="M96.5 31.5h7c1.5 8 .5 15-3.5 21-4-6-5-13-3.5-21z" fill={STRIPE} />
          <Both>
            <path d="M81 34.5l7-2c0 7 2 12 5 17-7-2-11-8-12-15zM49 71c7-2 12-1 16 2-6 3-11 4-16 2zM49 83c6-1 10 0 13 3-5 3-9 3-13 1z" fill={STRIPE} />
          </Both>

          <Cheeks y={92} gap={35} mood={mood} paint={paint} />
          <PlushEyes {...EYE} size={1.14} mood={mood} paint={paint} />
          <Brows y={58} gap={24} mood={mood} color={STRIPE} />

          <ellipse cx="100" cy="103" rx="13" ry="10" fill={paint("cream")} />
          <Both>
            <ellipse cx="90.5" cy="97" rx="13.5" ry="10.5" fill={paint("cream")} />
          </Both>
          <PlushMouth y={94} mood={mood} paint={paint} color={MOUTH} teeth="fangs" />
          <path d="M94 87.5c0-3 12-3 12 0 0 3.5-4 6.5-6 6.5s-6-3-6-6.5z" fill={paint("pink")} />
          <ellipse cx="98" cy="87.3" rx="2.4" ry="1.1" fill="#fff" opacity="0.75" />
          <Both>
            <path d="M80 95q-15-4-30-1M80 99.5q-14 1-27 7" stroke="#fff6e8" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            <path d="M85 96.5h.1M82.5 100.5h.1M88 100.5h.1" stroke="#c98a5c" strokeWidth="2" strokeLinecap="round" />
          </Both>

          {mood === "sad" && <Tear x={70} y={86} />}
          {mood === "vacation" && !worn.face && (
            <g transform={placed(ANCHORS.face)}>
              <AccessoryShape id="sunglasses" />
            </g>
          )}
          <Wear slot="face" worn={worn} at={ANCHORS.face} />
          <Wear slot="hat" worn={worn} at={worn.hat === "micHeadset" ? ANCHORS.headset : ANCHORS.hat} />
        </g>

        {mood === "asleep" && <Zzz x={146} y={34} />}
        {mood === "gone" && <VetSign x={100} y={14} />}
        {mood === "happy" && <Sparkles points={SPARKLES} />}
      </g>
    </>
  );
}

function Ear({ paint }: { paint: (name: string) => string }) {
  return (
    <>
      <path d="M53 66c-6-22-5-40 0-50 2-4 5-4 8-2 12 6 23 15 31 25z" fill={paint("coat")} />
      <path d="M60 54c-3-13-3-23 0-30 9 5 17 11 22 17z" fill={paint("pink")} />
      <path d="M60 50c0-8 3-13 8-16 0 3 1 5 2 7 3-2 6-2 9-1-4 3-7 6-9 10z" fill={paint("cream")} />
    </>
  );
}
