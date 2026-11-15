#!/usr/bin/env node
/**
 * check-log-pii.mjs — log hygiene gate (SEC-3, red team 2026-11-04;
 * ported from the #374 branch d6a09508b as deferred item X19).
 *
 * 1. EMAILS IN LOG CALLS. Fails when a log call in any Node service
 *    (`services/<svc>/src`) or app (`apps/<app>/src`) passes an
 *    email-carrying value: `{ email }`, `email: normalizedEmail`,
 *    `user.email`, `${email}` in a template, or a recipient field
 *    (`{ to: payload.to }`, `{ to }`, `recipient`), … Log the user id, or
 *    `emailHash: emailLogHash(email)` (@aivo/security) when the address must
 *    correlate. Plain string literals (messages such as "invite email not
 *    sent") are not values and are ignored.
 * 2. DEBUG LOGGING IN DEPLOYED ENVIRONMENTS. Fails when a staging or
 *    production deploy file sets LOG_LEVEL to debug or trace (debug lines
 *    carry request bodies and identifiers; staging holds real fixture data).
 * 3. DEAD FASTIFY LOGGER (P1 review). Fails when a service that builds
 *    Fastify with `logger: false` writes through `req.log`, `request.log`,
 *    `reply.log`, `app.log` or `fastify.log` (a call, or the logger passed
 *    on as a value): with `logger: false` those are Fastify's no-op logger,
 *    so the line never reaches a deployed pod's log stream. Write through
 *    the service's @aivo/observability logger instead (identity-svc:
 *    `identityRouteLog`; family-svc, admin-svc, assessment-svc and
 *    status-page-svc: `<svc>RouteLog` in src/lib/route-log.ts). Services not
 *    yet moved are pinned per file in DEAD_LOGGER_BASELINE: a file may only
 *    go down, and a stale (too high) entry fails too, so the list shrinks.
 *
 * Log calls are `<x>.log.<level>(…)`, `logger.<level>(…)`, `log.<level>(…)`
 * and `console.<level>(…)`; arguments are read with balanced parentheses so
 * multi-line calls count. Tests (`__tests__`, `*.test.ts`) are not scanned.
 * Audit rows (`logAuditEvent`, `appendAuditEvent`, …) are not log calls and
 * are not matched: what an audit row records is governed by the audit-trail
 * gate, not this one.
 *
 * Usage: node scripts/ci/check-log-pii.mjs
 * Exit: 0 clean, 1 findings.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(__dirname, "..", "..");

/**
 * Every `services/<svc>/src` and `apps/<app>/src` directory. The original
 * gate covered admin-svc and identity-svc only; X19 widened it so that no
 * service logs a raw email address (the rest of the tree was clean when the
 * gate was widened, so nothing is exempt).
 */
export function scannedRoots(repoRoot = REPO_ROOT) {
  const roots = [];
  for (const top of ["services", "apps"]) {
    const base = join(repoRoot, top);
    if (!existsSync(base)) continue;
    for (const name of readdirSync(base).sort()) {
      if (existsSync(join(base, name, "src"))) roots.push(`${top}/${name}/src`);
    }
  }
  return roots;
}

export const SCANNED_SERVICES = scannedRoots();

export const DEPLOY_LOG_LEVEL_FILES = [
  "infra/helm/aivo-service/values-staging.yaml",
  "infra/helm/aivo-service/values-production.yaml",
  "infra/helm/aivo-service/values.yaml",
  "infra/helm/values/hetzner.yaml",
  "infra/k8s/web/overlays/staging/kustomization.yaml",
  "infra/k8s/web/overlays/production/kustomization.yaml",
  "infra/k8s/overlays/hetzner/kustomization.yaml",
];

