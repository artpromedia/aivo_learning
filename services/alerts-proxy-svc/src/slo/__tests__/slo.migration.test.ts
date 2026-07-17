/**
 * Exercises the REAL packages/db 0054_slo_normalized forward + down SQL
 * against the legacy stores:
 *   - a service_runtime_state JSONB snapshot row (the retired
 *     persistence.ts wire format), and
 *   - the legacy service-local `slos` / `slo_observations` tables
 *     (src/db/migrations/0001_slo_budget.sql sketch).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import {
  applyDownMigration,
  applyForwardMigration,
  LEGACY_SLO_TABLES_DDL,
  SERVICE_RUNTIME_STATE_DDL,
} from "./pglite.js";

const LEGACY_SNAPSHOT = {
  slos: [
    {
      id: "slo-api-availability",
      service: "api-gateway",
      tenantId: null,
      name: "API availability",
      target: 0.999,
      windowDays: 30,
      indicatorQuery: "good/total",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    },
    {
      id: "slo-tutor-latency",
      service: "tutor-svc",
      tenantId: "tenant-springfield",
      name: "Tutor latency < 2s",
      target: 0.99,
      windowDays: 14,
      indicatorQuery: "fast/total",
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
  ],
  observed: [
    { service: "api-gateway", tenantId: null, goodEvents: 9998000, badEvents: 2000 },
    { service: "tutor-svc", tenantId: "tenant-springfield", goodEvents: 49000, badEvents: 1000 },
  ],
};

let pg: PGlite;

beforeEach(async () => {
  pg = new PGlite();
  await pg.exec(SERVICE_RUNTIME_STATE_DDL);
}, 30_000);

afterEach(async () => {
  await pg.close();
});

async function count(table: string, where = "TRUE"): Promise<number> {
  const res = await pg.query<{ c: number }>(`SELECT count(*)::int AS c FROM ${table} WHERE ${where}`);
  return res.rows[0].c;
}

async function tableExists(table: string): Promise<boolean> {
  const res = await pg.query<{ reg: string | null }>(
    `SELECT to_regclass('public.${table}')::text AS reg`,
  );
  return res.rows[0].reg !== null;
}

describe("0054_slo_normalized forward migration", () => {
  it("migrates the JSONB snapshot + legacy tables and deletes the runtime-state row", async () => {
    await pg.query(
      "INSERT INTO service_runtime_state (service, state) VALUES ('alerts-proxy-svc', $1)",
      [JSON.stringify(LEGACY_SNAPSHOT)],
    );
    // A row for ANOTHER service must survive untouched.
    await pg.query(
      "INSERT INTO service_runtime_state (service, state) VALUES ('reports-svc', $1)",
      [JSON.stringify({ anything: true })],
    );
    // Legacy service-local tables with one extra definition + window.
    await pg.exec(LEGACY_SLO_TABLES_DDL);
    await pg.exec(`
      INSERT INTO slos (id, service, tenant_id, name, target, window_days, indicator_query)
      VALUES ('slo-legacy-billing', 'billing-svc', NULL, 'Billing availability', 0.995, 7, 'ok/total');
      INSERT INTO slo_observations (service, tenant_id, good_events, bad_events)
      VALUES ('billing-svc', '', 500, 5);
      -- overlapping key with the snapshot: snapshot wins (inserted first, ON CONFLICT DO NOTHING)
      INSERT INTO slo_observations (service, tenant_id, good_events, bad_events)
      VALUES ('api-gateway', '', 1, 1);
    `);

    await applyForwardMigration(pg);

    expect(await count("slo_definitions")).toBe(3);
    expect(await count("slo_objectives")).toBe(3);
    expect(await count("slo_observed_windows")).toBe(3);

    const tutor = await pg.query<Record<string, unknown>>(
      "SELECT * FROM slo_definitions WHERE id = 'slo-tutor-latency'",
    );
    expect(tutor.rows[0]).toMatchObject({
      service: "tutor-svc",
      tenant_id: "tenant-springfield",
      name: "Tutor latency < 2s",
      indicator_query: "fast/total",
      version: 1,
    });
    const tutorObjective = await pg.query<{ target: number; window_days: number }>(
      "SELECT target, window_days FROM slo_objectives WHERE slo_id = 'slo-tutor-latency'",
    );
    expect(Number(tutorObjective.rows[0].target)).toBe(0.99);
    expect(tutorObjective.rows[0].window_days).toBe(14);

    // Snapshot's api-gateway window beat the legacy tables' overlapping row.
    const apiWindow = await pg.query<{ good_events: string; bad_events: string }>(
      "SELECT good_events, bad_events FROM slo_observed_windows WHERE service = 'api-gateway' AND tenant_key = ''",
    );
    expect(Number(apiWindow.rows[0].good_events)).toBe(9998000);
    expect(Number(apiWindow.rows[0].bad_events)).toBe(2000);

    // Legacy-table-only rows arrived as well.
    expect(await count("slo_definitions", "id = 'slo-legacy-billing'")).toBe(1);
    expect(
      await count("slo_observed_windows", "service = 'billing-svc' AND tenant_key = ''"),
    ).toBe(1);

    // The alerts-proxy snapshot row is gone; other services' rows survive.
    expect(await count("service_runtime_state", "service = 'alerts-proxy-svc'")).toBe(0);
    expect(await count("service_runtime_state", "service = 'reports-svc'")).toBe(1);

    // Idempotency: re-applying changes nothing.
    await applyForwardMigration(pg);
    expect(await count("slo_definitions")).toBe(3);
    expect(await count("slo_objectives")).toBe(3);
    expect(await count("slo_observed_windows")).toBe(3);
  });

  it("applies cleanly when neither the snapshot nor the legacy tables exist", async () => {
    await applyForwardMigration(pg);
    expect(await count("slo_definitions")).toBe(0);
    expect(await tableExists("slo_observed_windows")).toBe(true);
  });
});

describe("0054_slo_normalized down migration", () => {
  it("re-serializes the snapshot (current objectives win) and drops the tables", async () => {
    await pg.query(
      "INSERT INTO service_runtime_state (service, state) VALUES ('alerts-proxy-svc', $1)",
      [JSON.stringify(LEGACY_SNAPSHOT)],
    );
    await applyForwardMigration(pg);

    // Objective history: append a NEWER objective for the api SLO — the down
    // migration must serialize the CURRENT (latest) one.
    await pg.exec(`
      INSERT INTO slo_objectives (slo_id, target, window_days, effective_from)
      VALUES ('slo-api-availability', 0.9995, 30, now() + interval '1 second');
    `);

    await applyDownMigration(pg);

    expect(await tableExists("slo_definitions")).toBe(false);
    expect(await tableExists("slo_objectives")).toBe(false);
    expect(await tableExists("slo_observation_events")).toBe(false);
    expect(await tableExists("slo_observed_windows")).toBe(false);

    const res = await pg.query<{ state: { slos: any[]; observed: any[] } }>(
      "SELECT state FROM service_runtime_state WHERE service = 'alerts-proxy-svc'",
    );
    expect(res.rows).toHaveLength(1);
    const state = res.rows[0].state;

    expect(state.slos).toHaveLength(2);
    const api = state.slos.find((s) => s.id === "slo-api-availability");
    expect(api).toMatchObject({
      service: "api-gateway",
      tenantId: null,
      name: "API availability",
      target: 0.9995, // the appended, current objective — not the original 0.999
      windowDays: 30,
      indicatorQuery: "good/total",
    });
    expect(typeof api.createdAt).toBe("string");
    expect(api.createdAt).toMatch(/^2026-01-01T00:00:00/);

    const tutor = state.slos.find((s) => s.id === "slo-tutor-latency");
    expect(tutor).toMatchObject({ target: 0.99, windowDays: 14, tenantId: "tenant-springfield" });

    expect(state.observed).toHaveLength(2);
    expect(state.observed).toEqual(
      expect.arrayContaining([
        { service: "api-gateway", tenantId: null, goodEvents: 9998000, badEvents: 2000 },
        {
          service: "tutor-svc",
          tenantId: "tenant-springfield",
          goodEvents: 49000,
          badEvents: 1000,
        },
      ]),
    );

    // Round trip: the forward migration hydrates the rebuilt snapshot again.
    await applyForwardMigration(pg);
    expect(await count("slo_definitions")).toBe(2);
    expect(await count("slo_observed_windows")).toBe(2);
    expect(await count("service_runtime_state", "service = 'alerts-proxy-svc'")).toBe(0);
  });
});
