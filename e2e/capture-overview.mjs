// One-off screenshot capture for the command-center handoff report (not a test).
// Usage: node capture-overview.mjs <outDir> — expects the plane harness servers
// (3200 fixtures, 3201 degraded) to be running. Session minting mirrors
// utils/plane-session.ts (dev cookie secret fallback).
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

const outDir = process.argv[2] ?? "./overview-shots";
mkdirSync(outDir, { recursive: true });

const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";
const PLACEHOLDERS = new Set(["dev-secret", "changeme", "placeholder"]);
function signingKey() {
  const k = process.env.COOKIE_SECRET || process.env.AUTH_SECRET || "";
  return !k || PLACEHOLDERS.has(k) ? DEV_SECRET : k;
}
const b64u = (buf) => Buffer.from(buf).toString("base64url");
function mintPlaneSession(role) {
  const payload = {
    s: {
      userId: `plane-e2e-${role.toLowerCase()}`,
      role,
      tenantId: null,
      email: `${role.toLowerCase()}@aivolearning.com`,
      name: `${role} Journey`,
      audience: process.env.PLATFORM_SESSION_AUDIENCE || "aivo:platform-admin",
      issuer: process.env.PLATFORM_SESSION_ISSUER || "aivo:identity-svc",
      mfa: true,
      assuranceLevel: "aal2",
      issuedAt: new Date().toISOString(),
    },
    iat: Math.floor(Date.now() / 1000),
  };
  const head = b64u(JSON.stringify({ alg: "HS256" }));
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", signingKey()).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}

const SHOTS = [
  { role: "PLATFORM_ADMIN", width: 1440, height: 1200, url: "http://127.0.0.1:3200", name: "super-1440" },
  { role: "FINANCE", width: 1440, height: 1200, url: "http://127.0.0.1:3200", name: "finance-1440" },
  { role: "SECURITY", width: 1440, height: 1200, url: "http://127.0.0.1:3200", name: "security-1440" },
  { role: "DEVOPS", width: 1100, height: 1100, url: "http://127.0.0.1:3200", name: "devops-1100-rail" },
  { role: "SUPPORT", width: 800, height: 1100, url: "http://127.0.0.1:3200", name: "support-800-drawer" },
  { role: "PLATFORM_ADMIN", width: 1440, height: 1200, url: "http://127.0.0.1:3201", name: "super-1440-degraded" },
];

const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
for (const shot of SHOTS) {
  const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height } });
  await context.addCookies([
    { name: "aivo_platform_session", value: mintPlaneSession(shot.role), url: shot.url, httpOnly: true, sameSite: "Strict" },
  ]);
  const page = await context.newPage();
  await page.goto(`${shot.url}/platform`, { waitUntil: "load" });
  await page.getByRole("heading", { name: "Needs attention" }).waitFor({ timeout: 60000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, `${shot.name}.png`), fullPage: true });
  console.log(`captured ${shot.name}`);
  await context.close();
}
await browser.close();
