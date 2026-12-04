/**
 * E2E-10: persona P4 through discovery, brain finalization and the first lesson.
 *
 * P4 is a NON_VERBAL learner with an AAC symbol board and switch access,
 * enrolled in P2's district (docs/redteam-handoff-2026-11-27.md section 3).
 * The seeded `p4` persona already has a brain and a studio task (S12, S13).
 * This journey needs a second, fresh P4-shaped learner that has a parent
 * assessment and consent on record and no baseline yet: `p4Discovery`.
 *
 * Status: written, not run. It needs the staging candidate and the fixture
 * described in e2e/persona/README.md ("P4 discovery").
 *
 * Every step goes through the product UI. Where the test reads a response, it
 * is the response of a request the page itself made.
 */
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { button, openToday, visitWithSession, type P4Discovery, type Work } from "./fixtures";

type Session = Parameters<typeof visitWithSession>[3];

const pattern = (source: string) => new RegExp(source, "i");

/** Activate a control with the keyboard only: no pointer event reaches the page. */
async function activate(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  await control.focus();
  await expect(control).toBeFocused();
  await page.keyboard.press("Enter");
}

/**
 * Pick one named Discovery choice with the keyboard alone. The choices are a
 * radio group with one tab stop: Tab reaches the group, the arrow keys move
 * between choices, and Space picks the focused one.
 */
async function chooseByKeyboard(page: Page, name: string) {
  const group = page.getByRole("radiogroup");
  const target = group.getByRole("radio", { name, exact: true });
  await expect(target).toBeVisible();
  const inGroup = () => group.evaluate(el => el.contains(document.activeElement));
  for (let presses = 0; presses < 200 && !(await inGroup()); presses++) await page.keyboard.press("Tab");
  if (!(await inGroup())) throw Error("the Discovery choices were never reached with the Tab key");
  const count = await group.getByRole("radio").count();
  for (let moves = 0; moves <= count; moves++) {
    if (await target.evaluate(el => el === document.activeElement)) {
      await page.keyboard.press("Space");
      await expect(target).toHaveAttribute("aria-checked", "true");
      return;
    }
    await page.keyboard.press("ArrowDown");
  }
  throw Error(`"${name}" was never reached with the arrow keys`);
}

/** The guardian's learning profile shows what the parent assessment recorded. */
export async function guardianSeesHighSupportProfile(parent: Page, cfg: P4Discovery) {
  await parent.goto(`/parent/learners/${encodeURIComponent(cfg.learnerId)}/learning-profile`);
  const main = parent.locator("main");
  expect(cfg.profileFacts.length, "p4Discovery.profileFacts lists what the profile page must show").toBeGreaterThan(0);
  for (const fact of cfg.profileFacts) await expect(main).toContainText(pattern(fact));
}

/**
 * The learner completes discovery in the "Switch access" response mode with no
 * pointer input. Today the web baseline maps that mode to keyboard focus and
 * activation (AdaptiveBaselineRunner sends `switch` as `keyboard`) and has no
 * scan highlight. The single-switch gap is a `fixme` case in the spec; it is
 * not hidden here.
 */
export async function learnerDiscoveryBySwitch(
  browser: Browser, baseURL: string, learnerSession: Session, cfg: P4Discovery, observeBuild: () => Promise<void>,
): Promise<string> {
  return visitWithSession(browser, baseURL, "p4-discovery-learner", learnerSession, async page => {
    await page.goto(`/learner/baseline?learnerId=${encodeURIComponent(cfg.learnerId)}`);
    await activate(page, button(page, /i.m ready|estoy listo/i));
    await activate(page, button(page, /yes, let.s go|sí, vamos/i));
    const mode = page.getByTestId("baseline-mode-switch");
    await activate(page, mode);
    await expect(mode).toHaveAttribute("aria-pressed", "true");
    const endpoint = `/api/bff/assessment/api/baseline/${encodeURIComponent(cfg.learnerId)}`;
    const [start] = await Promise.all([
      page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/start`),
      activate(page, button(page, /let.s start|empezamos/i)),
    ]);
    expect(start.ok(), "the P4 learner must start a canonical adaptive baseline").toBe(true);
    const { sessionId } = await start.json() as { sessionId: string };
    expect(sessionId).toEqual(expect.any(String));
    expect(start.request().postDataJSON(), "the switch mode travels as the keyboard response mode")
      .toMatchObject({ accessPreferences: { responseMode: "keyboard" } });

    await answerByKeyboard(page, cfg.discovery);
    const exit = page.getByTestId("baseline-exit-skip");
    await expect(exit, "discovery did not finish after the supplied responses").toBeVisible();
    const [finalized] = await Promise.all([
      page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/finalize`),
      observeBuild(),
      activate(page, exit),
    ]);
    expect(finalized.ok(), "the canonical adaptive baseline did not finalize").toBe(true);
    expect(await finalized.json()).toMatchObject({ learnerId: cfg.learnerId, sessionId, alreadyFinalized: false });
    return sessionId;
  });
}

