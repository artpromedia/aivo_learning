import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Render matrix (owner direction D13, lead item L2-6).
 *
 * Every generated activity template, drawn by both web renderers, for every
 * grade register and every key learner presentation, at a phone and a desktop
 * width. Each cell is measured in a real browser on the harness page
 * (/design-system/render-matrix), which mounts the activity the way the
 * lesson shell does, from the contract's own fixture lessons.
 *
 * A cell fails a rule when:
 *   - renders: the expected renderer did not mount, the activity zone is
 *     blank, or it shows the fallback, "unsupported" or "changed" surface;
 *   - reachable-control: no enabled control is visible; or, under switch
 *     scanning, the scanner never lands on an activity control; or, under eye
 *     gaze, resting on no control starts a dwell;
 *   - target-size: an enabled control is smaller, in either direction, than
 *     the larger of the register floor, the D11 floor and the learner's own
 *     minimum. Under eye gaze the area that starts a dwell is measured too
 *     (detail "dwell-area"): it fails when it is under the floor and smaller
 *     than the control the learner sees;
 *   - no-horizontal-scroll: the page or the activity scrolls sideways;
 *   - axe: a serious or critical WCAG A or AA violation.
 *
 * This file only measures. scripts/ci/render-matrix.mjs compares the
 * measurements with the open-cells ledger (scripts/ci/render-matrix/
 * open-cells.json): a failure the ledger does not list fails the last test
 * here. No cell is skipped, and the ledger never turns a failure into a pass.
 */

interface Presentation {
  id: string;
  accessClasses: string[];
  inputMethod: string;
  dwellMs?: number;
  minTargetPx: number | null;
}
interface Matrix {
  d11MinTargetPx: number;
  registers: { id: string; floorPx: number }[];
  viewports: { id: string; width: number; height: number; noHorizontalScroll: boolean }[];
  surfaces: { id: string }[];
  presentations: Presentation[];
  harness: { scanDelayMs: number; dwellMs: number };
}
interface Failure {
  rule: string;
  detail?: string;
  message: string;
}
interface Activity {
  key: string;
  template: string;
  accessClass: string;
  carrier: string;
}
interface Control {
  index: number;
  label: string;
  /** The box the learner sees and presses: the label of a radio or checkbox, else the control. */
  width: number;
  height: number;
}
interface Measured {
  blank: boolean;
  fallback: boolean;
  unsupported: boolean;
  changed: boolean;
  mounted: boolean;
  controls: Control[];
  pageOverflow: number;
  activityOverflow: number;
  signature: string;
}
interface Dwell {
  index: number;
  /** The box that starts a dwell when the pointer rests on the control, or null when none does. */
  width: number | null;
  height: number | null;
}

declare global {
  interface Window {
    __aivoRenderMatrix?: {
      activities: Activity[];
      show: (cell: { activity: string; surface: string; presentation: string; register: string }) => void;
    };
  }
}

const repoRoot = path.join(__dirname, "..", "..", "..");
const matrix = JSON.parse(readFileSync(path.join(repoRoot, "scripts/ci/render-matrix/matrix.json"), "utf8")) as Matrix;
const JUDGE = path.join(repoRoot, "scripts/ci/render-matrix.mjs");
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const HARNESS = "/design-system/render-matrix";

function outDir(projectOutputDir: string): string {
  const dir = path.join(projectOutputDir, "render-matrix");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Waits until the activity has stopped changing for a moment (lazy renderers, first paint). */
async function settle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const root = document.querySelector("[data-render-matrix-activity]");
        if (!root) return resolve();
        let quiet = window.setTimeout(done, 200);
        const cap = window.setTimeout(done, 4000);
        const observer = new MutationObserver(() => {
          window.clearTimeout(quiet);
          quiet = window.setTimeout(done, 200);
        });
        observer.observe(root, { subtree: true, childList: true, characterData: true });
        function done() {
          observer.disconnect();
          window.clearTimeout(quiet);
          window.clearTimeout(cap);
          resolve();
        }
      }),
  );
}

