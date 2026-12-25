import { beforeEach, describe, expect, it, vi } from "vitest";
import { save, forDevice } from "../../convex/progress";
import { vacation } from "../../convex/parent";
import { call, fakeConvex } from "./fakeConvex";
import type { MutationCtx, QueryCtx } from "../../convex/_generated/server";
import type { Id } from "../../convex/_generated/dataModel";

vi.mock("../../convex/auth", async (original) => ({ ...(await original<object>()),
  deviceAccess: vi.fn(async () => ({ status: "ok", profile: { _id: "p1" } })), requireParent: vi.fn(async () => ({ _id: "p1" })) }));

const snapshot = {
  coins: 99, lastBonusDay: null, pets: [], activeId: null, savedAt: 100, level: 7,
  asleepSince: 90, session: JSON.stringify({ won: true }), lostFrom: null, onboarded: true,
};
const credentials = { profileId: "p1" as Id<"profiles">, deviceToken: "secret" };
// Convex keeps this runtime entry point private in its public type surface.
// Exercise the real handlers with a database double, without a deployment.
const read = (forDevice as unknown as {
  _handler: (ctx: QueryCtx, args: typeof credentials) => Promise<unknown>;
})._handler;
const write = (save as unknown as {
  _handler: (ctx: MutationCtx, args: typeof credentials & { progress: typeof snapshot; baseRevision?: number | null; saveId?: string }) => Promise<unknown>;
})._handler;
const unique = vi.fn();
const insert = vi.fn();
const patch = vi.fn();
const context = { db: { query: () => ({ withIndex: () => ({ unique }) }), insert, patch } };

describe("progress server snapshots", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns all portable state, excluding database metadata", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1", _creationTime: 1, profileId: "p1", updatedAt: 101 });
    const result = await read(context as unknown as QueryCtx, credentials);
    expect(result).toEqual({ status: "ok", progress: snapshot, revision: 0 });
  });

  it("does not replace progress with an equal or older snapshot", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1" });
    for (const savedAt of [99, 100]) {
      expect(await write(context as unknown as MutationCtx, {
        ...credentials, progress: { ...snapshot, coins: 0, savedAt },
      })).toEqual({ status: "ok", applied: false });
    }
    expect(patch).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("keeps explicit level resets and all new save fields in the newer snapshot", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1" });
    await write(context as unknown as MutationCtx, {
      ...credentials, progress: { ...snapshot, level: 1, savedAt: 101 },
    });
    expect(patch).toHaveBeenCalledWith("s1", expect.objectContaining({
      ...snapshot, level: 1, savedAt: 101,
    }));
  });

  it("accepts a matching server revision even when the device clock is behind", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1", revision: 7 });
    expect(await write(context as unknown as MutationCtx, {
      ...credentials, progress: { ...snapshot, savedAt: 1 }, baseRevision: 7,
    })).toMatchObject({ status: "ok", revision: 8 });
    expect(patch).toHaveBeenCalledWith("s1", expect.objectContaining({ savedAt: 1, revision: 8 }));
  });

  it("returns the competing save instead of accepting an obsolete base revision", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1", revision: 7 });
    expect(await write(context as unknown as MutationCtx, {
      ...credentials, progress: { ...snapshot, savedAt: 9_999_999 }, baseRevision: 6,
    })).toMatchObject({ status: "conflict", revision: 7, progress: snapshot });
    expect(patch).not.toHaveBeenCalled();
  });

  it("prevents an old app from erasing modern snapshot fields", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1", revision: 7 });
    expect(await write(context as unknown as MutationCtx, {
      ...credentials, progress: { ...snapshot, savedAt: 9_999_999 },
    })).toEqual({ status: "upgrade_required" });
    expect(patch).not.toHaveBeenCalled();
  });

  it("keeps legacy clients working until a revision-checked client adopts the row", async () => {
    unique.mockResolvedValue({ ...snapshot, _id: "s1" });
    expect(await write(context as unknown as MutationCtx, {
      ...credentials, progress: { ...snapshot, savedAt: 101 },
    })).toMatchObject({ status: "ok", revision: 0 });
    expect(patch.mock.calls[0]?.[1]).not.toHaveProperty("revision");
  });
});

