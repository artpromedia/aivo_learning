/**
 * resolveLearnerAccess — the opt-in learner-session "self" rule.
 *
 * A web learner (PIN login) carries sub = learners.id and no learnerId
 * claim; an identity-svc learner carries sub = users.id with the row id in
 * the learnerId claim. Both are the same human as learners.userId. The rule
 * is opt-in (`learnerSession`), LEARNER-role only, tenant-matched, and
 * never names another learner.
 *
 * Unit level: a fake db answers the learners lookup by id and returns no
 * relationship rows, so any "self" seen here comes from the rule under test.
 * (The real-Postgres route suite is services/tutor-svc/tests/
 * learner-self-access.db.test.ts.)
 */
import { describe, expect, it } from "vitest";
import { resolveLearnerAccess, requireLearnerRelationship } from "../learner-access.js";
import { learners } from "../schema/index.js";

const TENANT_A = "aaaaaaaa-0000-4000-8000-000000000001";
const TENANT_B = "bbbbbbbb-0000-4000-8000-000000000002";
const PARENT = "cccccccc-0000-4000-8000-000000000003";
const ME = { id: "11111111-0000-4000-8000-00000000000a", userId: "11111111-0000-4000-8000-00000000000b" };
const SIBLING = { id: "22222222-0000-4000-8000-00000000000a", userId: "22222222-0000-4000-8000-00000000000b" };
const ELSEWHERE = { id: "33333333-0000-4000-8000-00000000000a", userId: "33333333-0000-4000-8000-00000000000b" };
const RELEASED = { id: "44444444-0000-4000-8000-00000000000a", userId: "44444444-0000-4000-8000-00000000000b" };

const rows: Record<string, Record<string, unknown>> = {
  [ME.id]: { ...ME, tenantId: TENANT_A, schoolId: null, districtId: null, parentId: PARENT, districtReleasedAt: null },
  [SIBLING.id]: { ...SIBLING, tenantId: TENANT_A, schoolId: null, districtId: null, parentId: PARENT, districtReleasedAt: null },
  [ELSEWHERE.id]: { ...ELSEWHERE, tenantId: TENANT_B, schoolId: null, districtId: null, parentId: PARENT, districtReleasedAt: null },
  [RELEASED.id]: {
    ...RELEASED,
    tenantId: TENANT_A,
    schoolId: "55555555-0000-4000-8000-000000000005",
    districtId: null,
    parentId: PARENT,
    districtReleasedAt: new Date("2026-10-01T00:00:00Z"),
  },
};

/** Minimal drizzle-shaped fake: the learners lookup returns the row whose id
 *  is the learnerId under test; every relationship table returns nothing. */
function fakeDb(learnerId: string) {
  return {
    select() {
      return {
        from(table: unknown) {
          const result = table === learners ? (rows[learnerId] ? [rows[learnerId]] : []) : [];
          const chain = {
            where() {
              return chain;
            },
            limit() {
              return Promise.resolve(result);
            },
            then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
              return Promise.resolve(result).then(resolve, reject);
            },
          };
          return chain;
        },
      };
    },
  } as never;
}

function decide(input: {
  actorId: string;
  actorRole: string | undefined;
  actorTenantId: string | undefined;
  learnerId: string;
  learnerSession?: { learnerIdClaim?: string | null };
}) {
  return resolveLearnerAccess(fakeDb(input.learnerId), input);
}

const webMe = { actorId: ME.id, actorRole: "learner", actorTenantId: TENANT_A, learnerSession: {} };
const identityMe = {
  actorId: ME.userId,
  actorRole: "learner",
  actorTenantId: TENANT_A,
  learnerSession: { learnerIdClaim: ME.id },
};

