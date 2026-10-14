import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { ALL_SUBJECT_IDS } from "../../../packages/billing-entitlements/src/subjects.js";

const URL = dbSuiteDatabaseUrl();
const skip = !URL;
let db: any, app: any, token: string, parentToken: string;
const tenant = randomUUID(),
  user = randomUUID(),
  parent = randomUUID(),
  learner = randomUUID(),
  revision = randomUUID(),
  consent = randomUUID(),
  source = randomUUID(),
  version = randomUUID(),
  unit = randomUUID(),
  objective = randomUUID();
async function records(q: any) {
  const r = await db.execute(q);
  return Array.isArray(r) ? r : (r.rows ?? []);
}
const headers = () => ({ authorization: `Bearer ${token}` });
const start = (sessionId: string) =>
  app.inject({
    method: "POST",
    url: "/api/assessment/subject-entry",
    headers: headers(),
    payload: { sessionId },
  });
const respond = (
  id: string,
  payload = {
    work: "I would start by describing a pattern.",
    assistance: "independent",
  },
) =>
  app.inject({
    method: "POST",
    url: `/api/assessment/subject-entry/${id}/respond`,
    headers: headers(),
    payload,
  });

before(async () => {
  if (!URL) return;
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const Fastify = (await import("fastify")).default;
  const { registerSubjectEntryDiagnosticRoutes } = await import(
    "../src/routes/subject-entry-diagnostic.js"
  );
  const { registerAssessmentRoutes } = await import(
    "../src/routes/assessments.js"
  );
  const { registerFamilyLearningProfileRoutes } = await import(
    "../src/routes/family-learning-profile.js"
  );
  const { registerLearnerAdaptiveProfileRoutes } = await import(
    "../src/routes/learner-adaptive-profile.js"
  );
  const { registerBaselineRunRoutes } = await import("../src/routes/baseline-run.js");
  db = createDb(URL);
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerSubjectEntryDiagnosticRoutes(app);
  await registerAssessmentRoutes(app);
  await registerFamilyLearningProfileRoutes(app);
  await registerLearnerAdaptiveProfileRoutes(app);
  await registerBaselineRunRoutes(app);
  await app.ready();
  await db.execute(
    sql`INSERT INTO tenants(id,name,type) VALUES(${tenant},'SYNTHETIC entry fixture','B2C_FAMILY')`,
  );
  await db.execute(
    sql`INSERT INTO users(id,tenant_id,name,role) VALUES(${user},${tenant},'Fixture learner','LEARNER'),(${parent},${tenant},'Fixture parent','PARENT')`,
  );
  await db.execute(
    sql`INSERT INTO learners(id,tenant_id,user_id,parent_id,name,grade_level) VALUES(${learner},${tenant},${user},${parent},'SYNTHETIC learner','3')`,
  );
  await db.execute(
    sql`INSERT INTO learner_adaptive_profiles(id,tenant_id,learner_id,enrolled_grade,target_curriculum_grade,review_status,academic_placements) VALUES(${revision},${tenant},${learner},'3','3','approved','{"math":{"currentIndependentLevel":"5"}}'::jsonb)`,
  );
  await db.execute(
    sql`INSERT INTO consents(id,tenant_id,subject_id,consent_type,granted,purpose) VALUES(${consent},${tenant},${learner},'child_data_collection',true,'runtime-personalization')`,
  );
  await db.execute(
    sql`INSERT INTO curriculum_sources(id,tenant_id,authority_type,authority_name,source_type,verification_status) VALUES(${source},${tenant},'platform','SYNTHETIC test source','authored','verified')`,
  );
  await db.execute(
    sql`INSERT INTO curriculum_versions(id,source_id,tenant_id,title,subject,grade_level,status,created_by) VALUES(${version},${source},${tenant},'SYNTHETIC test curriculum','science','3','PUBLISHED',${parent})`,
  );
  await db.execute(
    sql`INSERT INTO curriculum_version_units(id,version_id,order_index,title) VALUES(${unit},${version},0,'SYNTHETIC unit')`,
  );
  await db.execute(
    sql`INSERT INTO curriculum_unit_objectives(id,unit_id,order_index,objective_text) VALUES(${objective},${unit},0,'Explain a pattern using evidence')`,
  );
  token = await signJWT({
    sub: user,
    role: "LEARNER",
    tenantId: tenant,
  } as any);
  parentToken = await signJWT({
    sub: parent,
    role: "PARENT",
    tenantId: tenant,
  } as any);
});

