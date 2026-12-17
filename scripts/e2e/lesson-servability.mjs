#!/usr/bin/env node
/**
 * Lesson servability probe (mobile E2E shard fixes, Bug 1).
 *
 * The lesson flows (learner-lesson-complete, -recovery) failed on every
 * Android, iOS and device lane of run 47167137880 behind "This lesson isn't
 * ready yet": learning-svc's served-lesson gate refused the lesson the MOBILE
 * stage prepared for learner.alpha + nova. Nothing upstream of the device
 * checked that verdict. seed-preflight proved the tutor was unlocked and had
 * content for the learner's band, and the controller's own prepare (parent
 * session, no client capabilities) passed, yet the app's prepare was refused
 * about an hour later. The device lanes' exclusive-gate preflight then
 * reported READY and spent 3-6 minutes each on a lesson the gate had refused.
 *
 * This probe issues the prepare the mobile stage issues and reads the gate's
 * verdict:
 *   - the learner's own session (PIN sign-in), not the parent's;
 *   - the native client header;
 *   - the request body the shared stage hook sends from React Native
 *     (apps/web/src/lib/lesson-shell/useLessonSession.ts prepareFresh, with
 *     clientCapabilities from clientCapabilities.ts's ReactNative branch plus
 *     useLearnerStageSession's evidence_form, and acceptsStatuses from
 *     OPT_IN_PREPARE_STATUSES plus "preparing" added by prepareLessonShell);
 *   - startFresh: true, which is what the app sends once the flow declines a
 *     resume offer (a resume answer carries no gate verdict).
 *
 * A pass needs both a gate-approved session AND contentSource "generated"
 * (owner direction 2026-12-03: generated lessons only). A served authored
 * lesson is reported as outcome "not_generated", code
 * content_source_not_generated, and fails the phase like a refusal.
 *
 * A prepare that commits a session is abandoned at once (POST
 * /lesson-shell/:id/abandon) so the flow that follows starts from the same
 * state. Each probe still leaves one ABANDONED lesson_sessions row, which the
 * parent Sessions list shows.
 *
 * Stored lessons first (2026-12-04). Where lessons are generated-only, the
 * prepare serves a stored lesson before any fresh generation, and a fresh
 * generation (35 seconds or more on staging) never beats the prepare's
 * 8-second fresh deadline. With an empty store the probe, and the first
 * lesson flow after it, can only get "preparing". So before it probes, the
 * CLI reads the parent's hub (GET lesson-shell/tutors?learnerId=), which is
 * the read that queues learning-svc's first fill for an empty store and
 * reports the stored count to a parent, and waits a bounded time for that
 * count to rise above 0. The wait is reported in the trace as `reserve`; it
 * never turns a refusal into a pass.
 *
 * A refusal is reduced to codes by the fixture controller's own parser
 * (parsePrepareRefusal in scripts/ops/staging-fixture-controller.mts): no
 * lesson text, no learner id, no token ever reaches a log line, the manifest
 * or the trace file.
 *
 * CLI (run with --experimental-strip-types; it imports the controller):
 *   node --experimental-strip-types scripts/e2e/lesson-servability.mjs \
 *     --phase seed-preflight|exclusive-gate [--learner-alias learner.alpha] \
 *     [--manifest <journey-fixture-manifest.json>] [--trace-file <jsonl>]
 * Env (credentials never on argv):
 *   LESSON_PROBE_BASE | FIXTURE_BASE | EXPO_PUBLIC_API_URL   staging origin
 *   LESSON_PROBE_LEARNER_TOKEN   an already minted learner session (health step)
 *   LESSON_PROBE_PARENT_TOKEN    the parent session that reads the hub (health step)
 *   LESSON_PROBE_STOCK_WAIT_SECONDS   the stored-lesson wait (default 360; 0 skips it)
 *   otherwise: E2E_STAGING_PARENT_EMAIL/PASSWORD or MAESTRO_PARENT_EMAIL/PASSWORD,
 *              MAESTRO_LEARNER_PIN or MAESTRO_LEARNER_PIN_D1..D4
 *   MAESTRO_LEARNER_ID, MAESTRO_LESSON_TUTOR_SLUG
 * Exit: 0 servable · 4 not servable (refused, not generated, or failed) · 2 misconfigured.
 */
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LESSON_SHELL_PREPARE_GATE_RETRIES,
  LESSON_SHELL_PREPARE_GATE_RETRY_WAIT_MS,
  LESSON_SHELL_PREPARE_POLL_MS,
  LESSON_SHELL_PREPARE_RECONCILE_BUDGET_MS,
  LESSON_SHELL_PREPARE_REQUEST_TIMEOUT_MS,
  describePrepareRefusal,
  parsePrepareRefusal,
  prepareRefusalHint,
} from "../ops/staging-fixture-controller.mts";

