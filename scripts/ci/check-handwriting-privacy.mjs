#!/usr/bin/env node
/**
 * check-handwriting-privacy.mjs
 *
 * Keeps children's handwriting inside Aivo (decision LJ-D6; privacy record
 * docs/privacy/handwriting.md; work item HW-L1-3).
 *
 * A static gate over the code and manifests that handle scratch-pad strokes.
 * It does not prove the absence of every leak; it catches the regressions that
 * matter most and fails closed when its own rules stop working.
 *
 * Findings (all P0, exit 1):
 *   reader-guard-missing     a guard in the owned reader slot is gone: the
 *                            in-cluster URL check, the refusal to follow
 *                            redirects, the proposal-only result, or the boot
 *                            failure for a half-configured reader.
 *   reader-request-widened   the request to the reader model carries a field
 *                            beyond schema, subject, locale and strokes, or
 *                            names a learner, tenant, prompt or answer.
 *   handwriting-config-unsafe a manifest turns the reader on without an
 *                            in-cluster model URL and a qualification id, sets
 *                            an unknown provider, or names a model URL outside
 *                            the cluster.
 *   stroke-data-in-sink      a log, error-report or analytics call in a
 *                            handwriting path is passed strokes, points or the
 *                            raw stroke columns. Counts (`.length`) and
 *                            payloads passed through sanitizeAnalyticsPayload
 *                            or describeSnapshot are allowed.
 *   hosted-path-touches-strokes ai-svc (which can route to a hosted model)
 *                            mentions strokes, or a tutor-svc file that calls
 *                            ai-svc does (comments aside).
 *   hosted-path-imports-ink  a tutor-svc file that calls ai-svc imports the
 *                            homework or kindergarten ink store. The
 *                            composition root (src/index.ts) wires both and is
 *                            held to the strokes rule only.
 *
 * Self-test: planted violations and clean controls go through the same rules on
 * every run; if a planted violation is missed or a clean control is flagged,
 * the gate fails. `--self-test` runs only that phase.
 *
 * Flags: --json · --quiet · --self-test
 * Exit: 1 on any finding or self-test failure, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
export const ROOT = path.resolve(path.dirname(__filename), "..", "..");

/** Source paths that handle learner strokes. Directories end with "/". */
export const HANDWRITING_PATHS = [
  "packages/scratch-pad/src/",
  "packages/learner-ui/src/CanvasInk.tsx",
  "apps/web/src/components/learner/scratch-pad/",
  "apps/web/src/components/learner/handwriting/",
  "apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx",
  "apps/web/src/components/learner/lesson-shell/HomeworkScratchpadOverlay.tsx",
  "apps/web/src/server/services/scratch-pad/",
  "apps/mobile/src/components/ScratchPadCanvasNative.tsx",
  "apps/mobile/src/components/homeworkJourney.tsx",
  "apps/mobile/src/components/handwriting/",
  "services/learning-svc/src/routes/scratch-pad.ts",
  "services/learning-svc/src/services/scratch-pad-recognizer.ts",
  "services/learning-svc/src/services/scratch-pad-store.ts",
  "services/learning-svc/src/lib/",
  "services/math-recognizer-svc/src/",
  "services/tutor-svc/src/lib/homework-ink.ts",
  "services/tutor-svc/src/lib/homework-turn-in.ts",
  "services/tutor-svc/src/lib/homework-work.ts",
  "services/tutor-svc/src/lib/k-artifact-storage.ts",
  "services/tutor-svc/src/routes/homework-work.ts",
  "services/tutor-svc/src/routes/kArtifacts.ts",
  "services/tutor-svc/src/routes/kLessons.ts",
];

/** Under services/learning-svc/src/lib/ only the scratch-pad files are in scope. */
const LIB_PREFIX = "services/learning-svc/src/lib/";

