/**
 * CC-01/D01 — platform provider registry lifecycle against real Postgres.
 *
 * Pins the acceptance rules: built-ins backfill from the code registry as
 * PUBLISHED with their historical connector ids; a new instance of an
 * INSTALLED adapter can be configured/tested/published with no redeploy;
 * an uninstalled adapter family is a 422 (a name never installs a vendor);
 * unsupported capabilities cannot pass the test; a non-https origin fails
 * validation; optimistic versioning rejects stale writes; publish snapshots
 * an immutable version and reports {affectedConnections, scopeDelta};
 * unauthorized operators fail server-side (403), not in the UI.
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without a DB.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, inArray } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  closeDb,
  createDb,
  integrationProviders,
  integrationProviderTestReceipts,
  integrationProviderVersions,
} from "@aivo/db";
import { buildApp } from "../src/server.js";
import { InMemorySyncQueue } from "../src/queue/retry.js";

import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
// Redesign addendum C3 (WS1): create and publish need a fresh step-up
// grant; the typed refusals are covered in ws1-provider-registry-receipts.
import { startStepUpStub, stepUpGrant } from "../src/__tests__/helpers/step-up-stub.js";
const URL = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL ? describe : describe.skip;

const RUN = randomUUID().slice(0, 8);

describeIf("platform provider registry (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let app: FastifyInstance;
  let platformToken: string;
  let districtToken: string;
  const createdIds: string[] = [];

  let stub: FastifyInstance;

  beforeAll(async () => {
    stub = await startStepUpStub();
    db = createDb(URL);
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
    platformToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN" });
    districtToken = await signJWT({ sub: randomUUID(), role: "DISTRICT_ADMIN", tenantId: randomUUID() });
  });

  afterAll(async () => {
    await app.close();
    if (createdIds.length > 0) {
      await db.delete(integrationProviderTestReceipts).where(inArray(integrationProviderTestReceipts.providerId, createdIds));
      await db.delete(integrationProviderVersions).where(inArray(integrationProviderVersions.providerId, createdIds));
      await db.delete(integrationProviders).where(inArray(integrationProviders.id, createdIds));
    }
    await closeDb(db);
    await stub.close();
  });

  it("unauthorized operator mutations fail SERVER-side", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/platform/providers",
      headers: { authorization: `Bearer ${districtToken}` },
      payload: { canonicalId: `nope-${RUN}`, displayName: "Nope", adapterFamily: "canvas_lms" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("built-ins backfill from the code registry as PUBLISHED with identity untouched", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/platform/providers",
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(res.statusCode).toBe(200);
    const { providers } = res.json();
    for (const id of ["google_classroom", "canvas_lms", "schoology"]) {
      const row = providers.find((p: any) => p.canonicalId === id);
      expect(row, id).toBeTruthy();
      expect(row.builtin).toBe(true);
      expect(row.lifecycle).toBe("PUBLISHED");
      expect(row.capabilities.length).toBeGreaterThan(0);
    }
  });

  it("an uninstalled adapter family is a 422 — a name never installs a vendor", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/platform/providers",
      headers: { authorization: `Bearer ${platformToken}` },
      payload: { canonicalId: `moodle-${RUN}`, displayName: "Moodle", adapterFamily: "moodle" },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("adapter_not_installed");
  });

  it("full lifecycle: configure → failing test → correct (versioned) → validated → publish (immutable snapshot + impact) → pause/resume/retire", async () => {
    // Create a second Canvas instance — no frontend redeploy involved.
    const created = await app.inject({
      method: "POST",
      url: "/api/platform/providers",
      headers: { authorization: `Bearer ${platformToken}`, "x-step-up-token": await stepUpGrant() },
      payload: {
        canonicalId: `canvas-east-${RUN}`,
        displayName: "Canvas (East District)",
        adapterFamily: "canvas_lms",
        capabilities: ["COURSE_DISCOVERY", "GRADE_WRITEBACK"], // writeback NOT implemented
        approvedOrigins: ["http://canvas.example.com"], // not https
        secretRefs: ["canvas-east/api-token"],
      },
    });
    expect(created.statusCode).toBe(201);
    const provider = created.json().provider;
    createdIds.push(provider.id);
    expect(provider.lifecycle).toBe("NEEDS_CONFIGURATION");

    // Test fails: unsupported capability + non-https origin. The receipt is
    // durable and redacted (names/shapes only).
    const failed = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provider.id}/test`,
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(failed.statusCode).toBe(200);
    expect(failed.json().receipt.outcome).toBe("failed");
    expect(failed.json().lifecycle).toBe("TEST_FAILED");
    const failedChecks = failed.json().receipt.checks;
    expect(failedChecks.find((c: any) => c.key === "capabilities_subset").ok).toBe(false);
    expect(failedChecks.find((c: any) => c.key === "origins_valid").ok).toBe(false);
    expect(JSON.stringify(failedChecks)).not.toContain("api-token-value");

    // A stale version is rejected — optimistic concurrency is server-side.
    const stale = await app.inject({
      method: "PATCH",
      url: `/api/platform/providers/${provider.id}`,
      headers: { authorization: `Bearer ${platformToken}` },
      payload: { version: provider.version - 1, capabilities: ["COURSE_DISCOVERY"] },
    });
    expect(stale.statusCode).toBe(409);

    const corrected = await app.inject({
      method: "PATCH",
      url: `/api/platform/providers/${provider.id}`,
      headers: { authorization: `Bearer ${platformToken}` },
      payload: {
        version: provider.version,
        capabilities: ["COURSE_DISCOVERY", "CLASSWORK_READ"],
        approvedOrigins: ["https://canvas-east.example.com"],
        requiredScopes: ["url:https://canvas-east.example.com"],
      },
    });
    expect(corrected.statusCode).toBe(200);

    const passed = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provider.id}/test`,
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(passed.json().receipt.outcome).toBe("passed");
    expect(passed.json().lifecycle).toBe("VALIDATED");

    const published = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provider.id}/publish`,
      headers: { authorization: `Bearer ${platformToken}`, "x-step-up-token": await stepUpGrant() },
    });
    expect(published.statusCode).toBe(200);
    const pub = published.json();
    expect(pub.provider.lifecycle).toBe("PUBLISHED");
    // Fresh canonical id → no existing connections are affected.
    expect(pub.affectedConnections).toBe(0);
    expect(pub.scopeDelta.added).toContain("url:https://canvas-east.example.com");

    // The published snapshot is an immutable row.
    const versions = await db
      .select()
      .from(integrationProviderVersions)
      .where(eq(integrationProviderVersions.providerId, provider.id));
    expect(versions.length).toBe(1);
    expect((versions[0].snapshot as any).canonicalId).toBe(`canvas-east-${RUN}`);

    const paused = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provider.id}/pause`,
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(paused.json().provider.lifecycle).toBe("PAUSED");
    const resumed = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provider.id}/resume`,
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(resumed.json().provider.lifecycle).toBe("PUBLISHED");
    const retired = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provider.id}/retire`,
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(retired.json().provider.lifecycle).toBe("RETIRED");

    // Retired is terminal for edits.
    const late = await app.inject({
      method: "PATCH",
      url: `/api/platform/providers/${provider.id}`,
      headers: { authorization: `Bearer ${platformToken}` },
      payload: { version: 99, displayName: "Zombie" },
    });
    expect(late.statusCode).toBe(409);
  });
});
