import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import * as fs from "node:fs";
import * as path from "node:path";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Learner redesign (handoff D9) accessibility checks for the wave-3
 * surfaces: mission home, My Learning Setup, the Calm Space regulation hub,
 * the merged work feed, recognition, restyled discovery, and the universal
 * support tray.
 *
 *   1. /learner          axe scan; the mission card is ONE labelled region;
 *                        no "%" anywhere in body text; keyboard reaches the
 *                        primary mission CTA with a visible focus ring.
 *   2. /learner/setup    axe scan; four named landmark regions; every
 *                        preference toggle is a real switch with an
 *                        accessible name; keyboard reaches the first toggle.
 *   3. /learner/calm     axe scan; at least nine named tool buttons; the
 *                        return CTA is enabled; with reduced motion the
 *                        breathing circle renders NO CSS animation.
 *   4. /learner/work     axe scan; the tabs are a real tablist;
 *                        /learner/classwork redirects here.
 *   5. /learner/rewards  axe scan; no streak vocabulary in the rendered body.
 *   6. /learner/stages   axe scan post-redesign; the interest overflow
 *                        control, when present, carries its named label.
 *   7. Support tray      the FAB keeps its aria-expanded contract, the open
 *                        tray shows every floor item by its real EN label,
 *                        and Escape returns focus to the FAB.
 *
 * Copy assertions read the REAL catalog (apps/web/messages/en.json), so the
 * spec cannot drift from what the app actually says. Automated checks
 * complement, never replace, manual AT evidence
 * (packages/accessibility-evidence).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const EN: any = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../apps/web/messages/en.json"), "utf8"),
);

/**
 * The nine floor items of the support tray (board 2a order), each matched on
 * the exact EN copy the tray renders. ask_tutor interpolates the tutor name;
 * this suite opens Nova.
 */
const TRAY_FLOOR: { id: string; label: string }[] = [
  { id: "read_aloud", label: EN.learner.lesson.support.readAloud },
  { id: "show_differently", label: EN.learner.lesson.support.showDifferently },
  { id: "hint", label: EN.learner.lesson.support.hint },
  { id: "scratchpad", label: EN.learner.lesson.support.scratchpad },
  { id: "ask_tutor", label: String(EN.learner.lesson.support.askTutor).replace("{tutor}", "Nova") },
  { id: "break", label: EN.learner.lesson.support.takeBreak },
  { id: "repeat", label: EN.learner.lesson.support.repeat },
  { id: "aac_input", label: EN.learner.lesson.support.aacInput },
  { id: "save_exit", label: EN.learner.lesson.support.saveExit },
];

let appUp = false;

test.beforeAll(async ({ request, baseURL }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (!appUp) return;
  // Idempotent seeding, exactly as the w2 spec does it: prepare resumes an
  // existing in_progress Nova session for liam or creates one. This is what
  // makes the mission card's "continue" rung and the tray session real.
  const [name, value] = mintCookie("learner", "liam").split("=");
  await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
    data: { learnerId: "liam", tutorSlug: "nova", mode: "lesson" },
  });
});

test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(browser: Browser, baseURL: string, learnerId?: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const role: Role = "learner";
  const [name, value] = mintCookie(role, learnerId).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  // This spec audits the MISSION HOME (LearnerHomeV2). Since the Day-One
  // Today gate, /learner renders the Today plan surface whenever the plan
  // service serves a real plan and falls back to the mission home otherwise
  // (TodayGate). Pin the fallback deterministically so these a11y contracts
  // keep auditing the surface they were written for; the Today surface has
  // its own spec (learner-today-review.ui.spec.ts).
  await context.route("**/api/learn/plan/today", (r) =>
    r.fulfill({ status: 404, json: { status: "error", error: { code: "NOT_FOUND", message: "" } } }),
  );
  return context;
}

/**
 * WCAG 2.x A/AA scan, serious+critical must be empty. Offending nodes are
 * printed IMMEDIATELY (the line reporter only prints assertion detail in the
 * end-of-run block, and runner-infrastructure deaths have swallowed that
 * block before; the inline log is the record that survives a killed run).
 */
async function expectNoSeriousAxe(page: Page, tag: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  for (const v of serious) {
    for (const n of v.nodes) {
      console.log(`[axe:${tag}] ${v.id} :: ${n.target.join(" ")} :: ${n.html.slice(0, 200)}`);
    }
  }
  expect(
    serious.map(
      (v) =>
        `${v.id}: ${v.nodes.length} node(s), ${v.help}, ` +
        v.nodes.map((n) => n.target.join(" ")).join(" | "),
    ),
  ).toEqual([]);
}

/** Computed focus ring of the active element: outline drawn at >= 2px. */
async function activeFocusRing(page: Page) {
  return page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement as HTMLElement);
    return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  });
}

