#!/usr/bin/env node
/**
 * Local full-stack runner for the AIVO completeness audit (Stage 0–4).
 *
 * Boots the real backend services and web apps against local Docker Postgres
 * and Redis, with launch flags enabled:
 *   AIVO_AUTH_ENTRY_V2=true
 *   AUTH_PROVIDER=dual
 *   NEXT_PUBLIC_AUTH_PROVIDER=dual
 *   NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK=false
 *
 * Reads credentials solely from .env.completeness.local (never printed).
 *
 * Usage:
 *   node scripts/qa/completeness/local-stack.mjs [--only=all|services|web|aux]
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const ENV_FILE = path.join(ROOT, ".env.completeness.local");
const JWT_KEY_DIR = path.join(ROOT, ".local", "jwt-keys");
const LOG_DIR = path.join(ROOT, ".local", "completeness-logs");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required ${path.basename(filePath)} at repo root.`);
  }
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
if (!secrets.CLERK_TEST_PUBLISHABLE_KEY || !secrets.CLERK_TEST_SECRET_KEY || !secrets.CLERK_ISSUER) {
  throw new Error("CLERK_TEST_PUBLISHABLE_KEY, CLERK_TEST_SECRET_KEY, and CLERK_ISSUER must be set.");
}
if (secrets.CLERK_TEST_SECRET_KEY.startsWith("sk_live_") || secrets.CLERK_TEST_PUBLISHABLE_KEY.startsWith("pk_live_")) {
  throw new Error("Refusing to boot local completeness stack with live Clerk keys.");
}

const PG_BASE = process.env.CMP_PG_BASE ?? "postgresql://postgres:test@127.0.0.1:55432";
const SERVICES_DB = `${PG_BASE}/aivo_completeness`;
const WEB_DB = `${PG_BASE}/aivo_completeness_web`;
const REDIS_URL = process.env.CMP_REDIS_URL ?? "redis://127.0.0.1:56379";

const PORTS = {
  web: 3000,
  helpCenter: 3100,
  platformAdmin: 3200,
  shop: 3300,
  identity: 3501,
  family: 3502,
  learning: 3503,
  admin: 3505,
  tutor: 3506,
  billing: 3507,
  reports: 3508,
  engagement: 3509,
  comms: 3510,
  tenant: 3511,
  assessment: 3512,
  statusPage: 3514,
  integration: 3568,
  governance: 3570,
};

const INTERNAL_KEY = "cmp-local-internal-service-key-0000000000000000";
const COOKIE_SECRET = "cmp-local-cookie-secret-for-completeness-audit01";
const AUTH_SECRET = "cmp-local-auth-secret-for-completeness-audit-001";
const privateKey = fs.readFileSync(path.join(JWT_KEY_DIR, "private.pem"), "utf8");
const publicKey = fs.readFileSync(path.join(JWT_KEY_DIR, "public.pem"), "utf8");

fs.mkdirSync(LOG_DIR, { recursive: true });

const children = [];
function shutdown(sig) {
  for (const child of children) {
    try {
      if (child.pid) process.kill(-child.pid, sig);
    } catch {
      try { child.kill(sig); } catch {}
    }
  }
  process.exit(0);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

const tsxBin = path.join(ROOT, "packages", "db", "node_modules", ".bin", "tsx");

function spawnLogged(name, cmd, args, cwd, env) {
  const logFile = fs.createWriteStream(path.join(LOG_DIR, `${name}.log`), { flags: "w" });
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  child.stdout?.pipe(logFile);
  child.stderr?.pipe(logFile);
  child.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`[local-stack] ${name} exited with code ${code} (see .local/completeness-logs/${name}.log)`);
    }
  });
  children.push(child);
  return child;
}

async function waitHttp(url, name, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.status < 500) {
        console.log(`[local-stack] READY ${name} -> ${url} (HTTP ${res.status})`);
        return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  throw new Error(`${name} did not become ready at ${url} within ${timeoutMs}ms`);
}

const commonServiceEnv = {
  NODE_ENV: "development",
  DATABASE_URL: SERVICES_DB,
  REDIS_URL,
  JWT_KEY_DIR,
  JWT_PRIVATE_KEY: privateKey,
  JWT_PUBLIC_KEY: publicKey,
  INTERNAL_SERVICE_TOKEN: INTERNAL_KEY,
  INTERNAL_SERVICE_KEY: INTERNAL_KEY,
  AIVO_INTERNAL_SECRET: INTERNAL_KEY,
  AUTH_SECRET,
  COOKIE_SECRET,
  AIVO_AUTH_ENTRY_V2: "true",
  AUTH_PROVIDER: "dual",
  CLERK_SECRET_KEY: secrets.CLERK_TEST_SECRET_KEY,
  CLERK_ISSUER: secrets.CLERK_ISSUER,
  CLERK_PUBLISHABLE_KEY: secrets.CLERK_TEST_PUBLISHABLE_KEY,
  CLERK_AUTHORIZED_PARTIES: `http://localhost:${PORTS.web},http://127.0.0.1:${PORTS.web}`,
  WEB_BASE_URL: `http://localhost:${PORTS.web}`,
  IDENTITY_SVC_URL: `http://127.0.0.1:${PORTS.identity}`,
  FAMILY_SVC_URL: `http://127.0.0.1:${PORTS.family}`,
  LEARNING_SVC_URL: `http://127.0.0.1:${PORTS.learning}`,
  ADMIN_SVC_URL: `http://127.0.0.1:${PORTS.admin}`,
  TUTOR_SVC_URL: `http://127.0.0.1:${PORTS.tutor}`,
  BILLING_SVC_URL: `http://127.0.0.1:${PORTS.billing}`,
  REPORTS_SVC_URL: `http://127.0.0.1:${PORTS.reports}`,
  ENGAGEMENT_SVC_URL: `http://127.0.0.1:${PORTS.engagement}`,
  COMMS_SVC_URL: `http://127.0.0.1:${PORTS.comms}`,
  TENANT_SVC_URL: `http://127.0.0.1:${PORTS.tenant}`,
  ASSESSMENT_SVC_URL: `http://127.0.0.1:${PORTS.assessment}`,
  STATUS_PAGE_SVC_URL: `http://127.0.0.1:${PORTS.statusPage}`,
  INTEGRATION_SVC_URL: `http://127.0.0.1:${PORTS.integration}`,
  DATA_GOVERNANCE_SVC_URL: `http://127.0.0.1:${PORTS.governance}`,
  EMAIL_OUTBOX_WORKER_DISABLED: "1",
};

const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? "all";

async function main() {
  const startServices = onlyArg === "all" || onlyArg === "services";
  const startWeb = onlyArg === "all" || onlyArg === "web";
  const startAux = onlyArg === "all" || onlyArg === "aux";

  if (startServices) {
    const services = [
      ["identity-svc", "services/identity-svc/src/index.ts", PORTS.identity],
      ["family-svc", "services/family-svc/src/index.ts", PORTS.family],
      ["learning-svc", "services/learning-svc/src/index.ts", PORTS.learning],
      ["admin-svc", "services/admin-svc/src/index.ts", PORTS.admin],
      ["tutor-svc", "services/tutor-svc/src/index.ts", PORTS.tutor],
      ["billing-svc", "services/billing-svc/src/index.ts", PORTS.billing],
      ["reports-svc", "services/reports-svc/src/index.ts", PORTS.reports],
      ["engagement-svc", "services/engagement-svc/src/index.ts", PORTS.engagement],
      ["comms-svc", "services/comms-svc/src/index.ts", PORTS.comms],
      ["tenant-svc", "services/tenant-svc/src/index.ts", PORTS.tenant],
      ["assessment-svc", "services/assessment-svc/src/index.ts", PORTS.assessment],
      ["status-page-svc", "services/status-page-svc/src/index.ts", PORTS.statusPage],
      ["integration-svc", "services/integration-svc/src/index.ts", PORTS.integration],
      ["data-governance-svc", "services/data-governance-svc/src/index.ts", PORTS.governance],
    ];
    for (const [name, entry, port] of services) {
      spawnLogged(name, tsxBin, [path.join(ROOT, entry)], ROOT, {
        ...commonServiceEnv,
        PORT: String(port),
      });
    }
    await Promise.all(
      services.map(([name, , port]) => waitHttp(`http://127.0.0.1:${port}/health`, name, 180_000)),
    );
  }

  if (startWeb) {
    const webReq = createRequire(path.join(ROOT, "apps", "web", "package.json"));
    const nextBin = webReq.resolve("next/dist/bin/next");
    spawnLogged("web", process.execPath, [nextBin, "start", "-p", String(PORTS.web)], path.join(ROOT, "apps", "web"), {
      ...commonServiceEnv,
      NODE_ENV: "production",
      NEXT_BUILD_TARGET: "server",
      DATABASE_URL: WEB_DB,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_AUTH_PROVIDER: "dual",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: secrets.CLERK_TEST_PUBLISHABLE_KEY,
      NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK: "false",
      NEXT_PUBLIC_APP_URL: `http://localhost:${PORTS.web}`,
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORTS.web}`,
      CLERK_SECRET_KEY: secrets.CLERK_TEST_SECRET_KEY,
    });
    await waitHttp(`http://localhost:${PORTS.web}/api/health`, "apps/web", 120_000);
  }

  if (startAux) {
    const auxApps = [
      {
        name: "help-center",
        dir: path.join(ROOT, "apps", "help-center"),
        port: PORTS.helpCenter,
        health: "/api/health",
        extraEnv: {
          DATABASE_URL: SERVICES_DB,
          STATUS_PAGE_SVC_URL: `http://127.0.0.1:${PORTS.statusPage}`,
        },
      },
      {
        name: "platform-admin",
        dir: path.join(ROOT, "apps", "platform-admin"),
        port: PORTS.platformAdmin,
        health: "/login",
        extraEnv: {
          ALLOWED_HOSTS: "localhost,localhost:3200,127.0.0.1,127.0.0.1:3200",
          AIVO_AUTH_ENTRY_V2: "true",
        },
      },
      {
        name: "shop",
        dir: path.join(ROOT, "apps", "shop"),
        port: PORTS.shop,
        health: "/api/health",
        extraEnv: {
          PGSSLMODE: "disable",
          DATABASE_URL: SERVICES_DB,
        },
      },
    ];
    for (const app of auxApps) {
      const standaloneAppDir = path.join(app.dir, ".next", "standalone", "apps", app.name);
      const standaloneServer = path.join(standaloneAppDir, "server.js");
      if (fs.existsSync(standaloneServer)) {
        // Ensure static assets and public dir are linked for standalone mode
        const targetStatic = path.join(standaloneAppDir, ".next", "static");
        const srcStatic = path.join(app.dir, ".next", "static");
        if (fs.existsSync(srcStatic) && !fs.existsSync(targetStatic)) {
          fs.symlinkSync(srcStatic, targetStatic, "dir");
        }
        const targetPublic = path.join(standaloneAppDir, "public");
        const srcPublic = path.join(app.dir, "public");
        if (fs.existsSync(srcPublic) && !fs.existsSync(targetPublic)) {
          fs.symlinkSync(srcPublic, targetPublic, "dir");
        }
        spawnLogged(app.name, process.execPath, [standaloneServer], standaloneAppDir, {
          ...commonServiceEnv,
          NODE_ENV: "production",
          NEXT_TELEMETRY_DISABLED: "1",
          HOSTNAME: "127.0.0.1",
          PORT: String(app.port),
          ...app.extraEnv,
        });
      } else {
        const appReq = createRequire(path.join(app.dir, "package.json"));
        const nextBin = appReq.resolve("next/dist/bin/next");
        spawnLogged(
          app.name,
          process.execPath,
          [nextBin, "start", "-p", String(app.port), "-H", "127.0.0.1"],
          app.dir,
          {
            ...commonServiceEnv,
            NODE_ENV: "production",
            NEXT_TELEMETRY_DISABLED: "1",
            ...app.extraEnv,
          },
        );
      }
    }
    await Promise.all(
      auxApps.map((a) => waitHttp(`http://127.0.0.1:${a.port}${a.health}`, `apps/${a.name}`, 180_000)),
    );
  }

  console.log("COMPLETENESS_LOCAL_STACK_READY");
}

main().catch((err) => {
  console.error("[local-stack] FATAL:", err instanceof Error ? err.message : String(err));
  shutdown("SIGTERM");
});
