import { expect, type APIResponse, type Browser, type BrowserContext, type Page, type Response, type TestInfo } from "@playwright/test";
import { fixtureManifest, resolvedId } from "../../utils/fixture-manifest";
import {
  LESSON_SERVABLE_ALIAS,
  awaitLessonPrepare,
  formatLessonPrerequisiteError,
  hasVerifiedServableLesson,
  resolveServableTutorSlug,
  resumeChoiceTestId,
} from "../../utils/focus-staging-prerequisites";
import { test } from "../../utils/invitation-fixtures";
import {
  PREPARE_ANSWER_TIMEOUT_MS,
  PREPARE_RECONCILE_TIMEOUT_MS,
  generationFailureSummary,
  nextPrepareOutcome,
  pathnameOf,
  type PrepareEnvelope,
  type PrepareObservation,
} from "../../utils/prepare-outcome";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
// The canonical learner.alpha PIN the controller converges; writing any other value would break Mobile E2E sign-in.
const LEARNER_PIN = process.env.MAESTRO_LEARNER_PIN;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
const FOCUS_ENTITLEMENT_ALIAS = "focus.entitlement";
const LEARNER_ALIAS = "learner.alpha";
// How the stage's prepare reaches its outcome (the POST, or a 202 `preparing`
// followed by reconcile reads) and the two limits for it: utils/prepare-outcome.ts.
/**
 * The shell starts its browser Focus session once it holds a lesson session,
 * so the waiter armed before navigation has to outlast a resume offer, the
 * prepare that follows it and that prepare's reconcile. The hook or test
 * limit ends the wait sooner.
 */
const FOCUS_START_TIMEOUT_MS = 2 * PREPARE_ANSWER_TIMEOUT_MS + PREPARE_RECONCILE_TIMEOUT_MS;
/** The web-local mirror answers in the POST; it has no `preparing` state to follow. */
const SETUP_DEGRADE_REPREPARE_TIMEOUT_MS = 30_000;
/** Once the lesson is on screen, how long the start may still take to be answered. */
const FOCUS_START_AFTER_SHELL_MS = 30_000;
/**
 * The setup hook's own limit. A `beforeAll` gets the config's 60 s test
 * timeout unless it sets one, and this hook signs the parent in twice, signs
 * the learner in, opens the stage, and waits for the stage's prepare, the
 * browser Focus start and the parent's listing.
 *
 * Deploy — Staging #1266: the first attempt spent 52 s before the stage
 * requested its prepare and was cut off at 60 s with the prepare in flight,
 * so it attached no prepare diagnostics; only the retry reported that the
 * served-lesson gate had refused the lesson.
 *
 * A cap, from those timings and the stage's own budget: 60 s to reach the
 * prepare, 120 s for the prepare to reach its outcome, 60 s for the lesson to
 * render, the Focus start and the parent's listing poll. The config's 60 s
 * still applies to every test that does not prepare a lesson.
 */
const FOCUS_SETUP_TIMEOUT_MS = 60_000 + PREPARE_RECONCILE_TIMEOUT_MS + 60_000;
/**
 * A test that opens or reloads a lesson: the config's 60 s plus one prepare's
 * reconcile. That covers a prepare answered `preparing` inside learning-svc's
 * 25 s interactive budget and decided inside its 110 s hard deadline. The
 * helper's own allowance is longer (60 s for the first answer, then 120 s), so
 * a prepare that used all of it ends on this limit, without the helper's
 * message. That takes a fault, not a slow prepare, and the limit stays here
 * because the spec's worst case already runs to 26 minutes of a 50-minute job.
 */
const TEST_WITH_PREPARE_TIMEOUT_MS = 60_000 + PREPARE_RECONCILE_TIMEOUT_MS;
const missingPrerequisites = [
  ["E2E_BASE_URL", BASE],
  ["JOURNEY_FIXTURE_MANIFEST", MANIFEST],
  ["FIXTURE_AUTH_TOKEN", FIXTURE_AUTH],
  ["E2E_STAGING_PARENT_EMAIL", PARENT_EMAIL],
  ["E2E_STAGING_PARENT_PASSWORD", PARENT_PASSWORD],
  ["MAESTRO_LEARNER_PIN", LEARNER_PIN],
] as const;

function requireOrSkip() {
  const missing = missingPrerequisites.filter(([, value]) => !value).map(([name]) => name);
  if (missing.length && REQUIRE_FULL_MATRIX) {
    throw new Error(`E2E_REQUIRE_STAGING_CREDS=1 but staging prerequisites are missing: ${missing.join(", ")}`);
  }
  test.skip(missing.length > 0, `missing staging prerequisites: ${missing.join(", ")}`);
}

function hasVerifiedFocusEntitlement() {
  return Boolean(
    fixtureManifest()?.entries.some(
      (entry) => entry.alias === FOCUS_ENTITLEMENT_ALIAS && entry.verification.status === "verified",
    ),
  );
}

async function signInParent(page: Page) {
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(PARENT_EMAIL!);
  await page.locator('input[name="password"]').fill(PARENT_PASSWORD!);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
}

