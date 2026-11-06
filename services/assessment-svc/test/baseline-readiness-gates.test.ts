/**
 * Care-team readiness gates on the adaptive baseline (ADR 0014 Decision 3):
 *   - start answers 409 baseline_prerequisites_incomplete when a required
 *     teacher input is missing — and creates NO session row;
 *   - the legacy generation route consults the SAME resolver (same 409);
 *   - an allowed start PINS the policy (set id/version/hash + snapshot id);
 *   - finalize re-checks the PINNED set: a mid-run revocation parks the run
 *     as a resumable 409 pending_resolution — responses preserved, no clone
 *     job, no placement;
 *   - after the parent waives the broken requirement, finalize succeeds and
 *     the queued clone job is stamped with policyVersion (policy hash) +
 *     sourceSnapshotHash (the allow snapshot's hash), with evidence links
 *     written for every satisfied requirement;
 *   - the readiness history endpoint returns the persisted gate snapshots.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let flagBefore: string | undefined;

const tenantId = randomUUID();
let parentId = "";
let learnerId = "";
let learnerUserId = "";
let teacherId = "";
let teacherRelId = "";
let parentToken = "";
let teacherReqId = "";
let pinnedSetId = "";
let pinnedPolicyHash = "";
let sessionId = "";

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { provisionTestDatabase, tenants, users, learners, learnerTeachers, parentAssessments } =
    await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values({ id: tenantId, name: "Gates Tenant", type: "B2C_FAMILY" } as any);
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        name,
        role,
        email: `gates-${name.toLowerCase().replace(/\s+/g, "")}-${Date.now()}@test.local`,
      } as any)
      .returning();
    return u;
  };
  const parent = await mkUser("PARENT", "Gate Parent");
  const learnerUser = await mkUser("LEARNER", "Gate Kid");
  const teacher = await mkUser("TEACHER", "Gate Teacher");
  parentId = parent.id;
  learnerUserId = learnerUser.id;
  teacherId = teacher.id;
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Gate Kid",
      gradeLevel: "3",
    } as any)
    .returning();
  learnerId = learner.id;
  // Guardian consent — readiness fails closed without it (BD-1 item 2).
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId, tenantId, parentId: parent.id });
  const [rel] = await db
    .insert(learnerTeachers)
    .values({
      tenantId,
      learnerId,
      teacherEmail: "gate-teacher@test.local",
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any)
    .returning();
  teacherRelId = rel.id;
  await db.insert(parentAssessments).values({
    tenantId,
    learnerId,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: { a: 1 },
    completedAt: new Date(),
  } as any);

  parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);

  // Parent policy edit: the teacher's structured input is REQUIRED.
  const put = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      requirements: [
        {
          evidenceType: "teacher_assessment",
          requirementScope: "member_specific",
          relationshipId: teacherRelId,
          assessorUserId: teacherId,
          required: true,
        },
      ],
    },
  });
  if (put.statusCode !== 200) throw new Error(`seed PUT failed: ${put.body}`);
  const putBody = put.json() as any;
  teacherReqId = putBody.requirements.find(
    (r: any) => r.evidenceType === "teacher_assessment",
  ).id;
  pinnedSetId = putBody.requirementSet.id;
  pinnedPolicyHash = putBody.requirementSet.policyHash;
});

after(async () => {
  if (SKIP) return;
  if (flagBefore === undefined) delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  else process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  await db.execute(sql`DELETE FROM learner_skill_mastery WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_profiles WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_generated_items WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM brain_clone_job_events WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM brain_clone_jobs WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM teacher_assessments WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM brain_profile_changes WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_teachers WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
  await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tenantId}`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
  await app.close();
  if (teardown) await teardown();
});

const auth = () => ({ authorization: `Bearer ${parentToken}` });

test("start is refused 409 while the required teacher input is missing — no session row", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: auth(),
    payload: {},
  });
  assert.equal(res.statusCode, 409, res.body);
  const body = res.json() as any;
  assert.equal(body.error, "baseline_prerequisites_incomplete");
  assert.equal(body.code, "baseline_prerequisites_incomplete");
  assert.equal(body.readiness.canStart, false);
  assert.equal(body.readiness.readinessVersion, "baseline-readiness-2.0");
  assert.ok(
    body.readiness.blockers.some((b: any) => b.code === "required_assessment_incomplete"),
    JSON.stringify(body.readiness.blockers),
  );

  const sessions = await db.execute(
    sql`SELECT id FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`,
  );
  assert.equal((sessions as any[]).length, 0, "blocked start creates NO session row");

  const snaps = (await db.execute(
    sql`SELECT trigger, can_start FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId} AND trigger = 'baseline_start'`,
  )) as any[];
  assert.ok(snaps.length >= 1, "the refusal snapshot is persisted");
  assert.equal(snaps[0].can_start, false);
});

test("legacy generation route consults the same resolver (same 409)", { skip: SKIP }, async () => {
  // The batch-LLM generation route is retired (410) unless the
  // legacyClientBaseline escape hatch is on (see
  // test/baseline-legacy-retirement.test.ts for the 410 contract). The
  // readiness-gate parity assertion here is about the FLAG-ON path.
  const flagWas = process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
  process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = "true";
  try {
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/baseline/${learnerId}`,
      headers: auth(),
    });
    assert.equal(res.statusCode, 409, res.body);
    const body = res.json() as any;
    assert.equal(body.code, "baseline_prerequisites_incomplete");
    assert.equal(body.readiness.canStart, false);
  } finally {
    if (flagWas === undefined) delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
    else process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = flagWas;
  }
});

test("requirement-grade teacher submission unlocks start; the session pins the policy", { skip: SKIP }, async () => {
  const { teacherAssessments } = await import("@aivo/db");
  await db.insert(teacherAssessments).values({
    tenantId,
    learnerId,
    submittedBy: teacherId,
    instrumentVersion: "teacher-v2",
    observations: "Learns best with visual anchors.",
    strengths: ["patterns"],
    completedAt: new Date(),
  } as any);

  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: auth(),
    payload: {},
  });
  assert.equal(res.statusCode, 200, res.body);
  sessionId = (res.json() as any).sessionId;

  const [session] = (await db.execute(
    sql`SELECT requirement_set_id, requirement_set_version, policy_hash, readiness_snapshot_id
        FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
  )) as any[];
  assert.equal(session.requirement_set_id, pinnedSetId, "pins the ACTIVE set");
  assert.equal(session.requirement_set_version, 2);
  assert.equal(session.policy_hash, pinnedPolicyHash);
  assert.ok(session.readiness_snapshot_id, "pins the start snapshot");

  const [snap] = (await db.execute(
    sql`SELECT baseline_session_id, trigger, can_start FROM baseline_readiness_snapshots
        WHERE id = ${session.readiness_snapshot_id}`,
  )) as any[];
  assert.equal(snap.trigger, "baseline_start");
  assert.equal(snap.can_start, true);
  assert.equal(snap.baseline_session_id, sessionId, "snapshot links back to the session");

  // baseline.started rides the durable outbox.
  const outbox = (await db.execute(
    sql`SELECT event_type FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`,
  )) as any[];
  assert.ok(outbox.some((r) => r.event_type === "baseline.started"));
});

test("finalize re-checks the PINNED set: revoke mid-run → resumable 409, nothing committed", { skip: SKIP }, async () => {
  // Drive the adaptive run to completion.
  type Item = {
    servedActivityId: string;
    servedItemId?: string;
    choices?: Array<{ id: string }>;
    support?: unknown;
  };
  let res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: auth(),
    payload: {},
  });
  assert.equal(res.statusCode, 200, res.body);
  let body = res.json() as { sessionId: string; item?: Item; done: boolean; resumed?: boolean };
  assert.equal(body.sessionId, sessionId, "resume keeps the pinned session");
  let item = body.item;
  let done = body.done;
  let guard = 0;
  let answered = 0;
  // Mirrors the e2e driver: the loop ends when the runner stops OR the
  // served pool is exhausted (a small frozen bank ends by exhaustion) —
  // finalize is legal in either state.
  while (!done && item && guard++ < 300) {
    const r = await app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/respond`,
      headers: auth(),
      payload: {
        sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: item.choices?.[0]?.id ?? "0",
        responseTimeMs: 900,
        supported: item.support != null,
      },
    });
    assert.equal(r.statusCode, 200, r.body);
    const j = r.json() as { item?: Item; done: boolean };
    item = j.item;
    done = j.done;
    answered += 1;
  }
  assert.ok(answered > 0, "the run served and scored items");

  // Mid-run (pre-finalize) the teacher relationship is REVOKED.
  await db.execute(
    sql`UPDATE learner_teachers SET status = 'REVOKED', revoked_at = now() WHERE id = ${teacherRelId}`,
  );

  const finalize = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: auth(),
    payload: { sessionId },
  });
  assert.equal(finalize.statusCode, 409, finalize.body);
  const blocked = finalize.json() as any;
  assert.equal(blocked.error, "baseline_prerequisites_incomplete");
  assert.equal(blocked.state, "pending_resolution");
  assert.equal(blocked.readiness.canFinalize, false);
  assert.ok(
    blocked.readiness.blockers.some((b: any) => b.code === "required_relationship_revoked"),
    JSON.stringify(blocked.readiness.blockers),
  );

  // Nothing committed: session not finalized, responses preserved, no
  // placement, no clone job.
  const [session] = (await db.execute(
    sql`SELECT finalized_at, state FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
  )) as any[];
  assert.equal(session.finalized_at, null, "session stays resumable (not finalized)");
  assert.ok(
    Number((session.state as any)?.itemsAnswered ?? 0) > 0,
    "learner responses preserved in the session state",
  );
  const profiles = (await db.execute(
    sql`SELECT id FROM learner_profiles WHERE learner_id = ${learnerId}`,
  )) as any[];
  assert.equal(profiles.length, 0, "no placement written");
  const jobs = (await db.execute(
    sql`SELECT id FROM brain_clone_jobs WHERE learner_id = ${learnerId}`,
  )) as any[];
  assert.equal(jobs.length, 0, "no clone job queued");

  const snaps = (await db.execute(
    sql`SELECT can_finalize FROM baseline_readiness_snapshots
        WHERE learner_id = ${learnerId} AND baseline_session_id = ${sessionId} AND trigger = 'baseline_finalize'`,
  )) as any[];
  assert.ok(snaps.length >= 1, "the finalize refusal snapshot is persisted");
  assert.equal(snaps[0].can_finalize, false);
});

test("waiving the broken requirement lets finalize commit; clone job carries the readiness pin", { skip: SKIP }, async () => {
  const waive = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline/${learnerId}/requirements/${teacherReqId}/waive`,
    headers: auth(),
    payload: { reason: "teacher left the school" },
  });
  assert.equal(waive.statusCode, 200, waive.body);
  assert.equal((waive.json() as any).readiness.canFinalize, true);

  const finalize = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: auth(),
    payload: { sessionId },
  });
  assert.equal(finalize.statusCode, 200, finalize.body);

  const [session] = (await db.execute(
    sql`SELECT finalized_at FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
  )) as any[];
  assert.ok(session.finalized_at, "session finalized");

  // The ALLOW snapshot for this session.
  const allowSnaps = (await db.execute(
    sql`SELECT id, snapshot_hash, policy_hash FROM baseline_readiness_snapshots
        WHERE learner_id = ${learnerId} AND baseline_session_id = ${sessionId}
          AND trigger = 'baseline_finalize' AND can_finalize = true`,
  )) as any[];
  assert.equal(allowSnaps.length, 1);
  assert.equal(allowSnaps[0].policy_hash, pinnedPolicyHash, "evaluated the PINNED policy");

  // Clone job stamped with the readiness pin (ADR 0014 Decision 7).
  const jobs = (await db.execute(
    sql`SELECT policy_version, source_snapshot_hash, status FROM brain_clone_jobs WHERE learner_id = ${learnerId}`,
  )) as any[];
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].status, "queued");
  assert.equal(jobs[0].policy_version, pinnedPolicyHash);
  assert.equal(jobs[0].source_snapshot_hash, allowSnaps[0].snapshot_hash);

  // Evidence links written for every SATISFIED requirement (the parent row;
  // the waived teacher requirement is waived, not satisfied — no link).
  const links = (await db.execute(
    sql`SELECT l.canonical_source_type, l.validated_at, l.content_hash, r.evidence_type
        FROM baseline_requirement_evidence_links l
        JOIN baseline_requirements r ON r.id = l.requirement_id
        WHERE r.learner_id = ${learnerId}`,
  )) as any[];
  assert.ok(links.length >= 1);
  const parentLink = links.find((l) => l.evidence_type === "parent_assessment");
  assert.ok(parentLink, "parent requirement is attributed");
  assert.equal(parentLink.canonical_source_type, "parent_assessments");
  assert.ok(parentLink.validated_at);
  assert.match(parentLink.content_hash, /^sha256:[0-9a-f]{64}$/);
  assert.ok(
    !links.some((l) => l.evidence_type === "teacher_assessment"),
    "a waived requirement gets no evidence link",
  );

  // baseline.finalized rides the durable outbox.
  const outbox = (await db.execute(
    sql`SELECT event_type FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`,
  )) as any[];
  assert.ok(outbox.some((r) => r.event_type === "baseline.finalized"));

  // Replay stays idempotent.
  const again = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: auth(),
    payload: { sessionId },
  });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal((again.json() as any).alreadyFinalized, true);
});

test("readiness history returns the persisted gate snapshots", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness/history?limit=50`,
    headers: auth(),
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.learnerId, learnerId);
  const triggers = body.snapshots.map((s: any) => s.trigger);
  assert.ok(triggers.includes("baseline_start"), "start gate snapshots present");
  assert.ok(triggers.includes("baseline_finalize"), "finalize gate snapshots present");
  assert.ok(triggers.includes("requirements_changed"), "policy edit snapshots present");
  for (const s of body.snapshots) {
    assert.match(s.snapshotHash, /^sha256:[0-9a-f]{64}$/);
    assert.equal(typeof s.canStart, "boolean");
    assert.equal(typeof s.canFinalize, "boolean");
  }
});
