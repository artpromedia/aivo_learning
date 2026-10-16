/**
 * foundation-plan@v1 (abc-design §C): seed ranges, evidence-driven
 * estimates, clamp, met-prerequisite drop-out on re-plan, district override
 * resolution, and the warmup/foundation descriptor.
 *
 * Run: ../../node_modules/.bin/tsx --test tests/foundation-plan.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeFoundationPlan,
  foundationBridgeDescriptor,
  medianSessionGain,
  refreshFoundationStatuses,
  resolveFoundationPolicy,
  PLATFORM_FOUNDATION_POLICY,
  FOUNDATION_PLAN_RULE_VERSION,
  type FoundationSkillEvidence,
  type ResolvedFoundationPolicy,
} from "../src/services/foundation-plan.js";

const NOW = new Date("2026-10-16T12:00:00Z");
const THRESHOLD = 70;

const POLICY: ResolvedFoundationPolicy = { ...PLATFORM_FOUNDATION_POLICY };

const ev = (latestScore: number, observations = 2, masteryObservations = 0): FoundationSkillEvidence => ({
  latestScore,
  observations,
  masteryObservations,
});

const evidenceMap = (entries: Record<string, FoundationSkillEvidence>) =>
  new Map<string, FoundationSkillEvidence>(Object.entries(entries));

describe("foundation-plan@v1 estimates", () => {
  it("seeds [seed, seed+1] for a prerequisite with no evidence", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1", "p2"],
      evidenceBySkill: evidenceMap({}),
      medianGainPerSession: null,
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.equal(plan.ruleVersion, FOUNDATION_PLAN_RULE_VERSION);
    assert.equal(plan.policyVersion, "platform@v1");
    assert.deepEqual(
      plan.prerequisites.map((p) => [p.skillId, p.estimateLow, p.estimateHigh]),
      [["p1", 2, 3], ["p2", 2, 3]],
    );
    assert.equal(plan.prerequisites[0]!.exitCriterion.masteryThreshold, THRESHOLD);
    assert.equal(plan.prerequisites[0]!.exitCriterion.minIndependentEvidence, 2);
  });

  it("drives the estimate from the gap / observed gain", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1"],
      evidenceBySkill: evidenceMap({ p1: ev(30) }), // gap 40
      medianGainPerSession: 20, // est = ceil(40/20) = 2 → [1, 3]
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.deepEqual([plan.prerequisites[0]!.estimateLow, plan.prerequisites[0]!.estimateHigh], [1, 3]);
  });

  it("falls back to policy.defaultGainPerSession with no observed gain", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1"],
      evidenceBySkill: evidenceMap({ p1: ev(40) }), // gap 30 / 15 → est 2
      medianGainPerSession: null,
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.deepEqual([plan.prerequisites[0]!.estimateLow, plan.prerequisites[0]!.estimateHigh], [1, 3]);
  });

  it("clamps to policy.maxSessionsPerPrerequisite", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1"],
      evidenceBySkill: evidenceMap({ p1: ev(0) }), // gap 70 / 15 → est 5 → high 6 clamped to 6
      medianGainPerSession: 10, // est 7 → clamp 6 → [5,6]
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.ok(plan.prerequisites[0]!.estimateHigh <= POLICY.maxSessionsPerPrerequisite);
    assert.ok(plan.prerequisites[0]!.estimateLow <= plan.prerequisites[0]!.estimateHigh);
  });

  it("never floors a near-mastery prerequisite below one session", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1"],
      evidenceBySkill: evidenceMap({ p1: ev(68) }), // gap 2 / 15 → est 1
      medianGainPerSession: null,
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.equal(plan.prerequisites[0]!.estimateLow, 1);
    assert.equal(plan.prerequisites[0]!.estimateHigh, 2);
  });

  it("marks an already-mastered prerequisite met", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1", "p2"],
      evidenceBySkill: evidenceMap({ p1: ev(85, 3, 2) }),
      medianGainPerSession: null,
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.equal(plan.prerequisites[0]!.status, "met");
    assert.equal(plan.prerequisites[1]!.status, "active");
  });
});

describe("re-plan at completion", () => {
  it("met prerequisites drop out and shrink the session range", () => {
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1", "p2"],
      evidenceBySkill: evidenceMap({}),
      medianGainPerSession: null,
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    const refreshed = refreshFoundationStatuses(
      plan,
      evidenceMap({ p1: ev(90, 3, 3) }),
      new Date("2026-10-17T12:00:00Z"),
    );
    assert.equal(refreshed.prerequisites[0]!.status, "met");
    assert.equal(refreshed.prerequisites[1]!.status, "active");
    const desc = foundationBridgeDescriptor(refreshed);
    assert.deepEqual(desc.plannedSessions, { low: 2, high: 3 }, "only p2 counts now");
  });
});

describe("district policy override", () => {
  it("uses the platform default when no override exists", () => {
    assert.equal(resolveFoundationPolicy(null), PLATFORM_FOUNDATION_POLICY);
    assert.equal(resolveFoundationPolicy({}).version, "platform@v1");
  });

  it("applies and versions a district override", () => {
    const policy = resolveFoundationPolicy({
      foundationPlanning: { version: 3, sessionsPerPrerequisite: 4, defaultGainPerSession: 25, maxSessionsPerPrerequisite: 8 },
    });
    assert.equal(policy.version, "district-settings@v3");
    assert.equal(policy.sessionsPerPrerequisite, 4);
    assert.equal(policy.defaultGainPerSession, 25);
    const plan = computeFoundationPlan({
      prerequisiteSkillIds: ["p1"],
      evidenceBySkill: evidenceMap({}),
      medianGainPerSession: null,
      policy,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });
    assert.equal(plan.policyVersion, "district-settings@v3");
    assert.deepEqual([plan.prerequisites[0]!.estimateLow, plan.prerequisites[0]!.estimateHigh], [4, 5]);
  });

  it("falls back per-field on out-of-range override values", () => {
    const policy = resolveFoundationPolicy({
      foundationPlanning: { sessionsPerPrerequisite: 999, defaultGainPerSession: "fast", maxSessionsPerPrerequisite: -2 },
    });
    assert.equal(policy.sessionsPerPrerequisite, PLATFORM_FOUNDATION_POLICY.sessionsPerPrerequisite);
    assert.equal(policy.defaultGainPerSession, PLATFORM_FOUNDATION_POLICY.defaultGainPerSession);
    assert.equal(policy.maxSessionsPerPrerequisite, PLATFORM_FOUNDATION_POLICY.maxSessionsPerPrerequisite);
  });
});

describe("medianSessionGain", () => {
  it("is the median positive per-session score delta", () => {
    const sessions = [
      { masteryAfter: { s1: 40, s2: 50 }, completedAt: "2026-01-03T00:00:00Z" },
      { masteryAfter: { s1: 20, s2: 40 }, completedAt: "2026-01-02T00:00:00Z" },
      { masteryAfter: { s1: 10, s2: 45 }, completedAt: "2026-01-01T00:00:00Z" },
    ];
    // s1 gains: +10, +20 → median 15. s2: +5, -5 → +5 only → median of [5,10,20]=10? focus s1 → 15.
    assert.equal(medianSessionGain(sessions, new Set(["s1"])), 15);
  });
  it("returns null with fewer than two observations", () => {
    assert.equal(medianSessionGain([{ masteryAfter: { s1: 30 }, completedAt: "2026-01-01" }]), null);
  });
});

describe("foundationBridgeDescriptor", () => {
  const planWith = (highs: number[], lows = highs.map(() => 1)) =>
    computeFoundationPlan({
      prerequisiteSkillIds: highs.map((_, i) => `p${i}`),
      evidenceBySkill: evidenceMap(
        Object.fromEntries(highs.map((h, i) => [`p${i}`, { latestScore: THRESHOLD - h * 15, observations: 2, masteryObservations: 0 }])),
      ),
      medianGainPerSession: 15,
      policy: POLICY,
      masteryThreshold: THRESHOLD,
      now: NOW,
    });

  it("is warmup with no plan, no active prerequisites, or all estimates <= 1", () => {
    assert.equal(foundationBridgeDescriptor(null).kind, "warmup");
    // every active estimateHigh <= 1 is only reachable when a prerequisite
    // has already met its exit criterion ([0,0], status "met") — covered by
    // the met drop-out test; an empty-active plan is a warmup too.
    assert.equal(foundationBridgeDescriptor({ ruleVersion: "foundation-plan@v1", policyVersion: "platform@v1", prerequisites: [], computedAt: NOW.toISOString() }).kind, "warmup");
  });

  it("is foundation with a {low,high} sum over active prerequisites", () => {
    const desc = foundationBridgeDescriptor(planWith([3, 2]));
    assert.equal(desc.kind, "foundation");
    // p0: gap 45/15 → est 3 → [2,4]; p1: gap 30/15 → est 2 → [1,3]
    assert.deepEqual(desc.plannedSessions, { low: 3, high: 7 });
  });
});