/* ------------------------------------------------------------------------ */
/* 1. /learner (mission home)                                               */
/* ------------------------------------------------------------------------ */

test.describe("/learner mission home", () => {
  test("has no serious/critical axe violations", async ({ browser, baseURL }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner");
    await page.getByTestId("mission-card").waitFor({ timeout: 45_000 });
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator("h1")).toHaveCount(1);
    await expectNoSeriousAxe(page, "home");
    await context.close();
  });

  test("the mission card is one labelled region and no percent sign renders", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner");
    await page.getByTestId("mission-card").waitFor({ timeout: 45_000 });

    // Exactly one mission card, exposed as a landmark region named by its
    // own heading (a <section> with aria-labelledby resolving to real text).
    await expect(page.getByTestId("mission-card")).toHaveCount(1);
    const region = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="mission-card"]');
      if (!el) return null;
      const labelId = el.getAttribute("aria-labelledby");
      const label = labelId ? document.getElementById(labelId)?.textContent?.trim() ?? "" : "";
      return { tag: el.tagName, label };
    });
    expect(region?.tag).toBe("SECTION");
    expect(region?.label ?? "").not.toBe("");

    // Progress is words ("Step N of M"), never a percentage, anywhere on the
    // home surface. A "%" in body text is fabricated precision (board 1a).
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toContain("%");
    await context.close();
  });

  test("keyboard reaches the primary mission CTA with a visible focus ring", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner");
    await page.getByTestId("mission-card").waitFor({ timeout: 45_000 });

    let onCta = false;
    for (let i = 0; i < 60 && !onCta; i++) {
      await page.keyboard.press("Tab");
      onCta = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return Boolean(el && el.getAttribute("data-testid") === "mission-cta");
      });
    }
    expect(onCta, "the mission CTA is keyboard reachable").toBe(true);
    const ring = await activeFocusRing(page);
    expect(ring.style).not.toBe("none");
    expect(ring.width).toBeGreaterThanOrEqual(2);
    await context.close();
  });
});

/* ------------------------------------------------------------------------ */
/* 2. /learner/setup (My Learning Setup)                                    */
/* ------------------------------------------------------------------------ */

const SETUP_SECTIONS = ["setup-floor", "setup-prefs", "setup-session", "setup-adult"] as const;

/** The prefs section settles into its toggle rows or its read-failed state. */
function setupSettled(page: Page) {
  return page
    .locator('[data-testid="setup-prefs"] [role="switch"]')
    .first()
    .or(page.getByTestId("setup-prefs").getByRole("button", { name: EN.learner.setup.retry }));
}

test.describe("/learner/setup", () => {
  test("has no serious/critical axe violations", async ({ browser, baseURL }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    // The page relaxes its 72px pre-resolution density floor once the learner
    // profile read lands, and the layout (nav cell height, chip height)
    // settles with it. Register the waiter BEFORE goto so a fast response is
    // not missed, and scan the settled page, not a transient loading frame.
    const learnerRead = page
      .waitForResponse(
        (r) => /\/api\/(parent\/learners\/|bff\/family\/api\/family\/learners\/)/.test(r.url()) && r.ok(),
        { timeout: 45_000 },
      )
      .catch(() => null);
    await page.goto("/learner/setup");
    await setupSettled(page).waitFor({ timeout: 45_000 });
    await learnerRead;
    // One short beat for the app to apply the resolved density to the DOM:
    // the response reaching the wire is not the same as React having painted.
    await page.waitForTimeout(500);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator("h1")).toHaveCount(1);
    await expectNoSeriousAxe(page, "setup");
    await context.close();
  });

  test("board 3a renders four named landmark regions", async ({ browser, baseURL }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/setup");
    await setupSettled(page).waitFor({ timeout: 45_000 });
    for (const id of SETUP_SECTIONS) {
      const section = page.getByTestId(id);
      await expect(section, `${id} renders`).toBeVisible();
      const shape = await section.evaluate((el) => {
        const labelId = el.getAttribute("aria-labelledby");
        const label = labelId ? document.getElementById(labelId)?.textContent?.trim() ?? "" : "";
        return { tag: el.tagName, label };
      });
      expect(shape.tag, `${id} is a <section> landmark`).toBe("SECTION");
      expect(shape.label, `${id} has an accessible name`).not.toBe("");
    }
    await context.close();
  });

  test("every preference toggle is a real switch with an accessible name", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/setup");
    await setupSettled(page).waitFor({ timeout: 45_000 });

    // The preference rows must actually be here. If the surface settled into
    // its read-failed retry card instead, that is a real defect of this
    // topology (the canonical learner setup surface has no working
    // preferences backend), not something for the spec to tolerate.
    const readFailed = await page
      .getByTestId("setup-prefs")
      .getByText(EN.learner.setup.readFailed)
      .count();
    expect(
      readFailed,
      "the preferences read failed: /learner/setup rendered its retry state instead of the toggles",
    ).toBe(0);

    const switches = page.locator('[data-testid="setup-prefs"] [role="switch"]');
    const count = await switches.count();
    // The D4 catalog renders every boolean field of AccessibilityProfile.
    expect(count, "the full preference catalog renders as switches").toBeGreaterThanOrEqual(17);
    for (let i = 0; i < count; i++) {
      const sw = switches.nth(i);
      await expect(sw, `switch ${i} announces its state`).toHaveAttribute(
        "aria-checked",
        /true|false/,
      );
      const name = await sw.evaluate((el) => {
        const labelId = el.getAttribute("aria-labelledby");
        const labelled = labelId ? document.getElementById(labelId)?.textContent?.trim() : "";
        return (el.getAttribute("aria-label") ?? labelled ?? el.textContent ?? "").trim();
      });
      expect(name, `switch ${i} has an accessible name`).not.toBe("");
    }

    // Keyboard reaches the first toggle (bounded walk through the chrome).
    let onSwitch = false;
    for (let i = 0; i < 80 && !onSwitch; i++) {
      await page.keyboard.press("Tab");
      onSwitch = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return Boolean(el && el.getAttribute("role") === "switch");
      });
    }
    expect(onSwitch, "a preference switch is keyboard reachable").toBe(true);
    await context.close();
  });
});

