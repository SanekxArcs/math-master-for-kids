// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { NEW_STABLE, newPet, accessoriesFor, type Stable } from "@/engine";
import { parseStable, updateStable } from "@/game/useStable";
import { readLevel, raiseLevel } from "@/game/useLocalLevel";
import { readSession, writeSession } from "@/game/useLocalSession";

const remote = vi.hoisted(() => ({ value: undefined as unknown }));
const save = vi.hoisted(() => vi.fn(async (_args: unknown): Promise<unknown> => ({ status: "ok", applied: true })));

vi.mock("convex/react", () => ({
  useQuery: () => remote.value,
  useMutation: () => save,
}));
vi.mock("@/lib/convex", () => ({ convex: {} }));

const { useProgressSync, toBackup, ROUND_SAVE_MS } = await import("./useProgressSync");

const identity = { profileId: "p1", deviceToken: "t1", pairCode: "ABC234", name: "Zosia" };
const T0 = new Date(2026, 8, 25, 9, 0).getTime();

function local(): Stable {
  return parseStable(localStorage.getItem("math_master_stable"));
}

function backup(overrides: Partial<Stable & { level: number }> = {}) {
  return {
    status: "ok",
    progress: {
      ...NEW_STABLE,
      coins: 77,
      pets: [newPet("horse", "Bella", T0)],
      activeId: "horse",
      savedAt: T0,
      level: 3,
      ...overrides,
    },
  };
}

