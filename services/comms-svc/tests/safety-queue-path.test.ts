/**
 * X15: the Speech Buddy safety-queue file name used to be
 * `path.join(dir, `${correlationId}.json`)` with correlationId straight from
 * the request body, so an authenticated internal caller could write a file
 * outside the queue directory. The name is now the id itself only when it is
 * a plain token, and a SHA-256-derived name otherwise; the flag is still
 * queued (a child-safety alert is never refused for its id).
 *
 * Runs without DATABASE_URL: a hard flag with no guardian and no moderator
 * never sends and never audits, it only writes the queue file.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const INTERNAL_TOKEN = "x15-safety-queue-internal-token";
process.env.INTERNAL_SERVICE_TOKEN = INTERNAL_TOKEN;
const ROUTE = "/api/comms/internal/speech-buddy-safety";
const ENV_KEYS = ["NODE_ENV", "SAFETY_MODERATOR_EMAIL", "SAFETY_QUEUE_DIR", "SAFETY_HARD_FLAG_FAIL_FATAL"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

let app: any;
let sandbox = "";
let queueDir = "";

const unusedDb = new Proxy(
  {},
  {
    get() {
      throw new Error("this test path must not touch the database");
    },
  },
);

before(async () => {
  sandbox = await mkdtemp(path.join(tmpdir(), "x15-sandbox-"));
  queueDir = path.join(sandbox, "a", "b", "queue");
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
  return app.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": INTERNAL_TOKEN },
    payload: hardFlag(correlationId),
  });
}

async function exists(p: string): Promise<boolean> {
  return stat(p).then(
    () => true,
    () => false,
  );
}

/** Every file under the sandbox, relative to it. */
async function sandboxFiles(): Promise<string[]> {
  const entries = await readdir(sandbox, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => path.relative(sandbox, path.join((e as any).parentPath ?? (e as any).path, e.name)))
    .sort();
}

test("a plain correlation id keeps its own file name", async () => {
  const id = `x15-${crypto.randomBytes(4).toString("hex")}`;
  const res = await postQueued(id);
  assert.equal(res.statusCode, 202, res.body);
  const entry = JSON.parse(await readFile(path.join(queueDir, `${id}.json`), "utf8"));
  assert.equal(entry.correlationId, id);
});

for (const hostile of ["../escape", "../../escape", "../../../x15-escape", "a/../../escape", "..", "../", "x/y"]) {
  test(`correlationId ${JSON.stringify(hostile)} cannot leave the queue directory; the flag is still queued`, async () => {
    const before = await sandboxFiles();
    const res = await postQueued(hostile);
    assert.equal(res.statusCode, 202, res.body);
    const added = (await sandboxFiles()).filter((f) => !before.includes(f));
    assert.equal(added.length, 1, `exactly one queue file: ${JSON.stringify(added)}`);
    assert.equal(path.dirname(path.join(sandbox, added[0]!)), queueDir, `written inside the queue: ${added[0]}`);
    assert.match(path.basename(added[0]!), /^cid-sha256-[0-9a-f]{64}\.json$/);
    const entry = JSON.parse(await readFile(path.join(sandbox, added[0]!), "utf8"));
    assert.equal(entry.correlationId, hostile, "the original id is kept inside the entry");
    assert.equal(await exists(path.join(sandbox, "a", "b", "escape.json")), false);
    assert.equal(await exists(path.join(sandbox, "a", "escape.json")), false);
  });
}

test("an absolute-path correlation id cannot name a file outside the queue directory", async () => {
  const target = path.join(sandbox, "absolute-target");
  const res = await postQueued(target);
  assert.equal(res.statusCode, 202, res.body);
  assert.equal(await exists(`${target}.json`), false);
  const inQueue = await readdir(queueDir);
  const derived = inQueue.filter((f) => f.startsWith("cid-sha256-"));
  const entries = await Promise.all(derived.map(async (f) => JSON.parse(await readFile(path.join(queueDir, f), "utf8"))));
  assert.ok(entries.some((e) => e.correlationId === target));
});

test("the file-name helpers keep every name a direct child of the queue directory", async () => {
  const { safetyQueueFileName, safetyQueueFilePath } = await import("../src/lib/safety-queue.js");
  for (const id of ["../a", "/etc/passwd", "..\\..\\win", "a\u0000b", "", "x".repeat(129), ".", ".."]) {
    const name = safetyQueueFileName(id);
    assert.match(name, /^cid-sha256-[0-9a-f]{64}\.json$/, JSON.stringify(id));
    assert.equal(path.dirname(safetyQueueFilePath(queueDir, id)), path.resolve(queueDir));
  }
  assert.equal(safetyQueueFileName("abc_DEF-123"), "abc_DEF-123.json");
  assert.equal(safetyQueueFileName("x".repeat(128)), `${"x".repeat(128)}.json`);
  // Distinct hostile ids never collide on one file.
  assert.notEqual(safetyQueueFileName("../a"), safetyQueueFileName("../b"));
});
