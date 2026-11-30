/**
 * DB-03 (web DB): Standalone web migration entry point, strictly read-only
 * verification with hash & schema-table drift detection, prior-data
 * preservation, lock serialization, and two production cold starts with zero
 * competing DDL.
 */
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { shouldRunRuntimeMigrations } from "../db/client";
import {
  WEB_ADVISORY_LOCK_KEY,
  defaultWebMigrationsDir,
  runWebMigrationsLocked,
  verifyWebSchemaReadOnly,
} from "../db/migrate";

describe("DB-03: web database migration entry point, verification, and cold-start safety", () => {
  it("keeps verification strictly read-only on an unmigrated DB, preserves prior data, and detects hash + table drift", async () => {
    const pg = new PGlite();
    const migrationsFolder = defaultWebMigrationsDir();
    try {
      // 1. Pre-existing non-managed user data (simulates prior data in DB before verification/migration).
      await pg.exec(`
        CREATE TABLE prior_customer_notes (
          id TEXT PRIMARY KEY,
          note TEXT NOT NULL
        );
        INSERT INTO prior_customer_notes (id, note) VALUES ('keep-1', 'must survive migration');
      `);

      // 2. Read-only verification on unmigrated DB fails closed WITHOUT creating drizzle schema/table.
      const before = await verifyWebSchemaReadOnly(pg, migrationsFolder);
      expect(before.clean).toBe(false);
      expect(before.tableExists).toBe(false);
      const schemaCheck = await pg.query(
        `SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'drizzle'`,
      );
      expect(schemaCheck.rows).toHaveLength(0);

      // 3. Apply web migrations and verify clean state + prior data preserved intact.
      const db = drizzle(pg);
      await migrate(db, { migrationsFolder });

      const clean = await verifyWebSchemaReadOnly(pg, migrationsFolder);
      expect(clean.clean).toBe(true);
      expect(clean.tableExists).toBe(true);
      expect(clean.pending).toEqual([]);
      expect(clean.hashMismatches).toEqual([]);
      expect(clean.missingTables).toEqual([]);

      const priorRows = await pg.query(`SELECT id, note FROM prior_customer_notes`);
      expect(priorRows.rows).toEqual([{ id: "keep-1", note: "must survive migration" }]);

      // 4. Drift detection — tampered hash in drizzle.__drizzle_migrations fails closed.
      const firstRow = await pg.query(
        `SELECT id, hash FROM drizzle.__drizzle_migrations ORDER BY created_at LIMIT 1`,
      );
      const origHash = (firstRow.rows[0] as { id: number; hash: string }).hash;
      const origId = (firstRow.rows[0] as { id: number }).id;
      await pg.query(`UPDATE drizzle.__drizzle_migrations SET hash = 'tampered-hash' WHERE id = $1`, [origId]);

      const hashDrift = await verifyWebSchemaReadOnly(pg, migrationsFolder);
      expect(hashDrift.clean).toBe(false);
      expect(hashDrift.hashMismatches.length).toBe(1);
      expect(hashDrift.reasons.join(" ")).toMatch(/hash/i);

      // Restore hash so we can test table drift independently.
      await pg.query(`UPDATE drizzle.__drizzle_migrations SET hash = $1 WHERE id = $2`, [origHash, origId]);
      expect((await verifyWebSchemaReadOnly(pg, migrationsFolder)).clean).toBe(true);

      // 5. Drift detection — dropped journaled table fails closed even with intact journal rows.
      await pg.exec(`DROP TABLE IF EXISTS assessment_sync_outbox CASCADE`);
      const tableDrift = await verifyWebSchemaReadOnly(pg, migrationsFolder);
      expect(tableDrift.clean).toBe(false);
      expect(tableDrift.missingTables).toContain("assessment_sync_outbox");
      expect(tableDrift.reasons.join(" ")).toMatch(/missing web schema table/i);
    } finally {
      await pg.close();
    }
  });

  it("serializes concurrent web migrations on the executing connection's advisory lock and applies session timeouts", async () => {
    const heldLocks = new Map<string, number>();
    const ops: Array<{ connId: number; text: string }> = [];
    let seq = 1;

    function makeConn() {
      const connId = seq++;
      const fn: any = async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const text = strings.reduce((acc, s, i) => acc + s + (i < values.length ? String(values[i]) : ""), "");
        ops.push({ connId, text: text.trim() });
        if (text.includes("pg_try_advisory_lock")) {
          const key = String(values[0]);
          if (heldLocks.has(key) && heldLocks.get(key) !== connId) return [{ locked: false }];
          heldLocks.set(key, connId);
          return [{ locked: true }];
        }
        if (text.includes("pg_advisory_unlock")) {
          const key = String(values[0]);
          if (heldLocks.get(key) === connId) heldLocks.delete(key);
          return [{ pg_advisory_unlock: true }];
        }
        return [];
      };
      fn.unsafe = async (q: string) => {
        ops.push({ connId, text: q.trim() });
        return [];
      };
      fn.reserve = async () => fn;
      fn.release = () => {};
      fn.end = async () => {};
      fn.options = { parsers: {}, serializers: {} };
      return { fn, connId };
    }

    const c1 = makeConn();
    const c2 = makeConn();
    let finishFirst!: () => void;
    const waitFinish = new Promise<void>((r) => {
      finishFirst = r;
    });
    let markStarted!: () => void;
    const waitStarted = new Promise<void>((r) => {
      markStarted = r;
    });

    const run1 = runWebMigrationsLocked({
      client: c1.fn,
      advisoryLockKey: WEB_ADVISORY_LOCK_KEY,
      lockTimeoutMs: 11_000,
      statementTimeoutMs: 240_000,
      skipVerify: true,
      migrateFn: async () => {
        ops.push({ connId: c1.connId, text: "migrate" });
        expect(heldLocks.get(WEB_ADVISORY_LOCK_KEY.toString())).toBe(c1.connId);
        markStarted();
        await waitFinish;
      },
    });

    await waitStarted;

    // Second concurrent web migration runner fails closed immediately.
    await expect(
      runWebMigrationsLocked({
        client: c2.fn,
        advisoryLockKey: WEB_ADVISORY_LOCK_KEY,
        skipVerify: true,
        migrateFn: async () => {
          throw new Error("second runner must not execute migrate");
        },
      }),
    ).rejects.toThrow(/holds advisory lock 4242042043/);

    finishFirst();
    await run1;
    expect(heldLocks.size).toBe(0);

    const c1Texts = ops.filter((o) => o.connId === c1.connId).map((o) => o.text);
    expect(c1Texts).toContain("SET lock_timeout = '11000ms'");
    expect(c1Texts).toContain("SET statement_timeout = '240000ms'");
    expect(c1Texts.indexOf("SET lock_timeout = '11000ms'")).toBeLessThan(c1Texts.indexOf("migrate"));
  });

  it("disables competing runtime DDL on staging/production cold starts and lets two concurrent cold starts verify read-only", async () => {
    // 1. Policy checks: production and staging with DATABASE_URL default to read-only verification (no runtime DDL).
    expect(
      shouldRunRuntimeMigrations({ NODE_ENV: "production", DATABASE_URL: "postgres://prod/web" }),
    ).toBe(false);
    expect(
      shouldRunRuntimeMigrations({ NODE_ENV: "staging", DATABASE_URL: "postgres://staging/web" }),
    ).toBe(false);
    expect(
      shouldRunRuntimeMigrations({ NODE_ENV: "development", DATABASE_URL: "postgres://localhost/web" }),
    ).toBe(true);
    expect(
      shouldRunRuntimeMigrations({
        NODE_ENV: "staging",
        DATABASE_URL: "postgres://staging/web",
        AIVO_WEB_AUTO_MIGRATE: "1",
      }),
    ).toBe(true);

    // 2. Two concurrent cold starts on an already-migrated web DB execute ZERO DDL statements.
    const pg = new PGlite();
    const migrationsFolder = defaultWebMigrationsDir();
    try {
      await migrate(drizzle(pg), { migrationsFolder });

      const executedSql: string[] = [];
      const spyClient = {
        async query(sqlText: string) {
          executedSql.push(sqlText);
          return pg.query(sqlText);
        },
      };

      const [boot1, boot2] = await Promise.all([
        verifyWebSchemaReadOnly(spyClient, migrationsFolder),
        verifyWebSchemaReadOnly(spyClient, migrationsFolder),
      ]);

      expect(boot1.clean).toBe(true);
      expect(boot2.clean).toBe(true);
      expect(executedSql.length).toBeGreaterThan(0);
      for (const q of executedSql) {
        expect(q).not.toMatch(/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE)\b/i);
      }
    } finally {
      await pg.close();
    }
  });
});