export const TRACE_SCHEMA = "aivo.lesson-servability/v1";
export const EXIT_SERVABLE = 0;
export const EXIT_MISCONFIGURED = 2;
export const EXIT_NOT_SERVABLE = 4;
/** The only content source a passing probe accepts (owner direction 2026-12-03). */
export const REQUIRED_CONTENT_SOURCE = "generated";
export const NOT_GENERATED_CODE = "content_source_not_generated";

const PREPARE_PATH = "/api/bff/learning/api/learning/lesson-shell/prepare";
const NATIVE_HEADERS = Object.freeze({ "x-aivo-client": "native", accept: "application/json" });

/**
 * What the React Native stage declares (clientCapabilities.ts, ReactNative
 * branch, merged with useLearnerStageSession's evidence_form). A drift test
 * reads both sources and fails when this copy stops matching them.
 */
export const MOBILE_STAGE_CLIENT_CAPABILITIES = Object.freeze({
  tts: true,
  audio_output: true,
  captions: true,
  keyboard: true,
  evidence_form: true,
  first_then: true,
  visual_timer: true,
  learner_experience_v2: true,
  supported_activity_contract: "v2",
});

/**
 * The keys the app drops, once, when an older learning-svc rejects them by
 * name (apps/web/src/lib/api/lesson-shell.ts PREPARE_DROPPABLE_CAPABILITIES;
 * the drift test reads that list). The two D7 keys go together.
 */
export const PREPARE_DROPPABLE_CAPABILITIES = Object.freeze([
  "evidence_form",
  "generated_actions",
  "first_then",
  "visual_timer",
  "learner_experience_v2",
  "supported_activity_contract",
]);
const V2_EXPERIENCE_KEYS = ["learner_experience_v2", "supported_activity_contract"];

/**
 * What the app sends on its one retry after a capability refusal
 * (capabilitiesWithoutRejected): the declared capabilities minus the keys an
 * older service rejected as unrecognised, or null when the refusal is anything
 * else or names a key the app would not drop.
 */
export function capabilitiesAfterRefusal(status, body, capabilities) {
  if (status !== 400 || body?.code !== "invalid_client_capabilities") return null;
  const issues = body.issues;
  if (!Array.isArray(issues) || issues.length !== 1 || issues[0]?.code !== "unrecognized_keys" ||
      !Array.isArray(issues[0].path) || issues[0].path.length !== 0) return null;
  const keys = issues[0].keys;
  if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length) return null;
  const next = { ...capabilities };
  for (const key of keys) {
    if (typeof key !== "string" || !PREPARE_DROPPABLE_CAPABILITIES.includes(key)) return null;
    const value = capabilities[key];
    if (key === "supported_activity_contract" ? value !== "v2" : value !== true) return null;
    for (const partner of V2_EXPERIENCE_KEYS.includes(key) ? V2_EXPERIENCE_KEYS : [key]) delete next[partner];
  }
  return next;
}

/** OPT_IN_PREPARE_STATUSES (packages/lesson-shell/src/types.ts) + "preparing" (prepareLessonShell acceptPreparing). */
export const MOBILE_STAGE_ACCEPTS_STATUSES = Object.freeze(["placement_deferred", "resume_unavailable", "preparing"]);

/** The fresh-prepare body the mobile stage sends for a plain lesson launch. */
export function mobileStagePrepareBody({ learnerId, tutorSlug }, capabilities = MOBILE_STAGE_CLIENT_CAPABILITIES) {
  return {
    learnerId,
    tutorSlug,
    mode: "lesson",
    clientCapabilities: { ...capabilities },
    acceptsStatuses: [...MOBILE_STAGE_ACCEPTS_STATUSES],
    startFresh: true,
  };
}

