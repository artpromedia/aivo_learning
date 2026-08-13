import { describe, expect, it } from "vitest";
import { spedServicePrescriptions, spedTeamMemberships } from "@aivo/db";
import {
  requireComplianceAuthority,
  requireConsentDecisionAuthority,
  requireDistrictScope,
  requireGuardianOnLearner,
  requireSchoolScope,
  requireStaffOnLearner,
  requireTeamMembership,
  resolveIepLearnerAccess,
  type AuthClaims,
} from "./authz.js";

const LEARNER_ID = "00000000-0000-4000-8000-0000000000a1";
const TENANT_ID = "00000000-0000-4000-8000-0000000000b1";
const ACTOR_ID = "00000000-0000-4000-8000-0000000000c1";

/** Awaitable + `.limit()`-able chain, mimicking drizzle's query builder. */
function chain<T>(rows: T[]) {
  return {
    limit: async (n: number) => rows.slice(0, n),
    // Thenable so a bare `await db.select().from().where(...)` resolves to `rows`.
    then<TResult1 = T[], TResult2 = never>(
      onfulfilled?: ((value: T[]) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return Promise.resolve(rows).then(onfulfilled, onrejected);
    },
  };
}

interface FakeData {
  teamMemberships?: { role: string; planId: string }[];
  servicePrescriptions?: { id: string }[];
  /** Throws if queried — proves a hard-deny short-circuits before these lookups. */
  forbidQueries?: boolean;
}

function fakeDb(data: FakeData = {}) {
  return {
    select() {
      return {
        from(table: unknown) {
          if (data.forbidQueries) throw new Error("authz.ts queried sped_* after a hard deny");
          if (table === spedTeamMemberships) {
            return { where: () => chain(data.teamMemberships ?? []) };
          }
          if (table === spedServicePrescriptions) {
            return { where: () => chain(data.servicePrescriptions ?? []) };
          }
          return { where: () => chain([]) };
        },
      };
    },
  } as never;
}

function baseResolverReturning(result: {
  allow: boolean;
  relationship?: string;
  relationships?: string[];
  reason: string;
}) {
  return async () => ({
    allow: result.allow,
    relationship: result.relationship as never,
    relationships: (result.relationships ?? []) as never,
    reason: result.reason as never,
  });
}

describe("resolveIepLearnerAccess", () => {
  it("grants guardian access from the base platform resolver", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "PARENT" };
    const decision = await resolveIepLearnerAccess(fakeDb(), claims, LEARNER_ID, {
      resolveLearnerAccess: baseResolverReturning({
        allow: true,
        relationship: "guardian",
        relationships: ["guardian"],
        reason: "granted",
      }),
    });
    expect(decision.allow).toBe(true);
    expect(decision.relationship).toBe("guardian");
  });

  it("grants case-manager access purely from an active sped_team_memberships row", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" };
    const decision = await resolveIepLearnerAccess(
      fakeDb({ teamMemberships: [{ role: "case_manager", planId: "plan-1" }] }),
      claims,
      LEARNER_ID,
      {
        resolveLearnerAccess: baseResolverReturning({
          allow: false,
          relationships: [],
          reason: "no_active_relationship",
        }),
      },
    );
    expect(decision.allow).toBe(true);
    expect(decision.relationship).toBe("case_manager");
  });

  it("grants service-provider access from a sped_service_prescriptions assignment", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "THERAPIST" };
    const decision = await resolveIepLearnerAccess(
      fakeDb({ servicePrescriptions: [{ id: "svc-1" }] }),
      claims,
      LEARNER_ID,
      {
        resolveLearnerAccess: baseResolverReturning({
          allow: false,
          relationships: [],
          reason: "no_active_relationship",
        }),
      },
    );
    expect(decision.allow).toBe(true);
    expect(decision.relationship).toBe("service_provider");
  });

  it("denies with no_active_relationship when nothing matches", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" };
    const decision = await resolveIepLearnerAccess(fakeDb(), claims, LEARNER_ID, {
      resolveLearnerAccess: baseResolverReturning({
        allow: false,
        relationships: [],
        reason: "no_active_relationship",
      }),
    });
    expect(decision.allow).toBe(false);
    expect(decision.reason).toBe("no_active_relationship");
  });

  it("short-circuits on cross-tenant denial WITHOUT querying sped_* tables", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" };
    const decision = await resolveIepLearnerAccess(fakeDb({ forbidQueries: true }), claims, LEARNER_ID, {
      resolveLearnerAccess: baseResolverReturning({
        allow: false,
        relationships: [],
        reason: "cross_tenant_denied",
      }),
    });
    expect(decision.allow).toBe(false);
    expect(decision.reason).toBe("cross_tenant_denied");
  });

  it("denies unauthenticated requests before touching the db", async () => {
    const decision = await resolveIepLearnerAccess(
      fakeDb({ forbidQueries: true }),
      { sub: "" },
      LEARNER_ID,
    );
    expect(decision.allow).toBe(false);
    expect(decision.reason).toBe("unauthenticated");
  });

  it("passes through the platform_admin support-access reason", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "PLATFORM_ADMIN" };
    const decision = await resolveIepLearnerAccess(fakeDb(), claims, LEARNER_ID, {
      supportReason: "billing escalation ticket #123",
      resolveLearnerAccess: baseResolverReturning({
        allow: true,
        relationship: "platform_support",
        relationships: ["platform_support"],
        reason: "granted_support_access",
      }),
    });
    expect(decision.allow).toBe(true);
    expect(decision.reason).toBe("granted_support_access");
  });
});

