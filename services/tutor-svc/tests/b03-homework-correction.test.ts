/**
 * B03 (frontend audit F04) — homework correction, read and version contract
 * against the real routes + Postgres:
 *
 *   - upload creates immutable version 1 with a durable artifact;
 *   - correcting the subject keeps assignmentId AND artifactId, bumps the
 *     version, keeps the recognized questions, and rebinds the SAME
 *     learning-svc intake (no new generic intake);
 *   - stale expectedVersion → 409 stale_version; wrong learner → 403;
 *     unsupported upload subject → 422 with the supported list;
 *   - a duplicate correction with the same Idempotency-Key creates ONE
 *     version;
 *   - GET recognition reads without re-running OCR (the OCR stub counts);
 *   - cancel is recoverable: the artifact and version rows stay;
 *   - capabilities lists only what worksheet upload really supports.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;
let signJWT: any;
const realFetch = globalThis.fetch;
let ocrCalls = 0;
/** What the OCR stub reports as the page's subject (a test may change it). */
let ocrDetectedSubject: Record<string, unknown> = { subject: "MATH", confidence: 0.9 };

function stubFetch() {
  globalThis.fetch = (async (url: any, init?: any) => {
    const u = String(url);
    if (u.endsWith("/api/ai/homework/ocr")) {
      ocrCalls++;
      return new Response(
        JSON.stringify({
          problems: [{ number: 1, problem_text: "What is 2 + 2?" }],
          raw_text: "What is 2 + 2?",
          detected_subject: ocrDetectedSubject,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (u.endsWith("/api/ai/homework/adapt")) {
      return new Response("adaptation unavailable", { status: 503 });
    }
    return realFetch(url, init);
  }) as typeof fetch;
}

interface Seed { tenantId: string; learnerId: string; otherLearnerId: string; token: string }

async function seed(): Promise<Seed> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b03-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "B03 Parent", email: `b03-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "B03 Learner", email: `b03-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B03 Learner" } as any).returning();
  const [otherChild] = await db.insert(users).values({ tenantId: t.id, name: "B03 Other", email: `b03-o-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [other] = await db.insert(learners).values({ tenantId: t.id, userId: otherChild.id, parentId: parent.id, name: "B03 Other" } as any).returning();
  // Service-role token with the learner as subject: ownership passes and the
  // entitlement gate (covered by homework-upload-gate.test.ts) is bypassed,
  // keeping these proofs about the version contract itself.
  const token = await signJWT({ sub: learner.id, role: "service", tenantId: t.id }, "10m");
  return { tenantId: t.id, learnerId: learner.id, otherLearnerId: other.id, token };
}

async function upload(s: Seed, headers: Record<string, string> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/tutors/homework/upload",
    headers: { authorization: `Bearer ${s.token}`, ...headers },
    payload: { learnerId: s.learnerId, imageBase64: Buffer.from("fake-image").toString("base64"), mimeType: "image/png" },
  });
  return { status: res.statusCode, body: res.json() };
}

async function correct(s: Seed, assignmentId: string, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const res = await app.inject({
    method: "POST",
    url: `/api/tutors/homework/${assignmentId}/correction`,
    headers: { authorization: `Bearer ${s.token}`, ...headers },
    payload: { learnerId: s.learnerId, ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  const dbmod = await import("@aivo/db");
  db = dbmod.createDb(process.env.DATABASE_URL!);
  closeDb = dbmod.closeDb;
  stubFetch();
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify({ logger: false });
  registerHomeworkRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("upload creates version 1 with a durable artifact; recognition reads without OCR", { skip: SKIP }, async () => {
  const s = await seed();
  const up = await upload(s);
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
  assert.equal(up.body.assignment.version, 1);
  assert.ok(up.body.assignment.artifactId, "the uploaded page is stored as an artifact");
  const ocrAfterUpload = ocrCalls;
  const rec = await app.inject({
    method: "GET",
    url: `/api/tutors/homework/${up.body.assignment.id}/recognition?version=1`,
    headers: { authorization: `Bearer ${s.token}` },
  });
  assert.equal(rec.statusCode, 200);
  const recBody = rec.json();
  assert.equal(recBody.version, 1);
  assert.deepEqual(recBody.pages, [{ index: 0, status: "recognized" }]);
  assert.equal(recBody.questions.length, 1);
  assert.equal(recBody.subject, "MATH");
  assert.ok(recBody.provenance?.recognition?.engine, "recognition provenance names the OCR engine");
  assert.equal(ocrCalls, ocrAfterUpload, "the read re-ran NO OCR");
});

test("correcting the subject keeps assignmentId + artifactId, bumps version, keeps questions, rebinds the SAME intake", { skip: SKIP }, async () => {
  const s = await seed();
  const up = await upload(s);
  const assignmentId = up.body.assignment.id as string;
  const artifactId = up.body.assignment.artifactId as string;

  const c1 = await correct(s, assignmentId, { expectedVersion: 1, subject: "SCIENCE" }, { "idempotency-key": "b03-c1" });
  assert.equal(c1.status, 200, JSON.stringify(c1.body).slice(0, 300));
  assert.equal(c1.body.assignmentId, assignmentId, "same assignment");
  assert.equal(c1.body.version, 2, "new immutable version");
  assert.equal(c1.body.subject, "SCIENCE");
  assert.ok(c1.body.tutorSlug, "the corrected subject routes to a tutor");
  assert.equal(c1.body.recognition.questions.length, 1, "recognized questions carried");
  assert.ok(c1.body.intakeId, "the intake is rebound, not recreated");
  assert.ok(Array.isArray(c1.body.provenance.corrections) && c1.body.provenance.corrections.length === 1);

  const { homeworkAssignmentVersions, homeworkIntakes } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const versions = await db
    .select()
    .from(homeworkAssignmentVersions)
    .where(eq(homeworkAssignmentVersions.assignmentId, assignmentId));
  assert.equal(versions.length, 2, "v1 + v2, both immutable");
  const v1 = versions.find((v: any) => v.version === 1)!;
  const v2 = versions.find((v: any) => v.version === 2)!;
  assert.equal(v1.artifactId, artifactId, "v1 keeps the artifact");
  assert.equal(v2.artifactId, artifactId, "the correction keeps the SAME artifact");
  assert.equal(v1.subject, "MATH", "the original version is untouched");

  // Duplicate correction with the same key: replay, ONE new version only.
  const c1b = await correct(s, assignmentId, { expectedVersion: 1, subject: "SCIENCE" }, { "idempotency-key": "b03-c1" });
  assert.equal(c1b.status, 200);
  assert.equal(c1b.body.version, 2, "replayed, not re-applied");
  const versionsAfter = await db
    .select()
    .from(homeworkAssignmentVersions)
    .where(eq(homeworkAssignmentVersions.assignmentId, assignmentId));
  assert.equal(versionsAfter.length, 2, "a duplicate key created no third version");

  // A second REAL correction rebinds the SAME intake row.
  const c2 = await correct(s, assignmentId, { expectedVersion: 2, subject: "MATH", questionIndex: 0 }, { "idempotency-key": "b03-c2" });
  assert.equal(c2.status, 200);
  assert.equal(c2.body.intakeId, c1.body.intakeId, "one bound intake across corrections");
  const intakes = await db
    .select()
    .from(homeworkIntakes)
    .where(and(eq(homeworkIntakes.assignmentId, assignmentId), eq(homeworkIntakes.learnerId, s.learnerId)));
  assert.equal(intakes.length, 1, "no new generic intake");
  assert.equal(intakes[0].assignmentVersion, 3);
  assert.deepEqual(c2.body.selectedProblem ?? c2.body.recognition.selectedProblem ?? null, c2.body.selectedProblem ?? null);
});

test("stale version → 409; wrong learner → 403; unsupported upload subject → 422", { skip: SKIP }, async () => {
  const s = await seed();
  const up = await upload(s);
  const assignmentId = up.body.assignment.id as string;
  await correct(s, assignmentId, { expectedVersion: 1, subject: "ELA" });

  const stale = await correct(s, assignmentId, { expectedVersion: 1, subject: "MATH" });
  assert.equal(stale.status, 409, JSON.stringify(stale.body));
  assert.equal(stale.body.code, "stale_version");
  assert.equal(stale.body.currentVersion, 2);

  const wrong = await app.inject({
    method: "POST",
    url: `/api/tutors/homework/${assignmentId}/correction`,
    headers: { authorization: `Bearer ${s.token}` },
    payload: { learnerId: s.otherLearnerId, expectedVersion: 2, subject: "MATH" },
  });
  assert.equal(wrong.statusCode, 403);

  const musicSupported = await correct(s, assignmentId, { expectedVersion: 2, subject: "MUSIC" });
  assert.equal(musicSupported.status, 200, "BH01: MUSIC now routes to Cadence (ADDON_TUTOR_ARTS)");

  const unsupported = await correct(s, assignmentId, { expectedVersion: 3, subject: "ASTROLOGY" });
  assert.equal(unsupported.status, 422);
  assert.equal(unsupported.body.code, "subject_not_supported_for_upload");
  const { CANONICAL_UPLOAD_SUBJECTS } = await import("../src/routes/homework.js");
  assert.deepEqual(unsupported.body.supportedSubjects, [...CANONICAL_UPLOAD_SUBJECTS]);
});

test("cancel is recoverable: artifact and versions stay; a correction revives the assignment", { skip: SKIP }, async () => {
  const s = await seed();
  const up = await upload(s);
  const assignmentId = up.body.assignment.id as string;
  const cancel = await app.inject({
    method: "POST",
    url: `/api/tutors/homework/${assignmentId}/cancel`,
    headers: { authorization: `Bearer ${s.token}` },
  });
  assert.equal(cancel.statusCode, 200);
  assert.equal(cancel.json().status, "CANCELLED");
  assert.equal(cancel.json().artifactId, up.body.assignment.artifactId, "the artifact is kept");
  const { homeworkArtifacts, homeworkAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [artifact] = await db.select().from(homeworkArtifacts).where(eq(homeworkArtifacts.id, up.body.assignment.artifactId));
  assert.ok(artifact, "artifact row survives cancel");
  const revive = await correct(s, assignmentId, { expectedVersion: 1, subject: "MATH" });
  assert.equal(revive.status, 200);
  const [row] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, assignmentId));
  assert.equal(row.status, "READY", "a correction recovers a cancelled assignment");
  assert.equal(row.cancelledAt, null);
});

test("capabilities lists only what worksheet upload really supports", { skip: SKIP }, async () => {
  const s = await seed();
  const res = await app.inject({
    method: "GET",
    url: `/api/tutors/homework/capabilities?learnerId=${s.learnerId}`,
    headers: { authorization: `Bearer ${s.token}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  const { CANONICAL_UPLOAD_SUBJECTS } = await import("../src/routes/homework.js");
  assert.deepEqual(body.uploadSubjects, [...CANONICAL_UPLOAD_SUBJECTS]);
  assert.equal(body.uploadSubjects.length, 16);
  assert.ok(body.typedSubjects.includes("OTHER"));
  assert.equal(body.multiPage, false);
  assert.equal(body.maxPages, 1);
});

test("a duplicate UPLOAD with the same Idempotency-Key creates one assignment and runs OCR once", { skip: SKIP }, async () => {
  const s = await seed();
  const before = ocrCalls;
  const first = await upload(s, { "idempotency-key": "b03-up-1" });
  const second = await upload(s, { "idempotency-key": "b03-up-1" });
  assert.equal(first.body.assignment.id, second.body.assignment.id, "same assignment replayed");
  assert.equal(ocrCalls, before + 1, "OCR ran exactly once");
});

test("an unresolved or low-confidence subject is stored and reported as unresolved, never as math; the learner's pick resolves it", { skip: SKIP }, async () => {
  const s = await seed();
  // ai-svc homework-subject-detector/2 abstains: OTHER, resolved false, a candidate.
  ocrDetectedSubject = { subject: "OTHER", confidence: 0.25, resolved: false, candidate: "GEOGRAPHY" };
  // An older ai-svc with no `resolved` field: a weak MATH guess below the threshold.
  const weakOldGuess = { subject: "MATH", confidence: 0.08 };
  try {
    for (const detected of [ocrDetectedSubject, weakOldGuess]) {
      ocrDetectedSubject = detected;
      const up = await upload(s);
      assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 300));
      assert.equal(up.body.assignment.detectedSubject, "OTHER");
      assert.equal(up.body.assignment.subject, "other");
      assert.equal(up.body.assignment.subjectResolution.state, "unresolved");
      assert.equal(up.body.assignment.subjectResolution.subjectId, null);
      const rec = await app.inject({
        method: "GET",
        url: `/api/tutors/homework/${up.body.assignment.id}/recognition?version=1`,
        headers: { authorization: `Bearer ${s.token}` },
      });
      assert.equal(rec.json().subject, "OTHER");
      const { homeworkAssignmentVersions } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [v1] = await db
        .select()
        .from(homeworkAssignmentVersions)
        .where(eq(homeworkAssignmentVersions.assignmentId, up.body.assignment.id));
      assert.equal(v1.subject, "OTHER");
      assert.equal(v1.tutorSku, null, "no tutor is routed for an unresolved subject");
    }
    ocrDetectedSubject = { subject: "OTHER", confidence: 0.25, resolved: false, candidate: "GEOGRAPHY" };
    const up = await upload(s);
    assert.equal(up.body.assignment.subjectResolution.candidateSubjectId, "geography");
    const fixed = await correct(s, up.body.assignment.id, { expectedVersion: 1, subject: "GEOGRAPHY" });
    assert.equal(fixed.status, 200, JSON.stringify(fixed.body).slice(0, 300));
    assert.equal(fixed.body.subject, "GEOGRAPHY");
  } finally {
    ocrDetectedSubject = { subject: "MATH", confidence: 0.9 };
  }
});