const TUTORS_PATH = "/api/bff/learning/api/learning/lesson-shell/tutors";
/** How long the CLI waits for a stored generated lesson before it probes. */
export const STOCK_WAIT_MS = 6 * 60 * 1000;
/** Between hub reads while waiting (one fill generates a lesson in 35 to 80 s). */
export const STOCK_POLL_MS = 15_000;

/**
 * Wait until the parent's hub reports a stored generated lesson for this
 * learner and tutor (readinessV2.reserve.readyDays, a count of ready lessons
 * for the learner's current profile). The first read queues learning-svc's
 * own first fill when the store is empty; later reads only look. Reads only,
 * through the parent session. Never throws for an HTTP or network outcome.
 *
 * Outcomes: "stocked" (readyDays above 0), "not_stocked" (still 0 when the
 * wait ran out), "not_reported" (the hub answered without a stored count for
 * this tutor, as it does where lessons are not generated-only: nothing to
 * wait for), "error" (no usable hub answer before the wait ran out).
 */
export async function awaitStoredLesson({
  base,
  parentToken,
  learnerId,
  tutorSlug,
  fetchImpl = (...a) => fetch(...a),
  now = () => Date.now(),
  sleep = abortableSleep,
  waitMs = STOCK_WAIT_MS,
  pollMs = STOCK_POLL_MS,
  requestTimeoutMs = 30_000,
}) {
  const origin = String(base).replace(/\/$/, "");
  const startedAt = now();
  const url = `${origin}${TUTORS_PATH}?learnerId=${encodeURIComponent(learnerId)}`;
  const headers = { ...NATIVE_HEADERS, authorization: `Bearer ${parentToken}` };
  let reads = 0;
  let httpStatus = null;
  let readyDays = null;
  const result = (outcome) => ({ outcome, readyDays, reads, httpStatus, waitedMs: Math.max(0, now() - startedAt) });
  for (;;) {
    reads += 1;
    let body = null;
    try {
      const res = await fetchImpl(url, { method: "GET", headers, signal: AbortSignal.timeout(requestTimeoutMs) });
      httpStatus = res.status;
      body = res.ok ? await readJson(res) : null;
    } catch {
      httpStatus = null;
    }
    if (body) {
      const reserve = body?.readiness?.[tutorSlug]?.readinessV2?.reserve;
      const count = Number(reserve?.readyDays);
      if (!reserve || !Number.isFinite(count)) return result("not_reported");
      readyDays = Math.max(0, Math.floor(count));
      if (readyDays > 0) return result("stocked");
    }
    if (now() - startedAt + pollMs > waitMs) return result(body ? "not_stocked" : "error");
    await sleep(pollMs);
  }
}

/** One line for a log. Counts and codes only. */
export function describeStock(r) {
  const waited = `${Math.round((r.waitedMs ?? 0) / 1000)}s, ${r.reads} hub read(s)`;
  switch (r.outcome) {
    case "stocked":
      return `stored generated lessons ready: ${r.readyDays} (${waited})`;
    case "not_stocked":
      return `no stored generated lesson after ${waited}; the first fill has not landed (check learning-svc lesson_reserve and ai-svc generation logs)`;
    case "not_reported":
      return `the hub reports no stored-lesson count for this tutor (lessons are not generated-only here); not waited`;
    case "skipped":
      return "stored-lesson wait skipped";
    default:
      return `the hub could not be read (HTTP ${r.httpStatus ?? "none"}, ${waited})`;
  }
}

const SAFE_CODE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const safeCode = (raw) => (typeof raw === "string" && SAFE_CODE_RE.test(raw) ? raw : null);
const safeGates = (raw) =>
  Array.isArray(raw) ? [...new Set(raw.map(safeCode).filter(Boolean))].slice(0, 8) : [];

const abortableSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Prepare the lesson the mobile stage would prepare and report the gate's
 * verdict as codes. Never throws for an HTTP or network outcome: every path
 * ends in a trace.
 */
