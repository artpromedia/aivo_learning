import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({
    userId: "caregiver-scope-caller",
    role: "caregiver",
    tenantId: "tenant-demo",
    accessToken: "caregiver-caller-own-token",
  })),
}));
vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => "minted-caller-token"),
  verifyServiceToken: vi.fn(async () => true),
}));

import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { assertCanReadLearner, readableLearnerIds } from "../core/scope";
import { learners } from "../db/schema";
import {
  caregiverHasAcceptedGrant,
  resetCaregiverAccessListCache,
} from "../services/family/caregiver-scope-sync";
import { resetGuardianScopeSyncTtl } from "../services/family/guardian-scope-sync";
import { resolveConsentDecisionAuthority } from "../services/compliance/consent";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";

const ENV_KEY = "FAMILY_SVC_URL";
const FAMILY_URL = "http://family.internal:3010";
const ACCESS_URL = `${FAMILY_URL}/api/access/learners`;
const ownToken = "caregiver-caller-own-token";
const originalFamilyUrl = process.env[ENV_KEY];

let db: Db;

beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

afterEach(() => {
  if (originalFamilyUrl === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = originalFamilyUrl;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetCaregiverAccessListCache();
  resetGuardianScopeSyncTtl();
});

function caregiver(id: string): Actor {
  return { id, role: "caregiver", tenantId: T };
}

function grant(
  learnerId: string,
  relationship = "caregiver",
  status = "ACCEPTED",
): { learnerId: string; relationship: string; status: string } {
  return { learnerId, relationship, status };
}

function endedGrant(learnerId: string) {
  return { learnerId, endedAt: "2026-07-30T12:00:00.000Z", reason: "revoked" as const };
}

function accessList(learnersInList: unknown[], endedGrants: unknown[] = []) {
  return { learners: learnersInList, endedGrants };
}

function stubAccessList(body: unknown, status = 200) {
  const fetchSpy = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fetchSpy);
  return fetchSpy;
}

async function localLearner(id: string) {
  const [row] = await db.select().from(learners).where(eq(learners.id, id));
  return row;
}

