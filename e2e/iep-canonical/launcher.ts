/**
 * Real-infrastructure launcher for the canonical IEP legal-record lifecycle
 * suite (e2e/tests/iep-canonical.e2e.spec.ts).
 *
 * Unlike e2e/utils/baseline-stack/launcher.ts (which mounts several
 * services' buildApp() IN this same process), this launcher spawns iep-svc
 * as a REAL, SEPARATE OS process — `node dist/index.js` from its own build
 * output — per the suite's realism requirement. This process itself stays
 * alive only to:
 *
 *   1. initialise the shared RS256 JWT keypair (JWT_KEY_DIR) BEFORE the
 *      spawned iep-svc loads @aivo/security, so this launcher's signJWT and
 *      the spawned service's verifyJWT agree;
 *   2. spawn `node <repo>/services/iep-svc/dist/index.js` against the
 *      already-migrated scratch DATABASE_URL scripts/run.sh built, with
 *      AI_SVC_URL pointed at a closed local port (no ai-svc runs anywhere in
 *      this suite by design — model turns always degrade honestly);
 *   3. expose a LOCAL-ONLY sidecar (never part of any service) that gives
 *      the spec:
 *        POST /sql              — parameterised SQL for seeding + assertions
 *                                  against a SEPARATE db connection (never a
 *                                  substitute for the real HTTP contracts —
 *                                  used ONLY where iep-svc's wave-1 route
 *                                  surface has no write path at all; every
 *                                  such use is called out at its call site)
 *        POST /sign-jwt          — RS256 tokens shaped exactly like
 *                                  iep-svc's own verifyJWT expects
 *        POST /drain-outbox      — one real drainSpedOutboxOnce() pass
 *                                  (imported directly — there is no HTTP
 *                                  route for it; production drives it off a
 *                                  cron this harness deliberately does not
 *                                  start, see NODE_ENV=test below)
 *        POST /replay-dead-letter — one real replayDeadLetteredOutbox() pass
 *        POST /break-subject      — subscribes a THROWING handler onto the
 *                                  in-process realtime bus for one event
 *                                  subject, so the NEXT drain's bus.publish
 *                                  call genuinely rejects (see the spec's
 *                                  dead-letter scenario doc comment for why
 *                                  this is the honest way to force a publish
 *                                  failure without Docker/a real broker)
 *        POST /unbreak-subject    — removes that handler
 *        GET  /health
 */
import { createServer } from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`[iep-canonical launcher] missing required env ${name}`);
    process.exit(1);
  }
  return v;
}

const DATABASE_URL = requiredEnv("DATABASE_URL");
const SIDECAR_PORT = Number(requiredEnv("E2E_IEP_SIDECAR_PORT"));
const IEP_SVC_PORT = Number(requiredEnv("E2E_IEP_SVC_PORT"));
const IDENTITY_SVC_PORT = Number(requiredEnv("E2E_IDENTITY_SVC_PORT"));
const JWT_KEY_DIR = requiredEnv("JWT_KEY_DIR");
const INTERNAL_SERVICE_TOKEN = process.env.E2E_IEP_INTERNAL_SERVICE_TOKEN || "e2e-iep-canonical-internal-token";
const INTERNAL_AI_TOKEN = process.env.E2E_IEP_INTERNAL_AI_TOKEN || "e2e-iep-canonical-internal-ai-token";
/** Deliberately closed — no ai-svc runs anywhere in this suite (goal scope). */
const DEAD_AI_SVC_URL = "http://127.0.0.1:1";

process.on("uncaughtException", (err) => {
  console.error("[iep-canonical launcher] uncaughtException:", err?.stack ?? err);
});
process.on("unhandledRejection", (err) => {
  console.error("[iep-canonical launcher] unhandledRejection:", err instanceof Error ? err.stack : err);
});

