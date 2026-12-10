import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { migrateWeb, validateWebHistory } from "../../../../apps/web/src/server/db/migrate-web.mjs";
import { REPO_ROOT, truncatedJournalFolder } from "../lib/cycle-lib.mjs";

const web = path.join(REPO_ROOT, "apps/web");
const req = createRequire(path.join(web, "package.json"));
const fromWeb = (id) => import(pathToFileURL(req.resolve(id)).href);
const { PGlite } = await fromWeb("@electric-sql/pglite");
const { drizzle } = await fromWeb("drizzle-orm/pglite");
const { migrate } = await fromWeb("drizzle-orm/pglite/migrator");
const { readMigrationFiles } = await fromWeb("drizzle-orm/migrator");
const folder = path.join(web, "src/server/db/migrations");
const files = readMigrationFiles({ migrationsFolder: folder });

// Pin the failing split even after new migrations move both CI windows.
// Let stock Drizzle reproduce the bad state. Never manufacture ledger rows.
test("web upgrade repairs only 0052 and preserves a complete journal", async (t) => {
  const baseline = truncatedJournalFolder(folder, 52);
  const head = truncatedJournalFolder(folder, 77);
  t.after(() => {
    for (const dir of [baseline, head]) fs.rmSync(dir, { recursive: true, force: true });
  });

  async function fresh(t) {
    const client = new PGlite();
    t.after(() => client.close());
    const db = drizzle(client);
    const read = async (statement) => (await client.query(statement)).rows;
    const ledger = () =>
      read("SELECT id, created_at, hash FROM drizzle.__drizzle_migrations ORDER BY id");
    const upgrade = () => migrateWeb(db, head, migrate);
    return { client, db, read, ledger, upgrade };
  }

  for (const start of ["clean", "52 applied", "76 applied with gap"]) {
    await t.test(start, async (t) => {
      const { db, read, ledger, upgrade } = await fresh(t);
      if (start !== "clean") {
        await migrate(db, { migrationsFolder: baseline });
        assert.equal((await ledger()).length, 52);
      }
      if (start === "76 applied with gap") {
        await migrate(db, { migrationsFolder: head });
        assert.equal((await ledger()).length, 76);
        const [before] = await read("SELECT to_regclass('product_analytics_events') AS relation");
        assert.equal(before.relation, null);
      }
      await upgrade();
      const complete = await ledger();
      assert.equal(complete.length, 77);
      assert.equal(validateWebHistory(files.slice(0, 77), complete).size, 77);
      await read("SELECT id, session_id, idempotency_key FROM product_analytics_events LIMIT 0");
      await read("SELECT name, variants FROM analytics_experiments LIMIT 0");
      await read("SELECT experiment_id, variant FROM analytics_experiment_assignments LIMIT 0");
      await upgrade();
      assert.deepEqual(await ledger(), complete);

      if (start !== "clean") return;
      // Exercise corruption purely in memory, preserving the real test database.
      const verify = (rows) => validateWebHistory(files.slice(0, 77), rows);
      assert.throws(() => verify(complete.slice(1)), /gap/);
      assert.throws(() => verify(complete.concat(complete[0])), /duplicate/);
      assert.throws(() => verify([{ ...complete[0], hash: "bad" }]), /checksum/);
    });
  }

  await t.test("an interrupted repair rolls back both SQL and bookkeeping", async (t) => {
    const { db, read, ledger, upgrade } = await fresh(t);
    await migrate(db, { migrationsFolder: baseline });
    const before = await ledger();
    const interrupted = {
      transaction: (work) =>
        db.transaction(async (tx) => {
          await work(tx);
          throw new Error("interrupted before commit");
        }),
    };
    await assert.rejects(migrateWeb(interrupted, head, migrate), /interrupted before commit/);
    assert.deepEqual(await ledger(), before);
    assert.equal(
      (await read("SELECT to_regclass('product_analytics_events') AS relation"))[0].relation,
      null,
    );
    await upgrade();
    assert.equal((await ledger()).length, 77);
  });

  await t.test("a pre-existing object blocks repair before any DDL", async (t) => {
    const { db, client, read, ledger, upgrade } = await fresh(t);
    await migrate(db, { migrationsFolder: baseline });
    const before = await ledger();
    await client.exec("CREATE VIEW analytics_experiments AS SELECT 1 AS unrelated");
    await assert.rejects(upgrade, /schema conflicts/);
    assert.deepEqual(await ledger(), before);
    assert.equal(
      (await read("SELECT to_regclass('product_analytics_events') AS relation"))[0].relation,
      null,
    );
  });
});
