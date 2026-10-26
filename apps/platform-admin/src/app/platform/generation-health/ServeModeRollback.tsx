"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/primitives";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { toggleFlag } from "@/lib/platform-api";

/**
 * "Roll back to authored_only" — the design's audited rollback control.
 *
 * WHAT THIS WRITES (real, audited, step-up gated):
 *   PATCH admin/api/admin-svc/feature-flags/generatedLessons { enabled:false, reason }
 *   → admin-svc re-authorizes `feature_flags:write`, verifies a fresh step-up
 *     token for scope `config:update`, appends a new platform_config row with
 *     the override, and writes an append-only `feature_flag.write` audit event
 *     carrying actor id/email/role, timestamp, and the operator's reason.
 *     That is the who / when / why the design asks for, recorded by the
 *     backend — not asserted by this button.
 *
 * WHY THIS FLAG: AIVO_FEATURE_GENERATED_LESSONS is the back-compat KILL SWITCH
 * for the lesson-script pipeline — explicitly false forces authored_only
 * regardless of AIVO_LESSON_SCRIPT_MODE. It is the closest REAL write the
 * platform exposes for this decision: no config-write path for the serve mode
 * itself exists (admin-svc's versioned platform-config registry has no
 * lesson-serve domain, and its apply route rejects unknown fields).
 *
 * WHAT IT DOES NOT DO — stated in the dialog, not buried here: learning-svc
 * resolves the kill switch from its OWN process environment at serve time and
 * does not consult admin-svc's persisted override, so this write records and
 * publishes the decision but does not by itself stop an already-running
 * learning-svc from generating. The operator must confirm the effect in the
 * served-source mix above (and roll the env var / restart to make it binding).
 * A button that claimed otherwise would be the silent-fallback failure this
 * console exists to prevent.
 */
export function ServeModeRollback({
  operator,
  environmentLabel,
  killSwitchEngaged,
}: {
  operator: Operator;
  environmentLabel: string;
  /** null = the kill-switch state could not be read (unknown ≠ clear). */
  killSwitchEngaged: boolean | null;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const { run, node } = useStepUp(operator);

  const start = () =>
    setConfirm({
      operationKey: `generation.rollback:${environmentLabel}`,
      title: `Roll back generated lessons to authored_only in ${environmentLabel}?`,
      body:
        "This engages the AIVO_FEATURE_GENERATED_LESSONS kill switch through admin-svc: a persisted, versioned override plus an append-only audit event recording you, the time and your reason. " +
        "It takes effect for services that resolve the flag from admin-svc; learning-svc reads the switch from its own process environment at serve time, so confirm the change in the served-source mix and roll the environment variable to make it binding. " +
        "Learners already in a session finish the script they were served.",
      confirmLabel: "Engage kill switch",
      tone: "danger",
      needReason: true,
      reasonPlaceholder: "e.g. INC-214 — safety SLO breach on cadence audio",
      onConfirm: (reason) =>
        // Registered operation "feature_flags.write" (round 10): the backend
        // gate is admin-svc's feature-flags PATCH (config:update scope) — the
        // old free-prose key was unregistered, so the step-up exchange 400'd
        // and the kill switch could never be engaged once step-up was
        // enforced. The human description lives in the actionLabel.
        run("feature_flags.write", `Roll back generated lessons to authored_only in ${environmentLabel}`, async (stepUpToken) => {
          const res = await toggleFlag("generatedLessons", false, reason ?? "", stepUpToken);
          if (res.status === "success") {
            setOutcome({
              tone: "ok",
              text: "Kill switch engaged and audited. Verify in the served-source mix that generated serves stop; roll AIVO_FEATURE_GENERATED_LESSONS=false to make it binding on learning-svc.",
            });
          } else if (res.status === "error" && res.error !== "step_up_required") {
            setOutcome({
              tone: "error",
              text: `Rollback was NOT applied: ${res.error}. Nothing changed — the serve mode is unchanged.`,
            });
          }
          return res;
        }),
    });

  return (
    <div className="mt-3">
      {killSwitchEngaged === true ? (
        <p className="mb-2 text-[12.5px] font-semibold text-slate-600">
          The kill switch is already engaged in admin-svc&apos;s inventory. Engaging it again re-records the decision
          with a fresh reason; it does not stack.
        </p>
      ) : killSwitchEngaged === null ? (
        <p className="mb-2 text-[12.5px] font-semibold text-amber-800">
          The current kill-switch state could not be read, so this control cannot tell you whether generation is
          already off. The write below is still real and audited.
        </p>
      ) : null}

      <Button variant="danger" onClick={start}>
        <RotateCcw className="me-1.5 h-3.5 w-3.5" aria-hidden />
        Roll back to authored_only…
      </Button>

      {outcome ? (
        <p
          role="status"
          className={`mt-2.5 text-[12.5px] font-semibold ${outcome.tone === "ok" ? "text-emerald-700" : "text-rose-700"}`}
        >
          {outcome.text}
        </p>
      ) : null}

      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </div>
  );
}
