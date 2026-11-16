/**
 * Migration 0414 (team seats: unique among live seats only) against REAL
 * Postgres, running the statement text of the migration file itself.
 *
 * The failure it repairs was read from staging on 2026-11-16: a parent
 * removed a teacher on the Team page, invited the same address again, and
 * POST /api/learners/:learnerId/team/teachers/invite answered 500 with
 *   duplicate key value violates unique constraint "learner_teachers_pending_email_uq"
 * Staging and production carry four unique indexes on learner_teachers and
 * learner_caregivers that no migration creates and that count removed rows.
 * A database built by the migrations has none of them, so no suite saw it.
 *
 * Pinned guarantees, for teachers and for caregivers:
 *   failure  on the production shape (the four indexes exactly as the real
 *            catalogs print them) the insert family-svc sends for a second
 *            invitation is refused on *_pending_email_uq, and a removed
 *            account cannot be seated again on *_compound_idx, by the
 *            auto-accept insert or by the accept that writes the account;
 *   repair   after 0414 the same statements go through, beside rows that
 *            were removed, declined, cancelled or expired, or have no status;
 *   kept     two live rows for one address, or for one account, are still
 *            refused, whichever write would create the second;
 *   shape    the indexes left behind are exactly the expected definitions,
 *            on the production shape and on a database that never had the old
 *            indexes, and a second run changes nothing;
 *   refusal  live duplicates that already exist stop 0414 with the table and
 *            the counts, print no address and change nothing;
 *   down     the down drops what 0414 built and 0414 applies again;
 *   real     the tables the journal migrated carry the same indexes, the
 *            drizzle schema declares them, and they act on real rows.
 *
 * Where the production shape is built. The old indexes cannot be created on
 * the shared test tables: rows other suites committed (a removed row beside a
 * new invitation is exactly what family-svc's suites leave) violate them, and
 * the build would hold a lock on tables every suite writes. Each case that
 * needs them therefore copies the two tables into a schema of its own inside
 * its transaction (LIKE the migrated tables: same columns, defaults and
 * checks, no rows) and puts that schema first on the search path. The
 * migration's statements name no schema, so they run unmodified against the
 * copies. The "real" cases use the migrated tables themselves.
 *
 * Every case runs inside a transaction that is rolled back, so the suite
 * leaves no rows and no schema change behind.
 *
 * Needs a MIGRATED database: AIVO_TEST_DATABASE_URL first, then DATABASE_URL.
 * Skips with neither on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1 a
 * missing database FAILS instead of skipping.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { learnerCaregivers, learnerTeachers } from "../schema/collaboration";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0414 migration suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const TAG = "0414_team_seat_unique_live_only";
const UP = read(`drizzle/${TAG}.sql`);
const DOWN = read(`drizzle/down/${TAG}.down.sql`);

/**
 * The indexes on the two tables as the staging and production catalogs print
 * them (pg_indexes.indexdef, read 2026-11-16, identical on both), the primary
 * keys and idx_learner_teachers_classroom aside. No migration creates any of
 * them.
 */
const PRODUCTION_INDEXES = {
  learner_teachers: [
    "CREATE UNIQUE INDEX learner_teachers_pending_email_uq ON public.learner_teachers USING btree (learner_id, lower((teacher_email)::text)) WHERE (teacher_user_id IS NULL)",
    "CREATE UNIQUE INDEX learner_teachers_compound_idx ON public.learner_teachers USING btree (learner_id, teacher_user_id)",
    "CREATE INDEX idx_learner_teachers_learner ON public.learner_teachers USING btree (learner_id)",
    "CREATE INDEX learner_teachers_learner_id_idx ON public.learner_teachers USING btree (learner_id)",
  ],
  learner_caregivers: [
    "CREATE UNIQUE INDEX learner_caregivers_pending_email_uq ON public.learner_caregivers USING btree (learner_id, lower((caregiver_email)::text)) WHERE (caregiver_user_id IS NULL)",
    "CREATE UNIQUE INDEX learner_caregivers_compound_idx ON public.learner_caregivers USING btree (learner_id, caregiver_user_id)",
    "CREATE INDEX idx_learner_caregivers_learner ON public.learner_caregivers USING btree (learner_id)",
    "CREATE INDEX learner_caregivers_learner_id_idx ON public.learner_caregivers USING btree (learner_id)",
  ],
} as const;

