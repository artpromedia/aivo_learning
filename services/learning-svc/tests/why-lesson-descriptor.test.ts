/**
 * WhyLessonDescriptor assembly — pure truth conditions (syllabus-sync WS3).
 *
 * The descriptor is built strictly from PERSISTED provenance; these tests pin
 * the honesty rules: goal only from authoritative sources with learner-safe
 * titles, degraded states never claim a goal, forbidden content never leaks,
 * and the deterministic combination of focus/adaptation context.
 */
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assembleWhyLessonDescriptor,
  deriveAdaptationRows,
} from "../src/services/why-lesson.js";
import {
  buildResolvedTarget,
  canonicalTargetForPlanner,
  curriculumProvenanceValues,
  selectExternalFocusEntry,
  type ExternalFocusEntry,
} from "../src/services/instructional-target.js";
import { learnerSessionProvenance } from "../src/services/holiday-target.js";

/**
 * Port of the legacy chip's sentence choice (apps/mobile/src/lib/
 * whyLessonChip.ts `pickWhyLessonSentence`, the web WhyLessonChip twin) —
 * copied, not imported, so the server pins what both clients render from
 * the learner copy.
 */
const CHIP_CLASS_PLAN_SOURCES = new Set(["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]);
function chipSentence(
  source: string | null,
  prov: Record<string, unknown> | null,
): { kind: "classPlan"; unit: string } | { kind: "standards"; grade: string } | { kind: "fallback" } {
  const raw = prov?.unit;
  const s = typeof raw === "string" ? raw.trim() : "";
  const unit =
    s && s.length <= 80 && !s.includes("@") && !/\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g)$/i.test(s) ? s : null;
  if (source && CHIP_CLASS_PLAN_SOURCES.has(source) && unit) return { kind: "classPlan", unit };
  const grade = typeof prov?.gradeLevel === "string" && prov.gradeLevel.trim() ? prov.gradeLevel.trim() : null;
  if (source === "jurisdictional_curriculum" && grade) return { kind: "standards", grade };
  return { kind: "fallback" };
}

const AUTHORITATIVE_ROW = {
  curriculumSource: "teacher_uploaded_plan",
  curriculumProvenance: {
    unit: "Ratios & unit rates",
    gradeLevel: "6",
    degradationReason: null,
    // Copy rule: a class-plan goal is named only on the planner's verdict.
    objectiveBinding: { state: "bound", classClaimAllowed: true },
  },
  schoolingMode: "in_school",
  deliveryMode: "school_sync",
  curriculumVersionId: "11111111-1111-4111-8111-111111111111",
  startedAt: new Date("2026-08-27T12:00:00Z"),
};

test("authoritative source with learner-safe unit → goal card, goalUnchanged literal true", () => {
  const d = assembleWhyLessonDescriptor({
    row: AUTHORITATIVE_ROW,
    objectiveText: "Use ratio reasoning to solve unit-rate problems.",
  });
  assert.ok(d);
  assert.equal(d.goal.unitTitle, "Ratios & unit rates");
  assert.equal(d.goal.objectiveText, "Use ratio reasoning to solve unit-rate problems.");
  assert.equal(d.goalUnchanged, true);
  assert.equal(d.source, "teacher_uploaded_plan");
  assert.equal(d.degraded, undefined);
  assert.equal(d.checkedAt, "2026-08-27T12:00:00.000Z");
});

test("degraded fallback → honest card with ask path, NO goal claim", () => {
  const d = assembleWhyLessonDescriptor({
    row: {
      curriculumSource: "grade_level_fallback",
      curriculumProvenance: {
        degradationReason: "no_authoritative_curriculum_source",
        gradeLevel: "6",
      },
      deliveryMode: "degraded_fallback",
      startedAt: new Date(),
    },
  });
  assert.ok(d);
  assert.equal(d.goal.unitTitle, null);
  assert.equal(d.goal.objectiveText, null);
  assert.ok(d.degraded);
  assert.equal(d.degraded.reason, "no_authoritative_curriculum_source");
  assert.equal(d.degraded.askPath, "teacher");
  // The "goal stayed the same" seam must be hideable: no goal = no claim.
  // IX03: no grade reaches the child — the card's source line then renders
  // its plain grade-level wording (SourceProvenance with no gradeBand).
  assert.equal(d.goal.gradeBand, null);
});

test("file-name and address unit titles never reach the learner", () => {
  for (const unit of ["unit-3-syllabus.pdf", "ms.rivera@school.org", "x".repeat(81)]) {
    const d = assembleWhyLessonDescriptor({
      row: {
        ...AUTHORITATIVE_ROW,
        curriculumProvenance: { ...AUTHORITATIVE_ROW.curriculumProvenance, unit },
      },
    });
    // No safe title AND no objective → no goal → the descriptor degrades
    // honestly rather than leaking the unsafe title.
    assert.ok(d === null || d.goal.unitTitle === null, `leaked: ${unit}`);
  }
});

test("forbidden objective text (IEP/model/uuid) is dropped, never rendered", () => {
  const d = assembleWhyLessonDescriptor({
    row: AUTHORITATIVE_ROW,
    objectiveText: "IEP goal: decoding at grade 2",
  });
  assert.ok(d);
  assert.equal(d.goal.objectiveText, null);
  assert.equal(d.goal.unitTitle, "Ratios & unit rates"); // safe title survives
});

test("jurisdictional/standards source claims no class goal", () => {
  const d = assembleWhyLessonDescriptor({
    row: {
      curriculumSource: "jurisdictional_curriculum",
      curriculumProvenance: { unit: "Ratios", gradeLevel: "6", degradationReason: null },
      deliveryMode: "school_sync",
      startedAt: new Date(),
    },
  });
  // Not authoritative-class → no goal card; not degraded either (standards
  // are honest) → descriptor may be null and the chip renders its legacy
  // standards sentence.
  assert.ok(d === null || d.goal.unitTitle === null);
});

test("persisted external focus becomes a provider-attributed assignment card", () => {
  const d = assembleWhyLessonDescriptor({
    row: {
      ...AUTHORITATIVE_ROW,
      curriculumProvenance: {
        ...AUTHORITATIVE_ROW.curriculumProvenance,
        externalFocus: {
          itemTitle: "Ratio tables — Practice set B",
          provider: "google_classroom",
          dueAt: "2026-12-10T00:00:00Z",
          alternateUrl: "https://classroom.google.com/x",
        },
      },
    },
  });
  assert.ok(d?.assignmentContext);
  assert.equal(d.assignmentContext.title, "Ratio tables — Practice set B");
  assert.equal(d.assignmentContext.provider, "google_classroom");
  assert.equal(d.assignmentContext.alternateUrl, "https://classroom.google.com/x");
});

test("adaptation rows are derived support descriptions only", () => {
  const rows = deriveAdaptationRows(
    {
      languageComplexity: "4",
      readingDemand: "4",
      visualSupport: "high",
      audioSupport: true,
      responseMode: "any",
      choiceCount: 3,
      stepSize: "micro",
      examplesRequired: 1,
    },
    { gradeTarget: "6" },
  );
  const kinds = rows.map((r) => r.kind);
  assert.deepEqual(kinds, ["language", "chunking", "modality", "scaffold", "response", "support"]);
  for (const r of rows) {
    assert.ok(!/iep|diagnos|grade 4/i.test(r.learnerSafeLabel), r.learnerSafeLabel);
  }
});

test("no adaptation is claimed for an on-grade reader with no supports", () => {
  const rows = deriveAdaptationRows(
    { languageComplexity: "6", visualSupport: "none", audioSupport: false, stepSize: "standard", choiceCount: 0 },
    { gradeTarget: "6" },
  );
  assert.deepEqual(rows, []);
});

// ---------------------------------------------------------------------------
// Shared decision plane (WS4 parity): the SAME functions feed sessions.ts and
// lesson-shell.ts, so identical resolver context yields identical pins.
// ---------------------------------------------------------------------------

const CONTEXT = {
  learnerId: "L1",
  tenantId: "t1",
  subject: "math",
  schoolingMode: "in_school",
  deliveryMode: "school_sync",
  curriculumSource: "teacher_uploaded_plan",
  curriculumSourceId: "asg-1",
  curriculumVersionId: "ver-1",
  sourceStatus: "published",
  gradeLevel: "6",
  activeUnit: "Ratios & unit rates",
  activeUnitId: "unit-3",
  timezone: "America/Chicago",
  resolutionState: "resolved",
  resolverVersion: "curriculum-resolver/2",
  resolutionHash: `sha256:${"a".repeat(64)}`,
  standards: ["6.RP.A.2"],
  objectiveDetails: [
    { id: "obj-1", text: "Use ratio reasoning to solve unit-rate problems.", standardCodes: ["6.RP.A.2"] },
  ],
  provenance: {
    pacingPlanId: "plan-1",
    pacingWeekId: "week-14",
    effectiveDate: "2026-08-27",
    unitId: "unit-3",
    objectiveIds: ["obj-1"],
    assignmentId: "asg-1",
    curriculumVersionId: "ver-1",
    degradationReason: null,
  },
  degradationReason: null,
  fallbackUsed: false,
};

test("parity: one provenance mapping serves every runtime", () => {
  const cols = curriculumProvenanceValues(CONTEXT as never);
  assert.equal(cols.curriculumVersionId, "ver-1");
  assert.equal(cols.curriculumUnitId, "unit-3");
  assert.deepEqual(cols.curriculumObjectiveIds, ["obj-1"]);
  assert.equal(cols.pacingPlanId, "plan-1");
  assert.equal(cols.pacingWeekId, "week-14");
  assert.equal(cols.effectiveDate, "2026-08-27");
  // Deterministic: the same context always maps identically.
  assert.deepEqual(cols, curriculumProvenanceValues(CONTEXT as never));
});

test("canonical planner target preserves the published objective identity", () => {
  const { target: canonical, source } = canonicalTargetForPlanner(CONTEXT as never);
  assert.ok(canonical);
  assert.equal(source, "resolver");
  assert.equal(canonical.objectiveText, "Use ratio reasoning to solve unit-rate problems.");
  assert.equal(canonical.unitTitle, "Ratios & unit rates");
  assert.equal(canonical.curriculumVersionId, "ver-1");
  assert.equal(canonical.gradeTarget, "6");
  assert.deepEqual(canonical.standardCodes, ["6.RP.A.2"]);
  // Non-authoritative context → no canonical target (graph walk stands).
  const fallback = canonicalTargetForPlanner({ ...CONTEXT, curriculumSource: "grade_level_fallback" } as never);
  assert.equal(fallback.target, null);
  assert.equal(fallback.source, "none");
});

test("R07: a selected same-version external alignment PRIORITIZES the planner objective", () => {
  const entry = {
    id: "queue-1",
    sourceType: "EXTERNAL_ASSIGNMENT",
    priority: 10,
    priorityReason: "DUE_SOON",
    state: "ACTIVE",
    dueAt: null,
    item: { id: "item-1", title: "Unit rates worksheet 4", itemKind: "ASSIGNMENT", alternateUrl: null },
    provenance: {
      provider: "google_classroom",
      curriculumVersionId: "ver-1",
      unitId: "unit-override",
      objectiveIds: ["obj-2"],
    },
  };
  const contextWithSecondObjective = {
    ...CONTEXT,
    objectiveDetails: [
      ...(CONTEXT as any).objectiveDetails,
      { id: "obj-2", text: "Compare unit rates across representations.", standardCodes: ["6.RP.A.3"] },
    ],
  };
  const { target, source } = canonicalTargetForPlanner(contextWithSecondObjective as never, entry as never);
  assert.ok(target);
  assert.equal(source, "external_alignment");
  // The ALIGNED objective forms the immediate target…
  assert.equal(target.objectiveId, "obj-2");
  assert.equal(target.objectiveText, "Compare unit rates across representations.");
  assert.equal(target.unitId, "unit-override");
  assert.deepEqual(target.standardCodes, ["6.RP.A.3"]);
  // …inside the SAME published version — never the item title as objective.
  assert.equal(target.curriculumVersionId, "ver-1");
  assert.notEqual(target.objectiveText, "Unit rates worksheet 4");

  // A STALE alignment (different version) never redirects the planner.
  const stale = canonicalTargetForPlanner(
    contextWithSecondObjective as never,
    { ...entry, provenance: { ...entry.provenance, curriculumVersionId: "ver-OLD" } } as never,
  );
  assert.equal(stale.source, "resolver");
  assert.equal(stale.target?.objectiveId, (CONTEXT as any).objectiveDetails[0].id);

  // Supplemental practice does not steer the canonical target.
  const supplemental = canonicalTargetForPlanner(contextWithSecondObjective as never, entry as never, {
    supplementalRequested: true,
  });
  assert.equal(supplemental.source, "resolver");

  // An aligned objective the resolver no longer details keeps the id with a
  // NULL text for the planner to map — a task title is never substituted.
  const unknownObjective = canonicalTargetForPlanner(
    CONTEXT as never,
    { ...entry, provenance: { ...entry.provenance, objectiveIds: ["obj-unknown"] } } as never,
  );
  assert.equal(unknownObjective.source, "external_alignment");
  assert.equal(unknownObjective.target?.objectiveId, "obj-unknown");
  assert.equal(unknownObjective.target?.objectiveText, null);
});

test("wire-contract target: resolved context validates, unavailable is typed + retryable", async () => {
  const { resolvedInstructionalTargetSchema } = await import(
    "@aivo/aivo-intelligence-contracts/schema"
  );
  const resolved = buildResolvedTarget({
    context: CONTEXT as never,
    learnerId: "L1",
    tenantId: "t1",
    subject: "math",
    externalFocusEntry: null,
    supplementalRequested: false,
  });
  const parsed = resolvedInstructionalTargetSchema.safeParse(resolved);
  assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues, null, 1));
  assert.equal(resolved.resolutionState, "resolved");
  assert.equal(resolved.curriculum.curriculumVersionId, "ver-1");

  const unavailable = buildResolvedTarget({
    context: null,
    learnerId: "L1",
    tenantId: "t1",
    subject: "math",
    externalFocusEntry: null,
    supplementalRequested: false,
  });
  assert.equal(unavailable.resolutionState, "unavailable");
  assert.ok(unavailable.degradation);
  assert.equal(unavailable.degradation.code, "resolver_unavailable");
  assert.equal(unavailable.degradation.retryable, true);
  const parsedU = resolvedInstructionalTargetSchema.safeParse(unavailable);
  assert.ok(parsedU.success, JSON.stringify(parsedU.success ? null : parsedU.error.issues, null, 1));
});

