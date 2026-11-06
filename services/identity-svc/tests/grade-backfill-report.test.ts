/**
 * Grade-placement backfill report (scripts/grade-backfill-report.ts,
 * src/lib/grade-backfill.ts) against real Postgres:
 *   - per-tenant counts: no date of birth, grade_source NULL, web audit
 *     evidence (learner_created with details.gradeSource legacy_band /
 *     missing), non-midnight old timestamps;
 *   - a dry run writes nothing; --apply-markers marks legacy_band /
 *     legacy_default only where grade_source is NULL and the grade is still
 *     the one the event recorded, audits each, and is a no-op on rerun;
 *   - it runs on the OLD shape too (timestamp column, no grade_source).
 *
 * The web BFF's audit log lives in the web app's own database; here it is a
 * schema of the test database holding the same audit_events columns
 * (apps/web/src/server/db/schema/audit.ts), reached through a connection
 * whose search_path is that schema — exactly how the script reads
 * WEB_DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { SKIP, insertLearner, seedParent, stamp } from "./helpers/dob-grade.js";

const cleanups: Array<() => Promise<void>> = [];
after(async () => {
  for (const c of cleanups.reverse()) await c();
});

function withSearchPath(url: string, schema: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}search_path=${schema}`;
}

async function db() {
  const { createDb } = await import("@aivo/db");
  const d = createDb(process.env.DATABASE_URL!);
  cleanups.push(async () => d.$client?.end?.({ timeout: 5 }));
  return d;
}

const rows = (r: any) => (Array.isArray(r) ? r : r.rows);

/** A web-BFF-shaped audit log in its own schema, and a connection to it. */
async function webAudit(main: any) {
  const { sql } = await import("drizzle-orm");
  const { createDb } = await import("@aivo/db");
  const schema = `web_audit_${stamp().replace(/-/g, "_")}`;
  await main.execute(sql.raw(`CREATE SCHEMA ${schema}`));
  await main.execute(
    sql.raw(`CREATE TABLE ${schema}.audit_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL, seq integer NOT NULL,
      occurred_at timestamptz NOT NULL DEFAULT now(),
      actor_id text NOT NULL DEFAULT '', actor_role text NOT NULL DEFAULT '',
      action text NOT NULL, resource text NOT NULL,
      subject_id text NOT NULL DEFAULT '', outcome text NOT NULL DEFAULT 'OK',
      details jsonb NOT NULL DEFAULT '{}', ip text NOT NULL DEFAULT '',
      prev_hash text NOT NULL, hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now())`),
  );
  const web = createDb(withSearchPath(process.env.DATABASE_URL!, schema));
  cleanups.push(async () => {
    await web.$client?.end?.({ timeout: 5 });
    await main.execute(sql.raw(`DROP SCHEMA ${schema} CASCADE`));
  });
  let seq = 0;
  const event = async (tenantId: string, learnerId: string, details: Record<string, unknown>, action = "learner_created") => {
    seq += 1;
    await web.execute(sql`INSERT INTO audit_events (tenant_id, seq, action, resource, subject_id, details, prev_hash, hash)
      VALUES (${tenantId}, ${seq}, ${action}, ${"learner/" + learnerId}, ${learnerId}, ${JSON.stringify(details)}::jsonb, 'p', ${"h" + seq})`);
  };
  return { web, event };
}

