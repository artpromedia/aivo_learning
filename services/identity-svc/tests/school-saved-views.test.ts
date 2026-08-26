/**
 * Durable saved directory views (admin-estate Prompt 5, item 8) —
 * /api/school/views CRUD on the admin_saved_views table.
 *
 * What must hold:
 *   - a personal view is owner-pinned: invisible to a colleague on the same
 *     campus, undeletable by them (404, never an existence oracle);
 *   - saving under an existing label UPDATES that view (upsert by label);
 *   - a SHARED view is visible to every administrator of that campus +
 *     surface (with the owner's name), and never to another campus;
 *   - durability is by construction: rows live server-side keyed by owner,
 *     so a fresh session (new token, same administrator) sees them —
 *     that is the "survives logout/login" DoD;
 *   - query bags are validated hard (string→string, bounded) — the client
 *     replays them through URL-param validators, but the server refuses
 *     junk shapes up front.
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants, schools, schoolAdminAssignments } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolRoutes } = await import("../src/routes/school");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerSchoolRoutes(app as any);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `SV District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [schoolA] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `SV Campus A ${stamp}` } as any)
    .returning();
  const [schoolB] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `SV Campus B ${stamp}` } as any)
    .returning();

  async function makeAdmin(tag: string, schoolId: string) {
    const [admin] = await db
      .insert(users)
      .values({
        email: `sv-${tag}-${stamp}@aivo.dev`,
        name: `SV Admin ${tag.toUpperCase()}`,
        role: "SCHOOL_ADMIN",
        tenantId: tenant.id,
        schoolId,
        passwordHash: "x",
      } as any)
      .returning();
    await db.insert(schoolAdminAssignments).values({
      tenantId: tenant.id,
      userId: admin.id,
      schoolId,
      role: "SCHOOL_ADMIN",
    } as any);
    const token = await signJWT({
      sub: admin.id,
      role: "SCHOOL_ADMIN",
      email: admin.email,
      tenantId: tenant.id,
      schoolId,
    } as any);
    return { admin, headers: { authorization: `Bearer ${token}` } };
  }

  // Two administrators of campus A, one of campus B.
  const a = await makeAdmin("a", schoolA.id);
  const b = await makeAdmin("b", schoolA.id);
  const c = await makeAdmin("c", schoolB.id);

  return { app, db, tenant, schoolA, schoolB, a, b, c };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

type ViewWire = {
  id: string;
  surface: string;
  label: string;
  query: Record<string, string>;
  shared: boolean;
  own: boolean;
  ownerName: string | null;
  updatedAt: string;
};

test("saved views: personal CRUD, upsert-by-label, shared visibility + campus isolation", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, schoolA, schoolB, a, b, c } = ctx;
  const listUrl = (schoolId: string) => `/api/school/views?schoolId=${schoolId}&surface=school-learners`;
  try {
    // A saves a personal view.
    const created = await app.inject({
      method: "POST",
      url: `/api/school/views?schoolId=${schoolA.id}`,
      headers: a.headers,
      payload: {
        surface: "school-learners",
        label: "Needs baseline",
        query: { view: "needsBaseline", sort: "name", dir: "asc" },
      },
    });
    assert.equal(created.statusCode, 201, created.body);
    const createdView = (created.json() as { view: ViewWire }).view;
    assert.equal(createdView.own, true);
    assert.equal(createdView.shared, false);
    assert.equal(createdView.query.view, "needsBaseline");

    // Owner lists it; a colleague on the SAME campus does not see it.
    const aList = await app.inject({ method: "GET", url: listUrl(schoolA.id), headers: a.headers });
    assert.equal(aList.statusCode, 200, aList.body);
    assert.equal((aList.json() as { views: ViewWire[] }).views.length, 1);
    const bList = await app.inject({ method: "GET", url: listUrl(schoolA.id), headers: b.headers });
    assert.equal((bList.json() as { views: ViewWire[] }).views.length, 0);

    // Durability across sessions: a FRESH token for the same administrator
    // (logout/login) still lists the view — it lives server-side.
    const { signJWT } = await import("@aivo/security");
    const freshToken = await signJWT({
      sub: a.admin.id,
      role: "SCHOOL_ADMIN",
      email: a.admin.email,
      tenantId: ctx.tenant.id,
      schoolId: schoolA.id,
    } as any);
    const freshList = await app.inject({
      method: "GET",
      url: listUrl(schoolA.id),
      headers: { authorization: `Bearer ${freshToken}` },
    });
    assert.equal((freshList.json() as { views: ViewWire[] }).views.length, 1);

    // Saving under the SAME label updates the stored query — never a twin.
    const resaved = await app.inject({
      method: "POST",
      url: `/api/school/views?schoolId=${schoolA.id}`,
      headers: a.headers,
      payload: {
        surface: "school-learners",
        label: "Needs baseline",
        query: { view: "needsBaseline", sort: "gradeLevel", dir: "desc" },
      },
    });
    assert.equal(resaved.statusCode, 200, resaved.body);
    const afterResave = await app.inject({ method: "GET", url: listUrl(schoolA.id), headers: a.headers });
    const afterViews = (afterResave.json() as { views: ViewWire[] }).views;
    assert.equal(afterViews.length, 1);
    assert.equal(afterViews[0].query.sort, "gradeLevel");

    // A publishes a SHARED view: the campus-A colleague sees it with the
    // owner's name; the campus-B administrator never does.
    const shared = await app.inject({
      method: "POST",
      url: `/api/school/views?schoolId=${schoolA.id}`,
      headers: a.headers,
      payload: {
        surface: "school-learners",
        label: "Campus default",
        query: { view: "all", sort: "name" },
        shared: true,
      },
    });
    assert.equal(shared.statusCode, 201, shared.body);
    const sharedId = (shared.json() as { view: ViewWire }).view.id;

    const bAfterShare = (
      (await app.inject({ method: "GET", url: listUrl(schoolA.id), headers: b.headers })).json() as {
        views: ViewWire[];
      }
    ).views;
    assert.equal(bAfterShare.length, 1);
    assert.equal(bAfterShare[0].shared, true);
    assert.equal(bAfterShare[0].own, false);
    assert.equal(bAfterShare[0].ownerName, "SV Admin A");
    const cList = (
      (await app.inject({ method: "GET", url: listUrl(schoolB.id), headers: c.headers })).json() as {
        views: ViewWire[];
      }
    ).views;
    assert.equal(cList.length, 0);

    // B cannot delete A's PERSONAL view — 404, indistinguishable from a
    // view that does not exist at all.
    const personalId = afterViews[0].id;
    const bDeletePersonal = await app.inject({
      method: "DELETE",
      url: `/api/school/views/${personalId}?schoolId=${schoolA.id}`,
      headers: b.headers,
    });
    assert.equal(bDeletePersonal.statusCode, 404);

    // The SHARED view is campus infrastructure: B (permitted) withdraws it.
    const bDeleteShared = await app.inject({
      method: "DELETE",
      url: `/api/school/views/${sharedId}?schoolId=${schoolA.id}`,
      headers: b.headers,
    });
    assert.equal(bDeleteShared.statusCode, 200, bDeleteShared.body);
    const aFinal = (
      (await app.inject({ method: "GET", url: listUrl(schoolA.id), headers: a.headers })).json() as {
        views: ViewWire[];
      }
    ).views;
    assert.deepEqual(aFinal.map((v) => v.label), ["Needs baseline"]);

    // Owner deletes their own personal view.
    const aDelete = await app.inject({
      method: "DELETE",
      url: `/api/school/views/${personalId}?schoolId=${schoolA.id}`,
      headers: a.headers,
    });
    assert.equal(aDelete.statusCode, 200);
    const empty = (
      (await app.inject({ method: "GET", url: listUrl(schoolA.id), headers: a.headers })).json() as {
        views: ViewWire[];
      }
    ).views;
    assert.equal(empty.length, 0);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("saved views: validation refuses junk surfaces, labels and query bags", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, schoolA, a } = ctx;
  const post = (payload: unknown) =>
    app.inject({
      method: "POST",
      url: `/api/school/views?schoolId=${schoolA.id}`,
      headers: a.headers,
      payload: payload as any,
    });
  try {
    // Surface allowlist.
    const badSurface = await post({ surface: "platform-users", label: "x", query: {} });
    assert.equal(badSurface.statusCode, 400);
    const noSurfaceList = await app.inject({
      method: "GET",
      url: `/api/school/views?schoolId=${schoolA.id}`,
      headers: a.headers,
    });
    assert.equal(noSurfaceList.statusCode, 400);

    // Label bounds.
    const emptyLabel = await post({ surface: "school-staff", label: "   ", query: {} });
    assert.equal(emptyLabel.statusCode, 400);
    const longLabel = await post({ surface: "school-staff", label: "x".repeat(81), query: {} });
    assert.equal(longLabel.statusCode, 400);

    // Query must be a flat string→string bag.
    const arrayQuery = await post({ surface: "school-staff", label: "ok", query: ["a"] });
    assert.equal(arrayQuery.statusCode, 400);
    const numberValue = await post({ surface: "school-staff", label: "ok", query: { limit: 50 } });
    assert.equal(numberValue.statusCode, 400);
    const hugeValue = await post({
      surface: "school-staff",
      label: "ok",
      query: { q: "x".repeat(201) },
    });
    assert.equal(hugeValue.statusCode, 400);

    // Deleting an unknown id is a plain 404.
    const ghost = await app.inject({
      method: "DELETE",
      url: `/api/school/views/${crypto.randomUUID()}?schoolId=${schoolA.id}`,
      headers: a.headers,
    });
    assert.equal(ghost.statusCode, 404);

    // An empty (but valid) bag saves fine — "the default view, saved".
    const ok = await post({ surface: "school-staff", label: "Everyone", query: {} });
    assert.equal(ok.statusCode, 201, ok.body);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});