test("focus policy: supplemental items only through an explicit supplemental launch", () => {
  const entries: ExternalFocusEntry[] = [
    {
      id: "q1",
      sourceType: "EXTERNAL_ASSIGNMENT",
      priority: 100,
      priorityReason: "DUE_SOON",
      state: "ACTIVE",
      dueAt: "2026-12-10T00:00:00Z",
      item: { id: "i1", title: "Practice set B", itemKind: "ASSIGNMENT", alternateUrl: null },
      provenance: { supplemental: false, provider: "google_classroom" },
    },
    {
      id: "q2",
      sourceType: "EXTERNAL_MATERIAL",
      priority: 200,
      priorityReason: "NEW_MATERIAL",
      state: "ACTIVE",
      dueAt: null,
      item: { id: "i2", title: "Extra reading", itemKind: "MATERIAL", alternateUrl: null },
      provenance: { supplemental: true, provider: "google_classroom" },
    },
  ];
  const normal = selectExternalFocusEntry({ focusEnabled: true, entries }, {});
  assert.equal(normal?.id, "q1");
  const supplemental = selectExternalFocusEntry(
    { focusEnabled: true, entries },
    { supplementalRequested: true },
  );
  assert.equal(supplemental?.id, "q2");
  // Feature dark → no overlay, whatever the entries claim.
  assert.equal(selectExternalFocusEntry({ focusEnabled: false, entries }, {}), null);
  assert.equal(selectExternalFocusEntry(null, {}), null);
});

