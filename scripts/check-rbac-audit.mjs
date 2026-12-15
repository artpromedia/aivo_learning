#!/usr/bin/env node
/**
 * check-rbac-audit.mjs
 *
 * Auth/RBAC and scope-isolation auditor for HTTP route registrations.
 *
 * Scope:
 *   services/<svc>/src/routes/**.ts         (Fastify / Hono / Express handlers)
 *   apps/web/src/app/api/** /route.ts       (Next.js BFF route handlers)
 *   apps/{platform-admin,help-center,shop}/src/app/** /route.ts
 *                                           (their Next.js route handlers; their
 *                                           exemptions are listed per app)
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
import {
  findNextRouteHandlers,
  NEXT_ROUTE_FILE_RE,
  NEXT_ROUTE_SCAN_ROOTS,
  nextRouteLocation,
} from "./release/next-route-handlers.mjs";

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
  // Staging fixture-control seams (2026-08-20): same test-mode-only class,
  // guarded even harder — registration requires <SVC>_TEST_MODE=1 AND
  // NODE_ENV != production AND a FIXTURE_AUTH_TOKEN, and every request must
  // present the x-fixture-auth shared secret (constant-time compare) or gets
  // an anonymous 404. There is deliberately no req.user on these routes:
  // the actor is the audited staging fixture controller, not a person.
  "services/family-svc/src/routes/test-helpers.ts",
  "services/learning-svc/src/routes/test-helpers.ts",
  "services/tutor-svc/src/routes/test-helpers.ts",
  // iep-svc case-manager fixture (learner.iep_canonical): the same class.
  // registerIepFixtureRoutes returns unless iepFixtureRoutesEnabled()
  // (IEP_TEST_MODE=1, NODE_ENV and AIVO_DEPLOY_ENV != production) AND
  // FIXTURE_AUTH_TOKEN is set; each request must present x-fixture-auth
  // (constant-time compare, lib/fixture-auth.ts) or gets an anonymous 404.
  // Production values set IEP_TEST_MODE "0".
  "services/iep-svc/src/routes/test-helpers.ts",
  // Web-surface staging fixture seams (mobile E2E final delta, gaps A/C):
  // the SAME test-mode-only class as the service test-helpers above, gated
  // by fixtureRequestAllowed() — WEB_TEST_MODE=1 (base configmap ships "0";
  // only the staging overlay flips it) AND AIVO_DEPLOY_ENV != "production"
  // (the web Dockerfile pins NODE_ENV=production, so the deploy-env flag is
  // the anti-production axis here) AND the x-fixture-auth shared secret
  // (constant-time compare; any mismatch gets an anonymous 404). There is
  // deliberately no session on these routes: the actor is the audited
  // staging fixture controller, not a person, and every mutation appends to
  // the hash-chained web audit log.
  "apps/web/src/app/api/e2e-fixtures/learner-readiness/route.ts",
  "apps/web/src/app/api/e2e-fixtures/pro-entitlement/route.ts",
  "apps/web/src/app/api/e2e-fixtures/focus-entitlement/route.ts",
  "apps/web/src/app/api/e2e-fixtures/learner-remove/route.ts",
  // Web-LOCAL teach-ready brain fixture (Deploy — Staging journey evidence,
  // Focus lane): same fixtureRequestAllowed() gate and audit trail as above.
  "apps/web/src/app/api/e2e-fixtures/brain-state/route.ts",
  // Staging synthetic persona seed/reset routes (D-02 / INFRA-0 item 5):
  // same triple-gated fixtureRequestAllowed() guard + syntheticOnly=true check + audit trail.
  "apps/web/src/app/api/e2e-fixtures/personas/seed/route.ts",
  "apps/web/src/app/api/e2e-fixtures/personas/reset/route.ts",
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
  // Clerk adult-auth surfaces (ADR 0022) are pre-session by design: exchange /
  // accept-invite authenticate via a verified Clerk Bearer token inside the
  // handler (verifyClerkSessionToken / auth()), session bridges the verified
  // Clerk session into aivo_session, and the webhook receiver verifies svix
  // signatures before reading anything.
  "/api/auth/clerk/exchange",
  "/api/auth/clerk/accept-invite",
  "/api/auth/clerk/session",
  // review intake (spec/08): same class — verifies the Clerk Bearer token
  // inside the handler (verifyClerkSessionToken on the service; auth() +
  // server-minted token on the BFF bridge); pre-AIVO-session by design, since
  // the whole point is that no AIVO session exists yet.
  "/api/auth/clerk/review",
  "/api/auth/clerk/webhooks",
  // First-party product analytics (docs/privacy/product-analytics.md): the
  // subject is the ANONYMOUS activation-session id — the funnel starts
  // signed-out, so these surfaces are pre-session by design. Both POST
  // routes are IP-rate-limited with closed-vocabulary validation; identity
  // linkage happens ONLY server-side from a verified session (getActor in
  // the ingest handler), never from the payload; the funnel GET is
  // authorize("audit:read")-guarded and is not covered by this entry's
  // rationale (it would pass the auth check on its own).
  "/api/product-analytics",
  "/api/auth/register",                   // self-registration
  "/api/auth/forgot-password",            // password reset request
  "/api/auth/reset-password",             // password reset confirm
  "/api/auth/verify-email",               // email verification (token-bearing)
  "/api/auth/webhook",                    // identity webhook receivers verify signatures
  "/api/auth/district-login",             // pre-auth district SSO login
  "/api/auth/google",                     // pre-auth Google SSO callback
  "/api/auth/pin-login",                  // pre-auth PIN sign-in (kids)
  "/api/auth/refresh",                    // refresh exchanges a refresh token, not bearer
  // Pre-session MFA completion doors (red-team rounds 3–4): the short-lived
  // challenge JWT in the BODY is the credential — the shared door cores
  // (completeMfaLogin / resendMfaLoginCode / webauthnLogin*Core in
  // identity-svc auth.ts) verifyJWT it (purpose "mfa") before any read or
  // write, then enforce the customer/platform authSurface split. No session
  // can exist yet by definition (these routes MINT it) — same class as
  // /api/auth/refresh above. The registrations are thin two-door wrappers,
  // so the in-core verifyJWT is invisible to this file-local scan. The
  // /api/auth/admin/* variants are NOT listed: they carry the x-internal-key
  // gate inline, which this auditor recognizes on its own.
  "/api/auth/verify-mfa",                 // OTP/TOTP/recovery completion (customer door)
  "/api/auth/mfa/resend",                 // email-code resend (customer door)
  "/api/auth/mfa/webauthn/login/options", // passkey ceremony open (customer door)
  "/api/auth/mfa/webauthn/login/verify",  // passkey ceremony completion (customer door)
  "/api/auth/logout",                     // logout invalidates session, pre-auth tolerant
  "/api/auth/send-verification-email",    // pre-auth email link sender
  "/api/auth/accept-invite",              // invite-token bearing pre-auth flow
  "/api/family/facilitator/activate",     // invite-token bearing pre-auth facilitator activation (sha256 tokenHash matched against single-use unexpired district_admin_invites row)
  "/api/auth/discover",                   // pre-auth SSO discovery
  "/api/devices/enroll",                  // factory-device enrollment: the one-time, high-entropy, short-TTL, single-use code IS the credential (hash-compared, 10/min/IP rate-limited, generic 403) — same class as accept-invite; the response mints the device's enrollment token exactly once
  "/api/integrations/lti/session",        // LTI launch handoff: the signed aivo_lti_session token IS the credential (verified HS256, fail-closed in prod)
  // D20 N1: the closed learner instant login is exempt by exact path, in
  // PUBLIC_ROUTE_EXACT below. No entry here: a substring would also exempt
  // any other route whose path contains it.
  "/api/sso/saml/",                       // SAML IdP-initiated POSTs verify signatures
  "/scim/v2/",                            // SCIM uses bearer token (set in app-level hook)
  "/api/billing/webhook",                 // Stripe webhook receiver verifies signature
  "/api/billing/apple/notifications",     // App Store Server Notifications V2 — the handler verifies the signedPayload JWS (Apple cert chain), same class as the Stripe webhook receiver
  "/api/comms/webhook",                   // postmark / twilio receivers verify signatures
  "/.well-known/",                        // OIDC well-known endpoints
  "/oidc/",                               // OIDC RP/OP callbacks (state nonce validated)
  // Public marketing/sales receivers (intentional pre-auth surfaces — they
  // create a lead row; reads require auth on the same file).
  "/api/admin-svc/leads",                 // sales lead form receiver
  "/api/sales/enterprise-leads",          // billing-svc enterprise lead-capture form (creates a lead row, validates email + dedupes; never mints an entitlement)
  "/api/admin-svc/newsletter",            // newsletter signup form receiver
  "/api/comms/public/",                   // /api/comms/public/contact|demo-request|newsletter
  "/api/billing/coupons/validate",        // public coupon validator (no auth needed)
  // BFF pass-throughs that forward public-form intake to comms-svc; they fail
  // closed when COMMS_SVC_URL is unset, but the surface itself is pre-auth.
  "/api/marketing/contact",               // public website contact form
  "/api/marketing/newsletter",            // public website newsletter signup
  "/api/marketing/enquiry",               // discovery / partner intake (M05): honeypot + per-IP window + idempotency key, forwards to /api/comms/public/*, fails closed without COMMS_SVC_URL
  // Consent-aware first-party marketing collector (M04): pre-auth by design
  // (marketing visitors have no session); the server validates every event
  // against the closed allowlist in lib/marketing/event-schema.ts and drops
  // PII / unknown / oversized payloads with 400. It never reads or writes
  // user, learner or tenant state.
  "/api/marketing/collect",
  // AIVO Pad waitlist (design_handoff_aivo_pad) — intentional pre-auth
  // marketing intake: honeypot + per-IP rate limit + zod validation; the
  // deposit charge references the opaque waitlistId minted by the intake
  // (never an email), and the webhook receiver verifies PSP signatures the
  // same way /api/billing/webhook does. Reads/refunds under
  // /api/waitlist/reservations stay authorize()-gated.
  "/api/waitlist/deposit/webhook",        // Stripe/Razorpay/M-Pesa deposit webhook receiver (signature-verified)
  "/api/waitlist/deposit",                // public deposit checkout (waitlistId-scoped, rate-limited)
  "/api/waitlist",                        // public waitlist sign-up intake
];

// Route-path substrings indicating a route is a service-to-service surface
// (peer services / job runners / SIS pipeline). These surfaces have NO user
// identity by design — they carry only the shared INTERNAL_SERVICE_TOKEN /
// x-internal-key / AIVO_INTERNAL_SECRET. When the handler ALSO carries a
// recognized internal-token gate (requireServiceToken / requireInternalToken /
// an inline x-service-token / x-internal-key / x-aivo-internal-secret check),
// we treat the route as exempt from `missing_actor_reference` and
// `missing_scope` — the body legitimately has no caller-actor and tenant
// scoping is delegated to the calling peer.
const INTERNAL_ROUTE_PATH_SUBSTRINGS = [
  "/internal/",                           // /api/<svc>/internal/*, /internal/jobs/*, /internal/roster/*
  "/api/comms/internal/",                 // comms-svc internal email/sms/push surfaces
  "/api/admin-svc/internal/",             // admin-svc internal moderation/jobs surfaces
  "/__governance/",                       // data-governance-svc internal DSAR export/erase subscriber surfaces
];

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
// Next route roots: apps/web's BFF and every route.ts of platform-admin,
// help-center and shop (scripts/release/next-route-handlers.mjs). The other
// apps' public routes are listed per app in OTHER_APP_PUBLIC_ROUTES, never
// through web's lists.
const SCAN_ROUTE_ROOTS = [
  { kind: "service-route", root: "services", patternMatch: /\/services\/[^/]+\/src\/(?:[^/]+\/)*routes\/[^/]+\.ts$/ },
  ...NEXT_ROUTE_SCAN_ROOTS.map(({ root }) => ({ kind: "next-route", root, patternMatch: NEXT_ROUTE_FILE_RE })),
];

const SCAN_EXTS = new Set([".ts"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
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
const NEXT_ROUTE_RE = NEXT_ROUTE_FILE_RE;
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
 * GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS handler is a route, whatever its
 * export form. We treat the function
 * body as both the handler body and (effectively) the registration scope
 * (Next.js has no separate "register" step — auth happens inside the body).
 */