describe("caregiverHasAcceptedGrant", () => {
  it("authorizes an accepted grant without changing guardianIds or creating a local learner", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-grant-accepted");
    const learnerId = "caregiver-grant-accepted-learner";
    const missingLearnerId = "caregiver-grant-accepted-no-local-row";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Existing",
      lastName: "Learner",
      guardianIds: ["existing-parent"],
    });
    const fetchSpy = stubAccessList(accessList([grant(learnerId), grant(missingLearnerId)]));

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["existing-parent"]);
    expect(await assertCanReadLearner(db, actor, missingLearnerId)).toBe(true);
    expect(await localLearner(missingLearnerId)).toBeUndefined();

    const [input, init] = fetchSpy.mock.calls[0]!;
    expect(String(input)).toBe(ACCESS_URL);
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${ownToken}`);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("denies on the next check after a cached grant expires and family-svc reports revocation", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-grant-revoked");
    const learnerId = "caregiver-grant-revoked-learner";
    const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
    let body: unknown = accessList([grant(learnerId)]);
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);
    body = accessList([], [endedGrant(learnerId)]);
    now.mockReturnValue(160_001);

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("removes an ended learner's caregiver id while preserving other guardian ids", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-ended-membership");
    const learnerId = "caregiver-ended-membership-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Existing",
      lastName: "Learner",
      guardianIds: ["another-parent", actor.id, "second-guardian"],
    });
    stubAccessList(accessList([], [endedGrant(learnerId)]));

    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(false);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["another-parent", "second-guardian"]);
    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
  });

  it("preserves an accepted grant and guardian membership when the learner is also recently ended", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-regranted-membership");
    const learnerId = "caregiver-regranted-membership-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Regranted",
      lastName: "Learner",
      guardianIds: [actor.id, "another-parent"],
    });
    stubAccessList(accessList([grant(learnerId)], [endedGrant(learnerId)]));

    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(true);
    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);
    expect(await readableLearnerIds(db, actor)).toEqual(new Set([learnerId]));
    expect((await localLearner(learnerId))?.guardianIds).toEqual([actor.id, "another-parent"]);
  });

  it.each([
    { relationship: "caregiver", status: "PENDING" },
    { relationship: "caregiver", status: "SUSPENDED" },
    { relationship: "teacher", status: "ACCEPTED" },
  ])("denies relationship=$relationship status=$status", async ({ relationship, status }) => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver(`caregiver-grant-denied-${relationship}-${status}`);
    const learnerId = `caregiver-grant-denied-${relationship}-${status}-learner`;
    stubAccessList(accessList([grant(learnerId, relationship, status)]));

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
    expect(await localLearner(learnerId)).toBeUndefined();
  });

  it("denies on upstream and network errors without caching the failure", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-grant-fail-closed");
    const learnerId = "caregiver-grant-fail-closed-learner";
    let attempts = 0;
    const fetchSpy = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) return new Response("upstream error", { status: 500 });
      if (attempts === 2) throw new Error("ECONNREFUSED");
      return new Response(JSON.stringify(accessList([grant(learnerId)])), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(false);
    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(false);
    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it.each([
    { label: "positive", expected: true, learners: [grant("caregiver-grant-ttl-positive-learner")] },
    { label: "negative", expected: false, learners: [] },
  ])("caches a $label parsed list for the 60-second TTL", async ({ label, expected, learners: list }) => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver(`caregiver-grant-ttl-${label}`);
    const learnerId = `caregiver-grant-ttl-${label}-learner`;
    const fetchSpy = stubAccessList(accessList(list));

    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(expected);
    expect(await caregiverHasAcceptedGrant(db, actor, learnerId)).toBe(expected);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("uses the caregiver grant endpoint for a caregiver miss and the parent roster for a parent miss", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-scope-dispatch");
    const learnerId = "caregiver-scope-dispatch-learner";
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === ACCESS_URL) return new Response(JSON.stringify(accessList([grant(learnerId)])), { status: 200 });
      return new Response(JSON.stringify({ learners: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(ACCESS_URL);

    resetCaregiverAccessListCache();
    const parent: Actor = { id: "parent-scope-dispatch", role: "parent", tenantId: T };
    const parentLearnerId = "parent-scope-dispatch-learner";
    expect(await assertCanReadLearner(db, parent, parentLearnerId)).toBe(false);
    expect(String(fetchSpy.mock.calls[1]?.[0])).toBe(`${FAMILY_URL}/api/family/activity-feed/${parent.id}`);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("continues to allow an existing guardianIds hit without contacting family-svc", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-scope-local-hit");
    const learnerId = "caregiver-scope-local-hit-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Existing",
      lastName: "Learner",
      guardianIds: [actor.id],
    });
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("includes accepted family-svc learners only when they exist in the actor's tenant", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-readable-union");
    const acceptedId = "caregiver-readable-accepted";
    const foreignId = "caregiver-readable-foreign";
    const pendingId = "caregiver-readable-pending";
    const endedId = "caregiver-readable-ended";
    await db.insert(learners).values([
      {
        id: acceptedId,
        tenantId: T,
        firstName: "Accepted",
        lastName: "Learner",
        guardianIds: ["primary-parent"],
      },
      {
        id: foreignId,
        tenantId: "tenant-other",
        firstName: "Foreign",
        lastName: "Learner",
      },
      {
        id: pendingId,
        tenantId: T,
        firstName: "Pending",
        lastName: "Learner",
      },
      {
        id: endedId,
        tenantId: T,
        firstName: "Ended",
        lastName: "Learner",
        guardianIds: [actor.id, "another-parent"],
      },
    ]);
    const fetchSpy = stubAccessList(
      accessList(
        [
          grant(acceptedId),
          grant(foreignId),
          grant("caregiver-readable-unknown"),
          grant(pendingId, "caregiver", "PENDING"),
        ],
        [endedGrant(endedId)],
      ),
    );

    expect(await readableLearnerIds(db, actor)).toEqual(new Set([acceptedId]));
    expect((await localLearner(endedId))?.guardianIds).toEqual(["another-parent"]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("returns only local guardianIds when family-svc is unavailable", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-readable-failure");
    const localId = "caregiver-readable-local";
    const familyOnlyId = "caregiver-readable-family-only";
    await db.insert(learners).values([
      {
        id: localId,
        tenantId: T,
        firstName: "Local",
        lastName: "Learner",
        guardianIds: [actor.id],
      },
      {
        id: familyOnlyId,
        tenantId: T,
        firstName: "Family",
        lastName: "Only",
      },
    ]);
    const fetchSpy = stubAccessList(accessList([grant(familyOnlyId)]), 500);

    expect(await readableLearnerIds(db, actor)).toEqual(new Set([localId]));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("shares the access-list fetch between direct authorization and readable lists", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-readable-cache");
    const learnerId = "caregiver-readable-cache-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Cached",
      lastName: "Learner",
    });
    const fetchSpy = stubAccessList(accessList([grant(learnerId)]));

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);
    expect(await readableLearnerIds(db, actor)).toEqual(new Set([learnerId]));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

/**
 * The guardian roster mirror behind a parent's scope miss
 * (services/family/guardian-scope-sync.ts), driven through its two callers:
 * `assertCanReadLearner` and `resolveConsentDecisionAuthority`.
 *
 * Two limits are pinned here, each at its edge:
 *  - an ANSWERED roster read (family-svc sent a roster with at least one
 *    learner) stands for the learner it was asked about for 60s (per parent
 *    AND learner, so a miss on one learner never hides a learner accepted
 *    moments later); an error or an empty roster is never remembered;
 *  - roster fetch attempts are floored at one per parent per 5s, whatever
 *    their outcome (so a burst of misses, an outage, or an empty roster
 *    costs one fetch).
 * family-svc is stubbed at the fetch boundary; the local roster is the real
 * PGlite web schema. Every id below is synthetic.
 */
describe("guardian roster sync: learner-keyed refresh after invitation acceptance", () => {
  const TTL_MS = 60_000;
  const FLOOR_MS = 5_000;
  const rosterUrl = (parentId: string) => `${FAMILY_URL}/api/family/activity-feed/${parentId}`;
  const parentActor = (id: string): Actor => ({ id, role: "parent", tenantId: T });
  const rosterOf = (items: { id: string; name: string | null }[]) =>
    new Response(JSON.stringify({ learners: items }), { status: 200 });

  /** family-svc stub: `respond` decides every read; calls are recorded by URL. */
  function stubFamily(respond: (url: string) => Response | Promise<Response>) {
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => respond(String(input)));
    vi.stubGlobal("fetch", fetchSpy);
    return fetchSpy;
  }

  /** A frozen clock the case moves explicitly, so every edge is exact. */
  function freezeClock(start = 1_800_000_000_000) {
    const now = vi.spyOn(Date, "now").mockReturnValue(start);
    return { at: (offsetMs: number) => void now.mockReturnValue(start + offsetMs) };
  }

  const rosterCalls = (fetchSpy: ReturnType<typeof stubFamily>, parentId: string) =>
    fetchSpy.mock.calls.filter(([input]) => String(input) === rosterUrl(parentId)).length;

  it("still mirrors a just-accepted learner after an earlier miss for a different learner", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-ttl-per-learner");
    const newLearnerId = "parent-scope-ttl-new-learner";
    const otherLearnerId = "parent-scope-ttl-other-learner";
    // The parent already has a learner, so family-svc ANSWERS the earlier miss
    // with a roster and that miss is remembered (an empty roster would not be).
    const own = { id: "parent-scope-ttl-own-learner", name: "Own Learner" };
    let roster: { id: string; name: string }[] = [own];
    const fetchSpy = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parent, otherLearnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // The guardian accepts the invite and opens the assessment a few seconds later.
    clock.at(6_000);
    roster = [own, { id: newLearnerId, name: "New Learner" }];
    expect(await assertCanReadLearner(db, parent, newLearnerId)).toBe(true);
    expect((await localLearner(newLearnerId))?.guardianIds).toEqual([parent.id]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(rosterCalls(fetchSpy, parent.id)).toBe(2);

    // The earlier miss really was remembered: past the floor, inside its 60s
    // window, the other learner is answered without asking family-svc again.
    clock.at(6_000 + FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, otherLearnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("a burst of misses across many unrelated learners costs one roster fetch", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-ttl-burst");
    const fetchSpy = stubFamily(() => rosterOf([]));
    // Frozen, so the burst sits inside the floor however slow the machine is.
    freezeClock();

    for (let i = 0; i < 5; i++) {
      expect(await assertCanReadLearner(db, parent, `parent-scope-ttl-burst-learner-${i}`)).toBe(false);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("an answered miss stands for that learner for exactly the 60s TTL, then is asked again", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-ttl-repeat");
    const learnerId = "parent-scope-ttl-repeat-learner";
    // A roster that lists the parent's own learner but not the one asked about:
    // family-svc answered, and the answer is "not this learner".
    const fetchSpy = stubFamily(() => rosterOf([{ id: "parent-scope-ttl-repeat-own", name: "Own Learner" }]));
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parent, learnerId)).toBe(false);
    expect(await assertCanReadLearner(db, parent, learnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Past the per-parent floor, so only the learner's TTL can be holding the fetch back.
    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, learnerId)).toBe(false);
    clock.at(TTL_MS - 1);
    expect(await assertCanReadLearner(db, parent, learnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    clock.at(TTL_MS);
    expect(await assertCanReadLearner(db, parent, learnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("per-parent floor edge: denied without a fetch 1ms under the floor, mirrored at the floor", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-floor-edge");
    const acceptedId = "parent-scope-floor-edge-accepted";
    let roster: { id: string; name: string }[] = [];
    const fetchSpy = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parent, "parent-scope-floor-edge-other")).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // The invitation is accepted right after that miss.
    roster = [{ id: acceptedId, name: "Accepted Learner" }];

    // Just under the floor: family-svc is not asked, the local answer stands.
    clock.at(FLOOR_MS - 1);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await localLearner(acceptedId)).toBeUndefined();

    // At the floor the same check asks family-svc: the throttled check above
    // did not mark the learner as answered, so nothing holds it back for 60s.
    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect((await localLearner(acceptedId))?.guardianIds).toEqual([parent.id]);

    // Mirrored: every later read is a local hit and never contacts family-svc.
    clock.at(FLOOR_MS + 1);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("the floor counts from the last fetch ATTEMPT, so throttled checks never extend it", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-floor-not-sliding");
    const acceptedId = "parent-scope-floor-not-sliding-accepted";
    let roster: { id: string; name: string }[] = [];
    const fetchSpy = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parent, "parent-scope-floor-not-sliding-other")).toBe(false);
    roster = [{ id: acceptedId, name: "Accepted Learner" }];
    for (const offset of [1_000, 2_500, 4_000, FLOOR_MS - 1]) {
      clock.at(offset);
      expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("one parent's floor never throttles another parent", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parentA = parentActor("parent-scope-floor-actor-a");
    const parentB = parentActor("parent-scope-floor-actor-b");
    const learnerB = "parent-scope-floor-actor-b-learner";
    const fetchSpy = stubFamily((url) =>
      url === rosterUrl(parentB.id) ? rosterOf([{ id: learnerB, name: "B Learner" }]) : rosterOf([]),
    );
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parentA, "parent-scope-floor-actor-a-miss")).toBe(false);
    clock.at(1);
    expect(await assertCanReadLearner(db, parentB, learnerB)).toBe(true);
    expect(rosterCalls(fetchSpy, parentA.id)).toBe(1);
    expect(rosterCalls(fetchSpy, parentB.id)).toBe(1);
    // B's learner is B's alone: A gained nothing from B's mirror.
    expect((await localLearner(learnerB))?.guardianIds).toEqual([parentB.id]);
    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parentA, learnerB)).toBe(false);
    expect((await localLearner(learnerB))?.guardianIds).toEqual([parentB.id]);
  });

  it("an already-linked family is a local hit: no fetch, even inside both throttle windows", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-linked");
    const linkedId = "parent-scope-linked-learner";
    await db.insert(learners).values({
      id: linkedId,
      tenantId: T,
      firstName: "Linked",
      lastName: "Learner",
      guardianIds: [parent.id],
    });
    const fetchSpy = stubFamily(() => rosterOf([]));
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parent, linkedId)).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    // A miss elsewhere opens both windows; the linked learner still answers locally.
    expect(await assertCanReadLearner(db, parent, "parent-scope-linked-miss")).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    for (const offset of [0, FLOOR_MS - 1, FLOOR_MS, TTL_MS]) {
      clock.at(offset);
      expect(await assertCanReadLearner(db, parent, linkedId)).toBe(true);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect((await localLearner(linkedId))?.guardianIds).toEqual([parent.id]);
  });

  it("mirroring onto an existing family appends the co-parent once and keeps every existing guardian", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const coParent = parentActor("parent-scope-coparent");
    const sharedId = "parent-scope-coparent-shared";
    await db.insert(learners).values({
      id: sharedId,
      tenantId: T,
      firstName: "Shared",
      lastName: "Learner",
      guardianIds: ["parent-scope-coparent-first", "parent-scope-coparent-carer"],
    });
    const fetchSpy = stubFamily(() => rosterOf([{ id: sharedId, name: "Renamed Upstream" }]));
    const clock = freezeClock();
    const rowsFor = () => db.select().from(learners).where(eq(learners.id, sharedId));

    expect(await assertCanReadLearner(db, coParent, sharedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const expectedGuardians = ["parent-scope-coparent-first", "parent-scope-coparent-carer", coParent.id];
    let rows = await rowsFor();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.guardianIds).toEqual(expectedGuardians);
    // Additive only: the existing local record is not overwritten by the roster.
    expect(rows[0]?.firstName).toBe("Shared");

    // A later miss elsewhere re-applies the same roster: no second row, no duplicate id.
    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, coParent, "parent-scope-coparent-miss")).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    rows = await rowsFor();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.guardianIds).toEqual(expectedGuardians);
  });

  it.each([
    { label: "no grant at all", grants: [] as ReturnType<typeof grant>[] },
    { label: "a PENDING grant", grants: [grant("parent-scope-caregiver-learner", "caregiver", "PENDING")] },
    { label: "a SUSPENDED grant", grants: [grant("parent-scope-caregiver-learner", "caregiver", "SUSPENDED")] },
  ])("a caregiver holding $label gains nothing from the guardian roster", async ({ grants }) => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver(`parent-scope-caregiver-${grants[0]?.status.toLowerCase() ?? "none"}`);
    const learnerId = "parent-scope-caregiver-learner";
    await db
      .insert(learners)
      .values({ id: learnerId, tenantId: T, firstName: "Guarded", lastName: "Learner", guardianIds: ["primary-parent"] })
      .onConflictDoNothing();
    // The guardian roster WOULD list this learner for this user id: a caregiver must never be asked through it.
    const fetchSpy = stubFamily((url) =>
      url === ACCESS_URL
        ? new Response(JSON.stringify(accessList(grants)), { status: 200 })
        : rosterOf([{ id: learnerId, name: "Guarded Learner" }]),
    );

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
    expect(await resolveConsentDecisionAuthority(db, actor, learnerId)).toBeNull();
    expect(fetchSpy.mock.calls.map(([input]) => String(input))).toEqual([ACCESS_URL]);
    expect(rosterCalls(fetchSpy, actor.id)).toBe(0);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["primary-parent"]);
    expect(await readableLearnerIds(db, actor)).toEqual(new Set());
  });

  it.each([
    { key: "503", label: "a 503", respond: () => new Response("upstream unavailable", { status: 503 }) },
    {
      key: "network",
      label: "a network error",
      respond: (): Response => {
        throw new Error("ECONNREFUSED");
      },
    },
    {
      key: "malformed",
      label: "a malformed body",
      respond: () => new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
    },
  ])("fails closed on $label, writes nothing, and is retriable at the floor instead of locked out for 60s", async ({ key, respond }) => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor(`parent-scope-outage-${key}`);
    const acceptedId = `${parent.id}-accepted`;
    let available = false;
    const fetchSpy = stubFamily(() => (available ? rosterOf([{ id: acceptedId, name: "Accepted Learner" }]) : respond()));
    const clock = freezeClock();

    // The guardian has just accepted; family-svc is unavailable at that moment.
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(await resolveConsentDecisionAuthority(db, parent, acceptedId)).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await localLearner(acceptedId)).toBeUndefined();

    // Still failing: denied, and the outage costs no further probe inside the floor.
    clock.at(FLOOR_MS - 1);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // family-svc recovers. The failed read did not close the learner's window.
    available = true;
    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect((await localLearner(acceptedId))?.guardianIds).toEqual([parent.id]);
  });

  it("an outage costs one probe per parent per floor, however many learners are checked", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-outage-volume");
    const fetchSpy = stubFamily(() => new Response("upstream unavailable", { status: 503 }));
    const clock = freezeClock();

    for (let second = 0; second < 15; second++) {
      clock.at(second * 1_000);
      for (let i = 0; i < 4; i++) {
        expect(await assertCanReadLearner(db, parent, `parent-scope-outage-volume-${i}`)).toBe(false);
      }
    }
    // 60 denied checks over 15s: probes at 0s, 5s and 10s only.
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("an empty roster is not an answer about the learner: family-svc sends one when its own roster read fails", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-empty-roster");
    const acceptedId = "parent-scope-empty-roster-accepted";
    // GET /api/family/activity-feed/:parentId answers HTTP 200 with this exact
    // body when its roster query throws (family-svc routes/parent-dashboard.ts),
    // so an empty roster cannot be told apart from an upstream database outage.
    let recovered = false;
    const fetchSpy = stubFamily(() =>
      recovered
        ? rosterOf([{ id: acceptedId, name: "Accepted Learner" }])
        : new Response(JSON.stringify({ activities: [], learners: [] }), { status: 200 }),
    );
    const clock = freezeClock();

    // The guardian has just accepted; family-svc's roster read fails behind a 200.
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(await resolveConsentDecisionAuthority(db, parent, acceptedId)).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await localLearner(acceptedId)).toBeUndefined();

    // Inside the floor the empty answer costs no further fetch.
    clock.at(FLOOR_MS - 1);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // family-svc recovers. The empty roster did not close the learner's window for 60s.
    recovered = true;
    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect((await localLearner(acceptedId))?.guardianIds).toEqual([parent.id]);
    expect(await resolveConsentDecisionAuthority(db, parent, acceptedId)).toEqual({
      authority: "guardian",
      guardianIds: [parent.id],
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("a parent whose roster stays empty costs one fetch per floor, however often one learner is checked", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-empty-volume");
    const fetchSpy = stubFamily(() => rosterOf([]));
    const clock = freezeClock();

    for (let second = 0; second < 15; second++) {
      clock.at(second * 1_000);
      for (let i = 0; i < 4; i++) {
        expect(await assertCanReadLearner(db, parent, "parent-scope-empty-volume-learner")).toBe(false);
      }
    }
    // 60 denied checks over 15s: fetches at 0s, 5s and 10s only.
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("just over the floor (5,001ms) the check asks family-svc and mirrors", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-floor-over");
    const acceptedId = "parent-scope-floor-over-accepted";
    let roster: { id: string; name: string }[] = [];
    const fetchSpy = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    expect(await assertCanReadLearner(db, parent, "parent-scope-floor-over-other")).toBe(false);
    roster = [{ id: acceptedId, name: "Accepted Learner" }];
    clock.at(FLOOR_MS - 1);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    clock.at(FLOOR_MS + 1);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("without a token it fails closed with no fetch, and is retriable at the floor", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-no-token");
    const acceptedId = "parent-scope-no-token-accepted";
    const fetchSpy = stubFamily(() => rosterOf([{ id: acceptedId, name: "Accepted Learner" }]));
    const clock = freezeClock();

    // A session that carries no access token, and no stand-in can be minted.
    vi.mocked(getSession).mockResolvedValueOnce({ userId: parent.id, role: "parent", tenantId: T } as never);
    vi.mocked(mintServiceToken).mockResolvedValueOnce(null as never);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await localLearner(acceptedId)).toBeUndefined();

    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("without a session it fails closed with no fetch, and is retriable at the floor", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent = parentActor("parent-scope-no-session");
    const acceptedId = "parent-scope-no-session-accepted";
    const fetchSpy = stubFamily(() => rosterOf([{ id: acceptedId, name: "Accepted Learner" }]));
    const clock = freezeClock();

    vi.mocked(getSession).mockResolvedValueOnce(null);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await localLearner(acceptedId)).toBeUndefined();

    clock.at(FLOOR_MS);
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("with family-svc unconfigured it denies with no fetch and consumes no throttle", async () => {
    delete process.env[ENV_KEY];
    const parent = parentActor("parent-scope-unconfigured");
    const acceptedId = "parent-scope-unconfigured-accepted";
    const fetchSpy = stubFamily(() => rosterOf([{ id: acceptedId, name: "Accepted Learner" }]));
    freezeClock();

    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(false);
    expect(await resolveConsentDecisionAuthority(db, parent, acceptedId)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Configured in the same instant: nothing was stamped while it was off.
    process.env[ENV_KEY] = FAMILY_URL;
    expect(await assertCanReadLearner(db, parent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("consent authority recognises a just-accepted co-parent after an earlier consent miss on another learner", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const coParent = parentActor("parent-scope-consent-coparent");
    const acceptedId = "parent-scope-consent-accepted";
    await db.insert(learners).values({
      id: acceptedId,
      tenantId: T,
      firstName: "Consent",
      lastName: "Learner",
      guardianIds: ["parent-scope-consent-first"],
    });
    // The co-parent already has a learner of their own, so family-svc ANSWERS
    // the earlier miss with a roster and it is remembered for that learner.
    const own = { id: "parent-scope-consent-own", name: "Own Learner" };
    let roster: { id: string; name: string }[] = [own];
    const fetchSpy = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    // Not yet a guardian of either learner: no authority, and the miss is remembered per learner.
    expect(await resolveConsentDecisionAuthority(db, coParent, "parent-scope-consent-other")).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // The co-parent accepts the invitation, then decides consent for that learner.
    roster = [own, { id: acceptedId, name: "Consent Learner" }];
    clock.at(FLOOR_MS - 1);
    expect(await resolveConsentDecisionAuthority(db, coParent, acceptedId)).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    clock.at(FLOOR_MS);
    expect(await resolveConsentDecisionAuthority(db, coParent, acceptedId)).toEqual({
      authority: "guardian",
      guardianIds: ["parent-scope-consent-first", coParent.id],
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // The read scope and the consent authority share one memory: no third fetch.
    expect(await assertCanReadLearner(db, coParent, acceptedId)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // The earlier consent miss is still remembered for ITS learner: past the
    // floor, inside its 60s window, it is answered without a third fetch.
    clock.at(2 * FLOOR_MS);
    expect(await resolveConsentDecisionAuthority(db, coParent, "parent-scope-consent-other")).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("a parent the roster does not list gets no consent authority and no guardian entry", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const stranger = parentActor("parent-scope-consent-stranger");
    const learnerId = "parent-scope-consent-not-theirs";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Other",
      lastName: "Family",
      guardianIds: ["parent-scope-consent-owner"],
    });
    const fetchSpy = stubFamily(() => rosterOf([{ id: "parent-scope-consent-stranger-own", name: "Own Learner" }]));

    expect(await resolveConsentDecisionAuthority(db, stranger, learnerId)).toBeNull();
    expect(await assertCanReadLearner(db, stranger, learnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["parent-scope-consent-owner"]);
  });
});
