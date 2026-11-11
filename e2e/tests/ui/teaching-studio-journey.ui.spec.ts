import { test, expect, type Browser, type Page } from "@playwright/test";
import { mintCookie } from "../../utils/session";

/**
 * Teaching studio journey: a learner works through the studio a lesson
 * mounts on its learn step, in a real browser, and the step comes back to
 * the lesson shell afterwards.
 *
 * Why this exists: exact-release run 42955897983 failed every mobile lesson
 * walk because a studio had replaced the step's answer controls and nothing
 * drove it. The studio contract was proven by component tests only. This
 * journey proves the same contract end to end on the web:
 *
 *   • the learn step mounts `teaching-studio` and reports its stage in
 *     `data-stage`;
 *   • while the studio is unfinished the shell offers no `lesson-next`;
 *   • the studio's own controls reach `data-stage="done"`;
 *   • `teaching-done` hands the step back, `lesson-next` appears, and the
 *     lesson moves on without the studio.
 *
 * Every selector is an id or a data-* attribute. Shell choices carry no id,
 * so they are addressed by position inside the step's choice group.
 */

const LEARNER_ID = "liam"; // Free plan: entitled to Nova (core tutor).
const TUTOR = "nova";

let appUp = false;

test.beforeAll(async ({ request }) => {
  // One cold dev compile of /learner/stage/[tutorId] can exceed the default
  // hook budget; see lesson-shell-state-contract.ui.spec.ts.
  test.setTimeout(300_000);
  const healthDeadline = Date.now() + 120_000;
  for (;;) {
    try {
      appUp = (await request.get("/api/health", { timeout: 15_000 })).ok();
    } catch {
      appUp = false;
    }
    if (appUp || Date.now() >= healthDeadline) break;
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }

  if (appUp && !process.env.E2E_BASE_URL) {
    // Compile the routes the walk uses before the journey's own budget starts.
    // GET on a POST-only route answers 405 without touching a session.
    const routes: [string, number][] = [
      [`/learner/stage/${TUTOR}`, 200],
      ["/api/lesson-shell/tutors", 200],
      ["/api/lesson-shell/prepare", 405],
    ];
    await Promise.all(routes.map(async ([route, status]) => {
      const response = await request.get(route, {
        headers: { cookie: mintCookie("learner", LEARNER_ID) },
        timeout: 180_000,
      });
      expect(response.status(), `local module preflight: ${route}`).toBe(status);
    }));
  }
});

test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const [name, value] = mintCookie("learner", LEARNER_ID).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

const studio = (page: Page) => page.getByTestId("teaching-studio");

/** Click a control by id when it is visible and enabled. */
async function tapIfReady(page: Page, id: string): Promise<boolean> {
  const control = page.getByTestId(id).first();
  if (!(await control.isVisible().catch(() => false))) return false;
  if (!(await control.isEnabled().catch(() => false))) return false;
  await control.click({ timeout: 5_000 }).catch(() => {});
  return true;
}

/**
 * One action on the lesson shell's own controls: Next when it is offered,
 * otherwise the next untried choice of the step's choice group. A wrong
 * choice only raises feedback; the walk keeps going either way.
 */
async function stepShell(page: Page, tries: Map<string, number>) {
  if (await tapIfReady(page, "lesson-next")) return;
  const choices = page.locator('[data-testid^="lesson-root-"] [role="group"] button:not([disabled])');
  const count = await choices.count();
  if (count === 0) return;
  const key = (await page.getByTestId("lesson-step-counter").textContent().catch(() => "")) ?? "";
  const n = tries.get(key) ?? 0;
  tries.set(key, n + 1);
  await choices.nth(n % count).click({ timeout: 5_000 }).catch(() => {});
}

/**
 * One action on the studio, by contract id, in the order a learner meets
 * the stages. Mirrors apps/mobile/.maestro/helpers/drive-teaching-studio.yaml.
 */