// Staging rejects harness-minted cookies, so the device profile is registered under a real parent sign-in.
async function provisionLearnerDevice(context: BrowserContext, learnerId: string, pin: string) {
  const page = await context.newPage();
  await signInParent(page);
  const pinRes = await context.request.post(`/api/parent/learners/${learnerId}/pin`, { data: { pin } });
  expect(pinRes.status(), "guardian PIN write must succeed").toBe(200);
  const profileRes = await context.request.post("/api/auth/learner-profiles", { data: { learnerId } });
  expect(profileRes.status(), "device profile registration must succeed").toBe(200);
  // Account entry v2 reads the chooser from the signed pairing cookie
  // (aivo_paired_profiles) and ignores the unsigned list; the registration
  // writes both, so carry both to the signed-out context.
  const device = (await context.cookies()).filter(
    (c) => c.name === "aivo_learner_profiles" || c.name === "aivo_paired_profiles",
  );
  expect(
    device.some((c) => c.name === "aivo_learner_profiles"),
    "device profile cookie must exist after registration",
  ).toBe(true);
  await page.close();
  await context.clearCookies();
  await context.addCookies(device);
}

async function signInLearner(page: Page, learnerName: string, pin: string) {
  await page.goto("/signin/learner");
  const escaped = learnerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tile = page.getByRole("radio", { name: new RegExp(escaped, "i") });
  await expect(tile).toBeVisible({ timeout: 30_000 });
  await tile.click();
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click();
  // The PIN submit reads "Done" with account entry v2 and "Sign in" before it.
  await page.getByRole("button", { name: /^(Done|Sign in)$/ }).click();
  // "**/learner" would also match /signin/learner and return before the session cookie is set.
  await page.waitForURL((url) => url.pathname === "/learner" || url.pathname.startsWith("/learner/"), { timeout: 60_000 });
}

/** The `{ status, data }` envelope both the request client and a page response carry. */
async function responseData(response: APIResponse | Response) {
  const json = await response.json().catch(() => null) as { data?: unknown } | null;
  return json?.data ?? json;
}

const SAFE_CODE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const safeCode = (value: unknown): string | null => (typeof value === "string" && SAFE_CODE_RE.test(value) ? value : null);
const safeCodes = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(safeCode).filter((code): code is string => code !== null).slice(0, 8) : [];

/** The BFF envelope's own error code (`SERVICE_UNREACHABLE`, ...); null for a service body. */
function bffErrorCode(envelope: PrepareEnvelope | null): string | null {
  const error = envelope?.error;
  return error && typeof error === "object" ? safeCode(error.code) : null;
}

/**
 * The typed refusal code a service body carries, read the way the shell's
 * client reads it (`typedServiceRefusalCode` in apps/web/src/lib/api/lesson-shell.ts):
 * `{ code }` or `{ error: { code } }`, and never the BFF's own
 * `{ status: "error" }` envelope.
 */
function typedRefusalCode(envelope: PrepareEnvelope | null): string | null {
  if (!envelope || envelope.status === "error") return null;
  return safeCode(envelope.code) ?? bffErrorCode(envelope);
}

/** A refused prepare in one line, codes only: what the stage was told, never the payload. */
function describeRefusal(envelope: PrepareEnvelope | null): string {
  const parts = [`code=${typedRefusalCode(envelope) ?? bffErrorCode(envelope) ?? "n/a"}`];
  // Deploy run 47718239856 got `lesson_generation_unavailable` with no way to
  // tell which of its reasons applied: the body names it, so say it.
  const reason = safeCode(envelope?.reason);
  if (reason) parts.push(`reason=${reason}`);
  const gates = safeCodes(envelope?.failedGates);
  const reasons = safeCodes(envelope?.reviewFailureReasons);
  if (gates.length > 0) parts.push(`failedGates=${gates.join(",")}`);
  const outcome = safeCode(envelope?.verdictOutcome);
  const source = safeCode(envelope?.verdictSource);
  if (outcome || source) parts.push(`verdict=${outcome ?? "none"}(${source ?? "unknown"})`);
  if (reasons.length > 0) parts.push(`reasons=${reasons.join(",")}`);
  // Deploy runs 48209544550 and 48446152035 refused on objective_drift with
  // a passing review; the concept families say what the check read.
  const drift = driftFamiliesOf(envelope);
  if (drift) parts.push(`driftFamilies=contract:${drift.contractFamilies.join("+") || "none"}/lesson:${drift.lessonFamilies.join("+") || "none"} role=${drift.lessonRole ?? "n/a"}`);
  // Deploy run 48708540036 refused with `schema_invalid` and no stage; the
  // service now names the parse stage and first refused path, or the gates.
  const generation = generationFailureSummary(envelope);
  if (generation) parts.push(generation);
  return parts.join(" ");
}

/** The objective-drift concept families a refusal names, as family keys; null when it names none. */
function driftFamiliesOf(
  envelope: PrepareEnvelope | null,
): { contractFamilies: string[]; lessonFamilies: string[]; lessonRole: string | null } | null {
  const drift = envelope?.objectiveDrift;
  if (!drift || typeof drift !== "object") return null;
  return {
    contractFamilies: safeCodes(drift.contractFamilies),
    lessonFamilies: safeCodes(drift.lessonFamilies),
    lessonRole: safeCode(drift.lessonRole),
  };
}

/** What came before a prepare outcome the stage had to read: a POST answered 504, `preparing` answers, or both. */
function describeReconcile(observed: PrepareObservation): string {
  if (!observed.reconciled) return "";
  const after = observed.ambiguousWriteStatus === null ? "" : `a POST answered HTTP ${observed.ambiguousWriteStatus} and `;
  return `on its reconcile read, after ${after}${observed.pendingAnswers} \`preparing\` answer(s) `;
}

