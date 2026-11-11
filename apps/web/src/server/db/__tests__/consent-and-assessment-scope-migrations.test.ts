/**
 * Migrations 0073_consent_decision_authority and
 * 0074_assessment_actor_scope_outbox_snapshot: executed up/down evidence.
 *
 * The chain boots a fresh store, both DOWN files restore the pre-0073 schema,
 * rows are written the way the old code persisted them (two active guardian
 * decisions for one learner, a district decision, a queued outbox row), and
 * both UP files are re-applied to prove the legacy mapping on real rows.
 *
 * Pinned:
 *   0073 up    one active decision per (tenant, learner, authority): the
 *              newest stays active with the union of the scopes, the older is
 *              superseded (never deleted) with a ledger event, and a district
 *              decision is kept apart from the guardian's;
 *   0073 down  superseded becomes revoked (never active again) and the added
 *              columns are dropped;
 *   0074 up    the outbox version is recovered from the client assessment id,
 *              a row queued under another role is flagged, not guessed, and
 *              one person may hold a row per role;
 *   0074 down  refuses while one person holds two roles' rows for a learner,
 *              and runs once that is resolved by a human.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { createTestDb } from "../client";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const file = (rel: string) => path.join(HERE, "../migrations", rel);
const UP_73 = file("0073_consent_decision_authority.sql");
const UP_74 = file("0074_assessment_actor_scope_outbox_snapshot.sql");
const DOWN_73 = file("down/0073_consent_decision_authority.down.sql");
const DOWN_74 = file("down/0074_assessment_actor_scope_outbox_snapshot.down.sql");

type Db = Awaited<ReturnType<typeof createTestDb>>;

/** Forward files are journal files: one statement per breakpoint. */
async function applyUp(db: Db, upFile: string): Promise<void> {
  const statements = fs
    .readFileSync(upFile, "utf8")
    .split("--> statement-breakpoint")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
  for (const stmt of statements) await db.execute(sql.raw(stmt));
}

/** Down files are plain multi-statement SQL, run whole (as the down runner does). */
async function applyDown(db: Db, downFile: string): Promise<void> {
  const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client;
  await client.exec(fs.readFileSync(downFile, "utf8"));
}

const rows = async <T>(db: Db, query: string): Promise<T[]> =>
  (await db.execute(sql.raw(query))).rows as T[];

