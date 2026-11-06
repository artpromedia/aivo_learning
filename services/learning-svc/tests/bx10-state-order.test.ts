/**
 * BX10 phase 2 item 5 — the planner follows the state's order (pure).
 *
 * The brain-svc ZIP-jurisdiction tier serves `zipJurisdiction.stateOrder`
 * (contract B.2) built from a state's ingested standards. The only loaded
 * state is the SYNTHETIC `us-zz` fixture (packages/content-pack/data/us-zz,
 * grades 1-2 math, invented codes ZZ.M.<g>.<n> crosswalked to CCSS) — no
 * TEKS text or code is used anywhere. Pinned here:
 *   1. a us-zz state order reorders the sequencer's focus: the walk teaches
 *      the state's NEXT standard (by order) instead of the generic pick,
 *      skipping standards whose crosswalk names no graph skill and moving on
 *      once a standard's skills are mastered;
 *   2. teacher syllabus beats ZIP: a teacher-published resolver target keeps
 *      the state order away from the planner (bundle.stateOrder null) and
 *      the walk teaches the teacher's objective;
 *   3. a CCSS-proxy state (ccss_proxy_for_va) carries no order → normal walk;
 *   4. matrixCurriculumOf widening (contract E.4): proxy → us-ccss, a state
 *      pack → (US-ZZ, us-zz-fixture) with the typed `unsupported` cell, the
 *      committed matrix untouched; unknown frameworks stay {null, null}.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { COVERAGE_MATRIX } from "@aivo/serving-coverage";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import { resolveInstructionalTarget } from "../src/services/instructional-target.js";
import {
  crosswalkCode,
  selectStateStandardFocus,
  stateOrderFromContext,
} from "../src/services/state-order-focus.js";
import {
  matrixCurriculumOf,
  servedCurriculumFromContext,
  servingCellFor,
} from "../src/services/adaptive-teaching-prepare.js";

const FIXTURE = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../packages/content-pack/data/us-zz/catalogue.json", import.meta.url)),
    "utf8",
  ),
) as { stateStandards: { stateCode: string; framework: string }; skills: Array<Record<string, any>> };

/** brain-svc build_state_order over the fixture (contract B.2 shape). */
function stateOrderBlock(grade: string) {
  const standards = FIXTURE.skills
    .filter((s) => s.gradeBand === grade)
    .map((s) => ({
      code: s.stateCode,
      order: s.stateOrder,
      skillId: s.id,
      label: s.label,
      crosswalk: s.crosswalk,
      crosswalkCodes: (s.crosswalk as string[]).map((c) => crosswalkCode(c)).filter(Boolean),
    }))
    .sort((a, b) => a.order - b.order);
  return {
    stateCode: FIXTURE.stateStandards.stateCode,
    framework: FIXTURE.stateStandards.framework,
    subject: "math",
    gradeBand: grade,
    standards,
  };
}

function zipContext(grade: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    learnerId: "00000000-0000-4000-8000-0000000000aa",
    tenantId: "00000000-0000-4000-8000-0000000000bb",
    subject: "math",
    schoolingMode: "homeschool",
    deliveryMode: "homeschool_adaptive",
    curriculumSource: "jurisdictional_curriculum",
    curriculumSourceTier: "zip_jurisdiction",
    sourceStatus: "standards_catalogue",
    gradeLevel: grade,
    resolutionState: "resolved",
    standards: [],
    objectiveDetails: [],
    zipJurisdiction: {
      tier: "zip_jurisdiction",
      status: "resolved",
      zip: "00001",
      leaid: null,
      state: "ZZ",
      framework: "us-zz-fixture",
      provenance: "state_standards",
      stateStandardsIngested: true,
      adultNotice: null,
      contentSource: "state_standards",
      districtPublicCurriculum: null,
      candidates: [],
      stateOrder: stateOrderBlock(grade),
    },
    provenance: { curriculumSource: "jurisdictional_curriculum", sourceTier: "zip_jurisdiction", degradationReason: null },
    degradationReason: null,
    fallbackUsed: false,
    ...overrides,
  };
}

