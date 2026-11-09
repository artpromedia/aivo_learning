/**
 * HTTP-level tests for the misconception lifecycle routes AND the auth
 * defect fix, booting Fastify via `buildApp` with an injected in-memory
 * repository (no DB) and auth ENABLED (no `skipAuth`) — real headers,
 * real `registerEnterpriseAuthHook`, real `requireServiceToken`. This
 * diverges from `contract.test.ts`'s "don't boot Fastify" convention
 * deliberately: unlike `context()`, these routes ARE the deliverable HTTP
 * surface (auth guard + persistence orchestration), not a thin wrapper
 * around a pure function.
 */
import { describe, expect, it } from "vitest";
import { createAuditClient, type AuditEventInput, type AuditTransport } from "@aivo/audit-client";
import { buildApp } from "../server.js";
import { InMemoryMisconceptionRepository } from "./support/in-memory-misconception-repository.js";
import { serviceHeaders } from "./support/service-headers.js";

const TENANT = "11111111-1111-1111-1111-111111111111";
const LEARNER = "22222222-2222-2222-2222-222222222222";

/**
 * Recording audit client: the REAL producer-side client (`createAuditClient`
 * — schema validation + allowlist redaction included) over an in-memory
 * transport, so tests assert exactly what audit-svc would receive.
 */
function recordingAudit(): { events: AuditEventInput[]; client: ReturnType<typeof createAuditClient> } {
  const events: AuditEventInput[] = [];
  const transport: AuditTransport = {
    async send(event) {
      events.push(event);
    },
  };
  return { events, client: createAuditClient({ transport }) };
}

/** onResponse hooks (the audit auto-emit) run after inject resolves — flush. */
const flushAudit = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("auth defect fix — requireServiceToken now composes with registerEnterpriseAuthHook", () => {
  it("401s with no headers at all", async () => {
    const app = await buildApp({ misconceptionRepository: new InMemoryMisconceptionRepository() });
    const res = await app.inject({ method: "GET", url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}` });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("401s with x-service-token but no x-internal-service — this is exactly the shape the OLD local-only guard would have wrongly accepted", async () => {
    const app = await buildApp({ misconceptionRepository: new InMemoryMisconceptionRepository() });
    const res = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: { "x-service-token": "aivo-internal-dev-token" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("succeeds with the platform-standard service-identity headers (x-service-token + x-internal-service)", async () => {
    const app = await buildApp({ misconceptionRepository: new InMemoryMisconceptionRepository() });
    const res = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: serviceHeaders("learning-svc"),
    });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it("401s a non-service (human actor) request — this route is internal-plane only", async () => {
    const app = await buildApp({ misconceptionRepository: new InMemoryMisconceptionRepository() });
    const res = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: { "x-actor-id": "user-1", "x-actor-role": "teacher", "x-tenant-id": TENANT },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

describe("POST /api/subject-brain/misconceptions/evidence", () => {
  it("creates a hypothesis and returns it", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders("math-recognizer-svc"),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "skill.area.rectangle",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "high",
        reasonCode: "perimeter_instead_of_area",
        detectorVersion: "geometry-work-analyzer/1",
        sourceService: "math-recognizer-svc",
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.accepted).toBe(true);
    expect(body.hypothesis.status).toBe("supported-by-evidence");
    await app.close();
  });

  it("rejects access-barrier evidence with accepted:false", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders("mastery-svc"),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "skill.area.rectangle",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "high",
        isAccessBarrier: true,
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.accepted).toBe(false);
    expect(body.rejectionReason).toBe("access_barrier_excluded");
    await app.close();
  });

  it("400s on a missing required field", async () => {
    const app = await buildApp({ misconceptionRepository: new InMemoryMisconceptionRepository() });
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders(),
      payload: { tenantId: TENANT, learnerId: LEARNER, specificity: "low" },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it("503s when no repository is configured (no DATABASE_URL, none injected)", async () => {
    // The runner's shell may carry a DATABASE_URL (e.g. a local Postgres
    // used by other suites); this case is specifically about the UNBOUND
    // posture, so clear it for the app under test.
    const priorDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    const app = await buildApp({});
    if (priorDatabaseUrl !== undefined) process.env.DATABASE_URL = priorDatabaseUrl;
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders(),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "s",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "low",
      },
    });
    expect(res.statusCode).toBe(503);
    await app.close();
  });
});

describe("GET /api/subject-brain/misconceptions (list) and /:id (evidence chain)", () => {
  it("lists tenant+learner-scoped hypotheses with an optional status filter, and serves the evidence chain", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });

    await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders(),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "skill.a",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "low",
      },
    });

    const list = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: serviceHeaders(),
    });
    expect(list.statusCode).toBe(200);
    const listBody = list.json();
    expect(listBody.hypotheses).toHaveLength(1);
    const id = listBody.hypotheses[0].id;

    const filtered = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}&status=refuted`,
      headers: serviceHeaders(),
    });
    expect(filtered.json().hypotheses).toHaveLength(0);

    const single = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions/${id}?tenantId=${TENANT}`,
      headers: serviceHeaders(),
    });
    expect(single.statusCode).toBe(200);
    const singleBody = single.json();
    expect(singleBody.hypothesis.id).toBe(id);
    expect(singleBody.evidence).toHaveLength(1);
    expect(singleBody.evidence[0].evidenceId).toBe("ev-1");

    // Cross-tenant read of the same id -> 404, never leaked.
    const crossTenant = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions/${id}?tenantId=99999999-9999-9999-9999-999999999999`,
      headers: serviceHeaders(),
    });
    expect(crossTenant.statusCode).toBe(404);

    await app.close();
  });

  it("400s when tenantId/learnerId are missing", async () => {
    const app = await buildApp({ misconceptionRepository: new InMemoryMisconceptionRepository() });
    const res = await app.inject({ method: "GET", url: "/api/subject-brain/misconceptions", headers: serviceHeaders() });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});

