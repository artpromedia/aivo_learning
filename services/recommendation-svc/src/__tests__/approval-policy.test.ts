/**
 * Wave C (G5) — approval delegation enforcement.
 *
 * Three layers under test:
 *   1. requireApprovalPermission: the role × type × tenant-policy gate.
 *   2. normalizeApprovalPolicy / loadApprovalPolicy: fail-safe policy
 *      loading (any miss → parent-only).
 *   3. The decision ROUTES: a teacher accept 403s in a parent-only tenant
 *      and lands in a delegated one — proven against the real Fastify app.
 */
import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  requireApprovalPermission,
  RecommendationPolicyError,
} from "../services/recommendation-policy.js";
import { normalizeApprovalPolicy } from "../services/approval-policy.js";
import {
  registerRecommendationRoutes,
  clearRecommendationStoreForTest,
  seedRecommendationForTest,
} from "../routes/recommendations.js";
import type { ProfileRecommendation } from "../services/types.js";

const DELEGATED = { teacherApproval: true, caregiverApproval: true };

function rec(
  type: ProfileRecommendation["type"],
  overrides: Partial<ProfileRecommendation> = {},
): ProfileRecommendation {
  const now = new Date().toISOString();
  return {
    id: "rec-pol-1",
    learnerId: "lrn-pol-1",
    type,
    title: "t",
    parentSummary: "s",
    currentValue: "3",
    proposedValue: { subjectKey: "math", from: "3", to: "4" },
    confidence: 0.8,
    evidence: [],
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: true,
      reversible: true,
    },
    status: "PENDING",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

afterEach(() => {
  clearRecommendationStoreForTest();
  vi.restoreAllMocks();
});

describe("requireApprovalPermission", () => {
  it("parent passes without any policy", () => {
    expect(() =>
      requireApprovalPermission("parent", rec("delivery_level_change")),
    ).not.toThrow();
  });

  it("teacher passes for an instructional type under a delegated policy", () => {
    expect(() =>
      requireApprovalPermission("teacher", rec("delivery_level_change"), DELEGATED),
    ).not.toThrow();
  });

  it("teacher 403s without delegation, and ALWAYS on affectsIEP", () => {
    expect(() => requireApprovalPermission("teacher", rec("delivery_level_change"))).toThrow(
      RecommendationPolicyError,
    );
    expect(() =>
      requireApprovalPermission(
        "teacher",
        rec("delivery_level_change", {
          safety: {
            requiresParentApproval: true,
            affectsIEP: true,
            affectsInstructionalAccess: true,
            reversible: true,
          },
        }),
        DELEGATED,
      ),
    ).toThrow(RecommendationPolicyError);
  });

  it("caregiver is limited to regulation/sensory types even when delegated", () => {
    expect(() =>
      requireApprovalPermission("caregiver", rec("sensory_setting_change"), DELEGATED),
    ).not.toThrow();
    expect(() =>
      requireApprovalPermission("caregiver", rec("delivery_level_change"), DELEGATED),
    ).toThrow(RecommendationPolicyError);
  });
});

describe("normalizeApprovalPolicy", () => {
  it("defaults to parent-only on any malformed input and never widens on truthy strings", () => {
    expect(normalizeApprovalPolicy(null)).toEqual({
      teacherApproval: false,
      caregiverApproval: false,
    });
    expect(normalizeApprovalPolicy("yes")).toEqual({
      teacherApproval: false,
      caregiverApproval: false,
    });
    expect(normalizeApprovalPolicy({ teacherApproval: "true" })).toEqual({
      teacherApproval: false,
      caregiverApproval: false,
    });
    expect(normalizeApprovalPolicy({ teacherApproval: true })).toEqual({
      teacherApproval: true,
      caregiverApproval: false,
    });
  });
});

describe("decision routes enforce the tenant policy end-to-end", () => {
  /** Drizzle-shaped fake serving ONLY the policy loader (learners → tenant,
   *  district_settings → policy); relationship resolution is injected. */
  function fakeDb(policy: unknown) {
    let call = 0;
    return {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              call += 1;
              // 1st select per decision = learners row, 2nd = district_settings.
              if (call % 2 === 1) return [{ tenantId: "tenant-pol-1" }];
              return [{ approvalPolicy: policy }];
            },
          }),
        }),
      }),
    };
  }

  /** Fake canonical access resolver: the actor holds the relationship
   *  matching their role (guardian for parent, teacher for teacher). */
  function fakeResolveAccess(role: string) {
    const relationship =
      role === "parent" ? "guardian" : role === "teacher" ? "teacher" : "caregiver";
    return async () => ({
      allow: true,
      relationship: relationship as never,
      relationships: [relationship as never],
      reason: "granted" as const,
    });
  }

  async function postAccept(db: unknown, actorRole: string) {
    const app = Fastify({ logger: false });
    // Route-level test without the auth hook: stamp the verified context the
    // hook would produce (the routes read ONLY request.enterpriseContext).
    app.addHook("onRequest", async (req) => {
      req.enterpriseContext = {
        requestId: "req-1",
        actorId: `user-${actorRole}-1`,
        actorRole: actorRole as never,
        tenant: { tenantId: "tenant-pol-1", role: actorRole as never },
      };
    });
    registerRecommendationRoutes(app, {
      db: db as never,
      resolveAccess: fakeResolveAccess(actorRole) as never,
    });
    await app.ready();
    seedRecommendationForTest(rec("delivery_level_change"));
    const res = await app.inject({
      method: "POST",
      url: "/api/recommendations/rec-pol-1/accept",
      payload: {},
    });
    await app.close();
    return res;
  }

  it("teacher accept 403s in a parent-only tenant", async () => {
    const res = await postAccept(fakeDb({ teacherApproval: false, caregiverApproval: false }), "teacher");
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("approval_role_not_allowed");
  });

  it("teacher accept lands in a delegated tenant", async () => {
    const res = await postAccept(fakeDb({ teacherApproval: true, caregiverApproval: false }), "teacher");
    expect(res.statusCode).toBe(200);
    expect(["APPLIED", "FAILED"]).toContain(res.json().recommendation.status);
    // The 403 path is what this suite pins; the apply outcome itself is
    // covered by apply-persistence tests against a richer db fake.
  });

  it("parent accept is unaffected by the delegation policy", async () => {
    const res = await postAccept(fakeDb({ teacherApproval: false, caregiverApproval: false }), "parent");
    expect(res.statusCode).toBe(200);
  });

  it("a role-spoofing body actorRole is rejected outright", async () => {
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      req.enterpriseContext = {
        requestId: "req-1",
        actorId: "user-teacher-1",
        actorRole: "teacher" as never,
        tenant: { tenantId: "tenant-pol-1", role: "teacher" as never },
      };
    });
    registerRecommendationRoutes(app, {
      db: fakeDb({ teacherApproval: false, caregiverApproval: false }) as never,
      resolveAccess: fakeResolveAccess("teacher") as never,
    });
    await app.ready();
    seedRecommendationForTest(rec("delivery_level_change"));
    const res = await app.inject({
      method: "POST",
      url: "/api/recommendations/rec-pol-1/accept",
      payload: { actorRole: "parent" },
    });
    await app.close();
    expect(res.statusCode).toBe(400);
  });

  it("a decider without the matching relationship is denied", async () => {
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      req.enterpriseContext = {
        requestId: "req-1",
        actorId: "user-parent-2",
        actorRole: "parent" as never,
        tenant: { tenantId: "tenant-pol-1", role: "parent" as never },
      };
    });
    registerRecommendationRoutes(app, {
      db: fakeDb({ teacherApproval: false, caregiverApproval: false }) as never,
      // Resolver reports NO guardian relationship (e.g. a parent from
      // another family in the same tenant).
      resolveAccess: (async () => ({
        allow: false,
        relationships: [],
        reason: "no_active_relationship" as const,
      })) as never,
    });
    await app.ready();
    seedRecommendationForTest(rec("delivery_level_change"));
    const res = await app.inject({
      method: "POST",
      url: "/api/recommendations/rec-pol-1/accept",
      payload: {},
    });
    await app.close();
    expect(res.statusCode).toBe(403);
  });
});

