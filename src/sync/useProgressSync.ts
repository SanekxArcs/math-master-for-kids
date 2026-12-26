import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { convex } from "@/lib/convex";
import { setVacation, type Pet, type Stable } from "@/engine";
import { parseStable, readStable, restoreStable, updateStable, useStable } from "@/game/useStable";
import { currentLevel, setLevel, useLocalLevel } from "@/game/useLocalLevel";
import { readSession } from "@/game/useLocalSession";
import { activeProfile, profileKey } from "./profileScope";
import type { IdentityState } from "./useSync";

function toPet(pet: Pet): Pet {
  const { id, species, name, food, clean, happy, health, alive, updatedAt, diedAt,
    vacation, lastPettedAt, lastPlayedAt, owned, worn } = pet;
  return { id, species, name, food, clean, happy, health, alive, updatedAt, diedAt,
    vacation, lastPettedAt, lastPlayedAt, owned, worn: { ...worn } };
}

export function toBackup(stable: Stable, level: number) {
  const session = readSession();
  let lostFrom: number | null = null;
  try {
    const raw = Number(localStorage.getItem(profileKey("math_master_lost_from")));
    if (Number.isFinite(raw) && raw >= 1) lostFrom = raw;
  } catch { /* storage unavailable */ }
  return {
    coins: stable.coins, lastBonusDay: stable.lastBonusDay, pets: stable.pets.map(toPet),
    inventory: { ...stable.inventory },
    dailyStreak: stable.dailyStreak ?? (stable.lastBonusDay ? 1 : 0),
    prestigeLevels: stable.prestigeLevels ?? 0,
    activeId: stable.activeId, savedAt: stable.savedAt,
    favoriteId: stable.favoriteId ?? stable.activeId,
    wish: stable.wish ? { petId: stable.wish.petId, itemId: stable.wish.itemId } : null,
    level, asleepSince: stable.asleepSince,
    session: session ? JSON.stringify(session) : null, lostFrom,
  };
}

type ServerResult = Extract<FunctionReturnType<typeof api.progress.forDevice>, { status: "ok" }>;
type Progress = NonNullable<ServerResult["progress"]>;
type Remote = { status: "ok"; progress: Progress | null; revision: number | null;
  saveId?: string | undefined; parentBase?: number | undefined;
  holidays?: { on: boolean; at: number }[] | undefined; unchanged?: boolean | undefined };
export interface BackupBase { revision: number | null; savedAt: number }

/** After something the child would hate to lose: a win, a purchase, a new pet. */
const SAVE_MS = 300;
/** Mid-round, when only the score and the question have moved on. */
export const ROUND_SAVE_MS = 20_000;

/** What decides how soon to save: everything but the state of an unfinished round. */
function keepsakes(stable: Stable, level: number): string {
  const round = readSession();
  return JSON.stringify([{ ...stable, savedAt: 0 }, level, !!round && (round.won || round.lost || round.stopped)]);
}

const SENT_KEY = "math_master_backup_sent";
/**
 * Saves are kept until one is acknowledged: the oldest may be the very one the
 * server holds. The bound only keeps the list from filling the storage.
 */
const MAX_SENT = 100;
interface SentSave { saveId: string; savedAt: number }

