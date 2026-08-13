/**
 * Spec-side harness for the canonical IEP lifecycle real-infra stack.
 *
 * `startIepCanonicalStack()` spawns launcher.ts as a child `tsx` process
 * (tsx resolved from packages/db/node_modules — the repo-root `pnpm install`
 * must have run, same convention as e2e/utils/baseline-stack/client.ts).
 * The launcher spawns the REAL iep-svc as its OWN separate OS process
 * (`node dist/index.js`) against DATABASE_URL — which scripts/run.sh already
 * created and migrated against a scratch PostgreSQL 16 cluster — and exposes
 * a local sidecar for SQL seeding (used ONLY where iep-svc's wave-1 route
 * surface has no write path — see doc comments at each call site), JWT
 * minting, and outbox drain/replay/break-subject control for the
 * dead-letter scenario.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "..", "..");

function randPort(): number {
  return 21000 + Math.floor(Math.random() * 20000);
}

export interface DrainStats {
  claimed: number;
  delivered: number;
  retried: number;
  deadLettered: number;
}

export interface IepCanonicalStack {
  iepSvcUrl: string;
  databaseUrl: string;
  jwtKeyDir: string;
  logs: string[];
  sql<T = Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]>;
  signJwt(payload: Record<string, unknown>, expiresIn?: string): Promise<string>;
  drainOutbox(opts?: { batchSize?: number; backoffBaseMs?: number; maxAttempts?: number }): Promise<DrainStats>;
  replayDeadLetter(opts?: { ids?: string[]; limit?: number }): Promise<{ replayed: number }>;
  breakSubject(eventType: string): Promise<void>;
  unbreakSubject(eventType: string): Promise<void>;
  /** Scenario 5 (rollback proof): create a SEPARATE scratch database on the same cluster. */
  createDatabase(name: string): Promise<void>;
  /** Query a database OTHER than the suite's own live one (e.g. the rollback scratch db). */
  sqlRemote<T = Record<string, unknown>>(databaseUrl: string, sqlText: string, params?: unknown[]): Promise<T[]>;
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