const CONTROLS = [
  "button",
  "input:not([type=hidden])",
  "textarea",
  "select",
  "a[href]",
  "[role=button]",
  "[role=radio]",
  "[role=checkbox]",
  "[role=option]",
  "[role=switch]",
  "[role=slider]",
  "[role=tab]",
  "[role=textbox]",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

async function measure(page: Page, surface: string): Promise<Measured> {
  return page.evaluate(
    ({ selector, surface }) => {
      const root = document.querySelector<HTMLElement>("[data-render-matrix-activity]");
      if (!root) {
        return { blank: true, fallback: false, unsupported: false, changed: false, mounted: false, controls: [], pageOverflow: 0, activityOverflow: 0, signature: "" };
      }
      const shown = (el: Element) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };
      const round = (value: number) => Math.round(value * 10) / 10;
      const controls: { index: number; label: string; width: number; height: number }[] = [];
      for (const el of root.querySelectorAll<HTMLElement>(selector)) {
        el.removeAttribute("data-rm-control");
        if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") continue;
        // A control inside another control is measured through its parent.
        const outer = el.parentElement?.closest(selector);
        if (outer && root.contains(outer)) continue;
        // A radio or checkbox is pressed through its label, so the label is the target.
        let target: Element = el;
        if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) {
          const label = el.closest("label") ?? (el.id ? root.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null);
          if (label) target = label;
        }
        if (!shown(el) && !shown(target)) continue;
        const rect = target.getBoundingClientRect();
        const label = (el.getAttribute("aria-label") || target.textContent || el.getAttribute("name") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 60);
        el.setAttribute("data-rm-control", String(controls.length));
        controls.push({ index: controls.length, label, width: round(rect.width), height: round(rect.height) });
      }
      const doc = document.documentElement;
      const shell = document.querySelector("[data-learner-lesson-shell]");
      const marker = surface === "studio" ? "generated-studio-workspace" : "generated-activity-workspace";
      const unsupported = Boolean(root.querySelector("[data-testid='generated-studio-unsupported']"));
      const changed = Boolean(root.querySelector("[data-testid='generated-studio-changed']"));
      return {
        blank: (root.innerText ?? "").trim().length === 0 && controls.length === 0,
        fallback: Boolean(root.querySelector("[data-testid='lesson-activity-fallback']")),
        unsupported,
        changed,
        mounted: unsupported || changed || Boolean(root.querySelector(`[data-testid='${marker}']`)),
        controls,
        pageOverflow: doc.scrollWidth - doc.clientWidth,
        activityOverflow: root.scrollWidth - root.clientWidth,
        // React's generated ids and the probe's own marks differ between mounts; nothing else here does.
        signature: (shell?.outerHTML ?? "").replace(/(?:[:«]|_)[rR][0-9a-z]+(?:[:»]|_)/g, "ID").replace(/ data-rm-control="\d+"/g, ""),
      };
    },
    { selector: CONTROLS, surface },
  );
}

async function scannerReachesActivity(page: Page, scanDelayMs: number): Promise<boolean> {
  return page
    .waitForFunction(
      () => {
        const root = document.querySelector("[data-render-matrix-activity]");
        const active = document.activeElement;
        return Boolean(root && active && active !== document.body && root.contains(active));
      },
      undefined,
      { timeout: scanDelayMs * 4 + 1500 },
    )
    .then(() => true)
    .catch(() => false);
}

/**
 * Rests the pointer on each control in turn, where an eye tracker would put
 * the learner's gaze, and reports the box that starts a dwell. The harness
 * dwell is far longer than the wait here, so the pointer never rests long
 * enough to complete one and nothing is pressed.
 */
async function dwellAreas(page: Page, controls: Control[], waitMs: number): Promise<Dwell[]> {
  const areas: Dwell[] = [];
  for (const control of controls) {
    const point = await page.evaluate((index) => {
      const el = document.querySelector<HTMLElement>(`[data-render-matrix-activity] [data-rm-control="${index}"]`);
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const rect = el.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }, control.index);
    if (!point) {
      areas.push({ index: control.index, width: null, height: null });
      continue;
    }
    await page.mouse.move(point.x, point.y, { steps: 2 });
    const box = await page.evaluate(
      ({ index, waitMs }) =>
        new Promise<{ width: number; height: number } | null>((resolve) => {
          const el = document.querySelector(`[data-render-matrix-activity] [data-rm-control="${index}"]`);
          const started = performance.now();
          const look = () => {
            const lit = [...document.querySelectorAll("[data-render-matrix-activity] [data-aac-highlighted='true']")].find(
              (candidate) => el && (candidate === el || candidate.contains(el) || el.contains(candidate)),
            );
            if (lit) {
              const rect = lit.getBoundingClientRect();
              resolve({ width: Math.round(rect.width * 10) / 10, height: Math.round(rect.height * 10) / 10 });
            } else if (performance.now() - started > waitMs) resolve(null);
            else requestAnimationFrame(look);
          };
          look();
        }),
      { index: control.index, waitMs },
    );
    areas.push({ index: control.index, width: box?.width ?? null, height: box?.height ?? null });
  }
  await page.mouse.move(1, 1);
  return areas;
}

