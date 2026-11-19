/**
 * Unit verification for the Grade 7 Spark ecosystems concept bundle
 * (`bundle.science.ecosystems.matter-energy`):
 *   - Keeps authored status strictly `draft_pending_review` (`reviewedBy: null`)
 *   - Preserves strict separation between Grade 7 target (`aivo.sci.g7.ecosystems-matter-energy`)
 *     and Grade 5 prerequisite bridge (`ngss.5-PS1-1`)
 *   - Ships a fresh bounded freshwater-pond model-construction task (`ec-model-pond-transfer`)
 *     with a changed-condition revision prompt, at least two non-pointer accessible modes
 *     (keyboard relationship editor + AAC structured statement builder), and a 4-criterion
 *     reviewed-rubric structure (`ecosystem_model_rubric_v1`)
 *   - Includes modelConstructionTasks, assessmentRubric, and claimScopeBoundary in the
 *     content-review registry digest while leaving `bundle.science.cells.plant-animal` intact.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SCIENCE_ECOSYSTEMS_BUNDLE,
  ECOSYSTEMS_BUNDLE_ID,
  ECOSYSTEMS_TARGET_SKILL_ID,
  ECOSYSTEMS_PREREQ_SKILL_ID,
} from "../src/services/concepts/science-ecosystems-bundle.js";
import { findReviewableItem } from "../src/services/content-review/registry.js";

describe("Grade 7 Spark ecosystems MS-LS2-3 model construction & rubric", () => {
  it("stays draft_pending_review with no fabricated approval and keeps G7 target separate from G5 bridge", () => {
    assert.equal(SCIENCE_ECOSYSTEMS_BUNDLE.bundleId, ECOSYSTEMS_BUNDLE_ID);
    assert.equal(SCIENCE_ECOSYSTEMS_BUNDLE.reviewStatus, "draft_pending_review");
    assert.equal(SCIENCE_ECOSYSTEMS_BUNDLE.reviewedBy, null);
    assert.equal(SCIENCE_ECOSYSTEMS_BUNDLE.targetSkillId, ECOSYSTEMS_TARGET_SKILL_ID);
    assert.equal(SCIENCE_ECOSYSTEMS_BUNDLE.template.gradeBand, "7");
    assert.ok(
      SCIENCE_ECOSYSTEMS_BUNDLE.overlayNodes.some(
        (n) => n.id === ECOSYSTEMS_TARGET_SKILL_ID && n.prerequisites.includes(ECOSYSTEMS_PREREQ_SKILL_ID),
      ),
    );
    assert.notEqual(ECOSYSTEMS_TARGET_SKILL_ID, ECOSYSTEMS_PREREQ_SKILL_ID);

    const bridgeTemplate = SCIENCE_ECOSYSTEMS_BUNDLE.prerequisiteTemplates?.[ECOSYSTEMS_PREREQ_SKILL_ID];
    assert.ok(bridgeTemplate, "Grade 5 particle bridge template must exist");
    assert.deepEqual(bridgeTemplate.graphSkillIds, [ECOSYSTEMS_PREREQ_SKILL_ID]);
    assert.deepEqual(SCIENCE_ECOSYSTEMS_BUNDLE.template.graphSkillIds, [ECOSYSTEMS_TARGET_SKILL_ID]);
  });

  it("defines a distinct pond model-construction task with accessible non-pointer modes and 4-criterion rubric", () => {
    const tasks = SCIENCE_ECOSYSTEMS_BUNDLE.modelConstructionTasks ?? [];
    assert.ok(tasks.length >= 1, "expected at least one modelConstructionTask");
    const pond = tasks.find((t) => t.taskId === "ec-model-pond-transfer");
    assert.ok(pond, "expected ec-model-pond-transfer task");
    assert.equal(pond.constructId, ECOSYSTEMS_TARGET_SKILL_ID);
    assert.equal(pond.rubricId, "ecosystem_model_rubric_v1");

    // Distinct ecological context from the kelp-forest lesson
    assert.match(pond.systemContext.toLowerCase(), /pond/);
    assert.match(pond.prompt.toLowerCase(), /pond/);
    assert.doesNotMatch(pond.prompt.toLowerCase(), /kelp/);

    // Changed-condition revision prompt exists
    assert.ok(pond.changedConditionRevision.prompt.length > 20);
    assert.ok(pond.changedConditionRevision.expectedRevisionSummary.length > 20);

    // At least three construct-equivalent modes, with at least two not requiring pointer drag
    assert.ok(pond.accessibleModes.length >= 3);
    const nonPointerModes = pond.accessibleModes.filter((m) => !m.requiresPointerDrag);
    assert.ok(
      nonPointerModes.some((m) => m.modeId === "keyboard_relationship_editor"),
      "must offer keyboard_relationship_editor",
    );
    assert.ok(
      nonPointerModes.some((m) => m.modeId === "aac_structured_statement_builder"),
      "must offer aac_structured_statement_builder",
    );

    // Closed-loop matter cycle vs one-way energy flow + explicit misconception edges
    assert.ok(pond.scoringGuide.requiredMatterCycleEdges.length >= 5);
    assert.ok(pond.scoringGuide.requiredEnergyFlowEdges.length >= 4);
    assert.ok(
      pond.scoringGuide.prohibitedMisconceptionEdges.some((e) => e.misconceptionId === "energy_recycles_like_matter"),
    );

    // Rubric structure stays draft_pending_review and covers all 4 MS-LS2-3 dimensions
    const rubric = SCIENCE_ECOSYSTEMS_BUNDLE.assessmentRubric;
    assert.ok(rubric, "expected assessmentRubric");
    assert.equal(rubric.rubricId, "ecosystem_model_rubric_v1");
    assert.equal(rubric.reviewStatus, "draft_pending_review");
    assert.equal(rubric.criteria.length, 4);

    // Explicit claim scope boundary separating selected-response from constructed model & G5 bridge
    const boundary = SCIENCE_ECOSYSTEMS_BUNDLE.claimScopeBoundary;
    assert.ok(boundary, "expected claimScopeBoundary");
    assert.match(boundary.selectedResponseClaim, /narrower/i);
    assert.match(boundary.constructedModelClaim, /MS-LS2-3/);
    assert.match(boundary.prerequisiteBridgeIsolationRule, /ngss\.5-PS1-1/);
  });

  it("includes model construction & rubric in the content-review digest without altering unrelated bundles", () => {
    const ecoItem = findReviewableItem("concept_bundle", ECOSYSTEMS_BUNDLE_ID);
    assert.ok(ecoItem, "ecosystems concept_bundle must be registered for review");
    const ecoContent = ecoItem.content as Record<string, unknown>;
    assert.ok(Array.isArray(ecoContent.modelConstructionTasks));
    assert.ok(ecoContent.assessmentRubric);
    assert.ok(ecoContent.claimScopeBoundary);
    assert.match(ecoItem.digest, /^[a-f0-9]{64}$/);

    const cellsItem = findReviewableItem("concept_bundle", "bundle.science.cells.plant-animal");
    assert.ok(cellsItem, "cells concept_bundle must remain registered");
    const cellsContent = cellsItem.content as Record<string, unknown>;
    assert.equal("modelConstructionTasks" in cellsContent, false);
    assert.equal("assessmentRubric" in cellsContent, false);
  });
});
