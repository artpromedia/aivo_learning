/**
 * LJ WS7 acceptance: a scrap pad that counts (INK-01, INK-02, INK-07, INK-09, INK-11).
 *
 * A learner writes worked steps with a PEN pointer, turns the work in,
 * confirms their answer through the step's normal input (decision LJ-D6: the
 * confirmed answer is what is scored; handwriting is never sent to a hosted
 * model), sees judged feedback, and an adult then sees the work, the step and
 * the verdict.
 *
 * GATED. The pad UI and the turn-in route are being built in other lanes
 * (web host and pad: Codex; judging and adult review API: Devin; workMode
 * contract: Antigravity). Until they land this spec must not turn CI red, so:
 *   - it runs only under its own config (playwright.lj-scratchpad-turnin.config.ts),
 *     and the default config's `api` project ignores tests/lj/;
 *   - every test is skipped unless AIVO_LJ_ACCEPTANCE=1;
 *   - CI may typecheck it and `--list` it, never execute it, until the lead
 *     turns the gate on.
 *
 * Fixtures (synthetic staging personas, never real learners), as JSON in
 * AIVO_LJ_TURNIN_FIXTURES_JSON:
 *   {
 *     "learner": <Playwright storageState of a signed-in synthetic learner>,
 *     "parent":  <storageState of that learner's parent>,
 *     "teacher"?: <storageState of a teacher with access to the learner>,
 *     "learnerId": "...",
 *     "lessonPath": "/learner/...",       // opens a lesson at a show_work step
 *     "confirmedAnswer": "12",            // what the learner says they wrote
 *     "expectedVerdict"?: "correct"       // the server's verdict for it
 *   }
 *
 * UI contract this spec reads (data-testid on web; the same ids as testID on
 * mobile, see apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml):
 *   work-capture        root of a step's turn-in area; data-work-mode
 *                       ("show_work" | "answer_by_ink"), data-step-id
 *   turnin-canvas       the drawing surface; data-stroke-count (committed ink
 *                       strokes), data-last-pointer-type ("pen" | "touch" | "mouse")
 *   turnin-submit       "Turn in"
 *   turnin-answer       the learner-confirmed answer field (LJ-D6); a proposed
 *                       reading may pre-fill it, the learner can always edit it
 *   turnin-confirm      confirms the answer; disabled while turnin-answer is empty
 *   turnin-feedback     judged feedback; data-verdict ("correct" | "incorrect" |
 *                       "needs_review"), data-support ("supported" | "independent"),
 *                       data-scratch-pad-session-id
 *   work-review-item    one turned-in piece of work on the adult work pages;
 *                       data-scratch-pad-session-id
 *     work-review-preview  <img> of the strokes (served from learning-svc)
 *     work-review-step     the step prompt the work answered
 *     work-review-verdict  data-verdict, same value the learner saw
 *     work-review-support  "supported" | "independent"
 */
import { expect, test, type Browser, type BrowserContext, type CDPSession, type Locator, type Page } from "@playwright/test";

type StorageState = Awaited<ReturnType<BrowserContext["storageState"]>>;
interface TurnInFixtures {
  learner: StorageState;
  parent: StorageState;
  teacher?: StorageState;
  learnerId: string;
  lessonPath: string;
  confirmedAnswer: string;
  expectedVerdict?: "correct" | "incorrect" | "needs_review";
}

const ENABLED = process.env.AIVO_LJ_ACCEPTANCE === "1";
const VERDICTS = ["correct", "incorrect", "needs_review"] as const;

