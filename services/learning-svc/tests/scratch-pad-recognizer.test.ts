import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import type { ScratchPadCanvasSnapshot } from "@aivo/scratch-pad";
import { recognizeSnapshot } from "../src/services/scratch-pad-recognizer.js";

const realFetch = globalThis.fetch;
const previousRecognizerUrl = process.env.MATH_RECOGNIZER_URL;

afterEach(() => {
  globalThis.fetch = realFetch;
  if (previousRecognizerUrl === undefined) delete process.env.MATH_RECOGNIZER_URL;
  else process.env.MATH_RECOGNIZER_URL = previousRecognizerUrl;
});

const snapshot: ScratchPadCanvasSnapshot = {
  strokes: [
    {
      id: "synthetic-stroke-id",
      tool: "pencil",
      color: "#111827",
      width: 4,
      points: [{ x: 12, y: 34, t: 56, pointerType: "pen" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  objects: [],
};

async function recognizeWithReaderResponse(body: Record<string, unknown>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  process.env.MATH_RECOGNIZER_URL = "http://reader.test";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  const output = await recognizeSnapshot({
    recognitionType: "math_expression",
    snapshot,
    expected: "3/4",
    learnerId: "synthetic-learner",
    prompt: "synthetic prompt",
  });
  return { output, calls };
}

test("owned reader receives only active stroke geometry and returns a confirmation-required proposal", async () => {
  const { output, calls } = await recognizeWithReaderResponse({
    status: "proposed",
    reading: { text: "3/4" },
    confidence: 0.93,
    model: { id: "test-reader", version: "synthetic-1" },
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "http://reader.test/api/math-recognizer/handwriting/read");
  const headers = new Headers(calls[0]?.init.headers);
  assert.equal(headers.get("content-type"), "application/json");
  assert.ok(headers.get("x-service-token"));
  assert.equal(headers.get("x-internal-service"), "learning-svc");
  const requestBody = JSON.parse(String(calls[0]?.init.body));
  assert.deepEqual(Object.keys(requestBody).sort(), ["strokes", "subject"]);
  assert.equal(requestBody.subject, "math");
  assert.deepEqual(requestBody.strokes, [
    { tool: "pencil", points: [{ x: 12, y: 34, t: 56 }] },
  ]);

  assert.deepEqual(output.result, {
    kind: "math_expression",
    recognizedExpression: "3/4",
    correctness: null,
    needsConfirmation: true,
    usableForScoring: false,
    inkStrokes: 1,
  });
  assert.equal(output.confidence, 0.93);
  assert.equal(output.modelVersion, "test-reader@synthetic-1");
  assert.equal(output.scoringRule, "owned_reader_proposal_requires_confirmation");
  assert.equal(output.requiresConfirmation, true);
});

test("owned reader not_available is surfaced as an unavailable provider result", async () => {
  const { output } = await recognizeWithReaderResponse({
    status: "not_available",
    reason: "provider_off",
    needsConfirmation: true,
    usableForScoring: false,
  });

  assert.equal(output.providerUnavailable, true);
  assert.equal(output.result.kind, "ink_provider_unavailable");
  assert.equal(output.result.providerStatus, "provider_off");
});
