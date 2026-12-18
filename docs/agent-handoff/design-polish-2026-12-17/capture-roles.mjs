// Capture signed-in screens for each role against a LOCAL web app (SHARED-BRIEF, "Seeing a role locally").
//
//   node docs/agent-handoff/design-polish-2026-12-17/capture-roles.mjs <pages.json> [outDir]
//
// pages.json is a list of { "actor": "<role key below>", "path": "/teacher" }.
// Env: BASE (default http://127.0.0.1:3000), WIDTHS (default "390,834,1440").
// The session cookie is signed with the development secret, as e2e/utils/session.ts does,
// and carries tenantId "tenant-demo" so the per-organisation design switches resolve.
// It refuses any non-local BASE: agents never run against staging or production (rule 3).
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const BASE = process.env.BASE ?? "http://127.0.0.1:3000";
const host = new URL(BASE).hostname;
if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
  console.error(`Refusing ${BASE}: this script runs against a local app only.`);
  process.exit(2);
}

const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";
const TENANT = "tenant-demo";
const ACTORS = {
  anon: null,
  learner: { userId: "liam", role: "learner", name: "Liam" },
  parent: { userId: "ppl-sarah", role: "parent", name: "Sarah Chen" },
  caregiver: { userId: "ppl-lee", role: "caregiver", name: "Jordan Lee" },
  teacher: { userId: "ppl-alvarez", role: "teacher", name: "Ms. Alvarez" },
  therapist: { userId: "ppl-reyes", role: "therapist", name: "Dr. Reyes" },
  case_manager: { userId: "cm-local", role: "case_manager", name: "Casey Morgan" },
  counselor: { userId: "co-local", role: "counselor", name: "Jamie Lane" },
  paraprofessional: { userId: "para-local", role: "paraprofessional", name: "Pat Rivera" },
  facilitator: { userId: "fac-local", role: "community_facilitator", name: "Robin Fox" },
  district_admin: { userId: "ppl-okafor", role: "district_admin", name: "Dr. Okafor" },
  school_admin: { userId: "school-local", role: "school_admin", name: "Sam Ortiz" },
  sped_lead: { userId: "sped-local", role: "sped_lead", name: "Riley Park" },
  sponsor_admin: { userId: "sponsor-local", role: "sponsor_admin", name: "Avery Grant" },
  platform_admin: { userId: "admin-local", role: "platform_admin", name: "Ops Admin", noTenant: true },
};

function seal(payload) {
  const h = Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url");
  const b = Buffer.from(JSON.stringify({ s: payload, iat: Math.floor(Date.now() / 1000) })).toString("base64url");
  return `${h}.${b}.${createHmac("sha256", DEV_SECRET).update(`${h}.${b}`).digest("base64url")}`;
}

async function loadChromium() {
  // ESM import first; then CommonJS require, which also honours NODE_PATH and the e2e package.
  const require = createRequire(import.meta.url);
  for (const mod of ["playwright", "@playwright/test"]) {
    try {
      return (await import(mod)).chromium;
    } catch {
      // fall through to require
    }
    for (const from of [undefined, path.resolve("e2e/package.json")]) {
      try {
        return (from ? createRequire(from) : require)(mod).chromium;
      } catch {
        // try the next location
      }
    }
  }
  console.error("Install Playwright (the e2e package has @playwright/test) to run this script.");
  process.exit(2);
}

const [pagesFile, outDir = "design-polish-captures"] = process.argv.slice(2);
if (!pagesFile) {
  console.error("Usage: capture-roles.mjs <pages.json> [outDir]");
  process.exit(2);
}
const pages = JSON.parse(readFileSync(pagesFile, "utf8"));
const widths = (process.env.WIDTHS ?? "390,834,1440").split(",").map(Number);
mkdirSync(outDir, { recursive: true });

const chromium = await loadChromium();
const browser = await chromium.launch();
const results = [];
for (const item of pages) {
  if (!(item.actor in ACTORS)) throw new Error(`Unknown actor ${item.actor}`);
  const actor = ACTORS[item.actor];
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 } });
    if (actor) {
      const { noTenant, ...session } = actor;
      const value = seal(noTenant ? session : { ...session, tenantId: TENANT });
      await context.addCookies([{ name: "aivo_session", value, url: BASE, httpOnly: true, sameSite: "Lax" }]);
    }
    const page = await context.newPage();
    const slug = item.path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "root";
    const name = `${item.actor}--${slug}--${width}`;
    try {
      const response = await page.goto(BASE + item.path, { waitUntil: "load", timeout: 240_000 });
      await page.waitForTimeout(item.wait ?? 2500);
      await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
      const h1 = await page.locator("h1").allInnerTexts();
      results.push({ name, status: response?.status(), url: page.url().replace(BASE, ""), h1 });
    } catch (error) {
      results.push({ name, error: String(error).slice(0, 300) });
    }
    await context.close();
  }
}
await browser.close();
writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
console.log(`${results.length} captures in ${outDir}`);
