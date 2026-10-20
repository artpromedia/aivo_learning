/**
 * C04 fix 3 — the pending attempt store behind the shared hook: the
 * aggregate (localStorage) layout, the per-session key-value adapter a
 * native runtime injects, and the never-throwing wrappers.
 */
import { describe, it, expect } from "vitest";
import {
  PENDING_ATTEMPT_MAX_SESSIONS,
  PENDING_ATTEMPT_STORAGE_KEY,
  PENDING_ATTEMPT_TTL_MS,
  createKeyValuePendingAttemptStore,
  createLocalStoragePendingAttemptStore,
  readPendingAttemptFromAggregate,
  readPendingAttemptSafely,
  writePendingAttemptSafely,
  writePendingAttemptToAggregate,
  type PendingAttempt,
  type PendingAttemptKeyValueStore,
} from "../pendingAttemptStore";

const attempt = (n: number): PendingAttempt => ({ stepId: `s${n}`, input: `{"stepId":"s${n}","response":{"choiceIndex":${n}}}`, clientEventId: `key-${n}` });

function memoryStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

/** A SecureStore-shaped async store (what apps/mobile injects). */
function asyncKv(seed: Record<string, string> = {}): PendingAttemptKeyValueStore & { map: Map<string, string>; log: string[] } {
  const map = new Map(Object.entries(seed));
  const log: string[] = [];
  return {
    map,
    log,
    async getItem(k) {
      log.push(`get ${k}`);
      return map.has(k) ? map.get(k)! : null;
    },
    async setItem(k, v) {
      log.push(`set ${k}`);
      map.set(k, v);
    },
    async removeItem(k) {
      log.push(`del ${k}`);
      map.delete(k);
    },
  };
}

describe("aggregate layout (web localStorage)", () => {
  it("round-trips one record per session, forgets on null, and is a no-op when nothing is remembered", () => {
    const now = 1_000_000;
    const w1 = writePendingAttemptToAggregate(null, "sess-1", attempt(1), now);
    expect(w1.changed).toBe(true);
    expect(readPendingAttemptFromAggregate(w1.raw, "sess-1", now)).toEqual(attempt(1));
    expect(readPendingAttemptFromAggregate(w1.raw, "sess-2", now)).toBeNull();
    const w2 = writePendingAttemptToAggregate(w1.raw, "sess-1", null, now);
    expect(w2).toEqual({ changed: true, raw: null });
    expect(writePendingAttemptToAggregate(null, "sess-1", null, now)).toEqual({ changed: false, raw: null });
    expect(writePendingAttemptToAggregate("not json", "sess-1", null, now)).toEqual({ changed: false, raw: "not json" });
  });

  it("expires a record after the TTL and refuses malformed records", () => {
    const now = 1_000_000;
    const { raw } = writePendingAttemptToAggregate(null, "sess-1", attempt(1), now);
    expect(readPendingAttemptFromAggregate(raw, "sess-1", now + PENDING_ATTEMPT_TTL_MS)).toEqual(attempt(1));
    expect(readPendingAttemptFromAggregate(raw, "sess-1", now + PENDING_ATTEMPT_TTL_MS + 1)).toBeNull();
    expect(readPendingAttemptFromAggregate(JSON.stringify({ "sess-1": { stepId: "s1", savedAt: now } }), "sess-1", now)).toBeNull();
    expect(readPendingAttemptFromAggregate(JSON.stringify([attempt(1)]), "0", now)).toBeNull();
    expect(readPendingAttemptFromAggregate("{{", "sess-1", now)).toBeNull();
  });

  it("keeps only the newest PENDING_ATTEMPT_MAX_SESSIONS sessions", () => {
    let raw: string | null = null;
    for (let i = 0; i < PENDING_ATTEMPT_MAX_SESSIONS + 3; i += 1) {
      raw = writePendingAttemptToAggregate(raw, `sess-${i}`, attempt(i), 1_000 + i).raw;
    }
    const kept = Object.keys(JSON.parse(raw!));
    expect(kept).toHaveLength(PENDING_ATTEMPT_MAX_SESSIONS);
    expect(kept).not.toContain("sess-0");
    expect(kept).toContain(`sess-${PENDING_ATTEMPT_MAX_SESSIONS + 2}`);
  });

  it("the localStorage adapter reads nothing and writes nothing without storage, and never throws", () => {
    const none = createLocalStoragePendingAttemptStore(() => null);
    expect(none.read("sess-1")).toBeNull();
    expect(() => none.write("sess-1", attempt(1))).not.toThrow();
    const throwing = createLocalStoragePendingAttemptStore(() => {
      throw new Error("SecurityError");
    });
    expect(throwing.read("sess-1")).toBeNull();
    expect(() => throwing.write("sess-1", attempt(1))).not.toThrow();
    const quota = createLocalStoragePendingAttemptStore(() => ({
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    }));
    expect(() => quota.write("sess-1", attempt(1))).not.toThrow();
  });

  it("the localStorage adapter keeps the aggregate under PENDING_ATTEMPT_STORAGE_KEY and removes it when empty", () => {
    const storage = memoryStorage();
    const store = createLocalStoragePendingAttemptStore(() => storage);
    store.write("sess-1", attempt(1));
    expect(Object.keys(JSON.parse(storage.map.get(PENDING_ATTEMPT_STORAGE_KEY)!))).toEqual(["sess-1"]);
    expect(store.read("sess-1")).toEqual(attempt(1));
    store.write("sess-1", null);
    expect(storage.map.has(PENDING_ATTEMPT_STORAGE_KEY)).toBe(false);
  });

  it("isolates pending attempts by account", () => {
    const storage = memoryStorage();
    const first = createLocalStoragePendingAttemptStore(() => storage, "learner-a");
    const second = createLocalStoragePendingAttemptStore(() => storage, "learner-b");

    first.write("sess-1", attempt(1));

    expect(first.read("sess-1")).toEqual(attempt(1));
    expect(second.read("sess-1")).toBeNull();
    expect(storage.map.has(`${PENDING_ATTEMPT_STORAGE_KEY}.learner-a`)).toBe(true);
  });
});