describe("recognising a save", () => {
  const row = { ...snapshot, _id: "s1", revision: 8, saveId: "tab:1" };
  const again = { ...credentials, progress: { ...snapshot, savedAt: 101 }, baseRevision: 7 };
  beforeEach(() => { vi.clearAllMocks(); unique.mockResolvedValue(row); });

  it("accepts the same save sent twice without storing it again", async () => {
    expect(await write(context as unknown as MutationCtx, { ...again, saveId: "tab:1" }))
      .toEqual({ status: "ok", applied: true, revision: 8 });
    expect(patch).not.toHaveBeenCalled();
  });

  it("names the stored save in a conflict, so its author can recognise it", async () => {
    expect(await write(context as unknown as MutationCtx, { ...again, saveId: "tab:2" }))
      .toMatchObject({ status: "conflict", revision: 8, saveId: "tab:1" });
  });

  it("stores the name of each save, and clears it for one that has none", async () => {
    await write(context as unknown as MutationCtx, { ...again, baseRevision: 8, saveId: "tab:2" });
    expect(patch).toHaveBeenLastCalledWith("s1", expect.objectContaining({ revision: 9, saveId: "tab:2" }));
    await write(context as unknown as MutationCtx, { ...again, baseRevision: 8 });
    expect(patch.mock.lastCall?.[1]).toHaveProperty("saveId", undefined);
  });

  it("does not send a device its own save back, unless the parent changed it", async () => {
    const ask = (self: string) => read(context as unknown as QueryCtx, { ...credentials, self } as typeof credentials);
    expect(await ask("tab")).toEqual({ status: "ok", progress: null, revision: 8, saveId: "tab:1", unchanged: true });
    expect(await ask("other")).toMatchObject({ progress: snapshot, revision: 8 });
    unique.mockResolvedValue({ ...row, revision: 9, parentBase: 8 });
    expect(await ask("tab")).toMatchObject({ progress: snapshot, revision: 9, parentBase: 8 });
  });
});

describe("the times of holiday switches", () => {
  it("lists each since the last device save, apart from the save itself", async () => {
    const server = fakeConvex();
    const clock = vi.spyOn(Date, "now");
    const flip = (on: boolean, at: number) => { clock.mockReturnValue(at); return call(vacation, server.ctx, { token: "t", on }); };
    const row = () => server.rows<{ revision: number; parentBase?: number; holidays?: unknown }>("progress")[0]!;
    try {
      await server.db.insert("progress", { profileId: "p1", ...snapshot, updatedAt: 1, revision: 4 });
      await flip(true, 1000);
      await flip(false, 2000);
      const holidays = [{ on: true, at: 1000 }, { on: false, at: 2000 }];
      expect(row()).toMatchObject({ revision: 6, parentBase: 4, holidays });

      const found = await call<{ progress: object }>(forDevice, server.ctx, credentials);
      expect(found).toMatchObject({ revision: 6, parentBase: 4, holidays });
      expect(found.progress).not.toHaveProperty("holidays");
      const behind = await call<{ progress: object }>(save, server.ctx, { ...credentials, progress: snapshot, baseRevision: 4 });
      expect(behind).toMatchObject({ status: "conflict", parentBase: 4, holidays });
      expect(behind.progress).not.toHaveProperty("holidays");

      await call(save, server.ctx, { ...credentials, progress: snapshot, baseRevision: 6 });
      expect(row()).not.toHaveProperty("holidays");
      expect(row()).not.toHaveProperty("parentBase");
      await flip(true, 3000);
      expect(row()).toMatchObject({ revision: 8, parentBase: 7, holidays: [{ on: true, at: 3000 }] });
    } finally { clock.mockRestore(); }
  });

  it("leaves the list short when an earlier switch was made before times were kept", async () => {
    const server = fakeConvex();
    await server.db.insert("progress", { profileId: "p1", ...snapshot, updatedAt: 1, revision: 5, parentBase: 4 });
    await call(vacation, server.ctx, { token: "t", on: false });
    // One entry for two revisions: the device sees the list is incomplete.
    expect(server.rows("progress")[0]).toMatchObject({ revision: 6, parentBase: 4, holidays: [{ on: false }] });
  });
});
