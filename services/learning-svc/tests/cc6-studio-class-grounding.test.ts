/**
 * CC6 part two (audit U1, U2, S6): Lesson Studio generation sends the same
 * class grounding as a Lesson Shell lesson: the unit, the class-objective
 * block (binding and role), the teacher constraints, the source anchor and
 * the teacher's material.
 *
 * The pure cases pin the rules (bound only, the kit's passage limits, the
 * digests a reserve lesson is matched on). The Postgres cases run the real
 * prepare route with ai-svc and family-svc stubbed at the HTTP seam.
 *
 * LABEL: ci-local-synthetic. Every model reply is an authored kit fixture;
 * synthetic learners and synthetic teacher material only.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { teacherMaterialContentHash, teacherMaterialWire, type TeacherMaterialExcerpt } from "@aivo/aivo-intelligence-contracts";
import type { CurriculumObjectiveBinding } from "@aivo/pedagogy";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { buildPublicMessages } from "../src/services/generated-studio-v1/index.js";
import {
  STUDIO_CLASS_GROUNDING_ENV,
  mergeStudioSourceMaterials,
  studioClassGroundingContext,
  studioClassGroundingDigest,
  studioClassGroundingEnabled,
  studioClassGroundingProvenance,
  studioClassSourceDigest,
  studioGroundingPassages,
  studioReserveGroundingMatches,
  type StudioClassGrounding,
} from "../src/services/studio-class-grounding.js";
import { TEACHER_MATERIAL_ENV } from "../src/services/teacher-material.js";
import { aiStopped, authorize, bootLs3, growthAssignment, kitReplyFor, kitRequest, learner, prepareStudio, rows, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();

/* --------------------------------- Fixtures -------------------------------- */

const UNIT = "33333333-3333-4333-8333-333333333333";
const OBJECTIVE = "44444444-4444-4444-8444-444444444444";
const DOC = "55555555-5555-4555-8555-555555555555";
// Grade-4 skill of the Math graph the tutor (nova) teaches.
const SKILL = "ccss-math.4.OA.A.3";

function excerpt(kind: TeacherMaterialExcerpt["kind"], text: string, page: number | null = 4, section: string | null = "Lesson 3"): TeacherMaterialExcerpt {
  return { kind, text, anchor: { documentId: DOC, page, section }, unitId: UNIT, objectiveId: OBJECTIVE, contentHash: teacherMaterialContentHash(text) };
}

function binding(state: "bound" | "unbound"): CurriculumObjectiveBinding {
  return {
    state,
    basis: state === "bound" ? "skill_ref" : null,
    reason: state === "bound" ? null : "teacher_objective_unbound",
    objectiveId: OBJECTIVE,
    objectiveText: "Solve multistep word problems",
    unitTitle: "Operations",
    sourceType: null,
    mappingStatus: state === "bound" ? "confirmed" : "unmapped",
    mappedSkillIds: state === "bound" ? [SKILL] : [],
    destinationSkillId: null,
    pathDistance: null,
    walkedSkillId: SKILL,
    classClaimAllowed: state === "bound",
  } as CurriculumObjectiveBinding;
}

function grounding(over: Partial<StudioClassGrounding> = {}): StudioClassGrounding {
  return {
    curriculumVersionId: "66666666-6666-4666-8666-666666666666",
    unitId: UNIT,
    unitTitle: "Operations",
    objectiveId: OBJECTIVE,
    binding: binding("bound"),
    teacherConstraints: ["Use base-ten blocks", "Show the work on a number line"],
    sourceAnchor: { label: "Unit 2 plan", page: 4, locator: "Lesson 3" },
    teacherMaterial: [excerpt("worked_example", "Ana had 12 apples and gave away 5.\n12 - 5 = 7, so 7 are left."), excerpt("vocabulary", "sum, difference, total")],
    materialComplete: true,
    ...over,
  };
}

/* ------------------------------- Pure rules -------------------------------- */

