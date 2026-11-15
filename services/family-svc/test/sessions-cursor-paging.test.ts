/**
 * GET /api/family/learners/:learnerId/sessions — cursor paging (2026-11-14).
 *
 * A parent could never see more than a learner's 20 most recent sessions.
 * The route now takes optional `limit` (1..51, default 20) and the
 * `before` + `beforeId` cursor (startsAt + id of the oldest row the client
 * holds) and returns rows strictly older than the cursor in the total order
 * (startsAt desc at millisecond precision, id desc).
 *
 * Pinned here against real Postgres, all synthetic data in a throwaway
 * tenant:
 *   1. no parameters → exactly the 20 most recent, same row shape as before;
 *   2. limit bounds (1 and 51 accepted; 0, 52, non-integers, repeats → 400);
 *   3. 45 sessions paged 20 at a time: each exactly once, in order;
 *   4. ties on startedAt (identical and inside one millisecond) are neither
 *      skipped nor repeated with a page size of 1;
 *   5. a cursor half without its pair, or a malformed half, is a typed 400;
 *   6. other learner / other tenant / caregiver without a schedule key are
 *      refused exactly as without paging parameters, and the cursor of one
 *      learner's row never surfaces another learner's sessions;
 *   7. a cursor past the oldest row returns [];
 *   8. endsAt is the recorded completion, or null when the session never
 *      completed (no fabricated start + 30 minutes) — on the sessions route
 *      and on the calendar route (D2).
 *
 * Skips when DATABASE_URL is not set (repo convention; fails under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

process.env.TZ = "UTC";
const SKIP = dbSuiteSkip();

const BASE = Date.parse("2026-09-01T15:00:00.000Z");
const MINUTE = 60_000;

let ctx: {
  app: any;
  db: any;
  dbm: any;
  sql: any;
  tenantA: string;
  tenantB: string;
  learnerId: string;
  otherLearnerId: string;
  tieLearnerId: string;
  foreignLearnerId: string;
  tokens: { parent: string; otherParent: string; foreignParent: string; scheduleCaregiver: string; meetingsCaregiver: string };
  /** The 45 sessions of `learnerId`, newest first. */
  expectedIds: string[];
  tieIds: string[];
};

async function inject(url: string, token: string) {
  const res = await ctx.app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
  return { status: res.statusCode as number, body: res.json() as any };
}

