/**
 * E2E-10, acceptance steps S3 and S13: persona P4's first lesson uses the
 * brain that discovery and brain finalization built.
 *
 * P4 is a NON_VERBAL learner with an AAC symbol board and switch access
 * (docs/redteam-handoff-2026-11-27.md section 3). brain-svc's route test
 * (services/brain-svc/tests/test_p4_high_support_brain_realdb.py) proves the
 * clone routes write the `expectedBrain` block of the shared fixture. This
 * suite seeds a learner's brain row from that same block and opens the first
 * Learning Studio lesson through the real routes over Postgres, with ai-svc
 * stubbed at the HTTP seam, and checks that the lesson uses:
 *
 *   - the functioning level: told to generation, and served to the learner's
 *     screen as the presentation's level;
 *   - the supports: AAC board responses, switch scanning and extra wait time;
 *   - the interests: the first safe interest on the brain becomes the scenario
 *     theme (the setting only, never the task).
 *
 * It also proves the two gates around that: a brain no parent has approved
 * opens no lesson, and a STANDARD learner on the same assignment gets none of
 * P4's presentation.
 *
 * LABEL: ci-local-synthetic. Fictional learners; every model reply is an
 * authored kit example. Nothing here measures a model.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lessonSequenceDocumentSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { BASE, authorize, authorizeAndPrepare, bootLs3, call, growthAssignment, kitReplyFor, learner, prepareStudio, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PERSONA = JSON.parse(readFileSync(resolve(HERE, "../../brain-svc/tests/fixtures/p4_high_support_persona.json"), "utf8"));
const BRAIN = PERSONA.expectedBrain as {
  functioningLevelProfile: { level: string; source: string; interests: Array<{ label: string; source: string }> };
  activeAccommodations: string[];
  activeTutors: string[];
  sensoryProfile: Record<string, string>;
};

const SKIP = dbSuiteSkip();
let t: Ls3Harness;

before(async () => {
  if (SKIP) return;
  t = await bootLs3();
  t.setAi((body) => kitReplyFor(body));
});
after(async () => {
  if (SKIP) return;
  await t.close();
});

const ok = (res: { status: number; raw: string }) => assert.equal(res.status, 200, res.raw.slice(0, 600));

/** A learner whose brain row is what brain-svc's clone wrote for P4. */
async function p4Learner(approvalStatus: "approved" | "pending_parent_review" = "approved"): Promise<Family> {
  const fam = await learner(t.h, { grade: PERSONA.inputs.learner.gradeLevel, label: "e2e10-p4" });
  const { brainStates, tenants } = t.h.dbm;
  await t.h.db.update(tenants).set({ type: PERSONA.inputs.tenant.type } as any).where(t.h.orm.eq(tenants.id, fam.tenantId));
  await t.h.db
    .update(brainStates)
    .set({
      functioningLevelProfile: BRAIN.functioningLevelProfile,
      activeAccommodations: BRAIN.activeAccommodations,
      activeTutors: BRAIN.activeTutors,
      sensoryProfile: BRAIN.sensoryProfile,
      approvalStatus,
    } as any)
    .where(t.h.orm.eq(brainStates.learnerId, fam.learnerId));
  return fam;
}

async function firstDelivery(fam: Family, sequence: any): Promise<any> {
  const res = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: sequence.sequence.steps[0] });
  ok(res);
  return res.body.delivery;
}

test("P4's first Studio lesson is generated and served with the brain's functioning level, supports and interests", { skip: SKIP }, async () => {
  const fam = await p4Learner();
  const start = t.ai.length;
  const prepared = await authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-pieces", { assignmentId: "asg-p4-first", occurrenceId: "occ-p4-first-1" }));
  ok(prepared);
  lessonSequenceDocumentSchema.parse(prepared.body);

  // What generation was told about this learner.
  const [exchange] = t.ai.slice(start);
  assert.ok(exchange, "the first lesson was generated for this learner");
  const context = exchange.body.studio_request.context;
  const supports: string[] = context.supports;
  assert.equal(context.functioningLevel, "NON_VERBAL");
  assert.ok(supports.includes("Learner functioning level: NON_VERBAL. Design every step for how this learner responds."), supports.join(" | "));
  assert.ok(supports.includes("Permit a response through the learner's AAC board."), supports.join(" | "));
  // The learner context lower-cases the theme before it is told to generation.
  const firstInterest = BRAIN.functioningLevelProfile.interests[0]!.label.toLowerCase();
  assert.ok(
    supports.includes(`Scenario theme (setting only; never change the task or objective): ${firstInterest}.`),
    `the brain's first interest (${firstInterest}) is the scenario theme: ${supports.join(" | ")}`,
  );
  // Nothing that identifies the learner travels with those facts.
  for (const id of [fam.learnerId, fam.tenantId, fam.parentId, fam.childUserId]) assert.ok(!exchange.raw.includes(id), "no record id reaches generation");

  // What the learner's screen is served.
  const delivery = await firstDelivery(fam, prepared.body);
  assert.equal(delivery.presentation.functioningLevel, "NON_VERBAL");
  assert.ok(delivery.presentation.inputModes.includes("aac"), `AAC is an input mode: ${JSON.stringify(delivery.presentation.inputModes)}`);
  assert.equal(delivery.presentation.switchScan, true, "switch scanning is on");
  assert.equal(delivery.presentation.extraWaitTime, true, "the IEP's extended time is applied");
});

test("the same assignment for a STANDARD learner carries none of P4's presentation", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: PERSONA.inputs.learner.gradeLevel, label: "e2e10-std" });
  const start = t.ai.length;
  const prepared = await authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-pieces", { assignmentId: "asg-p4-contrast", occurrenceId: "occ-p4-contrast-1" }));
  ok(prepared);
  const [exchange] = t.ai.slice(start);
  const supports: string[] = exchange!.body.studio_request.context.supports;
  assert.equal(exchange!.body.studio_request.context.functioningLevel, "STANDARD");
  assert.ok(!supports.some((line) => /functioning level|AAC board|Scenario theme/.test(line)), supports.join(" | "));
  const delivery = await firstDelivery(fam, prepared.body);
  assert.ok(!delivery.presentation.inputModes.includes("aac"));
  assert.notEqual(delivery.presentation.switchScan, true);
  assert.notEqual(delivery.presentation.extraWaitTime, true);
});

test("no lesson opens from a P4 brain the parent has not approved", { skip: SKIP }, async () => {
  const fam = await p4Learner("pending_parent_review");
  const body = growthAssignment(fam, "growth-pieces", { assignmentId: "asg-p4-pending", occurrenceId: "occ-p4-pending-1" });
  const start = t.ai.length;
  ok(await authorize(t, body));
  const refused = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
  assert.notEqual(refused.status, 200, refused.raw.slice(0, 400));
  assert.equal(refused.body.code, "lesson_generation_unavailable");
  assert.equal(t.ai.length, start, "nothing is generated before approval");
});