async function answerByKeyboard(page: Page, responses: Work[]) {
  expect(responses?.length, "supply the discovery prompts and choices in p4Discovery.discovery").toBeGreaterThan(1);
  const breather = page.getByTestId("baseline-breather-continue").or(page.getByTestId("baseline-break-keep-going"));
  for (const answer of responses) {
    const prompt = page.getByText(answer.prompt, { exact: true }).first();
    await expect(prompt.or(breather).first()).toBeVisible();
    if (await breather.isVisible()) await activate(page, breather);
    expect(answer.controls.map(control => control.kind), "discovery items take a single choice").toEqual(["button"]);
    await chooseByKeyboard(page, answer.controls[0]!.label);
    await activate(page, page.getByRole("button", { name: /that.s my answer|esa es mi respuesta/i }));
  }
}

/** The finished build shows this learner's functioning level, supports and interests. */
export async function guardianSeesBuiltHighSupportBrain(watch: Page, cfg: P4Discovery) {
  await expect(watch).toHaveURL(url => url.pathname.endsWith(`/parent/learners/${encodeURIComponent(cfg.learnerId)}/brain-clone-watch`));
  await expect(watch.getByTestId("brain-clone-watch"), "the observed clone job must finish building this learner's brain")
    .toHaveAttribute("data-brain-status", /^(?:review_required|approved|amended)$/, { timeout: 90_000 });
  await watch.reload();
  const main = watch.locator("main");
  expect(cfg.brainFacts.length, "p4Discovery.brainFacts lists the level, supports and interests the page must show").toBeGreaterThanOrEqual(3);
  for (const fact of cfg.brainFacts) await expect(main).toContainText(pattern(fact), { timeout: 30_000 });
}

/** The guardian reviews and approves the brain. Nothing teaches before this. */
export async function guardianApprovesBrain(parent: Page, cfg: P4Discovery) {
  const learner = encodeURIComponent(cfg.learnerId);
  await parent.goto(`/onboarding/brain-review?learnerId=${learner}`);
  const main = parent.locator("main");
  for (const fact of cfg.brainFacts) await expect(main).toContainText(pattern(fact));
  await parent.getByRole("button", { pressed: false }).filter({ hasText: /consent|agree|consiento|acepto/i }).first().click();
  const [approved] = await Promise.all([
    parent.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === `/api/brain/${learner}/approve`),
    button(parent, /^(approve|aprobar)/i).click(),
  ]);
  expect(approved.ok(), `brain approval returned HTTP ${approved.status()}`).toBe(true);
}

/**
 * The first lesson from Today is served for this learner: NON_VERBAL
 * presentation, the symbol board as an input mode, switch scanning on. Then
 * the learner completes it with one switch, as in S13.
 */
export async function firstLessonUsesTheBrain(learner: Page, cfg: P4Discovery) {
  const delivered = learner.waitForResponse(r => r.request().method() === "POST" &&
    new URL(r.url()).pathname === "/api/bff/learning/api/learning/lesson-studio/delivery");
  await openToday(learner, cfg.firstLesson);
  const response = await delivered;
  expect(response.ok(), `the first lesson's delivery returned HTTP ${response.status()}`).toBe(true);
  const { delivery } = await response.json() as {
    delivery: { presentation: { functioningLevel?: string; inputModes: string[]; switchScan?: boolean } };
  };
  expect(delivery.presentation.functioningLevel).toBe("NON_VERBAL");
  expect(delivery.presentation.inputModes).toContain("aac");
  expect(delivery.presentation.switchScan).toBe(true);

  const host = learner.locator("[data-studio-access]").first();
  await expect(learner.locator('[data-functioning-level="NON_VERBAL"]').first()).toBeVisible();
  await expect(host.getByRole("group", { name: "Communication symbols" }).first()).toBeVisible();
  await expect(host).toHaveAttribute("data-switch-method", "switch_1");
  await expect(learner.getByRole("timer")).toHaveCount(0);
  if (cfg.firstLessonTheme) await expect(host).toContainText(pattern(cfg.firstLessonTheme));

  expect(new Set(cfg.scanSequence).size).toBeGreaterThan(2);
  let symbols = 0;
  for (const name of cfg.scanSequence) {
    const highlighted = host.locator('[data-scan-highlighted="true"]');
    await expect(async () => {
      await expect(highlighted).toHaveAccessibleName(name, { timeout: 75 });
    }).toPass({ intervals: [30, 50], timeout: 90_000 });
    if (await highlighted.getAttribute("data-aac-symbol-id")) symbols++;
    await learner.keyboard.press("Space");
  }
  expect(symbols, "at least one answer was given with a board symbol").toBeGreaterThan(0);
  await expect(learner.getByRole("heading", { name: /lesson work recorded|lesson complete/i })).toBeVisible();
}