export async function startIepCanonicalStack(): Promise<IepCanonicalStack> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not set — this stack must be launched via scripts/run.sh, which starts + migrates the scratch Postgres cluster first.",
    );
  }

  const sidecarPort = randPort();
  const iepSvcPort = randPort();
  const jwtKeyDir = mkdtempSync(path.join(os.tmpdir(), "aivo-e2e-iep-jwt-"));

  const tsxBin = path.join(repoRoot, "packages/db/node_modules/.bin/tsx");
  const launcher = path.join(__dirname, "launcher.ts");

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    JWT_KEY_DIR: jwtKeyDir,
    E2E_IEP_SIDECAR_PORT: String(sidecarPort),
    E2E_IEP_SVC_PORT: String(iepSvcPort),
  };

  const logs: string[] = [];
  const child: ChildProcess = spawn(tsxBin, [launcher], {
    env,
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
    // Detached (own process group): defensive isolation from the test
    // process's own process group / signal handling, so the launcher (and
    // its iep-svc child) can't be affected by unrelated child-process
    // activity elsewhere in the same test run (e.g. S23's own child
    // processes).
    detached: true,
  });
  child.stdout!.on("data", (d) => {
    logs.push(String(d));
    process.stdout.write(`[iep-canonical stack] ${d}`);
  });
  child.stderr!.on("data", (d) => {
    logs.push(String(d));
    process.stderr.write(`[iep-canonical stack] ${d}`);
  });
  child.on("exit", (code, signal) => {
    process.stdout.write(`[iep-canonical stack] launcher process exited (code=${code}, signal=${signal})\n`);
  });

  const sidecarUrl = `http://127.0.0.1:${sidecarPort}`;
  const deadline = Date.now() + 120_000;
  let ready = false;
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });
  while (Date.now() < deadline) {
    if (exited) break;
    if (logs.some((l) => l.includes("IEP_CANONICAL_STACK_READY"))) {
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
    await new Promise((r) => setTimeout(r, 400));
  }
  if (!ready) {
    child.kill("SIGTERM");
    throw new Error(`iep-canonical stack failed to start (exited=${exited}). Launcher output:\n${logs.join("")}`);
  }

  const stack: IepCanonicalStack = {
    iepSvcUrl: `http://127.0.0.1:${iepSvcPort}`,
    databaseUrl,
    jwtKeyDir,
    logs,
    async sql(sqlText, params) {
      const { status, json } = await postJson(`${sidecarUrl}/sql`, { sql: sqlText, params });
      if (status !== 200) throw new Error(`sidecar /sql failed (${status}): ${json?.error}\n${json?.stack ?? ""}`);
      return json.rows;
    },
    async signJwt(payload, expiresIn) {
      const { status, json } = await postJson(`${sidecarUrl}/sign-jwt`, { payload, expiresIn });
      if (status !== 200) throw new Error(`sidecar /sign-jwt failed (${status}): ${json?.error}`);
      return json.token;
    },
    async drainOutbox(opts = {}) {
      const { status, json } = await postJson(`${sidecarUrl}/drain-outbox`, opts);
      if (status !== 200) throw new Error(`sidecar /drain-outbox failed (${status}): ${json?.error}`);
      return json;
    },
    async replayDeadLetter(opts = {}) {
      const { status, json } = await postJson(`${sidecarUrl}/replay-dead-letter`, opts);
      if (status !== 200) throw new Error(`sidecar /replay-dead-letter failed (${status}): ${json?.error}`);
      return json;
    },
    async breakSubject(eventType) {
      const { status, json } = await postJson(`${sidecarUrl}/break-subject`, { eventType });
      if (status !== 200) throw new Error(`sidecar /break-subject failed (${status}): ${json?.error}`);
    },
    async unbreakSubject(eventType) {
      const { status, json } = await postJson(`${sidecarUrl}/unbreak-subject`, { eventType });
      if (status !== 200) throw new Error(`sidecar /unbreak-subject failed (${status}): ${json?.error}`);
    },
    async createDatabase(name) {
      const { status, json } = await postJson(`${sidecarUrl}/create-database`, { name });
      if (status !== 200) throw new Error(`sidecar /create-database failed (${status}): ${json?.error}`);
    },
    async sqlRemote(databaseUrl, sqlText, params) {
      const { status, json } = await postJson(`${sidecarUrl}/sql-remote`, { databaseUrl, sql: sqlText, params });
      if (status !== 200) throw new Error(`sidecar /sql-remote failed (${status}): ${json?.error}`);
      return json.rows;
    },
    async stop() {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 8_000);
        child.on("exit", () => {
          clearTimeout(t);
          resolve();
        });
      });
      try {
        rmSync(jwtKeyDir, { recursive: true, force: true });
      } catch {
        /* best-effort */
      }
    },
  };
  return stack;
}

// ─────────────────────────────────────────────────────────────────────────────
// Identity seed helpers (SQL — tenants/schools/users/learners have no public
// creation API in iep-svc, which is the SOLE writer of sped_* tables only;
// everything sped_*-shaped in the spec goes through real HTTP instead).
// ─────────────────────────────────────────────────────────────────────────────

export interface SeededUser {
  id: string;
  email: string;
}

let counter = 0;
function uniq(label: string): string {
  counter += 1;
  return `${label}-${Date.now()}-${counter}`;
}

export async function seedTenant(stack: IepCanonicalStack, name: string): Promise<string> {
  const rows = await stack.sql<{ id: string }>(
    `INSERT INTO tenants (name, type) VALUES ($1, 'B2B_DISTRICT') RETURNING id`,
    [uniq(name)],
  );
  return rows[0].id;
}

/** A district IS the tenant boundary in this platform (see plans.ts's own doc comment on districtId = tenantId) — no separate district table exists. */
export async function seedSchool(stack: IepCanonicalStack, tenantId: string, name: string): Promise<string> {
  const rows = await stack.sql<{ id: string }>(
    `INSERT INTO schools (tenant_id, name) VALUES ($1, $2) RETURNING id`,
    [tenantId, uniq(name)],
  );
  return rows[0].id;
}

