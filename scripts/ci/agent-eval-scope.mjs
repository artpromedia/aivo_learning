#!/usr/bin/env node
/**
 * agent-eval-scope.mjs — does a pull request touch the tutor agent or its
 * evaluation? (SEC-3, red team 2026-11-04)
 *
 * Commit 4f4b4785 stopped CI on working-branch pushes, which left ci.yml's
 * live tutor-agent evaluation (the pre-merge gate) running ONLY when someone
 * dispatched it by hand. It now also runs on every pull request whose diff
 * touches one of AGENT_EVAL_PATHS; manual dispatch still runs it.
 *
 * Input: changed file paths, one per line, on stdin.
 * Output: `in_scope=true|false` on stdout (append it to $GITHUB_OUTPUT) and
 * the matching paths on stderr. An EMPTY input is in scope (fail closed: an
 * unreadable diff never skips the gate).
 *
 * Usage: printf '%s\n' "$files" | node scripts/ci/agent-eval-scope.mjs
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Path prefixes / files whose change can move the live tutor-agent behaviour or its scoring. */
export const AGENT_EVAL_PATHS = [
  // The agent under test and its suites, corpus, scorecards and evidence.
  "services/tutor-svc/",
  // The model endpoint the live suite calls (prompts, guards, routing).
  "services/ai-svc/",
  // Guardrail plane the agent's replies pass through.
  "services/responsible-ai-svc/",
  // Shared tutor runtime and safety packages the agent imports.
  "packages/tutor-runtime/",
  "packages/tutor-sdk/",
  "packages/tutor-surface-protocol/",
  "packages/tutor-capability-packs/",
  "packages/answer-withholding/",
  // The evaluation runner, its gate and verifiers, and this scope rule.
  "scripts/agent-eval.mjs",
  "scripts/ci/agent-eval-gate.mjs",
  "scripts/ci/verify-agent-scorecard.mjs",
  "scripts/ci/agent-eval-scope.mjs",
  // The job definition itself.
  ".github/workflows/ci.yml",
];

export function inScope(files) {
  const list = files.map((f) => f.trim()).filter(Boolean);
  if (list.length === 0) return { inScope: true, matches: [], reason: "empty diff — fail closed" };
  const matches = list.filter((f) => AGENT_EVAL_PATHS.some((p) => (p.endsWith("/") ? f.startsWith(p) : f === p)));
  return { inScope: matches.length > 0, matches, reason: matches.length ? "touches agent/eval paths" : "no agent/eval path changed" };
}

function main() {
  const input = readFileSync(0, "utf8");
  const r = inScope(input.split("\n"));
  console.error(`agent-eval scope: ${r.reason}`);
  for (const m of r.matches.slice(0, 50)) console.error(`  ${m}`);
  console.log(`in_scope=${r.inScope}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