const sessionsUrl = (learnerId: string, qs: Record<string, string | string[]> = {}) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(qs)) for (const one of Array.isArray(v) ? v : [v]) params.append(k, one);
  const s = params.toString();
  return `/api/family/learners/${learnerId}/sessions${s ? `?${s}` : ""}`;
};

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const dbm: any = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const sec: any = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await sec.initKeys();
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await app.ready();

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const parentId = randomUUID();
  const otherParentId = randomUUID();
  const foreignParentId = randomUUID();
  const scheduleCaregiverId = randomUUID();
  const meetingsCaregiverId = randomUUID();
  const learnerUser = randomUUID(), otherLearnerUser = randomUUID(), tieLearnerUser = randomUUID(), foreignLearnerUser = randomUUID();
  const learnerId = randomUUID(), otherLearnerId = randomUUID(), tieLearnerId = randomUUID(), foreignLearnerId = randomUUID();

  await db.insert(dbm.tenants).values([
    { id: tenantA, name: "sessions paging A", slug: `spg-a-${tenantA}` },
    { id: tenantB, name: "sessions paging B", slug: `spg-b-${tenantB}` },
  ]);
  await db.insert(dbm.users).values([
    { id: parentId, tenantId: tenantA, name: "Parent", email: `${parentId}@paging.test`, role: "PARENT" },
    { id: otherParentId, tenantId: tenantA, name: "Other Parent", email: `${otherParentId}@paging.test`, role: "PARENT" },
    { id: foreignParentId, tenantId: tenantB, name: "Foreign Parent", email: `${foreignParentId}@paging.test`, role: "PARENT" },
    { id: scheduleCaregiverId, tenantId: tenantA, name: "Caregiver", email: `${scheduleCaregiverId}@paging.test`, role: "CAREGIVER" },
    { id: meetingsCaregiverId, tenantId: tenantA, name: "Caregiver", email: `${meetingsCaregiverId}@paging.test`, role: "CAREGIVER" },
    { id: learnerUser, tenantId: tenantA, name: "Kid", role: "LEARNER" },
    { id: otherLearnerUser, tenantId: tenantA, name: "Other Kid", role: "LEARNER" },
    { id: tieLearnerUser, tenantId: tenantA, name: "Tie Kid", role: "LEARNER" },
    { id: foreignLearnerUser, tenantId: tenantB, name: "Foreign Kid", role: "LEARNER" },
  ]);
  await db.insert(dbm.learners).values([
    { id: learnerId, tenantId: tenantA, userId: learnerUser, name: "Kid", parentId },
    { id: otherLearnerId, tenantId: tenantA, userId: otherLearnerUser, name: "Other Kid", parentId: otherParentId },
    { id: tieLearnerId, tenantId: tenantA, userId: tieLearnerUser, name: "Tie Kid", parentId },
    { id: foreignLearnerId, tenantId: tenantB, userId: foreignLearnerUser, name: "Foreign Kid", parentId: foreignParentId },
  ]);

  // Canonical caregiver grants: one carrying a schedule key (positive
  // control), one carrying only caregiver.meetings.view (no SESSIONS_READ).
  for (const [userId, key] of [[scheduleCaregiverId, "caregiver.schedule.view"], [meetingsCaregiverId, "caregiver.meetings.view"]] as const) {
    const [g] = await db.insert(dbm.learnerAccessGrants).values({
      tenantId: tenantA, learnerId, grantedBy: parentId, userId, relationship: "caregiver",
      invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(),
    }).returning();
    await db.insert(dbm.accessGrantPermissions).values({ grantId: g.id, permissionKey: key, grantedBy: parentId });
  }

  // 45 sessions one minute apart for the main learner, each with a recorded
  // completion 25 minutes after its start.
  const rows = Array.from({ length: 45 }, (_, i) => ({
    id: randomUUID(), tenantId: tenantA, learnerId, tutorSku: i % 2 ? "ADDON_TUTOR_ELA" : "ADDON_TUTOR_MATH",
    subject: i % 2 ? "English Language Arts" : "Mathematics", status: "COMPLETED" as const,
    startedAt: new Date(BASE - i * MINUTE), completedAt: new Date(BASE - i * MINUTE + 25 * MINUTE),
  }));
  await db.insert(dbm.lessonSessions).values(rows);
  // Sessions of other learners interleaved in time with the main learner's:
  // a cursor must never surface them.
  await db.insert(dbm.lessonSessions).values([
    ...Array.from({ length: 5 }, (_, i) => ({ tenantId: tenantA, learnerId: otherLearnerId, tutorSku: "ADDON_TUTOR_MATH", subject: "Mathematics", startedAt: new Date(BASE - i * 7 * MINUTE - 30_000) })),
    ...Array.from({ length: 5 }, (_, i) => ({ tenantId: tenantB, learnerId: foreignLearnerId, tutorSku: "ADDON_TUTOR_MATH", subject: "Mathematics", startedAt: new Date(BASE - i * 7 * MINUTE - 20_000) })),
  ]);

  // Tie learner: three rows at the IDENTICAL instant, plus three rows inside
  // one millisecond that differ only in PostgreSQL microseconds (a JS Date —
  // and so the client's cursor — cannot tell them apart), plus one older row.
  const tieIds = Array.from({ length: 7 }, () => randomUUID());
  const sameInstant = new Date(BASE);
  await db.insert(dbm.lessonSessions).values(tieIds.map((id, i) => ({
    id, tenantId: tenantA, learnerId: tieLearnerId, tutorSku: "ADDON_TUTOR_SCIENCE", subject: "Science",
    startedAt: i < 3 ? sameInstant : i < 6 ? new Date(BASE - MINUTE) : new Date(BASE - 2 * MINUTE),
  })));
  const micros = ["123001", "123555", "123999"];
  for (let i = 0; i < 3; i++) {
    const stamp = `2026-09-01T14:59:00.${micros[i]}`;
    await db.execute(sql`update ${dbm.lessonSessions} set started_at = ${stamp}::timestamp where id = ${tieIds[3 + i]}`);
  }
  const raw = await db.execute(sql`select to_char(started_at, 'US') as us from ${dbm.lessonSessions} where id = ${tieIds[4]}`);
  assert.equal((raw as any)[0].us, "123555", "the fixture really keeps PostgreSQL microseconds");

  const sign = (sub: string, role: string, tenantId: string) => sec.signJWT({ sub, role, tenantId, email: `${sub}@paging.test` }, "10m");
  ctx = {
    app, db, dbm, sql, tenantA, tenantB, learnerId, otherLearnerId, tieLearnerId, foreignLearnerId,
    tokens: {
      parent: await sign(parentId, "PARENT", tenantA),
      otherParent: await sign(otherParentId, "PARENT", tenantA),
      foreignParent: await sign(foreignParentId, "PARENT", tenantB),
      scheduleCaregiver: await sign(scheduleCaregiverId, "CAREGIVER", tenantA),
      meetingsCaregiver: await sign(meetingsCaregiverId, "CAREGIVER", tenantA),
    },
    expectedIds: rows.map((r) => r.id),
    // Expected total order: identical-instant rows by id desc, then the
    // in-millisecond rows by id desc (same truncated ms), then the oldest.
    tieIds: [
      ...tieIds.slice(0, 3).sort().reverse(),
      ...tieIds.slice(3, 6).sort().reverse(),
      tieIds[6],
    ],
  };
});

