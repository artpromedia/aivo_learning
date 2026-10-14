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
    const prepare = (resumeSessionId?: string) => app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers, payload: { learnerId: learner.id, tutorSlug: "nova", resumeSessionId } });
    await db.update(tables.curriculumObjectiveStandards).set({ validationStatus: "pending" }).where(eq(tables.curriculumObjectiveStandards.objectiveId, objective.id));
    const unresolved = await prepare();
    assert.equal(unresolved.statusCode, 422, unresolved.body);
    assert.equal(unresolved.json().code, "instruction_contract_unresolved");
    assert.ok(unresolved.json().remediation);
    assert.equal((await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.learnerId, learner.id))).length, 0);
    await db.update(tables.curriculumObjectiveStandards).set({ validationStatus: "valid" }).where(eq(tables.curriculumObjectiveStandards.objectiveId, objective.id));
    const ready = await prepare();
    assert.equal(ready.statusCode, 200, ready.body);
    assert.equal(ready.json().status, "ready", ready.body);
    const sessionId = ready.json().sessionId;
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
    assert.deepEqual(resumed.json().instructionContract, ready.json().instructionContract);
    const read = await app.inject({ method: "GET", url: `/api/learning/lesson-shell/${sessionId}`, headers });
    assert.equal(read.statusCode, 200, read.body); assert.equal(read.json().instructionContract.digest, persisted.digest);
    // Generated ready journeys use synthetic HTTP model/evaluator evidence, not qualification.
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
    const fresh = () => app.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers, payload: { learnerId: learner.id, tutorSlug: "nova", startFresh: true } });
    const generated = await fresh();
    assert.equal(generated.statusCode, 200, generated.body);
    assert.equal(generated.json().status, "ready", generated.body);
    const [generatedSession] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, generated.json().sessionId));
    assert.equal(generatedSession.contentSource, "generated");
    const [script] = await db.select().from(tables.generatedLessonScripts).where(eq(tables.generatedLessonScripts.id, generatedSession.generatedScriptId!));
    assert.ok((script.qualityLog as any).originalGeneration.evaluation.evaluationReceiptId);
    const generatedAgain = await fresh();
    assert.equal(generatedAgain.statusCode, 200, generatedAgain.body);
    assert.equal(generatedAgain.json().status, "ready", generatedAgain.body);
    assert.equal(generationCalls, 1, "same authorized inputs reuse original cache evidence");
    const [againSession] = await db.select().from(tables.lessonSessions).where(eq(tables.lessonSessions.id, generatedAgain.json().sessionId));
    assert.equal(againSession.generatedScriptId, generatedSession.generatedScriptId);
    assert.deepEqual((againSession.sessionData as any).lessonShell.groundingReceipt, (generatedSession.sessionData as any).lessonShell.groundingReceipt);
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
