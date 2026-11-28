/**
 * LJ wave WS4: teach, then guide, then let them practise
 * (docs/redteam-learner-journeys-2026-11-28, README 4.4 and 6.6; evidence C,
 * journey 2).
 *
 * For every lesson host a learner can reach (lesson shell, kindergarten
 * stage, Learning Studio, homework), walk a served lesson in order and record
 * the stage of each step as the host renders it:
 *   - a teach step comes before the first guided step, and a guided step
 *     before the first independent scored step (C-B1, C-B3, C-B4);
 *   - the guided step looks different from independent practice: it renders
 *     the tutor's turn of a worked example, which independent steps never do (C-B2).
 * The kindergarten retry after a reteach (also C-B4) is proven by the tutor-svc
 * route tests (services/tutor-svc/tests/k-lessons-route.test.ts, "C-B4: ...").
 *
 * GATED: this fails on today's hosts by design (Antigravity WS4 items 1-3,
 * Devin WS4 item 3, Codex WS4 items 1 and 3). It runs only with
 * AIVO_LJ_ACCEPTANCE=1, through playwright.lj-staging.config.ts, which no CI
 * job runs.
 *
 * UI contract it expects (request to Codex, README WS4):
 *   - every host marks its active step with `data-step-stage` and
 *     `data-step-kind` (the Learning Studio host already does); the
 *     kindergarten stage keeps `data-k-phase` on `k-lesson-step`;
 *   - a guided step renders `data-testid="guided-tutor-turn"` (the worked
 *     example's tutor move), and independent steps do not.
 *
 * Fixture section `ws4LessonHosts` in AIVO_LJ_FIXTURES_JSON: one entry per
 * host, naming the signed-in actor, how to open a published lesson, and the
 * learner's input for each step up to the first independent one. Inputs are
 * the visible controls a learner uses; no answer key is read.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ljGate, ljSection, visitAsLj } from "./lj-harness";

type HostKind = "lesson_shell" | "kindergarten" | "studio" | "homework";
type Beat = "teach" | "guided" | "independent" | "other";
interface Control { label: string; kind: "button" | "check" | "text" | "number" | "select"; value?: string }
interface LessonHostFixture {
  host: HostKind;
  /** Key of a signed-in learner in `actors`. */
  actor: string;
  /** A Today card by its visible lesson name, or a direct path. */
  open: { today: string } | { path: string };
  /** The learner's input per step, in served order (empty for a teach card). */
  steps: Array<{ controls: Control[] }>;
}

/** Where each host renders its active step, and how a learner moves on from it. */
const HOSTS: Record<HostKind, { step: string; advance: string[] }> = {
  lesson_shell: { step: "[data-testid='lesson-shell-root'] [data-step-stage]", advance: ["lesson-next"] },
  homework: { step: "[data-testid='lesson-shell-root'] [data-step-stage]", advance: ["homework-submit-work", "lesson-next"] },
  studio: { step: "[data-testid='studio-envelope-host'] [data-step-stage]", advance: ["studio-next-step-button"] },
  kindergarten: { step: "[data-testid='k-lesson-step']", advance: ["k-submit", "k-continue"] },
};

/**
 * One vocabulary across hosts. The kindergarten stage names content-pack
 * phases. The other hosts name a lesson-shell stage and a step kind: a step
 * is "teach" by its kind, never by sitting in the learn stage, so a quiz
 * question placed in the learn stage (C-B3) counts as scored practice.
 */
function beatOf(host: HostKind, stage: string, kind: string): Beat {
  const st = stage.toLowerCase();
  const k = kind.toLowerCase();
  if (host === "kindergarten") {
    if (st === "instruction") return "teach";
    if (st === "guided_practice") return "guided";
    if (/^(independent_practice|formative_check|transfer|summative)$/.test(st)) return "independent";
    return "other";
  }
  if (/^(ready|reflect)$/.test(st) || /^(welcome|intake|reflect|reflection)$/.test(k)) return "other";
  if (/teach|model|explain|worked_example|explainer|video|story/.test(k)) return "teach";
  if (st === "guided" || k === "guided") return "guided";
  return "independent";
}

