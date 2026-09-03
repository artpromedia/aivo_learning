#!/usr/bin/env node
/**
 * check-tutor-agent-gates.mjs — tutor-agent program release gates (blocking).
 *
 * The 14-tutor agentic program has load-bearing invariants that live in
 * SEPARATE files with no compiler joining them. This gate fails (exit 1)
 * when any of them drift:
 *
 *   P1 profile-drift        — the three tutor registries (contracts
 *                             TUTOR_KEYS, tutor-svc TUTOR_REGISTRY,
 *                             lesson-shell TUTOR_SHELLS) disagree, or the
 *                             canon is no longer exactly 14 tutors.
 *   P1 tool-parity          — a tutor toolset lost its last domain tool, a
 *                             DOMAIN_TOOL_NAMES entry has no executor case
 *                             in executeDomainTool, or a domain module
 *                             imported by agent/tools.ts is gone from disk.
 *   P1 dataset-manifests    — ml/datasets/tutor-agent/ no longer holds
 *                             exactly the 15 expected manifests, or a
 *                             manifest is invalid JSON / mis-named.
 *   P1 client-bypass        — a client app file NOT in the pinned legacy
 *                             baseline talks to a model provider directly
 *                             (@anthropic-ai/sdk, api.openai.com,
 *                             LORA_SERVING_URL) or mentions per-student
 *                             LoRA (learner-specific weights are
 *                             prohibited). The baseline is printed as
 *                             tracked debt, never silently expanded.
 *   P1 no-online-training   — a file under services/ or apps/ imports
 *                             torch AND calls fit(/train(/update_weights(
 *                             outside the known, gated mastery-svc DKT
 *                             exception. Online training in the serving
 *                             path is prohibited.
 *
 * Every check FAILS CLOSED: a file this gate must parse that is missing or
 * unparseable is itself a P1 finding — the gate never passes by being
 * unable to look.
 *
 * No dependencies beyond node builtins, so it runs before any install step.
 *
 * Flags:
 *   --repo <dir>   repo root to audit (default: parent of this script's dir)
 *   --self-test    prove each check can fail: builds synthetic fixture
 *                  repos in a temp dir, asserts the pristine fixture
 *                  passes, then asserts each single sabotage is caught by
 *                  exactly the check that owns it. Exit 1 on any miss.
 *   --json         machine-readable report on stdout
 *   --quiet        suppress the banner / debt listing
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_NAME = "check-tutor-agent-gates";
const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ---------------------------------------------------------------------- */
/* Canon (program charter): 14 tutors, 15 dataset manifests.               */
/* ---------------------------------------------------------------------- */

const CANONICAL_TUTOR_COUNT = 14;

// 14 per-tutor manifests + the shared mixture. Exactly these — an extra
// file is as much drift as a missing one (a 15th tutor must arrive through
// the charter, not through a stray manifest).
const EXPECTED_MANIFESTS = [
  "atlas-agent.manifest.json",
  "cadence-agent.manifest.json",
  "chrono-agent.manifest.json",
  "compass-agent.manifest.json",
  "echo-agent.manifest.json",
  "forge-agent.manifest.json",
  "harmony-agent.manifest.json",
  "lingua-agent.manifest.json",
  "muse-agent.manifest.json",
  "nova-agent.manifest.json",
  "pixel-agent.manifest.json",
  "sage-agent.manifest.json",
  "shared-fourteen-tutor-mixture.manifest.json",
  "spark-agent.manifest.json",
  "vigor-agent.manifest.json",
];

/* ---------------------------------------------------------------------- */
/* Pinned legacy baselines (tracked debt — shrink, never grow).            */
/* ---------------------------------------------------------------------- */

// Direct model-provider usage in client apps that predates the gate. These
// files are the legacy per-learner LoRA lifecycle inside apps/web's own
// server layer; new client code must go through tutor-svc / ai-svc instead.
// CC-06 deleted every direct provider usage from apps/web's server layer (the web Brain
// path routes through ai-svc), so this baseline is now EMPTY and must stay empty.
const LEGACY_PROVIDER_ALLOWLIST = [];

// Per-student LoRA mentions that predate the gate (same legacy lifecycle
// plus its API/type/compliance surfaces). Learner-specific weights are
// prohibited going forward — the serving story is shared adapters only.
const LEGACY_PER_STUDENT_LORA_ALLOWLIST = [
  "apps/web/src/app/api/brain/personalization/[learnerId]/lora-export/route.ts",
  "apps/web/src/app/api/brain/personalization/[learnerId]/lora-train/route.ts",
  "apps/web/src/app/api/brain/personalization/[learnerId]/route.ts",
  "apps/web/src/lib/api/index.ts",
  "apps/web/src/lib/contracts/types.ts",
  "apps/web/src/server/brain/llm.ts",
  "apps/web/src/server/brain/orchestrator.ts",
  "apps/web/src/server/db/schema/personalization.ts",
  "apps/web/src/server/services/brain/personalization.ts",
  "apps/web/src/server/services/compliance/dataRights.ts",
];

