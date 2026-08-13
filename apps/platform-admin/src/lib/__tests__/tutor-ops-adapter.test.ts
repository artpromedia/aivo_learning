/**
 * Tutor Agent Operations — mapper honesty rules.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 *
 * The fixtures below MIRROR the real handler shapes in
 * services/tutor-svc/src/routes/agentOps.ts (read directly from the source):
 *   · readiness rows: the exact field list the readiness handler pushes per
 *     tutor (tutorKey, profileVersion, personaVersion, toolsetVersion,
 *     actionPolicyVersion, domainTools, modelFamilyBinding,
 *     trainingDatasetManifestIds, deploymentStage, rolloutPercent,
 *     readinessState, reasonCodes, control, gate, metrics);
 *   · metrics: foldTraceAggregates output, incl. the explicit "no_traffic"
 *     note for a tutor with zero traces (never inferred);
 *   · traces: the list allowlist; trace detail: allowlist + envelope
 *     bindings (the Phase 5 single-trace read).
 *
 * Honesty rules pinned here: unrecognized wire THROWS (source resolves
 * unavailable — never an empty-but-plausible matrix), "no_traffic" survives
 * as an explicit marker, and null envelope bindings stay null.
 */
import { describe, expect, it } from "vitest";
import {
  adaptTutorOpsReadiness,
  adaptTutorTraceDetail,
  adaptTutorTraces,
  controlStateOf,
  deriveTutorOpsBanner,
  typedPhraseFor,
  CONTROL_REASON_MIN_CHARS,
  READINESS_STATE_META,
  TUTOR_READINESS_STATES,
} from "@/lib/platform-api/tutor-ops-shared";

/** Captured from agentOps.ts readiness handler (tutors.push({...})). */
const READINESS_WIRE = {
  generatedAt: "2026-08-13T10:00:00.000Z",
  windowDays: 7,
  tutors: [
    {
      tutorKey: "nova",
      profileVersion: "1.0.0",
      personaVersion: "nova-tutor@2026.07",
      toolsetVersion: "all-tutors@1",
      actionPolicyVersion: "standard@1",
      domainTools: ["read_math_work"],
      modelFamilyBinding: "aivo-educore",
      trainingDatasetManifestIds: ["nova-agent@v1", "shared-fourteen-tutor-mixture@v1"],
      deploymentStage: "offline",
      rolloutPercent: 0,
      readinessState: "trained",
      reasonCodes: [
        "cpu_scale_demonstration_artifact",
        "not_evaluated_against_artifact",
        "dataset_approval_delegated_pending_ratification",
        "aivo_artifact_not_deployed",
      ],
      control: {
        paused: true,
        killSwitch: false,
        reason: "quality regression in fractions unit",
        updatedBy: "99999999-9999-4999-8999-999999999999",
        updatedAt: "2026-08-12T08:00:00.000Z",
      },
      gate: { available: false, reasonCode: "tutor_paused", reason: "paused: quality regression in fractions unit" },
      metrics: {
        turns: 10,
        accepted: 7,
        fallbackRate: 0.2,
        invalidActionRate: 0.1,
        avgLatencyMs: 104,
        servingModes: { deterministic_fallback: 6, aivo_self_hosted: 4 },
      },
    },
    {
      tutorKey: "sage",
      profileVersion: "1.0.0",
      personaVersion: "sage-tutor@2026.07",
      toolsetVersion: "all-tutors@1",
      actionPolicyVersion: "standard@1",
      domainTools: ["analyze_writing"],
      modelFamilyBinding: "aivo-educore",
      trainingDatasetManifestIds: ["sage-agent@v1", "shared-fourteen-tutor-mixture@v1"],
      deploymentStage: "offline",
      rolloutPercent: 0,
      readinessState: "trained",
      reasonCodes: ["aivo_artifact_not_deployed"],
      // No control row exists → agentOps emits both switches false, empty reason.
      control: { paused: false, killSwitch: false, reason: "" },
      gate: { available: true, reasonCode: "available", reason: "tutor agent available" },
      // emptyTutorOpsMetrics(): honest zeros carry the explicit note.
      metrics: {
        turns: 0,
        accepted: 0,
        fallbackRate: 0,
        invalidActionRate: 0,
        avgLatencyMs: 0,
        servingModes: {},
        note: "no_traffic",
      },
    },
  ],
};

