#!/usr/bin/env node
/**
 * check-audit-trail.mjs
 *
 * Audit-emission auditor for mutating HTTP routes. Every POST/PUT/PATCH/DELETE
 * handler in services/<svc>/src/routes/**.ts and apps/web/src/app/api/**
 * /route.ts is inspected for an audit-event emission call.
 *
 * Why this matters: hash-chained `audit_events` / `admin_audit_log` /
 * `district_activity_log` rows are how we prove WHO did WHAT in compliance
 * dashboards (SOC2 / FERPA / COPPA evidence). A mutating route that silently
 * skips its audit emit will make tamper-evidence and admin activity feeds
 * incomplete and is a non-starter for the trust review.
 *
 * Detection — accepted emit shapes (any of these in the handler body or via
 * a helper call defined in the same file passes the audit-emit check):
 *   - auditClient.* / new AuditClient(...)
 *   - auditLog(...) / appendAudit(...) / logAuditEvent(...)
 *   - audit.emit(...) / audit.write(...) / audit.append(...)
 *   - recordAudit(...) / writeAudit(...)
 *   - emit<X>Audit(...)  — billing/tutor/comms/admin/etc service-specific
 *     emitters (e.g. emitBillingAudit, emitCommsAudit, emitTutorAudit)
 *   - AuditTrail.write(...) / AuditEvent.create(...)
 *   - outbox.audit(...) / outbox.emit("audit", ...) / outbox.publish("audit"
 *   - audited(...) Fastify route-option wrapper (tenant-svc/audit-client)
 *
 * Severity:
 *   P0 — Sensitive route (billing / subscription / invitation / consent /
 *        mfa / impersonation / sso / scim / dsar / retention / role-grant /
 *        access-grant / tenant / school / classroom roster / user PII edit)
 *        has NO audit emit. These are the compliance-must-have surfaces.
 *   P2 — Mutating-but-not-sensitive route with no audit emit.
 *
 * Scope:
 *   services/<svc>/src/routes/**.ts         (Fastify / Hono / Express handlers)
 *   apps/web/src/app/api/** /route.ts       (Next.js BFF route handlers)
 *
 * Conventions: see scripts/check-rbac-audit.mjs for the in-repo style this
 * script extends (plain ESM, node-only, deterministic output).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    omit the leading scan banner
 *
 * Exit codes: 1 if any P0/P1 finding, 0 otherwise.
 *
 * Always writes machine-readable findings to .sweep/findings-audit-trail.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-audit-trail";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-audit-trail.json");

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects we WANT flagged.
// ---------------------------------------------------------------------------

// Whole files exempt from audit-emit detection. Use only for routes that
// don't materially mutate user-visible state OR for routes whose audit is
// emitted asynchronously by a downstream consumer (a queue worker, a CDC
// stream, etc.) that we can't statically detect.
const ALLOW_PATH_SUFFIXES = [
  // Liveness/readiness probes — never written-to.
  "/routes/health.ts",
  "/routes/healthz.ts",
  // Public webhook receivers — they ingest events that ARE the audit log
  // already (Stripe/Postmark/Twilio-signed callbacks). The transformed
  // outcome is audited by the downstream handlers (subscription updates,
  // bounce processing).
  "services/billing-svc/src/routes/webhooks.ts",
  "services/comms-svc/src/routes/webhook-email-events.ts",
  // Test-mode-only helpers (registration guarded by NODE_ENV != production
  // and ADMIN_TEST_MODE=1). These are e2e fixtures that never run in prod.
  "services/admin-svc/src/routes/test-helpers.ts",
  "services/billing-svc/src/routes/test-helpers.ts",
  "services/identity-svc/src/routes/test-helpers.ts",
  // Cron-driven internal-jobs proxies — they fire other jobs that themselves
  // emit audit; the runner is just a thin trigger.
  "services/admin-svc/src/routes/internal-jobs.ts",
  "services/billing-svc/src/routes/internal-jobs.ts",
  "services/admin-svc/src/routes/jobs.ts",
];

// Specific route-path substrings to skip — public-by-design unauthenticated
// surfaces that don't have an actor identity to attribute the audit to.
const ALLOW_ROUTE_SUBSTRINGS = [
  "/api/health",
  "/api/healthz",
  "/api/statuspage/rss",       // public RSS feed
  "/api/statuspage/public",    // public status JSON
  "/api/comms/public/",        // newsletter / contact / demo-request receivers
  "/api/admin-svc/leads",      // sales lead form receiver (audited by the marketing inbox)
  "/api/admin-svc/newsletter", // newsletter signup (audited via comms-svc)
  "/api/auth/refresh",         // refresh-token exchange; audited by identity-svc internally
  "/api/auth/logout",          // logout invalidates session; no audit needed at this layer
  "/api/auth/forgot-password", // pre-auth flow
  "/api/auth/send-verification-email",
  "/.well-known/",
];

// ---------------------------------------------------------------------------
// Sensitive route classifier — these MUST emit audit (compliance-required).
// Match against the URL path string. Order matters only in that ALL matching
// patterns mark a route as sensitive; the first matching label is used in the
// finding message.
// ---------------------------------------------------------------------------
const SENSITIVE_PATTERNS = [
  { label: "billing", re: /\/billing\b|\/billing-coupons\b|\/coupons\b|\/subscription/i },
  { label: "subscription", re: /\/subscription/i },
  { label: "invitation", re: /\/invite|\/invitation|\/invites\b/i },
  { label: "consent", re: /\/consent|\/coppa|\/parental-consent/i },
  { label: "mfa", re: /\/mfa\b|\/two-factor|\/2fa\b|\/step-up\b/i },
  { label: "impersonation", re: /\/impersonate|\/impersonation/i },
  { label: "sso", re: /\/sso\b|\/saml\b|\/oidc\b|\/oauth\b/i },
  { label: "scim", re: /\/scim\b/i },
  { label: "dsar", re: /\/dsar\b|\/data-rights|\/data-subject|\/exports\/parent|\/exports\b/i },
  { label: "retention", re: /\/retention\b|\/deletion-requests?/i },
  { label: "role-grant", re: /\/role-grants?\b|\/roles\/grants?\b|\/role\/grants?\b/i },
  { label: "access-grant", re: /\/access\/grants?\b|\/access-grants?\b|\/learner-access-grants?\b/i },
  { label: "tenant", re: /\/tenants?\b/i },
  { label: "school", re: /\/schools?\b/i },
  { label: "district", re: /\/districts?\b/i },
  // Classroom *roster* mutations — POST/PUT/PATCH/DELETE under
  // /classrooms/:id/roster or /admin/classrooms/:id/learners
  { label: "classroom-roster", re: /\/classrooms?\b.*\/(roster|learners?|teachers?|co-?teachers?)\b/i },
  // User PII edits — `/users/:id` PATCH/PUT, `/parents/:id`, profile edits.
  { label: "user-pii", re: /\/users?\b\/(?!login|register|me\b|verify|refresh|logout|password|forgot)/i },
  { label: "parent-pii", re: /\/parents?\b\/[^/]+/i },
  // Other compliance-flagged surfaces.
  { label: "evidence", re: /\/evidence\b|\/iep\/.*evidence/i },
  { label: "approval", re: /\/approvals?\b|\/approve\b|\/decline\b|\/reject\b/i },
  { label: "publish", re: /\/publish\b|\/unpublish\b/i },
  { label: "pwn", re: /\/pwn\b|\/prior-written-notice\b/i },
  { label: "signature", re: /\/signatures?\b|\/sign\b/i },
];

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
const SCAN_ROUTE_ROOTS = [
  { kind: "service-route", root: "services" },
  { kind: "next-route", root: "apps/web/src/app/api" },
];

const SCAN_EXTS = new Set([".ts"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".spec.ts",
  ".spec.tsx",
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Files that are NOT route registrations even though they live in routes/.
const SKIP_BY_BASENAME = new Set(["schemas.ts", "types.ts", "index.ts"]);

const SERVICE_ROUTE_RE = /\/services\/[^/]+\/src\/(?:[^/]+\/)*routes\/[^/]+\.ts$/;
const NEXT_ROUTE_RE = /\/apps\/web\/src\/app\/api\/.+\/route\.ts$/;
const SCRIPTS_DIR_RE = /(^|\/)(?:apps|packages|services)\/[^/]+\/scripts\//;
const TOP_SCRIPTS_RE = /(^|\/)scripts\/check-[^/]+\.(mjs|ts|js)$/;

// ---------------------------------------------------------------------------
// Walker — single shared, memoized.
// ---------------------------------------------------------------------------
const walkCache = new Map();
const readCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcludedPath(slashed) {
  if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) return true;
  if (EXCLUDE_FILE_SUFFIXES.some((s) => slashed.endsWith(s))) return true;
  if (SCRIPTS_DIR_RE.test(slashed)) return true;
  if (TOP_SCRIPTS_RE.test(slashed)) return true;
  for (const allow of ALLOW_PATH_SUFFIXES) {
    if (slashed.endsWith(allow)) return true;
  }
  return false;
}

function walk(dir) {
  if (walkCache.has(dir)) return walkCache.get(dir);
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    walkCache.set(dir, out);
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const slashed = (full + (entry.isDirectory() ? "/" : "")).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) continue;
      out.push(...walk(full));
    } else if (entry.isFile()) {
      if (!SCAN_EXTS.has(path.extname(entry.name))) continue;
      if (SKIP_BY_BASENAME.has(entry.name)) continue;
      if (isExcludedPath(slashed)) continue;
      out.push(full);
    }
  }
  walkCache.set(dir, out);
  return out;
}

function readFile(file) {
  if (readCache.has(file)) return readCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  readCache.set(file, text);
  return text;
}

function gatherRouteFiles() {
  const out = [];
  for (const { root } of SCAN_ROUTE_ROOTS) {
    const full = path.join(ROOT, root);
    if (!fs.existsSync(full)) continue;
    for (const f of walk(full)) {
      const slashed = "/" + relativize(f);
      if (SERVICE_ROUTE_RE.test(slashed) || NEXT_ROUTE_RE.test(slashed)) {
        out.push(f);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Route extraction — same shape as check-rbac-audit.mjs so both audits agree
// on what a "route registration" is. Kept inline here to keep each script
// self-contained.
// ---------------------------------------------------------------------------

function extractFastifyRoutes(text) {
  const out = [];
  const re =
    /\b(?:app|fastify|server|instance|router)\s*\.\s*(get|post|put|patch|delete|head|options|all)\s*(?:<[^>]*>)?\s*\(/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const method = m[1].toLowerCase();
    const openIdx = re.lastIndex - 1;
    const close = matchBalanced(text, openIdx, "(", ")");
    if (close === -1) continue;
    const argSlice = text.slice(openIdx + 1, close);
    const pathMatch = /^\s*(["'`])((?:[^\\\1]|\\.)*?)\1/.exec(argSlice);
    if (!pathMatch) continue;
    const routePath = pathMatch[2];
    const handlerBounds = findLastHandlerInArgs(text, openIdx + 1, close);
    const handlerSlice = handlerBounds
      ? text.slice(handlerBounds.bodyOpen + 1, handlerBounds.bodyClose)
      : "";
    out.push({
      method,
      routePath,
      registerStart: m.index,
      registerEnd: close + 1,
      registerSlice: text.slice(m.index, close + 1),
      handlerSlice,
      lineNumber: lineFromOffset(text, m.index),
    });
  }
  return out;
}

function extractNextRoutes(text, filePath) {
  const out = [];
  const slashed = relativize(filePath);
  const m = /\/apps\/web\/src\/app\/api\/(.+)\/route\.ts$/.exec("/" + slashed);
  let routePath = "";
  if (m) {
    routePath =
      "/api/" +
      m[1]
        .split("/")
        .map((seg) => seg.replace(/^\[(\.\.\.)?([^\]]+)\]$/, ":$2"))
        .join("/");
  }
  const re =
    /export\s+(?:const|async\s+function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
  let mm;
  while ((mm = re.exec(text)) !== null) {
    const method = mm[1].toLowerCase();
    const sigOpen = text.indexOf("(", mm.index);
    if (sigOpen === -1) continue;
    const sigClose = matchBalanced(text, sigOpen, "(", ")");
    if (sigClose === -1) continue;
    let cursor = sigClose + 1;
    while (cursor < text.length && text[cursor] !== "{") cursor++;
    if (cursor >= text.length) continue;
    const open = cursor;
    const close = matchBalanced(text, open, "{", "}");
    if (close === -1) continue;
    out.push({
      method,
      routePath,
      registerStart: mm.index,
      registerEnd: close + 1,
      registerSlice: text.slice(mm.index, close + 1),
      handlerSlice: text.slice(open + 1, close),
      lineNumber: lineFromOffset(text, mm.index),
    });
  }
  return out;
}

function matchBalanced(text, openIdx, openCh, closeCh) {
  let depth = 0;
  let inSingle = false,
    inDouble = false,
    inBack = false,
    inLine = false,
    inBlock = false;
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    if (inLine) {
      if (c === "\n") inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === "/" && prev === "*") inBlock = false;
      continue;
    }
    if (inSingle) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === '"') inDouble = false;
      continue;
    }
    if (inBack) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "`") inBack = false;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      inLine = true;
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      inBlock = true;
      i++;
      continue;
    }
    if (c === "'") {
      inSingle = true;
      continue;
    }
    if (c === '"') {
      inDouble = true;
      continue;
    }
    if (c === "`") {
      inBack = true;
      continue;
    }
    if (c === openCh) depth++;
    else if (c === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findLastHandlerInArgs(text, start, end) {
  let depth = 0;
  let candidates = [];
  let inSingle = false,
    inDouble = false,
    inBack = false,
    inLine = false,
    inBlock = false;
  for (let i = start; i < end; i++) {
    const c = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    if (inLine) {
      if (c === "\n") inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === "/" && prev === "*") inBlock = false;
      continue;
    }
    if (inSingle) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === '"') inDouble = false;
      continue;
    }
    if (inBack) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "`") inBack = false;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      inLine = true;
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      inBlock = true;
      i++;
      continue;
    }
    if (c === "'") {
      inSingle = true;
      continue;
    }
    if (c === '"') {
      inDouble = true;
      continue;
    }
    if (c === "`") {
      inBack = true;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    if (depth === 0 && c === ">" && text[i - 1] === "=") {
      let j = i + 1;
      while (j < end && /\s/.test(text[j])) j++;
      if (text[j] === "{") {
        const close = matchBalanced(text, j, "{", "}");
        if (close !== -1) candidates.push({ bodyOpen: j, bodyClose: close });
      }
    }
  }
  return candidates.length ? candidates[candidates.length - 1] : null;
}

function lineFromOffset(text, off) {
  let line = 1;
  for (let i = 0; i < off && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

// ---------------------------------------------------------------------------
// Audit-emit detection.
// ---------------------------------------------------------------------------

// Each pattern returns true if the source slice contains a recognizable
// audit-emit call. Patterns are deliberately broad — we'd rather under-flag
// (false negatives are tolerable; false positives erode trust). The complete
// list captures every audit shape in the repo today.
const AUDIT_EMIT_PATTERNS = [
  // Generic appendAudit / logAuditEvent / writeAudit / recordAudit
  /\bappendAudit\s*\(/,
  /\blogAuditEvent\s*\(/,
  /\brecordAudit\s*\(/,
  /\bwriteAudit\s*\(/,
  /\bauditLog\s*\(/,
  // audit.* object/instance methods
  /\baudit\s*\.\s*(?:emit|write|append|log|record|trail)\s*\(/i,
  /\bauditClient\s*\.\s*\w+\s*\(/,
  /\bAuditClient\s*\(/,
  /\bAuditTrail\s*\.\s*\w+\s*\(/,
  /\bAuditEvent\s*\.\s*(?:create|append|write|publish)\s*\(/,
  // Outbox-based emission
  /\boutbox\s*\.\s*(?:audit|emit\s*\(\s*["']audit|publish\s*\(\s*["']audit)/i,
  // Service-specific emitters: emitXxxAudit (e.g. emitBillingAudit,
  // emitCommsAudit, emitTutorAudit, emitConsentAudit, emitTenantAudit).
  /\bemit[A-Z]\w*Audit\s*\(/,
  /\bemitAudit\w*\s*\(/,
  // tenant-svc/audit-client `audited("event", ...)` Fastify route option
  /\baudited\s*\(\s*["'`]/,
  // identity-svc-style `publishAudit` / `enqueueAudit`
  /\bpublishAudit\s*\(/,
  /\benqueueAudit\s*\(/,
  // family-svc/learning-svc-style `audit({...})`
  /\baudit\s*\(\s*\{/,
  // explicit drizzle insert into audit table
  /\.\s*insert\s*\(\s*(?:auditEvents|adminAuditLog|districtActivityLog|auditTrail|complianceAudit|auditLogs?)\b/,
  // emit("audit.X", ...) style event bus emission
  /\bemit\s*\(\s*["'`]audit\./i,
  /\bpublish\s*\(\s*["'`]audit\./i,
  /\bbus\s*\.\s*emit\s*\(\s*["'`]audit/i,
  // post-handler-style: `await logActivity(...)` is sometimes used as the
  // audit shim in tenant-svc rosters.
  /\blogActivity\s*\(/,
];

function hasAuditEmit(text) {
  return AUDIT_EMIT_PATTERNS.some((re) => re.test(text));
}

// Memoize per-service-file audit-emit lookups so BFF route checks across many
// route files don't re-scan the same service module repeatedly.
const SERVICE_AUDIT_CACHE = new Map();
function serviceFileEmitsAudit(serviceImportPath) {
  if (SERVICE_AUDIT_CACHE.has(serviceImportPath)) {
    return SERVICE_AUDIT_CACHE.get(serviceImportPath);
  }
  // Resolve `@/server/services/<x>/service` → apps/web/src/server/services/<x>/service.ts
  let rel = serviceImportPath;
  if (rel.startsWith("@/")) rel = rel.slice(2);
  // Try common extensions.
  const candidates = [
    `apps/web/src/${rel}.ts`,
    `apps/web/src/${rel}/index.ts`,
    `apps/web/src/${rel}/service.ts`,
  ];
  let emits = false;
  for (const c of candidates) {
    const full = path.join(ROOT, c);
    if (!fs.existsSync(full)) continue;
    const t = readFile(full);
    if (hasAuditEmit(t)) {
      emits = true;
      break;
    }
  }
  SERVICE_AUDIT_CACHE.set(serviceImportPath, emits);
  return emits;
}

function handlerCallsService(fileText, handlerSlice) {
  // Look for `import { foo, bar } from "@/server/services/..."` in the file.
  const imports = [];
  const importRe =
    /import\s*(?:type\s*)?\{?\s*([^}\n;]+?)\s*\}?\s*from\s*["'](@\/server\/services\/[^"']+)["']/g;
  let mi;
  while ((mi = importRe.exec(fileText)) !== null) {
    const namesRaw = mi[1];
    const importPath = mi[2];
    const names = namesRaw
      .split(",")
      .map((n) => n.trim().replace(/\s+as\s+\w+$/, "").trim())
      .filter(Boolean);
    for (const n of names) imports.push({ name: n, path: importPath });
  }
  if (!imports.length) return false;
  for (const { name, path: ip } of imports) {
    if (!name) continue;
    // Skip non-identifier names (commas, comments, etc.)
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
    // Check the handler body calls `name(...)` as an awaited expression.
    const callRe = new RegExp(`\\b(?:await\\s+)?${name}\\s*\\(`);
    if (callRe.test(handlerSlice)) {
      if (serviceFileEmitsAudit(ip)) return true;
    }
  }
  return false;
}

function classifySensitive(routePath, method) {
  // Only mutating methods can trigger the sensitive=P0 path.
  if (!["post", "put", "patch", "delete"].includes(method)) return null;
  // Internal service-to-service routes: the sensitive action is audited by
  // the CALLER (e.g. identity-svc records the MFA challenge; comms-svc's
  // internal email send-back is a thin transport). Downgrade these to P2.
  if (
    /\/api\/[^/]+\/internal\//.test(routePath) ||
    routePath.startsWith("/internal/")
  ) {
    return null;
  }
  // Webhook receivers are signed-callback ingest points; their audit lives in
  // the provider's side (Stripe events log, Postmark, Twilio, etc.) plus the
  // service's outbox-processed downstream. Don't double-flag at the receiver.
  if (/\/webhook/i.test(routePath)) return null;
  for (const { label, re } of SENSITIVE_PATTERNS) {
    if (re.test(routePath)) return label;
  }
  return null;
}

function isPublicRoute(routePath) {
  for (const p of ALLOW_ROUTE_SUBSTRINGS) {
    if (routePath.includes(p)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Findings.
// ---------------------------------------------------------------------------
const findings = [];

function add(severity, file, line, message, evidence = "") {
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: evidence.replace(/\s+/g, " ").trim().slice(0, 240),
  });
}

function trimSnippet(s) {
  return s.replace(/\s+/g, " ").trim().slice(0, 240);
}

function analyzeFile(file) {
  const text = readFile(file);
  if (!text) return;
  const slashed = "/" + relativize(file);
  const isNext = NEXT_ROUTE_RE.test(slashed);
  const isService = SERVICE_ROUTE_RE.test(slashed);
  if (!isNext && !isService) return;

  const routes = isService ? extractFastifyRoutes(text) : extractNextRoutes(text, file);
  if (!routes.length) return;

  // Files emit audit either inside the handler body OR via a helper defined
  // in the same file. We check the file-wide hasAuditEmit for the
  // "helper-emits" case (e.g. a `function audit(req, action) { ... }`
  // helper that wraps appendAudit).
  const fileHasAuditEmit = hasAuditEmit(text);

  for (const route of routes) {
    const { method, routePath, registerSlice, handlerSlice, lineNumber } = route;
    if (isPublicRoute(routePath)) continue;
    const isMutating = ["post", "put", "patch", "delete"].includes(method);
    if (!isMutating) continue;

    const scopeText = (registerSlice || "") + "\n" + (handlerSlice || "");
    const handlerCallsHelper =
      /\b[A-Za-z_$][\w$]*\s*\(\s*(?:request|req|ctx)\b/.test(handlerSlice) ||
      /\)\s*\(\s*(?:request|req|ctx)\b/.test(handlerSlice);

    // Direct emit in the register-options or handler body counts. A file-wide
    // emit only counts if the handler delegates to a helper (i.e. the helper
    // could itself be the audit emitter).
    const directEmit = hasAuditEmit(scopeText);
    const helperEmit =
      handlerCallsHelper && fileHasAuditEmit;
    // Next.js routes share file-level state heavily; treat the file as scope.
    const nextEmit = isNext && fileHasAuditEmit;
    // BFF pass-through where the handler imports a service from
    // `@/server/services/<x>` and we can confirm THAT file emits an audit
    // event. This avoids false-positive flagging on routes that look like
    // `await updatePost(db, auth.actor, ...)` when `updatePost` itself
    // appendAudit()s. Only applied for Next.js routes (BFF pattern).
    const isBffPassthrough =
      isNext &&
      handlerCallsService(text, handlerSlice);
    if (directEmit || helperEmit || nextEmit || isBffPassthrough) continue;

    const sensitive = classifySensitive(routePath, method);
    const severity = sensitive ? "P0" : "P2";
    const message = sensitive
      ? `${method.toUpperCase()} ${routePath} is a sensitive ${sensitive} route but emits NO audit event`
      : `${method.toUpperCase()} ${routePath} mutates state but emits no audit event`;
    add(
      severity,
      file,
      lineNumber,
      message,
      trimSnippet(
        (handlerSlice || registerSlice).split("\n").slice(0, 3).join(" "),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
const t0 = Date.now();
if (!QUIET && !JSON_OUT) {
  process.stdout.write(`[${SCRIPT_NAME}] scanning service + Next.js BFF routes for missing audit emits...\n`);
}

const files = gatherRouteFiles();
for (const f of files) analyzeFile(f);

findings.sort((a, b) => {
  const order = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (order[a.severity] !== order[b.severity]) return order[a.severity] - order[b.severity];
  if (a.file !== b.file) return a.file.localeCompare(b.file);
  return a.line - b.line;
});

const summary = {
  total: findings.length,
  p0: findings.filter((f) => f.severity === "P0").length,
  p1: findings.filter((f) => f.severity === "P1").length,
  p2: findings.filter((f) => f.severity === "P2").length,
  p3: findings.filter((f) => f.severity === "P3").length,
};

const payload = { script: SCRIPT_NAME, ran_at: null, findings, summary };

try {
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(payload, null, 2) + "\n");
} catch (err) {
  process.stderr.write(`[${SCRIPT_NAME}] failed to write findings file: ${err.message}\n`);
}

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  for (const f of findings) {
    process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
    if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
  }
  const fail = summary.p0 + summary.p1 > 0;
  const elapsed = Date.now() - t0;
  process.stdout.write(
    `\n${fail ? "FAIL" : "PASS"} — ${summary.total} finding(s) [${summary.p0} P0, ${summary.p1} P1, ${summary.p2} P2, ${summary.p3} P3] across ${files.length} route file(s) in ${elapsed}ms\n`,
  );
}

process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
