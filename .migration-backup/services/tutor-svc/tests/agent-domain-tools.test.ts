/**
 * Wave E (S10) — domain tool adapter tests with a faked fetch.
 *
 * Every adapter must: hit the right backing-service endpoint with a
 * faithful payload, compact the response for the turn prompt, and turn
 * EVERY failure (HTTP error, refusal, missing input) into `{ error }` —
 * never a thrown turn, never fabricated assessment data.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { executeDomainTool, type DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

const OBSERVATION: LessonObservation = {
  beatIndex: 4,
  totalBeats: 8,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
  prompt: "What is 3 x 4?",
  learnerResponse: "3 + 4 = 7",
  isCorrect: false,
  recentMissStreak: 2,
  skillId: "ccss.3.oa.a.1",
};

const CTX: DomainToolContext = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  observation: OBSERVATION,
};

interface CapturedCall {
  url: string;
  init: RequestInit;
}

function fakeFetch(
  responder: (url: string, init: RequestInit) => { status: number; body: unknown },
  calls: CapturedCall[],
): typeof fetch {
  return (async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const { status, body } = responder(String(url), init ?? {});
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => JSON.stringify(body),
    };
  }) as unknown as typeof fetch;
}

describe("read_math_work → math-recognizer-svc", () => {
  it("posts the learner's work and compacts the recognition", async () => {
    const calls: CapturedCall[] = [];
    const result = await executeDomainTool(
      "read_math_work",
      { typed_work: "3 + 4 = 7 so the answer is 7" },
      CTX,
      {
        fetchImpl: fakeFetch(
          () => ({
            status: 200,
            body: {
              recognizedExpression: "3 + 4 = 7",
              recognizedSteps: Array.from({ length: 9 }, (_, i) => ({
                id: `s${i}`,
                type: "calculation",
                value: `step ${i}`,
                confidence: 0.9,
              })),
              misconceptions: [
                {
                  id: "m1",
                  label: "added instead of multiplied",
                  evidence: "3 + 4 = 7 appears where 3 x 4 was asked",
                },
              ],
              feedbackHint: "Compare 'groups of' with 'plus'.",
              correctness: false,
              confidence: 0.82,
            },
          }),
          calls,
        ),
      },
    );

    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith("/api/math-recognizer/recognize"));
    const sent = JSON.parse(String(calls[0].init.body));
    assert.equal(sent.subject, "math");
    assert.equal(sent.learnerId, CTX.learnerId);
    assert.equal(sent.skillCode, "ccss.3.oa.a.1");
    assert.equal(sent.prompt, "What is 3 x 4?");
    assert.equal(sent.typedWork, "3 + 4 = 7 so the answer is 7");

    assert.equal(result.recognized_expression, "3 + 4 = 7");
    assert.equal((result.steps as unknown[]).length, 5, "steps capped for the prompt");
    assert.equal(
      (result.misconceptions as Array<{ label: string }>)[0].label,
      "added instead of multiplied",
    );
    assert.equal(result.correctness, false);
    assert.equal(result.feedback_hint, "Compare 'groups of' with 'plus'.");
  });

  it("turns an HTTP failure into { error } without throwing", async () => {
    const result = await executeDomainTool("read_math_work", {}, CTX, {
      fetchImpl: fakeFetch(() => ({ status: 503, body: { error: "down" } }), []),
    });
    assert.ok(typeof result.error === "string" && result.error.includes("503"));
  });
});

describe("evaluate_science_answer → science-solver-svc", () => {
  it("posts prompt + response and compacts the analysis", async () => {
    const calls: CapturedCall[] = [];
    const result = await executeDomainTool(
      "evaluate_science_answer",
      { topic: "states of matter" },
      CTX,
      {
        fetchImpl: fakeFetch(
          () => ({
            status: 200,
            body: {
              reasoningType: "observation",
              observedStrengths: ["names what they see"],
              missingElements: ["no cause stated"],
              misconceptionCandidates: [],
              nextHint: "Ask WHY the ice melted.",
              confidence: 0.7,
            },
          }),
          calls,
        ),
      },
    );
    assert.ok(calls[0].url.endsWith("/api/science-solver/analyze"));
    const sent = JSON.parse(String(calls[0].init.body));
    assert.equal(sent.response, OBSERVATION.learnerResponse);
    assert.equal(sent.topic, "states of matter");
    assert.equal(result.reasoning_type, "observation");
    assert.equal(result.next_hint, "Ask WHY the ice melted.");
  });
});

describe("score_pronunciation → speech-eval-svc", () => {
  // Red-team G07: the recording and its capture identifiers come ONLY from
  // the server-resolved turn context; model-supplied audio is never accepted,
  // the live ASR contract fields + learner authorization are forwarded, and
  // score-quality metadata survives into the tool output.
  const CAPTURE_CTX: DomainToolContext = {
    ...CTX,
    tenantId: "tenant-1",
    learnerAuthorization: "Bearer learner-jwt",
    voiceCapture: {
      audioBase64: Buffer.from("fake-webm-bytes").toString("base64"),
      mimeType: "audio/webm",
      sessionId: "sess-1",
      turnId: "turn-9",
      captureGeneration: "gen-A",
    },
  };

  it("refuses MODEL-supplied audio when no server capture exists", async () => {
    const calls: CapturedCall[] = [];
    const result = await executeDomainTool(
      "score_pronunciation",
      { target_text: "cat", audio_base64: Buffer.from("rogue").toString("base64") },
      CTX,
      { fetchImpl: fakeFetch(() => ({ status: 200, body: {} }), calls) },
    );
    assert.ok(
      typeof result.error === "string" && result.error.includes("server-authorized recording"),
    );
    assert.equal(calls.length, 0, "never calls the service without a server capture");
  });

  it("refuses without learner authorization (the live ASR contract needs it)", async () => {
    const calls: CapturedCall[] = [];
    const result = await executeDomainTool(
      "score_pronunciation",
      { target_text: "cat" },
      { ...CAPTURE_CTX, learnerAuthorization: undefined },
      { fetchImpl: fakeFetch(() => ({ status: 200, body: {} }), calls) },
    );
    assert.ok(typeof result.error === "string" && result.error.includes("learner authorization"));
    assert.equal(calls.length, 0);
  });

  it("forwards capture ids + learner auth and preserves score-quality metadata", async () => {
    const calls: CapturedCall[] = [];
    const result = await executeDomainTool(
      "score_pronunciation",
      { target_text: "the cat sat", language: "en-US" },
      CAPTURE_CTX,
      {
        fetchImpl: fakeFetch(
          () => ({
            status: 200,
            body: {
              transcript: "the cat sat",
              scores: {
                pronunciation: 95,
                fluency: 95,
                perWord: [
                  { word: "the", score: 95 },
                  { word: "cat", score: 95 },
                  { word: "sat", score: 95 },
                ],
              },
              degraded: false,
              state: "live",
              scoringGrade: "degraded",
              language: "en-US",
              provenance: {
                provider: "ai-svc-transcribe",
                scoringMethod: { id: "token-set-coverage-heuristic", grade: "degraded" },
              },
            },
          }),
          calls,
        ),
      },
    );
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith("/api/speech-eval/evaluate"));
    const form = calls[0].init.body as FormData;
    assert.ok(form instanceof FormData, "multipart body");
    assert.equal(form.get("targetText"), "the cat sat");
    assert.equal(form.get("language"), "en-US");
    // The live ASR contract's capture identifiers.
    assert.equal(form.get("sessionId"), "sess-1");
    assert.equal(form.get("turnId"), "turn-9");
    assert.equal(form.get("captureGeneration"), "gen-A");
    assert.ok(form.get("audio") instanceof Blob, "audio rides as a file part");
    const headers = calls[0].init.headers as Record<string, string>;
    assert.equal(headers["x-aivo-learner-authorization"], "Bearer learner-jwt");

    assert.equal(result.pronunciation, 95);
    assert.equal(result.fluency, 95);
    // G07: degraded=false alone can no longer hide the scoring grade.
    assert.equal(result.degraded, false);
    assert.equal(result.state, "live");
    assert.equal(result.scoring_grade, "degraded");
    assert.equal(result.scoring_method, "token-set-coverage-heuristic");
    assert.ok(String(result.note).includes("NOT phoneme/acoustic"));
  });

  it("passes a 503 ASR refusal through as an error", async () => {
    const result = await executeDomainTool(
      "score_pronunciation",
      { target_text: "cat" },
      CAPTURE_CTX,
      {
        fetchImpl: fakeFetch(
          () => ({ status: 503, body: { error: "Speech evaluation is temporarily unavailable" } }),
          [],
        ),
      },
    );
    assert.ok(typeof result.error === "string" && result.error.includes("503"));
  });
});

describe("break_down_task (in-process EF)", () => {
  it("breaks the current prompt into modality-tagged steps", async () => {
    const result = await executeDomainTool("break_down_task", {}, CTX, {});
    const steps = result.steps as Array<{ label: string; modality: string | null; weight: number }>;
    assert.ok(steps.length >= 3, "generic plan has multiple micro-steps");
    assert.ok(steps.every((s) => s.label.length > 0 && s.weight >= 1));
    assert.equal(
      result.total_weight,
      steps.reduce((a, s) => a + s.weight, 0),
    );
  });

  it("narrows to allowed modalities but never empties the plan", async () => {
    const narrowed = await executeDomainTool(
      "break_down_task",
      { title: "Write three sentences", modalities: ["visual"] },
      CTX,
      {},
    );
    const steps = narrowed.steps as Array<{ modality: string | null }>;
    assert.ok(steps.length >= 1);
    assert.ok(steps.every((s) => s.modality === null || s.modality === "visual"));
  });
});

describe("unknown tools", () => {
  it("resolves to an error payload", async () => {
    const result = await executeDomainTool("rm_rf", {}, CTX, {});
    assert.ok(typeof result.error === "string");
  });
});
