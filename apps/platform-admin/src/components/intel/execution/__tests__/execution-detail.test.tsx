/**
 * Execution detail (D01) — render tests over the state fixtures (node env,
 * renderToStaticMarkup; platform-admin's dashboard-render pattern).
 *
 * Pins (from the slice's acceptance list):
 *   • every fixture renders every panel + the ladder + the actions;
 *   • a stale heartbeat never renders as 0 % — the last measured value stays;
 *   • the ladder never collapses to one badge: four rungs, distinct states,
 *     never a single "production ready";
 *   • CLI-only prerequisites and actions show a verbatim command block;
 *   • gated actions are ABSENT (no button) without the capability, with the
 *     requirement named; step-up is wired for approve / reject through the
 *     registered HighRiskOperationKey; rollback (a demotion the BFF does not
 *     step-up-gate) carries the typed ROLLBACK confirm and renders the
 *     fail-closed state if the backend unexpectedly demands step-up;
 *   • every response outcome renders with its pending / error / retry contract;
 *   • no token-like string ever appears in the DOM — only secret NAMES;
 *   • the console transition table is the BFF allowlist, verbatim.
 */
import type { ComponentProps, ReactElement } from "react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TRANSITION_OPERATIONS } from "@/lib/platform-api/model-program-operations";
import { HIGH_RISK_OPERATIONS } from "@aivo/security/platform";
import type { Result } from "@/lib/platform-api/types";

import { IdentityPanel } from "../IdentityPanel";
import { EnvironmentBudgetPanel } from "../EnvironmentBudgetPanel";
import { PrerequisitesPanel, derivePrerequisites } from "../PrerequisitesPanel";
import { LiveStatePanel } from "../LiveStatePanel";
import { CheckpointPanel } from "../CheckpointPanel";
import { CandidatePanel } from "../CandidatePanel";
import { BindingPanel } from "../BindingPanel";
import { LADDER_RUNGS, ReadinessLadder, deriveLadder } from "../ReadinessLadder";
import {
  EXECUTION_OUTCOME_KINDS,
  ExecutionActions,
  IDLE_OUTCOME,
  OUTCOME_COPY,
  classifyExecutionResponse,
  confirmConfigFor,
  deriveExecutionActions,
  postExecutionOperation,
  runExecutionAction,
  type ExecutionActionContext,
  outcomeTitleKey,
  type ExecutionOutcome,
} from "../ExecutionActions";
import type { IntelRoleTranslator } from "@/lib/rbac/intel";
import type { PrerequisiteTranslator } from "../PrerequisitesPanel";
import { EXECUTION_FIXTURES, EXECUTION_OUTCOME_FIXTURES, baseDetail, fixtureById } from "../fixtures";
import { CONSOLE_TRANSITIONS, C13_BLOCKED_REASON_TO_CLI, cliVocabularyFor } from "../tokens";
import { loadMessages, scopedClientMessages } from "@/i18n/messages";

const enMessages = (await loadMessages("en")) as ComponentProps<typeof NextIntlClientProvider>["messages"];
const deMessages = scopedClientMessages(await loadMessages("de"), ["intelExecution"]) as ComponentProps<
  typeof NextIntlClientProvider
>["messages"];
const translatorFor = (namespace: string) =>
  createTranslator({ locale: "en", messages: enMessages as never, namespace: namespace as never }) as unknown as (
    key: string,
    values?: Record<string, string | number>,
  ) => string;
const roleT = translatorFor("platformB.intelRoles") as unknown as IntelRoleTranslator;
const prereqT = translatorFor("platformB.intelExecution.prerequisites") as PrerequisiteTranslator;
const execT = translatorFor("platformB.intelExecution");
const render = (element: ReactElement) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
      {element}
    </NextIntlClientProvider>,
  );
const renderGerman = (element: ReactElement) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={deMessages}>
      {element}
    </NextIntlClientProvider>,
  );
const ADMIN: ExecutionActionContext = { role: "platform-admin", canManage: true };
const AUDITOR: ExecutionActionContext = { role: "auditor", canManage: false };
/** What React writes into static markup for text nodes. */
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