/** Captured from agentOps.ts traces list (projectTraceSummary allowlist). */
const TRACES_WIRE = {
  tutorKey: "nova",
  count: 2,
  traces: [
    {
      id: "trace-1",
      seq: 3,
      decision: "accepted:insert_scaffold",
      rung: "full",
      servingMode: "deterministic_fallback",
      fallbackReason: null,
      profileVersion: "1.0.0",
      latencyMs: 42,
      createdAt: "2026-08-11T10:00:00.000Z",
      actionKind: "insert_scaffold",
    },
    {
      id: "trace-2",
      seq: 2,
      decision: "fallback:transport",
      rung: "lite",
      servingMode: null,
      fallbackReason: "timeout",
      profileVersion: null,
      latencyMs: 900,
      createdAt: "2026-08-11T09:59:00.000Z",
      actionKind: null,
    },
  ],
};

/** Captured from the Phase 5 single-trace route (allowlist + bindings). */
const TRACE_DETAIL_WIRE = {
  tutorKey: "nova",
  trace: {
    ...TRACES_WIRE.traces[0],
    policyVersion: "standard@1",
    promptVersion: "agent-turn/2026-08-13.2",
    modelId: "aivo-educore",
    deploymentId: "dep_edu_001",
    artifactDigest: "sha256:feedfacefeedface",
    correlationId: "corr-abc-123",
  },
};

describe("adaptTutorOpsReadiness", () => {
  it("projects only real readiness-row fields and keeps the explicit no_traffic marker", () => {
    const matrix = adaptTutorOpsReadiness(READINESS_WIRE);
    expect(matrix.windowDays).toBe(7);
    expect(matrix.tutors).toHaveLength(2);

    const nova = matrix.tutors[0];
    expect(nova.tutorKey).toBe("nova");
    expect(nova.name).toBe("Nova");
    expect(nova.emoji.length).toBeGreaterThan(0);
    expect(nova.profileVersion).toBe("1.0.0");
    expect(nova.readinessState).toBe("trained");
    expect(nova.deploymentStage).toBe("offline");
    expect(nova.rolloutPercent).toBe(0);
    expect(nova.domainTools).toEqual(["read_math_work"]);
    expect(nova.trainingDatasetManifestIds).toHaveLength(2);
    expect(nova.reasonCodes).toContain("aivo_artifact_not_deployed");
    expect(nova.control.paused).toBe(true);
    expect(nova.control.updatedBy).toBe("99999999-9999-4999-8999-999999999999");
    expect(nova.gate.available).toBe(false);
    expect(nova.gate.reasonCode).toBe("tutor_paused");
    expect(nova.metrics.turns).toBe(10);
    expect(nova.metrics.noTraffic).toBe(false);
    expect(nova.metrics.servingModes).toEqual({ deterministic_fallback: 6, aivo_self_hosted: 4 });

    const sage = matrix.tutors[1];
    // A tutor with no control row reports both switches honestly off…
    expect(sage.control).toMatchObject({ paused: false, killSwitch: false, updatedBy: null, updatedAt: null });
    // …and zero traffic stays an EXPLICIT backend note, never an inference.
    expect(sage.metrics.noTraffic).toBe(true);
    expect(sage.metrics.turns).toBe(0);
  });

  it("throws on an unrecognized wire document so the source reads unavailable", () => {
    // An empty-but-plausible matrix would render "no tutors, nothing paused".
    expect(() => adaptTutorOpsReadiness(null)).toThrow();
    expect(() => adaptTutorOpsReadiness({})).toThrow();
    expect(() => adaptTutorOpsReadiness({ tutors: [{ nonsense: true }] })).toThrow();
    // tutor-svc's own 503 body must not adapt into an empty matrix either.
    expect(() =>
      adaptTutorOpsReadiness({ error: "tutor_agent_controls unavailable — matrix withheld" }),
    ).toThrow();
  });
});

