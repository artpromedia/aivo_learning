/**
 * Table-aware fake drizzle db for the Google Play route/job tests (no
 * DATABASE_URL) — the evolution of the fake in apple-iap.test.ts, extended
 * with real WHERE filtering: eq()/and() conditions are decoded from the
 * drizzle SQL object (column `.name` + `Param.value` chunks) into a row
 * predicate, so multi-row scenarios (several tokens, several tenants,
 * ack-retry scans) behave like the real store instead of always returning
 * row #1.
 *
 * CONFLICT_KEYS mirrors the real unique indexes so
 * insert().onConflictDoNothing().returning() reports replays exactly like
 * Postgres does.
 */
import { googlePlayTransactions, googlePlayNotificationEvents } from "@aivo/db";

export const CONFLICT_KEYS = new Map<unknown, string[]>([
  [googlePlayTransactions, ["purchaseToken"]],
  [googlePlayNotificationEvents, ["messageId"]],
]);

const tsKeyCache = new Map<unknown, Map<string, string>>();

/** Map a db column name (snake_case) to the drizzle TS property key. */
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

/** Decode eq()/and() SQL objects into a row predicate. */
function predicateFor(t: any, cond: any): (row: any) => boolean {
  if (!cond) return () => true;
  const pairs: Array<[string, unknown]> = [];
  const walk = (c: any) => {
    let lastCol: string | null = null;
    for (const ch of c?.queryChunks ?? []) {
      if (!ch || typeof ch !== "object") continue;
      if (Array.isArray(ch.queryChunks)) {
        walk(ch); // nested SQL from and()/or()
        continue;
      }
      if (typeof ch.name === "string") {
        lastCol = ch.name; // a column reference
        continue;
      }
      if ("encoder" in ch && lastCol !== null) {
        pairs.push([tsKeyFor(t, lastCol), ch.value]); // a Param
        lastCol = null;
      }
    }
  };
  walk(cond);
  return (row) =>
    pairs.every(([k, v]) => {
      const rv = row[k];
      if (rv instanceof Date && v instanceof Date) return rv.getTime() === v.getTime();
      return rv === v;
    });
}

export interface FakeDb {
  _store: Map<unknown, any[]>;
  seed(t: unknown, rows: any[]): void;
  rows(t: unknown): any[];
  select(): any;
  insert(t: unknown): any;
  update(t: unknown): any;
}

export function makeDb(): FakeDb {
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
            id: `${String((t as any)?.[Symbol.for("drizzle:Name")] ?? "row")}-${rowsFor(t).length + 1}`,
            createdAt: new Date(),
            ...v,
          };
          const chain: any = {
            _conflict: false,
            onConflictDoNothing() {
              const keys = CONFLICT_KEYS.get(t);
              if (keys) {
                const clash = rowsFor(t).some((existing) =>
                  keys.every((k) => existing[k] === row[k]),
                );
                if (clash) chain._conflict = true;
              }
              return chain;
            },
            returning() {
              if (chain._conflict) return Promise.resolve([]);
              rowsFor(t).push(row);
              return Promise.resolve([{ id: row.id }]);
            },
            then(res: any, rej: any) {
              if (!chain._conflict) rowsFor(t).push(row);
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
              const apply = () => {
                const hit = rowsFor(t).filter(pred);
                for (const r of hit) Object.assign(r, v);
                return hit;
              };
              // `.returning()` matters for guarded writes: the provider-event
              // inbox uses the returned row count to tell "my lease still
              // holds" from "another worker took over" (GL-F04). A chain
              // that only resolved to undefined made that indistinguishable.
              const chain: any = {
                returning() {
                  const hit = apply();
                  return Promise.resolve(hit.map((r) => ({ ...r })));
                },
                then(res: any, rej: any) {
                  apply();
                  return Promise.resolve(undefined).then(res, rej);
                },
              };
              return chain;
            },
          };
        },
      };
    },
  };
  return db;
}
