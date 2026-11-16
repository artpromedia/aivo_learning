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
import { scopedClientMessages, loadMessages } from "@/i18n/messages";
import { TraceDetailClient } from "../[slug]/traces/[traceId]/TraceDetailClient";
import { ReadinessChip, ControlChip, GateChip, NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import type { TutorTraceDetail } from "@/lib/platform-api/tutor-ops-shared";
import deMessages from "../../../../../messages/de.json";
import { TutorDetailClient } from "../[slug]/TutorDetailClient";

// The islands use the shared step-up flow (useStepUp → next/navigation's
// useRouter); static rendering has no app router, so stub it.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

const renderToStaticMarkup = (element: ReactElement) =>
  renderMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={scopedClientMessages(enMessages, ["tutorOps", "tutorControlConfirm"]) as AbstractIntlMessages}>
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
  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"] as const)("renders traces and chrome using only route-delivered messages in %s", async locale => {
    const messages = await loadMessages(locale);
    const copy = (messages.platformB as typeof enMessages.platformB).tutorOps;
    const trace = { id: "trace-1", seq: 3, decision: "fallback:no_action", actionKind: null, rung: "deterministic", fallbackReason: null, latencyMs: 24, createdAt: "2026-11-01", profileVersion: null, policyVersion: null, promptVersion: null, servingMode: null, modelId: null, deploymentId: null, artifactDigest: null, correlationId: null } as TutorTraceDetail;
    const html = renderMarkup(<NextIntlClientProvider locale={locale} timeZone="UTC" messages={scopedClientMessages(messages, ["tutorOps", "tutorControlConfirm"]) as AbstractIntlMessages} onError={error => { throw error; }}>
      <ReadinessLegend /><ReadinessChip state="not_in_contract" />
      <ControlChip control={{ paused: true, killSwitch: true, reason: "backend operator reason", updatedAt: null, updatedBy: null }} />
      <GateChip gate={{ available: true, reason: "", reasonCode: "ok" }} /><NotInstrumented />
      <TraceDetailClient trace={trace} tutorKey="nova" tutorName="Nova" />
    </NextIntlClientProvider>);
    for (const state of TUTOR_READINESS_STATES) {
      expect(html).toContain(copy.chrome[`state_${state}`]);
      expect(html).toContain(copy.chrome[`blurb_${state}`]);
    }
    expect(html).toContain(copy.trace.notRecordedPreProgramTraceRow);
    expect(html).toContain(copy.trace.modelBindingUnavailable);
    expect(html).toContain(copy.chrome.control_paused_killed);
    expect(html).toContain("backend operator reason");
    expect(html).toContain("not_in_contract");
    expect(html).not.toContain("platformB.tutorOps.");
  });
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
    expect(html).toContain("No recent traffic");
    // Honest note instead of a fabricated global shutdown control.
    expect(html).toContain("A global serving gate affects all tutors");
    expect(html).toContain("per-tutor gate affects only that tutor");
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
    expect(html).toContain("Average latency: 104 ms");
    // Live counts from the persisted stores.
    expect(html).toContain("2 open");
    expect(html).toContain("1/1 killed");
    // Sage's absent counts render as honest em-dash, never zeros.
    expect(html).toContain("this is not zero");
    // Tool-failure rate is NOT computable from traces — named absence.
    expect(html).toContain("does not report a tool-failure rate");
  });

  it("renders the unavailable state as itself — never an all-clear", () => {
    const html = renderMatrix(null, "unavailable");
    expect(html).toContain("matrix could not be read");
    expect(html).toContain("HTTP_503");
    expect(html).toContain("not known to be off");
    expect(html).toContain("not an all-clear");
    const banner = html.match(/<div[^>]*data-e2e="tutor-ops-banner"[^>]*>/)?.[0] ?? "";
    expect(banner).toContain("bg-amber-50");
    expect(banner).not.toContain("bg-emerald-50");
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
    // 1 — affected tutor: name + the PERSISTED stage the runtime consumes.
    expect(html).toContain("Nova");
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(html).toContain("canary");
    expect(html).toContain("persisted lifecycle row");
    // 4 — learner experience + fallback copy (deterministic continuation).
    expect(html).toContain("active learners continue with the deterministic tutor");
    expect(html).toContain("no state change is assumed before success");
    // 7 — honest actor + step-up state: kill IS step-up guarded now, and
    // the dialog says the SERVER enforces it — no fake "verified" claim.
    expect(html).toContain("step-up guarded");
    expect(html).toContain("refuses without a fresh grant");
    expect(html).not.toContain("step-up verified");
    // 2 — live active-session count from the persisted store.
    expect(html).toContain("Active Sessions");
    expect(html).toContain(">3<");
    // 3 — learner aggregate still not instrumented → honest em-dash.
    expect(html).toContain("Not yet instrumented");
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
    expect(html).toContain("this is not zero");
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
    expect(html).toContain("explicit resume action");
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
    expect(html).toContain("finish the current lesson");
    expect(html).toContain("deterministic tutor");
  });
});

describe("localized tutor detail and subjects", () => {
  const detail = (empty: boolean) => (
    <TutorDetailClient
      row={empty ? { ...fixtureMatrix().tutors[0], domainTools: [] } : fixtureMatrix().tutors[0]}
      traces={null}
      tracesState="unavailable"
      tracesReasonCode="http_503"
      incidents={null}
      incidentsState="unavailable"
      readinessProvenance={{ source: "tutor-svc", readAt: "2026-08-13T10:00:00.000Z" }}
      canManage={false}
      operatorName="Ada Ops"
      operatorEmail="ada@aivolearning.com"
    />
  );

  it("renders profile copy and unavailable policy truthfully with segment-scoped messages", () => {
    const html = renderToStaticMarkup(detail(false));
    expect(html).toContain("Profile &amp; policy");
    expect(html).toContain("Profile version");
    expect(html).toContain("Domain toolset (1 tool)");
    expect(html).toContain("read_math_work");
    expect(html).toContain("Memory policy contents are not exposed");
    expect(html).not.toContain("platformB.tutorOps.detail.");
  });

  it("localizes the empty domain-tool state without inventing data", () => {
    const html = renderToStaticMarkup(detail(true));
    expect(html).toContain("Domain toolset (0 tools)");
    expect(html).toContain("No domain tools declared (core read belt only).");
    expect(html).not.toContain("read_math_work");
  });

  it("uses the German subject message in the confirm rather than the English compatibility field", () => {
    const html = renderMarkup(
      <NextIntlClientProvider locale="de" messages={scopedClientMessages(deMessages, ["tutorOps", "tutorControlConfirm"]) as AbstractIntlMessages}>
        <TutorControlConfirm action="kill" tutor={fixtureMatrix().tutors[0]}
          operatorName="Ada Ops" operatorEmail="ada@aivolearning.com"
          onConfirm={() => undefined} onClose={() => undefined} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain(deMessages.platformB.tutorOps.shared.subjects.nova);
    expect(html).not.toContain("Mathematics");
    expect(html).toContain("DISABLE NOVA");
  });

  it("renders read-only escalation notice on list view when canManage is false (A02)", () => {
    const matrixHtml = renderToStaticMarkup(
      <TutorOpsClient
        matrix={fixtureMatrix()}
        readState="ok"
        reasonCode={null}
        canManage={false}
        operatorName="Ada Ops"
        operatorEmail="ada@aivolearning.com"
      />,
    );
    expect(matrixHtml).toContain("data-testid=\"tutor-ops-readonly-escalation\"");
    expect(matrixHtml).toContain("PLATFORM_ADMIN");
    expect(matrixHtml).not.toContain("Kill switch");
  });
});