function readSent(profile = activeProfile()): SentSave[] {
  try {
    const value = JSON.parse(localStorage.getItem(profileKey(SENT_KEY, profile)) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

/**
 * Names a save and notes it down before it is sent. If the reply never comes
 * back, the server's copy still carries the name, and this device knows that
 * the "other" save it is up against is its own.
 */
export function noteSave(savedAt: number, self: string = crypto.randomUUID()): string {
  const saveId = `${self}:${crypto.randomUUID()}`;
  try {
    localStorage.setItem(profileKey(SENT_KEY), JSON.stringify([...readSent().slice(1 - MAX_SENT), { saveId, savedAt }]));
  } catch { /* a lost reply then just asks, as before */ }
  return saveId;
}

/** The local moment a stored save of our own was taken, or null when it is not ours. */
export function ownSavedAt(saveId: string | undefined): number | null {
  return (saveId !== undefined && readSent().find((sent) => sent.saveId === saveId)?.savedAt) || null;
}

function forgetSent(profile: string): void {
  try { localStorage.removeItem(profileKey(SENT_KEY, profile)); } catch { /* storage unavailable */ }
}

export function readBackupBase(profile = activeProfile()): BackupBase | null {
  try {
    const value = JSON.parse(localStorage.getItem(profileKey("math_master_backup_base", profile)) ?? "null");
    return value && (value.revision === null || Number.isFinite(value.revision)) && Number.isFinite(value.savedAt)
      ? value as BackupBase : null;
  } catch { return null; }
}
function storeBase(base: BackupBase, profile = activeProfile()): void {
  try { localStorage.setItem(profileKey("math_master_backup_base", profile), JSON.stringify(base)); } catch { /* memory copy still works */ }
}
function archiveLocal(): void {
  localStorage.setItem(profileKey("math_master_recovery_" + Date.now() + "_" + crypto.randomUUID()),
    JSON.stringify(toBackup(readStable(), currentLevel())));
}

/**
 * Whether only parent holiday switches separate `revision` from the server's.
 * Each switch adds a revision but keeps `parentBase`, and a device save clears
 * it, so a device may have started from any revision in between.
 */
function onlyHolidaysSince(revision: number | null, next: Remote): boolean {
  return revision !== null && next.revision !== null && next.parentBase !== undefined &&
    next.parentBase <= revision && revision < next.revision;
}

/**
 * Adds the parent's holiday switches after revision `from` to this device's
 * save, each at the moment it was made, so days the pets were away are not
 * charged. Without a complete list only the final state is known, and it counts
 * from now. So it does for pets already on holiday here: they could not be cared
 * for, so a switch off heard of late must not charge for the days since.
 */
function addHolidays(stable: Stable, next: Remote, from: number, now: number): Stable {
  const { holidays, parentBase = 0 } = next;
  if (!holidays || holidays.length !== (next.revision ?? 0) - parentBase || stable.pets.some((pet) => pet.vacation)) {
    return setVacation(stable, !!next.progress?.pets.some((pet) => pet.vacation), now);
  }
  return holidays.slice(from - parentBase)
    .reduce((current, { on, at }) => setVacation(current, on, Math.min(at, now)), stable);
}

/** Local-first snapshots. Server revisions, rather than device clocks, decide conflicts. */
export function useProgressSync(identity: IdentityState) {
  const stable = useStable();
  const [level] = useLocalLevel();
  const [retry, setRetry] = useState(0);
  const [ready, setReady] = useState(false);
  const [restoredVersion, setRestoredVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<Remote | null>(null);
  const [base, setBase] = useState<BackupBase | null>(readBackupBase);
  const initialized = useRef(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  // Marks this mount's saves, so the server does not send each one straight back.
  const [self] = useState(() => crypto.randomUUID());
  /** `keepsakes` as last backed up; null when this device's changes are of unknown age. */
  const backedUp = useRef<string | null>(null);
  const dueAt = useRef<number | null>(null);
  const save = useMutation(api.progress.save);
  const args = identity && convex
    ? { profileId: identity.profileId as Id<"profiles">, deviceToken: identity.deviceToken } : null;
  const remote = useQuery(api.progress.forDevice, args ? { ...args, self } : "skip") as Remote |
    { status: "unlinked" | "blocked" } | undefined;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const remember = useCallback((next: BackupBase) => { storeBase(next); setBase(next); }, []);
  const restore = useCallback((backup: Progress, revision: number | null) => {
    setLevel(backup.level);
    for (const [key, value] of [
      ["math_master_session", backup.session ?? null],
      ["math_master_lost_from", backup.lostFrom == null ? null : String(backup.lostFrom)],
    ] as const) {
      if (value === null) localStorage.removeItem(profileKey(key));
      else localStorage.setItem(profileKey(key), value);
    }
    restoreStable({ ...backup, asleepSince: backup.asleepSince ?? null });
    remember({ revision, savedAt: backup.savedAt });
    setRestoredVersion((version) => version + 1);
    setConflict(null);
    setFailed(false);
    setReady(true);
  }, [remember]);

  /**
   * Settles a server save that is ahead of ours without asking anyone, when
   * there is nothing to choose between: it is our own save whose reply was
   * lost, or ours plus a holiday switched by the parent. False means another
   * device really did save.
   */
  const settle = useCallback((next: Remote): boolean => {
    const deviceRevision = next.parentBase ?? next.revision;
    const sentAt = ownSavedAt(next.saveId);
    const stored = readBackupBase();
    // Already caught up, by an earlier mount or by the live query.
    if (stored && stored.revision === next.revision) { remember(stored); return true; }
    const known = sentAt !== null ? { revision: deviceRevision, savedAt: sentAt }
      : stored && onlyHolidaysSince(stored.revision, next) ? stored : null;
    if (!known) return false;
    if (deviceRevision === next.revision) { remember(known); return true; }
    if (!next.progress) return false;
    if (readStable().savedAt === known.savedAt) { restore(next.progress, next.revision); return true; }
    // An earlier switch may already be in, even when the stored save is our own.
    const from = stored && onlyHolidaysSince(stored.revision, next) ? stored.revision : deviceRevision;
    updateStable((current) => addHolidays(current, next, from ?? 0, Date.now()));
    remember({ revision: next.revision, savedAt: -1 });
    return true;
  }, [remember, restore]);

  // Restore once before play; later cloud changes are checked on save.
  useEffect(() => {
    if (initialized.current || remote?.status !== "ok") return;
    initialized.current = true;
    // Our own save already came back, before the first restore did.
    if (remote.unchanged) { settle(remote); setReady(true); return; }
    const local = readStable();
    let initial = readBackupBase();
    if (remote.progress && local.savedAt > 0 && initial && initial.revision !== remote.revision) {
      if (settle(remote)) { setReady(true); return; }
      initial = readBackupBase();
    }
    const legacyRevision = remote.revision as number | null | undefined;
    const revision = legacyRevision ?? (remote.progress ? 0 : null);
    if (!remote.progress) {
      remember({ revision, savedAt: 0 }); setReady(true); return;
    }
    const dirty = local.savedAt > 0 && (initial ? local.savedAt !== initial.savedAt : true);
    const legacyStable = parseStable(JSON.stringify(remote.progress));
    const sameLegacySave = revision === 0 && local.savedAt === remote.progress.savedAt &&
      currentLevel() === remote.progress.level && local.coins === legacyStable.coins &&
      local.lastBonusDay === legacyStable.lastBonusDay && (local.dailyStreak ?? 0) === (legacyStable.dailyStreak ?? 0) && local.activeId === legacyStable.activeId &&
      (local.favoriteId ?? local.activeId) === (legacyStable.favoriteId ?? legacyStable.activeId) &&
      (local.prestigeLevels ?? 0) === (legacyStable.prestigeLevels ?? 0) &&
      JSON.stringify(local.pets) === JSON.stringify(legacyStable.pets) &&
      JSON.stringify(local.wish) === JSON.stringify(legacyStable.wish) &&
      (remote.progress.asleepSince === undefined || local.asleepSince === legacyStable.asleepSince) &&
      (remote.progress.session == null || remote.progress.session === toBackup(local, currentLevel()).session);
    if (!dirty) {
      restore(remote.progress, revision);
    } else if (!initial && sameLegacySave) {
      // Adopt the matching old backup while uploading previously local-only
      // round/sleep fields, without asking a family to choose identical games.
      remember({ revision, savedAt: -1 }); setReady(true);
    } else if (initial && initial.revision === revision) {
      setBase(initial); setReady(true);
    } else if (legacyRevision === undefined && local.savedAt === remote.progress.savedAt) {
      restore(remote.progress, revision);
    } else if (legacyRevision === undefined) {
      // Compatibility while a legacy backend is being upgraded.
      if (local.savedAt < remote.progress.savedAt) restore(remote.progress, revision);
      else { remember({ revision, savedAt: remote.progress.savedAt }); setReady(true); }
    } else {
      setConflict(remote); setReady(true);
    }
  }, [remote, remember, restore, settle]);

  // Apply parent changes immediately when this device has no unsaved work.
  useEffect(() => {
    if (!ready || !base || !remote || remote.status !== "ok" || !remote.progress ||
        (remote.revision ?? 0) <= (base.revision ?? 0) || inFlight.current || conflict) return;
    if (readStable().savedAt === base.savedAt) restore(remote.progress, remote.revision);
    // Mid-round there is nearly always something unsaved; a holiday still lands.
    else if (onlyHolidaysSince(base.revision, remote)) settle(remote);
  }, [ready, base, remote, conflict, restore, settle]);

  const push = useCallback(async (force = false) => {
    if (!args || !base || conflict || inFlight.current) return;
    const current = readStable();
    if (!force && current.savedAt === base.savedAt) return;
    const snapshot = toBackup(current, currentLevel());
    const kept = keepsakes(current, currentLevel());
    // The reply may arrive after a switch to another child's profile.
    const profile = activeProfile();
    const saveId = noteSave(snapshot.savedAt, self);
    dueAt.current = null;
    inFlight.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const result = await save({ ...args, progress: snapshot, baseRevision: base.revision, saveId });
      if (!mounted.current) {
        // Nobody is left to tell, but the next mount starts from this revision.
        const revision = result.status === "ok" && result.applied ? result.revision : undefined;
        if (revision !== undefined && revision > (readBackupBase(profile)?.revision ?? -1)) {
          storeBase({ revision, savedAt: snapshot.savedAt }, profile);
        }
        return;
      }
      if (result.status === "conflict") {
        const next: Remote = { ...result, status: "ok" };
        if (!settle(next)) setConflict(next);
      } else if (result.status === "ok" && result.applied) {
        backedUp.current = kept;
        forgetSent(profile);
        remember({ revision: result.revision ?? base.revision, savedAt: snapshot.savedAt });
        setFailed(false);
      } else setFailed(true);
    } catch { if (mounted.current) setFailed(true); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  }, [args?.profileId, args?.deviceToken, base, conflict, save, remember, settle, self]);
  const saveNow = useCallback(() => push(true), [push]);

  // Every answer changes the save twice. Those wait and go out together; a
  // win or a purchase goes at once and takes them along.
  const kept = useMemo(() => keepsakes(stable, level), [stable, level]);
  const clean = base !== null && stable.savedAt === base.savedAt;
  const midRound = !clean && backedUp.current === kept;
  useEffect(() => { if (clean) backedUp.current = kept; }, [clean, kept]);

  useEffect(() => {
    if (!ready || conflict || !base || clean) { dueAt.current = null; return; }
    const now = Date.now();
    // Counted from the first unsaved change, so steady play cannot postpone it for ever.
    dueAt.current = Math.min(dueAt.current ?? Infinity, now + (midRound ? ROUND_SAVE_MS : SAVE_MS));
    const id = window.setTimeout(() => void push(), Math.max(0, dueAt.current - now));
    return () => window.clearTimeout(id);
  }, [ready, stable, level, base, clean, midRound, retry, conflict, push]);

  useEffect(() => {
    const bump = () => setRetry((n) => n + 1);
    const hide = () => { if (document.visibilityState === "hidden") void push(); };
    const leave = () => void push();
    window.addEventListener("online", bump);
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hide);
    const id = window.setInterval(bump, 30_000);
    return () => { window.removeEventListener("online", bump); window.removeEventListener("pagehide", leave); document.removeEventListener("visibilitychange", hide); window.clearInterval(id); };
  }, [push]);
  useEffect(() => {
    if (readStable().savedAt === 0) return;
    const id = window.setTimeout(() => setReady(true), 4000);
    return () => window.clearTimeout(id);
  }, []);

  const chooseCloud = () => {
    if (!conflict?.progress) return;
    try { archiveLocal(); restore(conflict.progress, conflict.revision); }
    catch { setFailed(true); }
  };
  const chooseDevice = () => {
    if (!conflict) return;
    try {
      archiveLocal();
      if (conflict.progress) localStorage.setItem(profileKey("math_master_cloud_recovery_" + Date.now()), JSON.stringify(conflict.progress));
      // Another device's game is turned down, but not the parent's holiday on top of it.
      if (conflict.progress && conflict.parentBase !== undefined) {
        const { parentBase } = conflict;
        updateStable((current) => addHolidays(current, conflict, parentBase, Date.now()));
      }
      remember({ revision: conflict.revision, savedAt: -1 }); setConflict(null);
    } catch { setFailed(true); }
  };
  return { ready, restoredVersion, failed, saving, saveNow: base && !conflict ? saveNow : null,
    pending: !base || !clean || conflict !== null, midRound,
    conflict, chooseCloud, chooseDevice };
}
