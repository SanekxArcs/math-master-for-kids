import { AccessoryShape } from "./accessories";
import { MudSplats, Rumble, Sparkles, Tear, VetSign, Wear, Zzz, origin, placed, type Anchor, type SpeciesArtProps } from "./parts";
import { Both, Brows, Cheeks, GroundShadow, PlushEyes, PlushMouth, PlushPaints, usePaint, type Tone } from "./plush";

/**
 * The bunny: milky fur, one long ear up and one folded over, big hind feet with
 * their pads showing, and a cotton tail peeking out at the side.
 */

const TONES: Record<string, Tone> = {
  coat: ["#fffaf4", "#f3e4d6", "#d3b7a4"],
  cream: ["#ffffff", "#fffaf5", "#ecdacb"],
  pink: ["#ffd3dc", "#fba9bc", "#e57f9b"],
};
const IRIS: Tone = ["#d59af0", "#8a4fb8", "#3a1d56"];
const BROW = "#b08f7c";
const MOUTH = "#8a4a58";

const EYE = { y: 84, gap: 22 };

const ANCHORS: Record<"hat" | "headset" | "face" | "neck" | "wings" | "cape", Anchor> = {
  hat: { x: 100, y: 48, scale: 1 },
  // The headset hugs the sides of the big head, so the boom reaches the mouth.
  headset: { x: 100, y: 64, scale: 1.55 },
  face: { x: 100, y: EYE.y, scale: EYE.gap / 11 },
  neck: { x: 100, y: 125, scale: 1.08 },
  wings: { x: 100, y: 128, scale: 1.55 },
  cape: { x: 86, y: 118, rotate: 6, scale: 1.4 },
};

const MUD_SPOTS = [
  "M62 142c4-5 11-3 11 3s-6 7-10 5-5-4-1-8z",
  "M128 140c3-4 10-3 10 2s-5 7-9 6-4-4-1-8z",
  "M102 142c3-3 8-2 8 2s-4 5-7 4-3-3-1-6z",
  "M84 154c3-3 8-2 8 2s-4 5-7 4-3-3-1-6z",
];

const SPARKLES = [
  [30, 62, 0],
  [176, 60, 0.6],
  [26, 138, 1.2],
] as const;