function renderAll(fixtureId: string, ctx: ExecutionActionContext = ADMIN, outcome: ExecutionOutcome = IDLE_OUTCOME): string {
  const { detail } = fixtureById(fixtureId);
  const actions = deriveExecutionActions(detail, ctx, roleT);
  return [
    render(<ReadinessLadder detail={detail} />),
    render(<IdentityPanel detail={detail} />),
    render(<EnvironmentBudgetPanel detail={detail} />),
    render(<LiveStatePanel detail={detail} />),
    render(<CheckpointPanel detail={detail} />),
    render(<CandidatePanel detail={detail} />),
    render(<BindingPanel detail={detail} />),
    render(<PrerequisitesPanel detail={detail} />),
    render(<ExecutionActions detail={detail} actions={actions} outcome={outcome} preview />),
  ].join("\n");
}

// Token-shaped strings that must never reach the DOM: JWT / JWS segments,
// worker credentials, provider keys, AWS keys, bearer values, PEM blocks.
const TOKEN_LIKE = [
  /eyJ[A-Za-z0-9_-]{10,}/,
  /\baw1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
  /\bsk-[A-Za-z0-9]{8,}/,
  /\brpa_[A-Za-z0-9]{8,}/,
  /AKIA[0-9A-Z]{16}/,
  /Bearer [A-Za-z0-9._-]{16,}/,
  /-----BEGIN [A-Z ]+-----/,
  /x-step-up-token:\s*[A-Za-z0-9._-]{8,}/i,
];

describe("execution detail — every state renders", () => {
  it("renders scoped German readiness-panel copy", () => {
    const html = renderGerman(<ReadinessLadder detail={baseDetail()} />);
    expect(html).toContain("Bereitschaftsstufen");
    expect(html).toContain("Vier getrennte Zustände mit jeweils eigenen Nachweisen");
    expect(html).not.toContain("Readiness ladder");
    expect(html).not.toContain("Four distinct states");
  });

  it("ships the states the pack names", () => {
    const ids = EXECUTION_FIXTURES.map((f) => f.id);
    for (const required of [
      "draft-awaiting-approval",
      "queued-awaiting-runner",
      "running-fresh",
      "running-stale-heartbeat",
      "running-interrupted",
      "checkpointed",
      "failed-retryable",
      "failed-attempts-exhausted",
      "completed-upload-pending",
      "completed-candidate-ready",
      "completed-evaluation-failed",
      "evaluating",
      "qualified-no-binding",
      "shadow-ceiling-holds",
      "canary-traffic-authorized",
      "pre-migration-schema",
      "terminal-cancelled",
      "auditor-seat",
    ]) {
      expect(ids, required).toContain(required);
    }
  });

  it("renders every panel, the ladder and the actions for every fixture", () => {
    for (const f of EXECUTION_FIXTURES) {
      const html = renderAll(f.id, { role: f.role, canManage: f.role !== "auditor" });
      for (const panel of ["identity", "environment", "live-state", "checkpoint", "candidate", "binding", "prerequisites", "actions", "readiness-ladder"]) {
        expect(html, `${f.id}/${panel}`).toContain(`data-execution-panel="${panel}"`);
      }
      expect(html, f.id).toContain(f.detail.id);
      // Labelled regions + the aria-live outcome region.
      expect(html, f.id).toContain('aria-labelledby="identity-heading"');
      expect(html, f.id).toContain('aria-live="polite"');
      // Responsive: single column by default, two columns from md.
      expect(html, f.id).toContain("grid-cols-1");
      expect(html, f.id).toMatch(/md:grid-cols-2/);
    }
  });

  it("synthetic identities read as synthetic", () => {
    for (const f of EXECUTION_FIXTURES) {
      expect(f.detail.id).toMatch(/^00000000-0000-4000-8000-0000000000[0-9a-f]{2}$/);
      const digests = JSON.stringify(f.detail).match(/sha256:[0-9a-f]{64}/g) ?? [];
      for (const d of digests) expect(d, f.id).toMatch(/^sha256:([0-9a-f])\1{63}$/);
    }
  });
});