// ---------------------------------------------------------------------------
// §H context wording (education-contexts): server-chosen, closed vocabulary.
// ---------------------------------------------------------------------------

test("§H: contextKind derives from the PERSISTED schooling mode + winning source", async () => {
  const { contextKindFor } = await import("../src/services/why-lesson.js");
  assert.equal(contextKindFor("in_school", "teacher_uploaded_plan"), "in_school");
  assert.equal(contextKindFor("homeschool", "homeschool_framework"), "homeschool");
  // Hybrid splits per subject by whether the source is school-authoritative.
  assert.equal(contextKindFor("hybrid", "school_curriculum"), "hybrid_school_subject");
  assert.equal(contextKindFor("hybrid", "homeschool_framework"), "hybrid_home_subject");
  assert.equal(contextKindFor("not_in_school", "grade_level_fallback"), "independent");
  // Never inferred from the absence of a school: mode null → undefined.
  assert.equal(contextKindFor(null, "teacher_uploaded_plan"), undefined);
  assert.equal(contextKindFor("unknown", "teacher_uploaded_plan"), undefined);
});

test("§H: the descriptor carries contextKind (and omits it when the mode was never captured)", () => {
  const school = assembleWhyLessonDescriptor({
    row: AUTHORITATIVE_ROW,
    objectiveText: "Use ratio reasoning to solve unit-rate problems.",
  });
  assert.equal(school?.contextKind, "in_school");

  const uncaptured = assembleWhyLessonDescriptor({
    row: { ...AUTHORITATIVE_ROW, schoolingMode: null },
    objectiveText: "Use ratio reasoning to solve unit-rate problems.",
  });
  assert.ok(uncaptured);
  assert.equal("contextKind" in uncaptured!, false);
});

