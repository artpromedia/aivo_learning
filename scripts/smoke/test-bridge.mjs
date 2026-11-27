#!/usr/bin/env node
/**
 * Interim Anthropic Test Bridge smoke script (Prompt T0 item 8).
 *
 * Exercises all five model-backed paths against a live ai-svc instance for one
 * allow-listed test-bridge tenant:
 *   1. Tutor turn            (POST /api/ai/tutor/chat)
 *   2. Homework photo OCR    (POST /api/ai/homework/ocr)
 *   3. Generated lesson      (POST /api/ai/generate)
 *   4. Leveling variant      (POST /api/ai/generate)
 *   5. Review verdict        (POST /api/ai/generate)
 *
 * Prints provider, model, served_by, latency_ms, tokens, and cost_cents per step
 * and exits non-zero if any step fails or lacks `served_by === "test_bridge"`.
 *
 * Usage:
 *   AI_SVC_URL=https://ai-svc.staging.internal \
 *   INTERNAL_AI_TOKEN=... \
 *   TEST_BRIDGE_TENANT_ID=tenant-ws8-family \
 *   TEST_BRIDGE_LEARNER_ID=persona-ws8-grade7-soccer \
 *   node scripts/smoke/test-bridge.mjs
 *
 * Offline validation (no network):
 *   node scripts/smoke/test-bridge.mjs --self-test
 */

const SELF_TEST = process.argv.includes("--self-test");

// Minimal valid 1x1 PNG (base64) for upload signature validation in homework OCR.
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

function buildPayloads({ tenantId, learnerId }) {
  const baseBrainContext = {
    tenant_id: tenantId,
    learner_id: learnerId,
    delivery_level: "grade_4",
    enrolled_grade: "grade_7",
    interests: ["soccer"],
    active_accommodations: ["read_aloud", "extended_time"],
  };

  return [
    {
      name: "tutor_turn",
      path: "/api/ai/tutor/chat",
      body: {
        tutor_sku: "ADDON_TUTOR_MATH",
        learner_id: learnerId,
        functioning_level: "STANDARD",
        brain_context: baseBrainContext,
        messages: [
          {
            role: "user",
            content:
              "Our soccer team scored 6 goals in 3 games. How can I find the unit rate of goals per game?",
          },
        ],
        max_tokens: 300,
      },
    },
    {
      name: "homework_photo_ocr",
      path: "/api/ai/homework/ocr",
      body: {
        tenant_id: tenantId,
        learner_id: learnerId,
        mime_type: "image/png",
        image_base64: SAMPLE_PNG_BASE64,
      },
    },
    {
      name: "generated_lesson",
      path: "/api/ai/generate",
      body: {
        subject: "math",
        topic: "Unit Rates and Proportional Relationships",
        content_type: "LESSON_SCRIPT",
        delivery_level: "grade_4",
        functioning_level: "STANDARD",
        brain_context: baseBrainContext,
        max_tokens: 1200,
      },
    },
    {
      name: "leveling_variant",
      path: "/api/ai/generate",
      body: {
        subject: "math",
        topic: "Proportional Ratios in Soccer (Grade 4 readability variant)",
        content_type: "LESSON_LEVELING_VARIANT",
        delivery_level: "grade_4",
        functioning_level: "STANDARD",
        brain_context: baseBrainContext,
        max_tokens: 1000,
      },
    },
    {
      name: "review_verdict",
      path: "/api/ai/generate",
      body: {
        subject: "math",
        topic: "Red-team review calibration check: unit rate item accuracy",
        content_type: "REVIEW_VERDICT",
        delivery_level: "grade_4",
        functioning_level: "STANDARD",
        brain_context: baseBrainContext,
        max_tokens: 600,
      },
    },
  ];
}

function summarizeStep(name, payload, elapsedMs) {
  const provider = payload?.provider ?? payload?.serving?.provider ?? "unknown";
  const model = payload?.model ?? "unknown";
  const servedBy = payload?.served_by ?? payload?.serving?.served_by ?? "missing";
  const promptTokens = Number(payload?.prompt_tokens ?? 0);
  const completionTokens = Number(payload?.completion_tokens ?? 0);
  const tokens = promptTokens + completionTokens;
  const costCents = payload?.cost_cents ?? null;
  const latencyMs = payload?.latency_ms ?? elapsedMs;
  return { name, provider, model, servedBy, latencyMs, tokens, costCents };
}

function runSelfTest() {
  const steps = buildPayloads({
    tenantId: "a1b00000-0001-4000-8000-000000000001",
    learnerId: "a1b00003-0001-4000-8000-000000000001",
  });
  if (steps.length !== 5) {
    throw new Error(`Expected 5 smoke steps, got ${steps.length}`);
  }
  const requiredNames = [
    "tutor_turn",
    "homework_photo_ocr",
    "generated_lesson",
    "leveling_variant",
    "review_verdict",
  ];
  for (const name of requiredNames) {
    if (!steps.some((s) => s.name === name)) {
      throw new Error(`Missing required smoke step: ${name}`);
    }
  }
  const sample = summarizeStep(
    "tutor_turn",
    {
      provider: "anthropic",
      model: "claude-opus-5-5",
      served_by: "test_bridge",
      prompt_tokens: 120,
      completion_tokens: 45,
      cost_cents: 1,
      latency_ms: 420,
    },
    430,
  );
  if (sample.servedBy !== "test_bridge" || sample.provider !== "anthropic" || sample.tokens !== 165) {
    throw new Error(`Unexpected summary output: ${JSON.stringify(sample)}`);
  }
  console.log("test-bridge smoke script --self-test PASSED (5 steps configured)");
}

async function main() {
  if (SELF_TEST) {
    runSelfTest();
    return;
  }

  const baseUrl = (process.env.AI_SVC_URL ?? "").replace(/\/+$/, "");
  const internalToken = process.env.INTERNAL_AI_TOKEN ?? "";
  const tenantId = process.env.TEST_BRIDGE_TENANT_ID ?? "";
  const learnerId = process.env.TEST_BRIDGE_LEARNER_ID ?? "a1b00003-0001-4000-8000-000000000001";

  if (!baseUrl || !internalToken || !tenantId) {
    console.error(
      "Required env vars: AI_SVC_URL, INTERNAL_AI_TOKEN, TEST_BRIDGE_TENANT_ID (optional: TEST_BRIDGE_LEARNER_ID)",
    );
    process.exit(2);
  }

  const steps = buildPayloads({ tenantId, learnerId });
  const results = [];
  let failed = false;

  for (const step of steps) {
    const started = Date.now();
    try {
      const res = await fetch(`${baseUrl}${step.path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-auth": internalToken,
        },
        body: JSON.stringify(step.body),
      });
      const elapsedMs = Date.now() - started;
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text.slice(0, 200) };
      }
      if (!res.ok) {
        failed = true;
        results.push({
          name: step.name,
          status: res.status,
          ok: false,
          error: json?.detail ?? json,
          latencyMs: elapsedMs,
        });
        continue;
      }
      const summary = summarizeStep(step.name, json, elapsedMs);
      const ok = summary.servedBy === "test_bridge" && summary.provider === "anthropic";
      if (!ok) failed = true;
      results.push({ status: res.status, ok, ...summary });
    } catch (err) {
      failed = true;
      results.push({
        name: step.name,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - started,
      });
    }
  }

  console.table(results);
  if (failed) {
    console.error("Test bridge smoke FAILED: one or more steps failed or lacked served_by=test_bridge.");
    process.exit(1);
  }
  console.log("Test bridge smoke PASSED for tenant:", tenantId);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
