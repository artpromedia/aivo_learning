#!/usr/bin/env node
/**
 * check-rbac-audit.mjs
 *
 * Auth/RBAC and scope-isolation auditor for HTTP route registrations.
 *
 * Scope:
 *   services/<svc>/src/routes/**.ts         (Fastify / Hono / Express handlers)
 *   apps/web/src/app/api/** /route.ts       (Next.js BFF route handlers)
 *
 * For every route declaration we find inside those files, this script extracts
 * the handler body and asks three questions:
 *
 *   (A) Is this mutating route guarded by some authentication / authorization
 *       reference? Acceptable signals:
 *         - preHandler / beforeRequest / before / hooks / addHook
 *         - requireAuth, requireRole, requirePermission, requireScope,
 *           requireAdmin, requireUser, requireSession, requireClaims,
 *           requireToken, withAuth, authGuard, ensureAuth, authenticate,
 *           authenticateRequest, isAuthenticated, verifyJWT, verifyToken,
 *           assertRole, mustBe<Role>, audited(...) (carries actor binding),
 *           authorize(scope), enforce<X>, enforceTenantPolicy
 *         - ctx.user / ctx.session / ctx.auth / req.user / request.user /
 *           request.auth / request.session / req.actor / claims.<x>
 *         - any header-based bearer extraction tied to verifyJWT/verifyToken
 *       A POST/PUT/PATCH/DELETE that has NO such signal anywhere in scope
 *       (route registration + handler body) is flagged P0 missing_auth.
 *
 *   (B) Does the handler ever reference the caller's identity? If the handler
 *       body never reads `req.user`, `request.user`, `ctx.user`, `auth.actor`,
 *       `claims.sub`, etc — i.e. it ignores who is calling — flag P1
 *       missing_actor_reference (the handler may technically be authenticated
 *       by the gateway but it has no caller-aware logic).
 *
 *   (C) IDOR risk: does the route accept a tenant/school/learner identifier
 *       from `req.params` or `req.body`, but never filter / compare against
 *       the caller's tenantId? If we see `:tenantId` / `:schoolId` /
 *       `:learnerId` / `:studentId` / `:userId` / `:classroomId` / `:childId`
 *       / `:guardianId` in the route path or extracted from body, AND the
 *       handler body does NOT compare against `req.user.tenantId`,
 *       `ctx.tenantId`, `auth.actor.tenantId`, `claims.tenantId`,
 *       `actor.tenantId`, `ensureOwnTenant`, `ensureScoped`, `assertTenant`,
 *       `requireSelf`, `requireSelfOrRole`, `enforceTenantPolicy`,
 *       `withTenantScope`, drizzle `eq(*.tenantId,*)` or
 *       `where ... tenantId = $1`, then flag P0 idor_risk.
 *
 * Severity:
 *   P0 — Mutating route with NO auth signal (A) → missing_auth.
 *   P0 — Route accepts a tenant/learner/school id from caller input but has
 *        NO scope filter on it (C) → idor_risk.
 *   P1 — Mutating route is auth'd but the handler never reads the caller
 *        identity (B) → missing_actor_reference.
 *
 * Conventions: see scripts/check-persistence-stubs.mjs for the in-repo style.
 *
 * Flags:
 *   --json    emit machine-readable JSON to stdout instead of human format
 *   --quiet   omit the leading scan banner
 *
 * Exit codes: 1 if any P0/P1 finding, 0 otherwise.
 *
 * Always writes machine-readable findings to .sweep/findings-rbac-audit.json.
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

const SCRIPT_NAME = "check-rbac-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-rbac-audit.json");

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects we WANT flagged.
// ---------------------------------------------------------------------------

// File paths (repo-relative) whose findings are ignored wholesale. Use this
// only for files that are NOT real customer-facing routes (health probes,
// gateway pass-throughs, deliberate public surfaces, internal cron triggers
// that bind their own bearer separately).
const ALLOW_PATH_SUFFIXES = [
  // Liveness/readiness probes are scraped by infra without bearer tokens.
  "/routes/health.ts",
  "/routes/healthz.ts",
  // Public RSS / public status / public webhook signature receivers — these
  // are by-design unauthenticated. Their handlers verify provider signatures
  // separately (Stripe / Postmark / SendGrid / Twilio etc.).
  "services/billing-svc/src/routes/webhooks.ts",
  "services/comms-svc/src/routes/webhook-email-events.ts",
  // Test-mode-only routes: registration is itself gated by
  // `if (!testModeEnabled()) return;` (NODE_ENV != production + ADMIN_TEST_MODE=1).
  // These never exist in a real deploy, so missing auth inside them is by
  // design — they're a test fixture seam.
  "services/admin-svc/src/routes/test-helpers.ts",
  "services/billing-svc/src/routes/test-helpers.ts",
  "services/identity-svc/src/routes/test-helpers.ts",
];

// Per-line evidence substrings to skip — for tightly-scoped false positives.
const ALLOW_LINE_SUBSTRINGS = [];

// Specific route-path substrings whose registrations are exempted from auth
// checks (public surfaces). Used when an allow-file is too coarse.
const PUBLIC_ROUTE_SUBSTRINGS = [
  "/api/health",
  "/api/healthz",
  "/api/statuspage/rss",                  // public RSS feed
  "/api/statuspage/public",               // public status JSON
  "/api/blog",                            // public blog read (GETs — won't be flagged anyway)
  "/api/auth/login",                      // login endpoint is by-definition pre-auth
  "/api/auth/token",                      // native token exchange is by-definition pre-auth
  "/api/auth/register",                   // self-registration
  "/api/auth/forgot-password",            // password reset request
  "/api/auth/reset-password",             // password reset confirm
  "/api/auth/verify-email",               // email verification (token-bearing)
  "/api/auth/webhook",                    // identity webhook receivers verify signatures
  "/api/auth/district-login",             // pre-auth district SSO login
  "/api/auth/google",                     // pre-auth Google SSO callback
  "/api/auth/pin-login",                  // pre-auth PIN sign-in (kids)
  "/api/auth/refresh",                    // refresh exchanges a refresh token, not bearer
  "/api/auth/logout",                     // logout invalidates session, pre-auth tolerant
  "/api/auth/send-verification-email",    // pre-auth email link sender
  "/api/auth/accept-invite",              // invite-token bearing pre-auth flow
  "/api/auth/discover",                   // pre-auth SSO discovery
  "/api/sso/saml/",                       // SAML IdP-initiated POSTs verify signatures
  "/scim/v2/",                            // SCIM uses bearer token (set in app-level hook)
  "/api/billing/webhook",                 // Stripe webhook receiver verifies signature
  "/api/comms/webhook",                   // postmark / twilio receivers verify signatures
  "/.well-known/",                        // OIDC well-known endpoints
  "/oidc/",                               // OIDC RP/OP callbacks (state nonce validated)
  // Public marketing/sales receivers (intentional pre-auth surfaces — they
  // create a lead row; reads require auth on the same file).
  "/api/admin-svc/leads",                 // sales lead form receiver
  "/api/admin-svc/newsletter",            // newsletter signup form receiver
  "/api/comms/public/",                   // /api/comms/public/contact|demo-request|newsletter
  "/api/billing/coupons/validate",        // public coupon validator (no auth needed)
];

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
const SCAN_ROUTE_ROOTS = [
  { kind: "service-route", root: "services", patternMatch: /\/services\/[^/]+\/src\/(?:[^/]+\/)*routes\/[^/]+\.ts$/ },
  { kind: "next-route", root: "apps/web/src/app/api", patternMatch: /\/apps\/web\/src\/app\/api\/.+\/route\.ts$/ },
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

// Files that are NOT route registrations even though they live in a routes/
// directory — schema definitions, type-only helpers, internal-only handlers
// that are wired through service-to-service mTLS not user bearer.
const SKIP_BY_BASENAME = new Set([
  "schemas.ts",      // request/response schema modules
  "types.ts",        // type-only
  "index.ts",        // composition root; the actual routes are elsewhere
]);

// Service tree restriction — skip <svc>/scripts/, <svc>/tests/ via EXCLUDE_*.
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
      const slashed = relativize(f);
      if (SERVICE_ROUTE_RE.test("/" + slashed) || NEXT_ROUTE_RE.test("/" + slashed)) {
        out.push(f);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Route extraction.
// ---------------------------------------------------------------------------

/**
 * Find every Fastify-style route registration in the file. Returns an array
 * of { method, routePath, registerStart, registerEnd, handlerStart, handlerEnd,
 *      registerSlice, handlerSlice, lineNumber }.
 *
 * Recognized shapes:
 *   app.post("/api/x", { schema, preHandler }, async (req, reply) => {...})
 *   app.post<{...}>("/api/x", async (req, reply) => {...})
 *   app.put("/api/x", opts, async (req, reply) => {...})
 *   app.delete<{...}>("/api/x/:id", async (request) => {...})
 *   fastify.post(... )    // alias
 *   server.post(...)      // alias
 *   instance.post(...)    // alias
 */