/** A prepare outcome that is not `ready`, in one line of states and codes. */
function describeNotReady(observed: PrepareObservation): string {
  const envelope = observed.envelope;
  return (
    `status=${safeCode(envelope?.status) ?? "missing"} operationState=${safeCode(envelope?.operationState) ?? "n/a"} ` +
    `reason=${safeCode(envelope?.stateContext?.reason) ?? "n/a"} ` +
    `${describeReconcile(observed)}` +
    `(correlation ${observed.correlationId ?? "n/a"})`
  );
}

const SETUP_DEGRADE_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);
const BROWSER_FOCUS_START_PATH = "/api/learn/focus/browser-session";

const isFocusStartResponse = (response: Response) =>
  response.request().method() === "POST" && pathnameOf(response.url()) === BROWSER_FOCUS_START_PATH;

/**
 * True when the BFF answered a setup-degrade: `dual()` will now ask the web-local mirror.
 *
 * A 502/503 that carries learning-svc's own typed refusal is the configured
 * service declining, not a lost response: `dual()` surfaces it and never asks
 * the mirror, so there is no second prepare to wait for. Deploy — Staging
 * #1265: the served-lesson gate refused the lesson (503 `lesson_gate_failed`),
 * this spec read the 503 as a setup-degrade and waited 30 s for a web-local
 * prepare that could not come, and the report showed a timeout instead of the
 * refusal.
 */
function isSetupDegrade(observed: PrepareObservation): boolean {
  // The mirror is asked only in place of a POST; a reconcile read's answer is final for the stage.
  if (observed.reconciled) return false;
  if (observed.authority !== "learning-svc" || typedRefusalCode(observed.envelope) !== null) return false;
  return (
    observed.httpStatus === 502 ||
    observed.httpStatus === 503 ||
    SETUP_DEGRADE_CODES.has(bffErrorCode(observed.envelope) ?? "")
  );
}

/**
 * The shell's own start of THIS tab's browser Focus session (audit F10):
 * `useBrowserFocusSession` posts it the moment the shell holds a live
 * session id. Its answer is the ONE place the refusal reason is visible — the
 * shell treats a typed denial as "learn unprotected" and shows nothing.
 */
interface FocusStartObservation {
  httpStatus: number;
  code: string | null;
  browserFocusSessionId: string | null;
  sessionRef: string | null;
  replayed: boolean | null;
}

async function observeFocusStart(response: Response): Promise<FocusStartObservation> {
  const json = (await response.json().catch(() => null)) as {
    data?: { session?: { id?: string; sessionRef?: string }; replayed?: boolean };
    error?: { code?: string };
  } | null;
  return {
    httpStatus: response.status(),
    code: json?.error?.code ?? null,
    browserFocusSessionId: json?.data?.session?.id ?? null,
    sessionRef: json?.data?.session?.sessionRef ?? null,
    replayed: json?.data?.replayed ?? null,
  };
}

/** What each typed start refusal means for THIS fixture — named so the failure is a prerequisite, not a mystery timeout. */
const FOCUS_START_REFUSALS: Record<string, string> = {
  FOCUS_UNAVAILABLE:
    "this deployment refuses NEW browser Focus starts: the web pods' AIVO_FEATURE_FOCUS_SESSIONS rollout gate is off " +
    "(or AIVO_KILL_FOCUS is set). Staging must enable it (infra/k8s/web/overlays/staging, aivo-web-flags) — " +
    "a deployment configuration gap, not a lock defect",
  ENTITLEMENT_DENIED:
    `the learner's Focus entitlement is not granted on this deployment — the "${FOCUS_ENTITLEMENT_ALIAS}" fixture did not take effect`,
  POLICY_DISABLED: "the parent Focus policy does not protect tutor_lesson — the strict policy write in beforeAll did not take",
  SESSION_REF_MISMATCH: "the lesson session id belongs to another learner or tenant",
};

/**
 * Await the shell's browser Focus start for the lesson it holds, attach the
 * safe diagnostics, and fail with the refusal's meaning. Shared by the fresh
 * open and the reload paths so both bind the journeys to the session the
 * shell ACTUALLY started.
 */
async function settleFocusStart(
  testInfo: TestInfo,
  label: string,
  lessonSessionId: string | null,
  focusStartPromise: Promise<FocusStartObservation | null>,
  extra: Record<string, unknown> = {},
): Promise<FocusStartObservation> {
  // The lesson is on screen by now, so the start has been sent or is about
  // to be. Waiting out the whole armed limit here would turn "the shell
  // never asked" into a test timeout with no attachment.
  const focusStart = await Promise.race([
    focusStartPromise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), FOCUS_START_AFTER_SHELL_MS).unref?.()),
  ]);
  await testInfo.attach(`browser-focus-start-${label}`, {
    body: JSON.stringify(
      focusStart
        ? {
            ...focusStart,
            boundToLessonSession:
              focusStart.sessionRef === null || lessonSessionId === null ? null : focusStart.sessionRef === lessonSessionId,
            ...extra,
          }
        : { httpStatus: null, code: "NO_START_OBSERVED", ...extra },
      null,
      2,
    ),
    contentType: "application/json",
  });
  expect(
    focusStart,
    "the shell never asked to start a browser Focus session for the lesson it holds (useBrowserFocusSession did not fire)",
  ).toBeTruthy();
  expect(
    focusStart!.httpStatus,
    `POST ${BROWSER_FOCUS_START_PATH} answered HTTP ${focusStart!.httpStatus} ${focusStart!.code ?? ""}: ` +
      (FOCUS_START_REFUSALS[focusStart!.code ?? ""] ?? "an unexpected refusal — see the browser-focus-start attachment"),
  ).toBeLessThan(400);
  expect(focusStart!.browserFocusSessionId, "an accepted start must carry the browser Focus session id").toBeTruthy();
  if (focusStart!.sessionRef !== null && lessonSessionId !== null) {
    expect(focusStart!.sessionRef, "the browser Focus session must be bound to the lesson session the shell holds").toBe(lessonSessionId);
  }
  return focusStart!;
}

