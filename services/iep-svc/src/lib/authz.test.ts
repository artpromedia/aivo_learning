import { describe, expect, it } from "vitest";
import { schoolAdminAssignments, schools, spedIepVersions, spedServicePrescriptions, spedTeamMemberships } from "@aivo/db";
import {
  requireComplianceAuthority,
  requireConsentDecisionAuthority,
  requireDistrictScope,
  requireGuardianOnLearner,
  requireDurableSchoolScope,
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
  teamMemberships?: { role: string; planId: string; expiresAt?: Date | null; canApprove?: boolean; advisory?: boolean }[];
  /** Joined prescription→version rows, as the resolver's innerJoin returns them. */
  servicePrescriptions?: { id: string; planId?: string; startDate?: string; endDate?: string | null; versionState?: string }[];
  schoolAssignments?: { id: string }[];
  schoolRows?: { id: string; tenantId: string }[];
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
            return {
              where: () =>
                chain(
                  (data.teamMemberships ?? []).map((m) => ({
                    role: m.role,
                    planId: m.planId,
                    canReview: false,
                    canApprove: m.canApprove ?? false,
                    canConsent: false,
                    signatureRequired: false,
                    advisory: m.advisory ?? false,
                    expiresAt: m.expiresAt ?? null,
                  })),
                ),
            };
          }
          if (table === spedServicePrescriptions) {
            return {
              innerJoin: (joined: unknown) => {
                if (joined !== spedIepVersions) throw new Error("provider lookup must join sped_iep_versions");
                return {
                  where: () =>
                    chain(
                      (data.servicePrescriptions ?? []).map((p) => ({
                        id: p.id,
                        planId: p.planId ?? "plan-1",
                        startDate: p.startDate ?? "2020-01-01",
                        endDate: p.endDate === undefined ? null : p.endDate,
                        versionState: p.versionState ?? "active",
                      })),
                    ),
                };
              },
            };
          }
          if (table === schoolAdminAssignments) return { where: () => chain(data.schoolAssignments ?? []) };
          if (table === schools) return { where: () => chain(data.schoolRows ?? []) };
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

  it("round 2 / R: a learner released from the district grants no school team or provider authority; the guardian keeps access", async () => {
    const released = {
      id: LEARNER_ID,
      tenantId: TENANT_ID,
      schoolId: null,
      districtId: null,
      parentId: ACTOR_ID,
      userId: "u",
      districtReleasedAt: "2026-11-02T12:00:00.000Z",
    };
    const staff = await resolveIepLearnerAccess(
      fakeDb({ teamMemberships: [{ role: "case_manager", planId: "plan-1" }], servicePrescriptions: [{ id: "svc-1" }] }),
      { sub: ACTOR_ID, tenantId: TENANT_ID, role: "THERAPIST" },
      LEARNER_ID,
      {
        resolveLearnerAccess: async () =>
          ({ allow: false, relationships: [], reason: "no_active_relationship", learner: released }) as never,
      },
    );
    expect(staff.allow).toBe(false);
    expect(staff.reason).toBe("no_active_relationship");
    const parent = await resolveIepLearnerAccess(
      fakeDb({ forbidQueries: true }),
      { sub: ACTOR_ID, tenantId: TENANT_ID, role: "PARENT" },
      LEARNER_ID,
      {
        resolveLearnerAccess: async () =>
          ({ allow: true, relationship: "guardian", relationships: ["guardian"], reason: "granted", learner: released }) as never,
      },
    );
    expect(parent.allow).toBe(true);
    expect(parent.relationship).toBe("guardian");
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
  it("allows DISTRICT_ADMIN and PLATFORM_ADMIN, denies everyone else including sponsor roles (J1.4)", () => {
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "DISTRICT_ADMIN" }, "district-1").allow).toBe(true);
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "PLATFORM_ADMIN" }, "district-1").allow).toBe(true);
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "TEACHER" }, "district-1").allow).toBe(false);
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "FOUNDATION_ADMIN" }, "district-1").allow).toBe(false);
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "NONPROFIT_ADMIN" }, "district-1").allow).toBe(false);
  });

  it("denies without a districtId", () => {
    expect(requireDistrictScope({ sub: ACTOR_ID, role: "DISTRICT_ADMIN" }, "").allow).toBe(false);
  });
});

