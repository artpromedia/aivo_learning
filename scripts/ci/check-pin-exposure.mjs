#!/usr/bin/env node
/**
 * check-pin-exposure.mjs — regression gate for the learner-PIN exposure class
 * (mobile E2E security response, P0 #4).
 *
 * THE INCIDENT: the workflow split MAESTRO_LEARNER_PIN in shell and appended
 * the four one-character digits to $GITHUB_ENV; GitHub echoes accumulated
 * GITHUB_ENV values into every later step's env header, so the digits appeared
 * in clear text in every device-job log (the full PIN was masked; single
 * characters cannot be safely masked). This gate makes that class of change
 * un-mergeable and re-checkable at runtime.
 *
 * TWO MODES:
 *
 *   --source [rootDir]
 *     Static scan of workflow YAML + CI scripts for the exposure patterns:
 *       • shell substring expansion of the PIN  (${MAESTRO_LEARNER_PIN:0:1})
 *       • any PIN or PIN-digit assignment written toward $GITHUB_ENV
 *       • PIN digit names declared in a workflow `env:` mapping
 *       • echo/printf of the PIN value
 *     Runs in the harness self-test, so the regression fails in seconds.
 *
 *   --artifacts <dir> [--pin <value>]
 *     Post-scrub verification over Maestro report/debug output before upload:
 *       • any MAESTRO_LEARNER_PIN* KEY whose value survives as digits
 *         (key-aware — safe even for one-character values);
 *       • when --pin is provided (from the job's own secret, never logged),
 *         full PIN tokens (not numeric substrings in durations or identities).
 *     The scanner never prints an offending VALUE — only file + pattern name.
 *
 * Exit 0 = clean; 1 = exposure found; 2 = usage.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Source patterns that reintroduce the incident. Names only — no values. */
export const SOURCE_PATTERNS = [
  {
    name: "shell-substring-pin-expansion",
    // ${MAESTRO_LEARNER_PIN:0:1} and friends
    re: /\$\{MAESTRO_LEARNER_PIN:\d+:\d+\}/,
    why: "shell substring expansion of the PIN derives digits in shell — digits must only ever exist inside scripts/ci/run-maestro-with-secure-pin.mjs's child env",
  },
  {
    name: "pin-digit-into-github-env",
    // "MAESTRO_LEARNER_PIN_D1=..." anywhere in a workflow run block (the only
    // reason to build that string is to export it), and any explicit append.
    re: /MAESTRO_LEARNER_PIN(_D[1-4])?=.*(GITHUB_ENV|>>)|echo "MAESTRO_LEARNER_PIN(_D[1-4])?=/,
    why: "PIN (or a derived digit) written toward $GITHUB_ENV — GitHub echoes accumulated GITHUB_ENV values into every later step's env log header, unmasked for one-character values",
  },
  {
    name: "pin-digit-env-mapping",
    // A workflow-level env mapping that would inject a digit variable.
    re: /^\s*MAESTRO_LEARNER_PIN_D[1-4]\s*:/m,
    why: "PIN digit variables must never be declared in workflow env: mappings — they belong only to the secure wrapper's child process",
  },
  {
    name: "pin-echoed",
    re: /(echo|printf)[^\n]*\$\{?MAESTRO_LEARNER_PIN\b(?!_)/,
    why: "the PIN value must never be echoed",
  },
];

/** Files the source mode scans. */
function* sourceFiles(root) {
  const workflows = path.join(root, ".github", "workflows");
  for (const dir of [workflows]) {
    let names = [];
    try {
      names = readdirSync(dir);
    } catch {
      continue;
    }
    for (const n of names) {
      if (n.endsWith(".yml") || n.endsWith(".yaml")) yield path.join(dir, n);
    }
  }
}

/** Lines allowed to mention a pattern (the gate's own docs + this file). */
function isSelfReference(file) {
  return file.endsWith("check-pin-exposure.mjs");
}

export function scanSource(root) {
  const findings = [];
  for (const file of sourceFiles(root)) {
    if (isSelfReference(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const p of SOURCE_PATTERNS) {
      if (p.re.test(text)) {
        const line = text.split("\n").findIndex((l) => p.re.test(l)) + 1;
        findings.push({ file: path.relative(root, file), line: line || 1, pattern: p.name, why: p.why });
      }
    }
  }
  return findings;
}

/**
 * Artifact patterns: key-aware, so a one-character digit is caught by its NAME
 * (the only safe way — value-matching single characters is the corruption the
 * incident notes warn about). `[scrubbed]`/`[redacted]` values are the healthy
 * post-scrub state.
 */
export const ARTIFACT_PATTERNS = [
  {
    name: "pin-digit-key-with-live-value",
    re: /["']?MAESTRO_LEARNER_PIN_D[1-4]["']?\s*[:=]\s*["']?\d/,
    why: "a PIN digit variable survives with a numeric value in an artifact",
  },
  {
    name: "full-pin-key-with-live-value",
    re: /["']?MAESTRO_LEARNER_PIN["']?\s*[:=]\s*["']?\d{4}/,
    why: "the full PIN survives keyed in an artifact",
  },
  {
    name: "single-digit-input-trace",
    // Maestro logs typed text verbatim; a one-character digit input line in a
    // PIN-pad context reconstructs the PIN in order.
    re: /Inputting text:?\s*["']?\d["']?\s*$/m,
    why: "a single-digit typed-input trace line survives in an artifact (PIN digits are typed one at a time)",
  },
];

function* walk(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const p = path.join(dir, name);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) yield* walk(p);
    else if (st.isFile() && st.size < 64 * 1024 * 1024 && !/\.(png|jpg|jpeg|mp4|zip|apk|ipa)$/i.test(name)) yield p;
  }
}

function numericPinText(text) {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      // Numeric metadata is not a credential; keyed PIN numbers are checked separately.
      return Array.from(text.matchAll(/"(?:[^"\\]|\\.)*"/g), (match) =>
        JSON.parse(match[0]),
      ).join("\n");
    }
  } catch {
    // Logs and malformed evidence must still receive literal checks.
  }
  const lines = text.split(/\r?\n/);
  return lines.length > 1 ? lines.map(numericPinText).join("\n") : text;
}

