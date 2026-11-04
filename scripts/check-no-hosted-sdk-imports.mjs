#!/usr/bin/env node
/**
 * check-no-hosted-sdk-imports.mjs  (pnpm audit:no-hosted-sdk-imports)
 *
 * NO-HOSTED-SDK / NO-RUNTIME-URL GATE (CC-06, red-team model plane).
 *
 * AIVO invariants: `model-serving-svc` is the single governed self-hosted
 * inference boundary; `ai-svc` is the only place a hosted provider may be
 * reached, and only as a CENTRAL fallback decision behind self-hosted-first
 * routing; AIVO model IDs never reach a hosted-provider SDK. The `apps/web`
 * Brain violated this by constructing `@anthropic-ai/sdk` itself and calling
 * a per-student adapter runtime (`P0-WEB-BRAIN-THIRD-INFERENCE-PATH`). This
 * gate turns any re-introduction of that class of defect — anywhere under
 * apps/**, services/**, packages/** (shared libraries the apps import) or
 * ml/** (the model runtime / training / eval code) — into a CI failure
 * rather than an audit finding. Scope is EXPLICIT: an approved module is one
 * with an allowlist entry and a reason, never one the scanner did not visit.
 * Deliberately outside scope, with the reason: `scripts/**` (CI gates and
 * operator preflights that NAME provider hosts as denylist fixtures or
 * validate credentials — tooling, not application code, imported by nothing
 * the apps run) and `infra/**` (manifests/IaC, no application code).
 *
 * Finding classes:
 *
 *   HOSTED-SDK-IMPORT (P0)      — application code imports a hosted-provider
 *     SDK: `@anthropic-ai/sdk`, `openai`, `@google/generative-ai`, `@google/genai`
 *     (static import, dynamic `import()`, `require()`), or Python `anthropic`,
 *     `openai`, `litellm`, `google.generativeai` / `google.genai`.
 *   HOSTED-RUNTIME-URL (P0)     — a hosted provider endpoint appears in code:
 *     api.anthropic.com, api.openai.com, generativelanguage.googleapis.com,
 *     openrouter.ai, api.mistral.ai, api.cohere.*.
 *   MODEL-RUNTIME-URL (P0)      — a model-serving RUNTIME is addressed outside
 *     model-serving-svc: OpenAI-compatible paths (/v1/chat/completions,
 *     /v1/completions, /v1/embeddings), vLLM/TGI/Ollama hosts or env names,
 *     the per-student adapter serving env (LORA_SERVING_URL), or the gateway
 *     invoke route (/api/model-serving/v1/<id>/invoke) from a module other
 *     than ai-svc's self_hosted_route.
 *   HOSTED-SDK-DEPENDENCY (P1)  — an app/service manifest (package.json,
 *     requirements*.txt, pyproject.toml) declares a hosted SDK.
 *   ALLOWLIST-STALE (P1)        — an allowlist entry names a file that no
 *     longer exists (a stale exemption is a future hole; fails closed unless
 *     the entry is marked pendingRemoval by a tracked mission).
 *   AUDIT-SCOPE-MISSING (P0)    — none of the scan roots (apps/, services/,
 *     packages/, ml/) exists under the audited root: inability to look is
 *     never a pass.
 *
 * Tests (`__tests__/`, `tests/`, `*.test.*`, `test_*.py`, `conftest.py`) are
 * not application code and are excluded. Exemptions are EXPLICIT: every
 * allowlist entry names the file (or model-serving-svc prefix), the finding
 * classes it is exempt from, and why. An allowlisted file is still checked
 * for every class it is NOT exempt from.
 *
 * SELF-TEST (mutation-proof): every invocation FIRST replays planted
 * violations through the same detectors and fails closed if any planted
 * case is missed or a clean control is flagged. `--self-test` prints detail.
 *
 * Flags: --self-test | --json | --quiet | --repo <dir>
 * Output: .sweep/findings-check-no-hosted-sdk-imports.json (house shape).
 * Exit: 1 on any finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(__filename), "..");
const SCRIPT_NAME = "check-no-hosted-sdk-imports";

const argv = process.argv.slice(2);
const args = new Set(argv);
const repoIdx = argv.indexOf("--repo");
const ROOT = repoIdx >= 0 && argv[repoIdx + 1] ? path.resolve(argv[repoIdx + 1]) : DEFAULT_ROOT;
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SELF_TEST_ONLY = args.has("--self-test");

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
export const SCAN_ROOTS = ["apps", "services", "packages", "ml"];
export const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".py"]);
export const SKIP_DIRS = new Set([
  "node_modules", "dist", "build", ".next", ".turbo", "coverage", ".venv", "venv",
  "__pycache__", ".git", "out", ".pytest_cache", ".mypy_cache", ".ruff_cache",
]);
export const MODEL_SERVING_PREFIX = "services/model-serving-svc/";

export function isTestPath(rel) {
  const parts = rel.split("/");
  const base = parts[parts.length - 1];
  if (parts.slice(0, -1).some((p) => p === "__tests__" || p === "tests" || p === "test" || p === "__mocks__")) return true;
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(base)) return true;
  if (/^test_.*\.py$/.test(base) || base === "conftest.py") return true;
  if (base.endsWith(".d.ts")) return true;
  return false;
}

export function isSourcePath(rel) {
  return SOURCE_EXT.has(path.posix.extname(rel)) && !isTestPath(rel);
}

export function isPython(rel) {
  return rel.endsWith(".py");
}

// ---------------------------------------------------------------------------
// Rules (pure regexes over single lines).
// ---------------------------------------------------------------------------
const JS_SDK = "(@anthropic-ai\\/sdk|openai|@google\\/generative-ai|@google\\/genai)";
const JS_SDK_SPEC = `["']${JS_SDK}(\\/[^"']*)?["']`;

export const RULES = [
  {
    code: "HOSTED-SDK-IMPORT",
    severity: "P0",
    lang: "js",
    patterns: [
      new RegExp(`\\bfrom\\s+${JS_SDK_SPEC}`),
      new RegExp(`\\bimport\\s*\\(\\s*${JS_SDK_SPEC}\\s*\\)`),
      new RegExp(`\\brequire\\s*\\(\\s*${JS_SDK_SPEC}\\s*\\)`),
      new RegExp(`^\\s*import\\s+${JS_SDK_SPEC}\\s*;?\\s*$`),
    ],
    message: "hosted-provider SDK imported in application code (only ai-svc's governed gateway may)",
  },
  {
    code: "HOSTED-SDK-IMPORT",
    severity: "P0",
    lang: "py",
    patterns: [
      /^\s*import\s+(anthropic|openai|litellm|google\.generativeai|google\.genai)\b/,
      /^\s*from\s+(anthropic|openai|litellm|google\.generativeai|google\.genai)\b/,
      /^\s*from\s+google\s+import\s+(genai|generativeai)\b/,
    ],
    message: "hosted-provider SDK imported in application code (only ai-svc's governed gateway may)",
  },
  {
    code: "HOSTED-RUNTIME-URL",
    severity: "P0",
    lang: "all",
    patterns: [
      /api\.anthropic\.com/,
      /api\.openai\.com/,
      /generativelanguage\.googleapis\.com/,
      /openrouter\.ai/,
      /api\.mistral\.ai/,
      /api\.cohere\.(ai|com)/,
    ],
    message: "hosted-provider endpoint addressed from application code",
  },
  {
    code: "MODEL-RUNTIME-URL",
    severity: "P0",
    lang: "all",
    patterns: [
      /\/v1\/chat\/completions\b/,
      /\/v1\/completions\b/,
      /\/v1\/embeddings\b/,
      /\bLORA_SERVING_(URL|KEY)\b/,
      /\bVLLM_(URL|HOST|BASE_URL|ENDPOINT)\b/,
      /\bTGI_(URL|HOST|ENDPOINT)\b/,
      /\bOLLAMA_(HOST|URL|BASE_URL)\b/,
      /text-generation-inference/,
      /localhost:11434\b|127\.0\.0\.1:11434\b/,
      /\/api\/model-serving\/v1\/[^"'`\s]*\/invoke\b/,
    ],
    message: "model-serving runtime addressed outside model-serving-svc / ai-svc self_hosted_route",
  },
];

// Manifests: hosted SDK dependency declarations.
export const JS_SDK_DEPS = ["@anthropic-ai/sdk", "openai", "@google/generative-ai", "@google/genai"];
export const PY_SDK_DEPS = ["anthropic", "openai", "litellm", "google-generativeai", "google-genai"];

export function isManifestPath(rel) {
  const parts = rel.split("/");
  const base = parts[parts.length - 1];
  const manifest = base === "package.json" || base === "pyproject.toml" || /^requirements[^/]*\.txt$/.test(base);
  if (!manifest) return false;
  // ml/ is itself one project (ml/<manifest>); the other roots hold one
  // project per child directory (apps/<x>/<manifest>, services/<x>/…, packages/<x>/…).
  return parts[0] === "ml" ? parts.length === 2 : parts.length === 3;
}

export function manifestDeclarations(rel, content) {
  const hits = [];
  if (rel.endsWith("package.json")) {
    let doc;
    try {
      doc = JSON.parse(content);
    } catch {
      return hits;
    }
    for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      const deps = doc && doc[section] && typeof doc[section] === "object" ? doc[section] : {};
      for (const name of Object.keys(deps)) {
        if (JS_SDK_DEPS.includes(name)) hits.push({ name, section });
      }
    }
    return hits;
  }
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^["']?([A-Za-z0-9_.-]+)/);
    if (!m) continue;
    const name = m[1].toLowerCase().replace(/_/g, "-");
    if (PY_SDK_DEPS.includes(name)) hits.push({ name, section: `line ${i + 1}` });
  }
  return hits;
}

// ---------------------------------------------------------------------------
// Allowlist — EXPLICIT exemptions. Each names the file (or the
// model-serving-svc prefix), the finding classes it is exempt from, and why.
// `pendingRemoval` marks a file another mission is deleting concurrently:
// if it is gone, that is the desired end state, not a stale entry.
// ---------------------------------------------------------------------------
export const ALLOWLIST = [
  // ── ai-svc: the ONE governed orchestration boundary ───────────────────
  {
    path: "services/ai-svc/src/ai_svc/services/llm_gateway.py",
    rules: ["HOSTED-SDK-IMPORT"],
    reason: "governed hosted cascade behind self_hosted_route (hosted fallback is a CENTRAL decision; AIVO ids never reach the vendor SDK)",
  },
  {
    path: "services/ai-svc/src/ai_svc/services/self_hosted_route.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "the sanctioned caller of the model-serving gateway invoke route",
  },
  {
    path: "services/ai-svc/src/ai_svc/services/owned_media.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason:
      "owned media (TTS/STT/image) twin of self_hosted_route: invokes the same governed gateway route behind should_try_self_hosted + gateway_auth_headers + capacity_headers; no vendor endpoint exists on this path",
  },
  {
    path: "services/ai-svc/src/ai_svc/services/image_generator.py",
    rules: ["HOSTED-SDK-IMPORT"],
    reason: "governed image-generation provider module (budget-capped, moderated); no AIVO model ids",
  },
  {
    path: "services/ai-svc/src/ai_svc/routes/transcribe.py",
    rules: ["HOSTED-SDK-IMPORT"],
    reason: "governed speech transcription (Whisper via litellm) — non-LLM, no AIVO model ids",
  },
  {
    path: "services/ai-svc/src/ai_svc/speech_buddy/stt.py",
    rules: ["HOSTED-SDK-IMPORT"],
    reason: "speech-buddy STT provider module (opt-in litellm/Whisper) — non-LLM",
  },
  {
    path: "services/ai-svc/src/ai_svc/speech_buddy/tts.py",
    rules: ["HOSTED-SDK-IMPORT"],
    reason: "speech-buddy TTS provider module (opt-in litellm) — non-LLM",
  },
  {
    path: "services/ai-svc/requirements.txt",
    rules: ["HOSTED-SDK-DEPENDENCY"],
    reason: "ai-svc owns the hosted-provider client library for its governed gateway",
  },
  {
    path: "services/ai-svc/requirements.lock.txt",
    rules: ["HOSTED-SDK-DEPENDENCY"],
    reason:
      "hash-pinned lock compiled from services/ai-svc/requirements.txt (the image installs it with --require-hashes): it pins the same litellm plus litellm's own openai dependency",
  },
  {
    path: "services/ai-svc/pyproject.toml",
    rules: ["HOSTED-SDK-DEPENDENCY"],
    reason: "ai-svc owns the hosted-provider client library for its governed gateway",
    optional: true,
  },
  // ── model-serving-svc: the boundary itself ────────────────────────────
  {
    path: MODEL_SERVING_PREFIX,
    rules: ["MODEL-RUNTIME-URL"],
    reason: "the single governed inference boundary — addressing model runtimes is its job",
  },
  {
    path: "services/model-serving-svc/src/model_serving_svc/egress.py",
    rules: ["HOSTED-RUNTIME-URL"],
    reason: "hosted-provider egress DENYLIST definition (names the hosts it blocks)",
  },
  {
    path: "services/model-serving-svc/src/model_serving_svc/config_validator.py",
    rules: ["HOSTED-RUNTIME-URL"],
    reason: "fail-closed production config validator naming the hosted endpoints it refuses",
  },
  // ── ml: runtime-side / eval-host modules — never imported by an app ───
  {
    path: "ml/runtime/adapter.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "vLLM request adapter that runs INSIDE the serving container (maps an AIVO request to the loopback runtime with AIVO-controlled bounds); the only door in front of it is model-serving-svc",
  },
  {
    path: "ml/runtime/smoke.py",
    rules: ["HOSTED-RUNTIME-URL"],
    reason: "startup egress-denial probes name hosted endpoints only to prove TCP connections are refused; an established connection fails readiness and no model request is sent",
  },
  {
    path: "ml/runtime/startup_validation.py",
    rules: ["HOSTED-RUNTIME-URL"],
    reason: "startup gate declares the hosted endpoints for the egress-denial probes; it never uses them as inference providers",
  },
  {
    path: "ml/src/aivo_ml/evals/serving_qualification.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "operator evaluation client of the governed model-serving gateway invoke route; synthetic qualification inputs only, no alternative application inference boundary",
  },
  {
    path: "ml/scripts/qualify_serving_candidate.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "operator-only qualification CLI measures token loss directly on evaluation-asset passages because the gateway has no loss endpoint; prompt generation still goes through the governed gateway",
  },
  {
    path: "ml/src/aivo_ml/evals/harness.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "evaluation-harness runner for the eval host's loopback vLLM endpoint (offline scorecards; never used in CI, never imported by an app or service)",
  },
  {
    path: "ml/distill/eval_model_serving.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "serving-path baseline harness driving the eval pod's LOOPBACK vLLM (127.0.0.1) inside the signed inference image for parity scorecards; offline evidence generation only, never imported by an app or service",
  },
  {
    path: "ml/distill/eval_suite_serving.py",
    rules: ["MODEL-RUNTIME-URL"],
    reason: "registry-bound edu-eval runner driving the eval pod's LOOPBACK vLLM (127.0.0.1) via eval_model_serving's helpers inside the signed inference image; offline evidence generation only, never imported by an app or service",
  },
  // ── apps/web: build-time tooling only ─────────────────────────────────
  {
    path: "apps/web/scripts/i18n/translate.ts",
    rules: ["HOSTED-SDK-IMPORT"],
    reason: "build-time UI-copy machine-translation tool (pnpm i18n:mt); not a runtime generation path, carries no learner data or AIVO model ids",
  },
  {
    path: "apps/web/package.json",
    rules: ["HOSTED-SDK-DEPENDENCY"],
    reason: "declares @anthropic-ai/sdk solely for scripts/i18n/translate.ts (build-time); the runtime Brain path has no SDK",
  },
];

export function allowlistEntryFor(rel, allowlist = ALLOWLIST) {
  return allowlist.filter((e) => (e.path.endsWith("/") ? rel.startsWith(e.path) : rel === e.path));
}

export function isExempt(rel, code, allowlist = ALLOWLIST) {
  return allowlistEntryFor(rel, allowlist).some((e) => e.rules.includes(code));
}

// ---------------------------------------------------------------------------
// Pure scanner — drives both the real tree and the self-test.
//   files:  Map<rel, content> (already filtered to the scan roots)
//   exists: (rel) => boolean
// ---------------------------------------------------------------------------
export function scanTree(files, exists, allowlist = ALLOWLIST, opts = {}) {
  const findings = [];
  const scopePresent = SCAN_ROOTS.some((r) => exists(r));
  if (!scopePresent) {
    findings.push({
      severity: "P0",
      code: "AUDIT-SCOPE-MISSING",
      file: SCAN_ROOTS.join(", "),
      line: 0,
      message: `none of ${SCAN_ROOTS.join("/, ")}/ exists under the audited root — the gate cannot look, so it fails closed`,
      evidence: "",
    });
  }

  for (const [rel, content] of files) {
    if (isManifestPath(rel)) {
      if (isExempt(rel, "HOSTED-SDK-DEPENDENCY", allowlist)) continue;
      for (const hit of manifestDeclarations(rel, content)) {
        findings.push({
          severity: "P1",
          code: "HOSTED-SDK-DEPENDENCY",
          file: rel,
          line: 0,
          message: `manifest declares hosted-provider SDK "${hit.name}" (${hit.section}) outside the allowlisted owners`,
          evidence: hit.name,
        });
      }
      continue;
    }
    if (!isSourcePath(rel)) continue;
    const lang = isPython(rel) ? "py" : "js";
    const lines = content.split("\n");
    for (const rule of RULES) {
      if (rule.lang !== "all" && rule.lang !== lang) continue;
      if (isExempt(rel, rule.code, allowlist)) continue;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const re of rule.patterns) {
          if (re.test(line)) {
            findings.push({
              severity: rule.severity,
              code: rule.code,
              file: rel,
              line: i + 1,
              message: rule.message,
              evidence: line.trim().slice(0, 200),
            });
            break;
          }
        }
      }
    }
  }

  // Stale exemptions fail closed (unless a tracked mission is removing the file).
  if (!opts.skipAllowlistCheck) {
    for (const entry of allowlist) {
      if (entry.path.endsWith("/")) continue;
      if (exists(entry.path)) continue;
      if (entry.optional || entry.pendingRemoval) continue;
      findings.push({
        severity: "P1",
        code: "ALLOWLIST-STALE",
        file: entry.path,
        line: 0,
        message: "allowlist names a file that no longer exists — remove the exemption",
        evidence: entry.reason,
      });
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Real-tree loader.
// ---------------------------------------------------------------------------
function walk(absDir, relDir, out) {
  let entries;
  try {
    entries = fs.readdirSync(absDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      walk(path.join(absDir, e.name), `${relDir}/${e.name}`, out);
    } else if (e.isFile()) {
      const rel = `${relDir}/${e.name}`;
      if (isManifestPath(rel) || isSourcePath(rel)) out.push(rel);
    }
  }
}

function loadTree(root) {
  const files = new Map();
  for (const scanRoot of SCAN_ROOTS) {
    const rels = [];
    walk(path.join(root, scanRoot), scanRoot, rels);
    for (const rel of rels) {
      try {
        files.set(rel, fs.readFileSync(path.join(root, rel), "utf8"));
      } catch {
        /* unreadable → not scannable; the exists() check covers allowlist staleness */
      }
    }
  }
  return files;
}