after(async () => {
  if (!URL) return;
  for (const q of [
    sql`DELETE FROM assessment_responses WHERE attempt_id IN (SELECT id FROM assessment_attempts WHERE learner_id=${learner})`,
    sql`DELETE FROM assessment_attempts WHERE learner_id=${learner}`,
    sql`DELETE FROM lesson_sessions WHERE learner_id=${learner}`,
    sql`DELETE FROM curriculum_sources WHERE id=${source}`,
    sql`DELETE FROM consents WHERE subject_id=${learner}`,
    sql`DELETE FROM learner_adaptive_profiles WHERE learner_id=${learner}`,
    sql`DELETE FROM learners WHERE id=${learner}`,
    sql`DELETE FROM users WHERE id IN (${user},${parent})`,
    sql`DELETE FROM tenants WHERE id=${tenant}`,
  ])
    await db.execute(q);
  await app.close();
  await db.$client?.end?.();
});

async function seedSession(subject = "science") {
  await db.execute(
    sql`UPDATE curriculum_versions SET subject=${subject} WHERE id=${version}`,
  );
  const id = randomUUID();
  const instructionContract = {
    tenantId: tenant,
    learnerId: learner,
    subject,
    digest: "SYNTHETIC-CONTRACT-NOT-QUALIFICATION",
    scope: {
      profileRevision: { id: revision },
      consent: { id: consent },
      curriculum: { versionId: version, unitId: unit, objectiveId: objective },
    },
  };
  await db.execute(sql`INSERT INTO lesson_sessions(id,tenant_id,learner_id,tutor_sku,subject,status,session_data)
    VALUES(${id},${tenant},${learner},'synthetic-entry-tutor',${subject},'CONTENT_READY',${JSON.stringify({ lessonShell: { instructionContract } })}::jsonb)`);
  return id;
}