test("§H review fix: a homeschool_framework lesson carries a REAL goal + homeschool contextKind", () => {
  const d = assembleWhyLessonDescriptor({
    row: {
      schoolingMode: "homeschool",
      curriculumSource: "homeschool_framework",
      curriculumProvenance: {
        unit: "Life cycles and habitats",
        objectiveText: "Describe how habitats meet living things' needs.",
        gradeLevel: "3",
      },
      startedAt: new Date("2026-08-27T12:00:00.000Z"),
    },
  });
  assert.ok(d);
  // The home plan's goal is REAL — never a degraded "ask my teacher" card.
  assert.equal(d.goal.unitTitle, "Life cycles and habitats");
  assert.equal(d.goal.objectiveText, "Describe how habitats meet living things' needs.");
  assert.equal(d.degraded, undefined);
  assert.equal(d.contextKind, "homeschool");
  assert.equal(d.goalUnchanged, true);
});

test("§H review fix: a degraded home-context lesson asks the PARENT, never a teacher", () => {
  const d = assembleWhyLessonDescriptor({
    row: {
      schoolingMode: "homeschool",
      curriculumSource: "grade_level_fallback",
      curriculumProvenance: {
        degradationReason: "no_authoritative_curriculum_source",
        gradeLevel: "3",
      },
      startedAt: new Date(),
    },
  });
  assert.ok(d);
  assert.ok(d.degraded);
  assert.equal(d.degraded.askPath, "parent", "a schoolless learner has no teacher to ask");
  // Independent (not_in_school) behaves the same.
  const ind = assembleWhyLessonDescriptor({
    row: {
      schoolingMode: "not_in_school",
      curriculumSource: "grade_level_fallback",
      curriculumProvenance: { degradationReason: "no_authoritative_curriculum_source" },
      startedAt: new Date(),
    },
  });
  assert.ok(ind?.degraded);
  assert.equal(ind.degraded.askPath, "parent");
});

// ── BX08: break days (one rule inside the assembler, every reader) ────────

const BREAK_PREVIEW_PROV = {
  // The resolver's persisted provenance on a break day: the NEXT term's
  // unit under the current tier's source.
  unit: "Multi-digit addition",
  objectiveText: "Fluently add and subtract multi-digit whole numbers.",
  gradeLevel: "5",
  breakTarget: { mode: "holiday_prep", previewBand: "4", nextTermSource: "teacher_syllabus" },
};