// Any receiver whose last segment is `log`/`logger` or ends in `Log`/`Logger`
// (`req.log`, `this.logger`, `rosterLogger`, `adminLoginLog`, …) or is
// `console`. The named-logger forms were missed before the X19 review.
const LOG_CALLEE = /(?:^|\.)(?:console|_?log|_?logger|[A-Za-z_$][\w$]*(?:Log|Logger))$/;
// Optional chaining counts (`req.log?.warn?.(…)`, P1 review): the first
// version of this pattern required plain `.`, so every optional-chained log
// call was unscanned, two of them logging a raw staff address.
const LOG_CALL =
  /\b([A-Za-z_$][\w$]*(?:\s*\??\.\s*[A-Za-z_$][\w$]*)*)\s*\??\.\s*(info|warn|error|debug|trace|fatal|log)\s*(?:\?\.)?\s*\(/g;

/** Redaction helpers whose argument may be an email. */
const REDACTORS = /\b(?:emailLogHash|hashAddress|maskEmail)\s*\(/g;

/** Identifiers that mention email but carry no address. */
const ALLOWED_IDENTIFIERS = new Set(
  [
    "emailHash",
    "emailHashes",
    "emailDomain",
    "emailVerified",
    "emailVerifiedAt",
    "hasEmail",
    "emailSent",
    "emailEnabled",
    "emailStatus",
    "emailKind",
    "emailType",
    "emailProvider",
    "emailTemplate",
    "emailCount",
    "emailMasked",
    "emailLogHash",
  ].map((s) => s.toLowerCase()),
);

/** Index just past the `)` that closes the `(` at `open`; string/comment aware. */
function closeParen(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i);
      i = nl < 0 ? src.length : nl;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      i = src.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i + 1;
  }
  return src.length;
}

/**
 * Value text of a log call's arguments: comments and plain string literals
 * removed, template literals reduced to their `${…}` expressions, redactor
 * calls replaced by a placeholder.
 */
export function argumentValueText(args) {
  let out = "";
  for (let i = 0; i < args.length; i++) {
    const c = args[i];
    if (c === "/" && args[i + 1] === "/") {
      const nl = args.indexOf("\n", i);
      i = nl < 0 ? args.length : nl;
      continue;
    }
    if (c === "/" && args[i + 1] === "*") {
      i = args.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      for (i++; i < args.length && args[i] !== c; i++) if (args[i] === "\\") i++;
      out += '""';
      continue;
    }
    if (c === "`") {
      for (i++; i < args.length && args[i] !== "`"; i++) {
        if (args[i] === "\\") {
          i++;
          continue;
        }
        if (args[i] === "$" && args[i + 1] === "{") {
          const end = closeBrace(args, i + 1);
          out += ` ${args.slice(i + 2, end)} `;
          i = end;
        }
      }
      continue;
    }
    out += c;
  }
  // Replace each redactor call (with its balanced argument list) by a placeholder.
  let redacted = "";
  let last = 0;
  for (const m of out.matchAll(REDACTORS)) {
    if (m.index < last) continue;
    const open = m.index + m[0].length - 1;
    redacted += out.slice(last, m.index) + "REDACTED";
    last = closeParen(out, open);
  }
  return redacted + out.slice(last);
}

function closeBrace(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return s.length;
}

/** Source with comments blanked (newlines kept, so line numbers hold); string-aware. */
export function blankComments(src) {
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") {
        out += " ";
        i++;
      }
      if (i < src.length) out += "\n";
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? src.length : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop - 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j;
      continue;
    }
    out += c;
  }
  return out;
}

/**
 * Recipient-address fields (X19 review): a mailer's address is usually named
 * `to` or `recipient`, not `email` (`{ to: payload.to }`, `{ to }`), and the
 * first version of this gate let 20 such lines through. A `to` / `recipient`
 * key is flagged when it is shorthand (`{ to }`) or its value is a member
 * read (`payload.to`, `s.target`); an identifier value (`to: desiredStatus`,
 * a state transition) and an id or count (`recipient: r.userId`,
 * `recipients.length`) are not addresses and pass.
 */
