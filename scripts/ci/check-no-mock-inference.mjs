#!/usr/bin/env node
/**
 * No mock / fake / placeholder inference in PRODUCTION code paths (ADR 0024).
 *
 * The dual-model plane must never serve a learner a canned answer, a random
 * or hard-coded confidence, or a stand-in for a model. This gate scans the
 * production source trees (never tests, fixtures or evidence) for the
 * closed set of shapes such a stub takes, and fails on the first hit:
 *
 *   MOCK-CLASS          a class named Mock/Fake/Stub<…LLM|Model|Runtime|Gateway|Plane|Inference>
 *   MOCK-FUNCTION       def fake_/mock_/stub_ + generate|completion|inference|invoke
 *   CANNED-ANSWER       a literal completion handed back as if a model produced it
 *                       ("text": "mock …", "content": "placeholder …", lorem ipsum)
 *   FAKE-CONFIDENCE     confidence assigned from random() anywhere; a bare
 *                       confidence literal inside the inference plane itself
 *                       (ai-svc routing, the runtime layer, the gateway) —
 *                       there, confidence is DERIVED from validation or absent
 *   TODO-ONLY-INFERENCE a NotImplementedError / TODO where an inference call belongs
 *
 * Every rule ships with a planted positive (self-test) so the scanner is
 * proven to detect what it claims before the real tree is judged.
 *
 * Usage:  node scripts/ci/check-no-mock-inference.mjs [--self-test] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./listed-files.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = new Set(process.argv.slice(2));

/** Production trees that may reach a learner or a model. */
export const PRODUCTION_ROOTS = [
  "services/ai-svc/src",
  "services/model-serving-svc/src",
  "services/brain-svc/src",
  "services/curriculum-svc/src",
  "services/mastery-svc/src",
  "ml/runtime",
  "ml/src/aivo_ml/runtime.py",
  "infra/runpod/serving",
  "infra/runpod/balancer",
];
const SKIP_DIRS = new Set(["tests", "__tests__", "test", "fixtures", "__pycache__", "node_modules", "dist"]);
const EXTENSIONS = new Set([".py", ".ts", ".js", ".mjs"]);

/** The inference plane proper: a confidence literal is never acceptable here. */
export const INFERENCE_PLANE_PREFIXES = [
  "services/ai-svc/src/ai_svc/routing/",
  "services/ai-svc/src/ai_svc/services/llm_gateway.py",
  "services/ai-svc/src/ai_svc/services/self_hosted_route.py",
  "services/model-serving-svc/src/",
  "ml/runtime/",
  "ml/src/aivo_ml/runtime.py",
  "infra/runpod/serving/",
];

export const RULES = Object.freeze([
  {
    rule: "MOCK-CLASS",
    re: /^\s*(?:export\s+)?class\s+(?:Mock|Fake|Stub|Dummy)\w*(?:LLM|Llm|Model|Runtime|Gateway|Plane|Inference|Completion)\b/m,
  },
  {
    rule: "MOCK-FUNCTION",
    re: /^\s*(?:async\s+)?(?:def|function)\s+(?:fake|mock|stub|dummy)_?(?:generate|completion|inference|invoke|tutor|answer)\w*\s*\(/mi,
  },
  {
    rule: "CANNED-ANSWER",
    re: /(?:["']text["']|["']content["']|["']reply["']|["']response["'])\s*:\s*["'](?:mock|fake|placeholder|dummy|lorem ipsum|sample answer)\b/i,
  },
  {
    rule: "FAKE-CONFIDENCE",
    re: /\b(?:confidence|confidence_score|model_confidence|certainty)\s*[:=]\s*(?:random\.(?:random|uniform)\(|Math\.random\()/,
  },
  {
    rule: "FAKE-CONFIDENCE",
    re: /\b(?:confidence|confidence_score|model_confidence|certainty)\s*[:=]\s*(?:0\.\d+|1\.0)\b(?!\s*[*+\-\/])/,
    scope: INFERENCE_PLANE_PREFIXES,
  },
  {
    rule: "TODO-ONLY-INFERENCE",
    re: /raise\s+NotImplementedError\([^)]*(?:inference|model call|llm|completion)[^)]*\)|(?:TODO|FIXME)[^\n]*(?:call the model|real inference|replace with (?:the )?model)/i,
  },
]);

/** Lines a rule must never fire on (prose about the rule itself). */
const COMMENT_ONLY = /^\s*(?:#|\/\/|\*|\/\*|"""|''')/;

export function scanText(rel, text) {
  const findings = [];
  const lines = text.split("\n");
  for (const { rule, re, scope } of RULES) {
    if (scope && !scope.some((prefix) => rel.startsWith(prefix))) continue;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (COMMENT_ONLY.test(line)) continue;
      if (re.test(line)) {
        findings.push({ severity: "P0", file: rel, line: i + 1, rule, message: line.trim().slice(0, 120) });
      }
    }
  }
  return findings;
}

function walk(target, out) {
  const full = path.join(ROOT, target);
  if (!fs.existsSync(full)) return;
  const stat = statListed(full);
  if (!stat) return; // listed, then removed
  if (stat.isFile()) {
    if (EXTENSIONS.has(path.extname(full))) out.push(full);
    return;
  }
  for (const entry of readListedDir(full, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(target, entry.name), out);
    } else if (EXTENSIONS.has(path.extname(entry.name)) && !/\.test\.|_test\.|test_/.test(entry.name)) {
      out.push(path.join(full, entry.name));
    }
  }
}

export function scanTree(roots = PRODUCTION_ROOTS) {
  const files = [];
  for (const root of roots) walk(root, files);
  const findings = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    const text = readListedFile(file);
    if (text === null) continue; // listed, then removed: nothing to scan
    findings.push(...scanText(rel, text));
  }
  return { files: files.length, findings };
}