test("CC6 Studio: grounding is on only for LEARNING_STUDIO_CLASS_GROUNDING=on", () => {
  assert.equal(studioClassGroundingEnabled({}), false);
  assert.equal(studioClassGroundingEnabled({ [STUDIO_CLASS_GROUNDING_ENV]: "true" }), false);
  assert.equal(studioClassGroundingEnabled({ [STUDIO_CLASS_GROUNDING_ENV]: " ON " }), true);
});

test("CC6 Studio: a bound lesson gets the teacher's methods and material as quoted passages; an unbound one gets none", () => {
  const g = grounding();
  const passages = studioGroundingPassages(g);
  assert.deepEqual(passages[0], { label: "Teacher's required methods and materials (Unit 2 plan, p. 4)", text: "Use base-ten blocks\nShow the work on a number line" });
  const wire = teacherMaterialWire(g.teacherMaterial);
  assert.deepEqual(passages.slice(1), [
    { label: `Teacher's worked example (${wire[0]!.anchor_label})`, text: wire[0]!.text },
    { label: `Teacher's key vocabulary (${wire[1]!.anchor_label})`, text: wire[1]!.text },
  ]);
  assert.deepEqual(studioGroundingPassages(grounding({ binding: binding("unbound") })), [], "an unbound lesson never carries the class source");
  assert.deepEqual(studioGroundingPassages(null), []);
  // No constraints: only the material.
  assert.equal(studioGroundingPassages(grounding({ teacherConstraints: [] })).length, 2);
});

test("CC6 Studio: a passage the kit would refuse is left out instead of failing the lesson; control characters and length are bounded", () => {
  const g = grounding({
    teacherConstraints: ["Use\tcounters"],
    teacherMaterial: [excerpt("passage", "Write to ms.teacher@example.org with questions."), excerpt("practice_item", "x".repeat(5000))],
  });
  const passages = studioGroundingPassages(g);
  assert.equal(passages[0]!.text, "Use counters");
  assert.ok(!passages.some((p) => p.text.includes("@")), "the passage with an email address is dropped");
  for (const p of passages) {
    assert.ok(p.label.length <= 160 && p.text.length <= 4000);
  }
  // The kit's own builder accepts the merged context and refuses the raw one.
  const context = kitRequest("growth-table");
  const merged = mergeStudioSourceMaterials(context.sourceMaterials, passages);
  assert.doesNotThrow(() => buildPublicMessages({ context: { ...context, sourceMaterials: merged } }));
  assert.throws(() =>
    buildPublicMessages({ context: { ...context, sourceMaterials: [{ label: "Teacher's passage", text: "Write to ms.teacher@example.org with questions." }] } }),
  );
});

test("CC6 Studio: the assignment's own passages come first; the class source fills what the kit's limits leave", () => {
  const own = [{ label: "Field notes", text: "Mint grew 4 cm and basil grew 3 cm." }];
  const added = studioGroundingPassages(grounding());
  const merged = mergeStudioSourceMaterials(own, added);
  assert.deepEqual(merged[0], own[0]);
  assert.equal(merged.length, 1 + added.length);
  assert.deepEqual(mergeStudioSourceMaterials(merged, added), merged, "a passage already there is not added twice");
  const full = Array.from({ length: 8 }, (_, i) => ({ label: `Own ${i}`, text: "text" }));
  assert.equal(mergeStudioSourceMaterials(full, added).length, 8, "at most eight passages");
  const big = [{ label: "Big", text: "y".repeat(3990) }, { label: "Big 2", text: "y".repeat(3990) }, { label: "Big 3", text: "y".repeat(3990) }];
  const capped = mergeStudioSourceMaterials(big, added);
  assert.ok(capped.reduce((n, m) => n + m.label.length + m.text.length, 0) <= 12000, "at most 12000 characters");
});

