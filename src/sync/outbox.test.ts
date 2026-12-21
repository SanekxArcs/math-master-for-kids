import { describe, expect, it, vi } from "vitest";
import type { ConvexReactClient } from "convex/react";

const table = vi.hoisted(() => {
  const range = { filter: () => range, limit: () => range, count: async () => 0,
    toArray: vi.fn(async (): Promise<unknown[]> => [{ clientId: "a", createdAt: 1, synced: 0, profileId: "p1" }]) };
  const where = { between: vi.fn(() => range), equals: () => range };
  return { where: vi.fn((_index: string) => where), bulkPut: vi.fn(async (_rows: unknown[]) => {}) };
});
vi.mock("./db", () => ({ db: { outbox: table } }));
const { flush } = await import("./outbox");
const identity = { profileId: "p1", deviceToken: "t", pairCode: "ABC234", name: "Ada" };

describe("sending answers", () => {
  it("reads them in the order they were given and adds the time zone", async () => {
    const mutation = vi.fn(async (_ref: unknown, _args: unknown) => ({ unlinked: false }));
    await flush({ mutation } as unknown as ConvexReactClient, identity);
    expect(table.where.mock.calls[0]?.[0]).toBe("[synced+createdAt]");
    expect(mutation.mock.calls[0]?.[1]).toMatchObject({
      records: [{ clientId: "a", createdAt: 1 }], tzOffsetMinutes: new Date().getTimezoneOffset(),
    });
    expect(table.bulkPut).toHaveBeenCalledWith([expect.objectContaining({ clientId: "a", synced: 1 })]);
  });

  it("keeps the answers when the server refuses them", async () => {
    table.bulkPut.mockClear();
    const mutation = vi.fn(async () => { throw new Error("ACCOUNT_BLOCKED"); });
    await expect(flush({ mutation } as unknown as ConvexReactClient, identity)).rejects.toThrow("ACCOUNT_BLOCKED");
    expect(table.bulkPut).not.toHaveBeenCalled();
  });
});