function plan(grade: string, deliveryLevel: string, extra: Record<string, unknown> = {}) {
  return planAdaptiveLesson({
    learnerId: "00000000-0000-4000-8000-0000000000aa",
    tenantId: "00000000-0000-4000-8000-0000000000bb",
    tutorSlug: "nova",
    subject: "math",
    alignment: { grade_band: grade, delivery_levels: { math: deliveryLevel } },
    learnerGradeLevel: grade,
    functioningLevel: "STANDARD",
    activeAccommodations: [],
    scaffoldLevels: null,
    masteredSkillIds: new Set(),
    recentSkillIds: new Set(),
    schoolingMode: "homeschool",
    ...extra,
  } as any)!;
}

test("crosswalk twin matches brain-svc next_grade.crosswalk_code", () => {
  assert.equal(crosswalkCode("ccss.math.1.oa.a.1"), "1.OA.A.1");
  assert.equal(crosswalkCode("ccss.ela.rf.k.1"), "RF.K.1");
  assert.equal(crosswalkCode("us-zz-fixture.math.1.1"), null);
});

test("1. a us-zz state order reorders the focus: the state's next standard, in order", () => {
  const order = stateOrderFromContext(zipContext("2"));
  assert.ok(order, "a state_standards ZIP context yields its order");
  assert.deepEqual(order!.standards.map((s) => s.code), ["ZZ.M.2.1", "ZZ.M.2.2", "ZZ.M.2.3"]);

  const generic = plan("2", "2");
  // Since the 2026-11-06 promotion the Wave-1 graph enriches the grade-2
  // walk; its first generic pick is the data standard (2.MD.D.10).
  assert.equal(generic.skill?.skillId, "ccss-math.2.MD.D.10", "the generic walk's first pick");
  assert.equal(generic.stateStandard, null);

  const stated = plan("2", "2", { stateOrder: order });
  assert.equal(stated.skill?.skillId, "ccss-math.2.NBT.A.1", "ZZ.M.2.1 crosswalks to 2.NBT.A.1");
  assert.deepEqual(stated.stateStandard, {
    stateCode: "ZZ",
    code: "ZZ.M.2.1",
    order: 4,
    framework: "us-zz-fixture",
    provenance: "state_standards",
    crosswalkCodes: ["2.NBT.A.1"],
  });
  assert.ok(stated.skillDecision.selectionReasonCodes.includes("canonical-target-focus"));
  assert.ok(stated.explanations.some((e) => e.decision === "state standards order: next ZZ.M.2.1"));
  // Child copy names no state code and no grade.
  const learnerCopy = stated.explanations.map((e) => e.learnerFacingSummary).join(" ");
  assert.doesNotMatch(learnerCopy, /ZZ\.M|grade \d/i);

  // Mastered → the next standard. Since the 2026-11-06 promotion the Wave-1
  // graph carries 2.OA.A.1, so ZZ.M.2.2 now resolves instead of being passed
  // over — the order is followed standard by standard.
  const after = plan("2", "2", { stateOrder: order, masteredSkillIds: new Set(["ccss-math.2.NBT.A.1"]) });
  assert.equal(after.skill?.skillId, "ccss-math.2.OA.A.1");
  assert.equal(after.stateStandard?.code, "ZZ.M.2.2");
  // A standard whose crosswalked skill no graph carries is still passed over
  // (never invented): with ZZ.M.2.1 and ZZ.M.2.2 mastered, ZZ.M.2.3 serves,
  // and with all three mastered nothing is left.
  const third = plan("2", "2", {
    stateOrder: order,
    masteredSkillIds: new Set(["ccss-math.2.NBT.A.1", "ccss-math.2.OA.A.1"]),
  });
  assert.equal(third.stateStandard?.code, "ZZ.M.2.3");
  assert.equal(
    selectStateStandardFocus(
      order,
      "math",
      // ZZ.M.2.3 matches BOTH promoted carriers of 2.MD.A.1 (the base skill
      // and the Wave-1 .tools variant) — the focus clears only when every
      // matched skill is mastered.
      new Set([
        "ccss-math.2.NBT.A.1",
        "ccss-math.2.OA.A.1",
        "ccss-math.2.MD.A.1",
        "ccss-math.2.MD.A.1.tools",
      ]),
    ),
    null,
  );
});

