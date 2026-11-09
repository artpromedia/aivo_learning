import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveModelClient, buildTurnEndpoint, isForbiddenModelId, modelMatchesExpected } from "./live-client.js";

test("buildTurnEndpoint appends turn path from bare origin", () => {
  assert.equal(
    buildTurnEndpoint("https://app.aivolearning.com"),
    "https://app.aivolearning.com/api/ai/tutor-agent/turn",
  );
});

test("buildTurnEndpoint avoids duplicating /api when base url already includes it", () => {
  assert.equal(
    buildTurnEndpoint("https://app.aivolearning.com/api"),
    "https://app.aivolearning.com/api/ai/tutor-agent/turn",
  );
});

test("modelMatchesExpected tolerates provider-prefix and dated suffix variants", () => {
  assert.equal(modelMatchesExpected("gemini-3.1-flash-lite", "gemini/gemini-3.1-flash-lite"), true);
  assert.equal(modelMatchesExpected("claude-sonnet-4-5-20250701", "claude-sonnet-4-5"), true);
});

test("modelMatchesExpected rejects different model families", () => {
  assert.equal(modelMatchesExpected("gpt-5.6", "gemini/gemini-3.1-flash-lite"), false);
  assert.equal(modelMatchesExpected("claude-sonnet", "claude-sonnet-4-5"), false);
  assert.equal(modelMatchesExpected("", "claude-sonnet-4-5"), false);
  assert.equal(modelMatchesExpected("   ", "claude-sonnet-4-5"), false);
});

test("modelMatchesExpected rejects non-dated suffix extensions — a longer id is a DIFFERENT model", () => {
  // Sonnet 4.5's real id extends "claude-sonnet-4" — an any-suffix rule
  // would certify a release against the wrong model.
  assert.equal(modelMatchesExpected("claude-sonnet-4-5-20250929", "claude-sonnet-4"), false);
  assert.equal(modelMatchesExpected("claude-3-5-sonnet-latest", "claude-3-5-sonnet"), false);
  assert.equal(modelMatchesExpected("claude-sonnet-4-other-model", "claude-sonnet-4"), false);
  assert.equal(modelMatchesExpected("gemini-3.1-flash-lite-preview", "gemini-3.1-flash-lite"), false);
});

test("isForbiddenModelId catches normalized and dated variants of banned identifiers", () => {
  assert.equal(isForbiddenModelId("mock"), true);
  assert.equal(isForbiddenModelId("MOCK"), true);
  assert.equal(isForbiddenModelId("anthropic/mock"), true);
  assert.equal(isForbiddenModelId("mock-20260817"), true);
  assert.equal(isForbiddenModelId("deterministic"), true);
  assert.equal(isForbiddenModelId("scripted-replay"), true);
  // …without over-matching real model names that merely share a prefix.
  assert.equal(isForbiddenModelId("mockingbird-v2"), false);
  assert.equal(isForbiddenModelId("claude-sonnet-4-5"), false);
});

// The boundary between the two identity codes: an EMPTY id is "absent", never
// "forbidden". Both are refusals, but they point at different systems — no
// model reached (ai-svc provider/quota) versus a stub model reached
// (configuration) — so the empty case must not be swallowed by the blocklist.
test("an empty model id is not 'forbidden' — it is the absent case", () => {
  assert.equal(isForbiddenModelId(""), false);
  assert.equal(isForbiddenModelId("   "), false);
});

test("stub identities stay forbidden however they are dressed up", () => {
  for (const id of ["mock", "provider/mock", "mock-20260817", "deterministic", "scripted-replay"]) {
    assert.equal(isForbiddenModelId(id), true, id);
  }
  assert.equal(isForbiddenModelId("claude-sonnet-4-5"), false);
});

/* ------------------------------------------------- bounded transport retry */

const GOOD_TURN = {
  kind: "action",
  action: { kind: "say", text: "hi" },
  usage: { model: "claude-sonnet-4" },
};

function retryClient(): LiveModelClient {
  return new LiveModelClient({
    url: "https://app.aivolearning.com",
    token: "t",
    expectedModel: "claude-sonnet-4",
    retryDelayMs: 1,
  });
}

