import { AccessoryShape } from "./accessories";
import { MudSplats, Rumble, Sparkles, Tear, VetSign, Wear, Zzz, origin, placed, type Anchor, type SpeciesArtProps } from "./parts";
import { Both, Brows, Cheeks, GroundShadow, Paw, PlushEyes, PlushMouth, PlushPaints, usePaint, type Tone } from "./plush";

/** The puppy: a golden coat, big floppy brown ears, and a brown patch over one eye. */

const TONES: Record<string, Tone> = {
  coat: ["#ffe0a3", "#f2bb68", "#cf8a3c"],
  patch: ["#b87a45", "#8f5529", "#5f3318"],
  cream: ["#ffffff", "#fff3df", "#efd2ab"],
  nose: ["#6b5560", "#2c1a20", "#150a0e"],
};
const IRIS: Tone = ["#e79a4b", "#93501f", "#3c1c0c"];
const BROW = "#7a4520";
const MOUTH = "#5e3020";

const EYE = { y: 72, gap: 21 };

const ANCHORS: Record<"hat" | "headset" | "face" | "neck" | "wings" | "cape", Anchor> = {
  hat: { x: 100, y: 35, scale: 1.02 },
  // The headset hugs the sides of the big head, so the boom reaches the mouth.
  headset: { x: 100, y: 50, scale: 1.6 },
  face: { x: 100, y: EYE.y, scale: EYE.gap / 11 },
  neck: { x: 100, y: 118, scale: 1.16 },
  wings: { x: 100, y: 118, scale: 1.7 },
  cape: { x: 92, y: 110, rotate: 11, scale: 1.6 },
};

const MUD_SPOTS = [
  "M60 146c4-5 12-3 12 3s-7 8-11 6-5-5-1-9z",
  "M130 150c3-4 10-3 11 2s-5 7-9 6-5-4-2-8z",
  "M82 126c3-3 9-2 9 2s-4 6-7 5-4-4-2-7z",
  "M122 128c3-3 8-2 8 2s-4 5-7 4-3-3-1-6z",
];

const SPARKLES = [
  [22, 40, 0],
  [180, 36, 0.6],
  [28, 140, 1.2],
] as const;

