import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "@/lib/motion";
import { Eye, Flag, Flame, HeartCrack, Menu, Moon, Pause, Play, Sun, Trophy } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  displayPoints,
  goalForLevel,
  hasNextLevel,
  favoritePet,
  isAsleep,
  petNeedingCare,
  halfHalfRemoves,
  payPractice,
  payReward,
  DAILY_PRACTICE,
  putToSleep,
  sessionReward,
  coinsForLevel,
  MAX_LEVEL,
  completedLevels,
  settingsForLevel,
  shownMood,
  wakeUp,
  type Reward,
} from "@/engine";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/useI18n";
import { GameHud } from "./GameHud";
import { HalfHalfButton } from "./HalfHalfButton";
import { PowerButton } from "./PowerButton";
import { ProblemCard } from "./ProblemCard";
import { Numpad } from "./Numpad";
import { OptionGrid } from "./OptionGrid";
import { HintPanel, hasPictureHint } from "./HintPanel";
import { GameMenu } from "./GameMenu";
import { countPractice, firstTime } from "./practice";
import { celebrateCombo, celebrateWin } from "./celebrate";
import { playSound } from "./sound";
import { useGame, type AttemptRecord, type StatsSource } from "./useGame";
import { useLocalSession } from "./useLocalSession";
import { useLocalLevel } from "./useLocalLevel";
import { BottomBar, dockIconClass } from "./BottomBar";
import { PetArt } from "@/pets/PetArt";
import { Onboarding, hasOnboarded, markOnboarded } from "@/onboarding/Onboarding";
import { CoinIcon } from "@/pets/CoinCount";
import {
  Backdrop,
  DialogTitle,
  GameDialog,
  SessionStats,
  ghostActionClass,
  primaryActionClass,
  secondaryActionClass,
} from "./GameDialog";
import { readStable, updateStable, useLiveStable, useStable } from "./useStable";
import type { GameSettings } from "@/engine";
import type { SyncStatus } from "@/sync/useSync";
import { SpeakButton } from "@/components/SpeakButton";
import { spokenSum } from "@/lib/speech";
import { DailyStreak } from "./DailyStreak";
import { LevelRewards } from "./LevelRewards";
import { prestigeRun } from "./prestige";
import { PetEncouragement } from "./PetEncouragement";
import { Backdrop as WelcomeBackdrop } from "./WelcomeShell";

/** A one-line message laid over the daily streak row for a few seconds. */
type Note = { icon: "sun" | "coin" | "eye" | "fire"; text: string };
const NOTE_ICON = { sun: Sun, eye: Eye, fire: Flame };

export interface GameScreenProps {
  settings: GameSettings;
  /** Where finished attempts go. The outbox in the real app, a spy in tests. */
  onRecord?: (records: AttemptRecord[]) => void;
  syncStatus?: SyncStatus | null;
  /** What the child already knows, for adaptive question selection. */
  getStats?: StatsSource;
  /** Shown in the menu so a parent can read it without signing in. */
  pairCode?: string | undefined;
}

/**
 * Pure play surface: it is handed its settings and a sink for attempts, and
 * knows nothing about Dexie, Convex or whether a backend exists at all. That is
 * what lets the same component run local-only, synced, and under test.
 */
