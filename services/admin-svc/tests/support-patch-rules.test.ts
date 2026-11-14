/**
 * Support case PATCH integrity — admin-svc routes/support.ts.
 *
 * Pins the four rules a case update has to keep:
 *
 *   1. RESOLUTION: the note is decided for the ticket the PATCH would
 *      produce. A resolved or closed case always carries one (so `resolution:
 *      ""` cannot blank it), a reopened case carries none (so the next
 *      resolve has to say what happened this time), and a non-string note is
 *      refused instead of being stringified.
 *   2. ASSIGNEE: only an active operator whose role carries support.manage
 *      under the canonical capability policy, and who could open the case
 *      themselves, can be the assignee — on PATCH and on create.
 *   3. CONCURRENCY: the write is conditional on the row the request
 *      validated. An edit that lands in between makes it a 409
 *      `ticket_changed`, never a silent overwrite.
 *   4. ATOMICITY: the ticket change, its audit row and its timeline events
 *      commit together or not at all.
 *
 * The pure rules run everywhere; the route cases are DB-backed and skip when
 * DATABASE_URL is unset (they run in CI's admin-svc Postgres job). Every
 * fixture is synthetic and lives under the two fixed tenants this file owns.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const ADMIN_SUB = "00000000-0000-0000-0000-0000000000ad";

// Two fixed synthetic tenants, inserted idempotently (as tests/support.test.ts
// does). A fresh tenant per case would keep changing the tenant population
// while files that run in parallel with this one (tests/seats.test.ts) read
// whole-population totals and page through every tenant.
const TENANT_A = "5a9c1f0e-7b1d-4c5e-9a41-0f5e5a1f0a01";
const TENANT_B = "5a9c1f0e-7b1d-4c5e-9a41-0f5e5a1f0b02";

// ── Pure rules (no database) ─────────────────────────────────────────────────

test("resolution rule: a terminal case always carries a note", async () => {
  const { resolveSupportResolution, SupportResolutionError } = await import(
    "../src/lib/support-resolution.js"
  );
  const refused = (current: any, patch: any, code: string) =>
    assert.throws(
      () => resolveSupportResolution(current, patch),
      (err: unknown) => err instanceof SupportResolutionError && err.code === code,
      `${JSON.stringify(current)} + ${JSON.stringify(patch)} must be refused as ${code}`,
    );

  // Blanking the note on an already-terminal case, with or without a status.
  refused({ status: "resolved", resolution: "Fixed" }, { resolution: "" }, "resolution_required");
  refused({ status: "resolved", resolution: "Fixed" }, { resolution: "   " }, "resolution_required");
  refused({ status: "closed", resolution: "Fixed" }, { status: "closed", resolution: "" }, "resolution_required");
  refused({ status: "resolved", resolution: "Fixed" }, { status: "closed", resolution: " " }, "resolution_required");
  // Entering a terminal state with nothing to say.
  refused({ status: "open", resolution: null }, { status: "resolved" }, "resolution_required");
  refused({ status: "open", resolution: "  " }, { status: "closed" }, "resolution_required");
  // The RESULT is validated, not just the fields in the patch: a terminal
  // case that has no note stays invalid whatever else the patch changes.
  refused({ status: "closed", resolution: null }, {}, "resolution_required");

  // The note is trimmed; an existing note carries across terminal states.
  assert.equal(
    resolveSupportResolution({ status: "open", resolution: null }, { status: "closed", resolution: " Fixed " }),
    "Fixed",
  );
  assert.equal(
    resolveSupportResolution({ status: "resolved", resolution: "Fixed" }, { status: "closed" }),
    "Fixed",
  );
  assert.equal(
    resolveSupportResolution({ status: "resolved", resolution: "Fixed" }, { resolution: "Fixed properly" }),
    "Fixed properly",
  );
  assert.equal(
    resolveSupportResolution({ status: "in_progress", resolution: "Draft" }, { status: "resolved" }),
    "Draft",
  );
});

test("resolution rule: reopening clears the note; open cases may hold or drop a draft", async () => {
  const { resolveSupportResolution } = await import("../src/lib/support-resolution.js");
  for (const from of ["resolved", "closed"]) {
    for (const to of ["open", "in_progress", "escalated"]) {
      assert.equal(
        resolveSupportResolution({ status: from, resolution: "Fixed" }, { status: to }),
        null,
        `${from} → ${to} clears the note`,
      );
      // A note sent with the reopen is not kept: the case is not resolved.
      assert.equal(
        resolveSupportResolution({ status: from, resolution: "Fixed" }, { status: to, resolution: "Still fixed" }),
        null,
      );
    }
  }
  // Not a reopen: nothing is cleared.
  assert.equal(resolveSupportResolution({ status: "open", resolution: null }, {}), null);
  assert.equal(resolveSupportResolution({ status: "open", resolution: null }, { resolution: " Draft " }), "Draft");
  assert.equal(resolveSupportResolution({ status: "open", resolution: "Draft" }, { status: "escalated" }), "Draft");
  assert.equal(resolveSupportResolution({ status: "open", resolution: "Draft" }, { resolution: "" }), null);
});

test("resolution rule: a non-string note is refused, never stringified", async () => {
  const { resolveSupportResolution, SupportResolutionError } = await import(
    "../src/lib/support-resolution.js"
  );
  for (const bad of [null, 0, 42, true, {}, [], ["Fixed"]]) {
    for (const current of [
      { status: "open", resolution: null },
      { status: "resolved", resolution: "Fixed" },
    ]) {
      assert.throws(
        () => resolveSupportResolution(current, { status: "resolved", resolution: bad }),
        (err: unknown) => err instanceof SupportResolutionError && err.code === "invalid_resolution",
        `${JSON.stringify(bad)} is not a resolution note`,
      );
      assert.throws(
        () => resolveSupportResolution(current, { resolution: bad }),
        (err: unknown) => err instanceof SupportResolutionError && err.code === "invalid_resolution",
      );
    }
  }
});

test("assignee rule: follows the canonical support.manage policy and the case's tenant", async () => {
  const { isEligibleAssignee } = await import("../src/routes/support.js");
  const { rolesWithPlatformCapability } = await import("@aivo/security");
  const T1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const user = (role: string, tenantId: string | null, deactivatedAt: Date | null = null) => ({
    role,
    tenantId,
    deactivatedAt,
  });

  // Every role the policy grants support.manage is assignable — the route
  // carries no role list of its own, so this cannot drift from the policy.
  const managers = rolesWithPlatformCapability("support.manage");
  assert.ok(managers.includes("SUPPORT" as any) && managers.includes("CUSTOMER_CARE" as any));
  for (const role of managers) {
    assert.equal(isEligibleAssignee(user(role, null), T1), true, `${role} (tenant-less)`);
    assert.equal(isEligibleAssignee(user(role, T1), T1), true, `${role} (same tenant)`);
    assert.equal(isEligibleAssignee(user(role, null, new Date()), T1), false, `${role} (deactivated)`);
  }
  // Roles without support.manage: customer roles and other platform staff.
  for (const role of ["LEARNER", "PARENT", "TEACHER", "DISTRICT_ADMIN", "FINANCE", "SALES", "DEVOPS", "NOT_A_ROLE", ""]) {
    assert.equal(isEligibleAssignee(user(role, T1), T1), false, `${role} cannot be assigned`);
    assert.equal(isEligibleAssignee(user(role, null), T1), false, `${role} cannot be assigned`);
  }
  // A tenant-bound agent only takes its own tenant's cases — the same
  // visibility rule the route applies to the agent as a caller.
  assert.equal(isEligibleAssignee(user("SUPPORT", T2), T1), false);
  assert.equal(isEligibleAssignee(user("CUSTOMER_CARE", T2), T1), false);
  assert.equal(isEligibleAssignee(user("SUPPORT", T2), null), false, "platform-level case");
  assert.equal(isEligibleAssignee(user("SUPPORT", null), null), true);
  // PLATFORM_ADMIN is cross-tenant as a caller, so also as an assignee.
  assert.equal(isEligibleAssignee(user("PLATFORM_ADMIN", T2), T1), true);
  assert.equal(isEligibleAssignee(user("PLATFORM_ADMIN", T2), null), true);
  // No such user.
  assert.equal(isEligibleAssignee(undefined, T1), false);
  assert.equal(isEligibleAssignee(null, T1), false);
});

// ── Route cases (real Postgres) ──────────────────────────────────────────────

interface Ctx {
  db: any;
  app: any;
  admin: string;
  tenantA: string;
  tenantB: string;
  close: () => Promise<void>;
}

/** Register the routes over `wrap(db)` (defaults to the real db) and make sure the two synthetic tenants exist. */
async function setup(wrap?: (db: any) => any): Promise<Ctx> {
  const { createDb, closeDb, tenants } = await import("@aivo/db");
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerSupportRoutes } = await import("../src/routes/support.js");
  const db = createDb(process.env.DATABASE_URL!);
  await db
    .insert(tenants)
    .values([
      { id: TENANT_A, name: "support-patch-rules A", type: "B2B_DISTRICT" },
      { id: TENANT_B, name: "support-patch-rules B", type: "B2B_DISTRICT" },
    ] as any)
    .onConflictDoNothing();
  const app = Fastify();
  registerSupportRoutes(app, wrap ? wrap(db) : db);
  await app.ready();
  const admin = await signJWT({ sub: ADMIN_SUB, role: "PLATFORM_ADMIN", email: "admin@aivo.test" } as any);
  return {
    db,
    app,
    admin: `Bearer ${admin}`,
    tenantA: TENANT_A,
    tenantB: TENANT_B,
    close: async () => {
      await app.close();
      await closeDb(db);
    },
  };
}