export function Dog({ mood, mud, worn }: SpeciesArtProps) {
  const { id, paint } = usePaint();
  const back = worn.back;

  return (
    <>
      <PlushPaints id={id} tones={TONES} iris={IRIS} />
      <GroundShadow paint={paint} />

      <g className="pet-bob" style={origin(100, 178)}>
        {/* Back items hang behind the whole puppy: wings out of the shoulders, a cape either side. */}
        {back === "wings" && <Wear slot="back" worn={worn} at={ANCHORS.wings} />}
        {back === "cape" && (
          <>
            <Wear slot="back" worn={worn} at={ANCHORS.cape} />
            <Wear slot="back" worn={worn} at={{ ...ANCHORS.cape, x: 200 - ANCHORS.cape.x, rotate: -(ANCHORS.cape.rotate ?? 0), flip: true }} />
          </>
        )}

        {/* A feathery tail, pale at the tip. */}
        <g className="pet-tail" style={origin(132, 164)}>
          <path d="M126 170c14 0 24-8 28-22 3-13 12-22 21-20 4 1 3 5 1 7 5 0 7 4 3 8 4 1 5 5 0 9 2 3 1 6-4 9-10 9-30 17-47 15z" fill={paint("coat")} />
          <path d="M155 145c3-11 12-19 20-17 4 1 3 5 1 7 5 0 7 4 3 8 4 1 5 5 0 9-5-6-14-9-24-7z" fill={paint("cream")} />
        </g>

        <g className="pet-body" style={origin(100, 178)}>
          <path d="M100 100c-26 0-40 22-43 48-2 20 12 30 43 30s45-10 43-30c-3-26-17-48-43-48z" fill={paint("coat")} />
          <Both>
            <path d="M54 160c-1-16 9-25 20-22 10 3 13 20 7 38-15 3-26-3-27-16z" fill={paint("coat")} />
            <Paw x={64} y={174} rx={15} ry={7.5} fill={paint("coat")} line="#a8672a" />
          </Both>
          <MudSplats spots={MUD_SPOTS} count={mud} />
          <path
            d="M100 104c-16 0-24 11-23 25 2-1 4-1 5 0 0 6 2 11 5 15 1-2 3-3 5-2 1 6 4 11 8 15 4-4 7-9 8-15 2-1 4 0 5 2 3-4 5-9 5-15 1-1 3-1 5 0 1-14-7-25-23-25z"
            fill={paint("cream")}
          />
          <Both>
            <path d="M78 142c-2 12-2 22-1 30h20c1-12 1-22-1-31-4-7-14-7-18 1z" fill={paint("coat")} />
            <Paw x={87} y={172} rx={14} fill={paint("cream")} line="#d3a871" />
          </Both>
          <ellipse cx="100" cy="117" rx="42" ry="13" fill={paint("shade")} />
        </g>

        {mood === "hungry" && <Rumble x={91} y={158} color={MOUTH} />}
        {/* The hunter's sword, slung across the chest from its strap. */}
        {back === "hunterSword" && <Wear slot="back" worn={worn} at={{ x: 100, y: 144, scale: 0.85 }} />}
        <Wear slot="neck" worn={worn} at={ANCHORS.neck} />

        <g className="pet-head" style={origin(100, 112)}>
          <path
            d="M100 29c31 0 49 19 51 45 1 11 4 14 3 22-3 14-24 21-54 21s-51-7-54-21c-1-8 2-11 3-22 2-26 20-45 51-45z"
            fill={paint("coat")}
          />
          {/* A cowlick, the patch, and the pale blaze running up between the eyes. */}
          <path d="M94 32c-1-9 5-14 12-12-3 1-4 3-4 5 4-2 8-1 10 2-5 0-8 3-9 7z" fill={paint("coat")} />
          <path d="M107 52c6-12 26-12 34 0 7 11 6 30-5 36-11 5-26 0-29-12-2-8-3-16 0-24z" fill={paint("patch")} />
          <path d="M100 36c5 6 7 13 7 22 0 10 4 18 10 24H83c6-6 10-14 10-24 0-9 2-16 7-22z" fill={paint("cream")} />
          <ellipse cx="80" cy="45" rx="22" ry="10" fill={paint("glow")} opacity="0.65" />

          <Cheeks y={91} gap={38} mood={mood} paint={paint} />
          <PlushEyes {...EYE} size={1.1} mood={mood} paint={paint} />
          <Brows y={54} gap={22} mood={mood} color={BROW} />

          <path d="M100 79c21 0 33 8 33 19 0 12-14 18-33 18s-33-6-33-18c0-11 12-19 33-19z" fill={paint("cream")} />
          <PlushMouth y={94} mood={mood} paint={paint} color={MOUTH} width={12} />
          <Both>
            <path d="M81 97h.1M77 101.5h.1M83.5 102.500h.1" stroke="#c99a63" strokeWidth="2.4" strokeLinecap="round" />
          </Both>
          <g className="pet-nose" style={origin(100, 87)}>
            <path d="M87 84c0-7 26-7 26 0 0 6-8 11.5-13 11.500S87 90 87 84z" fill={paint("nose")} />
            <ellipse cx="95" cy="82.5" rx="4.5" ry="2" fill="#fff" opacity="0.7" />
          </g>

          {/* Floppy ears, hanging from the top of the head over its sides. */}
          <g className="pet-ear" style={origin(66, 38)}>
            <Ear paint={paint} />
          </g>
          <g transform="translate(200 0) scale(-1 1)">
            <g className="pet-ear-alt" style={origin(66, 38)}>
              <Ear paint={paint} />
            </g>
          </g>

          {mood === "sad" && <Tear x={71} y={82} />}
          {mood === "vacation" && !worn.face && (
            <g transform={placed(ANCHORS.face)}>
              <AccessoryShape id="sunglasses" />
            </g>
          )}
          <Wear slot="face" worn={worn} at={ANCHORS.face} />
          <Wear slot="hat" worn={worn} at={worn.hat === "micHeadset" ? ANCHORS.headset : ANCHORS.hat} />
        </g>

        {mood === "asleep" && <Zzz x={144} y={30} />}
        {mood === "gone" && <VetSign x={100} y={12} />}
        {mood === "happy" && <Sparkles points={SPARKLES} />}
      </g>
    </>
  );
}

function Ear({ paint }: { paint: (name: string) => string }) {
  return (
    <>
      <path d="M72 34C55 26 40 38 34 58c-6 20-6 40 3 47 10 7 20-3 23-18 3-16 8-28 16-38 4-6 2-12-4-15z" fill={paint("patch")} />
      <path d="M60 40c-11 7-17 22-18 40" stroke="#dba36a" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.35" />
    </>
  );
}