// mastery-svc's DKT trainer is a known, separately gated exception (offline
// batch training behind its own privacy harness) — everything else under
// services/ and apps/ must not train.
const TORCH_TRAINING_ALLOWLIST_PREFIXES = ["services/mastery-svc/"];

const PROVIDER_RE = /@anthropic-ai\/sdk|api\.openai\.com|LORA_SERVING_URL/;
const isTestFile = (rel) => /(^|\/)__tests__\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);
const PER_STUDENT_LORA_RE = /per.?student.*lora|lora.*per.?student/i;
const TORCH_IMPORT_RE = /^\s*(?:import\s+torch\b|from\s+torch[.\s])/m;
const TRAINING_CALL_RE = /\b(?:fit|train|update_weights)\s*\(/;

const CLIENT_SCAN_ROOTS = ["apps/web/src", "apps/mobile/src", "apps/platform-admin/src"];
const TRAINING_SCAN_ROOTS = ["services", "apps"];

/* ---------------------------------------------------------------------- */
/* Small helpers                                                           */
/* ---------------------------------------------------------------------- */

function makeFindings() {
  const findings = [];
  const push = (severity, check, file, message, line = 1) =>
    findings.push({ severity, check, file, line, message });
  return { findings, push };
}

function read(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8").replaceAll("\r\n", "\n");
  } catch {
    return null;
  }
}

/** Quoted string literals inside an array/toolset block, comments stripped
 *  first so a commented-out entry can never satisfy a parity check. */
function stringLiterals(block) {
  const noComments = block.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...noComments.matchAll(/["']([\w./-]+)["']/g)].map((m) => m[1]);
}

/** Skip past a JS string literal starting at src[i]; returns index after it. */
function skipStringToken(src, i) {
  const quote = src[i];
  i += 1;
  while (i < src.length) {
    if (src[i] === "\\") i += 2;
    else if (src[i] === quote) return i + 1;
    else i += 1;
  }
  return i;
}

/**
 * Top-level property names of the FIRST object literal in `src`, tracking
 * brace depth and skipping strings/comments — nested per-tutor objects
 * (lesson-shell shells) must not leak their inner keys into the tutor set.
 */
function topLevelObjectKeys(src) {
  const start = src.indexOf("{");
  if (start < 0) return null;
  const keys = [];
  let depth = 0;
  let expectKey = false;
  let i = start;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipStringToken(src, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i);
      if (nl < 0) break;
      i = nl;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i);
      if (end < 0) break;
      i = end + 2;
      continue;
    }
    if (ch === "{") {
      depth += 1;
      if (depth === 1) expectKey = true;
      i += 1;
      continue;
    }
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return keys;
      i += 1;
      continue;
    }
    if (ch === "," && depth === 1) {
      expectKey = true;
      i += 1;
      continue;
    }
    if (depth === 1 && expectKey && !/\s/.test(ch)) {
      const m = /^([A-Za-z_$][\w$]*|"[^"]*"|'[^']*')\s*:/.exec(src.slice(i, i + 200));
      if (m) {
        keys.push(m[1].replace(/^["']|["']$/g, ""));
        i += m[0].length;
        expectKey = false;
        continue;
      }
      expectKey = false;
    }
    i += 1;
  }
  return null; // unbalanced braces — caller fails closed
}

const SKIP_DIRS = new Set([
  "node_modules", "dist", "build", ".next", ".turbo", ".git",
  "coverage", "__pycache__", ".venv", "venv", ".expo", "out",
]);
const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svgz", ".avif",
  ".woff", ".woff2", ".ttf", ".otf", ".eot", ".mp3", ".mp4", ".wav",
  ".pdf", ".zip", ".gz", ".tgz", ".jar", ".wasm", ".node", ".keystore",
]);
const MAX_SCAN_BYTES = 5 * 1024 * 1024;

/** All scannable text files under root/relDir, as repo-relative paths. */
function walkTextFiles(root, relDir) {
  const results = [];
  const stack = [relDir];
  while (stack.length > 0) {
    const rel = stack.pop();
    const abs = path.join(root, rel);
    let entries;
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const childRel = path.join(rel, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) stack.push(childRel);
        continue;
      }
      if (!entry.isFile()) continue;
      if (BINARY_EXTS.has(path.extname(entry.name).toLowerCase())) continue;
      try {
        if (fs.statSync(path.join(root, childRel)).size > MAX_SCAN_BYTES) continue;
      } catch {
        continue;
      }
      results.push(childRel.split(path.sep).join("/"));
    }
  }
  return results;
}