const RECIPIENT_KEY = /(?:^|[{,])\s*(to|recipient|toAddress|recipientAddress)\s*([:,}])/g;
const NON_ADDRESS_VALUE = /(?:\.|^)(?:id|[A-Za-z_$][\w$]*Id|length|count|size)$/;

export function recipientIdentifier(values) {
  for (const m of values.matchAll(RECIPIENT_KEY)) {
    if (m[2] !== ":") return m[1]; // shorthand `{ to }`
    const rest = values.slice(m.index + m[0].length);
    const value = rest.slice(0, rest.search(/[,}]|$/)).trim().replace(/\?\./g, ".");
    if (value.includes(".") && !NON_ADDRESS_VALUE.test(value)) return m[1];
  }
  return null;
}

/** Findings for one source file: [{ line, identifier, snippet }]. */
export function findEmailLogViolations(rawSrc) {
  const src = blankComments(rawSrc);
  const findings = [];
  for (const m of src.matchAll(LOG_CALL)) {
    const callee = m[1].replace(/\s+/g, "").replace(/\?\./g, ".");
    if (!LOG_CALLEE.test(callee)) continue;
    const open = m.index + m[0].length - 1;
    const end = closeParen(src, open);
    const args = src.slice(open + 1, end - 1);
    const values = argumentValueText(args);
    const recipient = recipientIdentifier(values);
    if (recipient) {
      findings.push({
        line: src.slice(0, m.index).split("\n").length,
        identifier: recipient,
        snippet: `${callee}.${m[2]}(${args.replace(/\s+/g, " ").trim().slice(0, 120)})`,
      });
      continue;
    }
    for (const id of values.matchAll(/[A-Za-z_$][\w$]*/g)) {
      const name = id[0];
      if (!/email/i.test(name) || ALLOWED_IDENTIFIERS.has(name.toLowerCase())) continue;
      findings.push({
        line: src.slice(0, m.index).split("\n").length,
        identifier: name,
        snippet: `${callee}.${m[2]}(${args.replace(/\s+/g, " ").trim().slice(0, 120)})`,
      });
      break; // one finding per call is enough
    }
  }
  return findings;
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (["node_modules", "__tests__", "__mocks__", "dist", ".venv", ".next"].includes(name)) continue;
      walk(p, out);
    } else if (/\.(ts|tsx|mts|js|jsx|mjs)$/.test(name) && !/\.(test|spec)\.(ts|tsx|mts|js|jsx|mjs)$/.test(name) && !name.endsWith(".d.ts")) {
      out.push(p);
    }
  }
  return out;
}

export function scanServices(repoRoot = REPO_ROOT, roots = SCANNED_SERVICES) {
  const findings = [];
  for (const root of roots) {
    for (const file of walk(join(repoRoot, root))) {
      for (const f of findEmailLogViolations(readFileSync(file, "utf8"))) {
        findings.push({ file: relative(repoRoot, file), ...f });
      }
    }
  }
  return findings;
}

/** LOG_LEVEL debug/trace in a staging/production deploy file. */
export function findDebugLogLevels(text) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*#/.test(line)) return;
    if (/\bLOG_LEVEL\s*[:=]\s*["']?(debug|trace)\b/i.test(line)) out.push({ line: i + 1, text: line.trim() });
  });
  return out;
}

export function scanDeployLogLevels(repoRoot = REPO_ROOT, files = DEPLOY_LOG_LEVEL_FILES) {
  const findings = [];
  for (const f of files) {
    const p = join(repoRoot, f);
    if (!existsSync(p)) continue;
    for (const hit of findDebugLogLevels(readFileSync(p, "utf8"))) findings.push({ file: f, ...hit });
  }
  return findings;
}

// ── 3. Dead Fastify logger ────────────────────────────────────────────────

