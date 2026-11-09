/**
 * F4 — measurement routes against real Postgres (gated on DATABASE_URL).
 *
 *   F4-B1  protocol → activate → participants → observations (service
 *          identity) → reviewer assigned → signed review → export
 *   F4-B2  refusals: parent 403, foreign district admin 404, research_study
 *          activation without governance refs 409, model identity as
 *          reviewer 409, unassigned reviewer 403, service posting a protocol 403
 *   F4-B5  stale version 409; amendment after activation creates an
 *          auditable row (direct edit refused)
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/aivo_f4_test \
 *   INTERNAL_SERVICE_TOKEN=test-internal-token pnpm exec vitest run tests/measurement-routes.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import {
  createDb,
  learnerParents,
  learners,
  lessonSessions,
  measurementObservations,
  measurementParticipants,
  measurementProtocols,
  measurementReviewerAssignments,
  tenants,
  users,
} from "@aivo/db";
import { initKeys, internalServiceToken, pseudonymFor, signJWT, type PseudonymKeyring, type SigningKeyring } from "@aivo/security";
import { buildApp } from "../src/index.js";
import { verifyReviewSignature } from "../src/services/measurement/reviews.js";

const SKIP = !process.env.DATABASE_URL;
const DB_URL = process.env.DATABASE_URL ?? "";
const RUN = randomUUID().slice(0, 8);
const PSEUDONYM_KEY = "f4-pseudonym-test-key";
const SIGNING_KEY = "f4-signing-test-key";
const KEYRING: PseudonymKeyring = { keys: { 1: PSEUDONYM_KEY }, activeVersion: 1 };
const SIGNING: SigningKeyring = { keys: { 1: SIGNING_KEY }, activeVersion: 1 };
const BASE = "/api/research/measurement";

let app: FastifyInstance;
let db: ReturnType<typeof createDb>;

const tenantA = randomUUID();
const tenantB = randomUUID();
const exposedLearner = randomUUID();
const emptyLearnerId = randomUUID();
const foreignLearnerId = randomUUID();
const primaryParentId = randomUUID();
const emptyChildId = randomUUID();
const foreignChildId = randomUUID();
const revokedGuardianId = randomUUID();
const foreignGuardianId = randomUUID();
const learnerIds = [exposedLearner, ...Array.from({ length: 11 }, () => randomUUID())];

const platformAdminId = randomUUID();
const reviewerId = randomUUID();
const analystId = randomUUID();
let platformToken: string;
let districtAToken: string;
let districtBToken: string;
let parentToken: string;
let revokedGuardianToken: string;
let foreignGuardianToken: string;
let salesToken: string;
let reviewerToken: string;
let strangerToken: string;
let analystToken: string;

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const serviceHeaders = (name: string) => ({
  "x-service-token": internalServiceToken(),
  "x-internal-service": name,
  "x-aivo-audience": "research-svc",
});

function protocolBody(key: string, overrides: Record<string, unknown> = {}) {
  return {
    protocolKey: key,
    title: "Fractions outcome measurement pilot",
    purpose: "research_study",
    tenantId: tenantA,
    objectives: ["describe outcome-probe results by evidence class"],
    population: { gradeBands: ["g3_5"], arms: ["single"] },
    measures: [
      { measureId: "m1", name: "Outcome probe", kind: "outcome_probe", assessmentVersion: "probe-v3", instrumentRef: "probe:fractions" },
      { measureId: "m2", name: "Delayed check", kind: "delayed_check", assessmentVersion: "probe-v3", instrumentRef: "probe:fractions-delayed" },
    ],
    assessmentVersions: ["probe-v3"],
    baselineWindow: { from: "2026-01-01", to: "2026-01-31" },
    followUpWindows: [{ label: "follow_up", from: "2026-03-01", to: "2026-03-31" }],
    exposureDefinition: { minSessions: 2, minIndependentObservations: 1, definition: "≥2 completed sessions and ≥1 independent observation" },
    missingDataRules: { report: "missingness by reason; no imputation" },
    analysisPlan: { estimands: ["descriptive only"], k: 10, minimumObservations: 8 },
    governanceRefs: { consentPurpose: "research_participation", ethicsApprovalRef: "IRB-2026-017", dataAgreementRef: "DPA-44" },
    invitationDenominatorKnown: false,
    ...overrides,
  };
}

beforeAll(async () => {
  if (SKIP) return;
  process.env.AIVO_PSEUDONYM_KEY_V1 = PSEUDONYM_KEY;
  delete process.env.AIVO_PSEUDONYM_KEY_V2;
  process.env.AIVO_RECEIPT_SIGNING_KEY_V1 = SIGNING_KEY;
  if (!process.env.INTERNAL_SERVICE_TOKEN) process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
  await initKeys();
  db = createDb(DB_URL);
  await db.insert(tenants).values([
    { id: tenantA, name: `F4 Tenant A ${RUN}`, type: "B2B_DISTRICT" },
    { id: tenantB, name: `F4 Tenant B ${RUN}`, type: "B2B_DISTRICT" },
  ]);
  // One real learner with completed lesson sessions so exposure is computed from the owner ledger.
  const parentId = primaryParentId;
  const childUserId = randomUUID();
  await db.insert(users).values([
    { id: parentId, tenantId: tenantA, name: "F4 Parent", role: "PARENT" },
    { id: revokedGuardianId, tenantId: tenantA, name: "F4 Revoked Parent", role: "PARENT" },
    { id: childUserId, tenantId: tenantA, name: "F4 Child", role: "LEARNER" },
    { id: emptyChildId, tenantId: tenantA, name: "F4 Empty Child", role: "LEARNER" },
    { id: foreignChildId, tenantId: tenantB, name: "F4 Foreign Child", role: "LEARNER" },
    { id: foreignGuardianId, tenantId: tenantB, name: "F4 Foreign Parent", role: "PARENT" },
  ]);
  await db.insert(learners).values([
    { id: exposedLearner, tenantId: tenantA, userId: childUserId, parentId, name: "F4 Learner" },
    { id: emptyLearnerId, tenantId: tenantA, userId: emptyChildId, parentId, name: "F4 Empty Learner" },
    { id: foreignLearnerId, tenantId: tenantB, userId: foreignChildId, parentId, name: "F4 Foreign Learner" },
  ]);
  await db.insert(learnerParents).values({
    tenantId: tenantA,
    learnerId: exposedLearner,
    userId: revokedGuardianId,
    isPrimary: false,
    source: "family_invitation",
    status: "REVOKED",
    invitedBy: parentId,
  });
  await db.insert(lessonSessions).values(
    [1, 2, 3].map(() => ({ tenantId: tenantA, learnerId: exposedLearner, tutorSku: "math-fox", subject: "math", status: "COMPLETED" as const })),
  );
  await db.insert(lessonSessions).values({ tenantId: tenantA, learnerId: exposedLearner, tutorSku: "math-fox", subject: "math", status: "ABANDONED" });

  platformToken = await signJWT({ sub: platformAdminId, tenantId: tenantA, role: "PLATFORM_ADMIN" });
  districtAToken = await signJWT({ sub: randomUUID(), tenantId: tenantA, role: "DISTRICT_ADMIN" });
  districtBToken = await signJWT({ sub: randomUUID(), tenantId: tenantB, role: "DISTRICT_ADMIN" });
  parentToken = await signJWT({ sub: parentId, tenantId: tenantA, role: "PARENT" });
  revokedGuardianToken = await signJWT({ sub: revokedGuardianId, tenantId: tenantA, role: "PARENT" });
  foreignGuardianToken = await signJWT({ sub: foreignGuardianId, tenantId: tenantB, role: "PARENT" });
  salesToken = await signJWT({ sub: randomUUID(), tenantId: tenantA, role: "SALES" });
  reviewerToken = await signJWT({ sub: reviewerId, tenantId: tenantA, role: "TEACHER" });
  strangerToken = await signJWT({ sub: randomUUID(), tenantId: tenantA, role: "TEACHER" });
  analystToken = await signJWT({ sub: analystId, tenantId: tenantA, role: "TEACHER" });

  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  if (SKIP) return;
  await app?.close();
  await db.delete(measurementProtocols).where(like(measurementProtocols.protocolKey, `f4-${RUN}-%`));
  await db.delete(lessonSessions).where(eq(lessonSessions.learnerId, exposedLearner));
  await db.delete(learnerParents).where(inArray(learnerParents.learnerId, [exposedLearner, emptyLearnerId, foreignLearnerId]));
  await db.delete(learners).where(inArray(learners.id, [exposedLearner, emptyLearnerId, foreignLearnerId]));
  for (const t of [tenantA, tenantB]) {
    await db.delete(users).where(eq(users.tenantId, t));
    await db.delete(tenants).where(eq(tenants.id, t));
  }
});

describe.skipIf(SKIP)("F4-B1 — protocol → activate → participants → observations → reviewer → signed review → export", () => {
  const key = `f4-${RUN}-b1`;
  let protocolId: string;
  let version: number;
  let participantIds: string[] = [];
  let assignmentId: string;
  let exportDigest: string;
  let exportId: string;
  let firstObservationId: string;

  it("creates a protocol (201) and replays it on the same key (200, replayed)", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(platformToken), payload: protocolBody(key) });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.source).toEqual({ service: "research-svc", contract: "product-success/v1" });
    expect(body.protocol.status).toBe("draft");
    expect(body.protocol.version).toBe(1);
    expect(body.protocol.activatedDigest).toBeNull();
    expect(body.replayed).toBe(false);
    protocolId = body.protocol.id;
    version = body.protocol.version;

    const replay = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(platformToken), payload: protocolBody(key, { title: "changed title is ignored" }) });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().replayed).toBe(true);
    expect(replay.json().protocol.id).toBe(protocolId);
    expect(replay.json().protocol.title).toBe("Fractions outcome measurement pilot");
  });

  it("refuses observations before activation (409 PROTOCOL_NOT_ACTIVE)", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: serviceHeaders("mastery-svc"), payload: { observations: [] } });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("PROTOCOL_NOT_ACTIVE");
  });

  it("activates and freezes the digest", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: { expectedVersion: version } });
    expect(res.statusCode).toBe(200);
    const p = res.json().protocol;
    expect(p.status).toBe("active");
    expect(p.activatedDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(p.activatedBy).toBe(platformAdminId);
    expect(p.version).toBe(version + 1);
    version = p.version;
    // Activating twice is an illegal transition, not a silent no-op.
    const again = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: { expectedVersion: version } });
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("ILLEGAL_TRANSITION");
  });

  it("records participants with server-minted keyed pseudonyms and counts duplicates", async () => {
    const participants = learnerIds.map((learnerId, i) => ({ learnerId, tenantId: tenantA, stage: i < 10 ? "enrolled" : "consented", cohortLabel: "single" }));
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/participants`, headers: bearer(platformToken), payload: { participants } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.recorded).toBe(12);
    expect(body.duplicates).toBe(0);
    participantIds = body.participants.map((p: any) => p.participantId);
    const exposed = body.participants.find((p: any) => p.learnerId === exposedLearner);
    expect(exposed.pseudonym).toBe(pseudonymFor(exposedLearner, `research-export:${tenantA}`, KEYRING));
    expect(exposed.pseudonym).toMatch(/^p1_[0-9a-f]{16}$/);

    const replay = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/participants`, headers: bearer(platformToken), payload: { participants } });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().recorded).toBe(0);
    expect(replay.json().duplicates).toBe(12);
  });

  it("moves stages forward only; an exit keeps the stage reached", async () => {
    const [first, , , , , , , , , , eleventh] = participantIds;
    const fwd = await app.inject({ method: "PATCH", url: `${BASE}/protocols/${protocolId}/participants/${first}`, headers: bearer(platformToken), payload: { stage: "assessed" } });
    expect(fwd.statusCode).toBe(200);
    expect(fwd.json().participant.stage).toBe("assessed");
    expect(Object.keys(fwd.json().participant.stageTimes)).toEqual(expect.arrayContaining(["eligible", "invited", "consented", "enrolled", "activated", "assessed"]));

    const back = await app.inject({ method: "PATCH", url: `${BASE}/protocols/${protocolId}/participants/${first}`, headers: bearer(platformToken), payload: { stage: "enrolled" } });
    expect(back.statusCode).toBe(409);
    expect(back.json().error.code).toBe("ILLEGAL_TRANSITION");

    const exit = await app.inject({ method: "PATCH", url: `${BASE}/protocols/${protocolId}/participants/${eleventh}`, headers: bearer(platformToken), payload: { exit: "withdrawn", exitReason: "family request" } });
    expect(exit.statusCode).toBe(200);
    expect(exit.json().participant.stage).toBe("consented");
    expect(exit.json().participant.exit).toBe("withdrawn");
    expect(exit.json().participant.exitAt).toBeTruthy();
  });

  it("accepts observations from the mastery-svc service identity (idempotent on observationKey)", async () => {
    const observations = participantIds.slice(0, 10).map((participantId, i) => ({
      participantId,
      measureId: "m1",
      window: "baseline",
      observationKey: `${key}:${participantId}:m1:baseline:probe-${i}`,
      evidenceClass: i === 9 ? "supported" : "independent",
      assessmentVersion: "probe-v3",
      value: 0.4 + i * 0.02,
      accommodations: i === 2 ? ["extended_time"] : [],
      source: { kind: "mastery_observation", ref: `mastery-obs:${i}` },
      observedAt: "2026-01-15T10:00:00.000Z",
    }));
    observations.push({
      participantId: participantIds[10],
      measureId: "m1",
      window: "baseline",
      observationKey: `${key}:${participantIds[10]}:m1:baseline:missing`,
      evidenceClass: "unassessed",
      assessmentVersion: "probe-v3",
      value: null as any,
      missingReason: "withdrawn_before_baseline",
      accommodations: [],
      source: { kind: "probe", ref: "none" },
      observedAt: "2026-01-15T10:00:00.000Z",
    } as any);
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: serviceHeaders("mastery-svc"), payload: { observations } });
    expect(res.statusCode).toBe(200);
    expect(res.json().recorded).toBe(11);
    expect(res.json().duplicates).toBe(0);
    firstObservationId = res.json().observations[0].observationId;

    const replay = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: serviceHeaders("assessment-svc"), payload: { observations } });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().recorded).toBe(0);
    expect(replay.json().duplicates).toBe(11);

    // An unknown measure is a field-level validation error.
    const bad = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/observations`,
      headers: serviceHeaders("mastery-svc"),
      payload: { observations: [{ ...observations[0], measureId: "nope", observationKey: `${key}:bad` }] },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.fields).toContain("observations[0].measureId");
  });

  it("assigns a human reviewer and an analyst (PLATFORM_ADMIN only)", async () => {
    const attestation = { affiliation: "State University, independent evaluator", conflictsDeclared: [], attestedAt: "2026-02-01T00:00:00.000Z" };
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: bearer(platformToken), payload: { reviewerUserId: reviewerId, reviewerRole: "independent_reviewer", independenceAttestation: attestation } });
    expect(res.statusCode).toBe(200);
    expect(res.json().assignment.status).toBe("active");
    expect(res.json().assignment.assignedBy).toBe(platformAdminId);
    assignmentId = res.json().assignment.id;
    const analyst = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: bearer(platformToken), payload: { reviewerUserId: analystId, reviewerRole: "analyst", independenceAttestation: attestation } });
    expect(analyst.statusCode).toBe(200);
    const districtTry = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: bearer(districtAToken), payload: { reviewerUserId: randomUUID(), reviewerRole: "analyst", independenceAttestation: attestation } });
    expect(districtTry.statusCode).toBe(403);
  });

  it("exports a minimized, suppressed, provenance-bearing analysis input (201) — analyst or owner", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/exports`, headers: bearer(analystToken), payload: {} });
    expect(res.statusCode).toBe(201);
    const exp = res.json().export;
    exportId = exp.id;
    exportDigest = exp.digest;
    expect(exp.exportVersion).toBe(1);
    expect(exp.protocolVersion).toBe(version);
    expect(exp.denominators).toMatchObject({ eligible: 12, invited: "unknown", consented: 12, enrolled: 10, assessed: 1, withdrawn: 1 });
    const independent = exp.results.find((r: any) => r.measureId === "m1" && r.window === "baseline" && r.evidenceClass === "independent");
    expect(independent.n).toBe(9);
    expect(independent.mean).toBe("suppressed");
    expect(independent.suppressionReason).toBe("below_k");
    const supported = exp.results.find((r: any) => r.evidenceClass === "supported");
    expect(supported.n).toBe(1);
    expect(supported.mean).toBe("suppressed");
    expect(exp.completeness.missingness.m1.missingReasons).toEqual({ withdrawn_before_baseline: 1 });
    // Exposure comes from lesson_sessions: only the learner with completed sessions meets the definition.
    expect(exp.completeness.insufficientExposure.count).toBe(11);
    expect(exp.claimEligibility).toEqual({ efficacyMetrics: { status: "withdrawn", requires: "external_report", registry: "packages/public-claims-registry" } });
    expect(exp.provenance).toMatchObject({ engineVersion: "measurement-export/1", k: 10, minimumObservations: 8, protocolVersion: version, pseudonymScope: `research-export:${tenantA}` });
    expect(exp.digest).toMatch(/^[0-9a-f]{64}$/);
    // Never a learner id, pseudonym or raw value on the wire.
    for (const id of learnerIds) expect(res.body).not.toContain(id);
    expect(res.body).not.toContain(pseudonymFor(exposedLearner, `research-export:${tenantA}`, KEYRING));
    // Raw values must not leak as DATA — assert structurally: a substring
    // scan false-positives on serialized timestamps (":30.442Z" ~ "0.44").
    const leafValues: unknown[] = [];
    JSON.parse(res.body, (_k, v) => {
      if (typeof v === "number" || typeof v === "string") leafValues.push(v);
      return v;
    });
    expect(leafValues).not.toContain(0.44);
    expect(leafValues).not.toContain("0.44");

    const owner = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/exports`, headers: bearer(districtAToken), payload: { minimumObservations: 9 } });
    expect(owner.statusCode).toBe(201);
    expect(owner.json().export.exportVersion).toBe(2);
    const notParty = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/exports`, headers: bearer(reviewerToken), payload: {} });
    expect(notParty.statusCode).toBe(403);
  });

  it("records an HMAC-signed review attributed to the assigned human reviewer", async () => {
    const res = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/reviews`,
      headers: bearer(reviewerToken),
      payload: { assignmentId, analysisDigest: exportDigest, verdict: "reviewed_consistent", findings: [{ note: "denominators match the ledger" }] },
    });
    expect(res.statusCode).toBe(200);
    const review = res.json().review;
    expect(review.attributedTo).toEqual({ reviewerUserId: reviewerId, reviewerRole: "independent_reviewer", kind: "human" });
    expect(review.signature).toMatch(/^hmac-sha256:v1:[0-9a-f]{64}$/);
    const check = verifyReviewSignature(
      { protocolId, protocolVersion: review.protocolVersion, analysisDigest: review.analysisDigest, verdict: review.verdict, reviewerUserId: reviewerId, signedAt: new Date(review.signedAt).toISOString() },
      review.signature,
      SIGNING,
    );
    expect(check).toEqual({ valid: true, issues: [] });
    const tampered = verifyReviewSignature(
      { protocolId, protocolVersion: review.protocolVersion, analysisDigest: review.analysisDigest, verdict: "refused", reviewerUserId: reviewerId, signedAt: new Date(review.signedAt).toISOString() },
      review.signature,
      SIGNING,
    );
    expect(tampered.valid).toBe(false);

    const replay = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviews`, headers: bearer(reviewerToken), payload: { assignmentId, analysisDigest: exportDigest, verdict: "reviewed_consistent", findings: [] } });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().replayed).toBe(true);
  });

  it("corrects an observation by supersession and the next export lists it", async () => {
    const res = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/observations/${firstObservationId}/correct`,
      headers: bearer(platformToken),
      payload: { value: 0.55, incidentKey: `${key}-inc-1`, reason: "scoring key error" },
    });
    expect(res.statusCode).toBe(200);
    const { superseded, observation } = res.json();
    expect(superseded.id).toBe(firstObservationId);
    expect(superseded.supersededById).toBe(observation.id);
    expect(observation.correctionIncidentKey).toBe(`${key}-inc-1`);
    expect(observation.value).toBe(0.55);

    const replay = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations/${firstObservationId}/correct`, headers: bearer(platformToken), payload: { value: 0.55, incidentKey: `${key}-inc-1`, reason: "scoring key error" } });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().replayed).toBe(true);
    const other = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations/${firstObservationId}/correct`, headers: bearer(platformToken), payload: { value: 0.6, incidentKey: `${key}-inc-2`, reason: "again" } });
    expect(other.statusCode).toBe(409);
    expect(other.json().error.code).toBe("OBSERVATION_SUPERSEDED");

    const exp = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/exports`, headers: bearer(platformToken), payload: {} });
    expect(exp.statusCode).toBe(201);
    expect(exp.json().export.correctionHistory).toHaveLength(1);
    expect(exp.json().export.correctionHistory[0]).toMatchObject({ observationId: firstObservationId, supersededById: observation.id, correctionIncidentKey: `${key}-inc-1`, reason: "scoring key error" });
    expect(exp.json().export.correctionHistory[0]).not.toHaveProperty("value");
  });

  it("reads the protocol and the export back for parties", async () => {
    const res = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(reviewerToken) });
    expect(res.statusCode).toBe(200);
    expect(res.json().protocol.id).toBe(protocolId);
    expect(res.json().reviewerAssignments).toHaveLength(2);
    expect(res.json().exports).toHaveLength(3);
    expect(res.json().denominators.invited).toBe("unknown");
    const exp = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}/exports/${exportId}`, headers: bearer(reviewerToken) });
    expect(exp.statusCode).toBe(200);
    expect(exp.json().export.digest).toBe(exportDigest);
    const stranger = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(strangerToken) });
    expect(stranger.statusCode).toBe(403);
  });
});

describe.skipIf(SKIP)("F4-B2 — refusals", () => {
  const key = `f4-${RUN}-b2`;
  let protocolId: string;

  beforeAll(async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(districtAToken), payload: protocolBody(key, { governanceRefs: {} }) });
    expect(res.statusCode).toBe(201);
    protocolId = res.json().protocol.id;
    expect(res.json().protocol.tenantId).toBe(tenantA);
  });

  it("a parent is refused (403)", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(parentToken), payload: protocolBody(`${key}-parent`) });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("FORBIDDEN");
    const read = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(parentToken) });
    expect(read.statusCode).toBe(403);
    const anon = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}` });
    expect(anon.statusCode).toBe(401);
  });

  it("a foreign district admin never learns the protocol exists (404)", async () => {
    const read = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(districtBToken) });
    expect(read.statusCode).toBe(404);
    expect(read.json().error.code).toBe("PROTOCOL_NOT_FOUND");
    const activate = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(districtBToken), payload: { expectedVersion: 1 } });
    expect(activate.statusCode).toBe(404);
    const foreignCreate = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(districtBToken), payload: protocolBody(`${key}-foreign`, { tenantId: tenantA }) });
    expect(foreignCreate.statusCode).toBe(403);
    const foreignReplay = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(districtBToken), payload: protocolBody(key, { tenantId: undefined }) });
    expect(foreignReplay.statusCode).toBe(404);
  });

  it("a research_study cannot activate without governance refs (409 GOVERNANCE_REFS_REQUIRED)", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(districtAToken), payload: { expectedVersion: 1 } });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("GOVERNANCE_REFS_REQUIRED");
    expect(res.json().error.fields).toEqual(["governanceRefs.consentPurpose", "governanceRefs.ethicsApprovalRef"]);
    const partial = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(platformToken), payload: protocolBody(`${key}-partial`, { governanceRefs: { consentPurpose: "research_participation" } }) });
    const partialActivate = await app.inject({ method: "POST", url: `${BASE}/protocols/${partial.json().protocol.id}/activate`, headers: bearer(platformToken), payload: { expectedVersion: 1 } });
    expect(partialActivate.statusCode).toBe(409);
    expect(partialActivate.json().error.fields).toEqual(["governanceRefs.ethicsApprovalRef"]);
    // An operational pilot does not need them.
    const pilot = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(platformToken), payload: protocolBody(`${key}-pilot`, { purpose: "operational_pilot", governanceRefs: {} }) });
    const pilotActivate = await app.inject({ method: "POST", url: `${BASE}/protocols/${pilot.json().protocol.id}/activate`, headers: bearer(platformToken), payload: { expectedVersion: 1 } });
    expect(pilotActivate.statusCode).toBe(200);
  });

  it("a model, tutor or service identity cannot be a reviewer (409 NOT_A_HUMAN_REVIEWER)", async () => {
    const attestation = { affiliation: "n/a", conflictsDeclared: [], attestedAt: "2026-02-01T00:00:00.000Z" };
    for (const reviewerUserId of ["model:claude-tutor", "service:tutor-svc", "tutor:fox", "service"]) {
      const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: bearer(platformToken), payload: { reviewerUserId, reviewerRole: "independent_reviewer", independenceAttestation: attestation } });
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe("NOT_A_HUMAN_REVIEWER");
    }
  });

  it("a reviewer without an active assignment cannot post a review (403)", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviews`, headers: bearer(strangerToken), payload: { assignmentId: randomUUID(), analysisDigest: "a".repeat(64), verdict: "reviewed_consistent", findings: [] } });
    expect(res.statusCode).toBe(403);
    // Owners without an assignment are not reviewers either.
    const owner = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviews`, headers: bearer(platformToken), payload: { assignmentId: randomUUID(), analysisDigest: "a".repeat(64), verdict: "reviewed_consistent", findings: [] } });
    expect(owner.statusCode).toBe(403);
  });

  it("a service identity may only post observations (403 elsewhere; bad credential 401)", async () => {
    const create = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: serviceHeaders("mastery-svc"), payload: protocolBody(`${key}-svc`) });
    expect(create.statusCode).toBe(403);
    const activate = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: serviceHeaders("mastery-svc"), payload: { expectedVersion: 1 } });
    expect(activate.statusCode).toBe(403);
    const reviewers = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/reviewers`, headers: serviceHeaders("mastery-svc"), payload: {} });
    expect(reviewers.statusCode).toBe(403);
    const unknownService = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: serviceHeaders("tutor-svc"), payload: { observations: [] } });
    expect(unknownService.statusCode).toBe(403);
    const badSecret = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: { ...serviceHeaders("mastery-svc"), "x-service-token": "wrong" }, payload: { observations: [] } });
    expect(badSecret.statusCode).toBe(401);
    const wrongAudience = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/observations`, headers: { ...serviceHeaders("mastery-svc"), "x-aivo-audience": "billing-svc" }, payload: { observations: [] } });
    expect(wrongAudience.statusCode).toBe(401);
  });

  it("participants cannot be recorded for a foreign tenant and need the keyring", async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/participants`, headers: bearer(districtAToken), payload: { participants: [{ learnerId: randomUUID(), tenantId: tenantB, stage: "eligible" }] } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields).toEqual(["participants[0].tenantId"]);
    const saved = process.env.AIVO_PSEUDONYM_KEY_V1;
    delete process.env.AIVO_PSEUDONYM_KEY_V1;
    try {
      const nokey = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/participants`, headers: bearer(districtAToken), payload: { participants: [{ learnerId: randomUUID(), tenantId: tenantA, stage: "eligible" }] } });
      expect(nokey.statusCode).toBe(503);
      expect(nokey.json().error.code).toBe("PSEUDONYM_KEYRING_UNAVAILABLE");
    } finally {
      process.env.AIVO_PSEUDONYM_KEY_V1 = saved;
    }
  });
});

describe.skipIf(SKIP)("F4-B5 — stale versions and auditable amendments", () => {
  const key = `f4-${RUN}-b5`;
  let protocolId: string;
  let version: number;

  beforeAll(async () => {
    const res = await app.inject({ method: "POST", url: `${BASE}/protocols`, headers: bearer(platformToken), payload: protocolBody(key) });
    protocolId = res.json().protocol.id;
    version = res.json().protocol.version;
  });

  it("refuses a stale expectedVersion (409 STALE_VERSION) and a missing one (400)", async () => {
    const stale = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: { expectedVersion: version + 5 } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe("STALE_VERSION");
    const missing = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: {} });
    expect(missing.statusCode).toBe(400);
    const ok = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/activate`, headers: bearer(platformToken), payload: { expectedVersion: version } });
    expect(ok.statusCode).toBe(200);
    version = ok.json().protocol.version;
    const replayStale = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/amendments`, headers: bearer(platformToken), payload: { expectedVersion: version - 1, changes: [{ path: "title", after: "x" }], reason: "stale" } });
    expect(replayStale.statusCode).toBe(409);
    expect(replayStale.json().error.code).toBe("STALE_VERSION");
  });

  it("refuses direct edits (409 AMENDMENT_REQUIRED)", async () => {
    const patch = await app.inject({ method: "PATCH", url: `${BASE}/protocols/${protocolId}`, headers: bearer(platformToken), payload: { title: "edited in place" } });
    expect(patch.statusCode).toBe(409);
    expect(patch.json().error.code).toBe("AMENDMENT_REQUIRED");
    const put = await app.inject({ method: "PUT", url: `${BASE}/protocols/${protocolId}`, headers: bearer(platformToken), payload: { title: "edited in place" } });
    expect(put.statusCode).toBe(409);
    const read = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(platformToken) });
    expect(read.json().protocol.title).toBe("Fractions outcome measurement pilot");
  });

  it("an amendment after activation creates an auditable row, bumps the version and marks the protocol amended", async () => {
    const before = (await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(platformToken) })).json().protocol;
    const res = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/amendments`,
      headers: bearer(platformToken),
      payload: {
        expectedVersion: version,
        changes: [
          { path: "followUpWindows.0.to", after: "2026-04-15" },
          { path: "measures.1.assessmentVersion", after: "probe-v4" },
        ],
        reason: "follow-up window extended after a school closure; delayed probe re-versioned",
      },
    });
    expect(res.statusCode).toBe(200);
    const { protocol, amendment } = res.json();
    expect(protocol.status).toBe("amended");
    expect(protocol.version).toBe(version + 1);
    expect(protocol.followUpWindows[0].to).toBe("2026-04-15");
    expect(protocol.measures[1].assessmentVersion).toBe("probe-v4");
    expect(protocol.activatedDigest).toBe(before.activatedDigest);
    expect(amendment).toMatchObject({ protocolId, fromVersion: version, toVersion: version + 1, actorId: platformAdminId, actorRole: "PLATFORM_ADMIN" });
    expect(amendment.digestBefore).toBe(before.activatedDigest);
    expect(amendment.digestAfter).toMatch(/^[0-9a-f]{64}$/);
    expect(amendment.digestAfter).not.toBe(amendment.digestBefore);
    expect(amendment.changes).toEqual([
      { path: "followUpWindows.0.to", before: "2026-03-31", after: "2026-04-15" },
      { path: "measures.1.assessmentVersion", before: "probe-v3", after: "probe-v4" },
    ]);
    version = protocol.version;

    const read = await app.inject({ method: "GET", url: `${BASE}/protocols/${protocolId}`, headers: bearer(platformToken) });
    expect(read.json().amendments).toHaveLength(1);
    expect(read.json().amendments[0].id).toBe(amendment.id);

    // Only pre-declared fields are amendable, and a research study keeps its governance refs.
    const bad = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/amendments`, headers: bearer(platformToken), payload: { expectedVersion: version, changes: [{ path: "status", after: "closed" }], reason: "nope" } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.fields).toEqual(["changes[0].path"]);
    const dropRefs = await app.inject({ method: "POST", url: `${BASE}/protocols/${protocolId}/amendments`, headers: bearer(platformToken), payload: { expectedVersion: version, changes: [{ path: "governanceRefs.ethicsApprovalRef", after: "" }], reason: "nope" } });
    expect(dropRefs.statusCode).toBe(409);
    expect(dropRefs.json().error.code).toBe("GOVERNANCE_REFS_REQUIRED");
  });
});

describe.skipIf(SKIP)("F4-B8 — protocol list and guardian participation", () => {
  const key = `f4-${RUN}-b8`;

  it("limits protocol metadata to owners and active reviewers", async () => {
    const created = await app.inject({
      method: "POST",
      url: `${BASE}/protocols`,
      headers: bearer(platformToken),
      payload: protocolBody(key, { purpose: "operational_pilot" }),
    });
    expect(created.statusCode).toBe(201);
    const protocolId = created.json().protocol.id;
    const foreignCreated = await app.inject({
      method: "POST",
      url: `${BASE}/protocols`,
      headers: bearer(platformToken),
      payload: protocolBody(`${key}-foreign`, { tenantId: tenantB, purpose: "operational_pilot" }),
    });
    expect(foreignCreated.statusCode).toBe(201);
    const foreignProtocolId = foreignCreated.json().protocol.id;

    const platform = await app.inject({
      method: "GET",
      url: `${BASE}/protocols?tenantId=${tenantA}&purpose=operational_pilot&status=draft`,
      headers: bearer(platformToken),
    });
    expect(platform.statusCode).toBe(200);
    expect(platform.json().protocols).toMatchObject([{ id: protocolId, participantCount: 0, reviewerRole: null }]);
    expect(platform.body).not.toContain("pseudonym");

    const tenant = await app.inject({ method: "GET", url: `${BASE}/protocols?purpose=operational_pilot&status=draft`, headers: bearer(districtAToken) });
    expect(tenant.statusCode).toBe(200);
    expect(tenant.json().protocols.map((row: any) => row.id)).toContain(protocolId);
    expect(tenant.json().protocols.map((row: any) => row.id)).not.toContain(foreignProtocolId);
    const foreign = await app.inject({ method: "GET", url: `${BASE}/protocols`, headers: bearer(districtBToken) });
    expect(foreign.statusCode).toBe(200);
    expect(foreign.json().protocols.map((row: any) => row.id)).not.toContain(protocolId);
    expect(foreign.json().protocols.map((row: any) => row.id)).toContain(foreignProtocolId);
    const foreignTenant = await app.inject({ method: "GET", url: `${BASE}/protocols?tenantId=${tenantB}`, headers: bearer(districtAToken) });
    expect(foreignTenant.statusCode).toBe(403);
    const parent = await app.inject({ method: "GET", url: `${BASE}/protocols`, headers: bearer(parentToken) });
    expect(parent.statusCode).toBe(403);
    const sales = await app.inject({ method: "GET", url: `${BASE}/protocols`, headers: bearer(salesToken) });
    expect(sales.statusCode).toBe(403);
    const unassigned = await app.inject({
      method: "GET",
      url: `${BASE}/protocols?tenantId=${tenantA}&purpose=operational_pilot&status=draft`,
      headers: bearer(reviewerToken),
    });
    expect(unassigned.statusCode).toBe(200);
    expect(unassigned.json().protocols).toEqual([]);

    const assigned = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/reviewers`,
      headers: bearer(platformToken),
      payload: {
        reviewerUserId: reviewerId,
        reviewerRole: "independent_reviewer",
        independenceAttestation: { affiliation: "Independent", conflictsDeclared: [], attestedAt: "2026-02-01T00:00:00.000Z" },
      },
    });
    expect(assigned.statusCode).toBe(200);
    const reviewer = await app.inject({
      method: "GET",
      url: `${BASE}/protocols?tenantId=${tenantA}&purpose=operational_pilot&status=draft`,
      headers: bearer(reviewerToken),
    });
    expect(reviewer.statusCode).toBe(200);
    expect(reviewer.json().protocols).toMatchObject([{ id: protocolId, reviewerRole: "independent_reviewer" }]);
    await db.update(measurementReviewerAssignments)
      .set({ status: "ended", endedAt: new Date() })
      .where(eq(measurementReviewerAssignments.id, assigned.json().assignment.id));
    const revoked = await app.inject({
      method: "GET",
      url: `${BASE}/protocols?tenantId=${tenantA}&purpose=operational_pilot&status=draft`,
      headers: bearer(reviewerToken),
    });
    expect(revoked.statusCode).toBe(200);
    expect(revoked.json().protocols).toEqual([]);
  });

  it("returns only learner participation aggregates and withdraws idempotently", async () => {
    const created = await app.inject({
      method: "POST",
      url: `${BASE}/protocols`,
      headers: bearer(platformToken),
      payload: protocolBody(`${key}-participation`),
    });
    expect(created.statusCode).toBe(201);
    const protocolId = created.json().protocol.id;
    const activated = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/activate`,
      headers: bearer(platformToken),
      payload: { expectedVersion: 1 },
    });
    expect(activated.statusCode).toBe(200);
    const recorded = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/participants`,
      headers: bearer(platformToken),
      payload: { participants: [{ learnerId: exposedLearner, tenantId: tenantA, stage: "enrolled" }] },
    });
    expect(recorded.statusCode).toBe(200);
    const participantId = recorded.json().participants[0].participantId;
    const observation = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/observations`,
      headers: serviceHeaders("mastery-svc"),
      payload: {
        observations: [{
          participantId,
          measureId: "m1",
          window: "baseline",
          observationKey: `${key}:${participantId}:m1:baseline:one`,
          evidenceClass: "independent",
          assessmentVersion: "probe-v3",
          value: 0.91,
          accommodations: [],
          source: { kind: "probe", ref: "test" },
          observedAt: "2026-01-15T10:00:00.000Z",
        }],
      },
    });
    expect(observation.statusCode).toBe(200);

    const excludedProtocolResponse = await app.inject({
      method: "POST",
      url: `${BASE}/protocols`,
      headers: bearer(platformToken),
      payload: protocolBody(`${key}-excluded`, { purpose: "operational_pilot" }),
    });
    expect(excludedProtocolResponse.statusCode).toBe(201);
    const excludedProtocolId = excludedProtocolResponse.json().protocol.id;
    const excludedActivated = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${excludedProtocolId}/activate`,
      headers: bearer(platformToken),
      payload: { expectedVersion: 1 },
    });
    expect(excludedActivated.statusCode).toBe(200);
    const excludedRecorded = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${excludedProtocolId}/participants`,
      headers: bearer(platformToken),
      payload: {
        participants: [{
          learnerId: exposedLearner,
          tenantId: tenantA,
          stage: "eligible",
          exit: "excluded",
          exitReason: "operator-only exclusion note",
        }],
      },
    });
    expect(excludedRecorded.statusCode).toBe(200);
    const excludedParticipantId = excludedRecorded.json().participants[0].participantId;

    const draftProtocolResponse = await app.inject({
      method: "POST",
      url: `${BASE}/protocols`,
      headers: bearer(platformToken),
      payload: protocolBody(`${key}-draft`, { purpose: "operational_pilot" }),
    });
    expect(draftProtocolResponse.statusCode).toBe(201);
    const draftProtocolId = draftProtocolResponse.json().protocol.id;
    const draftRecorded = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${draftProtocolId}/participants`,
      headers: bearer(platformToken),
      payload: { participants: [{ learnerId: exposedLearner, tenantId: tenantA, stage: "eligible" }] },
    });
    expect(draftRecorded.statusCode).toBe(200);
    const draftParticipantId = draftRecorded.json().participants[0].participantId;

    const participation = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${exposedLearner}/participation`,
      headers: bearer(parentToken),
    });
    expect(participation.statusCode).toBe(200);
    const participant = participation.json().participants.find((row: any) => row.participantId === participantId);
    expect(participant).toMatchObject({
      participantId,
      protocol: {
        id: protocolId,
        title: "Fractions outcome measurement pilot",
        purpose: "research_study",
        status: "active",
        consentPurpose: "research_participation",
      },
      stage: "enrolled",
      observationCounts: [{ window: "baseline", evidenceClass: "independent", count: 1 }],
    });
    expect(participation.json().participants.map((row: any) => row.participantId)).not.toContain(draftParticipantId);
    expect(participation.json().participants.find((row: any) => row.participantId === excludedParticipantId)).toMatchObject({
      exit: "excluded",
      exitReason: null,
    });
    expect(participation.body).not.toContain("operator-only exclusion note");
    expect(participation.body).not.toContain(exposedLearner);
    expect(participation.body).not.toContain("pseudonym");
    const participationLeaves: unknown[] = [];
    JSON.parse(participation.body, (_k, v) => {
      if (typeof v === "number" || typeof v === "string") participationLeaves.push(v);
      return v;
    });
    expect(participationLeaves).not.toContain(0.91);
    expect(participationLeaves).not.toContain("0.91");

    const empty = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${emptyLearnerId}/participation`,
      headers: bearer(parentToken),
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.json().participants).toEqual([]);
    const otherLearnerParticipant = await app.inject({
      method: "POST",
      url: `${BASE}/protocols/${protocolId}/participants`,
      headers: bearer(platformToken),
      payload: { participants: [{ learnerId: emptyLearnerId, tenantId: tenantA, stage: "eligible" }] },
    });
    expect(otherLearnerParticipant.statusCode).toBe(200);
    const mismatch = await app.inject({
      method: "POST",
      url: `${BASE}/learners/${exposedLearner}/participation/${otherLearnerParticipant.json().participants[0].participantId}/withdraw`,
      headers: bearer(parentToken),
      payload: {},
    });
    expect(mismatch.statusCode).toBe(404);
    expect(mismatch.json().error.code).toBe("PARTICIPANT_NOT_FOUND");
    const unknown = await app.inject({
      method: "GET",
      url: `/api/research/measurement/learners/${randomUUID()}/participation`,
      headers: bearer(parentToken),
    });
    expect(unknown.statusCode).toBe(404);
    const foreign = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${foreignLearnerId}/participation`,
      headers: bearer(parentToken),
    });
    expect(foreign.statusCode).toBe(403);
    const foreignGuardian = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${exposedLearner}/participation`,
      headers: bearer(foreignGuardianToken),
    });
    expect(foreignGuardian.statusCode).toBe(403);
    const revokedGuardian = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${exposedLearner}/participation`,
      headers: bearer(revokedGuardianToken),
    });
    expect(revokedGuardian.statusCode).toBe(403);
    const stranger = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${exposedLearner}/participation`,
      headers: bearer(strangerToken),
    });
    expect(stranger.statusCode).toBe(403);

    const withdrawn = await app.inject({
      method: "POST",
      url: `${BASE}/learners/${exposedLearner}/participation/${participantId}/withdraw`,
      headers: bearer(parentToken),
      payload: { expectedVersion: 1, reason: "Family request" },
    });
    expect(withdrawn.statusCode).toBe(200);
    expect(withdrawn.json().participant).toMatchObject({
      exit: "withdrawn",
      exitReason: "guardian_withdrawal:Family request",
    });
    expect(withdrawn.json().participant.exitAt).toBeTruthy();
    const repeated = await app.inject({
      method: "POST",
      url: `${BASE}/learners/${exposedLearner}/participation/${participantId}/withdraw`,
      headers: bearer(parentToken),
      payload: { reason: "Different retry text" },
    });
    expect(repeated.statusCode).toBe(200);
    expect(repeated.json().participant.exitReason).toBe("guardian_withdrawal:Family request");
    const afterWithdrawal = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${exposedLearner}/participation`,
      headers: bearer(parentToken),
    });
    expect(afterWithdrawal.json().participants.find((row: any) => row.participantId === participantId).exitReason)
      .toBe("guardian_withdrawal:Family request");
    expect(afterWithdrawal.json().participants.find((row: any) => row.participantId === excludedParticipantId).exitReason).toBeNull();
    const observationsRemain = await db
      .select()
      .from(measurementObservations)
      .where(eq(measurementObservations.participantId, participantId));
    expect(observationsRemain).toHaveLength(1);

    await db.update(measurementParticipants)
      .set({ exit: "excluded", exitAt: new Date() })
      .where(eq(measurementParticipants.id, participantId));
    const otherExit = await app.inject({
      method: "POST",
      url: `${BASE}/learners/${exposedLearner}/participation/${participantId}/withdraw`,
      headers: bearer(parentToken),
      payload: {},
    });
    expect(otherExit.statusCode).toBe(409);
    expect(otherExit.json().error.code).toBe("ILLEGAL_TRANSITION");

    await db.update(users).set({ role: "TEACHER" }).where(eq(users.id, primaryParentId));
    const staleRole = await app.inject({
      method: "GET",
      url: `${BASE}/learners/${exposedLearner}/participation`,
      headers: bearer(parentToken),
    });
    expect(staleRole.statusCode).toBe(403);
    const staleWithdrawal = await app.inject({
      method: "POST",
      url: `${BASE}/learners/${exposedLearner}/participation/${participantId}/withdraw`,
      headers: bearer(parentToken),
      payload: {},
    });
    expect(staleWithdrawal.statusCode).toBe(403);
    await db.update(users).set({ role: "PARENT" }).where(eq(users.id, primaryParentId));
  });
});