/**
 * Reload the stage and re-bind to whatever the shell holds AFTERWARDS. A
 * refresh re-runs the shell's own prepare: a started lesson comes back as a
 * resume offer (answered with "Keep going", which replays the same browser
 * Focus operation), while a lesson still on its welcome step is not in
 * flight and comes back as a FRESH session with a NEW browser Focus session
 * under the same policy (Deploy — Staging #933: the journey after the reload
 * waited on the pre-reload id while the shell had already moved on). Which
 * of the two happened is recorded in the attachment, never assumed.
 */
async function reloadShell(learnerPage: Page, testInfo: TestInfo, label: string): Promise<FocusStartObservation> {
  const focusStartPromise = learnerPage
    .waitForResponse(isFocusStartResponse, { timeout: FOCUS_START_TIMEOUT_MS })
    .then(observeFocusStart, () => null);
  let prepared = nextPrepareOutcome(learnerPage);
  await learnerPage.reload();
  let observed = await awaitLessonPrepare(prepared);
  if (isSetupDegrade(observed)) {
    observed = await awaitLessonPrepare(
      nextPrepareOutcome(learnerPage, { answerTimeoutMs: SETUP_DEGRADE_REPREPARE_TIMEOUT_MS }),
    );
  }
  let resumeOffered = false;
  if (observed.envelope?.status === "resume") {
    resumeOffered = true;
    prepared = nextPrepareOutcome(learnerPage);
    await learnerPage.getByTestId("lesson-resume-keep-going").click();
    observed = await awaitLessonPrepare(prepared);
    if (isSetupDegrade(observed)) {
      observed = await awaitLessonPrepare(
        nextPrepareOutcome(learnerPage, { answerTimeoutMs: SETUP_DEGRADE_REPREPARE_TIMEOUT_MS }),
      );
    }
  }
  expect(
    observed.httpStatus,
    formatLessonPrerequisiteError(
      `after the reload the stage's lesson-shell prepare (${observed.authority}) answered HTTP ${observed.httpStatus} ` +
        `${describeReconcile(observed)}${describeRefusal(observed.envelope)} (correlation ${observed.correlationId ?? "n/a"})`,
    ),
  ).toBeLessThan(400);
  expect(
    observed.envelope?.status,
    formatLessonPrerequisiteError(
      `after the reload the stage's prepare (${observed.authority}) is not ready: ${describeNotReady(observed)}`,
    ),
  ).toBe("ready");
  await expect(learnerPage.getByTestId("lesson-exit")).toBeVisible({ timeout: 60_000 });
  return settleFocusStart(testInfo, label, observed.envelope?.sessionId ?? null, focusStartPromise, {
    reload: true,
    resumeOffered,
    lessonSessionId: observed.envelope?.sessionId ?? null,
    prepareReconciled: observed.reconciled,
    preparePendingAnswers: observed.pendingAnswers,
    prepareAmbiguousWriteStatus: observed.ambiguousWriteStatus,
  });
}

/**
 * Open a FRESH lesson the way a learner does — through the stage — and
 * require: the stage's own prepare answered `ready` with a persisted
 * sessionId (safe diagnostics only: authority, HTTP status, preparation
 * status, stateContext reason, correlation id — never the payload), and the
 * shell's browser Focus start was ACCEPTED for that session. A saved lesson
 * from an earlier run is offered for resume; this journey needs a session it
 * owns, so it chooses "Start fresh". Denials are terminal for this fixture
 * revision (the controller converges prerequisites; the test never retries
 * them into existence).
 */