// ── E1: typed refusals the UI can explain ──────────────────────────────────
// `error` stays "approval_role_not_allowed" for every policy refusal (old
// clients keep working); `code` + `reason` say WHICH refusal it is.
describe("decision routes return typed refusal codes", () => {
  function policyDb(policy: unknown) {
    let call = 0;
    return {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              call += 1;
              if (call % 2 === 1) return [{ tenantId: "tenant-pol-1" }];
              return [{ approvalPolicy: policy }];
            },
          }),
        }),
      }),
    };
  }

  async function decide(opts: {
    actorRole: string;
    relationships: string[];
    allow?: boolean;
    policy: unknown;
    recommendation: ProfileRecommendation;
    action?: "accept" | "amend" | "decline";
  }) {
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      req.enterpriseContext = {
        requestId: "req-typed",
        actorId: `user-${opts.actorRole}-typed`,
        actorRole: opts.actorRole as never,
        tenant: { tenantId: "tenant-pol-1", role: opts.actorRole as never },
      };
    });
    registerRecommendationRoutes(app, {
      db: policyDb(opts.policy) as never,
      resolveAccess: (async () =>
        opts.allow === false
          ? { allow: false, relationships: [], reason: "no_active_relationship" as const }
          : {
              allow: true,
              relationship: opts.relationships[0] as never,
              relationships: opts.relationships as never,
              reason: "granted" as const,
            }) as never,
    });
    await app.ready();
    seedRecommendationForTest(opts.recommendation);
    const action = opts.action ?? "accept";
    const res = await app.inject({
      method: "POST",
      url: `/api/recommendations/${opts.recommendation.id}/${action}`,
      payload: action === "amend" ? { amendedValue: { subjectKey: "math", to: "3" } } : {},
    });
    await app.close();
    return res;
  }

  const PARENT_ONLY = { teacherApproval: false, caregiverApproval: false };

  it("approval_role_not_allowed: a role that can never decide (school_admin)", async () => {
    const res = await decide({
      actorRole: "school_admin",
      relationships: ["school_admin"],
      policy: DELEGATED,
      recommendation: rec("delivery_level_change"),
    });
    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(body.error).toBe("approval_role_not_allowed");
    expect(body.code).toBe("approval_role_not_allowed");
    expect(typeof body.reason).toBe("string");
  });

  it("approval_role_not_allowed: a teacher on a type teachers can never decide, even delegated", async () => {
    const res = await decide({
      actorRole: "teacher",
      relationships: ["teacher"],
      policy: DELEGATED,
      recommendation: rec("sensory_setting_change"),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      error: "approval_role_not_allowed",
      code: "approval_role_not_allowed",
    });
  });

  it("delegation_not_enabled: a teacher on a delegable type in a parent-only district (accept, amend, decline)", async () => {
    for (const action of ["accept", "amend", "decline"] as const) {
      const res = await decide({
        actorRole: "teacher",
        relationships: ["teacher"],
        policy: PARENT_ONLY,
        recommendation: rec("delivery_level_change"),
        action,
      });
      expect(res.statusCode, action).toBe(403);
      const body = res.json();
      expect(body.error, action).toBe("approval_role_not_allowed");
      expect(body.code, action).toBe("delegation_not_enabled");
      expect(body.reason, action).toMatch(/district/i);
      clearRecommendationStoreForTest();
    }
  });

  it("iep_process_required: a delegated teacher on an IEP-affecting row", async () => {
    const res = await decide({
      actorRole: "teacher",
      relationships: ["teacher"],
      policy: DELEGATED,
      recommendation: rec("delivery_level_change", {
        safety: {
          requiresParentApproval: true,
          affectsIEP: true,
          affectsInstructionalAccess: true,
          reversible: true,
        },
      }),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      error: "approval_role_not_allowed",
      code: "iep_process_required",
    });
    expect(res.json().reason).toMatch(/IEP/);
  });

  it("relationship_required: a parent-role actor without a guardian relationship", async () => {
    // Resolves access through another relationship (e.g. also a caregiver
    // of this learner) but holds no guardian relationship.
    const res = await decide({
      actorRole: "parent",
      relationships: ["caregiver"],
      policy: PARENT_ONLY,
      recommendation: rec("delivery_level_change"),
    });
    expect(res.statusCode).toBe(403);
    const body = res.json();
    // Historic error kept for existing clients.
    expect(body.error).toBe("approval_relationship_missing");
    expect(body.code).toBe("relationship_required");
    expect(body.reason).toMatch(/guardian/);
  });

  it("relationship_required: a parent with no active relationship at all", async () => {
    const res = await decide({
      actorRole: "parent",
      relationships: [],
      allow: false,
      policy: PARENT_ONLY,
      recommendation: rec("delivery_level_change"),
    });
    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(body.error).toBe("Forbidden");
    expect(body.code).toBe("relationship_required");
  });
});
