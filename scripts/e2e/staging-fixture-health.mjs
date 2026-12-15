#!/usr/bin/env node
/**
 * Read-only STAGING fixture health for the Mobile E2E suite (directive
 * Phase 2.7): validates SEMANTICS — do the seeded identities actually work
 * against staging — not merely that variables exist. Never prints a secret;
 * accounts are named by ROLE, failures by HTTP status.
 *
 * Checks are split honestly:
 *   VERIFIED    — proven by a real request against endpoints the mobile app
 *                 itself calls (same transport: x-aivo-client: native),
 *                 including the AUTHENTICATED semantic contracts added by
 *                 AIVO-DR-0021-C: family detail/lesson-run reads under the
 *                 parent session and quiz/homework reads under ONE minted
 *                 learner session. No suite-required fixture is UNVERIFIED.
 *   SHAPE       — validated locally (format only, no network), or a policy
 *                 fixture whose end-to-end assertion IS its own flow.
 *   (The PIN is never probed: it is exercised at most once per run to mint
 *   the session the quiz/homework contracts need — the same budget class as
 *   any single flow execution.)
 *
 * One check writes, and says so: the lesson servability probe (7d-4,
 * scripts/e2e/lesson-servability.mjs) prepares the lesson the mobile stage
 * prepares for learner ONE and abandons the session it gets. Before that it
 * reads the parent's hub, which queues learning-svc's first reserve fill when
 * learner ONE has no stored lesson, and waits a bounded time for one. Reads alone
 * cannot see the served-lesson gate's verdict, and run 47167137880 lost every
 * lesson lane to a verdict no read here could detect.
 *
 * Exit 0 = every applicable check passed. Exit 1 = at least one VERIFIED or
 * SHAPE check failed (fixtures are broken — device flows would fail with
 * misleading symptoms; directive: do not turn this into a silent success).
 *
 * Usage: EXPO_PUBLIC_API_URL=https://staging.aivolearning.com \
 *        MAESTRO_...=... node scripts/e2e/staging-fixture-health.mjs
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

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

/**
 * The server's refusal, quoted (run 32746232086: four reads failed as bare
 * "HTTP 403" and the diagnosis needed a bastion). Codes/messages are
 * non-PII by the services' own error contract; emails are scrubbed anyway.
 */
const refusalDetail = (body) => {
  if (!body || typeof body !== "object") return "";
  const raw = body.code ?? body.error?.code ?? body.error ?? body.message ?? "";
  const s = String(typeof raw === "object" ? JSON.stringify(raw) : raw)
    .replace(/[^\s"']+@[^\s"']+/g, "<email>").slice(0, 120);
  return s ? ` — server said: ${s}` : "";
};

/** Decode a JWT payload (no verification) so failures name WHO acted. */
const tokenActor = (token) => {
  try {
    const p = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return `sub=${p.sub ?? "?"} tenantId=${p.tenantId ?? "(none)"} role=${p.role ?? "?"}`;
  } catch {
    return "undecodable token";
  }
};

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
    return { token: body.data.accessToken, userId: body.data.userId ?? null };
  }
  if (body?.status === "mfa_required") {
    // An MFA-armed seed account would hang every flow at the password step.
    record("VERIFIED", `${role} authenticates`, false, "account unexpectedly requires MFA — flows cannot complete it", emailVar);
    return null;
  }
  record("VERIFIED", `${role} authenticates`, false, `HTTP ${res.status}`, emailVar);
  return null;
}

