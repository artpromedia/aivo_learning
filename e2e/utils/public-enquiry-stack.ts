import { spawn, type ChildProcess } from "node:child_process";
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { allocatePorts } from "./ports.ts";
import type { PlaneAccount, PlaneRole } from "./plane-session.ts";

/**
 * The repository root. Playwright loads utils/ as CommonJS, where __dirname
 * is set; node --test (utils/*.test.ts) loads it as an ES module, where it is
 * not, so the module never reads it at load time and the unit tests pass a
 * root of their own.
 */
function defaultRepoRoot(): string {
  if (typeof __dirname !== "string") {
    throw new Error("public-enquiry-stack: no __dirname in this module system; pass the repository root");
  }
  return path.resolve(__dirname, "..", "..");
}

export interface CrmDelivery {
  raw: string;
  headers: IncomingHttpHeaders;
  body: { event: string; lead: { id: string; email: string; type: string; source: string } };
}

interface RunningProcess {
  output(): string;
  stop(): Promise<void>;
}

async function startProcess(
  label: string,
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  readyUrl: string,
): Promise<RunningProcess> {
  const child: ChildProcess = spawn(process.execPath, args, {
    cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  let spawnError: Error | undefined;
  child.once("error", (err) => { spawnError = err; });
  const keep = (chunk: Buffer) => { output = (output + chunk.toString()).slice(-16_000); };
  child.stdout?.on("data", keep);
  child.stderr?.on("data", keep);
  let stopping: Promise<void> | undefined;
  const stop = () => {
    stopping ??= new Promise<void>((resolve, reject) => {
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
        resolve();
        return;
      }
      const pid = child.pid;
      const signal = (value: NodeJS.Signals) => {
        try {
          process.kill(-pid, value);
        } catch (err) {
          if (!(err instanceof Error && "code" in err && err.code === "ESRCH")) reject(err);
        }
      };
      const timer = setTimeout(() => signal("SIGKILL"), 5_000);
      child.once("exit", () => { clearTimeout(timer); resolve(); });
      signal("SIGTERM");
    });
    return stopping;
  };
  let lastFailure = "not listening";
  const deadline = Date.now() + 240_000;
  try {
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new Error(`${label} exited before readiness:\n${output}`);
      }
      try {
        const response = await fetch(readyUrl, { signal: AbortSignal.timeout(5_000) });
        if (response.status === 200) return { output: () => output, stop };
        lastFailure = `HTTP ${response.status}`;
      } catch (err) {
        lastFailure = String(err);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`${label} did not become ready (${lastFailure}):\n${output}`);
  } catch (err) {
    await stop();
    throw err;
  }
}

export interface PublicEnquiryStack {
  webUrl: string;
  platformUrl: string;
  adminUrl: string;
  crmSecret: string;
  internalSecret: string;
  deliveries: CrmDelivery[];
  logs(): string;
  /**
   * Sign in a platform operator for real: a users row with the role and no
   * tenant, a live sessions row, and an identity-shaped access token naming
   * that session, signed with the stack's key. admin-svc rechecks every
   * access token against the identity store, so a platform token without a
   * real session is refused.
   */
  signInOperator(role?: PlaneRole): Promise<PlaneAccount>;
  stopComms(): Promise<void>;
  stop(): Promise<void>;
}

function signAccessToken(privateKeyPem: string, claims: Record<string, unknown>): string {
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v), "utf8").toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const input = `${b64({ alg: "RS256" })}.${b64({ ...claims, iss: "aivo:identity-svc", iat: now, exp: now + 15 * 60 })}`;
  return `${input}.${sign("sha256", Buffer.from(input), createPrivateKey(privateKeyPem)).toString("base64url")}`;
}

/**
 * The web app's `next dev` server does not fit a CI runner (7.9 GB of
 * memory): compiling the enquiry pages and the BFF drove its next-server
 * process to 8.06 GB RSS under a 4 GB heap ceiling, and the kernel killed it
 * mid-journey (measured 2026-11-15; ci.yml real-service-journeys has the
 * numbers). V8's heap flag does not bound webpack's dev compile memory. With
 * E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR set, the web app runs `next start` on a
 * production build made earlier (in apps/web, with NEXT_DIST_DIR set to that
 * directory), which CI makes in its own step before this journey. CI must
 * use it: a dev fallback there would only move the kill.
 */
export const PRODUCTION_WEB_NODE_OPTIONS = "--max-old-space-size=2048";

