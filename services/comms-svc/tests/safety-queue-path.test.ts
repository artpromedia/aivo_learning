/**
 * X15: the Speech Buddy safety-queue file name used to be
 * `path.join(dir, `${correlationId}.json`)` with correlationId straight from
 * the request body, so an authenticated internal caller could write a file
 * outside the queue directory. X13 moved the queue into Postgres
 * (safety_hard_flag_queue, 0411), so the invariant is now stronger:
 *
 *   - the route writes nothing to the file system at all, whatever the id
 *     (SAFETY_QUEUE_DIR, which used to name the queue, points into a sandbox
 *     that must stay empty);
 *   - the id reaches the database only as a bound parameter, never inside
 *     the SQL text;
 *   - the flag is still queued with its id verbatim (a child-safety alert is
 *     never refused for its id).
 *
 * Runs without DATABASE_URL: a hard flag with no guardian and no moderator
 * never sends and never audits, it only writes the queue — here the Postgres
 * store over a recording fake database that renders each statement with
 * drizzle's own Postgres dialect.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PgDialect } from "drizzle-orm/pg-core";

const INTERNAL_TOKEN = "x15-safety-queue-internal-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;
const ROUTE = "/api/comms/internal/speech-buddy-safety";
const ENV_KEYS = ["NODE_ENV", "SAFETY_MODERATOR_EMAIL", "SAFETY_QUEUE_DIR", "SAFETY_HARD_FLAG_FAIL_FATAL"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

const dialect = new PgDialect();
const statements: Array<{ sql: string; params: unknown[] }> = [];

/** Only the queue store may touch this database; it records each statement. */
const recordingDb = {
  async execute(query: any) {
    statements.push(dialect.sqlToQuery(query));
    return { rows: [{ id: crypto.randomUUID() }] };
  },
};

let app: any;
let sandbox = "";
let queueDir = "";

before(async () => {
  sandbox = await mkdtemp(path.join(tmpdir(), "x15-sandbox-"));
  queueDir = path.join(sandbox, "a", "b", "queue");
  const { createPgSafetyQueueStore, setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  setSafetyQueueStore(createPgSafetyQueueStore(recordingDb));
  const unusedDb = new Proxy(
    {},
    {
      get() {
        throw new Error("this test path must not touch the route's database");
      },
    },
  );
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, unusedDb as any);
  await app.ready();
});

after(async () => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
  await app?.close();
  const { setSafetyQueueStore } = await import("../src/lib/safety-queue.js");
  setSafetyQueueStore(null);
  await rm(sandbox, { recursive: true, force: true });
});

function hardFlag(correlationId: string) {
  return {
    learnerIdHash: "0".repeat(64),
    category: "self_harm",
    severity: "hard",
    correlationId,
    ageBand: "8-10",
    raisedAt: "2026-11-15T00:00:00.000Z",
  };
}

async function postQueued(correlationId: string) {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.NODE_ENV = "production";
  process.env.SAFETY_QUEUE_DIR = queueDir;
  statements.length = 0;
  return app.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": INTERNAL_TOKEN },
    payload: hardFlag(correlationId),
  });
}

/** Every entry under the sandbox (files and directories), relative to it. */
async function sandboxEntries(): Promise<string[]> {
  return (await readdir(sandbox, { recursive: true })).map(String).sort();
}

function assertQueuedAsParameter(id: string) {
  const inserts = statements.filter((s) => /INSERT INTO safety_hard_flag_queue/.test(s.sql));
  assert.equal(inserts.length, 1, "exactly one queue insert");
  assert.ok(inserts[0]!.params.includes(id), "the original id is queued verbatim");
  assert.ok(!inserts[0]!.sql.includes(id), "…as a bound parameter, never in the SQL text");
}

for (const id of [
  `x15-${crypto.randomBytes(4).toString("hex")}`,
  "../escape",
  "../../escape",
  "../../../x15-escape",
  "a/../../escape",
  "..",
  "../",
  "x/y",
  "'); DROP TABLE safety_hard_flag_queue; --",
]) {
  test(`correlationId ${JSON.stringify(id)}: queued in the database, nothing written to the file system`, async () => {
    const res = await postQueued(id);
    assert.equal(res.statusCode, 202, res.body);
    assert.equal(res.json().status, "queued");
    assertQueuedAsParameter(id);
    assert.deepEqual(await sandboxEntries(), [], "the queue directory is never created or written");
  });
}

test("an absolute-path correlation id names no file anywhere", async () => {
  const target = path.join(sandbox, "absolute-target");
  const res = await postQueued(target);
  assert.equal(res.statusCode, 202, res.body);
  assertQueuedAsParameter(target);
  assert.deepEqual(await sandboxEntries(), []);
});

test("the file-queue helpers are gone from the module", async () => {
  const mod: Record<string, unknown> = await import("../src/lib/safety-queue.js");
  for (const name of ["safetyQueueFileName", "safetyQueueFilePath", "writeSafetyQueueEntry", "safetyQueueDir"]) {
    assert.equal(mod[name], undefined, name);
  }
});
