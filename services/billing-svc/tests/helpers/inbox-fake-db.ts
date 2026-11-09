/**
 * Table-aware fake drizzle db for the provider-event inbox tests.
 *
 * A step up from helpers/google-fake-db.ts, which decodes only `eq`
 * equality pairs and whose `update().set().where()` resolves to undefined.
 * The inbox needs more than that, and the extra capability is exactly what
 * makes the tests meaningful rather than decorative:
 *
 *   - OPERATOR-aware predicates (`eq`, `isNull`, `lte`, `gt`, `and`, `or`),
 *     because the claim guard is `eq(key) AND eq(status) AND isNull/eq(lease)`
 *     and the replay scan is an `or` over lease expiry and next-attempt time.
 *     A decoder that ignored the operator would make a conditional steal
 *     look like an unconditional one and the concurrency tests would pass
 *     against a broken implementation.
 *   - `update(...).set(...).where(...).returning(...)`, which is how
 *     markApplied detects that its lease was reassigned.
 *   - a row-count return from update, so a guard that matched nothing is
 *     distinguishable from one that matched.
 *
 * Kept separate from the shared helper so the existing suites that depend on
 * its looser behaviour are untouched.
 */
import {
  appleNotificationEvents,
  googlePlayNotificationEvents,
  stripeWebhookEvents,
} from "@aivo/db";

export const CONFLICT_KEYS = new Map<unknown, string[]>([
  [stripeWebhookEvents, ["id"]],
  [appleNotificationEvents, ["notificationUUID"]],
  [googlePlayNotificationEvents, ["messageId"]],
]);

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

type Pred = (row: any) => boolean;

/** One decoded chunk of a drizzle SQL object. */
type Chunk =
  | { kind: "col"; name: string }
  | { kind: "param"; value: unknown }
  | { kind: "text"; text: string }
  | { kind: "nested"; pred: Pred };

function compare(a: unknown, b: unknown): number | null {
  const av = a instanceof Date ? a.getTime() : a;
  const bv = b instanceof Date ? b.getTime() : b;
  if (typeof av === "number" && typeof bv === "number") return av < bv ? -1 : av > bv ? 1 : 0;
  if (typeof av === "string" && typeof bv === "string") return av < bv ? -1 : av > bv ? 1 : 0;
  return null;
}