describe("useProgressSync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    save.mockClear();
    remote.value = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("manually uploads the current snapshot even when already backed up, with its base revision", async () => {
    remote.value = { ...backup(), revision: 7 };
    const hook = renderHook(() => useProgressSync(identity));
    expect(hook.result.current.pending).toBe(false);
    await act(async () => { await hook.result.current.saveNow?.(); });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ baseRevision: 7, progress: expect.objectContaining({ coins: 77, level: 3 }) }));
    expect(hook.result.current.failed).toBe(false);
    expect(hook.result.current.saving).toBe(false);
  });

  it("does not send duplicate manual saves while a request is in flight", async () => {
    remote.value = { ...backup(), revision: 7 };
    let complete!: (value: unknown) => void;
    save.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const hook = renderHook(() => useProgressSync(identity));
    let request: Promise<void> | undefined;
    act(() => { request = hook.result.current.saveNow?.(); });
    expect(hook.result.current.saving).toBe(true);
    await act(async () => { await hook.result.current.saveNow?.(); });
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => { complete({ status: "ok", applied: true, revision: 8 }); await request; });
    expect(hook.result.current.saving).toBe(false);
  });

  it("keeps manual saving behind conflict protection", async () => {
    remote.value = { ...backup(), revision: 7 };
    const hook = renderHook(() => useProgressSync(identity));
    save.mockResolvedValueOnce({ status: "conflict", progress: backup().progress, revision: 8 });
    await act(async () => { await hook.result.current.saveNow?.(); });
    expect(hook.result.current.conflict?.revision).toBe(8);
    expect(hook.result.current.saveNow).toBeNull();
    expect(local().coins).toBe(77);
  });

  it("restores a newer backup onto a fresh device, level included", () => {
    remote.value = backup();
    renderHook(() => useProgressSync(identity));

    expect(local().coins).toBe(77);
    expect(local().pets[0]?.name).toBe("Bella");
    expect(readLevel()).toBe(3);
  });

  it("restores permanent prestige and includes it in the next upload", async () => {
    remote.value = { ...backup(), progress: { ...backup().progress, prestigeLevels: 27 } };
    renderHook(() => useProgressSync(identity));
    expect(local().prestigeLevels).toBe(27);
    act(() => updateStable((stable) => ({ ...stable, coins: 99 })));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(save.mock.calls.at(-1)?.[0]).toMatchObject({ progress: { prestigeLevels: 27 } });
  });

  it("restores the favorite independently from the pet being viewed and backs it up", async () => {
    const pets = [newPet("horse", "Bella", T0), newPet("cat", "Rudy", T0)];
    remote.value = { ...backup(), progress: { ...backup().progress, pets, activeId: "horse", favoriteId: "cat" } };
    renderHook(() => useProgressSync(identity));
    expect(local()).toMatchObject({ activeId: "horse", favoriteId: "cat" });
    act(() => updateStable((stable) => ({ ...stable, coins: 99 })));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(save.mock.calls.at(-1)?.[0]).toMatchObject({ progress: { activeId: "horse", favoriteId: "cat" } });
  });

  it("sends nothing before the backup has been read", () => {
    updateStable((stable) => ({ ...stable, coins: 1 }));
    renderHook(() => useProgressSync(identity));
    act(() => vi.advanceTimersByTime(5000));
    expect(save).not.toHaveBeenCalled();
  });

  it("does not overwrite a newer backup with a fresh device's empty stable", () => {
    remote.value = backup();
    renderHook(() => useProgressSync(identity));
    act(() => vi.advanceTimersByTime(5000));
    expect(save).not.toHaveBeenCalled();
  });

  it("sends a level lowered by a lost game, rather than taking the backup's higher one", () => {
    remote.value = backup({ savedAt: 1, level: 3 });
    // The lost game stamps the stable, so this device's copy is the newer.
    updateStable((stable) => ({ ...stable, coins: 12 }));
    localStorage.setItem("math_master_level", "1");
    renderHook(() => useProgressSync(identity));

    expect(readLevel()).toBe(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ progress: { level: 1 } });
  });

  it("sends a change made on this device once it is newer than the backup", () => {
    remote.value = backup({ savedAt: 1 });
    updateStable((stable) => ({ ...stable, coins: 12 }));
    renderHook(() => useProgressSync(identity));

    act(() => vi.advanceTimersByTime(1000));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0]).toMatchObject({ progress: { coins: 12 } });
  });

  it("does not open the game until the first cloud snapshot has restored", () => {
    const hook = renderHook(() => useProgressSync(identity));
    expect(hook.result.current.ready).toBe(false);
    act(() => vi.advanceTimersByTime(5000));
    expect(hook.result.current.ready).toBe(false);
    remote.value = backup();
    hook.rerender();
    expect(hook.result.current.ready).toBe(true);
    expect(readLevel()).toBe(3);
    expect(local().pets[0]?.name).toBe("Bella");
  });

  it("lets a previously played device continue when the cloud cannot be reached", () => {
    updateStable((stable) => ({ ...stable, coins: 42 }));
    const hook = renderHook(() => useProgressSync(identity));
    act(() => vi.advanceTimersByTime(4000));
    expect(hook.result.current.ready).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it("round-trips the complete animal collection, wardrobe, wish, sleep and won board", () => {
    vi.setSystemTime(T0);
    const accessory = accessoriesFor("horse")[0]!;
    const wish = accessoriesFor("cat")[0]!;
    const pets = [
      { ...newPet("horse", "Bella", T0), owned: [accessory.id], worn: { [accessory.slot]: accessory.id } },
      newPet("cat", "Kitty", T0),
      { ...newPet("dog", "Dog", T0), vacation: true },
      { ...newPet("bunny", "Bunny", T0), alive: false, diedAt: T0 },
      newPet("unicorn", "Unicorn", T0), newPet("tiger", "Tiger", T0),
    ];
    const stable: Stable = { ...NEW_STABLE, dailyStreak: 6, coins: 99, pets, activeId: "cat", favoriteId: "dog", savedAt: T0,
      asleepSince: T0, lastBonusDay: "2026-09-25", wish: { petId: "cat", itemId: wish.id } };
    const session = { score: { rawPoints: 100, goodStreak: 4, badStreak: 0, bestStreak: 4, correct: 10, wrong: 1 },
      won: true, lost: false, stopped: false, halfHalfReadyAt: T0 + 3000, question: null,
      usedHalfHalf: false, usedVisualHint: false, hidden: [], savedAt: T0 };
    writeSession(session);
    localStorage.setItem("math_master_onboarded", "1");
    const cloud = toBackup(stable, 7);
    // The second device has nothing from the original browser.
    localStorage.clear();
    remote.value = { status: "ok", progress: cloud };
    const hook = renderHook(() => useProgressSync(identity));
    expect(local()).toEqual(stable);
    expect(readLevel()).toBe(7);
    expect(readSession()).toEqual(session);
    // Walkthroughs belong to this device: a newly linked child sees the guide.
    expect(localStorage.getItem("math_master_onboarded")).toBeNull();
    expect(hook.result.current.ready).toBe(true);
    act(() => vi.advanceTimersByTime(1000));
    expect(save).not.toHaveBeenCalled();
  });

  it("backs up a level change even before the first animal or reward exists", () => {
    remote.value = { status: "ok", progress: null };
    renderHook(() => useProgressSync(identity));
    act(() => raiseLevel(2));
    act(() => vi.advanceTimersByTime(1000));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ progress: { level: 2 } });
  });

  it("flushes pending progress immediately when the page is hidden", () => {
    remote.value = { status: "ok", progress: null };
    renderHook(() => useProgressSync(identity));
    act(() => updateStable((stable) => ({ ...stable, coins: 88 })));
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ progress: { coins: 88 } });
    visibility.mockRestore();
  });

  it("reports a failed cloud write and retries without losing the local animals", async () => {
    remote.value = { status: "ok", progress: null };
    save.mockRejectedValueOnce(new Error("network"));
    updateStable((stable) => ({ ...stable, pets: [newPet("cat", "Kitty", T0)] }));
    const hook = renderHook(() => useProgressSync(identity));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(hook.result.current.failed).toBe(true);
    expect(local().pets[0]?.name).toBe("Kitty");
    await act(async () => vi.advanceTimersByTime(30_000));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(save).toHaveBeenCalledTimes(2);
    expect(hook.result.current.failed).toBe(false);
  });

  it("asks about competing modern saves instead of trusting a future device clock", () => {
    vi.setSystemTime(T0 + 99_000);
    updateStable((stable) => ({ ...stable, coins: 222 }));
    remote.value = { ...backup(), revision: 7 };
    const hook = renderHook(() => useProgressSync(identity));
    expect(hook.result.current.conflict?.revision).toBe(7);
    expect(local().coins).toBe(222);
    act(() => vi.advanceTimersByTime(5000));
    expect(save).not.toHaveBeenCalled();
    act(() => hook.result.current.chooseCloud());
    expect(local().coins).toBe(77);
    expect(Object.keys(localStorage).some((key) => key.startsWith("math_master_recovery_"))).toBe(true);
  });

  it("restores a missing local save even if its old cloud acknowledgement remains", () => {
    localStorage.setItem("math_master_backup_base", JSON.stringify({ revision: 7, savedAt: T0 }));
    remote.value = { ...backup(), revision: 7 };
    const hook = renderHook(() => useProgressSync(identity));
    expect(hook.result.current.conflict).toBeNull();
    expect(local().coins).toBe(77);
    expect(local().pets[0]?.name).toBe("Bella");
    act(() => vi.advanceTimersByTime(1000));
    expect(save).not.toHaveBeenCalled();
  });

  it("upgrades an identical legacy save without showing a conflict to the family", async () => {
    const old = backup().progress;
    localStorage.setItem("math_master_stable", JSON.stringify(old));
    localStorage.setItem("math_master_level", String(old.level));
    remote.value = { status: "ok", progress: old, revision: 0 };
    const hook = renderHook(() => useProgressSync(identity));
    expect(hook.result.current.conflict).toBeNull();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ baseRevision: 0, progress: { coins: old.coins, level: old.level } });
  });

  it("offers a choice when a save finds another device has changed the server", async () => {
    localStorage.setItem("math_master_backup_base", JSON.stringify({ revision: 7, savedAt: 1 }));
    updateStable((stable) => ({ ...stable, coins: 222 }));
    remote.value = { ...backup({ savedAt: 1 }), revision: 7 };
    save.mockResolvedValueOnce({ status: "conflict", revision: 8, progress: backup().progress });
    const hook = renderHook(() => useProgressSync(identity));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(hook.result.current.conflict?.revision).toBe(8);
    expect(local().coins).toBe(222);
    act(() => hook.result.current.chooseDevice());
    await act(async () => vi.advanceTimersByTime(1000));
    expect(save.mock.calls.at(-1)?.[0]).toMatchObject({ baseRevision: 8, progress: { coins: 222 } });
  });
});

