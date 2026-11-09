import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mintCookie } from "../utils/session.ts";
import {
  NOVA_CANONICAL_SKILLS,
  NOVA_PROPOSED_TOPICS,
  generateTeachingSegment,
  proposedTopicTeachingSpec,
  resolveMathTopic,
  topicTeachingSpec,
} from "../../packages/lesson-shell/dist/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const evidenceDir = "/home/ubuntu/math_map/preview-evidence";
const screenshotDir = path.join(evidenceDir, "screenshots", "kinds");
const indexPath = path.join(evidenceDir, "index.json");
const baseUrl = process.env.TEACHER_PREVIEW_BASE_URL ?? "http://localhost:3000";
const lessonShellSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const topics = [
  ...NOVA_CANONICAL_SKILLS.map((skill) => ({
    id: skill.canonicalSkillId,
    family: skill.family,
    rendererKind: skill.kind,
    spec: (() => {
      const row = resolveMathTopic([skill.mapKey]);
      return row ? topicTeachingSpec(row) : null;
    })(),
  })),
  ...NOVA_PROPOSED_TOPICS.map((topic) => ({
    id: topic.id,
    family: topic.family,
    rendererKind: topic.kind,
    spec: proposedTopicTeachingSpec(topic),
  })),
].map((topic) => ({
  ...topic,
  segment: topic.spec ? generateTeachingSegment(topic.spec, { segmentId: `nova-preview:${topic.id}` }) : null,
}));
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "phone-390x844", width: 390, height: 844 },
];
const smokeTimeout = Number(process.env.TEACHING_PREVIEW_SMOKE_TIMEOUT ?? 30000);
const result = { lessonShellGitSha: lessonShellSha, screenshots: [], results: [], authBlocker: null };

fs.mkdirSync(screenshotDir, { recursive: true });
function persist() {
  fs.writeFileSync(indexPath, `${JSON.stringify(result, null, 2)}\n`);
}

function recordBlockedJourneys(reason) {
  for (const topic of topics) {
    for (const viewport of viewports) {
      result.results.push({
        topicId: topic.id,
        viewport: viewport.name,
        passed: false,
        status: "blocked",
        failureReason: `Journey not attempted: ${reason}`,
        lessonShellGitSha: lessonShellSha,
        rendererKind: topic.segment?.model.kind ?? topic.rendererKind,
      });
    }
  }
}

function task(model, stage) {
  return stage === "guided" ? model.guided : model.misconception?.fresh;
}

async function waitForHydration(page) {
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-testid="teaching-show-all"]');
    return button && Object.keys(button).some((key) => key.startsWith("__reactProps$"));
  }, null, { timeout: 15000 });
}

async function stubUnrelatedCommsThreads(context) {
  await context.route("**/api/bff/comms/api/comms/threads**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ threads: [] }),
  }));
}

async function answerTask(page, model, stage) {
  const item = task(model, stage);
  if (!item) throw new Error(`${stage} task is missing`);
  if (model.kind === "fraction_area") {
    await page.getByTestId("teaching-choice-part-0").click();
    if (stage === "guided" && item.parts > 1) {
      await page.getByTestId("teaching-choice-part-1").click();
      await page.getByTestId("teaching-check").click();
      await page.getByTestId("teaching-hint").waitFor();
      await page.getByTestId("teaching-choice-part-1").click();
    }
    await page.getByTestId("teaching-check").click();
  } else {
    if (stage === "guided") {
      const wrongIndex = (item.correct + 1) % item.choices.length;
      await page.getByTestId(`teaching-choice-${wrongIndex}`).click();
      await page.getByTestId("teaching-hint").waitFor();
    }
    await page.getByTestId(`teaching-choice-${item.correct}`).click();
  }
  await page.getByTestId("teaching-guided-right").waitFor();
  await page.getByTestId("teaching-guided-next").click();
}

async function stepBeats(page, count) {
  for (let i = 1; i < count; i++) {
    await page.getByTestId("teaching-next").click();
  }
}