describe("adaptTutorTraces / adaptTutorTraceDetail", () => {
  it("adapts the sanitised list rows, keeping honest nulls null", () => {
    const rows = adaptTutorTraces(TRACES_WIRE);
    expect(rows).toHaveLength(2);
    expect(rows[0].actionKind).toBe("insert_scaffold");
    expect(rows[1].actionKind).toBeNull();
    expect(rows[1].servingMode).toBeNull();
    expect(rows[1].profileVersion).toBeNull();
    expect(rows[1].fallbackReason).toBe("timeout");
  });

  it("adapts the single trace with its envelope bindings", () => {
    const t = adaptTutorTraceDetail(TRACE_DETAIL_WIRE);
    expect(t.id).toBe("trace-1");
    expect(t.policyVersion).toBe("standard@1");
    expect(t.promptVersion).toBe("agent-turn/2026-08-13.2");
    expect(t.modelId).toBe("aivo-educore");
    expect(t.deploymentId).toBe("dep_edu_001");
    expect(t.artifactDigest).toBe("sha256:feedfacefeedface");
    expect(t.correlationId).toBe("corr-abc-123");
  });

  it("keeps absent envelope bindings null (pre-program rows)", () => {
    const t = adaptTutorTraceDetail({ tutorKey: "nova", trace: TRACES_WIRE.traces[1] });
    expect(t.policyVersion).toBeNull();
    expect(t.modelId).toBeNull();
    expect(t.artifactDigest).toBeNull();
  });

  it("throws on unrecognized wire shapes", () => {
    expect(() => adaptTutorTraces(null)).toThrow();
    expect(() => adaptTutorTraces({ rows: [] })).toThrow();
    expect(() => adaptTutorTraceDetail({})).toThrow();
    expect(() => adaptTutorTraceDetail({ trace: null })).toThrow();
  });
});

describe("derived view helpers", () => {
  it("derives the global banner strictly from real control states", () => {
    const matrix = adaptTutorOpsReadiness(READINESS_WIRE);
    const banner = deriveTutorOpsBanner(matrix.tutors);
    expect(banner.level).toBe("paused");
    expect(banner.paused).toEqual(["nova"]);
    expect(banner.killed).toEqual([]);

    const killed = matrix.tutors.map((t) =>
      t.tutorKey === "sage" ? { ...t, control: { ...t.control, killSwitch: true } } : t,
    );
    const banner2 = deriveTutorOpsBanner(killed);
    expect(banner2.level).toBe("killed");
    expect(banner2.killed).toEqual(["sage"]);

    expect(deriveTutorOpsBanner([]).level).toBe("ok");
  });

  it("maps control switches to icon+word chip states (kill outranks pause)", () => {
    const base = { reason: "", updatedBy: null, updatedAt: null };
    expect(controlStateOf({ ...base, paused: false, killSwitch: false }).key).toBe("active");
    expect(controlStateOf({ ...base, paused: true, killSwitch: false }).key).toBe("paused");
    expect(controlStateOf({ ...base, paused: false, killSwitch: true }).key).toBe("killed");
    expect(controlStateOf({ ...base, paused: true, killSwitch: true }).key).toBe("paused_killed");
  });

  it("arms the two worst actions with the design's typed phrases", () => {
    expect(typedPhraseFor("kill", "Nova")).toBe("DISABLE NOVA");
    expect(typedPhraseFor("restore", "Nova")).toBe("RESTORE NOVA");
    expect(typedPhraseFor("pause", "Nova")).toBeNull();
    expect(typedPhraseFor("resume", "Nova")).toBeNull();
    expect(CONTROL_REASON_MIN_CHARS).toBe(8);
  });

  it("covers the full 13-state contract lifecycle vocabulary with word+tone meta", () => {
    expect(TUTOR_READINESS_STATES).toHaveLength(13);
    for (const state of TUTOR_READINESS_STATES) {
      expect(READINESS_STATE_META[state].word.length, state).toBeGreaterThan(0);
      expect(READINESS_STATE_META[state].blurb.length, state).toBeGreaterThan(0);
    }
  });
});