async function seedUser(
  db: any,
  role: string,
  tenantId: string | null,
  opts: { deactivated?: boolean } = {},
): Promise<string> {
  const { users } = await import("@aivo/db");
  const [row] = await db
    .insert(users)
    .values({
      name: `Synthetic ${role}`,
      role,
      tenantId,
      email: `support-patch-${crypto.randomUUID()}@aivo.test`,
      deactivatedAt: opts.deactivated ? new Date() : null,
    } as any)
    .returning();
  return row.id as string;
}

async function createTicket(ctx: Ctx, payload: Record<string, unknown> = {}): Promise<any> {
  const res = await ctx.app.inject({
    method: "POST",
    url: "/api/admin-svc/support/tickets",
    headers: { authorization: ctx.admin },
    payload: { subject: "Synthetic case", tenantId: ctx.tenantA, ...payload },
  });
  assert.equal(res.statusCode, 201, res.body);
  return res.json().ticket;
}

function patchTicket(ctx: Ctx, id: string, payload: unknown, authorization = ctx.admin) {
  return ctx.app.inject({
    method: "PATCH",
    url: `/api/admin-svc/support/tickets/${id}`,
    headers: { authorization },
    payload: payload as any,
  });
}

/** Everything a refused PATCH must leave untouched, read straight from the store. */
async function snapshot(db: any, id: string) {
  const { supportTickets, supportTicketComments, adminAuditLog } = await import("@aivo/db");
  const { and, asc, eq, sql } = await import("drizzle-orm");
  const [ticket] = await db
    .select({
      status: supportTickets.status,
      priority: supportTickets.priority,
      resolution: supportTickets.resolution,
      assigneeId: supportTickets.assigneeId,
      version: sql<string>`${supportTickets.updatedAt}::text`,
    })
    .from(supportTickets)
    .where(eq(supportTickets.id, id));
  const events = await db
    .select({ body: supportTicketComments.body })
    .from(supportTicketComments)
    .where(and(eq(supportTicketComments.ticketId, id), eq(supportTicketComments.kind, "event")))
    .orderBy(asc(supportTicketComments.createdAt));
  const audits = await db
    .select({ id: adminAuditLog.id })
    .from(adminAuditLog)
    .where(and(eq(adminAuditLog.resourceId, id), eq(adminAuditLog.action, "support_ticket_updated")));
  const eventBodies: string[] = events.map((e: any) => String(e.body));
  return { ticket, events: eventBodies, audits: audits.length as number };
}