describe("requireStaffOnLearner", () => {
  it("denies a bare guardian relationship — not staff", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "PARENT" };
    const decision = await requireStaffOnLearner(fakeDb(), claims, LEARNER_ID, "iep_plan_read", {
      resolveLearnerAccess: baseResolverReturning({
        allow: true,
        relationship: "guardian",
        relationships: ["guardian"],
        reason: "granted",
      }),
    });
    expect(decision.allow).toBe(false);
    expect(decision.reason).toBe("not_staff");
  });

  it("allows an ACCEPTED teacher relationship", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" };
    const decision = await requireStaffOnLearner(fakeDb(), claims, LEARNER_ID, "iep_plan_read", {
      resolveLearnerAccess: baseResolverReturning({
        allow: true,
        relationship: "teacher",
        relationships: ["teacher"],
        reason: "granted",
      }),
    });
    expect(decision.allow).toBe(true);
    expect(decision.relationship).toBe("teacher");
  });
});

describe("requireGuardianOnLearner", () => {
  it("denies a teacher relationship — family-portal path only", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" };
    const decision = await requireGuardianOnLearner(fakeDb(), claims, LEARNER_ID, {
      resolveLearnerAccess: baseResolverReturning({
        allow: true,
        relationship: "teacher",
        relationships: ["teacher"],
        reason: "granted",
      }),
    });
    expect(decision.allow).toBe(false);
  });
});

describe("requireTeamMembership", () => {
  it("requires a named team-membership/service-assignment relationship", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" };
    const denied = await requireTeamMembership(fakeDb(), claims, LEARNER_ID, "plan-1", {
      resolveLearnerAccess: baseResolverReturning({
        allow: true,
        relationship: "teacher",
        relationships: ["teacher"],
        reason: "granted",
      }),
    });
    expect(denied.allow).toBe(false);

    const allowed = await requireTeamMembership(
      fakeDb({ teamMemberships: [{ role: "special_education_teacher", planId: "plan-1" }] }),
      claims,
      LEARNER_ID,
      "plan-1",
      {
        resolveLearnerAccess: baseResolverReturning({
          allow: true,
          relationship: "teacher",
          relationships: ["teacher"],
          reason: "granted",
        }),
      },
    );
    expect(allowed.allow).toBe(true);
    expect(allowed.relationship).toBe("team_member");
  });
});

