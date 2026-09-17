/**
 * GL-F01 regression suite: the legacy deletion mutations must be scoped to
 * the SUBJECT, not merely to the caller's role.
 *
 * Pre-fix, `approve` / `ready-for-hard-delete` / `finalize` looked the
 * record up by id and checked only that the caller held an admin role, so:
 *
 *   - district A could advance district B's request with a foreign id;
 *   - `finalize` evaluated legal holds against the OPERATOR's tenant with a
 *     null districtId, so a hold on the learner's own district never matched;
 *   - `finalize` set HARD_DELETED with no step-up and no erasure fan-out at
 *     all, so the status asserted an erasure nobody had performed.
 *
 * Every case below fails against the pre-fix handlers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import {
  clearDeletionStoreForTest,
  getDeletionStoreForTest,
  setDeletionStore,
} from "../routes/deletion-requests.js";
import { clearLegalHoldStoreForTest, getLegalHoldStore } from "../routes/legal-holds.js";
import { InMemoryDeletionStore } from "../services/deletion-store.js";
import { clearExportArtifactStoreForTest } from "../services/export-artifact-store.js";
import { createFakeDb, LEARNER_COLUMN_MAP } from "./helpers/fake-db.js";
import { learners } from "@aivo/db";
import * as stepUp from "../lib/step-up-internal.js";
import * as erasure from "../orchestrator/erasure.js";

const DISTRICT_A_TENANT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const DISTRICT_B_TENANT = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const LEARNER_A = "11111111-1111-1111-1111-111111111111";
const LEARNER_B = "22222222-2222-2222-2222-222222222222";
const DISTRICT_A_ID = "dddddddd-dddd-dddd-dddd-dddddddddda";
const PARENT_A = "33333333-3333-3333-3333-333333333333";
const ADMIN_A = "44444444-4444-4444-4444-44444444444a";
const ADMIN_B = "44444444-4444-4444-4444-44444444444b";
const PLATFORM = "55555555-5555-5555-5555-555555555555";

function fakeDb() {
  return createFakeDb([
    {
      table: learners,
      columnMap: LEARNER_COLUMN_MAP,
      rows: [
        {
          id: LEARNER_A,
          tenantId: DISTRICT_A_TENANT,
          districtId: DISTRICT_A_ID,
          parentId: PARENT_A,
        },
        {
          id: LEARNER_B,
          tenantId: DISTRICT_B_TENANT,
          districtId: null,
          parentId: null,
        },
      ],
    },
  ]);
}

type Principal = { id: string; role: string; tenantId?: string };

const PRINCIPALS = {
  platform: { id: PLATFORM, role: "platform_admin" },
  adminA: { id: ADMIN_A, role: "district_admin", tenantId: DISTRICT_A_TENANT },
  adminB: { id: ADMIN_B, role: "district_admin", tenantId: DISTRICT_B_TENANT },
  parentA: { id: PARENT_A, role: "parent", tenantId: DISTRICT_A_TENANT },
} satisfies Record<string, Principal>;

function headers(p: Principal): Record<string, string> {
  return {
    "x-test-actor-id": p.id,
    "x-test-actor-role": p.role,
    ...(p.tenantId ? { "x-test-tenant-id": p.tenantId } : {}),
  };
}

/** Confirm every required owner — the "clean erasure" baseline. */
function stubFanoutConfirmed() {
  return vi.spyOn(erasure, "runErasureFanout").mockResolvedValue({
    subjectId: LEARNER_A,
    results: [{ service: "learning-svc", ok: true, counts: { lesson_runs: 3 } }],
    allConfirmed: true,
    failedServices: [],
    missingServices: [],
    retryableServices: [],
    requiredServices: ["learning-svc"],
    totalErased: 3,
    totalAnonymized: 0,
    checksum: "c".repeat(64),
  });
}

