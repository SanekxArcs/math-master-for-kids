import { pbkdf2Sync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changePin, createProfile, deleteChild, linkChildDevice, newPairCode, parentLogin, resetParentPin } from "../../convex/secure";
import { sha256 } from "../../convex/sha256.js";
import { deviceAccess } from "../../convex/auth";
import { settingsForDevice } from "../../convex/attempts";
import { insert } from "../../convex/profiles";
import { updateSettings } from "../../convex/parent";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { parsePairCode } from "@/pair/pairLink";
import { call, fakeConvex } from "./fakeConvex";

const NOW = Date.UTC(2026, 8, 25, 12, 0);
const MINUTE = 60_000;
const hash = (pin: string) => pbkdf2Sync(pin, "salt", 210_000, 32, "sha256").toString("base64");
const FOUR_DIGITS = hash("1234");

async function setup() {
  const fake = fakeConvex();
  const profileId = await fake.db.insert("profiles", {
    name: "Ada", avatarEmoji: "🦊", pairCode: "ABC234", pinHash: FOUR_DIGITS, pinSalt: "salt",
    deviceTokenHash: "none", locale: "pl", createdAt: NOW,
  }) as Id<"profiles">;
  await fake.db.insert("settings", { profileId, updatedAt: 1, updatedBy: "device" });
  const login = (pin: string, pairCode = "ABC234") => call<{ token: string }>(parentLogin, fake.ctx, { pairCode, pin });
  const failTimes = async (times: number, pairCode?: string) => {
    for (let i = 0; i < times; i++) await expect(login("0000", pairCode)).rejects.toThrow("do not match");
  };
  return { ...fake, profileId, login, failTimes, profile: () => fake.rows<Doc<"profiles">>("profiles")[0]! };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); });
afterEach(() => vi.useRealTimers());

describe("guessing the parent PIN", () => {
  it("locks after five wrong tries, even for the right PIN, and opens again by itself", async () => {
    const t = await setup();
    await t.failTimes(5);
    await expect(t.login("1234")).rejects.toThrow("TOO_MANY_TRIES:5");
    // Trying during the lock does not make it longer.
    vi.setSystemTime(NOW + 4 * MINUTE);
    await expect(t.login("1234")).rejects.toThrow("TOO_MANY_TRIES:1");
    vi.setSystemTime(NOW + 5 * MINUTE + 1);
    expect((await t.login("1234")).token).toBeTruthy();
  });

  it("locks for longer each time, but never for more than an hour", async () => {
    const t = await setup();
    let now = NOW;
    for (const minutes of [5, 15, 30, 60, 60]) {
      await t.failTimes(5);
      await expect(t.login("0000")).rejects.toThrow(`TOO_MANY_TRIES:${minutes}`);
      now += minutes * MINUTE + 1;
      vi.setSystemTime(now);
    }
  });

  it("treats an unknown code exactly like a wrong PIN", async () => {
    const t = await setup();
    await t.failTimes(5, "ZZZ999");
    await expect(t.login("0000", "ZZZ999")).rejects.toThrow("TOO_MANY_TRIES:5");
    // Somebody else's guesses leave this parent alone.
    expect((await t.login("1234")).token).toBeTruthy();
  });

  it("forgets a parent's typos once the right PIN is entered", async () => {
    const t = await setup();
    await t.failTimes(4);
    await t.login("1234");
    await t.failTimes(5);
  });

  it("counts wrong PINs inside the dashboard apart from the login", async () => {
    const t = await setup();
    const { token } = await t.login("1234");
    await t.failTimes(5);
    await expect(t.login("1234")).rejects.toThrow("TOO_MANY_TRIES");
    await call(changePin, t.ctx, { token, currentPin: "1234", newPin: "135790" });
    for (let i = 0; i < 5; i++) {
      await expect(call(changePin, t.ctx, { token, currentPin: "0000", newPin: "135790" })).rejects.toThrow("current PIN");
    }
    await expect(call(changePin, t.ctx, { token, currentPin: "135790", newPin: "222222" })).rejects.toThrow("TOO_MANY_TRIES:5");
  });
});

describe("the owner resetting a forgotten PIN", () => {
  async function withAdmin() {
    const t = await setup();
    await t.db.insert("adminCredentials", { passwordHash: "version", passwordSalt: "salt", updatedAt: NOW });
    await t.db.insert("adminSessions", {
      tokenHash: sha256("owner"), setupOnly: false, credentialVersion: "version", createdAt: NOW, expiresAt: NOW + 60 * MINUTE,
    });
    const reset = (token: string) => call<{ pin: string }>(resetParentPin, t.ctx, { token, profileId: t.profileId });
    return { ...t, reset };
  }

  it("replaces the PIN, lifts the lock and signs the parent out, but keeps the tablet linked", async () => {
    const t = await withAdmin();
    const { deviceToken } = await call<{ deviceToken: string }>(linkChildDevice, t.ctx, { pairCode: "ABC234" });
    await t.login("1234");
    await t.failTimes(5);
    await expect(t.login("1234")).rejects.toThrow("TOO_MANY_TRIES");

    const { pin } = await t.reset("owner");
    expect(pin).toMatch(/^\d{6}$/);
    expect(t.rows("parentSessions")).toHaveLength(0);
    await expect(t.login("1234")).rejects.toThrow("do not match");
    expect((await t.login(pin)).token).toBeTruthy();
    expect((await deviceAccess(t.ctx, t.profileId, deviceToken)).status).toBe("ok");
  });

  it("refuses anyone without an admin session, a signed-in parent included", async () => {
    const t = await withAdmin();
    const { token } = await t.login("1234");
    await expect(t.reset(token)).rejects.toThrow("ADMIN_SIGNED_OUT");
    expect(t.profile().pinHash).toBe(FOUR_DIGITS);
  });
});

