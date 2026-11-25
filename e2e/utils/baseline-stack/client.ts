/**
 * Spec-side harness for the baseline-readiness real-service stack.
 *
 * `startBaselineStack()` spawns utils/baseline-stack/launcher.ts as a child
 * `tsx` process (tsx resolved from packages/db/node_modules — the repo-root
 * `pnpm install` must have run). The launcher creates/migrates the target
 * Postgres database, imports the frozen assessment bank, and boots the REAL
 * assessment-svc + family-svc + data-governance-svc Fastify apps on local
 * ports. The returned handle gives the spec:
 *
 *   • base URLs for real HTTP against each service;
 *   • `sql()`         — parameterised SQL against the shared database
 *                       (seeding canonical entities + asserting persisted
 *                       state; never a substitute for the HTTP contracts);
 *   • `signJwt()`     — RS256 tokens verified by the services' own
 *                       @aivo/security verifyJWT (shared JWT_KEY_DIR);
 *   • `drainFamilyOutbox()` — one pass of family-svc's REAL durable outbox
 *                       drain, delivering relationship.* events over real
 *                       HTTP to assessment-svc's internal
 *                       relationship-event route;
 *   • seed helpers (tenant / user / learner / plan) shared by the spec.
 *
 * DATABASE_URL default: postgres://postgres:postgres@localhost:5432/
 * aivo_e2e_baseline_readiness (auto-created). Override with
 * E2E_BASELINE_DATABASE_URL to point at your own database.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { allocatePorts } from "../ports";

const repoRoot = path.resolve(__dirname, "..", "..", "..");

export const DEFAULT_DATABASE_URL =
  process.env.E2E_BASELINE_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5432/aivo_e2e_baseline_readiness";

export const INTERNAL_SERVICE_TOKEN = "e2e-baseline-internal-token";
export const INTERNAL_SERVICE_KEY = "e2e-baseline-internal-key";

export interface BaselineStack {
  assessmentUrl: string;
  familyUrl: string;
  dgovUrl: string;
  commsUrl: string;
  brainUrl: string;
  /** Set when the golden-journey services were requested (learning/recommendation). */
  learningUrl: string | null;
  recommendationUrl: string | null;
  /** Set when engagement-svc was requested (IX02 learning loop). */
  engagementUrl: string | null;
  /** Set when identity-svc was requested (adult workspace / accept-invite). */
  identityUrl: string | null;
  sidecarUrl: string;
  databaseUrl: string;
  internalToken: string;
  logs: string[];
  sql<T = Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]>;
  signJwt(payload: Record<string, unknown>, expiresIn?: string): Promise<string>;
  drainFamilyOutbox(): Promise<{
    claimed: number;
    delivered: number;
    retried: number;
    deadLettered: number;
  }>;
  /** One pass of assessment-svc's REAL outbox drain — delivers baseline.* /
   *  assessment.* rows over real HTTP to brain-svc (readiness recheck) and
   *  comms-svc (parent notifications). */
  drainAssessmentOutbox(): Promise<{
    claimed: number;
    delivered: number;
    retried: number;
    deadLettered: number;
  }>;
  stop(): Promise<void>;
}

async function postJson(url: string, body: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON error body */
  }
  return { status: res.status, json };
}

export interface StartBaselineStackOptions {
  /** Also boot learning-svc + recommendation-svc (golden journey, WS12). */
  goldenJourney?: boolean;
  /** Also boot engagement-svc (IX02 learning loop, BX04 XP consumer). */
  engagement?: boolean;
  /** Also boot identity-svc (adult workspace own-profile reads). */
  identity?: boolean;
  /** IX02: launcher-local ai-svc HTTP double (fake generator, model
   *  "aivo-educore") — the launcher sets its own AI_SVC_URL; nothing hosted. */
  aiStub?: boolean;
  /** Extra env for the launcher (deterministic scenario knobs). */
  extraEnv?: Record<string, string>;
  /** Boot the Python brain-svc (default true; it needs services/brain-svc/.venv). */
  brain?: boolean;
  /**
   * A REAL broker for assessment-svc's outbox drain (the real-infra
   * event-chain spec): event-spine rows publish to it with a JetStream
   * PubAck. Unset, NATS_URL is cleared and those rows stay queued.
   */
  natsUrl?: string;
}