async function stageOf(page: Page, host: HostKind): Promise<{ beat: Beat; stage: string; kind: string; el: Locator }> {
  const el = page.locator(HOSTS[host].step).first();
  await expect(el, `${host}: the active step is marked`).toBeVisible({ timeout: 60_000 });
  const stage = (host === "kindergarten" ? await el.getAttribute("data-k-phase") : await el.getAttribute("data-step-stage")) ?? "";
  const kind = (await el.getAttribute("data-step-kind")) ?? "";
  return { beat: beatOf(host, stage, kind), stage, kind, el };
}

async function enterControls(page: Page, controls: Control[]): Promise<void> {
  for (const { label, kind, value } of controls) {
    if (kind === "button") await page.getByRole("button", { name: label, exact: true }).click();
    else if (kind === "check") await page.getByLabel(label, { exact: true }).check();
    else if (kind === "select") await page.getByLabel(label, { exact: true }).selectOption({ label: value! });
    else await page.getByLabel(label, { exact: true }).fill(value!);
  }
}

async function advance(page: Page, host: HostKind): Promise<void> {
  for (const id of HOSTS[host].advance) {
    const control = page.getByTestId(id);
    if ((await control.isVisible().catch(() => false)) && (await control.isEnabled().catch(() => false))) {
      await control.click();
      // The kindergarten stage shows feedback, then its own continue.
      if (host !== "kindergarten") return;
    }
  }
}

async function openLesson(page: Page, open: LessonHostFixture["open"]): Promise<void> {
  if ("path" in open) {
    await page.goto(open.path);
    return;
  }
  await page.goto("/learner");
  const card = page.getByTestId(/^plan-card-/).filter({ hasText: open.today }).getByRole("link");
  const stage = page.getByTestId(/^today-start-/).filter({ hasText: open.today });
  const entry = card.or(stage).first();
  await expect(entry, `Today offers "${open.today}"`).toBeVisible();
  await entry.click();
}

test.describe("LJ WS4 every lesson host teaches, then guides, then lets them practise @lj-acceptance", () => {
  ljGate();
  test.setTimeout(240_000);

  for (const host of ["lesson_shell", "kindergarten", "studio", "homework"] as const) {
    test(`C-B1/C-B2/C-B4: the ${host} host shows teach, then guided, then independent`, async ({ browser, baseURL }) => {
      const fixture = ljSection<LessonHostFixture[]>(baseURL!, "ws4LessonHosts").find((f) => f.host === host);
      expect(fixture, `ws4LessonHosts has an entry for ${host}`).toBeDefined();
      await visitAsLj(browser, baseURL!, fixture!.actor, async (page) => {
        await openLesson(page, fixture!.open);
        const seen: Beat[] = [];
        for (let i = 0; i < fixture!.steps.length + 1; i++) {
          const { beat, stage, kind, el } = await stageOf(page, host);
          seen.push(beat);
          const guidedTurn = el.getByTestId("guided-tutor-turn");
          if (beat === "guided") await expect(guidedTurn, `C-B2: the ${host} guided step (${stage}/${kind}) shows the tutor's turn`).toBeVisible();
          if (beat === "independent") {
            await expect(guidedTurn, `C-B2: independent practice (${stage}/${kind}) is not dressed as guided`).toHaveCount(0);
            break;
          }
          const input = fixture!.steps[i];
          expect(input, `ws4LessonHosts.${host}.steps[${i}] supplies the learner's input for ${stage}/${kind}`).toBeDefined();
          const before = await el.innerText();
          await enterControls(page, input!.controls);
          await advance(page, host);
          await expect.poll(async () => (await page.locator(HOSTS[host].step).first().innerText().catch(() => "")) !== before,
            { message: `${host}: the lesson moved on from step ${i + 1}`, timeout: 30_000 }).toBe(true);
        }
        const firstTeach = seen.indexOf("teach");
        const firstGuided = seen.indexOf("guided");
        const firstIndependent = seen.indexOf("independent");
        expect(firstIndependent, `${host}: an independent scored step was reached (${seen.join(" > ")})`).toBeGreaterThan(-1);
        expect(firstTeach, `C-B1: ${host} teaches before anything else is scored (${seen.join(" > ")})`).toBeGreaterThan(-1);
        expect(firstGuided, `${host}: a guided step is served (${seen.join(" > ")})`).toBeGreaterThan(firstTeach);
        expect(firstIndependent, `${host}: guided comes before independent (${seen.join(" > ")})`).toBeGreaterThan(firstGuided);
      });
    });
  }
});