function fixtures(baseURL: string): TurnInFixtures {
  const host = new URL(baseURL).hostname;
  if (!["staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error("LJ turn-in acceptance writes learner work: staging host or loopback only.");
  }
  const raw = process.env.AIVO_LJ_TURNIN_FIXTURES_JSON;
  if (!raw) throw new Error("Missing AIVO_LJ_TURNIN_FIXTURES_JSON (synthetic staging personas).");
  const parsed = JSON.parse(raw) as TurnInFixtures;
  for (const key of ["learner", "parent", "learnerId", "lessonPath", "confirmedAnswer"] as const) {
    if (!parsed[key]) throw new Error(`AIVO_LJ_TURNIN_FIXTURES_JSON is missing "${key}"`);
  }
  return parsed;
}

async function asActor<T>(browser: Browser, baseURL: string, state: StorageState, run: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ baseURL, storageState: state, hasTouch: true });
  try {
    return await run(await context.newPage());
  } finally {
    await context.close();
  }
}

/**
 * Trusted PEN input. Playwright's page.mouse always reports pointerType
 * "mouse", and a synthetic dispatchEvent PointerEvent is untrusted (no
 * pointer capture, ignored by palm rejection). CDP Input.dispatchMouseEvent
 * with pointerType "pen" produces real pen pointer events in Chromium, with
 * pressure (force) and tilt.
 */
class Pen {
  constructor(private readonly cdp: CDPSession) {}

  private send(type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number, force: number) {
    return this.cdp.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "pen",
      force,
      tiltX: 12,
      tiltY: -8,
    });
  }

  async down(x: number, y: number) {
    await this.send("mousePressed", x, y, 0.45);
  }

  async move(x: number, y: number, force = 0.6) {
    await this.send("mouseMoved", x, y, force);
  }

  async up(x: number, y: number) {
    await this.send("mouseReleased", x, y, 0);
  }

  /** One stroke through points given as 0..1 of the box. */
  async stroke(box: { x: number; y: number; width: number; height: number }, points: Array<[number, number]>) {
    const at = ([u, v]: [number, number]) => [box.x + u * box.width, box.y + v * box.height] as const;
    const [x0, y0] = at(points[0]!);
    await this.down(x0, y0);
    for (const p of points.slice(1)) {
      const [x, y] = at(p);
      await this.move(x, y);
    }
    const [xn, yn] = at(points[points.length - 1]!);
    await this.up(xn, yn);
  }
}

