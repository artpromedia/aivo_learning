/**
 * Migrations 0296 / 0297 / 0298 (four-area Discovery, implementation contract
 * §8) against REAL Postgres.
 *
 * Pinned guarantees:
 *   0296  the revision's measurement-provenance columns exist and are NULL on
 *         a legacy-shaped row; one revision per baseline session
 *         (uq_lap_baseline_session) while legacy NULLs stay unconstrained; a
 *         persisted discovery_coverage is an object whose areas are EXACTLY
 *         math, ela, speech, sel in that order (a science area, a keyless
 *         entry, another order and '{}' are refused — NULL is the legacy
 *         value); the governing partial index exists; the 0176 version index
 *         is declared in Drizzle.
 *   0297  one in-progress bundle per learner, enforced by the database;
 *         breaks_taken defaults to 0 and never goes negative; the forward
 *         dedupe keeps each learner's MOST RECENTLY ACTIVE in-progress session
 *         (newest updated_at — the run being answered — then started_at),
 *         marks the others abandoned and records every
 *         one of them — kept session, pre-update status and updated_at — in
 *         adaptive_baseline_session_dedupes; bank items refuse a measure that
 *         labels another subject and an empty response-mode list, and a
 *         Speech-named subject requires the communication measure (an
 *         explicit academic_irt and a NULL are both refused) — validated on a
 *         clean table, left NOT VALID (new rows still enforced, the stored
 *         rows untouched) when a legacy Speech-named row exists.
 *   0298  measurement_scale_artifacts is immutable in place (only a one-time
 *         withdrawal may change a row; DELETE and TRUNCATE are refused); every
 *         projection must equal the stored document — identity and scale
 *         fields, and the instants (validity window, approval time) as the
 *         document's own ISO strings; a production artifact needs an
 *         approval; learner_profiles.subject_estimates is an object or NULL.
 *
 * Every case runs inside a transaction that is rolled back, so the suite
 * leaves no rows behind (and the immutable artifact table stays clean).
 *
 * Needs a MIGRATED database, resolved like the package's other real-Postgres
 * suites: AIVO_TEST_DATABASE_URL first, then DATABASE_URL. Skips with neither
 * on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1 a missing database
 * FAILS instead of skipping.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { splitSqlStatements } from "../sql-statements.js";
import { learnerAdaptiveProfiles } from "../schema/adaptive.js";
import { adaptiveBaselineSessions } from "../schema/assessments.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the four-area Discovery migration suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO_ROOT = path.resolve(DB_ROOT, "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");

/** A rolled-back transaction: the body's writes never persist. */
const ROLLBACK = new Error("rollback (test)");
async function rolledBack(sql: Sql, fn: (tx: TransactionSql) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}

/** Runs `fn` in a savepoint and returns the Postgres error it raised (fails if none). */
async function pgError(tx: TransactionSql, fn: (sp: TransactionSql) => Promise<unknown>): Promise<{ code: string; message: string; constraint_name?: string }> {
  try {
    await tx.savepoint(async (sp) => {
      await fn(sp);
    });
  } catch (err) {
    return err as { code: string; message: string; constraint_name?: string };
  }
  throw new Error("expected the statement to be refused by the database");
}

async function seedLearner(tx: TransactionSql): Promise<{ tenantId: string; learnerId: string }> {
  const [tenant] = await tx`INSERT INTO tenants (name) VALUES (${`mig-0297-${randomUUID()}`}) RETURNING id`;
  const [parent] = await tx`INSERT INTO users (tenant_id, name, role) VALUES (${tenant.id}, 'Parent', 'PARENT') RETURNING id`;
  const [kid] = await tx`INSERT INTO users (tenant_id, name, role) VALUES (${tenant.id}, 'Kid', 'LEARNER') RETURNING id`;
  const [learner] = await tx`
    INSERT INTO learners (tenant_id, user_id, parent_id, name) VALUES (${tenant.id}, ${kid.id}, ${parent.id}, 'Kid')
    RETURNING id`;
  return { tenantId: tenant.id, learnerId: learner.id };
}