export async function probeLessonServability({
  base,
  token,
  learnerId,
  tutorSlug,
  fetchImpl = (...a) => fetch(...a),
  now = () => Date.now(),
  sleep = abortableSleep,
  newKey = () => `lesson-prep-probe-${randomUUID()}`,
  newRequestId = () => `lsp-${randomUUID().replace(/-/g, "").slice(0, 12)}`,
  requestTimeoutMs = LESSON_SHELL_PREPARE_REQUEST_TIMEOUT_MS,
  reconcileBudgetMs = LESSON_SHELL_PREPARE_RECONCILE_BUDGET_MS,
  pollMs = LESSON_SHELL_PREPARE_POLL_MS,
  gateRetries = LESSON_SHELL_PREPARE_GATE_RETRIES,
  gateRetryWaitMs = LESSON_SHELL_PREPARE_GATE_RETRY_WAIT_MS,
}) {
  const origin = String(base).replace(/\/$/, "");
  const startedAt = now();
  const auth = { ...NATIVE_HEADERS, authorization: `Bearer ${token}` };
  const call = async (url, init) => {
    try {
      return { res: await fetchImpl(url, { ...init, signal: AbortSignal.timeout(requestTimeoutMs) }) };
    } catch (err) {
      const timeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      return { err: timeout ? "request-timeout" : "network-error" };
    }
  };
  const trace = (fields) => ({
    schemaVersion: TRACE_SCHEMA,
    requestShape: "mobile-stage",
    tutorSlug: safeCode(tutorSlug),
    elapsedMs: Math.max(0, now() - startedAt),
    ...fields,
  });
  const refusedTrace = (status, body, extra) => {
    const failedGates = safeGates(body?.failedGates);
    const refusal = parsePrepareRefusal(body);
    return trace({
      outcome: "refused",
      servable: false,
      httpStatus: status,
      code: safeCode(body?.code) ?? safeCode(body?.error) ?? `http_${status}`,
      failedGates,
      refusal,
      hint: prepareRefusalHint(failedGates, refusal),
      ...extra,
    });
  };

  const maxAttempts = 1 + Math.max(0, gateRetries);
  let reclaimKey = null;
  let reclaimed = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const key = reclaimKey ?? newKey();
    reclaimKey = null;
    const requestId = newRequestId();
    const ids = { attempt, requestId };
    const postPrepare = (capabilities) => call(`${origin}${PREPARE_PATH}`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json", "idempotency-key": key, "x-request-id": requestId },
      body: JSON.stringify(mobileStagePrepareBody({ learnerId, tutorSlug }, capabilities)),
    });
    let post = await postPrepare(MOBILE_STAGE_CLIENT_CAPABILITIES);
    let status = post.res?.status ?? null;
    let body = post.res ? await readJson(post.res) : null;
    // An older learning-svc rejects capability keys it does not know. The app
    // drops exactly those keys and posts once more with the same key; so does the probe.
    const downgraded = capabilitiesAfterRefusal(status, body, MOBILE_STAGE_CLIENT_CAPABILITIES);
    if (downgraded) {
      ids.droppedCapabilities = Object.keys(MOBILE_STAGE_CLIENT_CAPABILITIES).filter((k) => !(k in downgraded));
      post = await postPrepare(downgraded);
      status = post.res?.status ?? null;
      body = post.res ? await readJson(post.res) : null;
    }
    const pending = (s, b) => s === 202 && (b?.status === "preparing" || b?.operationState === "pending");
    // A timeout, a dropped connection or a 504 leaves the write ambiguous.
    const ambiguous = Boolean(post.err) || status === 504;

    // 202 `preparing` or an ambiguous POST: reconcile through the authorized
    // GET with the same key, exactly as the app does; never retry an uncertain write.
    const reconciling = ambiguous || pending(status, body);
    if (reconciling) {
      const query = `learnerId=${encodeURIComponent(learnerId)}&tutorSlug=${encodeURIComponent(tutorSlug)}`;
      const reconcileStart = now();
      let wait = ambiguous ? 0 : Math.min(5_000, Math.max(500, Number(body?.retryAfterMs) || pollMs));
      let settled = false;
      while (now() - reconcileStart < reconcileBudgetMs) {
        if (wait > 0) await sleep(wait);
        const got = await call(`${origin}${PREPARE_PATH}?${query}`, {
          method: "GET",
          headers: { ...auth, "idempotency-key": key, "x-request-id": requestId },
        });
        if (got.err) {
          wait = pollMs;
          continue;
        }
        status = got.res.status;
        body = await readJson(got.res);
        if (pending(status, body) || (status === 200 && (body?.operationState === "pending" || body?.status === "preparing"))) {
          wait = Math.min(5_000, Math.max(500, Number(body?.retryAfterMs) || pollMs));
          continue;
        }
        settled = true;
        break;
      }
      if (!settled) {
        return trace({ outcome: "error", servable: false, httpStatus: status, code: "prepare_reconcile_timeout", failedGates: [], refusal: null, hint: null, ...ids });
      }
    }

    if (status === 200 && (body?.operationState === "expired" || body?.status === "expired")) {
      // Match the shared stage client. A terminal GET may reclaim this key
      // once within the existing attempt limit. A timeout alone never can.
      if (reconciling &&
          !reclaimed && attempt < maxAttempts && body.operationKey === key &&
          body.code === "prepare_operation_expired" && body.retryable === true &&
          body.operationState === "expired" && body.status === "expired" && !body.sessionId) {
        reclaimed = true;
        reclaimKey = key;
        continue;
      }
      return trace({
        outcome: "error", servable: false, httpStatus: status, code: "prepare_operation_expired",
        failedGates: [], refusal: null, hint: "the server reported an expired lesson preparation", ...ids,
      });
    }

    if (status === 200 && typeof body?.sessionId === "string" && body.sessionId) {
      // The gate runs before a session is published (AIVO_UNIFIED_ENVELOPE_GATES),
      // so a session means the served lesson passed. Abandon it so the flow
      // that follows starts from the state it would have had without the probe.
      const abandon = await call(`${origin}/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(body.sessionId)}/abandon`, {
        method: "POST",
        headers: { ...auth, "content-type": "application/json", "x-request-id": requestId },
        body: "{}",
      });
      const contentSource = safeCode(body?.contentSource);
      // Owner direction 2026-12-03: the lesson must be GENERATED. A served
      // authored lesson (the test bridge's authored fallback, or a tenant that
      // is not on the bridge) proves nothing about the generated path the
      // lesson flows exercise, so it fails the preflight with its own code.
      // Retrying cannot change the source, so it is reported at once.
      if (contentSource !== REQUIRED_CONTENT_SOURCE) {
        return trace({
          outcome: "not_generated",
          servable: false,
          httpStatus: 200,
          code: NOT_GENERATED_CODE,
          failedGates: [],
          refusal: null,
          hint:
            "the prepare passed the gate but served a non-generated lesson; check the tenant is on the test bridge " +
            "(AIVO_TEST_BRIDGE_TENANTS) with AIVO_TEST_BRIDGE_AUTHORED_FALLBACK off, and the learning-svc generation error",
          contentSource,
          sessionAbandoned: Boolean(abandon.res?.ok),
          ...ids,
        });
      }
      return trace({
        outcome: "passed",
        servable: true,
        httpStatus: 200,
        code: null,
        failedGates: [],
        refusal: null,
        hint: null,
        contentSource,
        sessionAbandoned: Boolean(abandon.res?.ok),
        ...ids,
      });
    }
    if (status === 503 || status === 409) {
      const result = refusedTrace(status, body, ids);
      if (result.refusal.retryable === true && attempt < maxAttempts) {
        await sleep(gateRetryWaitMs[attempt - 1] ?? gateRetryWaitMs[gateRetryWaitMs.length - 1] ?? 0);
        continue;
      }
      return result;
    }
    return trace({
      outcome: "error",
      servable: false,
      httpStatus: status,
      code: status === 200 ? `unexpected_prepare_state:${safeCode(body?.status) ?? "no_session"}` : (safeCode(body?.code) ?? safeCode(body?.error) ?? `http_${status}`),
      failedGates: [],
      refusal: null,
      hint: null,
      ...ids,
    });
  }
  /* c8 ignore next */
  return trace({ outcome: "error", servable: false, httpStatus: null, code: "probe_exhausted", failedGates: [], refusal: null, hint: null });
}

