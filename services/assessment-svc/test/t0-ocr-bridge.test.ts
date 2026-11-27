import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { ocrExtractText } from "../src/lib/ocr-client.js";

const SAVED_ENV = { ...process.env };

afterEach(() => {
  for (const key of [
    "OCR_SVC_URL",
    "AI_SVC_URL",
    "INTERNAL_AI_TOKEN",
    "INTERNAL_SERVICE_TOKEN",
    "AIVO_TEST_BRIDGE_ENABLED",
    "AIVO_TEST_BRIDGE_TENANTS",
    "AIVO_TEST_BRIDGE_CUTOVER_TENANTS",
    "AIVO_TEST_BRIDGE_KILL_SWITCH",
  ]) {
    if (SAVED_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED_ENV[key];
  }
});

describe("Prompt T0 item 7: assessment-svc IEP image OCR test bridge", () => {
  it("routes image scans to ai-svc /api/ai/homework/ocr for allow-listed bridge tenants when OCR_SVC_URL is unset", async () => {
    delete process.env.OCR_SVC_URL;
    process.env.AI_SVC_URL = "http://ai-svc.aivo-staging.svc.cluster.local:8000";
    process.env.INTERNAL_AI_TOKEN = "test-internal-token";
    process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
    process.env.AIVO_TEST_BRIDGE_TENANTS = "tenant-ws8-family";

    let capturedUrl = "";
    let capturedBody: Record<string, unknown> = {};
    const fakeFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          raw_text: "IEP Accommodation: Read aloud and extended time.",
          provider: "anthropic",
          served_by: "test_bridge",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const res = await ocrExtractText(
      Buffer.from("fake-png-bytes"),
      "image/png",
      fakeFetch,
      { tenantId: "tenant-ws8-family", learnerId: "persona-ws8-grade7-soccer" },
    );

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.match(res.text, /Read aloud/);
      assert.equal(res.provider, "anthropic");
      assert.equal(res.servedBy, "test_bridge");
    }
    assert.equal(capturedUrl, "http://ai-svc.aivo-staging.svc.cluster.local:8000/api/ai/homework/ocr");
    assert.equal(capturedBody.tenant_id, "tenant-ws8-family");
    assert.equal(capturedBody.learner_id, "persona-ws8-grade7-soccer");
  });

  it("refuses bridge OCR for non-bridge or cutover tenants and stays not_configured", async () => {
    delete process.env.OCR_SVC_URL;
    process.env.AI_SVC_URL = "http://ai-svc.aivo-staging.svc.cluster.local:8000";
    process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
    process.env.AIVO_TEST_BRIDGE_TENANTS = "tenant-ws8-family,tenant-cutover";
    process.env.AIVO_TEST_BRIDGE_CUTOVER_TENANTS = "tenant-cutover";

    let called = false;
    const fakeFetch: typeof fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };

    const nonBridge = await ocrExtractText(
      Buffer.from("fake-png"),
      "image/png",
      fakeFetch,
      { tenantId: "tenant-other", learnerId: "learner-2" },
    );
    assert.deepEqual(nonBridge, { ok: false, reason: "not_configured" });

    const cutover = await ocrExtractText(
      Buffer.from("fake-png"),
      "image/png",
      fakeFetch,
      { tenantId: "tenant-cutover", learnerId: "learner-3" },
    );
    assert.deepEqual(cutover, { ok: false, reason: "not_configured" });
    assert.equal(called, false);
  });
});
