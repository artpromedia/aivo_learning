"use client";

/**
 * ParentIepReview — the accessible, plain-language parent Living IEP work
 * surface (`/parent/learners/[learnerId]/iep`).
 *
 * Design & governance invariants:
 *  - White cards with thin borders and equal decision controls.
 *  - One H1 ("{firstName}'s IEP"), one truthful lifecycle stage (preserving
 *    all 15 canonical states — never grouping `generation_failed` into "Aivo
 *    drafted" or `approved`/`superseded`/`archived` into "Signed & active"),
 *    and "My next step" BEFORE the plan outline.
 *  - Main column for work + secondary column for lifecycle status, dates,
 *    evidence provenance, and recent activity; stacks cleanly on phones (320px).
 *  - Working "Larger text" toggle that scales descendant typography.
 *  - Every stage gives the parent a real completable action:
 *      - No school plan -> Private family draft (strictly private until
 *        explicitly shared once a school plan exists) + "Help me write".
 *      - School plan (pre-version or versioned) -> Tracked request to the IEP
 *        team (distinct from version-bound section comments) with recipient /
 *        routing status, reference ID, history, and "Help me write".
 *      - Approval / signature pending -> Exact version & own-row-only signing
 *        (bound strictly to stable actor/member identity — NEVER offering Sign
 *        on foreign rows when display names are missing or duplicated).
 *      - Active / amendment / historical -> Retains active plan visibly while
 *        an amendment is reviewed; labels proposed, superseded, and archived
 *        versions explicitly; popup-safe download fallback.
 *  - Independent loading, empty, error, and local retry states for every
 *    auxiliary read (team, versions, comments, recommendations, notifications,
 *    family requests, family drafts). A failed team read NEVER falls through
 *    to step 1.
 */

import * as React from "react";
import Link from "next/link";
import { createTranslator, useTranslations } from "next-intl";
import parentReview from "../../../../messages/iep/parent-review/en.json";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  FileText,
  Lock,
  MessageSquarePlus,
  MinusCircle,
  PenLine,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  XCircle,
} from "lucide-react";
import * as api from "@/lib/api";
import {
  createFamilyDraft,
  createFamilyRequest,
  deleteFamilyDraft,
  isCanonicalNotEnabled,
  listFamilyDrafts,
  listFamilyRequests,
  newClientRequestId,
  shareFamilyDraft,
  type FamilyDraftKind,
  type FamilyDraftWire,
  type FamilyRequestTopic,
  type FamilyRequestWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { apiUrl } from "@/lib/api/wire/base";
import type { IEPSigner } from "@/lib/contracts/types";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Card } from "@/components/primitives/Card";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PlanSections } from "@/components/family-iep/home/PlanSections";
import styles from "@/components/family-iep/home/PlanReading.module.css";
import { WritingAssistPanel } from "@/components/iep/WritingAssistPanel";

// D15 choice 18: this source catalogue stays in English pending approved translations.
// Keep the existing localized notice links and signature intent on their own catalogue.
const copy = createTranslator({ locale: "en", messages: parentReview });
const DECISION_BUTTON =
  "inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2";

/* ── truthful 15-state lifecycle metadata (never collapsed or misstated) ─── */

export interface LifecycleStageInfo {
  label: string;
  glyph: string;
  tone: "neutral" | "info" | "warn" | "danger" | "success";
  note: string;
  /** True when the active plan remains in force while a proposed update is reviewed. */
  keepsActivePlanVisible?: boolean;
}

export const LIFECYCLE_STAGE: Record<string, LifecycleStageInfo> = {
  evidence_collecting: {
    label: copy("lifecycle.evidence_collecting.label"),
    glyph: "◔",
    tone: "info",
    note: copy("lifecycle.evidence_collecting.note"),
  },
  ready_for_generation: {
    label: copy("lifecycle.ready_for_generation.label"),
    glyph: "◔",
    tone: "info",
    note: copy("lifecycle.ready_for_generation.note"),
  },
  generating: {
    label: copy("lifecycle.generating.label"),
    glyph: "◔",
    tone: "info",
    note: copy("lifecycle.generating.note"),
  },
  generation_failed: {
    label: copy("lifecycle.generation_failed.label"),
    glyph: "⚠",
    tone: "danger",
    note: copy("lifecycle.generation_failed.note"),
  },
  draft: {
    label: copy("lifecycle.draft.label"),
    glyph: "✎",
    tone: "info",
    note: copy("lifecycle.draft.note"),
  },
  team_review: {
    label: copy("lifecycle.team_review.label"),
    glyph: "◔",
    tone: "info",
    note: copy("lifecycle.team_review.note"),
  },
  changes_requested: {
    label: copy("lifecycle.changes_requested.label"),
    glyph: "✋",
    tone: "warn",
    note: copy("lifecycle.changes_requested.note"),
  },
  approval_pending: {
    label: copy("lifecycle.approval_pending.label"),
    glyph: "✋",
    tone: "warn",
    note: copy("lifecycle.approval_pending.note"),
  },
  signature_pending: {
    label: copy("lifecycle.signature_pending.label"),
    glyph: "✎",
    tone: "warn",
    note: copy("lifecycle.signature_pending.note"),
  },
  approved: {
    label: copy("lifecycle.approved.label"),
    glyph: "✓",
    tone: "info",
    note: copy("lifecycle.approved.note"),
  },
  active: {
    label: copy("lifecycle.active.label"),
    glyph: "●",
    tone: "success",
    note: copy("lifecycle.active.note"),
  },
  amendment_proposed: {
    label: copy("lifecycle.amendment_proposed.label"),
    glyph: "◔",
    tone: "warn",
    note: copy("lifecycle.amendment_proposed.note"),
    keepsActivePlanVisible: true,
  },
  amendment_review: {
    label: copy("lifecycle.amendment_review.label"),
    glyph: "◔",
    tone: "warn",
    note: copy("lifecycle.amendment_review.note"),
    keepsActivePlanVisible: true,
  },
  superseded: {
    label: copy("lifecycle.superseded.label"),
    glyph: "▣",
    tone: "neutral",
    note: copy("lifecycle.superseded.note"),
  },
  archived: {
    label: copy("lifecycle.archived.label"),
    glyph: "▣",
    tone: "neutral",
    note: copy("lifecycle.archived.note"),
  },
};