/** A session row; `updatedAt` (its last answer) defaults to `startedAt` (never answered). */
async function insertSession(
  tx: TransactionSql,
  who: { tenantId: string; learnerId: string },
  status: string,
  startedAt: string,
  updatedAt: string = startedAt,
): Promise<string> {
  const [row] = await tx`
    INSERT INTO adaptive_baseline_sessions (tenant_id, learner_id, status, state, started_at, updated_at)
    VALUES (${who.tenantId}, ${who.learnerId}, ${status}, '{}'::jsonb, ${startedAt}, ${updatedAt})
    RETURNING id`;
  return row.id;
}

/** A coverage document: the first `areaCount` of math, ela, speech, sel, science — or explicit area keys (null = a keyless entry). */
function coverage(areaCount: number | Array<string | null>): Record<string, unknown> {
  const keys = Array.isArray(areaCount) ? areaCount : ["math", "ela", "speech", "sel", "science"].slice(0, areaCount);
  return {
    bundleId: randomUUID(),
    coverageBlueprintVersion: "discovery-coverage/1",
    coverageBlueprintHash: `sha256:${"a".repeat(64)}`,
    status: "in_progress",
    resumable: true,
    breaksTaken: 0,
    basis: "persisted",
    areas: keys.map((key) => ({
      ...(key === null ? {} : { key }),
      state: "not_started",
      reason: "section_pending",
      itemsIndependent: 0,
      itemsNeeded: 4,
    })),
    evaluatedAt: "2026-09-25T00:00:00.000Z",
  };
}

async function insertRevision(tx: TransactionSql, fields: Record<string, unknown>): Promise<void> {
  const row = {
    tenant_id: randomUUID(),
    learner_id: randomUUID(),
    profile_version: 1,
    enrolled_grade: "5",
    target_curriculum_grade: "5",
    ...fields,
  };
  await tx`INSERT INTO learner_adaptive_profiles ${tx(row)}`;
}

/** A scale-artifact row whose projections equal its document (the test-only scoring fixture, re-keyed). */
function artifactRow(overrides: { scope?: string; approval?: Record<string, unknown> | null } = {}) {
  const fixture = JSON.parse(
    readFileSync(path.join(REPO_ROOT, "packages/scoring/src/__tests__/fixtures/math-grade-equivalent.test-only.json"), "utf8"),
  );
  const suffix = randomUUID().slice(0, 8);
  const { digest: _digest, withdrawnAt: _wa, withdrawnReason: _wr, ...document } = {
    ...fixture,
    artifactId: `msa_mig_test_${suffix}`,
    key: `mig-test-${suffix}`,
    ...(overrides.scope ? { scope: overrides.scope } : {}),
    ...(overrides.approval !== undefined ? { approval: overrides.approval } : {}),
  };
  const approval = document.approval as { approvedBy: string; approvedAt: string; approvalRefs: string[] } | null;
  return {
    artifact_id: document.artifactId,
    artifact_key: document.key,
    version: document.version,
    // Any well-formed digest: the database pins the shape, the importer recomputes the value.
    digest: `sha256:${suffix.padEnd(64, "0")}`,
    scope: document.scope,
    subject_key: document.subjectKey,
    unit: document.unit,
    method: document.method,
    applicability: document.applicability,
    conversion: document.conversion,
    resolution: document.resolution,
    validity_from: document.validFrom,
    validity_to: document.validTo,
    approved_by: approval?.approvedBy ?? null,
    approved_at: approval?.approvedAt ?? null,
    approval_refs: approval?.approvalRefs ?? null,
    document,
  };
}

