/**
 * D-11 (docs/qa/acceptance-ledger.md): CSV roster import promotes each staged
 * row through identity-svc's roster upsert, which makes the real learner, its
 * seat and its plan. The admin-svc store:
 *   - maps the school to an org roster link identity-svc can resolve;
 *   - sends one namespaced student sourcedId per row;
 *   - keeps a school_learners row only for learners identity-svc accepted,
 *     with the learner id it returned;
 *   - reports refused rows with identity-svc's code, never as promoted.
 * Real Postgres on DATABASE_URL; identity-svc is a recorded stub writer.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

test("D-11: promotion creates real learners through identity-svc and records refusals", { skip: SKIP }, async () => {
  const { createDb, closeDb, tenants, schools, schoolLearners, rosterEntityLinks } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { PostgresLearnerImportStore } = await import("../src/stores/learner-import-store");
  // The id namespace identity-svc's roster links see for admin-console CSV imports.
  const adminCsvOrgSourcedId = (schoolId: string) => `aivo-admin-csv:school:${schoolId}`;
  const adminCsvStudentSourcedId = (schoolId: string, externalId: string) => `aivo-admin-csv:${schoolId}:${externalId}`;
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const [tenant] = await db.insert(tenants).values({ name: `D11 CSV ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
    const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `D11 CSV School ${stamp}` } as any).returning();

    const calls: Array<{ tenantId: string; orgSourcedId: string; sourcedId: string; first: string }> = [];
    const store = new PostgresLearnerImportStore(db, {
      roster: {
        async upsertStudent({ tenantId, orgSourcedId, sourcedId, row }) {
          calls.push({ tenantId, orgSourcedId, sourcedId, first: row.first_name });
          if (row.external_id === "S-3") return { ok: false as const, code: "seat_pool_exhausted" };
          const learnerId = `00000000-0000-4000-8000-00000000000${row.external_id.slice(-1)}`;
          // D-13: identity-svc made S-2 without a contract seat (no pool).
          if (row.external_id === "S-2") {
            return { ok: true as const, learnerId, created: true, seat: { assigned: false as const, reason: "tenant_not_seat_licensed_or_no_pool" } };
          }
          return { ok: true as const, learnerId, created: true, seat: { assigned: true as const } };
        },
      },
    });
    const row = (n: number) => ({
      rowNumber: n,
      external_id: `S-${n}`,
      first_name: `Student${n}`,
      last_name: "Test",
      grade: 4,
      dob: "2016-01-01",
      email_parent: null,
      language_pref: null,
      iep_flag: false,
      "504_flag": false,
    });
    await store.upsertLearners(school.id, [row(1), row(2), row(3)]);
    const result = await store.promoteLearners(school.id, ["S-1", "S-2", "S-3", "S-missing"]);

    assert.equal(result.promoted, 2);
    assert.equal(result.failed, 2);
    const byId = Object.fromEntries(result.results.map((r) => [r.externalId, r]));
    assert.equal(byId["S-1"].status, "created");
    assert.equal(byId["S-1"].learnerId, "00000000-0000-4000-8000-000000000001");
    assert.equal(byId["S-3"].status, "failed");
    assert.equal(byId["S-3"].error, "seat_pool_exhausted");
    assert.equal(byId["S-missing"].error, "not_in_staging");
    // D-13: the seatless learner is promoted but reported, not counted as fully imported.
    assert.equal(result.seatless, 1);
    assert.deepEqual(byId["S-2"].seat, { assigned: false, reason: "tenant_not_seat_licensed_or_no_pool" });
    assert.deepEqual(byId["S-1"].seat, { assigned: true });

    // identity-svc was asked once per staged row, in the school's tenant.
    assert.deepEqual(
      calls.map((c) => c.sourcedId),
      ["S-1", "S-2", "S-3"].map((id) => adminCsvStudentSourcedId(school.id, id)),
    );
    assert.ok(calls.every((c) => c.tenantId === tenant.id && c.orgSourcedId === adminCsvOrgSourcedId(school.id)));

    // The school resolves through one org roster link.
    const links = await db
      .select()
      .from(rosterEntityLinks)
      .where(and(eq(rosterEntityLinks.tenantId, tenant.id), eq(rosterEntityLinks.entityKind, "orgs")));
    assert.equal(links.length, 1);
    assert.equal(links[0].schoolId, school.id);

    // Only accepted learners are in the school directory, with their learner id.
    const dir = await db.select().from(schoolLearners).where(eq(schoolLearners.schoolId, school.id));
    assert.deepEqual(dir.map((d: any) => d.importExternalId).sort(), ["S-1", "S-2"]);
    assert.ok(dir.every((d: any) => typeof (d.data as any).learnerId === "string"));

    // A second promotion reuses the org link.
    await store.promoteLearners(school.id, ["S-1"]);
    const linksAfter = await db
      .select()
      .from(rosterEntityLinks)
      .where(and(eq(rosterEntityLinks.tenantId, tenant.id), eq(rosterEntityLinks.entityKind, "orgs")));
    assert.equal(linksAfter.length, 1);
  } finally {
    await closeDb(db);
  }
});
