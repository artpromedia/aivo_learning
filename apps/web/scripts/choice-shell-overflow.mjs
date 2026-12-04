#!/usr/bin/env node
/**
 * Playwright visual & geometry check for ChoiceShell across six widths
 * (360, 390, 640, 768, 1024, 1280px).
 *
 * Loads the real @aivo/design-tokens CSS, FlowSurface.module.css, and
 * choice-shell.module.css, renders both the base-commit ("before") tile layout
 * and the new ChoiceShell ("after") layout with all required fixtures, asserts
 * zero bounding-box overflow and zero label-speaker collision on ChoiceShell,
 * asserts confirm + skip visibility above the fold at 390x844, and saves
 * before/after screenshots.
 *
 * The page it renders mirrors ChoiceShell's markup with the real CSS module
 * class names; it does not mount the React component. A markup change in
 * ChoiceShell.tsx needs the same change here.
 *
 *   node apps/web/scripts/choice-shell-overflow.mjs [screenshot-dir]
 *
 * Screenshots go to the directory given, else $CHOICE_SHELL_SCREENSHOT_DIR,
 * else a folder in the system temp directory. Exits 1 on any overflow.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

const require = createRequire(import.meta.url);
function loadChromium() {
  for (const id of ["playwright", "@playwright/test", path.join(repoRoot, "node_modules/.pnpm/node_modules/playwright")]) {
    try {
      return require(id).chromium;
    } catch {
      // try the next resolution
    }
  }
  throw new Error("Playwright is not installed: run `pnpm install` or `npm install` in e2e/.");
}
const chromium = loadChromium();

const tokensCss = fs.readFileSync(
  path.join(repoRoot, "packages/design-tokens/src/generated/tokens.css"),
  "utf8",
);
const flowSurfaceCss = fs.readFileSync(
  path.join(repoRoot, "apps/web/src/components/assessment/FlowSurface.module.css"),
  "utf8",
);
const choiceShellCss = fs.readFileSync(
  path.join(repoRoot, "apps/web/src/components/assessment/choice-shell/choice-shell.module.css"),
  "utf8",
);
const companionPng = fs.readFileSync(
  path.join(repoRoot, "apps/web/public/assets/cloud-coach.png"),
);
const companionDataUri = `data:image/png;base64,${companionPng.toString("base64")}`;

const WIDTHS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 640, height: 800 },
  { width: 768, height: 900 },
  { width: 1024, height: 900 },
  { width: 1280, height: 900 },
];

const SIXTY_CHAR_SENTENCE = "A turn that goes the opposite way from the hands of a clock.";
if (SIXTY_CHAR_SENTENCE.length !== 60) {
  throw new Error(`Expected 60-character fixture, got ${SIXTY_CHAR_SENTENCE.length}`);
}

const FIXTURES = {
  core: {
    dir: "ltr",
    lang: "en",
    prompt: "Which answer fits this science and math clue?",
    choices: [
      { id: "a", label: "photosynthesis" },
      { id: "b", label: "1,000,000,000" },
      { id: "c", label: "3/4+1/8=7/8" },
      { id: "d", label: "x² + 2x + 1 = 0" },
    ],
    selectedId: "b",
  },
  longSentence: {
    dir: "ltr",
    lang: "en",
    prompt: "Which sentence describes a counterclockwise turn?",
    choices: [
      { id: "a", label: "photosynthesis" },
      { id: "b", label: "1,000,000,000" },
      { id: "c", label: SIXTY_CHAR_SENTENCE },
      { id: "d", label: "x² + 2x + 1 = 0" },
    ],
    selectedId: "c",
  },
  arabicRtl: {
    dir: "rtl",
    lang: "ar",
    prompt: "أي إجابة تصف عملية صنع الغذاء في النبات؟",
    choices: [
      { id: "a", label: "البناء الضوئي في النباتات الخضراء" },
      { id: "b", label: "1,000,000,000" },
      { id: "c", label: "3/4+1/8=7/8" },
      { id: "d", label: "x² + 2x + 1 = 0" },
    ],
    selectedId: "a",
  },
};

const SPEAKER_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const CHECK_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function shouldSingleColumn(choices) {
  return choices.some((c) => c.label.trim().length > 28 || /[\r\n]/.test(c.label));
}

function renderBeforePage(fixture) {
  const tiles = fixture.choices
    .map((c) => {
      const selected = c.id === fixture.selectedId;
      return `
        <div class="before-tile-wrap" data-choice-row="${c.id}">
          <button
            type="button"
            data-testid="baseline-choice-${c.id}"
            aria-pressed="${selected}"
            class="before-tile ${selected ? "before-tile-selected" : ""}"
          ><span data-choice-label="${c.id}" class="before-bare-label">${escapeHtml(c.label)}</span></button>
          <button
            type="button"
            data-testid="baseline-choice-speak-${c.id}"
            aria-label="Hear the answer ${escapeHtml(c.label)}"
            class="before-speak"
          >${SPEAKER_SVG}</button>
        </div>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="${fixture.lang}" dir="${fixture.dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${tokensCss}
* { box-sizing: border-box; }
body { margin: 0; background: var(--canvas); color: var(--ink); font-family: var(--font-body); }
.page-main { padding: 24px 24px 64px; max-width: 888px; margin: 0 auto; }
@media (min-width: 640px) { .page-main { padding-inline: 40px; } }
.before-card { border-radius: var(--radius-lg); background: var(--card); padding: clamp(18px, 3vw, 34px); border: 1px solid var(--border-default); }
.before-prompt { font-family: var(--font-heading); font-size: clamp(23px, 3.4vw, 38px); font-weight: 600; line-height: 1.375; color: var(--ink); }
.before-grid { margin-top: 24px; display: grid; grid-template-columns: 1fr; gap: 14px; }
@media (min-width: 640px) { .before-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.before-tile-wrap { position: relative; }
.before-tile {
  display: flex; align-items: center; min-height: 110px; width: 100%;
  border-radius: var(--radius-lg); border: 1px solid var(--border-default);
  padding: 20px 64px 20px 20px; text-align: left;
  font-size: 28px; font-weight: 600; color: var(--ink); background: var(--card);
  font-family: system-ui, -apple-system, sans-serif;
}
.before-tile-selected { border-color: var(--action-bg); background: var(--aivo-surface); }
.before-bare-label { white-space: nowrap; }
.before-speak {
  position: absolute; right: 8px; top: 8px;
  display: flex; width: 44px; height: 44px; align-items: center; justify-content: center;
  border-radius: 9999px; border: 1px solid var(--border-default); background: var(--card); color: var(--ink);
}
.before-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 20px 24px; }
.before-pill { display: inline-flex; align-items: center; min-height: 44px; border-radius: var(--radius-sm); background: var(--card); padding: 8px 16px; font-size: 14px; font-weight: 700; color: var(--fg-3); }
.before-actions { margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 16px; }
.before-confirm { min-height: 56px; padding: 0 36px; border-radius: var(--radius-sm); border: 0; background: var(--action-bg); color: var(--action-fg); font-family: var(--font-heading); font-size: var(--fs-xl); font-weight: 600; }
.before-skip { min-height: 56px; padding: 0 24px; border-radius: var(--radius-sm); border: 2px solid var(--border-default); background: transparent; color: var(--fg-3); font-size: var(--fs-lg); font-weight: 700; }
</style>
</head>
<body>
  <header class="before-header">
    <span class="before-pill">Discovery</span>
    <span class="before-pill">Read to me</span>
    <span class="before-pill">Take a break</span>
    <span class="before-pill">2 done</span>
    <span class="before-pill">Finish later</span>
  </header>
  <main class="page-main">
    <div class="before-card">
      <div class="before-prompt">${escapeHtml(fixture.prompt)}</div>
      <div class="before-grid">${tiles}</div>
      <div class="before-actions">
        <button type="button" class="before-confirm" data-testid="baseline-confirm">That's my answer</button>
        <button type="button" class="before-skip" data-testid="baseline-skip">Skip this one</button>
      </div>
    </div>
  </main>
</body>
</html>`;
}

function renderAfterPage(fixture) {
  const singleCol = shouldSingleColumn(fixture.choices);
  const letters = ["A", "B", "C", "D"];
  const rows = fixture.choices
    .map((c, idx) => {
      const selected = c.id === fixture.selectedId;
      return `
        <div data-choice-row="${c.id}" class="row rowWithSpeaker">
          <button
            type="button"
            role="radio"
            aria-checked="${selected}"
            data-testid="baseline-choice-${c.id}"
            data-selected="${selected ? "true" : ""}"
            class="radio ${selected ? "radioSelected" : "radioNoTrailing"}"
          >
            <span class="leading">
              <span class="badge ${selected ? "badgeSelected" : ""}" aria-hidden="true">${letters[idx]}</span>
            </span>
            <span data-choice-label="${c.id}" class="label">${escapeHtml(c.label)}</span>
            ${selected ? `<span class="trailing"><span class="checkBadge" aria-hidden="true">${CHECK_SVG}</span></span>` : ""}
          </button>
          <button
            type="button"
            data-testid="baseline-choice-speak-${c.id}"
            aria-label="Hear answer ${letters[idx]}: ${escapeHtml(c.label)}"
            class="speakButton"
          >${SPEAKER_SVG}</button>
        </div>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="${fixture.lang}" dir="${fixture.dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${tokensCss}
${flowSurfaceCss}
${choiceShellCss}
* { box-sizing: border-box; }
body { margin: 0; background: var(--canvas); color: var(--ink); font-family: var(--font-body); }
.page-header {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 16px;
}
.header-pill {
  display: inline-flex; align-items: center; gap: 8px; min-height: 40px;
  border-radius: var(--radius-sm); background: var(--card); padding: 6px 12px;
  font-size: var(--fs-sm); font-weight: 700; color: var(--fg-3); border: 1px solid var(--border-subtle);
}
.page-main { padding: 12px 16px 32px; max-width: 888px; margin: 0 auto; }
@media (min-width: 640px) { .page-main { padding: 24px 40px 48px; } }
.actions { margin-block-start: 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; }
.confirm-btn {
  min-block-size: 52px; padding-inline: 28px; border-radius: var(--radius-xl); border: 0;
  background: var(--action-bg); color: var(--action-fg); font-family: var(--font-heading); font-size: var(--fs-lg); font-weight: 600;
}
.skip-btn {
  min-block-size: 52px; padding-inline: 20px; border-radius: var(--radius-xl);
  border: 2px solid var(--border-default); background: var(--card); color: var(--fg-3); font-size: var(--fs-base); font-weight: 700;
}
</style>
</head>
<body class="surface">
  <header class="page-header">
    <span class="header-pill"><img src="${companionDataUri}" alt="" width="24" height="24" /> Discovery</span>
    <span class="header-pill">2 done</span>
  </header>
  <main class="page-main">
    <div class="card">
      <div class="promptHeader promptHeaderWithCompanion">
        <span class="companion" aria-hidden="true"><img src="${companionDataUri}" alt="" class="companionImg" /></span>
        <div id="prompt-1" class="prompt">${escapeHtml(fixture.prompt)}</div>
      </div>
      <div class="shell" style="margin-block-start: 16px;">
        <div
          role="radiogroup"
          aria-labelledby="prompt-1"
          data-choice-shell-columns="${singleCol ? "single" : "auto"}"
          class="grid ${singleCol ? "gridSingleColumn" : ""}"
        >${rows}</div>
      </div>
      <div class="actions">
        <button type="button" class="confirm-btn" data-testid="baseline-confirm">That's my answer</button>
        <button type="button" class="skip-btn" data-testid="baseline-skip">Skip this one</button>
      </div>
    </div>
  </main>
</body>
</html>`;
}

function rectsIntersect(a, b, tolerance = 0.5) {
  return (
    a.right > b.left + tolerance &&
    a.left < b.right - tolerance &&
    a.bottom > b.top + tolerance &&
    a.top < b.bottom - tolerance
  );
}

async function measureGeometry(page) {
  return page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const rows = [...document.querySelectorAll("[data-choice-row]")].map((row) => {
      const id = row.getAttribute("data-choice-row");
      const tile = row.querySelector(`[data-testid="baseline-choice-${id}"]`);
      const label = row.querySelector(`[data-choice-label="${id}"]`);
      const speaker = row.querySelector(`[data-testid="baseline-choice-speak-${id}"]`);

      const tr = tile.getBoundingClientRect();
      const lr = label.getBoundingClientRect();
      const sr = speaker.getBoundingClientRect();

      // Measure actual inline text range bounds as well as the box bounds.
      const range = document.createRange();
      range.selectNodeContents(label);
      const textRect = range.getBoundingClientRect();

      return {
        id,
        text: label.textContent,
        tile: { left: tr.left, right: tr.right, top: tr.top, bottom: tr.bottom, width: tr.width, height: tr.height },
        label: { left: lr.left, right: lr.right, top: lr.top, bottom: lr.bottom, width: lr.width, height: lr.height },
        textBox: { left: textRect.left, right: textRect.right, top: textRect.top, bottom: textRect.bottom },
        speaker: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom, width: sr.width, height: sr.height },
        tileScrollOverflow: tile.scrollWidth > tile.clientWidth + 1,
      };
    });

    const confirm = document.querySelector('[data-testid="baseline-confirm"]')?.getBoundingClientRect();
    const skip = document.querySelector('[data-testid="baseline-skip"]')?.getBoundingClientRect();
    return {
      docOverflow,
      rows,
      confirmBottom: confirm ? confirm.bottom : null,
      skipBottom: skip ? skip.bottom : null,
    };
  });
}

async function main() {
  const outDir = path.resolve(
    process.argv[2] ?? process.env.CHOICE_SHELL_SCREENSHOT_DIR ?? path.join(os.tmpdir(), "choice-shell-overflow"),
  );
  fs.mkdirSync(outDir, { recursive: true });

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const mode = url.searchParams.get("mode") ?? "after";
    const fixtureKey = url.searchParams.get("fixture") ?? "core";
    const fixture = FIXTURES[fixtureKey] ?? FIXTURES.core;
    const html = mode === "before" ? renderBeforePage(fixture) : renderAfterPage(fixture);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const executablePath =
    process.env.CHROME_EXECUTABLE && fs.existsSync(process.env.CHROME_EXECUTABLE)
      ? process.env.CHROME_EXECUTABLE
      : undefined;
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  const failures = [];
  const beforeIssues = [];
  const screenshots = [];

  try {
    const page = await browser.newPage();

    // 1. Capture BEFORE baseline issues across widths (core fixture).
    for (const vp of WIDTHS) {
      await page.setViewportSize(vp);
      await page.goto(`${baseUrl}/?mode=before&fixture=core`, { waitUntil: "load" });
      const geo = await measureGeometry(page);
      const collisions = [];
      for (const r of geo.rows) {
        if (rectsIntersect(r.textBox, r.speaker)) collisions.push(`${r.id}("${r.text}") hits speaker`);
        if (r.textBox.right > r.tile.right + 1 || r.textBox.left < r.tile.left - 1) {
          collisions.push(`${r.id}("${r.text}") escapes tile`);
        }
      }
      if (vp.width === 390 && geo.confirmBottom > vp.height) {
        collisions.push(`confirm button below 844px fold (${Math.round(geo.confirmBottom)}px)`);
      }
      beforeIssues.push({ width: vp.width, collisions });

      if (vp.width === 360 || vp.width === 390 || vp.width === 640 || vp.width === 1280) {
        const file = `before-core-${vp.width}.png`;
        await page.screenshot({ path: path.join(outDir, file), fullPage: false });
        screenshots.push(file);
      }
    }

    // 2. Verify AFTER ChoiceShell across ALL 6 widths and ALL 3 fixture sets.
    for (const [fixtureKey, fixture] of Object.entries(FIXTURES)) {
      for (const vp of WIDTHS) {
        await page.setViewportSize(vp);
        await page.goto(`${baseUrl}/?mode=after&fixture=${fixtureKey}`, { waitUntil: "load" });
        const geo = await measureGeometry(page);

        if (geo.docOverflow) {
          failures.push(`[${fixtureKey} @ ${vp.width}px] document horizontal overflow`);
        }

        for (const r of geo.rows) {
          const tol = 1.5;
          if (r.label.left < r.tile.left - tol || r.label.right > r.tile.right + tol ||
              r.label.top < r.tile.top - tol || r.label.bottom > r.tile.bottom + tol) {
            failures.push(`[${fixtureKey} @ ${vp.width}px] label "${r.text}" box escaped tile`);
          }
          if (r.textBox.left < r.tile.left - tol || r.textBox.right > r.tile.right + tol ||
              r.textBox.top < r.tile.top - tol || r.textBox.bottom > r.tile.bottom + tol) {
            failures.push(`[${fixtureKey} @ ${vp.width}px] text "${r.text}" rendered outside tile`);
          }
          if (rectsIntersect(r.label, r.speaker) || rectsIntersect(r.textBox, r.speaker)) {
            failures.push(`[${fixtureKey} @ ${vp.width}px] label "${r.text}" intersected speaker button`);
          }
          if (r.tile.height < 64 - 0.5) {
            failures.push(`[${fixtureKey} @ ${vp.width}px] tile "${r.id}" height ${r.tile.height.toFixed(1)}px < 64px`);
          }
          if (r.speaker.width < 44 - 0.5 || r.speaker.height < 44 - 0.5) {
            failures.push(`[${fixtureKey} @ ${vp.width}px] speaker "${r.id}" smaller than 44x44px`);
          }
          if (r.tileScrollOverflow) {
            failures.push(`[${fixtureKey} @ ${vp.width}px] tile "${r.id}" horizontal scroll overflow`);
          }
        }

        if (fixtureKey === "core" && vp.width === 390 && vp.height === 844) {
          if (geo.confirmBottom === null || geo.confirmBottom > 844) {
            failures.push(`[core @ 390x844] confirm button bottom ${geo.confirmBottom}px exceeds 844px fold`);
          }
          if (geo.skipBottom === null || geo.skipBottom > 844) {
            failures.push(`[core @ 390x844] skip button bottom ${geo.skipBottom}px exceeds 844px fold`);
          }
        }

        if (
          fixtureKey === "core" ||
          (fixtureKey === "longSentence" && (vp.width === 390 || vp.width === 640 || vp.width === 1280)) ||
          (fixtureKey === "arabicRtl" && (vp.width === 390 || vp.width === 1280))
        ) {
          const file = `after-${fixtureKey}-${vp.width}.png`;
          await page.screenshot({ path: path.join(outDir, file), fullPage: false });
          screenshots.push(file);
        }
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log("Before baseline observations:");
  for (const b of beforeIssues) {
    console.log(`  ${b.width}px: ${b.collisions.length ? b.collisions.join("; ") : "no overlap"}`);
  }
  console.log(`Saved ${screenshots.length} screenshots to ${outDir}`);

  if (failures.length > 0) {
    console.error("ChoiceShell visual check FAILED:");
    for (const f of failures) console.error("  -", f);
    process.exit(1);
  }
  console.log("✓ ChoiceShell Playwright visual check passed across all 6 widths and all fixtures (0 overflows, 0 speaker collisions, 390x844 fold ok).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