export const READER_FILE = "services/math-recognizer-svc/src/services/handwriting-provider.ts";
export const READER_BOOT_FILE = "services/math-recognizer-svc/src/index.ts";
export const HOSTED_SERVICE_DIR = "services/ai-svc/src/";
export const TUTOR_SVC_DIR = "services/tutor-svc/src/";
const TUTOR_SVC_ROOT = "services/tutor-svc/src/index.ts";
const MODEL_CLIENT_FILES = ["services/tutor-svc/src/lib/aiSvc.ts", "services/tutor-svc/src/lib/rai-gateway.ts"];
const MODEL_CLIENT_USE = /from\s+["'][^"']*\/(?:aiSvc|rai-gateway)(?:\.js)?["']|\bAI_SVC_URL\b/;
const INK_STORE_USE = /from\s+["'][^"']*\/(?:homework-ink|k-artifact-storage)(?:\.js)?["']|\bhomeworkWorkInks\b/;
export const MANIFEST_DIRS = ["infra/helm/", "infra/k8s/"];

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|mts|cjs)$/;
const TEST_FILE = /(__tests__|__mocks__|\.test\.|\.spec\.|\/tests?\/)/;

export const READER_GUARDS = [
  { token: "checkInClusterModelEndpoint(", what: "the in-cluster model URL check" },
  { token: 'redirect: "error"', what: "the refusal to follow redirects" },
  { token: "needsConfirmation: true", what: "the proposal-only result (needsConfirmation)" },
  { token: "usableForScoring: false", what: "the proposal-only result (usableForScoring)" },
];
export const BOOT_GUARD = { token: "handwritingBootProblems()", what: "the boot failure for a half-configured reader" };

export const ALLOWED_READER_REQUEST_KEYS = new Set(["schema", "subject", "locale", "strokes"]);
const FORBIDDEN_REQUEST_WORDS = /\b(learnerId|learner_id|tenantId|tenant_id|userId|prompt|expected\w*|answer\w*)\b/;

const SINK_RE = new RegExp(
  [
    String.raw`\bconsole\.(?:log|info|warn|error|debug|trace)\s*\(`,
    String.raw`\b(?:logger|log|request\.log|req\.log|reply\.log|app\.log|fastify\.log|server\.log|this\.log|this\.logger)\.(?:trace|debug|info|warn|error|fatal)\s*\(`,
    String.raw`\bSentry\.(?:captureMessage|captureException|addBreadcrumb|setContext|setExtras?)\s*\(`,
    String.raw`\b(?:track|trackEvent|captureEvent|emitAnalytics|logEvent)\s*\(`,
    String.raw`\banalytics\.\w+\s*\(`,
  ].join("|"),
  "g",
);
/**
 * A stroke-data reference used as a value: not a count (`.length`, `.size`), and
 * not an object key (`strokes: n` names a field; its value is checked on its own).
 */
const STROKE_WORD = /\b(strokes|points|strokes_json|payload_json|strokesJson|payloadJson)\b(?!\s*(?:\.length|\.size|Count\b|\??:))/;
const SAFE_WRAPPERS = /\b(sanitizeAnalyticsPayload|describeSnapshot)\s*\(/;

/* ------------------------------------------------------------------ */
/* Pure rules (exported for tests)                                     */
/* ------------------------------------------------------------------ */

/** Text from `start` to the parenthesis that closes the call opened at or after `start`. */
export function callArguments(text, start) {
  const open = text.indexOf("(", start);
  if (open < 0) return "";
  let depth = 0;
  let quote = null;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, i);
    }
  }
  return text.slice(open + 1);
}

/**
 * Blank out string literal text so words in log messages ("saved 3 strokes")
 * are not read as data. Template literal `${...}` expressions are kept.
 */