export async function seedUser(
  stack: IepCanonicalStack,
  tenantId: string,
  role: string,
  name: string,
  opts: { schoolId?: string } = {},
): Promise<SeededUser> {
  const email = `${uniq(name.toLowerCase().replace(/[^a-z0-9]+/g, "-"))}@e2e.iep-canonical.test.local`;
  const rows = await stack.sql<{ id: string; email: string }>(
    `INSERT INTO users (tenant_id, name, role, email, email_verified, school_id)
     VALUES ($1, $2, $3, $4, true, $5) RETURNING id, email`,
    [tenantId, name, role, email, opts.schoolId ?? null],
  );
  return rows[0];
}

export async function seedLearner(
  stack: IepCanonicalStack,
  tenantId: string,
  schoolId: string,
  parentId: string,
  name: string,
): Promise<string> {
  const learnerUser = await seedUser(stack, tenantId, "LEARNER", `${name} (user)`);
  const rows = await stack.sql<{ id: string }>(
    `INSERT INTO learners (tenant_id, user_id, parent_id, name, grade_level, school_id)
     VALUES ($1, $2, $3, $4, '5', $5) RETURNING id`,
    [tenantId, learnerUser.id, parentId, name, schoolId],
  );
  return rows[0].id;
}

/** Mint a JWT verified exactly the way iep-svc's `authenticate` preHandler does (`@aivo/security#verifyJWT`, shared JWT_KEY_DIR). */
export async function mintToken(
  stack: IepCanonicalStack,
  claims: { sub: string; tenantId?: string; role?: string; permissions?: string[] },
): Promise<string> {
  return stack.signJwt(claims, "30m");
}

/**
 * Grant a base-platform `teacher`/`therapist` relationship on a learner
 * (`learner_access_grants`, ACCEPTED) — the platform-wide relationship
 * `resolveLearnerAccess` (packages/db) reads BEFORE iep-svc's own
 * `sped_team_memberships`/`sped_service_prescriptions` overlay ever runs.
 * Needed for plan CREATION specifically: `sped_team_memberships` is
 * plan-scoped (a NOT NULL FK to `sped_iep_plans.id`) and so cannot exist
 * before a plan does, yet `POST /api/iep/plans` itself requires
 * `requireStaffOnLearner` to already resolve a staff relationship. A real
 * district would roster this via SIS/SSO sync; this is the SQL-equivalent
 * seed for the same base relationship table every other service resolves
 * staff access from.
 */
export async function seedTeacherGrant(
  stack: IepCanonicalStack,
  input: { tenantId: string; learnerId: string; grantedBy: string; userId: string; relationship: "district_teacher" | "district_therapist"; schoolId?: string },
): Promise<string> {
  const rows = await stack.sql<{ id: string }>(
    `INSERT INTO learner_access_grants (tenant_id, learner_id, granted_by, user_id, relationship, invitation_source, status, school_id)
     VALUES ($1,$2,$3,$4,$5,'district','ACCEPTED',$6) RETURNING id`,
    [input.tenantId, input.learnerId, input.grantedBy, input.userId, input.relationship, input.schoolId ?? null],
  );
  return rows[0].id;
}

/**
 * Record a referral IDEA event (`sped_idea_events`). iep-svc has NO HTTP
 * route that writes this table anywhere in its wave-1 route surface — only
 * `routes/read-models.ts` reads it (timeline evaluation for staff caseload).
 * SQL is the only way to seed it; documented explicitly at every call site
 * per the suite's rules on real defects.
 */
export async function seedIdeaEvent(
  stack: IepCanonicalStack,
  scope: { tenantId: string; districtId: string; schoolId: string; learnerId: string },
  input: { eventType: string; occurredAt: string; note?: string },
): Promise<string> {
  const rows = await stack.sql<{ id: string }>(
    `INSERT INTO sped_idea_events (tenant_id, district_id, school_id, learner_id, event_type, occurred_at, note, created_by, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,'system') RETURNING id`,
    [scope.tenantId, scope.districtId, scope.schoolId, scope.learnerId, input.eventType, input.occurredAt, input.note ?? null],
  );
  return rows[0].id;
}