test("counts per tenant, dry run writes nothing, --apply-markers marks only what the evidence supports, rerun is a no-op", { skip: SKIP }, async () => {
  const main = await db();
  const { sql } = await import("drizzle-orm");
  const { buildBackfillReport } = await import("../src/lib/grade-backfill.js");
  const { runBackfillCli } = await import("../scripts/grade-backfill-report.js");
  const { web, event } = await webAudit(main);
  const fam = await seedParent(main);
  const t = fam.tenant.id;
  const add = (v: Record<string, unknown>) => insertLearner(main, t, fam.parent.id, v).then((r) => r.learner);
  const band = await add({ gradeLevel: "Grade 1" });
  const missing = await add({ gradeLevel: "Grade 3" });
  const changed = await add({ gradeLevel: "Grade 5" });
  const known = await add({ gradeLevel: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2017-05-05" });
  const dated = await add({ gradeLevel: "Grade 2", dateOfBirth: "2018-09-09" });
  await event(t, band.id, { gradeLevel: "Grade 1", gradeSource: "legacy_band", store: "identity" });
  await event(t, missing.id, { gradeLevel: "Grade 3", gradeSource: "missing", store: "identity" });
  await event(t, changed.id, { gradeLevel: "Grade 3", gradeSource: "missing", store: "identity" });
  await event(t, known.id, { gradeLevel: "Grade 4", gradeSource: "legacy_band", store: "identity" });
  await event(t, dated.id, { gradeLevel: "Grade 2", gradeSource: "exact", store: "identity" });
  await event(t, "00000000-0000-4000-8000-00000000abcd", { gradeLevel: "Grade 3", gradeSource: "missing", store: "local" });

  const report = await buildBackfillReport(main, { webDb: web, tenantId: t });
  assert.equal(report.shape.dateOfBirthType, "date");
  assert.equal(report.webAudit, "read");
  assert.equal(report.tenants.length, 1);
  const c = report.tenants[0];
  assert.equal(c.learners, 5);
  assert.equal(c.noDateOfBirth, 3);
  assert.equal(c.gradeSourceNull, 4);
  assert.equal(c.auditLegacyBand, 2);
  assert.equal(c.auditMissing, 2);
  assert.equal(c.markableLegacyBand, 1, "band");
  assert.equal(c.markableLegacyDefault, 1, "missing (the changed one is not markable)");
  assert.equal(c.nonMidnightTimestamp, null, "not answerable on the date shape");
  assert.equal(report.evidenceWithoutLearner, 1);
  const state = Object.fromEntries(report.candidates.map((x) => [x.learnerId, x.state]));
  assert.equal(state[changed.id], "grade_changed");
  assert.equal(state[known.id], "already_set");

  const sources = async () =>
    Object.fromEntries(
      rows(await main.execute(sql`SELECT id::text, grade_source, grade_needs_confirmation FROM learners WHERE tenant_id = ${t}::uuid`)).map(
        (r: any) => [r.id, `${r.grade_source}|${r.grade_needs_confirmation}`],
      ),
    );
  const before = await sources();

  // The CLI: dry run by default.
  const out: string[] = [];
  const io = { out: (l: string) => out.push(l), err: (l: string) => out.push(l), env: {} as any, db: main, webDb: web };
  assert.equal(await runBackfillCli(["--tenant", t], io), 0);
  assert.ok(out.some((l) => l.startsWith(`${t} | 5 | 3 | 4 | 2 | 2 | 1 | 1 | n/a`)), out.join("\n"));
  assert.ok(out.some((l) => l.includes("dry run: nothing written")));
  assert.ok(!out.join("\n").includes("2017-05-05") && !out.join("\n").includes("2018-09-09"), "no date of birth printed");
  assert.deepEqual(await sources(), before, "the dry run wrote nothing");

  // --apply-markers.
  out.length = 0;
  assert.equal(await runBackfillCli(["--tenant", t, "--apply-markers"], io), 0);
  assert.ok(out.some((l) => l.includes("marked 2 learner(s)")), out.join("\n"));
  const afterApply = await sources();
  assert.equal(afterApply[band.id], "legacy_band|true");
  assert.equal(afterApply[missing.id], "legacy_default|true");
  assert.equal(afterApply[changed.id], before[changed.id], "grade changed since creation: left alone");
  assert.equal(afterApply[known.id], before[known.id], "a known source is never overwritten");
  const audits = rows(
    await main.execute(sql`SELECT resource_id, details FROM audit_events WHERE event_type = 'LEARNER_GRADE_SOURCE_BACKFILLED' AND tenant_id = ${t}::uuid`),
  );
  assert.deepEqual(audits.map((a: any) => a.resource_id).sort(), [band.id, missing.id].sort());

  // Rerun: nothing more to mark.
  out.length = 0;
  assert.equal(await runBackfillCli(["--tenant", t, "--apply-markers"], io), 0);
  assert.ok(out.some((l) => l.includes("marked 0 learner(s)")), out.join("\n"));
  assert.deepEqual(await sources(), afterApply);

  // The read side then asks the parent once.
  const { presentLearner } = await import("../src/lib/learner-grade.js");
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [marked] = await main.select().from(learners).where(eq(learners.id, missing.id));
  assert.equal(presentLearner(marked, { includeDateOfBirth: false }).needsGradeConfirmation, true);
});

test("runs on the pre-0382 shape: timestamp date_of_birth, no grade_source; lists non-midnight rows; refuses to mark", { skip: SKIP }, async () => {
  const main = await db();
  const { sql } = await import("drizzle-orm");
  const { createDb } = await import("@aivo/db");
  const { buildBackfillReport } = await import("../src/lib/grade-backfill.js");
  const { runBackfillCli } = await import("../scripts/grade-backfill-report.js");
  // The old learners shape (0000: date_of_birth timestamp), in its own schema.
  const schema = `old_shape_${stamp().replace(/-/g, "_")}`;
  await main.execute(sql.raw(`CREATE SCHEMA ${schema}`));
  await main.execute(
    sql.raw(`CREATE TABLE ${schema}.learners (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, grade_level varchar(20), date_of_birth timestamp)`),
  );
  const old = createDb(withSearchPath(process.env.DATABASE_URL!, schema));
  cleanups.push(async () => {
    await old.$client?.end?.({ timeout: 5 });
    await main.execute(sql.raw(`DROP SCHEMA ${schema} CASCADE`));
  });
  const t = "11111111-2222-4333-8444-555555555555";
  const ids = ["a", "b", "c"].map((x) => `0000000${x === "a" ? 1 : x === "b" ? 2 : 3}-0000-4000-8000-000000000000`);
  await old.execute(sql`INSERT INTO learners (id, tenant_id, grade_level, date_of_birth) VALUES
    (${ids[0]}::uuid, ${t}::uuid, 'Grade 2', '2018-06-15 00:00:00'),
    (${ids[1]}::uuid, ${t}::uuid, 'Grade 4', '2016-03-01 23:30:00'),
    (${ids[2]}::uuid, ${t}::uuid, 'g35', NULL)`);

  const report = await buildBackfillReport(old);
  assert.equal(report.shape.dateOfBirthType, "timestamp without time zone");
  assert.equal(report.shape.hasGradeSource, false);
  assert.equal(report.tenants[0].learners, 3);
  assert.equal(report.tenants[0].gradeSourceNull, 3, "every source is unknown before 0382");
  assert.equal(report.tenants[0].noDateOfBirth, 1);
  assert.equal(report.tenants[0].nonMidnightTimestamp, 1);
  assert.deepEqual(report.nonMidnightLearnerIds, [ids[1]]);

  const out: string[] = [];
  const io = { out: (l: string) => out.push(l), err: (l: string) => out.push(l), env: {} as any, db: old };
  assert.equal(await runBackfillCli(["--ids"], io), 0);
  assert.ok(out.some((l) => l.includes(`non-midnight learner ${ids[1]}`)), out.join("\n"));
  assert.ok(out.some((l) => l.includes("web audit log: NOT read")));
  assert.ok(!out.join("\n").includes("2016-03-01"), "no date of birth printed");
  assert.equal(await runBackfillCli(["--apply-markers"], io), 2, "markers need 0382 first");
});
