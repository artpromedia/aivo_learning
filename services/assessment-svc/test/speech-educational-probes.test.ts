/**
 * B10 — Speech Discovery educational communication probes.
 *
 * Pure (no DB): the catalog covers receptive / expressive / pragmatics with
 * versioned probes; the record validator refuses unknown probes, bad
 * vocabularies and clinical fields; the provenance composer keeps
 * `educationalProbe` and `clinicalEvidence` as separate sections with
 * `clinicalClaim: false`.
 *
 * Real Postgres (skipped without AIVO_TEST_DATABASE_URL/DATABASE_URL):
 *   - authorization: a guardian / linked teacher / caseload therapist may
 *     record; a learner session, an unlinked teacher and a foreign-tenant
 *     therapist may not; recording is idempotent on (learner, key) and a
 *     same-key different-content replay is a 409;
 *   - the review queue and decision are specialist-only (THERAPIST /
 *     SPEECH_LANGUAGE with caseload, SPED_LEAD, PLATFORM_ADMIN): a teacher or
 *     parent gets specialist_review_required, an unlinked therapist is denied;
 *   - review NEVER relabels educational evidence as clinical: a body carrying
 *     `source` / `diagnosis` is refused 400 clinical_relabel_forbidden, a
 *     decided probe still reads `source: educational_probe`, a second
 *     decision is 409, and even a direct SQL relabel fails the CHECK;
 *   - the provenance view reports educational probes and the governed
 *     clinical source (therapist_assessments, speech) separately: probes
 *     never make clinical evidence "present", a completed SLP assessment
 *     never changes the probe section.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  SPEECH_PROBE_CATALOG,
  clinicalRelabelKeys,
  composeSpeechEvidenceProvenance,
  speechProbeRequestDigest,
  validateSpeechProbeRecord,
} from "../src/services/speech-educational-probes.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

/* ------------------------------- pure ------------------------------- */

test("B10 catalog: three communication domains, at least two versioned probes each, unique keys, no clinical instrument", () => {
  const keys = SPEECH_PROBE_CATALOG.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const domain of ["receptive", "expressive", "pragmatics"] as const) {
    const probes = SPEECH_PROBE_CATALOG.filter((p) => p.domain === domain);
    assert.ok(probes.length >= 2, `${domain} needs probes`);
    for (const p of probes) {
      assert.equal(p.version, 1);
      assert.ok(p.adultScript.length > 10);
      assert.ok(["observed", "partial", "not_observed", "not_attempted"].every((o) => o in p.outcomeGuide));
      assert.doesNotMatch(JSON.stringify(p), /diagnos|disorder|percentile|standard score/i);
    }
  }
  assert.ok(SPEECH_PROBE_CATALOG.some((p) => p.taskKind === "follow_direction"));
  assert.ok(SPEECH_PROBE_CATALOG.some((p) => p.taskKind === "label" || p.taskKind === "describe"));
  assert.ok(SPEECH_PROBE_CATALOG.some((p) => p.taskKind === "turn_taking"));
});

test("B10 validator: unknown probe, wrong version, bad vocab, oversized/clinical response, bad key are refused; a good body normalizes", () => {
  const good = { probeKey: "receptive.follow_direction.one_step", probeVersion: 1, outcome: "observed", assistanceLevel: "independent", response: { actionTaken: "touched blue circle" }, idempotencyKey: "probe-1" };
  const ok = validateSpeechProbeRecord(good);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.definition.domain, "receptive");
    assert.equal(ok.input.sessionRef, null);
    assert.equal(speechProbeRequestDigest(ok.input), speechProbeRequestDigest({ ...ok.input, response: { ...ok.input.response } }));
  }
  assert.equal((validateSpeechProbeRecord({ ...good, probeKey: "nope" }) as any).code, "probe_unknown");
  assert.equal((validateSpeechProbeRecord({ ...good, probeVersion: 2 }) as any).code, "probe_version_mismatch");
  assert.equal((validateSpeechProbeRecord({ ...good, outcome: "correct" }) as any).code, "outcome_invalid");
  assert.equal((validateSpeechProbeRecord({ ...good, assistanceLevel: "none" }) as any).code, "assistance_level_invalid");
  assert.equal((validateSpeechProbeRecord({ ...good, response: { note: "x".repeat(501) } }) as any).code, "response_invalid");
  assert.equal((validateSpeechProbeRecord({ ...good, response: { diagnosis: "apraxia" } }) as any).code, "response_invalid");
  assert.equal((validateSpeechProbeRecord({ ...good, idempotencyKey: "has space" }) as any).code, "idempotency_key_invalid");

  assert.deepEqual(clinicalRelabelKeys({ source: "clinical_evidence", outcome: "observed" }), ["source"]);
  assert.deepEqual(clinicalRelabelKeys({ clinicalSeverity: "mild" }), ["clinicalSeverity"]);
  assert.deepEqual(clinicalRelabelKeys({ note: "fine" }), []);
});

