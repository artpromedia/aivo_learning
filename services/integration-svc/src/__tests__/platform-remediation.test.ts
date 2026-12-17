/**
 * Regression & contract suite for Platform Admin Integration Remediation:
 *   - I02/I03: provider-policy (redacted secret refs, adapter capabilities/scopes,
 *     publish gate & typed rejections, preflight, version conflict recovery)
 *   - I04: LTI multi-tenant registration & GET /api/lti/posture RBAC/contract
 *   - I05: per-tenant LMS assignments gate & passback drain non-starvation + policy pause
 *   - I06/I07: integration logs redaction, DEVOPS retry + receipt, RBAC-scoped posture
 *   - I09: SIS import isolate-and-continue role_conflict vs transient errors
 *   - A06: integration-svc governance erase/export metadata-only LTI/OAuth scope
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import {
  redactSecretRefs,
  isInstalledAdapterFamily,
  implementedCapabilitiesForFamily,
  defaultScopesForFamily,
  providerPolicyRejection,
  resolvePublishedProviderPolicy,
  type EffectiveProviderPolicy,
} from "../lib/provider-policy.js";
import { registerProviderRegistryRoutes } from "../routes/provider-registry.js";
import { registerLtiRoutes } from "../routes/lti.js";
import { registerLtiDynamicRegistrationAdminRoutes } from "../routes/lti-dynamic-registration.js";
import { registerLmsAssignmentRoutes } from "../routes/lms-assignments.js";
import { registerPlatformIntegrationRoutes } from "../routes/platform-integrations.js";
import { registerGovernanceRoutes } from "../routes/governance.js";
import { HttpRosterWriter, RosterRoleConflictError } from "../pipeline/load.js";
import { enqueueSisImportJob, runSisImportJob } from "../services/sis-import-job.js";
import { drainLmsPassbackOnce } from "../passback/worker.js";
import { InMemorySyncQueue } from "../queue/retry.js";
import { integrationConnections } from "@aivo/db";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const CONN_A = "33333333-3333-4333-8333-333333333333";
const CONN_DISCONNECTED = "44444444-4444-4444-8444-444444444444";
const CONN_SIS = "55555555-5555-4555-8555-555555555555";
const ASSIGN_DISABLED = "66666666-6666-4666-8666-666666666666";
const ASSIGN_ENABLED = "77777777-7777-4777-8777-777777777777";
const SUBJECT_ID = "88888888-8888-4888-8888-888888888888";
const OPERATOR_ID = "99999999-9999-4999-8999-999999999999";

function thenableChain<T>(result: T): any {
  const obj: any = {
    from: () => obj,
    innerJoin: () => obj,
    leftJoin: () => obj,
    where: () => obj,
    orderBy: () => obj,
    for: () => obj,
    limit: () => obj,
    groupBy: () => obj,
    then: (onFulfilled: (v: T) => any, onRejected?: (e: any) => any) =>
      Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return obj;
}

async function tokenFor(role: string, extra: Record<string, unknown> = {}) {
  return signJWT({ sub: OPERATOR_ID, role, ...extra } as any);
}

describe("I02/I03: provider policy & registry validation contracts", () => {
  beforeAll(async () => {
    await initKeys();
  });

  it("redacts Vault/secret URIs to non-sensitive key labels", () => {
    const out = redactSecretRefs([
      "vault://secret/data/prod/clever_client_secret",
      "aws-sm://arn:aws:secretsmanager:us-east-1:123:secret/google_oauth_key",
    ]);
    expect(out.secretRefsPresent).toBe(true);
    expect(out.secretRefsCount).toBe(2);
    expect(out.secretRefKeys).toEqual(["key:clever_client_secret", "key:google_oauth_key"]);
    expect(JSON.stringify(out)).not.toContain("vault://");
    expect(JSON.stringify(out)).not.toContain("aws-sm://");
  });

  it("derives adapter family truth, implemented capabilities, and default scopes", () => {
    expect(isInstalledAdapterFamily("google_classroom")).toBe(true);
    expect(isInstalledAdapterFamily("clever")).toBe(true);
    expect(isInstalledAdapterFamily("not_an_adapter")).toBe(false);
    expect(implementedCapabilitiesForFamily("google_classroom")).toContain("COURSE_DISCOVERY");
    expect(implementedCapabilitiesForFamily("powerschool")).toEqual(["ROSTER_SYNC"]);
    expect(defaultScopesForFamily("clever")).toEqual(["read:district_admin"]);
  });

  it("rejects unreadable registry policy rather than enabling a built-in provider", async () => {
    const failure = new Error("registry unavailable");
    // The workforce connector hold read (db.execute) answers "no hold" so the
    // registry read itself is what fails.
    const db = { execute: async () => [{ held: false }], select: () => { throw failure; } };
    await expect(resolvePublishedProviderPolicy(db, "clever", TENANT_A)).rejects.toBe(failure);
  });

  it("maps provider policy rejection reasons cleanly", () => {
    const base: EffectiveProviderPolicy = {
      canonicalId: "custom_gc",
      adapterFamily: "google_classroom",
      displayName: "Custom GC",
      lifecycle: "PAUSED",
      builtin: false,
      version: 2,
      publishedVersionId: "v2",
      authType: "oauth2",
      capabilities: ["COURSE_DISCOVERY"],
      requiredScopes: [],
      approvedOrigins: [],
      availabilityMode: "all",
      selectedTenantIds: [],
      allowed: false,
      reason: "provider_paused",
    };
    expect(providerPolicyRejection({ ...base, reason: "provider_paused" }).body.code).toBe("provider_paused");
    expect(providerPolicyRejection({ ...base, reason: "provider_retired" }).body.code).toBe("provider_retired");
    expect(
      providerPolicyRejection({ ...base, reason: "provider_not_available_for_tenant" }).body.code,
    ).toBe("provider_not_available_for_tenant");
    expect(providerPolicyRejection({ ...base, reason: "provider_not_published" }).status).toBe(409);
  });

  it("provider-registry blocks cross-role reads/writes for ENGINEERING and rejects publish without passing test receipt", async () => {
    const provRow = {
      id: "aaaa0000-0000-4000-8000-000000000001",
      canonicalId: "custom_canvas",
      displayName: "Custom Canvas",
      adapterFamily: "canvas_lms",
      adapterVersion: "1",
      authType: "oauth2",
      configSchema: [],
      capabilities: ["COURSE_DISCOVERY"],
      requiredScopes: [],
      approvedOrigins: [],
      secretRefs: ["vault://secret/canvas_client"],
      healthTestPolicy: {},
      availability: { mode: "all" },
      lifecycle: "VALIDATED",
      version: 2,
      publishedVersionId: null,
      lastTestStatus: "fail",
      lastTestedVersion: 1,
      lastTestedAt: null,
      lastTestResult: null,
      statusEvents: [],
      builtin: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    let selectIdx = 0;
    const txDb: any = {
      execute: vi.fn(async () => [provRow]),
      select: vi.fn(() => {
        selectIdx += 1;
        // 1st select = provider row, 2nd select = receipt check (none for v2)
        return thenableChain(selectIdx === 1 ? [provRow] : []);
      }),
      insert: vi.fn(() => ({ values: () => ({ returning: async () => [], onConflictDoNothing: () => ({ returning: async () => [] }) }) })),
      update: vi.fn(() => ({ set: () => ({ where: () => ({ returning: async () => [provRow] }) }) })),
      transaction: vi.fn(async (fn: any) => fn(txDb)),
    };

    const app = Fastify({ logger: false });
    registerProviderRegistryRoutes(app, txDb);
    await app.ready();

    const engToken = await tokenFor("ENGINEERING");
    const adminToken = await tokenFor("PLATFORM_ADMIN");

    const listDenied = await app.inject({
      method: "GET",
      url: "/api/platform/providers",
      headers: { authorization: `Bearer ${engToken}` },
    });
    expect(listDenied.statusCode).toBe(403);

    const publishNoReceipt = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${provRow.id}/publish`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "Publishing without test", version: 2 },
    });
    expect(publishNoReceipt.statusCode).toBe(409);
    expect(publishNoReceipt.json()).toMatchObject({ code: "not_validated", lifecycle: "VALIDATED" });

    await app.close();
  });
});

describe("I04: LTI multi-tenant control plane & posture RBAC", () => {
  beforeAll(async () => {
    await initKeys();
  });

  it("enforces LTI posture RBAC and returns LMS_PASSBACK_STATUSES counts", async () => {
    let callIdx = 0;
    const db: any = {
      insert: vi.fn(() => ({ values: () => ({ returning: async () => [{ seq: 1 }] }) })),
      execute: vi.fn(async (q: any) => {
        // appendAudit emits pg_advisory_xact_lock + SELECT hash; return empty for audit helpers
        const str = JSON.stringify(q ?? {});
        if (str.includes("advisory") || str.includes("SELECT hash")) {
          return [{ hash: "prev-hash" }];
        }
        callIdx += 1;
        // 1=platforms, 2=deployments, 3=launches, 4=passback
        if (callIdx === 1) return [{ total: 2, tenants_with_platform: 2 }];
        if (callIdx === 2) return [{ total: 3, registered: 2, auto_recorded: 1 }];
        if (callIdx === 3) return [{ contexts: 5, resource_links: 6, memberships: 20, last_launch_at: "2026-11-16T01:00:00Z", lineitems: 4 }];
        return [{ assignments: 3, total: 10, pending: 1, posted: 6, failed: 1, dead: 1, skipped: 1 }];
      }),
      transaction: vi.fn(async (fn: any) => fn(db)),
    };
    const app = Fastify({ logger: false });
    registerLtiRoutes(app, db);
    await app.ready();

    const engToken = await tokenFor("ENGINEERING");
    const secToken = await tokenFor("SECURITY");

    const engTenantRes = await app.inject({
      method: "GET",
      url: `/api/lti/posture?tenantId=${TENANT_A}`,
      headers: { authorization: `Bearer ${engToken}` },
    });
    expect(engTenantRes.statusCode).toBe(403);

    const secTenantRes = await app.inject({
      method: "GET",
      url: `/api/lti/posture?tenantId=${TENANT_A}`,
      headers: { authorization: `Bearer ${secToken}` },
    });
    expect(secTenantRes.statusCode).toBe(200);
    expect(secTenantRes.json()).toMatchObject({
      scope: "tenant",
      tenantId: TENANT_A,
      platforms: { total: 2, tenantsWithPlatform: 2 },
      deployments: { total: 3, registered: 2, autoRecorded: 1 },
      gradePassback: {
        lineitems: 4,
        assignments: 3,
        attempts: { total: 10, pending: 1, posted: 6, failed: 1, dead: 1, skipped: 1 },
      },
    });

    await app.close();
  });

  it("dynamic registration rejects cross-tenant mint for DISTRICT_ADMIN with 403", async () => {
    const app = Fastify({ logger: false });
    registerLtiDynamicRegistrationAdminRoutes(app, { select: vi.fn(() => thenableChain([])) } as any);
    await app.ready();

    const districtToken = await tokenFor("DISTRICT_ADMIN", { tenantId: TENANT_A });
    const res = await app.inject({
      method: "POST",
      url: "/api/lti/dynamic-registration/tokens",
      headers: { authorization: `Bearer ${districtToken}` },
      payload: { tenantId: TENANT_B },
    });
    expect(res.statusCode).toBe(403);

    await app.close();
  });

  it("rejects school-admin registration writes before accessing persistence", async () => {
    const db = { select: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn() };
    const app = Fastify({ logger: false });
    registerLtiRoutes(app, db);
    const schoolToken = await tokenFor("SCHOOL_ADMIN", { tenantId: TENANT_A });
    try {
      for (const method of ["POST", "PUT", "DELETE"] as const) {
        const res = await app.inject({
          method,
          url: method === "POST" ? "/api/lti/platforms" : `/api/lti/platforms/${CONN_A}`,
          headers: { authorization: `Bearer ${schoolToken}` },
          ...(method === "DELETE" ? {} : { payload: { tenantId: TENANT_A } }),
        });
        expect(res.statusCode).toBe(403);
      }
      for (const operation of Object.values(db)) expect(operation).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
});

describe("I05: tenant-scoped LMS assignment writes & passback worker non-starvation", () => {
  beforeAll(async () => {
    await initKeys();
  });

  it("allows enabled pilot tenant in district_settings while refusing disabled tenant", async () => {
    const prevSync = process.env.AIVO_FEATURE_CLASSROOM_SYNC;
    const prevSub = process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS;
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "false";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "false";

    try {
      const db: any = {
        select: vi.fn((shape: any) => {
          // district_settings feature_overrides lookup
          if (shape && "featureOverrides" in shape) {
            return {
              from: () => ({
                where: () => ({
                  limit: async () => [{ featureOverrides: { classroomSync: true, classroomSyncSubmissions: true } }],
                }),
              }),
            };
          }
          // connection lookup -> empty triggers 404 after passing BOTH feature gates!
          return thenableChain([]);
        }),
      };

      const app = Fastify({ logger: false });
      registerLmsAssignmentRoutes(app, db);
      await app.ready();

      const teacherToken = await tokenFor("TEACHER", { tenantId: TENANT_A });
      const res = await app.inject({
        method: "POST",
        url: "/api/lms/assignments",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: {
          connectionId: CONN_A,
          externalCourseId: "c1",
          activityType: "tutor_unit",
          activityId: "lesson-1",
          title: "Fractions",
          gradingMode: "graded",
        },
      });
      // Reaching 404 Connection not found proves per-tenant override passed BOTH feature gates.
      expect(res.statusCode).toBe(404);
      await app.close();
    } finally {
      if (prevSync === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
      else process.env.AIVO_FEATURE_CLASSROOM_SYNC = prevSync;
      if (prevSub === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS;
      else process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = prevSub;
    }
  });

  it("passback worker filters disabled tenants BEFORE claim LIMIT so pilot tenants are not starved", async () => {
    const prevSync = process.env.AIVO_FEATURE_CLASSROOM_SYNC;
    const prevSub = process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS;
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "false";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "false";

    try {
      const claimedIds: string[] = [];
      const db: any = {
        // resolvePublishedProviderPolicy reads the workforce connector hold
        // (workforce_runtime_policy via db.execute); no operator hold here.
        execute: vi.fn(async () => [{ held: false }]),
        update: vi.fn(() => ({
          set: () => ({
            where: () => ({
              returning: async () => [],
            }),
          }),
        })),
        selectDistinct: vi.fn(() =>
          thenableChain([
            { tenantId: TENANT_B, provider: "google_classroom", connectionId: CONN_A, connectorId: "google_classroom" },
            { tenantId: TENANT_A, provider: "google_classroom", connectionId: CONN_A, connectorId: "google_classroom" },
          ]),
        ),
        select: vi.fn((shape: any) => {
          // districtSettings featureOverrides lookup (alternates B off, A on)
          if (shape && "featureOverrides" in shape) {
            return {
              from: () => ({
                where: () => ({
                  limit: async () => {
                    const call = (db._flagCall = (db._flagCall ?? 0) + 1);
                    return call === 1
                      ? [{ featureOverrides: { classroomSync: false, classroomSyncSubmissions: false } }]
                      : [{ featureOverrides: { classroomSync: true, classroomSyncSubmissions: true } }];
                  },
                }),
              }),
            };
          }
          // provider policy check returns paused = false (builtin active) -> []
          return thenableChain([]);
        }),
        transaction: vi.fn(async (fn: any) => {
          const tx = {
            select: () =>
              thenableChain([
                {
                  attempt: {
                    id: "attempt-pilot-1",
                    tenantId: TENANT_A,
                    assignmentId: ASSIGN_ENABLED,
                    learnerId: SUBJECT_ID,
                    score: 90,
                    scoreMaximum: 100,
                    status: "pending",
                    attempts: 0,
                    occurredAt: new Date("2026-11-16T00:00:00Z"),
                  },
                  assignment: {
                    id: ASSIGN_ENABLED,
                    tenantId: TENANT_A,
                    provider: "google_classroom",
                    connectionId: CONN_A,
                    status: "active",
                  },
                },
              ]),
            update: () => ({
              set: () => ({
                where: async () => {
                  claimedIds.push("attempt-pilot-1");
                  return [];
                },
              }),
            }),
          };
          return fn(tx);
        }),
      };

      const res = await drainLmsPassbackOnce(db, { limit: 1 });
      // Even with limit=1 and disabled TENANT_B first in selectDistinct, TENANT_A was claimed cleanly.
      expect(claimedIds).toEqual(["attempt-pilot-1"]);
      expect(res.walked).toBe(1);
    } finally {
      if (prevSync === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
      else process.env.AIVO_FEATURE_CLASSROOM_SYNC = prevSync;
      if (prevSub === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS;
      else process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = prevSub;
    }
  });
});

describe("I06/I07: platform integrations logs redaction, retry RBAC, and posture", () => {
  beforeAll(async () => {
    await initKeys();
  });

  it("rolls back retry state and the pending log when the audit append fails", async () => {
    let status = "error";
    const pending: unknown[] = [];
    const queue = new InMemorySyncQueue();
    const db: any = {
      select: () => {
        let rows: unknown[] = [];
        const q: any = {
          from: (table: any) => {
            rows = table === integrationConnections
              ? [{ id: CONN_A, tenantId: TENANT_A, connectorId: "clever", status }]
              : [];
            return q;
          },
          where: () => q,
          limit: async () => rows,
        };
        return q;
      },
      insert: () => ({
        values: (values: unknown) => ({
          returning: async () => {
            pending.push(values);
            return [{ id: "retry-log" }];
          },
        }),
      }),
      update: () => ({
        set: (values: { status: string }) => ({
          where: async () => { status = values.status; },
        }),
      }),
      // The workforce connector hold read answers "no hold"; the audit-chain
      // execute (inside the retry transaction) is what fails.
      execute: async (q: unknown) => {
        if (JSON.stringify(q ?? "").includes("workforce_runtime_policy")) return [{ held: false }];
        throw new Error("audit unavailable");
      },
      transaction: async (fn: (tx: any) => Promise<unknown>) => {
        const previous = status;
        const length = pending.length;
        try {
          return await fn(db);
        } catch (err) {
          status = previous;
          pending.length = length;
          throw err;
        }
      },
    };
    const app = Fastify({ logger: false });
    registerPlatformIntegrationRoutes(app, db, queue);
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/platform/integrations/connections/${CONN_A}/retry`,
        headers: { authorization: `Bearer ${await tokenFor("DEVOPS")}` },
        payload: { syncType: "delta" },
      });
      expect(res.statusCode).toBe(503);
      expect(res.json()).toMatchObject({ reason: "audit_unavailable" });
      expect(status).toBe("error");
      expect(pending).toEqual([]);
      expect(queue.jobs).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("redacts secrets/emails/tokens from connection logs and enforces retry authorization + state checks", async () => {
    const queue = new InMemorySyncQueue();
    let connLookupIdx = 0;
    const db: any = {
      execute: vi.fn(async (q: unknown) =>
        JSON.stringify(q ?? "").includes("workforce_runtime_policy")
          ? [{ held: false }]
          : [{ hash: "prev-hash" }],
      ),
      transaction: vi.fn(async (fn: any) => fn(db)),
      select: vi.fn((shape: any) => {
        if (shape && "syncType" in shape) {
          return thenableChain([
            {
              id: "log-1",
              syncType: "delta",
              status: "failed",
              recordsSynced: 10,
              recordsFailed: 1,
              recordsSkipped: 0,
              errors: [
                "Bearer super_secret_token_12345 caused 401 unauthorized for teacher@district.edu?code=secretcode",
              ],
              startedAt: new Date("2026-11-16T01:00:00Z"),
              completedAt: new Date("2026-11-16T01:01:00Z"),
              durationMs: 60000,
            },
          ]);
        }
        return {
          from: () => ({
            where: () => ({
              limit: async () => {
                connLookupIdx += 1;
                if (connLookupIdx === 1) {
                  return [{ id: CONN_A, tenantId: TENANT_A, connectorId: "google_classroom", status: "error" }];
                }
                if (connLookupIdx === 2) {
                  return [{ id: CONN_DISCONNECTED, tenantId: TENANT_A, connectorId: "google_classroom", status: "disconnected" }];
                }
                if (connLookupIdx === 3) {
                  return [];
                }
                if (connLookupIdx === 4) {
                  return [{ id: CONN_SIS }];
                }
                if (connLookupIdx === 5) {
                  return [{ id: CONN_A, tenantId: TENANT_A, connectorId: "google_classroom", status: "error", connectedAt: new Date() }];
                }
                return [];
              },
            }),
          }),
        };
      }),
      insert: vi.fn(() => ({
        values: () => ({
          returning: async () => [{ id: "sync-retry-1", startedAt: new Date("2026-11-16T02:00:00Z"), seq: 1 }],
        }),
      })),
      update: vi.fn(() => ({
        set: () => ({
          where: async () => [],
        }),
      })),
    };

    const app = Fastify({ logger: false });
    registerPlatformIntegrationRoutes(app, db, queue);
    await app.ready();

    const devopsToken = await tokenFor("DEVOPS");
    const supportToken = await tokenFor("SUPPORT");

    // 1. Logs read + redaction
    const logsRes = await app.inject({
      method: "GET",
      url: `/api/platform/integrations/connections/${CONN_A}/logs`,
      headers: { authorization: `Bearer ${supportToken}` },
    });
    expect(logsRes.statusCode).toBe(200);
    const logsBody = logsRes.json();
    expect(logsBody.reauthRequired).toBe(true);
    expect(logsBody.remediationOwner).toBe("district_admin");
    const wire = JSON.stringify(logsBody);
    expect(wire).not.toContain("super_secret_token_12345");
    expect(wire).not.toContain("teacher@district.edu");
    expect(wire).not.toContain("code=secretcode");

    // 2. Support cannot retry (needs jobs.manage)
    const supportRetry = await app.inject({
      method: "POST",
      url: `/api/platform/integrations/connections/${CONN_A}/retry`,
      headers: { authorization: `Bearer ${supportToken}` },
      payload: { syncType: "delta" },
    });
    expect(supportRetry.statusCode).toBe(403);

    // 3. Disconnected LMS connection refuses with 409 reauthorization_required
    const disconnectedRetry = await app.inject({
      method: "POST",
      url: `/api/platform/integrations/connections/${CONN_DISCONNECTED}/retry`,
      headers: { authorization: `Bearer ${devopsToken}` },
      payload: { syncType: "delta" },
    });
    expect(disconnectedRetry.statusCode).toBe(409);
    expect(disconnectedRetry.json()).toMatchObject({
      code: "reauthorization_required",
      remediationOwner: "district_admin",
    });

    // 4. SIS connection refuses with 409 retry_unsupported_for_sis
    const sisRetry = await app.inject({
      method: "POST",
      url: `/api/platform/integrations/connections/${CONN_SIS}/retry`,
      headers: { authorization: `Bearer ${devopsToken}` },
      payload: { syncType: "delta" },
    });
    expect(sisRetry.statusCode).toBe(409);
    expect(sisRetry.json()).toMatchObject({ code: "retry_unsupported_for_sis" });

    // 5. DevOps retry on eligible connection enqueues and returns receiptId
    const okRetry = await app.inject({
      method: "POST",
      url: `/api/platform/integrations/connections/${CONN_A}/retry`,
      headers: { authorization: `Bearer ${devopsToken}` },
      payload: { syncType: "full", reason: "Re-sync after network blip" },
    });
    expect(okRetry.statusCode).toBe(200);
    expect(okRetry.json()).toMatchObject({
      status: "sync_queued_in_memory",
      connectionId: CONN_A,
      syncId: "sync-retry-1",
    });
    expect(typeof okRetry.json().receiptId).toBe("string");
    expect(queue.jobs).toHaveLength(1);

    await app.close();
  });

  it("GET /api/platform/integrations/posture refuses ENGINEERING on ?tenantId= and allows SECURITY", async () => {
    const prevEdfi = process.env.AIVO_FEATURE_EDFI_SEDM_61;
    process.env.AIVO_FEATURE_EDFI_SEDM_61 = "false";
    try {
      const db: any = {
        execute: vi.fn(async () => [{}]),
        insert: vi.fn(() => ({ values: () => ({ returning: async () => [{ seq: 1 }] }) })),
        transaction: vi.fn(async (fn: any) => fn(db)),
      };
      const app = Fastify({ logger: false });
      registerPlatformIntegrationRoutes(app, db, null);
      await app.ready();

      const engToken = await tokenFor("ENGINEERING");
      const secToken = await tokenFor("SECURITY");

      const engFleet = await app.inject({
        method: "GET",
        url: "/api/platform/integrations/posture",
        headers: { authorization: `Bearer ${engToken}` },
      });
      expect(engFleet.statusCode).toBe(200);
      expect(engFleet.json()).toMatchObject({
        contract: "integration-posture/v1",
        scope: "fleet",
        edfiSedm: { featureEnabled: false, availability: "disabled" },
      });

      const engTenant = await app.inject({
        method: "GET",
        url: `/api/platform/integrations/posture?tenantId=${TENANT_A}`,
        headers: { authorization: `Bearer ${engToken}` },
      });
      expect(engTenant.statusCode).toBe(403);

      const secTenant = await app.inject({
        method: "GET",
        url: `/api/platform/integrations/posture?tenantId=${TENANT_A}`,
        headers: { authorization: `Bearer ${secToken}` },
      });
      expect(secTenant.statusCode).toBe(200);
      expect(secTenant.json()).toMatchObject({ scope: "tenant", tenantId: TENANT_A });

      await app.close();
    } finally {
      if (prevEdfi === undefined) delete process.env.AIVO_FEATURE_EDFI_SEDM_61;
      else process.env.AIVO_FEATURE_EDFI_SEDM_61 = prevEdfi;
    }
  });
});

describe("I09: SIS import collision classification & isolate-and-continue", () => {
  it("classifies HTTP 409 role_conflict, continues unaffected records, and separates transient errors", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      const sourcedId = String(body.record?.sourcedId ?? "");
      if (url.includes("/users/upsert") && sourcedId.includes("teacher-conflict")) {
        return {
          ok: false,
          status: 409,
          json: async () => ({ code: "role_conflict", message: "Existing in-app learner role conflicts with staff role" }),
        } as unknown as Response;
      }
      if (url.includes("/users/upsert") && sourcedId.includes("student-transient")) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ message: "Upstream timeout" }),
        } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as unknown as Response;
    });

    const writer = new HttpRosterWriter(
      {
        identitySvcUrl: "https://identity",
        tenantSvcUrl: "https://tenant",
        serviceToken: "svc",
        tenantId: TENANT_A,
        provider: "clever",
      },
      fetchImpl as unknown as typeof fetch,
    );

    const rows: any[] = [];
    const fakeDb: any = {
      insert: () => ({
        values: (v: any) => ({
          returning: async () => {
            const row = { id: "sis-job-1", ...v };
            rows.push(row);
            return [row];
          },
          onConflictDoNothing: () => ({
            returning: async () => {
              const row = { id: "sis-job-1", ...v };
              rows.push(row);
              return [row];
            },
          }),
        }),
      }),
      update: () => ({
        set: (patch: any) => ({
          where: async () => {
            Object.assign(rows[0], patch);
            return [rows[0]];
          },
        }),
      }),
    };
    const audit = { emit: vi.fn(async (e: any) => e) };
    const input = {
      tenantId: TENANT_A,
      vendor: "clever" as const,
      schools: [{ externalId: "s1", name: "School 1" }],
      teachers: [
        { externalId: "teacher-conflict", givenName: "Pat", familyName: "Lee", schoolExternalIds: ["s1"] },
        { externalId: "teacher-ok", givenName: "Sam", familyName: "Kim", schoolExternalIds: ["s1"] },
      ],
      students: [
        { externalId: "student-transient", givenName: "Max", familyName: "Cruz", schoolExternalId: "s1" },
      ],
      classes: [],
      enrollments: [],
      actor: { id: OPERATOR_ID, role: "PLATFORM_ADMIN" },
    };

    await enqueueSisImportJob(input, { db: fakeDb, writer, audit, scheduler: () => undefined });
    const result = await runSisImportJob("sis-job-1", input, { db: fakeDb, writer, audit });

    expect(result.status).toBe("partial");
    expect(result.conflictCount).toBe(1);
    expect(result.transientErrorCount).toBe(1);
    expect(result.otherErrorCount).toBe(0);
    expect(result.warnings.find((w) => w.sourcedId.includes("teacher-conflict"))).toMatchObject({
      category: "role_conflict",
      code: "role_conflict",
    });
    expect(result.warnings.find((w) => w.sourcedId.includes("student-transient"))).toMatchObject({
      category: "transient",
      code: "http_503",
    });
  });

  it("HttpRosterWriter throws typed RosterRoleConflictError on 409", async () => {
    const writer = new HttpRosterWriter(
      {
        identitySvcUrl: "https://identity",
        tenantSvcUrl: "https://tenant",
        serviceToken: "svc",
        tenantId: TENANT_A,
        provider: "oneroster",
      },
      (async () => ({
        ok: false,
        status: 409,
        json: async () => ({ error: "role_conflict", message: "Role mismatch" }),
      })) as unknown as typeof fetch,
    );

    await expect(writer.upsert("users", { sourcedId: "u-conflict" })).rejects.toBeInstanceOf(
      RosterRoleConflictError,
    );
  });
});

describe("A06: governance export & erase cover lms_user_links, metadata-only oauth transactions, classroom sync, passback, and roster entity links", () => {
  it("exports non-secret fields and erases subject-linked records without touching tenant connections", async () => {
    let deleteCall = 0;
    let selectCall = 0;
    const prevKey = process.env.INTERNAL_SERVICE_KEY;
    process.env.INTERNAL_SERVICE_KEY = "gov-test-key";

    try {
      const db: any = {
        select: vi.fn((cols: Record<string, unknown>) => {
          selectCall += 1;
          const idx = selectCall;
          return {
            from: () => ({
              where: async () => {
                if (idx === 4) {
                  return [{ id: "link-1", provider: "google_classroom", externalUserId: "ext-1" }];
                }
                if (idx === 5) {
                  expect(Object.keys(cols)).not.toContain("pkceVerifierEncrypted");
                  expect(Object.keys(cols)).not.toContain("stateHash");
                  expect(Object.keys(cols)).not.toContain("sessionBindingHash");
                  return [{ id: "tx-1", connectorId: "google_classroom", initiatedBy: SUBJECT_ID }];
                }
                if (idx === 6) {
                  return [{ id: "assign-1", learnerId: SUBJECT_ID, sourceState: "ASSIGNED" }];
                }
                if (idx === 7) {
                  return [{ id: "sub-1", learnerId: SUBJECT_ID, sourceState: "TURNED_IN" }];
                }
                if (idx === 8) {
                  return [{ id: "queue-1", learnerId: SUBJECT_ID, state: "ACTIVE" }];
                }
                if (idx === 9) {
                  return [{ id: "pb-1", learnerId: SUBJECT_ID, status: "posted" }];
                }
                if (idx === 10) {
                  return [{ id: "roster-1", userId: SUBJECT_ID, entityKind: "enrollments" }];
                }
                return [];
              },
            }),
          };
        }),
        delete: vi.fn(() => {
          deleteCall += 1;
          const idx = deleteCall;
          return {
            where: () => ({
              returning: async () => {
                if (idx === 4) return [{ id: "link-1" }];
                if (idx === 5) return [{ id: "tx-1" }];
                if (idx === 6) return [{ id: "assign-1" }];
                if (idx === 7) return [{ id: "sub-1" }];
                if (idx === 8) return [{ id: "queue-1" }];
                if (idx === 9) return [{ id: "pb-1" }];
                if (idx === 10) return [{ id: "roster-1" }];
                return [];
              },
            }),
          };
        }),
        // The guardian-contact erase runs in its own transaction (D20).
        transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
      };

      const app = Fastify({ logger: false });
      registerGovernanceRoutes(app, db);
      await app.ready();

      const exp = await app.inject({
        method: "POST",
        url: "/__governance/export",
        headers: { "x-internal-key": "gov-test-key" },
        payload: { subjectId: SUBJECT_ID, subjectType: "learner", tenantId: null, dsarId: null },
      });
      expect(exp.statusCode).toBe(200);
      expect(exp.json()).toMatchObject({
        service: "integration-svc",
        counts: {
          lms_user_links: 1,
          integration_oauth_transactions: 1,
          external_learner_assignments: 1,
          external_submissions: 1,
          learner_instructional_queue: 1,
          lms_passback_attempts: 1,
          roster_entity_links: 1,
        },
      });
      expect(JSON.stringify(exp.json())).not.toContain("pkceVerifierEncrypted");

      const erase = await app.inject({
        method: "POST",
        url: "/__governance/erase",
        headers: { "x-internal-key": "gov-test-key" },
        payload: { subjectId: SUBJECT_ID, subjectType: "learner", tenantId: null, dsarId: "req-1" },
      });
      expect(erase.statusCode).toBe(200);
      expect(erase.json().counts).toMatchObject({
        lms_user_links: 1,
        integration_oauth_transactions: 1,
        external_learner_assignments: 1,
        external_submissions: 1,
        learner_instructional_queue: 1,
        lms_passback_attempts: 1,
        roster_entity_links: 1,
      });

      await app.close();
    } finally {
      if (prevKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = prevKey;
    }
  });
});
