/**
 * Shared table-aware fake drizzle db for the per-tutor operations API tests
 * (agent-ops-routes.test.ts, agent-lifecycle-ops.test.ts). Routed by TABLE
 * IDENTITY (and, for aggregate queries, by the select projection's keys) so
 * the real Fastify handlers in routes/agentOps.ts run unmodified.
 *
 * Spec 5: covers the Phase-10 tables (controls, decision traces) plus the
 * lifecycle store, per-tool controls, incidents, the consumed step-up jti
 * ledger, and the active-session / open-incident / p95 aggregate reads.
 */
import Fastify, { type FastifyInstance } from "fastify";
import {
  consumedStepUpJtis,
  tutorAgentControls,
  tutorAgentIncidents,
  tutorAgentLifecycle,
  tutorAgentToolControls,
  tutorDecisionTraces,
  tutorSessions,
} from "@aivo/db";
import { registerAgentOpsRoutes, type TraceAggregateRow } from "../src/routes/agentOps.js";

export interface ControlRow {
  tutorKey: string;
  paused: boolean;
  killSwitch: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: Date;
}

export interface LifecycleRow {
  tutorKey: string;
  stage: string;
  rolloutPercent: number;
  recertRequired: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: Date;
}

export interface ToolControlRow {
  tutorKey: string;
  toolId: string;
  disabled: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: Date;
}

export interface IncidentRow {
  id: string;
  tutorKey: string;
  title: string;
  status: string;
  openedBy: string;
  openedAt: Date;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  reason: string;
  traceIds: string[];
}

export interface FakeDbState {
  controls: Map<string, ControlRow>;
  lifecycle: Map<string, LifecycleRow>;
  toolControls: Map<string, ToolControlRow>;
  incidents: IncidentRow[];
  consumedJtis: Set<string>;
  aggRows: TraceAggregateRow[];
  p95Rows: Array<{ tutorKey: string; p95LatencyMs: string | number | null }>;
  sessionCountRows: Array<{ tutorSku: string; n: number }>;
  incidentCountRows: Array<{ tutorKey: string; n: number }>;
  traceRows: Record<string, unknown>[];
  capturedLimits: number[];
  failControlsRead?: boolean;
}

export function makeState(overrides: Partial<FakeDbState> = {}): FakeDbState {
  return {
    controls: new Map(),
    lifecycle: new Map(),
    toolControls: new Map(),
    incidents: [],
    consumedJtis: new Set(),
    aggRows: [],
    p95Rows: [],
    sessionCountRows: [],
    incidentCountRows: [],
    traceRows: [],
    capturedLimits: [],
    ...overrides,
  };
}

/** Awaitable non-promise so `await db.select().from(table)` works. */
export function thenable<T>(rows: T[]) {
  return {
    then<R>(res: (v: T[]) => R, rej?: (e: unknown) => R) {
      return Promise.resolve(rows).then(res, rej);
    },
  };
}

/**
 * Collect bound Param values out of a drizzle condition tree (eq/and build
 * SQL nodes whose queryChunks embed Param{value, encoder}). Lets the fake
 * honour `where(and(eq(...), eq(...)))` filters without parsing SQL text.
 */
export function drizzleParamValues(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  const n = node as { queryChunks?: unknown[]; value?: unknown; encoder?: unknown };
  if (Array.isArray(n.queryChunks)) {
    for (const chunk of n.queryChunks) drizzleParamValues(chunk, out);
  } else if ("value" in n && "encoder" in n) {
    out.push(n.value);
  }
  return out;
}

const toolKeyOf = (v: Record<string, unknown>): string => `${v.tutorKey} ${v.toolId}`;

let incidentSeq = 0;

