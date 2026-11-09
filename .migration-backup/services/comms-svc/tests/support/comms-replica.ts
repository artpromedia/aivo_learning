/**
 * Real comms-svc REPLICAS for the multi-replica suites (tests/replicas/).
 *
 * Each replica is a separate OS process running the deployable entrypoint —
 * `src/index.ts` `start()`: the env preflight, `buildApp()`, the realtime-bus
 * readiness check, the fleet schedulers and `listen()` — exactly what a pod
 * runs. Two replicas therefore share NOTHING but what production replicas
 * share: the Postgres database and (when `natsUrl` is given) the NATS broker.
 * No module singleton, connection pool or in-process event emitter is common
 * to them, which is the difference from the two-Fastify-instances-in-one-
 * process suites (tests/inbox-stream-access.test.ts).
 *
 * The replicas verify tokens with the RS256 public key handed to them in the
 * environment; the suite signs with the matching private key.
 */
import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVICE_DIR = path.resolve(HERE, "..", "..");
const TSX = path.join(SERVICE_DIR, "node_modules", ".bin", "tsx");
const ENTRY = path.join(SERVICE_DIR, "src", "index.ts");

export interface ReplicaOptions {
  label: string;
  databaseUrl: string;
  /** The shared broker; omit to boot the replica on its own pod-local bus (no cross-replica prompt). */
  natsUrl?: string;
  /** COMMS_SSE_HEARTBEAT_MS — the documented bound on a stream outliving a revocation no event reached. */
  heartbeatMs: number;
  jwtPrivateKeyPem: string;
  jwtPublicKeyPem: string;
}

export interface Replica {
  label: string;
  baseUrl: string;
  heartbeatMs: number;
  /** The replica's recent output, for a failure message (never contains the keys: they travel in env only). */
  output(): string;
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
  });
}

export async function startReplica(opts: ReplicaOptions): Promise<Replica> {
  const port = await freePort();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "test",
    PORT: String(port),
    DATABASE_URL: opts.databaseUrl,
    JWT_PRIVATE_KEY: opts.jwtPrivateKeyPem,
    JWT_PUBLIC_KEY: opts.jwtPublicKeyPem,
    COMMS_SSE_HEARTBEAT_MS: String(opts.heartbeatMs),
    // Transactional mail is not under test and must never leave the runner.
    EMAIL_OUTBOX_WORKER_DISABLED: "1",
  };
  if (opts.natsUrl) env.NATS_URL = opts.natsUrl;
  else delete env.NATS_URL;

  let buffer = "";
  const child: ChildProcess = spawn(TSX, [ENTRY], {
    cwd: SERVICE_DIR,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  const keep = (d: Buffer) => {
    buffer = (buffer + d.toString("utf8")).slice(-8000);
  };
  child.stdout?.on("data", keep);
  child.stderr?.on("data", keep);
  let exited: number | null | undefined;
  child.on("exit", (code) => {
    exited = code;
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (exited !== undefined) return;
    const done = new Promise<void>((r) => child.once("exit", () => r()));
    try {
      if (child.pid) process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
    const timer = setTimeout(() => {
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }, 3000);
    await done;
    clearTimeout(timer);
  };

  const deadline = Date.now() + 60_000;
  for (;;) {
    if (exited !== undefined) {
      throw new Error(`comms-svc replica ${opts.label} exited (${exited}) during boot:\n${buffer}`);
    }
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1000) });
      if (res.status === 200) break;
    } catch {
      /* not listening yet */
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`comms-svc replica ${opts.label} did not answer /health within 60s:\n${buffer}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return { label: opts.label, baseUrl, heartbeatMs: opts.heartbeatMs, output: () => buffer, stop };
}
