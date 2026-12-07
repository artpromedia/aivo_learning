/**
 * IX03 journeys E2E stack launcher (contract §C.2).
 *
 * Boots, against ONE scratch Postgres 16 database:
 *
 *   family-svc, learning-svc, tutor-svc, integration-svc
 *       in THIS process via their own buildApp() factories (integration:
 *       skipAuth + InMemorySyncQueue, so "Sync now" runs the job in-process
 *       through the same runInstructionalJob the worker runs);
 *   brain-svc (REAL, Python)  child uvicorn from services/brain-svc/.venv;
 *   ai-svc (REAL, Python)     child uvicorn from services/ai-svc/.venv,
 *       pointed at the fake self-hosted gateway (AIVO_MODEL_GATEWAY_URL),
 *       AIVO family models only, NO vendor key in its environment;
 *   the fake self-hosted gateway  (fake-gateway.ts — model-serving-svc double);
 *   the AI front              (ai-front.ts — /api/ai/generate → IX02's fake
 *       lesson generator, everything else → the real ai-svc);
 *   a stub Canvas             (stub-canvas.ts) behind the IX04 network seam
 *       (installFakeInternet, imported by path from integration-svc's
 *       ix04-journey-stubs.ts);
 *   the egress guard          (egress-sentinel.ts) — in-process fetch/http(s)
 *       guard + an HTTP(S)_PROXY sentinel for the Python children;
 *   a LOCAL-ONLY sidecar      (never part of a service):
 *       GET  /health
 *       POST /sql                      parameterised SQL (seeding + assertions)
 *       POST /sign-jwt                 identity tokens every service verifies
 *       POST /lesson-shell-state       server-held step + its answer key (A06)
 *       GET  /gateway/calls · POST /gateway/mode · POST /gateway/reset
 *       GET  /egress                   {inProcess, sentinel}
 *       POST /canvas/config · GET /canvas/requests
 *       POST /integration/encrypt-credentials   integration-svc's own envelope
 *       POST /family/run-parse-jobs    family-svc runOneParseJob until none due
 *       POST /family/drain-outbox      family-svc's adaptive outbox drain until
 *                                      nothing is claimed (the 60 s cron, on demand)
 *       GET  /ai-front/calls
 *
 * Ready line: `IX03_STACK_READY {json}`. Env contract (set by client.ts):
 * DATABASE_URL, INTERNAL_SERVICE_TOKEN, INTERNAL_SERVICE_KEY,
 * INTERNAL_AI_TOKEN, JWT_KEY_DIR, E2E_SIDECAR_PORT, E2E_FAMILY_PORT,
 * E2E_LEARNING_PORT, E2E_TUTOR_PORT, E2E_INTEGRATION_PORT, E2E_BRAIN_PORT,
 * E2E_AI_SVC_PORT, E2E_CANVAS_HOST, E2E_CANVAS_TOKEN, E2E_IX03_TMP.
 */
import { createServer } from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startFakeGateway } from "./fake-gateway";
import { startAiFront, type FakeGenerate } from "./ai-front";
import { installInProcessEgressGuard, startEgressSentinel } from "./egress-sentinel";
import { startStubCanvas } from "./stub-canvas";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const load = (rel: string) => import(pathToFileURL(path.join(repoRoot, rel)).href);

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`[ix03-stack] missing required env ${name}`);
    process.exit(1);
  }
  return v;
}

const DATABASE_URL = requiredEnv("DATABASE_URL");
const INTERNAL_SERVICE_TOKEN = requiredEnv("INTERNAL_SERVICE_TOKEN");
requiredEnv("INTERNAL_SERVICE_KEY");
const INTERNAL_AI_TOKEN = requiredEnv("INTERNAL_AI_TOKEN");
requiredEnv("JWT_KEY_DIR");
const SIDECAR_PORT = Number(requiredEnv("E2E_SIDECAR_PORT"));
const FAMILY_PORT = Number(requiredEnv("E2E_FAMILY_PORT"));
const LEARNING_PORT = Number(requiredEnv("E2E_LEARNING_PORT"));
const TUTOR_PORT = Number(requiredEnv("E2E_TUTOR_PORT"));
const INTEGRATION_PORT = Number(requiredEnv("E2E_INTEGRATION_PORT"));
const BRAIN_PORT = Number(requiredEnv("E2E_BRAIN_PORT"));
const AI_SVC_PORT = Number(requiredEnv("E2E_AI_SVC_PORT"));
const CANVAS_HOST = process.env.E2E_CANVAS_HOST || "canvas.e2e-district.example";
const CANVAS_TOKEN = requiredEnv("E2E_CANVAS_TOKEN");
const TMP = requiredEnv("E2E_IX03_TMP");

