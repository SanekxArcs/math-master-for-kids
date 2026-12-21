import { getFunctionName, type FunctionReference } from "convex/server";
import type { ActionCtx, MutationCtx } from "../../convex/_generated/server";
import schema from "../../convex/schema";
import * as admin from "../../convex/admin";
import * as attempts from "../../convex/attempts";
import * as parent from "../../convex/parent";
import * as profiles from "../../convex/profiles";
import * as progress from "../../convex/progress";

/**
 * Just enough of Convex to run the real handlers in tests, without a
 * deployment. Indexes come from the real schema, so a query on one that does
 * not exist fails here too.
 */
type Row = Record<string, unknown> & { _id: string; _creationTime: number };
type Test = (row: Row) => boolean;
type AnyRef = FunctionReference<"query" | "mutation" | "action", "public" | "internal">;

const modules = { admin, attempts, parent, profiles, progress } as unknown as Record<string, Record<string, unknown>>;

/** Runs a Convex function's own handler. */
export function call<T = unknown>(fn: unknown, ctx: unknown, args: unknown): Promise<T> {
  return (fn as { _handler: (ctx: unknown, args: unknown) => Promise<T> })._handler(ctx, args);
}

function indexFields(table: string, name: string): string[] {
  const definition = (schema.tables as unknown as Record<string, {
    " indexes": () => { indexDescriptor: string; fields: string[] }[];
  }>)[table];
  const index = definition?.[" indexes"]().find((entry) => entry.indexDescriptor === name);
  if (!index) throw new Error(`No index ${table}.${name}`);
  return index.fields;
}

export function fakeConvex() {
  const tables = new Map<string, Row[]>();
  const scheduled: { ref: AnyRef; args: unknown }[] = [];
  let created = 0;
  /** Rows handed out by queries, to check how much a function reads. */
  const reads = { count: 0 };
  const table = (name: string) => tables.get(name) ?? tables.set(name, []).get(name)!;
  const find = (id: string) => [...tables.values()].flat().find((row) => row._id === id);
  const hand = (row: Row) => { reads.count++; return structuredClone(row); };

  function query(name: string, tests: Test[] = [], fields: string[] = [], descending = false) {
    const rows = () => {
      const found = table(name).filter((row) => tests.every((test) => test(row))).sort((a, b) => {
        for (const field of [...fields, "_creationTime"]) {
          const [x, y] = [a[field] as number, b[field] as number];
          if (x !== y) return x < y ? -1 : 1;
        }
        return 0;
      });
      return descending ? found.reverse() : found;
    };
    return {
      withIndex(index: string, range?: (q: unknown) => unknown) {
        const allowed = indexFields(name, index);
        const next: Test[] = [];
        const add = (compare: (a: never, b: never) => boolean) => (field: string, value: unknown) => {
          if (!allowed.includes(field)) throw new Error(`${field} is not in ${name}.${index}`);
          next.push((row) => compare(row[field] as never, value as never));
          return q;
        };
        const q = { eq: add((a, b) => a === b), lt: add((a, b) => a < b), gt: add((a, b) => a > b),
          lte: add((a, b) => a <= b), gte: add((a, b) => a >= b) };
        range?.(q);
        return query(name, next, allowed, descending);
      },
      order: (direction: string) => query(name, tests, fields, direction === "desc"),
      take: async (n: number) => rows().slice(0, n).map(hand),
      collect: async () => rows().map(hand),
      first: async () => rows().slice(0, 1).map(hand)[0] ?? null,
      unique: async () => {
        const found = rows();
        if (found.length > 1) throw new Error("unique() found more than one row");
        return found[0] ? hand(found[0]) : null;
      },
      paginate: async ({ cursor, numItems }: { cursor: string | null; numItems: number }) => {
        const start = Number(cursor ?? 0);
        const found = rows();
        return { page: found.slice(start, start + numItems).map(hand),
          isDone: start + numItems >= found.length, continueCursor: String(start + numItems) };
      },
      async *[Symbol.asyncIterator]() { for (const row of rows()) yield hand(row); },
    };
  }

  const db = {
    query: (name: string) => query(name),
    get: async (id: string) => { const row = find(id); return row ? hand(row) : null; },
    insert: async (name: string, value: Record<string, unknown>) => {
      const row = { ...structuredClone(value), _id: `${name}:${++created}`, _creationTime: created };
      table(name).push(row);
      return row._id;
    },
    patch: async (id: string, value: Record<string, unknown>) => {
      const row = find(id);
      if (!row) throw new Error(`Nothing to patch at ${id}`);
      for (const [key, next] of Object.entries(value)) {
        if (next === undefined) delete row[key];
        else row[key] = structuredClone(next);
      }
    },
    delete: async (id: string) => {
      for (const [name, rows] of tables) tables.set(name, rows.filter((row) => row._id !== id));
    },
  };

  const run = async (ref: AnyRef, args: unknown) => {
    const [file, name] = getFunctionName(ref).split(":") as [string, string];
    return call(modules[file]?.[name], ctx, args);
  };
  const ctx = {
    db, runQuery: run, runMutation: run,
    scheduler: { runAfter: async (_ms: number, ref: AnyRef, args: unknown) => { scheduled.push({ ref, args }); } },
  };

  return {
    ctx: ctx as unknown as MutationCtx & ActionCtx,
    db, reads, scheduled,
    rows: <T = Row>(name: string) => table(name) as unknown as T[],
    /** Runs scheduled functions, and whatever they schedule, until none are left. */
    async settle() { for (let next = scheduled.shift(); next; next = scheduled.shift()) await run(next.ref, next.args); },
  };
}
