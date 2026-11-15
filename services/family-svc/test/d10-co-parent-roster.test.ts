/**
 * D10 (owner accepted the recommended default on 2026-11-15) — co-parent
 * seats join the parent roster GET /api/family/activity-feed/:parentId with
 * their own permission profile.
 *
 *   • owned learners are `relationship: "owner"`, as before otherwise;
 *   • a live (ACCEPTED / ACTIVE) co-parent seat is `relationship:
 *     "co_parent"` with that seat's `permissions`, one entry per profile
 *     shape, including a profile that grants nothing (`[]`);
 *   • a pending, revoked or suspended seat is not on the roster;
 *   • the milestone feed stays the owner's.
 *
 * The profile normaliser is pinned without a database; the roster cases are
 * DB-gated (skipped without DATABASE_URL).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { coParentPermissions } from "../src/routes/parent-dashboard.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

test("D10: coParentPermissions reads both profile shapes and grants nothing by default", () => {
  assert.deepEqual(coParentPermissions({}), []);
  assert.deepEqual(coParentPermissions(null), []);
  assert.deepEqual(coParentPermissions("view_progress"), []);
  assert.deepEqual(coParentPermissions(["view_progress"]), []);
  assert.deepEqual(coParentPermissions({ view_progress: false, billing: "yes" }), []);
  assert.deepEqual(coParentPermissions({ view_reports: true, view_progress: true, manage_billing: false }), ["view_progress", "view_reports"]);
  assert.deepEqual(coParentPermissions({ permissions: ["reports.view", "bad key!", 7, "reports.view"] }), ["reports.view"]);
});

let _shared: { app: any; db: any; ids: Record<string, string> } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerParentDashboardRoutes } = await import("../src/routes/parent-dashboard.js");
  const schema = await import("@aivo/db");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerParentDashboardRoutes(app);
  await app.ready();

  const [tenant] = await db.insert(schema.tenants).values({ name: `D10 ${RUN}`, type: "B2C_FAMILY" }).returning();
  const mkUser = async (role: string, tag: string) =>
    (await db.insert(schema.users).values({ tenantId: tenant.id, name: `D10 ${tag}`, role, email: `d10-${tag}-${RUN}@test.local` }).returning())[0];
  const owner = await mkUser("PARENT", "owner");
  const coParent = await mkUser("PARENT", "co");
  const mkLearner = async (tag: string, parentId: string) => {
    const u = await mkUser("LEARNER", `l-${tag}`);
    return (await db.insert(schema.learners).values({ tenantId: tenant.id, userId: u.id, parentId, name: `Kid ${tag}` }).returning())[0];
  };
  const own = await mkLearner("own", coParent.id); // the co-parent's OWN child
  const viewer = await mkLearner("viewer", owner.id);
  const nothing = await mkLearner("nothing", owner.id);
  const listed = await mkLearner("listed", owner.id);
  const pending = await mkLearner("pending", owner.id);
  const revoked = await mkLearner("revoked", owner.id);
  const suspended = await mkLearner("suspended", owner.id);
  const seat = (learnerId: string, status: string, permissionProfile: unknown) => ({
    tenantId: tenant.id,
    learnerId,
    userId: coParent.id,
    isPrimary: false,
    source: "family_invitation",
    status,
    permissionProfile,
    acceptedAt: status === "PENDING" ? null : new Date(),
  });
  await db.insert(schema.learnerParents).values([
    seat(viewer.id, "ACCEPTED", { view_progress: true, manage_billing: false }),
    seat(nothing.id, "ACTIVE", {}),
    seat(listed.id, "ACCEPTED", { permissions: ["reports.view"] }),
    seat(pending.id, "PENDING", { view_progress: true }),
    seat(revoked.id, "REVOKED", { view_progress: true }),
    seat(suspended.id, "SUSPENDED", { view_progress: true }),
  ] as any);
  await db.insert(schema.learnerMilestones).values([
    { learnerId: viewer.id, title: "Seat milestone", type: "lesson" },
    { learnerId: own.id, title: "Own milestone", type: "lesson" },
  ] as any);

  const ids: Record<string, string> = {
    coParent: coParent.id,
    own: own.id,
    viewer: viewer.id,
    nothing: nothing.id,
    listed: listed.id,
    pending: pending.id,
    revoked: revoked.id,
    suspended: suspended.id,
    token: await signJWT({ sub: coParent.id, role: "PARENT", tenantId: tenant.id }, "10m"),
  };
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

test("D10: the roster carries owned learners and live co-parent seats, each with its own profile", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const res = await app.inject({
    method: "GET",
    url: `/api/family/activity-feed/${ids.coParent}`,
    headers: { authorization: `Bearer ${ids.token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const byId = new Map<string, any>(res.json().learners.map((l: any) => [l.id, l]));

  assert.equal(byId.get(ids.own)?.relationship, "owner");
  assert.equal(byId.get(ids.own)?.permissions, undefined, "an owner entry carries no seat profile");

  assert.deepEqual(byId.get(ids.viewer), { id: ids.viewer, name: "Kid viewer", relationship: "co_parent", permissions: ["view_progress"] });
  assert.deepEqual(byId.get(ids.listed)?.permissions, ["reports.view"]);
  assert.equal(byId.get(ids.nothing)?.relationship, "co_parent");
  assert.deepEqual(byId.get(ids.nothing)?.permissions, [], "a profile that grants nothing is still a co-parent entry, granting nothing");

  for (const absent of ["pending", "revoked", "suspended"]) {
    assert.equal(byId.has(ids[absent]), false, `${absent} seat is not on the roster`);
  }
  assert.equal(res.json().learners.length, 4);
  // The feed is the owner's: nothing from a co-parent seat's learner.
  const titles = res.json().activities.map((a: any) => a.title);
  assert.deepEqual(titles, ["Own milestone"]);
});