/** The live predicate, as pg_get_indexdef prints it. */
const LIVE = "((status)::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text]))";

type Shape = "production" | "migrations";
type TableName = keyof typeof PRODUCTION_INDEXES;

const ROLES = [
  { table: "learner_teachers", email: "teacher_email", user: "teacher_user_id", drizzleTable: learnerTeachers },
  { table: "learner_caregivers", email: "caregiver_email", user: "caregiver_user_id", drizzleTable: learnerCaregivers },
] as const;
type Role = (typeof ROLES)[number];

/** Every index a table must carry after 0414, sorted, on `schema`. */
function expectedIndexes(schema: string, role: Role, shape: Shape): string[] {
  const t = `${schema}.${role.table}`;
  const defs = [
    `CREATE INDEX idx_${role.table}_learner ON ${t} USING btree (learner_id)`,
    `CREATE UNIQUE INDEX ${role.table}_live_account_uq ON ${t} USING btree (learner_id, ${role.user}) WHERE ((${role.user} IS NOT NULL) AND ${LIVE})`,
    `CREATE UNIQUE INDEX ${role.table}_live_pending_email_uq ON ${t} USING btree (learner_id, lower((${role.email})::text)) WHERE ((${role.user} IS NULL) AND ${LIVE})`,
    `CREATE UNIQUE INDEX ${role.table}_pkey ON ${t} USING btree (id)`,
  ];
  if (role.table === "learner_teachers") {
    defs.push(`CREATE INDEX idx_learner_teachers_classroom ON ${t} USING btree (classroom_id)`);
  }
  // The twin of idx_*_learner that only the real databases carry: left alone.
  if (shape === "production") defs.push(`CREATE INDEX ${role.table}_learner_id_idx ON ${t} USING btree (learner_id)`);
  return defs.sort();
}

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

