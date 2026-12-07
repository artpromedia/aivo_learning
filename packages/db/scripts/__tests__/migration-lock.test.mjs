import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const cycleUrl = process.env.CYCLE_DB_URL;
const dbDir = fileURLToPath(new URL("../../", import.meta.url));

test("forward migrations hold the shared advisory lock until completion", { skip: !cycleUrl, timeout: 30000 }, async () => {
  const url = new URL(cycleUrl);
  assert.match(url.pathname, /mig_cycle/, "only a migration-cycle database may be used");
  const dbName = `aivo_mig_cycle_lock_${process.pid}`;
  const admin = postgres(cycleUrl, { max: 1 });
  let created = false;
  let db;
  let blocker;
  let release;
  let blocking;
  try {
    await admin.unsafe(`CREATE DATABASE "${dbName}"`);
    created = true;
    url.pathname = `/${dbName}`;
    db = postgres(url.toString(), { max: 1 });
    blocker = postgres(url.toString(), { max: 1 });
    await db`CREATE SCHEMA drizzle`;
    await db`CREATE TABLE drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`;
    await db`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('test', 9999999999999)`;

    const run = () => {
      const child = spawn(process.execPath, ["./node_modules/tsx/dist/cli.mjs", "src/migrate.ts"], {
        cwd: dbDir,
        env: {
          ...process.env,
          DATABASE_URL: url.toString(),
          ADVISORY_LOCK_KEY: "4242042042",
          STATEMENT_TIMEOUT_MS: "300000",
          LOCK_TIMEOUT_MS: "15000",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      let output = "";
      child.stdout.on("data", (chunk) => { output += chunk; });
      child.stderr.on("data", (chunk) => { output += chunk; });
      return new Promise((resolve, reject) => {
        child.on("error", reject);
        child.on("close", (code) => resolve({ code, output }));
      });
    };

    await db`SELECT pg_advisory_lock(4242042042)`;
    const refused = await run();
    assert.notEqual(refused.code, 0);
    assert.match(refused.output, /another migration runner holds advisory lock/);
    await db`SELECT pg_advisory_unlock(4242042042)`;

    let ready;
    const acquired = new Promise((resolve) => { ready = resolve; });
    const wait = new Promise((resolve) => { release = resolve; });
    blocking = blocker.begin(async (tx) => {
      await tx`LOCK TABLE drizzle.__drizzle_migrations IN ACCESS EXCLUSIVE MODE`;
      ready();
      await wait;
    });
    await acquired;
    const migration = run();
    let observed = false;
    for (let i = 0; i < 80; i++) {
      const [row] = await db`SELECT pg_try_advisory_lock(4242042042) AS got`;
      if (!row.got) { observed = true; break; }
      await db`SELECT pg_advisory_unlock(4242042042)`;
      await sleep(100);
    }
    release();
    await blocking;
    const completed = await migration;
    assert.ok(observed, "migration holds the lock while waiting for the journal");
    assert.equal(completed.code, 0, completed.output);
    const [row] = await db`SELECT pg_try_advisory_lock(4242042042) AS got`;
    assert.equal(row.got, true, "the lock is released on exit");
  } finally {
    release?.();
    if (blocking) await blocking;
    if (blocker) await blocker.end();
    if (db) await db.end();
    if (created) await admin.unsafe(`DROP DATABASE "${dbName}"`);
    await admin.end();
  }
});