test("1b. delivery level and bridges apply exactly as BX06: the window stays [delivery .. grade]", () => {
  const order = stateOrderFromContext(zipContext("2"));
  // A grade-2 learner delivered at 1: the focus 2.NBT.A.1 is in the window
  // [1..2] but its prerequisite 1.NBT.B.2 sits inside it unmastered → the
  // walk takes the prerequisite path (BX06), never skips the child's level.
  const p = plan("2", "1", { stateOrder: order });
  assert.equal(p.skill?.skillId, "ccss-math.1.NBT.B.2");
  assert.equal(p.skillDecision.canonicalFocus?.outcome, "prerequisite_path");
  assert.equal(p.skillDecision.canonicalFocus?.bridgeDestinationSkillId, "ccss-math.2.NBT.A.1");
  assert.equal(p.curriculumTarget?.targetStatus, "bridge_only");
  assert.equal(p.stateStandard?.code, "ZZ.M.2.1");
});

test("2. teacher syllabus beats ZIP: a teacher target keeps the state order off the planner", async () => {
  const teacherObjective = "00000000-0000-4000-8000-0000000000c1";
  const ctx = zipContext("2", {
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceTier: "teacher_plan",
    curriculumVersionId: "00000000-0000-4000-8000-0000000000c2",
    sourceStatus: "published",
    activeUnit: "Shapes",
    activeUnitId: "00000000-0000-4000-8000-0000000000c3",
    standards: ["2.G.A.1"],
    objectiveDetails: [
      { id: teacherObjective, text: "Recognize and draw shapes.", standardCodes: ["2.G.A.1"], skillRefs: ["ccss-math.2.G.A.1"], mappingStatus: "confirmed" },
    ],
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.includes("/curriculum-context")) {
      return new Response(JSON.stringify(ctx), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  try {
    const bundle = await resolveInstructionalTarget({
      learnerId: "00000000-0000-4000-8000-0000000000aa",
      subject: "math",
      tenantId: "00000000-0000-4000-8000-0000000000bb",
    });
    assert.equal(bundle.stateOrder, null, "the teacher's syllabus outranks the ZIP tier");
    assert.equal(bundle.plannerTargetSource, "resolver");
    const p = plan("2", "2", { canonicalCurriculumTarget: bundle.canonicalForPlanner, stateOrder: bundle.stateOrder });
    assert.equal(p.skill?.skillId, "ccss-math.2.G.A.1");
    assert.equal(p.objectiveBinding?.state, "bound");
    assert.equal(p.stateStandard, null);
    // Even if a state order were handed over, a canonical focus wins.
    const forced = plan("2", "2", { canonicalCurriculumTarget: bundle.canonicalForPlanner, stateOrder: stateOrderFromContext(zipContext("2")) });
    assert.equal(forced.skill?.skillId, "ccss-math.2.G.A.1");
    assert.equal(forced.stateStandard, null);

    // The same learner on the ZIP tier (no published curriculum) gets the order.
    globalThis.fetch = (async () =>
      new Response(JSON.stringify(zipContext("2")), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const zipBundle = await resolveInstructionalTarget({
      learnerId: "00000000-0000-4000-8000-0000000000aa",
      subject: "math",
      tenantId: "00000000-0000-4000-8000-0000000000bb",
    });
    assert.equal(zipBundle.plannerTargetSource, "none");
    assert.equal(zipBundle.stateOrder?.stateCode, "ZZ");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("3. a CCSS-proxy state (no SOL ingested) carries no order → the normal walk", () => {
  const va = zipContext("2", {
    zipJurisdiction: {
      tier: "zip_jurisdiction",
      status: "resolved",
      state: "VA",
      framework: "us-ccss",
      provenance: "ccss_proxy_for_va",
      stateStandardsIngested: false,
      stateOrder: null,
    },
  });
  assert.equal(stateOrderFromContext(va), null);
  // A split ZIP (selection_required) never yields an order either.
  assert.equal(stateOrderFromContext(zipContext("2", { zipJurisdiction: { status: "selection_required", provenance: null, stateOrder: null } })), null);
  // And a state order on a non-ZIP tier is ignored.
  assert.equal(stateOrderFromContext(zipContext("2", { curriculumSourceTier: "jurisdiction_label" })), null);
  assert.deepEqual(servedCurriculumFromContext(va), { framework: "us-ccss", provenance: "ccss_proxy_for_va", stateCode: "VA" });
});

test("4. matrixCurriculumOf widening through the one table; the committed matrix is untouched", () => {
  assert.deepEqual(matrixCurriculumOf("us-ccss", { provenance: "ccss_proxy_for_tx" }), { jurisdiction: "US", curriculum: "us-ccss" });
  assert.deepEqual(matrixCurriculumOf("us-ccss", { provenance: "ccss_proxy_for_va" }), { jurisdiction: "US", curriculum: "us-ccss" });
  assert.deepEqual(
    matrixCurriculumOf("us-zz-fixture", { provenance: "state_standards", stateCode: "ZZ" }),
    { jurisdiction: "US-ZZ", curriculum: "us-zz-fixture" },
  );
  // state_standards without a state code cannot name a pair: typed unsupported.
  assert.deepEqual(matrixCurriculumOf("us-zz-fixture", { provenance: "state_standards" }), { jurisdiction: null, curriculum: null });
  // Unknown frameworks stay {null, null} (b24 parity unchanged).
  assert.deepEqual(matrixCurriculumOf("us-zz-fixture"), { jurisdiction: null, curriculum: null });
  assert.deepEqual(matrixCurriculumOf("tx-teks"), { jurisdiction: null, curriculum: null });

  // No committed cell names a state pack (never a synthetic us-zz cell).
  const named = Object.values(COVERAGE_MATRIX.pools).flatMap((pool) => pool.cells.map((c) => `${c.jurisdiction}:${c.curriculum}`));
  assert.ok(!named.some((k) => k.includes("us-zz") || k.startsWith("US-")), "matrix carries no state-pack cell");

  // The serving cell follows the SERVED framework when the ZIP tier won.
  const served = servedCurriculumFromContext(zipContext("4"));
  assert.deepEqual(served, { framework: "us-zz-fixture", provenance: "state_standards", stateCode: "ZZ" });
  const stateCell = servingCellFor({ subject: "Mathematics", targetGrade: "4", servedLocale: "en-US", curriculumFramework: "us-ccss", servedCurriculum: served });
  assert.equal(stateCell.matched, false);
  assert.equal(stateCell.cellState, "unsupported");
  // A proxy state serves CCSS → it matches the us-ccss cell, whatever the label.
  const proxyCell = servingCellFor({
    subject: "Mathematics",
    targetGrade: "4",
    servedLocale: "en-US",
    curriculumFramework: "uk-national",
    servedCurriculum: { framework: "us-ccss", provenance: "ccss_proxy_for_tx", stateCode: "TX" },
  });
  assert.equal(proxyCell.cellRef, "aivo-tutor/math/3-5/en/US/us-ccss");
  // Not the ZIP tier → no served override (the label/tenant default decide).
  assert.equal(servedCurriculumFromContext(zipContext("4", { curriculumSourceTier: "teacher_plan" })), null);
});
