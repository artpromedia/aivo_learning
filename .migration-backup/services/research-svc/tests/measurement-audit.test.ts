/**
 * Measurement audit emits (release-gate audit-trail coverage). Asserts every
 * mutation route appends exactly one audit_events row with the right type,
 * actor and tenant; refusals emit MEASUREMENT_REFUSED; failed mutations emit
 * no success event; export audit carries scope only — never exported data.
 *
 *   DATABASE_URL=postgres://... INTERNAL_SERVICE_TOKEN=test pnpm exec vitest run tests/measurement-audit.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { auditEvents, createDb, learnerParents, learners, measurementProtocols, tenants, users } from "@aivo/db";
import { initKeys, internalServiceToken, signJWT } from "@aivo/security";
import { buildApp } from "../src/index.js";

const SKIP = !process.env.DATABASE_URL;
const DB_URL = process.env.DATABASE_URL ?? "";
const RUN = randomUUID().slice(0, 8);
const PSEUDONYM_KEY = "f4-audit-pseudonym-key";
const SIGNING_KEY = "f4-audit-signing-key";
const BASE = "/api/research/measurement";

let app: FastifyInstance;
let db: ReturnType<typeof createDb>;

const tenantA = randomUUID();
const adminId = randomUUID();
const learnerId = randomUUID();
const guardianId = randomUUID();
const childUserId = randomUUID();
const reviewerId = randomUUID();
const analystId = randomUUID();
const salesId = randomUUID();

let platformToken: string;
let salesToken: string;
let guardianToken: string;
let reviewerToken: string;

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const serviceHeaders = (name: string) => ({
  "x-service-token": internalServiceToken(),
  "x-internal-service": name,
  "x-aivo-audience": "research-svc",
});

async function eventsOf(eventType: string, resourceId?: string | null) {
  const where = resourceId
    ? and(eq(auditEvents.eventType, eventType), eq(auditEvents.resourceId, resourceId))
    : eq(auditEvents.eventType, eventType);
  return db.select().from(auditEvents).where(where).orderBy(desc(auditEvents.seq));
}

// Refusal emits are fire-and-forget (the route refuses without awaiting the
// ledger) — poll briefly so the row can land.
async function waitForEvent(eventType: string, predicate: (row: any) => boolean, tries = 40): Promise<any> {
  for (let i = 0; i < tries; i++) {
    const hit = (await eventsOf(eventType)).find(predicate);
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

beforeAll(async () => {
  if (SKIP) return;
  process.env.AIVO_PSEUDONYM_KEY_V1 = PSEUDONYM_KEY;
  delete process.env.AIVO_PSEUDONYM_KEY_V2;
  process.env.AIVO_RECEIPT_SIGNING_KEY_V1 = SIGNING_KEY;
  if (!process.env.INTERNAL_SERVICE_TOKEN) process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
  await initKeys();
  db = createDb(DB_URL);
  await db.insert(tenants).values({ id: tenantA, name: `Audit Tenant ${RUN}`, type: "B2B_DISTRICT" });
  await db.insert(users).values([
    { id: guardianId, tenantId: tenantA, name: "Audit Parent", role: "PARENT" },
    { id: childUserId, tenantId: tenantA, name: "Audit Child", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId: tenantA, userId: childUserId, parentId: guardianId, name: "Audit Learner" });
  await db.insert(learnerParents).values({ tenantId: tenantA, learnerId, userId: guardianId, isPrimary: true, source: "family_invitation", status: "ACTIVE", invitedBy: guardianId });

  platformToken = await signJWT({ sub: adminId, tenantId: tenantA, role: "PLATFORM_ADMIN" });
  salesToken = await signJWT({ sub: salesId, tenantId: tenantA, role: "SALES" });
  guardianToken = await signJWT({ sub: guardianId, tenantId: tenantA, role: "PARENT" });
  reviewerToken = await signJWT({ sub: reviewerId, tenantId: tenantA, role: "TEACHER" });

  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (SKIP) return;
  await app?.close();
  await db.delete(measurementProtocols).where(eq(measurementProtocols.tenantId, tenantA));
  await db.delete(learnerParents).where(eq(learnerParents.learnerId, learnerId));
  await db.delete(learners).where(eq(learners.id, learnerId));
  await db.delete(users).where(eq(users.tenantId, tenantA));
  await db.delete(tenants).where(eq(tenants.id, tenantA));
});

describe.skipIf(SKIP)("measurement audit emits", () => {
  let protocolId: string;
  let participantId: string;
  let observationId: string;
  let assignmentId: string;
  let exportDigest: string;
  let exportId: string;

  const protocolBody = (key: string, overrides: Record<string, unknown> = {}) => ({
    protocolKey: key,
    title: "Audit emit pilot",
    purpose: "research_study",
    tenantId: tenantA,
    objectives: ["audit coverage"],
    population: { gradeBands: ["g3_5"], arms: ["single"] },
    measures: [{ measureId: "m1", name: "Probe", kind: "outcome_probe", assessmentVersion: "probe-v3", instrumentRef: "probe:x" }],
    assessmentVersions: ["probe-v3"],
    baselineWindow: { from: "2026-01-01", to: "2026-01-31" },
    followUpWindows: [],
    exposureDefinition: { minSessions: 1, minIndependentObservations: 1, definition: "≥1 session and ≥1 observation" },
    missingDataRules: { report: "missingness" },
    analysisPlan: { estimands: ["descriptive"], k: 1, minimumObservations: 1 },
    governanceRefs: { consentPurpose: "research_participation", ethicsApprovalRef: "IRB", dataAgreementRef: "DPA" },
    invitationDenominatorKnown: true,
    ...overrides,
  });

  it("emits MEASUREMENT_PROTOCOL_CREATED with actor + tenant on create", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(platformToken), payload: protocolBody(`audit-${RUN}-p`) });
    expect(res.statusCode).toBe(201);
    protocolId = res.json().protocol.id;
    const rows = await eventsOf("MEASUREMENT_PROTOCOL_CREATED", protocolId);
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(adminId);
    expect(rows[0].tenantId).toBe(tenantA);
    expect(rows[0].resourceType).toBe("measurement");
  });

  it("emits MEASUREMENT_REFUSED on a rejected create, no success event", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(salesToken), payload: protocolBody(`audit-${RUN}-refused`) });
    expect(res.statusCode).toBe(403);
    const mine = await waitForEvent("MEASUREMENT_REFUSED", (r) => r.userId === salesId && (r.details as any)?.code === "ROLE_NOT_ALLOWED");
    expect(mine).toBeTruthy();
    expect((await eventsOf("MEASUREMENT_PROTOCOL_CREATED")).some((r) => r.userId === salesId)).toBe(false);
  });

  it("emits MEASUREMENT_REFUSED (AMENDMENT_REQUIRED) on direct protocol edits", async () => {
    for (const method of ["PATCH", "PUT"] as const) {
      const res = await app.inject({ method, url: `${BASE}/protocols/${protocolId}`, headers: bearer(platformToken), payload: { title: "nope" } });
      expect(res.statusCode).toBe(409);
    }
    const rows = await waitForEvent("MEASUREMENT_REFUSED", (r) => r.resourceId === protocolId && (r.details as any)?.code === "AMENDMENT_REQUIRED");
    expect(rows).toBeTruthy();
    expect(rows.tenantId).toBe(tenantA);
    expect(rows.userId).toBe(adminId);
  });

  it("emits no success event when a mutation fails (activate wrong version)", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: { expectedVersion: 999 } });
    expect(res.statusCode).toBe(409);
    expect(await eventsOf("MEASUREMENT_PROTOCOL_ACTIVATED", protocolId)).toHaveLength(0);
  });

  it("emits one event per lifecycle mutation", async () => {
    const act = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: { expectedVersion: 1 } });
    expect(act.statusCode).toBe(200);
    const version = act.json().protocol.version;
    expect((await eventsOf("MEASUREMENT_PROTOCOL_ACTIVATED", protocolId)).map((r) => r.userId)).toEqual([adminId]);

    const amend = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/amendments`, headers: bearer(platformToken), payload: { expectedVersion: version, changes: [{ path: "title", after: "Amended title" }], reason: "cover amendment emit" } });
    expect(amend.statusCode).toBe(200);
    const amendRows = await eventsOf("MEASUREMENT_PROTOCOL_AMENDED", protocolId);
    expect(amendRows).toHaveLength(1);
    expect((amendRows[0].details as any).changedFields).toEqual(["title"]);

    const parts = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/participants`, headers: bearer(platformToken), payload: { participants: [{ learnerId, tenantId: tenantA, stage: "enrolled", cohortLabel: "single" }] } });
    expect(parts.statusCode).toBe(200);
    participantId = parts.json().participants[0].participantId;
    const enrollRows = await eventsOf("MEASUREMENT_PARTICIPANT_ENROLLED", protocolId);
    expect(enrollRows).toHaveLength(1);
    expect((enrollRows[0].details as any).count).toBe(1);
    // no participant PII beyond ids
    expect(JSON.stringify(enrollRows[0].details)).not.toMatch(/Audit Learner|Audit Parent/);

    const upd = await app.inject({ method: "PATCH", url: `${BASE}/protocols/${protocolId}/participants/${participantId}`, headers: bearer(platformToken), payload: { stage: "activated" } });
    expect(upd.statusCode).toBe(200);
    const updRows = await eventsOf("MEASUREMENT_PARTICIPANT_UPDATED", participantId);
    expect(updRows).toHaveLength(1);
    expect((updRows[0].details as any).changedFields).toEqual(["stage"]);

    const obs = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: serviceHeaders("mastery-svc"), payload: { observations: [{ participantId, measureId: "m1", window: "baseline", observationKey: `audit-${RUN}:o1`, evidenceClass: "independent", assessmentVersion: "probe-v3", value: 0.5, accommodations: [], source: { kind: "probe", ref: "x" }, observedAt: "2026-01-15T10:00:00.000Z" }] } });
    expect(obs.statusCode).toBe(200);
    observationId = obs.json().observations[0].observationId;
    const obsRows = await eventsOf("MEASUREMENT_OBSERVATION_RECORDED", protocolId);
    expect(obsRows).toHaveLength(1);
    // service identity: non-uuid actorId stays out of userId, lands in details
    expect(obsRows[0].userId).toBeNull();
    expect((obsRows[0].details as any).actorId).toBeTruthy();
    expect((obsRows[0].details as any).count).toBe(1);
    const obsLeaves: unknown[] = [];
    JSON.parse(JSON.stringify(obsRows[0].details), (_k, v) => {
      if (typeof v === "number" || typeof v === "string") obsLeaves.push(v);
      return v;
    });
    expect(obsLeaves).not.toContain(0.5);
    expect(obsLeaves).not.toContain("0.5");

    const corr = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations/${observationId}/correct`, headers: bearer(platformToken), payload: { value: 0.6, incidentKey: `corr-${RUN}`, reason: "re-scored" } });
    expect(corr.statusCode).toBe(200);
    const corrRows = await eventsOf("MEASUREMENT_OBSERVATION_CORRECTED", observationId);
    expect(corrRows).toHaveLength(1);
    expect((corrRows[0].details as any).changedFields).toEqual(expect.arrayContaining(["value", "reason"]));
    const corrLeaves: unknown[] = [];
    JSON.parse(JSON.stringify(corrRows[0].details), (_k, v) => {
      if (typeof v === "number" || typeof v === "string") corrLeaves.push(v);
      return v;
    });
    expect(corrLeaves).not.toContain(0.6);
    expect(corrLeaves).not.toContain("0.6");
  });

  it("emits REVIEWER_ASSIGNED, REVIEW_SUBMITTED and EXPORT_CREATED (scope only)", async () => {
    const attestation = { affiliation: "Independent", conflictsDeclared: [], attestedAt: "2026-02-01T00:00:00.000Z" };
    const rev = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: bearer(platformToken), payload: { reviewerUserId: reviewerId, reviewerRole: "independent_reviewer", independenceAttestation: attestation } });
    expect(rev.statusCode).toBe(200);
    assignmentId = rev.json().assignment.id;
    const ana = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: bearer(platformToken), payload: { reviewerUserId: analystId, reviewerRole: "analyst", independenceAttestation: attestation } });
    expect(ana.statusCode).toBe(200);
    expect(await eventsOf("MEASUREMENT_REVIEWER_ASSIGNED", protocolId)).toHaveLength(2);

    const exp = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/exports`, headers: bearer(await signJWT({ sub: analystId, tenantId: tenantA, role: "TEACHER" })), payload: { k: 1, minimumObservations: 1 } });
    expect(exp.statusCode).toBe(201);
    exportId = exp.json().export.id;
    exportDigest = exp.json().export.digest;
    const expRows = await eventsOf("MEASUREMENT_EXPORT_CREATED", exportId);
    expect(expRows).toHaveLength(1);
    const d = expRows[0].details as any;
    expect(d.protocolId).toBe(protocolId);
    expect(d.exportVersion).toBe(exp.json().export.exportVersion);
    expect(d.k).toBe(1);
    // scope only — no participant/observation payload on the audit row
    expect(Object.keys(d).sort()).toEqual(["actorId", "callerRole", "exportVersion", "k", "minimumObservations", "protocolId", "protocolVersion"].sort());

    const rvw = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviews`, headers: bearer(reviewerToken), payload: { assignmentId, analysisDigest: exportDigest, verdict: "reviewed_consistent", findings: [{ note: "ok" }] } });
    expect(rvw.statusCode).toBe(200);
    const rvwRows = await eventsOf("MEASUREMENT_REVIEW_SUBMITTED", protocolId);
    expect(rvwRows).toHaveLength(1);
    expect(rvwRows[0].userId).toBe(reviewerId);
    expect((rvwRows[0].details as any).assignmentId).toBe(assignmentId);
  });

  it("emits MEASUREMENT_PARTICIPANT_WITHDRAWN on guardian withdrawal", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/learners/${learnerId}/participation/${participantId}/withdraw`, headers: bearer(guardianToken), payload: { reason: "no longer interested" } });
    expect(res.statusCode).toBe(200);
    const rows = await eventsOf("MEASUREMENT_PARTICIPANT_WITHDRAWN", participantId);
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(guardianId);
    expect((rows[0].details as any).protocolId).toBe(protocolId);
  });
});
