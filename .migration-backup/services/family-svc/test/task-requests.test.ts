/**
 * R19 (2026-09-17 recheck / D05): durable role-task requests.
 *
 * The feed kinds `observation_requested` and `iep_input_requested` had no
 * producer — nothing wrote a REQUEST. These cases pin the producer:
 * authorized creation (relationships verified on BOTH sides), idempotency,
 * the recipient's feed carrying the card, authoritative completion and
 * withdrawal clearing it, dueAt expiry, and refusals for outsiders.
 *
 * Skipped without DATABASE_URL (same as the sibling family-svc suites).
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

interface Harness {
  app: any;
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  therapistId: string;
  caregiverId: string;
  outsiderId: string;
  parentId: string;
  learnerId: string;
  therapistToken: string;
  caregiverToken: string;
  outsiderToken: string;
}

async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTaskRequestRoutes } = await import("../src/routes/task-requests.js");
  const { tenants, users, learners, learnerCaregivers, learnerTherapists } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTaskRequestRoutes(app);
  await app.ready();

  const tenantId = randomUUID();
  const therapistId = randomUUID();
  const caregiverId = randomUUID();
  const outsiderId = randomUUID();
  const parentId = randomUUID();
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();

  await db.insert(tenants).values({ id: tenantId, name: "Req Tenant", slug: `rq-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: therapistId, tenantId, email: `th-${therapistId.slice(0, 8)}@example.test`, name: "T. Therapist", role: "THERAPIST" },
    { id: caregiverId, tenantId, email: `cg-${caregiverId.slice(0, 8)}@example.test`, name: "C. Giver", role: "CAREGIVER" },
    { id: outsiderId, tenantId, email: `ou-${outsiderId.slice(0, 8)}@example.test`, name: "O. Utsider", role: "THERAPIST" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
    { id: learnerUserId, tenantId, email: null, name: "A. Learner", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "A. Learner", parentId });
  await db.insert(learnerTherapists).values({
    id: randomUUID(), tenantId, learnerId, therapistUserId: therapistId, invitedBy: parentId,
    therapistEmail: `th-${therapistId.slice(0, 8)}@example.test`,
    specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED",
  });
  await db.insert(learnerCaregivers).values({
    id: randomUUID(), tenantId, learnerId, caregiverUserId: caregiverId, invitedBy: parentId,
    caregiverEmail: `cg-${caregiverId.slice(0, 8)}@example.test`, status: "ACCEPTED",
  });

  return {
    app, db, teardown, tenantId, therapistId, caregiverId, outsiderId, parentId, learnerId,
    therapistToken: await tokenFor({ sub: therapistId, role: "THERAPIST", tenantId }),
    caregiverToken: await tokenFor({ sub: caregiverId, role: "CAREGIVER", tenantId }),
    outsiderToken: await tokenFor({ sub: outsiderId, role: "THERAPIST", tenantId }),
  };
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

function createRequest(h: Harness, token: string, body: Record<string, unknown>) {
  return h.app.inject({
    method: "POST",
    url: "/api/family/task-requests",
    headers: auth(token),
    payload: {
      kind: "observation_requested",
      learnerId: h.learnerId,
      recipientUserId: h.caregiverId,
      ...body,
    },
  });
}

async function caregiverFeed(h: Harness) {
  const { buildRoleTaskFeed } = await import("../src/lib/role-tasks.js");
  return buildRoleTaskFeed({
    db: h.db,
    role: "caregiver",
    viewerUserId: h.caregiverId,
    tenantId: h.tenantId,
  });
}

test("a therapist on the team can ask the caregiver for an observation; the feed carries it", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await createRequest(h, h.therapistToken, { note: "How does reading go at home?" });
  assert.equal(res.statusCode, 201);
  const { request } = res.json() as any;
  assert.equal(request.status, "REQUESTED");

  const feed = await caregiverFeed(h);
  const coverage = feed.coverage.find((c: any) => c.kind === "observation_requested");
  assert.equal(coverage?.verdict, "available");
  const task = feed.tasks.find((t: any) => t.kind === "observation_requested");
  assert.ok(task, "the caregiver's feed carries the request");
  assert.equal(task!.subjectId, request.id);
  assert.equal(task!.learnerId, h.learnerId);
  // Deep link to the EXACT request, not a role landing page.
  assert.ok(task!.actions[0].href.includes(request.id));
  await h.teardown();
  await h.app.close();
});

test("an unrelated user cannot create a request about this learner", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await createRequest(h, h.outsiderToken, {});
  assert.equal(res.statusCode, 403);
  await h.teardown();
  await h.app.close();
});

test("a recipient without the receiving role is refused", { skip: SKIP }, async () => {
  const h = await seed();
  // The outsider holds NO caregiver relationship: asking them for an
  // observation must fail — an upload/request never grants authority.
  const res = await createRequest(h, h.therapistToken, { recipientUserId: h.outsiderId });
  assert.equal(res.statusCode, 400);
  await h.teardown();
  await h.app.close();
});

test("creation is idempotent on clientRequestId", { skip: SKIP }, async () => {
  const h = await seed();
  const first = await createRequest(h, h.therapistToken, { clientRequestId: "req-1" });
  const retry = await createRequest(h, h.therapistToken, { clientRequestId: "req-1" });
  assert.equal(first.statusCode, 201);
  assert.equal(retry.statusCode, 200);
  assert.equal((retry.json() as any).deduped, true);
  assert.equal((retry.json() as any).request.id, (first.json() as any).request.id);
  await h.teardown();
  await h.app.close();
});

/** A real caregiver_observations row for the learner, authored by the caregiver. */
async function insertObservation(h: Harness, submittedBy: string, learnerId?: string) {
  const { caregiverObservations } = await import("@aivo/db");
  const [row] = await h.db
    .insert(caregiverObservations)
    .values({
      tenantId: h.tenantId,
      learnerId: learnerId ?? h.learnerId,
      submittedBy,
      category: "General",
      notes: "Focused well during the morning routine.",
    })
    .returning();
  return row as { id: string };
}