test("CC6 Studio: curriculum_context carries the Shell's unit, class-objective and class-source blocks", () => {
  const g = grounding();
  const ctx = studioClassGroundingContext(g);
  assert.deepEqual(ctx.activeUnit, { id: UNIT, title: "Operations" });
  assert.equal((ctx.classObjective as any).binding, "bound");
  assert.equal((ctx.classObjective as any).instruction, "teach this class objective at the learner's delivery level");
  assert.deepEqual(ctx.teacherConstraints, g.teacherConstraints);
  assert.deepEqual(ctx.sourceAnchor, { label: "Unit 2 plan", page: 4, locator: "Lesson 3" });
  assert.deepEqual(ctx.teacher_material, teacherMaterialWire(g.teacherMaterial));
  const unbound = studioClassGroundingContext(grounding({ binding: binding("unbound"), teacherConstraints: [], sourceAnchor: null, teacherMaterial: [] }));
  assert.equal((unbound.classObjective as any).instruction, "practice only: this lesson is not the class objective and must not claim to be");
  assert.equal("teacherConstraints" in unbound || "teacher_material" in unbound || "sourceAnchor" in unbound, false);
  assert.deepEqual(studioClassGroundingContext(null), {});
});

test("CC6 Studio: the digests a reserve lesson is matched on; an outage compares without the material", () => {
  const g = grounding();
  const same = grounding();
  assert.equal(studioClassGroundingDigest(g), studioClassGroundingDigest(same));
  const newMaterial = grounding({ teacherMaterial: [excerpt("worked_example", "Ben had 9 pears and ate 2.")] });
  assert.notEqual(studioClassGroundingDigest(newMaterial), studioClassGroundingDigest(g));
  assert.equal(studioClassSourceDigest(newMaterial), studioClassSourceDigest(g), "the source digest leaves the material out");
  assert.notEqual(studioClassSourceDigest(grounding({ teacherConstraints: ["Use counters"] })), studioClassSourceDigest(g));
  assert.equal(studioClassGroundingDigest(null), null);

  const stored = studioClassGroundingProvenance(g);
  assert.equal(studioReserveGroundingMatches(stored, same), true);
  assert.equal(studioReserveGroundingMatches(stored, newMaterial), false, "new material: not served");
  assert.equal(studioReserveGroundingMatches(stored, grounding({ teacherMaterial: [], materialComplete: false })), true, "material unknown now: compared without it");
  assert.equal(studioReserveGroundingMatches(stored, grounding({ teacherConstraints: [], materialComplete: false })), false);
  assert.equal(studioReserveGroundingMatches(undefined, null), true, "no grounding then or now");
  assert.equal(studioReserveGroundingMatches(undefined, g), false);
  assert.equal(studioReserveGroundingMatches(stored, null), false);
  // The provenance record is content-free: hashes, never the teacher's text.
  assert.ok(!JSON.stringify(stored).includes("apples"));
});

/* ------------------------- Prepare over Postgres -------------------------- */

let t: Ls3Harness;
let harnessFetch: typeof fetch;
let studioReserve: typeof import("../src/services/lesson-studio-reserve.js");
let resolveForAssignment: typeof import("../src/routes/lesson-studio.js").resolveForAssignment;
const TOUCHED = [STUDIO_CLASS_GROUNDING_ENV, TEACHER_MATERIAL_ENV, "FAMILY_SVC_URL"] as const;
const saved: Record<string, string | undefined> = {};

/** The family-svc material route: "v1" or "v2" material, or "down" (503). */
const material = { mode: "v1" as "v1" | "v2" | "down", calls: [] as Array<{ url: string; key: string | null }> };

function materialFor(mode: "v1" | "v2", unitId: string, objectiveId: string): TeacherMaterialExcerpt[] {
  const text = mode === "v1" ? "Ana had 12 apples and gave away 5.\n12 - 5 = 7, so 7 are left." : "Ben had 9 pears and ate 2.\n9 - 2 = 7, so 7 are left.";
  return [{ ...excerpt("worked_example", text), unitId, objectiveId }];
}

