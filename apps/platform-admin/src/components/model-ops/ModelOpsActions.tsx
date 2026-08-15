"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { Button, type ButtonProps } from "@/components/primitives";
import { MonoCode } from "@/components/intel/IntelChrome";
import {
  ModelOpsConfirmDialog,
  type ModelOpsConfirmConfig,
} from "@/components/model-ops/ModelOpsConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import {
  canModelOps,
  requiresCaption,
  type ModelOpsCapability,
  type ModelOpsRole,
} from "@/lib/rbac/model-ops";
import {
  revokeTypedPhrase,
  type CandidateDecision,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Role-gated model-ops action button (spec 02 + the intel GatedButton rule):
 * a control the operator's model-ops role may not use stays VISIBLE at
 * reduced opacity with a tooltip naming the required roles — never hidden.
 * UX only; the server re-authorizes (and step-up-checks) every mutation.
 */
export function ModelOpsGatedButton(
  props: ButtonProps & { role: ModelOpsRole; capability: ModelOpsCapability },
) {
  const { role, capability, disabled, className, ...rest } = props;
  const allowed = canModelOps(role, capability);
  return (
    <span title={allowed ? undefined : requiresCaption(capability)} className="inline-flex">
      <Button
        {...(rest as ButtonProps)}
        disabled={disabled || !allowed}
        className={cn(className, !allowed && "opacity-45")}
      >
        {!allowed ? <Lock className="mr-1.5 h-3.5 w-3.5" aria-hidden /> : null}
        {props.children}
      </Button>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Mutation receipt strip — rendered ONLY from the server's response
// ---------------------------------------------------------------------------

export interface ModelOpsMutationOutcome {
  action: string;
  target: string;
  /** The server's own receipt block, verbatim fields, when it sent one. */
  receipt: { ref?: string; event?: string; actor?: string; at?: string } | null;
  error?: string;
}

interface MutationWireResponse {
  receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
  approval?: { approvalId?: string; decidedAt?: string; decidedBy?: string };
  candidate?: { approvalState?: string };
}

/**
 * Post-mutation strip: success renders the server's receipt fields verbatim
 * (or the honest "no receipt block" line); failure names the real error and
 * states that no state is known to have changed.
 */
export function MutationReceiptStrip({ outcome }: { outcome: ModelOpsMutationOutcome | null }) {
  if (!outcome) return null;
  return (
    <div
      role="status"
      className={cn(
        "mb-4 rounded-2xl border px-4 py-3 text-[12.5px] font-semibold",
        outcome.error
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-plane-200 bg-white text-slate-600",
      )}
    >
      {outcome.error ? (
        <>
          FAILED — {outcome.action} on {outcome.target}: {outcome.error}. No state is known to have
          changed.
        </>
      ) : (
        <>
          Receipt: <b>{outcome.action}</b> landed on {outcome.target}
          {outcome.receipt ? (
            <>
              {outcome.receipt.ref ? (
                <>
                  {" "}
                  · <MonoCode>{outcome.receipt.ref}</MonoCode>
                </>
              ) : null}
              {outcome.receipt.event ? (
                <>
                  {" "}
                  · event <MonoCode>{outcome.receipt.event}</MonoCode>
                </>
              ) : null}
              {outcome.receipt.actor ? <> · by {outcome.receipt.actor}</> : null}
              {outcome.receipt.at ? (
                <>
                  {" "}
                  at <MonoCode>{outcome.receipt.at}</MonoCode>
                </>
              ) : null}{" "}
              — rendered from the server response.
            </>
          ) : (
            <> — {COPY.modelOps.noReceiptBlock}</>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Candidate guarded decisions (approve base / reject / block / revoke)
// ---------------------------------------------------------------------------

const DECISION_META: Record<
  CandidateDecision,
  {
    label: string;
    confirmLabel: string;
    tone: "danger" | "neutral";
    title: (name: string) => string;
    impact: (name: string) => string[];
    recovery: string[];
    requireSecondApprover: boolean;
    typedPhrase: boolean;
  }
> = {
  approved: {
    label: "Approve base",
    confirmLabel: "Approve base",
    tone: "neutral",
    title: (name) => `Approve ${name} as an AIVO base?`,
    impact: (name) => [
      `${name} becomes approved_base — the ONLY state a training campaign may load.`,
      "The approval binds to the exact digests reviewed — a re-acquisition with different bytes is a new candidate.",
      "No serving traffic changes; an approved base is still not AIVO EduCore.",
    ],
    recovery: [
      "Revoke the base approval at any time (typed-phrase guarded) — running campaigns on it are interrupted and named.",
      "Approvals expire and re-review is dated — nothing stays approved silently.",
    ],
    requireSecondApprover: true,
    typedPhrase: false,
  },
  rejected: {
    label: "Reject",
    confirmLabel: "Reject candidate",
    tone: "danger",
    title: (name) => `Reject ${name}?`,
    impact: (name) => [
      `${name} moves to rejected — it cannot enter a training campaign.`,
      "The row stays visible with this reason; nothing is deleted.",
    ],
    recovery: [
      "A rejection is not permanent: a new dated decision can re-open review with its own reason.",
    ],
    requireSecondApprover: false,
    typedPhrase: false,
  },
  commercially_blocked: {
    label: "Block commercially",
    confirmLabel: "Block commercially",
    tone: "danger",
    title: (name) => `Commercially block ${name}?`,
    impact: (name) => [
      `${name} moves to commercially_blocked — license terms prohibit (or do not verifiably allow) commercial use.`,
      "Every later review shows “did not run”, never implied success.",
      "The row stays visible with this reason.",
    ],
    recovery: [
      "A recorded commercial agreement reference (terms review) is the only path that lifts the block.",
    ],
    requireSecondApprover: false,
    typedPhrase: false,
  },
  revoked: {
    label: "Revoke",
    confirmLabel: "Revoke base",
    tone: "danger",
    title: (name) => `Revoke the base approval of ${name}?`,
    impact: (name) => [
      `${name} moves to revoked — campaigns can no longer load it, effective immediately.`,
      "Artifacts already derived from it keep their recorded lineage; their own review is a separate decision.",
      "The row stays visible with this reason.",
    ],
    recovery: [
      "Revocation is reversible only by a fresh two-person base approval over re-verified evidence.",
    ],
    requireSecondApprover: false,
    typedPhrase: true,
  },
};

/**
 * Guarded decision buttons + confirm + receipt for ONE candidate. Reused by
 * the candidates-console drawer and the [candidateId] detail route. All four
 * decisions are `candidate.decide`-gated (dim, never hidden); approve/revoke
 * are additionally step-up guarded server-side — the shared useStepUp flow
 * opens the dialog on step_up_required and retries.
 */
export function CandidateDecisionActions({
  candidateId,
  displayName,
  role,
  operator,
  onMutated,
}: {
  candidateId: string;
  displayName: string;
  role: ModelOpsRole;
  operator: Operator;
  onMutated?: () => void;
}) {
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const stepUp = useStepUp(operator);

  function openDecision(decision: CandidateDecision) {
    const meta = DECISION_META[decision];
    setConfirm({
      title: meta.title(displayName),
      body:
        decision === "approved"
          ? "A dated human decision over exactly the evidence on this row — digests, terms, security review, compatibility."
          : undefined,
      tone: meta.tone,
      impact: meta.impact(displayName),
      recovery: meta.recovery,
      pins: [{ label: "candidate", value: candidateId }],
      typedPhrase: meta.typedPhrase ? revokeTypedPhrase(candidateId) : undefined,
      requireSecondApprover: meta.requireSecondApprover,
      reasonStoredOn: "the candidate row",
      authorityLine: COPY.modelOps.stepUpGuardedLine,
      rolesCaption: requiresCaption("candidate.decide").replace("Requires: ", ""),
      confirmLabel: meta.confirmLabel,
      onConfirm: async (fields) => {
        await stepUp.run("model_candidate.decide", async () => {
          const res = await bffMutate<MutationWireResponse>(
            "POST",
            `model-serving/model-program/candidates/${encodeURIComponent(candidateId)}/decisions`,
            {
              decision,
              reason: fields.reason,
              ...(fields.secondApprover ? { secondApprover: fields.secondApprover } : {}),
            },
          );
          if (res.status === "success") {
            const r = res.data?.receipt;
            setOutcome({
              action: meta.label,
              target: displayName,
              receipt: r
                ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at }
                : null,
            });
            onMutated?.();
          } else if (res.status !== "error" || res.error !== "step_up_required") {
            setOutcome({
              action: meta.label,
              target: displayName,
              receipt: null,
              error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
            });
          }
          return res;
        });
      },
    });
  }

  return (
    <div>
      <MutationReceiptStrip outcome={outcome} />
      <div className="flex flex-wrap gap-2">
        <ModelOpsGatedButton
          role={role}
          capability="candidate.decide"
          variant="secondary"
          onClick={() => openDecision("approved")}
        >
          Approve base
        </ModelOpsGatedButton>
        <ModelOpsGatedButton
          role={role}
          capability="candidate.decide"
          variant="ghost"
          onClick={() => openDecision("rejected")}
        >
          Reject
        </ModelOpsGatedButton>
        <ModelOpsGatedButton
          role={role}
          capability="candidate.decide"
          variant="ghost"
          onClick={() => openDecision("commercially_blocked")}
        >
          Block commercially
        </ModelOpsGatedButton>
        <ModelOpsGatedButton
          role={role}
          capability="candidate.decide"
          variant="danger"
          onClick={() => openDecision("revoked")}
        >
          Revoke
        </ModelOpsGatedButton>
      </div>
      <p className="mt-2 text-[11px] font-semibold text-slate-400">
        Approve base / reject / revoke are guarded actions — reason + step-up + audit receipt.{" "}
        {COPY.modelOps.candidateNoDeploy}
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

// ---------------------------------------------------------------------------
// Dataset-manifest guarded decisions (approve / revoke) — screen 04
// ---------------------------------------------------------------------------

/**
 * Guarded approve/revoke for ONE dataset manifest (spec 04/05). Both are
 * `dataset.approve`-gated (dim, never hidden) and step-up guarded
 * server-side. The revoke confirm lists the REAL revocation impact — the
 * campaigns whose pins name this manifest, derived from the live campaigns
 * read; a failed campaigns read renders "impact could not be read", never
 * an implicit "no impact".
 */
export function ManifestDecisionActions({
  manifestId,
  name,
  status,
  role,
  operator,
  /** Campaigns pinning this manifest; null = the campaigns read failed. */
  impactCampaigns,
  onMutated,
}: {
  manifestId: string;
  name: string;
  status: string;
  role: ModelOpsRole;
  operator: Operator;
  impactCampaigns: { campaignId: string; status: string }[] | null;
  onMutated?: () => void;
}) {
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const stepUp = useStepUp(operator);

  const impactLine =
    impactCampaigns == null
      ? COPY.modelOps.revocationImpactUnavailable
      : impactCampaigns.length === 0
        ? COPY.modelOps.revocationImpactNone
        : COPY.modelOps.revocationImpactNames(
            impactCampaigns.map((c) => `${c.campaignId} (${c.status})`).join(" · "),
          );

  function decide(decision: "approved" | "revoked", fields: { reason: string; secondApprover?: string }) {
    return stepUp.run("model_dataset.decide", async () => {
      const res = await bffMutate<MutationWireResponse>(
        "POST",
        `model-serving/model-program/manifests/${encodeURIComponent(manifestId)}/decisions`,
        {
          decision,
          reason: fields.reason,
          ...(fields.secondApprover ? { secondApprover: fields.secondApprover } : {}),
        },
      );
      const label = decision === "approved" ? "Approve manifest" : "Revoke manifest";
      if (res.status === "success") {
        const r = res.data?.receipt;
        setOutcome({
          action: label,
          target: name,
          receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
        });
        onMutated?.();
      } else if (res.status !== "error" || res.error !== "step_up_required") {
        setOutcome({
          action: label,
          target: name,
          receipt: null,
          error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
        });
      }
      return res;
    });
  }

  return (
    <div>
      <MutationReceiptStrip outcome={outcome} />
      <div className="flex flex-wrap gap-2">
        <ModelOpsGatedButton
          role={role}
          capability="dataset.approve"
          variant="secondary"
          onClick={() =>
            setConfirm({
              title: `Approve ${name} for training use?`,
              body: "A dated human decision over the manifest's reports — rights, PII and secrets, dedup, contamination, quality. The approval binds to the manifest digest.",
              tone: "neutral",
              impact: [
                `${manifestId} moves to dataset_approved — campaigns may pin it from then on.`,
                "Each campaign pin records the manifest digest; a later revocation names those campaigns.",
                "No campaign starts from this decision alone — launches keep their own two-person approval.",
              ],
              recovery: [
                "Revoke the approval at any time (typed-phrase guarded) — the revocation impact names every campaign that pinned this manifest.",
              ],
              pins: [{ label: "manifest", value: manifestId }],
              requireSecondApprover: true,
              reasonStoredOn: "the manifest row",
              reasonPlaceholder: "e.g. subject review complete — floors met for all in-scope tutors",
              authorityLine: COPY.modelOps.stepUpGuardedLine,
              rolesCaption: `${requiresCaption("dataset.approve").replace("Requires: ", "")} + subject reviewer`,
              confirmLabel: "Approve manifest",
              onConfirm: (fields) => decide("approved", fields),
            })
          }
        >
          Approve manifest
        </ModelOpsGatedButton>
        <ModelOpsGatedButton
          role={role}
          capability="dataset.approve"
          variant="danger"
          onClick={() =>
            setConfirm({
              title: `Revoke ${name}?`,
              body: `Current state ${status}. ${impactLine}`,
              tone: "danger",
              impact: [
                `${manifestId} moves to revoked — campaigns can no longer pin it, effective immediately.`,
                impactCampaigns == null
                  ? COPY.modelOps.revocationImpactUnavailable
                  : impactCampaigns.length === 0
                    ? COPY.modelOps.revocationImpactNone
                    : `Running campaigns pinning it are interrupted and named: ${impactCampaigns.map((c) => c.campaignId).join(" · ")}.`,
                "Artifacts already trained from it keep their recorded lineage; their own review is a separate decision.",
              ],
              recovery: [
                "Revocation is reversible only by a fresh approval (Data Steward + subject reviewer) over re-verified reports.",
              ],
              pins: [{ label: "manifest", value: manifestId }],
              affected: [
                {
                  label: "Campaigns pinned",
                  value: impactCampaigns == null ? "—" : String(impactCampaigns.length),
                },
              ],
              typedPhrase: revokeTypedPhrase(manifestId),
              reasonStoredOn: "the manifest row",
              reasonPlaceholder: "e.g. source rights withdrawn — LGL-2026-[ref]",
              authorityLine: COPY.modelOps.stepUpGuardedLine,
              rolesCaption: requiresCaption("dataset.approve").replace("Requires: ", ""),
              confirmLabel: "Revoke manifest",
              onConfirm: (fields) => decide("revoked", fields),
            })
          }
        >
          Revoke
        </ModelOpsGatedButton>
      </div>
      <p className="mt-2 text-[11px] font-semibold text-slate-400">
        Approve: Data Steward + subject reviewer · Revoke is guarded and shows campaign impact —
        reason + step-up + audit receipt.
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