it("restores parent holiday changes live without uploading an older snapshot", () => {
  remote.value = { ...backup({ inventory: { hay: 12 } }), revision: 3 };
  const hook = renderHook(() => useProgressSync(identity));
  remote.value = { ...backup({ inventory: { hay: 12 }, pets: [{ ...newPet("horse", "Bella", T0), vacation: true }], savedAt: T0 + 1 }), revision: 4 };
  hook.rerender();
  expect(local().pets[0]!.vacation).toBe(true);
  expect(local().inventory).toEqual({ hay: 12 });
  expect(toBackup(local(), 3).inventory).toEqual({ hay: 12 });
  hook.unmount();
});

it("ignores a delayed cloud snapshot after saving a newer revision", async () => {
  remote.value = { ...backup(), revision: 7 };
  save.mockResolvedValueOnce({ status: "ok", applied: true, revision: 8 });
  const hook = renderHook(() => useProgressSync(identity));
  act(() => updateStable(s => ({ ...s, inventory: { hay: 8 } })));
  await act(async () => { await hook.result.current.saveNow?.(); });
  hook.rerender();
  expect(local().inventory).toEqual({ hay: 8 });
  expect(hook.result.current.pending).toBe(false);
  hook.unmount();
});

const sent = (call: number) => save.mock.calls[call]?.[0] as { saveId: string; baseRevision: number; progress: Stable };

