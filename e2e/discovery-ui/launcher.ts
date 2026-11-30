import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDatabase } from "../../packages/db/src/cert-stack-helpers.js";
import { startBaselineStack } from "../utils/baseline-stack/client";

const E2E_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(E2E_DIR, "..");
const WEB_DIR = path.join(ROOT, "apps/web");
const JWT_KEY_DIR = path.join(ROOT, ".local/jwt-keys");
const WEB_DB = "aivo_e2e_discovery_ui_web";
const COOKIE_SECRET = "fd2-discovery-ui-real-services-cookie-secret";

function prepareStandaloneWeb(): string {
  const root = path.join(WEB_DIR, ".next/standalone");
  const appDir = path.join(root, "apps/web");
  const copies: Array<[string, string]> = [
    [path.join(WEB_DIR, ".next/static"), path.join(appDir, ".next/static")],
    [path.join(WEB_DIR, "public"), path.join(appDir, "public")],
    [path.join(WEB_DIR, "src/server/db/migrations"), path.join(appDir, "src/server/db/migrations")],
    [path.join(WEB_DIR, "src/content"), path.join(appDir, "src/content")],
    [path.join(ROOT, "scripts/release"), path.join(root, "scripts/release")],
    [path.join(ROOT, "scripts/ci"), path.join(root, "scripts/ci")],
    [
      path.join(ROOT, "apps/mobile/scripts/e2e-test-plan.mjs"),
      path.join(root, "apps/mobile/scripts/e2e-test-plan.mjs"),
    ],
  ];
  for (const [source, destination] of copies) {
    if (!existsSync(source)) continue;
    mkdirSync(path.dirname(destination), { recursive: true });
    cpSync(source, destination, { recursive: true, force: true });
  }
  if (!existsSync(path.join(root, "apps/web/server.js"))) {
    throw new Error("standalone apps/web/server.js was not produced by the production build");
  }
  return root;
}

async function availablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate web port");
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function privateKeyFrom(dir: string): string {
  const preferred = ["private.pem", "jwt-private.pem", "private.key", "jwt_private.pem"];
  const candidate = [...preferred, ...readdirSync(dir)].find((name) =>
    existsSync(path.join(dir, name)) && /private.*\.(pem|key)$/i.test(name),
  );
  if (!candidate) throw new Error(`No JWT private key found in ${dir}`);
  return readFileSync(path.join(dir, candidate), "utf8");
}

async function waitForHealth(url: string, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`next start exited early (${child.exitCode})`);
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
    } catch {
      // The production server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Production web did not become healthy at ${url}/api/health`);
}