/** `Fastify({ … logger: false … })` in a service's own source. */
const FASTIFY_LOGGER_FALSE = /\b[Ff]astify\s*\(\s*\{[^)]*?\blogger\s*:\s*false\b/;

/** A use of the Fastify request / instance logger (call or value). */
const DEAD_LOG_USE =
  /(?:\(\s*(?:_?req|request|reply|app|fastify)\s+as\s+[A-Za-z_$][\w$<>]*\s*\)|(?<![\w$])(?:_?req|request|reply|app|fastify))\s*\??\.\s*log\b/g;

/**
 * Per-file count of dead-logger uses in services outside lane P1 that were
 * not moved yet (2026-11-15). Owners: the service lanes. An entry may only
 * go down; remove it when it reaches 0.
 */
export const DEAD_LOGGER_BASELINE = {
  "services/admin-svc/src/routes/support.ts": 1,  // lane M (support console)
  "services/billing-svc/src/routes/admin-subscriptions.ts": 2,
  "services/billing-svc/src/routes/apple-iap.ts": 1,
  "services/billing-svc/src/routes/entitlement-preview.ts": 1,
  "services/billing-svc/src/routes/ops-recovery.ts": 1,
  "services/billing-svc/src/routes/plans.ts": 3,
  "services/billing-svc/src/routes/price-campaigns.ts": 9,
  "services/billing-svc/src/routes/seats.ts": 1,
  "services/billing-svc/src/routes/test-helpers.ts": 3,
  "services/billing-svc/src/routes/webhooks.ts": 9,
  "services/comms-svc/src/lib/audit.ts": 1,
  "services/comms-svc/src/routes/inbox-stream.ts": 1,
  "services/comms-svc/src/routes/messages.ts": 1,
  "services/data-governance-svc/src/routes/deletion-requests.ts": 3,
  "services/data-governance-svc/src/routes/dsar/index.ts": 6,
  "services/data-governance-svc/src/routes/privacy-execution.ts": 1,
  "services/engagement-svc/src/auth.ts": 1,
  "services/engagement-svc/src/lib/audit.ts": 1,
  "services/engagement-svc/src/routes/cohort-outcomes.ts": 1,
  "services/engagement-svc/src/routes/levels.ts": 1,
  "services/homework-svc/src/lib/audit.ts": 2,
  "services/homework-svc/src/lib/session-store.ts": 1,
  "services/homework-svc/src/routes/homework-sessions.ts": 1,
  "services/homework-svc/src/server.ts": 1,
  "services/iep-svc/src/index.ts": 4,
  "services/iep-svc/src/lib/audit.ts": 1,
  "services/iep-svc/src/routes/agent.ts": 1,
  "services/iep-svc/src/routes/consents.ts": 1,
  "services/iep-svc/src/routes/health.ts": 1,
  "services/iep-svc/src/routes/idea-events.ts": 2,
  "services/iep-svc/src/routes/meetings.ts": 1,
  "services/iep-svc/src/routes/notices.ts": 2,
  "services/iep-svc/src/routes/plans.ts": 2,
  "services/iep-svc/src/routes/read-models.ts": 3,
  "services/iep-svc/src/routes/recommendations.ts": 1,
  "services/iep-svc/src/routes/responsibilities.ts": 1,
  "services/iep-svc/src/routes/signatures.ts": 1,
  "services/iep-svc/src/routes/versions.ts": 3,
  "services/integration-svc/src/routes/classroom-sync.ts": 2,
  "services/integration-svc/src/routes/connectors.ts": 5,
  "services/integration-svc/src/routes/lti-dynamic-registration.ts": 4,
  "services/integration-svc/src/routes/lti.ts": 30,
  "services/integration-svc/src/routes/platform-integrations.ts": 2,
  "services/integration-svc/src/routes/provider-registry.ts": 1,
  "services/integration-svc/src/routes/sis.ts": 2,
  "services/learning-svc/src/index.ts": 11,
  "services/learning-svc/src/lib/audit.ts": 1,
  "services/learning-svc/src/lib/tenant.ts": 3,
  "services/learning-svc/src/routes/adaptive.ts": 4,
  "services/learning-svc/src/routes/adult-oversight.ts": 9,
  "services/learning-svc/src/routes/assignments.ts": 1,
  "services/learning-svc/src/routes/concepts.ts": 1,
  "services/learning-svc/src/routes/content-reviews.ts": 2,
  "services/learning-svc/src/routes/holiday-items.ts": 1,
  "services/learning-svc/src/routes/lesson-shell-explanations.ts": 1,
  "services/learning-svc/src/routes/lesson-shell-supports.ts": 1,
  "services/learning-svc/src/routes/lesson-shell.ts": 95,
  "services/learning-svc/src/routes/mission.ts": 4,
  "services/learning-svc/src/routes/portfolio.ts": 1,
  "services/learning-svc/src/routes/projects.ts": 1,
  "services/learning-svc/src/routes/sessions.ts": 27,
  "services/learning-svc/src/routes/surfaces.ts": 1,
  "services/learning-svc/src/routes/test-helpers.ts": 6,
  "services/problem-session-svc/src/routes/sessions.ts": 2,
  "services/problem-session-svc/src/server.ts": 2,
  "services/recommendation-svc/src/routes/candidates.ts": 2,
  "services/recommendation-svc/src/routes/internal-evidence-corrections.ts": 1,
  "services/recommendation-svc/src/routes/internal-rebaseline-requests.ts": 2,
  "services/recommendation-svc/src/routes/internal-transfer-trials.ts": 2,
  "services/recommendation-svc/src/routes/propose.ts": 1,
  "services/recommendation-svc/src/routes/recommendations.ts": 2,
  "services/recommendation-svc/src/routes/support-cases.ts": 1,
  "services/recommendation-svc/src/server.ts": 8,
  "services/reports-svc/src/routes/role-exports.ts": 4,
  "services/reports-svc/src/server.ts": 2,
  "services/research-svc/src/lib/audit.ts": 1,
  "services/responsible-ai-svc/src/lib/audit.ts": 2,
  "services/responsible-ai-svc/src/lib/registry-audit.ts": 2,
  "services/speech-eval-svc/src/routes/attempts.ts": 2,
  "services/speech-eval-svc/src/routes/evaluate.ts": 4,
  "services/subject-brain-svc/src/routes/subject-context.ts": 1,
  "services/tutor-svc/src/index.ts": 3,
  "services/tutor-svc/src/lib/audit.ts": 1,
  "services/tutor-svc/src/lib/rai-gateway.ts": 1,
  "services/tutor-svc/src/lib/scope.ts": 4,
  "services/tutor-svc/src/lib/tenant.ts": 1,
  "services/tutor-svc/src/routes/agentOps.ts": 6,
  "services/tutor-svc/src/routes/agentSession.ts": 6,
  "services/tutor-svc/src/routes/chat.ts": 1,
  "services/tutor-svc/src/routes/internalCodeRuns.ts": 1,
  "services/tutor-svc/src/routes/kLessons.ts": 1,
  "services/tutor-svc/src/routes/speechBuddy.ts": 1,
  "services/tutor-svc/src/routes/test-helpers.ts": 2,
  "services/tutor-svc/src/routes/tutorSession.ts": 5,
  "services/tutor-svc/src/routes/tutorSurface.ts": 3,
};

/** Source with comments and string / template literal bodies blanked (line numbers kept). */
export function blankCommentsAndStrings(src) {
  const noComments = blankComments(src);
  let out = "";
  for (let i = 0; i < noComments.length; i++) {
    const c = noComments[i];
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < noComments.length && noComments[j] !== c) j += noComments[j] === "\\" ? 2 : 1;
      out += c + noComments.slice(i + 1, j).replace(/[^\n]/g, " ") + (j < noComments.length ? c : "");
      i = j;
      continue;
    }
    out += c;
  }
  return out;
}