function firstMatchingLine(text, re) {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    if (re.test(lines[i])) return i + 1;
  }
  return 0;
}

/* ---------------------------------------------------------------------- */
/* Check 1 — profile count / drift across the three registries            */
/* ---------------------------------------------------------------------- */

const VOCAB_REL = "packages/aivo-intelligence-contracts/src/vocabulary.ts";
const MODES_REGISTRY_REL = "services/tutor-svc/src/modes/registry.ts";
const LESSON_SHELL_REGISTRY_REL = "packages/lesson-shell/src/registry.ts";

function parseTutorKeys(src) {
  const m = /export\s+const\s+TUTOR_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/.exec(src);
  return m ? stringLiterals(m[1]) : null;
}

function parseNamedObjectKeys(src, constName) {
  const idx = src.search(new RegExp(`export\\s+const\\s+${constName}\\b`));
  if (idx < 0) return null;
  const eq = src.indexOf("=", idx);
  if (eq < 0) return null;
  return topLevelObjectKeys(src.slice(eq));
}

function checkProfileDrift(root, push) {
  const CHECK = "profile-drift";
  const sources = [
    { rel: VOCAB_REL, label: "contracts TUTOR_KEYS", parse: parseTutorKeys },
    {
      rel: MODES_REGISTRY_REL,
      label: "tutor-svc TUTOR_REGISTRY",
      parse: (src) => parseNamedObjectKeys(src, "TUTOR_REGISTRY"),
    },
    {
      rel: LESSON_SHELL_REGISTRY_REL,
      label: "lesson-shell TUTOR_SHELLS",
      parse: (src) => parseNamedObjectKeys(src, "TUTOR_SHELLS"),
    },
  ];

  const parsed = [];
  for (const s of sources) {
    const src = read(root, s.rel);
    if (src === null) {
      push("P1", CHECK, s.rel, `${s.label} source file is missing — tutor canon is unverifiable`);
      continue;
    }
    const keys = s.parse(src);
    if (!keys || keys.length === 0) {
      push("P1", CHECK, s.rel, `could not parse ${s.label} literal — tutor canon is unverifiable`);
      continue;
    }
    parsed.push({ ...s, keys });
  }

  for (const s of parsed) {
    if (s.keys.length !== CANONICAL_TUTOR_COUNT) {
      push(
        "P1", CHECK, s.rel,
        `${s.label} has ${s.keys.length} tutors — the program charter pins exactly ${CANONICAL_TUTOR_COUNT} (${s.keys.join(", ")})`,
      );
    }
    const dupes = s.keys.filter((k, i) => s.keys.indexOf(k) !== i);
    if (dupes.length > 0) {
      push("P1", CHECK, s.rel, `${s.label} has duplicate tutor keys: ${[...new Set(dupes)].join(", ")}`);
    }
  }

  if (parsed.length < 2) return;
  const [base, ...rest] = parsed;
  const baseSet = new Set(base.keys);
  for (const other of rest) {
    const otherSet = new Set(other.keys);
    const missing = base.keys.filter((k) => !otherSet.has(k));
    const extra = other.keys.filter((k) => !baseSet.has(k));
    if (missing.length > 0 || extra.length > 0) {
      push(
        "P1", CHECK, other.rel,
        `${other.label} disagrees with ${base.label}` +
          (missing.length > 0 ? ` — missing: ${missing.join(", ")}` : "") +
          (extra.length > 0 ? ` — extra: ${extra.join(", ")}` : ""),
      );
    }
  }
}

/* ---------------------------------------------------------------------- */
/* Check 2 — domain tool parity (toolsets ⇄ names ⇄ executor ⇄ modules)    */
/* ---------------------------------------------------------------------- */

const TOOLS_REL = "services/tutor-svc/src/agent/tools.ts";
const MODES_DIR_REL = "services/tutor-svc/src/modes";

