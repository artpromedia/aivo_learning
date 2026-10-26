/**
 * IX04 LMS-passback E2E stack launcher.
 *
 * Boots the REAL services the "district connects once → teacher assigns →
 * work lands in the gradebook" journey crosses, in ONE process via their own
 * `buildApp()` factories, against ONE scratch Postgres 16 database:
 *
 *   identity-svc     /internal/lms/link-user (JIT teacher / learner accounts)
 *   tenant-svc       /internal/lms/course-link, /internal/lms/enroll,
 *                    PUT /api/lms/student-data-consent (district consent basis)
 *   integration-svc  LTI Dynamic Registration, OIDC login + launch (JIT),
 *                    deep linking, /internal/lms/events intake, the passback
 *                    worker, POST /api/lms/assignments (Google Classroom)
 *
 * plus, as a SIDECAR, the stub LMS — an LTI 1.3 platform and the Google
 * Classroom API — from services/integration-svc/src/__tests__/
 * ix04-journey-stubs.ts (imported by path, the way the learning-loop
 * launcher imports learning-svc's fake generator). The ONLY seam is the
 * network: stub hosts (https names) resolve to a public address for the SSRF
 * guard and their requests are carried to the sidecar's loopback listeners
 * (installFakeInternet). No service code is injected or patched.
 *
 * The lesson completion enters at learning-svc's REAL producer
 * (emitLessonLmsActivityEvent — the function lesson-shell's completion
 * transaction calls through emitLessonCompletedEvent) and leaves through
 * learning-svc's REAL outbox deliverer (deliverLearningOutboxRow → real HTTP
 * to integration-svc). The lesson-shell HTTP walk itself is the
 * learning-loop lane's job and is not repeated here.
 *
 * Local-only test sidecar (never part of any service):
 *   GET  /health
 *   POST /sql                  parameterised SQL (seeding + assertions)
 *   POST /sign-jwt             identity tokens, verified by every service
 *   GET  /stub-lms/state       what the stub LMS received / holds
 *   POST /stub-lms/config      failNextScores / failNextPatches / toolJwksUrl / gcStudents
 *   POST /stub-lms/sign-launch the platform signs an id_token for {nonce, input}
 *   POST /stub-lms/accept-deep-link   the platform verifies AIVO's response, creates links
 *   POST /stub-lms/privacy-audit      offenders among every request the stub LMS received
 *   POST /complete-lesson      learning-svc's producer in a real transaction
 *   POST /drain-learning-outbox        learning-svc's REAL drain + deliverer
 *   POST /drain-lms-passback   integration-svc's REAL passback drain (optional nowOffsetMs)
 *
 * Env contract (set by utils/lms-stack/client.ts): DATABASE_URL,
 * INTERNAL_SERVICE_TOKEN, JWT_KEY_DIR, E2E_SIDECAR_PORT, E2E_INTEGRATION_PORT,
 * E2E_IDENTITY_PORT, E2E_TENANT_PORT, E2E_LMS_HOST, E2E_APP_URL.
 */
import { createServer } from "node:http";
import { generateKeyPairSync } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const load = (rel: string) => import(pathToFileURL(path.join(repoRoot, rel)).href);

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`[lms-stack] missing required env ${name}`);
    process.exit(1);
  }
  return v;
}

const DATABASE_URL = requiredEnv("DATABASE_URL");
const SIDECAR_PORT = Number(requiredEnv("E2E_SIDECAR_PORT"));
const INTEGRATION_PORT = Number(requiredEnv("E2E_INTEGRATION_PORT"));
const IDENTITY_PORT = Number(requiredEnv("E2E_IDENTITY_PORT"));
const TENANT_PORT = Number(requiredEnv("E2E_TENANT_PORT"));
const LMS_HOST = process.env.E2E_LMS_HOST || "lms.e2e-district.example";
const APP_URL = process.env.E2E_APP_URL || "https://app.aivo-e2e.example";
const GC_ACCESS_TOKEN = "e2e-google-classroom-access-token";
requiredEnv("INTERNAL_SERVICE_TOKEN");
requiredEnv("JWT_KEY_DIR");

async function ensureDatabaseExists(url: string): Promise<void> {
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace(/^\//, "");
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
      console.log(`[lms-stack] created database ${dbName}`);
    }
  } finally {
    await closeDb(adminDb);
  }
}

