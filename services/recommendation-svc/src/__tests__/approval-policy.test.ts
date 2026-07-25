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