test("BX08 / IX03: a break-day card never names a class goal — not even a bound or bridged teacher-syllabus preview", () => {
  const row = { ...AUTHORITATIVE_ROW, curriculumProvenance: BREAK_PREVIEW_PROV };
  // Every binding, the class-claiming bound / bridge ones included: no card
  // at all — not a degraded "ask my teacher" card either (the class plan
  // exists). Changed from the BX08 pin, which let a bound or bridged
  // teacher-syllabus preview name next term's unit under "Your class is
  // working on": the IX03 product decision is that the class is on break,
  // so next term's unit is not what it is working on now.
  for (const objectiveBinding of [
    undefined,
    null,
    { state: "unbound", classClaimAllowed: false },
    { state: "bound", classClaimAllowed: false },
    { state: "bridge", classClaimAllowed: false },
    { state: "unbound", classClaimAllowed: true },
    { state: "bound", classClaimAllowed: true },
    { state: "bridge", classClaimAllowed: true },
  ]) {
    const d = assembleWhyLessonDescriptor({
      row: { ...row, curriculumProvenance: { ...BREAK_PREVIEW_PROV, objectiveBinding } },
    });
    assert.equal(d, null, `withheld for binding ${JSON.stringify(objectiveBinding)}`);
  }
  // The planner's preview record alone marks the break day too.
  const { breakTarget: _bt, ...previewOnly } = BREAK_PREVIEW_PROV;
  assert.equal(
    assembleWhyLessonDescriptor({
      row: { ...row, curriculumProvenance: { ...previewOnly, breakPreview: { mode: "holiday_prep", nextTermSource: "teacher_syllabus", classClaimAllowed: true }, objectiveBinding: { state: "bound", classClaimAllowed: true } } },
    }),
    null,
  );
  // Every source: a jurisdictional (home-context) break preview is withheld too.
  const home = assembleWhyLessonDescriptor({
    row: { schoolingMode: "homeschool", curriculumSource: "jurisdictional_curriculum", curriculumProvenance: BREAK_PREVIEW_PROV },
  });
  assert.equal(home, null);
});

test("BX08: a parent-approved holiday item on a break day keeps only its holiday card — never the next term's unit as the class goal", () => {
  const ITEM = "Keep multiplication facts strong over break.";
  const holiday = { planId: "p", itemId: "i", planDay: 2, planLength: 5 };
  const card = { planDay: 2, planLength: 5, breakName: "School break", approvedByParent: true as const };
  // The prepare path (holiday context + the item's objective) and every
  // later read (the persisted holiday leg only) build the same card: the
  // holiday leg, no goal, no context heading, no degraded ask-path.
  const prepare = assembleWhyLessonDescriptor({
    row: { ...AUTHORITATIVE_ROW, curriculumProvenance: { ...BREAK_PREVIEW_PROV, holiday } },
    objectiveText: ITEM,
    holidayContext: card,
  });
  const read = assembleWhyLessonDescriptor({
    row: { ...AUTHORITATIVE_ROW, curriculumProvenance: { ...BREAK_PREVIEW_PROV, holiday } },
  });
  for (const [label, d] of [["prepare", prepare], ["read", read]] as const) {
    assert.ok(d, `${label}: the holiday card renders`);
    assert.deepEqual(d.holidayContext, card, label);
    assert.equal(d.goal.unitTitle, null, `${label}: the next term's unit is not the class goal`);
    assert.equal(d.goal.objectiveText, null, `${label}: the item's objective is not the class's`);
    assert.equal(d.contextKind, undefined, `${label}: no "Your class is working on" heading`);
    assert.equal(d.degraded, undefined, label);
    assert.equal(d.source, "holiday_plan", `${label}: "From your break plan", not the school's`);
    assert.equal(d.goal.gradeBand, null, `${label}: no class grade beside the holiday card`);
    assert.doesNotMatch(JSON.stringify(d), /Multi-digit addition|Fluently add/);
  }
  // A launch with no plan day showed no holiday card at prepare: nothing to show.
  assert.equal(
    assembleWhyLessonDescriptor({
      row: { ...AUTHORITATIVE_ROW, curriculumProvenance: { ...BREAK_PREVIEW_PROV, holiday: { planId: "p", itemId: "i", planDay: null, planLength: 5 } } },
      objectiveText: ITEM,
    }),
    null,
  );
  // On a break day no binding names a class goal beside the holiday card —
  // not one that binds a class objective (IX03; the BX08 pin let it name
  // next term's unit), nor a class-claiming binding against the item's own
  // objective (it borrowed the class's codes).
  for (const objectiveId of [undefined, null, "item-objective", "obj-1"]) {
    const itemBound = assembleWhyLessonDescriptor({
      row: {
        ...AUTHORITATIVE_ROW,
        curriculumProvenance: {
          ...BREAK_PREVIEW_PROV,
          holiday,
          objectiveIds: ["obj-1"],
          objectiveBinding: { state: "bound", classClaimAllowed: true, objectiveId },
        },
      },
    });
    assert.deepEqual(itemBound?.holidayContext, card, String(objectiveId));
    assert.deepEqual(itemBound?.goal, { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: null }, String(objectiveId));
  }
  // A school day (no breakTarget, or the resolver's explicit null) keeps the BX06 rules.
  for (const breakTarget of [undefined, null]) {
    const d = assembleWhyLessonDescriptor({
      row: { ...AUTHORITATIVE_ROW, curriculumProvenance: { ...AUTHORITATIVE_ROW.curriculumProvenance, breakTarget } },
      objectiveText: "Use ratio reasoning to solve unit-rate problems.",
    });
    assert.equal(d?.goal.unitTitle, "Ratios & unit rates");
  }
});