type PgError = { code?: string; constraint_name?: string; message: string; hint?: string; detail?: string };
async function pgError(tx: TransactionSql, fn: (sp: TransactionSql) => Promise<unknown>): Promise<PgError> {
  try {
    await tx.savepoint(async (sp) => {
      await fn(sp);
    });
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused by the database");
}

async function run(tx: TransactionSql, file: string): Promise<void> {
  for (const statement of file.split("--> statement-breakpoint")) {
    if (statement.trim()) await tx.unsafe(statement);
  }
}

async function indexes(tx: TransactionSql, schema: string, table: string): Promise<string[]> {
  const rows = await tx<{ indexdef: string }[]>`
    SELECT indexdef FROM pg_indexes WHERE schemaname = ${schema} AND tablename = ${table} ORDER BY indexdef`;
  return rows.map((r) => r.indexdef).sort();
}

/**
 * Private, empty copies of the two tables, first on the search path for the
 * rest of the transaction. `production` adds the indexes the real catalogs
 * print and lets status be NULL, as the real columns do; `migrations` is the
 * table a database had before 0414 when only the migrations built it.
 */
async function privateTables(tx: TransactionSql, shape: Shape): Promise<string> {
  const schema = `m0414_${randomUUID().replaceAll("-", "")}`;
  await tx.unsafe(`CREATE SCHEMA "${schema}"`);
  for (const role of ROLES) {
    await tx.unsafe(
      `CREATE TABLE "${schema}"."${role.table}" (LIKE public."${role.table}" INCLUDING DEFAULTS INCLUDING CONSTRAINTS)`,
    );
    await tx.unsafe(`ALTER TABLE "${schema}"."${role.table}" ADD CONSTRAINT "${role.table}_pkey" PRIMARY KEY (id)`);
  }
  await tx.unsafe(`CREATE INDEX idx_learner_teachers_classroom ON "${schema}".learner_teachers USING btree (classroom_id)`);
  await tx.unsafe(`SET LOCAL search_path = "${schema}", public`);
  if (shape === "production") {
    for (const role of ROLES) {
      // The definitions as quoted, the schema qualifier aside: the search
      // path sends them to the copies.
      for (const def of PRODUCTION_INDEXES[role.table as TableName]) await tx.unsafe(def.replaceAll("public.", ""));
      await tx.unsafe(`ALTER TABLE "${role.table}" ALTER COLUMN "status" DROP NOT NULL`);
      // What was built prints exactly as the real catalogs print it.
      const built = await indexes(tx, schema, role.table);
      for (const def of PRODUCTION_INDEXES[role.table as TableName]) {
        expect(built).toContain(def.replaceAll("public.", `${schema}.`));
      }
    }
  }
  return schema;
}

describe.skipIf(!url)("migration 0414: team seats are unique among live seats only", () => {
  let sql: Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  /**
   * The insert family-svc's invite routes send (routes/learner-team.ts
   * registerInvite, routes/collaboration.ts): the same table object and the
   * same supplied columns, built by drizzle. `userId` set is the auto-accept
   * insert of an account that already exists; unset is an ordinary invitation.
   */
  async function invite(
    tx: TransactionSql,
    role: Role,
    seat: { tenantId: string; learnerId: string; invitedBy: string; email: string; userId?: string | null; status?: string | null },
  ): Promise<string> {
    const status = seat.status === undefined ? (seat.userId ? "ACCEPTED" : "PENDING") : seat.status;
    const id = randomUUID();
    const values: Record<string, unknown> = {
      id,
      tenantId: seat.tenantId,
      learnerId: seat.learnerId,
      invitedBy: seat.invitedBy,
      status,
      acceptedAt: status === "ACCEPTED" ? new Date() : null,
      source: "parent_invited",
      countsTowardPlan: true,
      planIdAtCreation: "premium",
      enterpriseContractId: null,
      tokenHash: seat.userId ? null : randomUUID(),
      expiresAt: seat.userId ? null : new Date(Date.now() + 7 * 24 * 3600 * 1000),
    };
    if (role.table === "learner_teachers") {
      values.teacherEmail = seat.email;
      values.teacherUserId = seat.userId ?? null;
    } else {
      values.caregiverEmail = seat.email;
      values.caregiverUserId = seat.userId ?? null;
    }
    const statement = drizzle(sql)
      .insert(role.drizzleTable)
      .values(values as never)
      .toSQL();
    await tx.unsafe(statement.sql, statement.params as never[]);
    return id;
  }

  /** The write family-svc's accept-invite sends: the account onto a PENDING invitation. */
  async function accept(tx: TransactionSql, role: Role, id: string, userId: string): Promise<void> {
    const table = role.drizzleTable as typeof learnerTeachers;
    const set =
      role.table === "learner_teachers"
        ? { teacherUserId: userId, status: "ACCEPTED", acceptedAt: new Date() }
        : { caregiverUserId: userId, status: "ACCEPTED", acceptedAt: new Date() };
    const statement = drizzle(sql)
      .update(table)
      .set(set as never)
      .where(and(eq(table.id, id), eq(table.status, "PENDING")))
      .toSQL();
    await tx.unsafe(statement.sql, statement.params as never[]);
  }

  async function setStatus(tx: TransactionSql, role: Role, id: string, status: string): Promise<void> {
    await tx.unsafe(`UPDATE "${role.table}" SET status = $1 WHERE id = $2`, [status, id]);
  }

  async function statuses(tx: TransactionSql, role: Role, learnerId: string): Promise<(string | null)[]> {
    const rows = await tx.unsafe<{ status: string | null }[]>(
      `SELECT status FROM "${role.table}" WHERE learner_id = $1 ORDER BY status NULLS LAST`,
      [learnerId],
    );
    return rows.map((r) => r.status);
  }

  /** Ids for one family. The private copies carry no foreign keys, so the ids need no rows behind them. */
  const family = () => ({ tenantId: randomUUID(), learnerId: randomUUID(), invitedBy: randomUUID() });

  describe.each(ROLES)("$table", (role) => {
    const oldPending = `${role.table}_pending_email_uq`;
    const oldCompound = `${role.table}_compound_idx`;
    const livePending = `${role.table}_live_pending_email_uq`;
    const liveAccount = `${role.table}_live_account_uq`;

    it("production shape: a second invitation to a removed address is refused, as staging logged it", async () => {
      await rolledBack(sql, async (tx) => {
        await privateTables(tx, "production");
        const fam = family();
        const removed = await invite(tx, role, { ...fam, email: "sam@example.test" });
        await setStatus(tx, role, removed, "REVOKED");

        const refused = await pgError(tx, (sp) => invite(sp, role, { ...fam, email: "sam@example.test" }));
        expect(refused.code).toBe("23505");
        expect(refused.constraint_name).toBe(oldPending);
        expect(refused.message).toBe(`duplicate key value violates unique constraint "${oldPending}"`);
        // A declined invitation is refused the same way.
        const declined = await invite(tx, role, { ...fam, email: "dee@example.test" });
        await setStatus(tx, role, declined, "DECLINED");
        expect((await pgError(tx, (sp) => invite(sp, role, { ...fam, email: "Dee@Example.test" }))).constraint_name).toBe(
          oldPending,
        );
      });
    });

    it("production shape: a removed account cannot be seated again, by auto-accept or by accepting", async () => {
      await rolledBack(sql, async (tx) => {
        await privateTables(tx, "production");
        const fam = family();
        const account = randomUUID();
        const removed = await invite(tx, role, { ...fam, email: "pat@example.test", userId: account });
        await setStatus(tx, role, removed, "REVOKED");

        // Invited again while the account qualifies for auto-accept.
        const auto = await pgError(tx, (sp) => invite(sp, role, { ...fam, email: "pat@example.test", userId: account }));
        expect(auto.code).toBe("23505");
        expect(auto.constraint_name).toBe(oldCompound);

        // Invited again as an ordinary invitation: the insert goes through
        // (the removed row has an account, so it is outside the pending-email
        // index) and the accept that writes the account is refused.
        const pending = await invite(tx, role, { ...fam, email: "pat@example.test" });
        const accepting = await pgError(tx, (sp) => accept(sp, role, pending, account));
        expect(accepting.code).toBe("23505");
        expect(accepting.constraint_name).toBe(oldCompound);
      });
    });

    it("after 0414 on the production shape both writes go through, beside every kind of ended row", async () => {
      await rolledBack(sql, async (tx) => {
        await privateTables(tx, "production");
        const fam = family();
        const autoFam = family();
        const account = randomUUID();
        const autoAccount = randomUUID();
        // Rows that exist when the migration runs.
        const removedInvitation = await invite(tx, role, { ...fam, email: "sam@example.test" });
        await setStatus(tx, role, removedInvitation, "REVOKED");
        const removedSeat = await invite(tx, role, { ...fam, email: "pat@example.test", userId: account });
        await setStatus(tx, role, removedSeat, "REVOKED");
        const removedAutoSeat = await invite(tx, role, { ...autoFam, email: "ann@example.test", userId: autoAccount });
        await setStatus(tx, role, removedAutoSeat, "REVOKED");

        await run(tx, UP);

        // The staging journey: invite the removed address again.
        await invite(tx, role, { ...fam, email: "sam@example.test" });
        // The removed account: an ordinary invitation, then its accept.
        const pending = await invite(tx, role, { ...fam, email: "pat@example.test" });
        await accept(tx, role, pending, account);
        // The removed account, seated at once by auto-accept.
        await invite(tx, role, { ...autoFam, email: "ann@example.test", userId: autoAccount });
        expect(await statuses(tx, role, fam.learnerId)).toEqual(["ACCEPTED", "PENDING", "REVOKED", "REVOKED"]);
        expect(await statuses(tx, role, autoFam.learnerId)).toEqual(["ACCEPTED", "REVOKED"]);

        // Declined, cancelled and expired invitations release the address too.
        const ended = family();
        for (const status of ["DECLINED", "CANCELLED", "EXPIRED"]) {
          const id = await invite(tx, role, { ...ended, email: "dee@example.test" });
          await setStatus(tx, role, id, status);
        }
        await invite(tx, role, { ...ended, email: "dee@example.test" });
        expect(await statuses(tx, role, ended.learnerId)).toEqual(["CANCELLED", "DECLINED", "EXPIRED", "PENDING"]);

        // A row without a status (the real column allows it) is not a live
        // seat: it neither blocks nor is blocked.
        const noStatus = family();
        await invite(tx, role, { ...noStatus, email: "nia@example.test", status: null });
        await invite(tx, role, { ...noStatus, email: "nia@example.test", status: null });
        await invite(tx, role, { ...noStatus, email: "nia@example.test" });
        expect(await statuses(tx, role, noStatus.learnerId)).toEqual(["PENDING", null, null]);
      });
    });

    it("after 0414 two live rows for one address, or for one account, are still refused", async () => {
      await rolledBack(sql, async (tx) => {
        await privateTables(tx, "production");
        await run(tx, UP);
        const fam = family();
        const account = randomUUID();

        // One live invitation per address, whatever the letter case.
        await invite(tx, role, { ...fam, email: "sam@example.test" });
        const second = await pgError(tx, (sp) => invite(sp, role, { ...fam, email: "Sam@Example.test" }));
        expect(second.code).toBe("23505");
        expect(second.constraint_name).toBe(livePending);
        // Every live status holds the address.
        for (const status of ["ACCEPTED", "ACTIVE", "SUSPENDED"]) {
          const other = family();
          await invite(tx, role, { ...other, email: "sam@example.test", status });
          expect((await pgError(tx, (sp) => invite(sp, role, { ...other, email: "sam@example.test" }))).constraint_name).toBe(
            livePending,
          );
        }

        // One live seat per account: a second insert, and an accept onto a
        // second invitation sent to another address of the same person.
        await invite(tx, role, { ...fam, email: "pat@example.test", userId: account });
        const twice = await pgError(tx, (sp) => invite(sp, role, { ...fam, email: "pat@example.test", userId: account }));
        expect(twice.constraint_name).toBe(liveAccount);
        const alias = await invite(tx, role, { ...fam, email: "pat.alias@example.test" });
        expect((await pgError(tx, (sp) => accept(sp, role, alias, account))).constraint_name).toBe(liveAccount);
        for (const status of ["ACTIVE", "SUSPENDED", "PENDING"]) {
          const other = family();
          await invite(tx, role, { ...other, email: "pat@example.test", userId: account, status });
          expect(
            (await pgError(tx, (sp) => invite(sp, role, { ...other, email: "pat@example.test", userId: account }))).constraint_name,
          ).toBe(liveAccount);
        }

        // An ended row cannot be made live again beside a live one.
        const reopen = family();
        const lapsed = await invite(tx, role, { ...reopen, email: "dee@example.test" });
        await setStatus(tx, role, lapsed, "EXPIRED");
        await invite(tx, role, { ...reopen, email: "dee@example.test" });
        expect((await pgError(tx, (sp) => setStatus(sp, role, lapsed, "PENDING"))).constraint_name).toBe(livePending);

        // Another learner, and another address, are unaffected.
        await invite(tx, role, { ...family(), email: "sam@example.test" });
        await invite(tx, role, { ...fam, email: "someone.else@example.test" });
      });
    });

    it("leaves exactly the expected indexes on the production shape, and a second run changes nothing", async () => {
      await rolledBack(sql, async (tx) => {
        const schema = await privateTables(tx, "production");
        await run(tx, UP);
        const after = await indexes(tx, schema, role.table);
        expect(after).toEqual(expectedIndexes(schema, role, "production"));
        expect(after.join("\n")).not.toContain(oldPending);
        expect(after.join("\n")).not.toContain(oldCompound);
        await run(tx, UP);
        expect(await indexes(tx, schema, role.table)).toEqual(after);
      });
    });

    it("builds the same indexes on a database that never had the old ones, and a second run changes nothing", async () => {
      await rolledBack(sql, async (tx) => {
        const schema = await privateTables(tx, "migrations");
        const fam = family();
        // Before 0414 such a database refuses nothing: two live rows go in.
        const first = await invite(tx, role, { ...fam, email: "sam@example.test" });
        const twin = await invite(tx, role, { ...fam, email: "sam@example.test" });
        await setStatus(tx, role, twin, "REVOKED");

        await run(tx, UP);
        const after = await indexes(tx, schema, role.table);
        expect(after).toEqual(expectedIndexes(schema, role, "migrations"));
        await run(tx, UP);
        expect(await indexes(tx, schema, role.table)).toEqual(after);

        // The same behaviour as on the production shape.
        expect((await pgError(tx, (sp) => invite(sp, role, { ...fam, email: "sam@example.test" }))).constraint_name).toBe(
          livePending,
        );
        await setStatus(tx, role, first, "REVOKED");
        await invite(tx, role, { ...fam, email: "sam@example.test" });
        expect(await statuses(tx, role, fam.learnerId)).toEqual(["PENDING", "REVOKED", "REVOKED"]);
      });
    });

    it("stops on live duplicates that already exist, naming the table and the counts and changing nothing", async () => {
      await rolledBack(sql, async (tx) => {
        const schema = await privateTables(tx, "migrations");
        const before = await indexes(tx, schema, role.table);
        const a = family();
        const b = family();
        const account = randomUUID();
        // Two addresses with too many live invitations (three and two rows),
        // and one account seated twice.
        const surplus = [
          await invite(tx, role, { ...a, email: "dup.one@example.test" }),
          await invite(tx, role, { ...a, email: "Dup.One@example.test" }),
          await invite(tx, role, { ...b, email: "dup.two@example.test" }),
          await invite(tx, role, { ...a, email: "seated@example.test", userId: account }),
        ];
        await invite(tx, role, { ...a, email: "dup.one@example.test" });
        await invite(tx, role, { ...b, email: "dup.two@example.test" });
        await invite(tx, role, { ...a, email: "seated@example.test", userId: account, status: "SUSPENDED" });
        const rowsBefore = await tx.unsafe(`SELECT id, status FROM "${role.table}" ORDER BY id`);

        const refused = await pgError(tx, (sp) => run(sp, UP));
        expect(refused.message).toContain("0414_team_seat_unique_live_only: live team seats are not unique");
        expect(refused.message).toContain(
          `${role.table}: 2 learner and address pair(s) hold more than one live invitation without an account (3 row(s) too many).`,
        );
        expect(refused.message).toContain(
          `${role.table}: 1 learner and account pair(s) hold more than one live seat (1 row(s) too many).`,
        );
        // The other table has no duplicates and is not named.
        const other = ROLES.find((r) => r.table !== role.table)!.table;
        expect(refused.message).not.toContain(`${other}:`);
        // No address, in any part of the error.
        const printed = `${refused.message}\n${refused.hint ?? ""}\n${refused.detail ?? ""}`;
        expect(printed).not.toMatch(/example\.test/i);
        expect(refused.hint).toContain("Nothing was changed.");
        // Nothing changed: the same rows, the same indexes.
        expect(await tx.unsafe(`SELECT id, status FROM "${role.table}" ORDER BY id`)).toEqual(rowsBefore);
        expect(await indexes(tx, schema, role.table)).toEqual(before);

        // Once one live seat is left in each group, 0414 applies.
        for (const id of surplus) await setStatus(tx, role, id, "REVOKED");
        await run(tx, UP);
        expect(await indexes(tx, schema, role.table)).toEqual(expectedIndexes(schema, role, "migrations"));
      });
    });

    it("the down drops what 0414 built and nothing else, and 0414 applies again", async () => {
      await rolledBack(sql, async (tx) => {
        const schema = await privateTables(tx, "production");
        const fam = family();
        const removed = await invite(tx, role, { ...fam, email: "sam@example.test" });
        await setStatus(tx, role, removed, "REVOKED");
        await run(tx, UP);
        await invite(tx, role, { ...fam, email: "sam@example.test" });

        await run(tx, DOWN);
        const kept = expectedIndexes(schema, role, "production").filter(
          (def) => !def.includes("_live_") && !def.includes(` idx_${role.table}_learner `),
        );
        expect(await indexes(tx, schema, role.table)).toEqual(kept);
        expect(await statuses(tx, role, fam.learnerId)).toEqual(["PENDING", "REVOKED"]);

        await run(tx, UP);
        expect(await indexes(tx, schema, role.table)).toEqual(expectedIndexes(schema, role, "production"));
      });
    });

    it("on the tables the journal migrated: a removed address can be invited again, two live rows cannot", async () => {
      await rolledBack(sql, async (tx) => {
        const [tenant] = await tx`INSERT INTO tenants (name) VALUES (${`mig-0414-${randomUUID()}`}) RETURNING id`;
        const user = async (name: string, userRole: string) =>
          (await tx`INSERT INTO users (tenant_id, name, role) VALUES (${tenant!.id}, ${name}, ${userRole}) RETURNING id`)[0]!
            .id as string;
        const parent = await user("Parent", "PARENT");
        const kid = await user("Kid", "LEARNER");
        const account = await user("Invitee", role.table === "learner_teachers" ? "TEACHER" : "CAREGIVER");
        const [learner] = await tx`
          INSERT INTO learners (tenant_id, user_id, parent_id, name) VALUES (${tenant!.id}, ${kid}, ${parent}, 'Kid')
          RETURNING id`;
        const fam = { tenantId: tenant!.id as string, learnerId: learner!.id as string, invitedBy: parent };
        const email = `removed-${randomUUID()}@example.test`;

        // Invite, remove, invite again, accept, remove, invite again.
        const first = await invite(tx, role, { ...fam, email });
        expect((await pgError(tx, (sp) => invite(sp, role, { ...fam, email: email.toUpperCase() }))).constraint_name).toBe(
          livePending,
        );
        await setStatus(tx, role, first, "REVOKED");
        const second = await invite(tx, role, { ...fam, email });
        await accept(tx, role, second, account);
        expect((await pgError(tx, (sp) => invite(sp, role, { ...fam, email, userId: account }))).constraint_name).toBe(
          liveAccount,
        );
        await setStatus(tx, role, second, "REVOKED");
        await invite(tx, role, { ...fam, email, userId: account });
        expect(await statuses(tx, role, fam.learnerId)).toEqual(["ACCEPTED", "REVOKED", "REVOKED"]);
      });
    });
  });

  it("the tables the journal migrated carry exactly the expected indexes, and 0414 run again changes nothing", async () => {
    await rolledBack(sql, async (tx) => {
      for (const role of ROLES) {
        expect(await indexes(tx, "public", role.table)).toEqual(expectedIndexes("public", role, "migrations"));
      }
      await run(tx, UP);
      for (const role of ROLES) {
        expect(await indexes(tx, "public", role.table)).toEqual(expectedIndexes("public", role, "migrations"));
      }
    });
  });

  it("the drizzle schema declares the indexes 0414 builds, with the migration's own predicates", async () => {
    const dialect = new PgDialect();
    const migrationText = UP.replace(/\s+/g, " ");
    for (const role of ROLES) {
      const declared = getTableConfig(role.drizzleTable).indexes.map((index) => ({
        name: index.config.name!,
        unique: index.config.unique,
        where: index.config.where ? dialect.sqlToQuery(index.config.where).sql : null,
      }));
      const inDatabase = (
        await sql<{ indexname: string; indexdef: string }[]>`
          SELECT indexname, indexdef FROM pg_indexes
           WHERE schemaname = 'public' AND tablename = ${role.table} AND indexname <> ${`${role.table}_pkey`}`
      ).map((r) => ({ name: r.indexname, unique: r.indexdef.startsWith("CREATE UNIQUE INDEX") }));
      const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

      expect(declared.map(({ name, unique }) => ({ name, unique })).sort(byName)).toEqual(inDatabase.sort(byName));
      const partial = declared.filter((index) => index.where);
      expect(partial.map((index) => index.name).sort()).toEqual(
        [`${role.table}_live_account_uq`, `${role.table}_live_pending_email_uq`].sort(),
      );
      for (const index of partial) {
        // The declared predicate is, word for word, the one in the migration.
        expect(migrationText).toContain(`"${index.name}" ON "${role.table}"`);
        expect(migrationText).toContain(`WHERE ${index.where}`);
      }
    }
  });
});