/** A resting palm: a trusted touch while the pen is down. */
async function palmTouch(cdp: CDPSession, x: number, y: number) {
  const touchPoints = [{ x, y, radiusX: 24, radiusY: 24, force: 1, id: 7 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...touchPoints[0]!, x: x + 6, y: y + 4 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function strokeCount(canvas: Locator): Promise<number> {
  return Number((await canvas.getAttribute("data-stroke-count")) ?? "NaN");
}

test.describe("LJ WS7 scrap pad turn-in, pen on web @lj-acceptance", () => {
  test.skip(!ENABLED, "LJ acceptance is gated: set AIVO_LJ_ACCEPTANCE=1 once the pad UI and turn-in route have landed.");
  test.setTimeout(180_000);

  test("a learner writes with a pen, turns in, confirms the answer, sees feedback, and an adult sees work, step and verdict", async ({
    browser,
    baseURL,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "trusted pen input needs Chromium's CDP Input domain");
    const fx = fixtures(baseURL!);

    const turnedIn = await asActor(browser, baseURL!, fx.learner, async (page) => {
      await test.step("open a lesson at a step that takes written work", async () => {
        await page.goto(fx.lessonPath);
        const capture = page.getByTestId("work-capture");
        await expect(capture).toBeVisible();
        await expect(capture).toHaveAttribute("data-work-mode", /^(show_work|answer_by_ink)$/);
      });

      const canvas = page.getByTestId("turnin-canvas");
      await canvas.scrollIntoViewIfNeeded();
      const box = await canvas.boundingBox();
      expect(box, "turn-in canvas has a layout box").not.toBeNull();
      const cdp = await page.context().newCDPSession(page);
      const pen = new Pen(cdp);

      await test.step("write '12' with a pen pointer", async () => {
        const before = await strokeCount(canvas);
        // "1"
        await pen.stroke(box!, [[0.2, 0.2], [0.2, 0.5], [0.2, 0.8]]);
        // "2"
        await pen.stroke(box!, [[0.35, 0.3], [0.45, 0.2], [0.55, 0.3], [0.35, 0.8], [0.6, 0.8]]);
        await expect.poll(() => strokeCount(canvas)).toBe(before + 2);
        await expect(canvas).toHaveAttribute("data-last-pointer-type", "pen");
      });

      await test.step("a resting palm while the pen is down adds no stroke", async () => {
        const before = await strokeCount(canvas);
        const x = box!.x + box!.width * 0.75;
        const y = box!.y + box!.height * 0.5;
        await pen.down(x, y);
        await palmTouch(cdp, box!.x + box!.width * 0.9, box!.y + box!.height * 0.9);
        await pen.move(x + 20, y + 10);
        await pen.up(x + 20, y + 10);
        // Only the pen stroke lands; the touch is rejected as a palm.
        await expect.poll(() => strokeCount(canvas)).toBe(before + 1);
        await expect(canvas).toHaveAttribute("data-last-pointer-type", "pen");
      });

      await test.step("turn in, then confirm the answer through the normal input (LJ-D6)", async () => {
        await page.getByTestId("turnin-submit").click();
        const answer = page.getByTestId("turnin-answer");
        const confirm = page.getByTestId("turnin-confirm");
        await expect(answer).toBeVisible();
        await answer.fill("");
        // Nothing is scored from a guess: no confirmation without an answer.
        await expect(confirm).toBeDisabled();
        await answer.fill(fx.confirmedAnswer);
        await expect(confirm).toBeEnabled();
        await confirm.click();
      });

      return await test.step("see judged feedback, not a stroke count", async () => {
        const feedback = page.getByTestId("turnin-feedback");
        await expect(feedback).toBeVisible();
        const verdict = await feedback.getAttribute("data-verdict");
        expect(VERDICTS).toContain(verdict as (typeof VERDICTS)[number]);
        if (fx.expectedVerdict) expect(verdict).toBe(fx.expectedVerdict);
        await expect(feedback).toHaveAttribute("data-support", /^(supported|independent)$/);
        await expect(feedback).not.toHaveText(/^\s*$/);
        // INK-07: the old flow offered "Scratch pad with 3 strokes." as the reading.
        await expect(feedback).not.toContainText(/\bstrokes?\b/i);
        const sessionId = await feedback.getAttribute("data-scratch-pad-session-id");
        expect(sessionId, "feedback names the stored turn-in").toBeTruthy();
        return { sessionId: sessionId!, verdict: verdict!, support: (await feedback.getAttribute("data-support"))! };
      });
    });

    const adults: Array<[string, StorageState, string]> = [
      ["parent", fx.parent, `/parent/learners/${encodeURIComponent(fx.learnerId)}/work`],
    ];
    if (fx.teacher) adults.push(["teacher", fx.teacher, `/teacher/students/${encodeURIComponent(fx.learnerId)}/work`]);

    for (const [role, state, path] of adults) {
      await test.step(`the ${role} sees the work, the step and the verdict`, async () => {
        await asActor(browser, baseURL!, state, async (page) => {
          await page.goto(path);
          const item = page.locator(`[data-testid="work-review-item"][data-scratch-pad-session-id="${turnedIn.sessionId}"]`);
          await expect(item).toBeVisible();
          const preview = item.getByTestId("work-review-preview");
          await expect(preview).toBeVisible();
          // INK-09: the preview used to come from the wrong store and render broken.
          await expect
            .poll(() => preview.evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))
            .toBe(true);
          await expect(item.getByTestId("work-review-step")).not.toHaveText(/^\s*$/);
          await expect(item.getByTestId("work-review-verdict")).toHaveAttribute("data-verdict", turnedIn.verdict);
          await expect(item.getByTestId("work-review-support")).toHaveText(new RegExp(turnedIn.support, "i"));
        });
      });
    }
  });
});
