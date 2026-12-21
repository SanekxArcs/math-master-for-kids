import { useState } from "react";
import { useMutation } from "convex/react";
import { motion } from "@/lib/motion";
import {
  BarChart3,
  CalendarDays,
  Check,
  Clock,
  Flame,
  HeartPulse,
  Lightbulb,
  Loader2,
  Sparkles,
  Target,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { moodOf, tick, type GameSettings, type Mood, type Pet } from "@/engine";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/i18n/translations";
import { useI18n } from "@/i18n/useI18n";
import { PetArt } from "@/pets/PetArt";
import { readPet } from "@/game/useStable";
import { AccuracyByOperation, EmptyNote, PracticeTrend, opLabel } from "./charts";
import { NO_ANSWERS, suggest, weeks, type Suggestion } from "./suggestions";
import { DeltaChip, OP_HUE, OP_SYMBOL, Panel, PanelTitle } from "./ui";

export type OverviewData = FunctionReturnType<typeof api.parent.overview>;

const DIFFICULTY_LABEL: Record<string, TranslationKey> = {
  easy: "diffEasy",
  medium: "diffMedium",
  hard: "diffHard",
  expert: "diffExpert",
};

const MOOD_LABEL: Record<Mood, TranslationKey> = {
  happy: "moodHappy",
  ok: "moodOk",
  hungry: "moodHungry",
  dirty: "moodDirty",
  sad: "moodSad",
  sick: "moodSick",
  vacation: "moodVacation",
  asleep: "moodAsleep",
  gone: "moodGone",
};

/** A suggestion acted on, and the settings it replaced. */
export interface AppliedSuggestion {
  suggestion: Suggestion;
  previous: Partial<GameSettings>;
}

/**
 * The first thing a parent sees: how this week went against the last, what
 * is worth doing about it, and the detail underneath for whoever wants it.
 */
export function Overview({
  data,
  settings,
  token,
  applied,
  onApplied,
}: {
  data: OverviewData;
  settings: GameSettings;
  token: string;
  applied: AppliedSuggestion | null;
  onApplied: (applied: AppliedSuggestion | null) => void;
}) {
  const { t } = useI18n();
  const { stats } = data;
  const { current, previous } = weeks(stats.daily);
  const now = Date.now();

  const suggestions = suggest({
    // `??` throughout for a server not yet redeployed with these fields.
    tuned: stats.tuned ?? NO_ANSWERS,
    lastPlayedAt: stats.lastPlayedAt ?? null,
    settings,
    now,
  });

  const week = stats.daily.slice(-7);
  const weekMs = week.reduce((sum, day) => sum + (day.ms ?? 0), 0);
  const averageMs = current.total === 0 ? 0 : weekMs / current.total;
  // Said on every figure below when only the latest answers could be read.
  const range = stats.capped ? t("rangeLatest", { count: stats.sampled }) : t("rangeLast14");

  const percent = (value: number | null) => (value === null ? null : Math.round(value * 100));
  const accuracyNow = percent(current.accuracy);
  const accuracyBefore = percent(previous.accuracy);

  return (
    <div className="space-y-4">
      <Panel>
        <PanelTitle icon={CalendarDays} title={t("thisWeek")} hint={stats.capped ? range : t("vsLastWeek")} />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <WeekTile
            icon={BarChart3}
            hue="var(--primary)"
            label={t("questions")}
            value={String(current.total)}
            delta={<DeltaChip now={current.total} before={previous.total} />}
          />
          <WeekTile
            icon={Target}
            hue="var(--correct)"
            label={t("accuracy")}
            value={accuracyNow === null ? "—" : `${accuracyNow}%`}
            delta={
              accuracyNow !== null && accuracyBefore !== null ? (
                <DeltaChip now={accuracyNow} before={accuracyBefore} unit="%" />
              ) : null
            }
          />
          <WeekTile
            icon={CalendarDays}
            hue="var(--option-0)"
            label={t("daysPractised")}
            value={`${current.daysPractised}/7`}
            delta={<DeltaChip now={current.daysPractised} before={previous.daysPractised} />}
          />
          <WeekTile
            icon={Clock}
            hue="var(--combo)"
            label={t("averageTime")}
            value={averageMs === 0 ? "—" : `${(averageMs / 1000).toFixed(1)}s`}
          />
        </div>
      </Panel>

      <Panel delay={0.05}>
        <PanelTitle icon={Lightbulb} title={t("suggestionsTitle")} hint={t("suggestionsHint")} hue="var(--combo)" />
        <ul className="space-y-2">
          {applied && <AppliedRow applied={applied} token={token} onUndone={() => onApplied(null)} />}
          {suggestions.map((suggestion) => (
            // Keyed on the change too: "Ready for Hard?" applied becomes "Ready for
            // Expert?", which must not inherit the first one's "Applied".
            <SuggestionRow key={`${suggestion.kind}:${JSON.stringify(suggestion.patch ?? null)}`} suggestion={suggestion} token={token} settings={settings} onApplied={onApplied} />
          ))}
        </ul>
      </Panel>

      <PetsPanel token={token} pets={(data.progress?.pets ?? []).flatMap((raw) => readPet(raw) ?? [])} now={now} />

      <div className="grid gap-4 md:grid-cols-2">
        <Panel delay={0.1}>
          <PanelTitle icon={CalendarDays} title={t("practiceLast14")} hint={stats.capped ? range : undefined} />
          <PracticeTrend daily={stats.daily} />
        </Panel>
        <Panel delay={0.12}>
          <PanelTitle icon={Target} title={t("accuracyByOperation")} hint={range} hue="var(--correct)" />
          <AccuracyByOperation byOperation={stats.byOperation} />
        </Panel>
      </div>

      <Panel delay={0.15}>
        <PanelTitle icon={Flame} title={t("worthPractising")} hint={stats.capped ? range : t("worthPractisingHint")} hue="var(--wrong)" />
        {stats.weakest.length === 0 ? (
          <EmptyNote>{t("noRepeatedMistakes")}</EmptyNote>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {stats.weakest.map((entry) => {
              const [op = "", a, b] = entry.fact.split(":");
              const missed = entry.total - entry.correct;
              const wrong = [...new Set(entry.wrongAnswers)].slice(0, 3);
              return (
                <li
                  key={entry.fact}
                  className="flex items-center gap-3 rounded-lg p-2.5"
                  style={{ background: `color-mix(in oklch, ${OP_HUE[op] ?? "var(--primary)"} 10%, var(--card))` }}
                >
                  <span className="min-w-[5.5rem] font-display text-xl font-black tabular-nums">
                    {a} {OP_SYMBOL[op] ?? op} {b}
                  </span>
                  <span className="min-w-0 text-xs text-muted-foreground">
                    <span className="block font-bold text-foreground">
                      {t("missedOf", { missed, total: entry.total })}
                    </span>
                    {wrong.length > 0 && (
                      <span className="block truncate">
                        {t("answeredWith")} <span className="font-bold tabular-nums text-wrong">{wrong.join(", ")}</span>
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function WeekTile({
  icon: Icon,
  hue,
  label,
  value,
  delta,
}: {
  icon: typeof Target;
  hue: string;
  label: string;
  value: string;
  delta?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg p-3" style={{ background: `color-mix(in oklch, ${hue} 10%, var(--card))` }}>
      <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
        <span className="font-display text-2xl font-black tabular-nums">{value}</span>
        {delta}
      </div>
    </div>
  );
}

const SUGGESTION_TEXT: Record<Suggestion["kind"], TranslationKey> = {
  idle: "sugIdle",
  harder: "sugHarder",
  easier: "sugEasier",
  hints: "sugHints",
  weakOp: "sugWeakOp",
  timer: "sugTimer",
  allGood: "sugAllGood",
};

function useSuggestionText({ kind, params }: Suggestion): string {
  const { t } = useI18n();
  return t(SUGGESTION_TEXT[kind], {
    days: params.days ?? 0,
    accuracy: params.accuracy ?? 0,
    op: params.op ? opLabel(t, params.op) : "",
    level: params.difficulty ? t(DIFFICULTY_LABEL[params.difficulty] ?? "diffMedium") : "",
    seconds: params.seconds ?? 0,
  });
}

const rowClass = "flex items-center gap-3 rounded-lg border border-border/60 bg-background/60 p-3";
const rowActionClass =
  "flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border-b-2 border-black/15 px-3 py-1.5 text-sm font-bold transition-[translate,background-color] active:translate-y-px disabled:opacity-60";

/** One piece of advice, with its one-tap fix when it has one. */
function SuggestionRow({
  suggestion,
  token,
  settings,
  onApplied,
}: {
  suggestion: Suggestion;
  token: string;
  settings: GameSettings;
  onApplied: (applied: AppliedSuggestion) => void;
}) {
  const { t } = useI18n();
  const text = useSuggestionText(suggestion);
  const update = useMutation(api.parent.updateSettings);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const good = suggestion.kind === "allGood" || suggestion.kind === "harder";

  const apply = async () => {
    const { patch } = suggestion;
    if (!patch) return;
    setState("saving");
    const previous = Object.fromEntries(
      (Object.keys(patch) as (keyof GameSettings)[]).map((key) => [key, settings[key]]),
    ) as Partial<GameSettings>;
    try {
      await update({ token, patch });
      onApplied({ suggestion, previous });
      setState("idle");
    } catch {
      setState("error");
    }
  };

  return (
    <li className={rowClass}>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full",
          good ? "bg-correct/15 text-correct" : "bg-combo/20 text-combo-foreground dark:text-combo",
        )}
      >
        {good ? <Sparkles className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
      </span>
      <p className="min-w-0 flex-1 text-sm">{text}</p>
      {suggestion.patch && (
        <button
          type="button"
          onClick={apply}
          disabled={state === "saving"}
          className={cn(rowActionClass, "bg-primary text-primary-foreground hover:bg-primary/90")}
        >
          {state === "saving" && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {state === "error" ? t("couldNotSave") : t("apply")}
        </button>
      )}
    </li>
  );
}

/** The last suggestion acted on, with the way back: some of them switch things off. */
function AppliedRow({ applied, token, onUndone }: { applied: AppliedSuggestion; token: string; onUndone: () => void }) {
  const { t } = useI18n();
  const text = useSuggestionText(applied.suggestion);
  const update = useMutation(api.parent.updateSettings);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");

  const undo = async () => {
    setState("saving");
    try {
      await update({ token, patch: applied.previous });
      onUndone();
    } catch {
      setState("error");
    }
  };

  return (
    <li className={rowClass}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-correct/15 text-correct">
        <Check className="size-4" strokeWidth={3} aria-hidden />
      </span>
      <p role="status" className="min-w-0 flex-1 text-sm">
        <span className="block font-bold text-correct">{t("applied")}</span>
        <span className="text-muted-foreground">{text}</span>
      </p>
      <button
        type="button"
        onClick={undo}
        disabled={state === "saving"}
        className={cn(rowActionClass, "bg-secondary text-secondary-foreground")}
      >
        {state === "saving" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Undo2 className="size-3.5" aria-hidden />}
        {state === "error" ? t("couldNotSave") : t("undo")}
      </button>
    </li>
  );
}

/** The pets as of the last backup, brought up to now, so a hungry one shows. */
function PetsPanel({ pets, now, token }: { pets: Pet[]; now: number; token: string }) {
  const { t } = useI18n();
  return (
    <Panel delay={0.08}>
      <VacationControl token={token} pets={pets} />
      <PanelTitle icon={HeartPulse} title={t("petsTitle")} hint={t("petsHint")} hue="var(--option-3)" />
      {pets.length === 0 ? (
        <EmptyNote>{t("noPetsYet")}</EmptyNote>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {pets.map((stored, index) => {
            const pet = tick(stored, now);
            const mood = moodOf(pet);
            const worry = mood === "hungry" || mood === "dirty" || mood === "sad" || mood === "sick" || mood === "gone";
            return (
              <motion.li
                key={pet.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 + index * 0.05 }}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-2.5",
                  worry ? "border-wrong/30 bg-wrong/5" : "border-border/60 bg-background/60",
                )}
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-card shadow-inner">
                  <PetArt species={pet.species} mood={mood} worn={pet.worn} className="size-10" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display font-black">{pet.name}</p>
                  <p className={cn("line-clamp-2 text-xs", worry ? "font-bold text-wrong" : "text-muted-foreground")}>
                    {t(MOOD_LABEL[mood], { name: pet.name })}
                  </p>
                  {pet.alive && (
                    <div className="mt-1.5 flex gap-1" aria-hidden>
                      {(["food", "clean", "happy", "health"] as const).map((stat) => (
                        <span key={stat} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className={cn(
                              "block h-full rounded-full",
                              pet[stat] < 25 ? "bg-wrong" : pet[stat] < 50 ? "bg-combo" : "bg-correct",
                            )}
                            style={{ width: `${pet[stat]}%` }}
                          />
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function VacationControl({ token, pets }: { token: string; pets: Pet[] }) {
  const { t } = useI18n();
  const change = useMutation(api.parent.vacation);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const on = pets.length > 0 && pets.every(p => p.vacation);
  return <div className="mb-4 rounded-xl bg-secondary p-3">
    <h3 className="font-black">🏖️ {t("vacationTitle")}</h3>
    <p className="my-2 text-sm text-muted-foreground">{t("vacationBlurb")}</p>
    <button type="button" disabled={!pets.length || state === "busy"} aria-pressed={on}
      className="rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground disabled:opacity-50"
      onClick={async () => { setState("busy"); try { await change({ token, on: !on }); setState("idle"); } catch { setState("error"); } }}>
      {t(on ? "vacationOff" : "vacationOn")}
    </button>
    {state === "error" && <p role="alert">{t("couldNotSave")}</p>}
  </div>;
}
