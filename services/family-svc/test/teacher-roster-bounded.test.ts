/**
 * GL-F09 part 2 (DB-backed): the teacher roster read is BOUNDED, paginated,
 * and keeps the learner's real provisioning source.
 *
 * Before: `roster()` ran four sequential statements per learner —
 * learners / brain_states / iep_goals (every row) / lesson_sessions (ordered,
 * limit 1) — over an unbounded id list, and six endpoints each called it. The
 * gradebook added a fifth per learner, so one request on a 300-learner roster
 * issued over 1500 statements. Nothing capped the response either.
 *
 * Every row also carried `provisioning: "district"` as a hardcoded constant,
 * so a parent-invited learner was presented to the teacher as
 * district-provisioned — even though the union that built the roster already
 * knew which link matched.
 *
 * D03 acceptance criteria exercised here:
 *   "Roster query count stays flat as learner count grows"
 *   "Mixed-enrollment fixture: parent-invited and district learners appear
 *    with true provisioning source"
 *   "A learner with sessions but no mastery observations shows 'insufficient
 *    evidence' — never a low_mastery flag"
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

/** A db proxy that counts every statement the loader issues. */
function countingDb(db: any): { db: any; count: () => number } {
  let n = 0;
  const wrap = (fn: any) =>
    function (this: any, ...args: any[]) {
      n += 1;
      return fn.apply(db, args);
    };
  const proxy = new Proxy(db, {
    get(target, prop) {
      const value = (target as any)[prop];
      // `select` starts one statement; the builder it returns is untouched, so
      // awaiting it still runs exactly one query.
      if (prop === "select" && typeof value === "function") return wrap(value);
      // The canonical teacher decision runs its two statements inside a
      // transaction (tenant context); count those too, so the bound below is
      // the REAL statement count, not the count outside transactions.
      if (prop === "transaction" && typeof value === "function") {
        return function (this: any, fn: (tx: any) => Promise<unknown>, ...rest: any[]) {
          return value.call(target, (tx: any) => {
            const txProxy = new Proxy(tx, {
              get(t, p) {
                const v = (t as any)[p];
                if (p === "select" && typeof v === "function") {
                  return function (this: any, ...args: any[]) {
                    n += 1;
                    return v.apply(t, args);
                  };
                }
                return typeof v === "function" ? v.bind(t) : v;
              },
            });
            return fn(txProxy);
          }, ...rest);
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { db: proxy, count: () => n };
}

interface Harness {
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  teacherId: string;
  parentId: string;
  classroomId: string;
}

async function seed(): Promise<Harness> {
  const { provisionTestDatabase, tenants, users, schools, classrooms } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { db, teardown } = await provisionTestDatabase();
  const tenantId = randomUUID();
  const teacherId = randomUUID();
  const parentId = randomUUID();
  const classroomId = randomUUID();

  await db.insert(tenants).values({ id: tenantId, name: "Roster Tenant", slug: `rt-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: teacherId, tenantId, email: `te-${teacherId.slice(0, 8)}@example.test`, name: "K. Whitfield", role: "TEACHER" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
  ]);
  // classrooms.school_id is NOT NULL, and the table itself carries no
  // tenant_id — the classroom path is scoped by teacher_id (the viewer).
  const schoolId = randomUUID();
  await db.insert(schools).values({ id: schoolId, tenantId, name: "Room 208 School" });
  await db.insert(classrooms).values({
    id: classroomId, schoolId, teacherId, name: "Grade 4 — Room 208", gradeLevel: "4",
  });
  return { db, teardown, tenantId, teacherId, parentId, classroomId };
}

/** Add a learner linked by classroom enrollment, by parent invite, or both. */
async function addLearner(
  h: Harness,
  name: string,
  via: "classroom" | "parent_invite" | "both",
): Promise<string> {
  const { learners, users, learnerTeachers, classroomEnrollments } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();
  await h.db.insert(users).values({
    id: learnerUserId, tenantId: h.tenantId, email: null, name, role: "LEARNER",
  });
  await h.db.insert(learners).values({
    id: learnerId, tenantId: h.tenantId, userId: learnerUserId, name, parentId: h.parentId,
  });
  if (via === "classroom" || via === "both") {
    await h.db.insert(classroomEnrollments).values({
      id: randomUUID(), classroomId: h.classroomId, learnerId,
    });
  }
  if (via === "parent_invite" || via === "both") {
    await h.db.insert(learnerTeachers).values({
      id: randomUUID(), tenantId: h.tenantId, learnerId, teacherUserId: h.teacherId,
      invitedBy: h.parentId, teacherEmail: `te-${h.teacherId.slice(0, 8)}@example.test`,
      status: "ACCEPTED",
    });
  }
  return learnerId;
}

async function load(h: Harness, db: any = h.db, now = new Date()) {
  const { loadRosterFacts } = await import("../src/lib/teacher-roster.js");
  return loadRosterFacts(db, h.teacherId, now);
}

// ── the bound ────────────────────────────────────────────────────────────

test(
  "REGRESSION: the roster statement count stays FLAT as the roster grows",
  { skip: SKIP },
  async () => {
    const h = await seed();
    for (let i = 0; i < 3; i += 1) await addLearner(h, `L${i} Small`, "classroom");
    const small = countingDb(h.db);
    const a = await load(h, small.db);
    assert.equal(a.learners.length, 3);
    const withThree = small.count();

    for (let i = 3; i < 18; i += 1) await addLearner(h, `L${String(i).padStart(2, "0")} Big`, "classroom");
    const big = countingDb(h.db);
    const b = await load(h, big.db);
    assert.equal(b.learners.length, 18);
    const withEighteen = big.count();

    // Pre-fix this was 2 + 4N: 14 statements for 3 learners, 74 for 18.
    assert.equal(withThree, withEighteen, "query count must not scale with learners");
    // C01 fix round 2: the invited track is the canonical teacher decision
    // (two statements: canonical teacher grants + legacy links) instead of one
    // legacy-link select — still flat in the roster size.
    assert.equal(withEighteen, 7, "three link reads + learners + brain states + two aggregates");
    await h.teardown();
  },
);

// ── provenance ───────────────────────────────────────────────────────────

test(
  "REGRESSION: each learner keeps their REAL provisioning source",
  { skip: SKIP },
  async () => {
    const h = await seed();
    const districtId = await addLearner(h, "Aisha District", "classroom");
    const inviteId = await addLearner(h, "Theo Invited", "parent_invite");
    const bothId = await addLearner(h, "Zoe Both", "both");

    const facts = await load(h);
    const byId = new Map(facts.learners.map((l: any) => [l.id, l.source]));
    // Pre-fix: all three read `provisioning: "district"`.
    assert.equal(byId.get(districtId), "classroom");
    assert.equal(byId.get(inviteId), "parent_invite");
    // A learner really can hold both links; the design's binary would have
    // had to discard one.
    assert.equal(byId.get(bothId), "both");
    await h.teardown();
  },
);

// ── mastery evidence, end to end ─────────────────────────────────────────

test(
  "REGRESSION: a learner with sessions but no mastery observations is insufficient_evidence, not low mastery",
  { skip: SKIP },
  async () => {
    const h = await seed();
    const { lessonSessions } = await import("@aivo/db");
    const { randomUUID } = await import("node:crypto");
    const learnerId = await addLearner(h, "Theo NoEvidence", "parent_invite");
    // The learner IS working — one real session — but nothing has measured them.
    await h.db.insert(lessonSessions).values({
      id: randomUUID(), tenantId: h.tenantId, learnerId,
      tutorSku: "nova-math", subject: "math",
      status: "COMPLETED", startedAt: new Date(Date.now() - 3_600_000),
    });

    const facts = await load(h);
    const row = facts.learners.find((l: any) => l.id === learnerId)!;
    assert.equal(row.mastery.status, "insufficient_evidence");
    assert.equal(row.mastery.value, null, "never 0");
    assert.equal(row.mastery.observationCount, 0);
    assert.ok(row.lastActiveAt, "the session is real and recorded");

    const { masteryAttention } = await import("../src/lib/mastery.js");
    // Pre-fix: averaged to 0 → `0 < 40` → "Mastery below 40%, needs support".
    assert.equal(masteryAttention(row.mastery), "needs_first_evidence");
    await h.teardown();
  },
);

test(
  "a measured learner carries their real percentage, observation count and age",
  { skip: SKIP },
  async () => {
    const h = await seed();
    const { brainStates } = await import("@aivo/db");
    const { randomUUID } = await import("node:crypto");
    const learnerId = await addLearner(h, "Aisha Measured", "classroom");
    await h.db.insert(brainStates).values({
      id: randomUUID(), tenantId: h.tenantId, learnerId,
      masteryLevels: { math: { fractions: 0.8, decimals: 0.9 }, ela: { reading: 0.76 } },
    });

    const facts = await load(h);
    const row = facts.learners.find((l: any) => l.id === learnerId)!;
    assert.equal(row.mastery.status, "measured");
    assert.equal(row.mastery.value, 82); // (80 + 90 + 76) / 3
    assert.equal(row.mastery.observationCount, 3);
    assert.ok(row.mastery.lastObservedAt, "dated from the row's own updated_at");
    await h.teardown();
  },
);

test(
  "the NEWEST brain state is the present one when a learner has several",
  { skip: SKIP },
  async () => {
    const h = await seed();
    const { brainStates } = await import("@aivo/db");
    const { randomUUID } = await import("node:crypto");
    const learnerId = await addLearner(h, "Sofia Multi", "classroom");
    // The old loop took an arbitrary row via `.limit(1)` with no ordering.
    await h.db.insert(brainStates).values([
      {
        id: randomUUID(), tenantId: h.tenantId, learnerId,
        masteryLevels: { math: 20 }, updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      {
        id: randomUUID(), tenantId: h.tenantId, learnerId,
        masteryLevels: { math: 75 }, updatedAt: new Date("2026-09-10T00:00:00.000Z"),
      },
    ]);

    const facts = await load(h, h.db, new Date("2026-09-15T12:00:00.000Z"));
    const row = facts.learners.find((l: any) => l.id === learnerId)!;
    assert.equal(row.mastery.value, 75);
    await h.teardown();
  },
);

// ── aggregates replace the per-learner reads ─────────────────────────────

test("goal counts and last-activity come from aggregates", { skip: SKIP }, async () => {
  const h = await seed();
  const { iepGoals, lessonSessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const learnerId = await addLearner(h, "Maya Goals", "classroom");
  const bare = await addLearner(h, "Noah Bare", "classroom");
  await h.db.insert(iepGoals).values([
    { id: randomUUID(), tenantId: h.tenantId, learnerId, domain: "math", goalText: "G1" },
    { id: randomUUID(), tenantId: h.tenantId, learnerId, domain: "ela", goalText: "G2" },
    { id: randomUUID(), tenantId: h.tenantId, learnerId, domain: "ela", goalText: "G3" },
  ]);
  const newest = new Date("2026-09-14T15:00:00.000Z");
  await h.db.insert(lessonSessions).values([
    { id: randomUUID(), tenantId: h.tenantId, learnerId, tutorSku: "nova-math", subject: "math", status: "COMPLETED", startedAt: new Date("2026-09-01T09:00:00.000Z") },
    { id: randomUUID(), tenantId: h.tenantId, learnerId, tutorSku: "nova-math", subject: "math", status: "COMPLETED", startedAt: newest },
    { id: randomUUID(), tenantId: h.tenantId, learnerId, tutorSku: "nova-math", subject: "math", status: "COMPLETED", startedAt: new Date("2026-09-08T09:00:00.000Z") },
  ]);

  const facts = await load(h);
  const rows = new Map(facts.learners.map((l: any) => [l.id, l]));
  assert.equal(rows.get(learnerId)!.goalsCount, 3);
  assert.equal(rows.get(learnerId)!.lastActiveAt, newest.toISOString(), "MAX, not an arbitrary row");
  // A learner with no goals and no sessions is 0 and null — both real facts.
  assert.equal(rows.get(bare)!.goalsCount, 0);
  assert.equal(rows.get(bare)!.lastActiveAt, null);
  await h.teardown();
});

// ── pagination ───────────────────────────────────────────────────────────

test("the roster pages on a stable keyset with no gaps or repeats", { skip: SKIP }, async () => {
  const h = await seed();
  const names = ["Ana", "Ben", "Cleo", "Dev", "Eli", "Fay", "Gus"];
  for (const n of names) await addLearner(h, `${n} Paged`, "classroom");

  const { pageRoster } = await import("../src/lib/teacher-roster.js");
  const facts = await load(h);
  assert.equal(facts.learners.length, names.length);

  const seen: string[] = [];
  let cursor: string | null = null;
  let guard = 0;
  do {
    const page: any = pageRoster(facts.learners, cursor, 3, facts.truncated);
    assert.equal(page.total, names.length, "total is the whole roster, not the page");
    for (const r of page.rows) seen.push(r.name);
    cursor = page.cursor;
    guard += 1;
  } while (cursor && guard < 10);

  assert.equal(seen.length, names.length, "no learner skipped or repeated");
  assert.deepEqual(seen, [...seen].sort(), "pages follow the SQL (name, id) order");
  assert.equal(new Set(seen).size, names.length);
  await h.teardown();
});

test("a malformed cursor reads from the start rather than throwing", { skip: SKIP }, async () => {
  const h = await seed();
  await addLearner(h, "Solo Learner", "classroom");
  const { pageRoster } = await import("../src/lib/teacher-roster.js");
  const facts = await load(h);
  const page: any = pageRoster(facts.learners, "not-a-cursor", 10, false);
  assert.equal(page.rows.length, 1);
  await h.teardown();
});

test("a teacher with no links reads as an empty roster, not an error", { skip: SKIP }, async () => {
  const h = await seed();
  const facts = await load(h);
  assert.deepEqual(facts.learners, []);
  assert.equal(facts.linkedTotal, 0);
  assert.equal(facts.truncated, false);
  await h.teardown();
});

test("a duplicate link on one learner is not two roster rows", { skip: SKIP }, async () => {
  const h = await seed();
  // "both" is one learner holding a classroom enrollment AND an accepted
  // invite; the union must dedupe them.
  const id = await addLearner(h, "Zoe Both", "both");
  const facts = await load(h);
  assert.equal(facts.learners.filter((l: any) => l.id === id).length, 1);
  assert.equal(facts.linkedTotal, 1);
  await h.teardown();
});