const TONE_BADGE: Record<LifecycleStageInfo["tone"], string> = {
  neutral: "border-default bg-surface text-ink-2",
  info: "border-sky-300 bg-sky-50 text-sky-900",
  warn: "border-amber-300 bg-amber-50 text-amber-950",
  danger: "border-rose-300 bg-rose-50 text-rose-900",
  success: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

const AWAITING_PARENT = new Set(["approval_pending", "signature_pending"]);

const CHANGE_SECTIONS: Array<{ key: string; label: string }> = [
  { key: "goals", label: copy("section.goals") },
  { key: "accommodations", label: copy("section.accommodations") },
  { key: "services", label: copy("section.services") },
  { key: "plaafp", label: copy("section.plaafp") },
  { key: "meetings", label: copy("section.meetings") },
  { key: "overview", label: copy("section.overview") },
];

const REQUEST_TOPICS: Array<{ key: FamilyRequestTopic; label: string }> = [
  { key: "child", label: copy("topic.child") },
  { key: "goal", label: copy("topic.goal") },
  { key: "support", label: copy("topic.support") },
  { key: "service", label: copy("topic.service") },
  { key: "meeting", label: copy("topic.meeting") },
  { key: "other", label: copy("topic.other") },
];

const DRAFT_KINDS: Array<{ key: FamilyDraftKind; label: string }> = [
  { key: "strength", label: copy("kind.strength") },
  { key: "concern", label: copy("kind.concern") },
  { key: "question", label: copy("kind.question") },
  { key: "meeting_note", label: copy("kind.meeting_note") },
];

const REQUEST_STATE_META: Record<string, { glyph: string; label: string; cls: string }> = {
  submitted: { glyph: "◔", label: copy("requestState.submitted"), cls: "border-sky-300 bg-sky-50 text-sky-900" },
  acknowledged: { glyph: "◔", label: copy("requestState.acknowledged"), cls: "border-sky-300 bg-sky-50 text-sky-900" },
  in_review: { glyph: "◔", label: copy("requestState.in_review"), cls: "border-amber-300 bg-amber-50 text-amber-950" },
  responded: { glyph: "✓", label: copy("requestState.responded"), cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  closed: { glyph: "▣", label: copy("requestState.closed"), cls: "border-default bg-surface text-ink-2" },
  withdrawn: { glyph: "–", label: copy("requestState.withdrawn"), cls: "border-default bg-surface text-ink-2" },
};

const COMMENT_STATUS: Record<string, { glyph: string; label: string; cls: string }> = {
  open: { glyph: "✋", label: copy("commentStatus.open"), cls: "border-amber-300 bg-amber-50 text-amber-950" },
  resolved: { glyph: "✓", label: copy("commentStatus.resolved"), cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  accepted: { glyph: "✓", label: copy("commentStatus.accepted"), cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  rejected: { glyph: "✕", label: copy("commentStatus.rejected"), cls: "border-rose-300 bg-rose-50 text-rose-900" },
  withdrawn: { glyph: "–", label: copy("commentStatus.withdrawn"), cls: "border-default bg-surface text-ink-2" },
};

function friendlyError(message: string | undefined): string {
  const code = (message ?? "").split(":")[0].trim();
  switch (code) {
    case "signature_must_be_own":
      return copy("errors.foreignSignature");
    case "no_version_to_sign":
      return copy("errors.unsignedVersion");
    case "not_team_member":
      return copy("errors.membership");
    case "no_consent_authority":
      return copy("errors.authority");
    case "version_not_found":
      return copy("errors.versionChanged");
    case "no_iep_plan":
      return copy("errors.missingPlan");
    default:
      return copy("errors.requestFailed");
  }
}

/**
 * Identify the caller's OWN signature row safely without ever exposing a
 * foreign member's Sign control:
 *   1. Match strictly by `personId === userId` when available.
 *   2. Otherwise match ONLY when `me` is an active member who requires a
 *      signature AND there is EXACTLY ONE signer row whose normalized name
 *      matches `me.name` (duplicate or missing names return null).
 */
export function identifyOwnSignerRowId(
  signers: readonly IEPSigner[],
  userId: string,
  me: api.IepTeamMemberState | null,
): string | null {
  const byId = signers.filter((sg) => sg.personId && sg.personId === userId);
  if (byId.length === 1) return byId[0].id;
  if (byId.length > 1) return null;

  if (!me || !me.active || !me.name || !me.name.trim()) return null;
  const targetName = me.name.trim().toLowerCase();
  const byName = signers.filter((sg) => sg.name.trim().toLowerCase() === targetName);
  return byName.length === 1 ? byName[0].id : null;
}

/* ── root component ──────────────────────────────────────────────────────── */

export function ParentIepReview({
  learnerId,
  userId,
  canonicalEnabled = false,
  rebuilt = false,
}: {
  learnerId: string;
  userId: string;
  canonicalEnabled?: boolean;
  rebuilt?: boolean;
}) {
  const living = useResult(() => api.getLivingIep(learnerId), [learnerId]);
  const team = useResult(() => api.getIepTeam(learnerId), [learnerId]);
  const versions = useResult(() => api.listIepVersions(learnerId), [learnerId]);
  const comments = useResult(() => api.listIepComments(learnerId), [learnerId]);
  const recs = useResult(() => api.listIepRecommendations({ learnerId }), [learnerId]);
  const notifs = useResult(() => api.listIepNotifications(), [learnerId]);
  const familyRequests = useResult(
    () => (canonicalEnabled ? listFamilyRequests(learnerId) : Promise.resolve({ status: "success" as const, data: { requests: [] as FamilyRequestWire[] } })),
    [learnerId, canonicalEnabled],
  );
  const familyDrafts = useResult(
    () => (canonicalEnabled ? listFamilyDrafts(learnerId) : Promise.resolve({ status: "success" as const, data: { drafts: [] as FamilyDraftWire[] } })),
    [learnerId, canonicalEnabled],
  );

  const [largeText, setLargeText] = React.useState(false);
  const [announce, setAnnounce] = React.useState("");
  const nextStepRef = React.useRef<HTMLElement | null>(null);

  if (living.status === "loading") return <Loading label={copy("header.loading")} />;
  if (living.status === "error") {
    return (
      <div className="rounded-lg border border-default bg-card p-6">
        <ErrorState onRetry={living.reload} />
      </div>
    );
  }

  // No school living IEP yet -> offer private family draft workspace (never an empty dead end!)
  if (!living.data) {
    return (
      <div
        className={cn(
          "space-y-5 bg-card text-ink",
          rebuilt && styles.reader,
          largeText && "iep-large-text text-[1.125rem] leading-relaxed [&_.text-sm]:text-[1.0625rem] [&_.text-xs]:text-[0.9375rem]",
        )}
        lang="en"
        data-testid="parent-iep-workspace"
        data-text-scale={largeText ? "large" : "default"}
      >
        <span aria-live="polite" role="status" className="sr-only">{announce}</span>
        <header className="rounded-lg border border-default bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold", TONE_BADGE.neutral)}>
                  <span aria-hidden>○</span> {copy("header.missingPlan")}
                </span>
              </div>
              <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{copy("header.emptyTitle")}</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-2">
                {copy("header.privateIntro")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              data-testid="iep-larger-text-toggle"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <Type className="size-4" aria-hidden /> {largeText ? copy("header.standardText") : copy("header.largerText")}
            </button>
          </div>
        </header>

        <PrivateFamilyDraftSection
          learnerId={learnerId}
          canonicalEnabled={canonicalEnabled}
          hasSchoolPlan={false}
          draftsResult={familyDrafts}
          onAnnounce={setAnnounce}
          onShared={() => {
            familyDrafts.reload();
            familyRequests.reload();
          }}
        />

        <FamilySubscriptionReportsNotice learnerId={learnerId} />
      </div>
    );
  }

  const iep = living.data;
  const firstName = iep.learnerName.split(" ")[0] || iep.learnerName;

  // Truthful lifecycle state: if team read failed, NEVER fall through to step 1!
  const teamUnavailable = team.status === "error";
  const teamLoading = team.status === "loading";
  const lifecycleState = team.status === "success" ? (team.data?.lifecycleState ?? "") : "";
  const stageInfo: LifecycleStageInfo = teamUnavailable
    ? {
        label: copy("header.teamUnavailable"),
        glyph: "⚠",
        tone: "warn",
        note: copy("header.teamError"),
      }
    : teamLoading
      ? {
          label: copy("header.teamLoading"),
          glyph: "◔",
          tone: "neutral",
          note: copy("header.teamChecking"),
        }
      : LIFECYCLE_STAGE[lifecycleState] ?? {
          label: lifecycleState ? lifecycleState.replace(/_/g, " ") : copy("header.statusUnavailable"),
          glyph: "○",
          tone: "neutral",
          note: copy("header.statusNote"),
        };

  const currentVersionId = team.status === "success" ? (team.data?.currentVersionId || "") : "";
  const approval = team.status === "success" ? (team.data?.approval ?? null) : null;
  const me = approval?.members.find((m) => m.personId === userId && m.active) ?? null;
  const awaitingDecision = !teamUnavailable && AWAITING_PARENT.has(lifecycleState) && Boolean(me && currentVersionId);

  const mySectionComments =
    comments.status === "success"
      ? (comments.data ?? []).filter((c) => c.authorId === userId && c.kind === "change_request")
      : [];
  const consentRecs =
    recs.status === "success"
      ? (recs.data ?? []).filter((r) => r.status === "open" && r.requires?.consent)
      : [];

  const reloadDecisionState = () => {
    team.reload();
    living.reload();
    versions.reload();
  };

  const primaryCtaLabel = awaitingDecision
    ? copy("header.reviewAction")
    : copy("header.inputAction");

  const scrollToNextStep = () => {
    nextStepRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    nextStepRef.current?.focus();
  };

  const returnHref = `/parent/learners/${encodeURIComponent(learnerId)}/iep`;
  const fullDocumentHref = `/learners/${encodeURIComponent(learnerId)}/iep?returnTo=${encodeURIComponent(returnHref)}`;

  return (
    <div
      className={cn(
        "space-y-5 text-ink",
        rebuilt && styles.reader,
        largeText && "iep-large-text text-[1.125rem] leading-relaxed [&_.text-sm]:text-[1.0625rem] [&_.text-xs]:text-[0.9375rem]",
      )}
      lang="en"
      data-testid="parent-iep-workspace"
      data-lifecycle-state={lifecycleState || (teamUnavailable ? "unavailable" : "loading")}
      data-text-scale={largeText ? "large" : "default"}
    >
      <span aria-live="polite" role="status" className="sr-only">{announce}</span>

      {/* ── Accessible white workspace header (no purple banner) ── */}
      <header className="rounded-lg border border-default bg-card p-5" data-testid="parent-iep-header">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="parent-iep-stage-badge"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold",
                  TONE_BADGE[stageInfo.tone],
                )}
              >
                <span aria-hidden>{stageInfo.glyph}</span>
                <span>{stageInfo.label}</span>
              </span>
              {stageInfo.keepsActivePlanVisible && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                  {copy("header.stillActive")}
                </span>
              )}
              {iep.schoolYear && (
                <span className="text-xs font-semibold text-muted-strong">{copy("header.year", { year: iep.schoolYear })}</span>
              )}
            </div>

            <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{copy("header.title", { firstName })}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-2">{stageInfo.note}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={scrollToNextStep}
              data-testid="iep-primary-next-action"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              {primaryCtaLabel}
            </button>
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              data-testid="iep-larger-text-toggle"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <Type className="size-4" aria-hidden /> {largeText ? copy("header.standardText") : copy("header.largerText")}
            </button>
          </div>
        </div>
      </header>

      {/* ── Failed team read: honest alert + local retry (never falls through to Step 1) ── */}
      {teamUnavailable && (
        <div
          role="alert"
          data-testid="parent-iep-team-error"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-bold">{copy("header.statusError")}</p>
              <p className="mt-0.5 text-xs">
                {copy("header.paused")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={team.reload}
            data-testid="parent-iep-team-retry"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-amber-400 bg-card px-3.5 text-xs font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <RefreshCw className="size-3.5" aria-hidden /> {copy("header.retryTeam")}
          </button>
        </div>
      )}

      {rebuilt && <PlanSections plane="legacy" />}

      {/* ── Two-column responsive workspace: main work column + secondary context column ── */}
      <div className={rebuilt ? styles.columns : "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] lg:items-start"}>
        {/* MAIN WORK COLUMN */}
        <div className="min-w-0 space-y-5">
          {/* 1. MY NEXT STEP (always BEFORE the plan outline) */}
          <section
            ref={nextStepRef}
            id={rebuilt ? "plan-next-step" : undefined}
            tabIndex={-1}
            aria-labelledby="my-next-step-heading"
            data-testid="parent-iep-next-step"
            className="space-y-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {consentRecs.length > 0 && (
              <div aria-label={copy("header.pendingProposals")} className="space-y-3">
                {consentRecs.map((r) => (
                  <RecommendationConsentCard
                    key={r.id}
                    rec={r}
                    decider={me?.canConsent ? me.name : undefined}
                    onDecided={(msg) => {
                      setAnnounce(msg);
                      recs.reload();
                      reloadDecisionState();
                    }}
                  />
                ))}
              </div>
            )}

            {awaitingDecision && me && currentVersionId && (
              <DecisionSection
                learnerId={learnerId}
                userId={userId}
                versionId={currentVersionId}
                version={versions.data?.find((v) => v.id === currentVersionId)}
                me={me}
                signers={iep.signers}
                firstName={firstName}
                canonicalEnabled={canonicalEnabled}
                onChanged={(msg) => {
                  setAnnounce(msg);
                  reloadDecisionState();
                }}
              />
            )}

            <FamilyInputAndRequestCard
              learnerId={learnerId}
              firstName={firstName}
              caseManagerName={iep.caseManager || null}
              currentVersionId={currentVersionId || null}
              canonicalEnabled={canonicalEnabled}
              requestsResult={familyRequests}
              commentsResult={comments}
              mySectionComments={mySectionComments}
              onAnnounce={setAnnounce}
              onRequestCreated={() => familyRequests.reload()}
              onSectionCommentCreated={() => comments.reload()}
            />
          </section>

          {/* 2. PLAN OUTLINE (34 CFR §300.320 / §300.324 grouped outline) */}
          {/* 2a. Strengths, needs & present academic/functional performance */}
          <Card className="rounded-lg border border-default bg-card" id="present-levels">
            <h2 className="font-heading text-xl font-bold text-ink">
              {copy("plan.presentLevels")}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {copy("plan.presentIntro", { firstName })}
            </p>
            {iep.plaafp.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                {copy("plan.noPresentLevels")}
              </p>
            ) : (
              <div className="mt-3.5 space-y-3">
                {iep.plaafp.map((area) => (
                  <div key={area.id} className="rounded-md border border-subtle bg-surface/40 p-4">
                    <div className="font-bold text-ink">{area.area}</div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-2">{area.text}</p>
                    {area.evidence.length > 0 && (
                      <div className="mt-2 text-xs text-muted-strong">
                        <span className="font-bold text-ink">{copy("plan.evidence")} </span>
                        {area.evidence.join(" · ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 2b. Goals & how progress is measured */}
          <Card className="rounded-lg border border-default bg-card" id="goals">
            <h2 className="font-heading text-xl font-bold text-ink">{copy("plan.goalHeading")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {copy("plan.goalIntro", { firstName })}
            </p>
            {iep.goals.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                {copy("plan.noGoals")}
              </p>
            ) : (
              <div className="mt-3.5 flex flex-col gap-3">
                {iep.goals.map((g) => (
                  <div key={g.id} className="rounded-md border border-default p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">{g.domain}</span>
                      {g.standard && (
                        <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-xs font-bold text-ink">
                          {g.standard}
                        </span>
                      )}
                      {g.status && (
                        <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-xs font-semibold text-ink-2">
                          {g.status}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{g.text}</p>
                    <p className="mt-2 text-sm leading-relaxed text-muted-strong">
                      {copy("plan.baseline")} <strong className="text-ink">{g.baseline || copy("plan.missing")}</strong> {copy("plan.target")}{" "}
                      <strong className="text-ink">{g.target || copy("plan.missing")}</strong>
                    </p>
                    <p className="mt-2 inline-block rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900">
                      {copy("plan.measured", { method: g.measure || copy("plan.defaultMeasurement") })}
                      {g.probes ? copy("plan.checked", { frequency: g.probes.toLowerCase() }) : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 2c. Supports & accommodations */}
          <Card className="rounded-lg border border-default bg-card" id="supports">
            <h2 className="font-heading text-xl font-bold text-ink">{copy("plan.supportHeading")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {copy("plan.supportIntro", { firstName })}
            </p>
            {iep.accommodations.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{copy("plan.noSupport")}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {iep.accommodations.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5 rounded-md border border-subtle bg-surface/50 px-3.5 py-3">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                    <span className="text-sm leading-relaxed text-ink-2">
                      <strong className="text-ink">{a.name}</strong>
                      {a.detail ? ` — ${a.detail}` : ""}
                      {!a.enabled && <span className="ml-1.5 text-xs font-bold text-muted-strong">{copy("plan.paused")}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* 2d. Services & schedule */}
          <Card className="rounded-lg border border-default bg-card" id="services">
            <h2 className="font-heading text-xl font-bold text-ink">{copy("plan.servicesHeading")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {copy("plan.serviceIntro", { firstName })}
            </p>
            {iep.services.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{copy("plan.noService")}</p>
            ) : (
              <div
                className="mt-3 overflow-x-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                tabIndex={0}
                role="region"
                aria-label={copy("plan.servicesRegion")}
              >
                <table className="w-full min-w-[480px] text-left">
                  <thead>
                    <tr className="border-b border-default text-xs font-bold uppercase tracking-wide text-muted-strong">
                      <th scope="col" className="pb-2 pr-3">{copy("plan.service")}</th>
                      <th scope="col" className="pb-2 pr-3">{copy("plan.frequency")}</th>
                      <th scope="col" className="pb-2 pr-3">{copy("plan.setting")}</th>
                      <th scope="col" className="pb-2">{copy("plan.provider")}</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm text-ink-2">
                    {iep.services.map((sv) => (
                      <tr key={sv.id} className="border-b border-subtle last:border-0">
                        <td className="py-2.5 pr-3 font-bold text-ink">{sv.name}</td>
                        <td className="py-2.5 pr-3">{sv.freq}</td>
                        <td className="py-2.5 pr-3">{sv.setting}</td>
                        <td className="py-2.5">{sv.provider}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* 2e. Meetings & version history */}
          <Card className="rounded-lg border border-default bg-card" id="meetings">
            <h2 className="font-heading text-xl font-bold text-ink">{copy("plan.meetings")}</h2>
            {iep.meetings.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{copy("plan.noMeetings")}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {iep.meetings.map((m) => (
                  <li key={m.id} className="flex items-center gap-3.5 rounded-md border border-subtle px-3.5 py-3">
                    <span className="grid w-[52px] shrink-0 place-items-center rounded-md border border-subtle bg-surface py-1.5 text-center">
                      <span className="text-xs font-bold text-ink">{m.mon}</span>
                      <span className="font-heading text-lg font-bold text-ink">{m.day}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-ink">{m.title}</span>
                      <span className="block text-xs text-muted-strong">{m.detail}</span>
                    </span>
                    <span
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-xs font-bold",
                        m.tagKind === "upcoming"
                          ? "border-sky-300 bg-sky-50 text-sky-900"
                          : m.tagKind === "complete"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                            : "border-default bg-surface text-ink-2",
                      )}
                    >
                      {m.tagKind === "upcoming" ? "◔ " : m.tagKind === "complete" ? "✓ " : "▣ "}
                      {m.tag}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <VersionHistorySection
            learnerId={learnerId}
            versionsResult={versions}
            lifecycleState={lifecycleState}
            onAnnounce={setAnnounce}
          />

          {/* Private family drafts remain accessible alongside the school plan for personal prep */}
          {canonicalEnabled && (
            <PrivateFamilyDraftSection
              learnerId={learnerId}
              canonicalEnabled={canonicalEnabled}
              hasSchoolPlan
              currentVersionId={currentVersionId || undefined}
              draftsResult={familyDrafts}
              onAnnounce={setAnnounce}
              onShared={() => {
                familyDrafts.reload();
                familyRequests.reload();
              }}
            />
          )}

          <FamilySubscriptionReportsNotice learnerId={learnerId} />
        </div>

        {/* SECONDARY CONTEXT COLUMN (evidence dates, team status, activity, full-document link) */}
        <aside className="min-w-0 space-y-4" aria-label={copy("plan.summary")}>
          <Card className="rounded-lg border border-default bg-card">
            <h2 className="font-heading text-base font-bold text-ink">{copy("plan.dates")}</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2 border-b border-subtle pb-2">
                <dt className="text-muted-strong">{copy("plan.stage")}</dt>
                <dd className="text-right font-bold text-ink">{stageInfo.label}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-subtle pb-2">
                <dt className="text-muted-strong">{copy("plan.caseManager")}</dt>
                <dd className="text-right font-semibold text-ink">{iep.caseManager || copy("plan.noManager")}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-subtle pb-2">
                <dt className="text-muted-strong">{copy("plan.annualReview")}</dt>
                <dd className="text-right font-semibold text-ink">{iep.nextReview || copy("plan.noReview")}</dd>
              </div>
              {iep.lastAutoUpdate?.at && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-strong">{copy("plan.lastUpdate")}</dt>
                  <dd className="text-right text-xs font-semibold text-ink-2">
                    {formatDate(iep.lastAutoUpdate.at)}
                    {iep.lastAutoUpdate.source ? ` (${iep.lastAutoUpdate.source})` : ""}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-4 flex flex-col gap-2 border-t border-subtle pt-3">
              <Link
                href={fullDocumentHref}
                data-testid="parent-iep-full-document-link"
                className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                <span>{copy("plan.openDocument", { firstName })}</span>
                <ExternalLink className="size-4 shrink-0 text-action" aria-hidden />
              </Link>
              {canonicalEnabled && (
                <Link
                  href={`/family/${encodeURIComponent(learnerId)}`}
                  data-testid="parent-iep-family-hub-link"
                  className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  <span>{copy("plan.familyHub")}</span>
                  <ExternalLink className="size-4 shrink-0 text-action" aria-hidden />
                </Link>
              )}
            </div>
          </Card>

          <UpdatesFeed learnerId={learnerId} notifsResult={notifs} />
        </aside>
      </div>
    </div>
  );
}

/* ── Family input: tracked requests vs version-bound section comments ────── */

function FamilyInputAndRequestCard({
  learnerId,
  firstName,
  caseManagerName,
  currentVersionId,
  canonicalEnabled,
  requestsResult,
  commentsResult,
  mySectionComments,
  onAnnounce,
  onRequestCreated,
  onSectionCommentCreated,
}: {
  learnerId: string;
  firstName: string;
  caseManagerName: string | null;
  currentVersionId: string | null;
  canonicalEnabled: boolean;
  requestsResult: ReturnType<typeof useResult<{ requests: FamilyRequestWire[] }>>;
  commentsResult: ReturnType<typeof useResult<api.IepComment[]>>;
  mySectionComments: api.IepComment[];
  onAnnounce: (msg: string) => void;
  onRequestCreated: () => void;
  onSectionCommentCreated: () => void;
}) {
  const { toast } = useToast();
  const [topic, setTopic] = React.useState<FamilyRequestTopic>("child");
  const [concern, setConcern] = React.useState("");
  const [sendingRequest, setSendingRequest] = React.useState(false);
  const [requestError, setRequestError] = React.useState<string | null>(null);
  const [requestReceipt, setRequestReceipt] = React.useState<{
    reference: string;
    routed: boolean;
    createdAt: string;
  } | null>(null);
  const [pendingKey, setPendingKey] = React.useState<{ key: string; fp: string } | null>(null);
  const requestTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  // Separate version-bound section comment modal state
  const [commentOpen, setCommentOpen] = React.useState(false);
  const [sectionKey, setSectionKey] = React.useState(CHANGE_SECTIONS[0].key);
  const [commentBody, setCommentBody] = React.useState("");
  const [commentBusy, setCommentBusy] = React.useState(false);
  const [commentError, setCommentError] = React.useState("");
  const commentTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  // Isolate unsent drafts across learner switches
  React.useEffect(() => {
    setConcern("");
    setRequestError(null);
    setRequestReceipt(null);
    setPendingKey(null);
    setCommentBody("");
    setCommentError("");
  }, [learnerId]);

  const recipientLabel = caseManagerName
    ? copy("request.recipient", { caseManagerName })
    : copy("request.unassigned");

  const submitTrackedRequest = async () => {
    const trimmed = concern.trim();
    if (!trimmed || sendingRequest) return;
    setSendingRequest(true);
    setRequestError(null);

    if (canonicalEnabled) {
      const fp = JSON.stringify([topic, trimmed, currentVersionId ?? null]);
      const clientRequestId = pendingKey && pendingKey.fp === fp ? pendingKey.key : newClientRequestId("fr");
      if (!pendingKey || pendingKey.fp !== fp) {
        setPendingKey({ key: clientRequestId, fp });
      }
      const res = await createFamilyRequest(learnerId, {
        clientRequestId,
        topic,
        concern: trimmed,
        ...(currentVersionId ? { versionId: currentVersionId } : {}),
      });
      setSendingRequest(false);
      if (res.status === "success" && res.data?.request) {
        setConcern("");
        setPendingKey(null);
        setRequestReceipt({
          reference: res.data.request.reference,
          routed: res.data.request.routed,
          createdAt: res.data.request.createdAt,
        });
        const msg = copy("request.sent", { reference: res.data.request.reference });
        toast(msg, { tone: "success" });
        onAnnounce(msg);
        onRequestCreated();
      } else {
        setRequestError(friendlyError(res.error?.code ?? res.error?.message));
      }
      return;
    }

    // Legacy non-cutover fallback: submit as a version-bound comment if a version exists,
    // or show an honest explanation if no version exists yet on the legacy plane.
    if (!currentVersionId) {
      setSendingRequest(false);
      setRequestError(
        copy("request.beforeDraft"),
      );
      return;
    }
    const mappedSection =
      topic === "goal" ? "goals" : topic === "support" ? "accommodations" : topic === "service" ? "services" : topic === "meeting" ? "meetings" : "plaafp";
    const res = await api.addIepComment(learnerId, {
      versionId: currentVersionId,
      sectionKey: mappedSection,
      kind: "change_request",
      body: trimmed,
    });
    setSendingRequest(false);
    if (res.status === "success") {
      setConcern("");
      const msg = copy("request.logged");
      toast(msg, { tone: "success" });
      onAnnounce(msg);
      onSectionCommentCreated();
    } else {
      setRequestError(friendlyError(res.error?.message));
    }
  };

  const sendSectionComment = async () => {
    if (!currentVersionId || !commentBody.trim() || commentBusy) return;
    setCommentBusy(true);
    setCommentError("");
    const res = await api.addIepComment(learnerId, {
      versionId: currentVersionId,
      sectionKey,
      kind: "change_request",
      body: commentBody.trim(),
    });
    setCommentBusy(false);
    if (res.status === "success") {
      setCommentOpen(false);
      setCommentBody("");
      const msg = copy("request.commentAdded");
      toast(msg, { tone: "success" });
      onAnnounce(msg);
      onSectionCommentCreated();
    } else {
      setCommentError(friendlyError(res.error?.message));
    }
  };

  const requests = requestsResult.status === "success" ? (requestsResult.data?.requests ?? []) : [];

  return (
    <Card className="rounded-lg border border-default bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="my-next-step-heading" className="font-heading text-xl font-bold text-ink">
            {copy("request.title")}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">
            {copy("request.intro", { firstName })}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <label htmlFor={`family-request-topic-${learnerId}`} className="block text-xs font-bold text-ink-2">
            {copy("request.topic")}
          </label>
          <select
            id={`family-request-topic-${learnerId}`}
            value={topic}
            onChange={(e) => setTopic(e.target.value as FamilyRequestTopic)}
            className="mt-1 min-h-[44px] w-full rounded-md border border-default bg-card px-3 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {REQUEST_TOPICS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`family-request-body-${learnerId}`} className="block text-xs font-bold text-ink-2">
            {copy("request.question")}
          </label>
          <textarea
            ref={requestTextareaRef}
            id={`family-request-body-${learnerId}`}
            rows={4}
            value={concern}
            onChange={(e) => setConcern(e.target.value)}
            placeholder={copy("request.placeholder")}
            className="mt-1 w-full resize-y rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />

          {canonicalEnabled && (
            <WritingAssistPanel
              learnerId={learnerId}
              purpose={topic === "meeting" ? "meeting_note" : topic === "child" ? "family_question" : "change_request"}
              recipientLabel={recipientLabel}
              currentText={concern}
              onApplyText={setConcern}
              onFocusEditor={() => requestTextareaRef.current?.focus()}
              baseVersionId={currentVersionId}
              testIdPrefix="parent-request-writing-assist"
            />
          )}
        </div>

        {requestError && (
          <p role="alert" className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{requestError}</span>
          </p>
        )}

        {requestReceipt && (
          <div role="status" data-testid="parent-request-receipt" className="rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950">
            <p className="font-bold">{copy("request.receipt", { reference: requestReceipt.reference })}</p>
            <p className="mt-0.5 text-xs">
              {requestReceipt.routed
                ? copy("request.routed")
                : copy("request.awaitingRoute")}{" "}
              {copy("request.recorded", { date: formatDate(requestReceipt.createdAt) })}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={sendingRequest || !concern.trim()}
            onClick={() => void submitTrackedRequest()}
            data-testid="parent-send-to-iep-team"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-5 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            <Send className="size-4" aria-hidden />
            {sendingRequest ? copy("request.sending") : copy("request.send")}
          </button>

          {currentVersionId && (
            <button
              type="button"
              onClick={() => {
                setCommentError("");
                setCommentOpen(true);
              }}
              data-testid="parent-open-section-comment"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <MessageSquarePlus className="size-4 text-action" aria-hidden />
              {copy("request.addComment")}
            </button>
          )}
        </div>
      </div>

      {/* Tracked family requests history (distinct from section comments) */}
      {canonicalEnabled && (
        <div className="mt-5 border-t border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-base font-bold text-ink">{copy("request.history")}</h3>
            <span className="text-xs font-semibold text-muted-strong">{copy("request.needsResponse")}</span>
          </div>

          {requestsResult.status === "loading" && <p className="mt-2 text-xs text-muted">{copy("request.loading")}</p>}
          {requestsResult.status === "error" && !isCanonicalNotEnabled(requestsResult.error) && (
            <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <span>{copy("request.failed")}</span>
              <button
                type="button"
                onClick={requestsResult.reload}
                className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink"
              >
                {copy("actions.retry")}
              </button>
            </div>
          )}
          {requestsResult.status === "success" && requests.length === 0 && (
            <p className="mt-2 text-sm text-muted">{copy("request.empty")}</p>
          )}
          {requestsResult.status === "success" && requests.length > 0 && (
            <ul className="mt-2.5 space-y-2" aria-label={copy("request.history")}>
              {requests.map((req) => {
                const meta = REQUEST_STATE_META[req.state] ?? REQUEST_STATE_META.submitted;
                return (
                  <li key={req.id} className="rounded-md border border-subtle bg-surface/40 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/family/${encodeURIComponent(learnerId)}/requests/${encodeURIComponent(req.id)}`}
                        className="text-sm font-bold text-action underline underline-offset-2"
                      >
                        {req.reference} · {REQUEST_TOPICS.find((t) => t.key === req.topic)?.label ?? req.topic}
                      </Link>
                      <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold", meta.cls)}>
                        <span aria-hidden>{meta.glyph}</span> {meta.label}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink-2">{req.concern}</p>
                    <p className="mt-1 text-xs text-muted-strong">
                      {req.routed ? copy("request.sentToManager") : copy("request.waiting")} {copy("request.sentOn", { date: formatDate(req.createdAt) })}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Version-bound section comments (distinct label & outcome from tracked requests) */}
      <div className="mt-5 border-t border-subtle pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold text-ink">{copy("comment.title")}</h3>
          <span className="text-xs font-semibold text-muted-strong">{copy("comment.scope")}</span>
        </div>
        {commentsResult.status === "loading" && <p className="mt-2 text-xs text-muted">{copy("comment.loading")}</p>}
        {commentsResult.status === "error" && (
          <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <span>{copy("comment.failed")}</span>
            <button
              type="button"
              onClick={commentsResult.reload}
              className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink"
            >
              {copy("actions.retry")}
            </button>
          </div>
        )}
        {commentsResult.status === "success" && mySectionComments.length === 0 && (
          <p className="mt-2 text-sm text-muted">{copy("comment.empty")}</p>
        )}
        {commentsResult.status === "success" && mySectionComments.length > 0 && (
          <ul className="mt-2.5 flex flex-col gap-2" aria-label={copy("comment.list")}>
            {mySectionComments.map((c) => {
              const st = COMMENT_STATUS[c.status] ?? COMMENT_STATUS.open;
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-subtle px-3.5 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-relaxed text-ink-2">{c.body}</span>
                    <span className="mt-0.5 block text-xs text-muted-strong">
                      {copy("comment.section")} {CHANGE_SECTIONS.find((s) => s.key === c.sectionKey)?.label ?? c.sectionKey} · {formatDate(c.createdAt)}
                    </span>
                    {c.resolutionNote && (
                      <span className="mt-1 block text-sm text-ink">{copy("comment.response")} {c.resolutionNote}</span>
                    )}
                  </span>
                  <span className={cn("inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold", st.cls)}>
                    {st.glyph} {st.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Version-bound section comment modal */}
      <Modal
        open={commentOpen}
        onClose={() => setCommentOpen(false)}
        title={copy("request.addComment")}
        description={copy("comment.description")}
        footer={
          <>
            <button
              type="button"
              onClick={() => setCommentOpen(false)}
              className="min-h-[44px] flex-1 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              {copy("actions.cancel")}
            </button>
            <button
              type="button"
              disabled={commentBusy || !commentBody.trim()}
              onClick={() => void sendSectionComment()}
              className="min-h-[44px] flex-1 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              {commentBusy ? copy("comment.saving") : copy("comment.save")}
            </button>
          </>
        }
      >
        <label className="block text-xs font-bold text-ink-2" htmlFor="change-section">
          {copy("comment.whichSection")}
        </label>
        <select
          id="change-section"
          value={sectionKey}
          onChange={(e) => setSectionKey(e.target.value)}
          className="mt-1.5 min-h-[44px] w-full rounded-md border border-default bg-card px-3 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {CHANGE_SECTIONS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <label className="mt-3.5 block text-xs font-bold text-ink-2" htmlFor="change-body">
          {copy("comment.label")}
        </label>
        <textarea
          ref={commentTextareaRef}
          id="change-body"
          rows={4}
          value={commentBody}
          onChange={(e) => setCommentBody(e.target.value)}
          placeholder={copy("comment.placeholder")}
          className="mt-1.5 w-full resize-y rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        />
        {canonicalEnabled && (
          <WritingAssistPanel
            learnerId={learnerId}
            purpose="change_request"
            recipientLabel={copy("comment.recipient")}
            currentText={commentBody}
            onApplyText={setCommentBody}
            onFocusEditor={() => commentTextareaRef.current?.focus()}
            sectionKey={sectionKey}
            baseVersionId={currentVersionId}
            testIdPrefix="parent-comment-writing-assist"
          />
        )}
        {commentError && (
          <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
            {commentError}
          </p>
        )}
      </Modal>
    </Card>
  );
}

/* ── Private plan-less family draft section ──────────────────────────────── */

export function PrivateFamilyDraftSection({
  learnerId,
  canonicalEnabled,
  hasSchoolPlan,
  currentVersionId,
  draftsResult,
  onAnnounce,
  onShared,
}: {
  learnerId: string;
  canonicalEnabled: boolean;
  hasSchoolPlan: boolean;
  currentVersionId?: string;
  draftsResult: ReturnType<typeof useResult<{ drafts: FamilyDraftWire[] }>>;
  onAnnounce: (msg: string) => void;
  onShared: () => void;
}) {
  const { toast } = useToast();
  const [kind, setKind] = React.useState<FamilyDraftKind>("strength");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sharingId, setSharingId] = React.useState<string | null>(null);
  const bodyRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    setTitle("");
    setBody("");
    setError(null);
  }, [learnerId]);

  const savePrivateDraft = async () => {
    const trimmed = body.trim();
    if (!trimmed || busy) return;
    if (!canonicalEnabled) {
      setError(copy("draft.cannotSave"));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await createFamilyDraft(learnerId, {
      clientDraftId: newClientRequestId("fd"),
      kind,
      topic: kind === "meeting_note" ? "meeting" : "child",
      title: title.trim(),
      body: trimmed,
    });
    setBusy(false);
    if (res.status === "success") {
      setTitle("");
      setBody("");
      const msg = copy("draft.saved");
      toast(msg, { tone: "success" });
      onAnnounce(msg);
      draftsResult.reload();
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  const removeDraft = async (id: string) => {
    const res = await deleteFamilyDraft(id);
    if (res.status === "success") {
      onAnnounce(copy("draft.deleted"));
      draftsResult.reload();
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  const shareDraft = async (d: FamilyDraftWire) => {
    if (!hasSchoolPlan || sharingId) return;
    setSharingId(d.id);
    setError(null);
    const res = await shareFamilyDraft(d.id, {
      clientRequestId: newClientRequestId("fr-share"),
      topic: d.topic,
      ...(currentVersionId ? { versionId: currentVersionId } : {}),
    });
    setSharingId(null);
    if (res.status === "success" && res.data) {
      const msg = copy("draft.shared", { reference: res.data.reference });
      toast(msg, { tone: "success" });
      onAnnounce(msg);
      onShared();
    } else {
      setError(friendlyError(res.error?.code ?? res.error?.message));
    }
  };

  const drafts = draftsResult.status === "success" ? (draftsResult.data?.drafts ?? []) : [];

  return (
    <Card className="rounded-lg border border-default bg-card" data-testid="private-family-drafts">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="size-4 text-action" aria-hidden />
          <h2 className="font-heading text-lg font-bold text-ink">{copy("draft.title")}</h2>
        </div>
        <span className="rounded-md border border-default bg-surface px-2.5 py-0.5 text-xs font-bold text-ink-2">
          {copy("draft.privacy")}
        </span>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">
        {copy("draft.description")}
      </p>

      <div className="mt-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`draft-kind-${learnerId}`} className="block text-xs font-bold text-ink-2">
              {copy("draft.noteType")}
            </label>
            <select
              id={`draft-kind-${learnerId}`}
              value={kind}
              onChange={(e) => setKind(e.target.value as FamilyDraftKind)}
              className="mt-1 min-h-[44px] w-full rounded-md border border-default bg-card px-3 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              {DRAFT_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`draft-title-${learnerId}`} className="block text-xs font-bold text-ink-2">
              {copy("draft.noteTitle")}
            </label>
            <input
              id={`draft-title-${learnerId}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={copy("draft.titlePlaceholder")}
              className="mt-1 min-h-[44px] w-full rounded-md border border-default bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`draft-body-${learnerId}`} className="block text-xs font-bold text-ink-2">
            {copy("draft.note")}
          </label>
          <textarea
            ref={bodyRef}
            id={`draft-body-${learnerId}`}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={copy("draft.bodyPlaceholder")}
            className="mt-1 w-full resize-y rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
          {canonicalEnabled && (
            <WritingAssistPanel
              learnerId={learnerId}
              purpose={
                kind === "strength"
                  ? "family_strength"
                  : kind === "concern"
                    ? "family_concern"
                    : kind === "question"
                      ? "family_question"
                      : "meeting_note"
              }
              recipientLabel={copy("draft.recipient")}
              currentText={body}
              onApplyText={setBody}
              onFocusEditor={() => bodyRef.current?.focus()}
              baseVersionId={currentVersionId}
              testIdPrefix="private-draft-writing-assist"
            />
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={busy || !body.trim()}
          onClick={() => void savePrivateDraft()}
          data-testid="save-private-family-draft"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-5 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {busy ? copy("draft.saving") : copy("draft.save")}
        </button>
      </div>

      {draftsResult.status === "error" && !isCanonicalNotEnabled(draftsResult.error) && (
        <div role="alert" className="mt-4 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>{copy("draft.error")}</span>
          <button type="button" onClick={draftsResult.reload} className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink">
            {copy("actions.retry")}
          </button>
        </div>
      )}

      {draftsResult.status === "success" && drafts.length > 0 && (
        <ul className="mt-4 space-y-2.5 border-t border-subtle pt-4" aria-label={copy("draft.list")}>
          {drafts.map((d) => (
            <li key={d.id} className="rounded-md border border-subtle bg-surface/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-ink">
                  {d.title || DRAFT_KINDS.find((k) => k.key === d.kind)?.label || d.kind}
                </div>
                <span className="rounded-md border border-default bg-card px-2 py-0.5 text-xs font-semibold text-muted-strong">
                  {d.sharedAt ? copy("draft.sharedAt", { date: formatDate(d.sharedAt) }) : copy("draft.unshared")}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-2">{d.body}</p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-strong">
                <span>{copy("draft.retention", { date: formatDate(d.updatedAt), until: formatDate(d.retentionUntil) })}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {hasSchoolPlan && !d.sharedRequestId && (
                    <button
                      type="button"
                      disabled={sharingId === d.id}
                      onClick={() => void shareDraft(d)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-default bg-card px-3 font-bold text-action hover:bg-surface"
                    >
                      <Send className="size-3.5" aria-hidden />
                      {sharingId === d.id ? copy("draft.sharing") : copy("draft.share")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void removeDraft(d.id)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-default bg-card px-3 font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden /> {copy("draft.delete")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ── Separate family subscription reports notice ─────────────────────────── */

function FamilySubscriptionReportsNotice({ learnerId }: { learnerId: string }) {
  return (
    <Card className="rounded-lg border border-dashed border-default bg-surface/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wide text-muted-strong">
            {copy("report.title")}
          </div>
          <p className="mt-1 text-sm text-ink-2">
            {copy("report.description")}
          </p>
        </div>
        <Link
          href={`/parent/learners/${encodeURIComponent(learnerId)}/progress`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {copy("report.link")}
        </Link>
      </div>
    </Card>
  );
}

/* ── consent + signature (strict own-row binding — NEVER fallbackSignAll) ── */

function DecisionSection({
  learnerId,
  userId,
  versionId,
  version,
  me,
  signers,
  firstName,
  canonicalEnabled,
  onChanged,
}: {
  learnerId: string;
  userId: string;
  versionId: string;
  version?: api.IepVersionSummary;
  me: api.IepTeamMemberState;
  signers: IEPSigner[];
  firstName: string;
  canonicalEnabled: boolean;
  onChanged: (announcement: string) => void;
}) {
  const tReceipt = useTranslations("iep.familyNoticeReceipt");
  const versionDate = version ? formatDate(version.createdAt) : "";
  const decisionTitle = !version
    ? copy("consent.decision")
    : versionDate
      ? copy("consent.version", { number: version.versionNumber, date: versionDate })
      : copy("consent.versionOnly", { number: version.versionNumber });
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [declineOpen, setDeclineOpen] = React.useState(false);
  const [declineReason, setDeclineReason] = React.useState("");
  const [signFor, setSignFor] = React.useState<IEPSigner | null>(null);

  // Strict own-row identification: NEVER expose Sign on foreign rows when names
  // are missing or duplicated.
  const ownSignerRowId = identifyOwnSignerRowId(signers, userId, me);
  const unresolvedOwnSignature = me.signatureRequired && !me.signed && ownSignerRowId === null;

  const decideConsent = async (decision: "consented" | "consent_declined", reason?: string) => {
    setBusy(true);
    setError("");
    const res = await api.recordIepDecision(learnerId, { versionId, authority: "consent", decision, reason });
    setBusy(false);
    if (res.status === "success") {
      setDeclineOpen(false);
      setDeclineReason("");
      const msg =
        decision === "consented"
          ? copy("consent.accepted")
          : copy("consent.declined");
      toast(msg, { tone: "success" });
      onChanged(msg);
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Card className="rounded-lg border border-default bg-card" data-testid="parent-iep-decision-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-xl font-bold text-ink">{decisionTitle}</h2>
        {canonicalEnabled && (
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/consent`}
            className="text-xs font-bold text-action underline underline-offset-2"
          >
            {tReceipt("consentLink")}
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">
        {copy("consent.separate")}
      </p>

      {canonicalEnabled && <div className="my-3 flex flex-wrap gap-4 text-sm">
        <Link className="text-action underline" href={`/family/${encodeURIComponent(learnerId)}/signature`}>{tReceipt("signatureLink")}</Link>
        <Link className="text-action underline" href={`/family/${encodeURIComponent(learnerId)}/iep#family-notices-heading`}>{tReceipt("noticesLink")}</Link>
      </div>}

      {/* consent */}
      {me.canConsent && (
        <div className="mt-4 rounded-md border border-subtle bg-surface/50 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-[18px] text-action" aria-hidden />
            <span className="font-bold text-ink">{copy("consent.title")}</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
            {copy("consent.statement", { firstName })}
          </p>
          {me.consent === "consented" ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-900" role="status">
              <CheckCircle2 className="size-4" aria-hidden /> {copy("consent.consented")}
            </p>
          ) : me.consent === "declined" ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-bold text-rose-900" role="status">
              <XCircle className="size-4" aria-hidden /> {copy("consent.rejected")}
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void decideConsent("consented")}
                className={DECISION_BUTTON}
              >
                <Check className="size-4" aria-hidden /> {copy("consent.accept")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeclineOpen(true)}
                className={DECISION_BUTTON}
              >
                <XCircle className="size-4" aria-hidden /> {copy("consent.decline")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* signatures */}
      <div className="mt-4 rounded-md border border-subtle bg-surface/50 p-4">
        <div className="flex items-center gap-2">
          <PenLine className="size-[18px] text-action" aria-hidden />
          <span className="font-bold text-ink">{copy("sign.title")}</span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
          {copy("sign.version")}
        </p>

        {unresolvedOwnSignature && (
          <div
            role="alert"
            data-testid="parent-iep-signer-unmatched"
            className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950"
          >
            {copy("sign.unableToMatch")}
            {canonicalEnabled ? (
              <>
                {" "}{copy("sign.openLink")}{" "}
                <Link href={`/family/${encodeURIComponent(learnerId)}/signature`} className="underline">
                  {copy("sign.page")}
                </Link>
                .
              </>
            ) : (
              "."
            )}
          </div>
        )}

        <ul className="mt-3 flex flex-col gap-2">
          {signers.map((sg) => {
            const isOwnRow = ownSignerRowId !== null && sg.id === ownSignerRowId;
            return (
              <li
                key={sg.id}
                data-testid={`signer-row-${sg.id}`}
                className="flex flex-wrap items-center gap-3 rounded-md border border-subtle bg-card px-3.5 py-2.5"
              >
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                  style={{ background: sg.avatarColor }}
                  aria-hidden
                >
                  {sg.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-ink">
                    {sg.name}
                    {isOwnRow ? copy("sign.you") : ""}
                  </span>
                  <span className="block text-xs text-muted-strong">{sg.role}</span>
                </span>
                {sg.signed ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                    {copy("sign.signed")}{sg.date ? ` ${sg.date}` : ""}
                  </span>
                ) : isOwnRow ? (
                  <button
                    type="button"
                    data-testid={`sign-own-row-${sg.id}`}
                    onClick={() => {
                      setError("");
                      setSignFor(sg);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                  >
                    <PenLine className="size-4" aria-hidden /> {copy("sign.sign")}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-subtle bg-surface px-2.5 py-1 text-xs font-bold text-muted-strong">
                    <Circle className="size-3" aria-hidden /> {copy("sign.awaiting")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}

      <Modal
        open={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title={copy("consent.reasonTitle")}
        description={copy("consent.reasonDescription")}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeclineOpen(false)}
              className="min-h-[44px] flex-1 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              {copy("actions.cancel")}
            </button>
            <button
              type="button"
              disabled={busy || !declineReason.trim()}
              onClick={() => void decideConsent("consent_declined", declineReason.trim())}
              className={DECISION_BUTTON}
            >
              {copy("consent.record")}
            </button>
          </>
        }
      >
        <textarea
          rows={4}
          value={declineReason}
          onChange={(e) => setDeclineReason(e.target.value)}
          placeholder={copy("consent.reasonPlaceholder")}
          aria-label={copy("consent.reasonLabel")}
          className="w-full resize-y rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        />
        {error && <p role="alert" className="mt-2 text-sm font-bold text-rose-700">{error}</p>}
      </Modal>

      <SignDialog
        learnerId={learnerId}
        signer={signFor}
        onClose={() => setSignFor(null)}
        onSigned={() => {
          setSignFor(null);
          onChanged(copy("sign.recorded"));
        }}
      />
    </Card>
  );
}

function SignDialog({
  learnerId,
  signer,
  onClose,
  onSigned,
}: {
  learnerId: string;
  signer: IEPSigner | null;
  onClose: () => void;
  onSigned: () => void;
}) {
  const t = useTranslations("iep.familyNoticeReceipt");
  const { toast } = useToast();
  const [typedName, setTypedName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (signer) {
      setTypedName("");
      setError("");
    }
  }, [signer]);

  const submit = async () => {
    if (!signer || typedName.trim().length < 3) return;
    setBusy(true);
    setError("");
    const res = await api.captureIepSignature(learnerId, signer.id, typedName.trim(), t("signatureIntent"));
    setBusy(false);
    if (res.status === "success") {
      toast(copy("sign.recorded"), { tone: "success" });
      onSigned();
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Modal
      open={!!signer}
      onClose={onClose}
      title={copy("sign.confirm")}
      description={copy("sign.description")}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {copy("actions.cancel")}
          </button>
          <button
            type="button"
            disabled={busy || typedName.trim().length < 3}
            onClick={() => void submit()}
            className="min-h-[44px] flex-1 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {copy("sign.sign")}
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-2">{t("signatureIntent")}</p>
      <label className="mt-4 block text-xs font-bold text-ink-2" htmlFor="parent-sign-name">
        {copy("sign.name")}
      </label>
      <input
        id="parent-sign-name"
        value={typedName}
        onChange={(e) => setTypedName(e.target.value)}
        placeholder={copy("sign.placeholder")}
        className="mt-1.5 min-h-[44px] w-full rounded-md border border-default bg-card px-3.5 py-2 font-heading text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
      />
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
    </Modal>
  );
}

/* ── AI suggestion awaiting consent ────────────────────────────────────── */

function RecommendationConsentCard({
  rec,
  decider,
  onDecided,
}: {
  rec: api.IepRecommendationRecord;
  decider?: string;
  onDecided: (announcement: string) => void;
}) {
  const { toast } = useToast();
  const detail = useResult(() => api.getIepRecommendation(rec.id), [rec.id]);
  const [busy, setBusy] = React.useState<"approve" | "defer" | "reject" | null>(null);
  const [error, setError] = React.useState("");
  const [declining, setDeclining] = React.useState(false);
  const [note, setNote] = React.useState("");

  const [expanded, setExpanded] = React.useState(false);
  const listId = React.useId();
  const changes = React.useMemo(() => {
    const impact = detail.data?.impact;
    if (!impact?.current || !impact?.proposed) return [];
    return diffInWords(impact.current, impact.proposed, detail.data?.recommendation?.patch ?? rec.patch);
  }, [detail.data, rec.patch]);

  const previewLength = 6;
  const hasMore = changes.length > previewLength;
  const loading = detail.status === "loading" || detail.isFetching;
  const stale = detail.data?.impact?.stale;
  const unavailable = detail.status === "error" || changes.length === 0;
  const previewAvailable = !loading && !unavailable && !stale;
  // A parent can refuse even if the changes cannot be shown.
  const mustExpand = previewAvailable && hasMore && !expanded;
  const ready = previewAvailable && !mustExpand;

  const decide = async (decision: "approve" | "defer" | "reject", declineNote?: string) => {
    if (busy || (decision === "approve" && !ready)) return;
    if (decision === "reject" && (mustExpand || !declineNote?.trim())) return;
    setBusy(decision);
    setError("");
    const res = await api.decideIepRecommendation(rec.id, decision, declineNote);
    setBusy(null);
    if (res.status === "success") {
      const msg =
        decision === "approve"
          ? res.data?.applied
            ? copy("proposal.applied")
            : res.data?.awaiting?.length
              ? copy("proposal.waiting", { people: res.data.awaiting.join(", ") })
              : copy("proposal.approved")
          : decision === "defer"
            ? copy("proposal.deferred")
            : copy("proposal.rejected");
      toast(msg, { tone: "success" });
      onDecided(msg);
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Card className="rounded-lg border border-dashed border-default bg-card">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
          <Sparkles className="size-[18px] text-action" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wide text-ink">
            {copy("proposal.title")}
          </div>
          <h3 className="mt-0.5 font-heading text-lg font-bold text-ink">{rec.title}</h3>
          {decider && <p className="text-sm text-ink-2">{copy("proposal.decider", { name: decider })}</p>}
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{copy("proposal.reason")} {rec.rationale}</p>
          {rec.sufficiencyText && (
            <p className="mt-2 rounded-md border border-subtle bg-surface px-3.5 py-2 text-sm text-ink-2">
              {copy("proposal.evidence")} {rec.sufficiencyText}
            </p>
          )}
          {loading ? (
            <p role="status" className="mt-3 text-sm">{copy("proposal.loading")}</p>
          ) : stale || unavailable ? (
            <div className="mt-3 text-sm">
              <p role="alert">{copy(stale ? "proposal.stale" : "proposal.unavailable")}</p>
              <button type="button" onClick={detail.reload} className={DECISION_BUTTON}>
                {copy("actions.retry")}
              </button>
            </div>
          ) : (
            <div className="mt-2.5 rounded-md border border-subtle px-3.5 py-2.5">
              <h4 className="font-bold text-ink">{copy("proposal.changes", { count: changes.length })}</h4>
              <ol id={listId} className="mt-1.5 flex flex-col gap-2 text-sm text-ink-2">
                {changes.map((change, index) => (
                  <li key={change.key} hidden={!expanded && index >= previewLength} className="break-words">
                    <strong>{change.label}</strong>
                    <div>{copy("proposal.now")}: {change.from}</div>
                    <div>{copy("proposal.proposed")}: {change.to}</div>
                  </li>
                ))}
              </ol>
              {hasMore && (
                <>
                  {!expanded && <p className="mt-2 text-sm">{copy("proposal.expandHint")}</p>}
                  <button
                    type="button"
                    className="mt-2 min-h-[44px] rounded-md px-3 font-bold underline focus-visible:ring-2 focus-visible:ring-focus"
                    aria-controls={listId}
                    aria-expanded={expanded}
                    onClick={() => setExpanded((value) => !value)}
                  >
                    {expanded ? copy("proposal.showLess") : copy("proposal.showAll", { count: changes.length })}
                  </button>
                </>
              )}
            </div>
          )}

          {!declining ? (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy !== null || !ready}
                onClick={() => void decide("approve")}
                className={DECISION_BUTTON}
              >
                <Check className="size-4" aria-hidden /> {copy("proposal.approve")}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void decide("defer")}
                className={DECISION_BUTTON}
              >
                <MinusCircle className="size-4" aria-hidden /> {copy("proposal.defer")}
              </button>
              <button
                type="button"
                disabled={busy !== null || mustExpand}
                onClick={() => {
                  setError("");
                  setDeclining(true);
                }}
                className={DECISION_BUTTON}
              >
                <XCircle className="size-4" aria-hidden /> {copy("proposal.decline")}
              </button>
            </div>
          ) : (
            <div className="mt-3">
              <label className="block text-xs font-bold text-ink-2" htmlFor={`decline-note-${rec.id}`}>
                {copy("proposal.note")}
              </label>
              <textarea
                id={`decline-note-${rec.id}`}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1.5 w-full resize-y rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              />
              <div className="mt-2 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busy !== null || mustExpand || !note.trim()}
                  onClick={() => void decide("reject", note.trim())}
                  className={DECISION_BUTTON}
                >
                  {copy("proposal.sendDecline")}
                </button>
                <button
                  type="button"
                  onClick={() => setDeclining(false)}
                  className="min-h-[44px] rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface"
                >
                  {copy("actions.cancel")}
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

interface ParentChange {
  key: string;
  label: string;
  from: string;
  to: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fieldLabel(key: string) {
  return key.replace(/[_.]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

// Compare actual version contents, including additions and removals. Array rows such
// as goals need stable identity: removing row one must not relabel row two as edited.
// A row's own ID only matches rows. Describe linked records without exposing IDs.
function diffInWords(
  current: Record<string, unknown>,
  proposed: Record<string, unknown>,
  patch: unknown[] = [],
): ParentChange[] {
  const changes: ParentChange[] = [];
  const describe = (value: unknown) => {
    if (value == null || value === "") return copy("proposal.notListed");
    if (typeof value === "boolean") return copy(value ? "proposal.yes" : "proposal.no");
    return String(value);
  };
  const linkedField = (field: string) =>
    field === "id" || field === "evidenceRefs" || /(?:Id|_id)s?$/.test(field);
  const references = (value: unknown) => {
    if (value == null || value === "") return [];
    return Array.isArray(value) ? value : [value];
  };
  const compare = (before: unknown, after: unknown, path: string, label: string, linked = false) => {
    if (before === after) return;
    if (linked) {
      const existing = references(before);
      const next = references(after);
      if (JSON.stringify(existing) !== JSON.stringify(next)) {
        changes.push({
          key: path, label,
          from: copy("proposal.references", { count: existing.length }),
          to: existing.length === next.length
            ? copy("proposal.referencesChanged")
            : copy("proposal.references", { count: next.length }),
        });
      }
      return;
    }
    if (Array.isArray(before) || Array.isArray(after)) {
      const rows = (value: unknown) => new Map(
        (Array.isArray(value) ? value : []).map((row: unknown, index) => {
          const id = isRecord(row) && typeof row.id === "string" ? row.id : index;
          return [id, row] as const;
        }),
      );
      const a = rows(before);
      const b = rows(after);
      let index = 0;
      for (const id of new Set([...a.keys(), ...b.keys()])) {
        index++;
        const row = b.get(id) ?? a.get(id);
        const name = isRecord(row) && (row.domain || row.name || row.area || row.goalDomain);
        const heading = typeof name === "string" ? name : index;
        compare(a.get(id), b.get(id), `${path}/${index}`, `${label} · ${heading}`);
      }
      return;
    }
    if (isRecord(before) || isRecord(after)) {
      const a = isRecord(before) ? before : {};
      const b = isRecord(after) ? after : {};
      for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (field === "id") continue;
        const key = `${path}/${field}`;
        const name = label ? `${label} · ${fieldLabel(field)}` : fieldLabel(field);
        compare(a[field], b[field], key, name, linkedField(field));
      }
      return;
    }
    if (describe(before) !== describe(after)) {
      changes.push({ key: path, label, from: describe(before), to: describe(after) });
    }
  };
  compare(current, proposed, "", "");
  // Profile-only operations are deliberately absent from the IEP document preview.
  // The patch supplies the proposed value only, never the current profile setting.
  for (const [index, op] of patch.entries()) {
    if (!isRecord(op) || (op.op !== "profile_cell" && op.op !== "access_plan_directive")) continue;
    const fields = [op.cell, op.key].filter((v): v is string => typeof v === "string" && v !== "");
    const label = `${copy("proposal.profile")} · ${fieldLabel(fields.join(" · "))}`;
    const first = changes.length;
    compare(undefined, op.to, `profile/${index}`, label, fields.some(linkedField));
    for (let i = first; i < changes.length; i++) changes[i].from = copy("proposal.unknown");
  }
  return changes;
}

/* ── version history + popup-safe downloads ──────────────────────────────── */

function VersionHistorySection({
  learnerId,
  versionsResult,
  lifecycleState,
  onAnnounce,
}: {
  learnerId: string;
  versionsResult: ReturnType<typeof useResult<api.IepVersionSummary[]>>;
  lifecycleState: string;
  onAnnounce: (msg: string) => void;
}) {
  const { toast } = useToast();
  const [exporting, setExporting] = React.useState(false);
  const [readyDownloadUrl, setReadyDownloadUrl] = React.useState<string | null>(null);

  const exportPlan = async () => {
    setExporting(true);
    setReadyDownloadUrl(null);
    const res = await api.exportIep(learnerId);
    setExporting(false);
    if (res.status === "success" && res.data?.url) {
      const url = apiUrl(res.data.url);
      setReadyDownloadUrl(url);
      const win = window.open(url, "_blank", "noopener,noreferrer");
      if (!win) {
        onAnnounce(copy("versions.blocked"));
      } else {
        onAnnounce(copy("versions.opened"));
      }
    } else {
      toast(friendlyError(res.error?.message), { tone: "error" });
    }
  };

  const versions = versionsResult.status === "success" ? (versionsResult.data ?? []) : [];

  return (
    <Card className="rounded-lg border border-default bg-card" id="versions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-bold text-ink">{copy("versions.title")}</h2>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void exportPlan()}
          data-testid="parent-iep-download-plan"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          <Download className="size-4 text-action" aria-hidden />
          {exporting ? copy("versions.preparing") : copy("versions.download")}
        </button>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        {copy("versions.description")}
      </p>

      {readyDownloadUrl && (
        <p role="status" className="mt-2.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950">
          {copy("versions.ready")}{" "}
          <a href={readyDownloadUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">
            {copy("versions.exported")}
          </a>
        </p>
      )}

      {versionsResult.status === "loading" && <p className="mt-3 text-sm text-muted">{copy("versions.loading")}</p>}
      {versionsResult.status === "error" && (
        <div role="alert" className="mt-3 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>{copy("versions.loadFailed")}</span>
          <button
            type="button"
            onClick={versionsResult.reload}
            className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink"
          >
            {copy("actions.retry")}
          </button>
        </div>
      )}
      {versionsResult.status === "success" && versions.length === 0 && (
        <p className="mt-3 text-sm text-muted">{copy("versions.empty")}</p>
      )}
      {versionsResult.status === "success" && versions.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {versions.map((v) => {
            const isArchived = lifecycleState === "archived" && !v.supersededAt;
            const isActive = Boolean(v.activatedAt) && !v.supersededAt && lifecycleState !== "archived";
            const isSuperseded = Boolean(v.supersededAt);
            const isProposed = !v.activatedAt && !v.supersededAt;
            return (
              <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-md border border-subtle px-3.5 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
                  <FileText className="size-4 text-action" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{copy("versions.number", { number: v.versionNumber })}</span>
                    <span className="text-xs font-semibold text-muted-strong">
                      {v.createdByKind === "ai" ? copy("versions.ai") : copy("versions.human")} · {formatDate(v.createdAt)}
                    </span>
                    {isActive && (
                      <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900">
                        {copy("versions.active")}
                      </span>
                    )}
                    {isProposed && (
                      <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-950">
                        {copy("versions.proposed")}
                      </span>
                    )}
                    {isSuperseded && (
                      <span className="rounded-md border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2">
                        {copy("versions.superseded")}
                      </span>
                    )}
                    {isArchived && (
                      <span className="rounded-md border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2">
                        {copy("versions.archived")}
                      </span>
                    )}
                  </span>
                  {v.changeSummary && <span className="mt-0.5 block text-sm text-muted-strong">{v.changeSummary}</span>}
                </span>
                {v.hasArtifact && (
                  <a
                    href={apiUrl(api.iepArtifactUrl(learnerId, v.id))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3.5 text-xs font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                  >
                    <Download className="size-3.5" aria-hidden /> {copy("versions.signed")}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ── updates feed (independent loading/error/empty states) ───────────────── */

function UpdatesFeed({
  learnerId,
  notifsResult,
}: {
  learnerId: string;
  notifsResult: ReturnType<typeof useResult<api.IepNotification[]>>;
}) {
  const notifications = notifsResult.status === "success" ? (notifsResult.data ?? []) : [];
  const mine = notifications.filter((n) => !n.learnerId || n.learnerId === learnerId);
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());

  const marked = React.useRef(new Set<string>());
  React.useEffect(() => {
    for (const n of mine) {
      if (!n.readAt && !marked.current.has(n.id)) {
        marked.current.add(n.id);
        void api.markIepNotificationRead(n.id).then((res) => {
          if (res.status === "success") setReadIds((prev) => new Set(prev).add(n.id));
          else marked.current.delete(n.id);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifsResult.data]);

  return (
    <Card className="rounded-lg border border-default bg-card">
      <div className="flex items-center gap-2">
        <Bell className="size-4 text-action" aria-hidden />
        <h2 className="font-heading text-base font-bold text-ink">{copy("updates.title")}</h2>
      </div>
      {notifsResult.status === "loading" && <p className="mt-2 text-xs text-muted">{copy("updates.loading")}</p>}
      {notifsResult.status === "error" && (
        <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>{copy("updates.failed")}</span>
          <button type="button" onClick={notifsResult.reload} className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink">
            {copy("actions.retry")}
          </button>
        </div>
      )}
      {notifsResult.status === "success" && mine.length === 0 && (
        <p className="mt-2 text-xs text-muted">{copy("updates.empty")}</p>
      )}
      {notifsResult.status === "success" && mine.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {mine.map((n) => {
            const unread = !n.readAt && !readIds.has(n.id);
            return (
              <li
                key={n.id}
                className={cn(
                  "rounded-md border px-3 py-2.5",
                  unread ? "border-default bg-surface" : "border-subtle",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-ink">{n.subject}</span>
                  {unread && (
                    <span className="rounded-md border border-default bg-card px-1.5 py-0.5 text-xs font-bold text-ink">
                      {copy("updates.new")}
                    </span>
                  )}
                  <span className="ml-auto text-xs text-muted-strong">{formatDate(n.createdAt)}</span>
                </div>
                {n.body && <p className="mt-1 text-xs leading-relaxed text-ink-2">{n.body}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
