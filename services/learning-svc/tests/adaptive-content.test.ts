/** Synthetic machinery fixtures only: no model, human-review or production qualification. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { contentInstructionKey, lessonInstructionDigest, type LessonInstructionContract } from "@aivo/aivo-intelligence-contracts";
import { createDb, closeDb, generatedLessonScripts } from "@aivo/db";
import { eq } from "drizzle-orm";
import { getTemplatesForTutor, selectLesson, composeLesson } from "@aivo/lesson-shell";
import { dbScriptStore, resolveLeveledTemplate, validateGeneratedTemplate, type LeveledCell, type GeneratedScriptRow, type ScriptStore } from "../src/services/lesson-script-generator.js";
import { contentCacheKey, contentCacheIdentity, generationInputs, digest, LESSON_EVALUATOR_VERSION, executionPins } from "../src/services/lesson-content-identity.js";
import { verifyGroundingBundle } from "../src/services/curriculum-grounding-client.js";
import { generateLessonContent } from "../src/services/content-generator.js";
import { authoredArtifactHash, verifyAuthoredInstruction } from "../src/services/authored-instruction-gate.js";
import { buildGroundingReceipt } from "../src/services/grounding-receipt.js";
import { runGroundingGates } from "../src/services/grounding-gates.js";

const log = { warn() {}, info() {} };
const passes = Object.fromEntries(["objective", "subject", "source", "access", "language", "answers"].map(k => [k, "pass"]));

export function fixture() {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  process.env.AIVO_LESSON_MODEL_DIGEST = `sha256:${"1".repeat(64)}`;
  process.env.AIVO_LESSON_EVALUATOR_DIGEST = `sha256:${"2".repeat(64)}`;
  const c: LessonInstructionContract = { contractVersion: "lesson-instruction/1", digest: "", tenantId: "tenant-a", learnerId: "learner-a", tutorSlug: "nova", subject: "math",
    scope: { profileRevision: { id: "profile-1", version: 1 }, consent: { id: "consent-1", subjectId: "learner-a", tenantId: "tenant-a", granted: true, revokedAt: null,
      purpose: "runtime-personalization", effectiveFrom: "2026-01-01T00:00:00.000Z" },
      curriculum: { authority: "teacher", versionId: "version-1", digest: "sha256:published-tree", unitId: "unit-1", objectiveId: "objective-1", standardCodes: ["6.RP.A.2"], path: "enrolled", authorization: null },
      instructionLanguage: "en", targetLanguage: null, domain: { state: "estimated", estimate: 0, uncertainty: 1, sufficiency: "insufficient", observedAt: null, freshness: "unknown", evidenceIds: [] } as any,
      requiredSources: [{ id: "source-1", digest: "sha256:published-tree", authority: "teacher" }], qualification: { scope: "local-fixture-only", status: "unqualified", evidenceId: null }, decidedAt: "2026-10-14T00:00:00.000Z" },
    target: { grade: "6", skillId: "unit-rate", objective: "Find a unit rate.", standardCode: "6.RP.A.2" },
    access: { readingDemand: "2", languageComplexity: "simple", responseModes: ["tap"], accommodations: [], essentialConstraints: { choiceCount: 2 } },
    scaffold: { policy: "test", rung: 0, temporarySupportsOnly: true }, objectives: [{ role: "target", skillId: "unit-rate", objective: "Find a unit rate.", targetCredit: true }],
    independentChecks: [{ skillId: "unit-rate", objectiveId: "objective-1", required: true, supportsAllowed: false }],
    measurement: { policy: "fixture", separateSupportedEvidence: true, bridgeEarnsTargetCredit: false }, retention: { policy: "fixture", dueAt: null, state: "not_scheduled" },
    provenance: { plannerVersion: "test", reasonCodes: [], evidenceIds: [] } };
  c.digest = lessonInstructionDigest(c);
  const text = c.target.objective;
  const bundle = { assignmentRefs: ["synthetic-assignment"], tenantId: c.tenantId, learnerId: c.learnerId, versionId: c.scope.curriculum.versionId, sourceId: "source-1", unitId: "unit-1", objectiveId: "objective-1",
    subject: "math", grade: "6", objective: text, standards: ["6.RP.A.2"], chunks: [{ sourceId: "objective:objective-1", text, kind: "published_objective",
      contentHash: `sha256:${createHash("sha256").update(text).digest("hex")}` }] };
  const cell: LeveledCell = { instructionContract: c, groundingBundle: bundle, pinnedSources: bundle.chunks.map(({ sourceId, contentHash }) => ({ sourceId, contentHash })),
    tutorSlug: "nova", subject: "math", topic: c.target.objective, skillCode: c.target.skillId, gradeTarget: "6", deliveryLevel: "2", readingDemand: "2", functioningLevel: "STANDARD",
    difficultyBand: "on_grade", locale: "en", accessPlanClass: "standard", brainContext: { tenant_id: c.tenantId, learner_id: c.learnerId } };
  const payload = { instructionKey: contentInstructionKey(c), skillCode: c.target.skillId, standardCode: c.target.standardCode,
    sourceChunks: cell.pinnedSources,
    title: "Find a rate", objective: c.target.objective, why: "We share books.", already: [], byEnd: "Find a rate.", nextUp: "Try more.", homeworkTie: null,
    steps: [{ id: "welcome", kind: "welcome", stage: "ready", prompt: "Let's share.", hints: [] },
      { id: "check", kind: "mcq", stage: "show", prompt: "12 / 3 = ?", choices: [{ t: "4", correct: true }, { t: "3" }], hints: [], isCheck: true,
        instruction: { role: "target", skillId: c.target.skillId, objectiveId: c.scope.curriculum.objectiveId } },
      { id: "reflect", kind: "reflect", stage: "reflect", prompt: "Was it fun?", hints: [] }] };
  return { c, cell, payload, bundle };
}

function fakeGenerate(cell: LeveledCell, payload: unknown, transform = (proof: any) => proof) {
  return (async (inputs: unknown) => {
    assert.deepEqual(inputs, generationInputs(cell));
    const proof = transform({ version: LESSON_EVALUATOR_VERSION, instructionKey: contentInstructionKey(cell.instructionContract!), artifactHash: digest(payload),
      contextHash: digest(generationInputs(cell).curriculumContext), modelDigest: executionPins().model, evaluatorDigest: executionPins().evaluator,
      generationReceiptId: "synthetic-generation", evaluationReceiptId: "synthetic-evaluation", verdicts: passes });
    return { content: JSON.stringify(payload), model: "synthetic-model", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true,
      qualityGateLog: { instructionEvaluation: proof } };
  }) as typeof generateLessonContent;
}

function memoryStore() {
  let cached: GeneratedScriptRow | null = null;
  const store: ScriptStore = { async loadActive() { return cached; }, async save(cell, row) {
    cached = { ...row, id: "original", cacheKey: contentCacheKey(cell), cacheIdentity: contentCacheIdentity(cell), createdAt: new Date() };
    return { id: "original" };
  } };
  return { store, get cached() { return cached!; } };
}

test("complete context, independent target validation and original immutable receipt on hit", async () => {
  const { cell, payload } = fixture(); const m = memoryStore();
  const first = await resolveLeveledTemplate(m.store, cell, log, fakeGenerate(cell, payload));
  assert.equal(first.outcome, "generated");
  const hit = await resolveLeveledTemplate(m.store, cell, log, (() => { throw Error("must not generate"); }) as never);
  assert.equal(hit.outcome, "generated");
  if (first.outcome === "generated" && hit.outcome === "generated") {
    assert.equal(hit.cacheHit, true); assert.deepEqual(hit.groundingReceipt, first.groundingReceipt);
    assert.strictEqual(hit.groundingReceipt, m.cached.qualityLog!.groundingReceipt);
    assert.ok(hit.groundingReceipt.validatorVerdicts.find(v => v.validatorKey === "source-integrity" && v.verdict === "pass"));
  }
  for (const change of [() => { payload.skillCode = "wrong"; }, () => { payload.standardCode = "wrong"; }, () => { payload.objective = "Wrong topic"; }]) {
    const copy = structuredClone(payload); change(); assert.equal(validateGeneratedTemplate(payload, cell), null); Object.assign(payload, copy);
  }
});

test("changed objective/curriculum/source/access/language/authorization/tenant cannot reuse or relabel", async () => {
  const { cell, payload } = fixture(); const m = memoryStore();
  assert.equal((await resolveLeveledTemplate(m.store, cell, log, fakeGenerate(cell, payload))).outcome, "generated");
  const changes = [
    (x: LeveledCell) => { x.instructionContract!.target.objective = "Find area."; },
    (x: LeveledCell) => { x.instructionContract!.scope.curriculum.versionId = "new-version"; },
    (x: LeveledCell) => { x.instructionContract!.scope.curriculum.digest = "new-tree"; },
    (x: LeveledCell) => { x.groundingBundle!.chunks[0].contentHash = "changed"; },
    (x: LeveledCell) => { x.groundingBundle!.assignmentRefs = ["new-assignment"]; },
    (x: LeveledCell) => { x.instructionContract!.access.essentialConstraints.choiceCount = 1; },
    (x: LeveledCell) => { x.instructionContract!.access.responseModes = ["aac"]; },
    (x: LeveledCell) => { x.instructionContract!.scope.instructionLanguage = "es"; },
    (x: LeveledCell) => { x.instructionContract!.scope.targetLanguage = "fr"; },
    (x: LeveledCell) => { x.instructionContract!.scope.curriculum.authorization = { id: "new-auth", kind: "teacher", actorId: "teacher", reason: "approved" }; },
    (x: LeveledCell) => { x.instructionContract!.scope.qualification.evidenceId = "new-eval"; },
    (x: LeveledCell) => { x.instructionContract!.tenantId = "tenant-b"; },
  ];
  const key = contentCacheKey(cell);
  for (const change of changes) {
    const changed = structuredClone(cell); change(changed);
    assert.notEqual(contentCacheKey(changed), key);
    assert.equal((await resolveLeveledTemplate(m.store, changed, log, fakeGenerate(changed, payload))).outcome, "failed");
  }
});

test("missing sources, missing/failed independent gates and mutated original evidence never qualify", async () => {
  const { cell, payload } = fixture();
  assert.equal(verifyGroundingBundle(cell.instructionContract!, { ...cell.groundingBundle!, chunks: [] }), false);
  assert.equal((await resolveLeveledTemplate(memoryStore().store, { ...cell, pinnedSources: [] }, log, fakeGenerate(cell, payload))).outcome, "failed");
  for (const verdict of ["fail", "unresolved", "not-run"]) {
    const r = await resolveLeveledTemplate(memoryStore().store, cell, log, fakeGenerate(cell, payload, p => ({ ...p, verdicts: { ...passes, subject: verdict } })));
    assert.equal(r.outcome, "failed");
  }
  const noCites = { ...payload, sourceChunks: [] };
  assert.equal((await resolveLeveledTemplate(memoryStore().store, cell, log, fakeGenerate(cell, noCites))).outcome, "failed");
  for (const mutate of [
    (r: GeneratedScriptRow) => { delete r.qualityLog!.groundingReceipt; },
    (r: GeneratedScriptRow) => { (r.qualityLog!.groundingReceipt as any).servedArtifactHash = "forged"; },
    (r: GeneratedScriptRow) => { (r.qualityLog!.originalGeneration as any).payload.sourceChunks = []; },
    (r: GeneratedScriptRow) => { (r.qualityLog!.originalGeneration as any).inputs.topic = "relabel"; },
    (r: GeneratedScriptRow) => { (r.qualityLog!.originalGeneration as any).evaluation.contextHash = "other"; },
  ]) {
    const m = memoryStore(); await resolveLeveledTemplate(m.store, cell, log, fakeGenerate(cell, payload)); mutate(m.cached);
    assert.equal((await resolveLeveledTemplate(m.store, cell, log, fakeGenerate(cell, payload))).outcome, "failed");
  }
});

test("authored/homework selection and composition retain exact target and original review", () => {
  const { c, cell, payload, bundle } = fixture();
  const t = validateGeneratedTemplate(payload, cell)!;
  const artifactHash = authoredArtifactHash(t);
  const checks = runGroundingGates({ lesson: t.lesson, target: { skillCode: c.target.skillId }, servedSkillCode: t.skillCode,
    pinnedSources: bundle.chunks, citedSourceChunkIds: bundle.chunks, requestedReadingDemand: c.access.readingDemand });
  t.instructionEvidence = { instructionKey: contentInstructionKey(c), sourceBundleHash: digest(bundle), sourceChunks: bundle.chunks,
    receipt: buildGroundingReceipt({ curriculumSource: bundle.sourceId, curriculumVersionId: bundle.versionId, unitId: bundle.unitId, objectiveId: bundle.objectiveId,
      standardRefs: bundle.standards, skillRefs: [t.skillCode], sourceChunkIds: bundle.chunks.map(x => x.sourceId), sourceDigests: Object.fromEntries(bundle.chunks.map(x => [x.sourceId, x.contentHash])),
      servedArtifactHash: artifactHash, gradeTarget: "6", readingDemand: "2", modelVersion: null, promptVersion: null, policyVersion: null, validatorVerdicts: checks.verdicts,
      origin: "authored", hardFailure: checks.hardFailure, operatorReviewRef: "SYNTHETIC-NOT-HUMAN-APPROVAL" }),
    review: { version: "authored-instruction-review/1", artifactHash, sourceBundleHash: digest(bundle), reviewRef: "SYNTHETIC-NOT-HUMAN-APPROVAL", verdicts: passes } };
  assert.ok(verifyAuthoredInstruction(t, c, bundle));
  const adaptation = { difficultyBand: "below_grade", subject: "math", masteryBySkill: {}, pacing: "slow" } as any;
  const templates = getTemplatesForTutor("nova"); templates.push(t);
  try {
    assert.equal(selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", instructionContract: c })?.template.id, t.id);
    assert.equal(selectLesson({ tutorSlug: "nova", adaptation, mode: "homework", instructionContract: c }), null);
    assert.deepEqual(composeLesson({ template: t, adaptation, mode: "lesson", scaffold: { level: 3 } }).lesson, t.lesson);
    const changed = structuredClone(c); changed.scope.targetLanguage = "fr";
    assert.equal(selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", instructionContract: changed }), null);
    assert.equal(verifyAuthoredInstruction(t, changed, bundle), null);
    t.lesson.steps[1].prompt = "Find area.";
    assert.equal(verifyAuthoredInstruction(t, c, bundle), null);
  } finally { templates.pop(); }
});

test("content-generator HTTP boundary forwards the entire canonical context", async () => {
  const { cell, payload } = fixture(); let received: any;
  const server = createServer(async (req, res) => {
    let body = ""; for await (const chunk of req) body += chunk; received = JSON.parse(body);
    res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ content: JSON.stringify(payload), model: "fixture", quality_gate_passed: true, quality_gate_log: {} }));
  });
  // The existing module's dev endpoint; no external backend or model is used.
  server.listen(3004, "127.0.0.1"); await once(server, "listening");
  try {
    await generateLessonContent(generationInputs(cell));
    assert.deepEqual(received.curriculum_context, generationInputs(cell).curriculumContext);
    assert.equal(received.curriculum_context.target.objective, cell.topic);
    assert.equal(received.curriculum_context.bundle.chunks[0].text, cell.topic);
  } finally { server.close(); await once(server, "close"); }
});

test("PostgreSQL stores original payload/proof, exact identity lookup, retirement and legacy isolation", { skip: !process.env.DATABASE_URL }, async () => {
  const db = createDb(process.env.DATABASE_URL!); const { cell, payload } = fixture();
  cell.brainContext.fixtureRun = crypto.randomUUID();
  const store = dbScriptStore(db); const ids: string[] = [];
  try {
    const first = await resolveLeveledTemplate(store, cell, log, fakeGenerate(cell, payload));
    assert.equal(first.outcome, "generated"); if (first.outcome !== "generated") return;
    ids.push(first.scriptId);
    const stored = await store.loadActive(cell); assert.ok(stored); assert.deepEqual((stored.qualityLog!.originalGeneration as any).payload, payload);
    const hit = await resolveLeveledTemplate(store, cell, log, (() => { throw Error("no generation"); }) as never);
    assert.equal(hit.outcome, "generated"); if (hit.outcome === "generated") assert.deepEqual(hit.groundingReceipt, first.groundingReceipt);
    for (const mutate of [
      (x: LeveledCell) => { x.instructionContract!.target.objective = "Find area."; },
      (x: LeveledCell) => { x.instructionContract!.scope.curriculum.versionId = "new-version"; },
      (x: LeveledCell) => { x.groundingBundle!.chunks[0].contentHash = "new-source"; },
      (x: LeveledCell) => { x.instructionContract!.access.essentialConstraints.choiceCount = 1; },
      (x: LeveledCell) => { x.instructionContract!.scope.targetLanguage = "fr"; },
      (x: LeveledCell) => { x.instructionContract!.tenantId = "other-private-tenant"; },
    ]) { const other = structuredClone(cell); mutate(other); assert.equal(await store.loadActive(other), null); }
    await db.update(generatedLessonScripts).set({ cacheKey: null, cacheIdentity: null }).where(eq(generatedLessonScripts.id, first.scriptId));
    assert.equal(await store.loadActive(cell), null);
    await db.update(generatedLessonScripts).set({ cacheKey: contentCacheKey(cell), cacheIdentity: contentCacheIdentity(cell), retiredAt: new Date() }).where(eq(generatedLessonScripts.id, first.scriptId));
    assert.equal(await store.loadActive(cell), null);
  } finally { for (const id of ids) await db.delete(generatedLessonScripts).where(eq(generatedLessonScripts.id, id)); await closeDb(db); }
});
