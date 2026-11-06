import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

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
import { assertCanReadLearner } from "../core/scope";
import { learners } from "../db/schema";
import {
  resetCaregiverScopeSyncTtl,
  syncCaregiverLearnersFromFamilySvc,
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
  resetCaregiverScopeSyncTtl();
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

function accessList(learnersInList: unknown[]) {
  return { learners: learnersInList, endedGrants: [] };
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

describe("syncCaregiverLearnersFromFamilySvc", () => {
  it("mirrors an accepted caregiver grant and authorizes the scope miss with the caller bearer", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-sync-accepted");
    const learnerId = "caregiver-sync-accepted-learner";
    const fetchSpy = stubAccessList(accessList([grant(learnerId)]));

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(true);

    const mirrored = await localLearner(learnerId);
    expect(mirrored?.firstName).toBe("Learner");
    expect(mirrored?.guardianIds).toEqual([actor.id]);
    const [input, init] = fetchSpy.mock.calls[0]!;
    expect(String(input)).toBe(ACCESS_URL);
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${ownToken}`);
  });

  it.each(["PENDING", "REVOKED", "EXPIRED", "SUSPENDED"])(
    "does not authorize a %s caregiver entry",
    async (status) => {
      process.env[ENV_KEY] = FAMILY_URL;
      const actor = caregiver(`caregiver-sync-${status.toLowerCase()}`);
      const learnerId = `caregiver-sync-${status.toLowerCase()}-learner`;
      stubAccessList(accessList([grant(learnerId, "caregiver", status)]));

      expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
      expect(await localLearner(learnerId)).toBeUndefined();
    },
  );

  it("does not authorize an accepted non-caregiver relationship", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-sync-parent-link");
    const learnerId = "caregiver-sync-parent-link-learner";
    stubAccessList(accessList([grant(learnerId, "parent")]));

    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
    expect(await localLearner(learnerId)).toBeUndefined();
  });

  it("fails closed on an upstream error or network failure without changing local state", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-sync-fail-closed");
    const learnerId = "caregiver-sync-fail-closed-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Existing",
      lastName: "Learner",
      guardianIds: ["existing-parent"],
    });

    stubAccessList(accessList([grant(learnerId)]), 500);
    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["existing-parent"]);

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }));
    expect(await assertCanReadLearner(db, actor, learnerId)).toBe(false);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["existing-parent"]);
  });

  it("suppresses a second successful list request within the 60-second TTL", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-sync-ttl");
    const fetchSpy = stubAccessList(accessList([grant("caregiver-sync-ttl-learner")]));

    expect(await syncCaregiverLearnersFromFamilySvc(db, actor)).toBe(true);
    expect(await syncCaregiverLearnersFromFamilySvc(db, actor)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("appends to existing guardianIds without replacing them", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const actor = caregiver("caregiver-sync-additive");
    const learnerId = "caregiver-sync-additive-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Existing",
      lastName: "Learner",
      guardianIds: ["existing-parent"],
    });
    stubAccessList(accessList([grant(learnerId)]));

    expect(await syncCaregiverLearnersFromFamilySvc(db, actor)).toBe(true);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["existing-parent", actor.id]);
  });

  it("uses caregiver grants on a caregiver scope miss, not on a parent scope miss", async () => {
    process.env[ENV_KEY] = FAMILY_URL;
    const parent: Actor = { id: "parent-scope-sync-miss", role: "parent", tenantId: T };
    const learnerId = "parent-scope-sync-miss-learner";
    await db.insert(learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Parent",
      lastName: "Learner",
      guardianIds: ["other-parent"],
    });
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === `${FAMILY_URL}/api/family/activity-feed/${parent.id}`) {
        return new Response(JSON.stringify({ learners: [] }), { status: 200 });
      }
      return new Response(JSON.stringify(accessList([])), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    expect(await assertCanReadLearner(db, parent, learnerId)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
      `${FAMILY_URL}/api/family/activity-feed/${parent.id}`,
    );
    expect(fetchSpy).not.toHaveBeenCalledWith(ACCESS_URL, expect.anything());
  });
});
