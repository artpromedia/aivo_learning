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
  actionRequiresStepUp,
  adaptTutorOpsIncidents,
  adaptTutorOpsReadiness,
  adaptTutorTraceDetail,
  adaptTutorTraces,
  controlStateOf,
  deriveTutorOpsBanner,
  stageActionBlockReason,
  tutorSubjectKey,
  stepUpOperationKeyFor,
  typedPhraseFor,
  CONTROL_REASON_MIN_CHARS,
  READINESS_STATE_META,
  SPEC5_STAGE_LEGEND,
  STAGE_ACTION_ENABLEMENT,
  TUTOR_READINESS_STATES,
  TUTOR_STAGE_ACTIONS,
  type TutorOpsLifecycle,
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
      // Spec 5 blocks (persisted lifecycle, per-tool kills, live counts).
      lifecycle: {
        persisted: true,
        stage: "canary",
        rolloutPercent: 25,
        recertRequired: true,
        reason: "canary raised after clean week",
        updatedBy: "99999999-9999-4999-8999-999999999999",
        updatedAt: "2026-08-12T08:00:00.000Z",
      },
      tools: [
        {
          toolId: "read_math_work",
          disabled: true,
          reason: "recognizer misreading fractions",
          updatedBy: "op-2",
          updatedAt: "2026-08-12T09:00:00.000Z",
        },
      ],
      activeSessions: { state: "ok", count: 3, basis: "open agent_lesson sessions … persisted store, all instances" },
      openIncidents: { state: "ok", count: 2 },
      metrics: {
        turns: 10,
        accepted: 7,
        fallbackRate: 0.2,
        invalidActionRate: 0.1,
        avgLatencyMs: 104,
        p95LatencyMs: 118,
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
    promptVersion: "agent-turn/2026-11-01.1",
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
    expect(nova.metrics.p95LatencyMs).toBe(118);
    expect(nova.metrics.servingModes).toEqual({ deterministic_fallback: 6, aivo_self_hosted: 4 });
    // Spec 5 blocks survive adaptation as REAL values.
    expect(nova.lifecycle).toMatchObject({
      persisted: true,
      stage: "canary",
      rolloutPercent: 25,
      recertRequired: true,
    });
    expect(nova.tools).toHaveLength(1);
    expect(nova.tools[0]).toMatchObject({ toolId: "read_math_work", disabled: true });
    expect(nova.activeSessions).toMatchObject({ state: "ok", count: 3 });
    expect(nova.openIncidents).toEqual({ state: "ok", count: 2 });

    const sage = matrix.tutors[1];
    // A tutor with no control row reports both switches honestly off…
    expect(sage.control).toMatchObject({ paused: false, killSwitch: false, updatedBy: null, updatedAt: null });
    // …and zero traffic stays an EXPLICIT backend note, never an inference.
    expect(sage.metrics.noTraffic).toBe(true);
    expect(sage.metrics.turns).toBe(0);
    // Older-backend honesty: absent Spec-5 blocks adapt to "no persisted
    // row" (registry values echoed) and honest unavailability — never zeros.
    expect(sage.lifecycle).toMatchObject({ persisted: false, stage: "trained", rolloutPercent: 0, recertRequired: false });
    expect(sage.tools).toEqual([]);
    expect(sage.activeSessions).toEqual({ state: "unavailable" });
    expect(sage.openIncidents).toEqual({ state: "unavailable" });
    // Absent p95 = not computed, an honest null — never 0.
    expect(sage.metrics.p95LatencyMs).toBeNull();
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
    expect(t.promptVersion).toBe("agent-turn/2026-11-01.1");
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

  it("arms the worst actions with the design's typed phrases", () => {
    expect(typedPhraseFor("kill", "Nova")).toBe("DISABLE NOVA");
    expect(typedPhraseFor("restore", "Nova")).toBe("RESTORE NOVA");
    expect(typedPhraseFor("rollback_profile", "Nova")).toBe("ROLLBACK NOVA");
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

describe("Spec 5 — incidents adapter", () => {
  const INCIDENTS_WIRE = {
    tutorKey: "nova",
    count: 2,
    incidents: [
      {
        id: "inc-1",
        title: "Fractions regressions in canary",
        status: "open",
        openedBy: "op-1",
        openedAt: "2026-08-12T08:00:00.000Z",
        resolvedBy: null,
        resolvedAt: null,
        reason: "3 traces show wrong scaffolds",
        traceIds: ["trace-1", "trace-2"],
      },
      {
        id: "inc-0",
        title: "Earlier incident",
        status: "resolved",
        openedBy: "op-1",
        openedAt: "2026-08-10T08:00:00.000Z",
        resolvedBy: "op-2",
        resolvedAt: "2026-08-10T10:00:00.000Z",
        reason: "resolved earlier",
        traceIds: [],
      },
    ],
  };

  it("adapts real incident rows and keeps honest nulls", () => {
    const rows = adaptTutorOpsIncidents(INCIDENTS_WIRE);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: "inc-1", status: "open", resolvedBy: null, resolvedAt: null });
    expect(rows[0].traceIds).toEqual(["trace-1", "trace-2"]);
    expect(rows[1]).toMatchObject({ status: "resolved", resolvedBy: "op-2" });
  });

  it("throws on unrecognized wire shapes (source resolves unavailable)", () => {
    expect(() => adaptTutorOpsIncidents(null)).toThrow();
    expect(() => adaptTutorOpsIncidents({})).toThrow();
    expect(() => adaptTutorOpsIncidents({ incidents: [{ nonsense: true }] })).toThrow();
  });
});

describe("Spec 5 — enablement map + step-up markers (display mirror of the server's enforcing copy)", () => {
  const lc = (over: Partial<TutorOpsLifecycle>): TutorOpsLifecycle => ({
    persisted: true,
    stage: "canary",
    rolloutPercent: 5,
    recertRequired: false,
    reason: "",
    updatedBy: null,
    updatedAt: null,
    ...over,
  });

  it("names the blocking rule for a stage outside the action's from-list", () => {
    expect(stageActionBlockReason("start_canary", lc({ stage: "trained" }))).toEqual({ key: "shared.blockedStage", values: { stages: "shadow", stage: "trained" } });
    expect(stageActionBlockReason("start_canary", lc({ stage: "shadow" }))).toBeNull();
    expect(stageActionBlockReason("raise_traffic", lc({ stage: "canary" }))).toBeNull();
    expect(stageActionBlockReason("raise_traffic", lc({ stage: "shadow" }))).toEqual({ key: "shared.blockedStage", values: { stages: "canary / production", stage: "shadow" } });
    expect(stageActionBlockReason("rollback_profile", lc({ stage: "production" }))).toBeNull();
    expect(stageActionBlockReason("rollback_profile", lc({ stage: "trained" }))).toEqual({ key: "shared.blockedStage", values: { stages: "shadow / canary / production / degraded", stage: "trained" } });
  });

  it("names the recert hold as the blocker for advances only", () => {
    const held = lc({ stage: "canary", recertRequired: true });
    expect(stageActionBlockReason("raise_traffic", held)).toEqual({ key: "shared.blockedRecert" });
    expect(stageActionBlockReason("lower_traffic", held)).toBeNull();
    expect(stageActionBlockReason("rollback_profile", held)).toBeNull();
  });

  it("pins the Spec-5 enablement map in contract vocabulary", () => {
    expect(STAGE_ACTION_ENABLEMENT.enable_shadow.from).toEqual(["trained", "evaluated"]);
    expect(STAGE_ACTION_ENABLEMENT.start_canary.from).toEqual(["shadow"]);
    expect(STAGE_ACTION_ENABLEMENT.raise_traffic.from).toEqual(["canary", "production"]);
    expect(STAGE_ACTION_ENABLEMENT.lower_traffic.from).toEqual(["canary", "production", "degraded"]);
    expect(STAGE_ACTION_ENABLEMENT.rollback_profile.from).toEqual(["shadow", "canary", "production", "degraded"]);
    // Every Spec-5 display name maps to persisted CONTRACT vocabulary.
    expect(SPEC5_STAGE_LEGEND).toHaveLength(11);
    for (const entry of SPEC5_STAGE_LEGEND) {
      expect(entry.contract.length, entry.spec).toBeGreaterThan(0);
    }
  });

  it("returns message keys and wire values for blocked actions, and null for allowed actions", () => {
    expect(stageActionBlockReason("start_canary", lc({ stage: "trained" }))).toEqual({
      key: "shared.blockedStage", values: { stages: "shadow", stage: "trained" },
    });
    expect(stageActionBlockReason("raise_traffic", lc({ recertRequired: true }))).toEqual({
      key: "shared.blockedRecert",
    });
    expect(stageActionBlockReason("start_canary", lc({ stage: "shadow" }))).toBeNull();
    expect(stageActionBlockReason("lower_traffic", lc({ recertRequired: true }))).toBeNull();
    expect(stageActionBlockReason("start_canary", lc({ stage: "" }))?.values?.stage).toBe("");
  });

  it("returns subject keys only for canonical tutor keys", () => {
    expect(tutorSubjectKey("nova")).toBe("shared.subjects.nova");
    expect(tutorSubjectKey("")).toBeNull();
    expect(tutorSubjectKey("unrecognized")).toBeNull();
    expect(tutorSubjectKey("constructor")).toBeNull();
  });

  it("marks exactly the kill-class + stage/tool mutations as step-up guarded", () => {
    expect(stepUpOperationKeyFor("kill")).toBe("tutor_agent.kill");
    expect(stepUpOperationKeyFor("restore")).toBe("tutor_agent.kill");
    expect(stepUpOperationKeyFor("disable_tool")).toBe("tutor_agent.tool.kill");
    expect(stepUpOperationKeyFor("enable_tool")).toBe("tutor_agent.tool.kill");
    for (const action of TUTOR_STAGE_ACTIONS) {
      expect(stepUpOperationKeyFor(action)).toBe("tutor_agent.stage.write");
    }
    for (const action of ["pause", "resume", "mark_incident", "resolve_incident", "require_recert", "clear_recert"] as const) {
      expect(stepUpOperationKeyFor(action)).toBeNull();
      expect(actionRequiresStepUp(action)).toBe(false);
    }
  });
});
