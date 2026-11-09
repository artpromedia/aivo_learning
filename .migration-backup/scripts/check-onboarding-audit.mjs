#!/usr/bin/env node
/**
 * check-onboarding-audit.mjs
 *
 * End-to-end audit of the production onboarding chain:
 *
 *   1. Signup       — apps/web/src/app/(auth)/signup must POST to a real
 *                     register endpoint that creates a user in identity-svc
 *                     (and triggers verify-email via comms-svc), NOT just
 *                     fall through to signInWithRole's demo-session fallback.
 *   2. Verify       — there must be a /verify-email page in apps/web/src/app
 *                     that consumes identity-svc /api/auth/verify-email and
 *                     flips the user's verified flag in the DB.
 *   3. Role select  — apps/web/src/components/auth/RoleSelect (or equivalent)
 *                     and onboarding role pickers must POST to a real role
 *                     claim endpoint; cosmetic-only role pickers fail.
 *   4. Tenant ctx   — tenant assignment must hit tenant-svc with an auth
 *                     header and emit an audit event (not be defaulted to a
 *                     hardcoded ROLE_DEFAULT_USER / DEFAULT_TENANT_ID).
 *   5. First action — the post-onboarding dashboard route must render
 *                     user-specific data (no fixture imports, no MOCK_USERS,
 *                     no Date.now() placeholder ids).
 *   6. Invite accept — /accept-invite + /invite/[token] + LearnerProfileForm
 *                     must drive real token-bound family-svc / admin-svc
 *                     endpoints; setScreen()-only handlers (no Result.status
 *                     inspection, no error surfacing) fail.
 *   7. Credentials  — SigninForm `defaultValue="parent@example.com"` and
 *                     AdminSigninForm `defaultValue="alex@schooldistrict.org"`
 *                     ship a fake identity into the production login form.
 *
 * Severities:
 *   P0 — the surface is a `fake_success` (form submit pretends to persist
 *        but discards data, OR the only "real" path falls through to a
 *        local mock session).
 *   P1 — the surface is partially_wired or hardcoded (credentials prefill,
 *        TODO comments, missing await, missing error-state branch).
 *   P2 — scaffolding gaps (e.g. /verify-email page route missing).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    suppress the prefix banner
 *
 * Output:
 *   - Human:   "[P0] path:line  message" then "    > evidence"
 *   - File:    .sweep/findings-check-onboarding-audit.json (ran_at always null)
 *
 * Exit: 1 if any P0 or P1 finding, else 0.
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

const SCRIPT_NAME = "check-onboarding-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — paths/snippets we explicitly skip. Tight + commented.
// Do NOT add suspect.json findings here — those are real defects.
// ---------------------------------------------------------------------------
const ALLOW_PATH_SUFFIXES = [
  // Demo-login indirection module is intentionally NOT bundled in prod logins
  // unless IDENTITY_DEMO_LOGINS env is set. It's a dev/staging conduit.
  "apps/web/src/lib/auth/demo-login.ts",
];

// Substrings that, when present in evidence, suppress the finding.
// Keep empty unless we have a true false-positive class.
const ALLOW_EVIDENCE_SUBSTRINGS = [
  // baseline-adaptive intro/handoff screen: the "Save and come back later"
  // button navigates home BEFORE the adaptive session is created (sessionId is
  // null, no item answered yet), so there is no partial state to flush. Marked
  // inline with this token at the call site.
  "baseline-intro-safe",
];

// ---------------------------------------------------------------------------
// Scope — production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/mobile/src",
  "services",
  "packages",
];

const SCAN_EXTS = new Set([".ts", ".tsx"]);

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
  "/scripts/check-",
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

// ---------------------------------------------------------------------------
// Helpers — single shared file walker, memoized read.
// ---------------------------------------------------------------------------
const fileCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) if (slashed.includes(sub)) return true;
  for (const suffix of EXCLUDE_FILE_SUFFIXES) if (slashed.endsWith(suffix)) return true;
  for (const allow of ALLOW_PATH_SUFFIXES) if (slashed.endsWith(allow)) return true;
  // Skip scripts/ entirely except this file's own neighbors (the suite).
  if (/\/scripts\//.test(slashed) && !/\/apps\/.*\/scripts\//.test(slashed)) {
    // already covered above by /scripts/check- but be explicit for nested
  }
  if (/\/apps\/[^/]+\/scripts\//.test(slashed)) return true;
  if (/\/packages\/[^/]+\/scripts\//.test(slashed)) return true;
  return false;
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const slashed = (full + "/").split(path.sep).join("/");
      let skip = false;
      for (const sub of EXCLUDE_SUBPATHS) if (slashed.includes(sub)) { skip = true; break; }
      if (skip) continue;
      walk(full, out);
    } else if (entry.isFile()) {
      if (SCAN_EXTS.has(path.extname(full)) && !isExcluded(full)) out.push(full);
    }
  }
}

function gatherFiles() {
  const out = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    walk(full, out);
  }
  return out;
}

function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  fileCache.set(file, text);
  return text;
}

function existsRel(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function readRel(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  return readFile(full);
}

function findLine(text, pattern) {
  if (!text) return 0;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (typeof pattern === "string" ? lines[i].includes(pattern) : pattern.test(lines[i])) {
      return i + 1;
    }
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Findings sink.
// ---------------------------------------------------------------------------
const findings = [];
const finger = new Set();

function pushFinding(severity, file, line, message, evidence) {
  for (const allow of ALLOW_EVIDENCE_SUBSTRINGS) {
    if (evidence && evidence.includes(allow)) return;
  }
  const ev = (evidence || "").trim().replace(/\s+/g, " ").slice(0, 240);
  const fp = `${severity}|${file}|${line}|${message}`;
  if (finger.has(fp)) return;
  finger.add(fp);
  findings.push({ severity, file, line: line || 0, message, evidence: ev });
}

// ---------------------------------------------------------------------------
// Step 1: SIGNUP — must POST to real /api/auth/register that creates a user
// in identity-svc and triggers verify-email through comms-svc.
// ---------------------------------------------------------------------------
function auditSignup() {
  // 1a. The Next signup page exists.
  const signupPage = "apps/web/src/app/(auth)/signup/page.tsx";
  const signupForm = "apps/web/src/components/auth/SignupForm.tsx";

  const signupSrc = readRel(signupForm);
  if (!signupSrc) {
    pushFinding(
      "P1",
      signupForm,
      0,
      "Signup form module is missing; cannot verify signup chain",
      "expected SignupForm.tsx in apps/web/src/components/auth/",
    );
  } else {
    // 1b/1c. The signup form must POST to a real registration endpoint, not
    // signInWithRole (which logs the user in as a demo parent). We combine
    // these into ONE P0 per file so we don't double-report the same line.
    const fakeActionLine = findLine(signupSrc, /action=\{signInWithRole\}/);
    const hasRealRegister =
      /\b(?:api\.(?:register|createAccount|signup)|fetch\(\s*["'`]\/api\/auth\/register["'`])/.test(signupSrc);
    if (fakeActionLine > 0 && !hasRealRegister) {
      pushFinding(
        "P0",
        signupForm,
        fakeActionLine,
        "Signup form submits to signInWithRole (demo session) instead of POSTing to /api/auth/register — no real identity-svc user is created (fake_success)",
        (signupSrc.split("\n")[fakeActionLine - 1] || "").trim(),
      );
    } else if (fakeActionLine > 0) {
      pushFinding(
        "P0",
        signupForm,
        fakeActionLine,
        "Signup form action is signInWithRole — that helper falls back to a demo session, masking identity-svc failures",
        (signupSrc.split("\n")[fakeActionLine - 1] || "").trim(),
      );
    } else if (!hasRealRegister) {
      const submitLine = findLine(signupSrc, /<form\b/) || 1;
      pushFinding(
        "P0",
        signupForm,
        submitLine,
        "Signup form has no call to api.register / api.signup / POST /api/auth/register — submission is a fake_success",
        (signupSrc.split("\n")[submitLine - 1] || "").trim(),
      );
    }
    // 1d. The signup form should never call setSession or signInWithRole as
    // the success branch — that's the demo path.
    const demoFallthrough = findLine(signupSrc, /\bsignInWithRole\b/);
    if (demoFallthrough > 0) {
      pushFinding(
        "P1",
        signupForm,
        demoFallthrough,
        "Signup form imports/calls signInWithRole — that helper falls back to ROLE_DEFAULT_USER demo session on identity-svc failure (silent fake_success)",
        (signupSrc.split("\n")[demoFallthrough - 1] || "").trim(),
      );
    }
  }

  // 1e. Verify identity-svc has /api/auth/register at all (otherwise an
  // outright missing scope — P1).
  const identityAuth = readRel("services/identity-svc/src/routes/auth.ts");
  if (identityAuth) {
    if (!/"\/api\/auth\/register"/.test(identityAuth) && !/'\/api\/auth\/register'/.test(identityAuth)) {
      pushFinding(
        "P1",
        "services/identity-svc/src/routes/auth.ts",
        1,
        "identity-svc has no /api/auth/register route — signup cannot create a real user",
        "expected: app.post(\"/api/auth/register\", …)",
      );
    }
    // 1f. The register route must trigger comms-svc verify-email path.
    // We accept either a direct fetch to comms OR a helper like
    // issueAndSendEmailVerification / sendVerificationEmail (which in turn
    // hits comms-svc — we check the helper body separately below).
    if (/"\/api\/auth\/register"/.test(identityAuth)) {
      const blockMatch = identityAuth.match(/"\/api\/auth\/register"[\s\S]{0,8000}?(?=app\.post|app\.get|app\.delete|app\.put|export\b|\}\);?\s*\n\s*app\.)/);
      const block = blockMatch ? blockMatch[0] : "";
      const triggers = /comms.*verify-email|\/api\/comms\/internal\/verify-email|sendVerificationEmail|issueAndSendEmailVerification|emailVerificationTokens/;
      if (block && !triggers.test(block)) {
        const blockStart = identityAuth.indexOf("\"/api/auth/register\"");
        const lineNo = (identityAuth.slice(0, blockStart).match(/\n/g) || []).length + 1;
        pushFinding(
          "P1",
          "services/identity-svc/src/routes/auth.ts",
          lineNo,
          "identity-svc /api/auth/register does not invoke comms-svc verify-email — new users get no verification email",
          "missing fetch to /api/comms/internal/verify-email or sendVerificationEmail helper inside the register handler",
        );
      }
    }
  }

  // 1g. The web BFF should expose a /api/auth/register route (or proxy) so
  // the form has somewhere to POST. We don't enforce a specific path layout,
  // but absence of ANY register-shaped route in apps/web/src/app/api/auth is
  // a P1 partially_wired indicator.
  const bffAuthDir = path.join(ROOT, "apps/web/src/app/api/auth");
  if (fs.existsSync(bffAuthDir)) {
    const bffEntries = fs.readdirSync(bffAuthDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    if (!bffEntries.includes("register") && !bffEntries.includes("signup")) {
      pushFinding(
        "P1",
        "apps/web/src/app/api/auth/",
        1,
        "Web BFF has no /api/auth/register or /api/auth/signup route — the signup form has no real submit target",
        `existing auth routes: ${bffEntries.join(", ") || "(none)"}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Step 2: VERIFY — the verification link route must exist and call the
// identity-svc verify endpoint, then mark the user verified in the DB.
// ---------------------------------------------------------------------------
function auditVerify() {
  // 2a. Look for any verify-email page in apps/web/src/app — covers
  // (auth)/verify-email, /verify-email, /auth/verify-email etc.
  let foundVerifyPage = null;
  function search(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        // Only the verification-LINK landing surface counts (directories
        // literally named "verify-email"): the Clerk OTP steps live under
        // .../email/verify and .../signin/verify and are a different surface
        // (codes verified by Clerk, not the identity-svc token endpoint).
        if (e.name === "verify-email") {
          const pagePath = path.join(full, "page.tsx");
          if (fs.existsSync(pagePath)) {
            foundVerifyPage = relativize(pagePath);
            return;
          }
        }
        search(full);
        if (foundVerifyPage) return;
      }
    }
  }
  search(path.join(ROOT, "apps/web/src/app"));

  if (!foundVerifyPage) {
    pushFinding(
      "P1",
      "apps/web/src/app/",
      1,
      "No /verify-email page found in the web app — the link in the verification email lands on a 404",
      "expected apps/web/src/app/**/verify-email/page.tsx",
    );
  } else {
    // 2b. The verify page must call the verify-email endpoint and not
    // fake-succeed locally.
    const src = readRel(foundVerifyPage) || "";
    const callsVerify = /\/api\/auth\/verify-email|api\.verifyEmail|verifyEmail\s*\(/.test(src);
    if (!callsVerify) {
      pushFinding(
        "P0",
        foundVerifyPage,
        1,
        "Verify-email page does not POST/GET the identity-svc verify endpoint — verification is a fake_success",
        "no /api/auth/verify-email reference in page source",
      );
    }
  }

  // 2c. identity-svc must define /api/auth/verify-email and must update the
  // user row (set verified true) — not just no-op for security.
  const identityAuth = readRel("services/identity-svc/src/routes/auth.ts");
  if (identityAuth) {
    if (!/"\/api\/auth\/verify-email"/.test(identityAuth) && !/'\/api\/auth\/verify-email'/.test(identityAuth)) {
      pushFinding(
        "P1",
        "services/identity-svc/src/routes/auth.ts",
        1,
        "identity-svc missing /api/auth/verify-email route — verification link cannot mark user verified",
        "expected: app.post(\"/api/auth/verify-email\", …) or app.get(…)",
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Step 3: ROLE SELECTION — RoleSelect / onboarding role pickers must POST
// to a real role claim endpoint, not just setState/redirect locally.
// ---------------------------------------------------------------------------
function auditRoleSelection() {
  // 3a. Find candidate role pickers in apps/web/src/components/auth/.
  const authDir = path.join(ROOT, "apps/web/src/components/auth");
  if (fs.existsSync(authDir)) {
    const entries = fs.readdirSync(authDir).filter((n) => /Role|Picker/i.test(n));
    // The codebase chose to inline the role picker in SigninForm.tsx instead
    // of a stand-alone RoleSelect. That's acceptable for sign-in (server
    // already knows the role); for the SIGNUP path it's a defect — there's
    // no role claim step at all.
    const signupSrc = readRel("apps/web/src/components/auth/SignupForm.tsx") || "";
    // Signup form hardcodes role=parent — there's no role chooser AND no
    // post-signup role claim. That's partially_wired.
    if (/<input\s+type=["']hidden["']\s+name=["']role["']\s+value=["']parent["']/.test(signupSrc)) {
      const ln = findLine(signupSrc, /value=["']parent["']/);
      pushFinding(
        "P1",
        "apps/web/src/components/auth/SignupForm.tsx",
        ln,
        "Signup hardcodes role=\"parent\" — no role selection step and no downstream call to a role-claim endpoint",
        (signupSrc.split("\n")[ln - 1] || "").trim(),
      );
    }
    if (entries.length === 0) {
      pushFinding(
        "P2",
        "apps/web/src/components/auth/",
        1,
        "No dedicated RoleSelect component exists in components/auth — onboarding role-claim flow inlined ad-hoc per page",
        `directory contents do not include Role*/Picker* file`,
      );
    }
  }

  // 3b. Onboarding pages must not redirect on role-touch without persisting.
  // We scan onboarding/*/page.tsx for buttons that call router.push without
  // an `await api.*` in the same handler.
  const onbDir = path.join(ROOT, "apps/web/src/app/onboarding");
  if (fs.existsSync(onbDir)) {
    const onbPages = [];
    walk(onbDir, onbPages);
    for (const file of onbPages) {
      if (!file.endsWith("page.tsx")) continue;
      const src = readFile(file);
      if (!src) continue;
      const rel = relativize(file);
      // Specifically — pin-gate "Ask a grown-up" / baseline "Take a break"
      // patterns: a Link or router.push that abandons partial state without
      // calling api.savePartial / api.persistState. These are P1
      // partially_wired (the click leaves data on the floor).
      if (/router\.push\(\s*["'`]\/parent\/home["'`]\s*\)/.test(src)) {
        const ln = findLine(src, /router\.push\(\s*["'`]\/parent\/home["'`]\s*\)/);
        const around = src.split("\n").slice(Math.max(0, ln - 6), ln + 1).join("\n");
        if (!/\bawait\s+api\./.test(around)) {
          pushFinding(
            "P1",
            rel,
            ln,
            "Onboarding step routes to /parent/home without persisting partial state (no awaited api.* call near handler)",
            (src.split("\n")[ln - 1] || "").trim(),
          );
        }
      }
      // <Link href="/parent/home"> from a child-facing onboarding screen
      // discards progress too.
      if (/<Link\s+href=["']\/parent\/home["']/.test(src) && /\/onboarding\/(pin-gate|baseline|brain-review|create-pin)\//.test(rel)) {
        const ln = findLine(src, /<Link\s+href=["']\/parent\/home["']/);
        pushFinding(
          "P1",
          rel,
          ln,
          "Onboarding escape Link to /parent/home does not flush partial state — partially_wired",
          (src.split("\n")[ln - 1] || "").trim(),
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Step 4: TENANT/SCHOOL CONTEXT — assignment must hit tenant-svc with auth,
// not be defaulted from a hardcoded ROLE_DEFAULT_USER + DEFAULT_TENANT_ID.
// ---------------------------------------------------------------------------
function auditTenantContext() {
  // 4a. signInWithRole in actions.ts falls back to ROLE_DEFAULT_USER on
  // identity-svc miss — that grants a session WITHOUT a real tenant lookup.
  const actions = readRel("apps/web/src/lib/auth/actions.ts");
  if (actions) {
    if (/ROLE_DEFAULT_USER\[role\]/.test(actions)) {
      const ln = findLine(actions, /ROLE_DEFAULT_USER\[role\]/);
      pushFinding(
        "P0",
        "apps/web/src/lib/auth/actions.ts",
        ln,
        "signInWithRole falls back to ROLE_DEFAULT_USER demo session (no real identity-svc login, no tenant-svc lookup, no audit) — fake_success when IDENTITY_SVC_URL unset or login fails",
        (actions.split("\n")[ln - 1] || "").trim(),
      );
    }
    if (/MOCK_USERS\[/.test(actions)) {
      const ln = findLine(actions, /MOCK_USERS\[/);
      pushFinding(
        "P1",
        "apps/web/src/lib/auth/actions.ts",
        ln,
        "Auth action reads MOCK_USERS — the resulting session has no real tenant-svc binding",
        (actions.split("\n")[ln - 1] || "").trim(),
      );
    }
    // 4b. signOutAction should call identity-svc logout to revoke tokens.
    if (/signOutAction/.test(actions)) {
      const block = actions.match(/export\s+async\s+function\s+signOutAction[\s\S]{0,500}?\}/);
      if (block && !/\/api\/auth\/logout|api\.logout|identity-svc/.test(block[0])) {
        const ln = findLine(actions, /signOutAction/);
        pushFinding(
          "P1",
          "apps/web/src/lib/auth/actions.ts",
          ln,
          "signOutAction deletes session cookies locally only — no fetch to identity-svc /api/auth/logout to revoke the token",
          (actions.split("\n")[ln - 1] || "").trim(),
        );
      }
    }
  }

  // 4c. Find any production-path code that grants tenant context locally
  // without calling tenant-svc.
  // Heuristic: code that imports DEFAULT_TENANT_ID outside server/core/rbac
  // and uses it as a CREATE-time fallback in a write path.
}

// ---------------------------------------------------------------------------
// Step 5: FIRST ACTION — post-onboarding dashboard must render real data
// (not fixtures, not MOCK_USERS).
// ---------------------------------------------------------------------------
function auditFirstAction() {
  const candidates = [
    "apps/web/src/app/parent/home/page.tsx",
    // ParentHomeV2 is the only parent home since the W6 cleanup retired
    // ParentHomeView — the audit must scan the composition that renders.
    "apps/web/src/components/parent/ParentHomeV2.tsx",
    "apps/web/src/app/learner/page.tsx",
    "apps/web/src/app/teacher/page.tsx",
    "apps/web/src/app/admin/page.tsx",
  ];
  for (const rel of candidates) {
    const src = readRel(rel);
    if (!src) continue;
    // Fixture imports in landing pages = P0 (rendered immediately on first
    // action).
    const fxImport = /from\s+["'`][^"'`]*\/fixtures(?:\/[^"'`]*)?["'`]/.exec(src);
    if (fxImport) {
      const at = fxImport.index;
      const ln = (src.slice(0, at).match(/\n/g) || []).length + 1;
      pushFinding(
        "P0",
        rel,
        ln,
        "Landing dashboard (first post-onboarding screen) imports from a fixtures module — renders mock data on first action",
        (src.split("\n")[ln - 1] || "").trim(),
      );
    }
    // MOCK_USERS reference at landing = P1.
    if (/\bMOCK_USERS\b/.test(src)) {
      const ln = findLine(src, /\bMOCK_USERS\b/);
      pushFinding(
        "P1",
        rel,
        ln,
        "Landing dashboard references MOCK_USERS — first post-onboarding render uses demo identities",
        (src.split("\n")[ln - 1] || "").trim(),
      );
    }
    // Date.now() used to mint a learner/profile id on the landing page =
    // optimistic fake_success placeholder.
    if (/id:\s*['"`]?(?:[\w-]*)\$\{?Date\.now\(\)/.test(src) || /Date\.now\(\)\.toString\(\)/.test(src)) {
      const ln = findLine(src, /Date\.now\(\)/);
      pushFinding(
        "P1",
        rel,
        ln,
        "Landing dashboard mints an entity id from Date.now() — placeholder identifier for a record that never persisted",
        (src.split("\n")[ln - 1] || "").trim(),
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Step 6: INVITATION ACCEPT — /accept-invite, /invite/[token], and
// LearnerProfileForm must drive REAL endpoints, not setScreen-only.
// ---------------------------------------------------------------------------
function auditInvitations() {
  // 6a. /accept-invite/page.tsx — must redirect unauthed users to /signin
  // with a returnTo, then defer to a client that calls real api.acceptInvite.
  const acceptPage = readRel("apps/web/src/app/accept-invite/page.tsx");
  if (acceptPage) {
    // Must redirect anonymous users to /signin with returnTo (open redirect
    // protection lives in the action — but a missing gate here is partially
    // wired).
    if (!/redirect\s*\(\s*[`"']\/signin/.test(acceptPage)) {
      pushFinding(
        "P1",
        "apps/web/src/app/accept-invite/page.tsx",
        1,
        "/accept-invite does not redirect anonymous users to /signin with returnTo — invitee may land in a fake-success state",
        "expected: redirect(`/signin?returnTo=…`) when getCurrentUser() returns null",
      );
    }
  } else {
    pushFinding(
      "P1",
      "apps/web/src/app/accept-invite/page.tsx",
      0,
      "/accept-invite page is missing — invitation email deep link has no landing route",
      "expected file apps/web/src/app/accept-invite/page.tsx",
    );
  }

  // 6b. /invite/[token]/page.tsx — must require auth OR explicitly redirect
  // anonymous users to /signin. Calling getCurrentUser() but then rendering
  // the same view regardless of result is the partially_implemented case.
  const tokenPage = readRel("apps/web/src/app/invite/[token]/page.tsx");
  if (tokenPage) {
    // Accept both a literal first argument and a short expression (ternary /
    // helper) whose branches produce a /signin URL — the Clerk rollout wraps
    // the redirect target in clerkWebEnabled() ? … : … .
    const hasRedirect = /redirect\(\s*[\s\S]{0,200}?["'`]\/signin/.test(tokenPage);
    const callsGet = /getCurrentUser|requireUser/.test(tokenPage);
    if (!hasRedirect) {
      const ln = findLine(tokenPage, /AcceptInviteView|return\s*</) || 1;
      pushFinding(
        "P1",
        "apps/web/src/app/invite/[token]/page.tsx",
        ln,
        callsGet
          ? "/invite/[token] reads the current user but does not redirect anonymous visitors to /signin?returnTo=… — partially_wired (renders preview path either way)"
          : "/invite/[token] does not enforce a sign-in gate — anonymous visitors hit the fixture preview path",
        (tokenPage.split("\n")[ln - 1] || "").trim(),
      );
    }
  }

  // 6c. AcceptInviteClient.tsx and AcceptInviteView.tsx — handlers must
  // inspect Result.status before optimistic setScreen("accepted"), and must
  // call api.acceptInvite / api.respondToInvite (not just setState).
  const inviteFiles = [
    "apps/web/src/components/invite/AcceptInviteClient.tsx",
    "apps/web/src/components/invite/AcceptInviteView.tsx",
  ];
  for (const rel of inviteFiles) {
    const src = readRel(rel);
    if (!src) continue;

    // Per-handler scan: find arrow-functions named accept|decline|onAccept|onDecline
    // and check they (a) call api.* (b) inspect res.status or destructure ok/error.
    const handlerRe = /(const\s+(?:onAccept|accept|onDecline|decline|confirmDecline)\s*=\s*async\s*\([^)]*\)\s*=>\s*\{)([\s\S]*?)(\n\s*\};)/g;
    let m;
    while ((m = handlerRe.exec(src)) !== null) {
      const body = m[2];
      const declStart = m.index;
      const lineNo = (src.slice(0, declStart).match(/\n/g) || []).length + 1;
      const hasApiCall = /\bapi\.(?:acceptInvite|declineInvite|respondToInvite)\b/.test(body);
      const inspectsResult =
        /res\.status\s*===\s*['"`]success['"`]/.test(body) ||
        /if\s*\(\s*res\.ok\b/.test(body) ||
        /status\s*!==?\s*['"`]success['"`]/.test(body) ||
        /\bcatch\b/.test(body);
      if (!hasApiCall) {
        pushFinding(
          "P0",
          rel,
          lineNo,
          "Invite handler does not call api.acceptInvite / api.respondToInvite — setScreen-only handler is a fake_success",
          (m[1] || "").trim().slice(0, 160),
        );
        continue;
      }
      if (!inspectsResult) {
        pushFinding(
          "P1",
          rel,
          lineNo,
          "Invite handler ignores Result.status from api.acceptInvite/respondToInvite — error / expired-token cases render success",
          (m[1] || "").trim().slice(0, 160),
        );
      }
    }

    // 6d. PermissionDenied / wrong-account switch href must carry a
    // returnTo back to the invite landing page; otherwise the user signs
    // out and never gets back.
    if (/actionHref\s*=\s*["']\/signin["']/.test(src)) {
      const ln = findLine(src, /actionHref\s*=\s*["']\/signin["']/);
      pushFinding(
        "P1",
        rel,
        ln,
        "Invite wrong-account switch link points to /signin without ?returnTo=/accept-invite — invitee loses the invite context",
        (src.split("\n")[ln - 1] || "").trim(),
      );
    }

    // 6e. onGetHelp={() => undefined} == dead handler.
    const undefinedHelpRe = /onGetHelp=\{\s*\(\s*\)\s*=>\s*undefined\s*\}/g;
    let h;
    while ((h = undefinedHelpRe.exec(src)) !== null) {
      const ln = (src.slice(0, h.index).match(/\n/g) || []).length + 1;
      pushFinding(
        "P1",
        rel,
        ln,
        "Invite error \"Get help\" handler is hardcoded to a no-op arrow function (dead click)",
        (src.split("\n")[ln - 1] || "").trim(),
      );
    }
  }

  // 6f. LearnerProfileForm — submit must call signInLearner with a real
  // learnerId + PIN, not fall through MOCK_USERS legacy demo path.
  const lp = readRel("apps/web/src/components/auth/LearnerProfileForm.tsx");
  if (lp) {
    // Imports MOCK_USERS / LEARNER_PROFILES in the FORM itself => the
    // learner sign-in surface ships demo identities.
    const mocksImport = /from\s+["']@\/lib\/auth\/users["']/.test(lp);
    if (mocksImport) {
      const ln = findLine(lp, /from\s+["']@\/lib\/auth\/users["']/);
      pushFinding(
        "P1",
        "apps/web/src/components/auth/LearnerProfileForm.tsx",
        ln,
        "LearnerProfileForm imports MOCK_USERS / LEARNER_PROFILES — the production learner sign-in surface lists demo identities",
        (lp.split("\n")[ln - 1] || "").trim(),
      );
    }
    // PIN typed into React state but NEVER forwarded to the form
    // submission AND the form submits only profileId — the typed PIN is
    // discarded and signInLearner falls through to its MOCK_USERS legacy
    // branch. This is the canonical fake_success for the learner picker.
    const hasProfileIdField = /name=["']profileId["']/.test(lp);
    const hasPinField = /name=["']pin["']\s+value=\{?pin/.test(lp);
    const collectsPinInState = /useState\([`'"]['"]\)/.test(lp) && /setPin\b/.test(lp);
    if (hasProfileIdField && !hasPinField) {
      const ln = findLine(lp, /name=["']profileId["']/);
      pushFinding(
        "P0",
        "apps/web/src/components/auth/LearnerProfileForm.tsx",
        ln,
        collectsPinInState
          ? "LearnerProfileForm collects a PIN in React state but submits profileId only (no <input name=\"pin\" />) — the typed PIN is discarded and signInLearner takes the MOCK_USERS legacy branch (fake_success)"
          : "LearnerProfileForm submits profileId only (no PIN field) — signInLearner takes the MOCK_USERS legacy branch (fake_success)",
        (lp.split("\n")[ln - 1] || "").trim(),
      );
    }
    // "Add profile" chip is a static <span> with no onClick / Link → dead.
    if (/addProfile/.test(lp)) {
      const ln = findLine(lp, /addProfile/);
      const around = lp.split("\n").slice(Math.max(0, ln - 4), ln + 2).join("\n");
      if (/<span\b/.test(around) && !/onClick=|<Link\b/.test(around)) {
        pushFinding(
          "P1",
          "apps/web/src/components/auth/LearnerProfileForm.tsx",
          ln,
          "Add-profile chip is a static <span> with no onClick or Link — dead click",
          (lp.split("\n")[ln - 1] || "").trim(),
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Step 7: HARDCODED CREDENTIALS — defaultValue prefills in production login
// forms expose a demo identity AND auto-fill it on every page load.
// ---------------------------------------------------------------------------
function auditCredentials() {
  const targets = [
    {
      file: "apps/web/src/components/auth/SigninForm.tsx",
      needle: /defaultValue=["']parent@example\.com["']/,
      msg: "SigninForm prefills the email field with hardcoded \"parent@example.com\"",
    },
    {
      file: "apps/web/src/components/auth/AdminSigninForm.tsx",
      needle: /defaultValue=["']alex@schooldistrict\.org["']/,
      msg: "AdminSigninForm prefills the email field with hardcoded \"alex@schooldistrict.org\"",
    },
    {
      file: "apps/web/src/components/auth/ForgotForm.tsx",
      needle: /defaultValue=["']parent@example\.com["']/,
      msg: "ForgotForm prefills the email field with hardcoded \"parent@example.com\"",
    },
  ];

  for (const { file, needle, msg } of targets) {
    const src = readRel(file);
    if (!src) continue;
    const ln = findLine(src, needle);
    if (ln > 0) {
      pushFinding(
        "P1",
        file,
        ln,
        msg,
        (src.split("\n")[ln - 1] || "").trim(),
      );
    }
  }

  // Generic sweep: any auth/*.tsx file with a defaultValue=...@example.com /
  // ...@schooldistrict.org / ...@aivolearning.com prefill that we didn't
  // catch above.
  const authDir = path.join(ROOT, "apps/web/src/components/auth");
  if (fs.existsSync(authDir)) {
    const out = [];
    walk(authDir, out);
    for (const file of out) {
      const rel = relativize(file);
      if (targets.some((t) => t.file === rel)) continue;
      const src = readFile(file);
      const re = /defaultValue=["']([^"']*@(?:example\.com|schooldistrict\.org|aivolearning\.com))["']/g;
      let m;
      while ((m = re.exec(src)) !== null) {
        const ln = (src.slice(0, m.index).match(/\n/g) || []).length + 1;
        pushFinding(
          "P1",
          rel,
          ln,
          `Auth form prefills with hardcoded credential "${m[1]}"`,
          (src.split("\n")[ln - 1] || "").trim(),
        );
      }
    }
  }

  // Forgot-password form is a frontend-only fake_success: onSubmit just
  // setSent(true) with no api.forgotPassword call.
  const forgot = readRel("apps/web/src/components/auth/ForgotForm.tsx");
  if (forgot) {
    if (!/api\.forgotPassword|fetch\(\s*["'`]\/api\/auth\/forgot|api\.requestPasswordReset/.test(forgot)) {
      const ln = findLine(forgot, /onSubmit=\{/);
      pushFinding(
        "P0",
        "apps/web/src/components/auth/ForgotForm.tsx",
        ln || 1,
        "ForgotForm onSubmit calls setSent(true) without invoking a reset-link endpoint — fake_success (no email ever sent)",
        (forgot.split("\n")[(ln || 1) - 1] || "").trim(),
      );
    }
  }

  // No password-reset confirm page in /app — verification email lands
  // somewhere undefined.
  let foundReset = false;
  function searchReset(dir) {
    if (foundReset) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (/reset(-password)?/i.test(e.name) && fs.existsSync(path.join(full, "page.tsx"))) {
          foundReset = true; return;
        }
        searchReset(full);
      }
    }
  }
  searchReset(path.join(ROOT, "apps/web/src/app"));
  if (!foundReset) {
    pushFinding(
      "P1",
      "apps/web/src/app/",
      1,
      "No password-reset confirm page found — identity-svc reset-link email lands on a missing route",
      "expected apps/web/src/app/**/reset-password/page.tsx (or similar)",
    );
  }
}

// ---------------------------------------------------------------------------
// Step 8: Generic sweep for onboarding-flow files that match red-flag
// patterns (fake_success / partially_wired heuristics) that weren't already
// caught by per-step checks.
// ---------------------------------------------------------------------------
function auditGenericOnboardingFlow() {
  const onboardingScopes = [
    "apps/web/src/app/(auth)/",
    "apps/web/src/app/onboarding/",
    "apps/web/src/app/accept-invite/",
    "apps/web/src/app/invite/",
    "apps/web/src/components/auth/",
    "apps/web/src/components/invite/",
    "apps/web/src/components/onboarding/",
  ];

  // A narrower set of family-side files that participate in the onboarding
  // invite chain (a defect HERE leaves an invitee stranded). We scope these
  // by FILENAME so the broad "dead onGetHelp" pattern doesn't get matched
  // against unrelated dashboard surfaces.
  const inviteOnboardingFiles = [
    "apps/web/src/app/parent/learners/[learnerId]/team/page.tsx",
    "apps/web/src/components/parent/views/SettingsView.tsx",
  ];
  // Narrower danger set for these files — only optimistic sendInvite without
  // await/result that strands the invitee.
  const inviteOnlyPatterns = [
    {
      re: /\bapi\.sendInvite\([^)]*\)\s*;\s*setMembers/g,
      severity: "P1",
      msg: "Family team invite calls api.sendInvite without awaiting and adds the new member optimistically — partially_wired",
    },
  ];
  for (const rel of inviteOnboardingFiles) {
    const src = readRel(rel);
    if (!src) continue;
    for (const { re, severity, msg } of inviteOnlyPatterns) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src)) !== null) {
        const ln = (src.slice(0, m.index).match(/\n/g) || []).length + 1;
        pushFinding(severity, rel, ln, msg, (src.split("\n")[ln - 1] || "").trim());
      }
    }
  }

  // Specifically check the API surface module for invite-related NOT_WIRED
  // sentinels. These shipped as `unavailable(<NAME>_NOT_WIRED, …)` stubs and
  // any call site renders an unhandled error to the user.
  const apiIndex = readRel("apps/web/src/lib/api/index.ts");
  if (apiIndex) {
    const reInviteStub = /unavailable<[^>]*>\(\s*["'`]([A-Z_]*INVITE[A-Z_]*_NOT_(?:WIRED|IMPLEMENTED))["'`]/g;
    let m;
    while ((m = reInviteStub.exec(apiIndex)) !== null) {
      const ln = (apiIndex.slice(0, m.index).match(/\n/g) || []).length + 1;
      pushFinding(
        "P1",
        "apps/web/src/lib/api/index.ts",
        ln,
        `api.* invite helper returns an unavailable("${m[1]}") sentinel — backend not implemented, every caller gets an unhandled error`,
        (apiIndex.split("\n")[ln - 1] || "").trim(),
      );
    }
    // Also catch the broader auth-onboarding NOT_WIRED stubs (signup, verify,
    // role-claim helpers) the same way.
    const reAuthStub = /unavailable<[^>]*>\(\s*["'`]([A-Z_]*(?:SIGNUP|REGISTER|VERIFY|ROLE|TENANT)[A-Z_]*_NOT_(?:WIRED|IMPLEMENTED))["'`]/g;
    while ((m = reAuthStub.exec(apiIndex)) !== null) {
      const ln = (apiIndex.slice(0, m.index).match(/\n/g) || []).length + 1;
      pushFinding(
        "P1",
        "apps/web/src/lib/api/index.ts",
        ln,
        `api.* onboarding helper returns an unavailable("${m[1]}") sentinel — backend not implemented`,
        (apiIndex.split("\n")[ln - 1] || "").trim(),
      );
    }
  }

  // Quick canonical file gather: walk the scope dirs once.
  const inScope = new Set();
  for (const scope of onboardingScopes) {
    const full = path.join(ROOT, scope);
    if (!fs.existsSync(full)) continue;
    const out = [];
    walk(full, out);
    for (const f of out) inScope.add(f);
  }

  const dangerPatterns = [
    // setSent / setDone / setSubmitted with no preceding api.* call in the
    // same handler — classic frontend-only "submit". P0 because it's the
    // primary CTA pretending to succeed.
    {
      re: /onSubmit=\{[\s\S]{0,400}?set(?:Sent|Done|Submitted|Success)\(\s*true\s*\)[\s\S]{0,400}?\}/g,
      check: (block) => !/\bapi\.|\bfetch\(/.test(block),
      severity: "P0",
      msg: "Form onSubmit toggles a local success state without calling api.* or fetch — fake_success",
    },
    // No-op help/retry handler — onGetHelp / onRetry / onClick={() => undefined}.
    // Any onboarding/invite/auth screen with a help CTA bound to a literal
    // no-op is a P1 dead click.
    {
      re: /(?:onGetHelp|onRetry|onClick|onPress)=\{\s*\(\s*\)\s*=>\s*undefined\s*\}/g,
      check: () => true,
      severity: "P1",
      msg: "Onboarding/auth/invite screen binds a help/retry handler to a literal no-op (() => undefined) — dead click",
    },
    // TODO / FIXME / NOT_WIRED inside auth/onboarding/invite source.
    {
      re: /\b(?:TODO|FIXME)\b[^\n]{0,140}/g,
      check: () => true,
      severity: "P2",
      msg: "Onboarding flow contains a TODO/FIXME — likely partially_wired",
    },
    // NOT_WIRED, NOT_IMPLEMENTED unavailable() sentinel pattern.
    {
      re: /unavailable\(\s*["'`][A-Z_]+_NOT_WIRED["'`]/g,
      check: () => true,
      severity: "P1",
      msg: "Onboarding/family flow returns an unavailable(NOT_WIRED) sentinel — backend not implemented",
    },
  ];

  // Per-line dedupe: collect already-flagged file:line keys at any severity
  // so the generic sweep doesn't double-report the same defect with a
  // slightly different message.
  const alreadyFlagged = new Set();
  for (const f of findings) alreadyFlagged.add(`${f.file}:${f.line}`);

  for (const file of inScope) {
    const src = readFile(file);
    if (!src) continue;
    const rel = relativize(file);
    for (const { re, check, severity, msg } of dangerPatterns) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src)) !== null) {
        const ln = (src.slice(0, m.index).match(/\n/g) || []).length + 1;
        if (alreadyFlagged.has(`${rel}:${ln}`)) continue;
        const block = m[0] || "";
        if (!check(block)) continue;
        const evidence = (src.split("\n")[ln - 1] || "").trim();
        pushFinding(severity, rel, ln, msg, evidence);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  // Prime the cache with a single walk so subsequent readRel hits are warm.
  const all = gatherFiles();
  for (const f of all) readFile(f);

  auditSignup();
  auditVerify();
  auditRoleSelection();
  auditTenantContext();
  auditFirstAction();
  auditInvitations();
  auditCredentials();
  auditGenericOnboardingFlow();

  // Sort: by severity (P0 first), then by file, then by line.
  const sevOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
  findings.sort((a, b) => {
    if (sevOrder[a.severity] !== sevOrder[b.severity]) return sevOrder[a.severity] - sevOrder[b.severity];
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings,
    summary,
  };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(`check-onboarding-audit — scanned ${all.length} source files`);
    }
    for (const f of findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(
      `${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
