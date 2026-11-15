/**
 * O37: the recommendation inbox is scoped to the learners a parent may read
 * by ONE local read (core/scope readableLearnerIds), not by a scope check per
 * row.
 *
 * Per row, every recommendation about another family's learner in the
 * tenant was a guardian-scope miss, and each miss asked family-svc for the
 * parent's roster. The 5 s per-parent floor bounded that, but a parent who
 * kept opening the inbox still drove one roster fetch per 5 s for learners
 * that were never theirs.
 *
 * Pinned on the real service function against an isolated PGlite store,
 * with family-svc stubbed at the fetch boundary:
 *  - the parent sees exactly their learners' recommendations and the inbox
 *    asks family-svc nothing, however often and however far apart it is read;
 *  - a read filtered to one learner keeps the per-learner check, so a
 *    learner known only to family-svc is still mirrored on that read;
 *  - an admin still sees the tenant's recommendations;
 *  - a caregiver's inbox (O37 follow-up) lists the learners they guard and
 *    those of their accepted grants, including a grant learner with no local
 *    `learners` row (the per-row caregiverHasAcceptedGrant showed it, and the
 *    bulk read dropped it), and nothing else: not another family's learner,
 *    not a pending, ended or non-caregiver grant, not another tenant's row.
 * Every id, name and token is synthetic.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const FAMILY = "http://family-svc.reco-scope.test";
const PARENT = "reco-scope-parent";
const OWN = "reco-scope-own-learner";
const OTHERS = ["reco-scope-other-1", "reco-scope-other-2", "reco-scope-other-3"];
const FAMILY_ONLY = "reco-scope-family-only-learner";
const CAREGIVER = "reco-scope-caregiver";
const CG_GUARDED = "reco-scope-cg-guarded";
const CG_GRANT_LOCAL = "reco-scope-cg-grant-local";
const CG_GRANT_UNMIRRORED = "reco-scope-cg-grant-unmirrored";
const CG_PENDING = "reco-scope-cg-pending";
const CG_ENDED = "reco-scope-cg-ended";
const CG_PARENT_REL = "reco-scope-cg-parent-relationship";
const OTHER_TENANT = "reco-scope-other-tenant";

let T: string;

async function db() {
  const { getDb } = await import("../db/client");
  return getDb();
}

async function seedLearner(id: string, guardianIds: string[]) {
  const s = await import("../db/schema");
  await (await db()).insert(s.learners).values({ id, tenantId: T, firstName: "Synthetic", lastName: "Learner", guardianIds });
}

async function seedRecommendation(learnerId: string, tenantId?: string) {
  const s = await import("../db/schema");
  await (await db()).insert(s.iepRecommendations).values({
    tenantId: tenantId ?? T,
    learnerId,
    profileId: `profile-${learnerId}`,
    type: "goal_target",
    title: "Synthetic recommendation",
    rationale: "Synthetic rationale",
    idempotencyKey: `reco-scope-${learnerId}${tenantId ? `-${tenantId}` : ""}`,
  });
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-reco-scope-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  await db();
  await seedLearner(OWN, [PARENT]);
  for (const id of OTHERS) await seedLearner(id, ["reco-scope-another-parent"]);
  // Known locally (another guardian) but this parent's guardianship lives only in family-svc so far.
  await seedLearner(FAMILY_ONLY, ["reco-scope-first-guardian"]);
  for (const id of [OWN, ...OTHERS, FAMILY_ONLY]) await seedRecommendation(id);
  // The caregiver's learners: one they guard locally, one granted with a
  // local row, one granted with NO local row, and grants that must not count.
  await seedLearner(CG_GUARDED, [CAREGIVER]);
  await seedLearner(CG_GRANT_LOCAL, ["reco-scope-cg-family-parent"]);
  for (const id of [CG_GUARDED, CG_GRANT_LOCAL, CG_GRANT_UNMIRRORED, CG_PENDING, CG_ENDED, CG_PARENT_REL]) await seedRecommendation(id);
  // A row about a granted learner in ANOTHER tenant: the inbox is tenant-scoped.
  await seedRecommendation(CG_GRANT_UNMIRRORED, OTHER_TENANT);
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: PARENT, role: "parent", tenantId: T, accessToken: "synthetic-reco-token" });
}, 120_000);

afterEach(async () => {
  delete process.env.FAMILY_SVC_URL;
  const { resetCaregiverAccessListCache } = await import("../services/family/caregiver-scope-sync");
  resetCaregiverAccessListCache();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  const { resetGuardianScopeSyncTtl } = await import("../services/family/guardian-scope-sync");
  resetGuardianScopeSyncTtl();
});

function stubRoster() {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(
        JSON.stringify({ learners: [{ id: OWN, name: "Own Learner" }, { id: FAMILY_ONLY, name: "Family Only" }] }),
        { status: 200 },
      );
    }),
  );
  return calls;
}

const parent = () => ({ id: PARENT, role: "parent" as const, tenantId: T });

describe("O37: the parent's recommendation inbox", () => {
  it("lists only the parent's learners and asks family-svc nothing, read after read", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const calls = stubRoster();
    const start = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(start);
    const { listRecommendations } = await import("../services/iep/recommendations");

    for (const offset of [0, 5_000, 10_000, 60_000]) {
      now.mockReturnValue(start + offset);
      const rows = await listRecommendations(await db(), parent() as never);
      expect(rows.map((r) => r.learnerId)).toEqual([OWN]);
    }
    // Old code: the other families' rows were scope misses, one roster fetch per floor.
    expect(calls).toEqual([]);
  });

  it("a read filtered to one learner keeps the per-learner check and mirrors a family-svc-only guardianship", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const calls = stubRoster();
    const { listRecommendations } = await import("../services/iep/recommendations");

    const rows = await listRecommendations(await db(), parent() as never, { learnerId: FAMILY_ONLY });
    expect(rows.map((r) => r.learnerId)).toEqual([FAMILY_ONLY]);
    expect(calls).toEqual([`${FAMILY}/api/family/activity-feed/${PARENT}`]);

    // Once mirrored, the inbox lists it too, still without asking family-svc.
    const inbox = await listRecommendations(await db(), parent() as never);
    expect(inbox.map((r) => r.learnerId).sort()).toEqual([FAMILY_ONLY, OWN].sort());
    expect(calls).toHaveLength(1);
  });

  it("an admin still sees every recommendation in the tenant", async () => {
    const { listRecommendations } = await import("../services/iep/recommendations");
    const rows = await listRecommendations(await db(), { id: "reco-scope-admin", role: "district_admin", tenantId: T } as never);
    // The store's seed data adds its own learners' rows; ours are all there.
    expect(rows.map((r) => r.learnerId)).toEqual(expect.arrayContaining([OWN, ...OTHERS, FAMILY_ONLY]));
  });
});

describe("O37 follow-up: the caregiver's recommendation inbox", () => {
  const caregiver = () => ({ id: CAREGIVER, role: "caregiver" as const, tenantId: T });

  async function asCaregiver() {
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    currentCookie = await sealSession({ userId: CAREGIVER, role: "caregiver", tenantId: T, accessToken: "synthetic-reco-cg-token" });
  }

  function stubAccessList() {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return new Response(
          JSON.stringify({
            learners: [
              { learnerId: CG_GRANT_LOCAL, relationship: "caregiver", status: "ACCEPTED" },
              { learnerId: CG_GRANT_UNMIRRORED, relationship: "caregiver", status: "ACCEPTED" },
              { learnerId: CG_PENDING, relationship: "caregiver", status: "PENDING" },
              { learnerId: CG_PARENT_REL, relationship: "guardian", status: "ACCEPTED" },
            ],
            endedGrants: [{ learnerId: CG_ENDED, endedAt: "2026-10-01T00:00:00.000Z", reason: "revoked" }],
          }),
          { status: 200 },
        );
      }),
    );
    return calls;
  }

  it("lists guarded and granted learners, a grant learner with no local row included, and nothing else", async () => {
    await asCaregiver();
    process.env.FAMILY_SVC_URL = FAMILY;
    const calls = stubAccessList();
    const { listRecommendations } = await import("../services/iep/recommendations");
    const rows = await listRecommendations(await db(), caregiver() as never);
    // The bulk read dropped CG_GRANT_UNMIRRORED (no local learners row).
    expect(rows.map((r) => r.learnerId).sort()).toEqual([CG_GUARDED, CG_GRANT_LOCAL, CG_GRANT_UNMIRRORED].sort());
    expect(rows.every((r) => r.tenantId === T)).toBe(true);
    expect(calls).toEqual([`${FAMILY}/api/access/learners`]);
  });

  it("shows the same learners the per-learner check allows", async () => {
    await asCaregiver();
    process.env.FAMILY_SVC_URL = FAMILY;
    stubAccessList();
    const { listRecommendations } = await import("../services/iep/recommendations");
    const inbox = (await listRecommendations(await db(), caregiver() as never)).map((r) => r.learnerId).sort();
    const perLearner: string[] = [];
    for (const id of [OWN, ...OTHERS, FAMILY_ONLY, CG_GUARDED, CG_GRANT_LOCAL, CG_GRANT_UNMIRRORED, CG_PENDING, CG_ENDED, CG_PARENT_REL]) {
      const rows = await listRecommendations(await db(), caregiver() as never, { learnerId: id });
      perLearner.push(...rows.map((r) => r.learnerId));
    }
    expect(inbox).toEqual(perLearner.sort());
  });

  it("with family-svc unreachable, lists only the locally guarded learner", async () => {
    await asCaregiver();
    process.env.FAMILY_SVC_URL = FAMILY;
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("unreachable"); }));
    const { listRecommendations } = await import("../services/iep/recommendations");
    const rows = await listRecommendations(await db(), caregiver() as never);
    expect(rows.map((r) => r.learnerId)).toEqual([CG_GUARDED]);
  });
});