before(async () => {
  if (SKIP) return;
  for (const k of TOUCHED) saved[k] = process.env[k];
  process.env[STUDIO_CLASS_GROUNDING_ENV] = "on";
  process.env[TEACHER_MATERIAL_ENV] = "on";
  process.env.FAMILY_SVC_URL = "http://family.test";
  t = await bootLs3();
  studioReserve = await import("../src/services/lesson-studio-reserve.js");
  ({ resolveForAssignment } = await import("../src/routes/lesson-studio.js"));
  harnessFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input?.url ?? String(input);
    if (url.startsWith("http://family.test/")) {
      material.calls.push({ url, key: (init?.headers?.["x-internal-key"] as string | undefined) ?? null });
      if (material.mode === "down") return new Response("unavailable", { status: 503 });
      const u = new URL(url);
      const unitId = u.pathname.split("/").at(-2)!;
      return new Response(JSON.stringify({ excerpts: materialFor(material.mode, unitId, u.searchParams.get("objectiveId") ?? "") }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return harnessFetch(input, init);
  }) as typeof fetch;
});
after(async () => {
  if (SKIP) return;
  globalThis.fetch = harnessFetch;
  await t.close();
  for (const k of TOUCHED) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const ok = (res: { status: number; raw: string }) => assert.equal(res.status, 200, res.raw.slice(0, 600));
const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : res.rows);

/** A teacher's published unit with one objective mapped to SKILL (bound) and one unmapped. */
async function seedCurriculum(fam: Family) {
  const { curriculumSources, curriculumVersions, curriculumVersionUnits, curriculumUnitObjectives } = t.h.dbm as any;
  const [source] = await t.h.db.insert(curriculumSources).values({ tenantId: fam.tenantId, authorityType: "classroom_teacher", authorityRef: fam.parentId, authorityName: "Synthetic Teacher", sourceType: "teacher_supplied" }).returning();
  const [version] = await t.h.db.insert(curriculumVersions).values({ sourceId: source.id, tenantId: fam.tenantId, subject: "math", gradeLevel: "4", title: `CC6 4 Math ${fam.learnerId.slice(0, 8)}`, status: "PUBLISHED", createdBy: fam.parentId }).returning();
  const [unit] = await t.h.db.insert(curriculumVersionUnits).values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Operations", pacingStart: "2026-11-30", pacingEnd: "2026-12-18" }).returning();
  const [mapped] = await t.h.db
    .insert(curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 0,
      objectiveText: "Solve multistep word problems",
      skillRefs: [{ graph: "ccss-math-1-8", skillId: SKILL }],
      mappingStatus: "confirmed",
      mappingSource: "standard",
      teacherConstraints: ["Use base-ten blocks", "Show the work on a number line"],
      sourceAnchor: { label: "Unit 2 plan", page: 4, locator: "Lesson 3" },
    })
    .returning();
  const [unmapped] = await t.h.db.insert(curriculumUnitObjectives).values({ unitId: unit.id, orderIndex: 1, objectiveText: "Number talks", mappingStatus: "unmapped" }).returning();
  return { version, unit, mapped, unmapped };
}

/** The growth lesson assigned on the Math skill for a curriculum objective. */
function assignmentFor(fam: Family, objectiveId: string, tag: string): Record<string, any> {
  const base = growthAssignment(fam, "growth-table", { assignmentId: `asg-cc6-${tag}`, occurrenceId: `occ-cc6-${tag}` });
  return { ...base, objective: { ...base.objective, id: objectiveId, graphSkillId: SKILL }, plan: { ...base.plan, subject: "Math", subjectSlug: "math" } };
}

async function reserveRows(learnerId: string): Promise<any[]> {
  return rowsOf(await t.h.db.execute(sql`SELECT * FROM lesson_reserve_items WHERE learner_id = ${learnerId}::uuid AND format = 'lesson_studio_v1' ORDER BY created_at`));
}

test("CC6 Studio e2e: a bound objective's lesson is generated with the teacher's methods and material, and a reopen fetches nothing", { skip: SKIP }, async () => {
  t.setAi((body) => kitReplyFor(body));
  material.mode = "v1";
  const fam = await learner(t.h, { grade: "4" });
  const { unit, mapped } = await seedCurriculum(fam);
  const body = assignmentFor(fam, mapped.id, `bound-${randomUUID().slice(0, 8)}`);
  assert.equal((await authorize(t, body)).status, 200);
  const calls = material.calls.length;
  const start = t.ai.length;
  const res = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
  ok(res);

  assert.equal(material.calls.length - calls, 1, "one material request for the generation");
  const call = material.calls.at(-1)!;
  assert.ok(call.url.includes(`/api/family/internal/curriculum/units/${unit.id}/material?`));
  assert.ok(call.url.includes(`objectiveId=${mapped.id}`) && call.url.includes(`tenantId=${fam.tenantId}`));
  assert.ok(call.key, "the internal key is sent");

  const sent = t.ai[start]!.body;
  const expected = materialFor("v1", unit.id, mapped.id);
  const wire = teacherMaterialWire(expected);
  assert.deepEqual(sent.studio_request.context.sourceMaterials, [
    { label: "Teacher's required methods and materials (Unit 2 plan, p. 4)", text: "Use base-ten blocks\nShow the work on a number line" },
    { label: `Teacher's worked example (${wire[0]!.anchor_label})`, text: wire[0]!.text },
  ]);
  const cc = sent.curriculum_context;
  assert.equal(cc.curriculumSource, "lesson_studio_assignment");
  assert.deepEqual(cc.activeUnit, { id: unit.id, title: "Operations" });
  assert.equal(cc.classObjective.binding, "bound");
  assert.equal(cc.classObjective.objectiveId, mapped.id);
  assert.deepEqual(cc.teacherConstraints, ["Use base-ten blocks", "Show the work on a number line"]);
  assert.deepEqual(cc.sourceAnchor, { label: "Unit 2 plan", page: 4, locator: "Lesson 3" });
  assert.deepEqual(cc.teacher_material, wire);

  const [generation] = await rows(t, "lesson_studio_generations", { learner_id: fam.learnerId });
  const recorded = generation.provenance.classGrounding;
  assert.equal(recorded.binding, "bound");
  assert.equal(recorded.unitId, unit.id);
  assert.equal(recorded.materialComplete, true);
  assert.deepEqual(recorded.teacherMaterial, [{ kind: "worked_example", contentHash: expected[0]!.contentHash }]);
  assert.match(recorded.digest, /^sha256:[0-9a-f]{64}$/);
  // The assignment brought no passages of its own: the review's source-fidelity check does not start for the class source.
  const [review] = await rows(t, "lesson_studio_reviews", { learner_id: fam.learnerId });
  assert.equal(review.checks.checks.find((c: any) => c.id === "source_fidelity").outcome, "not_run");

  // Opening again reopens the generation: no model call, no material request.
  const again = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
  ok(again);
  assert.equal(again.body.generationId, res.body.generationId);
  assert.equal(t.ai.length - start, 1);
  assert.equal(material.calls.length - calls, 1);
});

test("CC6 Studio e2e: an unbound objective gets the unit and the practice-only role, and no class source", { skip: SKIP }, async () => {
  t.setAi((body) => kitReplyFor(body));
  material.mode = "v1";
  const fam = await learner(t.h, { grade: "4" });
  const { unit, unmapped } = await seedCurriculum(fam);
  const body = assignmentFor(fam, unmapped.id, `unbound-${randomUUID().slice(0, 8)}`);
  assert.equal((await authorize(t, body)).status, 200);
  const calls = material.calls.length;
  const start = t.ai.length;
  ok(await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId }));
  assert.equal(material.calls.length, calls, "no material is asked for");
  const sent = t.ai[start]!.body;
  assert.equal(sent.studio_request.context.sourceMaterials, undefined);
  const cc = sent.curriculum_context;
  assert.deepEqual(cc.activeUnit, { id: unit.id, title: "Operations" });
  assert.equal(cc.classObjective.binding, "unbound");
  assert.equal(cc.classObjective.instruction, "practice only: this lesson is not the class objective and must not claim to be");
  assert.equal(cc.teacherConstraints, undefined);
  assert.equal(cc.sourceAnchor, undefined);
  assert.equal(cc.teacher_material, undefined);
});