after(async () => {
  if (SKIP || !ctx) return;
  const { db, dbm, sql, tenantA, tenantB } = ctx;
  try {
    await db.execute(sql`delete from ${dbm.accessGrantPermissions} where grant_id in (select id from ${dbm.learnerAccessGrants} where tenant_id = ${tenantA})`);
    for (const tenantId of [tenantA, tenantB]) {
      await db.execute(sql`delete from ${dbm.learnerAccessGrants} where tenant_id = ${tenantId}`);
      await db.execute(sql`delete from ${dbm.lessonSessions} where tenant_id = ${tenantId}`);
      await db.execute(sql`delete from ${dbm.learners} where tenant_id = ${tenantId}`);
      await db.execute(sql`delete from ${dbm.users} where tenant_id = ${tenantId}`);
      await db.execute(sql`delete from ${dbm.tenants} where id = ${tenantId}`);
    }
  } finally {
    await ctx.app.close();
    await dbm.closeDb?.(db);
  }
});

/** Page through a learner's sessions with the documented cursor protocol. */
async function traverse(learnerId: string, pageSize: number) {
  const seen: string[] = [];
  let cursor: { before: string; beforeId: string } | null = null;
  for (let page = 0; page < 100; page++) {
    const { status, body } = await inject(sessionsUrl(learnerId, { limit: String(pageSize + 1), ...(cursor ?? {}) }), ctx.tokens.parent);
    assert.equal(status, 200, JSON.stringify(body));
    const shown = body.slice(0, pageSize);
    seen.push(...shown.map((r: any) => r.id));
    if (body.length <= pageSize) return { seen, pages: page + 1 };
    const last = shown[shown.length - 1];
    cursor = { before: last.startsAt, beforeId: last.id };
  }
  throw new Error("traversal did not terminate");
}

test("no paging parameters → exactly the 20 most recent sessions, same row shape", { skip: SKIP }, async () => {
  const { status, body } = await inject(sessionsUrl(ctx.learnerId), ctx.tokens.parent);
  assert.equal(status, 200);
  assert.ok(Array.isArray(body));
  assert.deepEqual(body.map((r: any) => r.id), ctx.expectedIds.slice(0, 20));
  assert.deepEqual(Object.keys(body[0]).sort(), ["endsAt", "focus", "id", "kind", "learnerId", "startsAt", "title", "tutorId"]);
  assert.equal(body[0].learnerId, ctx.learnerId);
  assert.equal(body[0].startsAt, new Date(BASE).toISOString());
  assert.equal(body[0].kind, "ai_lesson");
});

