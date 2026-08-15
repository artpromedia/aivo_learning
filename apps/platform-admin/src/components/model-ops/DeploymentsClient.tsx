"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { MonoCode } from "@/components/intel/IntelChrome";
import {
  DeploymentCard,
  EmptyStageCard,
  PromotionGatesBlock,
  RolloutSemanticsNote,
} from "@/components/model-ops/DeploymentBits";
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
  DEPLOYMENT_ACTION_AUDIT_EVENT,
  DEPLOYMENT_LADDER_COLUMNS,
  adaptDeploymentLadder,
  adaptPromotionGates,
  deploymentStepUpKey,
  deploymentTypedPhrase,
  ladderColumns,
  stageReportFor,
  truncateDigest,
  unmetPromotionGates,
  type DeploymentGuardedAction,
  type ModelOpsDeploymentLadder,
  type ModelOpsDeploymentRow,
  type ModelOpsPromotionGates,
} from "@/lib/platform-api/model-ops-shared";
import { requiresCaption, type ModelOpsRole } from "@/lib/rbac/model-ops";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";

/**
 * Deployment Ladder island (spec 08, screens 10/11).
 *
 * · Five fixed columns Registered → Shadow → Staging → Canary → Production;
 *   an empty stage renders an EXPLICIT empty card with the last report ref —
 *   never a hidden column. Stages outside the vocabulary render as
 *   themselves below the ladder, never coerced.
 * · Metrics follow the 15-second poll contract (spec 05 event map): every
 *   figure is the last server-reported value with its read time; a failed
 *   poll keeps the previous data visibly stale, never silently fresh.
 * · Kill and roll back are reachable from EVERY deployment card — one click
 *   to the confirm, one to execute — and never behind a promotion gate: no
 *   gates read happens on those paths at all (acceptance item 7).
 * · Promotion actions open the 12-field modal: gates are fetched LIVE when
 *   the confirm opens and unmet gates render FIRST with measured values; a
 *   failed gates read renders "unknown gates", never an all-clear. While
 *   gates are unmet the client requires a recorded Release-Approver
 *   exception (EX- ref); the server re-evaluates and refuses independently.
 */

const POLL_MS = 15_000;
const DEPLOYMENTS_BFF_PATH = "model-serving/api/model-serving/deployments";

type PollState = {
  ladder: ModelOpsDeploymentLadder | null;
  freshness: "live" | "stale" | "unavailable";
  readAt: string;
  reasonCode?: string;
};

interface ActionCopy {
  label: string;
  confirmLabel: string | ((fields: { percent?: number }) => string);
  tone: "danger" | "neutral";
  title: (name: string) => string;
  proposed: (d: ModelOpsDeploymentRow) => string;
  impact: (d: ModelOpsDeploymentRow) => string[];
  recovery: (d: ModelOpsDeploymentRow) => string[];
  /** Promotion-modal actions carry gates + second approver + audit event. */
  promotion: boolean;
  percent?: (d: ModelOpsDeploymentRow) => { label: string; initial: string; fixed?: boolean };
  capability: "release.approve" | "killswitch.throw";
}

const rollbackName = (d: ModelOpsDeploymentRow) => d.rollbackTarget ?? "— (no rollback target named)";