export function makeFakeDb(state: FakeDbState) {
  return {
    select(projection?: Record<string, unknown>) {
      return {
        from(table: unknown) {
          if (table === tutorAgentControls) {
            if (state.failControlsRead) {
              return {
                then<R>(res: (v: unknown) => R, rej?: (e: unknown) => R) {
                  return Promise.reject(new Error("controls table unavailable")).then(res, rej);
                },
              };
            }
            return thenable([...state.controls.values()]);
          }
          if (table === tutorAgentLifecycle) {
            return thenable([...state.lifecycle.values()]);
          }
          if (table === tutorAgentToolControls) {
            return thenable([...state.toolControls.values()]);
          }
          if (table === tutorSessions) {
            // active-session aggregate: where(...).groupBy(...)
            return {
              where: () => ({ groupBy: () => Promise.resolve(state.sessionCountRows) }),
            };
          }
          if (table === tutorAgentIncidents) {
            if (projection && "n" in projection) {
              // open-incident aggregate
              return {
                where: () => ({ groupBy: () => Promise.resolve(state.incidentCountRows) }),
              };
            }
            // incident list: where(eq(tutorKey)).orderBy(desc).limit(n)
            return {
              where: (cond: unknown) => ({
                orderBy: () => ({
                  limit: (n: number) => {
                    const params = drizzleParamValues(cond);
                    const rows = state.incidents
                      .filter((r) => params.includes(r.tutorKey))
                      .sort((a, b) => b.openedAt.getTime() - a.openedAt.getTime());
                    return Promise.resolve(rows.slice(0, n));
                  },
                }),
              }),
            };
          }
          if (table === tutorDecisionTraces) {
            if (projection && "p95LatencyMs" in projection) {
              // p95 percentile aggregate: where(...).groupBy(tutorKey)
              return {
                where: () => ({ groupBy: () => Promise.resolve(state.p95Rows) }),
              };
            }
            return {
              where(cond: unknown) {
                return {
                  // readiness metrics: grouped aggregate query
                  groupBy: () => Promise.resolve(state.aggRows),
                  // traces endpoint: recent rows, capped
                  orderBy: () => ({
                    limit: (n: number) => {
                      state.capturedLimits.push(n);
                      return Promise.resolve(state.traceRows.slice(0, n));
                    },
                  }),
                  // single-trace endpoint: where(and(eq(tutorKey), eq(id))).limit(1)
                  limit: (n: number) => {
                    const params = drizzleParamValues(cond);
                    return Promise.resolve(
                      state.traceRows.filter((r) => params.includes(r.id)).slice(0, n),
                    );
                  },
                };
              },
            };
          }
          return { where: () => Promise.resolve([]) };
        },
      };
    },
    insert(table: unknown) {
      if (table === consumedStepUpJtis) {
        return {
          values(v: Record<string, unknown>) {
            return {
              onConflictDoNothing() {
                return {
                  returning() {
                    const jti = String(v.jti);
                    if (state.consumedJtis.has(jti)) return Promise.resolve([]);
                    state.consumedJtis.add(jti);
                    return Promise.resolve([{ jti }]);
                  },
                };
              },
            };
          },
        };
      }
      if (table === tutorAgentIncidents) {
        return {
          values(v: Record<string, unknown>) {
            return {
              returning() {
                const row: IncidentRow = {
                  id: `inc-${++incidentSeq}`,
                  tutorKey: String(v.tutorKey),
                  title: String(v.title),
                  status: String(v.status ?? "open"),
                  openedBy: String(v.openedBy ?? ""),
                  openedAt: new Date(),
                  resolvedBy: null,
                  resolvedAt: null,
                  reason: String(v.reason ?? ""),
                  traceIds: Array.isArray(v.traceIds) ? (v.traceIds as string[]) : [],
                };
                state.incidents.push(row);
                return Promise.resolve([row]);
              },
            };
          },
        };
      }
      const upsertStore: {
        map: Map<string, Record<string, unknown>>;
        keyOf: (v: Record<string, unknown>) => string;
        defaults: Record<string, unknown>;
      } | null =
        table === tutorAgentControls
          ? {
              map: state.controls as unknown as Map<string, Record<string, unknown>>,
              keyOf: (v) => String(v.tutorKey),
              defaults: { paused: false, killSwitch: false, reason: "", updatedBy: "", updatedAt: new Date() },
            }
          : table === tutorAgentLifecycle
            ? {
                map: state.lifecycle as unknown as Map<string, Record<string, unknown>>,
                keyOf: (v) => String(v.tutorKey),
                defaults: {
                  stage: "trained",
                  rolloutPercent: 0,
                  recertRequired: false,
                  reason: "",
                  updatedBy: "",
                  updatedAt: new Date(),
                },
              }
            : table === tutorAgentToolControls
              ? {
                  map: state.toolControls as unknown as Map<string, Record<string, unknown>>,
                  keyOf: toolKeyOf,
                  defaults: { disabled: false, reason: "", updatedBy: "", updatedAt: new Date() },
                }
              : null;
      if (!upsertStore) {
        return { values: () => ({ returning: () => Promise.resolve([]) }) };
      }
      return {
        values(v: Record<string, unknown>) {
          return {
            onConflictDoUpdate({ set }: { set: Record<string, unknown> }) {
              return {
                returning() {
                  const key = upsertStore.keyOf(v);
                  const existing = upsertStore.map.get(key);
                  // Upsert semantics: existing row takes only `set`; a fresh
                  // row takes the full insert values over column defaults.
                  const next = existing
                    ? { ...existing, ...set }
                    : { ...upsertStore.defaults, ...v };
                  upsertStore.map.set(key, next);
                  return Promise.resolve([next]);
                },
              };
            },
          };
        },
      };
    },
    update(table: unknown) {
      if (table !== tutorAgentIncidents) {
        return { set: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }) };
      }
      return {
        set(set: Record<string, unknown>) {
          return {
            where(cond: unknown) {
              return {
                returning() {
                  const params = drizzleParamValues(cond);
                  const row = state.incidents.find(
                    (r) =>
                      params.includes(r.id) &&
                      params.includes(r.tutorKey) &&
                      params.includes(r.status),
                  );
                  if (!row) return Promise.resolve([]);
                  Object.assign(row, set);
                  return Promise.resolve([row]);
                },
              };
            },
          };
        },
      };
    },
    // No `transaction`: the hash-chained audit append (appendAudit) throws
    // against this fake, which exercises the routes' best-effort audit path.
  };
}

export function makeApp(db: unknown, auth: Record<string, unknown> | null): FastifyInstance {
  const app = Fastify({ logger: false });
  // Stub the global auth hook's output: agentOps gates on req.auth role.
  app.addHook("onRequest", async (req) => {
    if (auth) (req as { auth?: unknown }).auth = auth;
  });
  registerAgentOpsRoutes(app, db);
  return app;
}