test("PATCH cannot blank the note of a resolved or closed case", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const ctx = await setup();
  try {
    const ticket = await createTicket(ctx);
    const resolved = await patchTicket(ctx, ticket.id, { status: "resolved", resolution: " Reset the roster sync. " });
    assert.equal(resolved.statusCode, 200, resolved.body);
    assert.equal(resolved.json().ticket.resolution, "Reset the roster sync.");
    const before = await snapshot(ctx.db, ticket.id);

    for (const payload of [
      { resolution: "" },
      { resolution: "   " },
      { status: "resolved", resolution: "" },
      { status: "closed", resolution: " " },
    ]) {
      const res = await patchTicket(ctx, ticket.id, payload);
      assert.equal(res.statusCode, 400, `${JSON.stringify(payload)} → ${res.body}`);
      assert.equal(res.json().code, "resolution_required");
      assert.match(res.json().error, /resolution note is required/);
    }
    // Refusals changed nothing: no write, no audit row, no timeline event.
    assert.deepEqual(await snapshot(ctx.db, ticket.id), before);

    // Closing keeps the existing note; replacing it with a real one works.
    const closed = await patchTicket(ctx, ticket.id, { status: "closed" });
    assert.equal(closed.statusCode, 200, closed.body);
    assert.equal(closed.json().ticket.resolution, "Reset the roster sync.");
    const reworded = await patchTicket(ctx, ticket.id, { resolution: "Reset the roster sync; confirmed with the district." });
    assert.equal(reworded.statusCode, 200, reworded.body);
    assert.equal(reworded.json().ticket.status, "closed");
    assert.match(reworded.json().ticket.resolution, /confirmed with the district/);
  } finally {
    await ctx.close();
  }
});