/** True when a service source file builds Fastify with `logger: false`. */
export function buildsFastifyWithoutLogger(src) {
  return FASTIFY_LOGGER_FALSE.test(blankComments(src));
}

/** Uses of the no-op Fastify logger in one file: [{ line, snippet }]. */
export function findDeadLoggerUses(rawSrc) {
  const src = blankCommentsAndStrings(rawSrc);
  const lines = rawSrc.split("\n");
  const out = [];
  for (const m of src.matchAll(DEAD_LOG_USE)) {
    const line = src.slice(0, m.index).split("\n").length;
    out.push({ line, snippet: lines[line - 1].trim().slice(0, 140) });
  }
  return out;
}

/**
 * Dead-logger findings for every `services/<svc>/src` root whose source
 * builds Fastify with `logger: false`, minus the per-file baseline.
 * Returns { findings: [{ file, line, snippet }], stale: [{ file, pinned, actual }] }.
 */
export function scanDeadLoggers(repoRoot = REPO_ROOT, baseline = DEAD_LOGGER_BASELINE) {
  const findings = [];
  const counts = new Map();
  const roots = scannedRoots(repoRoot).filter((r) => r.startsWith("services/"));
  for (const root of roots) {
    const files = walk(join(repoRoot, root));
    const sources = files.map((f) => [f, readFileSync(f, "utf8")]);
    if (!sources.some(([, src]) => buildsFastifyWithoutLogger(src))) continue;
    for (const [file, src] of sources) {
      const rel = relative(repoRoot, file);
      const uses = findDeadLoggerUses(src);
      if (!uses.length) continue;
      counts.set(rel, uses.length);
      const pinned = baseline[rel] ?? 0;
      if (uses.length > pinned) for (const u of uses) findings.push({ file: rel, ...u, pinned });
    }
  }
  const stale = [];
  for (const [file, pinned] of Object.entries(baseline)) {
    const actual = counts.get(file) ?? 0;
    if (actual < pinned) stale.push({ file, pinned, actual });
  }
  return { findings, stale };
}

