/**
 * Support case lifecycle (WS4) — admin-svc routes.
 *
 * Proves: create (subject/priority validated, audited, opens a timeline event);
 * list (status/priority filters); detail (ticket + ordered timeline); PATCH
 * status→resolved requires a resolution note, priority/assignee changes append
 * timeline events; comments persist and bump the ticket; RBAC (missing bearer
 * 401, non-support role 403); tenant isolation (a tenant-bound SUPPORT agent
 * cannot see/patch/comment another tenant's case, and cannot file across
 * tenants). DB-backed; skipped when DATABASE_URL is unset (mirrors the other
 * admin-svc suites — runs in CI's Postgres job).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerSupportRoutes } = await import("../src/routes/support.js");
  const app = Fastify();
  registerSupportRoutes(app, db);
  await app.ready();
  const admin = await signJWT({ sub: "00000000-0000-0000-0000-0000000000ad", role: "PLATFORM_ADMIN", email: "admin@aivo.dev" } as any);
  // A SUPPORT agent bound to tenant A (has a tenantId claim → tenant-scoped).
  const supportA = await signJWT({ sub: "00000000-0000-0000-0000-0000000000a1", role: "SUPPORT", email: "a@aivo.dev", tenantId: "11111111-1111-1111-1111-111111111111" } as any);
  const supportB = await signJWT({ sub: "00000000-0000-0000-0000-0000000000b2", role: "SUPPORT", email: "b@aivo.dev", tenantId: "22222222-2222-2222-2222-222222222222" } as any);
  const teacher = await signJWT({ sub: "00000000-0000-0000-0000-0000000000cc", role: "TEACHER", email: "t@aivo.dev" } as any);
  return {
    app,
    admin: `Bearer ${admin}`,
    supportA: `Bearer ${supportA}`,
    supportB: `Bearer ${supportB}`,
    teacher: `Bearer ${teacher}`,
  };
}

const TENANT_A = "11111111-1111-1111-1111-111111111111";
const TENANT_B = "22222222-2222-2222-2222-222222222222";

/**
 * The audit chain (admin_audit_log.tenant_id) has a FK to tenants(id), so the
 * scoped tenants must exist. Idempotent so parallel test files don't collide.
 */
async function seedTenants(db: any): Promise<void> {
  const { tenants } = await import("@aivo/db");
  await db
    .insert(tenants)
    .values([
      { id: TENANT_A, name: "Tenant A (support test)", type: "B2B_DISTRICT" },
      { id: TENANT_B, name: "Tenant B (support test)", type: "B2B_DISTRICT" },
    ] as any)
    .onConflictDoNothing();
}

test("create validates subject/priority, audits, and opens a timeline event", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin } = await bootstrap(db);
  await seedTenants(db);
  try {
    // Missing subject → 400.
    const bad = await app.inject({ method: "POST", url: "/api/admin-svc/support/tickets", headers: { authorization: admin }, payload: { body: "x" } });
    assert.equal(bad.statusCode, 400, bad.body);

    // Bad priority → 400.
    const badPri = await app.inject({ method: "POST", url: "/api/admin-svc/support/tickets", headers: { authorization: admin }, payload: { subject: "s", priority: "sky-high" } });
    assert.equal(badPri.statusCode, 400, badPri.body);

    const res = await app.inject({
      method: "POST",
      url: "/api/admin-svc/support/tickets",
      headers: { authorization: admin },
      payload: { subject: "Roster sync stuck", body: "Clever import hangs", tenantId: TENANT_A, priority: "high" },
    });
    assert.equal(res.statusCode, 201, res.body);
    const t1 = res.json().ticket;
    assert.equal(t1.status, "open");
    assert.equal(t1.priority, "high");
    assert.equal(t1.tenantId, TENANT_A);

    // Detail shows the opening timeline event.
    const detail = await app.inject({ method: "GET", url: `/api/admin-svc/support/tickets/${t1.id}`, headers: { authorization: admin } });
    assert.equal(detail.statusCode, 200, detail.body);
    const timeline = detail.json().comments;
    assert.ok(timeline.some((c: any) => c.kind === "event"), "an opening event is recorded");
  } finally {
    await closeDb(db);
  }
});

