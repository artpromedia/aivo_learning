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
// Learning-loop extension (IX02): engagement-svc joins the stack (BX04 — the
// lesson.completed consumer that owns the XP award), booted the same way as
// the other golden-journey services. Optional: unset port keeps prior stacks.
const ENGAGEMENT_PORT = Number(process.env.E2E_ENGAGEMENT_PORT ?? 0);
// Adult-workspace extension: identity-svc joins the stack so the web adult
// workspace (accept-invite, AC/INV screens) can confirm the signed-in
// account's own profile. Optional: unset port keeps prior stacks.
const IDENTITY_PORT = Number(process.env.E2E_IDENTITY_PORT ?? 0);
// IX02 generated-content fixture: a LOCAL HTTP double of ai-svc /api/ai/generate
// serving the eval fixture lesson under model id "aivo-educore" (the stub from
// services/learning-svc tests, wrapping evals/fake-generator). Started BEFORE
// learning-svc is imported because content-generator.ts reads AI_SVC_URL at
// module load. Nothing hosted anywhere near this stack.
const AI_STUB_ENABLED = process.env.E2E_AI_STUB === "1";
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
  // E2E_SKIP_BRAIN_SVC=1 (the real-infra event-chain spec, which needs only
  // assessment-svc's finalize + outbox drain): no Python venv is required and
  // brain-svc rows simply stay queued (BRAIN_SVC_URL answers nothing).
  const brainChild = process.env.E2E_SKIP_BRAIN_SVC === "1" ? null : await startBrainSvc();
  console.log(
    brainChild
      ? `[baseline-stack] brain-svc listening on ${BRAIN_PORT}`
      : "[baseline-stack] brain-svc not started (E2E_SKIP_BRAIN_SVC=1)",
  );

  // IX02: the ai-svc double must exist (and AI_SVC_URL point at it) BEFORE
  // learning-svc loads — its content-generator reads the URL at module load.
  let aiStub: ReturnType<typeof createServer> | null = null;
  if (AI_STUB_ENABLED) {
    const { makeFakeGenerator } = await import(
      pathToFileURL(path.join(repoRoot, "services/learning-svc/evals/fake-generator.ts")).href
    );
    const generate = makeFakeGenerator();
    aiStub = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", async () => {
        try {
          const parsed = JSON.parse(body || "{}");
          const result = await generate({
            subject: parsed.subject,
            topic: parsed.topic,
            gradeTarget: parsed.grade_target,
            deliveryLevel: parsed.delivery_level,
            functioningLevel: parsed.functioning_level,
            brainContext: parsed.brain_context ?? {},
            contentType: parsed.content_type,
            // C9: learning-svc validates the returned script against the plan
            // it sent; a double that drops the plan makes every seeded
            // non-default cell fail schema and refuse generation.
            ...(parsed.activity_plan ? { activityPlan: parsed.activity_plan } : {}),
            ...(parsed.learner_context ? { learnerContext: parsed.learner_context } : {}),
          });
          res.setHeader("content-type", "application/json");
          res.end(
            JSON.stringify({
              content: result.content,
              model: "aivo-educore",
              prompt_tokens: result.promptTokens,
              completion_tokens: result.completionTokens,
              quality_score: result.qualityScore,
              quality_gate_passed: result.qualityGatePassed,
              quality_gate_log: result.qualityGateLog,
            }),
          );
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err?.message ?? String(err) }));
        }
      });
    });
    await new Promise<void>((resolve) => aiStub!.listen(0, "127.0.0.1", resolve));
    const aiPort = (aiStub.address() as { port: number }).port;
    process.env.AI_SVC_URL = `http://127.0.0.1:${aiPort}`;
    console.log(`[baseline-stack] ai-svc double (fake generator, model aivo-educore) on ${aiPort}`);
  }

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

  // engagement-svc (IX02, BX04) — the real app; consumes the completion's
  // lesson.completed delivery and owns the XP award (xp_events).
  let engagementApp: { close: () => Promise<void> } | null = null;
  if (ENGAGEMENT_PORT > 0) {
    const { buildApp: buildEngagementApp } = await import(pathToFileURL(path.join(repoRoot, "services/engagement-svc/src/index.ts")).href);
    const app = await buildEngagementApp();
    await app.listen({ port: ENGAGEMENT_PORT, host: "127.0.0.1" });
    engagementApp = app;
    console.log(`[baseline-stack] engagement-svc listening on ${ENGAGEMENT_PORT}`);
  }

  // identity-svc — the real app (legacy auth provider, no Clerk); serves the
  // adult workspace's own-profile read (/api/users/me/profile) against the
  // same shared database and JWT keys.
  let identityApp: { close: () => Promise<void> } | null = null;
  if (IDENTITY_PORT > 0) {
    const { buildApp: buildIdentityApp } = await import(pathToFileURL(path.join(repoRoot, "services/identity-svc/src/index.ts")).href);
    const app = await buildIdentityApp();
    await app.listen({ port: IDENTITY_PORT, host: "127.0.0.1" });
    identityApp = app;
    console.log(`[baseline-stack] identity-svc listening on ${IDENTITY_PORT}`);
  }

  // ── durable outbox drains (invoked on demand by the spec) ─────────────────
  const { drainAdaptiveOutboxOnce } = await import(pathToFileURL(path.join(repoRoot, "packages/db/src/adaptive-outbox.ts")).href);
  const { deliverFamilyOutboxRow } = await import(pathToFileURL(path.join(repoRoot, "services/family-svc/src/lib/relationship-outbox.ts")).href);
  const { deliverAssessmentOutboxRow } = await import(pathToFileURL(path.join(repoRoot, "services/assessment-svc/src/services/outbox-delivery.ts")).href);
  // IX02: learning-svc's REAL outbox deliverer (mastery signals →
  // recommendation-svc candidates, lesson.completed → engagement-svc, brain
  // commands → brain-svc) + the server-held lesson answer key and skill-graph
  // ids, exposed through the LOCAL-ONLY sidecar so the spec never needs the
  // answer key on the wire (A06) nor a workspace import.
  // IX02: the engine's OWN SGD replay (the default serving estimator, seed 0)
  // so the spec can steer a per-subject θ toward a target band whatever item
  // sequence the per-session exposure seed draws. Read-only math over the
  // server-held bank parameters; never a substitute for the real finalize.
  const { replaySgd } = await import(
    pathToFileURL(path.join(repoRoot, "packages/adaptive-baseline/src/kernel.ts")).href
  );
  let bankParamsCache: Map<string, { a: number; b: number; c: number }> | null = null;
  async function bankParams(clientAny: any): Promise<Map<string, { a: number; b: number; c: number }>> {
    if (bankParamsCache) return bankParamsCache;
    const rows = await clientAny.unsafe(
      `SELECT i.item_key, i.irt_a, i.irt_b, i.irt_c
         FROM assessment_bank_items i
         JOIN assessment_bank_versions v ON v.id = i.bank_version_id
        WHERE v.bank_id = 'baseline-core'
        ORDER BY v.version`,
    );
    bankParamsCache = new Map(
      Array.from(rows as Array<{ item_key: string; irt_a: number; irt_b: number; irt_c: number }>).map((r) => [
        r.item_key,
        { a: Number(r.irt_a), b: Number(r.irt_b), c: Number(r.irt_c) },
      ]),
    );
    return bankParamsCache;
  }
  const sgdThetaFor = async (
    clientAny: any,
    pairs: Array<{ itemKey: string; correct: boolean }>,
  ): Promise<number> => {
    const params = await bankParams(clientAny);
    const scored = pairs.map((p) => {
      const it = params.get(p.itemKey);
      if (!it) throw new Error(`unknown bank item ${p.itemKey}`);
      return {
        item: {
          id: p.itemKey,
          skillId: "steering",
          difficulty: it.b,
          discrimination: it.a,
          guessing: it.c,
          modalities: [],
          lightReading: false,
        },
        correct: p.correct,
      };
    });
    return replaySgd(scored as never, { priorTheta: 0 }).theta;
  };

  let deliverLearningOutboxRow: ((row: never) => Promise<unknown>) | null = null;
  let correctAnswerFor: ((step: unknown) => unknown) | null = null;
  let getTemplateById: ((id: string) => { gradeBand?: string } | undefined) | null = null;
  let graphsForSubject: ((subject: string) => Array<{ skills: Array<{ id: string }> }>) | null = null;
  if (LEARNING_PORT > 0) {
    ({ deliverLearningOutboxRow } = await import(
      pathToFileURL(path.join(repoRoot, "services/learning-svc/src/services/mastery-signal-emitter.ts")).href
    ));
    ({ correctAnswerFor, getTemplateById } = await import(
      pathToFileURL(path.join(repoRoot, "packages/lesson-shell/src/index.ts")).href
    ));
    ({ graphsForSubject } = await import(
      pathToFileURL(path.join(repoRoot, "services/learning-svc/src/services/skill-sequencer.ts")).href
    ));
  }
  // recommendation-svc's REAL brain-command deliverer (CC-08): the app boots
  // with skipJobs, so the lane drains its outbox on demand (see the sidecar).
  let deliverBrainCommandRow:
    | ((row: never, deps: { db: unknown; log: unknown; baseUrl: string }) => Promise<{ ok: boolean }>)
    | null = null;
  if (RECOMMENDATION_PORT > 0) {
    ({ deliverBrainCommandRow } = await import(
      pathToFileURL(path.join(repoRoot, "services/recommendation-svc/src/services/brain-command-delivery.ts")).href
    ));
  }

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
        if (req.method === "POST" && req.url === "/baseline-sgd-theta") {
          // θ after this history (and, with nextItemKey, both one-step-ahead
          // candidates) under the engine's own SGD replay — steering math.
          const pairs = (body.pairs ?? []) as Array<{ itemKey: string; correct: boolean }>;
          const theta = await sgdThetaFor(client, pairs);
          if (typeof body.nextItemKey === "string") {
            const thetaIfCorrect = await sgdThetaFor(client, [...pairs, { itemKey: body.nextItemKey, correct: true }]);
            const thetaIfWrong = await sgdThetaFor(client, [...pairs, { itemKey: body.nextItemKey, correct: false }]);
            return respond(200, { theta, thetaIfCorrect, thetaIfWrong });
          }
          return respond(200, { theta });
        }
        if (req.method === "POST" && req.url === "/drain-learning-outbox" && deliverLearningOutboxRow) {
          // learning-svc's REAL drain (the same deliverer its fleet-safe cron
          // runs): mastery signals land on recommendation-svc's candidates
          // route, lesson.completed on engagement-svc — on demand, so the
          // spec is deterministic instead of waiting on the 60s cron.
          const stats = await drainAdaptiveOutboxOnce(db, {
            sourceService: "learning-svc",
            deliver: deliverLearningOutboxRow,
            batchSize: 500,
          });
          return respond(200, stats);
        }
        if (req.method === "POST" && req.url === "/drain-recommendation-outbox" && deliverBrainCommandRow) {
          // recommendation-svc's REAL drain for the rows the loop depends on
          // (skipJobs: no in-app cron runs here). A parent-approved effect is
          // a typed `brain.recommendation_effect.apply` owner command (CC-08)
          // that brain-svc folds onto brain_states; learning-svc's planner
          // binds the BRAIN's alignment first, so the next lesson serves the
          // raised band only once this lands (the hub reads the learners row
          // and shows it at once — the seam changes/IX02.md records). Same
          // deliverer + receipt write-back as server.ts; engagement rows take
          // the same internal call; bus-only rows (no realtime bus in the
          // lane) stay pending, honestly.
          const sidecarLog = {
            info: () => {},
            warn: (o: object, m?: string) => console.warn("[baseline-stack]", m ?? "", JSON.stringify(o)),
            error: (o: object, m?: string) => console.error("[baseline-stack]", m ?? "", JSON.stringify(o)),
          };
          const stats = await drainAdaptiveOutboxOnce(db, {
            sourceService: "recommendation-svc",
            batchSize: 500,
            deliver: async (row: {
              audience: string;
              targetPath: string | null;
              payload: Record<string, unknown>;
              tenantId: string | null;
              correlationId: string | null;
              causationId: string | null;
              idempotencyKey: string;
            }) => {
              if (row.audience === "brain-svc") {
                return deliverBrainCommandRow!(row as never, {
                  db,
                  log: sidecarLog,
                  baseUrl: `http://127.0.0.1:${BRAIN_PORT}`,
                });
              }
              if (row.audience === "engagement-svc" && row.targetPath && ENGAGEMENT_PORT > 0) {
                const result = await security.callInternalService({
                  serviceName: "recommendation-svc",
                  audience: "engagement-svc",
                  url: `http://127.0.0.1:${ENGAGEMENT_PORT}${row.targetPath}`,
                  tenantId: row.tenantId ?? undefined,
                  correlationId: row.correlationId ?? undefined,
                  causationId: row.causationId ?? undefined,
                  idempotencyKey: row.idempotencyKey,
                  body: row.payload,
                });
                return result.ok
                  ? { ok: true as const }
                  : { ok: false as const, error: String(result.error), retryable: Boolean(result.retryable) };
              }
              return { ok: false as const, error: "lane_sidecar_has_no_realtime_bus", retryable: true };
            },
          });
          return respond(200, stats);
        }
        if (req.method === "POST" && req.url === "/lesson-shell-state" && correctAnswerFor) {
          // Server-held session state + the CURRENT step's correct answer
          // (@aivo/lesson-shell correctAnswerFor over the STORED lesson — the
          // wire lesson carries no key, A06). Test-only seam, like /sql.
          const rows = await client.unsafe(
            "SELECT session_data, status, mastery_after FROM lesson_sessions WHERE id = $1",
            [String(body.sessionId)],
          );
          if (rows.length === 0) return respond(404, { error: "unknown_session" });
          const shell = (rows[0].session_data as any)?.lessonShell;
          if (!shell) return respond(500, { error: "session_without_shell" });
          const steps = shell.lesson?.steps ?? [];
          const idx = Number(shell.state?.stepIndex ?? 0);
          const step = steps[idx] ?? null;
          return respond(200, {
            status: rows[0].status,
            stepIndex: idx,
            stepCount: steps.length,
            completedAt: shell.state?.completedAt ?? null,
            lessonGradeBand:
              shell.lesson?.gradeBand ??
              (shell.templateId ? getTemplateById?.(shell.templateId)?.gradeBand : null) ??
              null,
            lessonTitle: shell.lesson?.title ?? null,
            skillCode: shell.lesson?.skillCode ?? null,
            templateId: shell.templateId ?? null,
            servedRole: shell.servedRole ?? null,
            graphSkillIds: shell.graphSkillIds ?? null,
            placementProbe: shell.placementProbe ?? null,
            masteryAfter: rows[0].mastery_after ?? null,
            step: step ? { id: step.id, kind: step.kind, stage: step.stage ?? null } : null,
            answer: step ? correctAnswerFor(step) : null,
          });
        }
        if (req.method === "POST" && req.url === "/graph-skill-ids" && graphsForSubject) {
          // The REAL skill-graph ids for a subject (@aivo/skill-graphs via the
          // sequencer) — the keys completion evidence must be stored under.
          const ids = graphsForSubject(String(body.subject ?? "")).flatMap((g) =>
            g.skills.map((s) => s.id),
          );
          return respond(200, { subject: body.subject, ids });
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
        ...(ENGAGEMENT_PORT > 0 ? { engagement: ENGAGEMENT_PORT } : {}),
        ...(IDENTITY_PORT > 0 ? { identity: IDENTITY_PORT } : {}),
        sidecar: SIDECAR_PORT,
      }),
  );

  const shutdown = async () => {
    try {
      sidecar.close();
      aiStub?.close();
      brainChild?.kill("SIGTERM");
      await Promise.allSettled([
        assessmentApp.close(),
        familyApp.close(),
        dgovApp.close(),
        commsApp.close(),
        ...(learningApp ? [learningApp.close()] : []),
        ...(recommendationApp ? [recommendationApp.close()] : []),
        ...(engagementApp ? [engagementApp.close()] : []),
        ...(identityApp ? [identityApp.close()] : []),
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