async function stepStudio(page: Page, tries: Map<string, number>) {
  for (const id of ["teaching-next", "teaching-your-turn", "teaching-guided-next", "teaching-done", "teaching-reteach", "teaching-claim-yes", "teaching-check"]) {
    if (await tapIfReady(page, id)) return;
  }
  // Fraction task: any one part is a unit fraction of the whole.
  if (await tapIfReady(page, "teaching-choice-part-0")) return;
  // Scene task: choices in order until the right one enables teaching-guided-next.
  const choices = page.locator('[data-testid^="teaching-choice-"]:not([disabled])');
  const count = await choices.count();
  if (count === 0) return;
  const key = `studio|${(await studio(page).getAttribute("data-task").catch(() => "")) ?? ""}`;
  const n = tries.get(key) ?? 0;
  tries.set(key, n + 1);
  await choices.nth(n % count).click({ timeout: 5_000 }).catch(() => {});
}

test("a learner works through the studio and the step returns to the lesson shell", async ({ browser, baseURL, request }) => {
  test.setTimeout(420_000);

  const [name, value] = mintCookie("learner", LEARNER_ID).split("=");
  const prepared = await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
    data: { learnerId: LEARNER_ID, tutorSlug: TUTOR, mode: "lesson", startFresh: true },
    timeout: 180_000,
  });
  expect(prepared.ok(), "prepare a fresh Nova lesson").toBe(true);

  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto(`/learner/stage/${TUTOR}`);

  const root = page.getByTestId("lesson-shell-root");
  await root.waitFor({ timeout: 120_000 });
  await page.getByTestId("lesson-root-welcome").waitFor({ timeout: 120_000 });
  if (await page.getByTestId("lesson-resume-offer").isVisible().catch(() => false)) {
    await page.getByTestId("lesson-resume-start-fresh").click();
    await page.getByTestId("lesson-root-welcome").waitFor({ timeout: 60_000 });
  }

  // The first click can land while the dev server is still compiling the
  // route behind it, so the start is retried until the counter exists.
  await expect(async () => {
    await tapIfReady(page, "lesson-start");
    await expect(page.getByTestId("lesson-step-counter")).toHaveCount(1, { timeout: 5_000 });
  }).toPass({ timeout: 120_000 });

  // ── shell steps up to the learn step ──────────────────────────────────────
  const tries = new Map<string, number>();
  await expect(async () => {
    if (!(await studio(page).isVisible().catch(() => false))) await stepShell(page, tries);
    await expect(studio(page)).toBeVisible({ timeout: 2_000 });
  }, "the learn step mounts a teaching studio").toPass({ timeout: 150_000 });

  const counterInStudio = await page.getByTestId("lesson-step-counter").textContent();

  // ── the studio, stage by stage ────────────────────────────────────────────
  const stages = new Set<string>();
  await expect(async () => {
    const stage = await studio(page).getAttribute("data-stage", { timeout: 2_000 });
    if (stage) stages.add(stage);
    if (stage !== "done") {
      // The studio owns the step: the shell must not offer a way past it.
      await expect(page.getByTestId("lesson-next"), `no lesson-next during stage ${stage}`).toHaveCount(0);
      await stepStudio(page, tries);
    }
    expect(stage).toBe("done");
  }, "the studio's own controls reach its done stage").toPass({ timeout: 150_000, intervals: [300] });

  expect([...stages], "the tutor modelled before the learner tried").toEqual(expect.arrayContaining(["model", "guided", "done"]));
  expect(await page.getByTestId("lesson-step-counter").textContent(), "the studio stayed on one lesson step").toBe(counterInStudio);

  // ── done: the step comes back to the shell ────────────────────────────────
  await expect(async () => {
    await tapIfReady(page, "teaching-done");
    await expect(page.getByTestId("lesson-next")).toBeVisible({ timeout: 5_000 });
  }, "teaching-done hands the step back to the lesson shell").toPass({ timeout: 90_000 });

  await expect(async () => {
    await tapIfReady(page, "lesson-next");
    await expect(studio(page)).toHaveCount(0, { timeout: 5_000 });
  }, "the lesson moves on without the studio").toPass({ timeout: 90_000 });
  expect(await page.getByTestId("lesson-step-counter").textContent(), "the lesson advanced a step").not.toBe(counterInStudio);

  await context.close();
});