export function GameScreen({
  settings: baseSettings,
  onRecord,
  syncStatus,
  getStats,
  pairCode,
}: GameScreenProps) {
  const { t, lang } = useI18n();
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  /** Whether the rewards or the menu stopped the clock, and so should start it again. */
  const dialogPausedGame = useRef(false);
  /**
   * The question the hint was opened on, not a plain open flag. A flag outlived
   * the question: answer with the picture showing and the next problem arrived
   * with its hint already open — free help the child never asked for. Tying it
   * to the question id closes it on every new question with no effect to run.
   */
  const [hintFor, setHintFor] = useState<number | null>(null);

  /**
   * The child's level, laid over the parent's settings.
   *
   * Memoised, not computed inline: the game reads a new settings object as a
   * settings change and starts a fresh round, so an object rebuilt on every
   * render would restart the question forever.
   */
  const [level, advanceLevel] = useLocalLevel();
  const settings = useMemo(
    () => settingsForLevel(baseSettings, level),
    [baseSettings, level],
  );

  const onAttempt = useCallback(
    (records: AttemptRecord[]) => {
      // A timeout has no given value, so it is not an answer.
      for (const r of records) {
        if (r.given !== null) window.KidMode?.answer(r.isCorrect);
      }
      onRecord?.(records);
    },
    [onRecord],
  );

  // Points survive a reload. A refresh — a stray swipe, a sleeping tablet, the
  // browser reclaiming the tab — used to drop the child back to zero mid-run,
  // and there is no explaining that to a seven-year-old.
  const [resume, saveSession] = useLocalSession();

  const canLevelUp = hasNextLevel(baseSettings, level);
  const nextGoal = goalForLevel(baseSettings.goalTarget, level + 1);

  const game = useGame({
    settings,
    onAttempt,
    resume,
    onSessionChange: saveSession,
    ...(getStats ? { getStats } : {}),
  });
  const { state } = game;
  const { problem } = state.question;
  const revealed = state.phase !== "asking";
  const outcome = state.outcome;

  // Feedback effects live here, fired once per settled question. Keying on
  // questionId means a re-render can never replay a sound or a confetti burst.
  useEffect(() => {
    if (!outcome) return;
    if (outcome.isCorrect) {
      playSound(outcome.tierUp ? "comboUp" : "correct", settings.soundEnabled);
      if (outcome.tierUp) celebrateCombo();
    } else {
      playSound("wrong", settings.soundEnabled);
    }
  }, [state.questionId, outcome, settings.soundEnabled]);

  // The fanfare is for the moment of winning. A won board restored on a
  // reload, or on coming back from the pets, is already celebrated.
  const celebrated = useRef(state.won);
  useEffect(() => {
    if (!state.won) {
      celebrated.current = false;
      return;
    }
    if (celebrated.current) return;
    celebrated.current = true;
    playSound("win", settings.soundEnabled);
    celebrateWin();
  }, [state.won, settings.soundEnabled]);

  /**
   * Paying out, once per finished session.
   *
   * Keyed on the moment the session *becomes* finished, not on it being
   * finished: a reload of the summary screen restores a finished session, and
   * paying it again there would make refreshing a coin machine.
   */
  const stable = useLiveStable(useStable());
  const shown = favoritePet(stable);
  /** The pet the nudges are about: whoever needs care, else whoever is on screen. */
  const needy = petNeedingCare(stable);
  const [reward, setReward] = useState<Reward | null>(null);
  /** Set when "finish for today" is what ended the session: the payout then puts the pets to bed too. */
  const bedtime = useRef(false);
  const wasFinished = useRef(state.phase === "finished");
  useEffect(() => {
    const finished = state.phase === "finished";
    if (finished === wasFinished.current) return;
    wasFinished.current = finished;
    if (!finished) {
      setReward(null);
      return;
    }
    const now = Date.now();
    const sleep = bedtime.current;
    bedtime.current = false;
    let paid: Reward | null = null;
    updateStable((current) => {
      paid = sessionReward(
        current,
        {
          won: state.won,
          goalEnabled: settings.goalEnabled,
          goal: settings.goalTarget,
          points: displayPoints(state.score),
          level,
        },
        now,
      );
      const next = paid ? payReward(current, paid, now) : current;
      return sleep ? putToSleep(next, now) : next;
    });
    setReward(paid);
  }, [state.phase, state.won, state.lost, state.score, settings.goalEnabled, settings.goalTarget, level]);

  /**
   * The end of the day: the session is closed (and paid, if it earned
   * anything) and the pets go to bed. After a level already won there is
   * nothing left to close, so it is straight to bed.
   */
  const finishToday = () => {
    if (state.phase === "finished") {
      updateStable((current) => putToSleep(current, Date.now()));
      return;
    }
    bedtime.current = true;
    game.stop();
  };

  // "Finish for today" pressed on the pets screen, which is where pause leads.
  // It is carried here so the one place that pays out and puts to bed stays
  // the only one. Cleared at once so a reload or a back-swipe cannot repeat it.
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if ((location.state as { finishToday?: boolean } | null)?.finishToday !== true) return;
    navigate(location.pathname, { replace: true, state: null });
    finishToday();
    // Once, on arrival: the request is consumed by the navigate above.
  }, []);

  /**
   * What an answer brings besides points. Morning: the first answer of a new day wakes the pets, with a little
   * "awake!" note so the child sees their maths did it.
   */
  const asleep = isAsleep(stable);
  const [note, setNote] = useState<Note | null>(null);
  // Keyed on each new answer rather than on the board: the answer that ended
  // the day is already "seen" when bedtime comes, so it never wakes the pets
  // it just put to bed — while a first answer that wins or loses the game
  // straight away still wakes them, and still gets its own dialog.
  const seenOutcome = useRef(outcome);
  useEffect(() => {
    if (!outcome || outcome === seenOutcome.current) return;
    seenOutcome.current = outcome;
    const notes: Note[] = [];

    if (outcome.isCorrect && countPractice(Date.now()) >= DAILY_PRACTICE) {
      // The daily bonus is for the practice, not for the win: a long level may
      // take a child several days, and each of those days counts.
      const before = readStable();
      updateStable((current) => payPractice(current, Date.now()));
      const paid = readStable().coins - before.coins;
      if (paid > 0) {
        playSound("buy", settings.soundEnabled);
        notes.push({ icon: "coin", text: t("practicePaid", { count: DAILY_PRACTICE, coins: paid }) });
      }
    }
    if (asleep) {
      updateStable(wakeUp);
      if (shown) notes.push({ icon: "sun", text: t("petAwake", { name: shown.name }) });
    }
    // Two rules explained at the moment they first matter, instead of on
    // slides before the first sum.
    if (outcome.tierUp && firstTime("combo")) notes.push({ icon: "fire", text: t("tipCombo") });
    if (!outcome.isCorrect && settings.visualHintEnabled && firstTime("miss")) {
      notes.push({ icon: "eye", text: t("tipMiss") });
    }
    if (notes[0]) setNote(notes[0]);
  }, [outcome, asleep, shown, settings.soundEnabled, settings.visualHintEnabled, t]);
  useEffect(() => {
    if (note === null) return;
    const id = window.setTimeout(() => setNote(null), 4000);
    return () => window.clearTimeout(id);
  }, [note]);

  /**
   * A pause for the tab going away outlives the tab coming back: the child
   * returns to the pause card and taps "keep playing" when they are ready,
   * instead of being dropped into a countdown they have not looked at yet.
   */
  useEffect(() => {
    if (state.pausedBy.includes("away")) game.pause();
  }, [state.pausedBy, game.pause]);

  /**
   * How to play: shown by itself the first time, and from the "?" in the dock
   * whenever the child wants it again. The clock stops while it is open — a
   * countdown running behind a picture book would be a trap.
   */
  const [touring, setTouring] = useState(() => !hasOnboarded());
  useEffect(() => {
    if (touring) game.pause();
  }, [touring, game.pause]);
  const endTour = useCallback(() => {
    markOnboarded();
    setTouring(false);
    game.resume();
  }, [game.resume]);

  const canShowHint = settings.visualHintEnabled && hasPictureHint(problem);
  const hintOpen = canShowHint && hintFor === state.questionId;
  const halfHalfOn =
    settings.halfHalfEnabled && state.question.mode === "choice" && halfHalfRemoves(settings.difficulty) > 0;

  /**
   * Moving up a level. The level is banked first, then the board is cleared:
   * the restart is what resets the score, and the new settings arriving right
   * behind it only change the target being played to.
   */
  const startNextLevel = () => {
    advanceLevel();
    game.restart();
  };

  /** On from "finish for today": the same level, with the points it had. */
  const carryOn = () => {
    if (state.won && canLevelUp) startNextLevel();
    else if (state.won || state.lost || !settings.goalEnabled) game.restart();
    else game.playOn();
  };

  /** The clock stands still behind an open dialog, and only starts again if it was running. */
  const holdClock = (hold: boolean) => {
    if (hold) {
      dialogPausedGame.current = !state.paused && state.phase !== "finished";
      if (dialogPausedGame.current) game.pause();
    } else if (dialogPausedGame.current) {
      dialogPausedGame.current = false;
      game.resume();
    }
  };
  const showRewards = (open: boolean) => {
    holdClock(open);
    setRewardsOpen(open);
  };
  const showMenu = (open: boolean) => {
    holdClock(open);
    setMenuOpen(open);
  };
  const prestige = () => {
    if (!baseSettings.goalEnabled || !prestigeRun()) return;
    setRewardsOpen(false);
    game.restart();
  };

  /**
   * Where the right answer was tapped, for its jump into the sum. Tied to the
   * question like the hint, so it can never replay on the next one.
   */
  const [flight, setFlight] = useState<{ questionId: number; from: DOMRect } | null>(null);
  const { answer: giveAnswer, next } = game;
  const pick = useCallback(
    (value: number, from: DOMRect) => {
      if (value === problem.answer) setFlight({ questionId: state.questionId, from });
      giveAnswer(value);
    },
    [problem.answer, state.questionId, giveAnswer],
  );
  /** After a miss the board waits here, until the right answer has been seen and tapped. */
  const waiting = state.phase === "revealed" && outcome?.isCorrect === false;

  const toggleHint = () => {
    if (hintOpen) {
      setHintFor(null);
      return;
    }
    setHintFor(state.questionId);
    game.useVisualHint();
  };

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 pb-28 pt-5 short:gap-2 short:pb-21 short:pt-3 wide:max-w-5xl wide:gap-3 wide:pb-24 wide:pt-3 flat:grid flat:max-w-5xl flat:grid-cols-[minmax(15.5rem,1fr)_minmax(0,1fr)] flat:grid-rows-[auto_auto_auto_1fr] flat:gap-x-3 flat:gap-y-2 flat:py-2 flat:pl-[calc(env(safe-area-inset-left)+0.75rem)] flat:pr-[calc(env(safe-area-inset-right)+5.25rem)]">
      <div className="fixed inset-0 -z-10">
        <WelcomeBackdrop still />
      </div>
      <GameHud
        score={state.score}
        difficulty={settings.difficulty}
        level={level}
        coins={stable.coins}
        prestigeLevels={stable.prestigeLevels ?? 0}
        onLevelClick={() => showRewards(true)}
        syncStatus={syncStatus}
        goal={settings.goalEnabled ? settings.goalTarget : null}
        timer={
          settings.timerEnabled
            ? {
                askedAt: state.askedAt,
                seconds: settings.timerSec,
                running: state.phase === "asking" && !state.paused && !state.usedVisualHint,
              }
            : null
        }
      />

      {/* The daily streak, which doubles as the place for short messages: the
          pet's encouragement, "awake!", a tip. Away while the picture hint is
          open, when every row of the screen is needed. */}
      {!hintOpen && (
        <div className="relative flat:col-start-1 flat:row-start-2">
          <DailyStreak stable={stable} onClick={() => showRewards(true)} />
          <PetEncouragement
            outcome={outcome}
            helped={state.usedHalfHalf || state.usedVisualHint}
            hidden={state.phase === "finished" || state.paused || touring || rewardsOpen || note !== null}
          />
          {note && (
            <p
              role="status"
              className="pop-in pointer-events-none absolute inset-x-0 top-0 z-20 flex min-h-9 items-center gap-2 rounded-xl border border-combo/50 bg-card px-3 py-1.5 font-display text-sm font-black leading-snug shadow-md short:py-0.5 flat:text-xs"
            >
              <NoteIcon icon={note.icon} />
              {note.text}
            </p>
          )}
        </div>
      )}

      {/* The play area takes the leftover height and centres in it, so the
          question sits under the child's eyeline on a tall tablet instead of
          riding at the top with dead space below. */}
      <div
        className={cn(
          "flex flex-1 flex-col justify-center gap-6 short:gap-4 wide:grid wide:grid-cols-2 wide:content-center wide:items-center wide:gap-5 flat:contents",
          hintOpen && "justify-start gap-5",
        )}
      >
      <ProblemCard
        compact={hintOpen}
        waiting={waiting}
        questionId={state.questionId}
        prompt={problem.prompt}
        answer={problem.answer}
        typed={state.question.mode === "type" ? state.typed : null}
        outcome={outcome}
        flyFrom={flight?.questionId === state.questionId ? flight.from : null}
      />

      {/* With the picture open the keypad makes room for it: a child counts
          first and types after. Tiles fold into one row instead. */}
      {!(hintOpen && state.question.mode === "type") && (
        <section className={hintOpen ? "flat:col-start-1 flat:row-start-4" : "flat:col-start-2 flat:row-span-full flat:flex flat:items-center"}>
          {state.question.mode === "type" ? (
            <Numpad
              value={state.typed}
              revealed={revealed}
              onDigit={game.typeDigit}
              onBackspace={game.backspace}
              onSubmit={game.submitTyped}
              onNext={waiting ? next : undefined}
            />
          ) : (
            <OptionGrid
              questionId={state.questionId}
              options={state.question.options}
              answer={problem.answer}
              hidden={state.hidden}
              revealed={revealed}
              chosen={outcome?.given ?? null}
              compact={hintOpen}
              onPick={pick}
              onNext={waiting ? next : undefined}
            />
          )}
        </section>
      )}

      {hintOpen && (
        <section
          key={state.questionId}
          className={cn("pop-in space-y-3 wide:col-start-2 wide:row-start-1 flat:contents", state.question.mode === "choice" && "wide:row-span-2")}
        >
          {/* Keyed per question: a new problem gets a fresh panel rather than
              inheriting a half-finished count from the previous one. */}
          <HintPanel problem={problem} onClose={() => setHintFor(null)} />
          {state.question.mode === "type" && (
            <button type="button" onClick={() => setHintFor(null)} className={cn(primaryActionClass, "short:py-2 short:text-base flat:col-start-1 flat:row-start-4 flat:self-start")}>
              {t("backToKeypad")}
            </button>
          )}
        </section>
      )}
      </div>

      {/* Paused by the tab going away — the deliberate pause is the pets
          screen. A child who comes back to the tablet is never dropped
          straight into a running countdown they have not looked at yet. */}
      <AnimatePresence>
        {state.paused && state.phase !== "finished" && !touring && !rewardsOpen && !menuOpen && (
          <Backdrop>
            <GameDialog hero={<Pause className="size-10" fill="currentColor" strokeWidth={0} aria-hidden />}>
              <DialogTitle>{t("paused")}</DialogTitle>
              <p className="mt-1.5 text-sm text-muted-foreground">{t("pausedBlurb")}</p>
              <SessionStats score={state.score} className="mt-5" />

              <button type="button" onClick={game.resume} className={cn(primaryActionClass, "mt-6")}>
                <Play className="size-5" fill="currentColor" aria-hidden />
                {t("keepPlaying")}
              </button>
              <Link to="/pets" className={cn(secondaryActionClass, "mt-3")}>
                <PetArt species={shown?.species ?? "horse"} className="size-7" />
                {t("visitHorse")}
              </Link>
              <button type="button" onClick={finishToday} className={cn(ghostActionClass, "mt-1")}>
                <Moon className="size-4" aria-hidden />
                {t("finishToday")}
              </button>
            </GameDialog>
          </Backdrop>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {state.phase === "finished" && !rewardsOpen && (
          <Backdrop>
            {asleep ? (
              // Bedtime. The pet itself is the badge, fast asleep.
              <GameDialog
                tone="night"
                hero={
                  <PetArt
                    species={shown?.species ?? "horse"}
                    mood="asleep"
                    animated
                    className="size-20"
                  />
                }
              >
                <DialogTitle>
                  {shown ? t("goodNight", { name: shown.name }) : t("goodNightPlain")}
                </DialogTitle>
                {shown && (
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {t("goodNightBlurb", { name: shown.name })}
                  </p>
                )}
                <SessionStats score={state.score} className="mt-5" />
                {reward && <RewardCard reward={reward} />}
                <button type="button" onClick={carryOn} className={cn(secondaryActionClass, "mt-6")}>
                  <Play className="size-5" aria-hidden />
                  {t("playMore")}
                </button>
              </GameDialog>
            ) : state.lost ? (
              // Lost. Said plainly, with the way back up right under it.
              <GameDialog tone="lost" hero={<HeartCrack className="size-11" aria-hidden />}>
                <DialogTitle>{t("lostTitle")}</DialogTitle>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {t("lostBlurb", { points: state.score.rawPoints })}
                </p>
                <SessionStats score={state.score} className="mt-5" />
                <button type="button" onClick={game.restart} className={cn(primaryActionClass, "mt-6")}>
                  <Play className="size-5" fill="currentColor" aria-hidden />
                  {t("tryLevelAgain", { level })}
                </button>
                <Link to="/pets" className={cn(ghostActionClass, "mt-1")}>
                  <PetArt species={shown?.species ?? "horse"} className="size-7" />
                  {t("visitHorse")}
                </Link>
                {stable.pets.length > 0 && (
                  <button type="button" onClick={finishToday} className={ghostActionClass}>
                    <Moon className="size-4" aria-hidden />
                    {t("finishToday")}
                  </button>
                )}
              </GameDialog>
            ) : (
              <GameDialog
                tone={state.won ? "win" : "primary"}
                hero={
                  state.won ? (
                    <Trophy className="size-11" aria-hidden />
                  ) : (
                    <Flag className="size-10" aria-hidden />
                  )
                }
              >
                <DialogTitle className={cn(state.won && "text-correct")}>
                  {state.won
                    ? level > 1
                      ? t("levelCleared", { level })
                      : t("goalReached")
                    : t("sessionOver")}
                </DialogTitle>
                <SessionStats score={state.score} className="mt-5" />
                {reward && <RewardCard reward={reward} />}

                {/* Advance only after a win; later levels at the target ceiling
                    still pay increasing coin rewards, up to level twenty. */}
                {state.won && canLevelUp ? (
                  <>
                    <button type="button" onClick={startNextLevel} className={cn(primaryActionClass, "mt-6 flex-col gap-0")}>
                      {t("nextLevel", { level: level + 1 })}
                      <span className="flex items-center gap-2 text-sm font-bold text-primary-foreground/80">
                        <span>{t("nextLevelGoal", { points: nextGoal })}</span>
                        {/* What the next level pays, so moving up has a visible prize. */}
                        <span
                          className="flex items-center gap-1 rounded-full bg-black/15 py-0.5 pl-0.5 pr-2 text-primary-foreground"
                          aria-label={`${coinsForLevel(nextGoal, level + 1, stable.prestigeLevels)} ${t("coins", { coins: coinsForLevel(nextGoal, level + 1, stable.prestigeLevels) })}`}
                        >
                          <CoinIcon className="size-4" />
                          <span aria-hidden>{coinsForLevel(nextGoal, level + 1, stable.prestigeLevels)}</span>
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={game.restart} className={cn(secondaryActionClass, "mt-3")}>
                      {t("sameLevel", { level })}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={carryOn} className={cn(primaryActionClass, "mt-6")}>
                    {t(state.won || !settings.goalEnabled ? "playAgain" : "keepPlaying")}
                  </button>
                )}

                <button type="button" onClick={() => showRewards(true)} className={cn(secondaryActionClass, "mt-3 py-2 text-sm")}>
                  {t(state.won && level === MAX_LEVEL ? "prestigeTitle" : "levelRewardsTitle")}
                </button>
                <Link
                  to="/pets"
                  className={cn(ghostActionClass, "mt-1", needy && "animate-pulse text-foreground")}
                >
                  <PetArt species={needy?.species ?? shown?.species ?? "horse"} className="size-7" />
                  {needy ? t("horseNeedsYou", { name: needy.name }) : t("visitHorse")}
                </Link>
                {stable.pets.length > 0 && (
                  <button type="button" onClick={finishToday} className={ghostActionClass}>
                    <Moon className="size-4" aria-hidden />
                    {t("finishToday")}
                  </button>
                )}
              </GameDialog>
            )}
          </Backdrop>
        )}
      </AnimatePresence>

      <AnimatePresence>{touring && <Onboarding settings={settings} brief={!hasOnboarded()} onDone={endTour} />}</AnimatePresence>
      <AnimatePresence>
        {menuOpen && (
          <GameMenu
            pairCode={pairCode}
            onClose={() => showMenu(false)}
            onHowToPlay={() => {
              // The tour stops the clock itself, and starts it again when done.
              dialogPausedGame.current = false;
              setMenuOpen(false);
              setTouring(true);
            }}
          />
        )}
      </AnimatePresence>

      <BottomBar rail className="grid-cols-[1fr_auto_auto_auto_1fr] gap-2 max-[420px]:gap-1 sm:gap-3">
        {/* One quiet button for everything that is not playing, well away from
            the buttons a child is meant to use. */}
        <button
          type="button"
          onClick={() => showMenu(true)}
          aria-label={t("menu")}
          title={t("menu")}
          className={cn(dockIconClass, "shrink-0 justify-self-start bg-muted/70")}
        >
          <Menu className="size-5" aria-hidden />
        </button>

        {/* The lifelines flank the centre button. A slot is kept even when one
            is switched off, so the centre stays dead centre; one that is on but
            not usable right now — no picture for this sum, 50:50 recharging —
            shows greyed. */}
        {halfHalfOn ? (
          <HalfHalfButton
            readyAt={state.halfHalfReadyAt}
            cooldownSec={settings.halfHalfCooldownSec}
            usedThisRound={state.usedHalfHalf}
            disabled={revealed}
            onUse={game.useHalfHalf}
          />
        ) : (
          <span className="size-12" aria-hidden />
        )}

        {/* Pause and the pets are one button: stepping away from the sums is
            going to see the pets. The pets screen holds the paused game — keep
            playing, or finish for today and put everyone to bed. The session
            is saved as it goes, so leaving the screen loses nothing.

            Raised out of the dock like a console's centre button, with the pet
            living in it and a pause badge to say what a tap does. One that
            needs care wiggles, and gets a dot — a nudge that needs no reading. */}
        <div className="relative -my-5 size-18 justify-self-center flat:my-0 flat:size-14">
        <Link
          to="/pets"
          aria-label={t("pauseAndPets")}
          className="relative flex size-full items-center justify-center rounded-full border-b-4 border-black/15 bg-linear-to-b from-secondary to-accent shadow-[0_8px_18px_-6px_var(--primary)] ring-4 ring-card transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:scale-95 active:border-b-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className={cn("flex", needy && !asleep ? "loop-wiggle" : !asleep && shown?.alive !== false && "loop-bob")}>
            {/* Keyed on the mood so waking up is a pop, not a quiet swap. */}
            <span key={shown ? shownMood(stable, shown) : "none"} className="pop-in flex">
              <PetArt
                species={shown?.species ?? "horse"}
                mood={shown ? shownMood(stable, shown) : "ok"}
                className="size-12 flat:size-10"
              />
            </span>
          </span>
          <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border-[3px] border-card bg-primary text-primary-foreground shadow">
            <Pause className="size-3" fill="currentColor" strokeWidth={0} aria-hidden />
          </span>
          {needy && (
            <span className="absolute -right-0.5 -top-0.5 flex size-4">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-wrong opacity-75" />
              <span className="relative inline-flex size-4 rounded-full border-2 border-card bg-wrong" />
            </span>
          )}
        </Link>
        </div>

        {settings.visualHintEnabled ? (
          <PowerButton
            icon={<Eye className="size-5" aria-hidden />}
            onClick={toggleHint}
            // After a miss the picture is there to learn from, and free.
            disabled={!canShowHint || (revealed && !waiting)}
            invite={waiting && !hintOpen}
            active={hintOpen}
            aria-expanded={hintOpen}
            aria-label={hintOpen ? t("hideHint") : (waiting ? t("showHint") : `${t("showHint")} (${t("hintCost")})`)}
          />
        ) : (
          <span className="size-12" aria-hidden />
        )}

        <SpeakButton text={spokenSum(problem.prompt, lang)} className="justify-self-end" />
      </BottomBar>
      <LevelRewards open={rewardsOpen} onOpenChange={showRewards} level={level} baseGoal={baseSettings.goalTarget}
        prestigeLevels={stable.prestigeLevels ?? 0} earnedLevels={completedLevels(level, state.won)}
        canPrestige={baseSettings.goalEnabled && completedLevels(level, state.won) > 0}
        goalEnabled={baseSettings.goalEnabled} onPrestige={prestige} />
    </main>
  );
}

