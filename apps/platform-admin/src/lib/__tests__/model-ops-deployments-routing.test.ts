/**
 * Deployment ladder + routing policy pure logic (specs 08/10/04).
 *
 * Pins: ladder envelope honesty (stage reports optional, unknown ≠ empty),
 * the 5-column grouping with explicit unlisted bucket, promotion-gates
 * adaptation (unknown gate state = unmet, fail closed), typed-phrase arming
 * per action, confirm blockers for percent + gate-exception, the routing
 * validator client mirror (sensitive predicates rejected), rule diffing,
 * verbatim server-issue extraction and blocked-route derivation.
 */
import { describe, expect, it } from "vitest";
import {
  DEPLOYMENT_ACTION_AUDIT_EVENT,
  DEPLOYMENT_GUARDED_ACTIONS,
  DEPLOYMENT_LADDER_COLUMNS,
  adaptDeploymentLadder,
  adaptDeploymentRows,
  adaptPromotionGates,
  adaptRoutingPolicies,
  confirmBlockers,
  deploymentStepUpKey,
  deploymentTypedPhrase,
  diffRoutingRules,
  extractWireIssues,
  isBlockedRoutingRule,
  ladderColumns,
  mirrorValidateRoutingRules,
  stageReportFor,
  unmetPromotionGates,
  type ModelOpsRoutingRule,
} from "@/lib/platform-api/model-ops-shared";

const DEP = (over: Record<string, unknown> = {}) => ({
  deploymentId: "dep-canary-0812",
  model_id: "aivo-educore",
  model_version: "v1.2.0-awq",
  stage: "canary",
  active: true,
  ...over,
});

describe("deployment ladder envelope", () => {
  it("throws on garbage (unknown ≠ empty)", () => {
    for (const garbage of [null, 42, {}, { rows: [] }, { deployments: "x" }]) {
      expect(() => adaptDeploymentLadder(garbage)).toThrow();
    }
  });

  it("preserves stage reports when served, honest absence otherwise", () => {
    const ladder = adaptDeploymentLadder({
      deployments: [DEP()],
      stageReports: [{ stage: "shadow", ref: "SH-1.2.0", note: "v1.2.0 completed 14-day shadow" }],
    });
    expect(ladder.stageReports).toHaveLength(1);
    const shadowCol = DEPLOYMENT_LADDER_COLUMNS.find((c) => c.key === "shadow")!;
    expect(stageReportFor(ladder.stageReports, shadowCol)?.ref).toBe("SH-1.2.0");
    const bare = adaptDeploymentLadder({ deployments: [DEP()] });
    expect(bare.stageReports).toEqual([]);
    expect(stageReportFor(bare.stageReports, shadowCol)).toBeNull();
  });

  it("extended spec-08 fields stay null when unserved — never invented", () => {
    const [d] = adaptDeploymentRows({ deployments: [DEP()] });
    expect(d.runtimeImage).toBeNull();
    expect(d.gpuPool).toBeNull();
    expect(d.replicas).toBeNull();
    expect(d.eligibleTenants).toBeNull();
    expect(d.eligibleTutors).toBeNull();
    expect(d.metrics.throughputTps).toBeNull();
    expect(d.metrics.gpuMemoryPct).toBeNull();
    expect(d.metrics.safetyIncidents).toBeNull();
    expect(d.paused).toBe(false);
  });

  it("eligible tutors derive exclusions against the exact 14-key list", () => {
    const [d] = adaptDeploymentRows({
      deployments: [DEP({ eligibleTutors: ["nova", "sage", "spark"] })],
    });
    expect(d.eligibleTutors?.eligible).toHaveLength(3);
    expect(d.eligibleTutors?.excluded).toHaveLength(11);
    expect(d.eligibleTutors?.excluded).toContain("cadence");
  });

  it("groups into 5 fixed columns; offline lands in Registered; unknown stages go to unlisted, never dropped", () => {
    const rows = adaptDeploymentRows({
      deployments: [
        DEP({ deploymentId: "dep-a", stage: "offline" }),
        DEP({ deploymentId: "dep-b", stage: "canary" }),
        DEP({ deploymentId: "dep-c", stage: "warp_drive" }),
      ],
    });
    const { columns, unlisted } = ladderColumns(rows);
    expect(columns.map((c) => c.label)).toEqual([
      "Registered",
      "Shadow",
      "Staging",
      "Canary",
      "Production",
    ]);
    expect(columns.find((c) => c.key === "registered")?.rows.map((r) => r.deploymentId)).toEqual([
      "dep-a",
    ]);
    expect(columns.find((c) => c.key === "canary")?.rows).toHaveLength(1);
    // Empty columns are PRESENT (explicit empty card downstream), not omitted.
    expect(columns.find((c) => c.key === "shadow")?.rows).toEqual([]);
    expect(unlisted.map((r) => r.deploymentId)).toEqual(["dep-c"]);
  });
});