describe("remediation + verify routes", () => {
  it("starts remediation then rejects verification before the due date (422)", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });

    const evidenceRes = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders(),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "skill.a",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "high",
        reasonCode: "perimeter_instead_of_area",
      },
    });
    const id = evidenceRes.json().hypothesis.id;

    const dueAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const remediation = await app.inject({
      method: "POST",
      url: `/api/subject-brain/misconceptions/${id}/remediation`,
      headers: serviceHeaders(),
      payload: { tenantId: TENANT, remediationRecipeId: "recipe-1", remediationVersion: "1", verificationDueAt: dueAt },
    });
    expect(remediation.statusCode).toBe(200);
    expect(remediation.json().hypothesis.status).toBe("remediation-active");

    const tooEarly = await app.inject({
      method: "POST",
      url: `/api/subject-brain/misconceptions/${id}/verify`,
      headers: serviceHeaders(),
      payload: { tenantId: TENANT, verificationEvidenceId: "ev-verify" },
    });
    expect(tooEarly.statusCode).toBe(422);

    await app.close();
  });
});

describe("audit emission — every misconception mutation appends an audit event", () => {
  it("emits subject_brain.misconception.evidence_ingested with the service actor, tenant, and entity ids", async () => {
    const { events, client } = recordingAudit();
    const app = await buildApp({
      misconceptionRepository: new InMemoryMisconceptionRepository(),
      auditClient: client,
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders("math-recognizer-svc"),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "skill.area.rectangle",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "high",
        reasonCode: "perimeter_instead_of_area",
        sourceService: "math-recognizer-svc",
      },
    });
    expect(res.statusCode).toBe(200);
    await flushAudit();

    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.action).toBe("subject_brain.misconception.evidence_ingested");
    expect(event.outcome).toBe("success");
    // Actor: the authenticated service identity from the enterprise context.
    expect(event.actor.id).toBe("service:math-recognizer-svc");
    expect(event.actor.role).toBe("service");
    // Tenant: from the service call's x-tenant-id scope header.
    expect(event.tenant_id).toBe("tenant-1");
    // Subject/entity ids per the house schema.
    expect(event.entity).toEqual({ type: "misconception_hypothesis", id: "perimeter_for_area" });
    expect(event.details.tenantId).toBe(TENANT);
    expect(event.details.learnerId).toBe(LEARNER);
    expect(event.details.evidenceId).toBe("ev-1");
    await app.close();
  });

  it("emits remediation_started and verified events keyed to the hypothesis id (failure outcome recorded too)", async () => {
    const { events, client } = recordingAudit();
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo, auditClient: client });

    const evidenceRes = await app.inject({
      method: "POST",
      url: "/api/subject-brain/misconceptions/evidence",
      headers: serviceHeaders(),
      payload: {
        tenantId: TENANT,
        learnerId: LEARNER,
        subjectId: "math",
        skillId: "skill.a",
        misconceptionId: "perimeter_for_area",
        evidenceId: "ev-1",
        specificity: "high",
        reasonCode: "perimeter_instead_of_area",
      },
    });
    const id = evidenceRes.json().hypothesis.id;

    const dueAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const remediation = await app.inject({
      method: "POST",
      url: `/api/subject-brain/misconceptions/${id}/remediation`,
      headers: serviceHeaders(),
      payload: { tenantId: TENANT, remediationRecipeId: "recipe-1", remediationVersion: "1", verificationDueAt: dueAt },
    });
    expect(remediation.statusCode).toBe(200);

    const tooEarly = await app.inject({
      method: "POST",
      url: `/api/subject-brain/misconceptions/${id}/verify`,
      headers: serviceHeaders(),
      payload: { tenantId: TENANT, verificationEvidenceId: "ev-verify" },
    });
    expect(tooEarly.statusCode).toBe(422);
    await flushAudit();

    const actions = events.map((e) => e.action);
    expect(actions).toEqual([
      "subject_brain.misconception.evidence_ingested",
      "subject_brain.misconception.remediation_started",
      "subject_brain.misconception.verified",
    ]);
    const remediationEvent = events[1]!;
    expect(remediationEvent.outcome).toBe("success");
    expect(remediationEvent.entity).toEqual({ type: "misconception_hypothesis", id });
    expect(remediationEvent.details.remediationRecipeId).toBe("recipe-1");
    // The refused verify (422) is still an audited attempt — outcome failure.
    const verifyEvent = events[2]!;
    expect(verifyEvent.outcome).toBe("failure");
    expect(verifyEvent.entity).toEqual({ type: "misconception_hypothesis", id });
    await app.close();
  });
});
