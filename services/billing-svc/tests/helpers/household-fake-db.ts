/**
 * Table-aware fake drizzle db for the household billing tests (no
 * DATABASE_URL) — the evolution of helpers/focus-fake-db.ts, extended with:
 *
 *   - `is null` / `in (…)` predicate decoding (the household libs filter the
 *     CURRENT allocation ledger with isNull(expiresAt) and lifecycle sets
 *     with inArray(status, …));
 *   - `transaction(fn)` (runs the callback against the same store — the
 *     partial-unique emulations below provide the conflict semantics);
 *   - the household partial-unique indexes as insert guards: one LIVE
 *     subscription per learner and one LIVE provider item across learners,
 *     mirroring what Postgres enforces under concurrency.
 */
import { learnerSubscriptions } from "@aivo/db";

const LIVE = new Set(["pending_provider", "trialing", "active", "past_due"]);

const tsKeyCache = new Map<unknown, Map<string, string>>();

function tsKeyFor(t: any, dbName: string): string {
  let m = tsKeyCache.get(t);
  if (!m) {
    m = new Map();
    for (const [k, v] of Object.entries(t as Record<string, any>)) {
      if (v && typeof v === "object" && typeof v.name === "string") m.set(v.name, k);
    }
    tsKeyCache.set(t, m);
  }
  return m.get(dbName) ?? dbName;
}

type Op = "=" | ">" | "<" | "isnull" | "in";

/** Decode eq()/and()/gt()/isNull()/inArray() SQL objects into a predicate. */
function predicateFor(t: any, cond: any): (row: any) => boolean {
  if (!cond) return () => true;
  const pairs: Array<[string, unknown, Op]> = [];
  const walk = (c: any) => {
    let lastCol: string | null = null;
    let lastOp: Op = "=";
    for (const ch of c?.queryChunks ?? []) {
      if (!ch || typeof ch !== "object") continue;
      // inArray() interpolates the element Params as a PLAIN ARRAY chunk.
      if (Array.isArray(ch)) {
        if (lastCol !== null && lastOp === "in") {
          pairs.push([tsKeyFor(t, lastCol), ch.map((p: any) => p?.value ?? p), "in"]);
          lastCol = null;
        }
        continue;
      }
      if (Array.isArray(ch.queryChunks)) {
        walk(ch);
        continue;
      }
      if (typeof ch.name === "string") {
        lastCol = ch.name;
        lastOp = "=";
        continue;
      }
      if (Array.isArray((ch as any).value) && !("encoder" in ch) && lastCol !== null) {
        const s = (ch as any).value.join("");
        if (s.includes("is null")) {
          pairs.push([tsKeyFor(t, lastCol), null, "isnull"]);
          lastCol = null;
        } else if (s.includes(" in ")) lastOp = "in";
        else if (s.includes(">")) lastOp = ">";
        else if (s.includes("<")) lastOp = "<";
        continue;
      }
      if ("encoder" in ch && lastCol !== null) {
        pairs.push([tsKeyFor(t, lastCol), ch.value, lastOp]);
        lastCol = null;
      }
    }
  };
  walk(cond);
  return (row) =>
    pairs.every(([k, v, op]) => {
      const rv = row[k];
      if (op === "isnull") return rv == null;
      if (op === "in") return (v as unknown[]).some((x) => x === rv);
      if (op === ">") return Number(rv) > Number(v);
      if (op === "<") return Number(rv) < Number(v);
      if (rv instanceof Date && v instanceof Date) return rv.getTime() === v.getTime();
      return rv === v;
    });
}

export interface FakeDb {
  _store: Map<unknown, any[]>;
  seed(t: unknown, rows: any[]): void;
  rows(t: unknown): any[];
  select(...args: any[]): any;
  insert(t: unknown): any;
  update(t: unknown): any;
  delete(t: unknown): any;
  transaction<T>(fn: (tx: FakeDb) => Promise<T>): Promise<T>;
}

let seq = 0;

export function makeHouseholdDb(): FakeDb {
  const store = new Map<unknown, any[]>();
  const rowsFor = (t: unknown) => {
    let r = store.get(t);
    if (!r) {
      r = [];
      store.set(t, r);
    }
    return r;
  };
  const db: any = {
    _store: store,
    seed(t: unknown, rows: any[]) {
      store.set(t, rows);
    },
    rows(t: unknown) {
      return rowsFor(t);
    },
    transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(db);
    },
    select() {
      const q: any = {
        _t: null as unknown,
        _pred: (() => true) as (row: any) => boolean,
        from(t: unknown) {
          q._t = t;
          return q;
        },
        where(cond: any) {
          q._pred = predicateFor(q._t, cond);
          return q;
        },
        orderBy() {
          return q;
        },
        _all() {
          return rowsFor(q._t).filter(q._pred);
        },
        limit(n: number) {
          return Promise.resolve(q._all().slice(0, n));
        },
        then(res: any, rej: any) {
          return Promise.resolve(q._all()).then(res, rej);
        },
      };
      return q;
    },
    insert(t: unknown) {
      return {
        values(v: any) {
          const row = {
            id: `${String((t as any)?.[Symbol.for("drizzle:Name")] ?? "row")}-${++seq}`,
            seq,
            createdAt: new Date(),
            ...v,
          };
          // Partial-unique emulation for learner_subscriptions: one LIVE
          // row per learner; one LIVE provider item across all learners.
          if (t === learnerSubscriptions && LIVE.has(row.status)) {
            const clash = rowsFor(t).some(
              (r) =>
                LIVE.has(r.status) &&
                (r.learnerId === row.learnerId ||
                  (row.providerSubscriptionItemId != null &&
                    r.providerSubscriptionItemId === row.providerSubscriptionItemId)),
            );
            if (clash) {
              const err: any = new Error(
                'duplicate key value violates unique constraint "learner_subscriptions_learner_live_unique"',
              );
              err.code = "23505";
              throw err;
            }
          }
          const chain: any = {
            _conflict: false,
            onConflictDoNothing() {
              return chain;
            },
            returning() {
              rowsFor(t).push(row);
              return Promise.resolve([{ ...row }]);
            },
            then(res: any, rej: any) {
              rowsFor(t).push(row);
              return Promise.resolve(undefined).then(res, rej);
            },
          };
          return chain;
        },
      };
    },
    update(t: unknown) {
      return {
        set(v: any) {
          return {
            where(cond: any) {
              const pred = predicateFor(t, cond);
              const touched: any[] = [];
              for (const r of rowsFor(t)) {
                if (pred(r)) {
                  Object.assign(r, v);
                  touched.push(r);
                }
              }
              return {
                returning() {
                  return Promise.resolve(touched.map((r) => ({ ...r })));
                },
                then(res: any, rej: any) {
                  return Promise.resolve(undefined).then(res, rej);
                },
              };
            },
          };
        },
      };
    },
    delete(t: unknown) {
      return {
        where(cond: any) {
          const pred = predicateFor(t, cond);
          const rows = rowsFor(t);
          for (let i = rows.length - 1; i >= 0; i--) {
            if (pred(rows[i])) rows.splice(i, 1);
          }
          return Promise.resolve(undefined);
        },
      };
    },
  };
  return db;
}