async function stopChild(child: ChildProcess | undefined): Promise<void> {
  if (!child || child.exitCode !== null) return;
  try {
    if (child.pid) process.kill(-child.pid, "SIGTERM");
    else child.kill("SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
      resolve();
    }, 5_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function main(): Promise<void> {
  let stack: Awaited<ReturnType<typeof startBaselineStack>> | undefined;
  let web: ChildProcess | undefined;
  try {
    stack = await startBaselineStack({
      goldenJourney: true,
      // identity-svc stays OUT of this lane on purpose: with it configured,
      // the parent assessment's education-context projection applies the
      // family's schooling answers ("Home", "Not currently connected") and
      // clears learners.school_id — which the proctoring journey's seeded
      // campus enrollment depends on. Without IDENTITY_SVC_URL the web skips
      // that projection (service_unconfigured), as this lane always has.
      // The human-review-approved K-12 bank: the generated discovery player's
      // engine (reviewed_bank item mode) needs its blueprint coverage at every
      // grade band — the 12-item v1 bank cannot serve a discovery visit.
      extraEnv: { JWT_KEY_DIR, E2E_BANK: "v2" },
    });
    const pgBase = new URL(stack.databaseUrl);
    pgBase.pathname = "";
    const pgBaseUrl = pgBase.toString().replace(/\/$/, "");
    await ensureDatabase(pgBaseUrl, WEB_DB);
    const webDatabaseUrl = new URL(stack.databaseUrl);
    webDatabaseUrl.pathname = `/${WEB_DB}`;
    const port = await availablePort();
    const webUrl = `http://127.0.0.1:${port}`;
    const distDir = process.env.NEXT_DIST_DIR?.trim();
    const webEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      COOKIE_SECRET,
      AUTH_SECRET: COOKIE_SECRET,
      JWT_PRIVATE_KEY: privateKeyFrom(JWT_KEY_DIR),
      DATABASE_URL: webDatabaseUrl.toString(),
      INTERNAL_SERVICE_TOKEN: stack.internalToken,
      ASSESSMENT_SVC_URL: stack.assessmentUrl,
      FAMILY_SVC_URL: stack.familyUrl,
      DATA_GOVERNANCE_SVC_URL: stack.dgovUrl,
      COMMS_SVC_URL: stack.commsUrl,
      BRAIN_SVC_URL: stack.brainUrl,
      ...(stack.learningUrl ? { LEARNING_SVC_URL: stack.learningUrl } : {}),
      ...(stack.recommendationUrl ? { RECOMMENDATION_SVC_URL: stack.recommendationUrl } : {}),
      ...(stack.identityUrl ? { IDENTITY_SVC_URL: stack.identityUrl } : {}),
      NEXT_TELEMETRY_DISABLED: "1",
      // The web app's own worker retries a held adult-instrument delivery.
      // Its shortest interval keeps the "syncing, then counted" journey
      // inside a minute; the retry backoff itself is the production 30 s.
      IEP_WORKER_INTERVAL_MS: "10000",
    };
    if (distDir && existsSync(path.join(WEB_DIR, distDir, "BUILD_ID"))) {
      const { createRequire } = await import("node:module");
      const webRequire = createRequire(path.join(WEB_DIR, "package.json"));
      const nextBin = webRequire.resolve("next/dist/bin/next");
      web = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
        cwd: WEB_DIR,
        stdio: "inherit",
        detached: true,
        env: { ...webEnv, NEXT_DIST_DIR: distDir },
      });
    } else {
      const standaloneRoot = prepareStandaloneWeb();
      web = spawn(process.execPath, ["apps/web/server.js"], {
        cwd: standaloneRoot,
        stdio: "inherit",
        detached: true,
        env: webEnv,
      });
    }
    await waitForHealth(webUrl, web);
    console.log("[discovery-ui] production web healthy; its own migrations applied by /api/health");
    const testProcess = spawn(
      path.join(E2E_DIR, "node_modules/.bin/playwright"),
      [
        "test",
        "--config",
        // The LJ acceptance journeys reuse this stack with their own config.
        process.env.DISCOVERY_UI_PLAYWRIGHT_CONFIG ?? "playwright.discovery-ui.config.ts",
        // Local iteration only: run the journeys whose title matches. The lane
        // script still enforces its floor, so a filtered run cannot pass as
        // the lane unless DISCOVERY_UI_MIN_PASSED is lowered on purpose.
        ...(process.env.DISCOVERY_UI_GREP ? ["--grep", process.env.DISCOVERY_UI_GREP] : []),
      ],
      {
        cwd: E2E_DIR,
        stdio: "inherit",
        env: {
          ...process.env,
          E2E_BASELINE_STACK: "1",
          DISCOVERY_UI_WEB_URL: webUrl,
          DISCOVERY_UI_RUNTIME_JSON: JSON.stringify({
            webUrl,
            cookieSecret: COOKIE_SECRET,
            stack: {
              assessmentUrl: stack.assessmentUrl,
              familyUrl: stack.familyUrl,
              dgovUrl: stack.dgovUrl,
              commsUrl: stack.commsUrl,
              brainUrl: stack.brainUrl,
              learningUrl: stack.learningUrl,
              recommendationUrl: stack.recommendationUrl,
              engagementUrl: stack.engagementUrl,
              identityUrl: stack.identityUrl,
              sidecarUrl: stack.sidecarUrl,
              databaseUrl: stack.databaseUrl,
              internalToken: stack.internalToken,
            },
          }),
        },
      },
    );
    const status = await new Promise<number>((resolve, reject) => {
      testProcess.once("error", reject);
      testProcess.once("exit", (code) => resolve(code ?? 1));
    });
    if (status !== 0) process.exitCode = status;
  } finally {
    await stopChild(web);
    await stack?.stop();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