describe("stale heartbeat is not zero progress", () => {
  it("keeps the last measured 40 % beside the stale label and never draws 0 %", () => {
    const { detail } = fixtureById("running-stale-heartbeat");
    const html = render(<LiveStatePanel detail={detail} />);
    expect(html).toContain('data-execution-state="stale-heartbeat"');
    expect(html).toContain("heartbeat · stale (1800s)");
    expect(html).toContain("Last measured progress: 40%");
    expect(html).toContain("not 0 % progress");
    expect(html).not.toContain("width:0%");
    expect(html).not.toMatch(/[^0-9]0%[^0-9]/);
  });

  it("unmeasured progress renders unknown, never a number", () => {
    const { detail } = fixtureById("pre-migration-schema");
    const html = render(<LiveStatePanel detail={detail} />);
    expect(html).toContain('data-progress-measured="false"');
    expect(html).toContain('data-execution-state="progress-unknown"');
    expect(html).toContain("heartbeat · unknown");
    expect(html).toContain("pre-progress-columns");
    expect(html).not.toMatch(/\d+%/);
  });

  it("the prerequisites name the stale heartbeat as an interrupted worker with a CLI next action", () => {
    const prereqs = derivePrerequisites(fixtureById("running-stale-heartbeat").detail, prereqT);
    const hb = prereqs.find((p) => p.id === "heartbeat")!;
    expect(hb.status).toBe("blocked");
    expect(hb.detail).toContain("interrupted worker");
    expect(hb.next.kind).toBe("cli");
  });
});