function checkToolParity(root, push) {
  const CHECK = "tool-parity";
  const toolsSrc = read(root, TOOLS_REL);
  if (toolsSrc === null) {
    push("P1", CHECK, TOOLS_REL, "agent/tools.ts is missing — domain tool parity is unverifiable");
    return;
  }

  const namesMatch = /export\s+const\s+DOMAIN_TOOL_NAMES\s*=\s*\[([\s\S]*?)\]\s*as const/.exec(toolsSrc);
  const domainNames = namesMatch ? stringLiterals(namesMatch[1]) : null;
  if (!domainNames || domainNames.length === 0) {
    push("P1", CHECK, TOOLS_REL, "could not parse DOMAIN_TOOL_NAMES literal — domain tool parity is unverifiable");
    return;
  }

  // Every advertised name must have an executor case — an advertised tool
  // without an executor is a fabricated capability the model would call.
  const switchIdx = toolsSrc.search(/switch\s*\(\s*name\s*\)/);
  if (switchIdx < 0) {
    push("P1", CHECK, TOOLS_REL, "executeDomainTool no longer switches on the tool name — executor coverage is unverifiable");
  } else {
    const cases = new Set(
      [...toolsSrc.slice(switchIdx).matchAll(/case\s+["']([\w-]+)["']\s*:/g)].map((m) => m[1]),
    );
    for (const name of domainNames) {
      if (!cases.has(name)) {
        push("P1", CHECK, TOOLS_REL, `domain tool "${name}" is advertised in DOMAIN_TOOL_NAMES but has no case in executeDomainTool`);
      }
    }
  }

  // Every domain module tools.ts imports must exist on disk (imports are
  // .js specifiers compiled from .ts sources).
  for (const m of toolsSrc.matchAll(/from\s+["']\.\/domain\/([\w./-]+)["']/g)) {
    const spec = m[1];
    const candidates = [spec.replace(/\.js$/, ".ts"), spec];
    const found = candidates.some((c) =>
      fs.existsSync(path.join(root, "services/tutor-svc/src/agent/domain", c)),
    );
    if (!found) {
      push("P1", CHECK, TOOLS_REL, `tools.ts imports ./domain/${spec} but no such module exists on disk`);
    }
  }

  // Every registry tutor's toolset must declare at least one domain tool —
  // a tutor with only generic read tools has silently lost its instrument.
  const registrySrc = read(root, MODES_REGISTRY_REL);
  if (registrySrc === null) {
    push("P1", CHECK, MODES_REGISTRY_REL, "modes/registry.ts is missing — per-tutor toolsets are unverifiable");
    return;
  }
  const modeModules = [...registrySrc.matchAll(/import\s*\{[^}]*\}\s*from\s*["']\.\/([\w-]+)\.js["']/g)]
    .map((m) => m[1]);
  if (modeModules.length === 0) {
    push("P1", CHECK, MODES_REGISTRY_REL, "could not parse any mode imports from modes/registry.ts — per-tutor toolsets are unverifiable");
    return;
  }
  const domainSet = new Set(domainNames);
  for (const mod of modeModules) {
    const rel = `${MODES_DIR_REL}/${mod}.ts`;
    const src = read(root, rel);
    if (src === null) {
      push("P1", CHECK, rel, `registry imports ./${mod}.js but the mode module is missing`);
      continue;
    }
    const toolsetMatch = /toolset\s*:\s*\[([\s\S]*?)\]/.exec(src);
    if (!toolsetMatch) {
      push("P1", CHECK, rel, `mode "${mod}" declares no toolset — every registry tutor must carry its domain instrument`);
      continue;
    }
    const toolset = stringLiterals(toolsetMatch[1]);
    const domainTools = toolset.filter((t) => domainSet.has(t));
    if (domainTools.length === 0) {
      push(
        "P1", CHECK, rel,
        `mode "${mod}" toolset has no domain tool from DOMAIN_TOOL_NAMES (toolset: ${toolset.join(", ") || "<empty>"})`,
      );
    }
  }
}

/* ---------------------------------------------------------------------- */
/* Check 3 — dataset manifest integrity                                    */
/* ---------------------------------------------------------------------- */

const MANIFESTS_DIR_REL = "ml/datasets/tutor-agent";

// Non-manifest entries the dataset directory legitimately carries since the
// blocker-closure session: the example data itself, the append-only review
// ledger, and the rights/review record. Everything else stays refused.
const MANIFEST_DIR_COMPANIONS = new Set([
  "data",
  "REVIEW_LEDGER.jsonl",
  "RIGHTS_AND_REVIEW.md",
  // CC-27: the AIVO-owned pedagogy/SFT seed bank (content-addressed, owner-attested;
  // read by ml/src/aivo_ml/corpus/sft_corpus/seeds.py). Not a manifest — its own
  // validator and release gate live in the aivo_ml SFT corpus package.
  "sft-seeds",
]);

function checkDatasetManifests(root, push) {
  const CHECK = "dataset-manifests";
  const dir = path.join(root, MANIFESTS_DIR_REL);
  let entries;
  try {
    entries = fs.readdirSync(dir);
  } catch {
    push("P1", CHECK, MANIFESTS_DIR_REL, "dataset manifest directory is missing — training provenance is unverifiable");
    return;
  }
  const present = new Set(entries);
  for (const expected of EXPECTED_MANIFESTS) {
    if (!present.has(expected)) {
      push("P1", CHECK, `${MANIFESTS_DIR_REL}/${expected}`, "expected dataset manifest is missing");
    }
  }
  for (const entry of entries) {
    const rel = `${MANIFESTS_DIR_REL}/${entry}`;
    if (MANIFEST_DIR_COMPANIONS.has(entry)) {
      continue; // known companion (data/, ledger, rights doc) — not a manifest
    }
    if (!EXPECTED_MANIFESTS.includes(entry)) {
      push("P1", CHECK, rel, "unexpected file in the manifest directory — the 15-manifest canon admits nothing else");
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(path.join(dir, entry), "utf8"));
    } catch (err) {
      push("P1", CHECK, rel, `manifest is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    const expectedName = entry.replace(/\.manifest\.json$/, "");
    if (!parsed || typeof parsed !== "object" || parsed.dataset_name !== expectedName) {
      push(
        "P1", CHECK, rel,
        `manifest dataset_name "${parsed && typeof parsed === "object" ? parsed.dataset_name : "<none>"}" does not match filename (expected "${expectedName}")`,
      );
    }
  }
}

/* ---------------------------------------------------------------------- */
/* Check 4 — client model-provider bypass / per-student LoRA               */
/* ---------------------------------------------------------------------- */

function checkClientBypass(root, push) {
  const CHECK = "client-bypass";
  const providerAllow = new Set(LEGACY_PROVIDER_ALLOWLIST);
  const loraAllow = new Set(LEGACY_PER_STUDENT_LORA_ALLOWLIST);
  const providerStillMatching = new Set();
  const loraStillMatching = new Set();

  for (const scanRoot of CLIENT_SCAN_ROOTS) {
    if (!fs.existsSync(path.join(root, scanRoot))) {
      push("P1", CHECK, scanRoot, "client scan root is missing — the bypass surface is unverifiable (update the gate if the app moved)");
      continue;
    }
    for (const rel of walkTextFiles(root, scanRoot)) {
      // Test files are out of scope: source-invariant tests (e.g. the CC-06
      // no-hosted-sdk invariant) must spell the banned tokens to assert their
      // absence, and tests never ship in a client bundle. Shipped code under
      // apps/* is scanned in full.
      if (isTestFile(rel)) continue;
      let text;
      try {
        text = fs.readFileSync(path.join(root, rel), "utf8");
      } catch {
        continue;
      }
      if (PROVIDER_RE.test(text)) {
        if (providerAllow.has(rel)) {
          providerStillMatching.add(rel);
        } else {
          push(
            "P1", CHECK, rel,
            "direct model-provider usage in a client app (must route through tutor-svc/ai-svc; the legacy baseline is pinned and closed)",
            firstMatchingLine(text, PROVIDER_RE),
          );
        }
      }
      if (PER_STUDENT_LORA_RE.test(text)) {
        if (loraAllow.has(rel)) {
          loraStillMatching.add(rel);
        } else {
          push(
            "P1", CHECK, rel,
            "per-student LoRA reference in a client app — learner-specific weights are prohibited (legacy baseline is pinned and closed)",
            firstMatchingLine(text, PER_STUDENT_LORA_RE),
          );
        }
      }
    }
  }

  // Debt that got paid down should leave the baseline — stale entries are
  // advisory (P3) so retiring debt never blocks a release.
  for (const rel of LEGACY_PROVIDER_ALLOWLIST) {
    if (!providerStillMatching.has(rel)) {
      push("P3", CHECK, rel, "LEGACY_PROVIDER_ALLOWLIST entry no longer matches — remove it to shrink the tracked debt");
    }
  }
  for (const rel of LEGACY_PER_STUDENT_LORA_ALLOWLIST) {
    if (!loraStillMatching.has(rel)) {
      push("P3", CHECK, rel, "LEGACY_PER_STUDENT_LORA_ALLOWLIST entry no longer matches — remove it to shrink the tracked debt");
    }
  }
}

/* ---------------------------------------------------------------------- */
/* Check 5 — no online training (torch + fit/train/update_weights)         */
/* ---------------------------------------------------------------------- */

function checkNoOnlineTraining(root, push) {
  const CHECK = "no-online-training";
  for (const scanRoot of TRAINING_SCAN_ROOTS) {
    if (!fs.existsSync(path.join(root, scanRoot))) {
      push("P1", CHECK, scanRoot, "training scan root is missing — the no-online-training surface is unverifiable");
      continue;
    }
    for (const rel of walkTextFiles(root, scanRoot)) {
      if (TORCH_TRAINING_ALLOWLIST_PREFIXES.some((p) => rel.startsWith(p))) continue;
      let text;
      try {
        text = fs.readFileSync(path.join(root, rel), "utf8");
      } catch {
        continue;
      }
      if (TORCH_IMPORT_RE.test(text) && TRAINING_CALL_RE.test(text)) {
        push(
          "P1", CHECK, rel,
          "imports torch and calls fit(/train(/update_weights( — online training is prohibited outside the gated mastery-svc DKT exception",
          firstMatchingLine(text, TRAINING_CALL_RE),
        );
      }
    }
  }
}

/* ---------------------------------------------------------------------- */
/* Runner                                                                  */
/* ---------------------------------------------------------------------- */

export function runChecks(root) {
  const { findings, push } = makeFindings();
  checkProfileDrift(root, push);
  checkToolParity(root, push);
  checkDatasetManifests(root, push);
  checkClientBypass(root, push);
  checkNoOnlineTraining(root, push);
  return findings;
}

function report(root, { json, quiet }) {
  const findings = runChecks(root);
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()] += 1;
  const failed = summary.p0 + summary.p1 > 0;
  const doc = { script: SCRIPT_NAME, ran_at: new Date().toISOString(), findings, summary };

  try {
    const findingsFile = path.join(root, ".sweep", `findings-${SCRIPT_NAME}.json`);
    fs.mkdirSync(path.dirname(findingsFile), { recursive: true });
    fs.writeFileSync(findingsFile, JSON.stringify(doc, null, 2) + "\n");
  } catch {
    // Evidence write failure must not mask the verdict; stdout still carries it.
  }

  if (json) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    if (!quiet) {
      console.log(`${SCRIPT_NAME} — 14-tutor agentic program release gates`);
      console.log("tracked debt (pinned legacy baseline — shrink, never grow):");
      for (const rel of LEGACY_PROVIDER_ALLOWLIST) console.log(`  [provider]     ${rel}`);
      for (const rel of LEGACY_PER_STUDENT_LORA_ALLOWLIST) console.log(`  [per-student]  ${rel}`);
      for (const prefix of TORCH_TRAINING_ALLOWLIST_PREFIXES) console.log(`  [torch-train]  ${prefix} (gated DKT exception)`);
    }
    for (const f of findings) {
      console.log(`[${f.severity}] (${f.check}) ${f.file}:${f.line}  ${f.message}`);
    }
    console.log(
      `${failed ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }
  return failed ? 1 : 0;
}

/* ---------------------------------------------------------------------- */
/* Self-test — synthetic fixtures proving every check CAN fail             */
/* ---------------------------------------------------------------------- */

const FIXTURE_TUTOR_KEYS = [
  "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
  "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
];

const FIXTURE_DOMAIN_TOOLS = [
  "read_math_work", "evaluate_science_answer", "score_pronunciation",
  "break_down_task", "analyze_writing", "inspect_historical_source",
  "run_code", "select_regulation_activity", "lookup_geography_fact",
  "analyze_rhythm_pattern", "adapt_movement_activity",
  "get_language_activity", "run_engineering_calc",
  "critique_artwork_composition",
];

const FIXTURE_DOMAIN_MODULES = [
  "writing-analysis", "historical-sources", "code-runner", "sel-activities",
  "geography-facts", "rhythm-analysis", "movement-adaptation",
  "language-activities", "engineering-calc", "artwork-critique",
];

function writeFixtureFile(root, rel, content) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

/** A minimal repo shape that every check passes on. */
function buildPassingFixture(base) {
  const root = fs.mkdtempSync(path.join(base, "fixture-"));

  writeFixtureFile(
    root, VOCAB_REL,
    `export const TUTOR_KEYS = [\n${FIXTURE_TUTOR_KEYS.map((k) => `  "${k}",`).join("\n")}\n] as const;\n`,
  );

  const imports = FIXTURE_TUTOR_KEYS.map((k) => `import { ${k}Tutor } from "./${k}Tutor.js";`).join("\n");
  const entries = FIXTURE_TUTOR_KEYS.map((k) => `  ${k}: ${k}Tutor,`).join("\n");
  writeFixtureFile(
    root, MODES_REGISTRY_REL,
    `${imports}\n\nexport const TUTOR_REGISTRY = {\n${entries}\n};\n`,
  );

  FIXTURE_TUTOR_KEYS.forEach((k, i) => {
    const domainTool = FIXTURE_DOMAIN_TOOLS[i % FIXTURE_DOMAIN_TOOLS.length];
    writeFixtureFile(
      root, `${MODES_DIR_REL}/${k}Tutor.ts`,
      `export const ${k}Tutor = defineTutor({\n  toolset: ["get_learner_snapshot", "${domainTool}"],\n});\n`,
    );
  });

  const shellEntries = FIXTURE_TUTOR_KEYS
    .map((k) => `  ${k}: { slug: "${k}", name: "${k[0].toUpperCase()}${k.slice(1)}", promise: "it's nested {braces} safe" },`)
    .join("\n");
  writeFixtureFile(
    root, LESSON_SHELL_REGISTRY_REL,
    `export const TUTOR_SHELLS = {\n${shellEntries}\n};\n`,
  );

  const domainImports = FIXTURE_DOMAIN_MODULES.map(
    (m) => `import { stub_${m.replaceAll("-", "_")} } from "./domain/${m}.js";`,
  ).join("\n");
  const cases = FIXTURE_DOMAIN_TOOLS.map(
    (t) => `      case "${t}":\n        return { ok: true };`,
  ).join("\n");
  writeFixtureFile(
    root, TOOLS_REL,
    `${domainImports}\n\nexport const DOMAIN_TOOL_NAMES = [\n${FIXTURE_DOMAIN_TOOLS.map((t) => `  "${t}",`).join("\n")}\n] as const;\n\nexport async function executeDomainTool(name) {\n  try {\n    switch (name) {\n${cases}\n      default:\n        return { error: "unknown" };\n    }\n  } catch {\n    return { error: "failed" };\n  }\n}\n`,
  );
  for (const m of FIXTURE_DOMAIN_MODULES) {
    writeFixtureFile(
      root, `services/tutor-svc/src/agent/domain/${m}.ts`,
      `export const stub_${m.replaceAll("-", "_")} = 1;\n`,
    );
  }

  for (const name of EXPECTED_MANIFESTS) {
    writeFixtureFile(
      root, `${MANIFESTS_DIR_REL}/${name}`,
      JSON.stringify({ dataset_name: name.replace(/\.manifest\.json$/, "") }, null, 2) + "\n",
    );
  }

  writeFixtureFile(root, "apps/web/src/lib/clean.ts", "export const ok = 1;\n");
  writeFixtureFile(root, "apps/mobile/src/clean.ts", "export const ok = 1;\n");
  writeFixtureFile(root, "apps/platform-admin/src/clean.ts", "export const ok = 1;\n");

  // The known DKT exception: torch + train( inside the allowlisted prefix
  // must NOT fail — this pins the allowlist mechanism itself.
  writeFixtureFile(
    root, "services/mastery-svc/src/mastery_svc/services/dkt.py",
    "import torch\n\ndef train(model):\n    return model\n",
  );
  writeFixtureFile(root, "services/tutor-svc/src/index.ts", "export const svc = 1;\n");

  return root;
}

function selfTest() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "tutor-agent-gates-selftest-"));
  const failures = [];
  const blocking = (findings) => findings.filter((f) => f.severity === "P0" || f.severity === "P1");

  const expectCase = (name, mutate, expectedCheck) => {
    const root = buildPassingFixture(base);
    mutate(root);
    const hits = blocking(runChecks(root));
    const caught = hits.some((f) => f.check === expectedCheck);
    if (expectedCheck === null) {
      if (hits.length > 0) {
        failures.push(`${name}: expected NO blocking findings, got: ${hits.map((f) => `${f.check}:${f.file}`).join("; ")}`);
      } else {
        console.log(`  ok  ${name}`);
      }
      return;
    }
    if (!caught) {
      failures.push(`${name}: expected a blocking "${expectedCheck}" finding, got: ${hits.map((f) => `${f.check}:${f.file}`).join("; ") || "<none>"}`);
    } else {
      console.log(`  ok  ${name} -> caught by ${expectedCheck}`);
    }
  };

  console.log("self-test: pristine fixture must pass every check");
  expectCase("pristine fixture passes", () => {}, null);

  console.log("self-test: each sabotage must be caught by its owning check");
  expectCase(
    "tutor removed from contracts TUTOR_KEYS",
    (root) => {
      const abs = path.join(root, VOCAB_REL);
      fs.writeFileSync(abs, fs.readFileSync(abs, "utf8").replace('  "muse",\n', ""));
    },
    "profile-drift",
  );
  expectCase(
    "tutor renamed in tutor-svc TUTOR_REGISTRY",
    (root) => {
      const abs = path.join(root, MODES_REGISTRY_REL);
      fs.writeFileSync(abs, fs.readFileSync(abs, "utf8").replace("  nova: novaTutor,", "  supernova: novaTutor,"));
    },
    "profile-drift",
  );
  expectCase(
    "15th tutor added to lesson-shell TUTOR_SHELLS",
    (root) => {
      const abs = path.join(root, LESSON_SHELL_REGISTRY_REL);
      fs.writeFileSync(
        abs,
        fs.readFileSync(abs, "utf8").replace("\n};", '\n  homework: { slug: "homework" },\n};'),
      );
    },
    "profile-drift",
  );
  expectCase(
    "vocabulary.ts deleted (fail closed)",
    (root) => fs.rmSync(path.join(root, VOCAB_REL)),
    "profile-drift",
  );

  expectCase(
    "mode toolset loses its only domain tool",
    (root) => {
      const abs = path.join(root, `${MODES_DIR_REL}/novaTutor.ts`);
      fs.writeFileSync(
        abs,
        fs.readFileSync(abs, "utf8").replace(/toolset: \[[^\]]*\]/, 'toolset: ["get_learner_snapshot"]'),
      );
    },
    "tool-parity",
  );
  expectCase(
    "DOMAIN_TOOL_NAMES entry loses its executor case",
    (root) => {
      const abs = path.join(root, TOOLS_REL);
      fs.writeFileSync(
        abs,
        fs.readFileSync(abs, "utf8").replace(/      case "run_code":\n        return \{ ok: true \};\n/, ""),
      );
    },
    "tool-parity",
  );
  expectCase(
    "imported domain module deleted from disk",
    (root) => fs.rmSync(path.join(root, "services/tutor-svc/src/agent/domain/code-runner.ts")),
    "tool-parity",
  );

  expectCase(
    "dataset manifest missing",
    (root) => fs.rmSync(path.join(root, MANIFESTS_DIR_REL, "nova-agent.manifest.json")),
    "dataset-manifests",
  );
  expectCase(
    "16th manifest appears",
    (root) =>
      writeFixtureFile(root, `${MANIFESTS_DIR_REL}/rogue-agent.manifest.json`, '{"dataset_name":"rogue-agent"}\n'),
    "dataset-manifests",
  );
  expectCase(
    "manifest is invalid JSON",
    (root) => fs.writeFileSync(path.join(root, MANIFESTS_DIR_REL, "sage-agent.manifest.json"), "{ not json"),
    "dataset-manifests",
  );
  expectCase(
    "manifest dataset_name mismatches filename",
    (root) =>
      fs.writeFileSync(
        path.join(root, MANIFESTS_DIR_REL, "spark-agent.manifest.json"),
        '{"dataset_name":"someone-else"}\n',
      ),
    "dataset-manifests",
  );

  expectCase(
    "new client file imports @anthropic-ai/sdk",
    (root) =>
      writeFixtureFile(root, "apps/web/src/lib/sneaky.ts", 'import Anthropic from "@anthropic-ai/sdk";\n'),
    "client-bypass",
  );
  expectCase(
    "new mobile file calls api.openai.com",
    (root) =>
      writeFixtureFile(root, "apps/mobile/src/sneaky.ts", 'fetch("https://api.openai.com/v1/chat");\n'),
    "client-bypass",
  );
  expectCase(
    "new client file mentions per-student LoRA",
    (root) =>
      writeFixtureFile(root, "apps/platform-admin/src/sneaky.ts", "// enable per-student LoRA adapters here\n"),
    "client-bypass",
  );
  expectCase(
    "per-student LoRA mention in a pinned legacy file stays tracked debt (no block)",
    (root) =>
      writeFixtureFile(
        root, "apps/web/src/server/brain/llm.ts",
        "// legacy per-student LoRA lifecycle surface (tracked debt, shrinking)\n",
      ),
    null,
  );
  expectCase(
    "provider usage in a formerly-legacy file is caught (provider baseline is closed and empty)",
    (root) =>
      writeFixtureFile(
        root, "apps/web/src/server/brain/llm.ts",
        'import Anthropic from "@anthropic-ai/sdk";\n',
      ),
    "client-bypass",
  );
  expectCase(
    "a source-invariant TEST that spells the banned tokens is out of scope (no block)",
    (root) =>
      writeFixtureFile(
        root, "apps/web/src/server/brain/__tests__/no-hosted-sdk-source-invariant.test.ts",
        'const FORBIDDEN = [/@anthropic-ai\\/sdk/, /LORA_SERVING_URL/]; // per-student LoRA must stay absent\n',
      ),
    null,
  );

  expectCase(
    "torch training appears outside the DKT exception",
    (root) =>
      writeFixtureFile(
        root, "services/rogue-svc/train.py",
        "import torch\n\ndef go(model, batch):\n    model.train()\n",
      ),
    "no-online-training",
  );
  expectCase(
    "torch training appears inside a client app",
    (root) =>
      writeFixtureFile(
        root, "apps/web/src/scripts/finetune.py",
        "import torch\n\noptimizer.fit(data)\n",
      ),
    "no-online-training",
  );

  fs.rmSync(base, { recursive: true, force: true });

  if (failures.length > 0) {
    console.error(`SELF-TEST FAIL (${failures.length}):`);
    for (const f of failures) console.error(`  - ${f}`);
    return 1;
  }
  console.log("SELF-TEST PASS: every check catches its sabotage and the pristine fixture passes");
  return 0;
}

/* ---------------------------------------------------------------------- */
/* CLI                                                                     */
/* ---------------------------------------------------------------------- */

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const repoIdx = argv.indexOf("--repo");
const root = repoIdx >= 0 && argv[repoIdx + 1] ? path.resolve(argv[repoIdx + 1]) : DEFAULT_ROOT;

if (flags.has("--self-test")) {
  process.exit(selfTest());
}
process.exit(report(root, { json: flags.has("--json"), quiet: flags.has("--quiet") }));