test("limit bounds: 1 and 51 are served; 0, 52, non-integers and repeated keys are a typed 400", { skip: SKIP }, async () => {
  const one = await inject(sessionsUrl(ctx.learnerId, { limit: "1" }), ctx.tokens.parent);
  assert.equal(one.status, 200);
  assert.deepEqual(one.body.map((r: any) => r.id), ctx.expectedIds.slice(0, 1));
  const max = await inject(sessionsUrl(ctx.learnerId, { limit: "51" }), ctx.tokens.parent);
  assert.equal(max.status, 200);
  assert.deepEqual(max.body.map((r: any) => r.id), ctx.expectedIds, "all 45 fit under the maximum");
  for (const bad of [["0"], ["52"], ["-1"], ["2.5"], ["abc"], [""], ["1e1"], ["20", "21"]]) {
    const res = await inject(sessionsUrl(ctx.learnerId, { limit: bad }), ctx.tokens.parent);
    assert.equal(res.status, 400, `limit=${bad.join(",")}`);
    assert.equal(res.body.code, "invalid_session_page_limit");
    assert.equal(res.body.error, "invalid_session_page_limit");
  }
});

test("45 sessions in pages of 20 come back each exactly once, newest first", { skip: SKIP }, async () => {
  const { seen, pages } = await traverse(ctx.learnerId, 20);
  assert.equal(pages, 3);
  assert.equal(new Set(seen).size, seen.length, "no session repeats");
  assert.deepEqual(seen, ctx.expectedIds);
});

test("rows sharing a startedAt (identical or within one millisecond) are neither skipped nor repeated", { skip: SKIP }, async () => {
  const one = await traverse(ctx.tieLearnerId, 1);
  assert.deepEqual(one.seen, ctx.tieIds);
  const two = await traverse(ctx.tieLearnerId, 2);
  assert.deepEqual(two.seen, ctx.tieIds);
  const unpaged = await inject(sessionsUrl(ctx.tieLearnerId), ctx.tokens.parent);
  assert.deepEqual(unpaged.body.map((r: any) => r.id), ctx.tieIds, "the default call uses the same total order");
});

test("a cursor half without its pair, or a malformed half, is a typed 400", { skip: SKIP }, async () => {
  const id = ctx.expectedIds[19];
  const at = new Date(BASE - 19 * MINUTE).toISOString();
  const cases: Record<string, string | string[]>[] = [
    { before: at },
    { beforeId: id },
    { before: at, beforeId: "not-a-uuid" },
    { before: "yesterday", beforeId: id },
    { before: "2026-09-01T14:41:00", beforeId: id }, // no offset: ambiguous
    { before: "2026-13-01T00:00:00Z", beforeId: id },
    { before: "", beforeId: id },
    { before: [at, at], beforeId: id },
  ];
  for (const qs of cases) {
    const res = await inject(sessionsUrl(ctx.learnerId, qs), ctx.tokens.parent);
    assert.equal(res.status, 400, JSON.stringify(qs));
    assert.equal(res.body.code, "invalid_session_page_cursor", JSON.stringify(qs));
    assert.equal(typeof res.body.message, "string");
  }
  // The well-formed pair is served (positive control), with an offset other than Z too.
  const ok = await inject(sessionsUrl(ctx.learnerId, { before: at, beforeId: id }), ctx.tokens.parent);
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.map((r: any) => r.id), ctx.expectedIds.slice(20, 40));
  const offset = new Date(BASE - 19 * MINUTE + 2 * 3_600_000).toISOString().replace("Z", "+02:00");
  const ok2 = await inject(sessionsUrl(ctx.learnerId, { before: offset, beforeId: id }), ctx.tokens.parent);
  assert.equal(ok2.status, 200);
  assert.deepEqual(ok2.body.map((r: any) => r.id), ctx.expectedIds.slice(20, 40));
});