describe("a save whose reply was lost", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0 + 60_000);
    save.mockReset();
    save.mockResolvedValue({ status: "ok", applied: true, revision: 9 });
    remote.value = { ...backup(), revision: 7 };
  });
  afterEach(() => vi.useRealTimers());

  /** Buys something; the server stores it as revision 8, but the reply never arrives. */
  async function loseReply() {
    save.mockRejectedValueOnce(new Error("network"));
    const hook = renderHook(() => useProgressSync(identity));
    act(() => updateStable((s) => ({ ...s, coins: 50 })));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(save).toHaveBeenCalledTimes(1);
    expect(hook.result.current.failed).toBe(true);
    const stored = { progress: sent(0).progress, revision: 8, saveId: sent(0).saveId };
    save.mockResolvedValueOnce({ status: "conflict", ...stored });
    return { hook, stored };
  }

  it("is recognised on the next try, without a conflict or another upload", async () => {
    const { hook } = await loseReply();
    await act(async () => vi.advanceTimersByTime(31_000));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(hook.result.current.conflict).toBeNull();
    expect(hook.result.current.pending).toBe(false);
    expect(save).toHaveBeenCalledTimes(2);
    expect(local().coins).toBe(50);
    hook.unmount();
  });

  it("is built upon when the child played on in the meantime", async () => {
    const { hook } = await loseReply();
    act(() => { vi.advanceTimersByTime(10); updateStable((s) => ({ ...s, coins: 40 })); });
    await act(async () => vi.advanceTimersByTime(1000));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(hook.result.current.conflict).toBeNull();
    expect(sent(2)).toMatchObject({ baseRevision: 8, progress: { coins: 40 } });
    expect(hook.result.current.pending).toBe(false);
    hook.unmount();
  });

  it("is recognised after the app was closed and played offline", async () => {
    const { hook, stored } = await loseReply();
    hook.unmount();
    save.mockReset();
    save.mockResolvedValue({ status: "ok", applied: true, revision: 9 });
    vi.advanceTimersByTime(10);
    updateStable((s) => ({ ...s, coins: 30 }));
    remote.value = { status: "ok", ...stored };
    const again = renderHook(() => useProgressSync(identity));
    expect(again.result.current.conflict).toBeNull();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(sent(0)).toMatchObject({ baseRevision: 8, progress: { coins: 30 } });
    again.unmount();
  });

  it("is recognised after the app was opened offline many times", async () => {
    const { hook, stored } = await loseReply();
    hook.unmount();
    save.mockReset();
    save.mockImplementation(() => new Promise(() => {}));
    remote.value = undefined;
    for (let opening = 1; opening <= 6; opening++) {
      const offline = renderHook(() => useProgressSync(identity));
      act(() => updateStable((s) => ({ ...s, coins: 50 + opening })));
      // The first step gives up waiting for the server, the second sends.
      await act(async () => vi.advanceTimersByTime(10_000));
      await act(async () => vi.advanceTimersByTime(1000));
      expect(save).toHaveBeenCalledTimes(opening);
      offline.unmount();
    }
    remote.value = { status: "ok", ...stored };
    const again = renderHook(() => useProgressSync(identity));
    expect(again.result.current.conflict).toBeNull();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(sent(6)).toMatchObject({ baseRevision: 8, progress: { coins: 56 } });
    again.unmount();
  });

  it("still asks when the stored save is another device's", async () => {
    const { hook } = await loseReply();
    save.mockReset();
    save.mockResolvedValue({ status: "conflict", progress: backup().progress, revision: 8, saveId: "tablet:1" });
    await act(async () => vi.advanceTimersByTime(31_000));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(hook.result.current.conflict?.revision).toBe(8);
    hook.unmount();
  });
});