describe("four-area Discovery migrations — files and schema declarations", () => {
  const journal = JSON.parse(read("drizzle/meta/_journal.json")) as { entries: Array<{ tag: string; when: number }> };
  const tags = [
    "0296_p03_profile_measurement_provenance",
    "0297_p01_discovery_bundle_sessions",
    "0298_p02_measurement_scale_artifacts",
  ];

  it("journals 0296-0298 in order with strictly increasing `when` after 0295", () => {
    const at = (tag: string) => journal.entries.findIndex((e) => e.tag === tag);
    const base = at("0295_campaign_job_kind_progress");
    expect(base).toBeGreaterThanOrEqual(0);
    tags.forEach((tag, i) => {
      expect(at(tag), tag).toBe(base + 1 + i);
      expect(journal.entries[base + 1 + i].when).toBeGreaterThan(journal.entries[base + i].when);
    });
  });

  it("every migration has a down file and a destructive-exports entry naming what its down destroys", () => {
    const exports = JSON.parse(read("drizzle/down/destructive-exports.json")) as Record<string, Array<{ table: string }>>;
    for (const tag of tags) {
      expect(read(`drizzle/down/${tag}.down.sql`)).toContain(`DOWN migration for journaled migration ${tag}`);
      expect(exports[tag]?.length, tag).toBeGreaterThan(0);
    }
    expect(exports["0296_p03_profile_measurement_provenance"].map((e) => e.table)).toEqual(["learner_adaptive_profiles"]);
    expect(exports["0297_p01_discovery_bundle_sessions"].map((e) => e.table)).toEqual([
      "adaptive_baseline_session_dedupes",
      "adaptive_baseline_sessions",
      "assessment_bank_items",
    ]);
    expect(exports["0298_p02_measurement_scale_artifacts"].map((e) => e.table)).toEqual([
      "measurement_scale_artifacts",
      "learner_profiles",
    ]);
  });

  it("0296's down keeps 0176's version index; 0297's down keeps sessions abandoned and refuses while non-academic bank rows exist", () => {
    const down0296 = read("drizzle/down/0296_p03_profile_measurement_provenance.down.sql");
    expect(down0296).not.toMatch(/DROP INDEX[^;]*"uq_learner_adaptive_profiles_version"/);
    const down0297 = read("drizzle/down/0297_p01_discovery_bundle_sessions.down.sql");
    expect(down0297).toMatch(/^-- IRREVERSIBLE: .*Restore path: .*adaptive_baseline_session_dedupes/m);
    expect(down0297).not.toMatch(/SET\s+"?status"?\s*=\s*'in_progress'/i);
    expect(down0297).toMatch(/0297 rollback refused/);
  });

  it("Drizzle declares the 0176 version index, the baseline-session and governing indexes, and the one-in-progress index", () => {
    const lap = getTableConfig(learnerAdaptiveProfiles).indexes.map((ix) => ix.config);
    expect(lap.find((c) => c.name === "uq_learner_adaptive_profiles_version")?.unique).toBe(true);
    expect(lap.find((c) => c.name === "uq_lap_baseline_session")?.unique).toBe(true);
    expect(lap.find((c) => c.name === "uq_lap_baseline_session")?.where).toBeDefined();
    expect(lap.find((c) => c.name === "learner_adaptive_profiles_governing_idx")?.where).toBeDefined();
    const sessions = getTableConfig(adaptiveBaselineSessions).indexes.map((ix) => ix.config);
    const oneInProgress = sessions.find((c) => c.name === "adaptive_baseline_sessions_one_in_progress_uq");
    expect(oneInProgress?.unique).toBe(true);
    expect(oneInProgress?.where).toBeDefined();
  });
});