function NoteIcon({ icon }: { icon: Note["icon"] }) {
  if (icon === "coin") return <CoinIcon className="size-6 shrink-0" />;
  const Icon = NOTE_ICON[icon];
  return <Icon className="size-5 shrink-0 text-primary" aria-hidden />;
}

/** Coins earned, as a gold card that pops in after the numbers have counted up. */
function RewardCard({ reward }: { reward: Reward }) {
  const { t } = useI18n();
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 16, delay: 0.7 }}
      className="mt-3 flex items-center gap-3 rounded-lg border border-combo/40 bg-linear-to-b from-combo/25 to-combo/10 px-4 py-3 text-left font-display font-black text-combo-foreground dark:text-combo"
    >
      <motion.span
        className="flex"
        initial={{ rotateY: 0 }}
        animate={{ rotateY: 720 }}
        transition={{ duration: 1.1, ease: "easeOut", delay: 0.7 }}
        style={{ transformPerspective: 200 }}
      >
        <CoinIcon className="size-10" />
      </motion.span>
      <div>
        <p className="text-2xl leading-tight">{t("coinsEarned", { coins: reward.coins })}</p>
        {reward.bonus > 0 && <p className="text-sm">{t("dailyBonus", { coins: reward.bonus })}</p>}
      </div>
    </motion.div>
  );
}
