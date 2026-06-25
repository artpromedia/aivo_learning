/**
 * Postgres-backed persistence for the SLO store.
 *
 * Mirrors the status-page-svc pattern: at the start of a request we hydrate
 * the in-memory store from service_runtime_state; after any write we
 * serialize back. This survives restarts (SLO definitions, observed event
 * counters) without rewriting every callsite to be db-aware.
 *
 * The authoritative wire format is src/db/migrations/0001_slo_budget.sql —
 * a future iteration may move to dedicated `slos`/`slo_observations`
 * tables but the runtime store contract stays the same.
 */
import { eq } from "drizzle-orm";
import { serviceRuntimeState } from "@aivo/db";
import type { SloDefinition } from "./slo-math.js";
import {
  createSeededSloStore,
  getSloStore,
  type ObservedWindow,
  type SloStore,
} from "./store.js";

const SERVICE_KEY = "alerts-proxy-svc";

interface SerializedSloStore {
  slos: SloDefinition[];
  observed: ObservedWindow[];
}

function obsKey(o: ObservedWindow): string {
  return `${o.service}|${o.tenantId ?? ""}`;
}

function serialize(store: SloStore): SerializedSloStore {
  return {
    slos: [...store.slos.values()],
    observed: [...store.observed.values()],
  };
}

function deserialize(state: SerializedSloStore): SloStore {
  const store: SloStore = { slos: new Map(), observed: new Map() };
  for (const s of state.slos ?? []) store.slos.set(s.id, s);
  for (const o of state.observed ?? []) store.observed.set(obsKey(o), o);
  return store;
}

function replaceStore(next: SloStore): void {
  const cur = getSloStore();
  cur.slos.clear();
  for (const [k, v] of next.slos) cur.slos.set(k, v);
  cur.observed.clear();
  for (const [k, v] of next.observed) cur.observed.set(k, v);
}

export async function hydrateSloStore(db: any): Promise<void> {
  const [row] = await db
    .select({ state: serviceRuntimeState.state })
    .from(serviceRuntimeState)
    .where(eq(serviceRuntimeState.service, SERVICE_KEY))
    .limit(1);
  if (row?.state) {
    replaceStore(deserialize(row.state as SerializedSloStore));
    return;
  }
  // First boot: seed defaults in non-prod, empty in prod, then persist.
  replaceStore(
    process.env.NODE_ENV === "production"
      ? { slos: new Map(), observed: new Map() }
      : createSeededSloStore(),
  );
  await persistSloStore(db);
}

export async function persistSloStore(db: any): Promise<void> {
  const state = serialize(getSloStore());
  await db
    .insert(serviceRuntimeState)
    .values({ service: SERVICE_KEY, state, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: serviceRuntimeState.service,
      set: { state, updatedAt: new Date() },
    });
}