async function openFreshLesson(
  learnerPage: Page,
  testInfo: TestInfo,
  label: string,
  tutorSlug: string,
  options: { allowResumeOnRetry?: boolean } = {},
): Promise<{ lessonSessionId: string; browserFocusSessionId: string }> {
  // Armed BEFORE navigation: the start fires as soon as the shell holds a session id.
  const focusStartPromise = learnerPage
    .waitForResponse(isFocusStartResponse, { timeout: FOCUS_START_TIMEOUT_MS })
    .then(observeFocusStart, () => null);
  let prepared = nextPrepareOutcome(learnerPage);
  await learnerPage.goto(`/learner/stage/${tutorSlug}`);
  let observed = await awaitLessonPrepare(prepared);
  if (isSetupDegrade(observed)) {
    observed = await awaitLessonPrepare(
      nextPrepareOutcome(learnerPage, { answerTimeoutMs: SETUP_DEGRADE_REPREPARE_TIMEOUT_MS }),
    );
  }
  let resumeOffered = false;
  if (observed.envelope?.status === "resume") {
    resumeOffered = true;
    prepared = nextPrepareOutcome(learnerPage);
    await learnerPage.getByTestId(resumeChoiceTestId(Boolean(options.allowResumeOnRetry))).click();
    observed = await awaitLessonPrepare(prepared);
    if (isSetupDegrade(observed)) {
      observed = await awaitLessonPrepare(
        nextPrepareOutcome(learnerPage, { answerTimeoutMs: SETUP_DEGRADE_REPREPARE_TIMEOUT_MS }),
      );
    }
  }
  const envelope = observed.envelope;
  await testInfo.attach(`lesson-shell-prepare-${label}`, {
    body: JSON.stringify(
      {
        label,
        fixtureAlias: LEARNER_ALIAS,
        tutorSlug,
        authority: observed.authority,
        resumeOffered,
        httpStatus: observed.httpStatus,
        reconciled: observed.reconciled,
        pendingAnswers: observed.pendingAnswers,
        ambiguousWriteStatus: observed.ambiguousWriteStatus,
        operationState: safeCode(envelope?.operationState),
        preparationStatus: safeCode(envelope?.status),
        errorCode: typedRefusalCode(envelope) ?? bffErrorCode(envelope),
        refusalReason: safeCode(envelope?.reason),
        failedGates: safeCodes(envelope?.failedGates),
        reviewFailureReasons: safeCodes(envelope?.reviewFailureReasons),
        verdictOutcome: safeCode(envelope?.verdictOutcome),
        verdictSource: safeCode(envelope?.verdictSource),
        objectiveDrift: driftFamiliesOf(envelope),
        stateContextReason: safeCode(envelope?.stateContext?.reason),
        stateContextPlanId: safeCode(envelope?.stateContext?.planId),
        hasSessionId: Boolean(envelope?.sessionId),
        correlationId: observed.correlationId,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
  expect(
    observed.httpStatus,
    formatLessonPrerequisiteError(
      `the stage's lesson-shell prepare (${observed.authority}) answered HTTP ${observed.httpStatus} ` +
        `${describeReconcile(observed)}${describeRefusal(envelope)} (correlation ${observed.correlationId ?? "n/a"})`,
    ),
  ).toBeLessThan(400);
  expect(
    envelope?.status,
    formatLessonPrerequisiteError(
      `lesson-shell prepare for ${LEARNER_ALIAS}/${tutorSlug} via ${observed.authority} is not ready: ` +
        `${describeNotReady(observed)}. ` +
        (envelope?.operationState === "expired"
          ? "The prepare operation ended without a lesson the stage may open; that is the lesson service's outcome, not a lock defect."
          : "The fixture controller must converge this prerequisite in the store the stage's prepare authority reads; " +
            "a shell state other than ready is a fixture gap, not a lock defect."),
    ),
  ).toBe("ready");
  expect(
    envelope?.sessionId,
    formatLessonPrerequisiteError("a ready prepare must carry a persisted sessionId"),
  ).toBeTruthy();
  const lessonSessionId = envelope!.sessionId!;
  await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
  await expect(learnerPage.getByTestId("lesson-exit")).toBeVisible({ timeout: 60_000 });

  const focusStart = await settleFocusStart(testInfo, label, lessonSessionId, focusStartPromise);
  return { lessonSessionId, browserFocusSessionId: focusStart.browserFocusSessionId! };
}

/** The parent-visible browser Focus session bound to EXACTLY this lesson session. */
async function focusSessionFor(parentPage: Page, learnerId: string, lessonSessionId: string): Promise<string> {
  let found = "";
  await expect
    .poll(async () => {
      const list = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
      if (!list.ok()) return "";
      const data = (await responseData(list)) as { active?: Array<{ id: string; sessionRef?: string }> };
      found = data.active?.find((row) => row.sessionRef === lessonSessionId)?.id ?? "";
      return found;
    }, { timeout: 30_000, message: `no active browser Focus session references lesson session ${lessonSessionId}` })
    .toBeTruthy();
  return found;
}

test.describe("strict browser Focus lesson lock (real staging browser)", () => {
  // Serial by necessity: every journey below asserts against the ONE lesson
  // session prepared in beforeAll and the parent's release of that session.
  test.describe.configure({ mode: "serial" });
  requireOrSkip();

  let parentContext: BrowserContext | undefined;
  let parentPage: Page | undefined;
  let learnerContext: BrowserContext | undefined;
  let learnerPage: Page | undefined;
  let learnerId: string;
  let lessonSessionId: string;
  let browserFocusSessionId: string;
  let originalPolicy: Record<string, unknown> | undefined;
  let learnerName: string;
  let tutorSlug: string;
  // Browser Focus sessions this run created — released in afterAll so a
  // partial setup never leaves the fixture learner locked for the next lane.
  const ownedFocusSessions = new Set<string>();

  interface ParentSessionRow {
    id: string;
    state: string;
    outcome: string | null;
    releaseReason: string | null;
  }
  /** The parent's own listing: live sessions plus the most recently settled ones. */
  async function parentSessions(): Promise<{ active: ParentSessionRow[]; history: ParentSessionRow[] }> {
    const response = await parentPage!.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
    expect(response.ok(), "the parent must be able to list browser Focus sessions").toBeTruthy();
    const data = (await responseData(response)) as { active?: ParentSessionRow[]; history?: ParentSessionRow[] };
    return { active: data.active ?? [], history: data.history ?? [] };
  }

  test.beforeAll(async ({ browser }: { browser: Browser }, testInfo) => {
    test.skip(
      !hasVerifiedFocusEntitlement(),
      `fixture alias "${FOCUS_ENTITLEMENT_ALIAS}" is not present and verified; refusing to fabricate Focus entitlement`,
    );
    test.skip(
      !hasVerifiedServableLesson(),
      formatLessonPrerequisiteError(
        `fixture alias "${LESSON_SERVABLE_ALIAS}" is not present and verified; refusing to run without a verified servable lesson`,
      ),
    );
    // Inside a beforeAll this sets the hook's limit, not the tests'.
    test.setTimeout(FOCUS_SETUP_TIMEOUT_MS);
    learnerId = resolvedId(LEARNER_ALIAS, "learnerId")!;
    learnerName = resolvedId(LEARNER_ALIAS, "learnerName")!;
    tutorSlug = resolveServableTutorSlug();
    parentContext = await browser.newContext({ baseURL: BASE });
    parentPage = await parentContext.newPage();
    await signInParent(parentPage);

    const current = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/policy`);
    expect(current.ok(), "the parent must be able to read the Focus policy").toBeTruthy();
    const currentData = await responseData(current) as { config?: Record<string, unknown> } | Record<string, unknown>;
    originalPolicy = ("config" in currentData && currentData.config ? currentData.config : currentData) as Record<string, unknown>;
    // The lock only exists for a protected session type: tutor_lesson is in
    // the default set, but a stored policy is written back verbatim, so pin it.
    const protectedTypes = Array.isArray(originalPolicy.protectedSessionTypes)
      ? (originalPolicy.protectedSessionTypes as string[])
      : [];
    const strictPolicy = {
      ...originalPolicy,
      enabled: true,
      browserLessonLock: "strict",
      protectedSessionTypes: protectedTypes.includes("tutor_lesson") ? protectedTypes : [...protectedTypes, "tutor_lesson"],
    };
    const saved = await parentPage.request.put(`/api/parent/learners/${learnerId}/focus/policy`, { data: { config: strictPolicy } });
    expect(saved.ok(), "the strict Focus policy write must succeed").toBeTruthy();

    learnerContext = await browser.newContext({ baseURL: BASE });
    await provisionLearnerDevice(learnerContext, learnerId, LEARNER_PIN!);
    learnerPage = await learnerContext.newPage();
    await signInLearner(learnerPage, learnerName, LEARNER_PIN!);

    // On retry of the serial block, reuse the first attempt's offered lesson
    // session so retry does not open an extra fresh lesson past the floor (FC-10).
    const opened = await openFreshLesson(learnerPage, testInfo, "strict", tutorSlug, {
      allowResumeOnRetry: testInfo.retry > 0,
    });
    lessonSessionId = opened.lessonSessionId;
    // Owned from the moment the start was accepted, so afterAll releases it
    // even if the parent-side binding check below fails.
    ownedFocusSessions.add(opened.browserFocusSessionId);
    // Parent-visible truth: the SAME session, bound to exactly this lesson.
    browserFocusSessionId = await focusSessionFor(parentPage, learnerId, lessonSessionId);
    expect(browserFocusSessionId, "the parent's list must show the session the shell started").toBe(opened.browserFocusSessionId);
  });

  test.afterAll(async () => {
    // Restore the fixture learner's policy and release anything this run
    // locked, even after a partial setup — the fixture is shared with other lanes.
    if (parentPage && learnerId) {
      if (originalPolicy) {
        await parentPage.request
          .put(`/api/parent/learners/${learnerId}/focus/policy`, { data: { config: originalPolicy } })
          .catch(() => undefined);
      }
      for (const id of ownedFocusSessions) {
        await parentPage.request
          .post(`/api/parent/learners/${learnerId}/focus/browser-sessions/${id}/release`)
          .catch(() => undefined);
      }
    }
    await learnerContext?.close();
    await parentContext?.close();
  });

  test("strict mode shows an unlock request and no learner save-and-exit", async () => {
    await learnerPage!.getByTestId("lesson-exit").click();
    await expect(learnerPage!.getByTestId("focus-guard-card")).toBeVisible();
    await expect(learnerPage!.getByTestId("focus-guard-ask-unlock")).toBeVisible();
    await expect(learnerPage!.getByTestId("focus-guard-save-exit")).toHaveCount(0);
  });

  test("strict terminal release is rejected and the browser session remains active", async ({}, testInfo) => {
    // Reloads the stage, which prepares again.
    test.setTimeout(TEST_WITH_PREPARE_TIMEOUT_MS);
    const response = await learnerPage!.request.post(`/api/learn/focus/browser-session/${browserFocusSessionId}/terminal`, {
      data: { learnerId, outcome: "released" },
    });
    expect(response.status()).toBe(409);
    // The web route envelope (`fail()`): { status: "error", error: { code, message, ref } }.
    expect(await response.json()).toMatchObject({ status: "error", error: { code: "STRICT_LOCKED" } });
    // The refusal leaves the session live — asserted BEFORE the reload below,
    // which may legitimately retire it.
    expect(
      (await parentSessions()).active.map((row) => row.id),
      "the strict session must still be active after the refused terminal",
    ).toContain(browserFocusSessionId);
    // A refresh must not free the learner: the shell re-binds to a browser
    // Focus session under the still-strict policy — the same session replayed,
    // or a NEW one for a fresh lesson (reloadShell records which). A fresh
    // start in the SAME tab context supersedes its predecessor
    // (browserSessions.ts: one active session per tab; the old row settles as
    // superseded/session_end), so a reload never leaves an orphaned strict lock
    // behind. Deploy — Staging #934 failed here by expecting the superseded
    // session to stay active.
    const rebound = await reloadShell(learnerPage!, testInfo, "after-terminal-refusal");
    const afterReload = await parentSessions();
    expect(
      afterReload.active.map((row) => row.id),
      "the session the shell holds after the reload must be active on the parent's side",
    ).toContain(rebound.browserFocusSessionId!);
    if (rebound.browserFocusSessionId !== browserFocusSessionId) {
      const predecessor = [...afterReload.active, ...afterReload.history].find((row) => row.id === browserFocusSessionId);
      expect(predecessor, "the superseded strict session must remain visible to the parent (history)").toBeTruthy();
      expect(predecessor, "a fresh start in the same tab supersedes its predecessor").toMatchObject({
        state: "settled",
        outcome: "superseded",
        releaseReason: "session_end",
      });
      // The journeys below act on the session the shell holds NOW.
      ownedFocusSessions.add(rebound.browserFocusSessionId!);
      browserFocusSessionId = rebound.browserFocusSessionId!;
      if (rebound.sessionRef) lessonSessionId = rebound.sessionRef;
    }
  });

  test("learner release request is notified and repeated requests are throttled", async () => {
    // The guard card is an EXIT intercept: the previous journey reloaded the
    // shell, so it is closed until the learner tries to leave again.
    await learnerPage!.getByTestId("lesson-exit").click();
    await expect(learnerPage!.getByTestId("focus-guard-card")).toBeVisible();
    const firstResponsePromise = learnerPage!.waitForResponse(
      (response) =>
        response.url().includes(`/api/learn/focus/browser-session/${browserFocusSessionId}/release-request`) &&
        response.request().method() === "POST",
    );
    await learnerPage!.getByTestId("focus-guard-ask-unlock").click();
    const first = await firstResponsePromise;
    expect(first.status()).toBe(200);
    const firstBody = await first.json() as { data?: { throttled?: boolean; notified?: boolean }; throttled?: boolean; notified?: boolean };
    expect(firstBody.data?.throttled ?? firstBody.throttled).toBe(false);
    // `notified` is false only when the learner row carries no guardian ids —
    // then no in-app row can ever appear below, so name that fixture gap now.
    expect(
      firstBody.data?.notified ?? firstBody.notified,
      `the release request queued no guardian notification: ${LEARNER_ALIAS} has no guardianIds on this deployment (fixture gap, not a lock defect)`,
    ).toBe(true);
    const second = await learnerPage!.request.post(`/api/learn/focus/browser-session/${browserFocusSessionId}/release-request`, { data: { learnerId } });
    expect(second.status()).toBe(200);
    const secondBody = await second.json() as { data?: { throttled?: boolean }; throttled?: boolean };
    expect(secondBody.data?.throttled ?? secondBody.throttled).toBe(true);
    // Guardian release requests are delivered through the web in-app outbox
    // (GET /api/iep/notifications), not the comms-svc parent inbox.
    await expect.poll(async () => {
      const list = await parentPage!.request.get("/api/iep/notifications");
      if (!list.ok()) return false;
      const rows = (await responseData(list)) as Array<{ kind?: string; deepLink?: string | null }>;
      return rows.some(
        (row) => row.kind === "focus_release_requested" && (row.deepLink ?? "").includes(browserFocusSessionId),
      );
    }, { timeout: 15_000 }).toBe(true);
  });

  test("parent Focus Center lists and releases the active browser session", async () => {
    // Every assertion below is bound to the ONE session this journey releases.
    const releasedSessionId = browserFocusSessionId;
    // The learner is left exactly where the previous journey put them: the
    // strict unlock-request dialog OPEN over the lesson, waiting on a
    // grown-up. That is the state the release has to clean up, so the
    // journey keeps it rather than dismissing it first.
    await expect(
      learnerPage!.getByTestId("focus-guard-card"),
      "the learner's unlock request must still be open when the grown-up releases the session",
    ).toBeVisible();
    // The product's own deep link (the release-request notification carries
    // it): `?learner=` selects THIS learner instead of the parent's default.
    await parentPage!.goto(`/parent/focus?learner=${encodeURIComponent(learnerId)}`);
    await expect(parentPage!.locator(`[data-testid="focus-browser-session-row"][data-session-id="${releasedSessionId}"]`)).toBeVisible();
    const released = await parentPage!.request.post(`/api/parent/learners/${learnerId}/focus/browser-sessions/${releasedSessionId}/release`);
    expect(released.ok()).toBeTruthy();
    ownedFocusSessions.delete(releasedSessionId);
    // Parent-visible truth first: the released session leaves the active list.
    await expect
      .poll(async () => {
        const list = await parentPage!.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
        if (!list.ok()) return null;
        return ((await responseData(list)) as { active?: Array<{ id: string }> }).active?.map((row) => row.id) ?? [];
      }, { timeout: 15_000, message: "the released session must leave the parent's active list" })
      .not.toContain(releasedSessionId);
    // The learner's tab learns of the release on its next reconcile (a
    // visibility wake — the same path a real tab takes), NOT through a reload,
    // which under the still-strict policy would simply start a NEW locked
    // session. Once reconciled, exit is no longer intercepted: the learner
    // leaves the lesson.
    const reconciled = learnerPage!.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        pathnameOf(response.url()) === `${BROWSER_FOCUS_START_PATH}/${releasedSessionId}/reconcile`,
      { timeout: 30_000 },
    );
    await learnerPage!.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const reconcileResponse = await reconciled;
    expect(reconcileResponse.status(), "the tab's reconcile after the release must succeed").toBe(200);
    // HTTP 200 is not the settlement: the reconcile has to come back FOR this
    // session, settled, released BY an adult. Anything else and the tab has
    // no business dropping the lock.
    const reconciledSession = (
      (await responseData(reconcileResponse)) as { session?: ParentSessionRow & { releasedBy?: { role?: string } | null } }
    ).session;
    expect(reconciledSession?.id, "the reconcile must speak for the session the grown-up released").toBe(releasedSessionId);
    expect(reconciledSession, "the reconciled session must carry the adult release").toMatchObject({
      state: "settled",
      outcome: "released",
      releaseReason: "adult_release",
    });
    // Now the product's own job: the dialog that was opened for THIS session
    // — with its backdrop — is gone, because the session it spoke for is no
    // longer protecting anything. No reload, no Escape, no forced click: if
    // the card is still there, the learner is still stuck, which is exactly
    // the defect this journey exists to catch.
    await expect(
      learnerPage!.getByTestId("focus-guard-card"),
      "the settled session's guard dialog must be taken down by the product, not worked around",
    ).toHaveCount(0, { timeout: 30_000 });
    const exit = learnerPage!.getByTestId("lesson-exit");
    await expect(exit).toBeEnabled();
    await exit.click();
    await expect(learnerPage!).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
    // The release ended the lock, and the ordinary exit ended the lesson: the
    // session stays settled as an adult release (exit-and-save does not
    // rewrite a session that was already released).
    const after = await parentSessions();
    expect(after.active.map((row) => row.id), "the released session must not come back").not.toContain(releasedSessionId);
    expect(
      [...after.history].find((row) => row.id === releasedSessionId),
      "the parent's history must still show the adult release",
    ).toMatchObject({ state: "settled", outcome: "released", releaseReason: "adult_release" });
  });

  test("ordinary save-and-exit mode permits terminal release", async ({}, testInfo) => {
    // Opens a lesson of its own, which prepares again.
    test.setTimeout(TEST_WITH_PREPARE_TIMEOUT_MS);
    // This journey owns its own policy write, its own lesson and its own
    // browser Focus session: it must not inherit the strict setup above, and
    // it must hand the fixture back the way it found it.
    const protectedTypes = Array.isArray(originalPolicy?.protectedSessionTypes)
      ? (originalPolicy!.protectedSessionTypes as string[])
      : [];
    const ordinaryPolicy = {
      ...originalPolicy,
      enabled: true,
      browserLessonLock: "save_and_exit",
      protectedSessionTypes: protectedTypes.includes("tutor_lesson") ? protectedTypes : [...protectedTypes, "tutor_lesson"],
    };
    const policy = await parentPage!.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
      data: { config: ordinaryPolicy },
    });
    expect(policy.ok()).toBeTruthy();
    // Ordinary mode is only a weaker lock on a still-PROTECTED session type.
    // Read the stored policy back: an unprotected tutor_lesson would make the
    // save-and-exit card below pass for the wrong reason (nothing to guard).
    const storedRead = await parentPage!.request.get(`/api/parent/learners/${learnerId}/focus/policy`);
    expect(storedRead.ok(), "the parent must be able to read back the ordinary Focus policy").toBeTruthy();
    const storedData = (await responseData(storedRead)) as { config?: Record<string, unknown> } | Record<string, unknown>;
    const stored = ("config" in storedData && storedData.config ? storedData.config : storedData) as Record<string, unknown>;
    expect(stored.enabled, "Focus must be enabled for the ordinary-mode journey").toBe(true);
    expect(stored.browserLessonLock, "the stored policy must be in ordinary save-and-exit mode").toBe("save_and_exit");
    expect(
      stored.protectedSessionTypes as string[],
      "tutor_lesson must still be a protected session type, or this journey guards nothing",
    ).toContain("tutor_lesson");

    // A NEW ordinary-mode session, bound to its own browser Focus session —
    // never the strict session released above.
    const ordinary = await openFreshLesson(learnerPage!, testInfo, "save-and-exit", tutorSlug);
    const ordinarySessionId = ordinary.lessonSessionId;
    expect(ordinarySessionId).not.toBe(lessonSessionId);
    ownedFocusSessions.add(ordinary.browserFocusSessionId);
    const ordinaryFocusSessionId = await focusSessionFor(parentPage!, learnerId, ordinarySessionId);
    expect(ordinaryFocusSessionId).toBe(ordinary.browserFocusSessionId);
    expect(ordinaryFocusSessionId).not.toBe(browserFocusSessionId);
    try {
      await learnerPage!.getByTestId("lesson-exit").click();
      await expect(learnerPage!.getByTestId("focus-guard-save-exit")).toBeVisible();
      await learnerPage!.getByTestId("focus-guard-save-exit").click();
      await expect(learnerPage!).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
      // Leaving through the card settles the session, so the learner's own
      // terminal is now a no-op replay rather than a second release.
      const terminal = await learnerPage!.request.post(`/api/learn/focus/browser-session/${ordinaryFocusSessionId}/terminal`, {
        data: { learnerId, outcome: "released" },
      });
      expect(terminal.status()).toBe(200);
      ownedFocusSessions.delete(ordinaryFocusSessionId);
      expect(
        (await parentSessions()).active.map((row) => row.id),
        "the ordinary-mode session must not be left active",
      ).not.toContain(ordinaryFocusSessionId);
    } finally {
      // Hand the policy back to the state this journey found it in. A
      // cleanup failure is reported, never swallowed and never allowed to
      // replace the assertion failure that brought us here.
      if (originalPolicy) {
        let restored: APIResponse | null = null;
        let failure: string | null = null;
        try {
          restored = await parentPage!.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
            data: { config: originalPolicy },
          });
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error);
        }
        await testInfo.attach("ordinary-mode-policy-restore", {
          body: JSON.stringify({ ok: restored?.ok() ?? false, httpStatus: restored?.status() ?? null, failure }, null, 2),
          contentType: "application/json",
        });
      }
    }
  });
});