describe("promotion gates (evaluated live, fail closed)", () => {
  it("throws on garbage and on gate rows without gate/state", () => {
    for (const garbage of [null, {}, { gates: "x" }]) {
      expect(() => adaptPromotionGates(garbage)).toThrow();
    }
    expect(() => adaptPromotionGates({ gates: [{ measured: "3.8%" }] })).toThrow();
  });

  it("unknown gate states count as UNMET — never silently passed", () => {
    const gates = adaptPromotionGates({
      gates: [
        { gate: "soak_days", state: "unmet", measured: "5d 2h of 7d" },
        { gate: "fallback_rate", state: "mystery_word", measured: "3.8% >= 3% (24h)" },
        { gate: "error_rate", state: "met", measured: "0.2% < 0.5%" },
        { gate: "scorecard_current", state: "pass" },
      ],
      soak: "5d 2h of 7d",
      openIncidents: 1,
      scorecardRef: "SC-1.2.0-r2",
    });
    const unmet = unmetPromotionGates(gates);
    expect(unmet.map((g) => g.gate)).toEqual(["soak_days", "fallback_rate"]);
    expect(unmet[0].measured).toBe("5d 2h of 7d");
    expect(gates.openIncidents).toBe(1);
    expect(gates.slo).toBeNull();
  });
});

describe("typed-phrase arming per action (spec 04)", () => {
  const row = { modelId: "aivo-educore", modelVersion: "v1.2.0", stage: "canary" };

  it("kill arms with KILL EDUCORE V1-2-0", () => {
    expect(deploymentTypedPhrase("kill", row)).toBe("KILL EDUCORE V1-2-0");
  });

  it("rollback arms with ROLLBACK EDUCORE CANARY", () => {
    expect(deploymentTypedPhrase("rollback", row)).toBe("ROLLBACK EDUCORE CANARY");
  });

  it("raise traffic + promote-to-production arm with RAISE EDUCORE CANARY", () => {
    expect(deploymentTypedPhrase("raise_traffic", row)).toBe("RAISE EDUCORE CANARY");
    expect(deploymentTypedPhrase("promote_production", row)).toBe("RAISE EDUCORE CANARY");
  });

  it("non-worst actions carry no typed phrase", () => {
    expect(deploymentTypedPhrase("begin_shadow", row)).toBeNull();
    expect(deploymentTypedPhrase("pause", row)).toBeNull();
    expect(deploymentTypedPhrase("halt_canary", row)).toBeNull();
  });

  it("every action has a step-up key and a named audit event", () => {
    for (const action of DEPLOYMENT_GUARDED_ACTIONS) {
      expect(deploymentStepUpKey(action)).toMatch(/^model_deployment\./);
      expect(DEPLOYMENT_ACTION_AUDIT_EVENT[action]).toMatch(/^deployment\./);
    }
    expect(deploymentStepUpKey("kill")).toBe("model_deployment.kill");
    expect(deploymentStepUpKey("raise_traffic")).toBe("model_deployment.stage.write");
    expect(DEPLOYMENT_ACTION_AUDIT_EVENT.raise_traffic).toBe("deployment.traffic.raised");
    expect(DEPLOYMENT_ACTION_AUDIT_EVENT.rollback).toBe("deployment.rolled_back");
  });
});