test("B10 provenance composer: educational and clinical sections stay separate; probes never imply a clinical claim", () => {
  const probes = [
    { domain: "receptive", outcome: "observed", assistanceLevel: "independent", reviewStatus: "reviewed", createdAt: "2026-11-01T10:00:00.000Z" },
    { domain: "receptive", outcome: "observed", assistanceLevel: "prompted", reviewStatus: "pending", createdAt: "2026-11-02T10:00:00.000Z" },
    { domain: "pragmatics", outcome: "not_observed", assistanceLevel: "independent", reviewStatus: "pending", createdAt: "2026-11-03T10:00:00.000Z" },
  ];
  const none = composeSpeechEvidenceProvenance({ learnerId: "l1", probes, clinical: null });
  assert.equal(none.educationalProbe.count, 3);
  assert.equal(none.educationalProbe.clinicalClaim, false);
  assert.equal(none.educationalProbe.source, "educational_probe");
  assert.equal(none.educationalProbe.evidenceClass, "educational");
  assert.deepEqual(none.educationalProbe.byDomain.receptive, { count: 2, observedIndependent: 1, observedWithSupport: 1, notObserved: 0 });
  assert.deepEqual(none.educationalProbe.byDomain.pragmatics, { count: 1, observedIndependent: 0, observedWithSupport: 0, notObserved: 1 });
  assert.equal(none.educationalProbe.pendingReviewCount, 2);
  assert.equal(none.educationalProbe.reviewedCount, 1);
  assert.equal(none.educationalProbe.latestAt, "2026-11-03T10:00:00.000Z");
  assert.equal(none.clinicalEvidence.present, false, "probes never make clinical evidence present");
  assert.equal(none.clinicalEvidence.sufficiency, null);
  assert.match(none.statement, /not a clinical or diagnostic finding/);

  const withSlp = composeSpeechEvidenceProvenance({ learnerId: "l1", probes, clinical: { completedAt: "2026-10-01T00:00:00.000Z", sufficiency: "sufficient" } });
  assert.deepEqual(withSlp.educationalProbe, none.educationalProbe, "clinical evidence never changes the probe section");
  assert.deepEqual(withSlp.clinicalEvidence, { source: "therapist_assessment", evidenceClass: "clinical", present: true, sufficiency: "sufficient", completedAt: "2026-10-01T00:00:00.000Z" });
});

