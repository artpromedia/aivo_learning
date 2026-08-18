#!/usr/bin/env node
/**
 * Read-only STAGING fixture health for the Mobile E2E suite (directive
 * Phase 2.7): validates SEMANTICS — do the seeded identities actually work
 * against staging — not merely that variables exist. Never prints a secret;
 * accounts are named by ROLE, failures by HTTP status.
 *
 * Checks are split honestly:
 *   VERIFIED    — proven by a real request against endpoints the mobile app
 *                 itself calls (same transport: x-aivo-client: native).
 *   SHAPE       — validated locally (format only, no network).
 *   UNVERIFIED  — fixtures this script deliberately does NOT probe, each with
 *                 the reason. Quiz/assignment/pro-subject state and learner
 *                 rosters have no read-only public contract the app exposes
 *                 pre-session-UI; probing learner PINs is EXCLUDED by design —
 *                 identity-svc's brute-force guard counts every attempt, so a
 *                 health check would spend the very budget the flows need.
 *
 * Exit 0 = every applicable check passed. Exit 1 = at least one VERIFIED or
 * SHAPE check failed (fixtures are broken — device flows would fail with
 * misleading symptoms; directive: do not turn this into a silent success).
 *
 * Usage: EXPO_PUBLIC_API_URL=https://staging.aivolearning.com \
 *        MAESTRO_...=... node scripts/e2e/staging-fixture-health.mjs
 */
const BASE = (process.env.EXPO_PUBLIC_API_URL || "https://staging.aivolearning.com").replace(/\/$/, "");
const NATIVE = { "x-aivo-client": "native", accept: "application/json" };

/**
 * Suite scoping: REQUIRED_FIXTURES (space-separated MAESTRO_* names, computed
 * by seed-preflight from the fixture manifest for the SELECTED flows) decides
 * which failures BLOCK. A check whose driving fixture is not required by this
 * run still executes and still prints — a broken fixture must stay visible —
 * but reports as ADVISORY and does not fail the run. First live execution
 * proved why: the auth smoke was blocked by a dead INVITE token no auth flow
 * reads. Unset/empty REQUIRED_FIXTURES = everything blocks (standalone use).
 */
const REQUIRED = new Set((process.env.REQUIRED_FIXTURES || "").split(/\s+/).filter(Boolean));
const isRequired = (fixture) => REQUIRED.size === 0 || REQUIRED.has(fixture);

const results = [];
const record = (tier, name, ok, detail = "", fixture = null) => {
  if (!ok && tier !== "UNVERIFIED" && fixture && !isRequired(fixture)) {
    results.push({ tier: "ADVISORY", name, ok: false, detail: `${detail} (fixture not needed by this suite — not blocking)` });
    return;
  }
  results.push({ tier, name, ok, detail });
};

async function post(path, body, headers = {}) {
  return fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...NATIVE, ...headers },
    body: JSON.stringify(body),
  });
}

async function signIn(role, email, password, emailVar) {
  if (!email || !password) {
    record("VERIFIED", `${role} authenticates`, false, "credentials not provided to this run", emailVar);
    return null;
  }
  let res;
  try {
    res = await post("/api/auth/token", { email, password });
  } catch {
    record("VERIFIED", `${role} authenticates`, false, "network error reaching staging", emailVar);
    return null;
  }
  const body = await res.json().catch(() => null);
  if (res.ok && body?.status === "success" && body?.data?.accessToken) {
    record("VERIFIED", `${role} authenticates`, true, `role=${body.data.role}`);
    return body.data.accessToken;
  }
  if (body?.status === "mfa_required") {
    // An MFA-armed seed account would hang every flow at the password step.
    record("VERIFIED", `${role} authenticates`, false, "account unexpectedly requires MFA — flows cannot complete it", emailVar);
    return null;
  }
  record("VERIFIED", `${role} authenticates`, false, `HTTP ${res.status}`, emailVar);
  return null;
}

// ── 1. Staging reachable ────────────────────────────────────────────────────
try {
  const res = await fetch(`${BASE}/api/auth/token`, { method: "OPTIONS", headers: NATIVE });
  record("VERIFIED", "staging API reachable", res.status > 0, `HTTP ${res.status}`);
} catch {
  record("VERIFIED", "staging API reachable", false, "no response");
}

// ── 2. Every adult seed authenticates ───────────────────────────────────────
const parentToken = await signIn("parent", process.env.MAESTRO_PARENT_EMAIL, process.env.MAESTRO_PARENT_PASSWORD, "MAESTRO_PARENT_EMAIL");
await signIn("caregiver", process.env.MAESTRO_CAREGIVER_EMAIL, process.env.MAESTRO_CAREGIVER_PASSWORD, "MAESTRO_CAREGIVER_EMAIL");
await signIn("teacher", process.env.MAESTRO_TEACHER_EMAIL, process.env.MAESTRO_TEACHER_PASSWORD, "MAESTRO_TEACHER_EMAIL");
await signIn("therapist", process.env.MAESTRO_THERAPIST_EMAIL, process.env.MAESTRO_THERAPIST_PASSWORD, "MAESTRO_THERAPIST_EMAIL");