test("copy rule: a holiday item on a SCHOOL day shows its holiday card only unless a binding binds or bridges the class objective", () => {
  // Changed from the WS3 rule F pin, which showed the item's objective under
  // "Your class is working on": the item is the parent's plan, not the
  // class's, and the persisted unit is the class's current one.
  const ITEM = "Keep unit rates strong over break.";
  const holiday = { planId: "p", itemId: "i", planDay: 1, planLength: 3, objectiveText: ITEM };
  const card = { planDay: 1, planLength: 3, breakName: "School break", approvedByParent: true as const };
  const schoolProv = { ...AUTHORITATIVE_ROW.curriculumProvenance, holiday };
  for (const objectiveBinding of [
    undefined,
    null,
    { state: "unbound", classClaimAllowed: false },
    { state: "bound", classClaimAllowed: false },
    // A class-claiming verdict computed against the ITEM's objective (the
    // holiday canonical borrows the class's standard codes, so a walked
    // skill on a class code reads `bound`): the item is not the class's
    // objective, so it names no class goal — WS3 rule F with a graph code.
    { state: "bound", basis: "standard_code", classClaimAllowed: true, objectiveId: null, objectiveText: ITEM },
    { state: "bridge", classClaimAllowed: true, objectiveId: "item-objective" },
  ]) {
    const prov = { ...schoolProv, objectiveIds: ["obj-1"], objectiveBinding };
    const prepare = assembleWhyLessonDescriptor({ row: { ...AUTHORITATIVE_ROW, curriculumProvenance: prov }, objectiveText: ITEM, holidayContext: card });
    const read = assembleWhyLessonDescriptor({ row: { ...AUTHORITATIVE_ROW, curriculumProvenance: prov } });
    for (const [label, d] of [["prepare", prepare], ["read", read]] as const) {
      assert.ok(d, `${label}: the holiday card renders`);
      assert.deepEqual(d.holidayContext, card, label);
      assert.deepEqual(d.goal, { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: null }, `${label} ${JSON.stringify(objectiveBinding)}`);
      assert.equal(d.contextKind, undefined, `${label}: no "Your class is working on" heading`);
      assert.equal(d.degraded, undefined, label);
      assert.equal(d.source, "holiday_plan", `${label}: the source line reads "From your break plan"`);
    }
    // ...and the legacy chip's copy has no class unit either, nor a binding
    // verdict that would let a "from your class" chip claim it.
    const copy = learnerSessionProvenance(prov)!;
    assert.equal("unit" in copy, false, JSON.stringify(objectiveBinding));
    if (objectiveBinding) assert.equal((copy.objectiveBinding as Record<string, unknown>).classClaimAllowed, false, JSON.stringify(objectiveBinding));
  }
  // With no plan day there is no holiday card, and no class goal: no card.
  assert.equal(
    assembleWhyLessonDescriptor({
      row: { ...AUTHORITATIVE_ROW, curriculumProvenance: { ...schoolProv, holiday: { ...holiday, planDay: null } } },
      objectiveText: ITEM,
    }),
    null,
  );
  // A class-claiming binding on one of the CLASS's own objectives (the item
  // is for the class objective) names the class unit with the ITEM's own
  // objective — the prepare's argument and the persisted holiday leg agree,
  // so every read shows what the prepare did.
  for (const state of ["bound", "bridge"]) {
    const prov = {
      ...schoolProv,
      objectiveText: "The class's objective.",
      objectiveIds: ["obj-1"],
      objectiveBinding: { state, classClaimAllowed: true, objectiveId: "obj-1" },
    };
    const prepare = assembleWhyLessonDescriptor({ row: { ...AUTHORITATIVE_ROW, curriculumProvenance: prov }, objectiveText: ITEM, holidayContext: card });
    const read = assembleWhyLessonDescriptor({ row: { ...AUTHORITATIVE_ROW, curriculumProvenance: prov } });
    assert.deepEqual(read, prepare, `${state}: the read rebuilds the prepare's card`);
    assert.equal(read?.goal.unitTitle, "Ratios & unit rates");
    assert.equal(read?.goal.objectiveText, ITEM);
    assert.equal(read?.contextKind, "in_school");
    assert.equal(read?.source, "teacher_uploaded_plan");
  }
});

