/**
 * LJ wave WS3: make discovery a child would enjoy
 * (docs/redteam-learner-journeys-2026-11-28, README 4.3 and 6.6; evidence C,
 * journey 1, and the screenshots in evidence/).
 *
 * Runs on the FD-2 discovery stack, the same way tests/discovery-ui does: the
 * production web build against the real baseline services. A synthetic family
 * is seeded, the guardian consents and completes the intake through the UI,
 * the run is started through the production start route, and the real runner
 * UI resumes it (the web serves the legacy runner only for an existing run).
 *
 *   C-A1   A kindergartner hears every answer choice without tapping a
 *          control (speechSynthesis is stubbed by an init script and records
 *          every utterance), and each choice tile has its own speaker button.
 *   C-A4   No learner screen shows `reviewed_bank`, `frozen item` or another
 *          provenance string, from the first beat to the result.
 *   C-A5   Two "Can't access" barriers in a row do not end the run, and they
 *          are sent as access barriers, not skips.
 *   C-A8   A dropped connection keeps the chosen answer: the retry screen
 *          holds it and the retry sends the same answer once.
 *   C-A10  At 390 px the answer button is visible without scrolling.
 *
 * GATED: C-A8 (Codex WS3 item 9), C-A10 (item 11) and read-aloud on by
 * default for K to 2 (item 1) still fail on today's runner by design. C-A1
 * choice speech, C-A4 and C-A5 were built in CC-4 part A; the barrier kind
 * the runner sends is "input-method-unavailable" (ACCESS_BARRIER_KINDS).
 * They run only with AIVO_LJ_ACCEPTANCE=1:
 *   AIVO_LJ_ACCEPTANCE=1 DISCOVERY_UI_PLAYWRIGHT_CONFIG=playwright.lj-discovery.config.ts \
 *   DISCOVERY_UI_MIN_PASSED=1 pnpm e2e:discovery-ui
 *
 * UI contract these journeys expect (request to Codex, README WS3):
 *   - each choice tile `data-testid="baseline-choice-<choiceId>"` with its
 *     speaker button `data-testid="baseline-choice-speak-<choiceId>"`;
 *   - the held-answer retry dialog `data-testid="baseline-connection-lost"`
 *     (the proctor one is `proctor-connection-lost`) with a "Try again" button;
 *   - read-aloud on by default for K to 2, choices spoken after the prompt.
 */
import { expect, test, type Browser, type Page, type Request } from "@playwright/test";
import { createLjFamily, discoveryStack, ljGate, principalContext, type LjFamily } from "./lj-harness";

/** Every provenance string `provenanceChip` can render today (apps/web/src/lib/api/baseline-new.ts). */
const PROVENANCE_RE = /reviewed_bank|frozen item|llm_preferred|llm_required|llm_generated|presentation individualized|verified vs blueprint|no generated presentation|observational ·|sha256:/i;

interface ServedItem {
  servedActivityId: string;
  prompt: string;
  choices: Array<{ id: string; label: string }>;
  readAloudSuppressed?: string;
}
interface RunResult { item: ServedItem | null; done: boolean; itemsAnswered?: number; awaitingFinalization?: boolean }
type Spoken = { text: string; lang: string };

/** Records every utterance instead of speaking it. Installed before any page script runs. */
function speechStub(): void {
  const spoken: Array<{ text: string; lang: string }> = [];
  (window as unknown as { __ljSpoken: typeof spoken }).__ljSpoken = spoken;
  class Utterance {
    text: string; lang = ""; rate = 1; pitch = 1; volume = 1; voice: unknown = null;
    onend: ((e: Event) => void) | null = null; onstart: ((e: Event) => void) | null = null; onerror: ((e: Event) => void) | null = null;
    constructor(text = "") { this.text = text; }
    addEventListener(type: string, fn: (e: Event) => void) { if (type === "end") this.onend = fn; if (type === "start") this.onstart = fn; }
    removeEventListener() {}
  }
  const synth = {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    speak(u: Utterance) {
      spoken.push({ text: u.text, lang: u.lang });
      setTimeout(() => { u.onstart?.(new Event("start")); u.onend?.(new Event("end")); }, 0);
    },
    cancel() {}, pause() {}, resume() {}, getVoices() { return []; }, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance, configurable: true });
}

