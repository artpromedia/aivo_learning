/**
 * Baseline-readiness E2E stack launcher (Phase 13).
 *
 * Boots the REAL TypeScript services — assessment-svc, family-svc and
 * data-governance-svc — in ONE process via their own `buildApp()` factories,
 * against a REAL shared Postgres 16 database, so the Playwright spec in
 * tests/baseline-readiness.e2e.spec.ts can drive them over real HTTP with
 * zero mocks. This file is executed with `tsx` (resolved from
 * packages/db/node_modules) so the services' ESM-style `.js` relative imports
 * and their workspace deps (@aivo/db → packages/db/dist, …) resolve exactly
 * as they do in the services' own `tsx --test` suites.
 *
 * Responsibilities:
 *   1. ensure the target database exists (CREATE DATABASE if missing);
 *   2. apply all Drizzle migrations (provisionTestDatabase — same helper the
 *      service test suites use);
 *   3. import + freeze the reviewed assessment bank (the documented
 *      `pnpm assessment:bank:import` prerequisite, run as a child tsx
 *      process against this DATABASE_URL — idempotent re-import is a no-op);
 *   4. initialise the shared RS256 JWT keypair (JWT_KEY_DIR) BEFORE any
 *      service loads @aivo/security, so the sidecar's signJWT and every
 *      service's verifyJWT use the same persisted keys;
 *   5. listen the three real Fastify apps on the ports given by env;
 *   6. expose a LOCAL-ONLY test sidecar (never part of any service) with:
 *        POST /sql            — parameterised SQL for seeding + assertions
 *        POST /sign-jwt       — mint role tokens exactly like identity-svc
 *        POST /drain-family-outbox — run family-svc's REAL durable outbox
 *              drain once, delivering relationship.* rows over real HTTP to
 *              assessment-svc's internal relationship-event route (the
 *              production seam; ASSESSMENT_SVC_URL + INTERNAL_SERVICE_TOKEN)
 *        GET  /health         — readiness probe for the spec.
 *
 * Env contract (all set by utils/baseline-stack/client.ts):
 *   DATABASE_URL, INTERNAL_SERVICE_TOKEN, JWT_KEY_DIR,
 *   E2E_ASSESSMENT_PORT, E2E_FAMILY_PORT, E2E_DGOV_PORT, E2E_SIDECAR_PORT,
 *   ASSESSMENT_SVC_URL (for the family outbox drain delivery),
 *   AIVO_FEATURE_ADAPTIVE_BASELINE_V2=true.
 */
import { createServer } from "node:http";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`[baseline-stack] missing required env ${name}`);
    process.exit(1);
  }
  return v;
}

const DATABASE_URL = requiredEnv("DATABASE_URL");
const SIDECAR_PORT = Number(requiredEnv("E2E_SIDECAR_PORT"));
const ASSESSMENT_PORT = Number(requiredEnv("E2E_ASSESSMENT_PORT"));
const FAMILY_PORT = Number(requiredEnv("E2E_FAMILY_PORT"));
const DGOV_PORT = Number(requiredEnv("E2E_DGOV_PORT"));
const COMMS_PORT = Number(requiredEnv("E2E_COMMS_PORT"));
const BRAIN_PORT = Number(requiredEnv("E2E_BRAIN_PORT"));
// Golden-journey extension (WS12): learning-svc + recommendation-svc join the
// stack so the spec can run baseline → profile → lesson → recommendation →
// new revision against the same shared database. Optional: unset ports keep
// the original five-service stack for the readiness-only spec.
const LEARNING_PORT = Number(process.env.E2E_LEARNING_PORT ?? 0);
const RECOMMENDATION_PORT = Number(process.env.E2E_RECOMMENDATION_PORT ?? 0);
requiredEnv("INTERNAL_SERVICE_TOKEN");
requiredEnv("INTERNAL_SERVICE_KEY");
requiredEnv("JWT_KEY_DIR");

