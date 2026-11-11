/**
 * Unit tests for the mutable-fixture lease manager
 * (scripts/ops/fixture-lease.mts). No network, no clock dependency: time is
 * injected, and the stores are exercised with real concurrent promises.
 *
 * The five safety properties the mobile E2E lanes depend on:
 *   1. two parallel consumers can never hold the same identity,
 *   2. an expired lease is recovered (an interrupted run never wedges staging),
 *   3. release is idempotent and never steals another owner's live lease,
 *   4. owners are unique per run AND per lane/shard,
 *   5. a lease minted under another tenant is refused outright.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  FixtureLeaseManager,
  FileLeaseStore,
  InMemoryLeaseStore,
  createRouteLeaseStore,
  isExpired,
  leaseOwner,
  sanitizeLane,
  DEFAULT_READER_SLOTS,
  readerSlotResource,
  scopedLeaseStore,
  fixtureFamilyFromEnv,
  FAMILY_SEPARATOR,
} from "../ops/fixture-lease.mts";

const RESOURCE = "subjects:learner.alpha";
const TENANT = "tenant-primary-0001";

function at(iso) {
  return () => new Date(iso);
}

function manager(store, { owner = "repo/1/1#android-shard1", tenantId = TENANT, ttlMinutes = 20, now = at("2026-08-28T10:00:00.000Z"), staleTakeover = true } = {}) {
  return new FixtureLeaseManager({ store, owner, tenantId, ttlMinutes, now, staleTakeover });
}

// ─────────────────────────────────────────────────────────────────────────────
// Mutual exclusion
// ─────────────────────────────────────────────────────────────────────────────

test("two parallel mutable consumers cannot lease the same identity", async () => {
  const store = new InMemoryLeaseStore();
  const android = manager(store, { owner: "repo/1/1#android-shard1" });
  const ios = manager(store, { owner: "repo/1/1#ios-shard1" });

  // Both race for the SAME resource at the same instant.
  const [a, b] = await Promise.all([android.acquire(RESOURCE), ios.acquire(RESOURCE)]);
  const winners = [a, b].filter((r) => r.acquired);
  const losers = [a, b].filter((r) => !r.acquired);
  assert.equal(winners.length, 1, "exactly one lane may hold the mutable identity");
  assert.equal(losers.length, 1, "the other lane is refused, not queued behind a silent overwrite");
  assert.equal(losers[0].reason, "held");
  assert.match(losers[0].detail, /is held by repo\/1\/1#(android|ios)-shard1/);
  assert.equal(losers[0].heldBy.owner, winners[0].lease.owner, "the loser is told exactly who holds it");

  // And the loser still cannot get in on a later attempt while the lease lives.
  const retry = await (winners[0].lease.owner.includes("android") ? ios : android).acquire(RESOURCE);
  assert.equal(retry.acquired, false, "a live lease is not acquirable by a second lane, ever");
});

test("many parallel acquirers produce exactly one holder", async () => {
  const store = new InMemoryLeaseStore();
  const lanes = Array.from({ length: 12 }, (_, i) => manager(store, { owner: `repo/1/1#lane-${i}` }));
  const results = await Promise.all(lanes.map((m) => m.acquire(RESOURCE)));
  assert.equal(results.filter((r) => r.acquired).length, 1, "12 racing lanes, one winner");
  const holder = (await store.read(RESOURCE)).record;
  assert.equal(holder.resource, RESOURCE);
  assert.equal(results.find((r) => r.acquired).lease.leaseId, holder.leaseId, "the store holds the winner's record");
});

test("re-acquiring your OWN live lease is re-entrant and extends the expiry", async () => {
  const store = new InMemoryLeaseStore();
  const first = await manager(store, { now: at("2026-08-28T10:00:00.000Z") }).acquire(RESOURCE);
  assert.equal(first.reason, "fresh");
  const again = await manager(store, { now: at("2026-08-28T10:05:00.000Z") }).acquire(RESOURCE);
  assert.equal(again.acquired, true);
  assert.equal(again.reason, "reentrant", "an interrupted run repairs itself without dropping its own lease");
  assert.ok(
    Date.parse(again.lease.expiresAt) > Date.parse(first.lease.expiresAt),
    "re-acquisition extends the expiry",
  );
  assert.notEqual(again.lease.leaseId, first.lease.leaseId, "a renewal mints a NEW lease id");
});

// ─────────────────────────────────────────────────────────────────────────────
// Expiry / stale recovery
// ─────────────────────────────────────────────────────────────────────────────

test("expired lease recovery works: the next lane takes over a dead lane's lease", async () => {
  const store = new InMemoryLeaseStore();
  const dead = manager(store, { owner: "repo/1/1#android-shard1", ttlMinutes: 20, now: at("2026-08-28T10:00:00.000Z") });
  const acquired = await dead.acquire(RESOURCE);
  assert.equal(acquired.acquired, true);
  assert.equal(acquired.lease.expiresAt, "2026-08-28T10:20:00.000Z");

  // The lane dies without releasing. 19 minutes later the lease is still live.
  const tooEarly = await manager(store, { owner: "repo/1/1#ios-shard1", now: at("2026-08-28T10:19:00.000Z") }).acquire(RESOURCE);
  assert.equal(tooEarly.acquired, false, "a live lease is honored right up to its expiry");

  // One minute past expiry, the next lane recovers it — recorded as a takeover.
  const recovered = await manager(store, { owner: "repo/1/1#ios-shard1", now: at("2026-08-28T10:21:00.000Z") }).acquire(RESOURCE);
  assert.equal(recovered.acquired, true);
  assert.equal(recovered.reason, "stale-takeover", "recovery is recorded, never a silent overwrite");
  assert.equal(recovered.lease.owner, "repo/1/1#ios-shard1");
  assert.notEqual(recovered.lease.leaseId, acquired.lease.leaseId);
});

test("staleTakeover:false refuses to recover an expired lease (contract opt-out)", async () => {
  const store = new InMemoryLeaseStore();
  await manager(store, { owner: "repo/1/1#a", now: at("2026-08-28T10:00:00.000Z") }).acquire(RESOURCE);
  const blocked = await manager(store, {
    owner: "repo/1/1#b",
    now: at("2026-08-28T11:00:00.000Z"),
    staleTakeover: false,
  }).acquire(RESOURCE);
  assert.equal(blocked.acquired, false);
  assert.match(blocked.detail, /staleTakeover is disabled/);
});

test("isExpired treats an unparseable expiry as expired (fail safe, never wedged)", () => {
  const now = new Date("2026-08-28T10:00:00.000Z");
  assert.equal(isExpired({ expiresAt: "not-a-date" }, now), true);
  assert.equal(isExpired({ expiresAt: "2026-08-28T09:59:59.000Z" }, now), true);
  assert.equal(isExpired({ expiresAt: "2026-08-28T10:00:01.000Z" }, now), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// Release
// ─────────────────────────────────────────────────────────────────────────────

test("release is idempotent and never steals another owner's live lease", async () => {
  const store = new InMemoryLeaseStore();
  const mine = manager(store, { owner: "repo/1/1#android-shard1" });
  await mine.acquire(RESOURCE);

  assert.deepEqual(await mine.release(RESOURCE), { released: true, reason: "released" });
  // Releasing twice is a no-op success, not an error.
  assert.deepEqual(await mine.release(RESOURCE), { released: false, reason: "not-held" });
  assert.equal((await store.read(RESOURCE)).record, null);

  // Another lane's live lease survives our release attempt untouched.
  const theirs = manager(store, { owner: "repo/1/1#ios-shard1" });
  const held = await theirs.acquire(RESOURCE);
  const attempt = await mine.release(RESOURCE);
  assert.equal(attempt.released, false);
  assert.equal(attempt.reason, "held-by-other");
  assert.equal((await store.read(RESOURCE)).record.leaseId, held.lease.leaseId, "their lease is intact");
});

test("releaseAll drops every lease this manager holds and reports each one", async () => {
  const store = new InMemoryLeaseStore();
  const m = manager(store);
  await m.acquire("subjects:learner.alpha");
  await m.acquire("subjects:learner.beta");
  assert.equal(m.heldLeases().length, 2);
  const results = await m.releaseAll();
  assert.deepEqual(
    results.map((r) => [r.resource, r.outcome.released]).sort(),
    [["subjects:learner.alpha", true], ["subjects:learner.beta", true]],
  );
  assert.equal(m.heldLeases().length, 0);
});

// ─────────────────────────────────────────────────────────────────────────────
// Tenant safety
// ─────────────────────────────────────────────────────────────────────────────

test("a lease minted under a DIFFERENT tenant is refused — even when expired", async () => {
  const store = new InMemoryLeaseStore();
  await manager(store, { owner: "repo/1/1#foreign", tenantId: "tenant-foreign-9999", now: at("2026-08-28T10:00:00.000Z") }).acquire(RESOURCE);

  const live = await manager(store, { tenantId: TENANT, now: at("2026-08-28T10:05:00.000Z") }).acquire(RESOURCE);
  assert.equal(live.acquired, false);
  assert.equal(live.reason, "cross-tenant");
  assert.match(live.detail, /DIFFERENT tenant/);

  // Expiry does NOT unlock a cross-tenant record: a tenant mix-up must fail
  // loudly rather than hand one tenant's identity to another tenant's lane.
  const expired = await manager(store, { tenantId: TENANT, now: at("2026-08-29T10:00:00.000Z") }).acquire(RESOURCE);
  assert.equal(expired.acquired, false);
  assert.equal(expired.reason, "cross-tenant");
});

// ─────────────────────────────────────────────────────────────────────────────
// Owner identity
// ─────────────────────────────────────────────────────────────────────────────

test("owners are unique per run, per attempt, and per lane", () => {
  const base = { GITHUB_REPOSITORY: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY", GITHUB_RUN_ID: "424242", GITHUB_RUN_ATTEMPT: "1" };
  const androidS1 = leaseOwner("android-shard1", base);
  const androidS2 = leaseOwner("android-shard2", base);
  const ios = leaseOwner("ios-shard1", base);
  const rerun = leaseOwner("android-shard1", { ...base, GITHUB_RUN_ATTEMPT: "2" });
  const otherRun = leaseOwner("android-shard1", { ...base, GITHUB_RUN_ID: "424243" });
  const all = new Set([androidS1, androidS2, ios, rerun, otherRun]);
  assert.equal(all.size, 5, "shard, platform, attempt and run each produce a distinct owner");
  assert.equal(androidS1, "artpromedia/AIVO-LEARNING-ENTERPRISE-READY/424242/1#android-shard1");
  assert.equal(leaseOwner("local", { USER: "Ada Lovelace" }), "local:ada-lovelace#local");
});

test("lane labels are sanitized — an owner never carries an address or a token", () => {
  assert.equal(sanitizeLane("Android Shard #2"), "android-shard-2");
  assert.equal(sanitizeLane(""), "lane");
  assert.equal(sanitizeLane("---"), "lane");
  assert.ok(!sanitizeLane("parent+e2e@example.com").includes("@"), "no address survives sanitization");
  assert.ok(sanitizeLane("x".repeat(200)).length <= 64);
});

// ─────────────────────────────────────────────────────────────────────────────
// Stores
// ─────────────────────────────────────────────────────────────────────────────

test("FileLeaseStore arbitrates between processes-worth of racers via O_EXCL", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-lease-"));
  const store = new FileLeaseStore(dir);
  const lanes = Array.from({ length: 8 }, (_, i) => manager(store, { owner: `repo/1/1#lane-${i}` }));
  const results = await Promise.all(lanes.map((m) => m.acquire(RESOURCE)));
  assert.equal(results.filter((r) => r.acquired).length, 1, "one file, one winner");
  assert.equal(readdirSync(dir).filter((f) => f.endsWith(".lease.json")).length, 1, "no temp files left behind");

  const winner = lanes[results.findIndex((r) => r.acquired)];
  assert.equal((await winner.release(RESOURCE)).released, true);
  assert.equal(readdirSync(dir).filter((f) => f.endsWith(".lease.json")).length, 0, "release removes the slot");

  // The freed slot is immediately claimable, by anyone.
  assert.equal((await lanes[0].acquire(RESOURCE)).acquired, true);
});

test("FileLeaseStore rejects a compare-and-set whose slot moved underneath it", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-lease-cas-"));
  const store = new FileLeaseStore(dir);
  const first = await manager(store, { owner: "repo/1/1#a" }).acquire(RESOURCE);
  const stale = (await store.read(RESOURCE)).version;
  // Someone else replaces the record (a legitimate stale takeover elsewhere).
  await store.compareAndSet(RESOURCE, stale, { ...first.lease, owner: "repo/1/1#b", leaseId: "other" });
  // Our write against the version we read must now be refused.
  assert.equal(await store.compareAndSet(RESOURCE, stale, { ...first.lease, owner: "repo/1/1#c" }), false);
  assert.equal((await store.read(RESOURCE)).record.owner, "repo/1/1#b", "the winner's record is untouched");
});

test("FileLeaseStore REPLACE path is atomic too — racing stale takeovers produce one winner", async () => {
  // Regression: the free-slot path is guarded by O_EXCL, but a takeover of an
  // EXPIRED record goes through replace. That path used to read, compare, write
  // and rename across `await`s, so two racers both observed the same version
  // and both renamed — each believing it held the lease.
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-lease-replace-"));
  const store = new FileLeaseStore(dir);
  await store.compareAndSet(RESOURCE, null, {
    resource: RESOURCE, owner: "repo/1/1#dead", leaseId: "old", tenantId: TENANT,
    acquiredAt: "2026-08-28T09:00:00.000Z", expiresAt: "2026-08-28T09:20:00.000Z",
  });

  const lanes = Array.from({ length: 8 }, (_, i) => manager(store, { owner: `repo/1/1#lane-${i}` }));
  const results = await Promise.all(lanes.map((m) => m.acquire(RESOURCE)));
  const winners = results.filter((r) => r.acquired);
  assert.equal(winners.length, 1, "8 lanes racing to take over one EXPIRED lease, one winner");
  assert.equal(winners[0].reason, "stale-takeover");
  assert.equal((await store.read(RESOURCE)).record.leaseId, winners[0].lease.leaseId, "the store holds the winner");
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith(".tmp") || f.endsWith(".lock")), [], "no temp or lock files left behind");
});

test("FileLeaseStore RELEASE races cannot delete a successor's record", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-lease-release-"));
  const store = new FileLeaseStore(dir);
  const mine = manager(store, { owner: "repo/1/1#a" });
  await mine.acquire(RESOURCE);
  const staleVersion = (await store.read(RESOURCE)).version;
  // Someone legitimately replaces the record after we read its version.
  await store.compareAndSet(RESOURCE, staleVersion, {
    resource: RESOURCE, owner: "repo/1/1#b", leaseId: "successor", tenantId: TENANT,
    acquiredAt: "2026-08-28T10:00:00.000Z", expiresAt: "2026-08-28T10:20:00.000Z",
  });
  // Our delete against the version we read must be refused.
  assert.equal(await store.compareAndSet(RESOURCE, staleVersion, null), false);
  assert.equal((await store.read(RESOURCE)).record.leaseId, "successor", "the successor's lease survives");
});

test("a broken lock is recovered, so a process that died mid-write cannot wedge the resource", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-lease-lock-"));
  const store = new FileLeaseStore(dir);
  await manager(store, { owner: "repo/1/1#a" }).acquire(RESOURCE);
  const version = (await store.read(RESOURCE)).version;

  // A dead process left its lock behind, aged past the staleness window.
  const lockFile = readdirSync(dir).find((f) => f.endsWith(".lease.json")) + ".lock";
  writeFileSync(path.join(dir, lockFile), "");
  const old = Date.now() / 1000 - FileLeaseStore.LOCK_STALE_MS / 1000 - 60;
  utimesSync(path.join(dir, lockFile), old, old);

  assert.equal(
    await store.compareAndSet(RESOURCE, version, {
      resource: RESOURCE, owner: "repo/1/1#b", leaseId: "after-crash", tenantId: TENANT,
      acquiredAt: "2026-08-28T10:00:00.000Z", expiresAt: "2026-08-28T10:20:00.000Z",
    }),
    true,
    "a stale lock is broken exactly once and the write proceeds",
  );
  assert.equal((await store.read(RESOURCE)).record.leaseId, "after-crash");

  // A FRESH lock, by contrast, is honored — we lose rather than clobber.
  writeFileSync(path.join(dir, lockFile), "");
  assert.equal(
    await store.compareAndSet(RESOURCE, (await store.read(RESOURCE)).version, null),
    false,
    "a live lock means another writer owns the record right now",
  );
});

test("a release that loses every compare-and-set reports `contended`, never a false success", async () => {
  // A store that always rejects the delete: the lease really is still out there.
  const record = {
    resource: RESOURCE, owner: "repo/1/1#a", leaseId: "stuck", tenantId: TENANT,
    acquiredAt: "2026-08-28T10:00:00.000Z", expiresAt: "2026-08-28T10:20:00.000Z",
  };
  const store = {
    async read() {
      return { record, version: "v1" };
    },
    async compareAndSet() {
      return false;
    },
  };
  const outcome = await manager(store, { owner: "repo/1/1#a" }).release(RESOURCE);
  assert.equal(outcome.released, false);
  assert.equal(outcome.reason, "contended", "a failed release must not masquerade as `not-held`");
  assert.equal(outcome.heldBy.leaseId, "stuck");
});

test("releaseAll reports a failing store as `store-error` with its cause, never as `contended`", async () => {
  const store = new InMemoryLeaseStore();
  const m = manager(store, { owner: "repo/1/1#a" });
  assert.equal((await m.acquire(RESOURCE)).acquired, true);
  store.read = async () => { throw new Error("family-svc /api/__test__/fixture-lease failed: HTTP 429"); };
  const [only] = await m.releaseAll();
  assert.equal(only.outcome.released, false);
  assert.equal(only.outcome.reason, "store-error");
  assert.match(only.outcome.detail, /HTTP 429/);
});

test("createRouteLeaseStore forwards read/cas to the staging fixture-lease route, and reads the reader slots in ONE batch", async () => {
  const seen = [];
  const store = createRouteLeaseStore(async (op, body) => {
    seen.push({ op, ...body });
    if (op === "read") return { record: null, version: null };
    if (op === "read-many") return { snapshots: body.resources.map((resource) => ({ resource, record: null, version: null })) };
    return { ok: true };
  });
  const m = manager(store, { owner: "repo/1/1#preflight" });
  const got = await m.acquire(RESOURCE);
  assert.equal(got.acquired, true);
  // One read + one atomic compare-and-set on the resource itself, then the
  // writer-priority reader check: every reader slot is READ (never written)
  // so a lane still consuming the resource is seen before anything mutates.
  // The slots are read in ONE request (Mobile E2E #588/#595: twelve reads per
  // resource were most of the converge's family-svc rate-limit budget).
  assert.deepEqual(seen.map((s) => s.op), ["read", "cas", "read-many"], "one read, one atomic compare-and-set, one batch slot read");
  assert.deepEqual(
    seen[2].resources,
    Array.from({ length: DEFAULT_READER_SLOTS }, (_, i) => readerSlotResource(RESOURCE, i)),
    "every reader slot is checked exactly once, in order",
  );
  assert.equal(seen[1].expectedVersion, null, "the CAS carries the exact version the read returned");
  assert.equal(seen[1].record.resource, RESOURCE);
  assert.equal(seen[1].record.tenantId, TENANT, "the route receives the tenant so it can scope the row");
});

test("a batch slot read sees a live reader exactly like twelve single reads did (the exclusive path waits)", async () => {
  const inner = new InMemoryLeaseStore();
  let batches = 0;
  const batching = {
    read: (r) => inner.read(r),
    compareAndSet: (r, v, rec) => inner.compareAndSet(r, v, rec),
    async readMany(resources) {
      batches++;
      return Promise.all(resources.map((r) => inner.read(r)));
    },
  };
  const reader = manager(batching, { owner: "repo/1/1#android-shard2" });
  assert.equal((await reader.acquireShared(RESOURCE)).acquired, true);
  const writer = manager(batching, { owner: "repo/1/1#ios-shard1" });
  const refused = await writer.acquire(RESOURCE);
  assert.equal(refused.acquired, false);
  assert.equal(refused.reason, "readers", "the live reader in slot 0 is seen through the batch read");
  assert.ok(batches >= 2, "both the reader's slot scan and the writer's reader check used the batch");
  assert.deepEqual(await reader.releaseShared(RESOURCE), { released: true, reason: "released" });
  assert.equal((await writer.acquire(RESOURCE)).acquired, true);
});

test("a route without read-many (an older deployment answers 422) falls back to one read per slot, once and for all", async () => {
  const seen = [];
  const store = createRouteLeaseStore(async (op, body) => {
    seen.push(op);
    if (op === "read-many") throw new Error("family-svc /api/__test__/fixture-lease failed: HTTP 422 unprocessable_fixture");
    if (op === "read") return { record: null, version: null };
    return { ok: true };
  });
  const m = manager(store, { owner: "repo/1/1#preflight" });
  assert.equal((await m.acquire(RESOURCE)).acquired, true);
  assert.equal((await m.acquire("parent.roster")).acquired, true);
  assert.equal(seen.filter((op) => op === "read-many").length, 1, "the unsupported op is tried once, not per acquire");
  assert.equal(seen.filter((op) => op === "read").length, 2 + 2 * DEFAULT_READER_SLOTS, "same result, one read per slot");
});

test("a batch read never guesses: mismatched snapshots and non-422 failures propagate", async () => {
  const wrongOrder = createRouteLeaseStore(async (op, body) => {
    if (op === "read-many") return { snapshots: [...body.resources].reverse().map((resource) => ({ resource, record: null, version: null })) };
    if (op === "read") return { record: null, version: null };
    return { ok: true };
  });
  await assert.rejects(manager(wrongOrder, { owner: "repo/1/1#x" }).acquire(RESOURCE), /do not match the requested resources/);
  const limited = createRouteLeaseStore(async (op) => {
    if (op === "read-many") throw new Error("rate-limit-budget-exhausted: POST /api/bff/family/api/__test__/fixture-lease — …");
    if (op === "read") return { record: null, version: null };
    return { ok: true };
  });
  await assert.rejects(manager(limited, { owner: "repo/1/1#x" }).acquire(RESOURCE), /rate-limit-budget-exhausted/);
});

test("a lost compare-and-set never overwrites the winner", async () => {
  // A store that accepts the first CAS and then reports the slot as moved.
  let record = null;
  let accepted = 0;
  const store = {
    async read() {
      return { record, version: record ? "v-frozen" : null };
    },
    async compareAndSet(_resource, _expected, next) {
      if (accepted++ > 0) return false; // every later racer loses
      record = next;
      return true;
    },
  };
  const winner = await manager(store, { owner: "repo/1/1#winner" }).acquire(RESOURCE);
  assert.equal(winner.acquired, true);
  const loser = await manager(store, { owner: "repo/1/1#loser" }).acquire(RESOURCE);
  assert.equal(loser.acquired, false, "the loser is refused rather than clobbering the held lease");
  assert.equal(record.owner, "repo/1/1#winner", "the winner's record survives the race");
});

// ─────────────────────────────────────────────────────────────────────────────
// SHARED (reader) leases — mobile E2E P06, nightly 35815707186
// ─────────────────────────────────────────────────────────────────────────────
// Android shard 3's deeplink-parent-curriculum-tab asserted English copy on the
// canonical parent while shard 2's language flows had saved Arabic to that
// account: the reader held NO lease, so nothing arbitrated. These cases prove
// a consumer now participates in the lock and a writer waits for it.

const LOCALE = "parent.language-preferences";

async function slotOwners(store, resource) {
  const owners = [];
  for (let i = 0; i < DEFAULT_READER_SLOTS; i++) {
    const rec = (await store.read(readerSlotResource(resource, i))).record;
    if (rec) owners.push(rec.owner);
  }
  return owners;
}

test("a live READER blocks another lane's writer; the writer's intent bars NEW readers until it is done", async () => {
  const store = new InMemoryLeaseStore();
  const reader = manager(store, { owner: "repo/9/1#android-shard3" });
  const writer = manager(store, { owner: "repo/9/1#android-shard2" });
  const lateReader = manager(store, { owner: "repo/9/1#android-device-small-phone-api30" });

  const r = await reader.acquireShared(LOCALE);
  assert.equal(r.acquired, true, "a consumer of the locale takes a shared lease");

  const w = await writer.acquire(LOCALE);
  assert.equal(w.acquired, false, "the writer must NOT mutate while another lane reads");
  assert.equal(w.reason, "readers");
  assert.equal(w.heldBy.owner, "repo/9/1#android-shard3", "the writer is told exactly who is reading");

  // The writer's intent is recorded: a reader arriving now is refused, so the
  // writer cannot be starved by a stream of new readers.
  const late = await lateReader.acquireShared(LOCALE);
  assert.equal(late.acquired, false);
  assert.equal(late.reason, "held");
  assert.match(late.detail, /held EXCLUSIVELY by repo\/9\/1#android-shard2/);
  assert.deepEqual(await slotOwners(store, LOCALE), ["repo/9/1#android-shard3"], "a refused reader holds no slot");

  // The reader finishes and releases; the writer's retry now acquires.
  const rel = await reader.releaseShared(LOCALE);
  assert.equal(rel.released, true);
  const w2 = await writer.acquire(LOCALE);
  assert.equal(w2.acquired, true, "once the readers drain the writer proceeds");

  // …and while it holds the lease no reader gets in.
  const blocked = await reader.acquireShared(LOCALE);
  assert.equal(blocked.acquired, false);
  // Release: readers are admitted again.
  await writer.release(LOCALE);
  assert.equal((await reader.acquireShared(LOCALE)).acquired, true);
});

test("many lanes read concurrently; the reader slots are finite and exhaustion is an honest refusal", async () => {
  const store = new InMemoryLeaseStore();
  const lanes = Array.from({ length: 3 }, (_, i) =>
    new FixtureLeaseManager({
      store,
      owner: `repo/9/1#reader-${i}`,
      tenantId: TENANT,
      ttlMinutes: 20,
      now: at("2026-08-28T10:00:00.000Z"),
      readerSlots: 2,
    }),
  );
  const results = await Promise.all(lanes.map((m) => m.acquireShared(LOCALE)));
  assert.equal(results.filter((r) => r.acquired).length, 2, "two slots, two concurrent readers");
  const refused = results.find((r) => !r.acquired);
  assert.equal(refused.reason, "held");
  assert.match(refused.detail, /all 2 reader slot\(s\) are occupied/);
});

test("a lane's OWN reader slot never blocks its own writer (read-then-upgrade within one shard)", async () => {
  const store = new InMemoryLeaseStore();
  const shard = manager(store, { owner: "repo/9/1#ios-shard3" });
  assert.equal((await shard.acquireShared(LOCALE)).acquired, true);
  const upgraded = await shard.acquire(LOCALE);
  assert.equal(upgraded.acquired, true, "the exclusive segment of the same shard upgrades its own read");
  // Re-entrant shared acquisition keeps ONE slot, not a growing pile.
  assert.equal((await shard.acquireShared(LOCALE)).reason, "reentrant");
  assert.deepEqual(await slotOwners(store, LOCALE), ["repo/9/1#ios-shard3"]);
});

test("a DEAD reader's expired slot cannot wedge a writer past its expiry", async () => {
  const store = new InMemoryLeaseStore();
  await manager(store, { owner: "repo/8/1#crashed", ttlMinutes: 20, now: at("2026-08-28T10:00:00.000Z") }).acquireShared(LOCALE);
  const early = await manager(store, { owner: "repo/9/1#writer", now: at("2026-08-28T10:10:00.000Z") }).acquire(LOCALE);
  assert.equal(early.acquired, false, "a live slot blocks");
  const later = await manager(store, { owner: "repo/9/1#writer", now: at("2026-08-28T10:21:00.000Z") }).acquire(LOCALE);
  assert.equal(later.acquired, true, "an expired slot does not");
});

test("a reader and a writer racing through every interleaving never BOTH proceed", async () => {
  // A store that yields a varying number of turns before every operation, so
  // across seeds the two acquisitions interleave at every step boundary.
  for (let seed = 0; seed < 60; seed++) {
    const base = new InMemoryLeaseStore();
    let tick = 0;
    const yieldSome = async () => {
      const n = (seed * 7 + tick++ * 3) % 5;
      for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r));
    };
    const store = {
      async read(res) {
        await yieldSome();
        return base.read(res);
      },
      async compareAndSet(res, v, rec) {
        await yieldSome();
        return base.compareAndSet(res, v, rec);
      },
    };
    const reader = manager(store, { owner: "repo/9/1#reader" });
    const writer = manager(store, { owner: "repo/9/1#writer" });
    const [r, w] = await Promise.all([reader.acquireShared(LOCALE), writer.acquire(LOCALE)]);
    assert.ok(!(r.acquired && w.acquired), `seed ${seed}: a reader and a writer both proceeded`);
    assert.ok(r.acquired || w.acquired || w.reason === "readers", `seed ${seed}: the race resolved to nobody`);
  }
});

test("releaseShared is idempotent and never touches another lane's slot", async () => {
  const store = new InMemoryLeaseStore();
  const a = manager(store, { owner: "repo/9/1#a" });
  const b = manager(store, { owner: "repo/9/1#b" });
  await a.acquireShared(LOCALE);
  await b.acquireShared(LOCALE);
  assert.equal((await a.releaseShared(LOCALE)).released, true);
  assert.equal((await a.releaseShared(LOCALE)).reason, "not-held", "twice is fine");
  assert.deepEqual(await slotOwners(store, LOCALE), ["repo/9/1#b"], "b's read is untouched");
});

test("a reader refuses an exclusive record minted under ANOTHER tenant", async () => {
  const store = new InMemoryLeaseStore();
  await manager(store, { owner: "repo/9/1#other", tenantId: "tenant-other-0002" }).acquire(LOCALE);
  const r = await manager(store, { owner: "repo/9/1#reader" }).acquireShared(LOCALE);
  assert.equal(r.acquired, false);
  assert.equal(r.reason, "cross-tenant");
});

test("releaseAll gives back shared AND exclusive leases, each tagged with its mode", async () => {
  const store = new InMemoryLeaseStore();
  const m = manager(store, { owner: "repo/9/1#lane" });
  await m.acquireShared(LOCALE);
  await m.acquire(RESOURCE);
  const out = await m.releaseAll();
  assert.deepEqual(
    out.map((o) => `${o.resource}|${o.mode}|${o.outcome.released}`).sort(),
    [`${LOCALE}|shared|true`, `${RESOURCE}|exclusive|true`].sort(),
  );
  assert.equal(m.heldSharedLeases().length, 0);
  assert.equal(m.heldLeases().length, 0);
});

test("FileLeaseStore carries reader slots too (slot keys are filesystem-safe)", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "lease-rw-"));
  const store = new FileLeaseStore(dir);
  const reader = manager(store, { owner: "repo/9/1#reader" });
  const writer = manager(store, { owner: "repo/9/1#writer" });
  assert.equal((await reader.acquireShared(LOCALE)).acquired, true);
  assert.equal((await writer.acquire(LOCALE)).reason, "readers");
  await reader.releaseShared(LOCALE);
  assert.equal((await writer.acquire(LOCALE)).acquired, true);
});

test("request budget: a converge's 8 exclusive leases cost 40 lease-route requests, not 128 (Mobile E2E #588/#595)", async () => {
  // The route store over an in-memory backend, counting every request the
  // controller would send to family-svc's fixture-lease route.
  const backend = new InMemoryLeaseStore();
  const sent = [];
  const store = createRouteLeaseStore(async (op, body) => {
    sent.push(op);
    if (op === "read") return backend.read(body.resource);
    if (op === "read-many") {
      const snaps = await Promise.all(body.resources.map((r) => backend.read(r)));
      return { snapshots: snaps.map((s, i) => ({ resource: body.resources[i], ...s })) };
    }
    return { ok: await backend.compareAndSet(body.resource, body.expectedVersion ?? null, body.record ?? null) };
  });
  const m = manager(store, { owner: "repo/1/1#shared" });
  const resources = ["learner.alpha.progress", "lesson_run.beta", "parent.billing", "parent.language-preferences", "parent.roster", "parent.school-affiliation", "subjects:learner.alpha", "tenant.entitlements"];
  for (const r of resources) assert.equal((await m.acquire(r)).acquired, true, r);
  const acquireRequests = sent.length;
  await m.releaseAll();
  const total = sent.length;
  assert.equal(acquireRequests, resources.length * 3, "per resource: read + compare-and-set + ONE batch reader-slot read");
  assert.equal(total - acquireRequests, resources.length * 2, "per resource release: read + compare-and-set");
  assert.equal(total, 40, `was ${resources.length * (2 + DEFAULT_READER_SLOTS) + resources.length * 2} with one request per reader slot`);
});

test("a store failure AFTER a reader slot was written leaves the slot tracked, so releaseAll gives it back", async () => {
  const inner = new InMemoryLeaseStore();
  let reads = 0;
  const flaky = {
    compareAndSet: (...a) => inner.compareAndSet(...a),
    async read(resource) {
      // 1st read: the early writer check; slot reads go through readMany; the
      // 2nd single read is the LATE writer re-check — it fails.
      if (++reads === 2) throw new Error("rate-limit-budget-exhausted: POST …/fixture-lease");
      return inner.read(resource);
    },
    readMany: (rs) => Promise.all(rs.map((r) => inner.read(r))),
  };
  const reader = manager(flaky, { owner: "repo/1/1#android-shard2" });
  await assert.rejects(reader.acquireShared(RESOURCE), /rate-limit-budget-exhausted/);
  assert.equal((await inner.read(readerSlotResource(RESOURCE, 0))).record?.owner, "repo/1/1#android-shard2", "the slot was written");
  const released = await reader.releaseAll();
  assert.deepEqual(released.map((r) => [r.resource, r.mode, r.outcome.reason]), [[RESOURCE, "shared", "released"]]);
  assert.equal((await inner.read(readerSlotResource(RESOURCE, 0))).record, null, "no orphaned slot blocks the next writer");
  assert.equal((await manager(inner, { owner: "repo/1/1#ios-shard1" }).acquire(RESOURCE)).acquired, true);
});

test("after read-many worked once, a 422 from an older replica mid-rollout falls back for that call and keeps batching", async () => {
  const seen = [];
  let call = 0;
  const store = createRouteLeaseStore(async (op, body) => {
    seen.push(op);
    if (op === "read-many") {
      call++;
      if (call === 2) throw new Error("family-svc /api/__test__/fixture-lease failed: HTTP 422 unprocessable_fixture");
      return { snapshots: body.resources.map((resource) => ({ resource, record: null, version: null })) };
    }
    if (op === "read") return { record: null, version: null };
    return { ok: true };
  });
  const snaps1 = await store.readMany(["a", "b"]);
  const snaps2 = await store.readMany(["a", "b"]);
  const snaps3 = await store.readMany(["a", "b"]);
  assert.deepEqual([snaps1.length, snaps2.length, snaps3.length], [2, 2, 2]);
  assert.deepEqual(seen, ["read-many", "read-many", "read", "read", "read-many"], "one fallback call, then batching again");
});

// ─────────────────────────────────────────────────────────────────────────────
// Fixture families (per-platform account families, so device phases can overlap)
// ─────────────────────────────────────────────────────────────────────────────

const TENANT_IOS = "tenant-ios-family-0002";

test("two families in different tenants hold the SAME logical resource at once, and neither is refused as cross-tenant", async () => {
  const store = new InMemoryLeaseStore();
  const android = manager(store, { owner: "repo/1/1#android-shard1", tenantId: TENANT });
  const ios = manager(scopedLeaseStore(store, "ios"), { owner: "repo/1/1#ios-shard1", tenantId: TENANT_IOS });

  const [a, b] = await Promise.all([android.acquire(RESOURCE), ios.acquire(RESOURCE)]);
  assert.equal(a.acquired, true, "the unnamed family holds its record");
  assert.equal(b.acquired, true, "the iOS family holds its own record of the same logical name");
  assert.equal(b.lease.resource, RESOURCE, "the manager is handed the logical name back");

  // Without a family the second tenant is refused outright, while the record
  // is live and after it expires: the refusal a second family would otherwise
  // meet forever.
  const bare = manager(store, { owner: "repo/1/1#ios-shard1", tenantId: TENANT_IOS });
  const refused = await bare.acquire(RESOURCE);
  assert.equal(refused.acquired, false);
  assert.equal(refused.reason, "cross-tenant");
  const nextDay = at("2026-08-29T10:00:00.000Z");
  const later = manager(store, { owner: "repo/2/1#ios-shard1", tenantId: TENANT_IOS, now: nextDay });
  const stillRefused = await later.acquire(RESOURCE);
  assert.equal(stillRefused.acquired, false, "an expired record of another tenant is still not ours to take");
  assert.equal(stillRefused.reason, "cross-tenant");
  const scopedLater = manager(scopedLeaseStore(store, "ios"), { owner: "repo/2/1#ios-shard1", tenantId: TENANT_IOS, now: nextDay });
  assert.equal((await scopedLater.acquire(RESOURCE)).acquired, true, "the family's own key space never meets the other tenant's record");
});

test("inside one family the lock is unchanged: one writer, readers and writers exclude each other, release frees it", async () => {
  const store = scopedLeaseStore(new InMemoryLeaseStore(), "ios");
  const one = manager(store, { owner: "repo/1/1#ios-shard1", tenantId: TENANT_IOS });
  const two = manager(store, { owner: "repo/1/1#ios-shard2", tenantId: TENANT_IOS });

  const [a, b] = await Promise.all([one.acquire(RESOURCE), two.acquire(RESOURCE)]);
  assert.equal([a, b].filter((r) => r.acquired).length, 1, "exactly one lane of the family holds it");
  const loser = [a, b].find((r) => !r.acquired);
  assert.equal(loser.reason, "held");
  assert.equal(loser.heldBy.resource, RESOURCE, "the holder is reported under the logical name");

  await one.releaseAll();
  await two.releaseAll();
  const reader = await one.acquireShared(RESOURCE);
  assert.equal(reader.acquired, true);
  const writer = await two.acquire(RESOURCE);
  assert.equal(writer.acquired, false, "a live reader of another lane still blocks the writer");
  assert.equal(writer.reason, "readers");
  await one.releaseAll();
  assert.equal((await two.acquire(RESOURCE)).acquired, true);
});

test("a family's records are stored under <family>::<resource>, reader slots included, in the alphabet the deployed route accepts", async () => {
  const seen = [];
  const inner = new InMemoryLeaseStore();
  const recording = {
    read: (resource) => (seen.push(resource), inner.read(resource)),
    readMany: (resources) => (seen.push(...resources), Promise.all(resources.map((r) => inner.read(r)))),
    compareAndSet: (resource, version, record) => {
      seen.push(resource);
      if (record) assert.equal(record.resource, resource, "the stored record names its own key");
      return inner.compareAndSet(resource, version, record);
    },
  };
  const lane = manager(scopedLeaseStore(recording, "ios"), { owner: "repo/1/1#ios-shard1", tenantId: TENANT_IOS });
  assert.equal((await lane.acquireShared("parent.language-preferences")).acquired, true);
  assert.equal((await lane.acquire(RESOURCE)).acquired, true);

  // family-svc test-helpers LEASE_RESOURCE_RE: the route answers 422 to anything else.
  const ROUTE_ALPHABET = /^[A-Za-z0-9:._-]{1,128}$/;
  assert.ok(seen.length > 0);
  for (const key of seen) {
    assert.ok(key.startsWith(`ios${FAMILY_SEPARATOR}`), `${key} is in the family's key space`);
    assert.match(key, ROUTE_ALPHABET);
  }
  assert.ok(seen.includes(`ios::${RESOURCE}`));
  assert.ok(seen.includes(`ios::${readerSlotResource("parent.language-preferences", 0)}`));
});

test("the unnamed family is the store itself: an existing deployment keeps the keys it already has", async () => {
  const store = new InMemoryLeaseStore();
  assert.equal(scopedLeaseStore(store, null), store);
  assert.equal(fixtureFamilyFromEnv({}), null);
  assert.equal(fixtureFamilyFromEnv({ FIXTURE_FAMILY: "  " }), null);
  assert.equal(fixtureFamilyFromEnv({ FIXTURE_FAMILY: "ios" }), "ios");
});

test("a family name or a resource that could forge another key space is refused", async () => {
  for (const bad of ["IOS", "ios::x", "1ios", "ios.family", "a".repeat(17), "ios x"]) {
    assert.throws(() => fixtureFamilyFromEnv({ FIXTURE_FAMILY: bad }), /FIXTURE_FAMILY must be/, bad);
    assert.throws(() => scopedLeaseStore(new InMemoryLeaseStore(), bad), /invalid fixture family/, bad);
  }
  const store = scopedLeaseStore(new InMemoryLeaseStore(), "ios");
  await assert.rejects(async () => store.read("android::parent.billing"), /must not contain "::"/);
  await assert.rejects(async () => store.compareAndSet("x::y", null, null), /must not contain "::"/);
});

test("no leased resource in the contract contains the family separator, and a reader slot never does", async () => {
  const { readFileSync } = await import("node:fs");
  const text = readFileSync(new URL("../../e2e/fixtures/required-state.yaml", import.meta.url), "utf8");
  const block = text.slice(text.indexOf("mutableLeases:"));
  const names = [...block.slice(block.indexOf("resources:")).matchAll(/^\s{4}- (\S+)\s*$/gm)].map((m) => m[1]);
  assert.ok(names.includes("tenant.entitlements") && names.includes("subjects:learner.alpha"), `parsed ${names.length} resources`);
  for (const name of names) {
    assert.ok(!name.includes(FAMILY_SEPARATOR), name);
    for (let i = 0; i < DEFAULT_READER_SLOTS; i += 1) assert.ok(!readerSlotResource(name, i).includes(FAMILY_SEPARATOR));
    assert.ok(`ios${FAMILY_SEPARATOR}${readerSlotResource(name, DEFAULT_READER_SLOTS - 1)}`.length <= 128);
  }
});

test("a store that answers with a record from outside the family is not trusted", async () => {
  const inner = new InMemoryLeaseStore();
  const lying = { read: () => inner.read(RESOURCE), compareAndSet: (r, v, rec) => inner.compareAndSet(r, v, rec) };
  await manager(inner).acquire(RESOURCE);
  await assert.rejects(async () => scopedLeaseStore(lying, "ios").read(RESOURCE), /outside fixture family "ios"/);
});
