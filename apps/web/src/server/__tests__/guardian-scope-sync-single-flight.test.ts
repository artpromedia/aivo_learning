/**
 * O35 / O36 on services/family/guardian-scope-sync.ts, at the module boundary.
 *
 * O35: parallel scope checks of ONE parent share one in-flight roster read
 * (single flight per parent), and a read that runs past
 * ROSTER_FETCH_TIMEOUT_MS fails closed. Before, the first check stamped the
 * per-parent floor and every parallel check behind it returned false at once,
 * answered from local state the first read was about to change; and a
 * family-svc that never answered held the check for as long as the socket
 * stayed open.
 *
 * O36: clearGuardianScopeSyncThrottle forgets the floor, the per-learner
 * answers and any read in flight, and isAcceptedInvitation recognises only
 * the three family-svc acceptance writes.
 *
 * family-svc is stubbed at the fetch boundary, the session is stubbed, and
 * the web store is a recording fake (the mirror's SQL is covered by the
 * PGlite readback suite). Every id and token is synthetic.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../db/client";

let currentCookie: string | undefined; // aivo_session for the acting parent
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const FAMILY = "http://family-svc.single-flight.test";
const ACTOR = { id: "sf-parent", tenantId: "sf-tenant" };

/** A fake Db that records the learner ids the mirror wrote. */
function fakeDb() {
  const inserted: string[] = [];
  const db = {
    insert: () => ({
      values: (v: { id: string }) => ({
        onConflictDoNothing: async () => {
          inserted.push(v.id);
        },
      }),
    }),
    select: () => ({ from: () => ({ where: async () => [{ id: "x", guardianIds: [ACTOR.id] }] }) }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
  return { db: db as unknown as Db, inserted };
}

/** A family-svc read the case releases by hand; it also honours the abort signal. */
function heldFetch() {
  const pending: Array<{ resolve: (r: Response) => void; reject: (e: unknown) => void }> = [];
  const fetchMock = vi.fn(
    (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        pending.push({ resolve, reject });
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return {
    fetchMock,
    release: (learners: { id: string; name: string }[]) =>
      pending.shift()!.resolve(new Response(JSON.stringify({ learners }), { status: 200 })),
    get waiting() {
      return pending.length;
    },
  };
}

/** Let queued work (dynamic imports, awaits) run; setImmediate is never faked here. */
const flush = async () => {
  for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r));
};
/** Wait (on setImmediate turns) until `cond` holds. */
const until = async (cond: () => boolean) => {
  const deadline = performance.now() + 5_000;
  while (!cond() && performance.now() < deadline) await new Promise((r) => setImmediate(r));
  expect(cond()).toBe(true);
};

let sync: typeof import("../services/family/guardian-scope-sync");

beforeEach(async () => {
  process.env.FAMILY_SVC_URL = FAMILY;
  sync = await import("../services/family/guardian-scope-sync");
  // Load what the sync imports lazily, so a case's waits are about the sync.
  await import("@/lib/services/registry");
  await import("@/lib/services/auth");
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: ACTOR.id, role: "parent", tenantId: ACTOR.tenantId, accessToken: "synthetic-sf-token" });
  sync.resetGuardianScopeSyncTtl();
});