export function blankStrings(code) {
  let out = "";
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '"' || ch === "'") {
      out += ch;
      i += 1;
      while (i < code.length && code[i] !== ch && code[i] !== "\n") {
        if (code[i] === "\\") { out += "  "; i += 2; continue; }
        out += " ";
        i += 1;
      }
      if (i < code.length) { out += code[i]; i += 1; }
      continue;
    }
    if (ch === "`") {
      out += ch;
      i += 1;
      while (i < code.length && code[i] !== "`") {
        if (code[i] === "\\") { out += "  "; i += 2; continue; }
        if (code[i] === "$" && code[i + 1] === "{") {
          let depth = 0;
          while (i < code.length) {
            if (code[i] === "{") depth += 1;
            if (code[i] === "}") { depth -= 1; if (depth === 0) { out += "}"; i += 1; break; } }
            out += code[i];
            i += 1;
          }
          continue;
        }
        out += code[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      if (i < code.length) { out += code[i]; i += 1; }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/** stroke-data-in-sink findings for one source file. */
export function findStrokeSinks(relPath, text) {
  const findings = [];
  SINK_RE.lastIndex = 0;
  let m;
  while ((m = SINK_RE.exec(text)) !== null) {
    const args = callArguments(text, m.index);
    if (SAFE_WRAPPERS.test(args)) continue;
    const hit = STROKE_WORD.exec(blankStrings(args));
    if (!hit) continue;
    findings.push({
      code: "stroke-data-in-sink",
      file: relPath,
      line: lineOf(text, m.index),
      detail: `${m[0].replace(/\s*\($/, "")} is passed \`${hit[1]}\`; log or report counts only, or pass it through sanitizeAnalyticsPayload`,
    });
  }
  return findings;
}

/** reader-guard-missing and reader-request-widened findings. */
export function checkReader(readerText, bootText) {
  const findings = [];
  if (readerText == null) {
    return [{ code: "reader-guard-missing", file: READER_FILE, line: 0, detail: "the owned reader slot file is missing" }];
  }
  for (const guard of READER_GUARDS) {
    if (!readerText.includes(guard.token)) {
      findings.push({ code: "reader-guard-missing", file: READER_FILE, line: 0, detail: `${guard.what} (\`${guard.token}\`) is gone` });
    }
  }
  if (bootText == null || !bootText.includes(BOOT_GUARD.token)) {
    findings.push({ code: "reader-guard-missing", file: READER_BOOT_FILE, line: 0, detail: `${BOOT_GUARD.what} (\`${BOOT_GUARD.token}\`) is gone` });
  }
  const at = readerText.indexOf("body: JSON.stringify(");
  if (at < 0) {
    findings.push({ code: "reader-request-widened", file: READER_FILE, line: 0, detail: "cannot find the reader model request body; the gate cannot verify it" });
    return findings;
  }
  const literal = callArguments(readerText, at + "body: JSON.stringify".length);
  const keys = new Set();
  for (const k of literal.matchAll(/(?:^|[{,\s])([A-Za-z_]\w*)\s*:/g)) keys.add(k[1]);
  for (const k of literal.matchAll(/(?:^|[{,\s])([A-Za-z_]\w*)\s*(?=[,}\n])/g)) {
    // shorthand properties such as `{ strokes }`
    if (!/^(input|prepared|true|false|null)$/.test(k[1])) keys.add(k[1]);
  }
  const extra = [...keys].filter((k) => !ALLOWED_READER_REQUEST_KEYS.has(k) && !/^(HANDWRITING_REQUEST_SCHEMA)$/.test(k));
  if (extra.length > 0) {
    findings.push({ code: "reader-request-widened", file: READER_FILE, line: lineOf(readerText, at), detail: `the reader model request carries ${extra.map((k) => `\`${k}\``).join(", ")}` });
  }
  const word = FORBIDDEN_REQUEST_WORDS.exec(literal);
  if (word) {
    findings.push({ code: "reader-request-widened", file: READER_FILE, line: lineOf(readerText, at), detail: `the reader model request names \`${word[1]}\`` });
  }
  return findings;
}

/** True when `raw` is an http(s) URL whose host is a cluster-internal Service name. */
export function isInClusterUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost") return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return false;
  if (!host.includes(".")) return true;
  return host.endsWith(".svc") || host.endsWith(".svc.cluster.local");
}

function manifestValue(text, key) {
  const direct = new RegExp(String.raw`^\s*${key}\s*:\s*(.*)$`, "m").exec(text);
  if (direct) return unquote(direct[1]);
  const listed = new RegExp(String.raw`-\s*name\s*:\s*["']?${key}["']?\s*\n\s*value\s*:\s*(.*)`, "m").exec(text);
  if (listed) return unquote(listed[1]);
  return undefined;
}

function unquote(v) {
  return v.replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");
}

/** handwriting-config-unsafe findings for one manifest. */
export function checkManifest(relPath, text) {
  if (!/AIVO_HANDWRITING_/.test(text)) return [];
  const findings = [];
  const provider = manifestValue(text, "AIVO_HANDWRITING_PROVIDER");
  const url = manifestValue(text, "AIVO_HANDWRITING_MODEL_URL");
  const qualification = manifestValue(text, "AIVO_HANDWRITING_QUALIFICATION_ID");
  const add = (detail) => findings.push({ code: "handwriting-config-unsafe", file: relPath, line: 0, detail });
  if (provider !== undefined && provider !== "none" && provider !== "owned") {
    add(`AIVO_HANDWRITING_PROVIDER is "${provider}"; only "none" and "owned" exist`);
  }
  if (url !== undefined && url !== "" && !isInClusterUrl(url)) {
    add(`AIVO_HANDWRITING_MODEL_URL "${url}" is not a cluster-internal Service`);
  }
  if (provider === "owned") {
    if (!url) add('AIVO_HANDWRITING_PROVIDER is "owned" without AIVO_HANDWRITING_MODEL_URL');
    if (!qualification || /[<>]/.test(qualification)) {
      add('AIVO_HANDWRITING_PROVIDER is "owned" without a qualification id (AIVO_HANDWRITING_QUALIFICATION_ID)');
    }
  }
  return findings;
}

/** Remove line and block comments, leaving strings (and line numbers) intact. */
export function stripComments(code) {
  let out = "";
  let quote = null;
  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    if (quote) {
      out += ch;
      if (ch === "\\") { out += code[i + 1] ?? ""; i += 1; }
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; out += ch; continue; }
    if (ch === "/" && code[i + 1] === "/") {
      while (i < code.length && code[i] !== "\n") i += 1;
      out += "\n";
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      i += 2;
      while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) { if (code[i] === "\n") out += "\n"; i += 1; }
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

/** hosted-path-touches-strokes and hosted-path-imports-ink findings for one tutor-svc file. */
export function checkTutorModelPath(relPath, text) {
  const code = stripComments(text);
  if (!MODEL_CLIENT_FILES.includes(relPath) && !MODEL_CLIENT_USE.test(code)) return [];
  const findings = [];
  if (relPath !== TUTOR_SVC_ROOT) {
    const imp = INK_STORE_USE.exec(code);
    if (imp) {
      findings.push({ code: "hosted-path-imports-ink", file: relPath, line: lineOf(code, imp.index), detail: "this file calls ai-svc and must not read the homework or kindergarten ink store (LJ-D6)" });
    }
  }
  const m = /\bstrokes?\b/.exec(code);
  if (m) {
    findings.push({ code: "hosted-path-touches-strokes", file: relPath, line: lineOf(code, m.index), detail: "this file calls ai-svc and must never handle handwriting strokes (LJ-D6)" });
  }
  return findings;
}

/** hosted-path-touches-strokes findings for one ai-svc file. */
export function checkHostedService(relPath, text) {
  const m = /\bstrokes?\b/.exec(text);
  if (!m) return [];
  return [{ code: "hosted-path-touches-strokes", file: relPath, line: lineOf(text, m.index), detail: "ai-svc can route to a hosted model and must never handle handwriting strokes (LJ-D6)" }];
}

/* ------------------------------------------------------------------ */
/* Repository scan                                                     */
/* ------------------------------------------------------------------ */

function walk(dirAbs, out) {
  if (!fs.existsSync(dirAbs)) return out;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) continue;
    const abs = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
  return out;
}

function rel(root, abs) {
  return path.relative(root, abs).split(path.sep).join("/");
}

export function handwritingSourceFiles(root) {
  const files = new Set();
  for (const p of HANDWRITING_PATHS) {
    const abs = path.join(root, p);
    if (p.endsWith("/")) for (const f of walk(abs, [])) files.add(f);
    else if (fs.existsSync(abs)) files.add(abs);
  }
  return [...files]
    .map((f) => rel(root, f))
    .filter((f) => SOURCE_EXT.test(f) && !TEST_FILE.test(f))
    .filter((f) => !f.startsWith(LIB_PREFIX) || /scratch-pad/.test(f))
    .sort();
}

export function scanRepository(root = ROOT) {
  const read = (p) => (fs.existsSync(path.join(root, p)) ? fs.readFileSync(path.join(root, p), "utf8") : null);
  const findings = [];
  findings.push(...checkReader(read(READER_FILE), read(READER_BOOT_FILE)));
  for (const f of handwritingSourceFiles(root)) findings.push(...findStrokeSinks(f, read(f)));
  for (const dir of MANIFEST_DIRS) {
    for (const abs of walk(path.join(root, dir), [])) {
      if (!/\.ya?ml$/.test(abs)) continue;
      findings.push(...checkManifest(rel(root, abs), fs.readFileSync(abs, "utf8")));
    }
  }
  for (const abs of walk(path.join(root, HOSTED_SERVICE_DIR), [])) {
    if (!/\.py$/.test(abs)) continue;
    findings.push(...checkHostedService(rel(root, abs), fs.readFileSync(abs, "utf8")));
  }
  for (const abs of walk(path.join(root, TUTOR_SVC_DIR), [])) {
    const f = rel(root, abs);
    if (!SOURCE_EXT.test(f) || TEST_FILE.test(f)) continue;
    findings.push(...checkTutorModelPath(f, fs.readFileSync(abs, "utf8")));
  }
  return findings;
}

/* ------------------------------------------------------------------ */
/* Self-test                                                           */
/* ------------------------------------------------------------------ */

const GOOD_READER = `
export function checkInClusterModelEndpoint(raw) {}
const res = await fetchImpl(url, {
  method: "POST",
  redirect: "error",
  body: JSON.stringify({
    schema: HANDWRITING_REQUEST_SCHEMA,
    subject: input.subject ?? "math",
    ...(input.locale ? { locale: input.locale } : {}),
    strokes: prepared.strokes,
  }),
});
return { status: "proposed", needsConfirmation: true, usableForScoring: false };
`;
const GOOD_BOOT = "const handwritingProblems = handwritingBootProblems();";

export function selfTest() {
  const failures = [];
  const expect = (name, findings, wantCode) => {
    const got = findings.some((f) => f.code === wantCode);
    if (wantCode && !got) failures.push(`missed planted violation: ${name}`);
    if (!wantCode && findings.length > 0) failures.push(`flagged clean control: ${name} (${findings[0].detail})`);
  };
  expect("clean reader", checkReader(GOOD_READER, GOOD_BOOT), null);
  expect("redirects followed", checkReader(GOOD_READER.replace('redirect: "error",', ""), GOOD_BOOT), "reader-guard-missing");
  expect("boot guard removed", checkReader(GOOD_READER, "buildApp();"), "reader-guard-missing");
  expect(
    "learner id added to reader request",
    checkReader(GOOD_READER.replace("strokes: prepared.strokes,", "strokes: prepared.strokes,\n    learnerId: input.learnerId,"), GOOD_BOOT),
    "reader-request-widened",
  );
  expect(
    "expected answer added to reader request",
    checkReader(GOOD_READER.replace("strokes: prepared.strokes,", "strokes: prepared.strokes,\n    hint: input.expectedAnswer,"), GOOD_BOOT),
    "reader-request-widened",
  );
  expect("count in a log", findStrokeSinks("a.ts", "logger.info({ strokes: strokes.length });"), null);
  expect("sanitised analytics", findStrokeSinks("a.ts", "track('turn_in', sanitizeAnalyticsPayload({ strokes }));"), null);
  expect("stroke words in a log message", findStrokeSinks("a.ts", "logger.info({ pageId }, 'saved strokes and points');"), null);
  expect("strokes in a template expression", findStrokeSinks("a.ts", "console.warn(`bad ${JSON.stringify(page.strokes)}`);"), "stroke-data-in-sink");
  expect("strokes in a log", findStrokeSinks("a.ts", "request.log.info({ strokes: body.strokes }, 'got');"), "stroke-data-in-sink");
  expect("points in console", findStrokeSinks("a.ts", "console.log('pts', stroke.points)"), "stroke-data-in-sink");
  expect("strokes in Sentry", findStrokeSinks("a.ts", "Sentry.setContext('pad', { strokes: page.strokes })"), "stroke-data-in-sink");
  expect("multi-line sink", findStrokeSinks("a.ts", "logger.warn(\n  {\n    payload_json: row.payload_json,\n  },\n  'x',\n);"), "stroke-data-in-sink");
  expect("reader off", checkManifest("v.yaml", 'env:\n  AIVO_HANDWRITING_PROVIDER: "none"\n'), null);
  expect(
    "reader on, in cluster, qualified",
    checkManifest("v.yaml", 'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n  AIVO_HANDWRITING_MODEL_URL: "http://hw-reader.aivo.svc.cluster.local:8080/read"\n  AIVO_HANDWRITING_QUALIFICATION_ID: "hw-ink-eval-v2-abc123"\n'),
    null,
  );
  expect("reader on, public URL", checkManifest("v.yaml", 'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n  AIVO_HANDWRITING_MODEL_URL: "https://api.example.com/read"\n  AIVO_HANDWRITING_QUALIFICATION_ID: "q"\n'), "handwriting-config-unsafe");
  expect("reader on, no qualification", checkManifest("v.yaml", 'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n  AIVO_HANDWRITING_MODEL_URL: "http://hw-reader:8080"\n'), "handwriting-config-unsafe");
  expect("unknown provider", checkManifest("v.yaml", "env:\n  AIVO_HANDWRITING_PROVIDER: hosted\n"), "handwriting-config-unsafe");
  expect(
    "k8s env list, public URL",
    checkManifest("d.yaml", "env:\n  - name: AIVO_HANDWRITING_MODEL_URL\n    value: https://203.0.113.9/read\n"),
    "handwriting-config-unsafe",
  );
  expect("tutor-svc model caller, comment only", checkTutorModelPath("services/tutor-svc/src/routes/chat.ts", 'import { askAi } from "../lib/aiSvc.js";\n// never send strokes\n'), null);
  expect("tutor-svc model caller reads ink", checkTutorModelPath("services/tutor-svc/src/routes/chat.ts", 'import { askAi } from "../lib/aiSvc.js";\nimport { loadInk } from "../lib/homework-ink.js";\n'), "hosted-path-imports-ink");
  expect("tutor-svc model caller sends strokes", checkTutorModelPath("services/tutor-svc/src/routes/homework.ts", 'const url = env.AI_SVC_URL;\nawait post(url, { strokes: ink.strokes });\n'), "hosted-path-touches-strokes");
  expect("tutor-svc model client file", checkTutorModelPath("services/tutor-svc/src/lib/aiSvc.ts", "export function body(s) { return { strokes: s }; }\n"), "hosted-path-touches-strokes");
  expect("tutor-svc ink route without a model", checkTutorModelPath("services/tutor-svc/src/routes/homework-work.ts", 'import { saveInk } from "../lib/homework-ink.js";\nsaveInk({ strokes });\n'), null);
  expect("ai-svc clean", checkHostedService("x.py", "def read_homework_image(image): ...\n"), null);
  expect("ai-svc handles strokes", checkHostedService("x.py", "payload = {'strokes': strokes}\n"), "hosted-path-touches-strokes");
  return failures;
}

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/* ------------------------------------------------------------------ */

function main() {
  const args = new Set(process.argv.slice(2));
  const selfTestFailures = selfTest();
  const findings = args.has("--self-test") ? [] : scanRepository(ROOT);
  if (args.has("--json")) {
    process.stdout.write(`${JSON.stringify({ selfTestFailures, findings }, null, 2)}\n`);
  } else {
    for (const f of selfTestFailures) console.error(`SELF-TEST FAILED: ${f}`);
    for (const f of findings) console.error(`P0 ${f.code} ${f.file}${f.line ? `:${f.line}` : ""}: ${f.detail}`);
    if (!args.has("--quiet") && selfTestFailures.length === 0 && findings.length === 0) {
      console.log(
        args.has("--self-test")
          ? "check-handwriting-privacy: self-test passed"
          : `check-handwriting-privacy: no findings (${handwritingSourceFiles(ROOT).length} handwriting source files scanned)`,
      );
    }
  }
  process.exit(selfTestFailures.length > 0 || findings.length > 0 ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) main();