describe("the parent account", () => {
  const child = { name: "Zosia", pin: "123456", locale: "uk", avatarEmoji: "🐼" };

  it("asks for six digits in a new PIN, while old four-digit ones still work", async () => {
    const t = await setup();
    await expect(call(createProfile, t.ctx, { ...child, pin: "12345" })).rejects.toThrow("6 to 8 digits");
    const { token } = await t.login("1234");
    await expect(call(changePin, t.ctx, { token, currentPin: "1234", newPin: "4321" })).rejects.toThrow("6 to 8 digits");
  });

  it("limits the name, buddy and language of a new child", async () => {
    const t = await setup();
    await call(createProfile, t.ctx, { ...child, name: "x".repeat(200) });
    expect(t.rows<Doc<"profiles">>("profiles")[1]?.name).toHaveLength(24);
    await expect(call(createProfile, t.ctx, { ...child, avatarEmoji: "<b>" })).rejects.toThrow("Unknown buddy");
    await expect(call(createProfile, t.ctx, { ...child, locale: "xx" })).rejects.toThrow("Unsupported language");
  });

  it("starts a new child on the standard settings", async () => {
    const fake = fakeConvex();
    const { profileId } = await call<{ profileId: string }>(insert, fake.ctx, {
      name: "Zosia", avatarEmoji: "🐼", pairCode: "XYZ789", pinHash: "h", pinSalt: "s", deviceTokenHash: "d", locale: "uk",
    });
    // Written out, so a change to the shared defaults has to be made here on purpose too.
    expect(fake.rows("settings")).toEqual([{
      _id: expect.any(String), _creationTime: expect.any(Number), profileId,
      ops: ["add", "mul"], limit1: 9, limit2: 9, includeZeroOne: false, difficulty: "medium",
      timerEnabled: false, timerSec: 10, goalEnabled: true, goalTarget: 200,
      halfHalfEnabled: true, halfHalfCooldownSec: 30, visualHintEnabled: true, soundEnabled: true, adaptive: true,
      updatedAt: NOW, updatedBy: "device",
    }]);
  });

  it("holds settings to what the parent's form offers", async () => {
    const t = await setup();
    const { token } = await t.login("1234");
    const saved = async (patch: object) => {
      await call(updateSettings, t.ctx, { token, patch });
      return t.rows<Doc<"settings">>("settings")[0];
    };
    expect(await saved({ timerSec: 999, goalTarget: 1, halfHalfCooldownSec: 999, limit1: -5 }))
      .toMatchObject({ timerSec: 60, goalTarget: 100, halfHalfCooldownSec: 300, limit1: 1 });
    expect(await saved({ timerSec: 45 })).toMatchObject({ timerSec: 45, goalTarget: 100 });
  });

  it("keeps the child's tablet linked through a new PIN and a new code", async () => {
    const t = await setup();
    const { deviceToken } = await call<{ deviceToken: string }>(linkChildDevice, t.ctx, { pairCode: "ABC234" });
    const { token } = await t.login("1234");
    await call(changePin, t.ctx, { token, currentPin: "1234", newPin: "135790" });
    const { pairCode } = await call<{ pairCode: string }>(newPairCode, t.ctx, { token });
    expect(pairCode).not.toBe("ABC234");
    expect((await deviceAccess(t.ctx, t.profileId, deviceToken)).status).toBe("ok");
    expect(await call(settingsForDevice, t.ctx, { profileId: t.profileId, deviceToken })).toMatchObject({ status: "ok", pairCode });
    await expect(call(linkChildDevice, t.ctx, { pairCode: "ABC234" })).rejects.toThrow("not found");
  });

  it("makes new codes that the pairing link and scanner accept", async () => {
    const t = await setup();
    const { token } = await t.login("1234");
    const { pairCode } = await call<{ pairCode: string }>(newPairCode, t.ctx, { token });
    expect(parsePairCode(pairCode)).toBe(pairCode);
  });

  it("tells a blocked child's tablet apart from an unlinked one", async () => {
    const t = await setup();
    const { deviceToken } = await call<{ deviceToken: string }>(linkChildDevice, t.ctx, { pairCode: "ABC234" });
    await t.db.patch(t.profileId, { blocked: true });
    const ask = (token: string) => call(settingsForDevice, t.ctx, { profileId: t.profileId, deviceToken: token });
    expect(await ask(deviceToken)).toEqual({ status: "blocked" });
    expect(await ask("stranger")).toEqual({ status: "unlinked" });
  });

  it("deletes the child only with both the PIN and the typed name", async () => {
    const t = await setup();
    const { token } = await t.login("1234");
    await expect(call(deleteChild, t.ctx, { token, pin: "0000", confirmName: "Ada" })).rejects.toThrow("current PIN");
    await expect(call(deleteChild, t.ctx, { token, pin: "1234", confirmName: "Eve" })).rejects.toThrow("NAME_MISMATCH");
    expect(t.profile()).toBeTruthy();
    await call(deleteChild, t.ctx, { token, pin: "1234", confirmName: " Ada " });
    for (const name of ["profiles", "settings", "parentSessions", "loginGuards"]) expect(t.rows(name)).toHaveLength(0);
  });
});