const spokenOn = (page: Page): Promise<Spoken[]> =>
  page.evaluate(() => (window as unknown as { __ljSpoken?: Spoken[] }).__ljSpoken ?? []);

const isRunWrite = (suffix: "start" | "respond" | "finalize") => (r: Request) =>
  r.method() === "POST" && new URL(r.url()).pathname.endsWith(`/${suffix}`) && r.url().includes("/baseline/");

/* ------------------------------ setup (FD-2) ------------------------------ */

/** Guardian consent through the real consent step (the same steps as tests/discovery-ui). */
async function grantConsent(page: Page, family: LjFamily): Promise<void> {
  const query = new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName, step: "consent" });
  await page.goto(`/onboarding/baseline-adaptive?${query.toString()}`);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: /I agree.*continue/i }).click();
  await expect(page.getByRole("checkbox").first()).toBeHidden();
}

/** The guardian's intake, "not sure" throughout, through the real role assessment. */
async function guardianIntake(page: Page, learnerId: string): Promise<void> {
  await page.goto(`/assessment/${encodeURIComponent(learnerId)}`);
  const submit = page.getByRole("button", { name: "Submit assessment", exact: true });
  const next = page.getByRole("button", { name: /Save & continue/i }).first();
  for (let step = 0; step < 16; step += 1) {
    await expect(submit.or(next).first()).toBeVisible();
    if (await submit.isVisible()) break;
    for (const unsure of await page.getByRole("button", { name: /^I'm not sure(?: yet)?$/i }).all()) {
      if (await unsure.isVisible()) await unsure.click();
    }
    const confirm = page.getByRole("button", { name: /Yes — I confirm this is accurate/i });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    for (const input of await page.getByRole("textbox").all()) {
      if ((await input.isVisible()) && !(await input.inputValue())) await input.fill("Not specified");
    }
    for (const box of await page.getByRole("checkbox").all()) {
      if ((await box.isVisible()) && !(await box.isChecked())) await box.check();
    }
    const heading = page.getByRole("heading", { level: 1 }).first();
    const before = await heading.innerText().catch(() => "");
    const saved = page.waitForResponse((r) => r.url().includes("/api/assessments/") && r.request().method() === "PATCH");
    await next.click();
    await saved;
    await expect.poll(async () => (await submit.isVisible().catch(() => false)) || (await heading.innerText().catch(() => before)) !== before).toBe(true);
  }
  const attest = page.getByRole("checkbox").first();
  if (!(await attest.isChecked())) await attest.check();
  await submit.click();
  await expect(page.getByTestId("role-assessment-sync-status")).toBeVisible();
}

/** A family whose run has started through the production route, with the runner open at its first item. */
async function childAtFirstItem(
  browser: Browser,
  label: string,
  gradeLevel: string,
  viewport?: { width: number; height: number },
): Promise<{ family: LjFamily; page: Page; first: ServedItem; close: () => Promise<void> }> {
  const { stack } = discoveryStack();
  const family = await createLjFamily(label, gradeLevel);
  const adult = await principalContext(browser, family.parent, "PARENT", family.tenantId, family.parentToken, {
    ...(viewport ? { viewport, isMobile: true, hasTouch: true } : {}),
  });
  await adult.context.addInitScript(speechStub);
  const { page } = adult;
  await grantConsent(page, family);
  await guardianIntake(page, family.learnerId);
  await stack.drainAssessmentOutbox();
  // No readAloud preference is sent: the default for the learner's band applies (C-A1).
  const started = await fetch(`${stack.assessmentUrl}/api/baseline/${family.learnerId}/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({ accessPreferences: { responseMode: "touch" }, learnerAssent: { given: true } }),
  });
  expect(started.status, await started.clone().text()).toBe(200);

  await page.goto(`/onboarding/baseline-adaptive?${new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName })}`);
  const intro = page.getByRole("button", { name: /Start .*'s discovery/i });
  const assent = page.getByRole("button", { name: /Yes, let's go!/i });
  await expect(intro.or(assent).first()).toBeVisible();
  await expectNoProvenance(page, "intro");
  if (await intro.isVisible()) await intro.click();
  await assent.click();
  await page.getByTestId("baseline-mode-touch").click();
  await expectNoProvenance(page, "access check");
  const [resumed] = await Promise.all([
    page.waitForResponse((r) => isRunWrite("start")(r.request())),
    page.getByRole("button", { name: /Let.s start/i }).click(),
  ]);
  const body = (await resumed.json()) as RunResult;
  expect(body.item, "the resumed run serves an item").not.toBeNull();
  await expect(page.getByTestId("baseline-skip")).toBeVisible({ timeout: 60_000 });
  return { family, page, first: body.item!, close: adult.close };
}

async function expectNoProvenance(page: Page, where: string): Promise<void> {
  const visible = await page.locator("body").innerText();
  expect(visible, `C-A4: provenance text on the ${where} screen`).not.toMatch(PROVENANCE_RE);
}

const confirmButton = (page: Page) => page.getByRole("button", { name: /that.s my answer|esa es mi respuesta/i });
const choiceTile = (page: Page, item: ServedItem, choice: { id: string; label: string }) =>
  page.getByTestId(`baseline-choice-${choice.id}`).or(page.locator("main button[aria-pressed]").filter({ hasText: choice.label })).first();

/** Pick the first choice and confirm it; the next item (or null at the end). */
async function answerFirstChoice(page: Page, item: ServedItem): Promise<RunResult> {
  const breather = page.getByTestId("baseline-breather-continue").or(page.getByTestId("baseline-break-keep-going"));
  if (await breather.isVisible().catch(() => false)) await breather.click();
  await choiceTile(page, item, item.choices[0]!).click();
  const [res] = await Promise.all([page.waitForResponse((r) => isRunWrite("respond")(r.request())), confirmButton(page).click()]);
  expect(res.ok(), `respond returned HTTP ${res.status()}`).toBe(true);
  return (await res.json()) as RunResult;
}

/* -------------------------------- journeys -------------------------------- */

test.describe("LJ WS3 discovery a child would enjoy @lj-acceptance", () => {
  ljGate();

  test("C-A1: a kindergartner hears the prompt and every answer choice without tapping, and each tile has a speaker", async ({ browser }) => {
    const { page, first, close } = await childAtFirstItem(browser, "k-hears", "K");
    try {
      let item: ServedItem | null = first;
      let checked = 0;
      for (let n = 0; n < 8 && item; n++) {
        if (item.readAloudSuppressed) {
          // A letter-sound item keeps its suppression rule, and says so.
          await expect(page.getByTestId("baseline-read-aloud-suppressed")).toBeVisible();
        } else {
          const current: ServedItem = item;
          await expect.poll(async () => {
            const said = (await spokenOn(page)).map((s) => s.text).join(" \n ");
            return [current.prompt, ...current.choices.map((c) => c.label)].every((t) => said.includes(t));
          }, { message: "C-A1: the prompt and every choice are spoken with no tap", timeout: 15_000 }).toBe(true);
          const langs = (await spokenOn(page)).map((s) => s.lang);
          expect(langs.every((l) => l.length > 0), "C-A9: every utterance names its language").toBe(true);
          for (const choice of current.choices) {
            const speaker = page.getByTestId(`baseline-choice-speak-${choice.id}`);
            await expect(speaker, `C-A1: choice ${choice.id} has its own speaker`).toBeVisible();
            const before = (await spokenOn(page)).length;
            await speaker.click();
            await expect.poll(async () => (await spokenOn(page)).slice(before).map((s) => s.text)).toContain(choice.label);
          }
          checked++;
        }
        const next = await answerFirstChoice(page, item);
        item = next.done ? null : next.item;
      }
      expect(checked, "at least one spoken (not letter-sound) item was checked").toBeGreaterThan(0);
    } finally {
      await close();
    }
  });

  test("C-A4: no learner screen shows a provenance string, from the first item to the result", async ({ browser }) => {
    const { page, first, close } = await childAtFirstItem(browser, "k-no-chip", "K");
    try {
      let item: ServedItem | null = first;
      const exit = page.getByTestId("baseline-exit-skip");
      for (let n = 0; n < 40 && item && !(await exit.isVisible()); n++) {
        await expectNoProvenance(page, `item ${n + 1}`);
        const next = await answerFirstChoice(page, item);
        item = next.done ? null : next.item;
      }
      await expect(exit).toBeVisible({ timeout: 30_000 });
      await expectNoProvenance(page, "exit ticket");
      const [finalized] = await Promise.all([page.waitForResponse((r) => isRunWrite("finalize")(r.request())), exit.click()]);
      expect(finalized.ok()).toBe(true);
      await expect(page.getByTestId("baseline-result")).toBeVisible();
      await expectNoProvenance(page, "result");
    } finally {
      await close();
    }
  });

  test("C-A5: two 'Can't access' barriers in a row do not end the run, and are sent as access barriers", async ({ browser }) => {
    const { stack } = discoveryStack();
    const { family, page, close } = await childAtFirstItem(browser, "k-barriers", "K");
    try {
      for (const nth of [1, 2]) {
        const cant = page.getByTestId("baseline-cant-access-skip");
        await expect(cant).toBeEnabled();
        const [req] = await Promise.all([page.waitForRequest(isRunWrite("respond")), cant.click()]);
        const sent = req.postDataJSON() as { accessBarrier?: { kind?: string }; skipped?: boolean };
        expect(sent.accessBarrier?.kind, `C-A5: barrier ${nth} is sent as an access barrier`).toBe("input-method-unavailable");
        const res = await req.response();
        expect(res?.ok(), `barrier ${nth} respond HTTP ${res?.status()}`).toBe(true);
        const body = (await res!.json()) as RunResult;
        expect(body.done, `C-A5: barrier ${nth} does not end the run`).toBe(false);
        expect(body.item, `C-A5: an item follows barrier ${nth}`).not.toBeNull();
      }
      await expect(page.getByTestId("baseline-exit-skip")).toHaveCount(0);
      await expect(page.getByTestId("baseline-skip")).toBeVisible();
      const sessions = await stack.sql<{ status: string }>(
        "SELECT status FROM adaptive_baseline_sessions WHERE learner_id = $1 ORDER BY created_at DESC LIMIT 1",
        [family.learnerId],
      );
      expect(sessions[0]?.status).toBe("in_progress");
    } finally {
      await close();
    }
  });

  test("C-A8: a dropped connection keeps the chosen answer, and the retry sends it once", async ({ browser }) => {
    const { page, first, close } = await childAtFirstItem(browser, "k-offline", "K");
    try {
      const chosen = first.choices[0]!;
      await choiceTile(page, first, chosen).click();
      await expect(choiceTile(page, first, chosen)).toHaveAttribute("aria-pressed", "true");
      let dropped: Record<string, unknown> | null = null;
      await page.route((url) => url.pathname.endsWith("/respond"), async (route) => {
        dropped = route.request().postDataJSON() as Record<string, unknown>;
        await route.abort("internetdisconnected");
      }, { times: 1 });
      await confirmButton(page).click();
      const lost = page.getByTestId("baseline-connection-lost").or(page.getByTestId("proctor-connection-lost"));
      await expect(lost, "C-A8: the learner gets the keep-your-answer retry, not a dead end").toBeVisible();
      await expect(page.getByTestId("baseline-error")).toHaveCount(0);
      await expect(lost).toContainText(chosen.label);
      expect(dropped).not.toBeNull();
      const [retry] = await Promise.all([
        page.waitForRequest(isRunWrite("respond")),
        lost.getByRole("button", { name: /try again|intentar de nuevo|reintentar/i }).click(),
      ]);
      const resent = retry.postDataJSON() as Record<string, unknown>;
      expect(resent.servedActivityId).toBe(dropped!.servedActivityId);
      expect(resent.response, "the held answer is the one sent").toEqual(dropped!.response);
      const res = await retry.response();
      expect(res?.ok()).toBe(true);
      expect(((await res!.json()) as RunResult).itemsAnswered, "recorded once").toBe(1);
      await expect(lost).toBeHidden();
    } finally {
      await close();
    }
  });

  test("C-A10: at 390 px the answer button is visible without scrolling", async ({ browser }) => {
    const { page, first, close } = await childAtFirstItem(browser, "k-phone", "K", { width: 390, height: 844 });
    try {
      await page.evaluate(() => window.scrollTo(0, 0));
      await choiceTile(page, first, first.choices[0]!).click();
      expect(await page.evaluate(() => window.scrollY), "nothing scrolled").toBe(0);
      await expect(confirmButton(page), "C-A10: the answer button is on the first screen").toBeInViewport();
      await expect(page.getByTestId("baseline-skip")).toBeInViewport();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, "no sideways overflow at 390 px").toBeLessThanOrEqual(0);
    } finally {
      await close();
    }
  });
});