function equals(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

/**
 * Decode a drizzle SQL object into a predicate, honouring the operator text
 * between a column chunk and its bound parameter.
 */
function predicateFor(t: any, cond: any): Pred {
  if (!cond) return () => true;
  const chunks: Chunk[] = [];
  for (const ch of cond.queryChunks ?? []) {
    if (ch === null || ch === undefined) continue;
    if (typeof ch === "object" && Array.isArray(ch.queryChunks)) {
      chunks.push({ kind: "nested", pred: predicateFor(t, ch) });
      continue;
    }
    if (typeof ch === "object" && typeof ch.name === "string" && ch.table) {
      chunks.push({ kind: "col", name: tsKeyFor(t, ch.name) });
      continue;
    }
    if (typeof ch === "object" && "encoder" in ch) {
      chunks.push({ kind: "param", value: ch.value });
      continue;
    }
    // StringChunk: { value: string[] }
    const text = Array.isArray(ch?.value) ? ch.value.join("") : typeof ch === "string" ? ch : "";
    if (text) chunks.push({ kind: "text", text });
  }

  // Split on the top-level boolean joiner, if any.
  const joiner = chunks.find(
    (c) => c.kind === "text" && (/\bor\b/i.test(c.text) || /\band\b/i.test(c.text)),
  ) as { kind: "text"; text: string } | undefined;
  const isOr = Boolean(joiner && /\bor\b/i.test(joiner.text));

  const terms: Pred[] = [];
  let pendingCol: string | null = null;
  let pendingOp: string | null = null;

  const push = (p: Pred) => terms.push(p);

  for (const chunk of chunks) {
    if (chunk.kind === "nested") {
      push(chunk.pred);
      continue;
    }
    if (chunk.kind === "col") {
      pendingCol = chunk.name;
      pendingOp = null;
      continue;
    }
    if (chunk.kind === "text") {
      if (pendingCol !== null) {
        if (/is\s+null/i.test(chunk.text)) {
          const col = pendingCol;
          push((row) => row[col] === null || row[col] === undefined);
          pendingCol = null;
          pendingOp = null;
          continue;
        }
        if (/is\s+not\s+null/i.test(chunk.text)) {
          const col = pendingCol;
          push((row) => row[col] !== null && row[col] !== undefined);
          pendingCol = null;
          pendingOp = null;
          continue;
        }
        const op = chunk.text.trim();
        if (["=", "<>", "!=", "<", "<=", ">", ">="].includes(op)) pendingOp = op;
      }
      continue;
    }
    // param
    if (pendingCol === null) continue;
    const col = pendingCol;
    const op = pendingOp ?? "=";
    const value = chunk.value;
    pendingCol = null;
    pendingOp = null;
    push((row) => {
      const rv = row[col];
      if (op === "=") return equals(rv, value);
      if (op === "<>" || op === "!=") return !equals(rv, value);
      const c = compare(rv, value);
      if (c === null) return false;
      if (op === "<") return c < 0;
      if (op === "<=") return c <= 0;
      if (op === ">") return c > 0;
      return c >= 0;
    });
  }

  if (terms.length === 0) return () => true;
  return isOr
    ? (row) => terms.some((t2) => t2(row))
    : (row) => terms.every((t2) => t2(row));
}

export interface InboxFakeDb {
  seed(t: unknown, rows: any[]): void;
  rows(t: unknown): any[];
  select(projection?: any): any;
  insert(t: unknown): any;
  update(t: unknown): any;
  /** Make the next insert/update on a table throw once (outage simulation). */
  failNext(t: unknown, op: "insert" | "update", err?: Error): void;
}

export function makeInboxDb(): InboxFakeDb {
  const store = new Map<unknown, any[]>();
  const failures = new Map<string, Error>();
  const keyOf = (t: unknown, op: string) => `${String(CONFLICT_KEYS.get(t)?.[0] ?? t)}:${op}`;
  const rowsFor = (t: unknown) => {
    let r = store.get(t);
    if (!r) {
      r = [];
      store.set(t, r);
    }
    return r;
  };
  const takeFailure = (t: unknown, op: string): Error | null => {
    const k = keyOf(t, op);
    const err = failures.get(k);
    if (err) {
      failures.delete(k);
      return err;
    }
    return null;
  };

  const db: InboxFakeDb = {
    seed(t, rows) {
      store.set(t, rows);
    },
    rows(t) {
      return rowsFor(t);
    },
    failNext(t, op, err) {
      failures.set(keyOf(t, op), err ?? new Error(`simulated ${op} failure`));
    },
    select() {
      const q: any = {
        _t: null as unknown,
        _pred: (() => true) as Pred,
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
          const chain: any = {
            _conflict: false,
            onConflictDoNothing() {
              const keys = CONFLICT_KEYS.get(t);
              if (keys) {
                const clash = rowsFor(t).some((existing) =>
                  keys.every((k) => existing[k] === v[k]),
                );
                if (clash) chain._conflict = true;
              }
              return chain;
            },
            returning() {
              const err = takeFailure(t, "insert");
              if (err) return Promise.reject(err);
              if (chain._conflict) return Promise.resolve([]);
              const row = { receivedAt: new Date(), ...v };
              rowsFor(t).push(row);
              const keys = CONFLICT_KEYS.get(t) ?? ["id"];
              return Promise.resolve([{ [keys[0]]: row[keys[0]] }]);
            },
            then(res: any, rej: any) {
              const err = takeFailure(t, "insert");
              if (err) return Promise.reject(err).then(res, rej);
              if (!chain._conflict) rowsFor(t).push({ receivedAt: new Date(), ...v });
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
                const err = takeFailure(t, "update");
                if (err) throw err;
                const hit = rowsFor(t).filter(pred);
                for (const r of hit) Object.assign(r, v);
                return hit;
              };
              const chain: any = {
                returning() {
                  try {
                    const hit = apply();
                    const keys = CONFLICT_KEYS.get(t) ?? ["id"];
                    return Promise.resolve(hit.map((r) => ({ [keys[0]]: r[keys[0]] })));
                  } catch (err) {
                    return Promise.reject(err);
                  }
                },
                then(res: any, rej: any) {
                  try {
                    apply();
                    return Promise.resolve(undefined).then(res, rej);
                  } catch (err) {
                    return Promise.reject(err).then(res, rej);
                  }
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