describe("confirm blockers — percent + gate exception (spec 08 modal)", () => {
  const base = { reason: "INC-341 resolved · PIR approved" };

  it("percent must be a whole number 0–100", () => {
    expect(confirmBlockers({ ...base, percentRequired: true, percentInput: "" })).toContain(
      "percent_missing",
    );
    expect(confirmBlockers({ ...base, percentRequired: true, percentInput: "25.5" })).toContain(
      "percent_invalid",
    );
    expect(confirmBlockers({ ...base, percentRequired: true, percentInput: "101" })).toContain(
      "percent_invalid",
    );
    expect(confirmBlockers({ ...base, percentRequired: true, percentInput: "25" })).toEqual([]);
  });

  it("unmet gates require an EX- exception ref to arm the client", () => {
    expect(confirmBlockers({ ...base, gateExceptionRequired: true })).toContain(
      "gate_exception_missing",
    );
    expect(
      confirmBlockers({ ...base, gateExceptionRequired: true, exceptionRefInput: "PIR-341" }),
    ).toContain("gate_exception_malformed");
    expect(
      confirmBlockers({ ...base, gateExceptionRequired: true, exceptionRefInput: "EX-2026-014" }),
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Routing policy (spec 10)
// ---------------------------------------------------------------------------

const RULE = (over: Partial<ModelOpsRoutingRule> = {}): ModelOpsRoutingRule => ({
  taskClass: "tutor_turn",
  tutorScope: [],
  primaryDeploymentRef: "dep-prod-0619",
  specialistDeploymentRef: null,
  fallbackSequence: ["aivo_self_hosted", "hosted_fallback", "deterministic_fallback"],
  predicates: [],
  rolloutRef: null,
  tenantOverlay: null,
  latencyBudgetMs: 2500,
  tokenBudget: 2048,
  enabled: true,
  ...over,
});

describe("routing validator client mirror (schema-enforced prohibitions)", () => {
  it("rejects sensitive-attribute predicates — unknown attributes fail closed", () => {
    const issues = mirrorValidateRoutingRules([
      RULE({ predicates: [{ attribute: "disability_status", operator: "eq", value: "x" }] }),
      RULE({ predicates: [{ attribute: "rollout_cohort", operator: "eq", value: "ring-1" }] }),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("routing_predicate_attribute_forbidden");
    expect(issues[0]).toContain("disability_status");
  });

  it("rejects specialists on IEP task classes and open fallback chains", () => {
    const issues = mirrorValidateRoutingRules([
      RULE({ taskClass: "iep_recommendation_draft", specialistDeploymentRef: "dep-math-1" }),
      RULE({ fallbackSequence: ["aivo_self_hosted", "hosted_fallback"] }),
      RULE({ tutorScope: ["nova", "mystery_tutor"] }),
    ]);
    expect(issues.some((i) => i.includes("routing_iep_specialist_forbidden"))).toBe(true);
    expect(issues.some((i) => i.includes("routing_fallback_chain_open"))).toBe(true);
    expect(issues.some((i) => i.includes('routing_unknown_tutor') && i.includes("mystery_tutor"))).toBe(true);
  });

  it("passes a clean rule set", () => {
    expect(mirrorValidateRoutingRules([RULE()])).toEqual([]);
  });
});

describe("routing adapter extras + blocked-route derivation", () => {
  it("predicates / rollout ref / tenant overlay survive adaptation; absent stays null", () => {
    const [policy] = adaptRoutingPolicies({
      policy: {
        policyVersion: "RP-48",
        state: "applied",
        rules: [
          {
            taskClass: "tutor_turn",
            tutorScope: [],
            fallbackSequence: ["deterministic_fallback"],
            predicates: [{ attribute: "rollout_cohort", operator: "eq", value: "ring-1" }],
            rollout_ref: "dep-canary-0812",
            enabled: true,
          },
        ],
      },
    });
    expect(policy.rules[0].predicates).toEqual([
      { attribute: "rollout_cohort", operator: "eq", value: "ring-1" },
    ]);
    expect(policy.rules[0].rolloutRef).toBe("dep-canary-0812");
    expect(policy.rules[0].tenantOverlay).toBeNull();
  });

  it("a blocked route is disabled + deterministic-only + no primary — nothing else", () => {
    expect(
      isBlockedRoutingRule(
        RULE({ enabled: false, primaryDeploymentRef: null, fallbackSequence: ["deterministic_fallback"] }),
      ),
    ).toBe(true);
    expect(isBlockedRoutingRule(RULE())).toBe(false);
    expect(isBlockedRoutingRule(RULE({ enabled: false }))).toBe(false);
  });
});

describe("routing diff + verbatim server issues", () => {
  it("diffs rules by task class + scope", () => {
    const from = [RULE(), RULE({ taskClass: "code_task", tutorScope: ["pixel"] })];
    const to = [
      RULE({ latencyBudgetMs: 2000 }),
      RULE({ taskClass: "math_hard", tutorScope: ["nova"] }),
    ];
    const diff = diffRoutingRules(from, to);
    expect(diff.added.map((d) => d.key)).toEqual(["math_hard · nova"]);
    expect(diff.removed.map((d) => d.key)).toEqual(["code_task · pixel"]);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0].before).toContain("2500");
    expect(diff.changed[0].after).toContain("2000");
  });

  it("extracts server issues verbatim from both FastAPI envelopes", () => {
    expect(
      extractWireIssues({
        detail: { error: "policy_rejected", issues: ['routing_predicate_attribute_forbidden: "disability"'] },
      }),
    ).toEqual(['routing_predicate_attribute_forbidden: "disability"']);
    expect(extractWireIssues({ error: "apply_rejected", issues: ["policy-not-draft:applied"] })).toEqual([
      "policy-not-draft:applied",
    ]);
    expect(extractWireIssues({ error: "boom" })).toEqual([]);
  });
});
