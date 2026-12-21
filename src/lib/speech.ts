import { useCallback, useEffect, useState } from "react";
import type { Lang } from "@/i18n/translations";

/**
 * Reading aloud with the device's own voices, for a child who does not read
 * fluently yet. Nothing is downloaded and no text leaves the device.
 *
 * Old tablets often lack a Ukrainian or Polish voice, and reading Ukrainian
 * with an English one is worse than silence, so the buttons only appear when a
 * voice for the language is really there.
 */
function voiceFor(lang: Lang): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const voices = window.speechSynthesis
    .getVoices()
    .filter((voice) => voice.lang.toLowerCase().replace("_", "-").startsWith(lang));
  // On-device first: it answers at once and works offline.
  return voices.find((voice) => voice.localService) ?? voices[0];
}

/** Something to read text aloud with, or null when this device cannot. */
export function useSpeech(lang: Lang): ((text: string) => void) | null {
  const [available, setAvailable] = useState(() => voiceFor(lang) !== undefined);

  // Chrome fills the voice list some time after load and says so with an event.
  useEffect(() => {
    const check = () => setAvailable(voiceFor(lang) !== undefined);
    check();
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.addEventListener?.("voiceschanged", check);
    return () => {
      synth.removeEventListener?.("voiceschanged", check);
      synth.cancel();
    };
  }, [lang]);

  const speak = useCallback(
    (text: string) => {
      const voice = voiceFor(lang);
      if (!voice) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    },
    [lang],
  );

  return available ? speak : null;
}

const SIGNS: Record<Lang, Record<string, string>> = {
  en: { "+": "plus", "−": "minus", "×": "times", "÷": "divided by" },
  pl: { "+": "plus", "−": "minus", "×": "razy", "÷": "podzielić przez" },
  uk: { "+": "плюс", "−": "мінус", "×": "помножити на", "÷": "поділити на" },
};

/** "7 × 8" the way it is said, because voices skip or mangle the signs. */
export function spokenSum(prompt: string, lang: Lang): string {
  return `${prompt.replace(/[+−×÷]/g, (sign) => SIGNS[lang][sign] ?? sign)}?`;
}