/**
 * Boot the REAL Python brain-svc (FastAPI via uvicorn from its own venv) so
 * S27/S28 run against the production worker/route code instead of contract
 * stubs. The venv is created by `python -m venv .venv && pip install -r
 * requirements.txt` in services/brain-svc (the same environment its pytest
 * suite uses). BRAIN_CLONE_WORKER_ENABLED=false keeps the polling loop off —
 * the spec drives rechecks deterministically through the internal
 * readiness-recheck route, which claims and processes parked jobs itself.
 */
async function startBrainSvc(): Promise<ChildProcess> {
  const py = path.join(repoRoot, "services/brain-svc/.venv/bin/python");
  if (!existsSync(py)) {
    throw new Error(
      "services/brain-svc/.venv is missing — create it with " +
        "`cd services/brain-svc && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt` " +
        "(the same venv its pytest suite uses) before running the baseline stack.",
    );
  }
  const child = spawn(
    py,
    [
      "-m",
      "uvicorn",
      "brain_svc.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      String(BRAIN_PORT),
      "--app-dir",
      path.join(repoRoot, "services/brain-svc/src"),
      "--log-level",
      "warning",
    ],
    {
      env: {
        ...process.env,
        DATABASE_URL,
        ASSESSMENT_SVC_URL: `http://127.0.0.1:${ASSESSMENT_PORT}`,
        BRAIN_CLONE_WORKER_ENABLED: "false",
        NODE_ENV: "development",
      },
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`brain-svc exited early with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(`http://127.0.0.1:${BRAIN_PORT}/health`);
      if (res.ok) return child;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  child.kill("SIGTERM");
  throw new Error("brain-svc did not become healthy within 60s");
}

async function ensureDatabaseExists(url: string): Promise<void> {
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace(/^\//, "");
  if (!/^[a-z0-9_]+$/i.test(dbName)) {
    throw new Error(`refusing to auto-create database with unsafe name: ${dbName}`);
  }
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const { createDb, closeDb } = await import(pathToFileURL(path.join(repoRoot, "packages/db/src/index.ts")).href);
  const adminDb = createDb(adminUrl.toString());
  const admin = (adminDb as unknown as { $client: any }).$client;
  try {
    const rows = await admin.unsafe("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (rows.length === 0) {
      await admin.unsafe(`CREATE DATABASE "${dbName}"`);
      console.log(`[baseline-stack] created database ${dbName}`);
    }
  } finally {
    await closeDb(adminDb);
  }
}

function importAssessmentBank(): void {
  // The documented prerequisite for assessment-svc baseline suites:
  //   pnpm assessment:bank:import  (== tsx scripts/import-assessment-bank.ts
  //   ../item-bank/data/assessment-bank-v1.json, cwd packages/db).
  // Idempotent: a frozen identical bank re-import is a no-op.
  // E2E_BANK=v2 (golden journey) additionally imports the human-review-
  // approved K-12 bank so per-subject thetas have their evidence floor at
  // every grade band.
  const bankFile =
    process.env.E2E_BANK === "v2"
      ? "../item-bank/data/assessment-bank-v2.json"
      : "../item-bank/data/assessment-bank-v1.json";
  const tsxBin = path.join(repoRoot, "packages/db/node_modules/.bin/tsx");
  const res = spawnSync(
    tsxBin,
    ["scripts/import-assessment-bank.ts", bankFile],
    {
      cwd: path.join(repoRoot, "packages/db"),
      env: { ...process.env, DATABASE_URL },
      encoding: "utf8",
      timeout: 180_000,
    },
  );
  if (res.status !== 0) {
    throw new Error(
      `assessment bank import failed (exit ${res.status}):\n${res.stdout}\n${res.stderr}`,
    );
  }
  console.log(`[baseline-stack] ${String(res.stdout).trim().split("\n").pop()}`);
}

async function main() {
  await ensureDatabaseExists(DATABASE_URL);

  // Migrate (same code path as every service test suite).
  const { provisionTestDatabase } = await import(pathToFileURL(path.join(repoRoot, "packages/db/src/test-helpers.ts")).href);
  const { db, teardown } = await provisionTestDatabase(DATABASE_URL);
  console.log("[baseline-stack] migrations applied");

  importAssessmentBank();

  // Shared JWT keys: generate + persist BEFORE the services load their own
  // @aivo/security instance, so signJWT (sidecar) and verifyJWT (services)
  // agree even across module instances (src vs dist) — the PEM files in
  // JWT_KEY_DIR are the single source of truth.
  const security = await import(pathToFileURL(path.join(repoRoot, "packages/security/src/index.ts")).href);
  await security.initKeys();
  console.log("[baseline-stack] JWT keypair ready in", process.env.JWT_KEY_DIR);

  // ── the three REAL service apps ───────────────────────────────────────────
  const { buildApp: buildAssessmentApp } = await import(pathToFileURL(path.join(repoRoot, "services/assessment-svc/src/index.ts")).href);
  const assessmentApp = await buildAssessmentApp(); // createDb(DATABASE_URL) internally
  await assessmentApp.listen({ port: ASSESSMENT_PORT, host: "127.0.0.1" });
  console.log(`[baseline-stack] assessment-svc listening on ${ASSESSMENT_PORT}`);

  const { buildApp: buildFamilyApp } = await import(pathToFileURL(path.join(repoRoot, "services/family-svc/src/index.ts")).href);
  const familyApp = await buildFamilyApp();
  await familyApp.listen({ port: FAMILY_PORT, host: "127.0.0.1" });
  console.log(`[baseline-stack] family-svc listening on ${FAMILY_PORT}`);

  const { buildApp: buildDgovApp } = await import(pathToFileURL(path.join(repoRoot, "services/data-governance-svc/src/server.ts")).href);
  const dgovApp = await buildDgovApp({ db });
  await dgovApp.listen({ port: DGOV_PORT, host: "127.0.0.1" });
  console.log(`[baseline-stack] data-governance-svc listening on ${DGOV_PORT}`);

  // comms-svc (real app): the parent-notification consumer for the
  // assessment readiness outbox. NODE_ENV=development so the unconfigured
  // email provider is a clean skip — the in-app notification write is the
  // asserted, durable channel.
  const { buildApp: buildCommsApp } = await import(pathToFileURL(path.join(repoRoot, "services/comms-svc/src/index.ts")).href);
  const commsApp = await buildCommsApp(db);
  await commsApp.listen({ port: COMMS_PORT, host: "127.0.0.1" });
  console.log(`[baseline-stack] comms-svc listening on ${COMMS_PORT}`);

  // brain-svc (real Python app, its own venv): S27/S28 run against the
  // production internal-recheck route + clone gates.
  const brainChild = await startBrainSvc();
  console.log(`[baseline-stack] brain-svc listening on ${BRAIN_PORT}`);

  // learning-svc + recommendation-svc (golden journey, WS12) — same real
  // buildApp factories the services boot with in production.
  let learningApp: { close: () => Promise<void> } | null = null;
  if (LEARNING_PORT > 0) {
    const { buildApp: buildLearningApp } = await import(pathToFileURL(path.join(repoRoot, "services/learning-svc/src/index.ts")).href);
    const app = await buildLearningApp();
    await app.listen({ port: LEARNING_PORT, host: "127.0.0.1" });
    learningApp = app;
    console.log(`[baseline-stack] learning-svc listening on ${LEARNING_PORT}`);
  }
  let recommendationApp: { close: () => Promise<void> } | null = null;
  if (RECOMMENDATION_PORT > 0) {
    const { buildApp: buildRecommendationApp } = await import(pathToFileURL(path.join(repoRoot, "services/recommendation-svc/src/server.ts")).href);
    const app = await buildRecommendationApp({ skipJobs: true });
    await app.listen({ port: RECOMMENDATION_PORT, host: "127.0.0.1" });
    recommendationApp = app;
    console.log(`[baseline-stack] recommendation-svc listening on ${RECOMMENDATION_PORT}`);
  }

  // ── durable outbox drains (invoked on demand by the spec) ─────────────────
  const { drainAdaptiveOutboxOnce } = await import(pathToFileURL(path.join(repoRoot, "packages/db/src/adaptive-outbox.ts")).href);
  const { deliverFamilyOutboxRow } = await import(pathToFileURL(path.join(repoRoot, "services/family-svc/src/lib/relationship-outbox.ts")).href);
  const { deliverAssessmentOutboxRow } = await import(pathToFileURL(path.join(repoRoot, "services/assessment-svc/src/services/outbox-delivery.ts")).href);

  // ── local-only test sidecar ───────────────────────────────────────────────
  const client = (db as unknown as { $client: any }).$client;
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
          return respond(200, { status: "ok", stack: "baseline-readiness" });
        }
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
        if (req.method === "POST" && req.url === "/sql") {
          const rows = await client.unsafe(String(body.sql), body.params ?? []);
          return respond(200, { rows: Array.from(rows) });
        }
        if (req.method === "POST" && req.url === "/sign-jwt") {
          const token = await security.signJWT(body.payload ?? {}, body.expiresIn ?? "30m");
          return respond(200, { token });
        }
        if (req.method === "POST" && req.url === "/drain-family-outbox") {
          const stats = await drainAdaptiveOutboxOnce(db, {
            sourceService: "family-svc",
            deliver: deliverFamilyOutboxRow,
          });
          return respond(200, stats);
        }
        if (req.method === "POST" && req.url === "/drain-assessment-outbox") {
          // assessment-svc's REAL drain: delivers baseline.*/assessment.*
          // rows over real HTTP to brain-svc's readiness-recheck route
          // (BRAIN_SVC_URL) and comms-svc's notification route
          // (COMMS_SVC_URL) — the same seam production's fleet-safe cron
          // drives. Large batch so a spec can drain-to-dry in few passes
          // (production uses the default batch on a 30s cadence instead).
          const stats = await drainAdaptiveOutboxOnce(db, {
            sourceService: "assessment-svc",
            deliver: deliverAssessmentOutboxRow,
            batchSize: 500,
          });
          return respond(200, stats);
        }
        return respond(404, { error: "not_found" });
      } catch (err: any) {
        return respond(500, { error: err?.message ?? String(err) });
      }
    });
  });
  await new Promise<void>((resolve) => sidecar.listen(SIDECAR_PORT, "127.0.0.1", resolve));
  console.log(`[baseline-stack] sidecar listening on ${SIDECAR_PORT}`);

  console.log(
    "BASELINE_STACK_READY " +
      JSON.stringify({
        assessment: ASSESSMENT_PORT,
        family: FAMILY_PORT,
        dgov: DGOV_PORT,
        comms: COMMS_PORT,
        brain: BRAIN_PORT,
        ...(LEARNING_PORT > 0 ? { learning: LEARNING_PORT } : {}),
        ...(RECOMMENDATION_PORT > 0 ? { recommendation: RECOMMENDATION_PORT } : {}),
        sidecar: SIDECAR_PORT,
      }),
  );

  const shutdown = async () => {
    try {
      sidecar.close();
      brainChild.kill("SIGTERM");
      await Promise.allSettled([
        assessmentApp.close(),
        familyApp.close(),
        dgovApp.close(),
        commsApp.close(),
        ...(learningApp ? [learningApp.close()] : []),
        ...(recommendationApp ? [recommendationApp.close()] : []),
      ]);
      await teardown();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("[baseline-stack] fatal:", err);
  process.exit(1);
});
