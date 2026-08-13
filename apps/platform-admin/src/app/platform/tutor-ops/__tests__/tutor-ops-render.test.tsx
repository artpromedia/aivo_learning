/**
 * Tutor Agent Operations matrix — server-render tests (node env, no DOM;
 * platform-admin's dashboard-render pattern).
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 *
 * Pins: every lifecycle state in the legend renders ICON + WORD (an svg per
 * state, never colour alone); the matrix derives its banner from real control
 * states; the honest no-global-shutdown note; the unavailable state names
 * itself instead of rendering an all-clear; and the kill confirm arms with
 * the typed DISABLE phrase + 8-char reason floor.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TutorOpsClient } from "../TutorOpsClient";
import { TutorControlConfirm } from "@/components/tutor-ops/TutorControlConfirm";
import { ReadinessLegend } from "@/components/tutor-ops/TutorOpsBits";
import {
  adaptTutorOpsReadiness,
  READINESS_STATE_META,
  TUTOR_READINESS_STATES,
  type TutorOpsMatrix,
} from "@/lib/platform-api/tutor-ops-shared";

/** Same captured handler shape as the adapter test (agentOps.ts readiness). */
function fixtureMatrix(): TutorOpsMatrix {
  return adaptTutorOpsReadiness({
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
        reasonCodes: ["aivo_artifact_not_deployed"],
        control: {
          paused: true,
          killSwitch: false,
          reason: "quality regression",
          updatedBy: "op-1",
          updatedAt: "2026-08-12T08:00:00.000Z",
        },
        gate: { available: false, reasonCode: "tutor_paused", reason: "paused: quality regression" },
        metrics: {
          turns: 10, accepted: 7, fallbackRate: 0.2, invalidActionRate: 0.1,
          avgLatencyMs: 104, servingModes: { deterministic_fallback: 6 },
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
        control: { paused: false, killSwitch: false, reason: "" },
        gate: { available: true, reasonCode: "available", reason: "tutor agent available" },
        metrics: {
          turns: 0, accepted: 0, fallbackRate: 0, invalidActionRate: 0,
          avgLatencyMs: 0, servingModes: {}, note: "no_traffic",
        },
      },
    ],
  });
}

function renderMatrix(matrix: TutorOpsMatrix | null, readState = "ok") {
  return renderToStaticMarkup(
    <TutorOpsClient
      matrix={matrix}
      readState={readState}
      reasonCode={matrix ? null : "http_503"}
      canManage
      operatorName="Ada Ops"
      operatorEmail="ada@aivolearning.com"
    />,
  );
}

describe("readiness legend — icon + word for every lifecycle state", () => {
  it("renders all 13 contract states with a word and an svg icon each", () => {
    const html = renderToStaticMarkup(<ReadinessLegend />);
    for (const state of TUTOR_READINESS_STATES) {
      expect(html, state).toContain(READINESS_STATE_META[state].word);
    }
    // One icon per state: at least 13 svgs inside the legend.
    const svgCount = (html.match(/<svg/g) ?? []).length;
    expect(svgCount).toBeGreaterThanOrEqual(TUTOR_READINESS_STATES.length);
    expect(html).toContain("never colour alone");
  });
});

describe("matrix rendering", () => {
  it("renders state cells as icon+word, the derived banner, and the honest global-gate note", () => {
    const html = renderMatrix(fixtureMatrix());
    // Banner derives from the REAL paused switch.
    expect(html).toContain("Paused: nova");
    // Icon+word chips (word visible, svg sibling).
    expect(html).toContain("Trained");
    expect(html).toContain("Paused");
    expect(html).toContain("tutor_paused");
    expect(html).toContain("available");
    expect(html).toContain("No switch engaged");
    // Real metrics + the explicit no-traffic marker.
    expect(html).toContain("10 turns");
    expect(html).toContain("no traffic");
    // Honest note instead of a fabricated global shutdown control.
    expect(html).toContain("AIVO_FEATURE_TUTOR_AGENTIC_MODE");
    expect(html).toContain("no runtime global shutdown exists yet");
    expect(html).not.toContain("Global shutdown");
    // Row links to the detail page.
    expect(html).toContain('href="/platform/tutor-ops/nova"');
    // Sticky tutor column.
    expect(html).toContain("sticky left-0");
    // Full legend ships with the matrix.
    for (const state of TUTOR_READINESS_STATES) {
      expect(html).toContain(READINESS_STATE_META[state].word);
    }
  });

  it("renders the unavailable state as itself — never an all-clear", () => {
    const html = renderMatrix(null, "unavailable");
    expect(html).toContain("could not be read");
    expect(html).toContain("HTTP_503");
    expect(html).toContain("NOT known to be off");
    expect(html).toContain("not an all-clear");
    expect(html).not.toContain("No operator switch engaged on any tutor");
  });

  it("hides mutation affordances from read-only seats", () => {
    const html = renderToStaticMarkup(
      <TutorOpsClient
        matrix={fixtureMatrix()}
        readState="ok"
        reasonCode={null}
        canManage={false}
        operatorName="Devon Eng"
        operatorEmail="devon@aivolearning.com"
      />,
    );
    expect(html).toContain("read-only");
    expect(html).not.toContain(">Kill<");
    expect(html).not.toContain(">Pause<");
  });
});

describe("guarded-action confirm (8-item contract, honest subset)", () => {
  const tutor = fixtureMatrix().tutors[0];

  it("arms kill with the typed DISABLE phrase, 8-char reason floor, and honest step-up line", () => {
    const html = renderToStaticMarkup(
      <TutorControlConfirm
        action="kill"
        tutor={tutor}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain("DISABLE NOVA");
    expect(html).toContain("at least 8 characters");
    // Affected tutor: name + emoji + stage.
    expect(html).toContain("Nova");
    expect(html).toContain("🔢");
    expect(html).toContain("offline");
    // Learner experience + fallback copy (deterministic continuation, no error).
    expect(html).toContain("deterministic tutor at the next step boundary");
    expect(html).toContain("never an error");
    // Honest actor line — no fake step-up claim.
    expect(html).toContain("No step-up verification guards this call yet");
    expect(html).not.toContain("step-up verified");
    // Uninstrumented blast-radius counts render as em-dash, not numbers.
    expect(html).toContain("not yet instrumented");
    // Confirm starts disabled until reason + typed phrase are supplied.
    expect(html).toContain("disabled");
  });

  it("arms restore-after-kill with the typed RESTORE phrase and keeps pause honesty", () => {
    const html = renderToStaticMarkup(
      <TutorControlConfirm
        action="restore"
        tutor={{ ...tutor, control: { ...tutor.control, killSwitch: true } }}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain("RESTORE NOVA");
    expect(html).toContain("until an explicit resume");
  });

  it("pause needs no typed phrase but still explains the learner experience", () => {
    const html = renderToStaticMarkup(
      <TutorControlConfirm
        action="pause"
        tutor={tutor}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).not.toContain("DISABLE NOVA");
    expect(html).toContain("tutor_paused");
    expect(html).toContain("finish their lesson");
    expect(html).toContain("deterministic tutor");
  });
});
