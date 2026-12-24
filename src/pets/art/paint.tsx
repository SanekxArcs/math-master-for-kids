import { useId } from "react";

/** Light, middle and shaded tones of one material. */
export type Tone = readonly [light: string, base: string, dark: string];

export type Paint = (name: string) => string;

/** Names gradients per drawing, so an avatar and a scene can share a page. */
export function usePaint(): { id: (name: string) => string; paint: Paint } {
  const uid = useId();
  const id = (name: string) => `pet-${uid}-${name}`;
  return { id, paint: (name) => `url(#${id(name)})` };
}

/** Each tone as a gradient lit from the top left, sized to whatever it fills. */
export function ToneGradients({ id, tones }: { id: (name: string) => string; tones: Record<string, Tone> }) {
  return (
    <>
      {Object.entries(tones).map(([name, [light, base, dark]]) => (
        <radialGradient key={name} id={id(name)} cx="0.36" cy="0.2" r="0.92">
          <stop stopColor={light} />
          <stop offset="0.48" stopColor={base} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      ))}
    </>
  );
}
