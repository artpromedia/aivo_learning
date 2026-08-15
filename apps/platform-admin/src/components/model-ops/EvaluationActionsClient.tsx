"use client";

import { useState } from "react";
import {
  ModelOpsGatedButton,
  MutationReceiptStrip,
  type ModelOpsMutationOutcome,
} from "@/components/model-ops/ModelOpsActions";
import {
  ModelOpsConfirmDialog,
  type ModelOpsConfirmConfig,
} from "@/components/model-ops/ModelOpsConfirmDialog";
import type { Operator } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import { requiresCaption, type ModelOpsRole } from "@/lib/rbac/model-ops";
import { COPY } from "@/copy";

/**
 * "Request evaluation" — the NEUTRAL guarded confirm on a scorecard (spec
 * 04, the bake-off-rerun contract): the same pins — artifact digest, suite,
 * corpus, runtime — under a new evaluation run id, reason only. No typed
 * phrase, no second approver, no step-up: requests are role-gated
 * (`eval.request`) and the actor is recorded. Prior scorecards stay
 * immutable and visible; the receipt renders from the server response only.
 */
export function EvaluationActionsClient({
  scorecardId,
  artifactRef,
  pins,
  role,
  operator,
}: {
  scorecardId: string;
  artifactRef: string | null;
  pins: { label: string; value: string }[];
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const rolesCaption = requiresCaption("eval.request").replace("Requires: ", "");
  const target = artifactRef ?? scorecardId;

  return (
    <div>
      <MutationReceiptStrip outcome={outcome} />
      <ModelOpsGatedButton
        role={role}
        capability="eval.request"
        variant="secondary"
        onClick={() =>
          setConfirm({
            title: `Request an evaluation of ${target}?`,
            body: COPY.modelOps.requestEvaluationBody,
            tone: "neutral",
            impact: [
              `Queues a new evaluation run for ${target} under exactly the pins shown — a new run id, nothing else changes.`,
              "No serving traffic, no learner impact, no qualification change until reviewers act on the result.",
            ],
            recovery: [
              "Cancel the queued run before it starts — a run that never started leaves only the request on the audit chain.",
              `${scorecardId} and every prior scorecard stay immutable and visible regardless.`,
            ],
            pins,
            reasonStoredOn: "the evaluation run",
            reasonPlaceholder: "e.g. suite 4.2.0 readability slice patched — verify WARN_READABILITY_G2",
            authorityLine: COPY.modelOps.roleGatedLine(rolesCaption),
            rolesCaption,
            confirmLabel: "Request evaluation",
            onConfirm: async (fields) => {
              const res = await bffMutate<{
                run?: { runId?: string };
                receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
              }>(
                "POST",
                `model-serving/model-program/scorecards/${encodeURIComponent(scorecardId)}/evaluation-requests`,
                { reason: fields.reason },
              );
              if (res.status === "success") {
                const r = res.data?.receipt;
                setOutcome({
                  action: "Request evaluation",
                  target: res.data?.run?.runId ?? target,
                  receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
                });
              } else {
                setOutcome({
                  action: "Request evaluation",
                  target,
                  receipt: null,
                  error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
                });
              }
            },
          })
        }
      >
        Request evaluation
      </ModelOpsGatedButton>
      <ModelOpsConfirmDialog
        config={confirm}
        operatorName={operator.name}
        operatorEmail={operator.email}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
