import assert from "node:assert/strict";
import { test } from "node:test";
import { ocrExtractText } from "../src/lib/ocr-client.js";

test("IEP photos leave assessment only on an authenticated, non-redirecting OCR request", async (t) => {
  const keys = ["OCR_SVC_URL", "AI_SVC_URL", "INTERNAL_SERVICE_TOKEN", "INTERNAL_AI_TOKEN",
    "AIVO_TEST_BRIDGE_ENABLED", "AIVO_TEST_BRIDGE_TENANTS", "AIVO_TEST_BRIDGE_KILL_SWITCH", "AIVO_TEST_BRIDGE_CUTOVER_TENANTS"];
  const original = keys.map((key) => process.env[key]);
  t.after(() => keys.forEach((key, i) => {
    if (original[i] === undefined) delete process.env[key];
    else process.env[key] = original[i];
  }));
  keys.forEach((key) => { delete process.env[key]; });
  const photo = Buffer.from("synthetic scan");
  const subject = { tenantId: "test-district", learnerId: "test-learner" };
  const requests: RequestInit[] = [];
  const capture: typeof fetch = async (_url, init) => {
    requests.push(init!);
    return Response.json({ text: "Synthetic text" });
  };
  process.env.OCR_SVC_URL = "https://ocr.example.test/extract";
  assert.deepEqual(await ocrExtractText(photo, "image/png", capture, subject), { ok: false, reason: "unavailable" });
  assert.equal(requests.length, 0);
  process.env.INTERNAL_SERVICE_TOKEN = "fixture-credential";
  assert.ok((await ocrExtractText(photo, "image/png", capture, subject)).ok);
  assert.equal(requests[0].redirect, "error");
  assert.equal(new Headers(requests[0].headers).get("authorization"), "Bearer fixture-credential");

  delete process.env.OCR_SVC_URL;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
  process.env.AIVO_TEST_BRIDGE_TENANTS = subject.tenantId;
  process.env.AI_SVC_URL = "http://ai-svc.staging.svc";
  assert.deepEqual(await ocrExtractText(photo, "image/png", capture, subject), { ok: false, reason: "unavailable" });
  assert.equal(requests.length, 1);
  process.env.INTERNAL_AI_TOKEN = "synthetic-bridge-token";
  assert.ok((await ocrExtractText(photo, "image/png", capture, subject)).ok);
  assert.equal(requests[1].redirect, "error");
  assert.equal(new Headers(requests[1].headers).get("x-internal-auth"), "synthetic-bridge-token");
});