describe("requireDurableSchoolScope", () => {
  const SCHOOL = "00000000-0000-4000-8000-0000000000e1";

  it("allows SPED_LEAD / SCHOOL_ADMIN only with an active school_admin_assignments row for THAT school", async () => {
    const assigned = await requireDurableSchoolScope(fakeDb({ schoolAssignments: [{ id: "a1" }] }), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "SPED_LEAD" }, SCHOOL, { sensitivity: "aggregate" });
    expect(assigned.allow).toBe(true);
    expect(assigned.relationship).toBe("sped_lead");

    const unassigned = await requireDurableSchoolScope(fakeDb({ schoolAssignments: [] }), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "SCHOOL_ADMIN" }, SCHOOL, { sensitivity: "aggregate" });
    expect(unassigned.allow).toBe(false);
    expect(unassigned.reason).toBe("no_active_relationship");
  });

  it("denies a bare teacher role, sponsor roles (J1.4), and a missing schoolId", async () => {
    const own = fakeDb({ schoolRows: [{ id: SCHOOL, tenantId: TENANT_ID }] });
    expect((await requireDurableSchoolScope(fakeDb(), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" }, SCHOOL, { sensitivity: "aggregate" })).allow).toBe(false);
    expect((await requireDurableSchoolScope(own, { sub: ACTOR_ID, tenantId: TENANT_ID, role: "FOUNDATION_ADMIN" }, SCHOOL, { sensitivity: "aggregate" })).allow).toBe(false);
    expect((await requireDurableSchoolScope(own, { sub: ACTOR_ID, tenantId: TENANT_ID, role: "NONPROFIT_ADMIN" }, SCHOOL, { sensitivity: "identified", supportReason: "grant check" })).allow).toBe(false);
    expect((await requireDurableSchoolScope(fakeDb(), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "SPED_LEAD" }, "", { sensitivity: "aggregate" })).reason).toBe("invalid_input");
  });

  it("DISTRICT_ADMIN: own-tenant school aggregates need no reason; identified rows need one; another tenant's school is denied", async () => {
    const own = fakeDb({ schoolRows: [{ id: SCHOOL, tenantId: TENANT_ID }] });
    const agg = await requireDurableSchoolScope(own, { sub: ACTOR_ID, tenantId: TENANT_ID, role: "DISTRICT_ADMIN" }, SCHOOL, { sensitivity: "aggregate" });
    expect(agg.allow).toBe(true);
    expect(agg.reason).toBe("granted");

    const identifiedNoReason = await requireDurableSchoolScope(own, { sub: ACTOR_ID, tenantId: TENANT_ID, role: "DISTRICT_ADMIN" }, SCHOOL, { sensitivity: "identified" });
    expect(identifiedNoReason.allow).toBe(false);
    expect(identifiedNoReason.reason).toBe("admin_requires_reason");

    const identified = await requireDurableSchoolScope(own, { sub: ACTOR_ID, tenantId: TENANT_ID, role: "DISTRICT_ADMIN" }, SCHOOL, { sensitivity: "identified", supportReason: "ticket #9" });
    expect(identified.allow).toBe(true);
    expect(identified.reason).toBe("granted_support_access");

    const foreign = fakeDb({ schoolRows: [{ id: SCHOOL, tenantId: "other-tenant" }] });
    expect((await requireDurableSchoolScope(foreign, { sub: ACTOR_ID, tenantId: TENANT_ID, role: "DISTRICT_ADMIN" }, SCHOOL, { sensitivity: "aggregate" })).allow).toBe(false);
    expect((await requireDurableSchoolScope(fakeDb({ schoolRows: [] }), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "DISTRICT_ADMIN" }, SCHOOL, { sensitivity: "aggregate" })).allow).toBe(false);
  });
});

