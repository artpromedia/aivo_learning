#!/usr/bin/env node
/**
 * check-focus-scope-decision.mjs — local completeness check for
 * docs/release/focus-scope-decision.json.
 *
 * Delegates every validation rule to focusScopeDecisionProblems() in
 * scripts/release/production-certificate-core.mjs.
 *
 * Exit codes:
 *   0  record is complete (prints "complete")
 *   1  record has validation problems or invalid JSON
 *   2  file does not exist (only product, legal, and accessibility owners create it)
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  FOCUS_SCOPE_DECISION_PATH,
  focusScopeDecisionProblems,
} from "./production-certificate-core.mjs";

// The default record path is relative to the repository root, not to the
// directory the command runs from. An explicit path argument is resolved
// against the current directory, as usual for a CLI argument.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function checkFocusScopeDecisionFile(filePath, { now = Date.now() } = {}) {
  const target = filePath || FOCUS_SCOPE_DECISION_PATH;
  const absolute = filePath ? resolve(filePath) : resolve(REPO_ROOT, FOCUS_SCOPE_DECISION_PATH);
  let raw;
  try {
    raw = readFileSync(absolute, "utf8");
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return {
        exitCode: 2,
        output: `${target} does not exist; it is written only from values the release owner supplies after product, legal, and accessibility approve Focus out of scope.`,
      };
    }
    return {
      exitCode: 1,
      output: `Failed to read ${target}: ${err?.message ?? String(err)}`,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      exitCode: 1,
      output: `Invalid JSON in ${target}: ${err?.message ?? String(err)}`,
    };
  }

  const problems = focusScopeDecisionProblems(parsed, { now });
  if (problems.length > 0) {
    return {
      exitCode: 1,
      output: problems.join("\n"),
    };
  }

  return {
    exitCode: 0,
    output: "complete",
  };
}

function main() {
  const target = process.argv[2] || FOCUS_SCOPE_DECISION_PATH;
  const result = checkFocusScopeDecisionFile(target);
  const stream = result.exitCode === 0 ? process.stdout : process.stderr;
  stream.write(`${result.output}\n`);
  process.exitCode = result.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
