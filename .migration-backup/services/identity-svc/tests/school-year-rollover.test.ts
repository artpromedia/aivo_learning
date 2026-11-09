/**
 * New-school-year job (src/lib/school-year-rollover.ts,
 * scripts/school-year-rollover.ts). A fixed `today` keeps it deterministic:
 * 2027-08-15 with the school year starting 08-01 is school year 2027-28; the
 * seeded learners were placed for 2026-27.
 *
 *   - a dry run writes nothing (no rollover rows, grades, outbox rows);
 *   - --apply moves each learner up once and records it, enqueues the brain
 *     grade command and the parent's notice (no date of birth in it);
 *   - a rerun is a no-op;
 *   - the child's offset from the age-expected grade is kept;
 *   - grade 12 does not change and is flagged at_top;
 *   - AIVO_SCHOOL_YEAR_START moves the year boundary.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { nextSchoolYearGrade, toStoredGradeLevel, GRADE_RULE_VERSION } from "@aivo/grade-placement";
import { SKIP, closeApp, insertLearner, seedParent, type TestApp } from "./helpers/dob-grade.js";

const TODAY = "2027-08-15";
const START = "08-01";
const PLACED_FOR = "2026-27";
const DOB = "2018-03-10";

let ctx: { db: any } | null = null;
async function setup() {
  if (!ctx) {
    const { createDb } = await import("@aivo/db");
    ctx = { db: createDb(process.env.DATABASE_URL!) };
  }
  return ctx;
}
after(() => closeApp(ctx ? ({ app: { close: async () => {} }, db: ctx.db, logLines: [] } as TestApp) : null));

async function seed(db: any) {
  const fam = await seedParent(db);
  const add = (values: Record<string, unknown>) =>
    insertLearner(db, fam.tenant.id, fam.parent.id, { gradeSchoolYear: PLACED_FOR, ...values }).then((r) => r.learner);
  const plain = await add({ gradeLevel: "Grade 3", gradeSource: "parent_selected" });
  const ahead = await add({ gradeLevel: "Grade 4", gradeSource: "parent_override", dateOfBirth: DOB });
  const behind = await add({ gradeLevel: "Grade 2", gradeSource: "parent_override", dateOfBirth: DOB });
  const auto = await add({ gradeLevel: "Grade 3", gradeSource: "suggested_auto", gradeRuleVersion: "grade-placement/0+old", dateOfBirth: DOB });
  const top = await add({ gradeLevel: "Grade 12", gradeSource: "parent_selected" });
  const current = await add({ gradeLevel: "Grade 5", gradeSource: "parent_selected", gradeSchoolYear: "2027-28" });
  const banded = await add({ gradeLevel: "g35" });
  const noGrade = await add({ gradeLevel: null });
  const stale = await add({ gradeLevel: "Grade 1", gradeSchoolYear: "2024-25" });
  return { fam, plain, ahead, behind, auto, top, current, banded, noGrade, stale };
}

async function snapshot(db: any, tenantId: string) {
  const { sql } = await import("drizzle-orm");
  const q = async (s: any) => {
    const r = await db.execute(s);
    return Array.isArray(r) ? r : r.rows;
  };
  return {
    learners: await q(sql`SELECT id, grade_level, grade_school_year, grade_source, grade_rule_version FROM learners WHERE tenant_id = ${tenantId}::uuid ORDER BY id`),
    rollovers: await q(sql`SELECT learner_id, school_year, from_grade, to_grade, grade_offset, at_top, notified_at IS NOT NULL AS notified FROM grade_rollovers WHERE tenant_id = ${tenantId}::uuid ORDER BY learner_id`),
    outbox: await q(sql`SELECT learner_id, event_type, aggregate_type, payload FROM adaptive_event_outbox WHERE tenant_id = ${tenantId}::uuid ORDER BY learner_id, event_type`),
  };
}

const run = async (db: any, tenantId: string, apply: boolean, schoolYearStart = START) => {
  const { runSchoolYearRollover } = await import("../src/lib/school-year-rollover.js");
  return runSchoolYearRollover(db, { apply, schoolYearStart, today: TODAY, tenantId, webBaseUrl: "https://app.test" });
};

test("dry run plans every learner and writes nothing", { skip: SKIP }, async () => {
  const { db } = await setup();
  const s = await seed(db);
  const before = await snapshot(db, s.fam.tenant.id);
  const plan = await run(db, s.fam.tenant.id, false);
  assert.equal(plan.schoolYear, "2027-28");
  assert.equal(plan.written, 0);
  const status = Object.fromEntries(plan.items.map((i) => [i.learnerId, i.status]));
  assert.equal(status[s.plain.id], "move_up");
  assert.equal(status[s.ahead.id], "move_up");
  assert.equal(status[s.auto.id], "move_up");
  assert.equal(status[s.top.id], "at_top");
  assert.equal(status[s.current.id], "already_current");
  assert.equal(status[s.banded.id], "skipped_unparseable_grade");
  assert.equal(status[s.noGrade.id], "skipped_no_grade");
  assert.equal(status[s.stale.id], "needs_review");
  assert.deepEqual(await snapshot(db, s.fam.tenant.id), before, "nothing written");
  assert.equal(before.rollovers.length, 0);
});

test("--apply moves each learner up once, keeps the offset, flags grade 12, records and notifies; a rerun is a no-op", { skip: SKIP }, async () => {
  const { db } = await setup();
  const s = await seed(db);
  const result = await run(db, s.fam.tenant.id, true);
  assert.equal(result.written, 5, "plain, ahead, behind, auto move up; top is recorded at_top");
  const snap = await snapshot(db, s.fam.tenant.id);
  const learner = (id: string) => snap.learners.find((l: any) => l.id === id);
  const rollover = (id: string) => snap.rollovers.find((r: any) => r.learner_id === id);

  // No date of birth: one grade up.
  assert.equal(learner(s.plain.id).grade_level, "Grade 4");
  assert.equal(learner(s.plain.id).grade_school_year, "2027-28");
  assert.equal(learner(s.plain.id).grade_source, "parent_selected", "the source is kept");
  assert.equal(rollover(s.plain.id).grade_offset, null);

  // With a date of birth: the offset from the age-expected grade is kept.
  const loc = { country: "US" };
  const aheadNext = nextSchoolYearGrade({ current: "4", dateOfBirth: DOB, location: loc, newSchoolYearStartsOn: "2027-08-01", schoolYearStart: START });
  const behindNext = nextSchoolYearGrade({ current: "2", dateOfBirth: DOB, location: loc, newSchoolYearStartsOn: "2027-08-01", schoolYearStart: START });
  assert.equal(aheadNext.offset, 1, "fixture: one grade ahead of the age-expected grade");
  assert.equal(behindNext.offset, -1, "fixture: one grade behind");
  assert.equal(learner(s.ahead.id).grade_level, toStoredGradeLevel(aheadNext.grade));
  assert.equal(rollover(s.ahead.id).grade_offset, 1);
  assert.equal(learner(s.behind.id).grade_level, toStoredGradeLevel(behindNext.grade));
  assert.equal(rollover(s.behind.id).grade_offset, -1);
  assert.equal(learner(s.behind.id).grade_level, "Grade 3");
  assert.equal(learner(s.ahead.id).grade_level, "Grade 5");

  // suggested_auto keeps its source and takes the new rule version.
  assert.equal(learner(s.auto.id).grade_source, "suggested_auto");
  assert.equal(learner(s.auto.id).grade_rule_version, GRADE_RULE_VERSION);
  assert.equal(learner(s.ahead.id).grade_rule_version, null, "other sources keep theirs");

  // Grade 12: unchanged, flagged for the transition track.
  assert.equal(learner(s.top.id).grade_level, "Grade 12");
  assert.equal(learner(s.top.id).grade_school_year, PLACED_FOR, "the learner row is not touched");
  assert.equal(rollover(s.top.id).at_top, true);
  assert.equal(rollover(s.top.id).to_grade, "Grade 12");

  // Not moved: placed this year, unparseable, no grade, placed two years ago.
  for (const l of [s.current, s.banded, s.noGrade, s.stale]) assert.equal(rollover(l.id), undefined);
  assert.equal(learner(s.stale.id).grade_level, "Grade 1");

  // Every recorded learner: notified through comms (outbox), no date of birth.
  const notices = snap.outbox.filter((o: any) => o.event_type === "identity.learner.grade_rollover.guardian_notice");
  assert.equal(notices.length, 5);
  for (const n of notices) {
    assert.equal(n.payload.parentId, s.fam.parent.id);
    assert.ok(n.payload.link.startsWith("https://app.test/parent/learners/"), "the parent can act on it");
    assert.ok(n.payload.eventKey.endsWith(":2027-28"));
    assert.ok(!JSON.stringify(n.payload).includes(DOB), "no date of birth in the notice");
    assert.ok(!JSON.stringify(n.payload).includes("2018"), "nor its year");
    // Localizable params ride with the English fallbacks
    // (docs/onboarding/part-b-frontend-requests.md item 1).
    assert.equal(typeof n.payload.params.learnerName, "string");
    assert.match(n.payload.params.toGrade, /^(PreK|K|Grade \d{1,2})$/);
    assert.match(n.payload.params.fromGrade, /^(PreK|K|Grade \d{1,2})$/);
    assert.equal(n.payload.params.schoolYear, "2027-28");
  }
  const topNotice = notices.find((n: any) => n.learner_id === s.top.id).payload;
  assert.equal(topNotice.template, "grade_rollover_at_top");
  assert.equal(topNotice.params.toGrade, "Grade 12");
  // The brain hears about each grade change (and not about grade 12).
  const commands = snap.outbox.filter((o: any) => o.aggregate_type === "brain.enrolled_grade.set");
  assert.deepEqual(
    commands.map((c: any) => c.learner_id).sort(),
    [s.plain.id, s.ahead.id, s.behind.id, s.auto.id].sort(),
  );
  for (const r of snap.rollovers) assert.equal(r.notified, true);

  // Rerun: nothing changes.
  const again = await run(db, s.fam.tenant.id, true);
  assert.equal(again.written, 0);
  assert.equal(again.counts.already_rolled, 5);
  assert.deepEqual(await snapshot(db, s.fam.tenant.id), snap, "a second run changes nothing");
});

test("AIVO_SCHOOL_YEAR_START moves the boundary: with 09-01, 15 August is still 2026-27 and nothing moves", { skip: SKIP }, async () => {
  const { db } = await setup();
  const s = await seed(db);
  const plan = await run(db, s.fam.tenant.id, true, "09-01");
  assert.equal(plan.schoolYear, "2026-27");
  assert.equal(plan.written, 0);
  assert.equal(plan.counts.move_up, 0);
});

test("CLI: dry run by default, --today cannot be applied, a bad AIVO_SCHOOL_YEAR_START is refused; output has no date of birth", { skip: SKIP }, async () => {
  const { db } = await setup();
  const { runRolloverCli } = await import("../src/jobs/school-year-rollover.js");
  const s = await seed(db);
  const out: string[] = [];
  const err: string[] = [];
  const io = { out: (l: string) => out.push(l), err: (l: string) => err.push(l), env: { AIVO_SCHOOL_YEAR_START: START } as any, db };
  assert.equal(await runRolloverCli(["--today", TODAY, "--tenant", s.fam.tenant.id], io), 0);
  assert.match(out[0], /DRY RUN/);
  assert.ok(out.some((l) => l.includes(s.plain.id) && l.includes("Grade 3 -> Grade 4")));
  assert.ok(!out.join("\n").includes(DOB));
  assert.equal((await snapshot(db, s.fam.tenant.id)).rollovers.length, 0);
  assert.equal(await runRolloverCli(["--apply", "--today", TODAY], io), 2);
  assert.equal(await runRolloverCli([], { ...io, env: { AIVO_SCHOOL_YEAR_START: "13-40" } as any }), 2);
  assert.ok(err.some((l) => l.includes("AIVO_SCHOOL_YEAR_START")));
});

test("the outbox drain delivers the rollover notice to comms-svc in-app-notify", async () => {
  const { createIdentityOutboxDeliver, GRADE_ROLLOVER_GUARDIAN_EVENT } = await import("../src/lib/staff-invite-operations.js");
  const calls: Array<{ url: string; body: any }> = [];
  const deliver = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    internalKey: "k",
    fetchImpl: (async (url: string, init: any) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response("{}", { status: 200 });
    }) as any,
    log: { warn: () => {} },
  });
  const payload = { parentId: "p1", learnerId: "l1", category: "account", template: "grade_rollover", title: "t", eventKey: "grade_rollover:l1:2027-28" };
  const res = await deliver({ id: "o1", eventType: GRADE_ROLLOVER_GUARDIAN_EVENT, audience: "comms-svc", targetPath: "/api/comms/internal/in-app-notify", payload, idempotencyKey: "k1", attempts: 0 } as any);
  assert.deepEqual(res, { ok: true });
  assert.equal(calls[0].url, "http://comms.test/api/comms/internal/in-app-notify");
  assert.deepEqual(calls[0].body, payload);
});
