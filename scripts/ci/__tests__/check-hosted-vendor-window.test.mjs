// DV-1 (E2E-01): the production hosted-vendor window fails CI 3 days before it
// closes, and the scheduled reminder fires 5 days before, while hosted settings
// remain. Rolling back (deleting the time-boxed keys) or extending (at most 14
// days) clears it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  MAX_WINDOW_DAYS,
  UNTIL_KEY,
  activeAiSvcHostedWindowEnv,
  checkHostedVendorWindow,
  loadProductionLayers,
} from "../check-hosted-vendor-window.mjs";

const rules = (r) => r.findings.map((f) => f.rule);

function aiSvc(until, extra = []) {
  return {
    file: "infra/helm/aivo-service/values-production-ai-svc.yaml",
    text: [
      "env:",
      '  AIVO_ANTHROPIC_FALLBACK_ENABLED: "true"',
      '  AIVO_TEST_BRIDGE_ENABLED: "true"',
      ...(until === null ? [] : [`  ${UNTIL_KEY}: "${until}"`]),
      '  SPEECH_BUDDY_TTS_PROVIDER: "openai"',
      '  SPEECH_BUDDY_STT_PROVIDER: "whisper"',
      ...extra,
      "",
    ].join("\n"),
  };
}
const learningSvc = (mode = "llm_test_bridge") => ({
  file: "values-production-learning-svc.yaml",
  text: ["env:", `  AIVO_LESSON_SCRIPT_MODE: "${mode}"`, ""].join("\n"),
});
const rolledBack = {
  file: "values-production-ai-svc.yaml",
  text: ["env:", '  AIVO_ANTHROPIC_FALLBACK_ENABLED: "true"', ""].join("\n"),
};

test("open window more than 3 days ahead passes", () => {
  const r = checkHostedVendorWindow([aiSvc("2026-12-05"), learningSvc()], { today: "2026-11-29" });
  assert.equal(r.ok, true, JSON.stringify(r.findings));
  assert.equal(r.daysLeft, 6);
  assert.deepEqual(
    r.timeBoxed.map((s) => s.key).sort(),
    ["AIVO_LESSON_SCRIPT_MODE", "AIVO_TEST_BRIDGE_ENABLED", "SPEECH_BUDDY_STT_PROVIDER", "SPEECH_BUDDY_TTS_PROVIDER"],
  );
  assert.deepEqual(r.reported.map((s) => s.key), ["AIVO_ANTHROPIC_FALLBACK_ENABLED"]);
});

test("within 3 days of the last day fails as closing", () => {
  for (const today of ["2026-12-02", "2026-12-04", "2026-12-05"]) {
    const r = checkHostedVendorWindow([aiSvc("2026-12-05"), learningSvc()], { today });
    assert.deepEqual(rules(r), ["HOSTED-WINDOW-CLOSING"], today);
  }
});

test("after the last day fails as expired", () => {
  const r = checkHostedVendorWindow([aiSvc("2026-12-05"), learningSvc()], { today: "2026-12-06" });
  assert.deepEqual(rules(r), ["HOSTED-WINDOW-EXPIRED"]);
});

test("the scheduled reminder threshold (5 days) fires on 2026-11-30", () => {
  assert.equal(checkHostedVendorWindow([aiSvc("2026-12-05")], { today: "2026-11-29", warnDays: 5 }).ok, true);
  assert.deepEqual(
    rules(checkHostedVendorWindow([aiSvc("2026-12-05")], { today: "2026-11-30", warnDays: 5 })),
    ["HOSTED-WINDOW-CLOSING"],
  );
});

test("a window too far ahead fails (ai-svc would refuse to boot)", () => {
  assert.equal(checkHostedVendorWindow([aiSvc("2026-12-13")], { today: "2026-11-29" }).ok, true);
  assert.deepEqual(rules(checkHostedVendorWindow([aiSvc("2026-12-14")], { today: "2026-11-29" })), ["HOSTED-WINDOW-TOO-FAR"]);
  assert.equal(MAX_WINDOW_DAYS, 14);
});

test("malformed, split and missing windows fail", () => {
  assert.deepEqual(rules(checkHostedVendorWindow([aiSvc("2026-12-32")], { today: "2026-11-29" })), ["HOSTED-WINDOW-MALFORMED"]);
  const other = { file: "values-production.yaml", text: `env:\n  ${UNTIL_KEY}: "2026-12-06"\n` };
  assert.ok(rules(checkHostedVendorWindow([aiSvc("2026-12-05"), other], { today: "2026-11-29" })).includes("HOSTED-WINDOW-SPLIT"));
  assert.deepEqual(rules(checkHostedVendorWindow([aiSvc(null), learningSvc()], { today: "2026-11-29" })), ["HOSTED-WINDOW-UNSET"]);
});

test("the ai-svc build env includes the last served day and the maximum allowed window", () => {
  for (const [today, until] of [
    ["2026-12-05", "2026-12-05"],
    ["2026-11-29", "2026-12-13"],
  ]) {
    assert.equal(
      activeAiSvcHostedWindowEnv([aiSvc(until), learningSvc()], { today }),
      `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL=${until}`,
    );
  }
});

test("the ai-svc build env omits invalid windows and dates owned by another file", () => {
  const other = { file: "infra/helm/aivo-service/values-production.yaml", text: `env:\n  ${UNTIL_KEY}: "2026-12-06"\n` };
  const misplaced = { ...aiSvc("2026-12-05"), file: "values-production-ai-svc.yaml" };
  for (const [label, layers] of [
    ["missing", [aiSvc(null)]],
    ["expired", [aiSvc("2026-11-28")]],
    ["malformed", [aiSvc("2026-11-31")]],
    ["too far", [aiSvc("2026-12-14")]],
    ["split", [aiSvc("2026-12-05"), other]],
    ["date only in another layer", [aiSvc(null), other]],
    ["ai-svc values outside the canonical path", [misplaced]],
  ]) {
    assert.equal(activeAiSvcHostedWindowEnv(layers, { today: "2026-11-29" }), "", label);
  }
});

test("rolled back production (no time-boxed keys) passes on any day", () => {
  for (const today of ["2026-12-04", "2026-12-06", "2027-03-01"]) {
    const r = checkHostedVendorWindow([rolledBack, learningSvc("authored_only")], { today });
    assert.equal(r.ok, true, today);
    assert.equal(r.until, null);
    assert.deepEqual(r.timeBoxed, []);
  }
});

test("an expired date left behind with no hosted settings does not fail", () => {
  const leftover = { file: "values-production-ai-svc.yaml", text: `env:\n  ${UNTIL_KEY}: "2026-12-05"\n` };
  assert.equal(checkHostedVendorWindow([leftover], { today: "2026-12-10" }).ok, true);
});

test("reads the real production values files", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const layers = loadProductionLayers(root);
  assert.ok(layers.some((l) => l.file.endsWith("values-production-ai-svc.yaml")));
  assert.ok(layers.every((l) => /values-production.*\.ya?ml$/.test(l.file)));
  const r = checkHostedVendorWindow(layers, { today: "2000-01-01" });
  assert.ok(r.findings.every((f) => f.rule !== "HOSTED-WINDOW-SPLIT"));
});

test("rejects a malformed --now", () => {
  assert.throws(() => checkHostedVendorWindow([], { today: "12/05/2026" }), /YYYY-MM-DD/);
});