describe("service-provider window (P0-03)", () => {
  const NOW = new Date("2026-09-03T12:00:00Z");
  const claims: AuthClaims = { sub: ACTOR_ID, tenantId: TENANT_ID, role: "THERAPIST" };
  const noBase = baseResolverReturning({ allow: false, relationships: [], reason: "no_active_relationship" });

  it("grants only for a prescription on the ACTIVE version whose window contains today", async () => {
    const current = await resolveIepLearnerAccess(fakeDb({ servicePrescriptions: [{ id: "rx", startDate: "2026-08-01", endDate: "2027-06-30", versionState: "active" }] }), claims, LEARNER_ID, { resolveLearnerAccess: noBase, now: NOW });
    expect(current.allow).toBe(true);
    expect(current.relationship).toBe("service_provider");
    expect(current.activePrescriptionIds).toEqual(["rx"]);
  });

  it.each([
    ["future", { startDate: "2026-10-01", endDate: "2027-06-30", versionState: "active" }],
    ["expired", { startDate: "2025-08-01", endDate: "2026-06-30", versionState: "active" }],
    ["superseded version", { startDate: "2026-08-01", endDate: "2027-06-30", versionState: "superseded" }],
    ["draft version", { startDate: "2026-08-01", endDate: "2027-06-30", versionState: "draft" }],
  ])("denies a %s assignment", async (_label, rx) => {
    const d = await resolveIepLearnerAccess(fakeDb({ servicePrescriptions: [{ id: "rx", ...rx }] }), claims, LEARNER_ID, { resolveLearnerAccess: noBase, now: NOW });
    expect(d.allow).toBe(false);
    expect(d.reason).toBe("no_active_relationship");
  });
});

describe("team-membership expiry and family roster rows", () => {
  const NOW = new Date("2026-09-03T12:00:00Z");
  const noBase = baseResolverReturning({ allow: false, relationships: [], reason: "no_active_relationship" });

  it("an expired case_manager row grants nothing", async () => {
    const d = await resolveIepLearnerAccess(fakeDb({ teamMemberships: [{ role: "case_manager", planId: "plan-1", expiresAt: new Date("2026-01-01T00:00:00Z") }] }), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" }, LEARNER_ID, { resolveLearnerAccess: noBase, now: NOW });
    expect(d.allow).toBe(false);
  });

  it("a parent_guardian roster row does not create a staff team_member relationship", async () => {
    const d = await resolveIepLearnerAccess(fakeDb({ teamMemberships: [{ role: "parent_guardian", planId: "plan-1" }] }), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "PARENT" }, LEARNER_ID, {
      resolveLearnerAccess: baseResolverReturning({ allow: true, relationship: "guardian", relationships: ["guardian"], reason: "granted" }),
      now: NOW,
    });
    expect(d.allow).toBe(true);
    expect(d.relationships).toEqual(["guardian"]);
    expect(d.teamMemberships).toEqual([]);
  });

  it("exposes membership capability flags for the action policy", async () => {
    const d = await resolveIepLearnerAccess(fakeDb({ teamMemberships: [{ role: "lea_representative", planId: "plan-1", canApprove: true }] }), { sub: ACTOR_ID, tenantId: TENANT_ID, role: "TEACHER" }, LEARNER_ID, { resolveLearnerAccess: noBase, now: NOW });
    expect(d.allow).toBe(true);
    expect(d.relationship).toBe("team_member");
    expect(d.teamMemberships?.[0]).toMatchObject({ planId: "plan-1", role: "lea_representative", canApprove: true, advisory: false });
  });
});