test("authoritative completion by the RECIPIENT clears the card — with a REAL linked contribution", { skip: SKIP }, async () => {
  const h = await seed();
  const created = (await createRequest(h, h.therapistToken, {})).json() as any;

  // The requester cannot complete their own ask.
  const wrong = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.therapistToken),
    payload: {},
  });
  assert.equal(wrong.statusCode, 403);

  // B12: a bare status flip cannot succeed — completion requires evidence.
  const bare = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.caregiverToken),
    payload: {},
  });
  assert.equal(bare.statusCode, 400);
  assert.equal((bare.json() as any).error, "completion_requires_evidence");

  // B12: evidence must be the recipient's own contribution for THIS child.
  const otherAuthor = await insertObservation(h, h.parentId);
  const forged = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.caregiverToken),
    payload: { evidence: { kind: "observation", id: otherAuthor.id } },
  });
  assert.equal(forged.statusCode, 422);
  assert.equal((forged.json() as any).error, "evidence_not_found");

  const observation = await insertObservation(h, h.caregiverId);
  const done = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.caregiverToken),
    payload: { evidence: { kind: "observation", id: observation.id } },
  });
  assert.equal(done.statusCode, 200, done.body);
  assert.equal((done.json() as any).request.status, "COMPLETED");
  assert.equal((done.json() as any).request.completionEvidenceId, observation.id);
  assert.equal((done.json() as any).request.completionEvidenceKind, "observation");

  const feed = await caregiverFeed(h);
  assert.equal(feed.tasks.filter((t: any) => t.kind === "observation_requested").length, 0);
  // Repeat completion is idempotent, not an error.
  const again = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.caregiverToken),
    payload: { evidence: { kind: "observation", id: observation.id } },
  });
  assert.equal(again.statusCode, 200);
  assert.equal((again.json() as any).deduped, true);
  await h.teardown();
  await h.app.close();
});

test("B12: a recipient whose relationship ended can no longer read or complete the request", { skip: SKIP }, async () => {
  const h = await seed();
  const created = (await createRequest(h, h.therapistToken, { note: "Private context for the caregiver" })).json() as any;
  const observation = await insertObservation(h, h.caregiverId);

  // The caregiver link ends AFTER the request was created.
  const { learnerCaregivers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  await h.db
    .update(learnerCaregivers)
    .set({ status: "REVOKED", revokedAt: new Date() })
    .where(
      and(
        eq(learnerCaregivers.learnerId, h.learnerId),
        eq(learnerCaregivers.caregiverUserId, h.caregiverId),
      ),
    );

  // The received list no longer carries the request (or its private note).
  const list = await h.app.inject({
    method: "GET",
    url: "/api/family/task-requests",
    headers: auth(h.caregiverToken),
  });
  assert.equal(list.statusCode, 200);
  assert.equal(
    (list.json() as any).requests.some((r: any) => r.id === created.request.id),
    false,
    "a revoked recipient must not read the request",
  );
  assert.ok(!list.body.includes("Private context for the caregiver"));

  // The feed card is gone too.
  const feed = await caregiverFeed(h);
  assert.equal(feed.tasks.filter((t: any) => t.kind === "observation_requested").length, 0);

  // And completion is refused even with otherwise-valid evidence.
  const done = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.caregiverToken),
    payload: { evidence: { kind: "observation", id: observation.id } },
  });
  assert.equal(done.statusCode, 403);
  await h.teardown();
  await h.app.close();
});

