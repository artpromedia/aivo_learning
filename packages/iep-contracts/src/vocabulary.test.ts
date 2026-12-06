import { describe, expect, it } from "vitest";

import {
  AGENT_ACTIONS,
  AGENT_AUDIENCES,
  AGENT_MODES,
  AGENT_REASON_CODES,
  AGENT_REFUSAL_CODES,
  AGENT_TOOLS,
  AGENT_TURN_STATES,
  AGENT_WRITE_TOOLS,
  ATTENDANCE_STATUSES,
  COMPLIANCE_FINDING_SEVERITIES,
  COMPLIANCE_PACK_STATES,
  COMPLIANCE_RULE_LAYERS,
  CONSENT_KINDS,
  CONSENT_STATES,
  DATA_CLASSIFICATIONS,
  DELIVERY_STATES,
  EVIDENCE_STATES,
  GOAL_PROGRESS_STATUSES,
  IDEA_EVENT_TYPES,
  IEP_LIFECYCLE_STATES,
  IEP_VERSION_STATES,
  MEASUREMENT_DIRECTIONS,
  MEETING_TYPES,
  METRIC_TYPES,
  MIGRATION_CONFLICT_KINDS,
  MIGRATION_RUN_STATES,
  NOTICE_TYPES,
  OBSERVATION_CHANNELS,
  PROVENANCE_LABELS,
  RECOMMENDATION_DECISION_OUTCOMES,
  RECOMMENDATION_MATERIALITY,
  RETENTION_CLASSES,
  SERVICE_SESSION_OUTCOMES,
  SIGNATURE_VALIDITY,
  SOURCE_DOCUMENT_STATES,
  TEAM_ROLES,
  TRANSLATION_STATES,
  PLAN_TYPES,
} from "./vocabulary.js";
import { RECORD_SOURCES } from "./scoping.js";
import { IEP_PATCH_KINDS } from "./patches.js";

const ALL_VOCABULARIES: Record<string, readonly string[]> = {
  PLAN_TYPES,
  IEP_LIFECYCLE_STATES,
  IEP_VERSION_STATES,
  IDEA_EVENT_TYPES,
  PROVENANCE_LABELS,
  EVIDENCE_STATES,
  AGENT_AUDIENCES,
  AGENT_MODES,
  AGENT_ACTIONS,
  AGENT_TOOLS,
  AGENT_WRITE_TOOLS,
  AGENT_REFUSAL_CODES,
  AGENT_TURN_STATES,
  AGENT_REASON_CODES,
  METRIC_TYPES,
  MEASUREMENT_DIRECTIONS,
  OBSERVATION_CHANNELS,
  GOAL_PROGRESS_STATUSES,
  RECOMMENDATION_MATERIALITY,
  RECOMMENDATION_DECISION_OUTCOMES,
  COMPLIANCE_RULE_LAYERS,
  COMPLIANCE_PACK_STATES,
  COMPLIANCE_FINDING_SEVERITIES,
  MEETING_TYPES,
  TEAM_ROLES,
  ATTENDANCE_STATUSES,
  CONSENT_KINDS,
  CONSENT_STATES,
  SIGNATURE_VALIDITY,
  NOTICE_TYPES,
  DELIVERY_STATES,
  TRANSLATION_STATES,
  SERVICE_SESSION_OUTCOMES,
  MIGRATION_RUN_STATES,
  MIGRATION_CONFLICT_KINDS,
  SOURCE_DOCUMENT_STATES,
  DATA_CLASSIFICATIONS,
  RETENTION_CLASSES,
  RECORD_SOURCES,
  IEP_PATCH_KINDS,
};

describe("closed vocabularies", () => {
  it("no vocabulary contains duplicate or empty members", () => {
    for (const [name, list] of Object.entries(ALL_VOCABULARIES)) {
      expect(new Set(list).size, `${name} has duplicates`).toBe(list.length);
      expect(list.length, `${name} is empty`).toBeGreaterThan(0);
      for (const member of list) {
        expect(member.length, `${name} has an empty member`).toBeGreaterThan(0);
      }
    }
  });

  it("matches the frozen closed-list sizes (ADR 0010 + agent spec)", () => {
    expect(IEP_LIFECYCLE_STATES).toHaveLength(15);
    expect(IEP_VERSION_STATES).toHaveLength(5);
    expect(PROVENANCE_LABELS).toHaveLength(6);
    expect(AGENT_ACTIONS).toHaveLength(16);
    expect(AGENT_TOOLS).toHaveLength(30);
    expect(AGENT_REFUSAL_CODES).toHaveLength(10);
    expect(AGENT_TURN_STATES).toHaveLength(13);
    expect(AGENT_REASON_CODES).toHaveLength(20);
    expect(METRIC_TYPES).toHaveLength(15);
    expect(OBSERVATION_CHANNELS).toHaveLength(2);
    expect(GOAL_PROGRESS_STATUSES).toHaveLength(10);
    // 24 since 2026-11-22: `set_effective_start` (additive, ADR 0019 §2).
    expect(IEP_PATCH_KINDS).toHaveLength(24);
    // DV10: matches the DB-09 CHECK on sped_iep_plans.plan_type.
    expect([...PLAN_TYPES]).toEqual(["iep", "section_504", "mtss_tier2", "mtss_tier3"]);
  });

  it("keeps the write-tool list a subset of the tool vocabulary", () => {
    for (const tool of AGENT_WRITE_TOOLS) {
      expect(AGENT_TOOLS).toContain(tool);
    }
  });

  it("write tools are exactly drafts, tasks, and recommendations", () => {
    expect([...AGENT_WRITE_TOOLS].sort()).toEqual(
      ["create_task", "draft_artifact", "submit_recommendation"].sort(),
    );
  });

  it("no agent action applies a change to the legal record", () => {
    for (const action of AGENT_ACTIONS) {
      expect(action).not.toMatch(/^(apply|approve|activate|sign|consent)/);
    }
    expect(AGENT_ACTIONS).toContain("propose_patch");
    expect(AGENT_ACTIONS).toContain("abstain");
  });

  it("insufficient_data is a first-class progress status", () => {
    expect(GOAL_PROGRESS_STATUSES).toContain("insufficient_data");
    expect(GOAL_PROGRESS_STATUSES).toContain("measurement_plan_invalid");
  });
});

describe("patch vocabulary excludes human-only decisions", () => {
  it("has no placement or eligibility patch kinds", () => {
    for (const kind of IEP_PATCH_KINDS) {
      expect(kind).not.toMatch(/placement/);
      expect(kind).not.toMatch(/eligib/);
    }
  });
});
