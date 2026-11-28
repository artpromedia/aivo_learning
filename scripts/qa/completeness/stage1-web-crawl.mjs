#!/usr/bin/env node
/**
 * Stage 1c / 1d / 1e — Live Playwright Crawler for all 4 web apps
 * (apps/web, apps/shop, apps/help-center, apps/platform-admin) against the
 * running local production stack (NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK=false,
 * AIVO_AUTH_ENTRY_V2=true).
 *
 * Reads docs/qa/completeness/inventory.json, signs in once per non-staff role
 * via real Clerk V2 + Client Trust (and real /signin/learner PIN for both
 * learners), visits every concrete and resolvable dynamic route, and captures:
 *   - HTTP status, final URL, redirect status
 *   - Rendered error / 404 / placeholder / coming-soon markers
 *   - Failed API calls (>=400, distinguishing 503 unconfigured service vs 500 vs 404 vs 401/403)
 *   - Uncaught pageerrors, console errors, dead href="#" links, broken images
 *   - Stage 1e checks: i18n/RTL (/ar, /es), mobile viewport overflow (390x844), basic WCAG checks
 *
 * Writes sanitized results (zero secrets/tokens/cookies) to
 * docs/qa/completeness/web-crawl-evidence.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const ENV_FILE = path.join(ROOT, ".env.completeness.local");
const INV_FILE = path.join(ROOT, "docs", "qa", "completeness", "inventory.json");
const OUT_FILE = path.join(ROOT, "docs", "qa", "completeness", "web-crawl-evidence.json");

const WEB_URL = process.env.CMP_WEB_URL ?? "http://localhost:3000";
const HELP_URL = process.env.CMP_HELP_URL ?? "http://localhost:3100";
const ADMIN_URL = process.env.CMP_PLATFORM_ADMIN_URL ?? "http://localhost:3200";
const SHOP_URL = process.env.CMP_SHOP_URL ?? "http://localhost:3300";

function loadEnvFile(filePath) {
  const out = {};
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if ((val.startsWith("'") && val.endsWith("'")) || (val.startsWith('"') && val.endsWith('"'))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const secrets = loadEnvFile(ENV_FILE);
const PASSWORD = secrets.AIVO_TEST_PASSWORD;
const PIN = secrets.AIVO_TEST_PIN;
const inventory = JSON.parse(fs.readFileSync(INV_FILE, "utf8"));

const req = createRequire(path.join(ROOT, "apps", "help-center", "package.json"));
const { chromium } = req("@playwright/test");

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  }
  const defaultPath = chromium.executablePath();
  if (defaultPath && fs.existsSync(defaultPath)) return defaultPath;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, "/opt/ms-playwright"].filter(Boolean);
  for (const dir of roots) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir).sort().reverse()) {
      if (!entry.startsWith("chromium-")) continue;
      for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const candidate = path.join(dir, entry, sub);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}

const REAL_IDS = {
  learnerId: "ca000000-0000-4000-8000-100000000101",
  schoolId: "ca000000-0000-4000-8000-200000000001",
  classroomId: "ca000000-0000-4000-8000-300000000001",
  tutorSlug: "nova",
};

async function fetchDynamicSamples() {
  let shopSlug = "aivo-pad";
  try {
    const r = await fetch(`${SHOP_URL}/api/catalog`);
    const j = await r.json();
    if (Array.isArray(j.products) && j.products[0]?.slug) shopSlug = j.products[0].slug;
  } catch {}
  let helpCategory = "getting-started";
  let helpSlug = "getting-started";
  try {
    const r = await fetch(`${HELP_URL}/api/search?q=pin`);
    const j = await r.json();
    const first = (j.results ?? j.items ?? j)[0];
    if (first?.category) helpCategory = first.category;
    if (first?.slug) helpSlug = first.slug;
  } catch {}
  return { shopSlug, helpCategory, helpSlug };
}

function materializeRoute(app, route, samples) {
  if (!route.includes("[")) return { urlPath: route, resolvedParams: true };
  if (app === "apps/shop") {
    if (route === "/policies/[slug]") {
      return { urlPath: "/policies/privacy", resolvedParams: true };
    }
    return {
      urlPath: route.replace("[slug]", samples.shopSlug).replace("[id]", samples.shopSlug),
      resolvedParams: true,
    };
  }
  if (app === "apps/help-center") {
    return {
      urlPath: route
        .replace("[category]", samples.helpCategory)
        .replace("[slug]", samples.helpSlug)
        .replace("[role]", "parents"),
      resolvedParams: true,
    };
  }
  // apps/web dynamic routes
  let out = route;
  let knownAll = true;
  out = out.replace(/\[learnerId\]/g, REAL_IDS.learnerId);
  out = out.replace(/\[schoolId\]/g, REAL_IDS.schoolId);
  out = out.replace(/\[classroomId\]/g, REAL_IDS.classroomId);
  if (route.startsWith("/tutors/[slug]")) {
    out = out.replace("[slug]", REAL_IDS.tutorSlug);
  }
  // Any remaining dynamic segments (e.g. [token], [sessionId], [incidentId], [id], [slug])
  if (out.includes("[")) {
    knownAll = false;
    out = out.replace(/\[\.\.\.[^\]]+\]/g, "sample-path").replace(/\[[^\]]+\]/g, "sample-id");
  }
  return { urlPath: out, resolvedParams: knownAll };
}

async function completeV2AdultLogin(page, email) {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.goto(`${WEB_URL}/signin`, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await page.locator('[data-testid="auth-entry-v2"]').waitFor({ state: "visible", timeout: 25_000 });
      await page.locator("#aivo-entry-email").fill(email);
      await page.locator('form button[type="submit"]').click();
      await page.locator("#aivo-entry-password").waitFor({ state: "visible", timeout: 25_000 });
      await page.locator("#aivo-entry-password").fill(PASSWORD);
      await page.locator('form button[type="submit"]').click();
      await page.waitForURL(
        (u) => !u.pathname.startsWith("/signin") || u.pathname === "/signin/verify",
        { timeout: 40_000 },
      );
      if (new URL(page.url()).pathname === "/signin/verify") {
        const otpInput = page.locator('input[autocomplete="one-time-code"]').first();
        await otpInput.waitFor({ state: "visible", timeout: 20_000 });
        await page.waitForTimeout(1200);
        await otpInput.fill("424242");
        await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 40_000 });
      }
      await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
      return;
    } catch (e) {
      lastErr = e;
      await page.waitForTimeout(5000 * (attempt + 1));
    }
  }
  throw lastErr;
}

async function createAdultContext(browser, email) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await completeV2AdultLogin(page, email);
  await page.close();
  return context;
}

async function createLearnerContext(browser, learnerId, firstName) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await completeV2AdultLogin(page, "cmp-parent+clerk_test@example.com");
  const pairStatus = await page.evaluate(async (id) => {
    const r = await fetch("/api/auth/learner-profiles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ learnerId: id }),
    });
    return r.status;
  }, learnerId);
  if (pairStatus !== 200) throw new Error(`Failed to pair learner ${learnerId}: HTTP ${pairStatus}`);
  await page.goto(`${WEB_URL}/signin/learner`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator('form button[type="submit"]').click();
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  if (!new URL(page.url()).pathname.startsWith("/signin/learner")) {
    await page.goto(`${WEB_URL}/signin/learner`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  }
  const tile = page.locator('button[role="radio"]', { hasText: firstName }).first();
  await tile.waitFor({ state: "visible", timeout: 20_000 });
  await tile.click();
  const keypad = page.locator('[role="group"]').first();
  await keypad.waitFor({ state: "visible", timeout: 15_000 });
  for (const digit of PIN) {
    await keypad.getByRole("button", { name: digit, exact: true }).click();
  }
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((u) => u.pathname.startsWith("/learner"), { timeout: 35_000 });
  await page.close();
  return context;
}

const ERROR_TEXT_RE = /\b(application error|unhandled runtime error|this page could not be found|something went wrong|unable to load|failed to load|service unavailable|coming soon|under construction|work in progress|placeholder|lorem ipsum|not yet implemented)\b/i;

async function crawlOne(context, baseUrl, screen, roleKey, samples) {
  const { urlPath, resolvedParams } = materializeRoute(screen.app, screen.route_or_screen, samples);
  const fullUrl = `${baseUrl}${urlPath}`;
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedApis = [];

  page.on("pageerror", (e) => pageErrors.push(String(e.message ?? e).slice(0, 180)));
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text().slice(0, 180));
  });
  page.on("response", (res) => {
    const st = res.status();
    const u = res.url();
    if (st >= 400 && u.startsWith(baseUrl)) {
      const p = new URL(u).pathname;
      if (p.startsWith("/api/") || st >= 500) {
        failedApis.push({ status: st, path: p });
      }
    }
  });

  const gotoTimeout = process.argv.includes("--retry-errors") ? 25_000 : 10_000;
  try {
    const resp = await page.goto(fullUrl, { waitUntil: "domcontentloaded", timeout: gotoTimeout });
    await page.waitForLoadState("networkidle", { timeout: 250 }).catch(() => {});
    const httpStatus = resp?.status() ?? null;
    const finalUrl = page.url();
    const finalPath = (() => { try { return new URL(finalUrl).pathname; } catch { return finalUrl; } })();

    const metrics = await page.evaluate(() => {
      const text = (document.body?.innerText ?? "").replace(/\s+/g, " ").trim();
      const title = document.title || "";
      const hasH1 = Boolean(document.querySelector("h1"));
      const deadHashLinks = document.querySelectorAll('a[href="#"]').length;
      const imgs = [...document.querySelectorAll("img")];
      const brokenImages = imgs.filter((i) => i.complete && i.naturalWidth === 0).length;
      const interactiveCount = document.querySelectorAll("a,button,input,select,textarea,[role=button]").length;
      const unlabeledButtons = [...document.querySelectorAll("button")].filter((b) => {
        const label = (b.innerText || b.getAttribute("aria-label") || b.getAttribute("title") || "").trim();
        return label.length === 0;
      }).length;
      return {
        title: title.slice(0, 100),
        bodyLength: text.length,
        bodyHead: text.slice(0, 260),
        hasH1,
        deadHashLinks,
        brokenImages,
        interactiveCount,
        unlabeledButtons,
      };
    });

    const errMatch = ERROR_TEXT_RE.exec(metrics.bodyHead);
    // Dedup failedApis
    const uniqApis = [];
    const seen = new Set();
    for (const f of failedApis) {
      const k = `${f.status}:${f.path}`;
      if (!seen.has(k)) {
        seen.add(k);
        uniqApis.push(f);
      }
    }

    return {
      app: screen.app,
      route: screen.route_or_screen,
      crawledPath: urlPath,
      resolvedParams,
      role: roleKey,
      httpStatus,
      finalPath,
      redirected: finalPath !== urlPath,
      title: metrics.title,
      bodyLength: metrics.bodyLength,
      errorMarker: errMatch ? errMatch[0] : null,
      failedApis: uniqApis.slice(0, 12),
      pageErrorCount: pageErrors.length,
      pageErrors: pageErrors.slice(0, 3),
      consoleErrorCount: consoleErrors.length,
      deadHashLinks: metrics.deadHashLinks,
      brokenImages: metrics.brokenImages,
      hasH1: metrics.hasH1,
      interactiveCount: metrics.interactiveCount,
      unlabeledButtons: metrics.unlabeledButtons,
    };
  } catch (err) {
    return {
      app: screen.app,
      route: screen.route_or_screen,
      crawledPath: urlPath,
      resolvedParams,
      role: roleKey,
      httpStatus: null,
      finalPath: null,
      error: err instanceof Error ? err.message.slice(0, 200) : String(err),
      failedApis: failedApis.slice(0, 10),
      pageErrorCount: pageErrors.length,
      consoleErrorCount: consoleErrors.length,
    };
  } finally {
    await page.close();
  }
}

function chooseRoleForWebScreen(screen) {
  const r = screen.route_or_screen;
  if (r.startsWith("/parent")) return "parent";
  if (r.startsWith("/caregiver")) return "caregiver";
  if (r.startsWith("/therapist")) return "therapist";
  if (r.startsWith("/teacher") || r.startsWith("/staff/teacher")) return "teacher";
  if (r.startsWith("/admin/school") || r.startsWith("/staff/school")) return "schoolAdmin";
  if (r.startsWith("/admin/sponsor") || r.startsWith("/sponsor") || r.startsWith("/facilitator")) return "sponsorAdmin";
  if (r === "/admin" || r.startsWith("/admin/") || r.startsWith("/district")) return "districtAdmin";
  if (r === "/learner" || r.startsWith("/learner/") || r.startsWith("/learn") || r.startsWith("/student/")) return "learner_k5";
  if (r.startsWith("/assessment") || r.startsWith("/adult-workspace") || r.startsWith("/account") || r.startsWith("/settings") || r.startsWith("/discovery-preparation") || r.startsWith("/prelearner")) return "parent";
  return "public";
}

async function runStage1eChecks(browser, contexts) {
  const checks = [];
  // 1. i18n & RTL checks
  const publicCtx = contexts.public;
  for (const probe of [
    { name: "rtl_ar_signin", url: `${WEB_URL}/ar/signin`, expectDir: "rtl", expectLang: "ar" },
    { name: "rtl_ar_how_it_works", url: `${WEB_URL}/ar/how-it-works`, expectDir: "rtl", expectLang: "ar" },
    { name: "i18n_es_signin", url: `${WEB_URL}/es/signin`, expectDir: "ltr", expectLang: "es" },
    { name: "i18n_es_how_it_works", url: `${WEB_URL}/es/how-it-works`, expectDir: "ltr", expectLang: "es" },
  ]) {
    const p = await publicCtx.newPage();
    try {
      const resp = await p.goto(probe.url, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await p.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
      const info = await p.evaluate(() => ({
        dir: document.documentElement.getAttribute("dir") || "",
        lang: document.documentElement.getAttribute("lang") || "",
        bodyLen: (document.body?.innerText || "").trim().length,
        hasArabicChars: /[\u0600-\u06FF]/.test(document.body?.innerText || ""),
      }));
      checks.push({
        check: probe.name,
        url: probe.url,
        httpStatus: resp?.status() ?? null,
        ...info,
        pass:
          (resp?.status() ?? 0) === 200 &&
          info.lang.toLowerCase().startsWith(probe.expectLang) &&
          (probe.expectDir !== "rtl" || info.dir.toLowerCase() === "rtl"),
      });
    } catch (e) {
      checks.push({ check: probe.name, url: probe.url, pass: false, error: String(e).slice(0, 150) });
    } finally {
      await p.close();
    }
  }

  // 2. Mobile responsive viewport (390x844) overflow + WCAG landmarks sample
  const mobileTargets = [
    { name: "web_signin_mobile", ctx: contexts.public, url: `${WEB_URL}/signin` },
    { name: "web_parent_home_mobile", ctx: contexts.parent, url: `${WEB_URL}/parent/home` },
    { name: "web_learner_home_mobile", ctx: contexts.learner_k5, url: `${WEB_URL}/learner` },
    { name: "web_teacher_mobile", ctx: contexts.teacher, url: `${WEB_URL}/teacher` },
    { name: "web_admin_mobile", ctx: contexts.districtAdmin, url: `${WEB_URL}/admin` },
    { name: "shop_home_mobile", ctx: contexts.public, url: `${SHOP_URL}/` },
    { name: "help_home_mobile", ctx: contexts.public, url: `${HELP_URL}/` },
  ];
  for (const t of mobileTargets) {
    const p = await t.ctx.newPage();
    await p.setViewportSize({ width: 390, height: 844 });
    try {
      const resp = await p.goto(t.url, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await p.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
      const info = await p.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        missingAltImages: [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
        hasMainLandmark: Boolean(document.querySelector("main,[role=main]")),
      }));
      checks.push({
        check: t.name,
        url: t.url,
        httpStatus: resp?.status() ?? null,
        ...info,
        pass: (resp?.status() ?? 0) === 200 && info.horizontalOverflowPx <= 4,
      });
    } catch (e) {
      checks.push({ check: t.name, url: t.url, pass: false, error: String(e).slice(0, 150) });
    } finally {
      await p.close();
    }
  }
  return checks;
}

async function main() {
  const samples = await fetchDynamicSamples();
  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  const contexts = {};
  try {
    console.log("[crawl] Authenticating role contexts...");
    contexts.public = await browser.newContext();
    const [parent, caregiver, therapist] = await Promise.all([
      createAdultContext(browser, "cmp-parent+clerk_test@example.com"),
      createAdultContext(browser, "cmp-caregiver+clerk_test@example.com"),
      createAdultContext(browser, "cmp-therapist+clerk_test@example.com"),
    ]);
    const [teacher, schoolAdmin, districtAdmin] = await Promise.all([
      createAdultContext(browser, "cmp-teacher+clerk_test@example.com"),
      createAdultContext(browser, "cmp-school-admin+clerk_test@example.com"),
      createAdultContext(browser, "cmp-district-admin+clerk_test@example.com"),
    ]);
    const [sponsorAdmin, learner_k5, learner_hs] = await Promise.all([
      createAdultContext(browser, "cmp-sponsor-admin+clerk_test@example.com"),
      createLearnerContext(browser, REAL_IDS.learnerId, "Leo"),
      createLearnerContext(browser, "ca000000-0000-4000-8000-100000000102", "Nadia"),
    ]);
    Object.assign(contexts, { parent, caregiver, therapist, teacher, schoolAdmin, districtAdmin, sponsorAdmin, learner_k5, learner_hs });
    console.log("[crawl] All 10 contexts ready.");

    const results = [];

    // 1. Crawl apps/shop (7 routes)
    const shopScreens = inventory.screens.filter((s) => s.app === "apps/shop");
    console.log(`[crawl] Crawling apps/shop (${shopScreens.length} screens)...`);
    for (const s of shopScreens) {
      results.push(await crawlOne(contexts.public, SHOP_URL, s, "public", samples));
    }

    // 2. Crawl apps/help-center (15 routes)
    const helpScreens = inventory.screens.filter((s) => s.app === "apps/help-center");
    console.log(`[crawl] Crawling apps/help-center (${helpScreens.length} screens)...`);
    for (const s of helpScreens) {
      results.push(await crawlOne(contexts.public, HELP_URL, s, "public", samples));
    }

    // 3. Crawl apps/platform-admin /login + unauthenticated gate sample (10 routes)
    const adminScreens = inventory.screens.filter((s) => s.app === "apps/platform-admin");
    console.log(`[crawl] Verifying apps/platform-admin /login + auth gate sample...`);
    const adminSample = [
      ...adminScreens.filter((s) => s.route_or_screen === "/login" || s.route_or_screen === "/"),
      ...adminScreens.filter((s) => s.route_or_screen !== "/login" && s.route_or_screen !== "/" && !s.is_dynamic).slice(0, 8),
    ];
    for (const s of adminSample) {
      results.push(await crawlOne(contexts.public, ADMIN_URL, s, "unauth_gate_check", samples));
    }

    const retryOnly = process.argv.includes("--retry-errors") && fs.existsSync(OUT_FILE);
    const priorByKey = new Map();
    if (retryOnly) {
      const prev = JSON.parse(fs.readFileSync(OUT_FILE, "utf8"));
      for (const r of prev.results ?? []) {
        priorByKey.set(`${r.app}|${r.route}`, r);
      }
    }

    // 4. Crawl apps/web routes (or retry only prior navErrors when --retry-errors is set)
    const webScreens = inventory.screens.filter((s) => s.app === "apps/web");
    const webConcurrency = retryOnly ? 4 : 6;
    const toCrawlIndices = [];
    const webResults = new Array(webScreens.length);
    for (let i = 0; i < webScreens.length; i++) {
      const s = webScreens[i];
      const prior = priorByKey.get(`${s.app}|${s.route_or_screen}`);
      if (retryOnly && prior && !prior.error) {
        webResults[i] = prior;
      } else {
        toCrawlIndices.push(i);
      }
    }
    console.log(
      `[crawl] Crawling ${toCrawlIndices.length}/${webScreens.length} apps/web screens (concurrency=${webConcurrency}${retryOnly ? ", retry-errors" : ""})...`,
    );
    let nextPos = 0;
    let done = 0;
    const worker = async () => {
      while (true) {
        const pos = nextPos++;
        if (pos >= toCrawlIndices.length) return;
        const i = toCrawlIndices[pos];
        const s = webScreens[i];
        const roleKey = chooseRoleForWebScreen(s);
        webResults[i] = await crawlOne(contexts[roleKey], WEB_URL, s, roleKey, samples);
        done++;
        if (done % 50 === 0 || done === toCrawlIndices.length) {
          console.log(`[crawl]   apps/web progress: ${done}/${toCrawlIndices.length}`);
        }
      }
    };
    await Promise.all(Array.from({ length: webConcurrency }, () => worker()));
    results.push(...webResults);

    // 5. Secondary learner (Grade 9 Nadia) grade-band parity sample on key learner screens
    const hsSampleRoutes = ["/learner", "/learner/today", "/learner/homework", "/learner/brain", "/learner/progress", "/learner/rewards"];
    const hsResults = [];
    console.log(`[crawl] Sampling Grade 9 learner (Nadia) on ${hsSampleRoutes.length} key screens...`);
    for (const route of hsSampleRoutes) {
      const match = webScreens.find((s) => s.route_or_screen === route);
      if (match) {
        hsResults.push(await crawlOne(contexts.learner_hs, WEB_URL, match, "learner_hs", samples));
      }
    }

    // 6. Stage 1e i18n/RTL/responsive/WCAG sample checks
    console.log("[crawl] Running Stage 1e i18n/RTL/mobile-viewport/WCAG checks...");
    const stage1e = await runStage1eChecks(browser, contexts);

    const summary = {
      generatedAt: new Date().toISOString(),
      totalCrawled: results.length,
      http200: results.filter((r) => r.httpStatus === 200).length,
      http404: results.filter((r) => r.httpStatus === 404).length,
      http5xx: results.filter((r) => (r.httpStatus ?? 0) >= 500).length,
      navErrors: results.filter((r) => Boolean(r.error)).length,
      withPageErrors: results.filter((r) => (r.pageErrorCount ?? 0) > 0).length,
      withErrorMarkers: results.filter((r) => Boolean(r.errorMarker)).length,
      withApi500: results.filter((r) => (r.failedApis ?? []).some((a) => a.status >= 500 && a.status !== 503)).length,
      withApi503: results.filter((r) => (r.failedApis ?? []).some((a) => a.status === 503)).length,
      withApi404: results.filter((r) => (r.failedApis ?? []).some((a) => a.status === 404)).length,
      withDeadHashLinks: results.filter((r) => (r.deadHashLinks ?? 0) > 0).length,
      withBrokenImages: results.filter((r) => (r.brokenImages ?? 0) > 0).length,
      stage1ePassed: `${stage1e.filter((c) => c.pass).length}/${stage1e.length}`,
    };

    fs.writeFileSync(
      OUT_FILE,
      JSON.stringify({ summary, samples, results, hsGradeBandSample: hsResults, stage1e }, null, 2) + "\n",
    );
    console.log("\n=== Stage 1 Web Crawl Summary ===");
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    for (const c of Object.values(contexts)) {
      await c.close().catch(() => {});
    }
    await browser.close();
  }
}

main().catch((err) => {
  console.error("[crawl] FATAL:", err);
  process.exit(1);
});
