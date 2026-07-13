/**
 * DrizzleStatusPageRepository — real-Postgres persistence tests.
 *
 * Provisions a scratch database on the local Postgres (dropped afterwards),
 * applies migration 0159_status_page_persistence.sql, and exercises:
 *   - restart survival (rows visible from a fresh repository/pool),
 *   - optimistic locking on component/incident/maintenance updates
 *     (stale writer → 409-style error),
 *   - subscriber idempotency across replicas (unique channel/target/tenant),
 *   - conditional component status transitions,
 *   - full API restart survival (incident via app A → visible + resolvable
 *     via app B over a fresh pool).
 *
 * Skips (loudly) when no Postgres is reachable at STATUS_PAGE_TEST_PG_URL /
 * postgres://postgres:testpw@127.0.0.1:5432/postgres.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, closeDb } from "@aivo/db";
import { buildApp } from "../src/index.js";
import { DrizzleStatusPageRepository } from "../src/statuspage/db-repository.js";
import { OptimisticLockError, spId } from "../src/statuspage/repository.js";
import type { StatusComponent, StatusIncident, Maintenance } from "../src/statuspage/types.js";

const ADMIN_URL =
  process.env.STATUS_PAGE_TEST_PG_URL ?? "postgres://postgres:testpw@127.0.0.1:5432/postgres";
const SCRATCH_DB = `status_page_test_${process.pid}_${Math.floor(Math.random() * 1e6)}`;
const SCRATCH_URL = ADMIN_URL.replace(/\/[^/]*$/, `/${SCRATCH_DB}`);

type AnyDb = ReturnType<typeof createDb>;
const rawExec = (db: AnyDb, text: string) =>
  (db as unknown as { $client: { unsafe: (q: string) => Promise<unknown> } }).$client.unsafe(text);

async function pgAvailable(): Promise<boolean> {
  const db = createDb(ADMIN_URL);
  try {
    await rawExec(db, "select 1");
    return true;
  } catch {
    return false;
  } finally {
    await closeDb(db);
  }
}

const PG_UP = await pgAvailable();
if (!PG_UP) {
  // eslint-disable-next-line no-console
  console.warn(
    `[status-page-svc persistence.test] Postgres not reachable at ${ADMIN_URL} — skipping`,
  );
}

const MIGRATION = fileURLToPath(
  new URL("../../../packages/db/drizzle/0159_status_page_persistence.sql", import.meta.url),
);

function component(overrides: Partial<StatusComponent> = {}): StatusComponent {
  return {
    id: spId("comp"),
    name: "API Gateway",
    description: "Public BFF + API edge",
    group: "Core",
    status: "operational",
    dependsOn: [],
    affectedTenants: [],
    order: 1,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function incident(overrides: Partial<StatusIncident> = {}): StatusIncident {
  const now = new Date().toISOString();
  return {
    id: spId("inc"),
    title: "Elevated latency",
    lifecycle: "investigating",
    impact: "minor",
    affectedComponentIds: [],
    affectedTenants: [],
    postmortemUrl: null,
    createdBy: "platform_admin",
    autoCreated: false,
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    ...overrides,
  };
}

describe.runIf(PG_UP)("DrizzleStatusPageRepository (real Postgres)", () => {
  let dbA: AnyDb;
  let dbB: AnyDb;
  let repoA: DrizzleStatusPageRepository;
  let repoB: DrizzleStatusPageRepository;

  beforeAll(async () => {
    const admin = createDb(ADMIN_URL);
    await rawExec(admin, `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE)`);
    await rawExec(admin, `CREATE DATABASE ${SCRATCH_DB}`);
    await closeDb(admin);

    dbA = createDb(SCRATCH_URL);
    for (const stmt of fs
      .readFileSync(MIGRATION, "utf8")
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean)) {
      await rawExec(dbA, stmt);
    }
    // Two pools over the same database ≈ two service replicas.
    dbB = createDb(SCRATCH_URL);
    repoA = new DrizzleStatusPageRepository(dbA);
    repoB = new DrizzleStatusPageRepository(dbB);
  }, 30_000);

  afterAll(async () => {
    await closeDb(dbA);
    await closeDb(dbB);
    const admin = createDb(ADMIN_URL);
    await rawExec(admin, `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE)`);
    await closeDb(admin);
  }, 30_000);

  it("survives a restart: incidents + updates created by one replica are visible from another", async () => {
    const inc = incident();
    await repoA.createIncident(inc);
    await repoA.addUpdate({
      id: spId("upd"),
      incidentId: inc.id,
      lifecycle: "investigating",
      body: "Investigating",
      author: "platform_admin",
      createdAt: new Date().toISOString(),
    });

    const seen = await repoB.getIncident(inc.id);
    expect(seen).toMatchObject({ id: inc.id, title: inc.title, lifecycle: "investigating" });
    const updates = await repoB.listUpdates(inc.id);
    expect(updates).toHaveLength(1);
    expect(updates[0].body).toBe("Investigating");
  });

  it("optimistic locking: stale component update → 409-style error; winner's write survives", async () => {
    const comp = component();
    await repoA.createComponent(comp);

    const a = await repoA.getComponentWithVersion(comp.id);
    const b = await repoB.getComponentWithVersion(comp.id);
    expect(a?.version).toBe(1);
    expect(b?.version).toBe(1);

    const winner = await repoA.updateComponent(comp.id, a!.version, {
      ...a!.record,
      status: "degraded_performance",
      updatedAt: new Date().toISOString(),
    });
    expect(winner.status).toBe("degraded_performance");

    await expect(
      repoB.updateComponent(comp.id, b!.version, {
        ...b!.record,
        status: "major_outage",
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toBeInstanceOf(OptimisticLockError);
    await expect(
      repoB.updateComponent(comp.id, b!.version, b!.record),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect((await repoB.getComponent(comp.id))?.status).toBe("degraded_performance");
  });

  it("optimistic locking guards incident and maintenance updates too", async () => {
    const inc = incident();
    await repoA.createIncident(inc);
    const v1 = await repoA.getIncidentWithVersion(inc.id);
    await repoA.updateIncident(inc.id, v1!.version, {
      ...v1!.record,
      lifecycle: "identified",
      updatedAt: new Date().toISOString(),
    });
    await expect(
      repoB.updateIncident(inc.id, v1!.version, v1!.record),
    ).rejects.toBeInstanceOf(OptimisticLockError);

    const mnt: Maintenance = {
      id: spId("mnt"),
      title: "Failover drill",
      description: "",
      componentIds: [],
      state: "scheduled",
      scheduledStart: new Date(Date.now() + 3600_000).toISOString(),
      scheduledEnd: new Date(Date.now() + 7200_000).toISOString(),
      notifyLeadMinutes: 60,
      createdBy: "platform_admin",
      createdAt: new Date().toISOString(),
    };
    await repoA.createMaintenance(mnt);
    const mv = await repoA.getMaintenanceWithVersion(mnt.id);
    await repoA.updateMaintenance(mnt.id, mv!.version, { ...mv!.record, state: "in_progress" });
    await expect(
      repoB.updateMaintenance(mnt.id, mv!.version, mv!.record),
    ).rejects.toBeInstanceOf(OptimisticLockError);
    expect((await repoB.getMaintenance(mnt.id))?.state).toBe("in_progress");
  });

  it("subscriber idempotency: re-subscribing the same channel/target/tenant never duplicates", async () => {
    const first = await repoA.upsertSubscriber({
      id: spId("sub"),
      channel: "email",
      target: "ops@example.com",
      componentIds: [],
      tenantId: null,
      createdAt: new Date().toISOString(),
    });
    // Same subscription from the other replica, refreshed component filter.
    const second = await repoB.upsertSubscriber({
      id: spId("sub"),
      channel: "email",
      target: "ops@example.com",
      componentIds: ["comp-api"],
      tenantId: null,
      createdAt: new Date().toISOString(),
    });
    expect(second.id).toBe(first.id);
    expect(second.componentIds).toEqual(["comp-api"]);
    const all = await repoA.listSubscribers();
    expect(all.filter((s) => s.target === "ops@example.com")).toHaveLength(1);

    // A different tenant's subscription for the same target is distinct.
    const tenantScoped = await repoA.upsertSubscriber({
      id: spId("sub"),
      channel: "email",
      target: "ops@example.com",
      componentIds: [],
      tenantId: "tenant-springfield",
      createdAt: new Date().toISOString(),
    });
    expect(tenantScoped.id).not.toBe(first.id);
  });

  it("conditional status transitions only fire from the expected state", async () => {
    const comp = component({ status: "operational" });
    await repoA.createComponent(comp);
    const now = new Date().toISOString();

    // onlyIfStatus mismatch → no-op.
    await repoA.setComponentStatus(comp.id, "operational", now, {
      onlyIfStatus: "under_maintenance",
    });
    expect((await repoB.getComponent(comp.id))?.status).toBe("operational");

    // onlyIfStatus match → transition.
    await repoB.setComponentStatus(comp.id, "degraded_performance", now, {
      onlyIfStatus: "operational",
    });
    expect((await repoA.getComponent(comp.id))?.status).toBe("degraded_performance");

    // notIfStatus guard.
    await repoA.setComponentStatus(comp.id, "major_outage", now, {
      notIfStatus: "degraded_performance",
    });
    expect((await repoB.getComponent(comp.id))?.status).toBe("degraded_performance");
  });

  it("full API restart survival: incident declared on app A is served and resolvable by app B", async () => {
    const ADMIN = { "x-actor-role": "platform_admin" };

    const appA = await buildApp({ db: dbA });
    const compRes = await appA.inject({
      method: "POST",
      url: "/api/statuspage/components",
      payload: { name: "Billing", group: "Platform" },
      headers: ADMIN,
    });
    expect(compRes.statusCode).toBe(201);
    const compId = compRes.json().component.id;

    const created = await appA.inject({
      method: "POST",
      url: "/api/statuspage/incidents",
      payload: { title: "DB outage", impact: "critical", affectedComponentIds: [compId] },
      headers: ADMIN,
    });
    expect(created.statusCode).toBe(201);
    const incId = created.json().incident.id;
    await appA.close();

    // "Restarted" service: a different app instance over a different pool.
    const appB = await buildApp({ db: dbB });
    const detail = await appB.inject({ method: "GET", url: `/api/statuspage/incidents/${incId}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().incident.title).toBe("DB outage");
    expect(detail.json().updates.length).toBe(1);

    // The component flip persisted too.
    const summary = (
      await appB.inject({ method: "GET", url: "/api/statuspage/public/summary" })
    ).json();
    expect(summary.activeIncidents.some((i: any) => i.id === incId)).toBe(true);
    expect(summary.components.find((c: any) => c.id === compId)?.status).toBe("major_outage");

    // Resolve on the new replica; component restores durably.
    const resolved = await appB.inject({
      method: "PATCH",
      url: `/api/statuspage/incidents/${incId}`,
      payload: { lifecycle: "resolved", message: "fixed" },
      headers: ADMIN,
    });
    expect(resolved.statusCode).toBe(200);
    expect((await repoA.getComponent(compId))?.status).toBe("operational");
    expect((await repoA.getIncident(incId))?.lifecycle).toBe("resolved");
    await appB.close();
  });
});
