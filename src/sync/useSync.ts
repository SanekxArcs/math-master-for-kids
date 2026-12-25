import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { convex } from "@/lib/convex";
import { DEFAULT_SETTINGS, type GameSettings } from "@/engine";
import { NEW_PIN } from "@/engine/account";
import type { AttemptRecord } from "@/game/useGame";
import {
  clearIdentity,
  getIdentity,
  getSettingsMirror,
  saveIdentity,
  saveSettingsMirror,
  updatePairCode,
  type DeviceIdentity,
} from "./db";
import { enqueue, flush, pendingCount } from "./outbox";
import { activeProfile } from "./profileScope";
import { translate, isLang } from "@/i18n/translations";

const PERSIST_KEY = "math_master_persist_asked";

/**
 * Asks the browser, once, not to evict this device's save when space runs
 * low. An old tablet is always low on space.
 */
export function keepStorage(): void {
  try {
    if (localStorage.getItem(PERSIST_KEY)) return;
    localStorage.setItem(PERSIST_KEY, "1");
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch { /* storage unavailable */ }
}

/** `undefined` while IndexedDB is still being read, `null` when unclaimed. */
export type IdentityState = DeviceIdentity | null | undefined;

export function useDeviceIdentity() {
  const [identity, setIdentity] = useState<IdentityState>(undefined);

  /**
   * Forget this device's credentials and go back to setup.
   *
   * Reached when the server says the profile behind them is gone — deleted
   * from the dashboard, or a deployment reset. Without this the app sits in a
   * permanent error state that clearing site data is the only way out of.
   */
  const unlink = useCallback(async () => {
    await clearIdentity();
    setIdentity(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getIdentity().then((stored) => {
      if (!cancelled) setIdentity(stored);
      // Devices linked before this was asked for.
      if (stored) keepStorage();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const claim = useCallback(
    async (name: string, pin: string, locale: string, avatarEmoji: string) => {
      if (!convex) throw new Error("No backend configured");
      // Shown as it is by the setup form. The server insists on it too.
      if (!NEW_PIN.test(pin)) throw new Error(translate(isLang(locale) ? locale : "pl", "pinTooShort"));

      const created = await convex.action(api.secure.createProfile, {
        name,
        pin,
        locale,
        avatarEmoji,
      });
      const next: DeviceIdentity = {
        profileId: created.profileId,
        deviceToken: created.deviceToken,
        pairCode: created.pairCode,
        name,
      };
      await saveIdentity(next);
      setIdentity(next);
      return next;
    },
    [],
  );

  /**
   * Puts an existing profile on this device with the child's game code —
   * the way back after site data is cleared, or onto a second tablet.
   */
  const link = useCallback(async (pairCode: string) => {
    if (!convex) throw new Error("No backend configured");

    const linked = await convex.action(api.secure.linkChildDevice, { pairCode });
    const next: DeviceIdentity = {
      profileId: linked.profileId,
      deviceToken: linked.deviceToken,
      pairCode: linked.pairCode,
      name: linked.name,
    };
    await saveIdentity(next);
    keepStorage();
    setIdentity(next);
    return next;
  }, []);

  return { identity, claim, link, unlink };
}

/**
 * Settings, local-first.
 *
 * The mirror is read immediately so the first question uses the parent's real
 * configuration even with no signal; Convex then overwrites it live, which is
 * how a change made on the dashboard reaches the tablet mid-session without
 * either side refreshing.
 */
export function useSyncedSettings(identity: IdentityState): {
  settings: GameSettings;
  locale: string | null;
  /** The server no longer recognises this device's profile. */
  unlinked: boolean;
  /** Stopped by the owner, and maybe only for now: the credentials are kept. */
  blocked: boolean;
  /** The profile's current pairing code, once the server has said. */
  pairCode: string | null;
} {
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [locale, setLocale] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSettingsMirror<GameSettings>().then((mirrored) => {
      if (!cancelled && mirrored) setSettings({ ...DEFAULT_SETTINGS, ...mirrored });
    });
    return () => { cancelled = true; };
  }, [identity?.profileId]);

  const remote = useQuery(
    api.attempts.settingsForDevice,
    identity && convex
      ? { profileId: identity.profileId as Id<"profiles">, deviceToken: identity.deviceToken }
      : "skip",
  );

  useEffect(() => {
    if (!remote || remote.status !== "ok" || !remote.settings) return;
    const {
      _id: _ignoredId,
      _creationTime: _ignoredTime,
      profileId: _ignoredProfile,
      updatedAt: _ignoredAt,
      updatedBy: _ignoredBy,
      locale: remoteLocale,
      ...fields
    } = remote.settings;
    setLocale(remoteLocale);

    // Replace wholesale rather than merge, so a setting the parent turned off
    // cannot linger from the mirror. `adaptive` is spelled out because an older
    // row may not have it, and spreading `undefined` would beat the default.
    const next: GameSettings = {
      ...DEFAULT_SETTINGS,
      ...fields,
      adaptive: fields.adaptive ?? DEFAULT_SETTINGS.adaptive,
    };
    setSettings(next);
    void saveSettingsMirror(next);
  }, [remote]);

  const pairCode = remote?.status === "ok" ? remote.pairCode ?? null : null;
  useEffect(() => {
    if (identity && pairCode) void updatePairCode(identity.profileId, pairCode);
  }, [identity, pairCode]);

  return { settings, locale, pairCode,
    unlinked: remote?.status === "unlinked", blocked: remote?.status === "blocked" };
}

export interface SyncStatus {
  pending: number;
  online: boolean;
  syncing: boolean;
  lastError: string | null;
  /** The server does not recognise this device any more. */
  unlinked: boolean;
}

/**
 * Owns the outbox drain. Attempts are written locally first and always; the
 * network is a background concern that never sits on the game loop.
 */
export function useOutboxSync(identity: IdentityState) {
  const [status, setStatus] = useState<SyncStatus>({
    pending: 0,
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    syncing: false,
    lastError: null,
    unlinked: false,
  });

  // A single in-flight drain. Without this, a burst of answers plus an `online`
  // event would start overlapping flushes that fight over the same rows.
  const draining = useRef(false);

  const drain = useCallback(async () => {
    if (!convex || !identity || draining.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    draining.current = true;
    setStatus((s) => ({ ...s, syncing: true }));
    try {
      const { remaining, unlinked } = await flush(convex, identity);
      setStatus((s) => ({
        ...s,
        pending: remaining,
        syncing: false,
        lastError: null,
        unlinked,
      }));
    } catch (error) {
      setStatus((s) => ({
        ...s,
        syncing: false,
        pending: s.pending,
        lastError: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      draining.current = false;
    }
  }, [identity]);

  const record = useCallback(
    async (records: AttemptRecord[]) => {
      await enqueue(records, identity?.profileId ?? activeProfile());
      setStatus((s) => ({ ...s, pending: s.pending + records.length }));
      void drain();
    },
    [drain, identity?.profileId],
  );

  useEffect(() => {
    void pendingCount().then((pending) => setStatus((s) => ({ ...s, pending })));
  }, []);

  useEffect(() => {
    void drain();
  }, [drain]);

  useEffect(() => {
    const goOnline = () => {
      setStatus((s) => ({ ...s, online: true }));
      void drain();
    };
    const goOffline = () => setStatus((s) => ({ ...s, online: false }));

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    // A backstop for the case the browser never fires `online` — common when a
    // tablet wakes from sleep on a flaky network.
    const id = window.setInterval(() => void drain(), 30_000);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.clearInterval(id);
    };
  }, [drain]);

  return { status, record, drain };
}