describe("readiness ladder never collapses", () => {
  it("renders exactly four rungs for every fixture and never a single production-ready badge", () => {
    for (const f of EXECUTION_FIXTURES) {
      const html = render(<ReadinessLadder detail={f.detail} />);
      const rungs = html.match(/data-ladder-rung="/g) ?? [];
      expect(rungs, f.id).toHaveLength(4);
      for (const key of LADDER_RUNGS) expect(html, `${f.id}/${key}`).toContain(`data-ladder-rung="${key}"`);
      expect(html.toLowerCase(), f.id).not.toContain("production ready");
      expect(html.toLowerCase(), f.id).not.toContain("production-ready");
    }
  });

  it("qualified-without-binding: training + candidate + serving PASS, traffic HOLD, synthetic caveat shown", () => {
    const rungs = deriveLadder(fixtureById("qualified-no-binding").detail);
    expect(rungs.map((r) => [r.key, r.status])).toEqual([
      ["trainingComplete", "PASS"],
      ["candidateReady", "PASS"],
      ["servingQualified", "PASS"],
      ["trafficAuthorized", "HOLD"],
    ]);
    expect(rungs[3]!.reason).toContain("ceiling-holds");
    expect(rungs[2]!.caveat).toContain("synthetic");
    const html = render(<ReadinessLadder detail={fixtureById("qualified-no-binding").detail} />);
    expect(html).toContain("data-ladder-caveat");
    expect(html).toContain("the ceiling stands");
  });

  it("running: training HOLD, candidate HOLD, serving HOLD, traffic HOLD — nothing green", () => {
    const rungs = deriveLadder(fixtureById("running-fresh").detail);
    expect(rungs.every((r) => r.status === "HOLD")).toBe(true);
  });

  it("canary with a qualified rollback target: all four PASS, each with its own evidence", () => {
    const rungs = deriveLadder(fixtureById("canary-traffic-authorized").detail);
    expect(rungs.every((r) => r.status === "PASS")).toBe(true);
    expect(rungs[3]!.evidence[0]!.provenance).toBe("dep_synthetic_canary_0002");
    expect(rungs[0]!.newestAgeSeconds).toBe(30);
  });

  it("evaluation failed: candidate FAIL, serving FAIL, traffic NOT_APPLICABLE", () => {
    const rungs = deriveLadder(fixtureById("completed-evaluation-failed").detail);
    expect(rungs[1]!.status).toBe("FAIL");
    expect(rungs[2]!.status).toBe("FAIL");
    expect(rungs[3]!.status).toBe("NOT_APPLICABLE");
  });

  it("a canary binding without a rollback target holds on rollback-target-missing", () => {
    const f = fixtureById("canary-traffic-authorized").detail;
    const rungs = deriveLadder({ ...f, rollback: { rollbackDeploymentId: null, rollbackAvailable: false, rollbackTarget: null, reason: "no-rollback-target" } });
    expect(rungs[3]!.status).toBe("HOLD");
    expect(rungs[3]!.reason).toContain("rollback-target-missing");
  });

  it("pre-migration schema is BLOCKED_REAL_ENV, not a guessed phase", () => {
    const rungs = deriveLadder(fixtureById("pre-migration-schema").detail);
    expect(rungs[0]!.status).toBe("BLOCKED_REAL_ENV");
  });
});

describe("CLI-only prerequisites and actions show the exact command", () => {
  it("queued: the runner launch is a verbatim command block, never a button", () => {
    const { detail } = fixtureById("queued-awaiting-runner");
    const html = render(<PrerequisitesPanel detail={detail} />);
    expect(html).toContain('data-prereq="runner"');
    expect(html).toContain('data-prereq-next="cli"');
    expect(html).toContain("<pre");
    expect(html).toContain("infra/runpod/scripts/deploy.py create");
    expect(html).toContain('--idempotency-key &quot;$AIVO_IDEMPOTENCY_KEY&quot;');
    expect(html).not.toContain("<button");
  });

  it("every fixture's prerequisites carry the operator CLI preflight + status commands", () => {
    for (const f of EXECUTION_FIXTURES) {
      const html = render(<PrerequisitesPanel detail={f.detail} />);
      expect(html, f.id).toContain("python ml/scripts/model_program_ops.py preflight --plan &lt;plan.json&gt; --state-dir &lt;dir OUTSIDE the repo&gt;");
    }
  });

  it("the blocked reason is mapped onto the CLI vocabulary exactly as readiness.py maps it", () => {
    expect(cliVocabularyFor("heartbeat-stale:1800s")).toBe("training-interrupted:heartbeat-stale");
    expect(cliVocabularyFor("evaluation-failed:pii_leakage")).toBe("candidate-not-exported:evaluation-failed");
    expect(cliVocabularyFor("no-deployment-binding:offline")).toBe("registry-identity-missing:offline");
    expect(cliVocabularyFor("terminal:cancelled")).toBe("step-failed:terminal");
    expect(cliVocabularyFor("something-new:x")).toBe("step-failed:something-new:x");
    expect(cliVocabularyFor(null)).toBeNull();
    expect(Object.keys(C13_BLOCKED_REASON_TO_CLI)).toHaveLength(24);
    const html = render(<PrerequisitesPanel detail={fixtureById("running-stale-heartbeat").detail} />);
    expect(html).toContain("heartbeat-stale:1800s → training-interrupted:heartbeat-stale");
  });

  it("binding.register / promote / rollback are CLI entries with the runbook step, never console buttons", () => {
    const actions = deriveExecutionActions(fixtureById("completed-candidate-ready").detail, ADMIN, roleT);
    const reg = actions.find((a) => a.id === "dto:register-offline-binding")!;
    expect(reg.mode).toBe("cli");
    expect(reg.command).toContain("model_program_ops.py deploy-evaluation");
    expect(reg.note).toContain("model-serving:binding.register");
    const evaluating = actions.find((a) => a.id === "dto:transition-evaluating")!;
    expect(evaluating.mode).toBe("release");
    expect(evaluating.note).toContain("OPERATION_NOT_ALLOWED");
    const html = render(<ExecutionActions detail={fixtureById("completed-candidate-ready").detail} actions={actions} outcome={IDLE_OUTCOME} preview />);
    expect(html).toContain('data-action-mode="cli"');
    expect(html).toContain('data-action-mode="release"');
    expect(html).not.toContain("<button");
  });
});

describe("actions: only what the backend exposes and the actor may perform", () => {
  it("platform-admin on a draft: approve + cancel are console actions; approve is step-up gated", () => {
    const actions = deriveExecutionActions(fixtureById("draft-awaiting-approval").detail, ADMIN, roleT);
    const approve = actions.find((a) => a.verb === "approve")!;
    expect(approve.mode).toBe("console");
    expect(approve.stepUp).toBe("model_program.approve");
    expect(approve.capability).toBe("governance.approve");
    expect(approve.transition).toMatchObject({ toStatus: "approved", typedKeyword: "APPROVE", reasonRequired: false });
    expect(approve.transition!.path).toBe("model-serving/internal/model-program/campaigns/00000000-0000-4000-8000-000000000001/transition");
    const cancel = actions.find((a) => a.verb === "cancel" && a.source === "dto")!;
    expect(cancel.mode).toBe("console");
    expect(cancel.stepUp).toBeNull();
    expect(cancel.transition).toMatchObject({ toStatus: "cancelled", reasonRequired: true, typedKeyword: "CANCEL" });
  });

  it("gated actions are absent without the capability: the auditor sees no button and the requirement", () => {
    const { detail } = fixtureById("auditor-seat");
    const actions = deriveExecutionActions(detail, AUDITOR, roleT);
    expect(actions.filter((a) => a.mode === "console")).toHaveLength(0);
    const denied = actions.filter((a) => a.mode === "denied");
    expect(denied.map((a) => a.verb).sort()).toEqual(["approve", "cancel"]);
    expect(denied[0]!.requires).toMatch(/^Requires: /);
    const html = render(<ExecutionActions detail={detail} actions={actions} outcome={IDLE_OUTCOME} onRequest={() => {}} />);
    expect(html).not.toContain("<button");
    expect(html).toContain('data-action-mode="denied"');
    expect(html).toContain("not available to your seat");
    expect(html).toContain("Requires: Platform Admin, Responsible AI Reviewer");
  });

  it("a wired platform-admin gets real, keyboard-reachable buttons", () => {
    const { detail } = fixtureById("draft-awaiting-approval");
    const actions = deriveExecutionActions(detail, ADMIN, roleT);
    const html = render(<ExecutionActions detail={detail} actions={actions} outcome={IDLE_OUTCOME} onRequest={() => {}} onReread={() => {}} />);
    expect(html).toContain('<button type="button"');
    expect(html).toContain('aria-label="Approve campaign"');
    expect(html).toContain("step-up · model_program.approve");
  });

  it("retry exists only where the producer offers transition-queued (never after evaluation failure)", () => {
    const retry = deriveExecutionActions(fixtureById("failed-retryable").detail, ADMIN, roleT).find((a) => a.verb === "retry")!;
    expect(retry.mode).toBe("console");
    expect(retry.transition!.toStatus).toBe("queued");
    expect(deriveExecutionActions(fixtureById("failed-attempts-exhausted").detail, ADMIN, roleT).some((a) => a.verb === "retry")).toBe(false);
    expect(deriveExecutionActions(fixtureById("completed-evaluation-failed").detail, ADMIN, roleT).some((a) => a.verb === "retry")).toBe(false);
  });

  it("refused-now edges render as refused with the producer's command, not as a button", () => {
    const actions = deriveExecutionActions(fixtureById("qualified-no-binding").detail, ADMIN, roleT);
    const registered = actions.find((a) => a.id === "dto:transition-registered")!;
    // registered is not a console transition at all — release process, whatever `allowed` says
    expect(registered.mode).toBe("release");
    const html = render(<ExecutionActions detail={fixtureById("qualified-no-binding").detail} actions={actions} outcome={IDLE_OUTCOME} preview />);
    expect(html).toContain('data-action-mode="release"');
  });

  it("qualify needs the scorecard document → release process; reject is a step-up console decision", () => {
    const actions = deriveExecutionActions(fixtureById("evaluating").detail, ADMIN, roleT);
    const qualify = actions.find((a) => a.verb === "qualify")!;
    expect(qualify.mode).toBe("release");
    expect(qualify.note).toContain("scorecard");
    const reject = actions.find((a) => a.verb === "reject")!;
    expect(reject.mode).toBe("console");
    expect(reject.stepUp).toBe("model_program.qualify");
    expect(reject.transition).toMatchObject({ toStatus: "rejected", reasonRequired: true, typedKeyword: "REJECT" });
  });

  it("canary: demotion is the console rollback (typed ROLLBACK, reason required); production is release process", () => {
    const actions = deriveExecutionActions(fixtureById("canary-traffic-authorized").detail, ADMIN, roleT);
    const rollback = actions.find((a) => a.verb === "rollback" && a.source === "dto")!;
    expect(rollback.mode).toBe("console");
    expect(rollback.transition).toMatchObject({ toStatus: "staging", reasonRequired: true, typedKeyword: "ROLLBACK" });
    expect(rollback.stepUp).toBeNull();
    const production = actions.find((a) => a.id === "dto:transition-production")!;
    expect(production.mode).toBe("release");
    expect(production.note).toContain("+ step-up");
    const cliRollback = actions.find((a) => a.id === "runbook:rollback")!;
    expect(cliRollback.command).toBe("python ml/scripts/model_program_ops.py rollback --plan <plan.json> --state-dir <dir OUTSIDE the repo>");
    const drain = actions.find((a) => a.id === "runbook:drain")!;
    expect(drain.mode).toBe("cli");
  });

  it("the console transition table is the BFF allowlist, verbatim, and its step-up keys are registered", () => {
    expect(CONSOLE_TRANSITIONS).toEqual(TRANSITION_OPERATIONS);
    for (const key of ["model_program.approve", "model_program.qualify", "model_program.revoke"]) {
      expect(Object.keys(HIGH_RISK_OPERATIONS)).toContain(key);
    }
  });
});

describe("dispatch: step-up path and outcome contracts", () => {
  const stepUpFake = () => {
    const calls: { operation: string; label: string }[] = [];
    const runner = {
      run: async (operation: string, label: string, fn: (t?: string) => Promise<Result<unknown>>) => {
        calls.push({ operation, label });
        const first = await fn();
        if (first.status === "error" && first.error === "step_up_required") await fn("grant-from-dialog");
      },
    };
    return { calls, runner };
  };

  it("approve goes through useStepUp.run with model_program.approve and retries with the exact grant", async () => {
    const action = deriveExecutionActions(fixtureById("draft-awaiting-approval").detail, ADMIN, roleT).find((a) => a.verb === "approve")!;
    const { calls, runner } = stepUpFake();
    const posts: { path: string; body: unknown; token?: string }[] = [];
    const outcomes: ExecutionOutcome[] = [];
    await runExecutionAction({
      action,
      reason: "INC-0000 — two-person approval",
      stepUp: runner as never,
      post: async (path, body, token) => {
        posts.push({ path, body, token });
        return token
          ? classifyExecutionResponse(200, { transitioned: true, campaignId: action.transition!.path.split("/")[4], status: "approved" })
          : classifyExecutionResponse(401, { error: "step_up_required", scope: "config:update" });
      },
      onOutcome: (o) => outcomes.push(o),
    });
    expect(calls).toEqual([{ operation: "model_program.approve", label: "Approve campaign" }]);
    expect(posts).toHaveLength(2);
    expect(posts[0]!.token).toBeUndefined();
    expect(posts[1]!.token).toBe("grant-from-dialog");
    expect(posts[1]!.body).toEqual({ toStatus: "approved", reason: "INC-0000 — two-person approval" });
    expect(outcomes.map((o) => o.kind)).toEqual(["pending", "step_up_required", "success"]);
    expect(outcomes[2]!.receipt).toEqual({ campaignId: "00000000-0000-4000-8000-000000000001", status: "approved" });
  });

  it("rollback (demotion) posts directly with the typed ROLLBACK confirm; a backend step_up_required renders fail-closed", async () => {
    const detail = fixtureById("canary-traffic-authorized").detail;
    const action = deriveExecutionActions(detail, ADMIN, roleT).find((a) => a.verb === "rollback" && a.source === "dto")!;
    const cfg = confirmConfigFor(action, detail, () => {});
    expect(cfg.typedKeyword).toBe("ROLLBACK");
    expect(cfg.tone).toBe("danger");
    expect(cfg.impact.join(" ")).toContain("operator CLI `rollback`");
    const { calls, runner } = stepUpFake();
    const outcomes: ExecutionOutcome[] = [];
    await runExecutionAction({
      action,
      reason: "canary SLO breach",
      stepUp: runner as never,
      post: async () => classifyExecutionResponse(401, { error: "step_up_required" }),
      onOutcome: (o) => outcomes.push(o),
    });
    expect(calls).toHaveLength(0);
    expect(outcomes.at(-1)!.kind).toBe("step_up_required");
    const html = render(<ExecutionActions detail={detail} actions={[action]} outcome={outcomes.at(-1)!} onRequest={() => {}} onReread={() => {}} />);
    expect(html).toContain('data-execution-outcome="step_up_required"');
    expect(html).toContain("No registered step-up operation exists for this transition");
  });

  it("a non-console action never posts", async () => {
    const action = deriveExecutionActions(fixtureById("queued-awaiting-runner").detail, ADMIN, roleT).find((a) => a.id === "dto:launch-runner")!;
    const outcomes: ExecutionOutcome[] = [];
    await runExecutionAction({
      action,
      reason: "x",
      stepUp: { run: async () => {} } as never,
      post: async () => {
        throw new Error("must not post");
      },
      onOutcome: (o) => outcomes.push(o),
    });
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]!.kind).toBe("not_console_operation");
  });

  it("classifies every wire envelope into the closed outcome vocabulary", () => {
    const k = (s: number | null, b: unknown, t?: string) => classifyExecutionResponse(s, b, t).kind;
    expect(k(403, { error: "FORBIDDEN", code: "capability_denied" })).toBe("forbidden");
    expect(k(403, { detail: { error: "forbidden", reason: "automation-cannot-take-human-only-transition" } })).toBe("forbidden");
    expect(k(404, { error: "OPERATION_NOT_ALLOWED", code: "OPERATION_NOT_ALLOWED" })).toBe("not_console_operation");
    expect(k(404, { detail: "unknown campaign" })).toBe("changed_plan");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["transition-not-allowed:qualified->approved"] } })).toBe("changed_plan");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["scorecard:artifact-digest-mismatch"] } })).toBe("stale_evidence");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["no-deployment-binding:aivo-tutor@0.1:shadow"] } })).toBe("prerequisite_missing");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["two-person-rule:qualifier-must-differ-from-author-and-approver"] } })).toBe("forbidden");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["reason:required-for-demotion"] } })).toBe("validation");
    expect(k(409, { detail: { error: "campaign_conflict", reason: "duplicate" } })).toBe("conflict");
    expect(k(422, { detail: { error: "transition_rejected", issues: ["toStatus:runner-protocol-only:running"] } })).toBe("validation");
    expect(k(502, { error: "SERVICE_UNREACHABLE" })).toBe("lost_response");
    expect(k(null, null, "Failed to fetch")).toBe("lost_response");
    expect(k(503, { error: "DELEGATION_UNAVAILABLE", code: "DELEGATION_UNAVAILABLE" })).toBe("runtime_unavailable");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["budget-reservation:cap-exceeded"] } })).toBe("cost_limit");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["contains-revoked-source:x"] } })).toBe("revoked_artifact");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["lease:held"] } })).toBe("interrupted_worker");
    expect(k(409, { detail: { error: "transition_rejected", issues: ["candidate-not-remote-verified:upload-pending"] } })).toBe("partial_upload");
    expect(k(401, { error: "session_expired", code: "SESSION_EXPIRED" })).toBe("session_expired");
    expect(k(418, { error: "TEAPOT" })).toBe("unknown");
  });

  it("every outcome kind has copy and renders with its pending / error / retry contract", () => {
    const detail = fixtureById("draft-awaiting-approval").detail;
    const actions = deriveExecutionActions(detail, ADMIN, roleT);
    const covered = new Set(EXECUTION_OUTCOME_FIXTURES.map((f) => f.outcome.kind));
    for (const kind of EXECUTION_OUTCOME_KINDS) {
      expect(execT(outcomeTitleKey(kind)), kind).toBeTruthy();
      if (kind !== "idle") expect(covered, kind).toContain(kind);
    }
    for (const f of EXECUTION_OUTCOME_FIXTURES) {
      const outcome = { ...f.outcome, actionId: actions[0]!.id };
      const html = render(<ExecutionActions detail={detail} actions={actions} outcome={outcome} onRequest={() => {}} onReread={() => {}} />);
      expect(html, f.id).toContain(`data-execution-outcome="${outcome.kind}"`);
      expect(html, f.id).toContain(execT(outcomeTitleKey(outcome.kind)));
      if (outcome.kind !== "idle" && outcome.kind !== "pending") expect(html, f.id).toContain("Next: <b>");
      if (outcome.retryable) expect(html, f.id).toContain("Retry ");
      if (outcome.next === "reread") expect(html, f.id).toContain("Re-read campaign");
      if (outcome.issues.length) expect(html, f.id).toContain(escapeHtml(outcome.issues[0]!));
    }
    // The pending state offers neither retry nor re-read.
    const pending = EXECUTION_OUTCOME_FIXTURES.find((f) => f.id === "pending")!.outcome;
    const html = render(<ExecutionActions detail={detail} actions={actions} outcome={pending} onRequest={() => {}} onReread={() => {}} />);
    expect(html).not.toContain("Retry ");
    expect(html).not.toContain("Re-read campaign");
  });

  it("postExecutionOperation keeps the full body and forwards only a presented grant", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ detail: { error: "transition_rejected", issues: ["transition-not-allowed:draft->queued"] } }), { status: 409, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const o = await postExecutionOperation("model-serving/internal/model-program/campaigns/x/transition", { toStatus: "queued", reason: "r" }, undefined, fake);
    expect(o.kind).toBe("changed_plan");
    expect(o.issues).toEqual(["transition-not-allowed:draft->queued"]);
    expect(seen[0]!.url).toBe("/api/bff/model-serving/internal/model-program/campaigns/x/transition");
    expect((seen[0]!.init.headers as Record<string, string>)["x-step-up-token"]).toBeUndefined();
    await postExecutionOperation("p", {}, "grant", fake);
    expect((seen[1]!.init.headers as Record<string, string>)["x-step-up-token"]).toBe("grant");
  });
});