describe("saving in the middle of a round", () => {
  const round = (correct: number) => writeSession({
    score: { rawPoints: correct * 10, goodStreak: correct, badStreak: 0, bestStreak: correct, correct, wrong: 0 },
    won: false, lost: false, stopped: false, halfHalfReadyAt: 0, question: null,
    usedHalfHalf: false, usedVisualHint: false, hidden: [], savedAt: Date.now(),
  });
  const answer = (correct: number) => act(() => {
    vi.advanceTimersByTime(3000);
    round(correct);
    updateStable((s) => ({ ...s }));
  });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0 + 60_000);
    save.mockReset();
    save.mockResolvedValue({ status: "ok", applied: true, revision: 5 });
    remote.value = { ...backup(), revision: 4 };
  });
  afterEach(() => vi.useRealTimers());

  it("sends answers together, and a purchase at once", async () => {
    const hook = renderHook(() => useProgressSync(identity));
    for (let i = 1; i <= 5; i++) answer(i);
    expect(save).not.toHaveBeenCalled();
    expect(hook.result.current.midRound).toBe(true);
    // Counted from the first answer, so steady play does not put it off.
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS - 12_000));
    expect(save).toHaveBeenCalledTimes(1);
    answer(6);
    act(() => { vi.advanceTimersByTime(10); updateStable((s) => ({ ...s, coins: 1 })); });
    await act(async () => vi.advanceTimersByTime(400));
    expect(save).toHaveBeenCalledTimes(2);
    hook.unmount();
  });

  it("sends what is waiting when the page is left", async () => {
    const hook = renderHook(() => useProgressSync(identity));
    answer(1);
    expect(save).not.toHaveBeenCalled();
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(save).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("takes in a holiday switched on by the parent without a conflict", async () => {
    const hook = renderHook(() => useProgressSync(identity));
    answer(1);
    remote.value = { ...backup({ pets: [{ ...newPet("horse", "Bella", T0), vacation: true }], savedAt: T0 + 5 }), revision: 5, parentBase: 4 };
    hook.rerender();
    expect(hook.result.current.conflict).toBeNull();
    expect(local().pets[0]?.vacation).toBe(true);
    expect(readSession()?.score.correct).toBe(1);
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS));
    expect(sent(0)).toMatchObject({ baseRevision: 5, progress: { pets: [{ vacation: true }] } });
    hook.unmount();
  });

  /** The server's copy after the parent switched the holiday, `parentBase` being the last device save. */
  const holiday = (vacation: boolean, revision: number, parentBase: number) => ({
    ...backup({ pets: [{ ...newPet("horse", "Bella", T0), vacation }], savedAt: T0 + revision }), revision, parentBase,
  });

  it("takes in a holiday switched on and off again before the next upload", async () => {
    const hook = renderHook(() => useProgressSync(identity));
    answer(1);
    remote.value = holiday(true, 5, 4);
    hook.rerender();
    expect(local().pets[0]?.vacation).toBe(true);
    remote.value = holiday(false, 6, 4);
    hook.rerender();
    expect(hook.result.current.conflict).toBeNull();
    expect(local().pets[0]?.vacation).toBe(false);
    expect(readSession()?.score.correct).toBe(1);
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS));
    expect(sent(0)).toMatchObject({ baseRevision: 6, progress: { pets: [{ vacation: false }] } });
    hook.unmount();
  });

  it("takes in a second switch after the first was restored and played on", () => {
    const hook = renderHook(() => useProgressSync(identity));
    remote.value = holiday(true, 5, 4);
    hook.rerender();
    expect(local().pets[0]?.vacation).toBe(true);
    answer(1);
    remote.value = holiday(false, 6, 4);
    hook.rerender();
    expect(hook.result.current.conflict).toBeNull();
    expect(local().pets[0]?.vacation).toBe(false);
    expect(readSession()?.score.correct).toBe(1);
    hook.unmount();
  });

  it("takes in a second switch made while the app was closed", () => {
    const hook = renderHook(() => useProgressSync(identity));
    remote.value = holiday(true, 5, 4);
    hook.rerender();
    save.mockRejectedValue(new Error("offline"));
    answer(1);
    hook.unmount();
    remote.value = holiday(false, 6, 4);
    const again = renderHook(() => useProgressSync(identity));
    expect(again.result.current.conflict).toBeNull();
    expect(local().pets[0]?.vacation).toBe(false);
    expect(readSession()?.score.correct).toBe(1);
    again.unmount();
  });

  it("still asks when another device saved before the holiday", async () => {
    remote.value = { ...backup(), revision: 6 };
    const hook = renderHook(() => useProgressSync(identity));
    answer(1);
    remote.value = holiday(true, 8, 7);
    save.mockResolvedValue({ ...holiday(true, 8, 7), status: "conflict" });
    hook.rerender();
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS));
    expect(hook.result.current.conflict?.revision).toBe(8);
    // Keeping this game turns down the other device's, not the parent's holiday.
    save.mockResolvedValue({ status: "ok", applied: true, revision: 9 });
    act(() => hook.result.current.chooseDevice());
    expect(readSession()?.score.correct).toBe(1);
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS));
    expect(save.mock.calls.at(-1)?.[0]).toMatchObject({ baseRevision: 8, progress: { pets: [{ vacation: true }] } });
    hook.unmount();
  });

  it("still asks when this device started before there was any backup", async () => {
    remote.value = { status: "ok", progress: null, revision: null };
    const hook = renderHook(() => useProgressSync(identity));
    answer(1);
    remote.value = holiday(true, 1, 0);
    save.mockResolvedValue({ ...holiday(true, 1, 0), status: "conflict" });
    hook.rerender();
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS));
    expect(hook.result.current.conflict?.revision).toBe(1);
    hook.unmount();
  });
});

