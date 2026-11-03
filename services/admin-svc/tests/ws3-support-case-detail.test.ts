/**
 * C6 (WS3) — GET /api/admin-svc/support/tickets/:id as the authorized
 * case-detail read behind the console's `?record=` deep link:
 *
 *   - 200 with readAt; a cross-tenant operator read lands one
 *     SUPPORT_TICKET_READ row in admin_audit_log before the body leaves;
 *   - typed 401 (missing/invalid bearer), 403 support.forbidden (no
 *     support.read), 404 support_case_not_found for unknown, malformed and
 *     another tenant's case (tenant-bound agent);
 *   - 503 temporarily_unavailable on a store failure and on an audit
 *     failure (the body never leaves unaudited).
 *
 * DB-backed; skipped when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert";
import { mkdirSync, writeFileSync } from "node:fs";

const SKIP = !process.env.DATABASE_URL;
const TENANT_A = "11111111-1111-1111-1111-111111111111";
const TENANT_B = "22222222-2222-2222-2222-222222222222";
const ADMIN_ID = "00000000-0000-0000-0000-0000000000ad";

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

async function appFor(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { registerSupportRoutes } = await import("../src/routes/support.js");
  const app = Fastify();
  registerSupportRoutes(app, db);
  await app.ready();
  return app;
}

test("C6 support case detail: typed 200/401/403/404/503 and audited operator reads", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb, tenants, supportTickets, adminAuditLog } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { and, eq } = await import("drizzle-orm");
  const db: any = createDb(process.env.DATABASE_URL!);
  await db
    .insert(tenants)
    .values([
      { id: TENANT_A, name: "Tenant A (support test)", type: "B2B_DISTRICT" },
      { id: TENANT_B, name: "Tenant B (support test)", type: "B2B_DISTRICT" },
    ] as any)
    .onConflictDoNothing();
  const bearer = async (claims: Record<string, unknown>) => `Bearer ${await signJWT(claims as any)}`;
  const admin = await bearer({ sub: ADMIN_ID, role: "PLATFORM_ADMIN", email: "admin@aivo.dev" });
  const supportB = await bearer({ sub: "00000000-0000-0000-0000-0000000000b2", role: "SUPPORT", email: "b@aivo.dev", tenantId: TENANT_B });
  const devops = await bearer({ sub: "00000000-0000-0000-0000-0000000000d0", role: "DEVOPS", email: "d@aivo.dev" });
  const [ticket] = await db
    .insert(supportTickets)
    .values({ subject: "WS3 deep link case", body: "x", tenantId: TENANT_A, priority: "normal", status: "open" })
    .returning();
  const app = await appFor(db);
  const read = (auth: string | null, id = ticket.id, a = app) =>
    a.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets/${id}`,
      headers: auth ? { authorization: auth } : {},
    });
  const auditRows = async () =>
    (
      await db
        .select()
        .from(adminAuditLog)
        .where(and(eq(adminAuditLog.action, "SUPPORT_TICKET_READ"), eq(adminAuditLog.resourceId, ticket.id)))
    ).length;
  try {
    const before = await auditRows();
    const ok = await read(admin);
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().ticket.id, ticket.id);
    assert.ok(ok.json().readAt);
    capture("support-case-detail.200", ok.statusCode, ok.json());
    assert.equal(await auditRows(), before + 1, "cross-tenant operator read is audited");

    const anon = await read(null);
    assert.equal(anon.statusCode, 401);
    assert.equal(anon.json().code, "missing_bearer_token");
    const badToken = await read("Bearer nope");
    assert.equal(badToken.statusCode, 401);
    assert.equal(badToken.json().code, "invalid_token");

    const forbidden = await read(devops);
    assert.equal(forbidden.statusCode, 403, forbidden.body);
    assert.equal(forbidden.json().code, "support.forbidden");
    assert.equal(forbidden.json().required_capability, "support.read", "the legacy fields stay");
    capture("support-case-detail.403", forbidden.statusCode, forbidden.json());

    for (const id of ["00000000-0000-4000-8000-000000000000", "not-a-uuid"]) {
      const r = await read(admin, id);
      assert.equal(r.statusCode, 404, id);
      assert.equal(r.json().code, "support_case_not_found");
      if (id === "not-a-uuid") capture("support-case-detail.404", r.statusCode, r.json());
    }
    const foreign = await read(supportB);
    assert.equal(foreign.statusCode, 404, "another tenant's case reads as not found");
    assert.equal(foreign.json().code, "support_case_not_found");

    // Store failure: every query throws.
    const broken = await appFor({
      select() {
        throw new Error("connection refused");
      },
    });
    const down = await read(admin, ticket.id, broken);
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    capture("support-case-detail.503", down.statusCode, down.json());
    await broken.close();

    // Audit failure: reads work, the audit transaction does not.
    const noAuditDb = new Proxy(db, {
      get(target, prop) {
        if (prop === "transaction") {
          return async () => {
            throw new Error("audit chain unavailable");
          };
        }
        const v = target[prop];
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    const noAudit = await appFor(noAuditDb);
    const refused = await read(admin, ticket.id, noAudit);
    assert.equal(refused.statusCode, 503);
    assert.equal(refused.json().reason, "audit_unavailable");
    assert.equal(refused.json().ticket, undefined, "no body leaves unaudited");
    await noAudit.close();
  } finally {
    await app.close();
    await closeDb(db);
  }
});
