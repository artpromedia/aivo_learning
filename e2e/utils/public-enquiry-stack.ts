import { spawn, type ChildProcess } from "node:child_process";
import { generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { allocatePorts } from "./ports";

const repoRoot = path.resolve(__dirname, "..", "..");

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
  stopComms(): Promise<void>;
  stop(): Promise<void>;
}

export async function startPublicEnquiryStack(): Promise<PublicEnquiryStack> {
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
    const outcomes = await Promise.allSettled(processes.map((p) => p.stop()));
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
      stopComms: () => comms.stop(),
      stop,
    };
  } catch (err) {
    await stop();
    throw err;
  }
}