function extractNextRoutes(text, filePath) {
  const out = [];
  // Derive a synthetic route path from the file path so the same idor logic
  // can be applied. Convert /apps/web/src/app/api/foo/[bar]/route.ts →
  // /api/foo/:bar
  const slashed = relativize(filePath);
  const location = nextRouteLocation(slashed);
  const app = location?.app ?? "web";
  const routePath = location?.routePath ?? "";
  // Every export form the App Router accepts (async and non-async function,
  // const / alias, local and module re-export): scripts/release/
  // next-route-handlers.mjs. The handler slice is the handler's own body,
  // followed through aliases and re-exports.
  for (const h of findNextRouteHandlers(text, { filePath })) {
    out.push({
      method: h.method.toLowerCase(),
      app,
      routePath,
      registerStart: h.registerStart,
      registerEnd: h.registerEnd,
      registerSlice: h.registerSlice,
      handlerSlice: h.handlerSlice,
      lineNumber: h.lineNumber,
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
  // A gate helper in a route-level preValidation / onRequest hook runs BEFORE
  // body validation (the stricter order: unauthenticated callers never learn
  // the schema). Only gate-named helpers count, so a body normaliser in
  // preValidation is not mistaken for auth.
  /\b(?:preValidation|onRequest)\s*:\s*\[?\s*(?:require|ensure|assert|enforce|authenticate)[A-Z]/,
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
  // Device-fleet surfaces (AivoOS Pads): the ENROLLED DEVICE is the principal.
  // authenticateDevice(db, deviceId, bearerToken) hash-compares the device's
  // enrollment token and the handlers fail closed (401 DEVICE_UNAUTHENTICATED)
  // — same auth class as verifyBearer, with a device identity instead of a
  // user session (apps/web/src/server/services/devices/policy.ts).
  /\bauthenticateDevice\s*\(/,
  // apps/platform-admin: readPlatformSession() reads the host-only
  // aivo_platform_session cookie and validatePlatformClaims(session, {
  // audience, issuer }) verifies it (signature, audience, issuer, expiry,
  // platform role, MFA assurance; apps/platform-admin/src/lib/auth/claims.ts).
  // Every console route answers 401 when the verdict is not ok; this is the
  // platform plane's equivalent of web's getActor()/authorize().
  /\bvalidatePlatformClaims\s*\(/,
  // apps/help-center: hasAttachmentScopedToken(authorization) constant-time
  // compares the purpose-limited HELP_ATTACH_READ_TOKEN bearer (never the
  // broad INTERNAL_SERVICE_TOKEN; unset disables it); the attachment download
  // and maintenance routes answer 401 without it
  // (apps/help-center/src/lib/attachments/token.ts).
  /\bhasAttachmentScopedToken\s*\(/,
  /\bisAuthenticated\b/,
  /\bverifyJWT\b/,
  /\bverifyToken\b/,
  /\bverifyBearer\b/,
  /\bverifySignedRequest\b/,
  /\baudited\s*\(/,         // tenant-svc/audit-client wrapper carries identity
  // Workforce admin-svc boundary handlers whose exact function identity is
  // enforced by verifyRouteRegister (services/admin-svc/src/lib/verify-route-register.ts):
  //   - retiredStaffAlias (legacy-staff-boundary.ts) unconditionally returns
  //     403 governed_workflow_required with zero state read or write.
  //   - auditedConfigValidation (routes/platform-config.ts) delegates to
  //     withAuditedConfigInventory -> fetchWorkforceContext + workforce_context +
  //     decideStaffAccess + appendStaffAuditEvent in a single DB transaction.
  /\bretiredStaffAlias\b/,
  /\bauditedConfigValidation\b/,
  /\bauthorize\s*\(/,        // apps/web BFF authorize("scope:x")
  /\bscopeLearner\s*\(/,     // billing-svc/learner-billing.ts: scopeLearner(db,req,reply,id) runs requireAuth→verifyJWT, then resolves+authorizes the learner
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
  /\bINTERNAL_SERVICE_TOKEN\b/,
  /\bAIVO_INTERNAL_SECRET\b/,
  /\bAIVO_SERVICE_TOKEN\b/,
  /\bSERVICE_TOKEN\b/,
  /\binternal_secret_required\b/,
  // W4 service-token gates added to peer-service surfaces. Same exemption
  // semantics as the legacy `requireAdmin` preHandler — the helper writes
  // 401/503 and returns when the shared INTERNAL_SERVICE_TOKEN is missing
  // or mismatched.
  /\brequireServiceToken\b/,
  /\bresolveServiceIdentity\b/,
  /\brequireInternalToken\b/,
  /\brequireInternalKey\b/,
  /\brequireAgsScoreAccess\s*\(/,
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
  // apps/platform-admin: the RBAC actor built from the validated platform
  // session (can(actorFromSession(session), Permission.X)), the console's
  // per-permission re-check (apps/platform-admin/src/lib/auth/rbac.ts).
  /\bactorFromSession\s*\(\s*session\b/,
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
  // ─────────────────────────────────────────────────────────────────────
  // W4-era actor bindings the script previously didn't recognize:
  //   - Services with a `(request as any).auth` cast (tutor-svc /
  //     learning-svc routes that share a loose Fastify request type).
  //   - `const auth = await verifyJWT(...)` followed by `auth.sub`/`auth.role`
  //     (assessment-svc/data-export and sensory/accessibility profile routes).
  //   - `request.enterpriseContext.actorId` (data-governance-svc, tenant-svc,
  //     status-page-svc — enterprise auth hook puts the actor here).
  //   - `(request as any).actorRole` (status-page-svc legacy binding).
  //   - `const claims = await authenticateRequest(...)` (family-svc routes).
  /\(\s*(?:request|req)\s+as\s+any\s*\)\s*\.\s*auth\b/,
  /\(\s*(?:request|req)\s+as\s+any\s*\)\s*\.\s*user\b/,
  /\(\s*(?:request|req)\s+as\s+any\s*\)\s*\.\s*actor(?:Role|Id)?\b/,
  /\(\s*(?:request|req)\s+as\s+any\s*\)\s*\.\s*claims\b/,
  /\brequest\.enterpriseContext\b/,
  /\benterpriseContext\??\.\s*(?:actorId|actorRole|tenant)\b/,
  /\bauth\??\.\s*(?:sub|role|tenantId|userId)\b/,
  /\bclaims\??\.\s*(?:sub|role|tenantId|userId)\b/,
  // The family-svc / assessment-svc / data-governance pattern of binding the
  // actor via a `const <name> = await <helper>(request, reply)` and then
  // returning early when null. Accept any await-call of a known auth helper.
  /\bconst\s+auth\s*=\s*await\s+(?:authenticate|verifyJWT|require|actorOf|loadActor)/,
  /\bawait\s+authenticateRequest\s*\(/,
  /\bawait\s+actorOf\s*\(/,
  // Audit emitters that close over the request — every audit row is keyed on
  // the caller. The script already detects `audited()`; W3/W4 audit helpers
  // standardized on `emit<Svc>Audit(request, ...)` (emitStatusAudit,
  // emitCommsAudit, emitFamilyAudit, emitAssessmentAudit, etc.). The request
  // arg makes the actor reachable from the audit row.
  /\bemit[A-Z]\w*Audit\s*\(\s*(?:request|req|ctx|db)\b/,
  /\bappendPlatformStaffAudit\s*\(\s*(?:request|req|ctx)\b/,
  /\bauditClient\s*\.\s*(?:emit|record|append)\s*\(/,
  // Workforce admin-svc function-identity handlers verified by verifyRouteRegister
  // (see AUTH_PATTERNS comment above): retiredStaffAlias always refuses with 403,
  // auditedConfigValidation resolves the staff actor inside withAuditedConfigInventory.
  /\bretiredStaffAlias\b/,
  /\bauditedConfigValidation\b/,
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
  // billing-svc: tenant match + billing-manager role (PARENT/admins only;
  // learners and care-team denied). Wraps ensureTenantAccess.
  /\bensureBillingAccess\b/,
  /\bscopeLearner\b/,
  /\btenantId\s*:\s*(?:request|req|ctx|auth|actor|claims|user)\.[\w$.]*tenantId\b/,
  /\btenantId\s*=\s*(?:request|req|ctx|auth|actor|claims|user)\.[\w$.]*tenantId\b/,
  /\bwithTenantScope\b/,
  /\bcheckTutorAccess\b/,        // tutor-svc gate that verifies learner→tenant binding
  /\bresolveTenantIdForLearner\b/, // tutor-svc helper that confirms learner ↔ tenant
  /\brequireSelf(?:OrRole)?\b/,
  /\brequireLearnerAccess(?:Typed)?\b/, // learning-svc helpers that assert learner ↔ actor (Typed: same check, typed 401/404/503)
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
  // ─────────────────────────────────────────────────────────────────────
  // W4 ownership-gate helpers — the fix agents standardized these as the
  // canonical scope filters across tutor-svc / assessment-svc / family-svc /
  // integration-svc. Each helper resolves the learner row and rejects the
  // caller (sends 401/403/404 on reply, returns null) when they aren't the
  // learner / parent of record / accepted teacher / therapist on the care
  // team / platform admin. Recognizing them here prevents flagging every
  // route that delegates to them as a missing_scope false positive.
  /\bloadAuthorizedLearner\s*\(/,        // tutor-svc/src/lib/scope.ts
  /\bscopeLearner\s*\(/,                 // billing-svc/learner-billing.ts: grants only admin / parent-of-record / the learner / same-tenant caller, else 403 (see scopeLearner def)
  /\bcheckAccess\s*\(\s*(?:user|auth|claims|me|viewer|caller)\b/, // assessment-svc routes
  /\bcanAccessLearner\s*\(\s*db\s*,\s*(?:user|auth|claims)\b/,   // assessment-svc lib/learner-access (tenant + relationship scoped)
  /\bcheckIepAccess\s*\(/,                // assessment-svc/src/routes/iep.ts
  /\brequireAgsScoreAccess\s*\(/,         // integration-svc/src/routes/lti.ts
  /\bverifyParentOwnership\s*\(/,         // family-svc/src/auth.ts
  /\bverifyLearnerOwnership\s*\(/,        // tutor-svc/src/routes/{curriculum,homework}.ts
  /\bverifyTeacherAccess\s*\(/,           // family-svc/src/auth.ts
  /\bauthorizeLearnerAccess\s*\(/,        // assessment-svc {sensory,accessibility}-profile
  /\bisParentOrAcceptedCaregiver\s*\(/,   // assessment-svc/src/routes/parent-assessment.ts
  // comms-svc lib/user-scope.ts: resolveUserScope(db, caller, userId, opts)
  // reads the target user's tenant and answers "allowed" only for a platform
  // admin, a district admin of that same tenant, or (when the route opts in)
  // the user themself; every caller refuses anything else. POST
  // /api/comms/push used to pass this audit only because its audit row
  // carried the CALLER's tenantId; once the row was filed under the affected
  // user's tenant (X28) the real scope check was the only one left, and the
  // audit could not see it.
  /\bresolveUserScope\s*\(\s*db\s*,\s*(?:caller|user|auth|claims)\b/,
  // WS2 co-parent seats: resolveParentAssessmentSubmitter(db, userId,
  // learnerId) — assessment-svc parent-assessment.ts. Resolves the caller's
  // submitter identity via parent-of-record OR an ACCEPTED learner_parents
  // seat, fail closed (null → 403 at every site). Successor to
  // isParentOrAcceptedCaregiver on those routes.
  /\bresolveParentAssessmentSubmitter\s*\(/,
  // Discovery run authority: resolveBaselineRunAuthority(db, user, learner) —
  // assessment-svc lib/baseline-run-authority.ts. It replaced canAccessLearner
  // on the run routes (start / respond / pause / finalize / finalization /
  // waiting / state) and is narrower: the learner's own session, the primary
  // parent or a current guardian seat, same-tenant school staff with a live
  // link or campus scope where the active policy permits proctoring, or
  // platform support. Staff never cross tenants; a lookup that cannot decide
  // throws (503), never allows. Every call site refuses on `!authority.allow`
  // (sendRunAuthorityDenied) — DB-backed in test/baseline-run-authority.test.ts.
  /\bresolveBaselineRunAuthority\s*\(\s*db\s*,\s*(?:user|auth|claims)\b/,
  // assessment-svc routes/learner-baseline.ts: authorizeDiscoveryWrite(db,
  // user, learnerId, reply) is the Discovery chapter and complete routes'
  // gate (O25). It loads the learner, answers the frozen not-available 404
  // for an unknown or unrelated one, and decides every other caller with
  // resolveBaselineRunAuthority above; it returns null after replying.
  /\bauthorizeDiscoveryWrite\s*\(\s*db\s*,\s*(?:user|auth|claims)\b/,
  // ─────────────────────────────────────────────────────────────────────
  // Platform-capability gates (capability convergence, @aivo/security
  // PLATFORM_CAPABILITIES): requireCapability / capabilityPreHandler
  // (admin-svc), requirePlatformCapability / platformCapabilityPreHandler
  // (identity-svc), requirePlatformPermission (billing-svc). These admit
  // ONLY platform-operator roles through the canonical fail-closed
  // role×permission policy — the platform plane's scope is the whole
  // fleet by design, so a caller-tenant filter is not the applicable
  // control on these routes.
  /\brequireCapability\s*\(/,
  /\bcapabilityPreHandler\s*\(/,
  /\brequirePlatformCapability\s*\(/,
  /\bplatformCapabilityPreHandler\s*\(/,
  /\brequirePlatformPermission\s*\(/,
  /\bisServiceCaller\s*\(/,               // tutor-svc/src/lib/scope.ts service-token bypass
  // Care-team baseline readiness (ADR 0014) ownership gates:
  //   readAccessFor(db, user, learner) — assessment-svc baseline-requirements:
  //     parent-of-record / same-tenant org roles / ACCEPTED care-team link
  //     only, tenant compared inline, fail closed (null → 403 at every site).
  //   resolveParentLearnerAccess(actor, learnerId) — apps/web family access:
  //     learners row filtered by tenantId AND guardianIds arrayContains the
  //     actor, fail closed (404 at every site).
  //   requireParentSagaContext(learnerId) — apps/web baseline-contributors
  //     shared gate: authorize() + role===parent + resolveParentLearnerAccess,
  //     fail closed before any saga leg runs.
  /\breadAccessFor\s*\(/,
  /\bresolveParentLearnerAccess\s*\(/,
  /\brequireParentSagaContext\s*\(/,
  // family-svc therapist routes resolve `caseloadIds(...)` and then assert
  // `caseloadIds.includes(learnerId)` or `inArray(...table, caseloadIds)`.
  // Recognizing the helper call itself is sufficient — the helper returns
  // only learnerIds the therapist has an ACCEPTED link to.
  /\bcaseloadIds\s*\(/,
  // data-governance-svc helpers: actorOf(request) + requireDsarProcessor /
  // requirePlatformAdmin / isPlatformAdmin gate either platform staff or the
  // own-district admin, then the same route compares `actor.tenantId` to the
  // requested districtId. The require* PascalCase pattern above already
  // catches the helpers; this entry also accepts a bare `actorOf(request)`
  // followed by an inline `actor.tenantId ===` / `isPlatformAdmin(actor)`
  // check in the same scope.
  /\bactorOf\s*\(\s*(?:request|req|ctx)\b/,
  /\bisPlatformAdmin\s*\(/,
  /\bisDistrictAdmin\s*\(/,
  /\bisSchoolAdmin\s*\(/,
  /\brequireDsarProcessor\s*\(/,
  /\brequirePlatformAdmin\s*\(/,
  /\brequireSchoolAdmin\s*\(/,
  /\brequireDistrictAdmin\s*\(/,
  // Inline ownership patterns the W4 fix agents added — `learner.parentId ===
  // auth.sub`, `auth.sub !== parentId`, `learner.parentId !== user.sub`,
  // `learner.userId === user.sub`, etc. These are the bare-bones IDOR check
  // for parent-/learner-owned resources and are functionally a scope filter.
  /\blearner\.parentId\s*(?:===|!==|==|!=)\s*(?:auth|user|claims|me|caller|viewer)\??\.(?:sub|id|userId)\b/,
  /\b(?:auth|user|claims|me|caller|viewer)\??\.(?:sub|id|userId)\s*(?:===|!==|==|!=)\s*learner\.parentId\b/,
  /\blearner\.userId\s*(?:===|!==|==|!=)\s*(?:auth|user|claims|me|caller|viewer)\??\.(?:sub|id|userId)\b/,
  /\b(?:auth|user|claims|me|caller|viewer)\??\.(?:sub|id|userId)\s*(?:===|!==|==|!=)\s*learner\.userId\b/,
  // Caller-vs-URL-param inline ownership check: `user.sub !== userId`,
  // `auth?.sub === userId`, `user.sub !== childId`, etc. The W4 comms-svc /
  // identity-svc / tutor-svc routes use this exact shape when the URL param
  // IS the actor-id field (the route is "act on my own X").
  /\b(?:user|auth|claims|me|caller|viewer|payload)\??\.(?:sub|id|userId)\s*(?:===|!==|==|!=)\s*(?:userId|parentId|learnerId|childId|guardianId|studentId|teacherId|therapistId|caregiverId)\b/,
  /\b(?:userId|parentId|learnerId|childId|guardianId|studentId|teacherId|therapistId|caregiverId)\s*(?:===|!==|==|!=)\s*(?:user|auth|claims|me|caller|viewer|payload)\??\.(?:sub|id|userId)\b/,
  // Drizzle WHERE clauses keyed on the caller-owned columns (`userId`,
  // `parentId`, `teacherUserId`, `therapistUserId`, `caregiverUserId`,
  // `acceptedById`, `createdById`) — these constrain the rowset to the
  // caller's own. W4 used these on session revoke, in-app notifications,
  // therapist caseload, etc.
  /\beq\s*\(\s*[A-Za-z_$][\w$.]*\.(?:userId|parentId|teacherUserId|therapistUserId|caregiverUserId|acceptedById|createdById|ownerId|requesterId|requesterUserId)\s*,/,
  /\bwhere\s*\([^)]*(?:userId|parentId|teacherUserId|therapistUserId|caregiverUserId|acceptedById|createdById|ownerId)/,
  // Caller-scoped resolver helpers: `someResolver(db, id, callerTenant,
  // callerSub)` — the W4 tutor-svc entitlements route forwards the caller
  // tenant + sub to a downstream resolver that enforces tenant_mismatch.
  /\b[A-Za-z_$][\w$]*\s*\(\s*[^)]*,\s*caller(?:Tenant|Sub|Id|UserId)\b/,
  /\b[A-Za-z_$][\w$]*\s*\(\s*[^)]*,\s*(?:auth|user|claims)\??\.sub\b/,
  /\b[A-Za-z_$][\w$]*\s*\(\s*[^)]*,\s*(?:auth|user|claims)\??\.tenantId\b/,
  // The roster-membership check the W4 family-svc therapist routes use:
  // `if (!ids.includes(learnerId)` after `const ids = await caseloadIds(...)`.
  // We accept either the includes() form OR an `inArray(...table.learnerId,
  // ids)` follow-up.
  /\b\w*[iI]ds?\.includes\s*\(\s*learnerId\b/,
  /\binArray\s*\([^)]*\.learnerId\b[^)]*,\s*\w*[iI]ds?\b/,
  // `learner_teachers` / `learner_therapists` / `learner_caregivers` link-table
  // lookups gated on the caller sub are W4's "is this caller on the care team"
  // check. eq(learnerTeachers.teacherUserId, auth.sub) etc.
  /\beq\s*\(\s*learner(?:Teachers|Therapists|Caregivers)\.(?:teacherUserId|therapistUserId|caregiverUserId)\s*,\s*(?:auth|user|claims|me|caller|viewer)\??\.(?:sub|id)\b/,
  // `onRoster` / `inRoster` lookup helpers used by some teacher routes.
  /\bonRoster\s*\(/,
  /\binRoster\s*\(/,
  // BFF/handler pattern with `(request|req as any).auth` cast — the W4 fix
  // agents added `(request as any).auth.role === "service"` short-circuits
  // and `(request as any).auth.sub`-based ownership checks in routes that
  // share a generic Fastify request shape. Treat a cast-followed-by-`.auth.*`
  // as a scope-aware reference.
  /\(\s*(?:request|req)\s+as\s+any\s*\)\s*\.\s*auth\??\.(?:sub|tenantId|role)\b/,
  /\(\s*(?:request|req)\s+as\s+any\s*\)\s*\.\s*user\??\.(?:sub|tenantId|role)\b/,
  // `request.enterpriseContext.tenant.tenantId` — enterprise auth hook
  // installs the binding; comparing it (or forwarding it) constrains scope.
  /\brequest\.enterpriseContext\b/,
  /\benterpriseContext\??\.\s*tenant\b/,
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

// Exact public paths, for a pre-auth surface whose prefix other (authed)
// routes may share. A substring entry would exempt those too.
const PUBLIC_ROUTE_EXACT = new Set([
  // IX04 LTI Dynamic Registration: the LMS opens this page with no AIVO
  // session. The credential is the signed, tenant-bound, single-use
  // `aivo_registration` token (HS256, jti claimed once); the tenant comes
  // from that token, never from the caller.
  "/api/lti/register",
  // D20 N1: the learner instant login is closed. The route refuses every
  // request with 403 before reading the body or the database, so there is no
  // actor to check. services/identity-svc/tests/learner-instant-sso-closed.test.ts
  // pins the refusal; remove this entry when the route reopens as a
  // provider-verified sign-in. Exact, so a new route under /api/sso/instant/,
  // or one that extends this path, is still checked.
  "/api/sso/instant/:provider/login",
]);

// Pre-auth routes of the other Next apps, by app and exact URL path, each with
// its reason. web's PUBLIC_ROUTE_SUBSTRINGS / PUBLIC_ROUTE_EXACT never apply to
// these apps: a reason written for a web route does not cover another app's
// route that happens to share its path.
const OTHER_APP_PUBLIC_ROUTES = {
  "platform-admin": {
    "/health": "liveness probe scraped by the kubelet with no session",
    "/api/health": "liveness probe scraped with no session",
    "/api/ready": "readiness probe scraped with no session",
    "/api/auth/login": "the login door mints the session, so none can exist yet; it forwards the password to identity-svc's internal-key-gated platform door",
    "/api/auth/logout": "logout only clears the platform session cookie and must work with an expired one",
    "/api/auth/sso/start": "pre-session SSO redirect (state and nonce issued here, checked at the callback)",
    "/api/auth/sso/callback": "pre-session SSO callback: the IdP code plus the state cookie are the credential",
    // Pre-session MFA doors: the aivo_platform_mfa_challenge cookie set by
    // /api/auth/login is the credential. Each handler refuses with 440
    // CHALLENGE_EXPIRED without it and forwards it to identity-svc's
    // internal-key-gated admin MFA doors, which verify it (purpose "mfa").
    // No session exists yet: these routes mint it. Same class as web's
    // /api/auth/verify-mfa and /api/auth/mfa/* entries.
    "/api/auth/mfa": "pre-session MFA code completion (challenge cookie is the credential)",
    "/api/auth/mfa/resend": "pre-session MFA code resend (challenge cookie is the credential)",
    "/api/auth/mfa/webauthn/options": "pre-session passkey ceremony open (challenge cookie is the credential)",
    "/api/auth/mfa/webauthn/verify": "pre-session passkey ceremony completion (challenge cookie and ceremony token are the credential)",
  },
  // The help center is a public site: readers and people asking for support
  // have no AIVO session. Every write below is IP-rate-limited, schema-
  // validated, stores no caller identity beyond what the form asks for, and
  // never reads or writes user, learner or tenant state.
  "help-center": {
    "/api/health": "liveness probe scraped with no session",
    "/api/feedback": "anonymous article helpfulness vote (30/min/IP, slug must exist)",
    "/api/search": "public article search",
    "/api/search/failure": "anonymous no-result search log (query text and locale only, 60/min/IP)",
    "/api/support/requests": "signed-out Contact Support form (5 per 10 min per IP, honeypot, consent required)",
    "/api/support/attachments": "upload-first attachment for the Contact Support form (20 per 10 min per IP, malware-scanned before it is served); GET is the uploader's health probe",
    "/api/support/attachments/:id": "removes an upload no request has claimed; the unguessable upload id is the capability and claimed rows are never deletable here",
    "/api/support/attachments/:id/status": "scan status of an upload, by its unguessable id",
  },
  // The shop is a guest storefront: no AIVO account is involved.
  shop: {
    "/api/health": "liveness probe scraped with no session",
    "/api/catalog": "public product catalog",
    "/api/checkout": "guest checkout: store-origin check, trusted client IP rate limit, server-side prices; no account",
    "/api/webhooks/stripe": "Stripe webhook receiver: stripe.webhooks.constructEvent verifies the signature with SHOP_STRIPE_WEBHOOK_SECRET before anything is read; same class as /api/billing/webhook",
  },
};

function isOtherAppPublicRoute(app, routePath) {
  return Object.prototype.hasOwnProperty.call(OTHER_APP_PUBLIC_ROUTES[app] ?? {}, routePath);
}

function isPublicRoute(routePath, app = "web") {
  if (app !== "web") return isOtherAppPublicRoute(app, routePath);
  if (PUBLIC_ROUTE_EXACT.has(routePath)) return true;
  for (const p of PUBLIC_ROUTE_SUBSTRINGS) {
    if (routePath.includes(p)) return true;
  }
  return false;
}

/**
 * Internal service-to-service endpoints have NO user identity by design — they
 * are called by peer services (admin-svc → billing-svc → comms-svc, SIS roster
 * pipeline, internal cron triggers, math-recognizer / responsible-ai /
 * science-solver / subject-brain — single-purpose recognizers tutor-svc and
 * learning-svc call) with the shared INTERNAL_SERVICE_TOKEN / x-internal-key /
 * x-aivo-internal-secret rather than a user bearer. Asking such a route to
 * read `req.user.tenantId` is wrong by construction — the caller IS a service.
 * We exempt these from `missing_actor_reference` and `missing_scope` when
 * EITHER:
 *   (a) the route PATH lives under /internal/ (admin-svc/internal-jobs,
 *       comms-svc/internal/*, identity-svc/internal-roster, ...) AND a
 *       recognized service-token gate is present in the route registration /
 *       handler scope; OR
 *   (b) the route registration carries one of the per-svc service-token
 *       preHandlers (requireServiceToken / requireInternalToken /
 *       requireInternalKey / requireAgsScoreAccess) regardless of path. This
 *       covers single-purpose recognizer services whose entire HTTP surface
 *       is the peer-service contract — the path stays `/api/<svc>/<verb>`
 *       (math-recognizer, science-solver, responsible-ai, subject-brain,
 *       recommendation-svc/propose, integration-svc AGS write).
 *
 * The missing_auth check still applies — a route with NO token gate at all
 * is still a defect (anyone reachable can call it).
 */
function isInternalServiceRoute(routePath, scopeText, fileText) {
  // The token-gate marker may live anywhere in the file (e.g.
  // services/admin-svc/src/routes/internal-jobs.ts hoists the
  // x-aivo-internal-secret header name to a module-scope const). Search the
  // route scope first, then fall back to the whole file when the path itself
  // is under /internal/ — that path prefix is sufficient context to look
  // outside the registration.
  const haystackRoute = scopeText || "";
  const hasGateInScope =
    /\brequireServiceToken\b/.test(haystackRoute) ||
    /\bresolveServiceIdentity\b/.test(haystackRoute) ||
    /\brequireInternalToken\b/.test(haystackRoute) ||
    /\brequireInternalKey\b/.test(haystackRoute) ||
    /\brequireAgsScoreAccess\b/.test(haystackRoute) ||
    /\bx-service-token\b/i.test(haystackRoute) ||
    /\bx-internal-key\b/i.test(haystackRoute) ||
    /\bx-aivo-internal-secret\b/i.test(haystackRoute) ||
    /\bINTERNAL_SERVICE_KEY\b/.test(haystackRoute) ||
    /\bINTERNAL_SERVICE_TOKEN\b/.test(haystackRoute) ||
    /\bAIVO_INTERNAL_SECRET\b/.test(haystackRoute) ||
    /\bINTERNAL_HEADER\b/.test(haystackRoute);
  const pathLooksInternal = INTERNAL_ROUTE_PATH_SUBSTRINGS.some((p) =>
    routePath.includes(p),
  );
  // /internal/* path: accept gate evidence ANYWHERE in the file. The route
  // bodies often dereference a module-scope INTERNAL_HEADER const + an
  // `expected = process.env.AIVO_INTERNAL_SECRET` cached at top of file.
  if (pathLooksInternal) {
    if (hasGateInScope) return true;
    const fileHay = fileText || "";
    return (
      /\brequireServiceToken\b/.test(fileHay) ||
      /\bresolveServiceIdentity\b/.test(fileHay) ||
      /\brequireInternalToken\b/.test(fileHay) ||
      /\brequireInternalKey\b/.test(fileHay) ||
      /\bx-service-token\b/i.test(fileHay) ||
      /\bx-internal-key\b/i.test(fileHay) ||
      /\bx-aivo-internal-secret\b/i.test(fileHay) ||
      /\bINTERNAL_SERVICE_KEY\b/.test(fileHay) ||
      /\bINTERNAL_SERVICE_TOKEN\b/.test(fileHay) ||
      /\bAIVO_INTERNAL_SECRET\b/.test(fileHay)
    );
  }
  // apps/help-center attachment maintenance (the k8s CronJob target): the
  // purpose-limited HELP_ATTACH_READ_TOKEN bearer is the caller; there is no
  // person. hasAttachmentScopedToken (apps/help-center/src/lib/attachments/
  // token.ts) constant-time compares it and the route answers 401 without it;
  // the broad INTERNAL_SERVICE_TOKEN does not grant.
  if (/\bif\s*\(\s*!\s*hasAttachmentScopedToken\s*\(/.test(haystackRoute)) return true;
  if (!hasGateInScope) return false;
  // Standalone peer-service contract: a dedicated requireServiceToken /
  // requireInternalKey / requireInternalToken / requireAgsScoreAccess preHandler
  // is the marker — these helpers never accept a user bearer.
  return (
    /\bpreHandler\s*:\s*(?:requireServiceToken|requireInternalToken|requireInternalKey|requireAgsScoreAccess)\b/.test(
      scopeText,
    ) ||
    /\bpreHandler\s*:\s*\[\s*(?:requireServiceToken|requireInternalToken|requireInternalKey|requireAgsScoreAccess)\b/.test(
      scopeText,
    )
  );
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
    const { method, app, routePath, registerSlice, handlerSlice, lineNumber } = route;
    if (isPublicRoute(routePath, app)) continue;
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

    // Service-to-service internal endpoints (under /internal/*) gated by the
    // shared INTERNAL_SERVICE_TOKEN have no caller identity and no per-call
    // scope — the calling peer service IS the principal. They legitimately
    // bypass `missing_actor_reference` and `missing_scope`; only the
    // `missing_auth` check below still applies to flag a /internal/ route
    // without any token gate.
    const isInternalSvcRoute = isInternalServiceRoute(routePath, scopeText, text);

    if (isMutating) {
      if (!isAuthOk) {
        add(
          "P0",
          file,
          lineNumber,
          `${method.toUpperCase()} ${routePath} has no auth/preHandler/authorize guard (missing_auth)`,
          trimSnippet(registerSlice.split("\n").slice(0, 2).join(" ")),
        );
      } else if (!isInternalSvcRoute) {
        // Auth helper present but the handler body never reads caller identity.
        // We allow either a direct actor reference, OR a call to a `require*`/
        // `ensure*`/`authorize*` gate inside the body (even when the gate's
        // return value is discarded — admin routes commonly use it for the
        // side effect of writing a 401/403). The W4 ownership gates
        // (loadAuthorizedLearner / verifyParentOwnership / checkAccess /
        // checkIepAccess / verifyLearnerOwnership / authorizeLearnerAccess /
        // isParentOrAcceptedCaregiver / caseloadIds) close over the request and
        // resolve the caller actor from `req.auth` / `req.user` themselves; a
        // handler that delegates the ownership check to one of them IS
        // caller-aware (any 401/403 they issue is keyed on the caller sub).
        // The handler may delegate the gate to a preHandler declared in the
        // route options (registerSlice). A preHandler that itself is a
        // require<Role>* / authenticate* / authorize* helper has already
        // bound + validated the actor before the handler runs, so the
        // handler body is implicitly caller-aware (only the right actor
        // reaches it).
        const callsGate =
          /\b(?:require|ensure|assert|enforce|authorize|authenticate|verifyJWT|tenantScope|getActor|getCurrent(?:User|Actor)|audited)[A-Z_$]\w*\s*\(/.test(
            scopeText,
          ) ||
          /\bauthorize\s*\(/.test(scopeText) ||
          /\bgetActor\s*\(/.test(scopeText) ||
          /\btenantScope\s*\(/.test(scopeText) ||
          /\bloadAuthorizedLearner\s*\(/.test(scopeText) ||
          /\bverifyParentOwnership\s*\(/.test(scopeText) ||
          /\bverifyLearnerOwnership\s*\(/.test(scopeText) ||
          /\bverifyTeacherAccess\s*\(/.test(scopeText) ||
          /\bauthorizeLearnerAccess\s*\(/.test(scopeText) ||
          /\bisParentOrAcceptedCaregiver\s*\(/.test(scopeText) ||
          /\bcheckIepAccess\s*\(/.test(scopeText) ||
          /\bcheckAccess\s*\(\s*(?:user|auth|claims|me|viewer|caller)\b/.test(scopeText) ||
          /\bcaseloadIds\s*\(/.test(scopeText) ||
          /\bactorOf\s*\(/.test(scopeText) ||
          /\bisServiceCaller\s*\(/.test(scopeText) ||
          /\benforceTenantPolicy\s*\(/.test(scopeText) ||
          // A preHandler that names a require<Role>* / authenticate* helper
          // gates the route at the framework level — by the time the handler
          // runs, the actor is implicitly the authorized role. (subscribers.ts
          // DELETE preHandler: requirePlatformAdmin() is the canonical case.)
          /\bpreHandler\s*:\s*[A-Za-z_$][\w$]*[A-Z]\w*\s*[(),}]/.test(registerSlice) ||
          // Same file-wide closure fallback the IDOR check uses: if the route
          // delegates to a same-file helper that itself calls one of the gates
          // above, the gate is reachable from this handler.
          (handlerCallsHelper &&
            (/\bloadAuthorizedLearner\s*\(/.test(text) ||
              /\bverifyParentOwnership\s*\(/.test(text) ||
              /\bverifyLearnerOwnership\s*\(/.test(text) ||
              /\bauthorizeLearnerAccess\s*\(/.test(text) ||
              /\bcheckIepAccess\s*\(/.test(text) ||
              // LS-3 studio ownership gate (learning-svc routes/lesson-studio.ts):
              // authorizeStudioLearner(request, db, learnerId, action) resolves the
              // caller through checkLearnerAccess(request, ...) + request.auth.role
              // and refuses before any handler logic runs. The lesson-studio-work
              // handlers delegate to it through the same-file studioStepContext
              // closure, so the gate is reachable from every flagged handler —
              // the exact W4 delegation pattern the helpers above cover.
              /\bauthorizeStudioLearner\s*\(/.test(text)));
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
    if (acceptsScopedIdentifier(routePath, handlerSlice, registerSlice) && !isInternalSvcRoute) {
      const hasScope =
        hasTenantScopeFilter(scopeText) ||
        // Next route helpers often wrap the actor binding outside the handler;
        // accept a file-wide scope filter too.
        (isNext && hasTenantScopeFilter(text)) ||
        // Fastify route file fallback: the W4 pattern is to define a small
        // closure inside `register*Routes(app)` that calls verifyParentOwnership
        // / loadAuthorizedLearner / checkAccess / authorizeLearnerAccess /
        // checkIepAccess / isParentOrAcceptedCaregiver / verifyLearnerOwnership
        // / caseloadIds, and every route in the file then calls that closure
        // (e.g. `const learnerId = await authLearner(request, reply);`). The
        // handler body itself doesn't repeat the gate, but the file does. So
        // when the handler body invokes any helper (a `someFn(request, reply)`
        // call) and the file scope contains a recognized ownership-helper
        // call, accept that as the scope filter.
        (handlerCallsHelper && hasTenantScopeFilter(text));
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