describe("requireConsentDecisionAuthority", () => {
  it("before rights transfer, allows a guardian and denies a bare self relationship", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "PARENT" };
    const guardian = await requireConsentDecisionAuthority(fakeDb(), claims, LEARNER_ID, false, {
      resolveLearnerAccess: baseResolverReturning({ allow: true, relationship: "guardian", relationships: ["guardian"], reason: "granted" }),
    });
    expect(guardian.allow).toBe(true);
    expect(guardian.relationship).toBe("guardian");

    const self = await requireConsentDecisionAuthority(fakeDb(), claims, LEARNER_ID, false, {
      resolveLearnerAccess: baseResolverReturning({ allow: true, relationship: "self", relationships: ["self"], reason: "granted" }),
    });
    expect(self.allow).toBe(false);
  });

  it("after rights transfer, allows the eligible student and denies a bare guardian", async () => {
    const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "LEARNER" };
    const self = await requireConsentDecisionAuthority(fakeDb(), claims, LEARNER_ID, true, {
      resolveLearnerAccess: baseResolverReturning({ allow: true, relationship: "self", relationships: ["self"], reason: "granted" }),
    });
    expect(self.allow).toBe(true);
    expect(self.relationship).toBe("self");

    const guardian = await requireConsentDecisionAuthority(fakeDb(), claims, LEARNER_ID, true, {
      resolveLearnerAccess: baseResolverReturning({ allow: true, relationship: "guardian", relationships: ["guardian"], reason: "granted" }),
    });
    expect(guardian.allow).toBe(false);
  });
});

describe("requireComplianceAuthority", () => {
  it("denies a bare DISTRICT_ADMIN role with no explicit compliance:manage permission", () => {
    const decision = requireComplianceAuthority({ sub: ACTOR_ID, role: "DISTRICT_ADMIN" });
    expect(decision.allow).toBe(false);
  });

  it("allows DISTRICT_ADMIN when the token carries an explicit compliance:manage grant", () => {
    const decision = requireComplianceAuthority({ sub: ACTOR_ID, role: "DISTRICT_ADMIN", permissions: ["compliance:manage"] });
    expect(decision.allow).toBe(true);
    expect(decision.relationship).toBe("district_admin");
  });

  it("allows PLATFORM_ADMIN via its wildcard permission with no explicit grant needed", () => {
    const decision = requireComplianceAuthority({ sub: ACTOR_ID, role: "PLATFORM_ADMIN" });
    expect(decision.allow).toBe(true);
  });

  it("rejects a service-token actor (sub === 'service')", () => {
    const decision = requireComplianceAuthority({ sub: "service", role: "DISTRICT_ADMIN", permissions: ["compliance:manage"] });
    expect(decision.allow).toBe(false);
    expect(decision.reason).toBe("unauthenticated");
  });

  it("rejects every other role even with the permission granted", () => {
    expect(requireComplianceAuthority({ sub: ACTOR_ID, role: "TEACHER", permissions: ["compliance:manage"] }).allow).toBe(false);
    expect(requireComplianceAuthority({ sub: ACTOR_ID, role: "SPED_LEAD", permissions: ["compliance:manage"] }).allow).toBe(false);
  });
});

describe("requireDistrictScope", () => {
  it("allows DISTRICT_ADMIN and PLATFORM_ADMIN, denies everyone else", () => {
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "DISTRICT_ADMIN" }, "district-1").allow).toBe(true);
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "PLATFORM_ADMIN" }, "district-1").allow).toBe(true);
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "TEACHER" }, "district-1").allow).toBe(false);
  });

  it("denies without a districtId", () => {
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "DISTRICT_ADMIN" }, "").allow).toBe(false);
  });
});

describe("requireSchoolScope", () => {
  it("allows SPED_LEAD and SCHOOL_ADMIN for their school", () => {
    expect(requireSchoolScope({ sub: ACTOR_ID, role: "SPED_LEAD" }, "school-1").allow).toBe(true);
    expect(requireSchoolScope({ sub: ACTOR_ID, role: "SCHOOL_ADMIN" }, "school-1").allow).toBe(true);
  });

  it("denies a bare teacher role", () => {
    expect(requireSchoolScope({ sub: ACTOR_ID, role: "TEACHER" }, "school-1").allow).toBe(false);
  });
});
