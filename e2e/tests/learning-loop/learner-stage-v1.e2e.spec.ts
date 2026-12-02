import { test, expect, type Locator, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startBaselineStack, seedTenant, seedUser, seedLearner, seedPremiumPlan, type BaselineStack, INTERNAL_SERVICE_TOKEN } from "../../utils/baseline-stack/client";
import { mintTokenCookie } from "../../utils/session";
import { LESSON_READY_STATES } from "../../utils/learner-shell";
import { allocatePort } from "../../utils/ports";
import { createJourneyRecorder, opaqueRef, tokenOrNull, writeJourneyReceipt } from "../../utils/journey-receipt";

const root = path.resolve(__dirname, "../..");
const output = path.join(root, "learning-loop/output/learner-stage-v1");
let stack: BaselineStack;
let identity: Server;
let web: ChildProcess | undefined;
let origin: string;
let flag = false;
let token: string;
let tenantId: string;
let learnerId: string;
let userId: string;
let sessionId: string;
let logs = "";
let pageErrors: string[] = [];
// Attempt keys the fixture setup posts through the API. The journey receipt lists them so it accounts
// for every attempt in the session; the importer refuses a pass that has any attempt no UI action made.
const apiAttemptKeys: string[] = [];

async function post(url: string, body: unknown, bearer = token, internal = false): Promise<any> {
  const response = await fetch(url, { method: "POST", headers: { ...(internal ? { "x-service-token": INTERNAL_SERVICE_TOKEN } : { authorization: `Bearer ${bearer}` }), "content-type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json();
  expect([200, 201], JSON.stringify(result).slice(0, 800)).toContain(response.status);
  return result;
}
const learning = (suffix: string) => `${stack.learningUrl}/api/learning/lesson-shell${suffix}`;
const state = async () => {
  const current = await post(`${stack.sidecarUrl}/lesson-shell-state`, { sessionId });
  const rows = await stack.sql<{ session_data: any }>("SELECT session_data FROM lesson_sessions WHERE id = $1", [sessionId]);
  return { ...current, step: rows[0].session_data.lessonShell.lesson.steps[current.stepIndex] ?? null };
};

async function startWeb(kill = false) {
  const port = await allocatePort();
  origin = `http://127.0.0.1:${port}`;
  logs = "";
  web = spawn(process.execPath, [path.join(root, "../apps/web/node_modules/next/dist/bin/next"), "dev", "--turbopack", "--port", String(port)], {
    cwd: path.join(root, "../apps/web"), detached: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "development", NODE_OPTIONS: "--max-old-space-size=8192",
      NEXT_DIST_DIR: ".next-learner-stage-v1-e2e", PGLITE_DATA_DIR: path.join(output, "pglite"),
      JWT_KEY_DIR: path.join(output, "jwt"), DEFAULT_TENANT_ID: tenantId,
      IDENTITY_SVC_URL: `http://127.0.0.1:${(identity.address() as { port: number }).port}`,
      LEARNING_SVC_URL: stack.learningUrl!, FAMILY_SVC_URL: stack.familyUrl, BRAIN_SVC_URL: stack.brainUrl,
      AIVO_KILL_LEARNER_STAGE_V1: String(kill),
    },
  });
  web.stdout!.on("data", (chunk) => { logs = (logs + chunk).slice(-64_000); });
  web.stderr!.on("data", (chunk) => { logs = (logs + chunk).slice(-64_000); });
  try { await expect.poll(async () => {
    if (web?.exitCode !== null) throw new Error(`web exited: ${logs}`);
    return fetch(`${origin}/api/health`).then((response) => response.ok).catch(() => false);
  }, { timeout: 180_000 }).toBe(true); }
  catch (error) { throw new Error(`${String(error)}\n${logs}`); }
}
async function stopWeb() {
  if (web?.pid && web.exitCode === null) {
    const child = web;
    await new Promise<void>((resolve) => { child.once("exit", () => resolve()); process.kill(-child.pid!, "SIGTERM"); });
  }
  web = undefined;
}
async function signIn(page: Page) {
  const [name, value] = mintTokenCookie(learnerId, tenantId, token).split("=");
  await page.context().addCookies([{ name, value, url: origin, httpOnly: true, sameSite: "Lax" }]);
}
async function continueSavedLesson(page: Page, ready: Locator) {
  const resume = page.getByTestId("lesson-resume-keep-going");
  await expect.poll(async () => await resume.isVisible() || await ready.isVisible(), { timeout: 120_000 }).toBe(true);
  if (await resume.isVisible()) await resume.click();
  await expect(ready).toBeVisible();
}
test.describe.serial("learner-stage/v1 real authority lane", () => {
  test.beforeAll(async () => {
    test.setTimeout(480_000);
    expect(["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "GROQ_API_KEY"].filter((name) => process.env[name]?.trim())).toEqual([]);
    mkdirSync(path.join(output, "jwt"), { recursive: true });
    stack = await startBaselineStack({ goldenJourney: true, engagement: true, aiStub: true, extraEnv: { E2E_BANK: "v2", JWT_KEY_DIR: path.join(output, "jwt"), AIVO_DELIVERY_POLICY: "1" } });
    tenantId = await seedTenant(stack, "learner-stage-v1");
    const parent = await seedUser(stack, tenantId, "PARENT", "Stage Parent");
    learnerId = await seedLearner(stack, tenantId, parent.id, "Stage Learner", "5");
    await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
    const parentToken = await stack.signJwt({ sub: parent.id, role: "PARENT", tenantId, email: parent.email });
    const users = await stack.sql<{ user_id: string }>("SELECT user_id FROM learners WHERE id = $1", [learnerId]);
    userId = users[0].user_id;
    token = parentToken;
    await post(`${stack.dgovUrl}/api/data-governance/internal/consents`, { subjectId: learnerId, consentTypes: ["child_data_collection"], granted: true, tenantId, actorId: parent.id, actorRole: "parent", source: "learner_stage_onboarding" }, token, true);
    await post(`${stack.assessmentUrl}/api/assessments/parent`, { learnerId, communicationMode: "verbal", deviceInteraction: "independent", responseMethod: "touch_select" });
    const keys = new Map((await stack.sql<{ item_key: string; answer_key: string }>("SELECT item_key, answer_key FROM assessment_bank_items")).map((row) => [row.item_key, row.answer_key]));
    let baseline = await post(`${stack.assessmentUrl}/api/baseline/${learnerId}/start`, {});
    const baselineId = baseline.sessionId;
    for (let count = 0; !baseline.done && baseline.item && count < 500; count++) {
      const item = baseline.item;
      expect(keys.has(item.servedActivityId)).toBe(true);
      baseline = await post(`${stack.assessmentUrl}/api/baseline/${learnerId}/respond`, { sessionId: baselineId, servedActivityId: item.servedActivityId, ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}), response: keys.get(item.servedActivityId), responseTimeMs: 1100, ...(item.support ? { supported: true } : {}) });
    }
    expect(baseline.done).toBe(true);
    await post(`${stack.assessmentUrl}/api/baseline/${learnerId}/finalize`, { sessionId: baselineId });
    await stack.drainAssessmentOutbox();
    await post(`${stack.brainUrl}/api/brain/internal/clone-jobs/run-pass`, {}, token, true);
    await post(`${stack.brainUrl}/api/brain/${learnerId}/approve`, { consent_given: true, rai_acknowledged: true, consent_version: "e2e-stage-1" }, token, true);
    const prepared = await post(learning("/prepare"), { learnerId, tutorSlug: "nova", mode: "lesson" });
    expect(["ready", "resume"]).toContain(prepared.status);
    sessionId = prepared.sessionId;
    for (let count = 0; count < 120; count++) {
      const current = await state();
      if (["mcq", "guided"].includes(current.step.kind) && current.step.choices?.length >= 2 && !current.step.scene && !current.step.teaching && !current.step.domainTask) break;
      expect(current.completedAt).toBeFalsy();
      await post(learning(`/${sessionId}/answer`), { stepId: current.step.id, response: current.answer, hintsUsed: 0, inputMode: "tap", clientEventId: `stage-fixture-${count}` });
      apiAttemptKeys.push(`stage-fixture-${count}`);
    }
    token = await stack.signJwt({ sub: userId, role: "LEARNER", tenantId, learnerId });
    identity = createServer((request, response) => {
      if (request.url !== "/api/users/me/flags" || request.headers.authorization !== `Bearer ${token}`) { response.writeHead(404).end(); return; }
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ tenantId, flags: { learnerStageV1: flag } }));
    });
    await new Promise<void>((resolve) => identity.listen(0, "127.0.0.1", resolve));
  });
  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on("pageerror", (error) => { pageErrors.push(error.stack ?? String(error)); });
    page.on("console", (message) => { if (message.type() === "error") pageErrors.push(`console.error: ${message.text()}`); });
  });
  test.afterEach(async ({}, info) => {
    await info.attach("web-startup", { body: logs, contentType: "text/plain" });
    // The list reporter prints only the first lines of a body attachment and keeps nothing, so a
    // failure writes what the page and the web server reported next to error-context.md.
    if (info.status !== info.expectedStatus) {
      writeFileSync(info.outputPath("web.log"), logs);
      writeFileSync(info.outputPath("page-errors.txt"), pageErrors.join("\n\n").slice(-64_000) || "no page error or console error was recorded\n");
    }
    await stopWeb();
  });
  test.afterAll(async () => { await stopWeb(); identity?.close(); if (stack) await stack.stop(); });

  for (const kill of [false, true]) {
    test(kill ? "server kill switch wins over an enabled tenant" : "flag off retains the installed legacy player", async ({ page }) => {
      flag = kill;
      await startWeb(kill);
      await signIn(page);
      const config = await page.request.get(`${origin}/api/learner/stage-config`);
      expect(await config.json()).toMatchObject({ learnerStageV1: false });
      await page.goto(`${origin}/learner/stage/nova?resume=${sessionId}`);
      // Ready by the legacy shell's own state contract (design/
      // e2e-state-contracts doc 02/09): an in-step data-state once the resume
      // offer has been taken. The offer is itself a "welcome" variant, so the
      // state alone would read ready too early, and the step's prompt is
      // copy, not a lifecycle signal.
      const inStep = page.locator(
        LESSON_READY_STATES.map(
          (ready) => `[data-testid="lesson-shell-root"][data-state="${ready}"]:not(:has([data-testid="lesson-resume-offer"]))`,
        ).join(", "),
      );
      await continueSavedLesson(page, inStep);
      await expect(page.getByTestId("lesson-shell-root")).toBeVisible();
      await expect(page.getByTestId("learner-stage-runtime")).toHaveCount(0);
    });
  }
  test("Today exact resume → wrong → revision-bound scaffold preserves draft → recheck → recognition receipt", async ({ page }) => {
    flag = true;
    await startWeb();
    await signIn(page);
    expect(await (await page.request.get(`${origin}/api/learner/stage-config`)).json()).toMatchObject({ learnerStageV1: true });
    const fixture = await state();
    // This lane seeds its learner and finishes the lesson through the API against a local model double,
    // so its receipt is labelled `fixture`: grade-learner-coverage.mjs reads it and awards it nothing.
    const journey = createJourneyRecorder({
      receiptId: `fixture-learner-stage-v1-${sessionId}`,
      sourceClass: "fixture",
      notice: "learning-loop fixture lane: API-seeded learner, local model double",
      candidate: {
        candidateId: "fixture-learning-loop",
        commit: /^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA ?? "") ? (process.env.GITHUB_SHA as string) : "0".repeat(40),
        environment: "local-learning-loop",
        tenantRef: opaqueRef(tenantId),
      },
      platform: "web",
      client: { build: "next-dev", deviceClass: "browser", os: `chromium ${page.context().browser()?.version() ?? "unknown"}` },
      cellId: "math:5",
      actor: { signedIn: true, entryPoint: "/learner", learnerRef: opaqueRef(learnerId) },
      effectiveFlags: { learnerStageV1: true },
      evidenceLink: "e2e/learning-loop/output/learner-stage-v1/receipts",
    });
    journey.session({ sessionId, taskId: sessionId });
    for (const key of apiAttemptKeys) journey.apiAttempt(key);
    const asOf = new Date().toISOString();
    const todayTasks = { schemaVersion: 1, source: "plan", planId: null, civilDay: asOf.slice(0, 10), civilDayEndsAt: new Date(Date.now() + 86_400_000).toISOString(), timeZone: "UTC", asOf,
      primary: { id: sessionId, title: fixture.lessonTitle, state: "in-progress", target: { kind: "resume", tutorId: "nova", sessionId } }, additional: [], availability: "live" };
    // Today is web-local; its projection references this real service session.
    await page.route("**/api/learn/plan/today", (route) => route.fulfill({ json: { status: "success", data: { state: "live", data: { planId: null, todayTasks }, asOf } } }));
    // Off unless set. E2E_HOLD_STAGE_CONFIG_MS holds the stage flag read back, so the legacy home is the
    // one mounted when the plan and the learner profile land: the order behind the `today-tasks`
    // failures on main (runs 44458464830 and 44549782589), which otherwise depends on timing.
    if (process.env.E2E_HOLD_STAGE_CONFIG_MS) await page.route("**/api/learner/stage-config", async (route) => { await new Promise((resolve) => setTimeout(resolve, Number(process.env.E2E_HOLD_STAGE_CONFIG_MS))); await route.continue(); });
    await page.goto(`${origin}/learner`);
    await expect(page.getByTestId("today-tasks")).toBeVisible({ timeout: 120_000 });
    journey.action("entry", "open_today");
    journey.reach("entry");
    const prepare = page.waitForResponse((response) => response.request().method() === "POST" && /lesson-shell\/prepare$/.test(new URL(response.url()).pathname));
    await page.getByTestId(`today-start-${sessionId}`).click();
    await expect(page).toHaveURL(new RegExp(`/learner/stage/nova\\?.*resume=${sessionId}`), { timeout: 120_000 });
    const response = await prepare;
    expect(response.request().postDataJSON()).toMatchObject({ tutorSlug: "nova", resumeSessionId: sessionId });
    const prepared = await response.json();
    expect((prepared.data ?? prepared).sessionId).toBe(sessionId);
    const workspace = page.getByTestId("learner-stage-runtime");
    await continueSavedLesson(page, workspace);
    journey.action("launch", "start_today_task");
    journey.reach("delivered");
    const current = await state();
    const correct = current.answer.choiceIndex;
    expect(Number.isInteger(correct)).toBe(true);
    const wrong = correct === 0 ? 1 : 0;
    await page.getByTestId(`stage-choice-option:${wrong}`).click();
    const verdict = page.waitForResponse((value) => /\/answer$/.test(new URL(value.url()).pathname) && value.request().method() === "POST");
    await page.getByTestId("stage-submit").click();
    const wrongResponse = await verdict;
    expect(wrongResponse.ok()).toBe(true);
    const wrongResult = await wrongResponse.json();
    expect((wrongResult.data ?? wrongResult).result).toBe("incorrect");
    // The server keys an attempt by the client event ID the UI sent with it.
    const wrongAttempt = tokenOrNull(wrongResponse.request().postDataJSON()?.clientEventId);
    journey.action("work", "submit", wrongAttempt ? { kind: "attempt", id: wrongAttempt } : null);
    await expect(page.getByTestId(`stage-choice-option:${wrong}`)).toHaveAttribute("aria-pressed", "true");
    await workspace.evaluate((element) => { element.setAttribute("data-fixture-mounted", "kept"); });
    const patch = page.waitForResponse((value) => /\/adapt$/.test(new URL(value.url()).pathname) && value.request().method() === "POST");
    await page.getByTestId("stage-help").click();
    const patchResponse = await patch;
    const adapted = await patchResponse.json();
    const scaffold = adapted.data?.learnerStagePatch ?? adapted.learnerStagePatch;
    expect(scaffold).toMatchObject({ sessionId, problemId: current.step.id });
    expect(scaffold.baseRevision).toBe(patchResponse.request().postDataJSON().basePlanVersion);
    expect(scaffold.revision).toBe(adapted.data?.planVersion ?? adapted.planVersion);
    await expect(page.getByTestId("scaffold-coach")).toBeVisible();
    journey.action("feedback", "request_help");
    journey.support("scaffold_coach", "instructional");
    await expect(workspace).toHaveAttribute("data-fixture-mounted", "kept");
    await expect(page.getByTestId(`stage-choice-option:${wrong}`)).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("stage-coach-return").click();
    await page.getByTestId(`stage-choice-option:${correct}`).click();
    const recheck = page.waitForResponse((value) => /\/answer$/.test(new URL(value.url()).pathname) && value.request().method() === "POST");
    await page.getByTestId("stage-submit").click();
    const recheckResponse = await recheck;
    const rechecked = await recheckResponse.json();
    expect(rechecked.data ?? rechecked).toMatchObject({ result: "correct", advance: true });
    const revisionAttempt = tokenOrNull(recheckResponse.request().postDataJSON()?.clientEventId);
    journey.action("revision", "submit", revisionAttempt ? { kind: "attempt", id: revisionAttempt } : null);
    await expect(workspace).toHaveAttribute("data-phase", "feedback");
    await page.getByTestId("stage-submit").click();
    for (let count = 0; count < 120; count++) {
      const next = await state();
      if (next.completedAt || next.stepIndex >= next.stepCount) break;
      await post(learning(`/${sessionId}/answer`), { stepId: next.step.id, response: next.answer, hintsUsed: 0, inputMode: "tap", clientEventId: `stage-finish-${count}` });
      journey.apiAttempt(`stage-finish-${count}`);
    }
    const completion = await post(learning(`/${sessionId}/complete`), {});
    expect(completion.status).toBe("COMPLETED");
    expect(completion.learnerRecognition?.receipt?.sessionId).toBe(sessionId);
    expect(completion.learnerRecognition.receipt.completionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(completion.learnerRecognition.grant).toBeDefined();

    // Journey receipt: UI actions linked to the attempt keys and the completion ID the server issued.
    const recognition = completion.learnerRecognition.receipt;
    journey.apiCompletion(recognition.completionId);
    journey.reach("completed");
    journey.deliver({
      objectiveId: tokenOrNull(recognition.objectiveId),
      contentId: tokenOrNull(fixture.templateId),
      contentVersion: tokenOrNull(recognition.sourceVersion),
      artifactVersion: tokenOrNull(`plan-v${scaffold.revision}`),
      rubricVersion: tokenOrNull(recognition.policyVersion),
      enrolledGrade: "5",
    });
    if (wrongAttempt && revisionAttempt) {
      const independent = current.step.kind === "mcq";
      journey.observe({ kind: "independent_check", attemptId: wrongAttempt, mode: "tap", eligible: independent, ...(independent ? {} : { ineligibleReason: "practice_only" }), assessable: independent ? true : null, help: "none" });
      journey.observe({ kind: "first_cue_revision", cueAttemptId: wrongAttempt, revisionAttemptId: revisionAttempt, mode: "tap", corrected: true });
      journey.observe({ kind: "submission", attemptId: wrongAttempt, mode: "tap", resolved: true, referenceCorrect: false, scoredCorrect: false });
      journey.observe({ kind: "submission", attemptId: revisionAttempt, mode: "tap", resolved: true, referenceCorrect: true, scoredCorrect: true });
    }
    const journeyReceipt = journey.finish({ outcome: "passed", inputMode: "tap" });
    writeJourneyReceipt(path.join(output, "receipts"), journeyReceipt);
    expect(journeyReceipt.sourceClass).toBe("fixture");
    expect(journeyReceipt.serverEvidence.completionId).toBe(recognition.completionId);
  });
});
