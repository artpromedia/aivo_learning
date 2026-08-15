"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ModelOpsGatedButton,
  MutationReceiptStrip,
  type ModelOpsMutationOutcome,
} from "@/components/model-ops/ModelOpsActions";
import {
  ModelOpsConfirmDialog,
  type ModelOpsConfirmConfig,
} from "@/components/model-ops/ModelOpsConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import { requiresCaption, type ModelOpsRole } from "@/lib/rbac/model-ops";
import { revokeTypedPhrase } from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

/**
 * Retire / revoke — the guarded artifact confirms (spec 04 + screen 09
 * footer): both are `release.approve`-gated (dim, never hidden) and step-up
 * guarded server-side; both show the campaign/deployment impact as pins
 * before the form. Revoke is the worst action and arms with the typed phrase
 * `REVOKE <ID>`; the receipt renders from the server response only.
 */
export function ArtifactActionsClient({
  artifactId,
  displayName,
  artifactDigest,
  campaignId,
  servingLine,
  role,
  operator,
}: {
  artifactId: string;
  displayName: string;
  artifactDigest: string;
  campaignId: string | null;
  /** Deployment impact as the serving plane reported it (tri-state word). */
  servingLine: string;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const stepUp = useStepUp(operator);
  const router = useRouter();
  const rolesCaption = requiresCaption("release.approve").replace("Requires: ", "");

  const pins = [
    { label: "artifact", value: artifactId },
    { label: "digest", value: artifactDigest },
    { label: "campaign", value: campaignId ?? "—" },
    { label: "deployment", value: servingLine },
  ];

  function submit(state: "retired" | "revoked", label: string) {
    return async (fields: { reason: string }) => {
      await stepUp.run("model_artifact.retirement", async () => {
        const res = await bffMutate<{
          receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
        }>(
          "POST",
          `model-serving/model-program/artifacts/${encodeURIComponent(artifactId)}/retirement`,
          { state, reason: fields.reason },
        );
        if (res.status === "success") {
          const r = res.data?.receipt;
          setOutcome({
            action: label,
            target: displayName,
            receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
          });
          router.refresh();
        } else if (res.status !== "error" || res.error !== "step_up_required") {
          setOutcome({
            action: label,
            target: displayName,
            receipt: null,
            error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
          });
        }
        return res;
      });
    };
  }

  return (
    <div>
      <MutationReceiptStrip outcome={outcome} />
      <div className="flex flex-wrap gap-2">
        <ModelOpsGatedButton
          role={role}
          capability="release.approve"
          variant="ghost"
          onClick={() =>
            setConfirm({
              title: `Retire ${displayName}?`,
              body: "Retirement withdraws the artifact from new deployments — the registry row, digests and lineage stay visible forever.",
              tone: "danger",
              impact: [
                `${displayName} stops being offered for new deployment registrations.`,
                "Existing deployments are NOT touched by retirement — withdrawing live traffic is a deployment action with its own guard.",
                "The row stays visible, dimmed, with this reason.",
              ],
              recovery: [
                "Retirement is reversible by a fresh registration decision over the same digests — nothing is deleted.",
              ],
              pins,
              reasonStoredOn: "the artifact row",
              authorityLine: COPY.modelOps.stepUpGuardedLine,
              rolesCaption,
              confirmLabel: "Retire artifact",
              onConfirm: submit("retired", "Retire artifact"),
            })
          }
        >
          Retire
        </ModelOpsGatedButton>
        <ModelOpsGatedButton
          role={role}
          capability="release.approve"
          variant="danger"
          onClick={() =>
            setConfirm({
              title: `Revoke ${displayName}?`,
              body: "Revocation is the integrity action: serving refuses this digest, effective immediately.",
              tone: "danger",
              impact: [
                `Serving refuses digest ${artifactDigest.slice(0, 16)}… immediately — deployments bound to it must roll back to their named target.`,
                "Learner sessions continue on the fallback chain — no error screens, no fabricated responses.",
                "Campaigns and deployments can no longer reference this artifact; the row stays visible with this reason.",
              ],
              recovery: [
                "Revocation is reversible only by a fresh two-person registration decision over re-verified evidence.",
                "Rolling deployments back to their named rollback target is a separate guarded deployment action.",
              ],
              pins,
              typedPhrase: revokeTypedPhrase(artifactId),
              reasonStoredOn: "the artifact row",
              authorityLine: COPY.modelOps.stepUpGuardedLine,
              rolesCaption,
              confirmLabel: "Revoke artifact",
              onConfirm: submit("revoked", "Revoke artifact"),
            })
          }
        >
          Revoke
        </ModelOpsGatedButton>
      </div>
      <p className="mt-2 text-[11px] font-semibold text-slate-400">
        Revoke and retire are guarded actions — reason + step-up + audit receipt, with the
        campaign/deployment impact pinned above the form.
      </p>
      <ModelOpsConfirmDialog
        config={confirm}
        operatorName={operator.name}
        operatorEmail={operator.email}
        onClose={() => setConfirm(null)}
      />
      {stepUp.node}
    </div>
  );
}