test("PATCH reopening a case clears the note, and the next resolve needs a new one", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const ctx = await setup();
  try {
    const ticket = await createTicket(ctx);
    assert.equal((await patchTicket(ctx, ticket.id, { status: "resolved", resolution: "First fix." })).statusCode, 200);

    const reopened = await patchTicket(ctx, ticket.id, { status: "open" });
    assert.equal(reopened.statusCode, 200, reopened.body);
    assert.equal(reopened.json().ticket.status, "open");
    assert.equal(reopened.json().ticket.resolution, null);

    const afterReopen = await snapshot(ctx.db, ticket.id);
    assert.equal(afterReopen.ticket.resolution, null, "the stored note is cleared");
    // The earlier outcome stays in the case history.
    assert.ok(
      afterReopen.events.some((b) => /Resolution note cleared on reopen/.test(b) && /First fix\./.test(b)),
      `timeline keeps the cleared note: ${JSON.stringify(afterReopen.events)}`,
    );

    // The stale note can no longer satisfy the next resolve.
    const stale = await patchTicket(ctx, ticket.id, { status: "resolved" });
    assert.equal(stale.statusCode, 400, stale.body);
    assert.equal(stale.json().code, "resolution_required");
    const fresh = await patchTicket(ctx, ticket.id, { status: "resolved", resolution: "Second fix." });
    assert.equal(fresh.statusCode, 200, fresh.body);
    assert.equal(fresh.json().ticket.resolution, "Second fix.");

    // A note sent together with a reopen is not kept either.
    const reopenedWithNote = await patchTicket(ctx, ticket.id, { status: "in_progress", resolution: "Still fixed" });
    assert.equal(reopenedWithNote.statusCode, 200, reopenedWithNote.body);
    assert.equal(reopenedWithNote.json().ticket.resolution, null);
  } finally {
    await ctx.close();
  }
});

test("PATCH refuses a non-string resolution", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const ctx = await setup();
  try {
    const ticket = await createTicket(ctx);
    const before = await snapshot(ctx.db, ticket.id);
    for (const bad of [null, 7, true, {}, ["Fixed"]]) {
      for (const payload of [{ resolution: bad }, { status: "resolved", resolution: bad }]) {
        const res = await patchTicket(ctx, ticket.id, payload);
        assert.equal(res.statusCode, 400, `${JSON.stringify(payload)} → ${res.body}`);
        assert.equal(res.json().code, "invalid_resolution");
      }
    }
    assert.deepEqual(await snapshot(ctx.db, ticket.id), before);
  } finally {
    await ctx.close();
  }
});

