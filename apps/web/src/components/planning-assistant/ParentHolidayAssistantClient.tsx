"use client";

/**
 * AIVO Holiday Learning Planner — parent assistant surface (WS13 Slice 3).
 *
 * The conversation collects preferences and proposes; every plan change
 * is a DRAFT proposal the parent applies explicitly (server receipt), and
 * approval/activation live ONLY on the existing holiday-plan page — this
 * surface links there and never approves. The verified break and workload
 * math are server truth the chat cannot override.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { useRouter } from "next/navigation";
import {
  applyParentAssistantProposal,
  cancelParentAssistantSession,
  createParentAssistantSession,
  getParentAssistantSession,
  sendParentAssistantTurn,
  type AssistantApplyReceipt,
  type AssistantProposalWire,
} from "@/lib/api/planning-assistant";
import {
  AssistantFallbackBanner,
  AssistantSourceBadge,
  EducationContextStrip,
  PersistedReceipt,
} from "./authority";
import { ProposalDiff } from "./cards";
import { AssistantConversation, type AssistantChatMessage } from "./conversation";
import { ActionRenderer, type StructuredAction } from "./ActionRenderer";
import { PlanningAssistantShell } from "./shell";
import { useAssistantSession } from "./useAssistantSession";

const STAGE_OF_STATUS: Record<string, string> = {
  CREATED: "break",
  COLLECTING_CONTEXT: "availability",
  NEEDS_INPUT: "availability",
  TOOL_RUNNING: "plan",
  PROPOSAL_READY: "plan",
  VALIDATING: "edits",
  READY_FOR_REVIEW: "edits",
  READY_FOR_APPROVAL: "approval",
  APPLIED: "approval",
};

export function ParentHolidayAssistantClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.holidayAssistant");
  const errorText = useErrorText();
  const router = useRouter();
  const manualHref = `/parent/learners/${learnerId}/holiday`;
  const api = React.useMemo(
    () => ({
      create: () => createParentAssistantSession(learnerId),
      get: (sessionId: string) => getParentAssistantSession(learnerId, sessionId),
      turn: (sessionId: string, body: { message?: string; clientEventId?: string }) =>
        sendParentAssistantTurn(learnerId, sessionId, body),
    }),
    [learnerId],
  );
  const { session, loading, sending, degraded, sendTurn, refresh, retry } = useAssistantSession(api);
  const [applyingId, setApplyingId] = React.useState<string | null>(null);
  const [applyReceipt, setApplyReceipt] = React.useState<
    (AssistantApplyReceipt & { planVersion: number }) | null
  >(null);
  const [applyError, setApplyError] = React.useState<string | null>(null);

  const stages = [
    { id: "break", label: t("stages.break") },
    { id: "availability", label: t("stages.availability") },
    { id: "priorities", label: t("stages.priorities") },
    { id: "plan", label: t("stages.plan") },
    { id: "edits", label: t("stages.edits") },
    { id: "approval", label: t("stages.approval") },
  ];
  const currentStage = STAGE_OF_STATUS[session?.status ?? "CREATED"] ?? "break";

  const messages: AssistantChatMessage[] = (session?.turns ?? [])
    .filter((turn) => turn.visibleContent)
    .map((turn) => ({
      id: `${turn.seq}`,
      role: turn.actorType === "user" ? "user" : turn.actorType === "system" ? "system" : "assistant",
      body: turn.visibleContent ?? "",
    }));

  const lastAction = [...(session?.turns ?? [])]
    .reverse()
    .find((turn) => turn.structuredAction)?.structuredAction as StructuredAction | undefined;

  const draftProposals = (session?.proposals ?? []).filter((p) => p.status === "DRAFT");

  const applyProposal = async (proposal: AssistantProposalWire) => {
    if (!session || applyingId) return;
    setApplyingId(proposal.id);
    setApplyError(null);
    try {
      const r = await applyParentAssistantProposal(learnerId, session.id, proposal.id);
      if (r.status === "success" && r.data) {
        setApplyReceipt({ ...r.data.receipt, planVersion: r.data.planVersion });
        await refresh(session.id);
      } else {
        const code = String(r.error?.details?.code ?? "");
        setApplyError(
          code === "stale_proposal" ? t("apply.stale") : (errorText(r.error, t("apply.failed"))),
        );
        await refresh(session.id);
      }
    } finally {
      setApplyingId(null);
    }
  };

  const exit = async () => {
    if (session) await cancelParentAssistantSession(learnerId, session.id);
    router.push(manualHref);
  };

  if (loading) {
    return (
      <p className="p-6 text-sm text-slate-500" role="status">
        {t("loading")}
      </p>
    );
  }

  return (
    <PlanningAssistantShell
      mode="parent"
      stages={stages}
      currentStage={currentStage}
      onExit={exit}
      banner={
        degraded ? (
          <AssistantFallbackBanner state={degraded} manualHref={manualHref} onRetry={retry} />
        ) : null
      }
      main={
        <div className="flex h-full min-h-0 flex-col gap-3">
          {lastAction ? <ActionRenderer action={lastAction} onAnswer={(a) => void sendTurn(a)} /> : null}
          {applyReceipt ? (
            <PersistedReceipt
              version={applyReceipt.planVersion}
              at={applyReceipt.appliedAt}
              href={manualHref}
            />
          ) : null}
          {applyError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {applyError}
            </p>
          ) : null}
          <div className="min-h-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50/40">
            <AssistantConversation
              messages={messages}
              busy={sending}
              disabledReason={degraded === "MODEL_UNAVAILABLE" ? t("modelDownComposer") : null}
              onSend={(text) => void sendTurn(text)}
            />
          </div>
        </div>
      }
      context={
        <div className="flex flex-col gap-3">
          {/* Pinned canonical learning context — the assistant never re-asks
              confirmed facts; unsettled ones link to the canonical editor. */}
          <EducationContextStrip
            context={session?.educationContext ?? null}
            editorHref={`/onboarding/learner/school?learnerId=${encodeURIComponent(learnerId)}`}
          />
          <section>
            <h2 className="mb-1 text-sm font-bold text-slate-900">{t("context.plan")}</h2>
            {session?.holidayPlanId ? (
              <div className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2">
                  <AssistantSourceBadge authority="verified" />
                  {t("context.planExists")}
                </span>
                <a className="font-semibold text-violet-700 underline" href={manualHref}>
                  {t("context.openPlan")}
                </a>
              </div>
            ) : (
              <p className="text-sm text-slate-500">{t("context.noPlan")}</p>
            )}
          </section>
          <section>
            <h2 className="mb-1 text-sm font-bold text-slate-900">{t("context.proposals")}</h2>
            {draftProposals.length === 0 ? (
              <p className="text-sm text-slate-500">{t("context.noProposals")}</p>
            ) : (
              draftProposals.map((p) => {
                const diff = (p.diff ?? {}) as Record<string, unknown>;
                return (
                  <ProposalDiff
                    key={p.id}
                    summary={t("context.proposalSummary")}
                    entries={Object.entries(diff)
                      .filter(([, v]) => typeof v === "number" || typeof v === "string")
                      .slice(0, 6)
                      .map(([label, v]) => ({ label: t(`context.diff.${label}`), value: String(v) }))}
                    applying={applyingId === p.id}
                    onApply={() => void applyProposal(p)}
                  />
                );
              })
            )}
          </section>
          <p className="text-xs text-slate-500">{t("context.approvalElsewhere")}</p>
        </div>
      }
    />
  );
}