describe("key-value adapter (native runtimes)", () => {
  it("remembers one small per-session record that a NEW store instance over the same storage reads back (app restart)", async () => {
    const kv = asyncKv();
    const before = createKeyValuePendingAttemptStore(kv);
    await before.write("sess-1", attempt(1));
    expect([...kv.map.keys()]).toEqual([`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`]);
    expect(kv.map.get(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`)!.length).toBeLessThan(512);

    const relaunched = createKeyValuePendingAttemptStore(kv);
    expect(await relaunched.read("sess-1")).toEqual(attempt(1));
    expect(await relaunched.read("sess-2")).toBeNull();
    await relaunched.write("sess-1", null);
    expect(kv.map.size).toBe(0);
    expect(await relaunched.read("sess-1")).toBeNull();
  });

  it("serializes operations in call order: a clear after a bind wins, a read after a write sees it", async () => {
    const kv = asyncKv();
    const store = createKeyValuePendingAttemptStore(kv);
    const w1 = store.write("sess-1", attempt(1));
    const w2 = store.write("sess-1", attempt(2));
    const r1 = store.read("sess-1");
    const w3 = store.write("sess-1", null);
    const r2 = store.read("sess-1");
    await Promise.all([w1, w2, r1, w3, r2]);
    expect(await r1).toEqual(attempt(2));
    expect(await r2).toBeNull();
    expect(kv.log).toEqual([
      `set ${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`,
      `set ${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`,
      `get ${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`,
      `del ${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`,
      `get ${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`,
    ]);
  });

  it("expires a stale record (and forgets it) and ignores a malformed one", async () => {
    let t = 1_000_000;
    const kv = asyncKv({ [`${PENDING_ATTEMPT_STORAGE_KEY}.bad`]: "{{" });
    const store = createKeyValuePendingAttemptStore(kv, { now: () => t });
    await store.write("sess-1", attempt(1));
    t += PENDING_ATTEMPT_TTL_MS;
    expect(await store.read("sess-1")).toEqual(attempt(1));
    t += 1;
    expect(await store.read("sess-1")).toBeNull();
    expect(kv.map.has(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`)).toBe(false);
    expect(await store.read("bad")).toBeNull();
  });

  it("a failing storage degrades to nothing remembered and never rejects, and later operations still run", async () => {
    let broken = true;
    const kv: PendingAttemptKeyValueStore = {
      async getItem(k) {
        if (broken) throw new Error("native module unavailable");
        return k.endsWith(".sess-1") ? JSON.stringify({ ...attempt(1), savedAt: Date.now() }) : null;
      },
      async setItem() {
        if (broken) throw new Error("native module unavailable");
      },
      async removeItem() {
        if (broken) throw new Error("native module unavailable");
      },
    };
    const store = createKeyValuePendingAttemptStore(kv);
    await expect(store.write("sess-1", attempt(1))).resolves.toBeUndefined();
    await expect(store.read("sess-1")).resolves.toBeNull();
    broken = false;
    await expect(store.read("sess-1")).resolves.toEqual(attempt(1));
  });
});

describe("never-throwing wrappers", () => {
  it("swallow synchronous throws and rejections from any store", async () => {
    const hostile = {
      read: () => {
        throw new Error("boom");
      },
      write: () => Promise.reject(new Error("boom")),
    };
    await expect(readPendingAttemptSafely(hostile, "sess-1")).resolves.toBeNull();
    await expect(writePendingAttemptSafely(hostile, "sess-1", attempt(1))).resolves.toBeUndefined();
    const sync = createLocalStoragePendingAttemptStore(() => memoryStorage());
    await expect(readPendingAttemptSafely(sync, "sess-1")).resolves.toBeNull();
  });
});

describe("request metadata on the record (D01 fix 6, additive)", () => {
  const withMeta = (n: number): PendingAttempt => ({ ...attempt(n), inputMode: "voice", hintsUsed: 2 });

  it("round-trips inputMode + hintsUsed through the aggregate (web) layout and reads a record without them as before", () => {
    const now = 1_000_000;
    const w = writePendingAttemptToAggregate(null, "sess-1", withMeta(1), now);
    expect(readPendingAttemptFromAggregate(w.raw, "sess-1", now)).toEqual(withMeta(1));
    // A record written before the fields existed (or with malformed ones) still rebinds the key.
    const legacy = JSON.stringify({ "sess-1": { ...attempt(1), savedAt: now } });
    expect(readPendingAttemptFromAggregate(legacy, "sess-1", now)).toEqual(attempt(1));
    const malformed = JSON.stringify({ "sess-1": { ...attempt(1), inputMode: 7, hintsUsed: "two", savedAt: now } });
    expect(readPendingAttemptFromAggregate(malformed, "sess-1", now)).toEqual(attempt(1));
    expect(readPendingAttemptFromAggregate(malformed, "sess-1", now)).not.toHaveProperty("inputMode");
  });

  it("round-trips inputMode + hintsUsed through the per-session key-value (native) layout, still far under SecureStore's cap", async () => {
    const kv = asyncKv();
    const store = createKeyValuePendingAttemptStore(kv);
    await store.write("sess-1", withMeta(1));
    expect(kv.map.get(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`)!.length).toBeLessThan(512);
    expect(await createKeyValuePendingAttemptStore(kv).read("sess-1")).toEqual(withMeta(1));
    // Without the metadata the record carries none (never invented).
    await store.write("sess-1", attempt(1));
    const rec = await store.read("sess-1");
    expect(rec).toEqual(attempt(1));
    expect(rec).not.toHaveProperty("inputMode");
    expect(rec).not.toHaveProperty("hintsUsed");
  });

  it("carries the `refused` marker through both layouts only when set", async () => {
    const now = 1_000_000;
    const refused: PendingAttempt = { ...withMeta(1), refused: true };
    expect(readPendingAttemptFromAggregate(writePendingAttemptToAggregate(null, "sess-1", refused, now).raw, "sess-1", now)).toEqual(refused);
    expect(readPendingAttemptFromAggregate(writePendingAttemptToAggregate(null, "sess-1", withMeta(1), now).raw, "sess-1", now)).not.toHaveProperty("refused");
    const kv = asyncKv();
    const store = createKeyValuePendingAttemptStore(kv);
    await store.write("sess-1", refused);
    expect(await store.read("sess-1")).toEqual(refused);
    await store.write("sess-1", withMeta(1));
    expect(await store.read("sess-1")).not.toHaveProperty("refused");
  });
});
