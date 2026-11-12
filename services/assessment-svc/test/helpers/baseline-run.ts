/**
 * Shared fixture + driver for the discovery-run suites that go through the
 * REAL routes against Postgres (baseline-finalization-state,
 * baseline-run-authority).
 *
 * Every identity here is synthetic and created per suite: a tenant, a primary
 * parent, and learners with their own learner account, an effective guardian
 * consent and a requirement-grade parent assessment (so the default readiness
 * policy admits a run). Nothing reads or writes a row it did not create, and
 * `cleanup()` removes everything by learner / tenant id.
 *
 * Lives under test/helpers/, outside the `test/*.test.ts` glob.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";

export interface RunItem {
  servedActivityId: string;
  servedItemId: string;
  choices?: Array<{ id: string }>;
  support?: unknown;
}

export interface StartBody {
  sessionId: string;
  item: RunItem | null;
  done: boolean;
  resumed?: boolean;
  awaitingFinalization?: boolean;
  itemsAnswered?: number;
  authority?: { capability: string; performance: string };
  finalization?: Record<string, any>;
}

export interface RespondBody {
  item: RunItem | null;
  done: boolean;
  sessionId: string;
  stateVersion: number;
  itemsAnswered: number;
  awaitingFinalization?: boolean;
  replayed?: boolean;
  phase: string;
}

/** The exact request a /respond was sent with, so a test can replay it. */
export interface SentAnswer {
  payload: Record<string, unknown>;
  body: RespondBody;
}

export interface SeededLearner {
  learnerId: string;
  learnerUserId: string;
}

export interface BaselineRunFixture {
  app: FastifyInstance;
  db: any;
  tenantId: string;
  parentId: string;
  /** PARENT token for the primary parent. */
  parentToken: string;
  /** PLATFORM_ADMIN token (platform support). */
  adminToken: string;
  /** `parentAssessment: false` leaves the primary parent's requirement outstanding. */
  seedLearner(opts?: { gradeLevel?: string; schoolId?: string | null; parentAssessment?: boolean }): Promise<SeededLearner>;
  /** A campus in the fixture tenant (two of them make the tenant multi-campus). */
  addSchool(name?: string): Promise<string>;
  get(path: string, token: string): ReturnType<FastifyInstance["inject"]>;
  learnerToken(l: SeededLearner): Promise<string>;
  token(claims: { sub?: string; role: string; tenantId?: string }): Promise<string>;
  addUser(role: string, opts?: { tenantId?: string }): Promise<{ id: string; email: string }>;
  start(learnerId: string, token: string, payload?: Record<string, unknown>): ReturnType<FastifyInstance["inject"]>;
  respond(learnerId: string, token: string, payload: Record<string, unknown>): ReturnType<FastifyInstance["inject"]>;
  finalize(learnerId: string, token: string, sessionId: string): ReturnType<FastifyInstance["inject"]>;
  finalization(learnerId: string, token: string, sessionId?: string): ReturnType<FastifyInstance["inject"]>;
  /** The payload that answers a served item (first choice; correctness is irrelevant). */
  answerPayload(sessionId: string, item: RunItem, operationId?: string): Record<string, unknown>;
  /** Answer `count` items (or every remaining one) and return each request + response. */
  answer(
    learnerId: string,
    token: string,
    from: { sessionId: string; item: RunItem | null },
    opts?: { count?: number },
  ): Promise<SentAnswer[]>;
  /** Start a run and answer it to its last item: the run awaits finalization. */
  runToLastAnswer(learnerId: string, token: string): Promise<{ sessionId: string; answers: SentAnswer[] }>;
  rows<T = Record<string, any>>(query: ReturnType<typeof sql>): Promise<T[]>;
  session(sessionId: string): Promise<Record<string, any>>;
  sessionsOf(learnerId: string): Promise<Array<{ id: string; status: string }>>;
  setConsent(learnerId: string, granted: boolean): Promise<void>;
  cleanup(): Promise<void>;
}

const FLAGS = { AIVO_FEATURE_ADAPTIVE_BASELINE_V2: "true", AIVO_BASELINE_ITEM_MODE: "reviewed_bank" } as const;