describe("resolveLearnerAccess learner-session self", () => {
  it("the web identity (sub = learners.id) is self for its own row when the caller opts in", async () => {
    const d = await decide({ ...webMe, learnerId: ME.id });
    expect(d.allow).toBe(true);
    expect(d.relationship).toBe("self");
    expect(d.relationships).toEqual(["self"]);
  });

  it("the identity-issued token (sub = users.id + learnerId claim) is self, with or without the opt-in", async () => {
    expect((await decide({ ...identityMe, learnerId: ME.id })).relationship).toBe("self");
    const { learnerSession: _omit, ...withoutOptIn } = identityMe;
    expect((await decide({ ...withoutOptIn, learnerId: ME.id })).relationship).toBe("self");
  });

  it("a verified learnerId claim alone names the row (sub not the learner's users.id)", async () => {
    const d = await decide({
      actorId: "99999999-0000-4000-8000-000000000009",
      actorRole: "learner",
      actorTenantId: TENANT_A,
      learnerId: ME.id,
      learnerSession: { learnerIdClaim: ME.id },
    });
    expect(d.relationship).toBe("self");
  });

  it("the role match is case-insensitive (JWT roles are UPPERCASE)", async () => {
    expect((await decide({ ...webMe, actorRole: "LEARNER", learnerId: ME.id })).relationship).toBe("self");
  });

  it("without the opt-in, the web identity stays refused (the old rule, unchanged for every other caller)", async () => {
    const d = await decide({ actorId: ME.id, actorRole: "learner", actorTenantId: TENANT_A, learnerId: ME.id });
    expect(d).toMatchObject({ allow: false, reason: "no_active_relationship" });
  });

  it("refuses another learner in the same tenant, with either identity", async () => {
    for (const me of [webMe, identityMe]) {
      const d = await decide({ ...me, learnerId: SIBLING.id });
      expect(d).toMatchObject({ allow: false, reason: "no_active_relationship" });
      expect(d.relationships).toEqual([]);
    }
  });

  it("refuses a learner in another tenant, with either identity", async () => {
    for (const me of [webMe, identityMe]) {
      expect(await decide({ ...me, learnerId: ELSEWHERE.id })).toMatchObject({ allow: false, reason: "cross_tenant_denied" });
    }
    // Even naming the other-tenant row id as its own sub/claim.
    const d = await decide({
      actorId: ELSEWHERE.id,
      actorRole: "learner",
      actorTenantId: TENANT_A,
      learnerId: ELSEWHERE.id,
      learnerSession: { learnerIdClaim: ELSEWHERE.id },
    });
    expect(d).toMatchObject({ allow: false, reason: "cross_tenant_denied" });
  });

  it("refuses a non-learner role whose sub (or claim) equals the learners.id", async () => {
    for (const role of ["parent", "teacher", "caregiver", "therapist", "school_admin", "sped_lead", "service", undefined]) {
      const bySub = await decide({ actorId: ME.id, actorRole: role, actorTenantId: TENANT_A, learnerId: ME.id, learnerSession: {} });
      expect(bySub.allow, `${role} by sub`).toBe(false);
      expect(bySub.relationships).not.toContain("self");
      const byClaim = await decide({
        actorId: "99999999-0000-4000-8000-000000000009",
        actorRole: role,
        actorTenantId: TENANT_A,
        learnerId: ME.id,
        learnerSession: { learnerIdClaim: ME.id },
      });
      expect(byClaim.allow, `${role} by claim`).toBe(false);
    }
    // district/platform admins keep their own rules: no reason, no access.
    expect(
      await decide({ actorId: ME.id, actorRole: "district_admin", actorTenantId: TENANT_A, learnerId: ME.id, learnerSession: {} }),
    ).toMatchObject({ allow: false, reason: "admin_requires_reason" });
    expect(
      await decide({ actorId: ME.id, actorRole: "platform_admin", actorTenantId: TENANT_A, learnerId: ME.id, learnerSession: {} }),
    ).toMatchObject({ allow: false, reason: "admin_requires_reason" });
  });

  it("an empty or absent claim never matches", async () => {
    for (const learnerIdClaim of ["", null, undefined]) {
      const d = await decide({
        actorId: "99999999-0000-4000-8000-000000000009",
        actorRole: "learner",
        actorTenantId: TENANT_A,
        learnerId: ME.id,
        learnerSession: { learnerIdClaim },
      });
      expect(d.allow).toBe(false);
    }
  });

  it("a released learner keeps self with both identities, exactly as the users.id rule already did", async () => {
    const legacy = await decide({ actorId: RELEASED.userId, actorRole: "learner", actorTenantId: TENANT_A, learnerId: RELEASED.id });
    expect(legacy.relationship).toBe("self");
    expect((await decide({ ...webMe, actorId: RELEASED.id, learnerId: RELEASED.id })).relationship).toBe("self");
    expect(
      (await decide({ ...identityMe, actorId: RELEASED.userId, learnerSession: { learnerIdClaim: RELEASED.id }, learnerId: RELEASED.id }))
        .relationship,
    ).toBe("self");
  });

  it("requireLearnerRelationship(['self']) accepts the web identity only with the opt-in", async () => {
    const withOptIn = await requireLearnerRelationship(fakeDb(ME.id), { ...webMe, learnerId: ME.id }, ["self"]);
    expect(withOptIn.allow).toBe(true);
    const without = await requireLearnerRelationship(
      fakeDb(ME.id),
      { actorId: ME.id, actorRole: "learner", actorTenantId: TENANT_A, learnerId: ME.id },
      ["self"],
    );
    expect(without.allow).toBe(false);
  });
});