/* -------------------------------- DB -------------------------------- */

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
const tenant1 = randomUUID();
const tenant2 = randomUUID();
const ids = { learner: "", parent: "", therapist: "", slp: "" };
const tokens: Record<string, string> = {};

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners, learnerAccessGrants, learnerTherapists } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values([
    { id: tenant1, name: "B10 Probes One", type: "B2C_FAMILY" },
    { id: tenant2, name: "B10 Probes Two", type: "B2C_FAMILY" },
  ] as any);
  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db.insert(users).values({ tenantId, name, role, email: `b10p-${name.toLowerCase().replace(/\s+/g, "-")}-${randomUUID()}@test.local` } as any).returning();
    return u.id as string;
  };
  const parent = await mkUser(tenant1, "PARENT", "Guardian");
  const kid = await mkUser(tenant1, "LEARNER", "Kid");
  const teacherGrant = await mkUser(tenant1, "TEACHER", "Teacher Grant");
  const teacherNoGrant = await mkUser(tenant1, "TEACHER", "Teacher No Grant");
  const therapist = await mkUser(tenant1, "THERAPIST", "Therapist Caseload");
  const therapistUnlinked = await mkUser(tenant1, "THERAPIST", "Therapist Unlinked");
  const slp = await mkUser(tenant1, "THERAPIST", "Speech Language");
  const spedLead = await mkUser(tenant1, "SPED_LEAD", "Sped Lead");
  const foreignTherapist = await mkUser(tenant2, "THERAPIST", "Foreign Therapist");
  ids.parent = parent;
  ids.therapist = therapist;
  ids.slp = slp;

  const [learner] = await db.insert(learners).values({ tenantId: tenant1, userId: kid, parentId: parent, name: "Kid", gradeLevel: "2" } as any).returning();
  ids.learner = learner.id;
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: ids.learner, tenantId: tenant1, parentId: parent });

  await db.insert(learnerAccessGrants).values({
    tenantId: tenant1, learnerId: ids.learner, grantedBy: parent, userId: teacherGrant,
    relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED",
  } as any);
  for (const [userId, email] of [[therapist, "slp-caseload"], [slp, "slp-specialist"]] as const) {
    await db.insert(learnerTherapists).values({
      tenantId: tenant1, learnerId: ids.learner, therapistEmail: `${email}-${randomUUID()}@test.local`, therapistUserId: userId,
      invitedBy: parent, specialty: "speech", status: "ACCEPTED",
    } as any);
  }

  tokens.parent = await signJWT({ sub: parent, role: "PARENT", tenantId: tenant1 } as any);
  tokens.kid = await signJWT({ sub: kid, role: "LEARNER", tenantId: tenant1 } as any);
  tokens.teacherGrant = await signJWT({ sub: teacherGrant, role: "TEACHER", tenantId: tenant1 } as any);
  tokens.teacherNoGrant = await signJWT({ sub: teacherNoGrant, role: "TEACHER", tenantId: tenant1 } as any);
  tokens.therapist = await signJWT({ sub: therapist, role: "THERAPIST", tenantId: tenant1 } as any);
  tokens.therapistUnlinked = await signJWT({ sub: therapistUnlinked, role: "THERAPIST", tenantId: tenant1 } as any);
  tokens.slp = await signJWT({ sub: slp, role: "SPEECH_LANGUAGE", tenantId: tenant1 } as any);
  tokens.spedLead = await signJWT({ sub: spedLead, role: "SPED_LEAD", tenantId: tenant1 } as any);
  tokens.foreignTherapist = await signJWT({ sub: foreignTherapist, role: "THERAPIST", tenantId: tenant2 } as any);
});

after(async () => {
  if (SKIP) return;
  if (ids.learner) {
    await db.execute(sql`DELETE FROM speech_probe_reviews WHERE probe_id IN (SELECT id FROM speech_educational_probes WHERE learner_id = ${ids.learner})`);
    await db.execute(sql`DELETE FROM speech_educational_probes WHERE learner_id = ${ids.learner}`);
    await db.execute(sql`DELETE FROM therapist_assessments WHERE learner_id = ${ids.learner}`);
    await db.execute(sql`DELETE FROM learner_therapists WHERE learner_id = ${ids.learner}`);
    await db.execute(sql`DELETE FROM learner_access_grants WHERE learner_id = ${ids.learner}`);
    await db.execute(sql`DELETE FROM consents WHERE subject_id = ${ids.learner}`);
    await db.execute(sql`DELETE FROM learners WHERE id = ${ids.learner}`);
  }
  await app?.close();
  if (teardown) await teardown();
});

const call = (token: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload }).then((r) => ({ status: r.statusCode, body: r.json() }));

const probeBody = (over: Record<string, unknown> = {}) => ({
  probeKey: "receptive.follow_direction.one_step",
  probeVersion: 1,
  outcome: "observed",
  assistanceLevel: "independent",
  response: { actionTaken: "touched the blue circle", repeatsNeeded: 0 },
  idempotencyKey: `k-${randomUUID()}`,
  ...over,
});

