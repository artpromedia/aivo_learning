"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/primitives";
import { MonoCode } from "@/components/intel/IntelChrome";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { ApprovalStateChip } from "@/components/model-ops/ModelOpsBits";
import { CampaignRunDetail } from "@/components/model-ops/CampaignRunDetail";
import { CampaignWizard } from "@/components/model-ops/CampaignWizard";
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
import {
  adaptCampaignRows,
  type ModelOpsCampaignRow,
} from "@/lib/platform-api/model-ops-shared";
import { requiresCaption, type ModelOpsRole } from "@/lib/rbac/model-ops";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Training-campaigns island (screen 05): campaign list + run-detail card,
 * the guarded pause / cancel / retry controls and the 10-step builder
 * wizard.
 *
 * Real-time contract (spec 05 event map): campaign progress travels on the
 * SSE channel `campaign.{id}.progress`; this client consumes the SAME read
 * model through a 15-second poll of the registry (matching the deployment
 * poll cadence) and the UI NEVER extrapolates between events — every figure
 * on screen is the last server-reported value, stamped with its read time.
 * A failed poll keeps the previous data visibly stale ("As of …"), never
 * silently fresh.
 */

const POLL_MS = 15_000;

type PollState = {
  rows: ModelOpsCampaignRow[] | null;
  freshness: "live" | "stale" | "unavailable";
  readAt: string;
  reasonCode?: string;
};

/** Campaign-control enablement — display-only mirror of the closed
 *  TRAINING_CAMPAIGN_TRANSITIONS map (model-program.ts); the server
 *  re-checks every transition regardless. */
const PAUSABLE = new Set(["running", "training", "checkpointed"]);
const CANCELLABLE = new Set([
  "draft",
  "approved",
  "queued",
  "running",
  "training",
  "checkpointed",
  "failed",
]);
const RETRIABLE = new Set(["failed"]);

