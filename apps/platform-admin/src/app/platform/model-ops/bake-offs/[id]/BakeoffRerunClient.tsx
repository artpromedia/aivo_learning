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
 * "Request rerun" — the NEUTRAL guarded confirm (spec 04): the same pins, a
 * new run id, reason only. No typed phrase, no second approver, and no
 * step-up — reruns are role-gated (ML Platform, Responsible AI) and the
 * actor is recorded. The receipt renders from the server response.
 */
export function BakeoffRerunClient({
  bakeoffId,
  pins,
  role,
  operator,
}: {
  bakeoffId: string;
  pins: { label: string; value: string }[];
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const rolesCaption = requiresCaption("bakeoff.rerun").replace("Requires: ", "");

  return (
    <div>
      <MutationReceiptStrip outcome={outcome} />
      <ModelOpsGatedButton
        role={role}
        capability="bakeoff.rerun"
        variant="secondary"
        onClick={() =>
          setConfirm({
            title: `Request a rerun of ${bakeoffId}?`,
            body: COPY.modelOps.bakeoffRerunPins,
            tone: "neutral",
            impact: [
              `Queues a new evaluation run of ${bakeoffId} under exactly the pins shown — a new run id, nothing else changes.`,
              "No serving traffic, no learner impact, no candidate state changes until reviewers act on the new run.",
            ],
            recovery: [
              "Cancel the queued run before it starts — a run that never started leaves only the request on the audit chain.",
              "Prior scorecards stay immutable and visible regardless.",
            ],
            pins,
            reasonStoredOn: "the run",
            reasonPlaceholder: "e.g. suite 4.2.0 readability slice patched — verify WARN_READABILITY_G2",
            authorityLine: COPY.modelOps.roleGatedLine(rolesCaption),
            rolesCaption,
            confirmLabel: "Queue rerun",
            onConfirm: async (fields) => {
              const res = await bffMutate<{
                run?: { runId?: string };
                receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
              }>(
                "POST",
                `model-serving/model-program/bake-offs/${encodeURIComponent(bakeoffId)}/rerun`,
                { reason: fields.reason },
              );
              if (res.status === "success") {
                const r = res.data?.receipt;
                setOutcome({
                  action: "Queue rerun",
                  target: res.data?.run?.runId ?? bakeoffId,
                  receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
                });
              } else {
                setOutcome({
                  action: "Queue rerun",
                  target: bakeoffId,
                  receipt: null,
                  error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
                });
              }
            },
          })
        }
      >
        Request rerun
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