test("CC6 Studio e2e: with the flag off the request is as before", { skip: SKIP }, async () => {
  t.setAi((body) => kitReplyFor(body));
  material.mode = "v1";
  process.env[STUDIO_CLASS_GROUNDING_ENV] = "off";
  try {
    const fam = await learner(t.h, { grade: "4" });
    const { mapped } = await seedCurriculum(fam);
    const body = assignmentFor(fam, mapped.id, `off-${randomUUID().slice(0, 8)}`);
    assert.equal((await authorize(t, body)).status, 200);
    const calls = material.calls.length;
    const start = t.ai.length;
    ok(await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId }));
    assert.equal(material.calls.length, calls);
    const sent = t.ai[start]!.body;
    assert.equal(sent.studio_request.context.sourceMaterials, undefined);
    assert.equal(sent.curriculum_context.classObjective, undefined);
    assert.equal(sent.curriculum_context.activeUnit, undefined);
    const [generation] = await rows(t, "lesson_studio_generations", { learner_id: fam.learnerId });
    assert.equal(generation.provenance.classGrounding, undefined);
  } finally {
    process.env[STUDIO_CLASS_GROUNDING_ENV] = "on";
  }
});

test("CC6 Studio e2e: a reserve lesson made from older material is withdrawn, not served; a family-svc outage at serve time keeps it", { skip: SKIP }, async () => {
  const fill = (fam: Family) => studioReserve.fillStudioReserve(t.h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, trigger: "nightly" }, { resolve: resolveForAssignment });

  // Material changed after the fill: the row is withdrawn as curriculum_changed and the fresh failure stays a typed 503.
  t.setAi((body) => kitReplyFor(body));
  material.mode = "v1";
  const famA = await learner(t.h, { grade: "4" });
  const a = await seedCurriculum(famA);
  const bodyA = assignmentFor(famA, a.mapped.id, `reserve-a-${randomUUID().slice(0, 8)}`);
  assert.equal((await authorize(t, bodyA)).status, 200);
  assert.equal((await fill(famA)).filled, 1);
  const [itemA] = await reserveRows(famA.learnerId);
  assert.match(itemA.quality_gate_result.provenance.classGrounding.digest, /^sha256:/);
  material.mode = "v2";
  t.setAi(() => aiStopped("unavailable"));
  const refused = await prepareStudio(t, famA, { assignmentId: bodyA.assignmentId, occurrenceId: bodyA.occurrenceId });
  assert.equal(refused.status, 503, refused.raw.slice(0, 300));
  assert.equal(refused.body.code, "lesson_generation_unavailable");
  const [withdrawn] = await reserveRows(famA.learnerId);
  assert.equal(withdrawn.state, "invalidated");
  assert.equal(withdrawn.invalidated_reason, "curriculum_changed");

  // Same material: the reserve lesson stands in for the failed generation.
  t.setAi((body) => kitReplyFor(body));
  material.mode = "v1";
  const famB = await learner(t.h, { grade: "4" });
  const b = await seedCurriculum(famB);
  const bodyB = assignmentFor(famB, b.mapped.id, `reserve-b-${randomUUID().slice(0, 8)}`);
  assert.equal((await authorize(t, bodyB)).status, 200);
  assert.equal((await fill(famB)).filled, 1);
  t.setAi(() => aiStopped("unavailable"));
  const served = await prepareStudio(t, famB, { assignmentId: bodyB.assignmentId, occurrenceId: bodyB.occurrenceId });
  ok(served);
  assert.equal(served.body.serveState, "reserve");

  // family-svc down at serve time: the material is unknown, so the lesson is compared without it and served.
  t.setAi((body) => kitReplyFor(body));
  material.mode = "v1";
  const famC = await learner(t.h, { grade: "4" });
  const c = await seedCurriculum(famC);
  const bodyC = assignmentFor(famC, c.mapped.id, `reserve-c-${randomUUID().slice(0, 8)}`);
  assert.equal((await authorize(t, bodyC)).status, 200);
  assert.equal((await fill(famC)).filled, 1);
  material.mode = "down";
  t.setAi(() => aiStopped("unavailable"));
  const outage = await prepareStudio(t, famC, { assignmentId: bodyC.assignmentId, occurrenceId: bodyC.occurrenceId });
  ok(outage);
  assert.equal(outage.body.serveState, "reserve");
  material.mode = "v1";
});
