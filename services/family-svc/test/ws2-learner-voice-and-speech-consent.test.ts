/**
 * Workstream 2 — Deliverable 5:
 *   5A. Learner Voice IEP / Teacher Pin Conflict Detection (`school_team_review`)
 *       + per-tenant `learnerVoice` & kill-switch gating.
 *   5B. Family Speech-Capture Guardian Consent (`GET/PUT/DELETE /api/family/learners/:learnerId/speech-capture/consent`),
 *       transactional `speech_eval_attempts` erasure on `DELETE`, audit events,
 *       and per-tenant `stageRealSpeechCapture` + kill-switch gating in `readSpeechCapturePolicy`.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { readSpeechCapturePolicy } from "../src/services/speech-capture-policy.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerVoiceRoutes } = await import("../src/routes/learner-voice.js");
  const { registerSpeechCaptureConsentRoutes } = await import(
    "../src/routes/speech-capture-consents.js"
  );
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerVoiceRoutes(app);
  await registerSpeechCaptureConsentRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

test(
  "Learner Voice: per-tenant flag + kill switch, and conflicts against sped_accommodations / sped_goals / teacher_objective_pins route to school_team_review without auto-applying",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const s = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { invalidateFamilyTenantFlagCache } = await import("../src/lib/tenant-flags.js");

    const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
    const prevFlag = process.env.AIVO_FEATURE_LEARNER_VOICE;
    process.env.AIVO_FEATURE_LEARNER_VOICE = "false";

    try {
      const [tenantOn] = await db
        .insert(s.tenants)
        .values({ name: uniq("lv-on"), type: "B2B_SCHOOL" } as any)
        .returning();
      const [tenantOff] = await db
        .insert(s.tenants)
        .values({ name: uniq("lv-off"), type: "B2B_SCHOOL" } as any)
        .returning();

      await db.insert(s.districtSettings).values([
        { tenantId: tenantOn.id, featureOverrides: { learnerVoice: true } },
        { tenantId: tenantOff.id, featureOverrides: { learnerVoice: false } },
      ] as any);
      invalidateFamilyTenantFlagCache(db, tenantOn.id);
      invalidateFamilyTenantFlagCache(db, tenantOff.id);

      const mkUser = async (tenantId: string, role: string, name: string) => {
        const [u] = await db
          .insert(s.users)
          .values({
            tenantId,
            name,
            role,
            email: `${uniq(name)}@test.local`,
            emailVerified: true,
          } as any)
          .returning();
        return u;
      };

      const parentOn = await mkUser(tenantOn.id, "PARENT", "ParentOn");
      const teacherOn = await mkUser(tenantOn.id, "TEACHER", "TeacherOn");
      const kidUserOn = await mkUser(tenantOn.id, "LEARNER", "LearnerOn");
      const [learnerOn] = await db
        .insert(s.learners)
        .values({
          tenantId: tenantOn.id,
          userId: kidUserOn.id,
          parentId: parentOn.id,
          name: "LearnerOn",
          dateOfBirth: "2013-04-10",
        } as any)
        .returning();

      await db.insert(s.learnerParents).values({
        tenantId: tenantOn.id,
        learnerId: learnerOn.id,
        userId: parentOn.id,
        isPrimary: true,
        source: "primary_parent",
        status: "ACTIVE",
        acceptedAt: new Date(),
      } as any);
      await db.insert(s.learnerTeachers).values({
        tenantId: tenantOn.id,
        learnerId: learnerOn.id,
        teacherEmail: teacherOn.email,
        teacherUserId: teacherOn.id,
        invitedBy: parentOn.id,
        status: "ACCEPTED",
      } as any);

      // Tenant OFF learner
      const parentOff = await mkUser(tenantOff.id, "PARENT", "ParentOff");
      const kidUserOff = await mkUser(tenantOff.id, "LEARNER", "LearnerOff");
      const [learnerOff] = await db
        .insert(s.learners)
        .values({
          tenantId: tenantOff.id,
          userId: kidUserOff.id,
          parentId: parentOff.id,
          name: "LearnerOff",
          dateOfBirth: "2013-04-10",
        } as any)
        .returning();

      // Seed active SPED IEP plan + version + sped_accommodations + sped_goals + teacher_objective_pins for learnerOn
      const districtId = randomUUID();
      const schoolId = randomUUID();
      const [iepPlan] = await db
        .insert(s.spedIepPlans)
        .values({
          tenantId: tenantOn.id,
          districtId,
          schoolId,
          learnerId: learnerOn.id,
          lifecycleState: "active",
          createdBy: teacherOn.id,
        } as any)
        .returning();
      const [iepVersion] = await db
        .insert(s.spedIepVersions)
        .values({
          tenantId: tenantOn.id,
          districtId,
          schoolId,
          learnerId: learnerOn.id,
          planId: iepPlan.id,
          versionNumber: 1,
          state: "active",
          contentHash: "sha256:ws2-test-iep-v1",
          activatedAt: new Date("2026-09-01T00:00:00Z"),
          reason: "initial",
          effectiveStart: "2026-09-01",
          createdBy: teacherOn.id,
        } as any)
        .returning();
      await db
        .update(s.spedIepPlans)
        .set({ activeVersionId: iepVersion.id } as any)
        .where(eq(s.spedIepPlans.id, iepPlan.id));

      const [spedAccom] = await db
        .insert(s.spedAccommodations)
        .values({
          tenantId: tenantOn.id,
          districtId,
          schoolId,
          learnerId: learnerOn.id,
          planId: iepPlan.id,
          versionId: iepVersion.id,
          name: "Read Aloud / Text-to-Speech",
          description: "Required oral presentation / read aloud on assessments and passages",
          contexts: ["instruction", "assessment"],
          settings: [{ code: "read_aloud" }],
          createdBy: teacherOn.id,
        } as any)
        .returning();

      const [spedGoal] = await db
        .insert(s.spedGoals)
        .values({
          tenantId: tenantOn.id,
          districtId,
          schoolId,
          learnerId: learnerOn.id,
          planId: iepPlan.id,
          versionId: iepVersion.id,
          domain: "reading",
          statement: "Decode multisyllabic words and summarize main idea in informational passages",
          baselineStatement: "Currently decodes 45% of multisyllabic words independently",
          targetStatement: "Decode 85% of multisyllabic words across 4 probes",
          standardRefs: [{ framework: "CCSS", code: "5.RI.2", description: "Main ideas and key details" }],
          skillRefs: [{ skillGraphId: "reading", skillId: "decode-multisyllabic" }],
          createdBy: teacherOn.id,
        } as any)
        .returning();

      const [pin] = await db
        .insert(s.teacherObjectivePins)
        .values({
          tenantId: tenantOn.id,
          learnerId: learnerOn.id,
          tutorSlug: "math",
          objectiveId: "5.NF.A.1",
          objectiveSnapshot: {
            standardCode: "5.NF.A.1",
            objectiveText: "Add and subtract fractions with unlike denominators",
          },
          pinnedBy: teacherOn.id,
        } as any)
        .returning();

      const learnerOnJwt = await tokenFor({
        sub: kidUserOn.id,
        tenantId: tenantOn.id,
        role: "LEARNER",
        learnerId: learnerOn.id,
      });
      const learnerOffJwt = await tokenFor({
        sub: kidUserOff.id,
        tenantId: tenantOff.id,
        role: "LEARNER",
        learnerId: learnerOff.id,
      });
      const teacherOnJwt = await tokenFor({
        sub: teacherOn.id,
        tenantId: tenantOn.id,
        role: "TEACHER",
      });

      // 1. Tenant OFF learner is refused on write (503 feature_disabled)
      const offRes = await app.inject({
        method: "POST",
        url: "/api/family/learner/voice/goals",
        headers: { authorization: `Bearer ${learnerOffJwt}` },
        payload: {
          clientRequestId: "off-goal-1",
          statement: { mode: "text", value: "Practice fractions", symbolRefs: [] },
        },
      });
      assert.equal(offRes.statusCode, 503);
      assert.equal(offRes.json().error.code, "feature_disabled");

      // Before cutover the legacy school goal still requires adult review.
      const [legacyGoal] = await db.insert(s.iepGoals).values({
        learnerId: learnerOn.id, status: "active", domain: "weaving", goalText: "Weave a tapestry",
      }).returning();
      const weavingGoal = (key: string) => app.inject({
        method: "POST", url: "/api/family/learner/voice/goals",
        headers: { authorization: `Bearer ${learnerOnJwt}` },
        payload: { clientRequestId: key, statement: { mode: "text", value: "Skip weaving a tapestry", symbolRefs: [] } },
      });
      const legacy = await weavingGoal("legacy-weaving");
      assert.equal(legacy.statusCode, 201, legacy.body);
      assert.ok(legacy.json().reviewItems.some((item: any) =>
        item.conflictMetadata?.source === "iep_goals" && item.conflictMetadata.conflictingIds.includes(legacyGoal.id)));

      __setIepCutoverLoaderForTests(async tid => ({ iepCanonicalCutover: tid === tenantOn.id }));
      const current = await weavingGoal("current-weaving");
      assert.equal(current.statusCode, 201, current.body);
      assert.equal(current.json().goal.status, "active");
      assert.deepEqual(current.json().reviewItems, []);
      __setIepCutoverLoaderForTests(async () => { throw new Error("decision unavailable"); });
      const outage = await weavingGoal("outage-weaving");
      assert.equal(outage.statusCode, 503, outage.body);
      assert.equal((await db.select().from(s.learnerGoals).where(eq(s.learnerGoals.clientRequestId, "outage-weaving"))).length, 0);
      __setIepCutoverLoaderForTests(async tid => ({ iepCanonicalCutover: tid === tenantOn.id }));

      // 2. Support card conflicting with IEP sped_accommodations (no_read_aloud) AND teacher pin preference
      const cardRes = await app.inject({
        method: "POST",
        url: "/api/family/learner/voice/support-card/revisions",
        headers: { authorization: `Bearer ${learnerOnJwt}` },
        payload: {
          clientRequestId: "lv-iep-card-1",
          expectedRevision: 0,
          preferences: [
            {
              context: "math",
              expression: {
                mode: "text",
                value: "Please skip fractions and avoid 5.NF.A.1",
                symbolRefs: [],
              },
            },
          ],
          requests: [
            {
              requestKey: "own_words",
              expression: { mode: "text", value: "Please turn off read aloud", symbolRefs: [] },
              context: "reading",
            },
          ],
        },
      });
      assert.equal(cardRes.statusCode, 201, cardRes.body);
      const cardBody = cardRes.json();
      assert.equal(cardBody.authoritativeSupportsChanged, false);
      assert.equal(cardBody.conflicts.length, 2);

      const accomConflict = cardBody.conflicts.find(
        (c: any) => c.conflictKind === "would_remove_required_accommodation",
      );
      assert.ok(accomConflict);
      assert.equal(accomConflict.routedTo, "school_team_review");
      assert.equal(accomConflict.conflictMetadata.source, "sped_accommodations");
      assert.deepEqual(accomConflict.conflictMetadata.conflictingIds, [spedAccom.id]);
      assert.deepEqual(accomConflict.conflictMetadata.accommodationCodes, ["read_aloud"]);

      const pinConflict = cardBody.conflicts.find(
        (c: any) => c.conflictKind === "conflicts_with_curriculum_authority",
      );
      assert.ok(pinConflict);
      assert.equal(pinConflict.routedTo, "school_team_review");
      assert.equal(pinConflict.conflictMetadata.source, "teacher_objective_pins");
      assert.notEqual(pinConflict.id, legacy.json().reviewItems[0].id, "the retired goal review belongs to a different request");
      assert.ok(pinConflict.conflictMetadata.conflictingIds.includes(pin.id));

      // 3. Goal submission conflicting with active sped_goals -> saved as "paused" (not auto-applied!), routed to school_team_review
      const goalRes = await app.inject({
        method: "POST",
        url: "/api/family/learner/voice/goals",
        headers: { authorization: `Bearer ${learnerOnJwt}` },
        payload: {
          clientRequestId: "lv-iep-goal-1",
          statement: {
            mode: "text",
            value: "Stop multisyllabic decoding and skip reading passages",
            symbolRefs: [],
          },
          objectiveRefs: ["5.RI.2"],
        },
      });
      assert.equal(goalRes.statusCode, 201, goalRes.body);
      const goalBody = goalRes.json();
      assert.equal(goalBody.goal.status, "paused", "conflicting goal must not auto-apply as active");
      assert.equal(goalBody.routedTo, "school_team_review");
      assert.equal(goalBody.autoApplied, false);
      assert.equal(goalBody.reviewItems.length, 1);
      assert.equal(goalBody.reviewItems[0].routedTo, "school_team_review");
      assert.equal(goalBody.reviewItems[0].conflictMetadata.source, "sped_goals");
      assert.ok(goalBody.reviewItems[0].conflictMetadata.conflictingIds.includes(spedGoal.id));

      // 4. Learner cannot self-activate the paused goal while school_team_review is open
      const bypassPatch = await app.inject({
        method: "PATCH",
        url: `/api/family/learner/voice/goals/${goalBody.goal.id}`,
        headers: { authorization: `Bearer ${learnerOnJwt}` },
        payload: {
          expectedVersion: goalBody.goal.version,
          status: "active",
        },
      });
      assert.equal(bypassPatch.statusCode, 409, bypassPatch.body);
      assert.equal(bypassPatch.json().error.code, "school_team_review_required");
      assert.equal(bypassPatch.json().routedTo, "school_team_review");

      // 5. Teacher review inbox projects routedTo="school_team_review" + conflictMetadata; learner view hides internals
      const teacherInbox = await app.inject({
        method: "GET",
        url: `/api/family/learners/${learnerOn.id}/voice/review-items`,
        headers: { authorization: `Bearer ${teacherOnJwt}` },
      });
      assert.equal(teacherInbox.statusCode, 200);
      const listedGoalReview = teacherInbox
        .json()
        .reviewItems.find((r: any) => r.id === goalBody.reviewItems[0].id);
      assert.equal(listedGoalReview.routedTo, "school_team_review");
      assert.equal(listedGoalReview.conflictMetadata.source, "sped_goals");

      const learnerOverview = await app.inject({
        method: "GET",
        url: "/api/family/learner/voice",
        headers: { authorization: `Bearer ${learnerOnJwt}` },
      });
      assert.equal(learnerOverview.statusCode, 200);
      for (const item of learnerOverview.json().reviewItems) {
        assert.equal(item.routedTo, undefined, "learner view never leaks internal routing");
        assert.equal(item.conflictMetadata, undefined);
      }

      // 6. Kill switch AIVO_KILL_LEARNER_VOICE=true disables even Tenant ON
      process.env.AIVO_KILL_LEARNER_VOICE = "true";
      const killedRes = await app.inject({
        method: "POST",
        url: "/api/family/learner/voice/goals",
        headers: { authorization: `Bearer ${learnerOnJwt}` },
        payload: {
          clientRequestId: "lv-killed-goal",
          statement: { mode: "text", value: "Learn fractions", symbolRefs: [] },
        },
      });
      assert.equal(killedRes.statusCode, 503);
    } finally {
      __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
      delete process.env.AIVO_KILL_LEARNER_VOICE;
      if (prevFlag === undefined) delete process.env.AIVO_FEATURE_LEARNER_VOICE;
      else process.env.AIVO_FEATURE_LEARNER_VOICE = prevFlag;
    }
  },
);

test(
  "Speech Capture Consent: parent-owner auth, GET/PUT/DELETE ledger lifecycle, audit events, tenant stageRealSpeechCapture gate, and immediate speech_eval_attempts purge on DELETE",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const s = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { invalidateFamilyTenantFlagCache } = await import("../src/lib/tenant-flags.js");

    const prevFlag = process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE;
    process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "false";

    try {
      const [tenantA] = await db
        .insert(s.tenants)
        .values({ name: uniq("sc-tenant-a"), type: "B2B_SCHOOL" } as any)
        .returning();
      const [tenantB] = await db
        .insert(s.tenants)
        .values({ name: uniq("sc-tenant-b"), type: "B2B_SCHOOL" } as any)
        .returning();

      await db.insert(s.districtSettings).values([
        { tenantId: tenantA.id, featureOverrides: { stageRealSpeechCapture: true } },
        { tenantId: tenantB.id, featureOverrides: { stageRealSpeechCapture: false } },
      ] as any);
      invalidateFamilyTenantFlagCache(db, tenantA.id);
      invalidateFamilyTenantFlagCache(db, tenantB.id);

      const mkActor = async (tenantId: string, role: string, name: string) => {
        const [u] = await db
          .insert(s.users)
          .values({
            tenantId,
            name,
            role,
            email: `${uniq(name)}@test.local`,
            emailVerified: true,
          } as any)
          .returning();
        return {
          user: u,
          jwt: await tokenFor({ sub: u.id, tenantId, role, email: u.email }),
        };
      };

      const parentOwner = await mkActor(tenantA.id, "PARENT", "OwnerParent");
      const otherParent = await mkActor(tenantA.id, "PARENT", "OtherParent");
      const teacher = await mkActor(tenantA.id, "TEACHER", "Teacher");
      const caregiver = await mkActor(tenantA.id, "CAREGIVER", "Caregiver");
      const therapist = await mkActor(tenantA.id, "THERAPIST", "Therapist");
      const kidUser = await mkActor(tenantA.id, "LEARNER", "LearnerA");
      const otherKidUser = await mkActor(tenantA.id, "LEARNER", "SiblingA");

      const [learnerA] = await db
        .insert(s.learners)
        .values({
          tenantId: tenantA.id,
          userId: kidUser.user.id,
          parentId: parentOwner.user.id,
          name: "LearnerA",
        } as any)
        .returning();
      const [siblingA] = await db
        .insert(s.learners)
        .values({
          tenantId: tenantA.id,
          userId: otherKidUser.user.id,
          parentId: parentOwner.user.id,
          name: "SiblingA",
        } as any)
        .returning();

      const parentB = await mkActor(tenantB.id, "PARENT", "ParentB");
      const kidUserB = await mkActor(tenantB.id, "LEARNER", "LearnerB");
      const [learnerB] = await db
        .insert(s.learners)
        .values({
          tenantId: tenantB.id,
          userId: kidUserB.user.id,
          parentId: parentB.user.id,
          name: "LearnerB",
        } as any)
        .returning();

      const learnerAJwt = await tokenFor({
        sub: kidUser.user.id,
        tenantId: tenantA.id,
        role: "LEARNER",
        learnerId: learnerA.id,
      });

      // 1. Non-parent-owner callers receive 403 across GET / PUT / DELETE
      for (const forbiddenJwt of [
        otherParent.jwt,
        teacher.jwt,
        caregiver.jwt,
        therapist.jwt,
        learnerAJwt,
      ]) {
        for (const method of ["GET", "PUT", "DELETE"] as const) {
          const denied = await app.inject({
            method,
            url: `/api/family/learners/${learnerA.id}/speech-capture/consent`,
            headers: { authorization: `Bearer ${forbiddenJwt}` },
            ...(method === "PUT" ? { payload: { granted: true } } : {}),
          });
          assert.equal(denied.statusCode, 403, `${method} expected 403, got ${denied.statusCode}`);
        }
      }

      // 2. Initial GET -> state="not_recorded", granted=false; policy denies with purpose_consent_required
      const initialGet = await app.inject({
        method: "GET",
        url: `/api/family/learners/${learnerA.id}/speech-capture/consent`,
        headers: { authorization: `Bearer ${parentOwner.jwt}` },
      });
      assert.equal(initialGet.statusCode, 200);
      assert.equal(initialGet.json().granted, false);
      assert.equal(initialGet.json().state, "not_recorded");
      assert.equal(initialGet.json().featureEnabled, true);

      const beforeConsentPolicy = await readSpeechCapturePolicy(db, learnerA.id, {
        context: "homework_intake",
      });
      assert.equal(beforeConsentPolicy.allowed, false);
      assert.equal(beforeConsentPolicy.reason, "purpose_consent_required");

      // 3. PUT grants speech_capture consent -> policy permits for Tenant A, still denies Tenant B (organization_disabled)
      const putRes = await app.inject({
        method: "PUT",
        url: `/api/family/learners/${learnerA.id}/speech-capture/consent`,
        headers: { authorization: `Bearer ${parentOwner.jwt}` },
        payload: { granted: true, policyVersion: "speech-capture/v1" },
      });
      assert.equal(putRes.statusCode, 200, putRes.body);
      assert.equal(putRes.json().granted, true);
      assert.equal(putRes.json().capturePermitted, true);

      await app.inject({
        method: "PUT",
        url: `/api/family/learners/${learnerB.id}/speech-capture/consent`,
        headers: { authorization: `Bearer ${parentB.jwt}` },
        payload: { granted: true, policyVersion: "speech-capture/v1" },
      });

      const allowedPolicyA = await readSpeechCapturePolicy(db, learnerA.id, {
        context: "homework_intake",
      });
      assert.equal(allowedPolicyA.allowed, true);
      assert.equal(allowedPolicyA.reason, "permitted");

      const deniedPolicyB = await readSpeechCapturePolicy(db, learnerB.id, {
        context: "homework_intake",
      });
      assert.equal(deniedPolicyB.allowed, false);
      assert.equal(deniedPolicyB.reason, "organization_disabled");

      // Kill switch AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE=true overrides Tenant A immediately
      process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE = "true";
      const killedPolicyA = await readSpeechCapturePolicy(db, learnerA.id, {
        context: "homework_intake",
      });
      assert.equal(killedPolicyA.allowed, false);
      assert.equal(killedPolicyA.reason, "organization_disabled");
      delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;

      // 4. Seed speech_eval_attempts for learnerA and siblingA, then DELETE learnerA's consent
      await db.insert(s.speechEvalAttempts).values([
        {
          tenantId: tenantA.id,
          learnerId: learnerA.id,
          sessionId: "sess-1",
          stepId: "step-1",
          targetLang: "en-US",
          attemptKey: "att-a-1",
          audioRef: "s3://transient/a1",
          status: "accepted",
          evidence: { participation: true, semantic: null, articulation: null },
          transcript: "cat",
        },
        {
          tenantId: tenantA.id,
          learnerId: learnerA.id,
          sessionId: "sess-1",
          stepId: "step-2",
          targetLang: "en-US",
          attemptKey: "att-a-2",
          audioRef: "s3://transient/a2",
          status: "accepted",
          evidence: { participation: true, semantic: null, articulation: null },
          transcript: "dog",
        },
        {
          tenantId: tenantA.id,
          learnerId: siblingA.id,
          sessionId: "sess-sib",
          stepId: "step-1",
          targetLang: "en-US",
          attemptKey: "att-sib-1",
          status: "accepted",
          evidence: { participation: true, semantic: null, articulation: null },
          transcript: "sun",
        },
      ] as any);

      const delRes = await app.inject({
        method: "DELETE",
        url: `/api/family/learners/${learnerA.id}/speech-capture/consent`,
        headers: { authorization: `Bearer ${parentOwner.jwt}` },
      });
      assert.equal(delRes.statusCode, 200, delRes.body);
      const delBody = delRes.json();
      assert.equal(delBody.granted, false);
      assert.equal(delBody.revoked, true);
      assert.equal(delBody.purgedSpeechEvalAttempts, 2);

      // Verify learnerA's speech_eval_attempts are 0 while siblingA's row is preserved!
      const remainingA = await db
        .select()
        .from(s.speechEvalAttempts)
        .where(eq(s.speechEvalAttempts.learnerId, learnerA.id));
      assert.equal(remainingA.length, 0, "all speech_eval_attempts for learnerA purged in DELETE tx");

      const remainingSib = await db
        .select()
        .from(s.speechEvalAttempts)
        .where(eq(s.speechEvalAttempts.learnerId, siblingA.id));
      assert.equal(remainingSib.length, 1, "sibling speech_eval_attempts untouched");

      // Policy immediately denies learnerA with purpose_consent_required
      const afterRevokePolicy = await readSpeechCapturePolicy(db, learnerA.id, {
        context: "homework_intake",
      });
      assert.equal(afterRevokePolicy.allowed, false);
      assert.equal(afterRevokePolicy.reason, "purpose_consent_required");

      // Verify CONSENT_RECORDED and CONSENT_WITHDRAWN audit events were persisted
      const auditRows = await db
        .select()
        .from(s.auditEvents)
        .where(eq(s.auditEvents.tenantId, tenantA.id));
      const learnerAuditTypes = auditRows
        .filter((r: any) => (r.details as any)?.learnerId === learnerA.id)
        .map((r: any) => r.eventType);
      assert.ok(
        learnerAuditTypes.includes("CONSENT_RECORDED"),
        "CONSENT_RECORDED audit event emitted",
      );
      assert.ok(
        learnerAuditTypes.includes("CONSENT_WITHDRAWN"),
        "CONSENT_WITHDRAWN audit event emitted",
      );
    } finally {
      delete process.env.AIVO_KILL_STAGE_REAL_SPEECH_CAPTURE;
      if (prevFlag === undefined) delete process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE;
      else process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = prevFlag;
    }
  },
);