function main() {
  const emails = scanServices();
  const levels = scanDeployLogLevels();
  const dead = scanDeadLoggers();
  for (const f of emails) {
    console.log(`::error file=${f.file},line=${f.line}::log call passes an email value (${f.identifier}) — log the user id or emailHash: emailLogHash(...)`);
    console.log(`  ${f.file}:${f.line}  ${f.snippet}`);
  }
  for (const f of levels) {
    console.log(`::error file=${f.file},line=${f.line}::deployed LOG_LEVEL must not be debug/trace (${f.text})`);
  }
  for (const f of dead.findings) {
    console.log(
      `::error file=${f.file},line=${f.line}::this service builds Fastify with logger: false, so this logger is a no-op in deployed pods — log through the service's @aivo/observability logger (src/lib/route-log.ts)`,
    );
    console.log(`  ${f.file}:${f.line}  ${f.snippet}${f.pinned ? ` (file pinned at ${f.pinned})` : ""}`);
  }
  for (const f of dead.stale) {
    console.log(`::error file=${f.file}::DEAD_LOGGER_BASELINE pins ${f.pinned} dead-logger uses but the file has ${f.actual}: lower the entry (remove it at 0)`);
  }
  const deadCount = dead.findings.length + dead.stale.length;
  if (emails.length || levels.length || deadCount) {
    console.log(
      `FAIL: ${emails.length} email log value(s), ${levels.length} debug log level(s), ${deadCount} dead Fastify logger finding(s)`,
    );
    process.exit(1);
  }
  console.log(
    `PASS: no email values in log calls under ${SCANNED_SERVICES.length} service and app source roots; no debug/trace LOG_LEVEL in deploy files; no unpinned no-op Fastify logger use in services built with logger: false`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