/** One line for a log or a health-check detail. Codes only. */
export function describeServability(t) {
  if (t.servable) {
    return `passed — the generated lesson the mobile stage prepares cleared the served-lesson gate (content: ${t.contentSource ?? "unknown"}${t.sessionAbandoned === false ? "; probe session NOT abandoned" : ""})`;
  }
  const parts = [`${t.outcome} — HTTP ${t.httpStatus ?? "none"} ${t.code ?? ""}`.trim()];
  if (t.outcome === "not_generated") {
    parts.push(`contentSource: ${t.contentSource ?? "unknown"} (required: ${REQUIRED_CONTENT_SOURCE})`);
    if (t.sessionAbandoned === false) parts.push("probe session NOT abandoned");
  }
  if (t.failedGates?.length) parts.push(`failedGates: ${t.failedGates.join(", ")}`);
  const diagnosis = t.refusal ? describePrepareRefusal(t.refusal) : "";
  if (diagnosis) parts.push(diagnosis);
  if (t.requestId) parts.push(`requestId: ${t.requestId}`);
  if (t.attempt > 1) parts.push(`attempt ${t.attempt}`);
  if (t.hint) parts.push(`hint: ${t.hint}`);
  return parts.join("; ");
}

/**
 * Record a trace where an operator will look: appended to the manifest's
 * `lessonServability` list (the manifest's checksums cover resolvedEnv and
 * required-state only, so adoption is unaffected) and to a JSONL trace file.
 */
