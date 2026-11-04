/**
 * SEC-4 — every withheld HAR-* / VIG-* step carries the typed
 * `placeholderCode` from the shared contract (@aivo/lesson-shell), alongside
 * the deprecated English title / prompt kept one release for old clients.
 * The code survives the Step schema and the client projection, so it reaches
 * the wire. Pure: no database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  WHOLE_LEARNER_PAYLOAD_SCHEMAS,
  WHOLE_LEARNER_PLACEHOLDER_CODES,
  isWholeLearnerPlaceholderCode,
  projectStepForClient,
  stepSchema,
  type Step,
} from "@aivo/lesson-shell";
import {
  PLATFORM_WHOLE_LEARNER_DISTRICT_POLICY,
  WHOLE_LEARNER_WITHHELD_PROMPT,
  WHOLE_LEARNER_WITHHELD_TITLE,
  isWholeLearnerHealthSelSchema,
  resolveWholeLearnerDistrictPolicy,
  wholeLearnerStepGate,
  withholdWholeLearnerStep,
  type WholeLearnerServePolicy,
} from "../src/services/whole-learner-policy.js";

const HAR_VIG = Object.keys(WHOLE_LEARNER_PAYLOAD_SCHEMAS).filter(isWholeLearnerHealthSelSchema);

function step(schema: string, payload: Record<string, unknown> = {}): Step {
  return {
    id: `sec4-${schema}-${randomUUID().slice(0, 6)}`,
    stage: "practice",
    kind: "guided",
    prompt: "Synthetic P8 prompt",
    hints: ["a hint"],
    domainTask: { schema, construct: "p8", scored: false, payload },
  } as Step;
}

const flagOff: WholeLearnerServePolicy = {
  ...PLATFORM_WHOLE_LEARNER_DISTRICT_POLICY,
  releaseEnabled: false,
  gradeBand: null,
  consentedTopics: new Set(),
  consentSource: "not_needed",
};

const binding = randomUUID();
const approvedNoConsent: WholeLearnerServePolicy = {
  ...resolveWholeLearnerDistrictPolicy({
    wholeLearnerSensitiveContent: {
      approved: true,
      version: 1,
      policyId: binding,
      crisisProtocolOnFile: true,
      decidedAt: new Date().toISOString(),
      topics: {
        feelings_checkin: { enabled: true, gradeBands: ["g68"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, binding },
        mental_health_literacy: { enabled: true, gradeBands: ["g68"], consentMode: "parent_opt_in_written", noticeLeadDays: 0, binding },
      },
    },
  }),
  releaseEnabled: true,
  gradeBand: "g68",
  consentedTopics: new Set(),
  consentSource: "family_svc",
};

function assertPlaceholder(wire: Record<string, unknown>) {
  assert.equal(wire.kind, "teach");
  assert.ok(isWholeLearnerPlaceholderCode(wire.placeholderCode), `placeholderCode ${String(wire.placeholderCode)}`);
  assert.ok((WHOLE_LEARNER_PLACEHOLDER_CODES as readonly string[]).includes(wire.placeholderCode as string));
  // Deprecated English fallback, kept one release for old clients.
  assert.equal(wire.title, WHOLE_LEARNER_WITHHELD_TITLE);
  assert.equal(wire.prompt, WHOLE_LEARNER_WITHHELD_PROMPT);
  assert.equal(wire.domainTask, undefined);
}

test("SEC-4: there are HAR-* and VIG-* step kinds to cover", () => {
  assert.ok(HAR_VIG.some((s) => s.startsWith("HAR-")));
  assert.ok(HAR_VIG.some((s) => s.startsWith("VIG-")));
});

test("SEC-4: every withheld HAR/VIG step (release flag off) carries a typed placeholderCode through the schema and the client projection", () => {
  for (const schema of HAR_VIG) {
    const original = step(schema, schema === "VIG-LIT@v1" ? { sensitivity: "general" } : {});
    assert.ok(wholeLearnerStepGate(original, flagOff), `${schema} is withheld with the flag off`);
    const withheld = withholdWholeLearnerStep(original, flagOff);
    assertPlaceholder(withheld as unknown as Record<string, unknown>);
    const reparsed = stepSchema.parse(withheld);
    assert.equal(reparsed.placeholderCode, withheld.placeholderCode, `${schema}: the Step schema keeps the code`);
    assertPlaceholder(projectStepForClient(reparsed) as unknown as Record<string, unknown>);
  }
});

test("SEC-4: a sensitive step withheld for missing parent consent carries the same neutral code (the reason stays server-side)", () => {
  for (const original of [step("HAR-CHECK@v1"), step("VIG-FEEL@v1"), step("VIG-LIT@v1", { sensitivity: "sensitive", consentTopic: "mental_health_literacy" })]) {
    assert.deepEqual(wholeLearnerStepGate(original, approvedNoConsent), { reason: "parent_consent_required" });
    const wire = projectStepForClient(withholdWholeLearnerStep(original, approvedNoConsent));
    assertPlaceholder(wire as unknown as Record<string, unknown>);
    assert.equal(JSON.stringify(wire).includes("consent"), false, "the card never tells the learner what a parent decided");
  }
});

test("SEC-4: a served step carries no placeholderCode", () => {
  const served = withholdWholeLearnerStep(step("COMP-ROUT@v1"), flagOff);
  assert.equal((served as Record<string, unknown>).placeholderCode, undefined);
});