export function prebuiltWebDistDir(
  env: NodeJS.ProcessEnv = process.env,
  repoRoot: string = defaultRepoRoot(),
): string | undefined {
  const dir = env.E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR?.trim();
  if (!dir) {
    if (env.CI === "true") {
      throw new Error("CI must run the public enquiry journey against a production web build: set E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR (the web dev server alone exceeds the runner's memory).");
    }
    return undefined;
  }
  if (path.isAbsolute(dir) || dir.split(/[\\/]/).includes("..")) {
    throw new Error("E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR names a directory inside apps/web, such as .next.");
  }
  if (!existsSync(path.join(repoRoot, "apps/web", dir, "BUILD_ID"))) {
    throw new Error(`apps/web/${dir} holds no production build (no BUILD_ID); run next build with NEXT_DIST_DIR=${dir} first.`);
  }
  return dir;
}

/**
 * The Redis server the production web build needs. A production build's rate
 * limiter fails closed without a shared store, so a build with no Redis URL
 * is refused here instead of failing every enquiry later. The dev server
 * needs none.
 */
export function webRedisUrlFor(webBuild: string | undefined, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const url = env.E2E_PUBLIC_ENQUIRY_REDIS_URL?.trim();
  if (webBuild && !url) {
    throw new Error("E2E_PUBLIC_ENQUIRY_REDIS_URL must name a Redis server: the production web build's rate limiter fails closed without one. This journey never skips.");
  }
  return url || undefined;
}