export function CampaignsClient({
  initial,
  canManage,
  role,
  operator,
}: {
  initial: OverviewSourceResult<ModelOpsCampaignRow[]>;
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [poll, setPoll] = useState<PollState>({
    rows: initial.data,
    freshness: initial.state === "unavailable" || initial.state === "not_configured" ? "unavailable" : "live",
    readAt: initial.readAt,
    reasonCode: initial.reasonCode,
  });
  const [selectedId, setSelectedId] = useState<string | null>(initial.data?.[0]?.campaignId ?? null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const stepUp = useStepUp(operator);
  const pollRef = useRef(poll);
  pollRef.current = poll;

  // 15s poll of the same read model the RSC page read — new figures appear
  // ONLY when a read lands; a failed read keeps the last data marked stale.
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch("/api/bff/model-serving/model-program/campaigns", {
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`http_${res.status}`);
        const rows = adaptCampaignRows(await res.json());
        if (!cancelled) {
          setPoll({ rows, freshness: "live", readAt: new Date().toISOString() });
        }
      } catch {
        if (!cancelled) {
          const prev = pollRef.current;
          setPoll(
            prev.rows == null
              ? { ...prev, freshness: "unavailable" }
              : { ...prev, freshness: "stale" },
          );
        }
      }
    };
    const id = setInterval(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const rows = poll.rows ?? [];
  const selected = rows.find((c) => c.campaignId === selectedId) ?? rows[0] ?? null;
  const readTime = useMemo(() => poll.readAt.slice(11, 16), [poll.readAt]);

  function control(action: "pause" | "cancel" | "retry", campaign: ModelOpsCampaignRow) {
    const meta = {
      pause: {
        title: `Pause ${campaign.campaignId}?`,
        tone: "neutral" as const,
        confirmLabel: "Pause campaign",
        impact: [
          "Training stops at the next checkpoint boundary; the GPU reservation is held.",
          "No serving traffic changes — campaigns never touch the ladder.",
        ],
        recovery: ["Resume from the retained checkpoint at any time — progress is never lost silently."],
      },
      cancel: {
        title: `Cancel ${campaign.campaignId}?`,
        tone: "danger" as const,
        confirmLabel: "Cancel campaign",
        impact: [
          "The run stops and the campaign moves to cancelled — a terminal state that never implies completion.",
          "The latest checkpoint is retained 30 days; spend to date is recorded as failed-job cost.",
          "The GPU reservation is released.",
        ],
        recovery: [
          "Cancellation is terminal for this campaign id — continuing the work is a NEW campaign with its own two-person approval.",
        ],
      },
      retry: {
        title: `Retry ${campaign.campaignId} from its checkpoint?`,
        tone: "neutral" as const,
        confirmLabel: "Retry from checkpoint",
        impact: [
          "The campaign re-queues from its latest retained checkpoint under the SAME pins — base digest, manifests, suite.",
          "No approvals are re-run; the original two-person approval still covers these pins.",
        ],
        recovery: ["Cancel at any time; the checkpoint chain stays intact."],
      },
    }[action];
    setConfirm({
      title: meta.title,
      body:
        campaign.purpose == null
          ? undefined
          : `${campaign.purpose} · recipe ${campaign.recipeId} · currently ${campaign.status}`,
      tone: meta.tone,
      impact: meta.impact,
      recovery: meta.recovery,
      pins: [
        { label: "campaign", value: campaign.campaignId },
        ...(campaign.baseWeightsDigest ? [{ label: "base", value: campaign.baseWeightsDigest }] : []),
        ...(campaign.correlationId ? [{ label: "corr", value: campaign.correlationId }] : []),
      ],
      typedPhrase: action === "cancel" ? `CANCEL ${campaign.campaignId}` : undefined,
      reasonStoredOn: "the campaign row",
      authorityLine: COPY.modelOps.stepUpGuardedLine,
      rolesCaption: requiresCaption("campaign.launch").replace("Requires: ", ""),
      confirmLabel: meta.confirmLabel,
      onConfirm: async (fields) => {
        await stepUp.run("model_campaign.control", async () => {
          const res = await bffMutate<{
            receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
          }>(
            "POST",
            `model-serving/model-program/campaigns/${encodeURIComponent(campaign.campaignId)}/actions`,
            { action, reason: fields.reason },
          );
          if (res.status === "success") {
            const r = res.data?.receipt;
            setOutcome({
              action: meta.confirmLabel,
              target: campaign.campaignId,
              receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
            });
          } else if (res.status !== "error" || res.error !== "step_up_required") {
            setOutcome({
              action: meta.confirmLabel,
              target: campaign.campaignId,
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
    <>
      {/* Opening the builder is BROWSING, not a mutation — spec 07 lets any
          model-ops read role walk the whole flow; Review shows the read-only
          note and Submit stays disabled (and server-refused) for them. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => setWizardOpen(true)}>
          New campaign
        </Button>
        <span className="text-[11.5px] font-semibold text-slate-400">
          10 steps: purpose · base · recipe · datasets · eval suite · GPU profile · checkpoints ·
          artifact policy · cost guardrails · review
        </span>
      </div>

      <MutationReceiptStrip outcome={outcome} />

      {poll.rows == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {poll.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{poll.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No training campaigns. Nothing runs until two approvers sign; the requester cannot
          self-approve.
        </div>
      ) : (
        <div className="grid items-start gap-3.5 xl:grid-cols-[1.15fr_1fr]">
          {/* Campaign list */}
          <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
            <div className="flex items-baseline gap-2.5 px-5 pb-2 pt-3">
              <h2 className="font-heading text-base font-semibold text-ink">Campaigns</h2>
              <span className="ml-auto flex items-center gap-2">
                <FreshnessBadge
                  freshness={poll.freshness}
                  asOf={poll.freshness === "stale" ? readTime : undefined}
                />
              </span>
            </div>
            <div role="list">
              {rows.map((c) => {
                const active = selected?.campaignId === c.campaignId;
                return (
                  <button
                    key={c.campaignId}
                    type="button"
                    role="listitem"
                    aria-pressed={active}
                    onClick={() => setSelectedId(c.campaignId)}
                    className={cn(
                      "flex w-full items-center gap-3 border-t border-plane-50 px-5 py-2.5 text-left hover:bg-aivo-primary/[0.04]",
                      active && "bg-aivo-primary/[0.06]",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <MonoCode className="text-[11px] font-extrabold text-aivo-primary-dark">
                          {c.campaignId}
                        </MonoCode>
                        <span className="truncate text-[12.5px] font-extrabold text-ink">
                          {c.purpose ?? "—"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-slate-400">
                        recipe <MonoCode>{c.recipeId}</MonoCode> · base{" "}
                        {c.baseCandidateId ?? "—"} · {c.gpuProfileId ?? "gpu —"}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <ApprovalStateChip state={c.status} />
                      <span className="mt-0.5 block text-[10.5px] font-semibold text-slate-400">
                        {c.costUsd == null ? (
                          <span title={COPY.modelOps.campaignMetricNotReported}>cost —</span>
                        ) : (
                          `$${c.costUsd.toLocaleString()}`
                        )}
                        {c.costCapUsd == null ? "" : ` / cap $${c.costCapUsd.toLocaleString()}`}
                        {c.startedAt ? ` · ${c.startedAt}` : ""}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-plane-100 px-5 py-2.5 text-[11px] font-semibold text-slate-400">
              {COPY.modelOps.campaignRecipesFooter}
            </div>
          </section>

          {/* Run detail */}
          <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
            {selected == null ? (
              <div className="px-5 py-10 text-center text-[13px] font-semibold text-slate-400">
                {COPY.modelOps.campaignSelectRow}
              </div>
            ) : (
              <>
                <CampaignRunDetail campaign={selected} />
                {canManage ? (
                  <div className="flex flex-wrap gap-2 border-t border-plane-100 px-5 py-3.5">
                    <ModelOpsGatedButton
                      role={role}
                      capability="campaign.launch"
                      variant="ghost"
                      disabled={!PAUSABLE.has(selected.status)}
                      onClick={() => control("pause", selected)}
                    >
                      Pause
                    </ModelOpsGatedButton>
                    <ModelOpsGatedButton
                      role={role}
                      capability="campaign.launch"
                      variant="danger"
                      disabled={!CANCELLABLE.has(selected.status)}
                      onClick={() => control("cancel", selected)}
                    >
                      Cancel…
                    </ModelOpsGatedButton>
                    <ModelOpsGatedButton
                      role={role}
                      capability="campaign.launch"
                      variant="secondary"
                      disabled={!RETRIABLE.has(selected.status)}
                      onClick={() => control("retry", selected)}
                    >
                      Retry from checkpoint
                    </ModelOpsGatedButton>
                  </div>
                ) : null}
                <div className="border-t border-plane-50 px-5 py-2">
                  <SourceLine
                    source="model-serving-svc · training campaigns"
                    updated={`read ${readTime} UTC`}
                  />
                  <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                    {COPY.modelOps.campaignPollNote}
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <ModelOpsConfirmDialog
        config={confirm}
        operatorName={operator.name}
        operatorEmail={operator.email}
        onClose={() => setConfirm(null)}
      />
      <CampaignWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        canManage={canManage}
        role={role}
        operator={operator}
      />
      {stepUp.node}
    </>
  );
}