async function axeFailures(page: Page): Promise<{ failures: Failure[]; rulesPassed: number }> {
  const results = await new AxeBuilder({ page }).include("[data-render-matrix-root]").withTags(AXE_TAGS).analyze();
  const failures = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      rule: "axe",
      detail: violation.id,
      message: `${violation.help}: ${violation.nodes.length} node(s), first ${String(violation.nodes[0]?.target?.[0] ?? "").slice(0, 120)}`,
    }));
  return { failures, rulesPassed: results.passes.length };
}

// One walk, measured once. A retry would re-measure every cell to re-read the
// same ledger, so a failure here is reported the first time and not retried.
test.describe.configure({ mode: "serial", retries: 0 });
// Each test here is one long walk over hundreds of cells; a trace or a video
// of it would be larger than every other artifact of the lane together. The
// per-cell results file is the evidence.
test.use({ trace: "off", video: "off" });

for (const viewport of matrix.viewports) {
  test(`render matrix: every cell is measured at ${viewport.id}`, async ({ browser }, testInfo) => {
    test.setTimeout(40 * 60_000);
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message.slice(0, 300)));

    await page.goto(HARNESS, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.waitForSelector("[data-render-matrix-root][data-ready='true'], [data-render-matrix-error]", { timeout: 180_000 });
    expect(await page.locator("[data-render-matrix-error]").allInnerTexts(), "every fixture lesson realizes").toEqual([]);
    await page.waitForFunction(() => Boolean(window.__aivoRenderMatrix));
    const activities = (await page.evaluate(() => window.__aivoRenderMatrix!.activities)) as Activity[];

    const cells: Record<string, unknown>[] = [];
    const axeBySignature = new Map<string, Failure[]>();
    let fewestAxeRulesPassed = Number.POSITIVE_INFINITY;
    const started = Date.now();
    for (const surface of matrix.surfaces) {
      for (const presentation of matrix.presentations) {
        for (const activity of activities) {
          if (!presentation.accessClasses.includes(activity.accessClass)) continue;
          for (const register of matrix.registers) {
            const id = [surface.id, activity.key, presentation.id, register.id].join("|");
            await page.evaluate((cell) => window.__aivoRenderMatrix!.show(cell), {
              activity: activity.key,
              surface: surface.id,
              presentation: presentation.id,
              register: register.id,
            });
            await page.waitForSelector(`[data-render-matrix-root][data-cell="${id}"]`, { timeout: 30_000 });
            await settle(page);
            const measured = await measure(page, surface.id);
            const failures: Failure[] = [];

            if (measured.blank) failures.push({ rule: "renders", message: "the activity zone is blank" });
            else if (measured.fallback) failures.push({ rule: "renders", message: "the fallback surface is shown" });
            else if (measured.unsupported) failures.push({ rule: "renders", message: "the Studio says it cannot show this task" });
            else if (measured.changed) failures.push({ rule: "renders", message: "the Studio says the step changed, before any work was saved" });
            else if (!measured.mounted) failures.push({ rule: "renders", message: `the ${surface.id} renderer did not mount` });

            const floorPx = Math.max(register.floorPx, matrix.d11MinTargetPx, presentation.minTargetPx ?? 0);
            const small = measured.controls.filter((control) => control.width < floorPx || control.height < floorPx);
            if (small.length > 0) {
              const smallest = [...small].sort((a, b) => Math.min(a.width, a.height) - Math.min(b.width, b.height))[0]!;
              failures.push({
                rule: "target-size",
                message: `${small.length} of ${measured.controls.length} controls are under ${floorPx} px; the smallest is ${smallest.width} by ${smallest.height} ("${smallest.label}")`,
              });
            }

            const overflow = Math.max(measured.pageOverflow, measured.activityOverflow);
            if (viewport.noHorizontalScroll && overflow > 1) {
              failures.push({ rule: "no-horizontal-scroll", message: `content is ${overflow} px wider than its container (page ${measured.pageOverflow}, activity ${measured.activityOverflow})` });
            }

            const axeKey = `${surface.id}|${activity.key}|${presentation.id}|${measured.signature}`;
            let axe = axeBySignature.get(axeKey);
            if (!axe) {
              const ran = await axeFailures(page);
              fewestAxeRulesPassed = Math.min(fewestAxeRulesPassed, ran.rulesPassed);
              axe = ran.failures;
              axeBySignature.set(axeKey, axe);
            }
            failures.push(...axe);

            let dwellReachable: number | null = null;
            let smallestDwellSidePx: number | null = null;
            if (measured.controls.length === 0) {
              failures.push({ rule: "reachable-control", message: "no enabled control is visible in the activity" });
            } else if (presentation.inputMethod === "switch_1" || presentation.inputMethod === "switch_2") {
              if (!(await scannerReachesActivity(page, matrix.harness.scanDelayMs))) {
                failures.push({ rule: "reachable-control", detail: "switch", message: "the scanner never moved focus to a control of the activity" });
              }
            } else if (presentation.inputMethod === "eye_gaze") {
              // Wait well short of the harness dwell, so the resting pointer presses nothing.
              const areas = await dwellAreas(page, measured.controls, Math.min(600, matrix.harness.dwellMs / 4));
              const reached = areas.filter((area) => area.width !== null && area.height !== null);
              dwellReachable = reached.length;
              if (reached.length === 0) {
                failures.push({ rule: "reachable-control", detail: "eye-gaze", message: `resting on any of the ${measured.controls.length} controls started no dwell` });
              } else {
                smallestDwellSidePx = Math.min(...reached.map((area) => Math.min(area.width!, area.height!)));
                // The area an eye tracker can hit, where it is smaller than the control the learner sees.
                const narrow = reached.filter((area) => {
                  const control = measured.controls[area.index]!;
                  const underFloor = area.width! < floorPx || area.height! < floorPx;
                  const smallerThanControl = area.width! < control.width - 1 || area.height! < control.height - 1;
                  return underFloor && smallerThanControl;
                });
                if (narrow.length > 0) {
                  const worst = [...narrow].sort((a, b) => Math.min(a.width!, a.height!) - Math.min(b.width!, b.height!))[0]!;
                  const control = measured.controls[worst.index]!;
                  failures.push({
                    rule: "target-size",
                    detail: "dwell-area",
                    message: `the dwell area of ${narrow.length} of ${measured.controls.length} controls is smaller than the control and under ${floorPx} px; the smallest is ${worst.width} by ${worst.height} inside a ${control.width} by ${control.height} control ("${control.label}")`,
                  });
                }
              }
            }

            const smallestSide = measured.controls.length
              ? Math.min(...measured.controls.map((control) => Math.min(control.width, control.height)))
              : null;
            cells.push({
              surface: surface.id,
              template: activity.template,
              carrier: activity.carrier,
              accessClass: activity.accessClass,
              presentation: presentation.id,
              register: register.id,
              viewport: viewport.id,
              floorPx,
              controls: measured.controls.length,
              smallestSidePx: smallestSide,
              ...(dwellReachable === null ? {} : { dwellReachable, smallestDwellSidePx }),
              failures,
            });
            if (cells.length % 100 === 0) {
              console.log(`render matrix ${viewport.id}: ${cells.length} cells measured in ${Math.round((Date.now() - started) / 1000)} s`);
            }
          }
        }
      }
    }
    await context.close();

    writeFileSync(path.join(outDir(testInfo.project.outputDir), `cells-${viewport.id}.json`), JSON.stringify({ viewport: viewport.id, axeRuns: axeBySignature.size, cells }));
    // A run in which axe evaluated nothing would report no violation for the wrong reason.
    expect(fewestAxeRulesPassed, "axe evaluated rules in every cell it ran on").toBeGreaterThan(0);
    expect(pageErrors, "no uncaught error while the matrix rendered").toEqual([]);
    expect(cells.length, "cells measured").toBeGreaterThan(0);
  });
}

test("render matrix: no failure outside the open-cells ledger", async ({}, testInfo) => {
  const dir = outDir(testInfo.project.outputDir);
  const cells: unknown[] = [];
  for (const viewport of matrix.viewports) {
    const file = path.join(dir, `cells-${viewport.id}.json`);
    expect(existsSync(file), `the ${viewport.id} cells were measured`).toBe(true);
    cells.push(...(JSON.parse(readFileSync(file, "utf8")) as { cells: unknown[] }).cells);
  }
  const resultsFile = path.join(dir, "results.json");
  writeFileSync(resultsFile, JSON.stringify({ schemaVersion: 1, tier: "web", cells }));
  const judged = spawnSync(process.execPath, [JUDGE, "judge", resultsFile], { encoding: "utf8", cwd: repoRoot });
  await testInfo.attach("render-matrix-summary.md", { body: judged.stdout ?? "", contentType: "text/markdown" });
  expect(judged.status, `${judged.stdout}\n${judged.stderr}`).toBe(0);
});