/* ------------------------------------------------------------------------ */
/* 3. /learner/calm (regulation hub)                                        */
/* ------------------------------------------------------------------------ */

test.describe("/learner/calm regulation hub", () => {
  test("has no serious/critical axe violations", async ({ browser, baseURL }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/calm");
    await page.locator("[data-tool]").first().waitFor({ timeout: 45_000 });
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator("h1")).toHaveCount(1);
    await expectNoSeriousAxe(page, "calm");
    await context.close();
  });

  test("offers at least nine named tools and a return CTA that is never disabled", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/calm");
    await page.locator("[data-tool]").first().waitFor({ timeout: 45_000 });

    const tools = page.locator("button[data-tool]");
    const count = await tools.count();
    expect(count, "the full tool grid renders").toBeGreaterThanOrEqual(9);
    for (let i = 0; i < count; i++) {
      const name = (await tools.nth(i).textContent())?.trim() ?? "";
      expect(name, `tool ${i} carries a word label, never an icon alone`).not.toBe("");
    }

    const cta = page.getByTestId("calm-return-cta");
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", /.+/);
    await expect(cta).not.toHaveAttribute("aria-disabled", /.+/);
    await context.close();
  });

  test("with reduced motion the breathing circle renders no CSS animation", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/calm");
    await page.locator('[data-tool="breathe"]').waitFor({ timeout: 45_000 });
    await page.locator('[data-tool="breathe"]').click();

    const circle = page.getByTestId("breathe-circle");
    await circle.waitFor({ timeout: 15_000 });
    // The context was created with reducedMotion: "reduce", so the tool must
    // take its stepped branch: discrete sizes, keyframes never defined.
    await expect(circle).toHaveAttribute("data-motion", "stepped");
    const animationName = await circle.evaluate((el) => getComputedStyle(el).animationName);
    expect(animationName).toBe("none");
    await context.close();
  });
});

/* ------------------------------------------------------------------------ */
/* 4. /learner/work (merged work feed)                                      */
/* ------------------------------------------------------------------------ */

test.describe("/learner/work", () => {
  test("has no serious/critical axe violations and a real tablist", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/work");
    const tablist = page.getByRole("tablist", { name: EN.learner.work.tabsLabel });
    await tablist.waitFor({ timeout: 45_000 });
    await expect(page.locator("h1")).toHaveCount(1);

    const tabs = tablist.getByRole("tab");
    await expect(tabs).toHaveCount(4);
    await expect(tablist.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
    for (let i = 0; i < 4; i++) {
      const name = (await tabs.nth(i).textContent())?.trim() ?? "";
      expect(name, `tab ${i} has an accessible name`).not.toBe("");
    }

    await expectNoSeriousAxe(page, "work");
    await context.close();
  });

  test("/learner/classwork redirects to /learner/work", async ({ browser, baseURL }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    const response = await page.goto("/learner/classwork");
    expect(response?.status(), "the redirect must not 404").toBeLessThan(400);
    await expect(page).toHaveURL(/\/learner\/work$/);
    await context.close();
  });
});

/* ------------------------------------------------------------------------ */
/* 5. /learner/rewards (recognition)                                        */
/* ------------------------------------------------------------------------ */

