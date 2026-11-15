/**
 * X13: the roles that write comms-svc's durable hard-flag queue may INSERT.
 *
 * ai-svc hands a Speech Buddy hard flag (self-harm, abuse disclosure) that
 * did not reach comms-svc to `safety_hard_flag_queue` (migration 0411) with
 * its own database role. 0411 grants nothing itself: the migration role owns
 * the table, and `app_runtime` (the non-owner runtime role) reaches it only
 * through 0106's ALTER DEFAULT PRIVILEGES, which bind only tables created by
 * the role that ran 0106. A table created by another role, or a later REVOKE,
 * would leave ai-svc's INSERT failing on the first real flag. This pins, on
 * the migrated schema:
 *
 *   - the migration (owner) role and `app_runtime` both hold INSERT, and
 *     `app_runtime` also SELECT and UPDATE (comms-svc's resend job);
 *   - ai-svc's exact INSERT (read from services/ai-svc/.../events.py) runs as
 *     `app_runtime` (in a rolled-back transaction) when the test user may
 *     assume that role.
 *
 * ai-svc checks the role it actually logs in as at boot
 * (assert_safety_queue_insert_privilege). Needs a migrated database
 * (AIVO_TEST_DATABASE_URL, then DATABASE_URL); skips without one, fails
 * under AIVO_REQUIRE_DB_CERTIFICATION=1.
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
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the safety-queue grant suite must execute, not skip",
  );
}

/** ai-svc's INSERT, as hand_off_to_comms_queue sends it (adjacent Python string literals joined). */
function aiSvcInsertStatement(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = path.resolve(here, "../../../../services/ai-svc/src/ai_svc/speech_buddy/events.py");
  const src = readFileSync(file, "utf8");
  const m = /sql_text\(\s*((?:"[^"]*"\s*)+)\)/.exec(src.slice(src.indexOf("def hand_off_to_comms_queue")));
  if (!m) throw new Error("hand_off_to_comms_queue's INSERT not found in events.py");
  const statement = [...m[1]!.matchAll(/"([^"]*)"/g)].map((p) => p[1]).join("");
  expect(statement).toMatch(/^INSERT INTO safety_hard_flag_queue /);
  return statement;
}

describe.runIf(!!url)("safety_hard_flag_queue grants (live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("the migration role and app_runtime may write the queue", async () => {
    const [row] = await sql`
      SELECT to_regclass('safety_hard_flag_queue') IS NOT NULL AS present,
             has_table_privilege(current_user, 'safety_hard_flag_queue', 'INSERT') AS owner_insert,
             has_table_privilege('app_runtime', 'safety_hard_flag_queue', 'INSERT') AS runtime_insert,
             has_table_privilege('app_runtime', 'safety_hard_flag_queue', 'SELECT') AS runtime_select,
             has_table_privilege('app_runtime', 'safety_hard_flag_queue', 'UPDATE') AS runtime_update`;
    expect(row).toEqual({
      present: true,
      owner_insert: true,
      runtime_insert: true,
      runtime_select: true,
      runtime_update: true,
    });
  });

  it("ai-svc's INSERT runs as app_runtime", async (ctx) => {
    const [{ can_assume }] = await sql`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS can_assume`;
    if (!can_assume) ctx.skip();
    const statement = aiSvcInsertStatement();
    // Bind the named parameters ai-svc uses, positionally.
    const names = [...statement.matchAll(/:([a-z_]+)/g)].map((m) => m[1]!);
    const positional = statement.replace(/:([a-z_]+)/g, (_m, name: string) => `$${names.indexOf(name) + 1}`);
    const cid = `x13-grant-${randomUUID()}`;
    const values: Record<string, string> = {
      cid,
      category: "self_harm",
      severity: "hard",
      age_band: "6-9",
      lhash: "h".repeat(32),
      raised_at: "2026-11-15T00:00:00Z",
    };
    const rollback = new Error("rollback");
    await expect(
      sql.begin(async (tx) => {
        await tx`SET LOCAL ROLE app_runtime`;
        await tx.unsafe(positional, names.map((n) => values[n]!));
        const rows = await tx`SELECT source, reason FROM safety_hard_flag_queue WHERE correlation_id = ${cid}`;
        expect(rows).toEqual([{ source: "ai-svc", reason: "comms_unreachable" }]);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    const left = await sql`SELECT 1 FROM safety_hard_flag_queue WHERE correlation_id = ${cid}`;
    expect(left.length).toBe(0);
  });
});
