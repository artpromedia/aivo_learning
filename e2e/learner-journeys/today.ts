/**
 * LJ WS6 Today helpers: sign a synthetic learner in and list the tiles Today
 * offers. Selectors are the ones the LS5 matrix and persona journeys already
 * use (studio-matrix/walk.ts openFromToday, persona/fixtures.ts openToday).
 */
import { expect, type Page } from "@playwright/test";

/** The learner PIN sign-in of studio-matrix/walk.ts openFromToday. */
export async function signInLearner(page: Page, learnerId: string, pin: string) {
  await page.goto("/signin/learner");
  await page.getByTestId("existing-learner-pin-toggle").click();
  const id = page.locator("#existing-learner-id");
  await id.fill(learnerId);
  const form = page.locator("form").filter({ has: id });
  for (const digit of pin) await form.getByRole("button", { name: digit, exact: true }).click();
  await form.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/learner(?:\/|\?|$)/);
}

export type TodayTile =
  | { kind: "stage"; testId: string; enabled: boolean }
  | { kind: "card"; testId: string; index: number };

/** Every tile Today renders: stage start buttons and plan-card links. */
export async function todayTiles(page: Page): Promise<TodayTile[]> {
  await page.goto("/learner");
  const stages = page.locator('[data-testid^="today-start-"]');
  const cards = page.locator('[data-testid^="plan-card-"]');
  await expect(stages.or(cards).first(), "Today shows at least one tile").toBeVisible({ timeout: 30_000 });
  const tiles: TodayTile[] = [];
  for (const button of await stages.all()) {
    const testId = await button.getAttribute("data-testid");
    if (testId) tiles.push({ kind: "stage", testId, enabled: await button.isEnabled() });
  }
  const seen = new Map<string, number>();
  for (const card of await cards.all()) {
    const testId = await card.getAttribute("data-testid");
    if (!testId || !(await card.getByRole("link").count())) continue;
    const index = seen.get(testId) ?? 0;
    seen.set(testId, index + 1);
    tiles.push({ kind: "card", testId, index });
  }
  return tiles;
}

/** Open one tile from a fresh Today page. */
export async function openTile(page: Page, tile: TodayTile) {
  await page.goto("/learner");
  const entry =
    tile.kind === "stage"
      ? page.getByTestId(tile.testId)
      : page.getByTestId(tile.testId).nth(tile.index).getByRole("link").first();
  await expect(entry).toBeVisible({ timeout: 30_000 });
  await entry.click();
}
