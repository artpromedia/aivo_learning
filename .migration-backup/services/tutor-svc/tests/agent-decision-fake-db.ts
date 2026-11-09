/**
 * C05 test support — layer the decision-record and effect-ledger tables
 * (tutor_agent_decisions / tutor_agent_effects, migration 0287) onto ANY
 * table-identity-routed fake drizzle db, so the suites that mount the real
 * agent routes against their own fakes (all-tutors matrix, rollout flag,
 * adult reads, scope RBAC) keep running unmodified except for one wrap.
 *
 * What it emulates, in memory:
 *   - the UNIQUE (tenant_id, receipt_event_id) arbiter on the claim insert
 *     (`insert(...).onConflictDoNothing().returning()` → [] on conflict);
 *   - selects on the two tables filtered by the bound parameters of the
 *     WHERE (the base fakes evaluate no SQL);
 *   - updates on the two tables (recovery re-checks the lease, finalize /
 *     fail bind the required status as a parameter) with `.returning()`;
 *   - `.for("update")` on the base select chain (the locked finalize read);
 *   - `.returning()` on the trace insert and `.onConflictDoNothing()` on the
 *     evidence / memory inserts, whichever shape the base fake returns;
 *   - `transaction` re-entering the WRAPPED handle so `tx.*` sees all of it.
 *
 * Everything else delegates to the base fake untouched.
 */
import {
  tutorAgentDecisions,
  tutorAgentEffects,
  tutorDecisionTraces,
  tutorMemories,
  tutorSessionEvidence,
} from "@aivo/db";

function boundParams(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  const n = node as Record<string, unknown>;
  if ("encoder" in n && "value" in n) {
    if (Array.isArray(n.value)) out.push(...(n.value as unknown[]));
    else out.push(n.value);
    return out;
  }
  if (Array.isArray(n.queryChunks)) for (const c of n.queryChunks as unknown[]) boundParams(c, out);
  return out;
}

function rowMatches(row: Record<string, unknown>, where: unknown): boolean {
  const params = boundParams(where).filter((p): p is string => typeof p === "string");
  const values = new Set(Object.values(row).filter((v): v is string => typeof v === "string"));
  return params.every((p) => values.has(p));
}

export interface DecisionFakeState {
  decisionRows: Record<string, unknown>[];
  effectRows: Record<string, unknown>[];
}

export function withDecisionTables(
  base: any,
  seed: { decisionRows?: Record<string, unknown>[] } = {},
): any & { __decisions: DecisionFakeState } {
  const state: DecisionFakeState = { decisionRows: seed.decisionRows ?? [], effectRows: [] };
  const rowsFor = (table: unknown) => (table === tutorAgentDecisions ? state.decisionRows : state.effectRows);
  const isOurs = (table: unknown) => table === tutorAgentDecisions || table === tutorAgentEffects;
  let traceSeq = 0;

  const thenable = <T,>(get: () => T) => ({
    then: <R>(res: (v: T) => R, rej?: (e: unknown) => R) => Promise.resolve().then(get).then(res, rej),
  });

  const wrapped: any = {
    ...base,
    __decisions: state,
    select(projection?: unknown) {
      const inner = base.select(projection);
      return {
        from(table: unknown) {
          if (isOurs(table)) {
            let whereClause: unknown = null;
            const chain: any = {
              where: (w: unknown) => {
                whereClause = w;
                return chain;
              },
              orderBy: () => chain,
              limit: () => chain,
              for: () => chain,
              then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
                Promise.resolve(rowsFor(table).filter((r) => rowMatches(r, whereClause))).then(res, rej),
            };
            return chain;
          }
          const chain = inner.from(table);
          if (chain && typeof chain === "object" && typeof chain.for !== "function") {
            chain.for = () => chain;
          }
          return chain;
        },
      };
    },
    insert(table: unknown) {
      if (isOurs(table)) {
        return {
          values(v: Record<string, unknown>) {
            const rows = rowsFor(table);
            const conflict =
              table === tutorAgentDecisions
                ? rows.some((r) => r.tenantId === v.tenantId && r.receiptEventId === v.receiptEventId)
                : rows.some((r) => r.effectKey === v.effectKey);
            const row = {
              id: `${table === tutorAgentDecisions ? "decision" : "effect"}-${rows.length + 1}`,
              createdAt: new Date(),
              updatedAt: new Date(),
              seq: null,
              decision: null,
              ...v,
            };
            return {
              onConflictDoNothing: () => ({
                returning: () => {
                  if (conflict) return Promise.resolve([]);
                  rows.push(row);
                  return Promise.resolve([{ id: row.id }]);
                },
              }),
            };
          },
        };
      }
      const inner = base.insert(table);
      return {
        values(v: Record<string, unknown>) {
          const r = inner.values(v);
          if (table === tutorDecisionTraces && (!r || typeof r.returning !== "function")) {
            const done = Promise.resolve(r);
            traceSeq += 1;
            const id = `trace-${traceSeq}`;
            return { returning: () => done.then(() => [{ id }]), then: done.then.bind(done) };
          }
          if (
            (table === tutorSessionEvidence || table === tutorMemories) &&
            r &&
            typeof r.onConflictDoNothing !== "function"
          ) {
            const done = Promise.resolve(r);
            return { onConflictDoNothing: () => done, then: done.then.bind(done), returning: r.returning };
          }
          return r;
        },
      };
    },
    update(table: unknown) {
      if (!isOurs(table)) return base.update(table);
      return {
        set(values: Record<string, unknown>) {
          return {
            where: (w: unknown) => {
              const apply = (): unknown[] => {
                const rows = rowsFor(table);
                const matched = rows.filter((r) => rowMatches(r, w));
                const now = Date.now();
                const eligible = matched.filter((r) => {
                  if (table === tutorAgentDecisions && values.status === "in_progress" && "claimToken" in values) {
                    const lease = r.leaseExpiresAt instanceof Date ? r.leaseExpiresAt.getTime() : 0;
                    return r.status === "failed" || (r.status === "in_progress" && lease <= now);
                  }
                  if (table === tutorAgentEffects && values.status === "pending") {
                    // failed, or pending under OUR decision while we hold its
                    // current claim (the Postgres store checks the holder).
                    return (
                      r.status === "failed" ||
                      (r.status === "pending" &&
                        r.decisionId === values.decisionId &&
                        state.decisionRows.some(
                          (d) => d.id === values.decisionId && d.claimToken === values.claimToken && d.status === "in_progress",
                        ))
                    );
                  }
                  return true;
                });
                for (const r of eligible) {
                  Object.assign(r, values, {
                    attempts: "attempts" in values ? Number(r.attempts ?? 1) + 1 : r.attempts,
                  });
                }
                return eligible.map((r) => ({ id: r.id, attempts: r.attempts }));
              };
              return {
                returning: () => Promise.resolve(apply()),
                ...thenable(() => {
                  apply();
                  return undefined;
                }),
              };
            },
          };
        },
      };
    },
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(wrapped),
  };
  return wrapped;
}
