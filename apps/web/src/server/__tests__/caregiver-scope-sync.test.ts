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

describe("guardian roster sync TTL", () => {
  it("still mirrors a just-accepted learner after an earlier miss for a different learner", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent: Actor = { id: "parent-scope-ttl-per-learner", role: "parent", tenantId: T };
    const newLearnerId = "parent-scope-ttl-new-learner";
    let roster: { id: string; name: string }[] = [];
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ learners: roster }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    expect(await assertCanReadLearner(db, parent, "parent-scope-ttl-other-learner")).toBe(false);

    // The guardian accepts the invite and opens the assessment a few seconds later.
    clock.mockReturnValue(now + 6_000);
    roster = [{ id: newLearnerId, name: "New Learner" }];
    expect(await assertCanReadLearner(db, parent, newLearnerId)).toBe(true);
    expect((await localLearner(newLearnerId))?.guardianIds).toEqual([parent.id]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("a burst of misses across many unrelated learners costs one roster fetch", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent: Actor = { id: "parent-scope-ttl-burst", role: "parent", tenantId: T };
    const fetchSpy = stubAccessList({ learners: [] });

    for (let i = 0; i < 5; i++) {
      expect(await assertCanReadLearner(db, parent, `parent-scope-ttl-burst-learner-${i}`)).toBe(false);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not re-fetch the roster for a repeated miss on the same learner within the TTL", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent: Actor = { id: "parent-scope-ttl-repeat", role: "parent", tenantId: T };
    const fetchSpy = stubAccessList({ learners: [] });

    expect(await assertCanReadLearner(db, parent, "parent-scope-ttl-repeat-learner")).toBe(false);
    expect(await assertCanReadLearner(db, parent, "parent-scope-ttl-repeat-learner")).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