test("PATCH and create only accept an eligible assignee", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const ctx = await setup();
  try {
    const supportA = await seedUser(ctx.db, "SUPPORT", ctx.tenantA);
    const careUnbound = await seedUser(ctx.db, "CUSTOMER_CARE", null);
    const platformAdmin = await seedUser(ctx.db, "PLATFORM_ADMIN", ctx.tenantB);
    const learner = await seedUser(ctx.db, "LEARNER", ctx.tenantA);
    const teacher = await seedUser(ctx.db, "TEACHER", ctx.tenantA);
    const finance = await seedUser(ctx.db, "FINANCE", null);
    const deactivated = await seedUser(ctx.db, "SUPPORT", ctx.tenantA, { deactivated: true });
    const supportB = await seedUser(ctx.db, "SUPPORT", ctx.tenantB);

    const ticket = await createTicket(ctx);
    const before = await snapshot(ctx.db, ticket.id);

    // Not a UUID at all.
    for (const bad of ["not-a-uuid", "1 OR 1=1", 42, true, {}, [supportA]]) {
      const res = await patchTicket(ctx, ticket.id, { assigneeId: bad });
      assert.equal(res.statusCode, 400, `${JSON.stringify(bad)} → ${res.body}`);
      assert.equal(res.json().code, "invalid_assignee");
    }
    // A UUID, but not someone who can work this case.
    const ineligible: Record<string, string> = {
      "unknown user": crypto.randomUUID(),
      learner,
      teacher,
      "platform staff without support.manage": finance,
      "deactivated agent": deactivated,
      "agent bound to another tenant": supportB,
    };
    for (const [label, assigneeId] of Object.entries(ineligible)) {
      const res = await patchTicket(ctx, ticket.id, { assigneeId });
      assert.equal(res.statusCode, 400, `${label} → ${res.body}`);
      assert.equal(res.json().code, "assignee_not_eligible", label);
      assert.equal(res.json().error, "assignee_not_eligible", label);
    }
    assert.deepEqual(await snapshot(ctx.db, ticket.id), before, "refusals wrote nothing");

    // Eligible: same-tenant agent, unbound care agent, platform admin.
    for (const assigneeId of [supportA, careUnbound, platformAdmin]) {
      const res = await patchTicket(ctx, ticket.id, { assigneeId });
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.json().ticket.assigneeId, assigneeId);
    }
    // null and "" both unassign.
    const unassigned = await patchTicket(ctx, ticket.id, { assigneeId: null });
    assert.equal(unassigned.statusCode, 200, unassigned.body);
    assert.equal(unassigned.json().ticket.assigneeId, null);
    assert.equal((await patchTicket(ctx, ticket.id, { assigneeId: supportA })).statusCode, 200);
    const blank = await patchTicket(ctx, ticket.id, { assigneeId: "" });
    assert.equal(blank.statusCode, 200, blank.body);
    assert.equal(blank.json().ticket.assigneeId, null);

    // A refused assignee refuses the whole PATCH — the status does not move.
    const mixed = await patchTicket(ctx, ticket.id, { status: "escalated", assigneeId: learner });
    assert.equal(mixed.statusCode, 400, mixed.body);
    assert.equal((await snapshot(ctx.db, ticket.id)).ticket.status, "open");

    // A platform-level case (no tenant) cannot go to a tenant-bound agent.
    const platformCase = await createTicket(ctx, { tenantId: null });
    assert.equal(platformCase.tenantId, null);
    const boundToPlatformCase = await patchTicket(ctx, platformCase.id, { assigneeId: supportA });
    assert.equal(boundToPlatformCase.statusCode, 400, boundToPlatformCase.body);
    assert.equal(boundToPlatformCase.json().code, "assignee_not_eligible");
    assert.equal((await patchTicket(ctx, platformCase.id, { assigneeId: careUnbound })).statusCode, 200);

    // Create applies the same rule, so it cannot be used to skip it.
    const post = (payload: Record<string, unknown>) =>
      ctx.app.inject({
        method: "POST",
        url: "/api/admin-svc/support/tickets",
        headers: { authorization: ctx.admin },
        payload: { subject: "Synthetic pre-assigned case", tenantId: ctx.tenantA, ...payload },
      });
    const createLearner = await post({ assigneeId: learner });
    assert.equal(createLearner.statusCode, 400, createLearner.body);
    assert.equal(createLearner.json().code, "assignee_not_eligible");
    const createGarbage = await post({ assigneeId: "not-a-uuid" });
    assert.equal(createGarbage.statusCode, 400, createGarbage.body);
    assert.equal(createGarbage.json().code, "invalid_assignee");
    const createOtherTenant = await post({ assigneeId: supportB });
    assert.equal(createOtherTenant.statusCode, 400, createOtherTenant.body);
    const createEligible = await post({ assigneeId: supportA });
    assert.equal(createEligible.statusCode, 201, createEligible.body);
    assert.equal(createEligible.json().ticket.assigneeId, supportA);
    const createUnassigned = await post({ assigneeId: null });
    assert.equal(createUnassigned.statusCode, 201, createUnassigned.body);
    assert.equal(createUnassigned.json().ticket.assigneeId, null);
  } finally {
    await ctx.close();
  }
});

