import { Volume2 } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import { useSpeech } from "@/lib/speech";
import { cn } from "@/lib/utils";

/** Reads `text` aloud. Renders nothing on a device without a voice for the language. */
export function SpeakButton({ text, className }: { text: string; className?: string }) {
  const { t, lang } = useI18n();
  const speak = useSpeech(lang);
  if (!speak) return null;
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label={t("readAloud")}
      title={t("readAloud")}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-primary transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
        className,
      )}
    >
      <Volume2 className="size-5" aria-hidden />
    </button>
  );
}