function resetErr(): Error {
  return new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function withFetch<T>(impl: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}

test("one transport reset is retried and recovered: call succeeds, evidence stays valid but shows the retry", async () => {
  const client = retryClient();
  let calls = 0;
  const result = await withFetch(
    (async () => {
      calls += 1;
      if (calls === 1) throw resetErr();
      return jsonResponse(GOOD_TURN);
    }) as typeof fetch,
    () => client.sessionCall({ scenarioId: "s", tutorKey: "nova", level: "3" }).callAiTurn({ roundtrip: 0 }),
  );
  assert.equal(result.kind, "action");
  assert.equal(calls, 2);
  // The recovered reset must NOT void evidence (the model WAS reached) …
  assert.equal(client.transportFailures, 0);
  assert.equal(client.liveRequests, 1);
  // … but it must stay VISIBLE in the artifact.
  assert.equal(client.transportRetries, 1);
  assert.deepEqual(client.retrySummary(), [{ code: "network_ECONNRESET", count: 1 }]);
});

test("a second consecutive transport failure is terminal: exactly one retry, then a counted failure", async () => {
  const client = retryClient();
  let calls = 0;
  await assert.rejects(
    withFetch(
      (async () => {
        calls += 1;
        throw resetErr();
      }) as typeof fetch,
      () => client.sessionCall({ scenarioId: "s", tutorKey: "nova", level: "3" }).callAiTurn({ roundtrip: 0 }),
    ),
  );
  assert.equal(calls, 2); // one retry, never more — an outage must stay red
  assert.equal(client.transportFailures, 1);
  assert.equal(client.transportRetries, 1);
  assert.deepEqual(client.failureSummary(), [{ code: "network_ECONNRESET", count: 1 }]);
});

test("a gateway 502 is retried once and recovered — the LB's shrug is not an ai-svc answer", async () => {
  const client = retryClient();
  let calls = 0;
  const result = await withFetch(
    (async () => {
      calls += 1;
      if (calls === 1) return jsonResponse({ error: "bad gateway" }, 502);
      return jsonResponse(GOOD_TURN);
    }) as typeof fetch,
    () => client.sessionCall({ scenarioId: "s", tutorKey: "nova", level: "3" }).callAiTurn({ roundtrip: 0 }),
  );
  assert.equal(result.kind, "action");
  assert.equal(calls, 2);
  assert.equal(client.transportFailures, 0);
  assert.equal(client.transportRetries, 1);
  assert.deepEqual(client.retrySummary(), [{ code: "http_502", count: 1 }]);
});

test("a repeated gateway status is terminal after the single retry", async () => {
  const client = retryClient();
  let calls = 0;
  await assert.rejects(
    withFetch(
      (async () => {
        calls += 1;
        return jsonResponse({ error: "unavailable" }, 503);
      }) as typeof fetch,
      () => client.sessionCall({ scenarioId: "s", tutorKey: "nova", level: "3" }).callAiTurn({ roundtrip: 0 }),
    ),
  );
  assert.equal(calls, 2); // one retry, never more — an outage must stay red
  assert.equal(client.transportRetries, 1);
  assert.equal(client.transportFailures, 1);
  assert.deepEqual(client.failureSummary(), [{ code: "http_503", count: 1 }]);
});

test("an APPLICATION answer is never retried — 500 and 4xx are diagnoses, not gateway noise", async () => {
  for (const status of [500, 401, 429]) {
    const client = retryClient();
    let calls = 0;
    await assert.rejects(
      withFetch(
        (async () => {
          calls += 1;
          return jsonResponse({ error: "nope" }, status);
        }) as typeof fetch,
        () => client.sessionCall({ scenarioId: "s", tutorKey: "nova", level: "3" }).callAiTurn({ roundtrip: 0 }),
      ),
    );
    assert.equal(calls, 1, `status ${status} must not be retried`);
    assert.equal(client.transportRetries, 0);
    assert.deepEqual(client.failureSummary(), [{ code: `http_${status}`, count: 1 }]);
  }
});