test("copy rule: a class-plan lesson with no objective binding names no class goal — card or chip", () => {
  // Changed from the pin "no binding = the class goal": "Your class is
  // working on" needs a verdict that binds or bridges the class objective.
  // A legacy canonical, a code-only target the walk never matched, and a
  // session written without a verdict all read as no binding.
  const { objectiveBinding: _drop, ...noVerdict } = AUTHORITATIVE_ROW.curriculumProvenance;
  for (const source of ["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]) {
    for (const schoolingMode of ["in_school", "hybrid", null]) {
      const row = { ...AUTHORITATIVE_ROW, curriculumSource: source, schoolingMode, curriculumProvenance: noVerdict };
      assert.equal(
        assembleWhyLessonDescriptor({ row, objectiveText: "Use ratio reasoning to solve unit-rate problems." }),
        null,
        `${source}/${schoolingMode}: no class goal card, and no false "no class plan" card`,
      );
    }
  }
  // The legacy chip reads the learner copy: no unit, so no "Your class is
  // working on {unit}" sentence (the port below mirrors apps/mobile).
  const out = learnerSessionProvenance({ ...noVerdict, objectiveText: "Compare fractions" })!;
  assert.equal("unit" in out, false);
  assert.equal("objectiveText" in out, false);
  assert.deepEqual(chipSentence("teacher_uploaded_plan", out), { kind: "fallback" });
  // With the verdict both name it.
  assert.equal(assembleWhyLessonDescriptor({ row: AUTHORITATIVE_ROW })?.goal.unitTitle, "Ratios & unit rates");
  assert.deepEqual(chipSentence("teacher_uploaded_plan", learnerSessionProvenance(AUTHORITATIVE_ROW.curriculumProvenance)), {
    kind: "classPlan",
    unit: "Ratios & unit rates",
  });
  // A class source whose resolver reported a degradation keeps its honest
  // degraded card (it claims no goal); a negative verdict never shows one.
  const degraded = assembleWhyLessonDescriptor({
    row: { ...AUTHORITATIVE_ROW, curriculumProvenance: { ...noVerdict, degradationReason: "no_school_pacing_plan" } },
  });
  assert.equal(degraded?.degraded?.reason, "no_school_pacing_plan");
  assert.deepEqual(degraded?.goal, { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: null });
  assert.equal(
    assembleWhyLessonDescriptor({
      row: {
        ...AUTHORITATIVE_ROW,
        curriculumProvenance: { ...noVerdict, degradationReason: "no_school_pacing_plan", teacherTarget: { steering: false } },
      },
    }),
    null,
  );
});

test("BX08: the learner copy of a break-day provenance drops the next term's unit and every level field", () => {
  const raw = {
    ...BREAK_PREVIEW_PROV,
    breakTarget: { mode: "holiday_prep", previewBand: "4", deliveryLevel: "3", enrolledGrade: "5", capped: false, basis: "delivery_level", nextTermSource: "teacher_syllabus" },
    breakPreview: { mode: "holiday_prep", previewBand: "4", deliveryLevel: "3", enrolledGrade: "5", capped: false, basis: "delivery_level", nextTermSource: "teacher_syllabus", classClaimAllowed: false },
  };
  const LEVEL = ["previewBand", "deliveryLevel", "enrolledGrade", "capped", "basis"];
  // Withheld class goal (no binding / a parent-approved holiday item): the
  // legacy chip has no unit to name; the blocks keep only non-level fields.
  for (const extra of [{}, { holiday: { planId: "p", itemId: "i", planDay: 1, planLength: 2 } }]) {
    const prov = { ...raw, ...extra };
    const out = learnerSessionProvenance(prov)!;
    assert.equal("unit" in out, false);
    assert.equal("objectiveText" in out, false);
    // The preview runs at its own band: no enrolled grade for the chip's
    // "This matches what {grade} graders learn".
    assert.equal("gradeLevel" in out, false);
    for (const key of ["breakTarget", "breakPreview"] as const) {
      const block = out[key] as Record<string, unknown>;
      assert.equal(block.mode, "holiday_prep");
      for (const f of LEVEL) assert.equal(f in block, false, `${key}.${f}`);
    }
    assert.equal((prov.breakTarget as Record<string, unknown>).deliveryLevel, "3", "the stored blob is not mutated");
  }
  // IX03: a class-claiming binding on a break day names no class unit either
  // (the BX08 pin kept it); the level and grade fields go, the binding keeps
  // only its learner shape and both carry the copy rule's verdict (false).
  const bound = learnerSessionProvenance({
    ...raw,
    breakPreview: { ...raw.breakPreview, classClaimAllowed: true },
    objectiveBinding: { state: "bridge", classClaimAllowed: true, walkedSkillId: "ccss-math.3.NBT.A.2", destinationSkillId: "ccss-math.4.NBT.B.4", pathDistance: 2 },
  })!;
  assert.equal("unit" in bound, false);
  assert.equal("objectiveText" in bound, false);
  assert.equal("deliveryLevel" in (bound.breakTarget as Record<string, unknown>), false);
  assert.equal("gradeLevel" in bound, false);
  assert.deepEqual(bound.objectiveBinding, { state: "bridge", classClaimAllowed: false });
  assert.equal((bound.breakPreview as Record<string, unknown>).classClaimAllowed, false);
  // A school day with a class-claiming verdict keeps its unit but, on every
  // day (IX03), not its grade; a blob with nothing to drop and an empty read
  // pass through untouched.
  const school = { unit: "Ratios & unit rates", gradeLevel: "6", breakTarget: null, objectiveBinding: { state: "bound", classClaimAllowed: true } };
  const { gradeLevel: _grade, ...schoolCopy } = school;
  assert.deepEqual(learnerSessionProvenance(school), schoolCopy);
  assert.equal(school.gradeLevel, "6", "the stored blob is not mutated");
  assert.deepEqual(learnerSessionProvenance({ gradeLevel: "6", upcomingGradeLevel: "7", planGradeLevel: "6" }), {});
  const bare = { degradationReason: null, standardCodes: [] };
  assert.equal(learnerSessionProvenance(bare), bare);
  assert.equal(learnerSessionProvenance(null), null);
});

test("BX08: a ZIP/state-tier break day gives the chip no grade — never 'This matches what 5 graders learn' above a band-4 preview", () => {
  const prov = {
    gradeLevel: "5",
    upcomingGradeLevel: "6",
    unit: "Fractions",
    breakTarget: { mode: "holiday_prep", previewBand: "4", deliveryLevel: "3", enrolledGrade: "5", capped: false, basis: "delivery_level", nextTermSource: "skill_graph" },
  };
  const row = { curriculumSource: "jurisdictional_curriculum", curriculumProvenance: prov, schoolingMode: "in_school" };
  assert.equal(assembleWhyLessonDescriptor({ row }), null, "no card: the chip renders");
  const out = learnerSessionProvenance(prov)!;
  for (const key of ["gradeLevel", "upcomingGradeLevel", "unit"]) assert.equal(key in out, false, key);
  assert.deepEqual(chipSentence("jurisdictional_curriculum", out), { kind: "fallback" });
  // IX03: a school day carries no grade either (the BX08 pin kept the
  // standards sentence "This matches what 5 graders learn"): the chip says
  // its plain line, and the stored blob keeps the grade for adult reads.
  const schoolDay = { gradeLevel: "5", unit: "Fractions" };
  assert.deepEqual(chipSentence("jurisdictional_curriculum", learnerSessionProvenance(schoolDay)), { kind: "fallback" });
  assert.equal(schoolDay.gradeLevel, "5");
});

test("learner copy: the binding, teacher target and state-standard focus never carry adult internals to the child's client", () => {
  const prov = {
    unit: "Ratios & unit rates",
    gradeLevel: "6",
    objectiveBinding: {
      state: "bridge",
      basis: "prerequisite_path",
      classClaimAllowed: true,
      objectiveId: "obj-1",
      objectiveText: "Use ratio reasoning.",
      walkedSkillId: "ccss-math.4.OA.A.1",
      destinationSkillId: "ccss-math.6.RP.A.2",
      pathDistance: 2,
      mappedSkillIds: ["ccss-math.6.RP.A.2"],
    },
    teacherTarget: { visible: true, steering: true, reason: null, objectiveText: "Use ratio reasoning.", skillRefs: ["ccss-math.6.RP.A.2"] },
    stateStandard: { code: "6.RP.A.2", crosswalkCodes: ["6.RP.A.2"] },
  };
  const out = learnerSessionProvenance(prov)!;
  assert.deepEqual(out.objectiveBinding, { state: "bridge", classClaimAllowed: true }, "the prepare's learner shape");
  assert.deepEqual(out.teacherTarget, { steering: true });
  assert.equal("stateStandard" in out, false);
  assert.equal("gradeLevel" in out, false, "no grade on the learner copy (IX03)");
  assert.equal(out.unit, "Ratios & unit rates", "a bridge with classClaimAllowed may name the class unit");
  assert.doesNotMatch(JSON.stringify(out), /pathDistance|walkedSkillId|destinationSkillId|ccss-math/);
  assert.equal((prov.objectiveBinding as Record<string, unknown>).pathDistance, 2, "the stored blob is not mutated");
});

test("copy rule: the learner copy names no class unit whenever the card withholds the class goal — school-day holiday item, BX06 verdict", () => {
  const school = { unit: "Ratios & unit rates", objectiveText: "Use ratio reasoning.", gradeLevel: "6" };
  const holiday = { planId: "p", itemId: "i", planDay: 1, planLength: 3, objectiveText: "Keep unit rates strong over break." };
  // A holiday item without a class-claiming binding, a teacher target that
  // did not steer, a binding whose class claim was refused: the legacy chip
  // ("Your class is working on {unit}, this lesson helps you with it!")
  // gets no unit, so it falls back to its plain line.
  for (const extra of [
    { holiday },
    { holiday, objectiveBinding: { state: "unbound", classClaimAllowed: false } },
    { teacherTarget: { steering: false } },
    { objectiveBinding: { state: "unbound", classClaimAllowed: false } },
  ]) {
    const prov = { ...school, ...extra };
    const out = learnerSessionProvenance(prov)!;
    assert.equal("unit" in out, false, JSON.stringify(extra));
    assert.equal("objectiveText" in out, false, JSON.stringify(extra));
    assert.equal("gradeLevel" in out, false, "no grade on the learner copy, school day included (IX03)");
    assert.equal(prov.unit, "Ratios & unit rates", "the stored blob is not mutated");
    // ...and the card agrees: no class goal on it either.
    const d = assembleWhyLessonDescriptor({ row: { ...AUTHORITATIVE_ROW, curriculumProvenance: prov } });
    assert.ok(d === null || (d.goal.unitTitle === null && d.goal.objectiveText === null), JSON.stringify(d));
  }
  // A holiday item whose binding binds one of the class's own objectives keeps the unit.
  const bound = learnerSessionProvenance({
    ...school,
    holiday,
    objectiveIds: ["obj-1"],
    objectiveBinding: { state: "bound", classClaimAllowed: true, objectiveId: "obj-1" },
  })!;
  assert.equal(bound.unit, "Ratios & unit rates");
});