const ACTION_COPY: Record<DeploymentGuardedAction, ActionCopy> = {
  begin_shadow: {
    label: "Begin shadow",
    confirmLabel: "Begin shadow",
    tone: "neutral",
    title: (name) => `Begin shadow for ${name}?`,
    proposed: () => "shadow @ 0% learner traffic",
    impact: () => [
      "Shadow serves NO learner traffic — responses are generated alongside the current model and discarded after comparison.",
      "Learners keep the current production model for every session.",
    ],
    recovery: (d) => [
      "End the shadow at any time — nothing learner-facing changes.",
      `Kill switch withdraws the binding immediately; rollback target ${rollbackName(d)}.`,
    ],
    promotion: true,
    capability: "release.approve",
  },
  promote_staging: {
    label: "Promote to staging",
    confirmLabel: "Promote to staging",
    tone: "neutral",
    title: (name) => `Promote ${name} to staging?`,
    proposed: () => "staging · internal only",
    impact: () => [
      "Staging is internal-only — 0 learner-facing sessions.",
      "Internal tenants exercise the deployment against real workloads.",
    ],
    recovery: (d) => [
      "Demote or kill at any time — no learner traffic exists at this stage.",
      `Rollback target ${rollbackName(d)}.`,
    ],
    promotion: true,
    capability: "release.approve",
  },
  begin_canary: {
    label: "Begin canary",
    confirmLabel: ({ percent }) => `Begin canary at ${percent ?? "…"}%`,
    tone: "danger",
    title: (name) => `Begin canary for ${name}?`,
    proposed: () => "canary @ target percent",
    impact: () => [
      "Learners inside the rollout hash receive this deployment at their next session open — admission only ever adds; nobody flaps out.",
      "Learners outside the percent keep the current production model.",
      `${COPY.modelOps.ladderIepIgnoresCanary}`,
      "On any failure the lesson continues via hosted then deterministic fallback — no error screen, no fabricated response.",
    ],
    recovery: (d) => [
      "Lower traffic or halt at any time — learners above the new percent return at next session open.",
      `Roll back to ${rollbackName(d)} — withdraws the canary entirely; running sessions finish their lesson.`,
      "Kill switch withdraws it immediately; the fallback chain serves.",
    ],
    promotion: true,
    percent: () => ({ label: COPY.modelOps.percentLabel, initial: "" }),
    capability: "release.approve",
  },
  raise_traffic: {
    label: "Increase traffic…",
    confirmLabel: ({ percent }) => `Raise traffic to ${percent ?? "…"}%`,
    tone: "danger",
    title: (name) => `Raise canary traffic for ${name}?`,
    proposed: (d) => `${d.stage} @ target percent`,
    impact: (d) => [
      `More learners inside the rollout hash receive ${d.modelVersion ?? d.deploymentId} at their next session open — admission only ever adds; nobody flaps out.`,
      "Learners outside the percent keep the current production model.",
      `${COPY.modelOps.ladderIepIgnoresCanary}`,
      "On any failure the lesson continues via hosted then deterministic fallback — no error screen, no fabricated response.",
    ],
    recovery: (d) => [
      "Lower traffic at any time — learners above the new percent return at next session open.",
      `Roll back to ${rollbackName(d)} — withdraws the canary entirely; running sessions finish their lesson.`,
      "Kill switch withdraws it immediately; the fallback chain serves. Restore is a separate typed action.",
    ],
    promotion: true,
    percent: () => ({ label: COPY.modelOps.percentLabel, initial: "" }),
    capability: "release.approve",
  },
  promote_production: {
    label: "Promote to production",
    confirmLabel: "Raise traffic to 100% (production)",
    tone: "danger",
    title: (name) => `Promote ${name} to production — raise canary to 100%?`,
    proposed: () => "production @ 100%",
    impact: () => [
      `${COPY.modelOps.ladderCanaryIsProduction}`,
      "Every learner in the rollout hash receives this deployment at next session open.",
      `${COPY.modelOps.ladderIepIgnoresCanary}`,
    ],
    recovery: (d) => [
      `Roll back to ${rollbackName(d)} — running sessions finish their lesson.`,
      "Kill switch withdraws it immediately; the fallback chain serves.",
    ],
    promotion: true,
    percent: () => ({ label: COPY.modelOps.percentLabel, initial: "100", fixed: true }),
    capability: "release.approve",
  },
  halt_canary: {
    label: "Halt",
    confirmLabel: "Halt canary",
    tone: "danger",
    title: (name) => `Halt the canary for ${name}?`,
    proposed: (d) => `${d.stage} — admission held`,
    impact: () => [
      "Canary admission stops — no new learners are admitted to this deployment.",
      "Learners already admitted keep it until a lower/rollback acts; running sessions always finish.",
    ],
    recovery: () => ["Resume by raising traffic again — a separate guarded action with its own gates."],
    promotion: false,
    capability: "release.approve",
  },
  pause: {
    label: "Pause",
    confirmLabel: "Pause deployment",
    tone: "neutral",
    title: (name) => `Pause ${name}?`,
    proposed: (d) => `${d.stage} — paused`,
    impact: () => [
      "Rollout admission is held at the current set — no new learners are admitted.",
      "Learners already admitted are unaffected; running sessions always finish.",
    ],
    recovery: () => ["Resume at any time — a guarded action recorded like this one."],
    promotion: false,
    capability: "release.approve",
  },
  kill: {
    label: "Kill",
    confirmLabel: "Engage kill switch",
    tone: "danger",
    title: (name) => `Kill ${name}?`,
    proposed: (d) => `${d.stage} — killed`,
    impact: (d) => [
      `The kill switch withdraws ${d.modelVersion ?? d.deploymentId} immediately for every learner.`,
      "Lessons continue via hosted then deterministic fallback — no error screens, no fabricated responses.",
      "Restore is a separate typed action with its own record.",
    ],
    recovery: (d) => [
      "Restore is a separate typed, step-up-guarded action — the kill never silently un-throws.",
      `Rollback target ${rollbackName(d)} stays named on the row.`,
    ],
    promotion: false,
    capability: "killswitch.throw",
  },
  rollback: {
    label: "Roll back",
    confirmLabel: "Roll back",
    tone: "danger",
    title: (name) => `Roll back ${name}?`,
    proposed: (d) => `rolled back to ${rollbackName(d)}`,
    impact: (d) => [
      `This deployment is withdrawn entirely; ${rollbackName(d)} re-activates.`,
      "Learners return to the rollback target at next session open; running sessions finish their lesson.",
      "No error screens, no fabricated responses — the fallback chain covers any gap.",
    ],
    recovery: () => [
      "Rolling forward again is a NEW promotion with its own gates, approvers and receipt.",
    ],
    promotion: false,
    capability: "release.approve",
  },
};