describe.runIf(!!url)("four-area Discovery migrations (live Postgres)", () => {
  let sql: Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
  });

  afterAll(async () => {
    await sql?.end({ timeout: 2 });
  });

  /* --------------------------------- 0296 --------------------------------- */

  it("0296: a legacy-shaped revision leaves every provenance column NULL", async () => {
    await rolledBack(sql, async (tx) => {
      const learnerId = randomUUID();
      await insertRevision(tx, { learner_id: learnerId });
      const [row] = await tx`
        SELECT assessed_at, assessment_started_at, source_baseline_session_id, measured_from_revision_id,
               discovery_coverage, estimator_version, measurement_lineage
          FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`;
      expect(Object.values(row).every((v) => v === null)).toBe(true);
    });
  });

  it("0296: one revision per baseline session; NULL (legacy) rows stay unconstrained", async () => {
    await rolledBack(sql, async (tx) => {
      const sessionId = randomUUID();
      await insertRevision(tx, { source_baseline_session_id: sessionId });
      const dup = await pgError(tx, (sp) => insertRevision(sp as TransactionSql, { source_baseline_session_id: sessionId }));
      expect(dup.code).toBe("23505");
      expect(dup.constraint_name).toBe("uq_lap_baseline_session");
      await insertRevision(tx, {});
      await insertRevision(tx, {});
    });
  });

  /** Coverages whose `areas` are not exactly math, ela, speech, sel in that order. */
  const WRONG_AREAS = [
    {},
    coverage(3),
    coverage(5),
    coverage(["math", "ela", "speech", "science"]),
    coverage(["math", "ela", "sel", "speech"]),
    coverage(["math", "ela", "speech", null]),
    { ...coverage(4), areas: ["math", "ela", "speech", "sel"] },
  ];

  it("0296: a persisted coverage holds exactly the four Discovery areas in order; '{}' is refused (NULL is the legacy value)", async () => {
    await rolledBack(sql, async (tx) => {
      await insertRevision(tx, { discovery_coverage: tx.json(coverage(4) as any) });
      for (const bad of WRONG_AREAS) {
        const err = await pgError(tx, (sp) => insertRevision(sp as TransactionSql, { discovery_coverage: sp.json(bad as any) }));
        expect(err.code).toBe("23514");
        expect(err.constraint_name).toBe("learner_adaptive_profiles_discovery_coverage_ck");
      }
      const lineage = await pgError(tx, (sp) =>
        insertRevision(sp as TransactionSql, { measurement_lineage: sp.json(["not", "an", "object"] as any) }),
      );
      expect(lineage.constraint_name).toBe("learner_adaptive_profiles_measurement_lineage_ck");
    });
  });

  it("0296: the governing partial index and the 0176 version index exist", async () => {
    const rows = await sql<{ indexname: string; indexdef: string }[]>`
      SELECT indexname, indexdef FROM pg_indexes
       WHERE tablename = 'learner_adaptive_profiles'
         AND indexname IN ('learner_adaptive_profiles_governing_idx', 'uq_learner_adaptive_profiles_version')`;
    const def = Object.fromEntries(rows.map((r) => [r.indexname, r.indexdef]));
    expect(def.learner_adaptive_profiles_governing_idx).toMatch(/\(learner_id, profile_version DESC\) WHERE \(review_status = 'approved'::text\)/);
    expect(def.uq_learner_adaptive_profiles_version).toMatch(/UNIQUE INDEX .* \(learner_id, profile_version\)/);
  });

  /* --------------------------------- 0297 --------------------------------- */

  it("0297: one in-progress bundle per learner; finished bundles are unconstrained; breaks_taken defaults to 0 and is never negative", async () => {
    await rolledBack(sql, async (tx) => {
      const who = await seedLearner(tx);
      const first = await insertSession(tx, who, "in_progress", "2026-09-01T10:00:00Z");
      const dup = await pgError(tx, (sp) => insertSession(sp as TransactionSql, who, "in_progress", "2026-09-02T10:00:00Z"));
      expect(dup.code).toBe("23505");
      expect(dup.constraint_name).toBe("adaptive_baseline_sessions_one_in_progress_uq");
      await insertSession(tx, who, "completed", "2026-08-01T10:00:00Z");
      await insertSession(tx, who, "abandoned", "2026-08-02T10:00:00Z");
      const [row] = await tx`SELECT breaks_taken, coverage, coverage_blueprint_version, paused_at FROM adaptive_baseline_sessions WHERE id = ${first}`;
      expect(row).toEqual({ breaks_taken: 0, coverage: null, coverage_blueprint_version: null, paused_at: null });
      const negative = await pgError(tx, (sp) => sp`UPDATE adaptive_baseline_sessions SET breaks_taken = -1 WHERE id = ${first}`);
      expect(negative.constraint_name).toBe("adaptive_baseline_sessions_breaks_taken_ck");
      for (const bad of WRONG_AREAS) {
        const badCoverage = await pgError(tx, (sp) => sp`UPDATE adaptive_baseline_sessions SET coverage = ${sp.json(bad as any)} WHERE id = ${first}`);
        expect(badCoverage.constraint_name, JSON.stringify(bad)).toBe("adaptive_baseline_sessions_coverage_ck");
      }
      await tx`UPDATE adaptive_baseline_sessions SET coverage = ${tx.json(coverage(4) as any)} WHERE id = ${first}`;
    });
  });

  it("0297: the forward dedupe keeps each learner's most recently active in-progress session and records every abandoned one", async () => {
    const forward = splitSqlStatements(read("drizzle/0297_p01_discovery_bundle_sessions.sql"));
    await rolledBack(sql, async (tx) => {
      // The pre-0297 state: no uniqueness (dropped inside this transaction only).
      await tx`DROP INDEX adaptive_baseline_sessions_one_in_progress_uq`;
      const a = await seedLearner(tx);
      const b = await seedLearner(tx);
      const c = await seedLearner(tx);
      const aOldest = await insertSession(tx, a, "in_progress", "2026-09-01T10:00:00Z");
      const aMiddle = await insertSession(tx, a, "in_progress", "2026-09-02T10:00:00Z");
      const aNewest = await insertSession(tx, a, "in_progress", "2026-09-03T10:00:00Z");
      const aCompleted = await insertSession(tx, a, "completed", "2026-09-04T10:00:00Z");
      const bOnly = await insertSession(tx, b, "in_progress", "2026-09-01T10:00:00Z");
      // A double-fired start: the client kept answering the FIRST row (every
      // answer bumps updated_at) while the second one stayed untouched.
      const cAnswered = await insertSession(tx, c, "in_progress", "2026-09-01T10:00:00Z", "2026-09-01T10:20:00Z");
      const cUntouched = await insertSession(tx, c, "in_progress", "2026-09-01T10:00:01Z");

      for (const statement of forward) await tx.unsafe(statement);

      const statuses = Object.fromEntries(
        (
          await tx`SELECT id, status, updated_at FROM adaptive_baseline_sessions WHERE learner_id IN (${a.learnerId}, ${b.learnerId})`
        ).map((r) => [r.id, r]),
      );
      expect(statuses[aNewest].status).toBe("in_progress");
      expect(statuses[aOldest].status).toBe("abandoned");
      expect(statuses[aMiddle].status).toBe("abandoned");
      expect(statuses[aCompleted].status).toBe("completed");
      expect(statuses[bOnly].status).toBe("in_progress");

      const ledger = await tx`
        SELECT session_id, tenant_id, learner_id, kept_session_id, previous_status, previous_updated_at
          FROM adaptive_baseline_session_dedupes WHERE learner_id IN (${a.learnerId}, ${b.learnerId})
         ORDER BY previous_updated_at`;
      expect(ledger.map((r) => r.session_id)).toEqual([aOldest, aMiddle]);
      for (const entry of ledger) {
        expect(entry.kept_session_id).toBe(aNewest);
        expect(entry.tenant_id).toBe(a.tenantId);
        expect(entry.previous_status).toBe("in_progress");
      }
      expect(ledger[0].previous_updated_at.toISOString()).toBe("2026-09-01T10:00:00.000Z");

      // The run being answered stays resumable, though another row started later.
      const [answered, untouched] = await tx`
        SELECT id, status FROM adaptive_baseline_sessions WHERE id IN (${cAnswered}, ${cUntouched})
         ORDER BY started_at`;
      expect([answered, untouched]).toEqual([
        { id: cAnswered, status: "in_progress" },
        { id: cUntouched, status: "abandoned" },
      ]);
      const cLedger = await tx`
        SELECT session_id, kept_session_id, previous_updated_at
          FROM adaptive_baseline_session_dedupes WHERE learner_id = ${c.learnerId}`;
      expect(cLedger.map((r) => [r.session_id, r.kept_session_id, r.previous_updated_at.toISOString()])).toEqual([
        [cUntouched, cAnswered, "2026-09-01T10:00:01.000Z"],
      ]);

      // The index is back, so the dedupe left exactly one in-progress bundle per learner.
      const again = await pgError(tx, (sp) => insertSession(sp as TransactionSql, b, "in_progress", "2026-09-05T10:00:00Z"));
      expect(again.constraint_name).toBe("adaptive_baseline_sessions_one_in_progress_uq");
    });
  });

  /** A bank version in `tx` and an inserter for its items (a reading MCQ unless `fields` say otherwise). */
  async function bankItemInserter(tx: TransactionSql) {
    const [version] = await tx`
      INSERT INTO assessment_bank_versions (bank_id, version, content_hash, reviewed_by, reviewed_at)
      VALUES (${`mig-0297-${randomUUID().slice(0, 8)}`}, 'v0.0.1-test', ${`sha256:${"b".repeat(64)}`}, 'Test', now())
      RETURNING id`;
    let n = 0;
    const item = (fields: Record<string, unknown>) => ({
      bank_version_id: version.id,
      item_key: `item-${n++}`,
      subject: "reading",
      skill_id: "reading.test",
      prompt: "A test prompt for the migration suite",
      choices: tx.json([{ id: "a", label: "A" }] as any),
      answer_key: "a",
      irt_a: 1,
      irt_b: 0,
      calibration_method: "authored",
      ...fields,
    });
    return (sp: TransactionSql, fields: Record<string, unknown>) => sp`INSERT INTO assessment_bank_items ${sp(item(fields))}`;
  }

  it("0297: a bank measure labels only its own subject and a Speech-named subject requires the communication measure", async () => {
    const [speechRule] = await sql`SELECT convalidated FROM pg_constraint WHERE conname = 'assessment_bank_items_speech_measure_ck'`;
    expect(speechRule?.convalidated, "validated on a table without legacy Speech-named rows").toBe(true);
    await rolledBack(sql, async (tx) => {
      const insert = await bankItemInserter(tx);

      // Accepted: what the importer may now store.
      await insert(tx, {});
      await insert(tx, { measure: "academic_irt", content_language: "en" });
      await insert(tx, { subject: "sel", measure: "sel_task" });
      await insert(tx, {
        subject: "speech",
        skill_id: "speech.expressive.3",
        measure: "communication_measure",
        response_modes: tx.json(["voice", "aac"] as any),
        content_language: "es-MX",
        rubric: tx.json({ criteria: [{ id: "c1", description: "d", weight: 1 }] } as any),
      });

      for (const [fields, constraint] of [
        [{ measure: "communication_measure" }, "assessment_bank_items_measure_ck"],
        [{ subject: "math", measure: "sel_task" }, "assessment_bank_items_measure_ck"],
        [{ measure: "iq_score" }, "assessment_bank_items_measure_ck"],
        // A reading MCQ relabelled as Speech: explicit academic measure, or none (serving reads NULL as academic).
        [{ subject: "speech", measure: "academic_irt" }, "assessment_bank_items_speech_measure_ck"],
        [{ subject: "speech", skill_id: "speech.expressive.3" }, "assessment_bank_items_speech_measure_ck"],
        [{ subject: "Speech & Language Therapy", measure: "academic_irt" }, "assessment_bank_items_speech_measure_ck"],
        [{ subject: "Speech" }, "assessment_bank_items_speech_measure_ck"],
        [{ response_modes: tx.json([] as any) }, "assessment_bank_items_response_modes_ck"],
        [{ rubric: tx.json(["criteria"] as any) }, "assessment_bank_items_rubric_ck"],
      ] as const) {
        const err = await pgError(tx, (sp) => insert(sp as TransactionSql, fields as Record<string, unknown>));
        expect(err.code, JSON.stringify(fields)).toBe("23514");
        expect(err.constraint_name, JSON.stringify(fields)).toBe(constraint);
      }
    });
  });

  it("0297: a legacy Speech-named row leaves the Speech rule NOT VALID — stored rows untouched, new rows still refused", async () => {
    const forward = splitSqlStatements(read("drizzle/0297_p01_discovery_bundle_sessions.sql"));
    await rolledBack(sql, async (tx) => {
      // The pre-0297 state for this rule: a Speech-named academic row an older importer stored.
      await tx`ALTER TABLE assessment_bank_items DROP CONSTRAINT assessment_bank_items_speech_measure_ck`;
      const insert = await bankItemInserter(tx);
      await insert(tx, { subject: "Speech", skill_id: "reading.main-idea" });

      for (const statement of forward) await tx.unsafe(statement);

      const [rule] = await tx`SELECT convalidated FROM pg_constraint WHERE conname = 'assessment_bank_items_speech_measure_ck'`;
      expect(rule?.convalidated).toBe(false);
      const [{ n }] = await tx`SELECT count(*)::int AS n FROM assessment_bank_items WHERE subject = 'Speech' AND measure IS NULL`;
      expect(n).toBe(1);
      const refused = await pgError(tx, (sp) => insert(sp as TransactionSql, { subject: "speech" }));
      expect(refused.constraint_name).toBe("assessment_bank_items_speech_measure_ck");
    });
  });

  /* --------------------------------- 0298 --------------------------------- */

  it("0298: an artifact is immutable in place — only a one-time withdrawal changes it; DELETE and TRUNCATE are refused", async () => {
    await rolledBack(sql, async (tx) => {
      const row = artifactRow();
      const [{ id }] = await tx`INSERT INTO measurement_scale_artifacts ${tx(row as any)} RETURNING id`;

      for (const change of [
        (sp: TransactionSql) => sp`UPDATE measurement_scale_artifacts SET conversion = '[]'::jsonb WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE measurement_scale_artifacts SET version = '9.9.9' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE measurement_scale_artifacts SET validity_to = NULL WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE measurement_scale_artifacts SET created_at = now() - interval '1 day' WHERE id = ${id}`,
      ]) {
        const err = await pgError(tx, change);
        expect(err.code).toBe("23514");
        expect(err.message).toMatch(/only withdrawn_at \/ withdrawn_reason may change/);
      }
      const halfWithdrawn = await pgError(tx, (sp) => sp`UPDATE measurement_scale_artifacts SET withdrawn_at = now() WHERE id = ${id}`);
      expect(halfWithdrawn.constraint_name).toBe("measurement_scale_artifacts_withdrawn_ck");

      await tx`UPDATE measurement_scale_artifacts SET withdrawn_at = now(), withdrawn_reason = 'superseded by 0.2.0' WHERE id = ${id}`;
      const unwithdraw = await pgError(
        tx,
        (sp) => sp`UPDATE measurement_scale_artifacts SET withdrawn_at = NULL, withdrawn_reason = NULL WHERE id = ${id}`,
      );
      expect(unwithdraw.message).toMatch(/cannot be re-dated or un-withdrawn/);

      const del = await pgError(tx, (sp) => sp`DELETE FROM measurement_scale_artifacts WHERE id = ${id}`);
      expect(del.message).toMatch(/immutable: DELETE refused/);
      // 0434's discovery_reporting_releases.scale_id references this table,
      // so Postgres itself refuses a plain TRUNCATE (FK protection) before
      // the immutability trigger can speak; with CASCADE the triggers speak.
      // Either way the artifact rows are un-truncatable.
      const truncate = await pgError(tx, (sp) => sp`TRUNCATE measurement_scale_artifacts`);
      expect(truncate.message).toMatch(
        /immutable: TRUNCATE refused|cannot truncate a table referenced in a foreign key constraint/,
      );
      const truncateCascade = await pgError(tx, (sp) => sp`TRUNCATE measurement_scale_artifacts CASCADE`);
      expect(truncateCascade.message).toMatch(/immutable: TRUNCATE refused|Immutable discovery release/);
    });
  });

  it("0298: one row per key@version; every projection, instants included, must equal the document; production needs an approval", async () => {
    await rolledBack(sql, async (tx) => {
      const row = artifactRow();
      await tx`INSERT INTO measurement_scale_artifacts ${tx(row as any)}`;
      const other = artifactRow();
      const sameVersion = await pgError(tx, (sp) =>
        sp`INSERT INTO measurement_scale_artifacts ${sp({ ...other, artifact_key: row.artifact_key, document: { ...other.document, key: row.artifact_key } } as any)}`,
      );
      expect(sameVersion.constraint_name).toBe("uq_measurement_scale_artifact_version");

      const drifted = artifactRow();
      const mismatch = await pgError(tx, (sp) =>
        sp`INSERT INTO measurement_scale_artifacts ${sp({ ...drifted, resolution: 0.25 } as any)}`,
      );
      expect(mismatch.constraint_name).toBe("measurement_scale_artifacts_document_ck");
      // A field MISSING from the document is a mismatch too (never a NULL that slips past the CHECK).
      for (const field of ["unit", "conversion", "resolution"]) {
        const partial = artifactRow();
        const { [field]: _dropped, ...document } = partial.document as Record<string, unknown>;
        const missing = await pgError(tx, (sp) =>
          sp`INSERT INTO measurement_scale_artifacts ${sp({ ...partial, document } as any)}`,
        );
        expect(missing.constraint_name, field).toBe("measurement_scale_artifacts_document_ck");
      }
      // The instants: each column must be the document's own ISO string, cast.
      const approvalOf = (approvedAt: string) => ({ approvedBy: "Psychometrics Lead", approvedAt, approvalRefs: ["STUDY-1"] });
      for (const [fields, approvedAt, label] of [
        [{ validity_from: "2000-01-01T00:00:00Z" }, "2026-09-01T00:00:00Z", "validity_from"],
        [{ validity_to: "2099-01-01T00:00:00Z" }, "2026-09-01T00:00:00Z", "validity_to"],
        [{ validity_to: null }, "2026-09-01T00:00:00Z", "validity_to NULL while the document has one"],
        [{ approved_at: "2026-09-02T00:00:00Z" }, "2026-09-01T00:00:00Z", "approved_at"],
        // The document says .123456; the column holds .123 (what a JS Date keeps).
        [{}, "2026-09-01T00:00:00.123456Z", "approved_at off by microseconds"],
      ] as const) {
        const base = artifactRow({ approval: approvalOf(approvedAt) });
        const err = await pgError(tx, (sp) => sp`INSERT INTO measurement_scale_artifacts ${sp({ ...base, ...fields } as any)}`);
        expect(err.constraint_name, label).toBe("measurement_scale_artifacts_instants_ck");
      }
      for (const [edit, label] of [
        [(d: Record<string, unknown>) => delete d.validTo, "validTo missing"],
        [(d: Record<string, unknown>) => (d.validFrom = "2026-01-01 00:00:00"), "validFrom without an offset"],
        [(d: Record<string, unknown>) => delete d.approval, "approval missing"],
      ] as const) {
        const base = artifactRow();
        const document = { ...(base.document as Record<string, unknown>) };
        edit(document);
        const err = await pgError(tx, (sp) => sp`INSERT INTO measurement_scale_artifacts ${sp({ ...base, document } as any)}`);
        expect(err.constraint_name, label).toBe("measurement_scale_artifacts_instants_ck");
      }
      await tx`INSERT INTO measurement_scale_artifacts ${tx(artifactRow({ approval: approvalOf("2026-09-01T00:00:00.5+02:00") }) as any)}`;

      const withDigest = artifactRow();
      const digestInDocument = await pgError(tx, (sp) =>
        sp`INSERT INTO measurement_scale_artifacts ${sp({ ...withDigest, document: { ...withDigest.document, digest: withDigest.digest } } as any)}`,
      );
      expect(digestInDocument.constraint_name).toBe("measurement_scale_artifacts_document_ck");

      const unapproved = await pgError(tx, (sp) =>
        sp`INSERT INTO measurement_scale_artifacts ${sp(artifactRow({ scope: "production" }) as any)}`,
      );
      expect(unapproved.constraint_name).toBe("measurement_scale_artifacts_production_approved_ck");
      const approved = artifactRow({
        scope: "production",
        approval: { approvedBy: "Psychometrics Lead", approvedAt: "2026-09-01T00:00:00Z", approvalRefs: ["STUDY-1"] },
      });
      await tx`INSERT INTO measurement_scale_artifacts ${tx(approved as any)}`;
    });
  });

  it("0298: learner_profiles.subject_estimates is an object or NULL", async () => {
    await rolledBack(sql, async (tx) => {
      const who = await seedLearner(tx);
      await tx`INSERT INTO learner_profiles (tenant_id, learner_id, subject_estimates) VALUES (${who.tenantId}, ${who.learnerId}, ${tx.json({ math: { basis: "insufficient" } } as any)})`;
      const bad = await pgError(tx, (sp) => sp`UPDATE learner_profiles SET subject_estimates = '[]'::jsonb WHERE learner_id = ${who.learnerId}`);
      expect(bad.constraint_name).toBe("learner_profiles_subject_estimates_ck");
    });
  });
});