export async function startPublicEnquiryStack(): Promise<PublicEnquiryStack> {
  const repoRoot = defaultRepoRoot();
  const databaseUrl = process.env.E2E_PUBLIC_ENQUIRY_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("E2E_PUBLIC_ENQUIRY_DATABASE_URL must name a migrated, disposable local Postgres database; this journey never skips.");
  }
  const parsed = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) ||
      !["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) {
    throw new Error("The public enquiry browser harness only accepts a disposable loopback Postgres database.");
  }
  for (const app of ["web", "platform-admin"]) {
    if (!existsSync(path.join(repoRoot, "apps", app, "node_modules/next/dist/bin/next"))) {
      throw new Error(`apps/${app} dependencies are missing; install the lockfile-pinned workspace before running this journey.`);
    }
  }
  const webBuild = prebuiltWebDistDir(process.env, repoRoot);
  const webRedisUrl = webRedisUrlFor(webBuild);
  const ports = await allocatePorts(["web", "platform", "comms", "admin"]);
  const webUrl = `http://127.0.0.1:${ports.web}`;
  const platformUrl = `http://127.0.0.1:${ports.platform}`;
  const commsUrl = `http://127.0.0.1:${ports.comms}`;
  const adminUrl = `http://127.0.0.1:${ports.admin}`;
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const crmSecret = randomBytes(32).toString("hex");
  const internalSecret = randomBytes(32).toString("hex");
  const temp = mkdtempSync(path.join(os.tmpdir(), "aivo-public-enquiry-"));
  const distDir = `.next-public-enquiry-${randomUUID()}`;
  const tsconfigName = `tsconfig.public-enquiry-${randomUUID()}.json`;
  const deliveries: CrmDelivery[] = [];
  const processes: RunningProcess[] = [];
  // The workspace's postgres driver (the e2e package installs no database client).
  const postgres = createRequire(path.join(repoRoot, "packages/db/package.json"))("postgres");
  const sqlClient = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  const operators: string[] = [];
  const signInOperator = async (role: PlaneRole = "PLATFORM_ADMIN"): Promise<PlaneAccount> => {
    const userId = randomUUID();
    const sid = randomUUID();
    const email = `operator-${userId}@aivo.internal`;
    await sqlClient`INSERT INTO users (id, tenant_id, name, role, email, email_verified)
                    VALUES (${userId}, NULL, ${`${role} Journey`}, ${role}, ${email}, true)`;
    operators.push(userId);
    await sqlClient`INSERT INTO sessions (id, user_id, refresh_token, expires_at, provider, authenticated_at)
                    VALUES (${sid}, ${userId}, ${createHash("sha256").update(randomUUID()).digest("hex")},
                            now() + interval '1 hour', 'e2e-fixture', now())`;
    const accessToken = signAccessToken(privateKey, {
      sub: userId, role, availableRoles: [role], email, token_use: "access", sid, amr: ["pwd", "mfa"], acr: "aal2",
    });
    return { userId, email, accessToken };
  };
  const crm = createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/crm/leads") {
      res.writeHead(404).end();
      return;
    }
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => { raw += chunk; });
    req.on("end", () => {
      try {
        const body = JSON.parse(raw) as CrmDelivery["body"];
        deliveries.push({ raw, headers: req.headers, body });
        res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
      } catch (err) {
        console.error("The test CRM received invalid JSON", err);
        res.writeHead(400).end();
      }
    });
  });
  const stop = async () => {
    const outcomes = await Promise.allSettled([
      ...processes.map((p) => p.stop()),
      (async () => {
        if (operators.length > 0) {
          await sqlClient`DELETE FROM sessions WHERE user_id = ANY(${operators}::uuid[])`;
          await sqlClient`DELETE FROM users WHERE id = ANY(${operators}::uuid[])`;
        }
        await sqlClient.end({ timeout: 5 });
      })(),
    ]);
    if (crm.listening) {
      await new Promise<void>((resolve, reject) => crm.close((err) => err ? reject(err) : resolve()));
    }
    const failures = outcomes.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failures.length) throw new AggregateError(failures.map((r) => r.reason), "Failed to stop the enquiry stack");
    rmSync(temp, { recursive: true, force: true });
    for (const app of ["web", "platform-admin"]) {
      rmSync(path.join(repoRoot, "apps", app, distDir), { recursive: true, force: true });
      rmSync(path.join(repoRoot, "apps", app, tsconfigName), { force: true });
    }
  };
  try {
    await new Promise<void>((resolve, reject) => {
      crm.once("error", reject);
      crm.listen(0, "127.0.0.1", resolve);
    });
    const crmUrl = `http://127.0.0.1:${(crm.address() as AddressInfo).port}/crm/leads`;
    const serviceEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: databaseUrl,
      JWT_PRIVATE_KEY: privateKey,
      JWT_PUBLIC_KEY: publicKey,
      AIVO_INTERNAL_SECRET: internalSecret,
      INTERNAL_SERVICE_KEY: internalSecret,
      EMAIL_OUTBOX_WORKER_DISABLED: "1",
      COMMS_SVC_URL: commsUrl,
      CRM_WEBHOOK_URL: crmUrl,
      CRM_WEBHOOK_SECRET: crmSecret,
    };
    delete serviceEnv.NATS_URL;
    const comms = await startProcess("comms-svc", path.join(repoRoot, "services/comms-svc"),
      ["--import", "tsx", "src/index.ts"], { ...serviceEnv, PORT: String(ports.comms) }, `${commsUrl}/health`);
    processes.push(comms);
    processes.push(await startProcess("admin-svc", path.join(repoRoot, "services/admin-svc"),
      ["--import", "tsx", "src/index.ts"], { ...serviceEnv, PORT: String(ports.admin) }, `${adminUrl}/health`));
    const nextEnv: NodeJS.ProcessEnv = {
      ...serviceEnv,
      NODE_ENV: "development",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_DIST_DIR: distDir,
      NEXT_TSCONFIG_PATH: tsconfigName,
      NEXT_PUBLIC_PLATFORM_FIXTURES: "false",
      CF_ACCESS_ENFORCE: "false",
      PLATFORM_ADMIN_ALLOWED_HOSTS: `127.0.0.1:${ports.platform}`,
      ADMIN_SVC_URL: adminUrl,
      PGLITE_DATA_DIR: path.join(temp, "web-db"),
      // Next dev restarts at 80% of its heap limit; 3 GB restarted mid-enquiry.
      NODE_OPTIONS: "--max-old-space-size=4096",
      TZ: "UTC",
    };
    delete nextEnv.DATABASE_URL;
    for (const [app, port, url, ready] of [
      ["web", ports.web, webUrl, "/institutions/discovery"],
      ["platform-admin", ports.platform, platformUrl, "/api/health"],
    ] as const) {
      const appRoot = path.join(repoRoot, "apps", app);
      if (app === "web" && webBuild) {
        // `next start` on the production build the caller made. Its memory is
        // the runtime's alone; the compile happened in an earlier process.
        processes.push(await startProcess(app, appRoot,
          ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
          {
            ...nextEnv,
            NODE_ENV: "production",
            NEXT_DIST_DIR: webBuild,
            NODE_OPTIONS: PRODUCTION_WEB_NODE_OPTIONS,
            // Production rate limiting requires the shared store and fails closed without it.
            REDIS_URL: webRedisUrl,
          },
          `${url}${ready}`));
        continue;
      }
      writeFileSync(path.join(appRoot, tsconfigName), readFileSync(path.join(appRoot, "tsconfig.json")));
      processes.push(await startProcess(app, appRoot,
        ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)],
        nextEnv, `${url}${ready}`));
    }
    // Compile the lazy dev handler without writing a lead or spending the form's real deadline.
    const enquiryReady = await fetch(`${webUrl}/api/marketing/enquiry`, {
      method: "GET",
      signal: AbortSignal.timeout(120_000),
    });
    if (enquiryReady.status !== 405) {
      throw new Error(`Public enquiry BFF readiness expected GET 405, received ${enquiryReady.status}`);
    }
    return {
      webUrl, platformUrl, adminUrl, crmSecret, internalSecret, deliveries,
      logs: () => processes.map((p) => p.output()).join("\n"),
      signInOperator,
      stopComms: () => comms.stop(),
      stop,
    };
  } catch (err) {
    await stop();
    throw err;
  }
}
