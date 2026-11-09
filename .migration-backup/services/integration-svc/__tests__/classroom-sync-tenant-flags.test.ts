/**
 * Tenant-scoped Classroom Sync pilot enablement on real Postgres:
 * kill switch > district override (district_settings.feature_overrides) >
 * env default, enforced by the classroom-sync route gate.
 *
 * Ordinary runs without a database skip; under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 a missing DATABASE_URL fails the suite.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { killSwitchEnvVar } from "@aivo/feature-flags";
import { districtSettings, provisionTestDatabase, tenants, users } from "@aivo/db";
import { buildApp } from "../src/server.js";
import { InMemorySyncQueue } from "../src/queue/retry.js";
import { createTenantFeatureGate } from "../src/lib/tenant-feature-gate.js";
import { dbSuiteSkip } from "../src/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = Math.random().toString(36).slice(2, 10);

describe.skipIf(SKIP)("classroom-sync tenant-scoped flags (real Postgres)", () => {
  let db: any;
  let teardown: (() => Promise<void>) | undefined;
  let app: FastifyInstance;
  const headers: Record<string, { authorization: string }> = {};
  const tenantIds: Record<string, string> = {};

  async function district(tag: string, overrides: Record<string, unknown> | null) {
    const [t] = await db.insert(tenants).values({ name: `Flags ${tag} ${RUN}`, type: "B2B_DISTRICT" }).returning();
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, role: "DISTRICT_ADMIN", name: `admin ${tag}`, email: `flags-${tag}-${RUN}@test.local` })
      .returning();
    if (overrides) await db.insert(districtSettings).values({ tenantId: t.id, featureOverrides: overrides });
    tenantIds[tag] = t.id;
    headers[tag] = { authorization: `Bearer ${await signJWT({ sub: u.id, role: "DISTRICT_ADMIN", tenantId: t.id })}` };
  }

  // A gate pass reaches the handler, which answers 404 for an unknown connection.
  const probe = (h?: { authorization: string }) =>
    app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${randomUUID()}/capabilities`,
      ...(h ? { headers: h } : {}),
    });

  beforeAll(async () => {
    ({ db, teardown } = await provisionTestDatabase());
    await district("pilot", { classroomSync: true, classroomSyncFocus: true, notAFlag: true });
    await district("default", null);
    await district("optout", { classroomSync: false });
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await teardown?.();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("env OFF: only the pilot district passes the gate; anonymous and default districts get feature_disabled", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "false");
    expect((await probe(headers.pilot)).statusCode).toBe(404);
    const off = await probe(headers.default);
    expect(off.statusCode).toBe(409);
    expect(off.json()).toMatchObject({ error: "feature_disabled", feature: "classroomSync" });
    expect((await probe()).statusCode).toBe(409);
    expect((await probe({ authorization: "Bearer not-a-jwt" })).statusCode).toBe(409);
  });

  it("env ON: a district that opted out stays off; the default follows the env", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "true");
    expect((await probe(headers.optout)).statusCode).toBe(409);
    expect((await probe(headers.default)).statusCode).toBe(404);
  });

  it("the kill switch beats a district ON override", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "false");
    vi.stubEnv(killSwitchEnvVar("classroomSync"), "true");
    expect((await probe(headers.pilot)).statusCode).toBe(409);
  });

  it("reports the override source used by the readiness rollout row", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC_FOCUS", "false");
    const gate = createTenantFeatureGate(db);
    expect(await gate.enabledFor(tenantIds.pilot, "classroomSyncFocus")).toBe(true);
    expect(await gate.overrideFor(tenantIds.pilot, "classroomSyncFocus")).toBe(true);
    expect(await gate.enabledFor(tenantIds.default, "classroomSyncFocus")).toBe(false);
    expect(await gate.overrideFor(tenantIds.default, "classroomSyncFocus")).toBeNull();
    expect(await gate.enabledFor(null, "classroomSyncFocus")).toBe(false);
  });
});