// ── 3. Parent session actually works (the app's own session probe) ──────────
if (parentToken) {
  try {
    const res = await fetch(`${BASE}/api/bff/identity/api/users/me`, {
      headers: { ...NATIVE, authorization: `Bearer ${parentToken}` },
    });
    record("VERIFIED", "parent session valid (users/me)", res.ok, `HTTP ${res.status}`);
  } catch {
    record("VERIFIED", "parent session valid (users/me)", false, "network error");
  }
}

// ── 4. Invitation token: previewable, not consumed/expired ──────────────────
const invite = process.env.MAESTRO_INVITE_TOKEN;
if (invite) {
  try {
    const res = await fetch(`${BASE}/api/bff/identity/api/auth/invite/${encodeURIComponent(invite)}`, { headers: NATIVE });
    // 200 = previewable identity invite. 404/410 = consumed or expired — the
    // push-deeplink flow would render the wrong surface.
    record("VERIFIED", "invite token previews", res.ok, `HTTP ${res.status}`, "MAESTRO_INVITE_TOKEN");
  } catch {
    record("VERIFIED", "invite token previews", false, "network error", "MAESTRO_INVITE_TOKEN");
  }
} else {
  record("UNVERIFIED", "invite token previews", true, "MAESTRO_INVITE_TOKEN not provided to this run");
}

// ── 5. Clerk exchange endpoint alive (fails closed without a session) ───────
try {
  const res = await post("/api/auth/clerk/exchange", {});
  record("VERIFIED", "clerk exchange endpoint alive", res.status === 401 || res.status === 403,
    `HTTP ${res.status} without a Clerk session (expected 401/403; 503 = identity-svc not in clerk mode)`);
} catch {
  record("VERIFIED", "clerk exchange endpoint alive", false, "network error");
}

// ── 6. Shape checks (no network) ────────────────────────────────────────────
const pins = ["MAESTRO_LEARNER_PIN_D1", "MAESTRO_LEARNER_PIN_D2", "MAESTRO_LEARNER_PIN_D3", "MAESTRO_LEARNER_PIN_D4"];
const pinVals = pins.map((k) => process.env[k] ?? "");
record("SHAPE", "learner PIN fixture", pinVals.every((v) => /^\d$/.test(v)),
  pinVals.every((v) => /^\d$/.test(v)) ? "four single digits present" : "each PIN digit must be exactly one digit",
  "MAESTRO_LEARNER_PIN_D1");
const clerkEmail = process.env.MAESTRO_CLERK_EMAIL ?? "";
record("SHAPE", "clerk test-mode email", /\+clerk_test@/.test(clerkEmail),
  /\+clerk_test@/.test(clerkEmail) ? "uses +clerk_test address (fixed-OTP test mode)" : "must be a +clerk_test@ address",
  "MAESTRO_CLERK_EMAIL");
record("SHAPE", "clerk test-mode OTP", (process.env.MAESTRO_CLERK_OTP ?? "") === "424242",
  "Clerk test instances accept only the fixed code", "MAESTRO_CLERK_OTP");
for (const k of ["MAESTRO_LEARNER_ID", "MAESTRO_LEARNER2_ID", "MAESTRO_FOREIGN_LEARNER_ID"]) {
  const v = process.env[k] ?? "";
  if (v) record("SHAPE", `${k} is a UUID`, /^[0-9a-f-]{32,36}$/i.test(v), "", k);
}

// ── 7. Deliberately unverified (each with its reason) ───────────────────────
record("UNVERIFIED", "learner PIN accepted by identity-svc", true,
  "probing would spend the brute-force budget the flows need");
record("UNVERIFIED", "learner belongs to parent / roster has both learners", true,
  "device family memory is written by a real sign-in; no read-only pre-session contract");
for (const [name, why] of [
  ["quiz published+assigned+unsubmitted", "no read-only contract without a learner session"],
  ["assignment in ready state", "same"],
  ["resource slug resolves", "web route — proven by the web E2E suite"],
  ["pro subject eligible", "entitlement state is mutated by the flows themselves"],
  ["caregiver restriction withheld", "proven by the caregiver-restricted-section flow itself"],
  ["foreign learner in another tenant", "cross-tenant read would 403 by design — indistinguishable from wrong id"],
]) record("UNVERIFIED", name, true, why);

// ── Report ──────────────────────────────────────────────────────────────────
let failed = 0;
for (const r of results) {
  const mark = r.tier === "UNVERIFIED" ? "•" : r.tier === "ADVISORY" ? "⚠" : r.ok ? "✓" : "✗";
  if (r.tier !== "UNVERIFIED" && r.tier !== "ADVISORY" && !r.ok) failed++;
  console.log(`${mark} [${r.tier}] ${r.name}${r.detail ? ` — ${r.detail}` : ""}`);
}
console.log(failed
  ? `\n✗ ${failed} fixture check(s) FAILED — device flows would fail with misleading symptoms.`
  : "\n✓ All applicable fixture checks passed.");
process.exit(failed ? 1 : 0);