async function runTopic(page, topic, viewport, screenshotTaken) {
  const errors = [];
  const answerRequests = [];
  const failedResponses = [];
  const onConsole = (message) => { if (message.type() === "error") errors.push(message.text()); };
  const onPageError = (error) => errors.push(error.message);
  const onResponse = (response) => { if (response.status() >= 500) failedResponses.push(`${response.status()} ${response.url()}`); };
  const onRequest = (request) => {
    const pathname = new URL(request.url()).pathname;
    if (/lesson/i.test(pathname) && /(answer|ack)/i.test(pathname)) answerRequests.push(request.url());
  };
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("response", onResponse);
  page.on("request", onRequest);
  const entry = {
    topicId: topic.id,
    viewport: viewport.name,
    passed: false,
    failureReason: null,
    lessonShellGitSha: lessonShellSha,
    rendererKind: topic.segment?.model.kind ?? topic.rendererKind,
  };
  try {
    if (!topic.segment) throw new Error("No teaching segment generated");
    await page.goto(`${baseUrl}/teacher/teaching-preview?topic=${encodeURIComponent(topic.id)}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.getByTestId("teaching-studio").waitFor({ timeout: 45000 });
    await page.getByTestId("teaching-preview-banner").waitFor();
    await waitForHydration(page);
    const model = topic.segment.model;

    const firstState = model.beats[0]?.state ?? {};
    const focus = String(firstState.focus ?? firstState.view ?? firstState.op ?? firstState.theorem ?? "default");
    const screenshotKey = `${model.kind}-${focus}`;
    if (!screenshotTaken.has(screenshotKey)) {
      const safeKey = screenshotKey.replaceAll(/[^a-z0-9-]/gi, "-");
      const file = path.join(screenshotDir, `${safeKey}-${viewport.name}.png`);
      await page.getByTestId("teaching-studio").screenshot({ path: file });
      screenshotTaken.add(screenshotKey);
      result.screenshots.push(file);
    }

    const showAll = page.getByTestId("teaching-show-all");
    if (!(await showAll.count())) throw new Error("Static view control is missing");
    await showAll.click();
    await page.getByTestId("teaching-static").waitFor();
    await page.getByTestId("teaching-static-back").click();

    await stepBeats(page, model.beats.length);
    await page.getByTestId("teaching-your-turn").click();
    await answerTask(page, model, "guided");

    if (model.misconception) {
      await page.getByTestId(model.misconception.claimHolds ? "teaching-claim-yes" : "teaching-claim-no").click();
      await page.getByTestId("teaching-reteach").click();
      await stepBeats(page, model.misconception.reteach.length);
      await page.getByTestId("teaching-your-turn").click();
      await answerTask(page, model, "fresh");
    } else {
      throw new Error("Misconception and fresh task are missing");
    }

    await page.getByTestId("teaching-done").click();
    if (answerRequests.length) throw new Error(`Lesson answer/ack request observed: ${answerRequests[0]}`);
    if (errors.length) throw new Error(`Console error: ${errors[0]}${failedResponses.length ? `; failed resource ${failedResponses[0]}` : ""}`);
    entry.passed = true;
  } catch (error) {
    entry.failureReason = error instanceof Error ? error.message : String(error);
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
    page.off("response", onResponse);
    page.off("request", onRequest);
  }
  result.results.push(entry);
  persist();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const first = topics[0];
    const viewport = viewports[0];
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await stubUnrelatedCommsThreads(context);
    const cookie = mintCookie("teacher");
    await context.addCookies([{ name: "aivo_session", value: cookie.slice(cookie.indexOf("=") + 1), url: baseUrl }]);
    const page = await context.newPage();
    try {
      await page.goto(`${baseUrl}/teacher/teaching-preview?topic=${encodeURIComponent(first.id)}`, { waitUntil: "domcontentloaded", timeout: smokeTimeout });
      if (new URL(page.url()).pathname === "/signin") throw new Error("Local teacher session was redirected to sign-in");
      await page.getByTestId("teaching-studio").waitFor({ timeout: smokeTimeout });
      if (!(await page.getByTestId("teaching-preview-banner").count())) throw new Error("Preview banner was not rendered");
      await waitForHydration(page);
    } catch (error) {
      result.authBlocker = error instanceof Error ? error.message : String(error);
      recordBlockedJourneys(result.authBlocker);
      persist();
      console.log(JSON.stringify({
        passed: 0,
        failed: result.results.length,
        blocked: true,
        blocker: result.authBlocker,
        evidence: indexPath,
        screenshots: result.screenshots,
      }, null, 2));
      console.error(`Preview harness stopped before journeys: ${result.authBlocker}`);
      process.exitCode = 2;
      return;
    } finally {
      await context.close();
    }

    for (const size of viewports) {
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height } });
      await stubUnrelatedCommsThreads(context);
      const cookie = mintCookie("teacher");
      await context.addCookies([{ name: "aivo_session", value: cookie.slice(cookie.indexOf("=") + 1), url: baseUrl }]);
      const screenshotTaken = new Set();
      const page = await context.newPage();
      for (const topic of topics) {
        await runTopic(page, topic, size, screenshotTaken);
      }
      await context.close();
    }
    const failed = result.results.filter((entry) => !entry.passed);
    console.log(JSON.stringify({ passed: result.results.length - failed.length, failed: failed.length, failures: failed, evidence: indexPath, screenshots: result.screenshots }, null, 2));
  } finally {
    await browser.close();
  }
  persist();
}

main().catch((error) => {
  result.authBlocker = error instanceof Error ? error.message : String(error);
  persist();
  console.error(error);
  process.exitCode = 2;
});