/** A db whose property reads go to `db`, except the ones `overrides` replaces. */
function dbWith(db: any, overrides: Record<string, unknown>): any {
  return new Proxy(db, {
    get(target, prop) {
      if (typeof prop === "string" && prop in overrides) return overrides[prop];
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

test("PATCH is refused with 409 ticket_changed when the case changed after it was read", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { supportTickets } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // The route reads the ticket, validates, then opens its write transaction.
  // `interfere` runs at exactly that point, as another operator's edit would.
  let interfere: (() => Promise<void>) | null = null;
  const ctx = await setup((db) =>
    dbWith(db, {
      transaction: async (fn: any) => {
        const run = interfere;
        interfere = null;
        if (run) await run();
        return db.transaction(fn);
      },
    }),
  );
  try {
    const ticket = await createTicket(ctx);
    assert.equal((await patchTicket(ctx, ticket.id, { priority: "high" })).statusCode, 200);

    // Another operator resolves the case between this request's read and write.
    interfere = async () => {
      await ctx.db
        .update(supportTickets)
        .set({ status: "resolved", resolution: "Resolved by another operator.", updatedAt: new Date(Date.now() + 5) })
        .where(eq(supportTickets.id, ticket.id));
    };
    const before = await snapshot(ctx.db, ticket.id);
    const lost = await patchTicket(ctx, ticket.id, { status: "escalated", priority: "urgent" });
    assert.equal(lost.statusCode, 409, lost.body);
    assert.deepEqual(lost.json(), { error: "ticket_changed", code: "ticket_changed", retryable: true });

    // The other operator's edit stands; the refused PATCH left no trace.
    const after = await snapshot(ctx.db, ticket.id);
    assert.equal(after.ticket.status, "resolved");
    assert.equal(after.ticket.resolution, "Resolved by another operator.");
    assert.equal(after.ticket.priority, "high");
    assert.equal(after.audits, before.audits, "no audit row for the refused PATCH");
    assert.deepEqual(after.events, before.events, "no timeline event for the refused PATCH");

    // A retry re-reads the case and is validated against what is there now:
    // moving it out of `resolved` is a reopen, so the other note is cleared.
    const retry = await patchTicket(ctx, ticket.id, { status: "escalated", priority: "urgent" });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().ticket.status, "escalated");
    assert.equal(retry.json().ticket.resolution, null);
  } finally {
    await ctx.close();
  }
});

test("two PATCHes validated against the same read: one wins, the other gets 409", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  // Hold both requests at the door of their write transaction until both
  // have read (and validated against) the same version of the case.
  let waiting = 0;
  let release!: () => void;
  const bothRead = new Promise<void>((resolve) => {
    release = resolve;
  });
  let gate = false;
  const ctx = await setup((db) =>
    dbWith(db, {
      transaction: async (fn: any) => {
        if (gate) {
          waiting += 1;
          if (waiting === 2) release();
          await bothRead;
        }
        return db.transaction(fn);
      },
    }),
  );
  try {
    const ticket = await createTicket(ctx);
    const before = await snapshot(ctx.db, ticket.id);
    gate = true;
    const [a, b] = await Promise.all([
      patchTicket(ctx, ticket.id, { status: "in_progress" }),
      patchTicket(ctx, ticket.id, { status: "escalated" }),
    ]);
    gate = false;

    const codes = [a.statusCode, b.statusCode].sort();
    assert.deepEqual(codes, [200, 409], `${a.body} / ${b.body}`);
    const winner = a.statusCode === 200 ? a : b;
    const loser = a.statusCode === 200 ? b : a;
    assert.equal(loser.json().code, "ticket_changed");

    // Exactly the winner's change is stored, audited and on the timeline.
    const after = await snapshot(ctx.db, ticket.id);
    assert.equal(after.ticket.status, winner.json().ticket.status);
    assert.equal(after.audits, before.audits + 1);
    assert.deepEqual(after.events.slice(before.events.length), [`Status → ${winner.json().ticket.status}.`]);
    assert.notEqual(after.ticket.version, before.ticket.version, "the version moved");
  } finally {
    await ctx.close();
  }
});

test("PATCH commits the change, its audit row and its timeline events together or not at all", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { supportTicketComments } = await import("@aivo/db");
  // `fail` picks which step inside the write transaction breaks.
  let fail: "audit" | "timeline" | null = null;
  const ctx = await setup((db) =>
    dbWith(db, {
      transaction: (fn: any) =>
        db.transaction((tx: any) =>
          fn(
            dbWith(tx, {
              // The audit append is the only nested transaction in the PATCH.
              transaction: (inner: any) => {
                if (fail === "audit") throw new Error("synthetic audit store failure");
                return tx.transaction(inner);
              },
              insert: (table: any) => {
                if (fail === "timeline" && table === supportTicketComments) {
                  throw new Error("synthetic timeline store failure");
                }
                return tx.insert(table);
              },
            }),
          ),
        ),
    }),
  );
  try {
    const supportA = await seedUser(ctx.db, "SUPPORT", ctx.tenantA);
    const ticket = await createTicket(ctx);
    const before = await snapshot(ctx.db, ticket.id);
    const change = { status: "resolved", resolution: "Synthetic fix.", priority: "urgent", assigneeId: supportA };

    // The audit append fails after the ticket row was updated in the
    // transaction: the update must not survive.
    fail = "audit";
    const auditDown = await patchTicket(ctx, ticket.id, change);
    assert.equal(auditDown.statusCode, 500, auditDown.body);
    assert.deepEqual(await snapshot(ctx.db, ticket.id), before, "audit failure rolled the change back");

    // The timeline insert fails after the update AND the audit row were
    // written in the transaction: neither may survive.
    fail = "timeline";
    const timelineDown = await patchTicket(ctx, ticket.id, change);
    assert.equal(timelineDown.statusCode, 500, timelineDown.body);
    assert.deepEqual(await snapshot(ctx.db, ticket.id), before, "timeline failure rolled the change and its audit row back");

    // With nothing failing the same PATCH lands whole.
    fail = null;
    const ok = await patchTicket(ctx, ticket.id, change);
    assert.equal(ok.statusCode, 200, ok.body);
    const after = await snapshot(ctx.db, ticket.id);
    assert.equal(after.ticket.status, "resolved");
    assert.equal(after.ticket.resolution, "Synthetic fix.");
    assert.equal(after.ticket.priority, "urgent");
    assert.equal(after.ticket.assigneeId, supportA);
    assert.equal(after.audits, before.audits + 1);
    assert.deepEqual(after.events.slice(before.events.length), [
      "Status → resolved.",
      "Priority → urgent.",
      `Assigned to ${supportA}.`,
    ]);
  } finally {
    await ctx.close();
  }
});