const columns = async (db: Db, table: string, names: string[]): Promise<string[]> =>
  (
    await rows<{ column_name: string }>(
      db,
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = '${table}' AND column_name IN (${names.map((n) => `'${n}'`).join(",")})
        ORDER BY column_name`,
    )
  ).map((r) => r.column_name);

const indexes = async (db: Db, table: string): Promise<string[]> =>
  (await rows<{ indexname: string }>(db, `SELECT indexname FROM pg_indexes WHERE tablename = '${table}'`)).map(
    (r) => r.indexname,
  );

const T = "tenant-mig";

describe("0073 + 0074 up/down", () => {
  it("down restores the pre-0073 schema; up maps legacy rows deterministically; the 0074 down refuses rows it cannot hold", async () => {
    const db = await createTestDb(); // full chain, 0073 and 0074 included

    expect(await columns(db, "consents", ["decision_authority", "policy_version", "superseded_by"])).toHaveLength(3);
    expect(await columns(db, "assessment_sync_outbox", ["payload", "payload_hash", "submission_version"])).toHaveLength(3);

    // ── DOWN, newest first ────────────────────────────────────────────────
    await applyDown(db, DOWN_74);
    await applyDown(db, DOWN_73);
    expect(await columns(db, "consents", ["decision_authority", "policy_version", "superseded_by"])).toEqual([]);
    expect(await columns(db, "consent_events", ["consent_id", "decision_authority", "policy_version"])).toEqual([]);
    expect(await columns(db, "assessment_sync_outbox", ["payload", "payload_hash", "submission_version"])).toEqual([]);
    expect(await columns(db, "learner_assessments", ["legacy_role_ambiguity"])).toEqual([]);
    expect(await indexes(db, "learner_assessments")).toContain("learner_assessment_respondent_idx");
    expect(await indexes(db, "learner_assessments")).not.toContain("learner_assessment_actor_scope_uq");
    expect(await indexes(db, "consents")).not.toContain("consent_one_active_per_authority_uq");

    // ── Legacy rows, as the pre-0073 code persisted them ──────────────────
    await db.execute(
      sql.raw(`
        INSERT INTO consents (id, tenant_id, learner_id, guardian_id, scope, method, status, granted_at, revoked_at) VALUES
          ('c-old',      '${T}', 'kid-1', 'g-1', 'ai_tutoring,data_processing', 'in_app_attestation', 'active',  now() - interval '2 days', NULL),
          ('c-new',      '${T}', 'kid-1', 'g-1', 'third_party_ai',              'in_app_attestation', 'active',  now() - interval '1 day',  NULL),
          ('c-district', '${T}', 'kid-1', 'g-1', 'ai_tutoring,data_processing', 'district_authority', 'active',  now() - interval '3 days', NULL),
          ('c-revoked',  '${T}', 'kid-1', 'g-1', 'ai_tutoring,data_processing', 'in_app_attestation', 'revoked', now() - interval '9 days', now() - interval '8 days'),
          ('c-solo',     '${T}', 'kid-2', 'g-2', 'ai_tutoring,data_processing', 'signed_form',        'active',  now() - interval '1 day',  NULL)
      `),
    );
    await db.execute(
      sql.raw(`
        INSERT INTO learner_assessments (id, tenant_id, learner_id, respondent_id, respondent_role, submitted, submission_version) VALUES
          ('a-1', '${T}', 'kid-1', 'adult-1', 'parent',  true, 2),
          ('a-2', '${T}', 'kid-1', 'adult-2', 'teacher', true, 1)
      `),
    );
    await db.execute(
      sql.raw(`
        INSERT INTO assessment_sync_outbox (id, tenant_id, learner_id, assessment_id, respondent_id, respondent_role, client_assessment_id) VALUES
          ('o-1', '${T}', 'kid-1', 'a-1', 'adult-1', 'parent',    'a-1:2'),
          ('o-2', '${T}', 'kid-1', 'a-2', 'adult-2', 'therapist', 'a-2:1')
      `),
    );

    // ── UP again, against those rows ──────────────────────────────────────
    await applyUp(db, UP_73);
    await applyUp(db, UP_74);

    const consents = await rows<{
      id: string;
      status: string;
      scope: string;
      decision_authority: string;
      superseded_by: string | null;
      revoked_at: string | null;
    }>(db, `SELECT id, status, scope, decision_authority, superseded_by, revoked_at FROM consents ORDER BY id`);
    const consent = (id: string) => consents.find((c) => c.id === id)!;

    // The newest guardian decision stays, carrying the union of both scopes.
    expect(consent("c-new")).toMatchObject({
      status: "active",
      decision_authority: "guardian",
      scope: "ai_tutoring,data_processing,third_party_ai",
      superseded_by: null,
    });
    // The older one is retired, kept, and points at the decision that replaced it.
    expect(consent("c-old")).toMatchObject({ status: "superseded", superseded_by: "c-new" });
    expect(consent("c-old").revoked_at).not.toBeNull();
    // The organisation's permission is its own decision: untouched by the guardian's.
    expect(consent("c-district")).toMatchObject({ status: "active", decision_authority: "district", superseded_by: null });
    // Rows that were not duplicates are left exactly as they were.
    expect(consent("c-revoked")).toMatchObject({ status: "revoked", superseded_by: null });
    expect(consent("c-solo")).toMatchObject({ status: "active", decision_authority: "guardian", scope: "ai_tutoring,data_processing" });

    // The retirement is on the ledger, attributed to the migration.
    const events = await rows<{ event: string; consent_id: string; actor_id: string; decision_authority: string }>(
      db,
      `SELECT event, consent_id, actor_id, decision_authority FROM consent_events WHERE tenant_id = '${T}'`,
    );
    expect(events).toEqual([
      { event: "superseded", consent_id: "c-old", actor_id: "migration:0073", decision_authority: "guardian" },
    ]);

    // The database now refuses a second active decision of one authority.
    await expect(
      db.execute(
        sql.raw(
          `INSERT INTO consents (id, tenant_id, learner_id, guardian_id, method, status) VALUES ('c-dup', '${T}', 'kid-1', 'g-1', 'in_app_attestation', 'active')`,
        ),
      ),
    ).rejects.toThrow();

    // 0074: the outbox version comes from the id it was queued under; a row
    // queued under a role the assessment does not hold is flagged, not guessed.
    const outbox = await rows<{ id: string; submission_version: number | null; payload: unknown }>(
      db,
      `SELECT id, submission_version, payload FROM assessment_sync_outbox ORDER BY id`,
    );
    expect(outbox).toEqual([
      { id: "o-1", submission_version: 2, payload: null },
      { id: "o-2", submission_version: 1, payload: null },
    ]);
    const assessments = await rows<{ id: string; legacy_role_ambiguity: string | null }>(
      db,
      `SELECT id, legacy_role_ambiguity FROM learner_assessments ORDER BY id`,
    );
    expect(assessments).toEqual([
      { id: "a-1", legacy_role_ambiguity: null },
      { id: "a-2", legacy_role_ambiguity: "submitted_under_other_role" },
    ]);

    // One person may now hold a row per role for the same learner.
    await db.execute(
      sql.raw(
        `INSERT INTO learner_assessments (id, tenant_id, learner_id, respondent_id, respondent_role) VALUES ('a-3', '${T}', 'kid-1', 'adult-1', 'caregiver')`,
      ),
    );
    // The same person, role, learner and tenant twice is still refused.
    await expect(
      db.execute(
        sql.raw(
          `INSERT INTO learner_assessments (id, tenant_id, learner_id, respondent_id, respondent_role) VALUES ('a-4', '${T}', 'kid-1', 'adult-1', 'caregiver')`,
        ),
      ),
    ).rejects.toThrow();

    // ── DOWN 0074 refuses rows the old key cannot hold ────────────────────
    await expect(applyDown(db, DOWN_74)).rejects.toThrow(/0074 rollback refused/);
    expect(await indexes(db, "learner_assessments")).toContain("learner_assessment_actor_scope_uq");
    expect(await columns(db, "assessment_sync_outbox", ["payload"])).toEqual(["payload"]);

    // A human resolves the pair; the rollback then runs, and 0073's follows.
    await db.execute(sql.raw(`DELETE FROM learner_assessments WHERE id = 'a-3'`));
    await applyDown(db, DOWN_74);
    await applyDown(db, DOWN_73);
    expect(await indexes(db, "learner_assessments")).toContain("learner_assessment_respondent_idx");
    const after = await rows<{ id: string; status: string }>(db, `SELECT id, status FROM consents ORDER BY id`);
    // Superseded becomes revoked: never active again.
    expect(after.find((c) => c.id === "c-old")).toEqual({ id: "c-old", status: "revoked" });
    expect(after.find((c) => c.id === "c-new")).toEqual({ id: "c-new", status: "active" });
    // The ledger rows survive the rollback.
    expect(
      await rows<{ n: number }>(db, `SELECT count(*)::int AS n FROM consent_events WHERE tenant_id = '${T}'`),
    ).toEqual([{ n: 1 }]);
  });
});