test.describe("/learner/rewards recognition", () => {
  test("has no serious/critical axe violations and no streak vocabulary", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/rewards");
    // Settle into any of the surface's real states: wins, the honest empty
    // line, or the error card. All of them are subject to both checks.
    await page
      .getByTestId("recognition-list")
      .or(page.getByTestId("recognition-empty"))
      .or(page.getByRole("button", { name: EN.common?.actions?.tryAgain ?? "Try again" }))
      .first()
      .waitFor({ timeout: 45_000 });
    await expect(page.locator("h1")).toHaveCount(1);

    // D6: streak pressure is gone from the learner surface in every state.
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).not.toMatch(/streak/i);

    await expectNoSeriousAxe(page, "rewards");
    await context.close();
  });
});

/* ------------------------------------------------------------------------ */
/* 6. /learner/stages (discovery, post-redesign)                            */
/* ------------------------------------------------------------------------ */

test.describe("/learner/stages", () => {
  test("still has no serious/critical axe violations after the redesign", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/stages");
    await page.locator("main section").first().waitFor({ timeout: 45_000 });
    await expectNoSeriousAxe(page, "stages");
    await context.close();
  });

  test("the interest overflow control, when present, is named for what it does", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    await page.goto("/learner/stages");
    await page.locator("main section").first().waitFor({ timeout: 45_000 });

    // Recommendation cards depend on ready lesson runs, and the overflow
    // control additionally on an interest being in rotation, so zero of
    // either is a legitimate state here. What is NOT legitimate is an
    // overflow control with any other name, or one outside a card.
    const cards = page.getByTestId("made-for-you-card");
    const cardCount = await cards.count();
    const overflow = page.getByTestId("interest-overflow");
    const overflowCount = await overflow.count();
    console.log(`[stages] made-for-you cards: ${cardCount}, overflow controls: ${overflowCount}`);
    if (cardCount === 0) expect(overflowCount, "no overflow without a card").toBe(0);
    for (let i = 0; i < overflowCount; i++) {
      const control = overflow.nth(i);
      await expect(control).toHaveAttribute("aria-label", EN.learner.discovery.interest.trigger);
      await expect(control).toHaveAttribute("aria-haspopup", "dialog");
      const inCard = await control.evaluate((el) =>
        Boolean(el.closest('[data-testid="made-for-you-card"]')),
      );
      expect(inCard, `overflow control ${i} belongs to a recommendation card`).toBe(true);
    }
    await context.close();
  });
});

/* ------------------------------------------------------------------------ */
/* 7. Support tray (lesson shell, board 2a)                                 */
/* ------------------------------------------------------------------------ */

/** Opens Nova's lesson, taking the resume offer when the runtime shows one. */
async function openLesson(page: Page): Promise<void> {
  await page.goto("/learner/stage/nova");
  // Semantic state contract: lifecycle waits ride stable ids, never copy.
  const keepGoing = page.getByTestId("lesson-resume-keep-going");
  try {
    await keepGoing.waitFor({ timeout: 8_000 });
    await keepGoing.click();
  } catch {
    // No resume gate: the session opened straight into the shell.
  }
  await page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 60_000 });
}

test("the support tray keeps its FAB contract, shows every floor item, and Escape returns focus", async ({
  browser,
  baseURL,
}) => {
  // First visit to the stage route on a cold dev server pays for three
  // on-demand compiles (the page, prepare, focus session: 45s+ together),
  // which alone exhausts the 60s test budget before the shell settles.
  test.slow();
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await openLesson(page);

  const fab = page.getByRole("button", { name: /support/i }).first();
  await expect(fab).toBeVisible();
  await expect(fab).toHaveAttribute("aria-expanded", "false");

  await fab.click();
  await expect(fab).toHaveAttribute("aria-expanded", "true");

  // AT LEAST the nine floor items, each on its canonical tray id and each
  // carrying the real EN copy. Labels are always words, never emoji alone.
  for (const item of TRAY_FLOOR) {
    const row = page.locator(`[data-tray-id="${item.id}"]`);
    await expect(row, `floor item ${item.id} renders`).toBeVisible();
    await expect(row, `floor item ${item.id} carries its EN label`).toContainText(item.label);
  }
  // The pinned emergency row rides along, never gated.
  await expect(page.locator('[data-tray-id="emergency_help"]')).toBeVisible();
  await expect(page.locator('[data-tray-id="emergency_help"]')).toContainText(
    EN.learner.focus.emergency,
  );

  await page.keyboard.press("Escape");
  await expect(fab).toHaveAttribute("aria-expanded", "false");
  const focusReturned = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const name = (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim();
    return Boolean(el && el.tagName === "BUTTON" && /support/i.test(name));
  });
  expect(focusReturned, "Escape returns focus to the Support FAB").toBe(true);
  await context.close();
});
