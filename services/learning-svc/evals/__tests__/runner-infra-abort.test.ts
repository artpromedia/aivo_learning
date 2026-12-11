import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCorpus } from "../corpus.js";
import { EvalRunError, runCorpus } from "../runner.js";

// ai-svc's error text as content-generator.ts throws it for a 503.
const aiSvc503 = (code: string) =>
  new Error(`ai-svc returned 503: ${JSON.stringify({ error: { code, retryable: false, message: "x" } })}`);

function corpus() {
  return { ...buildCorpus(0), adversarial: [] };
}

test("a live run aborts when ai-svc cannot reach the responsible-AI evaluator (safety_unavailable)", async () => {
  await assert.rejects(
    runCorpus(corpus(), {
      executionMode: "live-http",
      generate: async () => {
        throw aiSvc503("safety_unavailable");
      },
    }),
    (err: unknown) => err instanceof EvalRunError && /safety_unavailable/.test(err.message),
  );
});

test("a live run still aborts when ai-svc is unreachable", async () => {
  await assert.rejects(
    runCorpus(corpus(), {
      executionMode: "live-http",
      generate: async () => {
        throw new Error("fetch failed: ECONNREFUSED");
      },
    }),
    (err: unknown) => err instanceof EvalRunError && /ai_unreachable/.test(err.message),
  );
});

test("a safety_denied cell is recorded as a failed cell, not an aborted run", async () => {
  const c = corpus();
  const results = await runCorpus(c, {
    executionMode: "live-http",
    generate: async () => {
      throw aiSvc503("safety_denied");
    },
  });
  assert.equal(results.length, c.cells.length + c.curriculum.length);
  for (const r of results) {
    assert.equal(r.outcome.outcome, "failed");
    assert.equal(r.outcome.outcome === "failed" ? r.outcome.reason : null, "safety_denied");
  }
});