test(
  "real PostgreSQL: canonical entry → response → retry is durable/idempotent across the complete subject catalog",
  { skip },
  async () => {
    for (const subject of ALL_SUBJECT_IDS) {
      const sessionId = await seedSession(subject);
      const [a, b] = await Promise.all([start(sessionId), start(sessionId)]);
      assert.equal(a.statusCode, 200, a.body);
      assert.equal(b.statusCode, 200, b.body);
      const initial = a.json();
      assert.equal(initial.attemptId, b.json().attemptId);
      assert.equal(initial.subject, subject);
      assert.equal(initial.measurement, "not_assessed");
      assert.equal(initial.exactGradeEquivalent, null);
      assert.equal(initial.theta, undefined);
      assert.equal(initial.boundedInstruction, true);
      const complete = await respond(initial.attemptId);
      assert.equal(complete.statusCode, 200, complete.body);
      assert.equal(complete.json().pendingReview, true);
      assert.equal(complete.json().measurement, "provisional");
      const retry = await respond(initial.attemptId);
      assert.equal(retry.statusCode, 200, retry.body);
      const [row] = await records(
        sql`SELECT count(*)::int AS n FROM assessment_responses WHERE attempt_id=${initial.attemptId}`,
      );
      assert.equal(row.n, 1);
      const [response] = await records(
        sql`SELECT * FROM assessment_responses WHERE attempt_id=${initial.attemptId}`,
      );
      assert.equal(response.correct, null);
      assert.equal(response.confidence, null);
      assert.equal(response.domain, subject);
      assert.equal(response.curriculum_objective_id, objective);
      assert.equal(response.response.independence, "unverified");
      for (const route of ["complete", "responses"]) {
        const bypass = await app.inject({
          method: "POST",
          url: `/api/assessments/${initial.attemptId}/${route}`,
          headers: headers(),
          ...(route === "responses"
            ? { payload: { questionId: "fake", response: {}, correct: 1 } }
            : {}),
        });
        assert.equal(bypass.statusCode, 409, bypass.body);
      }
    }
    const [stored] = await records(
      sql`SELECT academic_placements FROM learner_adaptive_profiles WHERE id=${revision}`,
    );
    assert.deepEqual(
      Object.keys(stored.academic_placements),
      ["math"],
      "samples cannot silently approve placement or copy math into another subject",
    );
    const reviewUrl = `/api/assessments/learner/${learner}/profile/entry-work-samples`;
    const review = await app.inject({
      method: "GET",
      url: reviewUrl,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(review.statusCode, 200, review.body);
    assert.equal(review.json().workSamples.length, ALL_SUBJECT_IDS.length);
    assert.equal(review.headers["cache-control"], "private, no-store");
    const denied = await app.inject({
      method: "GET",
      url: reviewUrl,
      headers: headers(),
    });
    assert.equal(denied.statusCode, 403, denied.body);
  },
);

test(
  "entry refuses unauthorized learners, client correctness and revoked consent; adult transcription remains supported",
  { skip },
  async () => {
    const session = await seedSession();
    const other = await (
      await import("@aivo/security")
    ).signJWT({ sub: randomUUID(), role: "LEARNER", tenantId: tenant } as any);
    const denied = await app.inject({
      method: "POST",
      url: "/api/assessment/subject-entry",
      headers: { authorization: `Bearer ${other}` },
      payload: { sessionId: session },
    });
    assert.equal(denied.statusCode, 404);
    const attempt = (await start(session)).json();
    const invalid = await respond(attempt.attemptId, {
      work: "work",
      assistance: "independent",
      correct: 1,
    } as any);
    assert.equal(invalid.statusCode, 400, invalid.body);
    const adult = await app.inject({
      method: "POST",
      url: `/api/assessment/subject-entry/${attempt.attemptId}/respond`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { work: "Transcribed learner work", assistance: "independent" },
    });
    assert.equal(adult.statusCode, 200, adult.body);
    const [row] = await records(
      sql`SELECT response FROM assessment_responses WHERE attempt_id=${attempt.attemptId}`,
    );
    assert.equal(row.response.assistance, "supported");
    assert.equal(row.response.evidenceKind, "adult_report");
    await db.execute(
      sql`UPDATE consents SET revoked_at=now() WHERE id=${consent}`,
    );
    try {
      const revoked = await respond(attempt.attemptId);
      assert.equal(revoked.statusCode, 409, revoked.body);
    } finally {
      await db.execute(
        sql`UPDATE consents SET revoked_at=NULL WHERE id=${consent}`,
      );
    }
  },
);

test(
  "entry rechecks approved profile and published curriculum at response, without saving stale evidence",
  { skip },
  async () => {
    const attempt = (await start(await seedSession())).json();
    await db.execute(
      sql`UPDATE learner_adaptive_profiles SET review_status='pending_review' WHERE id=${revision}`,
    );
    try {
      const invalid = await respond(attempt.attemptId);
      assert.equal(invalid.statusCode, 409, invalid.body);
    } finally {
      await db.execute(
        sql`UPDATE learner_adaptive_profiles SET review_status='approved' WHERE id=${revision}`,
      );
    }
    await db.execute(
      sql`UPDATE curriculum_versions SET status='DRAFT' WHERE id=${version}`,
    );
    try {
      const invalid = await respond(attempt.attemptId);
      assert.equal(invalid.statusCode, 409, invalid.body);
    } finally {
      await db.execute(
        sql`UPDATE curriculum_versions SET status='PUBLISHED' WHERE id=${version}`,
      );
    }
    const [count] = await records(
      sql`SELECT count(*)::int n FROM assessment_responses WHERE attempt_id=${attempt.attemptId}`,
    );
    assert.equal(count.n, 0);
  },
);

test(
  "real PostgreSQL: withdrawal changes live family/raw claims without changing historical storage; expiry also fails closed",
  { skip },
  async () => {
    const { readFileSync } = await import("node:fs");
    const { createHash } = await import("node:crypto");
    const { computeScaleArtifactDigest, validateScaleArtifact } = await import(
      "@aivo/scoring"
    );
    const { importScaleArtifact } = await import(
      "../../../packages/db/scripts/lib/scale-artifact-import.js"
    );
    const { buildSubjectMeasurements } = await import(
      "../src/services/subject-measurement.js"
    );
    const { withCurrentMeasurementClaims } = await import(
      "../src/services/current-measurement-claims.js"
    );
    const artifact = JSON.parse(
      readFileSync(
        new globalThis.URL(
          "../../../packages/scoring/src/__tests__/fixtures/math-grade-equivalent.test-only.json",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    artifact.key = `synthetic-measurement-${randomUUID()}`;
    artifact.artifactId = `msa_${randomUUID()}`;
    const hash = (t: string) => createHash("sha256").update(t).digest("hex");
    artifact.digest = computeScaleArtifactDigest(artifact, hash);
    await importScaleArtifact(db, artifact, { production: false });
    const checked = validateScaleArtifact(artifact, {
      production: false,
      now: new Date(),
      sha256Hex: hash,
    });
    assert.equal(checked.ok, true);
    if (!checked.ok) return;
    const measurements = buildSubjectMeasurements({
      estimates: {
        math: {
          subjectKey: "math",
          basis: "estimated",
          mode: "sgd",
          theta: 0.55,
          standardError: 0.02,
          information: 2500,
          independentCount: 12,
          supportedCount: 0,
          distinctSkills: 3,
          floorBound: false,
          ceilingBound: false,
          converged: true,
          kernelVersion: "aivo-irt-kernel/1.0.0",
          estimatorVersion: "elo-sgd-3pl/1.0.0",
        },
      },
      retestEvidence: {},
      enrolledBand: "3",
      artifacts: new Map([["math", checked.artifact]]),
      bank: { ...artifact.applicability, contentLanguage: "en" },
      mode: "sgd",
      now: new Date(),
    });
    const m = measurements.math!.record;
    assert.equal(m.claim.kind, "point");
    const placements = {
      math: {
        targetGrade: "3",
        currentIndependentLevel: "3",
        currentInstructionalLevel: "3",
        currentSupportedLevel: "3",
        calibration: "point",
        exactGradeEquivalent: String(m.claim.value),
        measurement: m,
      },
    };
    await db.execute(
      sql`UPDATE learner_adaptive_profiles SET academic_placements=${JSON.stringify(placements)}::jsonb, assessed_at=now() WHERE id=${revision}`,
    );
    const previous = process.env.AIVO_SCALE_ARTIFACT_PINS;
    process.env.AIVO_SCALE_ARTIFACT_PINS = `${artifact.key}@${artifact.version}#${artifact.digest}`;
    const family = () =>
      app.inject({
        method: "GET",
        url: `/api/assessments/learner/${learner}/profile/family-view`,
        headers: { authorization: `Bearer ${parentToken}` },
      });
    try {
      const before = await family();
      assert.equal(before.statusCode, 200, before.body);
      assert.equal(
        before
          .json()
          .academicPlacements.find((p: any) => p.subjectKey === "math")
          .precision.kind,
        "point",
      );
      const expired = await withCurrentMeasurementClaims(
        db,
        { academicPlacements: placements },
        "3",
        new Date("2028-01-01"),
      );
      assert.equal(expired.academicPlacements.math.exactGradeEquivalent, null);
      await db.execute(
        sql`UPDATE measurement_scale_artifacts SET withdrawn_at=now(), withdrawn_reason='SYNTHETIC withdrawal regression; no validity' WHERE artifact_key=${artifact.key}`,
      );
      const after = await family();
      assert.equal(after.statusCode, 200, after.body);
      assert.equal(
        after
          .json()
          .academicPlacements.find((p: any) => p.subjectKey === "math")
          .precision.kind,
        "policy_band",
      );
      const raw = await app.inject({
        method: "GET",
        url: `/api/assessments/learner/${learner}/profile/revisions/latest`,
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(raw.statusCode, 200, raw.body);
      const serialized = JSON.stringify(raw.json());
      assert.equal(serialized.includes('"calibration":"point"'), false);
      const adaptive = await app.inject({
        method: "GET",
        url: `/api/baseline/${learner}/adaptive-profile`,
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(adaptive.statusCode, 200, adaptive.body);
      assert.equal(
        JSON.stringify(adaptive.json()).includes('"calibration":"point"'),
        false,
      );
      const [saved] = await records(
        sql`SELECT academic_placements FROM learner_adaptive_profiles WHERE id=${revision}`,
      );
      assert.equal(
        saved.academic_placements.math.calibration,
        "point",
        "historical evidence is not rewritten by serving",
      );
    } finally {
      if (previous === undefined) delete process.env.AIVO_SCALE_ARTIFACT_PINS;
      else process.env.AIVO_SCALE_ARTIFACT_PINS = previous;
    }
  },
);