describe("secrets never reach the DOM", () => {
  it("renders secret NAMES and no token-like value in any fixture or outcome", () => {
    const names = ["AIVO_RUNPOD_API_KEY", "AIVO_TRAINING_RECEIPT_KEY_V<active>", "AIVO_EVAL_GATEWAY_TOKEN", "AIVO_BALANCER_ADMIN_TOKEN"];
    for (const f of EXECUTION_FIXTURES) {
      const html = renderAll(f.id, { role: f.role, canManage: f.role !== "auditor" });
      for (const name of names) expect(html, `${f.id}/${name}`).toContain(name.replace("<", "&lt;").replace(">", "&gt;"));
      for (const re of TOKEN_LIKE) expect(html, `${f.id}/${re}`).not.toMatch(re);
    }
    const pre = renderAll("pre-migration-schema");
    expect(pre).toContain("secret-absent:AIVO_RUNPOD_API_KEY");
    expect(pre).toContain("the value is never shown");
    for (const f of EXECUTION_OUTCOME_FIXTURES) {
      const html = render(<ExecutionActions detail={baseDetail()} actions={deriveExecutionActions(baseDetail(), ADMIN, roleT)} outcome={f.outcome} preview />);
      for (const re of TOKEN_LIKE) expect(html, `${f.id}/${re}`).not.toMatch(re);
    }
  });

  it("the step-up grant travels only through the dispatch closure, never into a rendered outcome", async () => {
    const action = deriveExecutionActions(fixtureById("draft-awaiting-approval").detail, ADMIN, roleT).find((a) => a.verb === "approve")!;
    const outcomes: ExecutionOutcome[] = [];
    await runExecutionAction({
      action,
      reason: "r",
      stepUp: {
        run: async (_op, _label, fn) => {
          await fn("eyJhbGciOiJSUzI1NiJ9.grant.signature-like-value");
          return { status: "succeeded" };
        },
      },
      post: async () => classifyExecutionResponse(200, { transitioned: true, campaignId: "00000000-0000-4000-8000-000000000001", status: "approved" }),
      onOutcome: (o) => outcomes.push(o),
    });
    expect(JSON.stringify(outcomes)).not.toContain("eyJhbGciOiJSUzI1NiJ9");
  });
});
