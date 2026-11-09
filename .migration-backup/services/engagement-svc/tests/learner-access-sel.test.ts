/**
 * Relationship-based learner access on engagement-svc learner routes (ADR
 * 0011, launch red-team G-001 / G-064): same-tenant membership or a role
 * claim alone is never access; every denial is the same 404
 * `{ error: "not_found" }`; a denied write leaves no row; a non-self SEL
 * check-in read is audited as `engagement.sel.read` (count, no content).
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;

const tenant1 = randomUUID();
const tenant2 = randomUUID();
const ids = {
  parentA: "",
  learnerUserA: "",
  learnerA: "",
  learnerB: "",
  otherParent: "",
  foreignParent: "",
  foreignLearner: "",
  teacherNoGrant: "",
  teacherGrant: "",
};
const tokens: Record<string, string> = {};

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners, learnerAccessGrants, selCheckins } =
    await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values([
    { id: tenant1, name: "B02 Tenant One", type: "B2C_FAMILY" },
    { id: tenant2, name: "B02 Tenant Two", type: "B2C_FAMILY" },
  ] as any);
  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        name,
        role,
        email: `b02-${name.toLowerCase().replace(/\s+/g, "-")}-${randomUUID()}@test.local`,
      } as any)
      .returning();
    return u.id as string;
  };
  ids.parentA = await mkUser(tenant1, "PARENT", "Parent A");
  ids.learnerUserA = await mkUser(tenant1, "LEARNER", "Kid A");
  const learnerUserB = await mkUser(tenant1, "LEARNER", "Kid B");
  ids.otherParent = await mkUser(tenant1, "PARENT", "Other Parent");
  ids.teacherNoGrant = await mkUser(tenant1, "TEACHER", "Teacher No Grant");
  ids.teacherGrant = await mkUser(tenant1, "TEACHER", "Teacher Grant");
  ids.foreignParent = await mkUser(tenant2, "PARENT", "Foreign Parent");
  const foreignKid = await mkUser(tenant2, "LEARNER", "Foreign Kid");

  const mkLearner = async (tenantId: string, userId: string, parentId: string, name: string) => {
    const [l] = await db
      .insert(learners)
      .values({ tenantId, userId, parentId, name, gradeLevel: "3" } as any)
      .returning();
    return l.id as string;
  };
  ids.learnerA = await mkLearner(tenant1, ids.learnerUserA, ids.parentA, "Kid A");
  ids.learnerB = await mkLearner(tenant1, learnerUserB, ids.parentA, "Kid B");
  ids.foreignLearner = await mkLearner(tenant2, foreignKid, ids.foreignParent, "Foreign Kid");

  await db.insert(learnerAccessGrants).values({
    tenantId: tenant1,
    learnerId: ids.learnerA,
    grantedBy: ids.parentA,
    userId: ids.teacherGrant,
    relationship: "district_teacher",
    invitationSource: "district",
    status: "ACCEPTED",
  } as any);

  await db.insert(selCheckins).values({
    learnerId: ids.learnerA,
    emotion: "happy",
    intensity: 4,
    notes: "private note",
  } as any);

  tokens.parentA = await signJWT({ sub: ids.parentA, role: "PARENT", tenantId: tenant1 } as any);
  tokens.learnerA = await signJWT({ sub: ids.learnerUserA, role: "LEARNER", tenantId: tenant1 } as any);
  tokens.otherParent = await signJWT({ sub: ids.otherParent, role: "PARENT", tenantId: tenant1 } as any);
  tokens.teacherNoGrant = await signJWT({
    sub: ids.teacherNoGrant,
    role: "TEACHER",
    tenantId: tenant1,
  } as any);
  tokens.teacherGrant = await signJWT({ sub: ids.teacherGrant, role: "TEACHER", tenantId: tenant1 } as any);
  tokens.foreignParent = await signJWT({
    sub: ids.foreignParent,
    role: "PARENT",
    tenantId: tenant2,
  } as any);
});

after(async () => {
  if (SKIP) return;
  const learnerIds = [ids.learnerA, ids.learnerB, ids.foreignLearner].filter(Boolean);
  for (const id of learnerIds) {
    for (const table of [
      "sel_checkins",
      "break_activities",
      "avatar_inventory",
      "currency_transactions",
      "virtual_currency",
      "xp_events",
      "badges",
      "streaks",
      "leaderboard_entries",
      "learner_access_grants",
    ]) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE learner_id = '${id}'`));
    }
    await db.execute(
      sql`DELETE FROM sibling_links WHERE learner_a_id = ${id} OR learner_b_id = ${id}`,
    );
  }
  for (const id of learnerIds) await db.execute(sql`DELETE FROM learners WHERE id = ${id}`);
  await db.execute(sql`DELETE FROM users WHERE tenant_id IN (${tenant1}, ${tenant2})`);
  await db.execute(sql`DELETE FROM tenants WHERE id IN (${tenant1}, ${tenant2})`);
  await app.close();
  if (teardown) await teardown();
});

function call(method: "GET" | "POST" | "DELETE", url: string, token: string, payload?: unknown) {
  return app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token}` },
    ...(payload === undefined ? {} : { payload: payload as any }),
  });
}

function assertNotFound(res: { statusCode: number; json: () => any }, label: string) {
  assert.equal(res.statusCode, 404, `${label}: expected 404, got ${res.statusCode}`);
  assert.deepEqual(res.json(), { error: "not_found" }, `${label}: uniform body`);
}

async function count(query: ReturnType<typeof sql>): Promise<number> {
  const result: any = await db.execute(query);
  const rows = Array.isArray(result) ? result : result.rows;
  return Number(rows[0].n);
}

const selReadAudits = () =>
  count(
    sql`SELECT count(*)::int AS n FROM audit_events
        WHERE event_type = 'engagement.sel.read' AND details->>'learnerId' = ${ids.learnerA}`,
  );

const DENIED = ["foreignParent", "otherParent", "teacherNoGrant"] as const;

describe("SEL check-ins", { skip: SKIP }, () => {
  const url = () => `/api/engagement/sel/checkins/${ids.learnerA}`;

  it("guardian of record reads the learner's check-ins and the read is audited", async () => {
    const before = await selReadAudits();
    const res = await call("GET", url(), tokens.parentA);
    assert.equal(res.statusCode, 200);
    const rows = res.json();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].emotion, "happy");
    assert.equal(await selReadAudits(), before + 1);
    const result: any = await db.execute(
      sql`SELECT user_id, tenant_id, details FROM audit_events
          WHERE event_type = 'engagement.sel.read' AND details->>'learnerId' = ${ids.learnerA}
          ORDER BY seq DESC LIMIT 1`,
    );
    const row = (Array.isArray(result) ? result : result.rows)[0];
    assert.equal(row.user_id, ids.parentA);
    assert.equal(row.tenant_id, tenant1);
    assert.equal(row.details.count, 1);
    assert.equal(row.details.callerRole, "PARENT");
    assert.equal(JSON.stringify(row.details).includes("private note"), false, "no content");
    assert.equal(JSON.stringify(row.details).includes("happy"), false, "no content");
  });

  it("parent in another tenant gets 404", async () => {
    assertNotFound(await call("GET", url(), tokens.foreignParent), "cross-tenant parent");
  });

  it("same-tenant parent who is not the guardian gets 404", async () => {
    assertNotFound(await call("GET", url(), tokens.otherParent), "same-tenant parent");
  });

  it("teacher without an accepted grant gets 404", async () => {
    assertNotFound(await call("GET", url(), tokens.teacherNoGrant), "teacher without grant");
  });

  it("teacher with an accepted grant reads (200)", async () => {
    const res = await call("GET", url(), tokens.teacherGrant);
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().length, 1);
  });

  it("learner reads self (200) and the self read is not audited", async () => {
    const before = await selReadAudits();
    const res = await call("GET", url(), tokens.learnerA);
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().length, 1);
    assert.equal(await selReadAudits(), before);
  });

  it("an unknown learner id answers exactly like a denial", async () => {
    assertNotFound(
      await call("GET", `/api/engagement/sel/checkins/${randomUUID()}`, tokens.parentA),
      "unknown learner",
    );
  });

  it("a denied check-in write inserts nothing", async () => {
    const before = await count(
      sql`SELECT count(*)::int AS n FROM sel_checkins WHERE learner_id = ${ids.learnerA}`,
    );
    for (const who of DENIED) {
      assertNotFound(
        await call("POST", "/api/engagement/sel/checkin", tokens[who], {
          learnerId: ids.learnerA,
          emotion: "sad",
        }),
        `${who} checkin`,
      );
    }
    assert.equal(
      await count(sql`SELECT count(*)::int AS n FROM sel_checkins WHERE learner_id = ${ids.learnerA}`),
      before,
    );
  });
});

describe("shop", { skip: SKIP }, () => {
  it("inventory read is denied to unrelated callers", async () => {
    for (const who of DENIED) {
      assertNotFound(
        await call("GET", `/api/engagement/shop/inventory/${ids.learnerA}`, tokens[who]),
        `${who} inventory`,
      );
    }
    assert.equal(
      (await call("GET", `/api/engagement/shop/inventory/${ids.learnerA}`, tokens.parentA))
        .statusCode,
      200,
    );
  });

  it("purchase and equip are denied (and write nothing) for unrelated callers", async () => {
    for (const who of [...DENIED, "teacherGrant"] as const) {
      assertNotFound(
        await call("POST", "/api/engagement/shop/purchase", tokens[who], {
          learnerId: ids.learnerA,
          itemId: randomUUID(),
          currencyType: "coins",
        }),
        `${who} purchase`,
      );
      assertNotFound(
        await call("POST", "/api/engagement/shop/equip", tokens[who], {
          learnerId: ids.learnerA,
          itemId: randomUUID(),
          equipped: true,
        }),
        `${who} equip`,
      );
    }
    assert.equal(
      await count(
        sql`SELECT count(*)::int AS n FROM avatar_inventory WHERE learner_id = ${ids.learnerA}`,
      ),
      0,
    );
  });
});

describe("siblings", { skip: SKIP }, () => {
  it("sibling reads are denied to unrelated callers", async () => {
    for (const who of [...DENIED, "teacherGrant"] as const) {
      assertNotFound(
        await call("GET", `/api/engagement/siblings/${ids.learnerA}`, tokens[who]),
        `${who} siblings`,
      );
      assertNotFound(
        await call("GET", `/api/engagement/siblings/${ids.learnerA}/leaderboard`, tokens[who]),
        `${who} sibling leaderboard`,
      );
    }
  });

  it("linking requires the relationship on BOTH learners and denied links write nothing", async () => {
    // The foreign parent owns the foreign learner but not learner A.
    assertNotFound(
      await call("POST", "/api/engagement/siblings/link", tokens.foreignParent, {
        learnerAId: ids.foreignLearner,
        learnerBId: ids.learnerA,
      }),
      "link to a learner in another tenant",
    );
    assertNotFound(
      await call("POST", "/api/engagement/siblings/link", tokens.otherParent, {
        learnerAId: ids.learnerA,
        learnerBId: ids.learnerB,
      }),
      "same-tenant non-guardian link",
    );
    assert.equal(
      await count(
        sql`SELECT count(*)::int AS n FROM sibling_links
            WHERE learner_a_id IN (${ids.learnerA}, ${ids.foreignLearner})
               OR learner_b_id IN (${ids.learnerA}, ${ids.foreignLearner})`,
      ),
      0,
    );

    const ok = await call("POST", "/api/engagement/siblings/link", tokens.parentA, {
      learnerAId: ids.learnerA,
      learnerBId: ids.learnerB,
    });
    assert.equal(ok.statusCode, 200);
    const read = await call("GET", `/api/engagement/siblings/${ids.learnerA}`, tokens.parentA);
    assert.equal(read.statusCode, 200);
    assert.deepEqual(read.json().siblings, [ids.learnerB]);
  });
});

describe("xp", { skip: SKIP }, () => {
  it("profile and currency reads are denied to unrelated callers", async () => {
    for (const who of DENIED) {
      assertNotFound(
        await call("GET", `/api/engagement/profile/${ids.learnerA}`, tokens[who]),
        `${who} profile`,
      );
      assertNotFound(
        await call("GET", `/api/engagement/currency/${ids.learnerA}`, tokens[who]),
        `${who} currency`,
      );
    }
    assert.equal(
      (await call("GET", `/api/engagement/profile/${ids.learnerA}`, tokens.teacherGrant)).statusCode,
      200,
    );
  });

  it("XP, badge and streak writes are denied and write nothing", async () => {
    for (const who of DENIED) {
      assertNotFound(
        await call("POST", "/api/engagement/xp/award", tokens[who], {
          learnerId: ids.learnerA,
          eventType: "lesson_completed",
          xpAmount: 50,
        }),
        `${who} xp award`,
      );
      assertNotFound(
        await call("POST", "/api/engagement/badge/award", tokens[who], {
          learnerId: ids.learnerA,
          badgeType: "rising_star",
          name: "Rising Star",
        }),
        `${who} badge award`,
      );
      assertNotFound(
        await call("POST", "/api/engagement/streak/update", tokens[who], { learnerId: ids.learnerA }),
        `${who} streak update`,
      );
    }
    assert.equal(
      await count(sql`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learnerA}`),
      0,
    );
    assert.equal(
      await count(sql`SELECT count(*)::int AS n FROM badges WHERE learner_id = ${ids.learnerA}`),
      0,
    );
    assert.equal(
      await count(sql`SELECT count(*)::int AS n FROM streaks WHERE learner_id = ${ids.learnerA}`),
      0,
    );
  });

  it("the learner awards their own XP against the learner's tenant", async () => {
    // BX04: the client posts only the event — the award is the server
    // policy's. The evidenceRef names the reported occurrence (idempotency
    // anchor; required since the adversarial-review fixes).
    const res = await call("POST", "/api/engagement/xp/award", tokens.learnerA, {
      learnerId: ids.learnerUserA,
      eventType: "daily_login",
      evidenceRef: "login-2026-10-25",
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().xpAwarded, 2);
    const result: any = await db.execute(
      sql`SELECT tenant_id FROM xp_events WHERE learner_id = ${ids.learnerA}`,
    );
    const rows = Array.isArray(result) ? result : result.rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].tenant_id, tenant1);
  });
});

describe("events", { skip: SKIP }, () => {
  it("state read is denied to unrelated callers", async () => {
    for (const who of DENIED) {
      assertNotFound(
        await call("GET", `/api/engagement/learners/${ids.learnerA}/state`, tokens[who]),
        `${who} state`,
      );
    }
    assert.equal(
      (await call("GET", `/api/engagement/learners/${ids.learnerA}/state`, tokens.parentA))
        .statusCode,
      200,
    );
  });

  it("event ingestion is denied and writes nothing", async () => {
    const before = await count(
      sql`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learnerA}`,
    );
    for (const who of [...DENIED, "parentA"] as const) {
      assertNotFound(
        await call("POST", "/api/engagement/events", tokens[who], {
          learnerId: ids.learnerA,
          type: "lesson_completed",
          payload: { xp: 20 },
        }),
        `${who} event`,
      );
    }
    assert.equal(
      await count(sql`SELECT count(*)::int AS n FROM xp_events WHERE learner_id = ${ids.learnerA}`),
      before,
    );
  });
});