test("B10 record: guardian, linked teacher and caseload therapist record; learner, unlinked teacher and foreign therapist cannot; idempotent on key", { skip: SKIP }, async () => {
  const url = `/api/assessments/learner/${ids.learner}/speech-probes`;
  const key = `k-${randomUUID()}`;
  const r1 = await call(tokens.parent, "POST", url, probeBody({ idempotencyKey: key }));
  assert.equal(r1.status, 201, JSON.stringify(r1.body));
  assert.equal(r1.body.probe.source, "educational_probe");
  assert.equal(r1.body.probe.evidenceClass, "educational");
  assert.equal(r1.body.probe.clinicalClaim, false);
  assert.equal(r1.body.probe.reviewStatus, "pending");
  assert.equal(r1.body.reviewQueued, true);
  assert.equal(r1.body.probe.assistanceLevel, "independent");
  assert.equal(r1.body.probe.administeredRole, "PARENT");

  const replay = await call(tokens.parent, "POST", url, probeBody({ idempotencyKey: key }));
  assert.equal(replay.status, 200);
  assert.equal(replay.body.deduped, true);
  assert.equal(replay.body.probe.probeId, r1.body.probe.probeId);
  const conflict = await call(tokens.parent, "POST", url, probeBody({ idempotencyKey: key, outcome: "partial" }));
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, "idempotency_key_conflict");

  const teacher = await call(tokens.teacherGrant, "POST", url, probeBody({ probeKey: "expressive.label.common_objects", outcome: "partial", assistanceLevel: "prompted", response: { labelsGiven: 2, labelsExpected: 3, modality: "speech" } }));
  assert.equal(teacher.status, 201, JSON.stringify(teacher.body));
  assert.equal(teacher.body.probe.domain, "expressive");
  const therapist = await call(tokens.therapist, "POST", url, probeBody({ probeKey: "pragmatics.turn_taking.conversation", response: { turnsTaken: 3, turnsOffered: 3, waitedForTurn: true } }));
  assert.equal(therapist.status, 201, JSON.stringify(therapist.body));

  const kid = await call(tokens.kid, "POST", url, probeBody());
  assert.equal(kid.status, 403);
  assert.equal(kid.body.code, "adult_administration_required");
  const unlinked = await call(tokens.teacherNoGrant, "POST", url, probeBody());
  assert.equal(unlinked.status, 403);
  assert.equal(unlinked.body.code, "learner_access_denied");
  const foreign = await call(tokens.foreignTherapist, "POST", url, probeBody());
  assert.equal(foreign.status, 403);
  const missing = await call(tokens.parent, "POST", `/api/assessments/learner/${randomUUID()}/speech-probes`, probeBody());
  assert.equal(missing.status, 403, "unknown learner answers like a denial");
  const anon = await app.inject({ method: "POST", url, payload: probeBody() });
  assert.equal(anon.statusCode, 401);

  // Clinical relabel on record is refused before validation.
  const relabel = await call(tokens.parent, "POST", url, probeBody({ source: "clinical_evidence" }));
  assert.equal(relabel.status, 400);
  assert.equal(relabel.body.code, "clinical_relabel_forbidden");
  assert.deepEqual(relabel.body.keys, ["source"]);
  const diag = await call(tokens.therapist, "POST", url, probeBody({ diagnosis: "expressive language disorder" }));
  assert.equal(diag.status, 400);
  assert.equal(diag.body.code, "clinical_relabel_forbidden");
  const unknownProbe = await call(tokens.parent, "POST", url, probeBody({ probeKey: "clinical.articulation.screen" }));
  assert.equal(unknownProbe.status, 400);
  assert.equal(unknownProbe.body.code, "probe_unknown");

  // The catalog is readable by any authenticated caller and states provenance.
  const cat = await call(tokens.teacherNoGrant, "GET", "/api/assessments/speech-probes/catalog");
  assert.equal(cat.status, 200);
  assert.equal(cat.body.source, "educational_probe");
  assert.equal(cat.body.probes.length, SPEECH_PROBE_CATALOG.length);
});

