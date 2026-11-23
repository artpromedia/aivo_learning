/**
 * Table-aware fake drizzle db for the Focus add-on route tests (no
 * DATABASE_URL) — the evolution of helpers/google-fake-db.ts, extended with
 * delete() support and the Focus-domain conflict keys so
 * insert().onConflictDoNothing().returning() reports replays exactly like
 * Postgres does (unique provider identities + notification dedup PKs).
 */
import {
  appleNotificationEvents,
  effectiveLearnerPlanAssignments,
  focusAddonSubscriptions,
  googlePlayNotificationEvents,
  googlePlayTransactions,
  learnerPlanAssignments,
  stripeWebhookEvents,
} from "@aivo/db";

const VIEW_ALIASES = new Map<unknown, unknown>([
  [effectiveLearnerPlanAssignments, learnerPlanAssignments],
]);
const canonicalTable = (t: unknown) => VIEW_ALIASES.get(t) ?? t;

export const CONFLICT_KEYS = new Map<unknown, string[]>([
  [googlePlayTransactions, ["purchaseToken"]],
  [googlePlayNotificationEvents, ["messageId"]],
  [appleNotificationEvents, ["notificationUUID"]],
  [stripeWebhookEvents, ["id"]],
  // The live-slot partial unique is enforced in the routes' own guards; the
  // fake mirrors the plain provider identity uniques.
  [focusAddonSubscriptions, ["googlePurchaseToken"]],
]);

const tsKeyCache = new Map<unknown, Map<string, string>>();

/** Map a db column name (snake_case) to the drizzle TS property key. */
function tsKeyFor(t: any, dbName: string): string {
  const target = canonicalTable(t);
  let m = tsKeyCache.get(target);
  if (!m) {
    m = new Map();
    for (const [k, v] of Object.entries(target as Record<string, any>)) {
      if (v && typeof v === "object" && typeof v.name === "string") m.set(v.name, k);
    }
    tsKeyCache.set(target, m);
  }
  return m.get(dbName) ?? dbName;
}

/** Decode eq()/and()/gt() SQL objects into a row predicate. */
function predicateFor(t: any, cond: any): (row: any) => boolean {
  if (!cond) return () => true;
  const pairs: Array<[string, unknown, "=" | ">" | "<"]> = [];
  const walk = (c: any) => {
    let lastCol: string | null = null;
    let lastOp: "=" | ">" | "<" = "=";
    for (const ch of c?.queryChunks ?? []) {
      if (!ch || typeof ch !== "object") continue;
      if (Array.isArray(ch.queryChunks)) {
        walk(ch); // nested SQL from and()/or()
        continue;
      }
      if (typeof ch.name === "string") {
        lastCol = ch.name; // a column reference
        lastOp = "=";
        continue;
      }
      // StringChunk carries the operator text between column and param
      // (" = " / " > " / " < ") — needed so gt()-cursored polls work.
      if (Array.isArray((ch as any).value) && lastCol !== null) {
        const s = (ch as any).value.join("");
        if (s.includes(">")) lastOp = ">";
        else if (s.includes("<")) lastOp = "<";
        continue;
      }
      if ("encoder" in ch && lastCol !== null) {
        pairs.push([tsKeyFor(t, lastCol), ch.value, lastOp]); // a Param
        lastCol = null;
        lastOp = "=";
      }
    }
  };
  walk(cond);
  return (row) =>
    pairs.every(([k, v, op]) => {
      const rv = row[k];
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
  select(): any;
  insert(t: unknown): any;
  update(t: unknown): any;
  delete(t: unknown): any;
}

let seq = 0;

export function makeDb(): FakeDb {
  const store = new Map<unknown, any[]>();
  const rowsFor = (t: unknown) => {
    const key = canonicalTable(t);
    let r = store.get(key);
    if (!r) {
      r = [];
      store.set(key, r);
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
            id: `${String((t as any)?.[Symbol.for("drizzle:Name")] ?? "row")}-${++seq}`,
            seq,
            createdAt: new Date(),
            ...v,
          };
          const chain: any = {
            _conflict: false,
            onConflictDoNothing() {
              const keys = CONFLICT_KEYS.get(t);
              if (keys) {
                const clash = rowsFor(t).some((existing) =>
                  keys.every((k) => existing[k] != null && existing[k] === row[k]),
                );
                if (clash) chain._conflict = true;
              }
              return chain;
            },
            returning() {
              if (chain._conflict) return Promise.resolve([]);
              rowsFor(t).push(row);
              return Promise.resolve([{ id: row.id, ...row }]);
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
              const touched: any[] = [];
              for (const r of rowsFor(t)) {
                if (pred(r)) {
                  Object.assign(r, v);
                  touched.push(r);
                }
              }
              // Thenable AND .returning()-capable, like the real builder.
              return {
                returning() {
                  return Promise.resolve(touched);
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
