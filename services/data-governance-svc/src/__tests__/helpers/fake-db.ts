/**
 * A minimal drizzle-shaped test double for the SELECT chains the governance
 * routes use to resolve a subject's scope:
 *
 *   db.select({...}).from(table).where(eq/and(...)).limit(n)
 *
 * It really FILTERS: the `where` clause is introspected out of the drizzle
 * SQL (column db-name + bound parameter, in chunk order) and applied as
 * equality against the seeded rows. That matters for the F01 regression
 * tests — a double that returned the seeded row unconditionally would let a
 * cross-district read "pass" the scope check it is supposed to fail.
 *
 * Only equality conjunctions are supported, which is all these routes emit.
 */

interface SeededTable {
  /** Drizzle table object, used to match `.from(table)`. */
  table: unknown;
  /** Rows keyed by CAMELCASE property name, as the routes read them. */
  rows: Record<string, unknown>[];
  /** property name -> column db name, so a where-clause can be applied. */
  columnMap: Record<string, string>;
}

interface Predicate {
  column: string;
  value: unknown;
}

/** Pull (column, bound value) equality pairs out of a drizzle SQL object. */
function extractPredicates(clause: unknown): Predicate[] {
  const chunks: ({ col: string } | { val: unknown })[] = [];
  const walk = (node: any): void => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node.queryChunks) {
      walk(node.queryChunks);
      return;
    }
    // A drizzle Column carries both a name and its owning table.
    if (typeof node.name === "string" && node.table) {
      chunks.push({ col: node.name });
      return;
    }
    if (node.value !== undefined) {
      chunks.push({ val: node.value });
    }
  };
  walk(clause);

  const predicates: Predicate[] = [];
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (!("col" in chunk)) continue;
    // Skip the rendered separators (which arrive as string ARRAYS) and take
    // the next scalar parameter as this column's bound value.
    for (let j = i + 1; j < chunks.length; j += 1) {
      const next = chunks[j];
      if ("col" in next) break;
      if (Array.isArray(next.val)) continue;
      predicates.push({ column: chunk.col, value: next.val });
      break;
    }
  }
  return predicates;
}

export interface FakeDb {
  select(projection?: Record<string, unknown>): any;
  /** How many SELECT chains this double served — the CC-06 query budget. */
  selectCount(): number;
  resetCounts(): void;
}

/**
 * Build the double. `tables` declares each seeded table with the
 * property→column mapping needed to evaluate a where clause.
 */
export function createFakeDb(tables: SeededTable[]): FakeDb {
  let selects = 0;
  return {
    selectCount: () => selects,
    resetCounts: () => {
      selects = 0;
    },
    select(projection?: Record<string, unknown>) {
      selects += 1;
      let seeded: SeededTable | undefined;
      let rows: Record<string, unknown>[] = [];
      const builder: any = {
        from(table: unknown) {
          seeded = tables.find((t) => t.table === table);
          rows = seeded ? [...seeded.rows] : [];
          return builder;
        },
        where(clause: unknown) {
          if (!seeded) return builder;
          const predicates = extractPredicates(clause);
          const byColumn = Object.fromEntries(
            Object.entries(seeded.columnMap).map(([prop, col]) => [col, prop]),
          );
          rows = rows.filter((row) =>
            predicates.every((p) => {
              const prop = byColumn[p.column];
              // An unmapped column cannot be evaluated; refuse rather than
              // silently widening the result set.
              if (!prop) return false;
              return row[prop] === p.value;
            }),
          );
          return builder;
        },
        limit(n: number) {
          const out = rows.slice(0, n);
          return Promise.resolve(projection ? out.map((r) => project(r, projection)) : out);
        },
        orderBy() {
          return Promise.resolve(projection ? rows.map((r) => project(r, projection)) : rows);
        },
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          return Promise.resolve(
            projection ? rows.map((r) => project(r, projection)) : rows,
          ).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

/** Narrow a seeded row to the projection keys the caller asked for. */
function project(
  row: Record<string, unknown>,
  projection: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(projection)) out[key] = row[key];
  return out;
}

/** The learners columns the governance routes select and filter on. */
export const LEARNER_COLUMN_MAP = {
  id: "id",
  tenantId: "tenant_id",
  districtId: "district_id",
  parentId: "parent_id",
};