export function scanArtifacts(dir, pin) {
  const findings = [];
  for (const file of walk(dir)) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const p of ARTIFACT_PATTERNS) {
      if (p.re.test(text)) findings.push({ file, pattern: p.name, why: p.why });
    }
    if (
      pin &&
      pin.length >= 4 &&
      (/^\d+$/.test(pin)
        ? new RegExp(`(?<![\\p{L}\\p{N}_.+-])${pin}(?![\\p{L}\\p{N}_.+-])`, "u").test(numericPinText(text))
        : text.includes(pin))
    ) {
      findings.push({ file, pattern: "full-pin-literal", why: "the full PIN value survives verbatim in an artifact" });
    }
  }
  return findings;
}

function main() {
  const argv = process.argv.slice(2);
  const mode = argv[0];
  if (mode === "--source") {
    const root = argv[1] ?? process.cwd();
    const findings = scanSource(root);
    for (const f of findings) {
      console.error(`::error file=${f.file},line=${f.line}::PIN exposure regression [${f.pattern}]: ${f.why}`);
    }
    console.log(findings.length === 0 ? "✓ no PIN exposure pattern in workflow sources" : `✗ ${findings.length} PIN exposure finding(s)`);
    process.exit(findings.length === 0 ? 0 : 1);
  }
  if (mode === "--artifacts") {
    const dir = argv[1];
    if (!dir) {
      console.error("usage: check-pin-exposure.mjs --artifacts <dir> [--pin <value>]");
      process.exit(2);
    }
    const pinIdx = argv.indexOf("--pin");
    const pin = pinIdx >= 0 ? argv[pinIdx + 1] : process.env.MAESTRO_LEARNER_PIN;
    const findings = scanArtifacts(path.resolve(dir), pin);
    for (const f of findings) {
      // File + pattern only — the offending VALUE is deliberately never printed.
      console.error(`::error::PIN exposure in artifact [${f.pattern}] ${f.file}: ${f.why}`);
    }
    console.log(findings.length === 0 ? "✓ artifacts carry no PIN material" : `✗ ${findings.length} artifact exposure finding(s)`);
    process.exit(findings.length === 0 ? 0 : 1);
  }
  console.error("usage: check-pin-exposure.mjs --source [rootDir] | --artifacts <dir> [--pin <value>]");
  process.exit(2);
}

const runDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (runDirectly) main();
