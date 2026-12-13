import { test } from "node:test";
import assert from "node:assert/strict";
import { filterLines, parseLine, parseRequestIds, renderFacts, safeText } from "../diagnose-identity/lesson-request-filter.mjs";

const POD = "[pod/learning-svc-7d9f/learning-svc]";
const line = (iso, obj) => `${POD} ${iso} ${JSON.stringify(obj)}`;

test("parseLine reads the kubectl prefix, the stamp and the JSON body", () => {
  const p = parseLine(line("2026-12-13T04:10:00.000Z", { event: "x" }));
  assert.equal(p.pod, "learning-svc-7d9f");
  assert.equal(p.ts, Date.parse("2026-12-13T04:10:00.000Z"));
  assert.deepEqual(p.json, { event: "x" });
});

test("request ids are validated", () => {
  assert.deepEqual(parseRequestIds("lsp-03d2545861c2, lsp-2676ce4568f3").ids, ["lsp-03d2545861c2", "lsp-2676ce4568f3"]);
  assert.match(parseRequestIds("lsp-1;rm -rf").error, /not 6–64/);
});

test("only allowlisted keys print values; other keys are named, never shown", () => {
  const facts = renderFacts({
    event: "lesson_gen.schema_invalid",
    stage: "activity",
    problems: ["step:s5.activity.content: expected object"],
    learnerId: "6abbeb6f-988a-4633-8822-21090d7ec3ff",
    content: "Alpha cuts the sandwich into halves",
    prompt: "secret prompt text",
  }).join(" ");
  assert.match(facts, /stage=activity/);
  assert.match(facts, /problems=\[step:s5\.activity\.content: expected object\]/);
  assert.match(facts, /withheld_keys=\[learnerId, content, prompt\]/);
  assert.doesNotMatch(facts, /6abbeb6f|sandwich|secret prompt/);
});

test("printed text masks emails, UUIDs, bearer values and query strings", () => {
  assert.equal(safeText("a parent@example.org b"), "a pa***@example.org b");
  assert.equal(safeText("id 6abbeb6f-988a-4633-8822-21090d7ec3ff"), "id <uuid>");
  assert.equal(safeText("Bearer abc.def.ghi"), "Bearer <redacted>");
  assert.match(renderFacts({ path: "/api/x?learnerId=1&token=t" }).join(" "), /path=\/api\/x(\s|$)/);
});

test("a named request opens a window that brings in id-less generator and reserve lines", () => {
  const raw = [
    line("2026-12-13T03:50:00.000Z", { event: "lesson_gen.schema_invalid", stage: "activity" }), // before the window
    line("2026-12-13T04:09:00.000Z", { event: "lesson_reserve_empty", tutorSlug: "nova", freshReason: "schema_invalid" }),
    line("2026-12-13T04:09:30.000Z", { event: "lesson_gen.schema_invalid", stage: "activity", problems: ["step:s5.activity.content"] }),
    line("2026-12-13T04:09:40.000Z", { level: 30, msg: "GET /health" }), // in window, not lesson-shaped, not a warning
    line("2026-12-13T04:10:00.000Z", { event: "lesson_shell.prepare_trace", requestId: "lsp-2676ce4568f3", reserveHit: false }),
    line("2026-12-13T04:20:00.000Z", { level: 50, msg: "late error" }), // after the window
  ];
  const { error, lines } = filterLines(raw, { DIAG_REQUEST_IDS: "lsp-2676ce4568f3", DIAG_SERVICE: "learning-svc" });
  assert.equal(error, null);
  const text = lines.join("\n");
  assert.match(text, /request lsp-2676ce4568f3: 1 line\(s\) name it/);
  assert.match(text, /\* 2026-12-13T04:10:00\.000Z .*lesson_shell\.prepare_trace/);
  assert.match(text, /- 2026-12-13T04:09:00\.000Z .*lesson_reserve_empty/);
  assert.match(text, /problems=\[step:s5\.activity\.content\]/);
  assert.doesNotMatch(text, /03:50:00|GET \/health|late error/);
});

test("a fixed window works for a service that never saw the id", () => {
  const raw = [
    `[pod/ai-svc-1/ai-svc] 2026-12-13T04:10:05.000Z ${JSON.stringify({ level: "warning", service: "ai-svc", message: "test bridge request failed", code: "upstream_timeout" })}`,
    `[pod/ai-svc-1/ai-svc] 2026-12-13T04:30:00.000Z ${JSON.stringify({ level: "error", message: "outside" })}`,
  ];
  const { lines } = filterLines(raw, { DIAG_REQUEST_IDS: "lsp-03d2545861c2", DIAG_FROM: "2026-12-13T04:05:00Z", DIAG_TO: "2026-12-13T04:15:00Z" });
  const text = lines.join("\n");
  assert.match(text, /request lsp-03d2545861c2: 0 line\(s\) name it/);
  assert.match(text, /test bridge request failed/);
  assert.match(text, /code=upstream_timeout/);
  assert.doesNotMatch(text, /outside/);
});

test("no id and no fixed window is an input error, not an empty success", () => {
  assert.match(filterLines([], {}).error, /DIAG_REQUEST_IDS/);
  assert.match(filterLines([], { DIAG_REQUEST_IDS: "lsp-03d2545861c2", DIAG_FROM: "yesterday", DIAG_TO: "x" }).error, /ISO/);
});

test("ai-svc JSON-in-message events are unwrapped; receipt objects print, tenant refs do not", () => {
  const inner = {
    event: "routing_receipt",
    tenant_ref: "redacted:sha256:5df808db6fff3212:76b",
    route: "generate",
    validation: { outcome: "rejected", reason: "schema_invalid" },
    prompt_sha256: "abc",
  };
  const raw = [`[pod/ai-svc-1/ai-svc] 2026-12-13T04:10:05.000Z ${JSON.stringify({ level: "info", service: "ai-svc", message: JSON.stringify(inner) })}`];
  const text = filterLines(raw, { DIAG_REQUEST_IDS: "lsp-03d2545861c2", DIAG_FROM: "2026-12-13T04:05:00Z", DIAG_TO: "2026-12-13T04:15:00Z" }).lines.join("\n");
  assert.match(text, /\] routing_receipt/);
  assert.match(text, /validation=\{"outcome":"rejected","reason":"schema_invalid"\}/);
  assert.match(text, /withheld_keys=\[tenant_ref, prompt_sha256\]/);
  assert.doesNotMatch(text, /5df808db6fff3212/);
});
