import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDraftSession,
  createDraftTransport,
  draftScopeKey,
  DraftTransportError,
  ConcurrentDeviceDraft,
  invalidateActorDraftSessions,
  invalidateDraftSessions,
} from "../dist/draft-session.js";
const scope = {
  tenantId: "school-a",
  learnerId: "child-a",
  source: "district",
  cycleId: "round-a",
  requestId: "request-1",
  respondentId: "adult-1",
  role: "therapist",
  revision: 1,
};
const copy = (x) => structuredClone(x);
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};
const tick = () => new Promise((r) => setTimeout(r, 0));
function device() {
  const rows = new Map();
  return {
    rows,
    fail: false,
    async read(s) {
      return copy(rows.get(draftScopeKey(s)) ?? null);
    },
    async write(s, d) {
      if (this.fail) throw Error("disk");
      rows.set(draftScopeKey(s), copy(d));
    },
    async remove(s) {
      rows.delete(draftScopeKey(s));
    },
    async clearOwner(t, a) {
      invalidateDraftSessions(this, t, a);
      for (const [k] of rows) {
        const [tenant, , , , , actor] = JSON.parse(k);
        if (tenant === t && actor === a) rows.delete(k);
      }
    },
  };
}
function server() {
  const rows = new Map();
  return {
    rows,
    failure: null,
    beforeWrite: null,
    loseResponse: false,
    async read(s) {
      if (this.failure) throw new DraftTransportError(this.failure);
      return copy(
        rows.get(draftScopeKey(s)) ?? {
          scope: s,
          version: 0,
          savedAt: null,
          cells: {},
          cursor: null,
        },
      );
    },
    async write(s, d) {
      if (this.beforeWrite) await this.beforeWrite();
      const old = await this.read(s);
      if (old.version !== d.expectedVersion)
        throw new DraftTransportError("conflict", old);
      const value = {
        scope: copy(s),
        version: old.version + 1,
        cells: copy(d.cells),
        cursor: d.cursor,
        savedAt: new Date().toISOString(),
      };
      rows.set(draftScopeKey(s), value);
      if (this.loseResponse) {
        this.loseResponse = false;
        throw Error("lost ack");
      }
      return copy(value);
    },
  };
}
const start = async (d, net, s = scope) => {
  const x = createDraftSession(s, d, net, 60000);
  await x.open();
  return x;
};
test("edit and exact cursor survive offline exit and app remount; another device gets acknowledged edits only", async () => {
  const a = device(),
    b = device(),
    net = server(),
    one = await start(a, net);
  one.setOnline(false);
  one.setAnswer("STR-01", { v: ["building"], example: "Bikes" });
  one.setCursor("EF-01");
  assert(await one.saveAndExit());
  assert.equal(one.getSnapshot().status, "saved-device");
  one.dispose();
  await tick();
  const two = await start(b, net);
  assert.equal(two.getSnapshot().cursor, null);
  two.dispose();
  const restored = await start(a, net);
  assert.deepEqual(restored.getSnapshot().cells["STR-01"].v, ["building"]);
  assert.equal(restored.getSnapshot().cursor, "EF-01");
  assert(await restored.flush());
  const next = await start(b, net);
  assert.equal(next.getSnapshot().cursor, "EF-01");
  assert.equal(next.getSnapshot().cells["STR-01"].example, "Bikes");
  next.dispose();
  restored.dispose();
});
test("rapid edits during a slow ack cannot disappear or be mislabelled as synced", async () => {
  const d = device(),
    net = server(),
    x = await start(d, net),
    block = deferred(),
    begun = deferred();
  net.beforeWrite = () => {
    begun.resolve();
    return block.promise;
  };
  x.setAnswer("q", { v: "a" });
  const f = x.flush();
  await begun.promise;
  for (let i = 0; i < 80; i++) x.setAnswer("q", { v: "word-" + i });
  x.setCursor("q-next");
  assert.equal(x.getSnapshot().dirty, true);
  net.beforeWrite = null;
  block.resolve();
  assert(await f);
  assert.equal((await net.read(scope)).cells.q.v, "word-79");
  assert.equal((await net.read(scope)).cursor, "q-next");
  x.dispose();
});
test("separate device changes merge; conflicting fields are visible only to the author and require a choice", async () => {
  const a = device(),
    b = device(),
    net = server(),
    one = await start(a, net),
    two = await start(b, net);
  one.setAnswer("home", { v: "one" });
  two.setAnswer("school", { v: "two" });
  assert(await one.flush());
  assert(await two.flush());
  assert.deepEqual(Object.keys((await net.read(scope)).cells).sort(), [
    "home",
    "school",
  ]);
  one.setAnswer("home", { v: "A" });
  two.setAnswer("home", { v: "B" });
  assert(await one.flush());
  assert.equal(await two.flush(), false);
  assert.deepEqual(two.getSnapshot().conflictKeys, ["home"]);
  assert.deepEqual(two.getSnapshot().conflictRemote, { home: { v: "A" } });
  assert.equal(two.getSnapshot().cells.home.v, "B");
  assert(await two.resolve("server"));
  assert.equal((await net.read(scope)).cells.home.v, "A");
  assert.equal(two.getSnapshot().conflictRemote, undefined);
  one.dispose();
  two.dispose();
});
test("lost ack retries do not create another server version; own conflicting edit can be selected", async () => {
  const net = server(),
    a = await start(device(), net),
    b = await start(device(), net);
  net.loseResponse = true;
  a.setAnswer("x", { v: "A" });
  assert.equal(await a.flush(), false);
  assert.equal((await net.read(scope)).version, 1);
  assert(await a.retry());
  assert.equal((await net.read(scope)).version, 1);
  b.setAnswer("x", { v: "B" });
  assert.equal(await b.flush(), false);
  assert(await b.resolve("local"));
  assert.equal((await net.read(scope)).cells.x.v, "B");
  a.dispose();
  b.dispose();
});
test("device failure blocks exit and submit until a successful retry, while retaining the edit", async () => {
  const d = device(),
    net = server(),
    x = await start(d, net);
  d.fail = true;
  x.setAnswer("q", { v: "edited" });
  assert.equal(await x.saveAndExit(), false);
  assert.equal(x.getSnapshot().status, "device-error");
  assert.equal((await net.read(scope)).version, 0);
  assert.equal(x.getSnapshot().cells.q.v, "edited");
  d.fail = false;
  assert(await x.retry());
  assert.equal((await net.read(scope)).cells.q.v, "edited");
  x.dispose();
});
test("401 hides local answers and cursor; re-authentication restores own work, withdrawal erases drafts", async () => {
  const d = device(),
    net = server(),
    x = await start(d, net);
  x.setAnswer("q", { v: "sensitive" });
  x.setCursor("q");
  net.failure = "auth-required";
  assert.equal(await x.flush(), false);
  assert.equal(x.getSnapshot().status, "auth-required");
  assert.deepEqual(x.getSnapshot().cells, {});
  assert.equal(x.getSnapshot().cursor, null);
  net.failure = null;
  await x.open();
  assert.equal(x.getSnapshot().cells.q.v, "sensitive");
  net.failure = "revoked";
  assert.equal(await x.flush(), false);
  assert.equal(x.getSnapshot().status, "revoked");
  assert.deepEqual(x.getSnapshot().cells, {});
  assert.equal(d.rows.size, 0);
});
test("logout fences queued edits and late acknowledgements, preserves unrelated owners", async () => {
  const net = server(),
    d = device(),
    x = await start(d, net),
    other = await start(d, net, {
      ...scope,
      tenantId: "other",
      respondentId: "other-adult",
    });
  x.setAnswer("q", { v: "private" });
  await tick();
  const block = deferred(),
    begun = deferred();
  net.beforeWrite = () => {
    begun.resolve();
    return block.promise;
  };
  const f = x.flush();
  await begun.promise;
  await d.clearOwner(scope.tenantId, scope.respondentId);
  block.resolve();
  await f;
  assert.equal(x.getSnapshot().status, "revoked");
  assert.equal(x.getSnapshot().cursor, null);
  assert.equal(await d.read(scope), null);
  assert.notEqual(other.getSnapshot().status, "revoked");
  invalidateActorDraftSessions(d);
  assert.equal(other.getSnapshot().status, "revoked");
});
test("sibling, second adult, tenant, sponsor, collection and assessment revision all isolate storage", async () => {
  const d = device(),
    net = server(),
    x = await start(d, net);
  x.setAnswer("q", { example: "A private observation" });
  await x.flush();
  for (const delta of [
    { learnerId: "b" },
    { respondentId: "2" },
    { requestId: "2" },
    { tenantId: "2" },
    { source: "family" },
    { cycleId: "2" },
    { revision: 2 },
    { role: "teacher" },
  ]) {
    const other = await start(d, net, { ...scope, ...delta });
    assert.deepEqual(other.getSnapshot().cells, {});
    other.dispose();
  }
  x.dispose();
});
test("HTTP adapter sends identity scope only, rejects mismatched returned scopes and classifies errors", async () => {
  const seen = [],
    r = { scope, version: 0, cursor: null, cells: {}, savedAt: null };
  let status = 200,
    body = r;
  const transport = createDraftTransport(async (path, init) => {
    seen.push([path, init]);
    return { ok: status === 200, status, json: async () => body };
  });
  const task = {
    ...scope,
    learnerName: "private name",
    receipt: { answers: "raw narrative" },
  };
  await transport.read(task);
  assert(!seen[0][0].includes("private") && !seen[0][0].includes("receipt"));
  assert.match(seen[0][0], /revision=1/);
  await transport.write(task, { expectedVersion: 0, cursor: "q", cells: {} });
  assert.deepEqual(JSON.parse(seen[1][1].body).scope, scope);
  body = { ...r, scope: { ...scope, respondentId: "someone" } };
  await assert.rejects(
    () => transport.read(scope),
    (e) => e.reason === "unavailable",
  );
  status = 409;
  body = { current: r };
  await assert.rejects(
    () =>
      transport.write(scope, { expectedVersion: 0, cells: {}, cursor: null }),
    (e) => e.reason === "conflict" && e.current.version === 0,
  );
  status = 403;
  await assert.rejects(
    () => transport.read(scope),
    (e) => e.reason === "revoked",
  );
  status = 401;
  await assert.rejects(
    () => transport.read(scope),
    (e) => e.reason === "auth-required",
  );
});
test("unmount directly after typing completes the pending device checkpoint", async () => {
  const d = device(),
    net = server(),
    x = await start(d, net);
  x.setOnline(false);
  x.setAnswer("last", { example: "just typed" });
  x.dispose();
  await tick();
  assert.equal((await d.read(scope)).cells.last.example, "just typed");
});
test("concurrent tabs preserve independent local edits and require explicit recovery of overlapping local answers", async () => {
  const d = device(),
    net = server(),
    write = d.write;
  d.write = async function (s, next, expected) {
    const old = await this.read(s);
    if ((old?.stamp ?? null) !== expected) throw new ConcurrentDeviceDraft();
    return write.call(this, s, next);
  };
  const a = await start(d, net),
    b = await start(d, net);
  a.setOnline(false);
  b.setOnline(false);
  a.setAnswer("q", { v: "A" });
  assert(await a.saveAndExit());
  b.setAnswer("r", { v: "B" });
  assert(await b.saveAndExit());
  assert.deepEqual((await d.read(scope)).cells, {
    q: { v: "A" },
    r: { v: "B" },
  });
  a.setAnswer("q", { v: "new A" });
  await a.saveAndExit();
  b.setAnswer("q", { v: "new B" });
  assert.equal(await b.saveAndExit(), false);
  assert.equal(b.getSnapshot().status, "conflict");
  assert.deepEqual(b.getSnapshot().conflictRemote, { q: { v: "new A" } });
  b.setOnline(true);
  assert(await b.resolve("local"));
  assert.equal((await net.read(scope)).cells.q.v, "new B");
  a.dispose();
  b.dispose();
});
test("background backoff retries a rejected transport without another edit or manual retry", async () => {
  const net = server(),
    d = device(),
    x = await start(d, net);
  net.failure = "unavailable";
  x.setAnswer("q", { v: "keep" });
  assert.equal(await x.flush(), false);
  net.failure = null;
  await new Promise((resolve) => setTimeout(resolve, 1800));
  assert.equal((await net.read(scope)).cells.q.v, "keep");
  assert.equal(x.getSnapshot().status, "synced");
  x.dispose();
});