export async function startBaselineStack(
  options: StartBaselineStackOptions = {},
): Promise<BaselineStack> {
  // Distinct, verified-free loopback ports (see utils/ports.ts for why the
  // old independent random draws collided: run 34709503705 handed 31284 to
  // both comms-svc and the sidecar).
  const ports = await allocatePorts([
    "sidecar",
    "assessment",
    "family",
    "dgov",
    "comms",
    "brain",
    "learning",
    "recommendation",
    "engagement",
    "identity",
  ]);
  const jwtKeyDir = mkdtempSync(path.join(os.tmpdir(), "aivo-e2e-jwt-"));
  const tsxBin = path.join(repoRoot, "packages/db/node_modules/.bin/tsx");
  const launcher = path.join(__dirname, "launcher.ts");

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: DEFAULT_DATABASE_URL,
    INTERNAL_SERVICE_TOKEN,
    JWT_KEY_DIR: jwtKeyDir,
    E2E_SIDECAR_PORT: String(ports.sidecar),
    E2E_ASSESSMENT_PORT: String(ports.assessment),
    E2E_FAMILY_PORT: String(ports.family),
    E2E_DGOV_PORT: String(ports.dgov),
    E2E_COMMS_PORT: String(ports.comms),
    E2E_BRAIN_PORT: String(ports.brain),
    ASSESSMENT_SVC_URL: `http://127.0.0.1:${ports.assessment}`,
    // Real downstream targets for assessment-svc's outbox drain (the drain
    // itself runs on demand via the sidecar, never as a background loop —
    // buildApp() does not start the fleet cron).
    BRAIN_SVC_URL: `http://127.0.0.1:${ports.brain}`,
    COMMS_SVC_URL: `http://127.0.0.1:${ports.comms}`,
    // comms-svc internal routes authenticate with x-internal-key.
    INTERNAL_SERVICE_KEY,
    // Deterministic, hermetic behaviour: adaptive baseline v2 on, reviewed
    // bank serving, no external model/services.
    AIVO_FEATURE_ADAPTIVE_BASELINE_V2: "true",
    AIVO_BASELINE_ITEM_MODE: "reviewed_bank",
    ...(options.goldenJourney
      ? {
          E2E_LEARNING_PORT: String(ports.learning),
          E2E_RECOMMENDATION_PORT: String(ports.recommendation),
          LEARNING_SVC_URL: `http://127.0.0.1:${ports.learning}`,
          RECOMMENDATION_SVC_URL: `http://127.0.0.1:${ports.recommendation}`,
        }
      : {}),
    ...(options.engagement
      ? {
          E2E_ENGAGEMENT_PORT: String(ports.engagement),
          ENGAGEMENT_SVC_URL: `http://127.0.0.1:${ports.engagement}`,
        }
      : {}),
    ...(options.identity
      ? {
          E2E_IDENTITY_PORT: String(ports.identity),
          IDENTITY_SVC_URL: `http://127.0.0.1:${ports.identity}`,
        }
      : {}),
    ...(options.aiStub ? { E2E_AI_STUB: "1" } : {}),
    ...(options.extraEnv ?? {}),
  };
  // No inherited AI endpoint ever leaks into the stack. With aiStub the
  // launcher sets its OWN loopback AI_SVC_URL after this is cleared.
  delete env.AI_SVC_URL;
  delete env.NATS_URL;
  if (options.natsUrl) env.NATS_URL = options.natsUrl;
  if (options.brain === false) env.E2E_SKIP_BRAIN_SVC = "1";

  const logs: string[] = [];
  const child: ChildProcess = spawn(tsxBin, [launcher], {
    env,
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout!.on("data", (d) => logs.push(String(d)));
  child.stderr!.on("data", (d) => logs.push(String(d)));

  const sidecarUrl = `http://127.0.0.1:${ports.sidecar}`;
  const deadline = Date.now() + 300_000; // first run migrates ~190 migrations
  let ready = false;
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });
  while (Date.now() < deadline) {
    if (exited) break;
    if (logs.some((l) => l.includes("BASELINE_STACK_READY"))) {
      try {
        const res = await fetch(`${sidecarUrl}/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        /* not yet */
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) {
    child.kill("SIGTERM");
    throw new Error(
      `baseline stack failed to start (exited=${exited}). Launcher output:\n${logs.join("")}`,
    );
  }

  const stack: BaselineStack = {
    assessmentUrl: `http://127.0.0.1:${ports.assessment}`,
    familyUrl: `http://127.0.0.1:${ports.family}`,
    dgovUrl: `http://127.0.0.1:${ports.dgov}`,
    commsUrl: `http://127.0.0.1:${ports.comms}`,
    brainUrl: `http://127.0.0.1:${ports.brain}`,
    learningUrl: options.goldenJourney ? `http://127.0.0.1:${ports.learning}` : null,
    recommendationUrl: options.goldenJourney ? `http://127.0.0.1:${ports.recommendation}` : null,
    engagementUrl: options.engagement ? `http://127.0.0.1:${ports.engagement}` : null,
    identityUrl: options.identity ? `http://127.0.0.1:${ports.identity}` : null,
    sidecarUrl,
    databaseUrl: DEFAULT_DATABASE_URL,
    internalToken: INTERNAL_SERVICE_TOKEN,
    logs,
    async sql(sqlText, params) {
      const { status, json } = await postJson(`${sidecarUrl}/sql`, { sql: sqlText, params });
      if (status !== 200) throw new Error(`sidecar /sql failed (${status}): ${json?.error}`);
      return json.rows;
    },
    async signJwt(payload, expiresIn) {
      const { status, json } = await postJson(`${sidecarUrl}/sign-jwt`, { payload, expiresIn });
      if (status !== 200) throw new Error(`sidecar /sign-jwt failed (${status}): ${json?.error}`);
      return json.token;
    },
    async drainFamilyOutbox() {
      const { status, json } = await postJson(`${sidecarUrl}/drain-family-outbox`, {});
      if (status !== 200) {
        throw new Error(`sidecar /drain-family-outbox failed (${status}): ${json?.error}`);
      }
      return json;
    },
    async drainAssessmentOutbox() {
      const { status, json } = await postJson(`${sidecarUrl}/drain-assessment-outbox`, {});
      if (status !== 200) {
        throw new Error(`sidecar /drain-assessment-outbox failed (${status}): ${json?.error}`);
      }
      return json;
    },
    async stop() {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 5_000);
        child.on("exit", () => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
  return stack;
}

// ─────────────────────────────────────────────────────────────────────────────
// Seed helpers (canonical entities that have no public creation API in the
// three services under test — tenants, users, learners, plan assignments).
// Everything relationship/policy/evidence-shaped goes through REAL HTTP in
// the spec instead.
// ─────────────────────────────────────────────────────────────────────────────

export interface SeededUser {
  id: string;
  email: string;
}

export async function seedTenant(
  stack: BaselineStack,
  name: string,
  type = "B2C_FAMILY",
): Promise<string> {
  const rows = await stack.sql<{ id: string }>(
    "INSERT INTO tenants (name, type) VALUES ($1, $2) RETURNING id",
    [`${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`, type],
  );
  return rows[0].id;
}

export async function seedUser(
  stack: BaselineStack,
  tenantId: string,
  role: string,
  name: string,
  opts: { email?: string; emailVerified?: boolean } = {},
): Promise<SeededUser> {
  const email =
    opts.email ??
    `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}-${Math.floor(
      Math.random() * 1e6,
    )}@e2e.test.local`;
  const rows = await stack.sql<{ id: string; email: string }>(
    `INSERT INTO users (tenant_id, name, role, email, email_verified)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, email`,
    [tenantId, name, role, email, opts.emailVerified ?? true],
  );
  return rows[0];
}

export async function seedLearner(
  stack: BaselineStack,
  tenantId: string,
  parentId: string,
  name: string,
  gradeLevel = "3",
): Promise<string> {
  const learnerUser = await seedUser(stack, tenantId, "LEARNER", `${name} (user)`);
  const rows = await stack.sql<{ id: string }>(
    `INSERT INTO learners (tenant_id, user_id, parent_id, name, grade_level)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [tenantId, learnerUser.id, parentId, name, gradeLevel],
  );
  return rows[0].id;
}

/** Premium plan assignment; family-svc resolves its current care-team limits. */
export async function seedPremiumPlan(
  stack: BaselineStack,
  learnerId: string,
  tenantId: string,
  accountOwnerId: string,
): Promise<void> {
  await stack.sql(
    `INSERT INTO learner_plan_assignments
       (learner_id, tenant_id, account_owner_id, plan_id, plan_version, status, sponsorship_type)
     VALUES ($1, $2, $3, 'premium', '2026-06-25.1', 'active', 'consumer')`,
    [learnerId, tenantId, accountOwnerId],
  );
}