/** Bearer GET against a BFF service route with the given session token. */
async function bffGet(pathName, token) {
  try {
    const res = await fetch(`${BASE}${pathName}`, {
      headers: { ...NATIVE, authorization: `Bearer ${token}` },
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, body };
  } catch {
    return { status: 0, ok: false, body: null };
  }
}

// ── 1. Staging reachable ────────────────────────────────────────────────────
try {
  const res = await fetch(`${BASE}/api/auth/token`, { method: "OPTIONS", headers: NATIVE });
  record("VERIFIED", "staging API reachable", res.status > 0, `HTTP ${res.status}`);
} catch {
  record("VERIFIED", "staging API reachable", false, "no response");
}

// ── 2. Every adult seed authenticates ───────────────────────────────────────
const parentSession = await signIn("parent", process.env.MAESTRO_PARENT_EMAIL, process.env.MAESTRO_PARENT_PASSWORD, "MAESTRO_PARENT_EMAIL");
const parentToken = parentSession?.token ?? null;
await signIn("caregiver", process.env.MAESTRO_CAREGIVER_EMAIL, process.env.MAESTRO_CAREGIVER_PASSWORD, "MAESTRO_CAREGIVER_EMAIL");
await signIn("teacher", process.env.MAESTRO_TEACHER_EMAIL, process.env.MAESTRO_TEACHER_PASSWORD, "MAESTRO_TEACHER_EMAIL");
await signIn("therapist", process.env.MAESTRO_THERAPIST_EMAIL, process.env.MAESTRO_THERAPIST_PASSWORD, "MAESTRO_THERAPIST_EMAIL");
// The collaboration recipient is an adult seed like any other: the account
// collaboration-invitation-acceptance.yaml signs in as after opening the
// invitation. Nothing upstream of the device used to prove it EXISTS — the
// preflight checked a variable name the runtime did not read, and the
// controller provisioned an address it derived on its own — so a run could
// mint an invitation for one account and authenticate as another. The pair
// here is the resolver's single answer (scripts/ci/collab-credentials.mjs);
// the recorded `role=` is the server's, the flow's role chip being cosmetic.
if (isRequired("MAESTRO_COLLAB_EMAIL")) {
  await signIn(
    "collaboration recipient",
    process.env.MAESTRO_COLLAB_EMAIL,
    process.env.MAESTRO_COLLAB_PASSWORD,
    "MAESTRO_COLLAB_EMAIL",
  );
}

// ── 3. Parent session actually works (the app's own session probe) ──────────
if (parentToken) {
  console.log(`[diag] parent bearer acts as: ${tokenActor(parentToken)}`);
  try {
    const res = await fetch(`${BASE}/api/bff/identity/api/users/me`, {
      headers: { ...NATIVE, authorization: `Bearer ${parentToken}` },
    });
    const me = await res.clone().json().catch(() => null);
    if (res.ok && me?.id) console.log(`[diag] users/me resolves to: id=${me.id} tenantId=${me.tenantId ?? "(none)"} role=${me.role ?? "?"}`);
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
    const body = await res.json().catch(() => null);
    // The DDR-0001 preview contract: 200 = live identity invite (Welcome
    // surface); 404 + code NOT_IDENTITY_INVITE = live collaboration token
    // (sign-in gate) — BOTH are healthy gate outcomes. Everything else names
    // the lifecycle problem: 404 unknown/revoked-legacy-400, 409 consumed,
    // 410 expired, 403 revoked.
    const collaboration = res.status === 404 && body?.code === "NOT_IDENTITY_INVITE";
    record("VERIFIED", "invite token previews", res.ok || collaboration,
      res.ok ? "identity invite (HTTP 200)" : collaboration ? "collaboration invite (404 NOT_IDENTITY_INVITE)" : `HTTP ${res.status}${body?.code ? ` code=${body.code}` : ""}`,
      "MAESTRO_INVITE_TOKEN");
  } catch {
    record("VERIFIED", "invite token previews", false, "network error", "MAESTRO_INVITE_TOKEN");
  }
} else {
  // Presence itself is enforced upstream (seed-preflight fails on a missing
  // required fixture), so absence here only means this suite never reads it.
  record("VERIFIED", "invite token previews", !isRequired("MAESTRO_INVITE_TOKEN"),
    "MAESTRO_INVITE_TOKEN not provided to this run", "MAESTRO_INVITE_TOKEN");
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
// Gap F: ONE four-digit MAESTRO_LEARNER_PIN secret is canonical (four
// one-character secrets made GitHub's masking suppress unrelated job outputs
// as "may contain secret"); the D1..D4 join remains as a transition fallback.
const fullPin = process.env.MAESTRO_LEARNER_PIN
  ?? ["MAESTRO_LEARNER_PIN_D1", "MAESTRO_LEARNER_PIN_D2", "MAESTRO_LEARNER_PIN_D3", "MAESTRO_LEARNER_PIN_D4"]
    .map((k) => process.env[k] ?? "").join("");
// Scoping key stays MAESTRO_LEARNER_PIN_D1: the flow YAML reads the split
// digits, so that is the name the suite-required manifest carries.
record("SHAPE", "learner PIN fixture", /^\d{4}$/.test(fullPin),
  /^\d{4}$/.test(fullPin) ? "four-digit PIN present" : "MAESTRO_LEARNER_PIN must be exactly four digits",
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

// ── 7. Semantic contracts (AIVO-DR-0021-C / Prompt 2): the five run-#111
//       fixture-dependent states, VERIFIED through the same authenticated APIs
//       the app itself uses — no UNVERIFIED status for suite-required fixtures.
const learner1 = process.env.MAESTRO_LEARNER_ID;
const learner2 = process.env.MAESTRO_LEARNER2_ID;
const foreignLearner = process.env.MAESTRO_FOREIGN_LEARNER_ID;

// 7a. Both learners belong to the parent, are DISTINCT, and are past the
//     incomplete Setup state (server-authorized family detail read — the same
//     family-svc contract LearnerDetail renders from).
if (parentToken && (learner1 || learner2)) {
  for (const [varName, id, label] of [
    ["MAESTRO_LEARNER_ID", learner1, "learner ONE"],
    ["MAESTRO_LEARNER2_ID", learner2, "learner TWO"],
  ]) {
    if (!id) { record("VERIFIED", `${label} belongs to parent`, false, `${varName} not provided`, varName); continue; }
    const r = await bffGet(`/api/bff/family/api/family/learners/${encodeURIComponent(id)}/detail`, parentToken);
    const learner = r.body?.firstName !== undefined ? r.body : (r.body?.learner ?? r.body?.data ?? null);
    if (!r.ok || !learner) {
      record("VERIFIED", `${label} belongs to parent`, false, `HTTP ${r.status} — id not readable under the parent session${refusalDetail(r.body)}`, varName);
      continue;
    }
    record("VERIFIED", `${label} belongs to parent`, true, `status=${learner.status ?? "?"}`);
    record("VERIFIED", `${label} profile past Setup`, learner.status !== "setup_needed",
      learner.status === "setup_needed"
        ? "learner sits in incomplete Setup — profile journeys strand (run #111 back-restores-context / multichild)"
        : `status=${learner.status ?? "active"}`, varName);
    // Unknown-age semantics are LEGAL (formatters render "Age not provided");
    // a NEGATIVE age or a double-prefixed grade is seed corruption.
    const age = learner.age;
    record("VERIFIED", `${label} age semantics`, age == null || (typeof age === "number" && age >= 0),
      `age=${String(age)}`, varName);
    const grade = String(learner.gradeBand ?? "");
    record("VERIFIED", `${label} grade representation`, !/^grade\s+grade/i.test(grade), `gradeBand=${grade || "(unset)"}`, varName);
  }
  if (learner1 && learner2) {
    record("VERIFIED", "learners are two distinct records", learner1 !== learner2, "", "MAESTRO_LEARNER2_ID");
  }
}

// 7d-1. The parent's curriculum-sources screen reads this same BFF route with
//       the parent session and today's local calendar date.
if (parentToken && learner1) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const weekOf = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const r = await bffGet(
    `/api/bff/family/api/family/learners/${encodeURIComponent(learner1)}/curriculum/effective-sources?weekOf=${encodeURIComponent(weekOf)}`,
    parentToken,
  );
  const degradedSubjects = Array.isArray(r.body?.degradedSubjects)
    ? r.body.degradedSubjects.map((subject) => String(subject))
    : [];
  const unknownSources = Array.isArray(r.body?.sources)
    ? r.body.sources
      .filter((source) => source?.kind === "unknown")
      .map((source) => `${String(source.subject ?? "(unknown subject)")}:${String(source.reason ?? "(missing reason)")}`)
    : [];
  const detail = `HTTP ${r.status}; degraded=${String(r.body?.degraded)}; degradedSubjects=[${degradedSubjects.join(", ")}]; unknownSources=[${unknownSources.join(", ")}]`;
  record(
    "VERIFIED",
    "learner ONE effective curriculum sources are not degraded",
    r.ok && r.body?.degraded === false,
    detail,
    "MAESTRO_LEARNER_ID",
  );
}

// 7b. Learner TWO has a NOT-STARTED lesson run visible on the parent homework
//     tab (the PIN-handoff journey's precondition — run #111's missing Start CTA).
//     When the leased manifest names the EXACT run (MAESTRO_LESSON_RUN_ID),
//     THAT run must exist and be not-started/not-completed — a consumed run
//     fails here, before any simulator boots, instead of surfacing as a
//     mid-flow mystery. "Any ready run" is only the bootstrap fallback.
if (parentToken && learner2) {
  const r = await bffGet(`/api/bff/family/api/family/learners/${encodeURIComponent(learner2)}/lesson-runs`, parentToken);
  const runs = Array.isArray(r.body) ? r.body : (r.body?.runs ?? r.body?.data ?? []);
  const list = Array.isArray(runs) ? runs : [];
  const ready = list.filter((x) => x?.status === "ready");
  const exactRunId = process.env.MAESTRO_LESSON_RUN_ID;
  if (exactRunId) {
    const exact = list.find((x) => x?.id === exactRunId || x?.sessionId === exactRunId);
    record("VERIFIED", "the EXACT leased lesson run is not started", Boolean(exact) && exact.status === "ready",
      !r.ok ? `HTTP ${r.status}${refusalDetail(r.body)}`
        : !exact ? "the manifest's lesson-run id is absent from learner TWO's runs — consumed or reaped; reconverge before any device starts"
        : exact.status === "ready" ? "manifest run present with status=ready (not started, not completed)"
        : `manifest run has status=${exact.status} — CONSUMED; reconverge before any device starts`,
      // Scoped by the learner-TWO fixture the pin-handoff flows read: the
      // run id itself is manifest-resolved, never a flow variable.
      "MAESTRO_LEARNER2_ID");
  } else {
    record("VERIFIED", "learner TWO has a not-started lesson run", ready.length > 0,
      r.ok ? `${ready.length} ready of ${list.length} runs (no leased manifest run id — bootstrap fallback)` : `HTTP ${r.status}${refusalDetail(r.body)}`, "MAESTRO_LEARNER2_ID");
  }
}

// 7c. Foreign learner is in ANOTHER tenant: the parent session reading it must
//     be DENIED (403/404 tenant-scoped denial — the isolation contract itself).
if (parentToken && foreignLearner) {
  const r = await bffGet(`/api/bff/family/api/family/learners/${encodeURIComponent(foreignLearner)}/detail`, parentToken);
  const learner = r.body?.firstName !== undefined ? r.body : (r.body?.learner ?? null);
  record("VERIFIED", "foreign learner is tenant-isolated", !r.ok || !learner,
    r.ok && learner ? "the parent session CAN read the foreign learner — isolation broken or same-tenant seed" : `denied with HTTP ${r.status}`,
    "MAESTRO_FOREIGN_LEARNER_ID");
}

// 7d. Quiz + homework state, read with ONE learner session. The PIN is not
//     probed (identity-svc's brute-force guard counts every attempt): it is
//     exercised exactly once to mint the session these authenticated reads
//     need — the same budget class as any single flow run, and the flows
//     themselves sign this learner in on every execution.
{
  const pin = fullPin;
  const quizId = process.env.MAESTRO_QUIZ_ID;
  const assignmentId = process.env.MAESTRO_ASSIGNMENT_ID;
  const lessonTutorSlug = process.env.MAESTRO_LESSON_TUTOR_SLUG;
  const wantsLearnerReads = Boolean((quizId || assignmentId || lessonTutorSlug) && learner1);
  if (wantsLearnerReads && parentSession?.userId && /^\d{4}$/.test(pin)) {
    let learnerToken = null;
    try {
      const res = await post("/api/bff/identity/api/auth/pin-login", {
        parentId: parentSession.userId, learnerId: learner1, pin,
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.accessToken) {
        learnerToken = body.accessToken;
        record("VERIFIED", "learner PIN mints a session", true, "single sign-in (config provisioned server-side)");
      } else {
        record("VERIFIED", "learner PIN mints a session", false, `HTTP ${res.status}${refusalDetail(body)}`, "MAESTRO_LEARNER_PIN_D1");
      }
    } catch {
      record("VERIFIED", "learner PIN mints a session", false, "network error", "MAESTRO_LEARNER_PIN_D1");
    }
    if (learnerToken && quizId) {
      const list = await bffGet("/api/bff/family/api/family/learner/quizzes", learnerToken);
      const rows = list.body?.quizzes ?? [];
      const row = Array.isArray(rows) ? rows.find((q) => q?.id === quizId) : null;
      record("VERIFIED", "quiz assigned to the learner and unsubmitted", Boolean(row) && row.submitted !== true,
        !list.ok ? `HTTP ${list.status}` : !row ? "quiz id absent from the learner's assigned list" : row.submitted ? "quiz already SUBMITTED — reset or replace the seed" : "assigned+unsubmitted",
        "MAESTRO_QUIZ_ID");
      const take = await bffGet(`/api/bff/family/api/family/quizzes/${encodeURIComponent(quizId)}`, learnerToken);
      const questions = take.body?.questions ?? [];
      record("VERIFIED", "quiz retrievable by the take API", take.ok && Array.isArray(questions) && questions.length > 0,
        take.ok ? `${Array.isArray(questions) ? questions.length : 0} question(s)` : `HTTP ${take.status}`, "MAESTRO_QUIZ_ID");
    }
    if (learnerToken && assignmentId) {
      const hw = await bffGet(`/api/bff/tutor/api/tutors/homework/learner/${encodeURIComponent(learner1)}`, learnerToken);
      const assignments = hw.body?.assignments ?? [];
      const a = Array.isArray(assignments) ? assignments.find((x) => x?.id === assignmentId) : null;
      record("VERIFIED", "homework assignment READY for the learner", Boolean(a) && a.status === "READY" && (a.problemCount ?? 0) >= 1,
        !hw.ok ? `HTTP ${hw.status}` : !a ? "assignment id absent from the learner's list" : `status=${a.status} problems=${a.problemCount ?? 0}`,
        "MAESTRO_ASSIGNMENT_ID");
    }
    // 7d-2. The manifest-selected lesson tutor is UNLOCKED through the SAME
    //       learner-facing entitlement endpoint the mobile client renders its
    //       tutor cards from (tutor-svc GET /api/tutors/entitlements/:id via
    //       the BFF — Tutors.tsx tut.unlocked). This is the read that came
    //       back all-locked on iOS run 33433327407 while the billing-store
    //       entitlement postcondition passed: tutor-svc projects from the
    //       TENANT-scoped subscription context, a different store than the
    //       learner plan assignment converge establishes — so the gate must
    //       prove THIS surface, not infer it. Summary is REDACTED: plan +
    //       status + counts + the one slug's state; never tokens or bodies.
    if (learnerToken && lessonTutorSlug) {
      const ent = await bffGet(`/api/bff/tutor/api/tutors/entitlements/${encodeURIComponent(learner1)}`, learnerToken);
      const effective = Array.isArray(ent.body?.effectiveTutors) ? ent.body.effectiveTutors : [];
      const lockedList = Array.isArray(ent.body?.lockedTutors) ? ent.body.lockedTutors : [];
      const unlocked = effective.includes(lessonTutorSlug) && !lockedList.includes(lessonTutorSlug);
      record("VERIFIED", "lesson tutor unlocked on the learner-facing entitlement endpoint", ent.ok && unlocked,
        !ent.ok
          ? `HTTP ${ent.status}${refusalDetail(ent.body)}`
          : `plan=${ent.body?.plan ?? "?"} subscriptionStatus=${ent.body?.subscriptionStatus ?? "?"} ` +
            `effective=${effective.length} locked=${lockedList.length} "${lessonTutorSlug}" ${unlocked ? "UNLOCKED" : "LOCKED — the tenant-scoped entitlement context (subscriptions/tutor_subscriptions) does not unlock it; the lesson flow would find every card locked"}`,
        "MAESTRO_LESSON_TUTOR_SLUG");
    }
    // 7d-3. The lesson tutor's CONTENT is qualified for learner ONE's level —
    //       the other half of the Tutors card's start gate. tutor-svc's D02
    //       effective availability (GET /api/tutors/:key/availability, read
    //       with the gradeBand the family learner detail reports, exactly as
    //       Tutors.tsx sends it) answers content.state; `unavailable` renders
    //       "Lessons for your level are still being checked" and
    //       learner-lesson-complete never reaches lesson-root-welcome (every
    //       seeded Nova pack is PreK–2 while learner.alpha is grades 3–5 —
    //       exact-release run 41819158346). Unlocked is not startable.
    if (learnerToken && lessonTutorSlug && parentToken) {
      const detail = await bffGet(`/api/bff/family/api/family/learners/${encodeURIComponent(learner1)}/detail`, parentToken);
      const learnerRow = detail.body?.firstName !== undefined ? detail.body : (detail.body?.learner ?? null);
      const band = typeof learnerRow?.gradeBand === "string" && learnerRow.gradeBand.trim() ? learnerRow.gradeBand.trim() : null;
      const query = new URLSearchParams({ learnerId: learner1 });
      if (band) query.set("gradeBand", band);
      const avail = await bffGet(`/api/bff/tutor/api/tutors/${encodeURIComponent(lessonTutorSlug)}/availability?${query.toString()}`, learnerToken);
      const content = avail.body?.content ?? null;
      const state = typeof content?.state === "string" ? content.state : null;
      const qualified = avail.ok && (state === "available" || state === "starter_floor_only");
      record("VERIFIED", "lesson tutor content qualified for learner ONE's level (D02 availability)", qualified,
        !detail.ok
          ? `learner detail HTTP ${detail.status}${refusalDetail(detail.body)} — gradeBand unknown`
          : !avail.ok
            ? `availability HTTP ${avail.status}${refusalDetail(avail.body)}`
            : `gradeBand=${band ?? "(none)"} content.state=${state ?? "?"} sources=${Array.isArray(content?.sources) ? content.sources.length : 0} ` +
              (qualified
                ? "— the Tutors card can start a lesson"
                : `— the card renders "Lessons for your level are still being checked"; publish a reviewed "${lessonTutorSlug}" pack covering this band or add a seeded one`),
        "MAESTRO_LESSON_TUTOR_SLUG");
    }
    // 7d-4. The lesson the MOBILE STAGE prepares clears the served-lesson
    //       gate. Unlocked and qualified (7d-2, 7d-3) is still not servable:
    //       in run 47167137880 both passed, the controller's own prepare
    //       (parent session, no client capabilities) passed, and every lesson
    //       lane then stopped on "This lesson isn't ready yet" because the
    //       gate refused the prepare the app sends. The probe sends that exact
    //       request with this learner session, abandons the session a pass
    //       creates, and reports a refusal as gate codes only. A pass needs
    //       contentSource "generated" (owner direction 2026-12-03); a served
    //       authored lesson fails as content_source_not_generated. It runs as a
    //       child process because it reuses the fixture controller's refusal
    //       parser (TypeScript); the tokens travel in the child's environment,
    //       never on argv. Before it prepares, the probe reads the PARENT's
    //       hub, which queues learning-svc's first fill for an empty store,
    //       and waits up to 6 minutes for a stored generated lesson: where
    //       lessons are generated-only, prepare serves a stored lesson first
    //       and a fresh generation never beats its 8-second deadline. The
    //       wait is reported with the result and never changes the verdict.
    if (learnerToken && lessonTutorSlug) {
      const probe = spawnSync(
        process.execPath,
        [
          "--experimental-strip-types",
          fileURLToPath(new URL("./lesson-servability.mjs", import.meta.url)),
          "--phase", "seed-preflight",
          "--learner-alias", "learner.alpha",
          ...(process.env.LESSON_SERVABILITY_MANIFEST ? ["--manifest", process.env.LESSON_SERVABILITY_MANIFEST] : []),
          ...(process.env.LESSON_SERVABILITY_TRACE_FILE ? ["--trace-file", process.env.LESSON_SERVABILITY_TRACE_FILE] : []),
        ],
        {
          env: {
            ...process.env,
            LESSON_PROBE_BASE: BASE,
            LESSON_PROBE_LEARNER_TOKEN: learnerToken,
            ...(parentToken ? { LESSON_PROBE_PARENT_TOKEN: parentToken } : {}),
            MAESTRO_LEARNER_ID: learner1,
            MAESTRO_LESSON_TUTOR_SLUG: lessonTutorSlug,
          },
          encoding: "utf8",
          stdio: ["ignore", "pipe", "inherit"],
          // The stored-lesson wait (6 min) plus the probe's own bound (10 min).
          timeout: 16 * 60 * 1000,
        },
      );
      const line = (probe.stdout ?? "").split("\n").find((l) => l.startsWith("LESSON_SERVABILITY_TRACE "));
      let traced = null;
      try {
        traced = line ? JSON.parse(line.slice("LESSON_SERVABILITY_TRACE ".length)) : null;
      } catch {
        traced = null;
      }
      const stored = traced?.reserve?.outcome
        ? `; stored lessons: ${traced.reserve.outcome}${typeof traced.reserve.readyDays === "number" ? ` (${traced.reserve.readyDays} ready after ${Math.round((traced.reserve.waitedMs ?? 0) / 1000)}s)` : ""}`
        : "";
      const codes = (traced
        ? traced.servable
          ? `passed (content: ${traced.contentSource ?? "unknown"}${traced.sessionAbandoned === false ? "; probe session NOT abandoned" : ""})`
          : [
              `${traced.outcome} HTTP ${traced.httpStatus ?? "none"} ${traced.code ?? ""}`.trim(),
              traced.failedGates?.length ? `failedGates: ${traced.failedGates.join(", ")}` : "",
              traced.refusal?.reviewFailureReasons?.length ? `reviewFailureReasons: ${traced.refusal.reviewFailureReasons.join(", ")}` : "",
              traced.refusal?.verdictSource ? `verdictSource: ${traced.refusal.verdictSource}` : "",
              traced.refusal?.lessonDigestPrefix ? `digest: ${traced.refusal.lessonDigestPrefix}` : "",
              traced.refusal?.contentSource ? `content: ${traced.refusal.contentSource}` : "",
              traced.outcome === "not_generated" ? `content: ${traced.contentSource ?? "unknown"} (required: generated)` : "",
              traced.refusal?.fallbacksTried?.length ? `fallbacksTried: ${traced.refusal.fallbacksTried.join(", ")}` : "",
              traced.requestId ? `requestId: ${traced.requestId}` : "",
            ].filter(Boolean).join("; ")
        : `probe produced no trace (exit ${probe.status ?? probe.signal ?? "none"})`) + stored;
      record("VERIFIED", "generated lesson the mobile stage prepares clears the served-lesson gate", probe.status === 0 && traced?.servable === true,
        probe.status === 0 && traced?.servable === true
          ? `"${lessonTutorSlug}" for learner ONE: ${codes}`
          : `"${lessonTutorSlug}" for learner ONE: ${codes} — ${traced?.outcome === "not_generated"
              ? "the lesson flows would run on an authored lesson, not the generated path they prove"
              : 'learner-lesson-complete would stop on "This lesson isn\'t ready yet"'}`,
        "MAESTRO_LESSON_TUTOR_SLUG");
    }
  } else if (wantsLearnerReads) {
    record("VERIFIED", "quiz/homework/tutor semantic state", false,
      !parentSession?.userId ? "parent sign-in yielded no userId for the pin-login contract" : "learner PIN not provided/shaped for the single session mint",
      quizId ? "MAESTRO_QUIZ_ID" : assignmentId ? "MAESTRO_ASSIGNMENT_ID" : "MAESTRO_LESSON_TUTOR_SLUG");
  }
}

// 7e. Resource slug resolves — the app resolves guides LOCALLY from the
//     editorial module (parent-resource-guides), so the honest check is the
//     same local resolution, not a network probe.
{
  const slug = process.env.MAESTRO_RESOURCE_SLUG;
  if (slug) {
    let okSlug = false;
    let detail = "";
    try {
      const { readFileSync } = await import("node:fs");
      const src = readFileSync(new URL("../../apps/web/src/lib/parent-resource-guides.ts", import.meta.url), "utf8");
      const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      const titles = [...src.matchAll(/title:\s*["']([^"']+)["']/g)].map((m) => m[1]);
      okSlug = src.includes(`"${slug}"`) || titles.some((t) => slugify(t) === slug);
      detail = okSlug ? "resolves in parent-resource-guides" : `no guide slugifies to "${slug}"`;
    } catch (err) {
      detail = `guide module unreadable: ${err?.message ?? err}`;
    }
    record("VERIFIED", "resource slug resolves", okSlug, detail, "MAESTRO_RESOURCE_SLUG");
  }
}

// ── 7f. Remaining suite-scoped contracts, honest about their mechanism ──────
// This read-only health gate deliberately does NOT probe subject eligibility:
// the state is MUTABLE, and the authority on it is the per-lane
// `staging-fixture-controller preflight`, which re-arms the exact canonical
// selection (and holds the exclusive lease on it) seconds before the flow runs
// on each platform — a read here would be stale by the time Maestro starts.
// The caregiver withheld-section is a policy read its own flow asserts
// end-to-end. Both gate through presence, never as silent passes.
record("SHAPE", "pro subject fixture", !isRequired("MAESTRO_PRO_SUBJECT") || Boolean(process.env.MAESTRO_PRO_SUBJECT),
  "the selection is re-armed to the canonical set by the per-lane preflight (staging-fixture-controller preflight), which also asserts it is UNSELECTED before Maestro starts",
  "MAESTRO_PRO_SUBJECT");
record("SHAPE", "caregiver withheld section fixture", !isRequired("MAESTRO_CAREGIVER_UNGRANTED_SECTION") || Boolean(process.env.MAESTRO_CAREGIVER_UNGRANTED_SECTION),
  "the restriction is asserted by caregiver-restricted-section itself",
  "MAESTRO_CAREGIVER_UNGRANTED_SECTION");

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