describe("a holiday heard of days later", () => {
  const DAY = 86_400_000;
  const START = T0 + 60_000;
  const NOW = START + 10 * DAY;
  type Switch = { on: boolean; at: number };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    save.mockReset();
    save.mockResolvedValue({ status: "ok", applied: true, revision: 20 });
    remote.value = { ...backup(), revision: 4 };
  });
  afterEach(() => vi.useRealTimers());

  /** The server's copy after these switches, with device revision 4 underneath. */
  const switched = (holidays: Switch[], more: object = {}) => ({
    ...backup({ pets: [{ ...newPet("horse", "Bella", T0), vacation: holidays.at(-1)!.on }], savedAt: T0 + holidays.length }),
    revision: 4 + holidays.length, parentBase: 4, holidays, ...more,
  });
  const playOn = () => act(() => updateStable((s) => ({ ...s, coins: 50 })));
  /** Plays, then hears nothing until ten days later. */
  function hear(next: unknown) {
    const hook = renderHook(() => useProgressSync(identity));
    playOn();
    vi.setSystemTime(NOW);
    remote.value = next;
    hook.rerender();
    expect(hook.result.current.conflict).toBeNull();
    expect(local().coins).toBe(50);
    return hook;
  }
  const on = { on: true, at: START };

  it("keeps the pets healthy and uploads them so", async () => {
    const hook = hear(switched([on]));
    expect(local().pets[0]).toMatchObject({ alive: true, vacation: true });
    expect(local().pets[0]!.food).toBeCloseTo(80, 0);
    await act(async () => vi.advanceTimersByTime(ROUND_SAVE_MS));
    expect(sent(0)).toMatchObject({ baseRevision: 5, progress: { coins: 50, pets: [{ alive: true, vacation: true }] } });
    hook.unmount();
  });

  it("does not charge for one already over", () => {
    const hook = hear(switched([on, { on: false, at: NOW }]));
    expect(local().pets[0]).toMatchObject({ alive: true, vacation: false, updatedAt: NOW });
    expect(local().pets[0]!.food).toBeCloseTo(80, 0);
    hook.unmount();
  });

  it("charges only for the day between two holidays", () => {
    const hook = hear(switched([on, { on: false, at: START + 5 * DAY }, { on: true, at: START + 6 * DAY }]));
    expect(local().pets[0]).toMatchObject({ alive: true, vacation: true });
    // A horse eats 50 a day.
    expect(local().pets[0]!.food).toBeCloseTo(30, 0);
    hook.unmount();
  });

  it("does not charge for the days since a switch off, when the pets were on holiday here", () => {
    const hook = renderHook(() => useProgressSync(identity));
    remote.value = switched([on]);
    hook.rerender();
    playOn();
    vi.setSystemTime(NOW);
    remote.value = switched([on, { on: false, at: START + 3 * DAY }]);
    hook.rerender();
    expect(hook.result.current.conflict).toBeNull();
    expect(local().pets[0]).toMatchObject({ alive: true, vacation: false, updatedAt: NOW });
    expect(local().pets[0]!.food).toBeCloseTo(80, 0);
    hook.unmount();
  });

  it.each([["missing", undefined], ["incomplete", [on]]])("counts from now when the list of switches is %s", (_, holidays) => {
    const hook = hear(switched([on, { on: false, at: START + DAY }, { on: true, at: START + DAY }], { holidays }));
    expect(local().pets[0]).toMatchObject({ vacation: true, updatedAt: NOW, alive: false });
    hook.unmount();
  });

  it("never stamps the pets later than this device's clock", () => {
    const hook = hear(switched([on, { on: false, at: NOW + DAY }]));
    expect(local().pets[0]).toMatchObject({ alive: true, vacation: false, updatedAt: NOW });
    hook.unmount();
  });

  it("adds only the switches not yet in, when the stored save is this device's own", () => {
    const first = [on, { on: false, at: START + DAY }];
    localStorage.setItem("math_master_backup_sent", JSON.stringify([{ saveId: "old:1", savedAt: 1 }]));
    const hook = renderHook(() => useProgressSync(identity));
    playOn();
    remote.value = switched(first, { saveId: "old:1" });
    vi.setSystemTime(START + DAY);
    hook.rerender();
    // Wound back, so counting the first holiday a second time would show.
    act(() => updateStable((s) => ({ ...s, pets: s.pets.map((pet) => ({ ...pet, food: 90, updatedAt: START })) })));
    vi.setSystemTime(NOW);
    remote.value = switched([...first, { on: true, at: START + 2 * DAY }], { saveId: "old:1" });
    hook.rerender();
    expect(hook.result.current.conflict).toBeNull();
    // Two days of hunger; one, had the first holiday been counted again.
    expect(local().pets[0]).toMatchObject({ vacation: true, food: 0 });
    hook.unmount();
  });
});