afterEach(() => {
  delete process.env.FAMILY_SVC_URL;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("O35: one in-flight roster read per parent", () => {
  it("parallel scope checks of one parent share one read and all get its outcome", async () => {
    const { db, inserted } = fakeDb();
    const family = heldFetch();

    const first = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-a");
    await until(() => family.waiting === 1);
    // Two more checks of the same parent while the read is in flight: one for
    // the same learner, one for another. Neither starts a read of its own.
    const sameLearner = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-a");
    const otherLearner = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-b");
    await flush();
    expect(family.fetchMock).toHaveBeenCalledTimes(1);

    family.release([
      { id: "sf-learner-a", name: "Ada Synthetic" },
      { id: "sf-learner-b", name: "Ben Synthetic" },
    ]);
    // Old code: the two joiners returned false before the read finished.
    await expect(Promise.all([first, sameLearner, otherLearner])).resolves.toEqual([true, true, true]);
    expect(family.fetchMock).toHaveBeenCalledTimes(1);
    expect(inserted).toEqual(["sf-learner-a", "sf-learner-b"]);

    // Each joiner's learner is now answered for the TTL: no further read.
    expect(await sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-b")).toBe(false);
    expect(family.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a parent's read is not shared with another parent", async () => {
    const { db } = fakeDb();
    const family = heldFetch();
    const mine = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-a");
    const theirs = sync.syncGuardianLearnersFromFamilySvc(db, { id: "sf-other-parent", tenantId: ACTOR.tenantId }, "sf-learner-a");
    await until(() => family.waiting === 2);
    expect(family.fetchMock).toHaveBeenCalledTimes(2);
    expect(family.fetchMock.mock.calls.map((c) => String(c[0]).split("/activity-feed/")[1]).sort()).toEqual([
      "sf-other-parent",
      "sf-parent",
    ]);
    family.release([{ id: "sf-learner-a", name: "Ada Synthetic" }]);
    family.release([{ id: "sf-learner-a", name: "Ada Synthetic" }]);
    await expect(Promise.all([mine, theirs])).resolves.toEqual([true, true]);
  });

  it("a read slower than ROSTER_FETCH_TIMEOUT_MS fails closed for the check and every joiner, and writes nothing", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { db, inserted } = fakeDb();
    const family = heldFetch();

    const first = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-a");
    await until(() => family.waiting === 1);
    const joiner = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-learner-a");
    await flush();
    expect(family.fetchMock).toHaveBeenCalledTimes(1);
    const signal = family.fetchMock.mock.calls[0]![1]?.signal;
    expect(signal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(sync.ROSTER_FETCH_TIMEOUT_MS - 1);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal?.aborted).toBe(true);
    await expect(Promise.all([first, joiner])).resolves.toEqual([false, false]);
    expect(inserted).toEqual([]);
  });

  it("keeps the timeout below the per-parent floor, so a parent never has two reads in flight", () => {
    expect(sync.ROSTER_FETCH_TIMEOUT_MS).toBeGreaterThan(0);
    expect(sync.ROSTER_FETCH_TIMEOUT_MS).toBeLessThan(5_000);
  });
});

describe("O36: clearing a parent's throttle", () => {
  it("closes the 5 s floor and the same-learner 60 s window, and does not let an overtaken read close it again", async () => {
    const { db } = fakeDb();
    const start = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(start);
    let roster = [{ id: "sf-own", name: "Own Synthetic" }];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ learners: roster }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    // A miss on the invited learner: family-svc answers with a roster that
    // does not list it yet, and that answer closes the learner's 60 s window.
    expect(await sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-invited")).toBe(true);
    now.mockReturnValue(start + 10_000);
    expect(await sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-invited")).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The parent accepts; the proxy clears the throttle. The next check, 1 ms
    // after the previous attempt and inside the learner's window, asks again.
    roster = [...roster, { id: "sf-invited", name: "Invited Synthetic" }];
    sync.clearGuardianScopeSyncThrottle(ACTOR.id);
    now.mockReturnValue(start + 10_001);
    expect(await sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-invited")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("a read in flight when the throttle is cleared is not joined and its answer is not remembered", async () => {
    const { db } = fakeDb();
    const family = heldFetch();
    const before = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-invited");
    await until(() => family.waiting === 1);
    sync.clearGuardianScopeSyncThrottle(ACTOR.id);
    // Arrives after the acceptance: starts its own read instead of joining the old one.
    const after = sync.syncGuardianLearnersFromFamilySvc(db, ACTOR, "sf-invited");
    await until(() => family.waiting === 2);
    expect(family.fetchMock).toHaveBeenCalledTimes(2);
    family.release([{ id: "sf-own", name: "Own Synthetic" }]); // the stale roster
    family.release([
      { id: "sf-own", name: "Own Synthetic" },
      { id: "sf-invited", name: "Invited Synthetic" },
    ]);
    await expect(Promise.all([before, after])).resolves.toEqual([true, true]);
  });

  it("recognises only the three acceptance writes", () => {
    const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).buffer as ArrayBuffer;
    const accept = ["api", "family", "collaboration", "accept-invite"];
    const respond = ["api", "family", "collaboration", "invite", "tok-1", "respond"];
    const access = ["api", "access", "invitations", "inv-1", "accept"];
    expect(sync.isAcceptedInvitation("family", "POST", accept, 200, null, enc({ accepted: [{ role: "parent", learnerId: "l" }] }))).toBe(true);
    expect(sync.isAcceptedInvitation("family", "POST", accept, 200, null, enc({ accepted: [] }))).toBe(false);
    expect(sync.isAcceptedInvitation("family", "POST", respond, 200, enc({ accept: true }), enc({ accepted: true }))).toBe(true);
    expect(sync.isAcceptedInvitation("family", "POST", respond, 200, enc({ accept: false }), enc({ accepted: false }))).toBe(false);
    expect(sync.isAcceptedInvitation("family", "POST", access, 200, null, enc({}))).toBe(true);
    expect(sync.isAcceptedInvitation("family", "POST", access, 409, null, enc({}))).toBe(false);
    expect(sync.isAcceptedInvitation("family", "GET", access, 200, null, null)).toBe(false);
    expect(sync.isAcceptedInvitation("identity", "POST", accept, 200, null, enc({ accepted: [{}] }))).toBe(false);
    expect(sync.isAcceptedInvitation("family", "POST", ["api", "family", "collaboration", "invite"], 200, null, null)).toBe(false);
    expect(sync.isAcceptedInvitation("family", "POST", accept, 200, null, new TextEncoder().encode("not json").buffer as ArrayBuffer)).toBe(false);
  });
});
