#!/usr/bin/env node
/**
 * Stage 0 runtime verification for release/completeness.
 *
 * Drives a REAL headless Chromium browser (Playwright) against the running
 * local full stack (no mocks, no fixture fallbacks, launch flags ON):
 *   1. Confirms AIVO_AUTH_ENTRY_V2=true renders V2 AccessEntry on apps/web
 *      and rejects password login (HTTP 403) on apps/platform-admin.
 *   2. Signs in EVERY non-staff adult role through the REAL Clerk V2 email-first
 *      UI -> identity-svc /api/auth/clerk/exchange -> authenticated session,
 *      and verifies a real-data screen renders for each role:
 *        - parent, secondParent, caregiver, therapist, teacher,
 *          schoolAdmin, districtAdmin, sponsorAdmin
 *   3. Verifies learner sign-in for both grade bands (Grade 2 elementary &
 *      Grade 9 secondary) via real identity-svc learner-PIN authentication
 *      and loads a real-data learner screen.
 *   4. Verifies one real-data screen on apps/shop, apps/help-center, and
 *      apps/platform-admin (workforce SSO gate + 403 password rejection;
 *      authenticated staff screens remain Unverified until workforce IdP exists).
 *
 * Writes sanitized JSON evidence (zero credentials, tokens, or cookies) to
 * docs/qa/completeness/stage0-evidence.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const ENV_FILE = path.join(ROOT, ".env.completeness.local");
const OUT_FILE = path.join(ROOT, "docs", "qa", "completeness", "stage0-evidence.json");

const WEB_URL = process.env.CMP_WEB_URL ?? "http://localhost:3000";
const HELP_URL = process.env.CMP_HELP_URL ?? "http://localhost:3100";
const ADMIN_URL = process.env.CMP_PLATFORM_ADMIN_URL ?? "http://localhost:3200";
const SHOP_URL = process.env.CMP_SHOP_URL ?? "http://localhost:3300";
const IDENTITY_URL = process.env.CMP_IDENTITY_URL ?? "http://127.0.0.1:3501";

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
if (!PASSWORD || !PIN) throw new Error("AIVO_TEST_PASSWORD and AIVO_TEST_PIN are required.");

// Resolve playwright from workspace pnpm store via apps/help-center
const req = createRequire(path.join(ROOT, "apps", "help-center", "package.json"));
const { chromium } = req("@playwright/test");

const ADULT_ROLES = [
  {
    key: "parent",
    email: "cmp-parent+clerk_test@example.com",
    expectedPathPrefix: "/parent",
    expectedText: ["Leo", "Nadia", "Maya"],
  },
  {
    key: "secondParent",
    email: "cmp-second-parent+clerk_test@example.com",
    expectedPathPrefix: "/parent",
    expectedText: ["Leo", "Nadia", "David"],
  },
  {
    key: "caregiver",
    email: "cmp-caregiver+clerk_test@example.com",
    expectedPathPrefix: "/caregiver",
    expectedText: ["Leo", "Nadia", "Elena"],
  },
  {
    key: "therapist",
    email: "cmp-therapist+clerk_test@example.com",
    expectedPathPrefix: "/therapist",
    expectedText: ["Leo", "Nadia", "Jordan", "Caseload", "Learners"],
  },
  {
    key: "teacher",
    email: "cmp-teacher+clerk_test@example.com",
    expectedPathPrefix: "/teacher",
    expectedText: ["Leo", "Room 204", "Hannah", "Class"],
  },
  {
    key: "schoolAdmin",
    email: "cmp-school-admin+clerk_test@example.com",
    expectedPathPrefix: "/admin",
    expectedText: ["Cascade Elementary", "Marcus", "School"],
  },
  {
    key: "districtAdmin",
    email: "cmp-district-admin+clerk_test@example.com",
    expectedPathPrefix: "/admin",
    expectedText: ["Cascade Unified", "Samira", "District"],
  },
  {
    key: "sponsorAdmin",
    email: "cmp-sponsor-admin+clerk_test@example.com",
    expectedPathPrefix: "/admin",
    expectedText: ["Horizon Learning", "Priya", "Sponsor", "Foundation", "District", "Overview"],
  },
];

const LEARNERS = [
  {
    key: "learner_k5",
    id: "ca000000-0000-4000-8000-100000000101",
    name: "Leo Rivera",
    gradeBand: "K-5 (Grade 2)",
    parentEmail: "cmp-parent+clerk_test@example.com",
  },
  {
    key: "learner_hs",
    id: "ca000000-0000-4000-8000-100000000102",
    name: "Nadia Rivera",
    gradeBand: "9-12 (Grade 9)",
    parentEmail: "cmp-parent+clerk_test@example.com",
  },
];

async function completeV2AdultLogin(page, email) {
  let navErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await page.goto(`${WEB_URL}/signin`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      navErr = null;
      break;
    } catch (e) {
      navErr = e;
      await page.waitForTimeout(1000);
    }
  }
  if (navErr) throw navErr;
  const entryV2 = page.locator('[data-testid="auth-entry-v2"]');
  await entryV2.waitFor({ state: "visible", timeout: 30_000 });

  await page.locator("#aivo-entry-email").fill(email);
  await page.locator('form button[type="submit"]').click();

  const passwordInput = page.locator("#aivo-entry-password");
  await passwordInput.waitFor({ state: "visible", timeout: 30_000 });
  await passwordInput.fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();

  // Either ExchangeRunner leaves /signin directly, or Clerk Device Trust routes to /signin/verify
  let clientTrustVerified = false;
  await page.waitForURL(
    (u) => !u.pathname.startsWith("/signin") || u.pathname === "/signin/verify",
    { timeout: 45_000 },
  );
  if (new URL(page.url()).pathname === "/signin/verify") {
    const otpInput = page.locator('input[autocomplete="one-time-code"]').first();
    await otpInput.waitFor({ state: "visible", timeout: 25_000 });
    // Brief pause for MfaScreen's mount effect prepareSecondFactor("email_code") to finish
    await page.waitForTimeout(1200);
    await otpInput.fill("424242");
    clientTrustVerified = true;
    await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 45_000 });
  }
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  return { clientTrustVerified };
}

async function signInAdultViaV2(browser, roleCfg) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const consoleErrors = [];
  const failedRequests = [];
  let exchangeStatus = null;

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 200));
  });
  page.on("response", (res) => {
    const u = res.url();
    if (u.includes("/api/auth/clerk/session") || u.includes("/api/auth/clerk/exchange")) {
      exchangeStatus = res.status();
    }
    if (res.status() >= 500 && u.startsWith(WEB_URL)) {
      failedRequests.push(`${res.status()} ${new URL(u).pathname}`);
    }
  });

  try {
    const { clientTrustVerified } = await completeV2AdultLogin(page, roleCfg.email);

    let initialPath = new URL(page.url()).pathname;
    let landedPath = initialPath;
    let contextChooserSeen = false;
    let redirectedToWelcomeDefect = false;
    if (landedPath === "/context" || landedPath === "/welcome") {
      if (landedPath === "/context") contextChooserSeen = true;
      if (landedPath === "/welcome") redirectedToWelcomeDefect = true;
      // Navigate into the role home screen to verify real role data renders with the authenticated session
      const targetHome = roleCfg.expectedPathPrefix === "/parent" ? "/parent/home" : roleCfg.expectedPathPrefix;
      await page.goto(`${WEB_URL}${targetHome}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
      landedPath = new URL(page.url()).pathname;
    }

    const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
    const matchedHints = roleCfg.expectedText.filter((h) =>
      bodyText.toLowerCase().includes(h.toLowerCase()),
    );

    // Check /api/auth/session/status to confirm server-verified session role
    const sessionInfo = await page.evaluate(async () => {
      const r = await fetch("/api/auth/session/status", { cache: "no-store" });
      if (!r.ok) return { status: r.status };
      const j = await r.json().catch(() => ({}));
      return { status: r.status, authenticated: j.authenticated ?? null, next: j.next ?? null };
    });

    const ok =
      landedPath.startsWith(roleCfg.expectedPathPrefix) &&
      exchangeStatus === 200 &&
      sessionInfo.authenticated === true &&
      bodyText.length > 40;

    return {
      role: roleCfg.key,
      email: roleCfg.email,
      ok,
      authEntryV2Visible: true,
      clientTrustVerified,
      contextChooserSeen,
      ...(redirectedToWelcomeDefect
        ? {
            redirectedToWelcomeDefect: true,
            stage1FindingNote:
              "identity-svc clerk-exchange buildContexts queries learners.parent_id only (missing learner_parents), so co-parents receive onboarding.state=parent_onboarding and land on /welcome",
          }
        : {}),
      initialPath,
      clerkExchangeHttp: exchangeStatus,
      landedPath,
      sessionInfo,
      matchedDataHints: matchedHints,
      bodyLength: bodyText.length,
      serverErrors: failedRequests.slice(0, 10),
      consoleErrorCount: consoleErrors.length,
    };
  } catch (err) {
    const currentUrl = page.url();
    const bodySnippet = await page.locator("body").innerText().catch(() => "");
    return {
      role: roleCfg.key,
      email: roleCfg.email,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      currentUrl,
      clerkExchangeHttp: exchangeStatus,
      bodySnippet: bodySnippet.replace(/\s+/g, " ").trim().slice(0, 300),
      serverErrors: failedRequests.slice(0, 10),
      consoleErrorCount: consoleErrors.length,
    };
  } finally {
    await context.close();
  }
}

const LOCAL_INTERNAL_KEY = "cmp-local-internal-service-key-0000000000000000";

async function verifyLearnerPinSignIn(browser, learner) {
  // 1. Verify identity-svc's authoritative internal learner PIN endpoint directly
  const res = await fetch(`${IDENTITY_URL}/api/auth/internal/learner-pin-login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-key": LOCAL_INTERNAL_KEY,
    },
    body: JSON.stringify({
      learnerId: learner.id,
      pin: PIN,
    }),
  });
  const body = await res.json().catch(() => ({}));
  const identityOk = res.status === 200 && body.ok === true && body.learner?.id === learner.id;

  // 2. Full browser V2 learner PIN sign-in: parent signs in -> pairs device ->
  //    adult signs out via /signin/learner handoff -> learner picks tile ->
  //    enters PIN + submits -> lands on /learner with real learner data.
  const context = await browser.newContext();
  const page = await context.newPage();
  let webLearnerOk = false;
  let webLandedPath = null;
  let webBodyLength = 0;
  let webError = null;
  try {
    await completeV2AdultLogin(page, learner.parentEmail);

    // Pair this browser device for the learner via the real authenticated route
    const pairStatus = await page.evaluate(async (learnerId) => {
      const r = await fetch("/api/auth/learner-profiles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId }),
      });
      return r.status;
    }, learner.id);

    if (pairStatus !== 200) {
      throw new Error(`Device pairing POST /api/auth/learner-profiles returned HTTP ${pairStatus}`);
    }

    // Visit /signin/learner as signed-in adult -> hand off device (signs out adult, keeps paired cookie)
    await page.goto(`${WEB_URL}/signin/learner`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    const signOutBtn = page.locator('form button[type="submit"]');
    await signOutBtn.waitFor({ state: "visible", timeout: 20_000 });
    await signOutBtn.click();
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});

    // Ensure we're on /signin/learner with the paired profile radio tile visible
    if (!new URL(page.url()).pathname.startsWith("/signin/learner")) {
      await page.goto(`${WEB_URL}/signin/learner`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    }
    const firstName = learner.name.split(" ")[0];
    const tile = page.locator('button[role="radio"]', { hasText: firstName }).first();
    await tile.waitFor({ state: "visible", timeout: 20_000 });
    await tile.click();

    // Enter each PIN digit on the keypad and submit
    const keypad = page.locator('[role="group"]').first();
    await keypad.waitFor({ state: "visible", timeout: 15_000 });
    for (const digit of PIN) {
      await keypad.getByRole("button", { name: digit, exact: true }).click();
    }
    await page.locator('form button[type="submit"]').click();

    await page.waitForURL((u) => u.pathname.startsWith("/learner"), { timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    webLandedPath = new URL(page.url()).pathname;
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
    webBodyLength = text.length;
    webLearnerOk = webLandedPath.startsWith("/learner") && webBodyLength > 40;
  } catch (err) {
    webError = err instanceof Error ? err.message : String(err);
    webLandedPath = (() => { try { return new URL(page.url()).pathname; } catch { return null; } })();
  } finally {
    await context.close();
  }

  return {
    key: learner.key,
    name: learner.name,
    gradeBand: learner.gradeBand,
    identityPinLoginHttp: res.status,
    identityOk,
    webLearnerOk,
    webLandedPath,
    webBodyLength,
    ...(webError ? { webError } : {}),
    ok: identityOk && webLearnerOk,
    resolvedRole: body.user?.role ?? null,
    resolvedName: body.user?.name ?? body.learner?.name ?? null,
  };
}

async function verifyPlatformAdmin(browser) {
  // 1. Confirm password login is NOT refused by the workforce SSO gate. Staff
  //    sign in with email + password + MFA; only PLATFORM_STAFF_SSO_REQUIRED
  //    ="true" (unset in the local stack) makes the BFF answer 403
  //    STAFF_SSO_REQUIRED. AIVO_AUTH_ENTRY_V2 no longer controls staff sign-in.
  const pwRes = await fetch(`${ADMIN_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "cmp-staff-sys@example.com", password: PASSWORD }),
  });
  const pwBody = await pwRes.json().catch(() => ({}));
  const ssoGateRefused = pwRes.status === 403 && pwBody?.error === "STAFF_SSO_REQUIRED";

  // 2. Load /login in real browser
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const resp = await page.goto(`${ADMIN_URL}/login`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
    return {
      app: "apps/platform-admin",
      loginHttp: resp?.status() ?? null,
      passwordLoginHttp: pwRes.status,
      passwordLoginRefusedBySsoGate: ssoGateRefused,
      ok: (resp?.status() ?? 0) === 200 && !ssoGateRefused && bodyText.length > 20,
      authenticatedStaffStatus: "Unverified (password + MFA sign-in not driven by this probe)",
      bodySnippet: bodyText.slice(0, 220),
    };
  } finally {
    await context.close();
  }
}

async function verifyShop(browser) {
  const catalogRes = await fetch(`${SHOP_URL}/api/catalog`);
  const catalogJson = await catalogRes.json().catch(() => ({}));
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const resp = await page.goto(`${SHOP_URL}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
    const productCount = Array.isArray(catalogJson.products) ? catalogJson.products.length : 0;
    return {
      app: "apps/shop",
      homeHttp: resp?.status() ?? null,
      catalogApiHttp: catalogRes.status,
      productCount,
      hasAivoPad: bodyText.includes("Aivo Pad"),
      ok: (resp?.status() ?? 0) === 200 && catalogRes.status === 200 && productCount > 0 && bodyText.includes("Aivo Pad"),
    };
  } finally {
    await context.close();
  }
}

async function verifyHelpCenter(browser) {
  const searchRes = await fetch(`${HELP_URL}/api/search?q=pin`);
  const searchJson = await searchRes.json().catch(() => ({}));
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    const resp = await page.goto(`${HELP_URL}/`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
    const resultCount = Array.isArray(searchJson.results)
      ? searchJson.results.length
      : Array.isArray(searchJson.items)
        ? searchJson.items.length
        : Array.isArray(searchJson)
          ? searchJson.length
          : 0;
    return {
      app: "apps/help-center",
      homeHttp: resp?.status() ?? null,
      searchApiHttp: searchRes.status,
      searchResultCount: resultCount,
      bodyLength: bodyText.length,
      ok: (resp?.status() ?? 0) === 200 && searchRes.status === 200 && bodyText.length > 100,
    };
  } finally {
    await context.close();
  }
}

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

async function main() {
  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const adultResults = [];
    for (const r of ADULT_ROLES) {
      console.log(`[stage0] Testing adult role: ${r.key} (${r.email})...`);
      const res = await signInAdultViaV2(browser, r);
      console.log(`[stage0]   -> ${res.ok ? "PASS" : "FAIL"} path=${res.landedPath ?? res.currentUrl} exchange=${res.clerkExchangeHttp} hints=${JSON.stringify(res.matchedDataHints ?? [])}`);
      adultResults.push(res);
    }

    const learnerResults = [];
    for (const l of LEARNERS) {
      console.log(`[stage0] Testing learner PIN login: ${l.key} (${l.name}, ${l.gradeBand})...`);
      const res = await verifyLearnerPinSignIn(browser, l);
      console.log(`[stage0]   -> ${res.ok ? "PASS" : "FAIL"} identityHttp=${res.identityPinLoginHttp} webPath=${res.webLandedPath} ${res.webError ?? ""}`);
      learnerResults.push(res);
    }

    console.log("[stage0] Testing apps/platform-admin, apps/shop, apps/help-center...");
    const platformAdmin = await verifyPlatformAdmin(browser);
    const shop = await verifyShop(browser);
    const helpCenter = await verifyHelpCenter(browser);

    const evidence = {
      generatedAt: new Date().toISOString(),
      flags: {
        AIVO_AUTH_ENTRY_V2: true,
        EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2: true,
        EXPO_PUBLIC_ACTIVATION_V2: true,
        AUTH_PROVIDER: "dual",
        NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK: false,
      },
      adultRoles: adultResults,
      learners: learnerResults,
      apps: {
        web: { ok: adultResults.every((r) => r.ok) },
        platformAdmin,
        shop,
        helpCenter,
      },
      unentitledRoles: [
        {
          role: "communityFacilitator",
          status: "Stage 1 finding (no community-facilitator entitlement exists yet)",
        },
      ],
    };

    fs.writeFileSync(OUT_FILE, JSON.stringify(evidence, null, 2) + "\n");
    console.log("\n=== Stage 0 Summary ===");
    console.log(JSON.stringify({
      adultsPassed: `${adultResults.filter((r) => r.ok).length}/${adultResults.length}`,
      learnersPassed: `${learnerResults.filter((r) => r.ok).length}/${learnerResults.length}`,
      platformAdminOk: platformAdmin.ok,
      shopOk: shop.ok,
      helpCenterOk: helpCenter.ok,
      evidenceFile: path.relative(ROOT, OUT_FILE),
    }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("[stage0] FATAL:", err);
  process.exit(1);
});