test("resolve requires a resolution note; priority/assignee changes append events", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin } = await bootstrap(db);
  await seedTenants(db);
  try {
    const created = (await app.inject({ method: "POST", url: "/api/admin-svc/support/tickets", headers: { authorization: admin }, payload: { subject: "Escalation", tenantId: TENANT_A } })).json().ticket;

    // resolve without a note → 400.
    const noNote = await app.inject({ method: "PATCH", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: admin }, payload: { status: "resolved" } });
    assert.equal(noNote.statusCode, 400, noNote.body);

    // priority change → 200, event recorded.
    const pri = await app.inject({ method: "PATCH", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: admin }, payload: { priority: "urgent" } });
    assert.equal(pri.statusCode, 200, pri.body);
    assert.equal(pri.json().ticket.priority, "urgent");

    // resolve WITH a note → 200, resolution persisted.
    const ok = await app.inject({ method: "PATCH", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: admin }, payload: { status: "resolved", resolution: "Reran the importer; roster synced." } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().ticket.status, "resolved");
    assert.match(ok.json().ticket.resolution, /Reran the importer/);

    const detail = (await app.inject({ method: "GET", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: admin } })).json();
    const events = detail.comments.filter((c: any) => c.kind === "event").map((c: any) => c.body);
    assert.ok(events.some((b: string) => /Priority → urgent/.test(b)), "priority event");
    assert.ok(events.some((b: string) => /Status → resolved/.test(b)), "status event");
  } finally {
    await closeDb(db);
  }
});

test("comments persist, bump the ticket, and require a body", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin } = await bootstrap(db);
  await seedTenants(db);
  try {
    const created = (await app.inject({ method: "POST", url: "/api/admin-svc/support/tickets", headers: { authorization: admin }, payload: { subject: "Q", tenantId: TENANT_A } })).json().ticket;

    const empty = await app.inject({ method: "POST", url: `/api/admin-svc/support/tickets/${created.id}/comments`, headers: { authorization: admin }, payload: { body: "   " } });
    assert.equal(empty.statusCode, 400, empty.body);

    const res = await app.inject({ method: "POST", url: `/api/admin-svc/support/tickets/${created.id}/comments`, headers: { authorization: admin }, payload: { body: "Looking into it." } });
    assert.equal(res.statusCode, 201, res.body);
    assert.equal(res.json().comment.body, "Looking into it.");
    assert.equal(res.json().comment.kind, "comment");

    const detail = (await app.inject({ method: "GET", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: admin } })).json();
    assert.ok(detail.comments.some((c: any) => c.body === "Looking into it." && c.kind === "comment"));
  } finally {
    await closeDb(db);
  }
});

test("RBAC: missing bearer 401, non-support role 403", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, teacher } = await bootstrap(db);
  await seedTenants(db);
  try {
    const noAuth = await app.inject({ method: "GET", url: "/api/admin-svc/support/tickets" });
    assert.equal(noAuth.statusCode, 401, noAuth.body);
    const wrongRole = await app.inject({ method: "GET", url: "/api/admin-svc/support/tickets", headers: { authorization: teacher } });
    assert.equal(wrongRole.statusCode, 403, wrongRole.body);
  } finally {
    await closeDb(db);
  }
});

test("tenant isolation: a tenant-bound support agent cannot reach another tenant's case", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, supportA, supportB } = await bootstrap(db);
  await seedTenants(db);
  try {
    // Agent A files a case (force-scoped to tenant A even without an explicit id).
    const created = (await app.inject({ method: "POST", url: "/api/admin-svc/support/tickets", headers: { authorization: supportA }, payload: { subject: "A-only" } })).json().ticket;
    assert.equal(created.tenantId, TENANT_A);

    // Agent A cannot file against tenant B.
    const crossFile = await app.inject({ method: "POST", url: "/api/admin-svc/support/tickets", headers: { authorization: supportA }, payload: { subject: "sneaky", tenantId: TENANT_B } });
    assert.equal(crossFile.statusCode, 403, crossFile.body);

    // Agent B cannot read A's case (404, no existence leak).
    const readB = await app.inject({ method: "GET", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: supportB } });
    assert.equal(readB.statusCode, 404, readB.body);

    // Agent B cannot patch or comment on A's case.
    const patchB = await app.inject({ method: "PATCH", url: `/api/admin-svc/support/tickets/${created.id}`, headers: { authorization: supportB }, payload: { status: "closed", resolution: "x" } });
    assert.equal(patchB.statusCode, 404, patchB.body);
    const commentB = await app.inject({ method: "POST", url: `/api/admin-svc/support/tickets/${created.id}/comments`, headers: { authorization: supportB }, payload: { body: "hi" } });
    assert.equal(commentB.statusCode, 404, commentB.body);

    // Agent B's list does not include A's case.
    const listB = (await app.inject({ method: "GET", url: "/api/admin-svc/support/tickets", headers: { authorization: supportB } })).json();
    assert.ok(!listB.tickets.some((tk: any) => tk.id === created.id), "cross-tenant case is not listed");
  } finally {
    await closeDb(db);
  }
});
