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
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { renderToStaticMarkup as renderMarkup } from "react-dom/server";
import enMessages from "../../../../../messages/en.json";

// The islands use the shared step-up flow (useStepUp → next/navigation's
// useRouter); static rendering has no app router, so stub it.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

const renderToStaticMarkup = (element: ReactElement) =>
  renderMarkup(
    <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
      {element}
    </NextIntlClientProvider>,
  );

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
        lifecycle: {
          persisted: true,
          stage: "canary",
          rolloutPercent: 25,
          recertRequired: false,
          reason: "canary raised after clean week",
          updatedBy: "op-1",
          updatedAt: "2026-08-12T08:00:00.000Z",
        },
        tools: [
          { toolId: "read_math_work", disabled: true, reason: "recognizer bug", updatedBy: "op-2", updatedAt: "2026-08-12T09:00:00.000Z" },
        ],
        activeSessions: { state: "ok", count: 3, basis: "open agent_lesson sessions — persisted store, all instances" },
        openIncidents: { state: "ok", count: 2 },
        metrics: {
          turns: 10, accepted: 7, fallbackRate: 0.2, invalidActionRate: 0.1,
          avgLatencyMs: 104, p95LatencyMs: 118, servingModes: { deterministic_fallback: 6 },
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

  it("renders the Spec-5 signals: persisted stage/rollout, p95, sessions, incidents, tool kills — and honest absence for tool-failure rate", () => {
    const html = renderMatrix(fixtureMatrix());
    // Persisted lifecycle stage (icon+word) with rollout + source marker.
    expect(html).toContain("Canary");
    expect(html).toContain("25% rollout");
    expect(html).toContain("persisted");
    // Sage has no lifecycle block → registry default, honestly labelled.
    expect(html).toContain("registry default");
    // Real p95 next to the avg.
    expect(html).toContain("p95 118 ms");
    expect(html).toContain("avg 104 ms");
    // Live counts from the persisted stores.
    expect(html).toContain("2 open");
    expect(html).toContain("1/1 killed");
    // Sage's absent counts render as honest em-dash, never zeros.
    expect(html).toContain("Active-session read failed — not a zero");
    // Tool-failure rate is NOT computable from traces — named absence.
    expect(html).toContain("Decision traces do not record per-tool results");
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

describe("guarded-action confirm (Spec-5 8-item contract)", () => {
  const tutor = fixtureMatrix().tutors[0];

  it("arms kill with the typed DISABLE phrase, 8-char reason floor, live session count, and honest step-up line", () => {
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
    // 1 — affected tutor: name + emoji + the PERSISTED stage the runtime consumes.
    expect(html).toContain("Nova");
    expect(html).toContain("🔢");
    expect(html).toContain("canary");
    expect(html).toContain("persisted lifecycle row");
    // 4 — learner experience + fallback copy (deterministic continuation).
    expect(html).toContain("deterministic tutor at the next step boundary");
    expect(html).toContain("never an error");
    // 7 — honest actor + step-up state: kill IS step-up guarded now, and
    // the dialog says the SERVER enforces it — no fake "verified" claim.
    expect(html).toContain("step-up guarded");
    expect(html).toContain("refuses without one");
    expect(html).not.toContain("step-up verified");
    // 2 — live active-session count from the persisted store.
    expect(html).toContain("Active sessions");
    expect(html).toContain(">3<");
    // 3 — learner aggregate still not instrumented → honest em-dash.
    expect(html).toContain("not yet instrumented");
    // 8 — the receipt promise names its source (the API response).
    expect(html).toContain("renders from tutor-svc");
    // Confirm starts disabled until reason + typed phrase are supplied.
    expect(html).toContain("disabled");
  });

  it("renders honest session-count absence and the second-approver demand for clear_recert", () => {
    const sage = fixtureMatrix().tutors[1];
    const html = renderToStaticMarkup(
      <TutorControlConfirm
        action="clear_recert"
        tutor={sage}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    // Second approver field, server-enforced distinctness named.
    expect(html).toContain("Second approver");
    expect(html).toContain("refuses self-approval");
    // No fabricated session count where the read is unavailable.
    expect(html).toContain("not a zero");
    // clear_recert is NOT step-up guarded — the line says so honestly.
    expect(html).toContain("No step-up is required for this action");
  });

  it("takes a target percent for traffic actions and names the rollback target for rollback_profile", () => {
    const raise = renderToStaticMarkup(
      <TutorControlConfirm
        action="raise_traffic"
        tutor={tutor}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(raise).toContain("Target rollout percent");
    expect(raise).toContain("current: 25%");
    expect(raise).toContain("production promotion");

    const rollback = renderToStaticMarkup(
      <TutorControlConfirm
        action="rollback_profile"
        tutor={tutor}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
        onConfirm={() => undefined}
        onClose={() => undefined}
      />,
    );
    // 5 — rollback target named; typed arming phrase for the worst action.
    expect(rollback).toContain("ROLLBACK NOVA");
    expect(rollback).toContain("Rollback target");
    expect(rollback).toContain("trained");
    expect(rollback).toContain("withdraws agentic serving only");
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
