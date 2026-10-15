/** Real PostgreSQL route/persistence fixture, not production or qualification evidence. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { eq } from "drizzle-orm";
import * as tables from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { contentInstructionKey } from "@aivo/aivo-intelligence-contracts";
import { getTemplatesForTutor, type LessonTemplate } from "@aivo/lesson-shell";
import { registerLessonShellRoutes } from "../src/routes/lesson-shell.js";
import { registerAuthHook } from "../src/lib/tenant.js";
import { loadInstructionAuthorization, loadLessonInstructionScope } from "../src/services/lesson-instruction-scope.js";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import { createHash } from "node:crypto";
import { digest } from "../src/services/lesson-content-identity.js";
import { authoredArtifactHash } from "../src/services/authored-instruction-gate.js";
import { runGroundingGates } from "../src/services/grounding-gates.js";
import { buildGroundingReceipt } from "../src/services/grounding-receipt.js";

test("approved fixture prepares, persists, resumes identical contract; revoke blocks resume and answer", { skip: !process.env.DATABASE_URL }, async () => {
  await initKeys();
  const db = tables.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerAuthHook(app); registerLessonShellRoutes(app, db);
  const originalFetch = globalThis.fetch;
  const templates = getTemplatesForTutor("nova");
  const originalCount = templates.length;
  const stamp = crypto.randomUUID();
  const originalEnv = { mode: process.env.AIVO_LESSON_SCRIPT_MODE, model: process.env.AIVO_LESSON_MODEL_DIGEST, evaluator: process.env.AIVO_LESSON_EVALUATOR_DIGEST };
  try {
    const [tenant] = await db.insert(tables.tenants).values({ name: `Contract fixture ${stamp}`, type: "B2C_FAMILY" }).returning();
    const [parent] = await db.insert(tables.users).values({ tenantId: tenant.id, name: "Fixture parent", email: `contract-${stamp}@test.invalid`, role: "PARENT" }).returning();
    const [child] = await db.insert(tables.users).values({ tenantId: tenant.id, name: "Fixture learner", email: `child-${stamp}@test.invalid`, role: "LEARNER" }).returning();
    const [learner] = await db.insert(tables.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Fixture learner", gradeLevel: "6" }).returning();
    const [revision] = await db.insert(tables.learnerAdaptiveProfiles).values({ tenantId: tenant.id, learnerId: learner.id, enrolledGrade: "6", targetCurriculumGrade: "6", reviewStatus: "approved", reviewedBy: parent.id, accessProfile: { readingAccessLevel: "2" } } as any).returning();
    const [consent] = await db.insert(tables.consents).values({ tenantId: tenant.id, subjectId: learner.id, consentType: "child_data_collection", granted: true, grantedById: parent.id, purpose: "runtime-personalization", effectiveFrom: new Date(Date.now() - 60_000) } as any).returning();
    await db.insert(tables.brainStates).values({ tenantId: tenant.id, learnerId: learner.id, version: 1, approvalStatus: "approved", learningProfileRevisionId: revision.id, curriculumAlignment: { grade_band: "6" }, functioningLevelProfile: { level: "STANDARD" } } as any);
    await db.insert(tables.learnerProfiles).values({ tenantId: tenant.id, learnerId: learner.id, baselineCompletedAt: new Date(), subjectThetas: { math: 0.1 } } as any);
    await db.insert(tables.subscriptions).values({ tenantId: tenant.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 86400000) } as any);
    const [source] = await db.insert(tables.curriculumSources).values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityName: "Synthetic fixture authority, not a qualification", sourceType: "authored", verificationStatus: "verified", verifiedBy: parent.id, verifiedAt: new Date() }).returning();
    const [version] = await db.insert(tables.curriculumVersions).values({ tenantId: tenant.id, sourceId: source.id, title: "Fixture rates", subject: "math", gradeLevel: "6", status: "PUBLISHED", createdBy: parent.id }).returning();
    const [unit] = await db.insert(tables.curriculumVersionUnits).values({ versionId: version.id, orderIndex: 0, title: "Rates" }).returning();
    const [objective] = await db.insert(tables.curriculumUnitObjectives).values({ unitId: unit.id, objectiveText: "Find unit rates", orderIndex: 0 } as any).returning();
    await db.insert(tables.curriculumObjectiveStandards).values({ objectiveId: objective.id, standardCode: "6.RP.A.2", framework: "US-CCSS", validationStatus: "valid" } as any);
    const canonical = { curriculumVersionId: version.id, unitId: unit.id, unitTitle: unit.title, objectiveId: objective.id, objectiveText: objective.objectiveText, gradeTarget: "6", framework: "US-CCSS", sourceType: "teacher_uploaded_plan", standardCodes: ["6.RP.A.2"], skillRefs: [] };
    const authorization = (await loadInstructionAuthorization(db, tenant.id, learner.id, new Date().toISOString()))!;
    const scope = await loadLessonInstructionScope(db, { tenantId: tenant.id, learnerId: learner.id, subject: "Math", learnerGrade: "6", canonical, instructionLanguage: "en", targetLanguage: null, alignment: { grade_band: "6" }, authorization, decidedAt: new Date().toISOString() });
    const [entry] = await db.insert(tables.assessmentAttempts).values({ tenantId: tenant.id, learnerId: learner.id,
      type: "SUBJECT_ENTRY", status: "COMPLETED", completedAt: new Date(), curriculumVersionId: version.id,
      metadata: { version: "subject-entry/1", descriptor: { subject: "math" }, profileRevisionId: revision.id,
        consentId: consent.id, submittedEvidenceKind: "direct_task_performance" } }).returning();
    const refresh = () => loadLessonInstructionScope(db, { tenantId: tenant.id, learnerId: learner.id, subject: "Math", learnerGrade: "6", canonical, instructionLanguage: "en", targetLanguage: null, alignment: { grade_band: "6" }, authorization, decidedAt: new Date().toISOString() });
    try {
      const withEntry = await refresh();
      assert.deepEqual(withEntry!.domain.evidenceIds, [entry.id]);
      assert.deepEqual(withEntry!.domain.academic, scope!.domain.academic);
      assert.equal(withEntry!.domain.estimate, null); assert.equal(withEntry!.domain.uncertainty, null);
      await db.update(tables.assessmentAttempts).set({ metadata: { ...entry.metadata as any, submittedEvidenceKind: "adult_report" } }).where(eq(tables.assessmentAttempts.id, entry.id));
      assert.deepEqual((await refresh())!.domain.evidenceIds, [], "adult reports never masquerade as direct task lineage");
    } finally { await db.delete(tables.assessmentAttempts).where(eq(tables.assessmentAttempts.id, entry.id)); }
    const plan = planAdaptiveLesson({ tenantId: tenant.id, learnerId: learner.id, tutorSlug: "nova", subject: "Math", learnerGradeLevel: "6", alignment: { grade_band: "6" }, functioningLevel: "STANDARD", activeAccommodations: [], scaffoldLevels: null, masteredSkillIds: new Set(), recentSkillIds: new Set(), accessProfile: revision.accessProfile as any, cognitiveProfile: revision.cognitiveProfile as any, baseline: { modalityOrder: [], frustrationTolerance: "moderate" }, profileRevision: { id: revision.id, profileVersion: 1 }, canonicalCurriculumTarget: canonical, instructionScope: scope } as any)!;
    assert.ok(plan.instructionContract, JSON.stringify(plan.unresolved));
    const c = plan.instructionContract!;
    const skill = c.target.skillId;
    const template: LessonTemplate = { id: `contract-fixture-${stamp}`, tutorSlug: "nova", skillCode: skill, version: 1, difficultyBand: "on_grade", instructionKey: contentInstructionKey(c), lesson: {
      title: "Find a rate", objective: objective.objectiveText, why: "We can share books.", already: [], byEnd: "Find a rate", skillCode: skill, nextUp: "Try again.", homeworkTie: null,
      steps: [ { id: "welcome", kind: "welcome", stage: "ready", prompt: "Let's find a rate.", hints: [] },
        { id: "target-check", kind: "mcq", stage: "show", prompt: "12 books. 3 bags. How many books in each bag?", choices: [{ t: "4", correct: true }, { t: "3" }], hints: [], isCheck: true, instruction: { role: "target", skillId: skill, objectiveId: objective.id } },
        { id: "reflect", kind: "reflect", stage: "reflect", prompt: "Was it fun?", hints: [] } ],
    } };
    const chunks = [{ sourceId: `objective:${objective.id}`, text: objective.objectiveText, kind: "published_objective",
      contentHash: `sha256:${createHash("sha256").update(objective.objectiveText).digest("hex")}` }];
    const bundle = { assignmentRefs: ["synthetic-assignment"], tenantId: tenant.id, learnerId: learner.id, sourceId: source.id, versionId: version.id, unitId: unit.id, objectiveId: objective.id,
      objective: objective.objectiveText, subject: "math", grade: "6", standards: ["6.RP.A.2"], chunks };
    const artifactHash = authoredArtifactHash(template);
    const checks = runGroundingGates({ lesson: template.lesson, target: { skillCode: skill }, servedSkillCode: skill, pinnedSources: chunks, citedSourceChunkIds: chunks, requestedReadingDemand: "2" });
    template.instructionEvidence = { instructionKey: contentInstructionKey(c), sourceBundleHash: digest(bundle), sourceChunks: chunks,
      receipt: buildGroundingReceipt({ curriculumSource: source.id, curriculumVersionId: version.id, unitId: unit.id, objectiveId: objective.id, standardRefs: ["6.RP.A.2"], skillRefs: [skill], sourceChunkIds: chunks.map(x => x.sourceId),
        sourceDigests: Object.fromEntries(chunks.map(x => [x.sourceId, x.contentHash])), servedArtifactHash: artifactHash, gradeTarget: "6", readingDemand: "2", modelVersion: null, promptVersion: null, policyVersion: null,
        validatorVerdicts: checks.verdicts, origin: "authored", hardFailure: checks.hardFailure, operatorReviewRef: "SYNTHETIC-FIXTURE-ONLY" }),
      review: { version: "authored-instruction-review/1", artifactHash, sourceBundleHash: digest(bundle), reviewRef: "SYNTHETIC-FIXTURE-ONLY",
        verdicts: Object.fromEntries(["objective", "subject", "source", "access", "language", "answers"].map(k => [k, "pass"])) } };
    templates.push(template);
    globalThis.fetch = (async (url: any) => new Response(JSON.stringify(String(url).includes("/grounding-bundle") ? bundle : String(url).includes("/curriculum-context") ? {
      learnerId: learner.id, tenantId: tenant.id, subject: "math", schoolingMode: "in_school", deliveryMode: "school_sync", curriculumSource: "teacher_uploaded_plan", curriculumVersionId: version.id,
      sourceStatus: "published", sourceAuthority: source.authorityName, gradeLevel: "6", framework: "US-CCSS", activeUnit: unit.title, activeUnitId: unit.id, resolutionState: "resolved", standards: ["6.RP.A.2"],
      objectiveDetails: [{ id: objective.id, text: objective.objectiveText, requirement: "required", standardCodes: ["6.RP.A.2"] }],
      provenance: { curriculumVersionId: version.id, unitId: unit.id, objectiveIds: [objective.id], effectiveDate: new Date().toISOString().slice(0, 10) },
    } : {}), { status: String(url).includes("/curriculum-context") || String(url).includes("/grounding-bundle") ? 200 : 404, headers: { "content-type": "application/json" } })) as any;
    const token = await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });
    const headers = { authorization: `Bearer ${token}` };
    const prepare = (resumeSessionId?: string, prepareRequestId?: string) => app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers, payload: { learnerId: learner.id, tutorSlug: "nova", resumeSessionId, prepareRequestId } });
    await db.update(tables.curriculumObjectiveStandards).set({ validationStatus: "pending" }).where(eq(tables.curriculumObjectiveStandards.objectiveId, objective.id));
    const unresolved = await prepare();
    assert.equal(unresolved.statusCode, 422, unresolved.body);
    assert.equal(unresolved.json().code, "instruction_contract_unresolved");
    assert.ok(unresolved.json().remediation);
    assert.equal((await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.learnerId, learner.id))).length, 0);
    await db.update(tables.curriculumObjectiveStandards).set({ validationStatus: "valid" }).where(eq(tables.curriculumObjectiveStandards.objectiveId, objective.id));
    const launchKey = crypto.randomUUID();
    const canonicalFetch = globalThis.fetch;
    const client = await import("../../../apps/web/src/lib/api/lesson-shell.js");
    const transportPaths: string[] = [];
    let loseResponse = true;
    globalThis.fetch = (async (url: any, init?: any) => {
      if (!String(url).startsWith("/api/bff/learning/")) return canonicalFetch(url, init);
      transportPaths.push(String(url));
      const response = await app.inject({ method: init.method, url: String(url).replace("/api/bff/learning", ""), headers, payload: JSON.parse(init.body) });
      if (loseResponse) { loseResponse = false; throw new DOMException("Synthetic loss AFTER commit", "TimeoutError"); }
      return new Response(response.body, { status: response.statusCode, headers: { "content-type": "application/json" } });
    }) as any;
    const launch = { learnerId: learner.id, tutorSlug: "nova", prepareRequestId: launchKey };
    assert.equal((await client.prepareLessonShell(launch)).error?.code, "NETWORK");
    assert.equal((await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.learnerId, learner.id))).length, 1);
    const recovered = await client.prepareLessonShell(launch);
    assert.equal(recovered.data?.status, "ready", JSON.stringify(recovered));
    assert.equal(transportPaths.length, 2, "no local route can become a second authority");
    globalThis.fetch = canonicalFetch;
    const ready = await prepare(undefined, launchKey);
    assert.equal(ready.statusCode, 200, ready.body);
    assert.equal(ready.json().status, "ready", ready.body);
    const sessionId = ready.json().sessionId;
    assert.equal(recovered.data?.sessionId, sessionId);
    const [stored] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, sessionId));
    const persisted = (stored.sessionData as any).lessonShell.instructionContract;
    assert.equal(persisted.digest, ready.json().instructionContract.digest);
    assert.equal(persisted.target.grade, "6"); assert.equal(persisted.access.readingDemand, "2");
    const [planRow] = await db.select().from(tables.adaptiveLessonPlans).where(eq(tables.adaptiveLessonPlans.lessonSessionId, sessionId));
    assert.equal((planRow.targetStandard as any).instructionContractDigest, persisted.digest);
    const advanced = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/answer`, headers,
      payload: { stepId: "welcome", clientEventId: `welcome-${stamp}`, response: {}, inputMode: "tap", hintsUsed: 0 } });
    assert.equal(advanced.statusCode, 200, advanced.body);
    const resumed = await prepare(sessionId);
    assert.equal(resumed.statusCode, 200, resumed.body); assert.equal(resumed.json().status, "ready", resumed.body);
    assert.equal(resumed.json().sessionId, sessionId);
    // Simulate a committed prepare whose response never reached the client.
    // Reconnects (even simultaneous ones) recover the SAME durable cursor.
    const reconnects = await Promise.all([prepare(undefined, launchKey), prepare(undefined, launchKey)]);
    for (const reconnect of reconnects) {
      assert.equal(reconnect.statusCode, 200, reconnect.body);
      assert.equal(reconnect.json().sessionId, sessionId);
      assert.equal(reconnect.json().stepIndex, 1);
    }
    assert.equal((await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.learnerId, learner.id))).length, 1);

    const [foreignTenant] = await db.insert(tables.tenants).values({ name: `Foreign ${stamp}`, type: "B2C_FAMILY" }).returning();
    const foreignToken = await signJWT({ sub: parent.id, tenantId: foreignTenant.id, role: "PARENT" });
    const foreignRead = await app.inject({ method: "GET", url: `/api/learning/lesson-shell/${sessionId}`, headers: { authorization: `Bearer ${foreignToken}` } });
    assert.equal(foreignRead.statusCode, 403, foreignRead.body);
    const [siblingUser] = await db.insert(tables.users).values({ tenantId: tenant.id, name: "Sibling fixture", email: `sibling-${stamp}@test.invalid`, role: "LEARNER" }).returning();
    const [sibling] = await db.insert(tables.learners).values({ tenantId: tenant.id, userId: siblingUser.id, parentId: parent.id, name: "Sibling fixture", gradeLevel: "6" }).returning();
    const [siblingRevision] = await db.insert(tables.learnerAdaptiveProfiles).values({ tenantId: tenant.id, learnerId: sibling.id, enrolledGrade: "6", targetCurriculumGrade: "6", reviewStatus: "approved", reviewedBy: parent.id, accessProfile: { readingAccessLevel: "2" } } as any).returning();
    await db.insert(tables.consents).values({ tenantId: tenant.id, subjectId: sibling.id, consentType: "child_data_collection", granted: true, grantedById: parent.id, purpose: "runtime-personalization", effectiveFrom: new Date(Date.now() - 60_000) } as any);
    await db.insert(tables.brainStates).values({ tenantId: tenant.id, learnerId: sibling.id, version: 1, approvalStatus: "approved", learningProfileRevisionId: siblingRevision.id, curriculumAlignment: { grade_band: "6" } } as any);
    await db.insert(tables.learnerProfiles).values({ tenantId: tenant.id, learnerId: sibling.id, baselineCompletedAt: new Date() } as any);
    const switched = await app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers, payload: { learnerId: sibling.id, tutorSlug: "nova", resumeSessionId: sessionId, prepareRequestId: launchKey } });
    assert.equal(switched.statusCode, 409, switched.body);
    assert.equal((await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.learnerId, sibling.id))).length, 0);

    const workingFetch = globalThis.fetch;
    for (const status of [0, 503, 403, 404]) {
      globalThis.fetch = (async (url: any, options?: any) => {
        if (!String(url).includes("/curriculum-context")) return workingFetch(url, options);
        if (status === 0) throw new Error("Synthetic resolver transport loss");
        return new Response("{}", { status });
      }) as any;
      const unavailable = await prepare(sessionId);
      assert.equal(unavailable.statusCode, status === 403 ? 403 : status === 404 ? 422 : 503, unavailable.body);
      assert.equal(unavailable.json().code, status === 403 ? "curriculum_policy_forbidden" : status === 404 ? "curriculum_content_unavailable" : "curriculum_transport_unavailable");
    }
    globalThis.fetch = workingFetch;
    globalThis.fetch = (async (url: any, options?: any) => {
      if (String(url).includes("/grounding-bundle")) throw new Error("Synthetic transport interruption");
      return workingFetch(url, options);
    }) as any;
    const disconnected = await prepare(sessionId);
    assert.equal(disconnected.statusCode, 503, disconnected.body);
    assert.equal(disconnected.json().code, "curriculum_transport_unavailable", disconnected.body);
    globalThis.fetch = workingFetch;
    assert.equal((await prepare(sessionId)).json().stepIndex, 1);
    // In-place profile or curriculum mutations must not relabel old content.
    await db.update(tables.learnerAdaptiveProfiles).set({ accessProfile: { readingAccessLevel: "1" } }).where(eq(tables.learnerAdaptiveProfiles.id, revision.id));
    assert.equal((await prepare(sessionId)).statusCode, 409);
    await db.update(tables.learnerAdaptiveProfiles).set({ accessProfile: revision.accessProfile }).where(eq(tables.learnerAdaptiveProfiles.id, revision.id));
    await db.update(tables.curriculumUnitObjectives).set({ objectiveText: "Changed objective" } as any).where(eq(tables.curriculumUnitObjectives.id, objective.id));
    assert.equal((await prepare(sessionId)).statusCode, 409);
    await db.update(tables.curriculumUnitObjectives).set({ objectiveText: objective.objectiveText } as any).where(eq(tables.curriculumUnitObjectives.id, objective.id));
    assert.equal((await prepare(sessionId)).json().stepIndex, 1);
    assert.deepEqual(resumed.json().instructionContract, ready.json().instructionContract);
    const read = await app.inject({ method: "GET", url: `/api/learning/lesson-shell/${sessionId}`, headers });
    assert.equal(read.statusCode, 200, read.body); assert.equal(read.json().instructionContract.digest, persisted.digest);
    // Generated ready journeys use synthetic HTTP model/evaluator evidence, not qualification.
    process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
    const fallbackKey = crypto.randomUUID();
    const fallback = await app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers,
      payload: { learnerId: learner.id, tutorSlug: "nova", startFresh: true, prepareRequestId: fallbackKey } });
    assert.equal(fallback.statusCode, 200, fallback.body);
    assert.equal(fallback.json().status, "ready", fallback.body);
    const [fallbackSession] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, fallback.json().sessionId));
    assert.equal(fallbackSession.contentSource, "authored_fallback");
    const validReview = template.instructionEvidence!.review;
    template.instructionEvidence!.review = { ...validReview!, verdicts: { ...validReview!.verdicts, access: "fail" } };
    const badFallback = await app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers,
      payload: { learnerId: learner.id, tutorSlug: "nova", startFresh: true, prepareRequestId: crypto.randomUUID() } });
    assert.equal(badFallback.statusCode, 422, badFallback.body);
    const [preservedFallback] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, fallbackSession.id));
    assert.equal(preservedFallback.status, "IN_PROGRESS", "failed fresh launch cannot abandon prior accepted work");
    template.instructionEvidence!.review = validReview;
    process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
    process.env.AIVO_LESSON_MODEL_DIGEST = `sha256:${"1".repeat(64)}`;
    process.env.AIVO_LESSON_EVALUATOR_DIGEST = `sha256:${"2".repeat(64)}`;
    const serviceFetch = globalThis.fetch; let generationCalls = 0;
    globalThis.fetch = (async (url: any, options?: any) => {
      if (!String(url).endsWith("/api/ai/generate")) return serviceFetch(url, options);
      generationCalls++;
      const context = JSON.parse(options.body).curriculum_context;
      const payload = { ...template.lesson, instructionKey: context.instructionKey, standardCode: context.target.standardCode, sourceChunks: chunks };
      return new Response(JSON.stringify({ content: JSON.stringify(payload), model: "synthetic-model", quality_gate_passed: true,
        quality_gate_log: { instructionEvaluation: { version: "instruction-evaluation/1", instructionKey: context.instructionKey,
          contextHash: digest(context), artifactHash: digest(payload), modelDigest: context.execution.model, evaluatorDigest: context.execution.evaluator,
          generationReceiptId: "SYNTHETIC-GENERATION", evaluationReceiptId: "SYNTHETIC-EVALUATION", verdicts: Object.fromEntries(["objective", "subject", "source", "access", "language", "answers"].map(k => [k, "pass"])) } } }), { headers: { "content-type": "application/json" } });
    }) as any;
    const fresh = (prepareRequestId = crypto.randomUUID()) => app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers, payload: { learnerId: learner.id, tutorSlug: "nova", startFresh: true, prepareRequestId } });
    const freshKey = crypto.randomUUID();
    const generated = await fresh(freshKey);
    assert.equal(generated.statusCode, 200, generated.body);
    assert.equal(generated.json().status, "ready", generated.body);
    const [generatedSession] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, generated.json().sessionId));
    assert.equal(generatedSession.contentSource, "generated");
    const freshReplay = await fresh(freshKey);
    assert.equal(freshReplay.statusCode, 200, freshReplay.body);
    assert.equal(freshReplay.json().sessionId, generatedSession.id, "lost startFresh response cannot abandon the newly created session");
    const [script] = await db.select().from(tables.generatedLessonScripts).where(eq(tables.generatedLessonScripts.id, generatedSession.generatedScriptId!));
    assert.ok((script.qualityLog as any).originalGeneration.evaluation.evaluationReceiptId);
    const generatedAgain = await fresh();
    assert.equal(generatedAgain.statusCode, 200, generatedAgain.body);
    assert.equal(generatedAgain.json().status, "ready", generatedAgain.body);
    assert.equal(generationCalls, 1, "same authorized inputs reuse original cache evidence");
    const [againSession] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, generatedAgain.json().sessionId));
    assert.equal(againSession.generatedScriptId, generatedSession.generatedScriptId);
    assert.deepEqual((againSession.sessionData as any).lessonShell.groundingReceipt, (generatedSession.sessionData as any).lessonShell.groundingReceipt);
    const answer = (stepId: string, clientEventId: string, response: object) => app.inject({ method: "POST", url: `/api/learning/lesson-shell/${againSession.id}/answer`, headers,
      payload: { stepId, clientEventId, response, inputMode: "tap", hintsUsed: 0 } });
    assert.equal((await answer("welcome", `generated-welcome-${stamp}`, {})).statusCode, 200);
    await db.insert(tables.lessonShellEvents).values({ tenantId: tenant.id, learnerId: learner.id, lessonSessionId: againSession.id,
      tutorSlug: "nova", eventType: "stage_idle", stepId: "target-check", clientEventId: `idle-${stamp}`, payload: { fixture: "SYNTHETIC-TEST-ONLY" } });
    const barrier = await answer("target-check", `barrier-${stamp}`, { choiceIndex: 0 });
    assert.equal(barrier.statusCode, 200, barrier.body);
    const academicKey = `independent-${stamp}`;
    const committedAnswer = await answer("target-check", academicKey, { choiceIndex: 0 });
    assert.equal(committedAnswer.statusCode, 200, committedAnswer.body);
    const answerReplays = await Promise.all([answer("target-check", academicKey, { choiceIndex: 0 }), answer("target-check", academicKey, { choiceIndex: 0 })]);
    for (const replay of answerReplays) assert.equal(replay.statusCode, 200, replay.body);
    const responseRows = await db.select().from(tables.learningResponseEvidence).where(eq(tables.learningResponseEvidence.sessionId, againSession.id));
    assert.equal(responseRows.filter(e => e.eventKey === academicKey).length, 1);
    assert.equal(responseRows.find(e => e.eventKey === academicKey)?.independent, true, "a barrier does not consume an academic attempt");
    assert.equal(responseRows.find(e => e.eventKey === `barrier-${stamp}`)?.independent, false);
    assert.equal(responseRows.find(e => e.eventKey === `barrier-${stamp}`)?.barrier, "timeout");
    assert.equal((await answer("reflect", `reflect-${stamp}`, {})).statusCode, 200);
    const completed = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${againSession.id}/complete`, headers, payload: {} });
    assert.equal(completed.statusCode, 200, completed.body);
    assert.equal(completed.json().summary.progression.approvedForPromotion, false);
    await db.update(tables.consents).set({ revokedAt: new Date() }).where(eq(tables.consents.id, consent.id));
    assert.equal((await prepare(sessionId)).statusCode, 422);
    const afterRevoke = await app.inject({ method: "GET", url: `/api/learning/lesson-shell/${sessionId}`, headers });
    assert.equal(afterRevoke.statusCode, 409, afterRevoke.body);
    const deniedAnswer = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/answer`, headers,
      payload: { stepId: "target-check", clientEventId: `revoked-${stamp}`, response: { choiceIndex: 0 }, inputMode: "tap", hintsUsed: 0 } });
    assert.equal(deniedAnswer.statusCode, 409, deniedAnswer.body);
  } finally {
    templates.splice(originalCount);
    globalThis.fetch = originalFetch;
    for (const [key, value] of [["AIVO_LESSON_SCRIPT_MODE", originalEnv.mode], ["AIVO_LESSON_MODEL_DIGEST", originalEnv.model], ["AIVO_LESSON_EVALUATOR_DIGEST", originalEnv.evaluator]]) {
      if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
    }
    await app.close(); await tables.closeDb(db);
  }
});