export function recordServabilityTrace(entry, { manifestPath, traceFile } = {}) {
  const written = [];
  if (manifestPath && existsSync(manifestPath)) {
    const doc = JSON.parse(readFileSync(manifestPath, "utf8"));
    doc.lessonServability = [...(Array.isArray(doc.lessonServability) ? doc.lessonServability : []), entry];
    const tmp = `${manifestPath}.lesson-servability.tmp`;
    writeFileSync(tmp, `${JSON.stringify(doc, null, 2)}\n`);
    renameSync(tmp, manifestPath);
    written.push(manifestPath);
  }
  if (traceFile) {
    mkdirSync(path.dirname(traceFile), { recursive: true });
    appendFileSync(traceFile, `${JSON.stringify(entry)}\n`);
    written.push(traceFile);
  }
  return written;
}

// ── CLI ──────────────────────────────────────────────────────────────────────

const NATIVE = { ...NATIVE_HEADERS, "content-type": "application/json" };

async function mintLearnerToken(base, env) {
  const email = env.E2E_STAGING_PARENT_EMAIL || env.MAESTRO_PARENT_EMAIL;
  const password = env.E2E_STAGING_PARENT_PASSWORD || env.MAESTRO_PARENT_PASSWORD;
  const pin =
    env.MAESTRO_LEARNER_PIN ??
    ["MAESTRO_LEARNER_PIN_D1", "MAESTRO_LEARNER_PIN_D2", "MAESTRO_LEARNER_PIN_D3", "MAESTRO_LEARNER_PIN_D4"].map((k) => env[k] ?? "").join("");
  if (!email || !password) return { error: "parent credentials are not in this step's environment" };
  if (!/^\d{4}$/.test(pin)) return { error: "the learner PIN is not in this step's environment as four digits" };
  const signIn = await fetch(`${base}/api/auth/token`, { method: "POST", headers: NATIVE, body: JSON.stringify({ email, password }) }).catch(() => null);
  const parent = signIn ? await readJson(signIn) : null;
  const parentId = parent?.data?.userId;
  if (!signIn?.ok || !parent?.data?.accessToken || !parentId) return { error: `parent sign-in failed: HTTP ${signIn?.status ?? "none"}` };
  const pinRes = await fetch(`${base}/api/bff/identity/api/auth/pin-login`, {
    method: "POST",
    headers: NATIVE,
    body: JSON.stringify({ parentId, learnerId: env.MAESTRO_LEARNER_ID, pin }),
  }).catch(() => null);
  const learner = pinRes ? await readJson(pinRes) : null;
  if (!pinRes?.ok || !learner?.accessToken) return { error: `learner PIN sign-in failed: HTTP ${pinRes?.status ?? "none"}` };
  return { token: learner.accessToken, parentToken: parent.data.accessToken };
}