export async function createBaselineRunFixture(url: string, tenantName: string): Promise<BaselineRunFixture> {
  const flagsBefore: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(FLAGS)) {
    flagsBefore[k] = process.env[k];
    process.env[k] = v;
  }
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../../src/index.js");
  const db: any = createDb(url);
  const app: FastifyInstance = await buildApp(db);
  await app.ready();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const learnerIds: string[] = [];
  const extraTenantIds: string[] = [];
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, ${tenantName}, 'B2C_FAMILY')`);
  await db.execute(
    sql`INSERT INTO users (id, tenant_id, name, role, email, email_verified)
        VALUES (${parentId}, ${tenantId}, 'Primary Parent', 'PARENT', ${`parent-${parentId}@fixture.test`}, true)`,
  );

  const token = (claims: { sub?: string; role: string; tenantId?: string }) =>
    signJWT({ sub: claims.sub ?? randomUUID(), role: claims.role, tenantId: claims.tenantId ?? tenantId } as any);
  const parentToken = await token({ sub: parentId, role: "PARENT" });
  const adminToken = await token({ role: "PLATFORM_ADMIN" });

  // A plain array of plain objects: the driver returns an array subclass,
  // which strict deep equality would refuse to compare with a literal.
  const rows = async <T = Record<string, any>>(query: ReturnType<typeof sql>): Promise<T[]> => {
    const r = await db.execute(query);
    return Array.from((r.rows ?? r) as T[], (row) => ({ ...row }));
  };

  const inject = (method: "POST" | "GET", path: string, tok: string, payload?: Record<string, unknown>) =>
    app.inject({
      method,
      url: path,
      headers: { authorization: `Bearer ${tok}` },
      ...(payload !== undefined ? { payload } : {}),
    });

  const fx: BaselineRunFixture = {
    app,
    db,
    tenantId,
    parentId,
    parentToken,
    adminToken,
    token,
    rows,
    async addUser(role, opts = {}) {
      const id = randomUUID();
      const email = `${role.toLowerCase()}-${id}@fixture.test`;
      const t = opts.tenantId ?? tenantId;
      if (t !== tenantId && !extraTenantIds.includes(t)) {
        extraTenantIds.push(t);
        await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${t}, ${`${tenantName} (other)`}, 'B2C_FAMILY')`);
      }
      await db.execute(
        sql`INSERT INTO users (id, tenant_id, name, role, email, email_verified)
            VALUES (${id}, ${t}, ${`Fixture ${role}`}, ${role}, ${email}, true)`,
      );
      return { id, email };
    },
    get: (path, tok) => inject("GET", path, tok),
    async addSchool(name = `Fixture School ${randomUUID().slice(0, 8)}`) {
      const [school] = await rows<{ id: string }>(
        sql`INSERT INTO schools (tenant_id, name) VALUES (${tenantId}, ${name}) RETURNING id`,
      );
      return school.id;
    },
    async seedLearner(opts = {}) {
      const learnerId = randomUUID();
      const learnerUserId = randomUUID();
      learnerIds.push(learnerId);
      await db.execute(
        sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${learnerUserId}, ${tenantId}, 'Fixture Learner', 'LEARNER')`,
      );
      await db.execute(sql`
        INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level, school_id)
        VALUES (${learnerId}, ${tenantId}, ${learnerUserId}, ${parentId}, 'Fixture Learner', ${opts.gradeLevel ?? "3"}, ${opts.schoolId ?? null})`);
      // Guardian consent, the way the real consent step records it.
      await db.execute(sql`
        INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
        VALUES (${tenantId}, ${learnerId}, 'learner', 'child_data_collection', true, ${parentId}, 'parent', 'in_app_attestation')`);
      // Requirement-grade parent assessment: satisfies the default readiness policy.
      if (opts.parentAssessment !== false) {
        await db.execute(sql`
          INSERT INTO parent_assessments
            (tenant_id, learner_id, submitted_by, submitter_relationship,
             verified_education_decision_authority, communication_mode,
             device_interaction, response_method, responses, completed_at)
          VALUES
            (${tenantId}, ${learnerId}, ${parentId}, 'parent',
             true, 'verbal', 'independent', 'touch_select', '{}'::jsonb, now())`);
      }
      return { learnerId, learnerUserId };
    },
    learnerToken: (l) => token({ sub: l.learnerUserId, role: "LEARNER" }),
    start: (learnerId, tok, payload = {}) => inject("POST", `/api/baseline/${learnerId}/start`, tok, payload),
    respond: (learnerId, tok, payload) => inject("POST", `/api/baseline/${learnerId}/respond`, tok, payload),
    finalize: (learnerId, tok, sessionId) => inject("POST", `/api/baseline/${learnerId}/finalize`, tok, { sessionId }),
    finalization: (learnerId, tok, sessionId) =>
      inject("GET", `/api/baseline/${learnerId}/finalization${sessionId ? `?sessionId=${sessionId}` : ""}`, tok),
    answerPayload(sessionId, item, operationId = `op-${randomUUID()}`) {
      return {
        sessionId,
        servedActivityId: item.servedActivityId,
        servedItemId: item.servedItemId,
        operationId,
        response: item.choices?.[0]?.id ?? "0",
        responseTimeMs: 900,
        // Supported-retest servings carry a `support` block and need the phase marker.
        supported: item.support != null,
      };
    },
    async answer(learnerId, tok, from, opts = {}) {
      const sent: SentAnswer[] = [];
      let item = from.item;
      while (item && (opts.count === undefined || sent.length < opts.count) && sent.length < 300) {
        const payload = fx.answerPayload(from.sessionId, item);
        const res = await fx.respond(learnerId, tok, payload);
        assert.equal(res.statusCode, 200, res.body);
        const body = res.json() as RespondBody;
        sent.push({ payload, body });
        item = body.done ? null : body.item;
      }
      return sent;
    },
    async runToLastAnswer(learnerId, tok) {
      const res = await fx.start(learnerId, tok);
      assert.equal(res.statusCode, 200, res.body);
      const started = res.json() as StartBody;
      assert.ok(started.item?.servedItemId, "an instance-tracked serving");
      const answers = await fx.answer(learnerId, tok, started);
      assert.equal(answers.at(-1)?.body.done, true, "the run reached its last answer");
      return { sessionId: started.sessionId, answers };
    },
    async session(sessionId) {
      const [row] = await rows(sql`SELECT * FROM adaptive_baseline_sessions WHERE id = ${sessionId}`);
      assert.ok(row, `session ${sessionId} exists`);
      return row;
    },
    sessionsOf: (learnerId) =>
      rows(sql`SELECT id, status FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId} ORDER BY started_at, created_at`),
    async setConsent(learnerId, granted) {
      if (granted) {
        // The governance store's grant: refresh the latest row.
        await db.execute(sql`
          UPDATE consents SET granted = true, revoked_at = NULL
           WHERE id = (SELECT id FROM consents WHERE subject_id = ${learnerId} AND consent_type = 'child_data_collection'
                        ORDER BY created_at DESC LIMIT 1)`);
        return;
      }
      // The governance store's revoke: close every active row.
      await db.execute(sql`
        UPDATE consents SET granted = false, revoked_at = now()
         WHERE subject_id = ${learnerId} AND consent_type = 'child_data_collection' AND revoked_at IS NULL`);
    },
    async cleanup() {
      for (const [k, v] of Object.entries(flagsBefore)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      for (const learnerId of learnerIds) {
        // Attribution rows hang off the learner's requirements (no learner column).
        await db.execute(sql`
          DELETE FROM baseline_requirement_evidence_links
           WHERE requirement_id IN (SELECT id FROM baseline_requirements WHERE learner_id = ${learnerId})`);
        await db.execute(sql`DELETE FROM baseline_skill_evidence WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learner_skill_mastery WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learner_profiles WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM baseline_generated_items WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM adaptive_baseline_session_state_reconciliations WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM baseline_requirements WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM brain_clone_job_events WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM brain_clone_jobs WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM brain_profile_changes WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM consents WHERE subject_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM teacher_assessments WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM assessment_evidence WHERE learner_id = ${learnerId}`);
        await db.execute(sql`
          DELETE FROM access_grant_permissions
           WHERE grant_id IN (SELECT id FROM learner_access_grants WHERE learner_id = ${learnerId})`);
        await db.execute(sql`DELETE FROM learner_access_grants WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learner_teachers WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learner_caregivers WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learner_parents WHERE learner_id = ${learnerId}`);
        await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
      }
      for (const t of [tenantId, ...extraTenantIds]) {
        await db.execute(sql`DELETE FROM school_admin_assignments WHERE tenant_id = ${t}`);
        await db.execute(sql`DELETE FROM users WHERE tenant_id = ${t}`);
        await db.execute(sql`DELETE FROM schools WHERE tenant_id = ${t}`);
        await db.execute(sql`DELETE FROM tenants WHERE id = ${t}`);
      }
      await app.close();
      await db?.$client?.end?.({ timeout: 2 });
    },
  };
  return fx;
}

/**
 * Run `statement` in a transaction on its own connection and hold it
 * uncommitted — a competing writer caught mid-flight — until `commit()`.
 */
export async function holdUncommitted(
  db: any,
  statement: ReturnType<typeof sql>,
): Promise<{ pid: number; commit: () => Promise<void> }> {
  let commit!: () => void;
  const released = new Promise<void>((resolve) => (commit = resolve));
  let holding!: (pid: number) => void;
  let failed!: (err: unknown) => void;
  const held = new Promise<number>((resolve, reject) => {
    holding = resolve;
    failed = reject;
  });
  const tx = db
    .transaction(async (t: any) => {
      const r = await t.execute(sql`SELECT pg_backend_pid() AS pid`);
      await t.execute(statement);
      holding(Number(((r.rows ?? r) as Array<{ pid: number }>)[0].pid));
      await released;
    })
    .catch((err: unknown) => {
      failed(err);
      throw err;
    });
  const pid = await held;
  return {
    pid,
    commit: async () => {
      commit();
      await tx;
    },
  };
}

/** Wait until some backend is blocked on a lock held by backend `pid`. */
export async function waitUntilBlockedBy(db: any, pid: number): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    const r = await db.execute(
      sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`,
    );
    if (Number(((r.rows ?? r) as Array<{ n: number }>)[0]?.n ?? 0) > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`no statement ever waited on the held writer (pid ${pid})`);
}