async function main() {
  await ensureDatabaseExists(DATABASE_URL);
  const { provisionTestDatabase } = await load("packages/db/src/test-helpers.ts");
  const { db, teardown } = await provisionTestDatabase(DATABASE_URL);
  console.log("[lms-stack] migrations applied");

  const security = await load("packages/security/src/index.ts");
  await security.initKeys();

  // ── the outside world: stub LMS behind the network seam ──────────────────
  const stubs = await load("services/integration-svc/src/__tests__/ix04-journey-stubs.ts");
  const net = stubs.installFakeInternet();
  const platform = await stubs.startStubLtiPlatform({ host: LMS_HOST, fakeInternet: net });
  const classroom = await stubs.startStubGoogleClassroom({ fakeInternet: net, accessToken: GC_ACCESS_TOKEN });
  console.log(`[lms-stack] stub LMS: LTI platform https://${LMS_HOST}, Google Classroom API (sidecar listeners)`);

  // ── service configuration (what the deployment's env would carry) ───────
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  process.env.LTI_PRIVATE_KEY = privateKey;
  process.env.APP_URL = APP_URL;
  process.env.LTI_TARGET_ORIGIN_ALLOWLIST = APP_URL;
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${IDENTITY_PORT}`;
  process.env.TENANT_SVC_URL = `http://127.0.0.1:${TENANT_PORT}`;
  process.env.INTEGRATION_SVC_URL = `http://127.0.0.1:${INTEGRATION_PORT}`;
  process.env.INTEGRATION_PUBLIC_URL = `http://127.0.0.1:${INTEGRATION_PORT}`;
  // The base configmap keeps these "false"; the district's deployment turns them on.
  process.env.AIVO_FEATURE_LTI_13 = "true";
  process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
  process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "true";

  // ── the three REAL service apps ──────────────────────────────────────────
  const { buildApp: buildIdentityApp } = await load("services/identity-svc/src/index.ts");
  const identityApp = await buildIdentityApp();
  await identityApp.listen({ port: IDENTITY_PORT, host: "127.0.0.1" });
  console.log(`[lms-stack] identity-svc listening on ${IDENTITY_PORT}`);

  const { buildApp: buildTenantApp } = await load("services/tenant-svc/src/server.ts");
  const tenantApp = await buildTenantApp();
  await tenantApp.listen({ port: TENANT_PORT, host: "127.0.0.1" });
  console.log(`[lms-stack] tenant-svc listening on ${TENANT_PORT}`);

  const { buildApp: buildIntegrationApp } = await load("services/integration-svc/src/server.ts");
  const integrationApp = await buildIntegrationApp();
  await integrationApp.listen({ port: INTEGRATION_PORT, host: "127.0.0.1" });
  console.log(`[lms-stack] integration-svc listening on ${INTEGRATION_PORT}`);

  // ── real producer / drains, driven on demand ─────────────────────────────
  const { emitLessonLmsActivityEvent } = await load("services/learning-svc/src/services/lms-activity-event.ts");
  const { deliverLearningOutboxRow } = await load("services/learning-svc/src/services/mastery-signal-emitter.ts");
  const { drainAdaptiveOutboxOnce } = await load("packages/db/src/adaptive-outbox.ts");
  const { drainLmsPassbackOnce } = await load("services/integration-svc/src/passback/worker.ts");
  const { findForbiddenField } = await load("services/integration-svc/src/passback/event.ts");

  const client = (db as unknown as { $client: any }).$client;

  function stubState() {
    return {
      issuer: platform.issuer,
      clientId: platform.clientId,
      deploymentId: platform.deploymentId,
      registeredJwksUri: platform.registeredJwksUri(),
      registrations: platform.registrations,
      tokenGrants: platform.tokenGrants,
      lineItems: [...platform.lineItems.values()],
      resourceLinks: [...platform.resourceLinks.values()],
      platformRequests: platform.requests.map((r: any) => ({ method: r.method, url: r.url })),
      googleClassroom: {
        courseWork: [...classroom.courseWork.values()].map((cw: any) => ({
          id: cw.id,
          courseId: cw.courseId,
          body: cw.body,
          submissions: [...cw.submissions.values()],
        })),
        requests: classroom.requests.map((r: any) => ({ method: r.method, url: r.url, body: r.body })),
      },
    };
  }

  const sidecar = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const respond = (status: number, body: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      try {
        if (req.method === "GET" && req.url === "/health") return respond(200, { status: "ok", stack: "lms-passback" });
        if (req.method === "GET" && req.url === "/stub-lms/state") return respond(200, stubState());
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
        if (req.method === "POST" && req.url === "/sql") {
          const rows = await client.unsafe(String(body.sql), body.params ?? []);
          return respond(200, { rows: Array.from(rows) });
        }
        if (req.method === "POST" && req.url === "/sign-jwt") {
          return respond(200, { token: await security.signJWT(body.payload ?? {}, body.expiresIn ?? "30m") });
        }
        if (req.method === "POST" && req.url === "/stub-lms/config") {
          if (typeof body.failNextScores === "number") platform.failNextScores = body.failNextScores;
          if (typeof body.failNextPatches === "number") classroom.failNextPatches = body.failNextPatches;
          if (body.toolJwksUrl !== undefined) platform.toolJwksUrl = body.toolJwksUrl;
          for (const [courseId, ids] of Object.entries((body.gcStudents ?? {}) as Record<string, string[]>)) {
            classroom.students.set(courseId, new Set(ids));
          }
          return respond(200, { ok: true });
        }
        if (req.method === "POST" && req.url === "/stub-lms/sign-launch") {
          const input = { ...body.input };
          if (typeof input.resourceLinkId === "string") {
            input.resourceLink = platform.resourceLinks.get(input.resourceLinkId) ?? null;
            delete input.resourceLinkId;
          }
          return respond(200, { idToken: await platform.signLaunch(String(body.nonce), input) });
        }
        if (req.method === "POST" && req.url === "/stub-lms/accept-deep-link") {
          try {
            return respond(200, { links: await platform.acceptDeepLinkingResponse(String(body.jwt)) });
          } catch (err: any) {
            return respond(422, { error: "deep_link_response_rejected", detail: String(err?.code ?? err?.message ?? err) });
          }
        }
        if (req.method === "POST" && req.url === "/stub-lms/privacy-audit") {
          const sentinels = (body.sentinels ?? []) as string[];
          const offenders: Array<{ to: string; method: string; url: string; problem: string }> = [];
          for (const [to, list] of [["lti-platform", platform.requests], ["google-classroom", classroom.requests]] as const) {
            for (const r of list as any[]) {
              const serialized = `${r.url} ${r.raw}`;
              for (const s of sentinels) if (s && serialized.includes(s)) offenders.push({ to, method: r.method, url: r.url, problem: `sentinel:${s}` });
              if (r.body && typeof r.body === "object") {
                const field = findForbiddenField(r.body);
                if (field) offenders.push({ to, method: r.method, url: r.url, problem: `forbidden_field:${field}` });
              }
            }
          }
          return respond(200, { inspected: platform.requests.length + classroom.requests.length, offenders });
        }
        if (req.method === "POST" && req.url === "/complete-lesson") {
          // learning-svc's producer, inside a transaction — exactly what the
          // lesson-shell completion transaction runs (via emitLessonCompletedEvent).
          const result = await db.transaction((tx: unknown) =>
            emitLessonLmsActivityEvent(
              tx,
              {
                sessionId: String(body.sessionId),
                tenantId: String(body.tenantId),
                learnerId: String(body.learnerId),
                tutorSlug: body.tutorSlug ?? null,
                mode: body.mode === "homework" ? "homework" : "lesson",
                graphSkillIds: Array.isArray(body.graphSkillIds) ? body.graphSkillIds : [],
              },
              { occurredAt: body.occurredAt ?? new Date(), unitId: body.unitId ?? null },
            ),
          );
          return respond(200, result);
        }
        if (req.method === "POST" && req.url === "/drain-learning-outbox") {
          return respond(
            200,
            await drainAdaptiveOutboxOnce(db, { sourceService: "learning-svc", deliver: deliverLearningOutboxRow, batchSize: 500 }),
          );
        }
        if (req.method === "POST" && req.url === "/drain-lms-passback") {
          const now = typeof body.nowOffsetMs === "number" ? new Date(Date.now() + body.nowOffsetMs) : undefined;
          return respond(200, await drainLmsPassbackOnce(db, now ? { now } : {}));
        }
        return respond(404, { error: "not_found" });
      } catch (err: any) {
        return respond(500, { error: err?.message ?? String(err) });
      }
    });
  });
  await new Promise<void>((resolve) => sidecar.listen(SIDECAR_PORT, "127.0.0.1", resolve));
  console.log(`[lms-stack] sidecar listening on ${SIDECAR_PORT}`);
  console.log(
    "LMS_STACK_READY " +
      JSON.stringify({ identity: IDENTITY_PORT, tenant: TENANT_PORT, integration: INTEGRATION_PORT, sidecar: SIDECAR_PORT, lmsHost: LMS_HOST }),
  );

  const shutdown = async () => {
    try {
      sidecar.close();
      await Promise.allSettled([integrationApp.close(), tenantApp.close(), identityApp.close(), platform.close(), classroom.close()]);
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
  console.error("[lms-stack] fatal:", err);
  process.exit(1);
});