/** Ladder actions offered per column (kill + rollback ride EVERY card). */
function stageActions(d: ModelOpsDeploymentRow): DeploymentGuardedAction[] {
  const byStage: Record<string, DeploymentGuardedAction[]> = {
    offline: ["begin_shadow"],
    registered: ["begin_shadow"],
    shadow: ["promote_staging"],
    staging: ["begin_canary"],
    canary: ["raise_traffic", "halt_canary", "promote_production", "pause"],
    production: ["pause"],
  };
  return [...(byStage[d.stage] ?? []), "kill", "rollback"];
}

interface MutationWireResponse {
  receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
}

/**
 * Actions + confirm + receipt for ONE deployment. Kill/rollback open their
 * confirm DIRECTLY (no gates fetch — never behind promotion gates);
 * promotion actions fetch gates live first and render them FIRST in the
 * modal.
 */
export function DeploymentActions({
  d,
  role,
  operator,
}: {
  d: ModelOpsDeploymentRow;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ModelOpsConfirmConfig | null>(null);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const [gatesBusy, setGatesBusy] = useState(false);
  const stepUp = useStepUp(operator);
  const name = `${d.modelId}${d.modelVersion ? ` ${d.modelVersion}` : ""}`;

  function mutate(action: DeploymentGuardedAction, meta: ActionCopy) {
    return (fields: { reason: string; secondApprover?: string; percent?: number; exceptionRef?: string }) =>
      stepUp.run(deploymentStepUpKey(action), async () => {
        const res = await bffMutate<MutationWireResponse>(
          "POST",
          `${DEPLOYMENTS_BFF_PATH}/${encodeURIComponent(d.deploymentId)}/actions`,
          {
            action,
            reason: fields.reason,
            ...(fields.percent != null ? { percent: fields.percent } : {}),
            ...(fields.secondApprover ? { secondApprover: fields.secondApprover } : {}),
            ...(fields.exceptionRef ? { exceptionRef: fields.exceptionRef } : {}),
          },
        );
        const label = meta.label.replace(/…$/, "");
        if (res.status === "success") {
          const r = res.data?.receipt;
          setOutcome({
            action: label,
            target: d.deploymentId,
            receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
          });
        } else if (res.status !== "error" || res.error !== "step_up_required") {
          setOutcome({
            action: label,
            target: d.deploymentId,
            receipt: null,
            error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
          });
        }
        return res;
      });
  }

  function baseConfig(action: DeploymentGuardedAction, meta: ActionCopy): ModelOpsConfirmConfig {
    return {
      title: meta.title(name),
      body: `${d.deploymentId} · current ${d.stage} @ ${
        d.rolloutPercent == null ? "— (unread)" : `${d.rolloutPercent}%`
      } → proposed ${meta.proposed(d)}`,
      tone: meta.tone,
      impact: meta.impact(d),
      recovery: meta.recovery(d),
      pins: [
        ...(d.artifactDigest ? [{ label: "artifact", value: truncateDigest(d.artifactDigest) }] : []),
        ...(d.scorecardRef ? [{ label: "scorecard", value: d.scorecardRef }] : []),
        { label: "rollback target", value: d.rollbackTarget ?? "— none named" },
        { label: "audit event", value: DEPLOYMENT_ACTION_AUDIT_EVENT[action] },
      ],
      affected: [
        {
          label: "Tutors affected",
          value: d.eligibleTutors == null ? "—" : `${d.eligibleTutors.eligible.length} of 14`,
        },
        {
          label: "Tenants affected",
          value: d.eligibleTenants == null ? "—" : String(d.eligibleTenants.length),
        },
        {
          label: "Active sessions",
          value: d.metrics.activeSessions == null ? "—" : String(d.metrics.activeSessions),
        },
        { label: "Learners affected", value: "—" },
      ],
      typedPhrase: deploymentTypedPhrase(action, d) ?? undefined,
      requireSecondApprover: meta.promotion,
      percentField: meta.percent?.(d),
      reasonStoredOn: "the deployment row",
      authorityLine: COPY.modelOps.stepUpGuardedLine,
      rolesCaption: requiresCaption(meta.capability).replace("Requires: ", ""),
      confirmLabel: meta.confirmLabel,
      onConfirm: mutate(action, meta),
    };
  }

  /** Kill / rollback / halt / pause: straight to the confirm — NO gates read. */
  function openGuarded(action: DeploymentGuardedAction) {
    setConfirm(baseConfig(action, ACTION_COPY[action]));
  }

  /** Promotion actions: gates evaluated LIVE before the confirm opens. */
  async function openPromotion(action: DeploymentGuardedAction) {
    if (gatesBusy) return;
    setGatesBusy(true);
    let gates: ModelOpsPromotionGates | null = null;
    let reasonCode: string | undefined;
    try {
      const res = await fetch(
        `/api/bff/${DEPLOYMENTS_BFF_PATH}/${encodeURIComponent(d.deploymentId)}/promotion-gates`,
        { headers: { accept: "application/json" }, cache: "no-store" },
      );
      if (!res.ok) {
        reasonCode = `http_${res.status}`;
      } else {
        gates = adaptPromotionGates(await res.json());
      }
    } catch {
      reasonCode = "network";
    } finally {
      setGatesBusy(false);
    }
    if (gates == null && reasonCode == null) reasonCode = "adapter_error";
    const unmet = gates == null ? [] : unmetPromotionGates(gates);
    const meta = ACTION_COPY[action];
    setConfirm({
      ...baseConfig(action, meta),
      gatesBlock: <PromotionGatesBlock gates={gates} reasonCode={reasonCode} />,
      // Unmet gates block the client too: a recorded Release-Approver
      // exception (EX- ref) is required to arm. Unknown gates stay honest —
      // the server evaluates and refuses independently.
      gateExceptionRequired: unmet.length > 0,
    });
  }

  return (
    <>
      {stageActions(d).map((action) => {
        const meta = ACTION_COPY[action];
        const isKillOrRollback = action === "kill" || action === "rollback";
        const disabled = action === "rollback" && d.rollbackTarget == null;
        return (
          <span
            key={action}
            title={disabled ? "no rollback target named — a visible gap, not a hidden button" : undefined}
          >
            <ModelOpsGatedButton
              role={role}
              capability={meta.capability}
              variant={meta.tone === "danger" ? (isKillOrRollback ? "danger" : "secondary") : "ghost"}
              disabled={disabled || (meta.promotion && gatesBusy)}
              onClick={() => (meta.promotion ? void openPromotion(action) : openGuarded(action))}
            >
              {meta.label}
            </ModelOpsGatedButton>
          </span>
        );
      })}
      <div className="w-full">
        <MutationReceiptStrip outcome={outcome} />
      </div>
      <ModelOpsConfirmDialog
        config={confirm}
        operatorName={operator.name}
        operatorEmail={operator.email}
        onClose={() => setConfirm(null)}
      />
      {stepUp.node}
    </>
  );
}

export function DeploymentsClient({
  initial,
  canManage,
  role,
  operator,
}: {
  initial: OverviewSourceResult<ModelOpsDeploymentLadder>;
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [poll, setPoll] = useState<PollState>({
    ladder: initial.data,
    freshness:
      initial.state === "unavailable" || initial.state === "not_configured" ? "unavailable" : "live",
    readAt: initial.readAt,
    reasonCode: initial.reasonCode,
  });
  const pollRef = useRef(poll);
  pollRef.current = poll;

  // 15s metric poll (spec 05 event map): new figures appear ONLY when a read
  // lands; a failed read keeps the previous data visibly stale.
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/bff/${DEPLOYMENTS_BFF_PATH}`, {
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`http_${res.status}`);
        const ladder = adaptDeploymentLadder(await res.json());
        if (!cancelled) setPoll({ ladder, freshness: "live", readAt: new Date().toISOString() });
      } catch {
        if (!cancelled) {
          const prev = pollRef.current;
          setPoll(
            prev.ladder == null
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

  const readTime = useMemo(() => poll.readAt.slice(11, 16), [poll.readAt]);

  if (poll.ladder == null) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
        {COPY.modelOps.unavailableTitle}
        {poll.reasonCode ? (
          <MonoCode className="ml-1.5 text-red-600">{poll.reasonCode.toUpperCase()}</MonoCode>
        ) : null}
        . {COPY.modelOps.unavailableBody}
      </div>
    );
  }

  const { columns, unlisted } = ladderColumns(poll.ladder.deployments);
  const reports = poll.ladder.stageReports;

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-slate-400">
          {COPY.modelOps.ladderKillRollbackRule}
        </span>
        <FreshnessBadge
          freshness={poll.freshness}
          asOf={poll.freshness === "stale" ? readTime : undefined}
        />
      </div>

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-5">
        {columns.map((col) => {
          const columnDef = DEPLOYMENT_LADDER_COLUMNS.find((c) => c.key === col.key)!;
          return (
            <section key={col.key} aria-label={`${col.label} stage`} className="min-w-0">
              <h2 className="mb-2 flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
                <span
                  aria-hidden
                  className={
                    col.key === "production"
                      ? "h-2 w-2 rounded-full bg-emerald-500"
                      : col.key === "canary"
                        ? "h-2 w-2 rounded-full bg-aivo-primary"
                        : "h-2 w-2 rounded-full bg-slate-300"
                  }
                />
                {col.label}
              </h2>
              {col.rows.length === 0 ? (
                <EmptyStageCard
                  stageLabel={col.label}
                  report={stageReportFor(reports, columnDef)}
                />
              ) : (
                <div className="space-y-3">
                  {col.rows.map((d) => (
                    <DeploymentCard
                      key={d.deploymentId}
                      d={d}
                      actions={
                        canManage ? (
                          <DeploymentActions d={d} role={role} operator={operator} />
                        ) : undefined
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {unlisted.length > 0 ? (
        <section className="mt-4">
          <h2 className="mb-2 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-amber-600">
            Outside the ladder vocabulary
          </h2>
          <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {unlisted.map((d) => (
              <div key={d.deploymentId} title={COPY.modelOps.ladderUnlistedStage(d.stage)}>
                <DeploymentCard
                  d={d}
                  actions={
                    canManage ? <DeploymentActions d={d} role={role} operator={operator} /> : undefined
                  }
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <RolloutSemanticsNote />
      <div className="mt-2">
        <SourceLine
          source="model-serving-svc · deployment bindings"
          updated={`read ${readTime} UTC`}
        />
        <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
          {COPY.modelOps.ladderPollNote}
        </p>
      </div>
    </>
  );
}

/**
 * Single-deployment detail island (/platform/model-ops/deployments/[id]):
 * the same card + actions, plus the SERVER-read promotion-gates panel with
 * its own provenance ("evaluated live before the confirm opens" — the
 * confirm re-fetches regardless of what this panel showed).
 */
export function DeploymentDetailClient({
  row,
  gates,
  canManage,
  role,
  operator,
}: {
  row: ModelOpsDeploymentRow;
  gates: OverviewSourceResult<ModelOpsPromotionGates>;
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
}) {
  return (
    <div className="grid items-start gap-3.5 xl:grid-cols-[1fr_1fr]">
      <DeploymentCard
        d={row}
        actions={canManage ? <DeploymentActions d={row} role={role} operator={operator} /> : undefined}
      />
      <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-semibold text-ink">Promotion gates</h2>
        <p className="mt-0.5 text-[11.5px] font-semibold text-slate-400">
          {COPY.modelOps.gatesEvaluatedLive}
        </p>
        <PromotionGatesBlock gates={gates.data} reasonCode={gates.reasonCode} />
        <div className="mt-3 border-t border-plane-50 pt-2">
          <SourceLine source={gates.source} updated={`read ${gates.readAt.slice(11, 16)} UTC`} />
        </div>
      </section>
    </div>
  );
}