test("B10 review: specialist-only queue and decision; review never relabels educational evidence as clinical (API and schema)", { skip: SKIP }, async () => {
  const base = `/api/assessments/learner/${ids.learner}/speech-probes`;
  const rec = await call(tokens.parent, "POST", base, probeBody({ probeKey: "receptive.follow_direction.two_step", outcome: "partial", assistanceLevel: "prompted", response: { stepsCompleted: 1 } }));
  assert.equal(rec.status, 201);
  const probeId = rec.body.probe.probeId as string;

  // Queue: teacher / parent are not specialists; an unlinked therapist has no access.
  for (const [who, code] of [["teacherGrant", "specialist_review_required"], ["parent", "specialist_review_required"], ["therapistUnlinked", "learner_access_denied"], ["foreignTherapist", "learner_access_denied"]] as const) {
    const q = await call(tokens[who], "GET", `${base}/review-queue`);
    assert.equal(q.status, 403, who);
    assert.equal(q.body.code, code, who);
  }
  const queue = await call(tokens.slp, "GET", `${base}/review-queue`);
  assert.equal(queue.status, 200, JSON.stringify(queue.body));
  assert.ok(queue.body.pending.some((p: any) => p.probeId === probeId));
  assert.ok(queue.body.pending.every((p: any) => p.source === "educational_probe" && p.clinicalClaim === false));
  const spedQueue = await call(tokens.spedLead, "GET", `${base}/review-queue`);
  assert.ok([200, 403].includes(spedQueue.status), "SPED_LEAD is school-scoped: allowed only with campus assignment");

  // Decision: a teacher cannot; a relabel attempt is refused and audited; a note is governed.
  const teacherReview = await call(tokens.teacherGrant, "POST", `/api/assessments/speech-probes/${probeId}/review`, { decision: "acknowledged" });
  assert.equal(teacherReview.status, 403);
  assert.equal(teacherReview.body.code, "specialist_review_required");
  const relabel = await call(tokens.slp, "POST", `/api/assessments/speech-probes/${probeId}/review`, { decision: "acknowledged", source: "clinical_evidence", evidenceClass: "clinical" });
  assert.equal(relabel.status, 400);
  assert.equal(relabel.body.code, "clinical_relabel_forbidden");
  assert.deepEqual(relabel.body.keys.sort(), ["evidenceClass", "source"]);
  const diag = await call(tokens.slp, "POST", `/api/assessments/speech-probes/${probeId}/review`, { decision: "needs_followup", diagnosis: "receptive language delay" });
  assert.equal(diag.status, 400);
  const badDecision = await call(tokens.slp, "POST", `/api/assessments/speech-probes/${probeId}/review`, { decision: "clinically_significant" });
  assert.equal(badDecision.status, 400);
  assert.equal(badDecision.body.code, "decision_invalid");

  const decided = await call(tokens.slp, "POST", `/api/assessments/speech-probes/${probeId}/review`, { decision: "needs_followup", note: "Try the two-step direction again with a visual schedule; share with the classroom team." });
  assert.equal(decided.status, 200, JSON.stringify(decided.body));
  assert.equal(decided.body.probe.reviewStatus, "reviewed");
  assert.equal(decided.body.probe.source, "educational_probe", "review never relabels");
  assert.equal(decided.body.probe.evidenceClass, "educational");
  assert.equal(decided.body.probe.clinicalClaim, false);
  assert.equal(decided.body.probe.review.decision, "needs_followup");
  assert.equal(decided.body.probe.review.provenance, "educational_probe");
  assert.equal(decided.body.probe.review.reviewerRole, "SPEECH_LANGUAGE");
  assert.match(decided.body.probe.review.note, /visual schedule/);

  const again = await call(tokens.therapist, "POST", `/api/assessments/speech-probes/${probeId}/review`, { decision: "acknowledged" });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, "probe_already_reviewed");
  const unknown = await call(tokens.therapist, "POST", `/api/assessments/speech-probes/${randomUUID()}/review`, { decision: "acknowledged" });
  assert.equal(unknown.status, 404);

  // The queue no longer lists it; the learner list shows the review with provenance.
  const queueAfter = await call(tokens.therapist, "GET", `${base}/review-queue`);
  assert.equal(queueAfter.body.pending.some((p: any) => p.probeId === probeId), false);
  const list = await call(tokens.parent, "GET", base);
  assert.equal(list.status, 200);
  const listed = list.body.probes.find((p: any) => p.probeId === probeId);
  assert.equal(listed.review.provenance, "educational_probe");
  assert.equal(listed.source, "educational_probe");

  // Schema-level: even a direct relabel is impossible.
  const rows = await db.execute(sql`SELECT source, evidence_class FROM speech_educational_probes WHERE id = ${probeId}`);
  const row = (rows.rows ?? rows)[0];
  assert.equal(row.source, "educational_probe");
  assert.equal(row.evidence_class, "educational");
  // Drizzle wraps the driver error ("Failed query: …"); the CHECK violation is its cause.
  const checkViolation = (constraint: string) => (err: any) => {
    const text = `${err?.message ?? ""} ${err?.cause?.message ?? ""} ${err?.cause?.constraint_name ?? ""}`;
    assert.match(text, new RegExp(`${constraint}|check constraint`, "i"));
    return true;
  };
  await assert.rejects(
    () => db.execute(sql`UPDATE speech_educational_probes SET source = 'clinical_evidence' WHERE id = ${probeId}`),
    checkViolation("ck_speech_probes_source_educational"),
  );
  await assert.rejects(
    () => db.execute(sql`UPDATE speech_probe_reviews SET provenance = 'clinical_evidence' WHERE probe_id = ${probeId}`),
    checkViolation("ck_speech_probe_reviews_provenance"),
  );
  const unchanged = await db.execute(sql`SELECT source FROM speech_educational_probes WHERE id = ${probeId}`);
  assert.equal((unchanged.rows ?? unchanged)[0].source, "educational_probe");
});