// ---------------------------------------------------------------------------
// Self-test (mutation-proof): planted violations must be caught, controls
// must pass, exemptions must be exact.
// ---------------------------------------------------------------------------
export function runSelfTest() {
  const problems = [];
  const detail = [];
  const existsAll = (rel) => SCAN_ROOTS.includes(rel) || SCAN_ROOTS.some((r) => rel.startsWith(`${r}/`));
  const expect = (name, findings, wantCode) => {
    const codes = new Set(findings.map((f) => f.code));
    if (wantCode === null) {
      if (findings.length) problems.push(`${name}: control flagged (${[...codes].join(",")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!codes.has(wantCode)) {
      problems.push(`${name}: expected ${wantCode}, got ${[...codes].join(",") || "none"}`);
    } else {
      detail.push(`ok  ${name}: ${wantCode} caught`);
    }
  };
  const one = (rel, content, allowlist = []) => scanTree(new Map([[rel, content]]), existsAll, allowlist, { skipAllowlistCheck: true });

  // HOSTED-SDK-IMPORT — JS/TS forms
  expect("ts-static-import", one("apps/web/src/server/brain/llm.ts", 'import Anthropic from "@anthropic-ai/sdk";\n'), "HOSTED-SDK-IMPORT");
  expect("ts-dynamic-import", one("apps/web/src/server/brain/llm.ts", 'const { default: Anthropic } = await import("@anthropic-ai/sdk");\n'), "HOSTED-SDK-IMPORT");
  expect("js-require", one("services/x-svc/src/gen.js", "const OpenAI = require('openai');\n"), "HOSTED-SDK-IMPORT");
  expect("ts-subpath-import", one("apps/mobile/src/ai.ts", 'import { x } from "openai/resources/chat";\n'), "HOSTED-SDK-IMPORT");
  expect("ts-google-genai", one("apps/mobile/src/ai.ts", 'import { GoogleGenerativeAI } from "@google/generative-ai";\n'), "HOSTED-SDK-IMPORT");
  // Shared packages the apps import are in scope — a hosted SDK hidden in a library is still a hosted SDK.
  expect("packages-shared-sdk-import", one("packages/shared-llm/src/client.ts", 'import OpenAI from "openai";\n'), "HOSTED-SDK-IMPORT");
  expect("packages-shared-dynamic-import", one("packages/tutor-kit/src/index.ts", 'const { Anthropic } = await import("@anthropic-ai/sdk");\n'), "HOSTED-SDK-IMPORT");
  // HOSTED-SDK-IMPORT — Python forms
  expect("py-import-litellm", one("services/brain-svc/src/brain_svc/x.py", "import litellm\n"), "HOSTED-SDK-IMPORT");
  expect("py-from-anthropic", one("services/brain-svc/src/brain_svc/x.py", "from anthropic import Anthropic\n"), "HOSTED-SDK-IMPORT");
  expect("py-import-openai", one("services/brain-svc/src/brain_svc/x.py", "import openai as oa\n"), "HOSTED-SDK-IMPORT");
  expect("py-google-genai", one("services/brain-svc/src/brain_svc/x.py", "from google import genai\n"), "HOSTED-SDK-IMPORT");
  // HOSTED-RUNTIME-URL
  expect("url-anthropic", one("apps/web/src/server/x.ts", 'fetch("https://api.anthropic.com/v1/messages")\n'), "HOSTED-RUNTIME-URL");
  expect("url-openai", one("services/x-svc/src/y.py", 'BASE = "https://api.openai.com/v1"\n'), "HOSTED-RUNTIME-URL");
  expect("url-gemini", one("services/x-svc/src/y.py", 'BASE = "https://generativelanguage.googleapis.com/v1beta"\n'), "HOSTED-RUNTIME-URL");
  // MODEL-RUNTIME-URL
  expect("runtime-chat-completions", one("apps/web/src/server/brain/llm.ts", "fetch(`${a.servingUrl}/v1/chat/completions`)\n"), "MODEL-RUNTIME-URL");
  expect("runtime-completions", one("apps/web/src/server/services/brain/personalization.ts", "fetchImpl(`${servingUrl.replace(/\\/$/, \"\")}/v1/completions`)\n"), "MODEL-RUNTIME-URL");
  expect("runtime-lora-env", one("apps/web/src/server/services/brain/personalization.ts", "const servingUrl = process.env.LORA_SERVING_URL;\n"), "MODEL-RUNTIME-URL");
  expect("runtime-vllm-env", one("services/x-svc/src/y.py", 'url = os.environ["VLLM_URL"]\n'), "MODEL-RUNTIME-URL");
  expect("runtime-gateway-invoke-elsewhere", one("services/tutor-svc/src/agent/x.ts", "await fetch(`${base}/api/model-serving/v1/${model}/invoke`)\n"), "MODEL-RUNTIME-URL");
  // ml/ is in scope: a runtime URL in a module WITHOUT an allowlist entry is a finding.
  expect("ml-runtime-url-unlisted", one("ml/src/aivo_ml/serve_direct.py", 'url = f"{host}/v1/chat/completions"\n'), "MODEL-RUNTIME-URL");
  expect("ml-hosted-sdk-import", one("ml/src/aivo_ml/train/judge.py", "import anthropic\n"), "HOSTED-SDK-IMPORT");
  expect("packages-runtime-url", one("packages/model-client/src/index.ts", "fetch(`${process.env.VLLM_URL}/v1/completions`)\n"), "MODEL-RUNTIME-URL");
  // HOSTED-SDK-DEPENDENCY
  expect("dep-package-json", one("apps/mobile/package.json", JSON.stringify({ dependencies: { "@anthropic-ai/sdk": "^1.0.0" } })), "HOSTED-SDK-DEPENDENCY");
  expect("dep-requirements", one("services/x-svc/requirements.txt", "fastapi==0.1\nlitellm>=1.0\n"), "HOSTED-SDK-DEPENDENCY");
  expect("dep-packages-package-json", one("packages/shared-llm/package.json", JSON.stringify({ dependencies: { openai: "^5.0.0" } })), "HOSTED-SDK-DEPENDENCY");
  expect("dep-ml-requirements", one("ml/requirements.txt", "torch==2.14\nanthropic>=0.5\n"), "HOSTED-SDK-DEPENDENCY");
  expect("dep-ml-pyproject", one("ml/pyproject.toml", '[project]\ndependencies = [\n"openai>=1",\n]\n'), "HOSTED-SDK-DEPENDENCY");
  // AUDIT-SCOPE-MISSING
  expect("scope-missing", scanTree(new Map(), () => false, [], { skipAllowlistCheck: true }), "AUDIT-SCOPE-MISSING");
  // ALLOWLIST-STALE
  expect(
    "allowlist-stale",
    scanTree(new Map(), existsAll, [{ path: "apps/web/src/gone.ts", rules: ["HOSTED-SDK-IMPORT"], reason: "x" }], {}),
    null,
  );
  expect(
    "allowlist-stale-missing",
    scanTree(new Map(), (rel) => rel === "apps", [{ path: "apps/web/src/gone.ts", rules: ["HOSTED-SDK-IMPORT"], reason: "x" }], {}),
    "ALLOWLIST-STALE",
  );
  expect(
    "allowlist-pending-removal-not-stale",
    scanTree(new Map(), (rel) => rel === "apps", [{ path: "services/brain-svc/src/x.py", rules: ["HOSTED-SDK-IMPORT"], reason: "x", pendingRemoval: "CC-07" }], {}),
    null,
  );

  // Controls — clean code, exempt code, test code, model-serving-svc runtime URLs.
  expect("control-clean-ts", one("apps/web/src/server/brain/llm.ts", 'import { brainGenerate } from "./aiSvcClient";\nconst url = `${base}/api/ai/brain/generate`;\n'), null);
  expect("control-clean-py", one("services/ai-svc/src/ai_svc/routes/brain_generate.py", "from ..services.routing_receipts import build_brain_attribution\n"), null);
  expect("control-model-name-string", one("services/ai-svc/src/ai_svc/x.py", 'MODEL = "anthropic/claude-opus-4-8"\n'), null);
  expect(
    "control-exempt-file-exempt-rule",
    one("services/ai-svc/src/ai_svc/services/llm_gateway.py", "import litellm\n", [{ path: "services/ai-svc/src/ai_svc/services/llm_gateway.py", rules: ["HOSTED-SDK-IMPORT"], reason: "x" }]),
    null,
  );
  expect(
    "exempt-file-other-rule-still-caught",
    one("services/ai-svc/src/ai_svc/services/llm_gateway.py", 'fetch("https://api.anthropic.com/v1")\n', [{ path: "services/ai-svc/src/ai_svc/services/llm_gateway.py", rules: ["HOSTED-SDK-IMPORT"], reason: "x" }]),
    "HOSTED-RUNTIME-URL",
  );
  expect("control-model-serving-runtime", one("services/model-serving-svc/src/model_serving_svc/routes/invoke.py", 'resp = await client.post(f"{runtime}/v1/completions")\n', [{ path: MODEL_SERVING_PREFIX, rules: ["MODEL-RUNTIME-URL"], reason: "x" }]), null);
  expect("control-test-file-excluded", one("apps/web/src/server/__tests__/x.test.ts", 'import Anthropic from "@anthropic-ai/sdk";\n'), null);
  expect("control-py-test-excluded", one("services/ai-svc/tests/test_x.py", "import litellm\n"), null);
  expect("control-ml-test-excluded", one("ml/tests/test_runtime.py", 'assert endpoint == "/v1/chat/completions"\n'), null);
  expect("control-packages-test-excluded", one("packages/contracts/src/binding.test.ts", 'const bad = "https://api.openai.com/v1/chat/completions";\n'), null);
  expect(
    "control-ml-allowlisted-runtime-adapter",
    one("ml/runtime/adapter.py", 'endpoint = "/v1/chat/completions"\n', [{ path: "ml/runtime/adapter.py", rules: ["MODEL-RUNTIME-URL"], reason: "x" }]),
    null,
  );
  expect(
    "ml-allowlisted-file-other-rule-still-caught",
    one("ml/runtime/adapter.py", "import openai\n", [{ path: "ml/runtime/adapter.py", rules: ["MODEL-RUNTIME-URL"], reason: "x" }]),
    "HOSTED-SDK-IMPORT",
  );
  for (const file of ["ml/runtime/smoke.py", "ml/runtime/startup_validation.py"]) {
    expect(`control-egress-probe:${file}`, one(file, 'host = "api.openai.com:443"\n', ALLOWLIST), null);
    expect(`egress-probe-sdk-refused:${file}`, one(file, "import openai\n", ALLOWLIST), "HOSTED-SDK-IMPORT");
    expect(`egress-probe-runtime-refused:${file}`, one(file, 'url = "/v1/completions"\n', ALLOWLIST), "MODEL-RUNTIME-URL");
  }
  for (const file of ["ml/src/aivo_ml/evals/serving_qualification.py", "ml/scripts/qualify_serving_candidate.py"]) {
    expect(`control-serving-evaluation:${file}`, one(file, 'url = "/v1/completions"\n', ALLOWLIST), null);
    expect(`serving-evaluation-sdk-refused:${file}`, one(file, "import openai\n", ALLOWLIST), "HOSTED-SDK-IMPORT");
    expect(`serving-evaluation-hosted-refused:${file}`, one(file, 'url = "https://api.openai.com/v1"\n', ALLOWLIST), "HOSTED-RUNTIME-URL");
  }
  expect("control-docs-not-scanned", one("apps/web/README.md", "https://api.anthropic.com\n"), null);
  expect("control-dep-clean", one("apps/mobile/package.json", JSON.stringify({ dependencies: { react: "19" } })), null);

  // Every rule class must be exercised by at least one planted case.
  const exercised = new Set(detail.filter((d) => d.includes("caught")).map((d) => d.split(": ")[1].split(" ")[0]));
  for (const code of ["HOSTED-SDK-IMPORT", "HOSTED-RUNTIME-URL", "MODEL-RUNTIME-URL", "HOSTED-SDK-DEPENDENCY", "ALLOWLIST-STALE", "AUDIT-SCOPE-MISSING"]) {
    if (!exercised.has(code)) problems.push(`self-test no longer proves ${code} can fire`);
  }
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function writeFindings(findings) {
  const sorted = [...findings].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: sorted,
    summary: {
      total: sorted.length,
      p0: sorted.filter((f) => f.severity === "P0").length,
      p1: sorted.filter((f) => f.severity === "P1").length,
    },
  };
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
    fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  } catch {
    /* an unwritable .sweep must not hide the verdict — stdout still carries it */
  }
  return doc;
}

function main() {
  const self = runSelfTest();
  if (SELF_TEST_ONLY) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "SELF-TEST PASS" : `SELF-TEST FAIL: ${self.problems.length} problem(s)`);
    process.exit(self.ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) {
      findings.push({
        severity: "P0",
        code: "SELF-TEST",
        file: `scripts/${SCRIPT_NAME}.mjs`,
        line: 0,
        message: `self-test failed — detector broken, gate fails closed: ${p}`,
        evidence: `run node scripts/${SCRIPT_NAME}.mjs --self-test`,
      });
    }
  }

  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
  const files = loadTree(ROOT);
  findings.push(...scanTree(files, exists));

  const pendingGone = ALLOWLIST.filter((e) => e.pendingRemoval && !e.path.endsWith("/") && !exists(e.path));
  const doc = writeFindings(findings);

  if (JSON_OUT) {
    console.log(JSON.stringify(doc, null, 2));
  } else {
    if (!QUIET) {
      console.log(`${SCRIPT_NAME}: scanned ${files.size} file(s) under ${SCAN_ROOTS.join(", ")} (root: ${ROOT})`);
      for (const e of pendingGone) console.log(`  info: allowlisted ${e.path} is gone (removal by ${e.pendingRemoval} landed)`);
    }
    for (const f of doc.findings) {
      console.log(`  [${f.severity}] ${f.code} ${f.file}${f.line ? `:${f.line}` : ""} — ${f.message}${f.evidence ? ` :: ${f.evidence}` : ""}`);
    }
    console.log(`${doc.summary.total === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total} p0=${doc.summary.p0} p1=${doc.summary.p1}`);
  }
  process.exit(doc.summary.total === 0 ? 0 : 1);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (invokedDirectly) main();
