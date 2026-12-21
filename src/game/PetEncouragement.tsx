import { useEffect, useRef, useState } from "react";
import { Heart, Lightbulb, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import type { Outcome } from "./useGame";
import { PET_MESSAGES, PetMessageDeck, type MessageKind } from "./petMessages";

export function messageKind(outcome: Pick<Outcome, "isCorrect">, helped: boolean): MessageKind {
  return !outcome.isCorrect ? "bad" : helped ? "help" : "good";
}

/** One small speech bubble, no polling, and one timeout only while it is visible. */
export function PetEncouragement({ outcome, helped, hidden }: {
  outcome: Outcome | null; helped: boolean; hidden: boolean;
}) {
  const { t, lang } = useI18n();
  const deck = useRef<PetMessageDeck | null>(null);
  if (!deck.current) deck.current = new PetMessageDeck();
  // A restored result and Strict Mode must never replay an encouragement.
  const seen = useRef(outcome);
  const serial = useRef(0);
  const [speech, setSpeech] = useState<{ kind: MessageKind; index: number; id: number } | null>(null);

  useEffect(() => {
    if (!outcome || outcome === seen.current) return;
    seen.current = outcome;
    const next = deck.current!.next(messageKind(outcome, helped));
    setSpeech(next && !hidden ? { ...next, id: ++serial.current } : null);
  }, [outcome, helped, hidden]);

  useEffect(() => {
    if (hidden) { setSpeech(null); return; }
    if (!speech) return;
    const id = window.setTimeout(() => setSpeech(null), 4500);
    return () => window.clearTimeout(id);
  }, [speech, hidden]);

  const Icon = speech?.kind === "help" ? Lightbulb : speech?.kind === "bad" ? Heart : Sparkles;
  // Laid over the daily streak row, the one place on the board with nothing to
  // tap or read mid-sum. It used to float over the bottom answers.
  return <div className="pointer-events-none absolute inset-x-0 top-0 z-20"
    role="status" aria-live="polite" aria-atomic="true" aria-label={t("petEncouragement")}>
      {speech && !hidden && <div key={speech.id}
        className="pop-in flex min-h-9 items-center gap-2 rounded-xl border border-primary/25 bg-card px-3 py-1.5 text-left shadow-md">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="font-display text-sm font-bold leading-snug text-foreground">{PET_MESSAGES[lang][speech.kind][speech.index]}</p>
      </div>}
  </div>;
}
