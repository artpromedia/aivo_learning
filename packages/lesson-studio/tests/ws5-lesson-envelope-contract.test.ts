/**
 * WS5 — One Learning Studio Contract Tests (`aivo.lesson-envelope.v1`).
 *
 * Proves:
 *  1. The same `LessonEnvelope` produces the identical deterministic step
 *     sequence and choices on web and mobile (`extractRenderedStepSequence`,
 *     `resolveEnvelopeStepChoices`, and shared `validateEnvelopeForRendering`).
 *  2. Both web (`apps/web/src/components/learner/studio/LearningStudioHost.tsx`)
 *     and mobile (`apps/mobile/src/components/studio/LearningStudioHost.tsx`)
 *     hosts bind to the exact same contract guards and fail-closed refusal path.
 *  3. Kindergarten (KStage) and Homework are represented as themes inside the
 *     single `LessonEnvelope` contract rather than separate host contracts.
 *  4. Any envelope missing `gateReceipts`, with `allPassed: false`, with a
 *     failing check, missing `reviewVerdict`, failing `reviewVerdict`, or
 *     violating model-family independence is REFUSED by `validateEnvelopeForRendering`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as clientEntry from "../src/client.js";
import * as rootEntry from "../src/index.js";
import {
  DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
  LESSON_ENVELOPE_CONTRACT,
  extractRenderedStepSequence,
  lessonEnvelopeSchema,
  resolveEnvelopeStepChoices,
  validateEnvelopeForRendering,
  type LessonEnvelope,
} from "../src/envelope.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function makeValidEnvelope(overrides: Partial<LessonEnvelope> = {}): LessonEnvelope {
  return {
    contract: LESSON_ENVELOPE_CONTRACT,
    envelopeId: "env_ws5_test_001",
    pipeline: "lesson_studio",
    theme: "standard",
    objective: {
      skillCode: "CCSS.MATH.7.RP.A.2",
      title: "Find unit rates in proportional tables",
      targetGrade: "7",
      standardCode: "7.RP.A.2",
      framework: "CCSS",
    },
    deliveryLevel: "4",
    bridgeSkills: [
      {
        skillId: "CCSS.MATH.4.OA.A.2",
        title: "Multiply and divide to compare equal groups",
        gradeBand: "3-5",
        standardCode: "4.OA.A.2",
      },
    ],
    steps: [
      {
        id: "step-1-learn",
        stage: "learn",
        kind: "teach",
        prompt: "Look at the shirt table. Two shirts cost 16 dollars. One shirt costs 8 dollars.",
        simplePrompt: "2 shirts cost $16. 1 shirt costs $8.",
        readAloud: { enabled: true, text: "Two shirts cost sixteen dollars." },
        media: [
          {
            id: "media-chart-1",
            kind: "image",
            src: "https://cdn.aivo.example/math/ratio-table.png",
            alt: "Ratio table of shirts and total cost",
          },
        ],
      },
      {
        id: "step-2-practice",
        stage: "practice",
        kind: "mcq",
        prompt: "If 1 shirt costs 8 dollars, how much do 4 shirts cost?",
        simplePrompt: "1 shirt = $8. What do 4 shirts cost?",
        choices: [
          { id: "c1", label: "$24" },
          { id: "c2", label: "$32" },
          { id: "c3", label: "$40" },
          { id: "c4", label: "$48" },
        ],
        readAloud: true,
        timerPolicy: { timed: false, disabled: true },
        metadata: { reduced: [0, 1, 2] },
      },
      {
        id: "step-3-reflect",
        stage: "reflect",
        kind: "reflect",
        prompt: "How confident do you feel finding a unit rate now?",
        choices: [
          { id: "r1", label: "Ready for more" },
          { id: "r2", label: "Want one more example" },
        ],
        readAloud: true,
      },
    ],
    media: [
      {
        id: "media-explainer-1",
        kind: "explainer",
        src: "https://cdn.aivo.example/math/unit-rate.mp4",
        captionsSrc: "https://cdn.aivo.example/math/unit-rate.vtt",
        transcript: "Divide total cost by number of items to find the unit rate.",
      },
    ],
    accommodationsApplied: [
      {
        token: "read_aloud",
        verified: true,
        propertyChecked: "read_aloud: every step provides audio or readAloud/TTS affordance",
      },
    ],
    renderProfile: {
      ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
      readAloudAuto: true,
      extraWaitTime: true,
    },
    learnerContextDigest: "sha256:abcdef0123456789",
    gateReceipts: {
      runnerVersion: "envelope-gate-runner/1",
      evaluatedAt: "2026-11-27T02:00:00.000Z",
      allPassed: true,
      checks: [
        { gateId: "exact-target", status: "passed", note: "pinned skill matched" },
        { gateId: "readability-heuristic", status: "passed", note: "grade 3.8 <= 4 + tolerance" },
        { gateId: "accommodations", status: "passed", note: "all accommodations verified" },
        { gateId: "learner-context-disclosure", status: "passed", note: "no IEP disclosure" },
        { gateId: "redteam-review", status: "passed", note: "independent review passed" },
      ],
      reviewVerdict: {
        verdictId: "rtv_ws5_verdict_001",
        reviewerModelId: "llama-3.3-70b-instruct",
        reviewerModelFamily: "llama",
        generatorModelFamily: "qwen3_5",
        passed: true,
      },
    },
    ...overrides,
  };
}

describe("WS5 LessonEnvelope contract (aivo.lesson-envelope.v1)", () => {
  it("exports all envelope schemas and helpers from both root and client entry points", () => {
    expect(clientEntry.LESSON_ENVELOPE_CONTRACT).toBe("aivo.lesson-envelope.v1");
    expect(rootEntry.LESSON_ENVELOPE_CONTRACT).toBe("aivo.lesson-envelope.v1");
    expect(typeof clientEntry.validateEnvelopeForRendering).toBe("function");
    expect(typeof clientEntry.extractRenderedStepSequence).toBe("function");
    expect(typeof rootEntry.lessonEnvelopeSchema.safeParse).toBe("function");
  });

  it("validates a canonical envelope and yields the identical step sequence for web and mobile", () => {
    const envelope = makeValidEnvelope();
    const parsed = lessonEnvelopeSchema.safeParse(envelope);
    expect(parsed.success).toBe(true);

    const webValidation = validateEnvelopeForRendering(envelope);
    const mobileValidation = validateEnvelopeForRendering(structuredClone(envelope));
    expect(webValidation.ok).toBe(true);
    expect(mobileValidation.ok).toBe(true);
    if (!webValidation.ok || !mobileValidation.ok) return;

    const webSequence = extractRenderedStepSequence(webValidation.envelope);
    const mobileSequence = extractRenderedStepSequence(mobileValidation.envelope);

    expect(webSequence).toEqual(mobileSequence);
    expect(webSequence).toEqual([
      {
        id: "step-1-learn",
        kind: "teach",
        stage: "learn",
        prompt: "Look at the shirt table. Two shirts cost 16 dollars. One shirt costs 8 dollars.",
      },
      {
        id: "step-2-practice",
        kind: "mcq",
        stage: "practice",
        prompt: "If 1 shirt costs 8 dollars, how much do 4 shirts cost?",
      },
      {
        id: "step-3-reflect",
        kind: "reflect",
        stage: "reflect",
        prompt: "How confident do you feel finding a unit rate now?",
      },
    ]);
  });

  it("applies simplifiedCopy and reducedChoices identically across web and mobile", () => {
    const envelope = makeValidEnvelope({
      renderProfile: {
        ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
        readAloudAuto: true,
        simplifiedCopy: true,
        reducedChoices: true,
      },
    });

    const seqA = extractRenderedStepSequence(envelope);
    const seqB = extractRenderedStepSequence(structuredClone(envelope));
    expect(seqA).toEqual(seqB);
    expect(seqA[0]!.prompt).toBe("2 shirts cost $16. 1 shirt costs $8.");
    expect(seqA[1]!.prompt).toBe("1 shirt = $8. What do 4 shirts cost?");

    const choicesA = resolveEnvelopeStepChoices(envelope.steps[1]!, envelope.renderProfile);
    const choicesB = resolveEnvelopeStepChoices(envelope.steps[1]!, envelope.renderProfile);
    expect(choicesA).toEqual(choicesB);
    expect(choicesA.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });

  it("represents KStage (kindergarten) and homework as themes inside the single LessonEnvelope", () => {
    const kEnvelope = makeValidEnvelope({
      envelopeId: "env_kstage_001",
      pipeline: "kindergarten",
      theme: "kindergarten",
      objective: {
        skillCode: "CCSS.MATH.K.CC.B.4",
        title: "Count apples up to 5",
        targetGrade: "K",
      },
      deliveryLevel: "K",
      steps: [
        {
          id: "k-welcome",
          stage: "ready",
          kind: "welcome",
          prompt: "Let us count bright red apples together!",
          readAloud: true,
        },
        {
          id: "k-count",
          stage: "practice",
          kind: "mcq",
          prompt: "Tap the group with 4 apples.",
          choices: [
            { id: "k1", label: "3 apples", emoji: "🍎" },
            { id: "k2", label: "4 apples", emoji: "🍎" },
          ],
          readAloud: true,
        },
      ],
    });

    const hwEnvelope = makeValidEnvelope({
      envelopeId: "env_homework_001",
      pipeline: "homework",
      theme: "homework",
      objective: {
        skillCode: "CCSS.MATH.5.NF.A.1",
        title: "Add fractions with unlike denominators",
        targetGrade: "5",
      },
      deliveryLevel: "5",
      steps: [
        {
          id: "hw-problem-1",
          stage: "guided",
          kind: "guided",
          prompt: "Homework Problem 1: Find a common denominator for 1/2 + 1/3.",
          choices: [
            { id: "h1", label: "6" },
            { id: "h2", label: "5" },
          ],
        },
      ],
    });

    const kCheck = validateEnvelopeForRendering(kEnvelope);
    const hwCheck = validateEnvelopeForRendering(hwEnvelope);
    expect(kCheck.ok).toBe(true);
    expect(hwCheck.ok).toBe(true);
    if (kCheck.ok) {
      expect(kCheck.envelope.theme).toBe("kindergarten");
      expect(extractRenderedStepSequence(kCheck.envelope).map((s) => s.id)).toEqual([
        "k-welcome",
        "k-count",
      ]);
    }
    if (hwCheck.ok) {
      expect(hwCheck.envelope.theme).toBe("homework");
      expect(extractRenderedStepSequence(hwCheck.envelope).map((s) => s.id)).toEqual([
        "hw-problem-1",
      ]);
    }
  });

  it("REFUSES any envelope missing gateReceipts", () => {
    const envelope = makeValidEnvelope();
    const { gateReceipts: _omitted, ...withoutReceipts } = envelope;

    const result = validateEnvelopeForRendering(withoutReceipts);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("missing_gate_receipts");
    }
  });

  it("REFUSES any envelope where gateReceipts.allPassed is false", () => {
    const base = makeValidEnvelope();
    const failed = makeValidEnvelope({
      gateReceipts: {
        ...base.gateReceipts,
        allPassed: false,
        checks: [
          ...base.gateReceipts.checks,
          { gateId: "readability-heuristic", status: "failed", note: "measured grade 8.9 > 4" },
        ],
      },
    });

    const result = validateEnvelopeForRendering(failed);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("gate_receipts_failed");
      expect(result.reason).toContain("readability-heuristic");
    }
  });

  it("REFUSES any envelope with a failing check even if allPassed was forged true", () => {
    const base = makeValidEnvelope();
    const forged = makeValidEnvelope({
      gateReceipts: {
        ...base.gateReceipts,
        allPassed: true,
        checks: [
          { gateId: "accommodations", status: "failed", note: "missing read_aloud" },
        ],
      },
    });

    const result = validateEnvelopeForRendering(forged);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("gate_receipts_failed");
    }
  });

  it("REFUSES any envelope missing a reviewVerdict or with a failing/non-independent reviewVerdict", () => {
    const base = makeValidEnvelope();

    const missingVerdict = makeValidEnvelope({
      gateReceipts: {
        runnerVersion: base.gateReceipts.runnerVersion,
        evaluatedAt: base.gateReceipts.evaluatedAt,
        allPassed: true,
        checks: base.gateReceipts.checks,
      },
    });
    const resMissing = validateEnvelopeForRendering(missingVerdict);
    expect(resMissing.ok).toBe(false);
    if (!resMissing.ok) {
      expect(resMissing.code).toBe("review_verdict_missing");
    }

    const failingVerdict = makeValidEnvelope({
      gateReceipts: {
        ...base.gateReceipts,
        reviewVerdict: {
          ...base.gateReceipts.reviewVerdict!,
          passed: false,
        },
      },
    });
    const resFailing = validateEnvelopeForRendering(failingVerdict);
    expect(resFailing.ok).toBe(false);
    if (!resFailing.ok) {
      expect(resFailing.code).toBe("gate_receipts_failed");
    }

    const sameFamilyVerdict = makeValidEnvelope({
      gateReceipts: {
        ...base.gateReceipts,
        reviewVerdict: {
          verdictId: "rtv_same_family_001",
          reviewerModelId: "qwen3.5-72b",
          reviewerModelFamily: "qwen3_5",
          generatorModelFamily: "qwen3_5",
          passed: true,
        },
      },
    });
    const resSameFamily = validateEnvelopeForRendering(sameFamilyVerdict);
    expect(resSameFamily.ok).toBe(false);
    if (!resSameFamily.ok) {
      expect(resSameFamily.code).toBe("gate_receipts_failed");
    }
  });

  it("REFUSES malformed payloads or unsupported contract versions", () => {
    expect(validateEnvelopeForRendering(null)).toMatchObject({ ok: false, code: "invalid_envelope" });
    const badVersion = { ...makeValidEnvelope(), contract: "aivo.lesson-envelope.v99" };
    expect(validateEnvelopeForRendering(badVersion)).toMatchObject({
      ok: false,
      code: "invalid_envelope",
    });
  });

  it("verifies both web and mobile LearningStudioHost wire the shared fail-closed guard and step sequence", () => {
    const webHostSrc = readFileSync(
      path.join(REPO_ROOT, "apps/web/src/components/learner/studio/LearningStudioHost.tsx"),
      "utf8",
    );
    const mobileHostSrc = readFileSync(
      path.join(REPO_ROOT, "apps/mobile/src/components/studio/LearningStudioHost.tsx"),
      "utf8",
    );

    for (const [label, src] of [
      ["web", webHostSrc],
      ["mobile", mobileHostSrc],
    ] as const) {
      expect(src, `${label} imports from @aivo/lesson-studio/client`).toContain(
        "@aivo/lesson-studio/client",
      );
      expect(src, `${label} calls validateEnvelopeForRendering`).toContain(
        "validateEnvelopeForRendering(",
      );
      expect(src, `${label} calls extractRenderedStepSequence`).toContain(
        "extractRenderedStepSequence(",
      );
      expect(src, `${label} renders explicit refusal testid`).toContain("studio-envelope-refused");
      expect(src, `${label} supports kindergarten theme`).toContain("kindergarten");
      expect(src, `${label} supports homework theme`).toContain("homework");
    }

    expect(webHostSrc).toContain("NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO");
  });
});
