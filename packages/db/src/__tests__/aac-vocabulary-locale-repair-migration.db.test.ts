/**
 * DB-02 (migration 0479): core AAC words stored in English under a
 * non-English locale are backed up and removed, against REAL Postgres.
 *
 * Runs the migration's repair statement and its down restore, read from the
 * migration files, inside a transaction that is rolled back:
 *   - English core rows under `es` or `es-MX` go, whole, into the backup;
 *   - a label a parent changed, a fringe word, a Spanish label, and English
 *     rows under `en` or `en-US` stay;
 *   - a learner under an erasure fence is skipped;
 *   - a second run changes nothing;
 *   - the down restore puts rows back under their ids, unless the learner
 *     has a row for that locale and symbol since.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0479 repair suite must execute, not skip",
  );
}

const here = path.dirname(fileURLToPath(import.meta.url));
const drizzleDir = path.resolve(here, "../../drizzle");

function statementContaining(file: string, marker: string): string {
  const chunks = readFileSync(file, "utf8").split("--> statement-breakpoint");
  const found = chunks.filter((c) => c.includes(marker));
  expect(found, `${path.basename(file)}: one statement containing ${marker}`).toHaveLength(1);
  return found[0]!;
}

const REPAIR = () =>
  statementContaining(path.join(drizzleDir, "0479_aac_vocabulary_locale_repair.sql"), "WITH english_core");
const RESTORE = () =>
  statementContaining(
    path.join(drizzleDir, "down", "0479_aac_vocabulary_locale_repair.down.sql"),
    'INSERT INTO "aac_vocabulary"',
  );

const ROLLBACK = new Error("rollback");
type Tx = postgres.TransactionSql;

describe.runIf(!!url)("migration 0479: English core AAC words leave non-English boards (live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  async function learner(tx: Tx) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`aac-repair-${randomUUID()}`}, 'B2C_FAMILY') RETURNING id`;
    const [parent] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenant!.id}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    return { tenantId: tenant!.id, learnerId: row!.id };
  }

  async function word(tx: Tx, learnerId: string, locale: string, symbolKey: string, label: string, kind = "core") {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO aac_vocabulary (learner_id, locale, label, symbol_key, kind, grid_row, grid_col, background_color)
      VALUES (${learnerId}, ${locale}, ${label}, ${symbolKey}, ${kind}, 1, 2, '#9FC5E8')
      RETURNING id`;
    return row!.id;
  }

  async function exists(tx: Tx, id: string) {
    return (await tx`SELECT 1 FROM aac_vocabulary WHERE id = ${id}`).length === 1;
  }

  it("removes only English core rows under a non-English locale, backs them up, and restores them", async () => {
    await expect(
      sql.begin(async (tx) => {
        const a = await learner(tx);
        const want = await word(tx, a.learnerId, "es", "want", "want");
        const allDone = await word(tx, a.learnerId, "es-MX", "all_done", "all done");
        const pronoun = await word(tx, a.learnerId, "ES", "i", "I");
        const edited = await word(tx, a.learnerId, "es", "more", "más");
        const fringe = await word(tx, a.learnerId, "es", "play", "play", "fringe");
        const english = await word(tx, a.learnerId, "en", "want", "want");
        const americanEnglish = await word(tx, a.learnerId, "en-US", "stop", "stop");
        const otherKey = await word(tx, a.learnerId, "es", "juice", "juice");

        const fenced = await learner(tx);
        const fencedWord = await word(tx, fenced.learnerId, "es", "help", "help");
        await tx`SET LOCAL session_replication_role = replica`; // fixture only: the fence row's job is not under test
        await tx`INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id) VALUES (${fenced.tenantId}, ${fenced.learnerId}, ${randomUUID()})`;
        await tx`SET LOCAL session_replication_role = origin`;

        await tx.unsafe(REPAIR());

        for (const id of [want, allDone, pronoun]) expect(await exists(tx, id), id).toBe(false);
        for (const id of [edited, fringe, english, americanEnglish, otherKey, fencedWord]) {
          expect(await exists(tx, id), id).toBe(true);
        }
        const backup = await tx<
          { vocabulary_id: string; tenant_id: string; locale: string; label: string; grid_row: number; background_color: string }[]
        >`SELECT vocabulary_id, tenant_id, locale, label, grid_row, background_color
            FROM aac_vocabulary_locale_repairs WHERE learner_id IN ${tx([a.learnerId, fenced.learnerId])}
`;
        backup.sort((x, y) => (x.label < y.label ? -1 : 1)); // byte order, not the database collation
        expect(backup).toEqual([
          { vocabulary_id: pronoun, tenant_id: a.tenantId, locale: "ES", label: "I", grid_row: 1, background_color: "#9FC5E8" },
          { vocabulary_id: allDone, tenant_id: a.tenantId, locale: "es-MX", label: "all done", grid_row: 1, background_color: "#9FC5E8" },
          { vocabulary_id: want, tenant_id: a.tenantId, locale: "es", label: "want", grid_row: 1, background_color: "#9FC5E8" },
        ]);

        await tx.unsafe(REPAIR());
        const [{ n }] = await tx<{ n: number }[]>`
          SELECT count(*)::int AS n FROM aac_vocabulary_locale_repairs WHERE learner_id = ${a.learnerId}`;
        expect(n).toBe(3);

        // Since the repair, the board was seeded again with a row for es/want.
        const reseeded = await word(tx, a.learnerId, "es", "want", "quiero");
        await tx.unsafe(RESTORE());
        expect(await exists(tx, allDone)).toBe(true);
        expect(await exists(tx, pronoun)).toBe(true);
        expect(await exists(tx, want)).toBe(false);
        const [kept] = await tx<{ id: string; label: string }[]>`
          SELECT id, label FROM aac_vocabulary WHERE learner_id = ${a.learnerId} AND locale = 'es' AND symbol_key = 'want'`;
        expect(kept).toEqual({ id: reseeded, label: "quiero" });
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("keeps the backup under forced row-level security and the privacy fence", async () => {
    const [table] = await sql`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'aac_vocabulary_locale_repairs'`;
    expect(table).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const triggers = await sql`
      SELECT g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE c.relname = 'aac_vocabulary_locale_repairs' AND NOT g.tgisinternal`;
    expect(triggers.map((t) => t.tgname)).toEqual(["aivo_privacy_erasure_fence"]);
  });
});