async function main() {
  // Shared JWT keys BEFORE anything (this process's signJWT, in-process
  // identity-svc's @aivo/security dist import, AND the spawned iep-svc's
  // verifyJWT) loads @aivo/security.
  process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_SERVICE_TOKEN;
  const security = await import(pathToFileURL(path.join(repoRoot, "packages/security/src/index.ts")).href);
  await security.initKeys();
  const distSecurity = await import(pathToFileURL(path.join(repoRoot, "packages/security/dist/index.js")).href);
  await distSecurity.initKeys();
  console.log("[iep-canonical launcher] JWT keypair ready in", JWT_KEY_DIR);

  const featureFlags = await import(pathToFileURL(path.join(repoRoot, "packages/feature-flags/src/index.ts")).href);
  const cutoverKillEnvKey: string = featureFlags.killSwitchEnvVar("iepCanonicalCutover");

  // A dedicated db connection for the sidecar's /sql, /drain-outbox and
  // /replay-dead-letter endpoints — separate from whatever connection the
  // spawned iep-svc process opens for itself.
  const { createDb, closeDb } = await import(pathToFileURL(path.join(repoRoot, "packages/db/src/index.ts")).href);
  const db = createDb(DATABASE_URL);
  const client = (db as unknown as { $client: any }).$client;

  const outboxMod = await import(
    pathToFileURL(path.join(repoRoot, "services/iep-svc/src/lib/outbox.ts")).href
  );
  const busMod = await import(
    pathToFileURL(path.join(repoRoot, "services/iep-svc/src/realtime/bus.ts")).href
  );
  const eventsMod = await import(pathToFileURL(path.join(repoRoot, "packages/events/src/index.ts")).href);

  // ---- boot REAL identity-svc (cutover flag PATCH gate + legacy 410 writer) --
  const { buildApp: buildIdentityApp } = await import(
    pathToFileURL(path.join(repoRoot, "services/identity-svc/src/index.ts")).href
  );
  const iepCutoverMod = await import(
    pathToFileURL(path.join(repoRoot, "services/identity-svc/src/lib/iep-cutover.ts")).href
  );
  const identityApp = await buildIdentityApp();
  await identityApp.listen({ port: IDENTITY_SVC_PORT, host: "127.0.0.1" });
  console.log(`[iep-canonical launcher] identity-svc listening on ${IDENTITY_SVC_PORT}`);

  // ---- spawn the REAL iep-svc OS process ------------------------------------
  const distIndex = path.join(repoRoot, "services/iep-svc/dist/index.js");
  const svcEnv: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "test", // buildApp() skips the background outbox-drain cron in
    // "test" so this launcher has exclusive, deterministic control over
    // draining (required by the dead-letter scenario) — see src/index.ts.
    PORT: String(IEP_SVC_PORT),
    IEP_SVC_HOST: "127.0.0.1",
    DATABASE_URL,
    JWT_KEY_DIR,
    INTERNAL_SERVICE_TOKEN,
    INTERNAL_AI_TOKEN,
    AI_SVC_URL: DEAD_AI_SVC_URL,
  };
  delete svcEnv.NATS_URL; // in-process bus fallback — see dead-letter scenario doc comment
  const logs: string[] = [];
  let svcChild!: ChildProcess;

  const stopIepSvc = async () => {
    if (!svcChild || svcChild.exitCode !== null) return;
    svcChild.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      const t = setTimeout(() => {
        try {
          svcChild.kill("SIGKILL");
        } catch {
          /* already gone */
        }
        resolve();
      }, 5_000);
      svcChild.once("exit", () => {
        clearTimeout(t);
        resolve();
      });
    });
  };

  const spawnAndWaitIepSvc = async () => {
    let svcExited = false;
    svcChild = spawn("node", [distIndex], {
      env: { ...svcEnv },
      cwd: path.join(repoRoot, "services/iep-svc"),
      stdio: ["ignore", "pipe", "pipe"],
    });
    svcChild.stdout!.on("data", (d) => logs.push(String(d)));
    svcChild.stderr!.on("data", (d) => logs.push(String(d)));
    svcChild.on("exit", (code) => {
      svcExited = true;
      console.log(`[iep-canonical launcher] iep-svc process exited (code=${code})`);
    });

    const svcHealthUrl = `http://127.0.0.1:${IEP_SVC_PORT}/health`;
    const svcDeadline = Date.now() + 60_000;
    let svcReady = false;
    while (Date.now() < svcDeadline) {
      if (svcExited) {
        throw new Error(`iep-svc process exited before becoming healthy. Output:\n${logs.join("")}`);
      }
      try {
        const res = await fetch(svcHealthUrl);
        if (res.ok) {
          svcReady = true;
          break;
        }
      } catch {
        /* not yet */
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!svcReady) {
      svcChild.kill("SIGTERM");
      throw new Error(`iep-svc did not become healthy within 60s. Output so far:\n${logs.join("")}`);
    }
    console.log(`[iep-canonical launcher] iep-svc (real OS process, pid=${svcChild.pid}) listening on ${IEP_SVC_PORT}`);
  };

  await spawnAndWaitIepSvc();

  // ---- local-only test sidecar -----------------------------------------------
  /** Subjects with a registered throwing subscriber (dead-letter scenario). */
  const brokenSubjects = new Map<string, () => void>();

  const sidecar = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const respond = (status: number, body: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      try {
        if (req.method === "GET" && req.url === "/health") {
          return respond(200, {
            status: "ok",
            stack: "iep-canonical",
            svcPort: IEP_SVC_PORT,
            identityPort: IDENTITY_SVC_PORT,
            svcPid: svcChild.pid,
          });
        }
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};

        if (req.method === "POST" && req.url === "/sql") {
          const rows = await client.unsafe(String(body.sql), body.params ?? []);
          return respond(200, { rows: Array.from(rows) });
        }
        if (req.method === "POST" && req.url === "/set-cutover-kill") {
          const killed = Boolean(body.killed);
          if (killed) {
            process.env[cutoverKillEnvKey] = "true";
            svcEnv[cutoverKillEnvKey] = "true";
          } else {
            delete process.env[cutoverKillEnvKey];
            delete svcEnv[cutoverKillEnvKey];
          }
          iepCutoverMod.invalidateIepCutoverCache();
          await stopIepSvc();
          await spawnAndWaitIepSvc();
          return respond(200, { ok: true, killed, svcPid: svcChild.pid });
        }
        if (req.method === "POST" && req.url === "/create-database") {
          // Scenario 5 (rollback proof): a SEPARATE scratch database on the
          // SAME cluster, never the suite's own live database.
          const name = String(body.name ?? "");
          if (!/^[a-z0-9_]+$/i.test(name)) {
            return respond(400, { error: `refusing unsafe database name: ${name}` });
          }
          const adminUrl = new URL(DATABASE_URL);
          adminUrl.pathname = "/postgres";
          const adminDb = createDb(adminUrl.toString());
          try {
            const adminClient = (adminDb as unknown as { $client: any }).$client;
            const existing = await adminClient.unsafe("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
            if (existing.length === 0) {
              await adminClient.unsafe(`CREATE DATABASE "${name}"`);
            }
          } finally {
            await closeDb(adminDb);
          }
          return respond(200, { ok: true, name });
        }
        if (req.method === "POST" && req.url === "/sql-remote") {
          // Query a DIFFERENT database on the same cluster (e.g. the
          // rollback-proof scratch database) without disturbing the main
          // sidecar connection.
          const remoteUrl = String(body.databaseUrl);
          const remoteDb = createDb(remoteUrl);
          try {
            const remoteClient = (remoteDb as unknown as { $client: any }).$client;
            const rows = await remoteClient.unsafe(String(body.sql), body.params ?? []);
            return respond(200, { rows: Array.from(rows) });
          } finally {
            await closeDb(remoteDb);
          }
        }
        if (req.method === "POST" && req.url === "/sign-jwt") {
          const token = await security.signJWT(body.payload ?? {}, body.expiresIn ?? "30m");
          return respond(200, { token });
        }
        if (req.method === "POST" && req.url === "/drain-outbox") {
          const stats = await outboxMod.drainSpedOutboxOnce(db, {
            batchSize: body.batchSize ?? 25,
            backoffBaseMs: body.backoffBaseMs ?? 1,
            maxAttempts: body.maxAttempts ?? 8,
          });
          return respond(200, stats);
        }
        if (req.method === "POST" && req.url === "/replay-dead-letter") {
          const replayed = await outboxMod.replayDeadLetteredOutbox(db, body ?? {});
          return respond(200, { replayed });
        }
        if (req.method === "POST" && req.url === "/break-subject") {
          const eventType = String(body.eventType);
          const subject = eventsMod.subjectFor(eventType);
          if (brokenSubjects.has(subject)) return respond(200, { ok: true, alreadyBroken: true });
          const bus = await busMod.getRealtimeBus();
          const unsub = await bus.subscribe(subject, () => {
            throw new Error("iep-canonical e2e: simulated downstream subscriber failure");
          });
          brokenSubjects.set(subject, unsub);
          return respond(200, { ok: true, subject, backend: bus.backend });
        }
        if (req.method === "POST" && req.url === "/unbreak-subject") {
          const eventType = String(body.eventType);
          const subject = eventsMod.subjectFor(eventType);
          const unsub = brokenSubjects.get(subject);
          if (unsub) {
            unsub();
            brokenSubjects.delete(subject);
          }
          return respond(200, { ok: true });
        }
        return respond(404, { error: "not_found" });
      } catch (err: any) {
        return respond(500, { error: err?.message ?? String(err), stack: err?.stack });
      }
    });
  });
  await new Promise<void>((resolve) => sidecar.listen(SIDECAR_PORT, "127.0.0.1", resolve));
  console.log(`[iep-canonical launcher] sidecar listening on ${SIDECAR_PORT}`);

  console.log(
    "IEP_CANONICAL_STACK_READY " +
      JSON.stringify({
        sidecar: SIDECAR_PORT,
        iepSvc: IEP_SVC_PORT,
        identitySvc: IDENTITY_SVC_PORT,
        iepSvcPid: svcChild.pid,
      }),
  );

  const shutdown = async () => {
    try {
      sidecar.close();
      await Promise.allSettled([identityApp.close(), stopIepSvc()]);
      await closeDb(db);
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("[iep-canonical launcher] fatal:", err);
  process.exit(1);
});
