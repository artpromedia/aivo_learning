/**
 * A drizzle-shaped test double that really FILTERS (modeled on
 * data-governance-svc's fake-db): the `where` clause is introspected out of
 * the drizzle SQL (column db-name + bound parameter, in chunk order) and
 * applied as equality against the seeded rows. That matters for the R04
 * binding tests — a double that returned seeded rows unconditionally would
 * let a cross-connection lookup "pass" the check it must fail.
 *
 * Supports the chains the classroom-sync worker + alignment service emit:
 *   db.select(proj?).from(t).where(c)[.limit(n)] (thenable without limit)
 *   db.update(t).set(patch).where(c)[.returning()] (thenable without returning)
 *   db.insert(t).values(v).returning()
 *
 * Only equality conjunctions filter; inArray/sql fragments are ignored
 * (permissive), which is all these tests rely on.
 */

interface SeededTable {
  table: unknown;
  rows: Record<string, unknown>[];
  /** property name -> column db name, so a where-clause can be applied. */
  columnMap: Record<string, string>;
}

interface Predicate {
  column: string;
  value: unknown;
}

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

function applyWhere(
  seeded: SeededTable | undefined,
  rows: Record<string, unknown>[],
  clause: unknown,
): Record<string, unknown>[] {
  if (!seeded) return rows;
  const predicates = extractPredicates(clause);
  const byColumn = Object.fromEntries(
    Object.entries(seeded.columnMap).map(([prop, col]) => [col, prop]),
  );
  return rows.filter((row) =>
    predicates.every((p) => {
      const prop = byColumn[p.column];
      if (!prop) return false;
      return row[prop] === p.value;
    }),
  );
}

function project(
  row: Record<string, unknown>,
  projection: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(projection)) out[key] = row[key];
  return out;
}

export function createPredicateDb(tables: SeededTable[]) {
  return {
    select(projection?: Record<string, unknown>) {
      let seeded: SeededTable | undefined;
      let rows: Record<string, unknown>[] = [];
      const builder: any = {
        from(table: unknown) {
          seeded = tables.find((t) => t.table === table);
          rows = seeded ? [...seeded.rows] : [];
          return builder;
        },
        where(clause: unknown) {
          rows = applyWhere(seeded, rows, clause);
          return builder;
        },
        limit(n: number) {
          const out = rows.slice(0, n);
          return Promise.resolve(projection ? out.map((r) => project(r, projection)) : out);
        },
        orderBy() {
          return builder;
        },
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          return Promise.resolve(
            projection ? rows.map((r) => project(r, projection)) : rows,
          ).then(resolve, reject);
        },
      };
      return builder;
    },
    update(table: unknown) {
      const seeded = tables.find((t) => t.table === table);
      let patch: Record<string, unknown> = {};
      const builder: any = {
        set(values: Record<string, unknown>) {
          patch = values;
          return builder;
        },
        where(clause: unknown) {
          const matched = applyWhere(seeded, seeded ? [...seeded.rows] : [], clause);
          for (const row of matched) {
            for (const [k, v] of Object.entries(patch)) {
              // Raw SQL fragments (statusEvents appends) are not evaluated.
              if (v && typeof v === "object" && (v as any).queryChunks) continue;
              row[k] = v;
            }
          }
          const chain: any = {
            returning: () => Promise.resolve(matched.map((r) => ({ ...r }))),
            then: (res: any, rej: any) => Promise.resolve(matched.length).then(res, rej),
            catch: () => Promise.resolve(matched.length),
          };
          return chain;
        },
      };
      return builder;
    },
    insert(table: unknown) {
      const seeded = tables.find((t) => t.table === table);
      return {
        values(values: Record<string, unknown>) {
          const row = { id: `row-${Math.random().toString(36).slice(2, 10)}`, ...values };
          seeded?.rows.push(row);
          return {
            returning: () => Promise.resolve([{ ...row }]),
            then: (res: any, rej: any) => Promise.resolve(undefined).then(res, rej),
            onConflictDoUpdate: () => Promise.resolve(undefined),
          };
        },
      };
    },
  };
}
