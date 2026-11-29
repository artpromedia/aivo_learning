import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import type { Page, Response, TestInfo } from "@playwright/test";
import { isSetupDegrade, waitForPrepare } from "./focus-prepare.ts";

const BFF_PATH = "/api/bff/learning/api/learning/lesson-shell/prepare";
const MIRROR_PATH = "/api/lesson-shell/prepare";
const ready = { status: "success", data: { status: "ready", sessionId: "fixture-session" } };

const cases: { name: string; status: number; body: unknown; mirror: boolean }[] = [
  { name: "top-level typed 503", status: 503, body: { error: "lesson_gate_failed", code: "lesson_gate_failed" }, mirror: false },
  { name: "nested typed 502", status: 502, body: { error: { code: "profile_temporarily_unavailable" } }, mirror: false },
  { name: "untyped upstream 503", status: 503, body: { error: "unavailable" }, mirror: true },
  { name: "untyped upstream 502", status: 502, body: null, mirror: true },
  { name: "BFF unconfigured", status: 503, body: { status: "error", error: { code: "SERVICE_UNCONFIGURED" } }, mirror: true },
  { name: "BFF unreachable", status: 502, body: { status: "error", error: { code: "SERVICE_UNREACHABLE" } }, mirror: true },
  { name: "BFF differently typed error", status: 503, body: { status: "error", error: { code: "AUTH_REQUIRED" } }, mirror: false },
  { name: "typed details take precedence", status: 503, body: { status: "error", error: { code: "SVC_503", details: { code: "lesson_gate_failed" } } }, mirror: false },
  { name: "untyped 500", status: 500, body: null, mirror: false },
  { name: "ready", status: 200, body: ready, mirror: false },
];

test("the Focus classifier and the web prepare client agree on when to call the mirror", async (t) => {
  const productPath = ["apps/web", "../apps/web"]
    .map((workspace) => resolve(workspace, "src/lib/api/lesson-shell.ts"))
    .find(existsSync);
  assert.ok(productPath, "run from e2e/ or the repository root");
  const productUrl = pathToFileURL(productPath).href;
  // Run the real transport with Node's standalone TS loader. The projection
  // schema belongs to a separate endpoint that prepare never calls.
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL === productUrl) {
        if (specifier === "@aivo/tutor-surface-protocol") {
          return nextResolve("data:text/javascript,export const LearnerRecognitionProjectionSchema = null", context);
        }
        if (specifier.startsWith("./wire/")) return nextResolve(`${specifier}.ts`, context);
      }
      return nextResolve(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const { prepareLessonShell } = await import(productUrl);
  const hits: string[] = [];
  let upstream = cases[0];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const path = new URL(url, "https://example.invalid").pathname;
    hits.push(path);
    if (path === BFF_PATH) return Response.json(upstream.body, { status: upstream.status });
    assert.equal(path, MIRROR_PATH);
    return Response.json(ready);
  });
  for (const example of cases) {
    upstream = example;
    hits.length = 0;
    await prepareLessonShell({ learnerId: "fixture-learner", tutorSlug: "nova" });
    assert.deepEqual(hits, example.mirror ? [BFF_PATH, MIRROR_PATH] : [BFF_PATH], example.name);
    assert.equal(isSetupDegrade(example.status, example.body), example.mirror, example.name);
  }
});

function prepareResponse(path: string, status: number, body: unknown): Response {
  return {
    url: () => `https://example.invalid${path}`,
    status: () => status,
    request: () => ({ method: () => "POST" }),
    headers: () => ({ "x-request-id": "fixture-request" }),
    json: async () => body,
  } as unknown as Response;
}

function fakePrepare(first: Response, mirror?: Response, fastMirror = false) {
  const steps: string[] = [];
  const attachments: unknown[] = [];
  let listener: ((response: Response) => void) | undefined;
  const page = {
    on(_event: string, capture: typeof listener) {
      listener = capture;
    },
    off() {
      listener = undefined;
    },
    async waitForResponse(predicate: (response: Response) => boolean) {
      if (!steps.length) {
        steps.push("primary wait");
        assert.ok(predicate(first));
        if (mirror && fastMirror) listener?.(mirror);
        return first;
      }
      steps.push("mirror wait");
      assert.ok(mirror && predicate(mirror), "a typed refusal must not wait for the mirror");
      return mirror;
    },
  } as unknown as Page;
  const testInfo: Pick<TestInfo, "attach"> = {
    async attach(name, options) {
      steps.push(name);
      attachments.push(JSON.parse(String(options?.body)));
    },
  };
  return { page, testInfo, steps, attachments };
}

test("a typed refusal fails promptly with a sanitized attachment and no mirror wait", { timeout: 5_000 }, async () => {
  const { page, testInfo, steps, attachments } = fakePrepare(prepareResponse(BFF_PATH, 503, {
    code: "lesson_gate_failed",
    state: "preparing",
    reason: "gate_refused",
    retryable: true,
    failedGates: ["answer-key-arithmetic", { lesson: "discard me" }],
    languageState: { learnerName: "discard me" },
  }));
  await assert.rejects(waitForPrepare(page, testInfo, "setup"), {
    message: /httpStatus=503 code=lesson_gate_failed state=preparing reason=gate_refused correlationId=fixture-request/,
  });
  assert.deepEqual(steps, ["primary wait", "lesson-shell-prepare-setup"]);
  assert.deepEqual(attachments, [{
    authority: "learning-svc",
    httpStatus: 503,
    code: "lesson_gate_failed",
    state: "preparing",
    reason: "gate_refused",
    retryable: true,
    failedGates: ["answer-key-arithmetic"],
    contentSource: null,
    generationMode: null,
    serveState: null,
    fallbackReason: null,
    correlationId: "fixture-request",
    hasSessionId: false,
  }]);
});

test("a ready prepare records generated-lesson provenance without session ids or content", async () => {
  const { page, testInfo, attachments } = fakePrepare(prepareResponse(BFF_PATH, 200, {
    status: "ready",
    sessionId: "secret-session-id",
    contentSource: "generated",
    generationMode: "llm_test_bridge",
    serveState: "fresh",
    fallbackReason: null,
    lesson: { title: "discard me" },
  }));
  const observed = await waitForPrepare(page, testInfo, "setup");
  assert.equal(observed.status, "ready");
  assert.deepEqual(attachments, [{
    authority: "learning-svc",
    httpStatus: 200,
    code: null,
    state: "ready",
    reason: null,
    retryable: null,
    failedGates: [],
    contentSource: "generated",
    generationMode: "llm_test_bridge",
    serveState: "fresh",
    fallbackReason: null,
    correlationId: "fixture-request",
    hasSessionId: true,
  }]);
  assert.doesNotMatch(JSON.stringify(attachments), /secret-session-id|discard me/);
});

for (const fastMirror of [false, true]) {
  test(`records both responses when an untyped 503 allows the ${fastMirror ? "fast " : ""}mirror`, async () => {
    const { page, testInfo, steps, attachments } = fakePrepare(
      prepareResponse(BFF_PATH, 503, null),
      prepareResponse(MIRROR_PATH, 200, ready),
      fastMirror,
    );
    const observed = await waitForPrepare(page, testInfo, "setup");
    assert.equal(observed.status, "ready");
    assert.equal(observed.sessionId, "fixture-session");
    assert.deepEqual(steps, [
      "primary wait",
      "lesson-shell-prepare-setup",
      ...(fastMirror ? [] : ["mirror wait"]),
      "lesson-shell-prepare-setup-mirror",
    ]);
    assert.doesNotMatch(JSON.stringify(attachments), /fixture-session/);
  });
}