/** Hosted-vendor keys never reach a child; run.sh/global setup refuse them anyway. */
const VENDOR_KEYS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GROQ_API_KEY",
  "AZURE_OPENAI_API_KEY",
  "MISTRAL_API_KEY",
  "COHERE_API_KEY",
  "TOGETHER_API_KEY",
  "DEEPSEEK_API_KEY",
] as const;

/** Python children, killed on any exit path so a failed boot never orphans them. */
const children: ChildProcess[] = [];

function childEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  for (const k of VENDOR_KEYS) delete env[k];
  return env;
}

async function waitHealthy(child: ChildProcess, name: string, url: string, timeoutMs = 120_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`${name} exited early with code ${child.exitCode}`);
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  child.kill("SIGTERM");
  throw new Error(`${name} did not become healthy within ${timeoutMs / 1000}s`);
}

function startPython(name: string, svcDir: string, module: string, port: number, env: NodeJS.ProcessEnv): ChildProcess {
  const py = path.join(repoRoot, svcDir, ".venv/bin/python");
  if (!existsSync(py)) {
    throw new Error(
      `${svcDir}/.venv is missing — create it with ` +
        `\`python3 -m venv ${svcDir}/.venv && ${svcDir}/.venv/bin/pip install -r ${svcDir}/requirements.txt\` ` +
        "from the repo root " +
        "(e2e/ix03/scripts/run.sh provisions it).",
    );
  }
  const child = spawn(
    py,
    ["-m", "uvicorn", module, "--host", "127.0.0.1", "--port", String(port), "--app-dir", path.join(repoRoot, svcDir, "src"), "--log-level", "warning"],
    { env, cwd: path.join(repoRoot, svcDir), stdio: ["ignore", "inherit", "inherit"] },
  );
  child.on("exit", (code, signal) => {
    if (code !== null && code !== 0) console.error(`[ix03-stack] ${name} exited (code ${code}, signal ${signal ?? "-"})`);
  });
  children.push(child);
  return child;
}

async function ensureDatabaseExists(url: string): Promise<void> {
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!/^[a-z0-9_]+$/i.test(dbName)) throw new Error(`refusing to auto-create database with unsafe name: ${dbName}`);
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const { createDb, closeDb } = await load("packages/db/src/index.ts");
  const adminDb = createDb(adminUrl.toString());
  const admin = (adminDb as unknown as { $client: any }).$client;
  try {
    const rows = await admin.unsafe("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (rows.length === 0) {
      await admin.unsafe(`CREATE DATABASE "${dbName}"`);
      console.log(`[ix03-stack] created database ${dbName}`);
    }
  } finally {
    await closeDb(adminDb);
  }
}