function extractFastifyRoutes(text) {
  const out = [];
  // Match the app/fastify/server name + method + optional generic + (
  // We then balance-match parens.
  const re =
    /\b(?:app|fastify|server|instance|router)\s*\.\s*(get|post|put|patch|delete|head|options|all)\s*(?:<[^>]*>)?\s*\(/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const method = m[1].toLowerCase();
    const openIdx = re.lastIndex - 1; // index of '('
    const close = matchBalanced(text, openIdx, "(", ")");
    if (close === -1) continue;
    const argSlice = text.slice(openIdx + 1, close);
    // First arg should be the path literal.
    const pathMatch = /^\s*(["'`])((?:[^\\\1]|\\.)*?)\1/.exec(argSlice);
    if (!pathMatch) continue;
    const routePath = pathMatch[2];
    // Look for an inline handler (function or arrow). It is the LAST top-level
    // arrow function in argSlice — that's the route handler body.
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

/**
 * Find every Next.js App Router route handler in the file. Each exported
 * async function GET/POST/PUT/PATCH/DELETE is a route. We treat the function
 * body as both the handler body and (effectively) the registration scope
 * (Next.js has no separate "register" step — auth happens inside the body).
 */
function extractNextRoutes(text, filePath) {
  const out = [];
  // Derive a synthetic route path from the file path so the same idor logic
  // can be applied. Convert /apps/web/src/app/api/foo/[bar]/route.ts →
  // /api/foo/:bar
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
    // The function signature opens with `(` after the name; balance to its
    // matching `)`, then the next `{` is the function body opener (this
    // avoids accidentally consuming the `{ params }` destructuring brace).
    const sigOpen = text.indexOf("(", mm.index);
    if (sigOpen === -1) continue;
    const sigClose = matchBalanced(text, sigOpen, "(", ")");
    if (sigClose === -1) continue;
    // Skip TypeScript return annotation (e.g. `): Promise<Response> {`) by
    // walking forward past whitespace, `:`, and the type expression until we
    // hit the opening `{` of the body.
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
  // Heuristic: scan forward for ` => {` or `function ... {` AT TOP LEVEL of
  // the args. We track depth so we only consider top-level arrows.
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
      // Look forward (skipping whitespace) for '{'.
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
// Detection heuristics — auth signal / actor reference / IDOR.
// ---------------------------------------------------------------------------

// Set of identifier signals that mean "this route reads or enforces caller
// identity / role / permission". Matched as substrings of source for cheap
// scanning.
const AUTH_SIGNAL_PATTERNS = [
  /\bpreHandler\b/,
  /\bbeforeRequest\b/,
  /\baddHook\s*\(\s*["']preHandler/,
  /\baddHook\s*\(\s*["']onRequest/,
  // Generic require*/ensure*/assert*/enforce* gate function families — the
  // codebase defines requirePlatformAdmin, requireSchoolAdmin, requireDistrictAdmin,
  // requireSupportAgent, requireLeadAccess, requireSpeakerVerification,
  // requireRole, requirePermission, requireRecentMfa, requireStepUp, etc.
  // Any function name starting with require/ensure/assert/enforce followed by
  // a PascalCase identifier is a gate helper convention in this codebase.
  /\brequire[A-Z][A-Za-z0-9]*\s*\(/,
  /\bensure[A-Z][A-Za-z0-9]*\s*\(/,
  /\bassert[A-Z][A-Za-z0-9]*\s*\(/,
  /\benforce[A-Z][A-Za-z0-9]*\s*\(/,
  /\bwithAuth\b/,
  /\bauthGuard\b/,
  /\bauthenticate\b/,
  /\bauthenticateRequest\b/,
  /\bisAuthenticated\b/,
  /\bverifyJWT\b/,
  /\bverifyToken\b/,
  /\bverifyBearer\b/,
  /\bverifySignedRequest\b/,
  /\baudited\s*\(/,         // tenant-svc/audit-client wrapper carries identity
  /\bauthorize\s*\(/,        // apps/web BFF authorize("scope:x")
  /\bcheck(?:Permission|Role|TutorAccess|ActiveRole|Entitlement|Access|Auth)\b/,
  /\btenantScope\s*\(/,         // audit-svc helper that yields scope from request
  /\bextractTenantScope\b/,
  /\bresolveCallerTenant\b/,
  /\bgetCallerTenant\b/,
  /\bgetSession\s*\(/,       // Auth.js style
  /\bgetServerSession\s*\(/,
  /\bgetCurrentUser\s*\(/,
  /\bgetCurrentActor\s*\(/,
  /\bgetActor\s*\(/,          // apps/web/src/server/core/http getActor()
  /\bresolveActor\s*\(/,
  /\bloadActor\s*\(/,
  /\bx-internal-key\b/,      // internal-service mTLS-equivalent
  /\bx-aivo-internal-secret\b/i,
  /\bx-service-token\b/i,
  /\bINTERNAL_SERVICE_KEY\b/,
  /\bINTERNAL_KEY\b/,
  /\bAIVO_INTERNAL_SECRET\b/,
  /\bAIVO_SERVICE_TOKEN\b/,
  /\bSERVICE_TOKEN\b/,
  /\binternal_secret_required\b/,
  /\brequest\.user\b/,
  /\brequest\.auth\b/,
  /\brequest\.session\b/,
  /\brequest\.actor\b/,
  /\breq\.user\b/,
  /\breq\.auth\b/,
  /\breq\.session\b/,
  /\bctx\.user\b/,
  /\bctx\.session\b/,
  /\bctx\.auth\b/,
  /\bctx\.actor\b/,
  /\bauth\.actor\b/,
  /\bclaims\.sub\b/,
  /\bclaims\.role\b/,
  /\bclaims\.tenantId\b/,
];

const ACTOR_REFERENCE_PATTERNS = [
  /\brequest\.user\b/,
  /\brequest\.auth\b/,
  /\brequest\.session\b/,
  /\brequest\.actor\b/,
  /\breq\.user\b/,
  /\breq\.auth\b/,
  /\breq\.session\b/,
  /\bctx\.user\b/,
  /\bctx\.session\b/,
  /\bctx\.actor\b/,
  /\bauth\.actor\b/,
  /\bclaims\.sub\b/,
  /\bclaims\.role\b/,
  /\bclaims\.tenantId\b/,
  /\bclaims\.userId\b/,
  /\buser\.tenantId\b/,
  /\buser\.role\b/,
  /\buser\.sub\b/,
  /\bactor\.tenantId\b/,
  /\bactor\.id\b/,
  /\bactor\.role\b/,
  /\bisPlatform\s*\(/,
  /\bisDistrict\s*\(/,
  /\bcurrentUser\b/,
  /\bcurrentActor\b/,
  /\bcallerSub\b/,
  /\bgetSession\s*\(/,
  /\bgetServerSession\s*\(/,
  /\bgetCurrentUser\s*\(/,
  /\bgetCurrentActor\s*\(/,
  /\bgetActor\s*\(/,
  /\bauthorize\s*\(/,            // returns the actor binding
  /\bauthenticateRequest\s*\(/,
  /\baudited\s*\(/,               // closes over the request → emits actor
  // `await someService(db, actor, ...)` — actor variable forwarded to a
  // downstream service implies it is referenced/used by the handler.
  /\b[A-Za-z_$][\w$]*\s*\(\s*(?:db|database|tx|trx)\s*,\s*(?:actor|claims|user|me|viewer|caller|principal)\b/,
  // Body destructures the actor: `const { actor } = await authorize(...)`.
  /\b\{\s*actor\b/,
  /\bconst\s+actor\s*=/,
  /\bconst\s+claims\s*=/,
  /\bconst\s+me\s*=\s*await\s+require/,    // const me = await requireSupportAgent(req, reply)
  /\bconst\s+caller\s*=/,
  /\bconst\s+viewer\s*=/,
  /\bconst\s+payload\s*=\s*await\s+(?:require|verifyJWT)/,
];

const TENANT_SCOPE_FILTER_PATTERNS = [
  /\.tenantId\s*(?:===|==)\s*/,
  /(?:===|==)\s*[^=]*\.tenantId\b/,
  /\beq\s*\(\s*[A-Za-z_$][\w$.]*\.tenantId\b/,
  /\bwhere\s*\([^)]*tenantId/,
  /\bwhere\s*:\s*\{[^}]*tenantId/,
  /\bensureOwnTenant\b/,
  /\bensureScoped\b/,
  /\bassertTenant\b/,
  /\bassertOwnership\b/,
  /\benforceTenantPolicy\b/,
  /\bensureAllocator\b/,
  /\bensureTenantAccess\b/,
  /\btenantId\s*:\s*(?:request|req|ctx|auth|actor|claims|user)\.[\w$.]*tenantId\b/,
  /\btenantId\s*=\s*(?:request|req|ctx|auth|actor|claims|user)\.[\w$.]*tenantId\b/,
  /\bwithTenantScope\b/,
  /\bcheckTutorAccess\b/,        // tutor-svc gate that verifies learner→tenant binding
  /\bresolveTenantIdForLearner\b/, // tutor-svc helper that confirms learner ↔ tenant
  /\brequireSelf(?:OrRole)?\b/,
  /\brequireLearnerAccess\b/,    // learning-svc helper that asserts learner ↔ actor
  // Role-gated `require<Role>Admin(req, reply)` helpers in admin-svc /
  // identity-svc validate `payload.tenantId === req.params.<scoped>` for
  // non-platform callers. The helper IS the scope filter.
  /\brequire[A-Z]\w*Admin\s*\(/,
  /\brequire[A-Z]\w*Agent\s*\(/,
  /\brequire[A-Z]\w*Access\s*\(/,
  /\brequire[A-Z]\w*Processor\s*\(/,
  /\brequire[A-Z]\w*Viewer\s*\(/,
  // Any require* helper called with the scoped id as a third arg
  // (e.g. `requirePilotViewer(req, reply, req.params.tenantId)` — these
  // helpers explicitly carry the URL scope into the gate check).
  /\brequire[A-Z]\w*\s*\(\s*[^)]*req\.params\./,
  /\bguardianIds.*?[\[(]auth\.actor\.id/, // parent learner endpoints filter on actor.id
  /\bguardianIds.*?[\[(]actor\.id/,
  /\bguardianIds.*?[\[(]user\.id/,
  /\barrayContains\s*\([^)]*\.guardianIds/,
  // The apps/web BFF pattern is `ok(await someService(db, auth.actor, id))`.
  // Forwarding the actor to a downstream service is enough — the scope filter
  // is enforced inside that service. We treat this as a positive signal so we
  // don't flag every BFF passthrough as an idor risk.
  /\b[A-Za-z_$][\w$]*\s*\(\s*db\s*,\s*auth\.actor\b/,
  /\b[A-Za-z_$][\w$]*\s*\(\s*db\s*,\s*actor\b/,
  /\b[A-Za-z_$][\w$]*\s*\(\s*[A-Za-z_$][\w$]*\s*,\s*auth\.actor\b/,
  /\b[A-Za-z_$][\w$]*\s*\(\s*[A-Za-z_$][\w$]*\s*,\s*claims\b/,
];

const SCOPED_PARAM_PATTERNS = [
  /:tenantId\b/,
  /:tenant_id\b/,
  /:schoolId\b/,
  /:school_id\b/,
  /:districtId\b/,
  /:district_id\b/,
  /:learnerId\b/,
  /:learner_id\b/,
  /:studentId\b/,
  /:student_id\b/,
  /:userId\b/,
  /:user_id\b/,
  /:classroomId\b/,
  /:classroom_id\b/,
  /:childId\b/,
  /:child_id\b/,
  /:guardianId\b/,
  /:guardian_id\b/,
  /:parentId\b/,
  /:parent_id\b/,
  /:therapistId\b/,
  /:therapist_id\b/,
  /:teacherId\b/,
  /:teacher_id\b/,
  /:caregiverId\b/,
  /:caregiver_id\b/,
];

const NEXT_DYNAMIC_PARAM_RE = /\/:(tenantId|tenant_id|schoolId|school_id|districtId|district_id|learnerId|learner_id|studentId|student_id|userId|user_id|classroomId|classroom_id|childId|child_id|guardianId|guardian_id|parentId|parent_id|therapistId|therapist_id|teacherId|teacher_id|caregiverId|caregiver_id)\b/;

const BODY_TENANT_FIELD_RE =
  /\b(?:body|payload|data|input)\s*(?:\?\.|\.)\s*(tenant_?Id|school_?Id|district_?Id|learner_?Id|student_?Id|user_?Id|classroom_?Id|child_?Id|guardian_?Id|parent_?Id|therapist_?Id|teacher_?Id|caregiver_?Id)\b/i;

const REQUEST_PARAMS_FIELD_RE =
  /\b(?:request|req)\.params\s*(?:\?\.|\.)\s*(tenant_?Id|school_?Id|district_?Id|learner_?Id|student_?Id|user_?Id|classroom_?Id|child_?Id|guardian_?Id|parent_?Id|therapist_?Id|teacher_?Id|caregiver_?Id)\b/i;

// Body extraction via destructuring `const { tenantId } = request.body as ...`.
const DESTRUCTURED_TENANT_FIELD_RE =
  /\{\s*[^}]*\b(tenant_?Id|school_?Id|district_?Id|learner_?Id|student_?Id|user_?Id|classroom_?Id|child_?Id|guardian_?Id|parent_?Id|therapist_?Id|teacher_?Id|caregiver_?Id)\b[^}]*\}\s*=\s*(?:request|req)\.(?:body|params|query)/i;

function hasAuthSignal(text) {
  return AUTH_SIGNAL_PATTERNS.some((re) => re.test(text));
}

function hasActorReference(text) {
  return ACTOR_REFERENCE_PATTERNS.some((re) => re.test(text));
}

function hasTenantScopeFilter(text) {
  return TENANT_SCOPE_FILTER_PATTERNS.some((re) => re.test(text));
}

function acceptsScopedIdentifier(routePath, handlerBody, registerSlice) {
  if (SCOPED_PARAM_PATTERNS.some((re) => re.test(routePath))) return true;
  if (NEXT_DYNAMIC_PARAM_RE.test(routePath)) return true;
  if (BODY_TENANT_FIELD_RE.test(handlerBody)) return true;
  if (REQUEST_PARAMS_FIELD_RE.test(handlerBody)) return true;
  if (DESTRUCTURED_TENANT_FIELD_RE.test(handlerBody)) return true;
  if (BODY_TENANT_FIELD_RE.test(registerSlice)) return true;
  return false;
}

function isPublicRoute(routePath) {
  for (const p of PUBLIC_ROUTE_SUBSTRINGS) {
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

// Memoized check for service-wide auth hooks: scan the service's index.ts /
// app.ts entry points for `app.addHook("preHandler"|"onRequest", ...)` or
// `registerAuthHook(app)`. If found, ALL route files in that service get a
// free pass on the missing_auth check (the hook applies before every route).
const SERVICE_GLOBAL_HOOK_CACHE = new Map();
function serviceHasGlobalAuthHook(file) {
  const slashed = "/" + relativize(file);
  const svcMatch = /\/services\/([^/]+)\//.exec(slashed);
  if (!svcMatch) return false;
  const svcName = svcMatch[1];
  if (SERVICE_GLOBAL_HOOK_CACHE.has(svcName)) {
    return SERVICE_GLOBAL_HOOK_CACHE.get(svcName);
  }
  const entryCandidates = [
    `services/${svcName}/src/index.ts`,
    `services/${svcName}/src/app.ts`,
    `services/${svcName}/src/server.ts`,
    `services/${svcName}/src/main.ts`,
    // Python-flavored services keep handlers off this audit; included for
    // safety so we don't infinite-recurse on a missing entry.
  ];
  let hasGlobal = false;
  for (const rel of entryCandidates) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const t = readFile(full);
    if (
      /\b(?:app|fastify|server|instance|router)\s*\.\s*addHook\s*\(\s*["'](?:preHandler|onRequest)["']/.test(
        t,
      ) ||
      /\bregisterAuthHook\s*\(/.test(t) ||
      /\bregisterGlobalAuth\s*\(/.test(t) ||
      /\bregisterEnterpriseAuthHook\s*\(/.test(t) ||
      /\bregisterServiceAuth\s*\(/.test(t) ||
      /\bregisterBearerAuth\s*\(/.test(t)
    ) {
      hasGlobal = true;
      break;
    }
  }
  SERVICE_GLOBAL_HOOK_CACHE.set(svcName, hasGlobal);
  return hasGlobal;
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

  // For Next routes the entire file body is shared between siblings — so we
  // build a file-wide auth signal once.
  const fileHasAuthHelper = hasAuthSignal(text);
  const serviceGlobalHook = isService ? serviceHasGlobalAuthHook(file) : false;

  for (const route of routes) {
    const { method, routePath, registerSlice, handlerSlice, lineNumber } = route;
    if (isPublicRoute(routePath)) continue;
    const isMutating = ["post", "put", "patch", "delete"].includes(method);

    const scopeText = (registerSlice || "") + "\n" + (handlerSlice || "");
    // Auth signal scope: registration + handler body. We also accept an
    // auth signal anywhere in the file IF the handler body actually CALLS
    // some helper (i.e. the body has at least one user-defined `helperFn(req,
    // reply)` style invocation that could lead to an auth pattern downstream).
    // This catches the family-svc/access-grants.ts pattern where each route's
    // body is just `await transitionGrant(request, reply, ...)`. Also catches
    // the IIFE-style `(makeHandler("X"))(req, reply)` used in
    // platform-overview-demo.ts.
    const handlerCallsHelper =
      /\b[A-Za-z_$][\w$]*\s*\(\s*(?:request|req|ctx)\b/.test(handlerSlice) ||
      /\)\s*\(\s*(?:request|req|ctx)\b/.test(handlerSlice);
    // File-wide preHandler/onRequest hook ALWAYS authorizes every route in
    // the same file (e.g. services/identity-svc/src/routes/scim.ts registers
    // a single onRequest hook that bearer-validates the per-tenant SCIM token
    // for every method below). Same goes for a service-wide hook registered
    // in <svc>/src/index.ts (e.g. tutor-svc registerAuthHook(app)).
    const fileHasGlobalHook =
      /\b(?:app|fastify|server|instance|router)\s*\.\s*addHook\s*\(\s*["'](?:preHandler|onRequest)["']/.test(
        text,
      ) ||
      /\bregisterAuthHook\b/.test(text);
    const handlerAuthScope = hasAuthSignal(scopeText);
    const fileAuthFallback =
      fileHasGlobalHook ||
      serviceGlobalHook ||
      (handlerCallsHelper && hasAuthSignal(text));
    const isAuthOk = handlerAuthScope || fileAuthFallback;

    if (isMutating) {
      if (!isAuthOk) {
        add(
          "P0",
          file,
          lineNumber,
          `${method.toUpperCase()} ${routePath} has no auth/preHandler/authorize guard (missing_auth)`,
          trimSnippet(registerSlice.split("\n").slice(0, 2).join(" ")),
        );
      } else {
        // Auth helper present but the handler body never reads caller identity.
        // We allow either a direct actor reference, OR a call to a `require*`/
        // `ensure*`/`authorize*` gate inside the body (even when the gate's
        // return value is discarded — admin routes commonly use it for the
        // side effect of writing a 401/403).
        const callsGate =
          /\b(?:require|ensure|assert|enforce|authorize|authenticate|verifyJWT|tenantScope|getActor|getCurrent(?:User|Actor)|audited)[A-Z_$]\w*\s*\(/.test(
            handlerSlice,
          ) ||
          /\bauthorize\s*\(/.test(handlerSlice) ||
          /\bgetActor\s*\(/.test(handlerSlice) ||
          /\btenantScope\s*\(/.test(handlerSlice);
        if (
          !callsGate &&
          !hasActorReference(scopeText) &&
          !hasActorReference(text)
        ) {
          add(
            "P1",
            file,
            lineNumber,
            `${method.toUpperCase()} ${routePath} authorizes but never reads req.user/ctx.user/auth.actor (missing_actor_reference)`,
            trimSnippet(handlerSlice.split("\n").slice(0, 3).join(" ")),
          );
        }
      }
    }

    // IDOR: scoped identifier accepted from caller input.
    if (acceptsScopedIdentifier(routePath, handlerSlice, registerSlice)) {
      const hasScope =
        hasTenantScopeFilter(scopeText) ||
        // Next route helpers often wrap the actor binding outside the handler;
        // accept a file-wide scope filter too.
        (isNext && hasTenantScopeFilter(text));
      if (!hasScope) {
        // Severity policy:
        //   No auth signal AT ALL → P0 (truly an open scoped resource).
        //   A truly tenant-/school-scoped path (`:tenantId` / `:schoolId` /
        //   `:districtId`) accepted from caller without a visible scope
        //   filter → P0 even with auth: a generic auth hook only authenticates,
        //   it doesn't compare actor.tenantId to the URL param, so an attacker
        //   with any valid token can pivot across tenants.
        //   Other scoped ids (`:learnerId` / `:classroomId` / etc.) where auth
        //   is present → P1 missing_scope (the gate function MAY enforce scope,
        //   needs human verification).
        const noAuthAtAll = !isAuthOk;
        const isTenantScopedPath = /:(tenant_?Id|school_?Id|district_?Id)\b/i.test(
          routePath,
        );
        const sev = noAuthAtAll || isTenantScopedPath ? "P0" : "P1";
        const status =
          noAuthAtAll && !isTenantScopedPath
            ? "idor_risk"
            : isTenantScopedPath
              ? "tenant_idor_risk"
              : "missing_scope";
        add(
          sev,
          file,
          lineNumber,
          `${method.toUpperCase()} ${routePath} accepts scoped id from caller input but never filters by req.user.tenantId / actor scope (${status})`,
          trimSnippet(
            (handlerSlice || registerSlice).split("\n").slice(0, 3).join(" "),
          ),
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
const t0 = Date.now();
if (!QUIET && !JSON_OUT) {
  process.stdout.write(`[${SCRIPT_NAME}] scanning service + Next.js BFF routes...\n`);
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