test("other learner, other tenant and a caregiver without a schedule key are refused exactly as without paging", { skip: SKIP }, async () => {
  const cursor = { before: new Date(BASE - 19 * MINUTE).toISOString(), beforeId: ctx.expectedIds[19] };
  const refusals: [string, string][] = [
    ["otherParent", ctx.tokens.otherParent],
    ["foreignParent", ctx.tokens.foreignParent],
    ["meetingsCaregiver", ctx.tokens.meetingsCaregiver],
  ];
  for (const [label, token] of refusals) {
    const plain = await inject(sessionsUrl(ctx.learnerId), token);
    assert.equal(plain.status, 403, label);
    for (const qs of [{ limit: "51" }, cursor, { ...cursor, limit: "5" }, { limit: "bogus" }, { before: "bogus" }]) {
      const paged = await inject(sessionsUrl(ctx.learnerId, qs), token);
      assert.equal(paged.status, plain.status, `${label} ${JSON.stringify(qs)}`);
      assert.deepEqual(paged.body, plain.body, `${label}: the same denial body`);
    }
  }
  // Positive control: the schedule caregiver reads, with paging.
  const granted = await inject(sessionsUrl(ctx.learnerId, { ...cursor, limit: "3" }), ctx.tokens.scheduleCaregiver);
  assert.equal(granted.status, 200);
  assert.deepEqual(granted.body.map((r: any) => r.id), ctx.expectedIds.slice(20, 23));
  // The main learner's cursor applied to another learner the caller owns
  // returns only THAT learner's rows; the other learners' rows never leak
  // into the main learner's pages.
  const tie = await inject(sessionsUrl(ctx.tieLearnerId, { ...cursor, limit: "51" }), ctx.tokens.parent);
  assert.equal(tie.status, 200);
  assert.ok(tie.body.every((r: any) => r.learnerId === ctx.tieLearnerId));
  const all = await traverse(ctx.learnerId, 7);
  assert.deepEqual(all.seen, ctx.expectedIds, "no other learner's or tenant's session appears");
});

test("a cursor older than the oldest session returns an empty page", { skip: SKIP }, async () => {
  const oldest = ctx.expectedIds[44];
  const at = new Date(BASE - 44 * MINUTE).toISOString();
  const res = await inject(sessionsUrl(ctx.learnerId, { before: at, beforeId: oldest, limit: "21" }), ctx.tokens.parent);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, []);
  const far = await inject(sessionsUrl(ctx.learnerId, { before: "2000-01-01T00:00:00Z", beforeId: randomUUID() }), ctx.tokens.parent);
  assert.equal(far.status, 200);
  assert.deepEqual(far.body, []);
});

test("endsAt is the recorded completion, or null when the session never completed", { skip: SKIP }, async () => {
  const completed = await inject(sessionsUrl(ctx.learnerId, { limit: "2" }), ctx.tokens.parent);
  assert.equal(completed.status, 200);
  assert.equal(completed.body[0].endsAt, new Date(BASE + 25 * MINUTE).toISOString(), "the recorded completion, not start + 30 minutes");
  // The tie learner's sessions were seeded without completed_at (never finished).
  const open = await inject(sessionsUrl(ctx.tieLearnerId), ctx.tokens.parent);
  assert.equal(open.status, 200);
  assert.equal(open.body.length, 7);
  for (const row of open.body) {
    assert.equal(row.endsAt, null, `${row.id}: an unknown end is null, never a fabricated time`);
    assert.equal(typeof row.startsAt, "string");
  }
});

test("D2: the calendar route reports the same recorded end, or null, never start + 30 minutes", { skip: SKIP }, async () => {
  const calendarUrl = (learnerId: string) => `/api/family/learners/${learnerId}/calendar`;
  const done = await inject(calendarUrl(ctx.learnerId), ctx.tokens.parent);
  assert.equal(done.status, 200);
  const newest = done.body.find((e: any) => e.id === ctx.expectedIds[0]);
  assert.ok(newest, "the newest session is a calendar event");
  assert.equal(newest.endsAt, new Date(BASE + 25 * MINUTE).toISOString(), "the recorded completion");
  const open = await inject(calendarUrl(ctx.tieLearnerId), ctx.tokens.parent);
  assert.equal(open.status, 200);
  const sessionEvents = open.body.filter((e: any) => ctx.tieIds.includes(e.id));
  assert.equal(sessionEvents.length, 7);
  for (const e of sessionEvents) {
    assert.equal(e.endsAt, null, `${e.id}: a never-completed session's end is unknown`);
    assert.ok(Number.isFinite(Date.parse(e.startsAt)));
  }
});