test("PATCH keeps its authorization and tenant fences", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const ctx = await setup();
  try {
    const { signJWT } = await import("@aivo/security");
    const bearer = async (claims: Record<string, unknown>) => `Bearer ${await signJWT(claims as any)}`;
    const supportA = await seedUser(ctx.db, "SUPPORT", ctx.tenantA);
    const ticket = await createTicket(ctx);
    const before = await snapshot(ctx.db, ticket.id);
    const change = { status: "resolved", resolution: "Synthetic fix.", assigneeId: supportA };

    const noBearer = await ctx.app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/tickets/${ticket.id}`,
      payload: change,
    });
    assert.equal(noBearer.statusCode, 401, noBearer.body);
    // No support.manage: a customer role, platform staff without it, an
    // explicitly emptied permission bag, and an impersonation token.
    for (const claims of [
      { sub: crypto.randomUUID(), role: "TEACHER", tenantId: ctx.tenantA },
      { sub: crypto.randomUUID(), role: "FINANCE" },
      { sub: crypto.randomUUID(), role: "SUPPORT", permissions: [] },
      { sub: crypto.randomUUID(), role: "SUPPORT", permissions: ["support:read"] },
      { sub: crypto.randomUUID(), role: "SUPPORT", impersonatedBy: ADMIN_SUB },
    ]) {
      const res = await patchTicket(ctx, ticket.id, change, await bearer(claims));
      assert.equal(res.statusCode, 403, `${JSON.stringify(claims)} → ${res.body}`);
    }
    // An agent bound to another tenant gets 404 (no existence leak), even
    // for a PATCH that would otherwise be refused with a 400.
    const otherTenantAgent = await bearer({ sub: crypto.randomUUID(), role: "SUPPORT", tenantId: ctx.tenantB });
    for (const payload of [change, { assigneeId: "not-a-uuid" }, { resolution: 7 }]) {
      const res = await patchTicket(ctx, ticket.id, payload, otherTenantAgent);
      assert.equal(res.statusCode, 404, res.body);
    }
    assert.deepEqual(await snapshot(ctx.db, ticket.id), before, "no refused caller changed the case");

    // A malformed id is an unknown case (404) for an authorized caller — never
    // a driver error surfaced as a 500 — and still 401/403 for everyone else.
    for (const badId of ["not-a-uuid", "123", `${ticket.id}x`, "'; select 1 --"]) {
      const url = `/api/admin-svc/support/tickets/${encodeURIComponent(badId)}`;
      const patched = await ctx.app.inject({ method: "PATCH", url, headers: { authorization: ctx.admin }, payload: change });
      assert.equal(patched.statusCode, 404, `${badId} → ${patched.body}`);
      assert.deepEqual(patched.json(), { error: "ticket_not_found" });
      const commented = await ctx.app.inject({
        method: "POST",
        url: `${url}/comments`,
        headers: { authorization: ctx.admin },
        payload: { body: "Synthetic comment" },
      });
      assert.equal(commented.statusCode, 404, `${badId} → ${commented.body}`);
      assert.deepEqual(commented.json(), { error: "ticket_not_found" });
      const anonymous = await ctx.app.inject({ method: "PATCH", url, payload: change });
      assert.equal(anonymous.statusCode, 401, anonymous.body);
      const outsider = await ctx.app.inject({
        method: "PATCH",
        url,
        headers: { authorization: await bearer({ sub: crypto.randomUUID(), role: "TEACHER", tenantId: ctx.tenantA }) },
        payload: change,
      });
      assert.equal(outsider.statusCode, 403, outsider.body);
    }

    // The case's own tenant-bound agent can still work it.
    const ownAgent = await bearer({ sub: supportA, role: "SUPPORT", tenantId: ctx.tenantA, email: "agent@aivo.test" });
    const ok = await patchTicket(ctx, ticket.id, change, ownAgent);
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().ticket.assigneeId, supportA);
  } finally {
    await ctx.close();
  }
});

test("a case that was closed before notes existed can still be reopened or given its note", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const ctx = await setup();
  try {
    const { supportTickets } = await import("@aivo/db");
    // The resolution column arrived after the table (migration 0168), so a
    // terminal row with no note can exist. The rule refuses to leave it that
    // way — and must still offer both ways out, or the case could never be
    // touched again.
    const legacy = async (status: string, resolution: string | null) => {
      const [row] = await ctx.db
        .insert(supportTickets)
        .values({ subject: "Synthetic legacy case", tenantId: ctx.tenantA, status, resolution } as any)
        .returning();
      return row.id as string;
    };

    const closed = await legacy("closed", null);
    const before = await snapshot(ctx.db, closed);
    for (const payload of [{ priority: "high" }, { assigneeId: null }, {}]) {
      const res = await patchTicket(ctx, closed, payload);
      assert.equal(res.statusCode, 400, `${JSON.stringify(payload)} → ${res.body}`);
      assert.equal(res.json().code, "resolution_required");
    }
    assert.deepEqual(await snapshot(ctx.db, closed), before);
    // Way out 1: say what the outcome was (other fields may ride along).
    const noted = await patchTicket(ctx, closed, { resolution: "Closed in 2025; note added in review.", priority: "high" });
    assert.equal(noted.statusCode, 200, noted.body);
    assert.equal(noted.json().ticket.status, "closed");
    assert.equal(noted.json().ticket.priority, "high");

    // Way out 2: reopen it. A blank-only note counts as no note.
    const resolved = await legacy("resolved", "   ");
    const reopened = await patchTicket(ctx, resolved, { status: "in_progress" });
    assert.equal(reopened.statusCode, 200, reopened.body);
    assert.equal(reopened.json().ticket.resolution, null);
    // Nothing was cleared, so the timeline does not claim a note was.
    assert.ok(!(await snapshot(ctx.db, resolved)).events.some((b) => /Resolution note cleared/.test(b)));
  } finally {
    await ctx.close();
  }
});

test("the admin audit hash chain stays intact across applied, refused and rolled-back PATCHes", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { supportTicketComments, verifyAuditChainRange } = await import("@aivo/db");
  // The audit row is appended inside the PATCH's own transaction. A rollback
  // after the append must take the chain link with it, or the next row would
  // be hashed onto a predecessor that no longer exists.
  let failTimeline = false;
  const ctx = await setup((db) =>
    dbWith(db, {
      transaction: (fn: any) =>
        db.transaction((tx: any) =>
          fn(
            dbWith(tx, {
              insert: (table: any) => {
                if (failTimeline && table === supportTicketComments) {
                  throw new Error("synthetic timeline store failure");
                }
                return tx.insert(table);
              },
            }),
          ),
        ),
    }),
  );
  try {
    const started = new Date(Date.now() - 1000);
    const ticket = await createTicket(ctx);
    assert.equal((await patchTicket(ctx, ticket.id, { priority: "high" })).statusCode, 200);
    failTimeline = true;
    assert.equal((await patchTicket(ctx, ticket.id, { priority: "urgent" })).statusCode, 500);
    failTimeline = false;
    assert.equal((await patchTicket(ctx, ticket.id, { status: "resolved" })).statusCode, 400);
    assert.equal((await patchTicket(ctx, ticket.id, { status: "resolved", resolution: "Synthetic fix." })).statusCode, 200);
    assert.equal((await patchTicket(ctx, ticket.id, { status: "open" })).statusCode, 200);

    const verdict = await verifyAuditChainRange(ctx.db, "admin_audit_log", { from: started });
    assert.equal(verdict.intact, true, JSON.stringify(verdict));
    // created + three applied PATCHes; the rolled-back and refused ones left none.
    assert.ok(verdict.checkedRows >= 4, JSON.stringify(verdict));
    const after = await snapshot(ctx.db, ticket.id);
    assert.equal(after.audits, 3);
  } finally {
    await ctx.close();
  }
});