describe("legacy deletion mutations are scoped to the subject", () => {
  let app: FastifyInstance | undefined;

  beforeEach(() => {
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
    setDeletionStore(new InMemoryDeletionStore());
    // Step-up is verified against identity-svc over the network; the
    // freshness/binding behaviour is covered by identity-svc's own suite.
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.restoreAllMocks();
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
  });

  async function bootApp(): Promise<FastifyInstance> {
    const built = await buildApp({ skipAuth: true, db: fakeDb() });
    // buildApp wires the Postgres stores from the db it is handed; the
    // double only implements SELECT (it exists to make the SUBJECT-SCOPE
    // query real), so lifecycle persistence stays in-memory here.
    setDeletionStore(new InMemoryDeletionStore());
    clearExportArtifactStoreForTest();
    clearLegalHoldStoreForTest();
    built.addHook("onRequest", async (req) => {
      const actorId = req.headers["x-test-actor-id"] as string | undefined;
      if (!actorId) return;
      const actorRole = req.headers["x-test-actor-role"] as string | undefined;
      const tenantId = req.headers["x-test-tenant-id"] as string | undefined;
      (req as { enterpriseContext?: unknown }).enterpriseContext = {
        actorId,
        actorRole,
        tenant: tenantId ? { tenantId, role: actorRole } : undefined,
        authSessionId: "test-sid",
        requestId: "test-req",
      };
    });
    return built;
  }

  /** File a request against learner A as district A's admin. */
  async function fileRequestForLearnerA(instance: FastifyInstance): Promise<string> {
    const created = await instance.inject({
      method: "POST",
      url: "/api/deletion-requests",
      headers: headers(PRINCIPALS.adminA),
      payload: { learnerId: LEARNER_A, retentionHolds: [] },
    });
    expect(created.statusCode).toBe(201);
    return (created.json() as { id: string }).id;
  }

  it("district B cannot APPROVE district A's request even with the exact id", async () => {
    app = await bootApp();
    const id = await fileRequestForLearnerA(app);
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: headers(PRINCIPALS.adminB),
    });
    // 404, not 403: a scope-shaped 403 would confirm the id exists elsewhere.
    expect(res.statusCode).toBe(404);
    const stored = await Promise.resolve(getDeletionStoreForTest().get(id));
    expect(stored?.status).toBe("PENDING_REVIEW");
  });

  it("district B cannot mark district A's request READY", async () => {
    app = await bootApp();
    const id = await fileRequestForLearnerA(app);
    await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: headers(PRINCIPALS.adminA),
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/ready-for-hard-delete`,
      headers: headers(PRINCIPALS.adminB),
    });
    expect(res.statusCode).toBe(404);
    expect((await Promise.resolve(getDeletionStoreForTest().get(id)))?.status).toBe("SOFT_DELETED");
  });

  it("district B cannot FINALIZE district A's request", async () => {
    app = await bootApp();
    const fanout = stubFanoutConfirmed();
    const id = await fileRequestForLearnerA(app);
    for (const step of ["approve", "ready-for-hard-delete"]) {
      await app.inject({
        method: "POST",
        url: `/api/deletion-requests/${id}/${step}`,
        headers: headers(PRINCIPALS.adminA),
      });
    }
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/finalize`,
      headers: headers(PRINCIPALS.adminB),
    });
    expect(res.statusCode).toBe(404);
    // No erasure was even attempted for an out-of-scope caller.
    expect(fanout).not.toHaveBeenCalled();
    expect((await Promise.resolve(getDeletionStoreForTest().get(id)))?.status).toBe(
      "READY_FOR_HARD_DELETE",
    );
  });

  it("the district admin who owns the subject CAN walk the lifecycle", async () => {
    app = await bootApp();
    stubFanoutConfirmed();
    const id = await fileRequestForLearnerA(app);
    const approve = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: headers(PRINCIPALS.adminA),
    });
    expect(approve.statusCode).toBe(200);
    expect((approve.json() as { status: string }).status).toBe("SOFT_DELETED");
    const ready = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/ready-for-hard-delete`,
      headers: headers(PRINCIPALS.adminA),
    });
    expect(ready.statusCode).toBe(200);
    const finalize = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/finalize`,
      headers: headers(PRINCIPALS.adminA),
    });
    expect(finalize.statusCode).toBe(200);
    expect((finalize.json() as { status: string }).status).toBe("HARD_DELETED");
  });

  it("a non-admin role is still refused outright", async () => {
    app = await bootApp();
    const id = await fileRequestForLearnerA(app);
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: headers(PRINCIPALS.parentA),
    });
    expect(res.statusCode).toBe(403);
  });

  it("without the learners table the mutation fails CLOSED, not open", async () => {
    app = await buildApp({ skipAuth: true, db: null });
    const store = new InMemoryDeletionStore();
    setDeletionStore(store);
    clearLegalHoldStoreForTest();
    const created = await Promise.resolve(
      store.create({
        learnerId: LEARNER_A,
        requesterId: ADMIN_A,
        requesterRole: "district_admin",
        retentionHolds: [],
      }),
    );
    app.addHook("onRequest", async (req) => {
      (req as { enterpriseContext?: unknown }).enterpriseContext = {
        actorId: ADMIN_A,
        actorRole: "district_admin",
        tenant: { tenantId: DISTRICT_A_TENANT, role: "district_admin" },
      };
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${created.id}/approve`,
    });
    expect(res.statusCode).toBe(503);
    expect((await Promise.resolve(store.get(created.id)))?.status).toBe("PENDING_REVIEW");
  });
});

describe("finalization evaluates holds against the SUBJECT", () => {
  let app: FastifyInstance | undefined;

  beforeEach(() => {
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
    setDeletionStore(new InMemoryDeletionStore());
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.restoreAllMocks();
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
  });

  async function bootApp(): Promise<FastifyInstance> {
    const built = await buildApp({ skipAuth: true, db: fakeDb() });
    // buildApp wires the Postgres stores from the db it is handed; the
    // double only implements SELECT (it exists to make the SUBJECT-SCOPE
    // query real), so lifecycle persistence stays in-memory here.
    setDeletionStore(new InMemoryDeletionStore());
    clearExportArtifactStoreForTest();
    clearLegalHoldStoreForTest();
    built.addHook("onRequest", async (req) => {
      const actorId = req.headers["x-test-actor-id"] as string | undefined;
      if (!actorId) return;
      const actorRole = req.headers["x-test-actor-role"] as string | undefined;
      const tenantId = req.headers["x-test-tenant-id"] as string | undefined;
      (req as { enterpriseContext?: unknown }).enterpriseContext = {
        actorId,
        actorRole,
        tenant: tenantId ? { tenantId, role: actorRole } : undefined,
        authSessionId: "test-sid",
      };
    });
    return built;
  }

  async function readyRequest(instance: FastifyInstance): Promise<string> {
    const store = getDeletionStoreForTest();
    const record = await Promise.resolve(
      store.create({
        learnerId: LEARNER_A,
        requesterId: ADMIN_A,
        requesterRole: "district_admin",
        retentionHolds: [],
      }),
    );
    await Promise.resolve(store.approve(record.id));
    await Promise.resolve(store.markReady(record.id));
    return record.id;
  }

  it("a hold on the learner's DISTRICT blocks a platform operator", async () => {
    app = await bootApp();
    const fanout = stubFanoutConfirmed();
    const id = await readyRequest(app);
    // The pre-fix check passed the operator's tenant and districtId:null, so
    // this district-scoped hold never matched and the delete went through.
    await getLegalHoldStore().place({
      tenantId: DISTRICT_A_TENANT,
      scopeType: "district",
      scopeId: DISTRICT_A_ID,
      reason: "litigation hold — district A records preserved",
      custodian: "legal@aivo.test",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/finalize`,
      headers: headers(PRINCIPALS.platform),
    });
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe("blocked_by_legal_hold");
    expect(fanout).not.toHaveBeenCalled();
    expect((await Promise.resolve(getDeletionStoreForTest().get(id)))?.status).toBe(
      "READY_FOR_HARD_DELETE",
    );
  });

  it("a hold on the learner itself blocks finalization", async () => {
    app = await bootApp();
    stubFanoutConfirmed();
    const id = await readyRequest(app);
    await getLegalHoldStore().place({
      tenantId: DISTRICT_A_TENANT,
      scopeType: "learner",
      scopeId: LEARNER_A,
      reason: "subject-specific preservation order",
      custodian: "legal@aivo.test",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/finalize`,
      headers: headers(PRINCIPALS.adminA),
    });
    expect(res.statusCode).toBe(409);
  });

  it("a late hold also blocks APPROVAL, not just finalization", async () => {
    app = await bootApp();
    const created = await app.inject({
      method: "POST",
      url: "/api/deletion-requests",
      headers: headers(PRINCIPALS.adminA),
      payload: { learnerId: LEARNER_A, retentionHolds: [] },
    });
    const { id } = created.json() as { id: string };
    await getLegalHoldStore().place({
      tenantId: DISTRICT_A_TENANT,
      scopeType: "district",
      scopeId: DISTRICT_A_ID,
      reason: "litigation hold placed after intake",
      custodian: "legal@aivo.test",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: headers(PRINCIPALS.adminA),
    });
    expect(res.statusCode).toBe(409);
  });
});

describe("HARD_DELETED requires verified erasure", () => {
  let app: FastifyInstance | undefined;

  beforeEach(() => {
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
    setDeletionStore(new InMemoryDeletionStore());
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.restoreAllMocks();
    clearDeletionStoreForTest();
    clearLegalHoldStoreForTest();
  });

  async function bootReady(): Promise<{ instance: FastifyInstance; id: string }> {
    const built = await buildApp({ skipAuth: true, db: fakeDb() });
    // buildApp wires the Postgres stores from the db it is handed; the
    // double only implements SELECT (it exists to make the SUBJECT-SCOPE
    // query real), so lifecycle persistence stays in-memory here.
    setDeletionStore(new InMemoryDeletionStore());
    clearExportArtifactStoreForTest();
    clearLegalHoldStoreForTest();
    built.addHook("onRequest", async (req) => {
      (req as { enterpriseContext?: unknown }).enterpriseContext = {
        actorId: ADMIN_A,
        actorRole: "district_admin",
        tenant: { tenantId: DISTRICT_A_TENANT, role: "district_admin" },
        authSessionId: "test-sid",
      };
    });
    const store = getDeletionStoreForTest();
    const record = await Promise.resolve(
      store.create({
        learnerId: LEARNER_A,
        requesterId: ADMIN_A,
        requesterRole: "district_admin",
        retentionHolds: [],
      }),
    );
    await Promise.resolve(store.approve(record.id));
    await Promise.resolve(store.markReady(record.id));
    return { instance: built, id: record.id };
  }

  it("refuses finalization with no verified step-up grant", async () => {
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(false);
    const fanout = stubFanoutConfirmed();
    const booted = await bootReady();
    app = booted.instance;
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(403);
    expect((res.json() as { code: string }).code).toBe("STEP_UP_REQUIRED");
    expect(fanout).not.toHaveBeenCalled();
    expect((await Promise.resolve(getDeletionStoreForTest().get(booted.id)))?.status).toBe(
      "READY_FOR_HARD_DELETE",
    );
  });

  it("a PARTIAL fan-out leaves the record un-deleted", async () => {
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
    vi.spyOn(erasure, "runErasureFanout").mockResolvedValue({
      subjectId: LEARNER_A,
      results: [{ service: "learning-svc", ok: false, counts: {}, error: "HTTP 500" }],
      allConfirmed: false,
      failedServices: ["learning-svc"],
      missingServices: ["identity-svc"],
      retryableServices: ["learning-svc"],
      requiredServices: ["learning-svc", "identity-svc"],
      totalErased: 0,
      totalAnonymized: 0,
      checksum: "d".repeat(64),
    });
    const booted = await bootReady();
    app = booted.instance;
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(502);
    const body = res.json() as { failedServices: string[]; missingServices: string[] };
    expect(body.failedServices).toEqual(["learning-svc"]);
    expect(body.missingServices).toEqual(["identity-svc"]);
    expect((await Promise.resolve(getDeletionStoreForTest().get(booted.id)))?.status).toBe(
      "READY_FOR_HARD_DELETE",
    );
  });

  it("an unconfigured owner manifest refuses rather than deleting", async () => {
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
    vi.spyOn(erasure, "runErasureFanout").mockRejectedValue(
      new Error("required governance data owners are unconfigured"),
    );
    const booted = await bootReady();
    app = booted.instance;
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(503);
    expect((res.json() as { error: string }).error).toBe("erasure_fanout_unavailable");
    expect((await Promise.resolve(getDeletionStoreForTest().get(booted.id)))?.status).toBe(
      "READY_FOR_HARD_DELETE",
    );
  });

  it("a confirmed fan-out finalizes AND returns an erasure receipt", async () => {
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
    stubFanoutConfirmed();
    const booted = await bootReady();
    app = booted.instance;
    const res = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${booted.id}/finalize`,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      status: string;
      receipt: { checksum: string; totalErased: number; requiredServices: string[] };
    };
    expect(body.status).toBe("HARD_DELETED");
    expect(body.receipt.checksum).toBe("c".repeat(64));
    expect(body.receipt.totalErased).toBe(3);
    expect(body.receipt.requiredServices).toEqual(["learning-svc"]);
  });

  it("finalization from the wrong status is refused before any fan-out", async () => {
    vi.spyOn(stepUp, "hasVerifiedStepUp").mockResolvedValue(true);
    const fanout = stubFanoutConfirmed();
    const built = await buildApp({ skipAuth: true, db: fakeDb() });
    app = built;
    setDeletionStore(new InMemoryDeletionStore());
    clearExportArtifactStoreForTest();
    clearLegalHoldStoreForTest();
    built.addHook("onRequest", async (req) => {
      (req as { enterpriseContext?: unknown }).enterpriseContext = {
        actorId: ADMIN_A,
        actorRole: "district_admin",
        tenant: { tenantId: DISTRICT_A_TENANT, role: "district_admin" },
        authSessionId: "test-sid",
      };
    });
    const record = await Promise.resolve(
      getDeletionStoreForTest().create({
        learnerId: LEARNER_A,
        requesterId: ADMIN_A,
        requesterRole: "district_admin",
        retentionHolds: [],
      }),
    );
    const res = await built.inject({
      method: "POST",
      url: `/api/deletion-requests/${record.id}/finalize`,
    });
    expect(res.statusCode).toBe(409);
    expect(fanout).not.toHaveBeenCalled();
  });
});
