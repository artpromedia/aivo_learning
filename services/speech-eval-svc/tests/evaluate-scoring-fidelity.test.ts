/**
 * Red-team HW-07 regressions on the live scorer:
 *   - reordered words can no longer score a perfect fluency (the audit's
 *     "sat cat the" for "the cat sat" scored 95/95);
 *   - dropped repetitions ("I want" for "I I I want") no longer score 95;
 *   - a target or transcript the tokenizer cannot represent (non-Latin
 *     scripts) returns state=unsupported with NULL scores — never the
 *     pre-fix fabricated default of 70;
 *   - every 200 carries the top-level scoringGrade so state=live /
 *     degraded=false alone can never be read as assessment quality.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/index.js";
import { __resetAsrProvider } from "../src/services/asr-provider.js";

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const original: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    original[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k]!;
  }
  return Promise.resolve(fn()).finally(() => {
    for (const k of Object.keys(original)) {
      if (original[k] === undefined) delete process.env[k];
      else process.env[k] = original[k]!;
    }
  });
}

function buildMultipartPayload(
  fields: Record<string, string>,
  file: { field: string; filename: string; contentType: string; content: Buffer },
): { boundary: string; body: Buffer } {
  const boundary = `----aivotest${Math.random().toString(16).slice(2)}`;
  const CRLF = "\r\n";
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries({ sessionId: "synthetic-session", turnId: "synthetic-turn", captureGeneration: "capture-A", ...fields })) {
    chunks.push(
      Buffer.from(
        `--${boundary}${CRLF}Content-Disposition: form-data; name="${name}"${CRLF}${CRLF}${value}${CRLF}`,
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}${CRLF}Content-Disposition: form-data; name="${file.field}"; filename="${file.filename}"${CRLF}Content-Type: ${file.contentType}${CRLF}${CRLF}`,
    ),
  );
  chunks.push(file.content);
  chunks.push(Buffer.from(CRLF));
  chunks.push(Buffer.from(`--${boundary}--${CRLF}`));
  return { boundary, body: Buffer.concat(chunks) };
}

async function scoreWithTranscript(
  transcript: string,
  targetText: string,
): Promise<{ statusCode: number; body: any }> {
  let result: { statusCode: number; body: any } = { statusCode: 0, body: null };
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "ai-svc" }, async () => {
    __resetAsrProvider();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ transcript, duration_ms: 1200 }), { status: 200 })) as typeof fetch;
    try {
      const app = await buildApp();
      const { boundary, body } = buildMultipartPayload(
        { targetText, language: "en-US" },
        { field: "audio", filename: "a.webm", contentType: "audio/webm", content: Buffer.from([1, 2, 3, 4]) },
      );
      const res = await app.inject({
        method: "POST",
        url: "/api/speech-eval/evaluate",
        headers: {
          "content-type": `multipart/form-data; boundary=${boundary}`,
          "x-service-token": "aivo-internal-dev-token",
          "x-tenant-id": "tenant-test",
          "x-aivo-learner-authorization": "Bearer synthetic-learner",
        },
        payload: body,
      });
      result = { statusCode: res.statusCode, body: res.json() };
      await app.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
  return result;
}

test("fully reordered words no longer score a perfect fluency (audit case)", async () => {
  const { statusCode, body } = await scoreWithTranscript("sat cat the", "the cat sat");
  assert.equal(statusCode, 200);
  assert.equal(body.state, "live");
  // Word COVERAGE is complete (every word was produced) …
  assert.equal(body.scores.pronunciation, 95);
  // … but the ordered-alignment fluency must be far from the 95 the pre-fix
  // set-coverage formula produced.
  assert.ok(body.scores.fluency < 60, `fluency ${body.scores.fluency} should reflect reordering`);
  assert.equal(body.scoringGrade, "degraded");
});

test("dropped repetitions no longer score a perfect fluency (audit case)", async () => {
  const { statusCode, body } = await scoreWithTranscript("I want", "I I I want");
  assert.equal(statusCode, 200);
  assert.ok(body.scores.fluency < 95, `fluency ${body.scores.fluency} should reflect lost repetitions`);
});

test("an in-order complete read still scores at the heuristic ceiling", async () => {
  const { statusCode, body } = await scoreWithTranscript("the cat sat", "the cat sat");
  assert.equal(statusCode, 200);
  assert.equal(body.scores.pronunciation, 95);
  assert.equal(body.scores.fluency, 95);
});

test("non-Latin target cannot produce a fabricated default score (audit case)", async () => {
  const { statusCode, body } = await scoreWithTranscript("something unrelated", "猫が座った");
  assert.equal(statusCode, 200);
  assert.equal(body.state, "unsupported");
  assert.equal(body.degraded, true);
  assert.equal(body.scores.pronunciation, null);
  assert.equal(body.scores.fluency, null);
  assert.equal(body.provenance.unsupportedReason, "target-not-tokenizable");
});

test("a transcript the tokenizer loses entirely is unsupported, not an all-35 fail", async () => {
  const { statusCode, body } = await scoreWithTranscript("猫が座った", "the cat sat");
  assert.equal(statusCode, 200);
  assert.equal(body.state, "unsupported");
  assert.equal(body.scores.pronunciation, null);
  assert.equal(body.scores.fluency, null);
  assert.equal(body.provenance.unsupportedReason, "transcript-not-tokenizable");
});

test("every scored response carries the top-level scoringGrade label", async () => {
  const { body } = await scoreWithTranscript("the cat sat", "the cat sat");
  assert.equal(body.scoringGrade, "degraded");
  assert.equal(body.provenance.scoringMethod.grade, "degraded");
});