async function main() {
  await ensureDatabaseExists(DATABASE_URL);
  const { provisionTestDatabase } = await load("packages/db/src/test-helpers.ts");
  const { db, teardown } = await provisionTestDatabase(DATABASE_URL);
  console.log("[ix03-stack] migrations applied");

  // Shared RS256 keys BEFORE any service loads @aivo/security (PEMs in
  // JWT_KEY_DIR are the single source of truth across module instances).
  const security = await load("packages/security/src/index.ts");
  await security.initKeys();

  // ── the outside world: nothing reachable, everything recorded ──────────
  const sentinel = await startEgressSentinel();
  const gateway = await startFakeGateway({ serviceToken: INTERNAL_SERVICE_TOKEN });
  console.log(`[ix03-stack] fake self-hosted gateway ${gateway.url} · egress sentinel ${sentinel.url}`);

  // ── the REAL Python services ───────────────────────────────────────────
  const brainChild = startPython(
    "brain-svc",
    "services/brain-svc",
    "brain_svc.main:app",
    BRAIN_PORT,
    childEnv({
      DATABASE_URL,
      INTERNAL_SERVICE_TOKEN,
      NODE_ENV: "development",
      BRAIN_CLONE_WORKER_ENABLED: "false",
      BRAIN_PACING_REPAIR_ENABLED: "false",
      ...sentinel.proxyEnv(),
    }),
  );
  const aiChild = startPython(
    "ai-svc",
    "services/ai-svc",
    "ai_svc.main:app",
    AI_SVC_PORT,
    childEnv({
      DATABASE_URL,
      INTERNAL_SERVICE_TOKEN,
      INTERNAL_AI_TOKEN,
      NODE_ENV: "development",
      AIVO_MODEL_GATEWAY_URL: gateway.url,
      AIVO_SELF_HOSTED_MODELS: "aivo-educore,aivo-tutor,aivo-reasoner",
      AIVO_SELF_HOSTED_FIRST: "on",
      // Lane determinism: every call reaches the gateway (no 30 s breaker
      // window after an honest 503, no SLO halt) — a fresh plane per call.
      AIVO_SELF_HOSTED_RETRY_SECONDS: "0",
      AIVO_CANARY_HALT_SECONDS: "0",
      AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS: "false",
      LITELLM_LOCAL_MODEL_COST_MAP: "True",
      ...sentinel.proxyEnv(),
    }),
  );
  await Promise.all([
    waitHealthy(brainChild, "brain-svc", `http://127.0.0.1:${BRAIN_PORT}/health`),
    waitHealthy(aiChild, "ai-svc", `http://127.0.0.1:${AI_SVC_PORT}/health`),
  ]);
  console.log(`[ix03-stack] brain-svc on ${BRAIN_PORT} · ai-svc (real) on ${AI_SVC_PORT}`);

  // ── network seam + stub Canvas, then the in-process egress guard ───────
  const stubs = await load("services/integration-svc/src/__tests__/ix04-journey-stubs.ts");
  const net = stubs.installFakeInternet();
  const canvas = await startStubCanvas({ host: CANVAS_HOST, token: CANVAS_TOKEN, fakeInternet: net });
  const guard = installInProcessEgressGuard();
  guard.allowHost(CANVAS_HOST);
  console.log(`[ix03-stack] stub Canvas https://${CANVAS_HOST} (routed to ${canvas.base}); egress guard on`);

  // ── the AI front: AI_SVC_URL for every TS service, set BEFORE their import
  // (learning-svc content-generator and family-svc curriculum-parse read it
  // at module load) ───────────────────────────────────────────────────────
  const { makeFakeGenerator } = await load("services/learning-svc/evals/fake-generator.ts");
  const aiFront = await startAiFront({
    aiSvcUrl: `http://127.0.0.1:${AI_SVC_PORT}`,
    generate: makeFakeGenerator() as FakeGenerate,
  });
  process.env.AI_SVC_URL = aiFront.url;
  mkdirSync(path.join(TMP, "syllabi"), { recursive: true });
  process.env.SYLLABUS_STORAGE_DIR = path.join(TMP, "syllabi");
  console.log(`[ix03-stack] AI front ${aiFront.url} (generate → fake generator "aivo-educore"; rest → real ai-svc)`);

  // ── the four REAL TypeScript services ──────────────────────────────────
  const { buildApp: buildFamilyApp } = await load("services/family-svc/src/index.ts");
  const familyApp = await buildFamilyApp();
  await familyApp.listen({ port: FAMILY_PORT, host: "127.0.0.1" });
  const { buildApp: buildLearningApp } = await load("services/learning-svc/src/index.ts");
  const learningApp = await buildLearningApp();
  await learningApp.listen({ port: LEARNING_PORT, host: "127.0.0.1" });
  const { buildApp: buildTutorApp } = await load("services/tutor-svc/src/index.ts");
  const tutorApp = await buildTutorApp();
  await tutorApp.listen({ port: TUTOR_PORT, host: "127.0.0.1" });
  const { buildApp: buildIntegrationApp } = await load("services/integration-svc/src/server.ts");
  const { InMemorySyncQueue } = await load("services/integration-svc/src/queue/retry.ts");
  const integrationApp = await buildIntegrationApp({ skipAuth: true, queue: new InMemorySyncQueue() });
  await integrationApp.listen({ port: INTEGRATION_PORT, host: "127.0.0.1" });
  console.log(
    `[ix03-stack] family ${FAMILY_PORT} · learning ${LEARNING_PORT} · tutor ${TUTOR_PORT} · integration ${INTEGRATION_PORT}`,
  );

  // ── sidecar helpers (real code, driven on demand) ──────────────────────
  const { correctAnswerFor, getTemplateById } = await load("packages/lesson-shell/src/index.ts");
  const { encryptConnectionCredentials } = await load("services/integration-svc/src/lib/credentials.ts");
  const { runOneParseJob } = await load("services/family-svc/src/lib/curriculum-parse.ts");
  // family-svc only starts its outbox cron when ASSESSMENT_SVC_URL is set
  // (index.ts), which the lane is not: the sidecar runs the SAME drain + the
  // SAME delivery (curriculum.* rows → brain-svc /internal/curriculum-event)
  // on demand, so a publish reaches brain-svc's pacing worker as in production.
  const { drainAdaptiveOutboxOnce } = await load("packages/db/src/index.ts");
  const { deliverFamilyOutboxRow } = await load("services/family-svc/src/lib/relationship-outbox.ts");
  const client = (db as unknown as { $client: any }).$client;

  const sidecar = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const respond = (status: number, body: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      const route = String(req.url ?? "").split("?")[0];
      try {
        if (req.method === "GET") {
          if (route === "/health") return respond(200, { status: "ok", stack: "ix03" });
          if (route === "/gateway/calls") return respond(200, gateway.calls);
          if (route === "/egress") return respond(200, { inProcess: guard.attempts, sentinel: sentinel.attempts });
          if (route === "/canvas/requests") return respond(200, canvas.requests);
          if (route === "/ai-front/calls") return respond(200, aiFront.calls);
          return respond(404, { error: "not_found" });
        }
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
        if (route === "/sql") {
          const rows = await client.unsafe(String(body.sql), body.params ?? []);
          return respond(200, { rows: Array.from(rows) });
        }
        if (route === "/sign-jwt") {
          return respond(200, { token: await security.signJWT(body.payload ?? {}, body.expiresIn ?? "30m") });
        }
        if (route === "/gateway/mode") return respond(200, gateway.mode(body ?? {}));
        if (route === "/gateway/reset") {
          gateway.reset();
          return respond(200, { ok: true });
        }
        if (route === "/canvas/config") return respond(200, canvas.configure(body ?? {}));
        if (route === "/integration/encrypt-credentials") {
          return respond(200, { credentials: encryptConnectionCredentials(body.credentials ?? {}) });
        }
        if (route === "/family/run-parse-jobs") {
          const ran: unknown[] = [];
          for (let i = 0; i < 20; i++) {
            const r = await runOneParseJob(db);
            if (!r.ran) break;
            ran.push(r);
          }
          return respond(200, { ran });
        }
        if (route === "/family/drain-outbox") {
          // A failed delivery is re-queued with backoff (nextAttemptAt in the
          // future), so the loop ends; the caller reads the totals + any row
          // left undelivered (that is the assertion surface, not a retry).
          const totals = { claimed: 0, delivered: 0, retried: 0, deadLettered: 0 };
          for (let i = 0; i < 20; i++) {
            const s = await drainAdaptiveOutboxOnce(db, { sourceService: "family-svc", deliver: deliverFamilyOutboxRow });
            for (const k of Object.keys(totals) as Array<keyof typeof totals>) totals[k] += s[k];
            if (s.claimed === 0) break;
          }
          const undelivered = await client.unsafe(
            `SELECT tenant_id, event_type, audience, status, attempts, last_error FROM adaptive_event_outbox
              WHERE source_service = 'family-svc' AND status <> 'delivered' ORDER BY created_at`,
          );
          return respond(200, { ...totals, undelivered: Array.from(undelivered) });
        }
        if (route === "/lesson-shell-state") {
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
              shell.lesson?.gradeBand ?? (shell.templateId ? getTemplateById?.(shell.templateId)?.gradeBand : null) ?? null,
            lessonTitle: shell.lesson?.title ?? null,
            skillCode: shell.lesson?.skillCode ?? null,
            templateId: shell.templateId ?? null,
            servedRole: shell.servedRole ?? null,
            graphSkillIds: shell.graphSkillIds ?? null,
            step: step ? { id: step.id, kind: step.kind, stage: step.stage ?? null } : null,
            answer: step ? correctAnswerFor(step) : null,
          });
        }
        return respond(404, { error: "not_found" });
      } catch (err: any) {
        return respond(500, { error: err?.message ?? String(err) });
      }
    });
  });
  await new Promise<void>((resolve) => sidecar.listen(SIDECAR_PORT, "127.0.0.1", resolve));

  console.log(
    "IX03_STACK_READY " +
      JSON.stringify({
        family: FAMILY_PORT,
        learning: LEARNING_PORT,
        tutor: TUTOR_PORT,
        integration: INTEGRATION_PORT,
        brain: BRAIN_PORT,
        aiSvc: AI_SVC_PORT,
        aiFront: aiFront.port,
        gateway: gateway.port,
        sentinel: sentinel.port,
        sidecar: SIDECAR_PORT,
        canvasHost: CANVAS_HOST,
      }),
  );

  const shutdown = async () => {
    try {
      sidecar.close();
      brainChild.kill("SIGTERM");
      aiChild.kill("SIGTERM");
      await Promise.allSettled([
        familyApp.close(),
        learningApp.close(),
        tutorApp.close(),
        integrationApp.close(),
        aiFront.close(),
        gateway.close(),
        canvas.close(),
        sentinel.close(),
      ]);
      guard.restore();
      net.restore();
      await teardown();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("[ix03-stack] fatal:", err);
  for (const child of children) child.kill("SIGTERM");
  process.exit(1);
});