function argOf(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

export async function runCli(argv = process.argv.slice(2), env = process.env, out = console, { stockWait } = {}) {
  const phase = argOf(argv, "phase") ?? "manual";
  const learnerAlias = argOf(argv, "learner-alias") ?? "learner.alpha";
  const manifestPath = argOf(argv, "manifest");
  const traceFile = argOf(argv, "trace-file");
  const base = String(env.LESSON_PROBE_BASE || env.FIXTURE_BASE || env.EXPO_PUBLIC_API_URL || "https://staging.aivolearning.com").replace(/\/$/, "");
  const learnerId = env.MAESTRO_LEARNER_ID;
  const tutorSlug = env.MAESTRO_LESSON_TUTOR_SLUG;
  const misconfigured = (why) => {
    out.error(`::error title=Lesson servability probe misconfigured (${phase})::${why}`);
    return EXIT_MISCONFIGURED;
  };
  if (!learnerId) return misconfigured("MAESTRO_LEARNER_ID is not set");
  if (!tutorSlug) return misconfigured("MAESTRO_LESSON_TUTOR_SLUG is not set");

  const stockWaitRaw = String(env.LESSON_PROBE_STOCK_WAIT_SECONDS ?? "").trim();
  if (stockWaitRaw !== "" && !/^\d+$/.test(stockWaitRaw)) return misconfigured("LESSON_PROBE_STOCK_WAIT_SECONDS must be a whole number of seconds");
  const stockWaitMs = stockWaitRaw === "" ? STOCK_WAIT_MS : Number(stockWaitRaw) * 1000;

  let token = env.LESSON_PROBE_LEARNER_TOKEN;
  let parentToken = env.LESSON_PROBE_PARENT_TOKEN || null;
  if (!token) {
    const minted = await mintLearnerToken(base, env);
    if (!minted.token) return misconfigured(minted.error);
    token = minted.token;
    parentToken = parentToken || minted.parentToken || null;
  }

  // Stored lessons first: give learning-svc's first fill time to land before
  // the probe prepares. Without a parent session there is no hub read to make.
  const reserve =
    stockWaitMs > 0 && parentToken
      ? await awaitStoredLesson({ base, parentToken, learnerId, tutorSlug, waitMs: stockWaitMs, ...(stockWait ?? {}) })
      : { outcome: "skipped", readyDays: null, reads: 0, httpStatus: null, waitedMs: 0 };
  out.error(`[lesson-servability] ${phase}: ${learnerAlias} + ${tutorSlug}: ${describeStock(reserve)}`);

  const result = await probeLessonServability({ base, token, learnerId, tutorSlug });
  const entry = { ...result, reserve, phase, learner: learnerAlias, checkedAt: new Date().toISOString() };
  try {
    recordServabilityTrace(entry, { manifestPath, traceFile });
  } catch (err) {
    out.error(`[lesson-servability] could not record the trace: ${err instanceof Error ? err.message : String(err)}`);
  }
  // The JSON line is the machine-readable result (staging-fixture-health.mjs
  // reads it); job logs keep it when artifacts are out of reach.
  out.log(`LESSON_SERVABILITY_TRACE ${JSON.stringify(entry)}`);
  const line = `${learnerAlias} + ${tutorSlug}: ${describeServability(result)}`;
  if (result.servable) {
    out.error(`[lesson-servability] ${phase}: ${line}`);
    return EXIT_SERVABLE;
  }
  const consequence =
    result.outcome === "not_generated"
      ? "the lesson flows would run on an authored lesson, not the generated path they are meant to prove"
      : 'learner-lesson-complete would stop on "This lesson isn\'t ready yet"';
  out.error(
    `::error title=Lesson not servable (${phase})::${line} — ${consequence}. ` +
      "Fix the lesson or the gate input; changing the flow is not a fix.",
  );
  return EXIT_NOT_SERVABLE;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli().then(
    (code) => process.exit(code),
    (err) => {
      console.error(`::error title=Lesson servability probe crashed::${err instanceof Error ? err.message : String(err)}`);
      process.exit(EXIT_NOT_SERVABLE);
    },
  );
}