test("B12: an overdue (EXPIRED) request still accepts a late real contribution", { skip: SKIP }, async () => {
  const h = await seed();
  const created = (await createRequest(h, h.therapistToken, {
    dueAt: new Date(Date.now() - 3600_000).toISOString(),
  })).json() as any;
  // The feed sweep persists EXPIRED for the overdue row.
  await caregiverFeed(h);

  const observation = await insertObservation(h, h.caregiverId);
  const done = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/complete`,
    headers: auth(h.caregiverToken),
    payload: { evidence: { kind: "observation", id: observation.id } },
  });
  assert.equal(done.statusCode, 200, done.body);
  assert.equal((done.json() as any).request.status, "COMPLETED");
  await h.teardown();
  await h.app.close();
});

test("withdrawal is the requester's; it clears the card too", { skip: SKIP }, async () => {
  const h = await seed();
  const created = (await createRequest(h, h.therapistToken, {})).json() as any;
  const wrong = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/withdraw`,
    headers: auth(h.caregiverToken),
  });
  assert.equal(wrong.statusCode, 403);
  const withdrawn = await h.app.inject({
    method: "POST",
    url: `/api/family/task-requests/${created.request.id}/withdraw`,
    headers: auth(h.therapistToken),
  });
  assert.equal(withdrawn.statusCode, 200);
  assert.equal((withdrawn.json() as any).request.status, "WITHDRAWN");
  const feed = await caregiverFeed(h);
  assert.equal(feed.tasks.filter((t: any) => t.kind === "observation_requested").length, 0);
  await h.teardown();
  await h.app.close();
});

test("a request past its dueAt expires out of the feed and is persisted EXPIRED", { skip: SKIP }, async () => {
  const h = await seed();
  const created = (
    await createRequest(h, h.therapistToken, {
      dueAt: new Date(Date.now() - 3_600_000).toISOString(),
      timezone: "America/Chicago",
    })
  ).json() as any;

  const feed = await caregiverFeed(h);
  assert.equal(feed.tasks.filter((t: any) => t.kind === "observation_requested").length, 0);

  const { roleTaskRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await h.db
    .select({ status: roleTaskRequests.status })
    .from(roleTaskRequests)
    .where(eq(roleTaskRequests.id, created.request.id));
  assert.equal(row.status, "EXPIRED");
  await h.teardown();
  await h.app.close();
});

test("cross-tenant and unknown learners get the same uniform denial", { skip: SKIP }, async () => {
  const h = await seed();
  const { tenants, users, learners } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const otherTenant = randomUUID();
  const otherLearner = randomUUID();
  const otherLearnerUser = randomUUID();
  const otherParent = randomUUID();
  await h.db.insert(tenants).values({ id: otherTenant, name: "Other", slug: `ot-${otherTenant.slice(0, 8)}` });
  await h.db.insert(users).values([
    { id: otherParent, tenantId: otherTenant, email: `op-${otherParent.slice(0, 8)}@example.test`, name: "O. Parent", role: "PARENT" },
    { id: otherLearnerUser, tenantId: otherTenant, email: null, name: "O. Learner", role: "LEARNER" },
  ]);
  await h.db.insert(learners).values({ id: otherLearner, tenantId: otherTenant, userId: otherLearnerUser, name: "O. Learner", parentId: otherParent });

  // C01: a therapist without a live relationship gets ONE uniform denial —
  // the same status and body whether the learner is in another tenant or
  // does not exist at all — so the response carries no existence clue.
  const res = await createRequest(h, h.therapistToken, { learnerId: otherLearner });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "Access denied");
  assert.equal(typeof res.json().code, "string");
  const missing = await createRequest(h, h.therapistToken, { learnerId: randomUUID() });
  assert.equal(missing.statusCode, 403);
  assert.deepEqual(missing.json(), res.json());
  await h.teardown();
  await h.app.close();
});
