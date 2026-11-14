"use client";

/**
 * AIVO Syllabus Builder — teacher assistant surface (WS13 Slices 1–2).
 *
 * Conversation + structured cards drive a REAL server session; drafts and
 * proposals live in family-svc, editing continues in the existing
 * curriculum workspace (ReviewEditor), and publication happens ONLY
 * through the existing PublishSheet route — this surface has no publish
 * control at all. MODEL_UNAVAILABLE degrades to a labeled banner with the
 * manual workspace fully usable.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { useRouter } from "next/navigation";
import {
  applyTeacherAssistantProposal,
  cancelTeacherAssistantSession,
  createTeacherAssistantSession,
  getTeacherAssistantSession,
  sendTeacherAssistantTurn,
  type AssistantProposalWire,
  type AssistantApplyReceipt,
} from "@/lib/api/planning-assistant";
import {
  AssistantFallbackBanner,
  AssistantSourceBadge,
  EducationContextStrip,
  OwnershipStrip,
  PersistedReceipt,
} from "./authority";
import { ProposalDiff } from "./cards";
import { AssistantConversation, type AssistantChatMessage } from "./conversation";
import { ActionRenderer, type StructuredAction } from "./ActionRenderer";
import { PlanningAssistantShell } from "./shell";
import { useAssistantSession } from "./useAssistantSession";
import { PacingPreviewPanel, SourceEvidencePanel, type PacingSimulation } from "./workbench";

const STAGE_OF_STATUS: Record<string, string> = {
  CREATED: "source",
  PROCESSING_SOURCE: "source",
  COLLECTING_CONTEXT: "understood",
  NEEDS_INPUT: "questions",
  TOOL_RUNNING: "proposal",
  PROPOSAL_READY: "proposal",
  VALIDATING: "standards",
  READY_FOR_REVIEW: "review",
  READY_FOR_APPROVAL: "review",
  APPLIED: "review",
};

export function TeacherAssistantClient({
  curriculumRequestId,
  curriculumVersionId,
}: {
  curriculumRequestId?: string;
  curriculumVersionId?: string;
}) {
  const t = useTranslations("teacher.assistant");
  const errorText = useErrorText();
  const router = useRouter();
  const api = React.useMemo(
    () => ({
      create: () =>
        createTeacherAssistantSession({
          ...(curriculumRequestId ? { curriculumRequestId } : {}),
          ...(curriculumVersionId ? { curriculumVersionId } : {}),
        }),
      get: getTeacherAssistantSession,
      turn: sendTeacherAssistantTurn,
    }),
    [curriculumRequestId, curriculumVersionId],
  );
  const { session, loading, sending, degraded, sendTurn, refresh, retry } = useAssistantSession(api);
  const [applyingId, setApplyingId] = React.useState<string | null>(null);
  const [applyReceipt, setApplyReceipt] = React.useState<
    (AssistantApplyReceipt & { versionId: string }) | null
  >(null);
  const [applyError, setApplyError] = React.useState<string | null>(null);

  const stages = [
    { id: "source", label: t("stages.source") },
    { id: "understood", label: t("stages.understood") },
    { id: "questions", label: t("stages.questions") },
    { id: "proposal", label: t("stages.proposal") },
    { id: "standards", label: t("stages.standards") },
    { id: "review", label: t("stages.review") },
  ];
  const currentStage = STAGE_OF_STATUS[session?.status ?? "CREATED"] ?? "source";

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
      const r = await applyTeacherAssistantProposal(session.id, proposal.id);
      if (r.status === "success" && r.data) {
        setApplyReceipt({ ...r.data.receipt, versionId: r.data.versionId });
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
    if (session) await cancelTeacherAssistantSession(session.id);
    router.push("/teacher/syllabus");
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
      mode="teacher"
      stages={stages}
      currentStage={currentStage}
      onExit={exit}
      banner={
        degraded ? (
          <AssistantFallbackBanner state={degraded} manualHref="/teacher/syllabus" onRetry={retry} />
        ) : null
      }
      main={
        <div className="flex h-full min-h-0 flex-col gap-3">
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {t("sourceIsData")}
          </p>
          {lastAction ? <ActionRenderer action={lastAction} onAnswer={(a) => void sendTurn(a)} /> : null}
          {applyReceipt ? (
            <PersistedReceipt
              version={applyReceipt.proposalHash.slice(0, 8)}
              at={applyReceipt.appliedAt}
              href={`/teacher/syllabus?versionId=${encodeURIComponent(applyReceipt.versionId)}`}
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
              disabledReason={
                degraded === "MODEL_UNAVAILABLE"
                  ? t("modelDownComposer")
                  : session && !["CREATED", "COLLECTING_CONTEXT", "PROCESSING_SOURCE", "NEEDS_INPUT", "TOOL_RUNNING", "PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL"].includes(session.status)
                    ? t("sessionClosedComposer")
                    : null
              }
              onSend={(text) => void sendTurn(text)}
            />
          </div>
        </div>
      }
      context={
        <div className="flex flex-col gap-3">
          {/* Pinned canonical learning context. No editor link here — only
              the learner's family confirms foundational context. */}
          <EducationContextStrip context={session?.educationContext ?? null} />
          {/* §E ownership strip: who owns, who proposed, who approves —
              server-known facts in the shared authority vocabulary. */}
          <OwnershipStrip
            rows={[
              { label: t("ownership.ownedBy"), value: t("ownership.you"), authority: "human" },
              {
                label: t("ownership.proposedBy"),
                value:
                  draftProposals.length > 0
                    ? t("ownership.aivoDraft", { count: draftProposals.length })
                    : t("ownership.none"),
                authority: draftProposals.length > 0 ? "ai" : undefined,
              },
              {
                label: t("ownership.approvedBy"),
                value: applyReceipt ? t("ownership.applied") : t("ownership.pendingYou"),
                authority: applyReceipt ? "human" : "inferred",
              },
              {
                label: t("ownership.appliesTo"),
                value: session?.curriculumVersionId
                  ? t("ownership.currentDraft")
                  : t("ownership.notYet"),
              },
              { label: t("ownership.effective"), value: t("ownership.onApproval") },
            ]}
          />
          {session?.curriculumDocumentId ? (
            <section>
              <h2 className="mb-1 text-sm font-bold text-slate-900">{t("workbench.source.title")}</h2>
              <SourceEvidencePanel sessionId={session.id} />
            </section>
          ) : null}
          {session?.workbench?.simulate_curriculum_pacing ? (
            <PacingPreviewPanel
              simulation={session.workbench.simulate_curriculum_pacing as unknown as PacingSimulation}
            />
          ) : null}
          <section>
            <h2 className="mb-1 text-sm font-bold text-slate-900">{t("context.draft")}</h2>
            {session?.curriculumVersionId ? (
              <div className="flex flex-col gap-1 text-sm">
                <span className="flex items-center gap-2">
                  <AssistantSourceBadge authority="verified" />
                  {t("context.draftExists")}
                </span>
                <a
                  className="font-semibold text-violet-700 underline"
                  href={`/teacher/syllabus?versionId=${encodeURIComponent(session.curriculumVersionId)}`}
                >
                  {t("context.openWorkspace")}
                </a>
              </div>
            ) : (
              <p className="text-sm text-slate-500">{t("context.noDraft")}</p>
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
                    summary={t("context.proposalSummary", { type: p.proposalType })}
                    entries={Object.entries(diff)
                      .filter(([, v]) => typeof v === "number" || typeof v === "string")
                      .slice(0, 6)
                      .map(([label, v]) => ({ label, value: String(v) }))}
                    applying={applyingId === p.id}
                    onApply={() => void applyProposal(p)}
                  />
                );
              })
            )}
          </section>
          <p className="text-xs text-slate-500">{t("context.neverPublishes")}</p>
        </div>
      }
    />
  );
}