export function selfTest() {
  const planted = [
    ["MOCK-CLASS", "class MockLLMGateway:\n    pass\n"],
    ["MOCK-FUNCTION", "async def fake_completion(prompt):\n    return 'x'\n"],
    ["CANNED-ANSWER", 'return {"text": "mock answer for the learner"}\n'],
    ["FAKE-CONFIDENCE", "confidence = random.random()\n"],
    ["FAKE-CONFIDENCE", "result.confidence_score = 0.93\n"],
    ["TODO-ONLY-INFERENCE", 'raise NotImplementedError("real inference not wired")\n'],
    ["TODO-ONLY-INFERENCE", "x = 1  # TODO: call the model here\n"],
  ];
  const problems = [];
  for (const [rule, text] of planted) {
    // planted inside the inference plane, where every rule is in scope
    const hits = scanText("ml/runtime/planted.py", text).map((f) => f.rule);
    if (!hits.includes(rule)) problems.push(`${rule}: planted sample not detected`);
  }
  // a confidence literal OUTSIDE the inference plane is a rule-based score
  // (deterministic recommenders, pattern detectors) — out of this gate's scope
  if (scanText("services/brain-svc/src/x.py", "confidence = 0.9\n").length) {
    problems.push("FAKE-CONFIDENCE literal rule fired outside the inference plane");
  }
  const clean = [
    "confidence = validation_score(report)  # derived, not asserted\n",
    "# a comment mentioning class MockLLM is not code\n",
    "score = 0.5 * weight + bias\n",
    'logger.info("text: %s", "mock")\n',
    "class MockeryOfJustice:\n    pass\n",
  ];
  for (const text of clean) {
    const hits = scanText("ml/runtime/clean.py", text);
    if (hits.length) problems.push(`false positive on ${JSON.stringify(text.trim())}: ${hits.map((h) => h.rule).join(",")}`);
  }
  return problems;
}

function main() {
  const problems = selfTest();
  if (args.has("--self-test")) {
    for (const p of problems) console.error(`[self-test] FAIL ${p}`);
    console.log(problems.length ? `self-test FAIL: ${problems.length}` : "self-test PASS");
    process.exit(problems.length ? 1 : 0);
  }
  const { files, findings } = scanTree();
  if (problems.length) {
    findings.push(...problems.map((p) => ({ severity: "P0", file: "scripts/ci/check-no-mock-inference.mjs", line: 0, rule: "SELF-TEST", message: p })));
  }
  if (args.has("--json")) {
    process.stdout.write(JSON.stringify({ files, findings }, null, 2) + "\n");
  } else {
    console.log(`check-no-mock-inference — ${files} production files scanned`);
    for (const f of findings) console.log(`[${f.severity}] ${f.file}:${f.line} (${f.rule}) ${f.message}`);
    console.log(`${findings.length ? "FAIL" : "PASS"}: total=${findings.length}`);
  }
  process.exit(findings.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
