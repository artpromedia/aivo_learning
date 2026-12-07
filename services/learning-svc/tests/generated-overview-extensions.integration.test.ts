import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { closeDb, createDb, lessonOverviewExtensions } from "@aivo/db";
import { and, eq } from "drizzle-orm";
import { explanationExtensionFor, getTemplateById, standardRenderProfile } from "@aivo/lesson-shell";
import type { GeneratedOverviewExtensionWire } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { ensureExpandedExplanationAsset } from "../src/services/lesson-explanations.js";
import {
  ensureGeneratedOverviewExtension,
  readVerifiedOverviewExtension,
  type GeneratedOverviewClient,
} from "../src/services/lesson-overview-extensions.js";

const skip = dbSuiteSkip();
const db = skip ? null : createDb(process.env.DATABASE_URL!);
const env = { AIVO_GENERATED_OVERVIEW_EXTENSIONS: "true" };
const template = getTemplateById("nova.comparing-fractions.v1")!;
const content = explanationExtensionFor(template.id, template.version)!;
const allChecks = {
  facts_match_lesson: true, level_fit: true, no_lesson_item_revealed: true, objective_aligned: true,
};
const noChecks = {
  facts_match_lesson: false, level_fit: false, no_lesson_item_revealed: false, objective_aligned: false,
};

after(async () => { if (db) await closeDb(db); });

function inputs() {
  const lesson = template.lesson;
  const cell = {
    lessonContentHash: `sha256:${createHash("sha256").update(randomUUID()).digest("hex")}`,
    overviewLevel: { deliveryLevel: "3", readingDemand: null, source: "lesson_cell" } as const,
    locale: "en",
  };
  const writerInput = { ...cell, lesson, tenantId: randomUUID(), lessonScriptMode: "llm_required" as const };
  const composeInput = {
    ...cell, lesson, lessonTemplateId: "gen-nova-fraction-overview", lessonVersion: 1,
    renderProfile: standardRenderProfile(), pacing: "moderate" as const,
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" }, purpose: "preview" as const,
    focusStepId: null, alreadyExposedStepIds: [], contentScope: "global",
    audioDescriptionPreferred: false, env, log: { warn() {} },
  };
  return { cell, writerInput, composeInput };
}

function draftFor(input: Parameters<GeneratedOverviewClient["extend"]>[0]): GeneratedOverviewExtensionWire {
  return {
    extension_id: `overview-${input.lesson_content_hash.slice(-20)}`,
    lesson_content_hash: input.lesson_content_hash,
    locale: input.locale,
    level: input.level,
    ideas: content.ideas, worked_examples: content.workedExamples, misconceptions: content.misconceptions,
    connections: content.connections ?? [],
    provenance: {
      writer_role: "aivo-tutor", writer_model_ref: "test-tutor", prompt_version: "fixture-v1",
      verifier_role: "aivo-reasoner", verifier_model_ref: null,
    },
    verification: { status: "not_run", checks: noChecks, verdict_id: null },
  };
}

function reviewed(extension: GeneratedOverviewExtensionWire): GeneratedOverviewExtensionWire {
  return {
    ...extension,
    provenance: { ...extension.provenance, verifier_model_ref: "test-reasoner" },
    verification: { status: "verified", checks: allChecks, verdict_id: "fixture-pass" },
  };
}

test("verified extension is cell-shared and composes a full overview without a learner session", { skip }, async () => {
  const { cell, writerInput, composeInput } = inputs();
  let writes = 0;
  const client: GeneratedOverviewClient = {
    async extend(input) {
      writes++;
      assert.equal("item_answers" in input.lesson, false);
      assert.equal("learner_id" in input, false);
      assert.ok(input.lesson.item_prompts.length > 0);
      return draftFor(input);
    },
    async verify(input) {
      assert.ok(input.lesson.item_answers!.length > 0);
      return reviewed(input.extension);
    },
  };
  await Promise.all([
    ensureGeneratedOverviewExtension(db!, writerInput, { client, env }),
    ensureGeneratedOverviewExtension(db!, { ...writerInput, tenantId: randomUUID() }, { client, env }),
  ]);
  assert.equal(writes, 1);
  const extension = await readVerifiedOverviewExtension(db!, cell, env);
  assert.ok(extension?.verification.status === "verified");

  const asset = await ensureExpandedExplanationAsset(db!, composeInput);
  assert.equal(asset.status, "ready", JSON.stringify(asset));
  if (asset.status === "ready") {
    assert.equal(asset.extensionReview, "verified_generated");
    assert.equal(asset.asset.extensionId, extension.extension_id);
    assert.ok(asset.script.totalDurationMs >= 180_000 && asset.script.totalDurationMs <= 300_000);
  }
  assert.equal(await readVerifiedOverviewExtension(db!, cell, {}), null);
});

test("a rejected or changed extension cannot be served", { skip }, async () => {
  for (const changeVerifiedCopy of [false, true]) {
    const { cell, writerInput, composeInput } = inputs();
    const client: GeneratedOverviewClient = {
      extend: async (input) => draftFor(input),
      verify: async (input) => changeVerifiedCopy
        ? { ...reviewed(input.extension), connections: ["Different lesson facts."] }
        : { ...input.extension, verification: { status: "rejected", checks: noChecks, verdict_id: null } },
    };
    assert.equal(await ensureGeneratedOverviewExtension(db!, writerInput, { client, env }), null);
    assert.equal(await readVerifiedOverviewExtension(db!, cell, env), null);
    const [row] = await db!.select().from(lessonOverviewExtensions).where(and(
      eq(lessonOverviewExtensions.lessonContentHash, cell.lessonContentHash),
      eq(lessonOverviewExtensions.deliveryLevel, cell.overviewLevel.deliveryLevel),
    ));
    assert.equal(row?.status, "rejected");
    assert.notEqual((await ensureExpandedExplanationAsset(db!, composeInput)).status, "ready");
  }
});
