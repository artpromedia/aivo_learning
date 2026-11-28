/**
 * LJ WS6 / STU-01: under PRODUCTION flag values, every tile Today offers opens
 * a lesson or an honest "not ready yet" state, never a Retry that cannot work.
 *
 * Asserted contract (learning-svc + packages/lesson-studio, Devin's WS6 lane):
 *   - Today links /learner/studio/<id> only when prepare serves it: under
 *     authored_only, today-source returns only assignments that already hold
 *     an authorized generation, and Today keeps the lesson-shell target for
 *     the rest. A Studio route that does not serve fails the tile.
 *   - a `lesson_generation_unavailable` refusal with reason
 *     `authored_only_no_studio_equivalent` carries `retryable: false` (read
 *     from the prepare response), and the screen shows no Retry action
 *     (`readLessonError` -> `show_unavailable_keep_saved_work`).
 *
 * GATED. Collected always (`--list`, typecheck); executed only when
 * AIVO_LJ_ACCEPTANCE=1, because the fix it checks is another lane's work
 * (Devin: today-source and the reserve fill respect the serving state, the
 * authored_only refusal is not retryable; Codex: Today never links an
 * unservable Studio target, honest not-ready copy). Until both land it is
 * EXPECTED to fail on the Studio refusal, so it must not run in CI by default.
 *
 * Preconditions of a run (none is checked by faking it here):
 *   - E2E_BASE_URL is the synthetic staging origin or loopback;
 *   - the target runs PRODUCTION flag values (lesson script mode
 *     authored_only, generated lessons off) and says so with
 *     AIVO_LJ_FLAG_PROFILE=production;
 *   - the nightly lesson reserve fill has run for these learners, so any
 *     reserve-planner Studio assignment the bug creates exists;
 *   - E2E_PERSONA_FIXTURES_JSON holds the learner sign-in states
 *     (persona/fixtures.ts); AIVO_LJ_TODAY_ACTORS picks which learner actors
 *     (default p1Learner,p4).
 *
 * Run: AIVO_LJ_ACCEPTANCE=1 AIVO_LJ_FLAG_PROFILE=production \
 *   npx playwright test --config playwright.learner-journeys.config.ts --grep @lj-today
 */
import { expect, test, type Response } from "@playwright/test";
import { visitAs } from "../../persona/fixtures";
import { classifyLanding, landingProblem, refusalProblem, studioTargetProblem, type Landing } from "../../learner-journeys/servable";
import { openTile, todayTiles, type TodayTile } from "../../learner-journeys/today";

type Actor = Parameters<typeof visitAs>[2];
const LEARNER_ACTORS = ["p1Learner", "p4"] as const satisfies readonly Actor[];
const ENABLED = process.env.AIVO_LJ_ACCEPTANCE === "1";
const actors = (process.env.AIVO_LJ_TODAY_ACTORS ?? LEARNER_ACTORS.join(","))
  .split(",")
  .map((name) => name.trim())
  .filter((name): name is (typeof LEARNER_ACTORS)[number] => (LEARNER_ACTORS as readonly string[]).includes(name));

test.describe("STU-01 every Today tile is servable or honestly not ready @lj-today", () => {
  test.skip(!ENABLED, "LJ acceptance is gated: set AIVO_LJ_ACCEPTANCE=1 against staging with production flags");

  test.beforeAll(() => {
    expect(process.env.AIVO_LJ_FLAG_PROFILE, "declare the target's flag profile").toBe("production");
    expect(actors.length, `AIVO_LJ_TODAY_ACTORS must name one of ${LEARNER_ACTORS.join(", ")}`).toBeGreaterThan(0);
  });

  for (const actor of actors) {
    test(`${actor}: every Today tile opens a lesson or a not-ready state`, async ({ browser, baseURL }, info) => {
      test.setTimeout(15 * 60_000);
      const results: { tile: TodayTile; outcome: Landing | "disabled"; url: string; refusals: string[] }[] = [];
      await visitAs(browser, baseURL!, actor, async (page) => {
        const tiles = await todayTiles(page);
        expect(tiles.length, "Today offered no tile to open").toBeGreaterThan(0);
        for (const tile of tiles) {
          // A disabled start button is Today saying "not now" itself.
          if (tile.kind === "stage" && !tile.enabled) {
            results.push({ tile, outcome: "disabled", url: new URL(page.url()).pathname, refusals: [] });
            continue;
          }
          const refusals: string[] = [];
          const onResponse = async (response: Response) => {
            if (response.request().method() !== "POST" || !new URL(response.url()).pathname.endsWith("/lesson-studio/prepare")) return;
            const problem = refusalProblem(response.status(), await response.json().catch(() => null));
            if (problem) refusals.push(problem);
          };
          page.on("response", onResponse);
          try {
            await openTile(page, tile);
            const outcome = await classifyLanding(page);
            results.push({ tile, outcome, url: new URL(page.url()).pathname, refusals });
          } finally {
            page.off("response", onResponse);
          }
        }
      });
      await info.attach(`${actor}-today-tiles`, {
        body: JSON.stringify(results, null, 2),
        contentType: "application/json",
      });
      const broken = results.flatMap((r) => {
        if (r.outcome === "disabled") return [];
        const problems = [landingProblem(r.outcome, false), studioTargetProblem(r.url, r.outcome), ...r.refusals];
        return problems.filter((p): p is string => p !== null).map((p) => `${r.tile.testId} -> ${r.url}: ${p}`);
      });
      expect(broken, "Today tiles that dead-end").toEqual([]);
    });
  }
});