export function Bunny({ mood, mud, worn }: SpeciesArtProps) {
  const { id, paint } = usePaint();
  const droopy = mood === "sad" || mood === "sick";
  const back = worn.back;

  return (
    <>
      <PlushPaints id={id} tones={TONES} iris={IRIS} />
      <GroundShadow paint={paint} rx={62} />

      <g className="pet-bob" style={origin(100, 178)}>
        {/* Wings and cape hang behind everything, poking out at both sides. */}
        {back === "wings" && <Wear slot="back" worn={worn} at={ANCHORS.wings} />}
        {back === "cape" && (
          <>
            <Wear slot="back" worn={worn} at={ANCHORS.cape} />
            <Wear slot="back" worn={worn} at={{ ...ANCHORS.cape, x: 200 - ANCHORS.cape.x, rotate: -(ANCHORS.cape.rotate ?? 0), flip: true }} />
          </>
        )}

        {/* The cotton tail: a scalloped puff. */}
        <g className="pet-tail" style={origin(140, 160)}>
          <path d="M140 144c4-5 12-4 14 1 6-1 10 4 8 9 5 3 4 11-1 12 0 6-7 9-11 6-5 4-13 0-13-6z" fill={paint("cream")} />
        </g>

        <g className="pet-body" style={origin(100, 178)}>
          <path d="M100 108c-24 0-40 18-43 42-2 19 13 28 43 28s45-9 43-28c-3-24-19-42-43-42z" fill={paint("coat")} />
          <ellipse cx="100" cy="150" rx="27" ry="25" fill={paint("cream")} />
          <MudSplats spots={MUD_SPOTS} count={mud} />
          <ellipse cx="100" cy="123" rx="42" ry="13" fill={paint("shade")} />
        </g>

        {mood === "hungry" && <Rumble x={91} y={150} color={MOUTH} />}
        {/* The hunter's sword, slung across the chest from its strap. */}
        {back === "hunterSword" && <Wear slot="back" worn={worn} at={{ x: 100, y: 150, scale: 0.85 }} />}
        <Wear slot="neck" worn={worn} at={ANCHORS.neck} />

        {/* Little arms held at the chest, and the great big feet. */}
        <Both>
          <path d="M66 132c5-6 13-5 18 1 5 7 7 15 2 18-5 4-11-1-15-6-4-4-8-9-5-13z" fill={paint("coat")} />
          <path d="M78 147c2 2 4 3 6 3" stroke="#c7a792" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <ellipse cx="71" cy="168" rx="19" ry="13" fill={paint("coat")} />
          <ellipse cx="70" cy="171.5" rx="8" ry="5.5" fill={paint("pink")} />
          <circle cx="60" cy="163.5" r="3" fill={paint("pink")} />
          <circle cx="68" cy="160.5" r="3.2" fill={paint("pink")} />
          <circle cx="76.5" cy="162" r="3" fill={paint("pink")} />
        </Both>

        <g className="pet-head" style={origin(100, 120)}>
          {/* Unhappy ears lie down: the straight one swings out to the side. */}
          <g transform={droopy ? "rotate(-48 80 56)" : undefined}>
            <g className="pet-ear" style={origin(82, 58)}>
              <path d="M74 62C62 42 56 18 64 7c3-5 9-6 14-2 12 9 18 32 17 55z" fill={paint("coat")} />
              <path d="M78 54C69 38 65 20 69 13c2-3 5-3 7-1 8 8 12 25 11 42z" fill={paint("pink")} />
            </g>
          </g>
          <g transform={droopy ? "rotate(34 122 56)" : undefined}>
            <g className="pet-ear-alt" style={origin(118, 58)}>
              <path d="M105 60c0-22 6-42 17-49 13-8 27 1 32 17 3 10 3 22-1 27-3 4-9 3-11-2-2-6-6-10-10-10-3 6-5 12-6 19z" fill={paint("coat")} />
              <path d="M113 56c1-18 5-32 12-37 4-3 9-3 12-1-6 7-10 21-13 38z" fill={paint("pink")} />
              <path d="M132 43c-2-8 0-17 6-22 9 3 15 14 16 27-1 8-3 9-6 9-3-7-9-13-16-14z" fill={paint("cream")} />
            </g>
          </g>

          <path
            d="M100 45c29 0 47 17 48 41 0 8 4 11 3 18-3 13-24 20-51 20s-48-7-51-20c-1-7 3-10 3-18 1-24 19-41 48-41z"
            fill={paint("coat")}
          />
          <path d="M91 48c1-7 6-10 11-9-2 1-3 3-3 4 4-2 8 0 9 4-4-1-7 0-9 3z" fill={paint("cream")} />
          <ellipse cx="80" cy="60" rx="22" ry="10" fill={paint("glow")} />

          <Cheeks y={100} gap={35} mood={mood} paint={paint} size={1.15} />
          <PlushEyes {...EYE} size={1.14} mood={mood} paint={paint} lashes />
          <Brows y={66} gap={23} mood={mood} color={BROW} />

          <Both>
            <ellipse cx="92" cy="104" rx="11.5" ry="9" fill={paint("cream")} />
          </Both>
          <PlushMouth y={101} mood={mood} paint={paint} color={MOUTH} width={8} teeth="buck" />
          <path d="M94.5 95.500c0-3 11-3 11 0 0 3-3.5 5.5-5.5 5.500s-5.5-2.5-5.5-5.500z" fill={paint("pink")} />
          <ellipse cx="98" cy="95.2" rx="2.2" ry="1" fill="#fff" opacity="0.8" />
          <Both>
            <path d="M80 103q-13-3-25 0M81 107.500q-11 1-21 6" stroke="#cfb3a1" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </Both>

          {mood === "sad" && <Tear x={71} y={94} />}
          {mood === "vacation" && !worn.face && (
            <g transform={placed(ANCHORS.face)}>
              <AccessoryShape id="sunglasses" />
            </g>
          )}
          <Wear slot="face" worn={worn} at={ANCHORS.face} />
          <Wear slot="hat" worn={worn} at={worn.hat === "micHeadset" ? ANCHORS.headset : ANCHORS.hat} />
        </g>

        {mood === "asleep" && <Zzz x={150} y={38} />}
        {mood === "gone" && <VetSign x={100} y={24} />}
        {mood === "happy" && <Sparkles points={SPARKLES} />}
      </g>
    </>
  );
}