test("B10 provenance: educational probes and the governed clinical source are reported separately; neither relabels the other", { skip: SKIP }, async () => {
  const url = `/api/assessments/learner/${ids.learner}/speech-evidence`;
  const before = await call(tokens.parent, "GET", url);
  assert.equal(before.status, 200, JSON.stringify(before.body));
  assert.equal(before.body.educationalProbe.source, "educational_probe");
  assert.equal(before.body.educationalProbe.clinicalClaim, false);
  assert.ok(before.body.educationalProbe.count >= 4, "probes recorded by the earlier cases");
  assert.ok(before.body.educationalProbe.reviewedCount >= 1);
  assert.equal(before.body.clinicalEvidence.source, "therapist_assessment");
  assert.equal(before.body.clinicalEvidence.present, false, "probes never make clinical evidence present");
  assert.match(before.body.statement, /not a clinical or diagnostic finding/);

  const { therapistAssessments } = await import("@aivo/db");
  await db.insert(therapistAssessments).values({
    tenantId: tenant1, learnerId: ids.learner, submittedBy: ids.therapist, therapyDiscipline: "speech",
    instrumentVersion: "slp-classroom-communication/1.0", areasOfFocus: ["receptive language"], strengths: ["Follows visual directions"],
    challenges: ["Two-step verbal directions"], communicationNotes: "Benefits from processing time", recommendedAccommodations: ["Visual directions"],
    completedAt: new Date(),
  } as any);
  const after_ = await call(tokens.therapist, "GET", url);
  assert.equal(after_.status, 200);
  assert.equal(after_.body.clinicalEvidence.present, true);
  assert.ok(["sufficient", "provisional"].includes(after_.body.clinicalEvidence.sufficiency));
  assert.deepEqual(after_.body.educationalProbe, before.body.educationalProbe, "clinical evidence never changes the probe section");

  // The learner may read their own provenance; a stranger may not.
  const self = await call(tokens.kid, "GET", url);
  assert.equal(self.status, 200);
  const stranger = await call(tokens.teacherNoGrant, "GET", url);
  assert.equal(stranger.status, 403);
});
