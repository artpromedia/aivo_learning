"use client";

/**
 * ParentIepReview — the accessible, plain-language parent Living IEP work
 * surface (`/parent/learners/[learnerId]/iep`).
 *
 * Design & governance invariants:
 *  - White IEP canvas, white/neutral cards, thin borders, dark Aivo ink,
 *    Manrope headings + DM Sans body. Violet (`bg-action`) is reserved strictly
 *    for the primary next action, focus rings, and small accents.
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
import { useTranslations } from "next-intl";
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
import { WritingAssistPanel } from "@/components/iep/WritingAssistPanel";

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
    label: "Gathering evidence",
    glyph: "◔",
    tone: "info",
    note: "The team is gathering assessments, observations, and family input. Aivo drafts nothing until the evidence is complete.",
  },
  ready_for_generation: {
    label: "Ready to draft",
    glyph: "◔",
    tone: "info",
    note: "Evidence collection is complete. The team can prepare the initial draft next — nothing is final without you.",
  },
  generating: {
    label: "Draft in progress",
    glyph: "◔",
    tone: "info",
    note: "A draft is being assembled from the collected evidence. The human IEP team reviews every word before anything is proposed.",
  },
  generation_failed: {
    label: "Draft needs team attention",
    glyph: "⚠",
    tone: "danger",
    note: "Draft generation did not finish and the school team has been notified. No data was lost, nothing was decided, and you can still send family input.",
  },
  draft: {
    label: "Draft in preparation",
    glyph: "✎",
    tone: "info",
    note: "A draft has been prepared for the team to review and edit. Nothing becomes final without team review and your decision.",
  },
  team_review: {
    label: "Team review",
    glyph: "◔",
    tone: "info",
    note: "The IEP team is reading and discussing the draft. You can review each section, leave a section comment, or send a tracked request.",
  },
  changes_requested: {
    label: "Changes requested",
    glyph: "✋",
    tone: "warn",
    note: "A change was requested and the draft is being revised. The plan cannot be activated until open requests are resolved.",
  },
  approval_pending: {
    label: "Waiting on approvals & consent",
    glyph: "✋",
    tone: "warn",
    note: "The team finished reviewing this version. It is waiting on required approvals and your consent — only the decision holder can consent.",
  },
  signature_pending: {
    label: "Waiting on signatures",
    glyph: "✎",
    tone: "warn",
    note: "Read this exact version, then give or decline consent and sign your own line when ready. Signing is voluntary — you can request changes instead.",
  },
  approved: {
    label: "Approved — pending activation",
    glyph: "✓",
    tone: "info",
    note: "Required approvals, consent, and signatures are recorded. The plan is awaiting formal activation and is not yet marked active.",
  },
  active: {
    label: "Active plan",
    glyph: "●",
    tone: "success",
    note: "This IEP is currently active. Any proposed change comes back to the team and to you before anything changes.",
  },
  amendment_proposed: {
    label: "Active plan · Amendment proposed",
    glyph: "◔",
    tone: "warn",
    note: "An update to the active plan has been proposed. Your current active plan stays in effect while the proposed amendment is reviewed.",
    keepsActivePlanVisible: true,
  },
  amendment_review: {
    label: "Active plan · Amendment under review",
    glyph: "◔",
    tone: "warn",
    note: "The team is reviewing a proposed amendment. Your current active plan remains unchanged until review, consent, and signatures finish.",
    keepsActivePlanVisible: true,
  },
  superseded: {
    label: "Superseded (historical)",
    glyph: "▣",
    tone: "neutral",
    note: "A newer signed plan has replaced this version. This historical record is preserved below for reference.",
  },
  archived: {
    label: "Archived (historical)",
    glyph: "▣",
    tone: "neutral",
    note: "This IEP record is archived and no longer active. Its full history is preserved below.",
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
  { key: "goals", label: "Goals and progress measurement" },
  { key: "accommodations", label: "Supports and accommodations" },
  { key: "services", label: "Services and schedule" },
  { key: "plaafp", label: "Strengths, needs, and present performance" },
  { key: "meetings", label: "Meetings and versions" },
  { key: "overview", label: "Another part of the plan" },
];

const REQUEST_TOPICS: Array<{ key: FamilyRequestTopic; label: string }> = [
  { key: "child", label: "Strengths, concerns, or home observation" },
  { key: "goal", label: "Goal or how progress is measured" },
  { key: "support", label: "Supports or accommodations" },
  { key: "service", label: "Services or schedule" },
  { key: "meeting", label: "Meeting question or agenda" },
  { key: "other", label: "General question for the IEP team" },
];

const DRAFT_KINDS: Array<{ key: FamilyDraftKind; label: string }> = [
  { key: "strength", label: "Strength or interest" },
  { key: "concern", label: "Concern or barrier" },
  { key: "question", label: "Question for the school team" },
  { key: "meeting_note", label: "Meeting preparation note" },
];

const REQUEST_STATE_META: Record<string, { glyph: string; label: string; cls: string }> = {
  submitted: { glyph: "◔", label: "Received", cls: "border-sky-300 bg-sky-50 text-sky-900" },
  acknowledged: { glyph: "◔", label: "Received by team", cls: "border-sky-300 bg-sky-50 text-sky-900" },
  in_review: { glyph: "◔", label: "Under review", cls: "border-amber-300 bg-amber-50 text-amber-950" },
  responded: { glyph: "✓", label: "Responded", cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  closed: { glyph: "▣", label: "Closed", cls: "border-default bg-surface text-ink-2" },
  withdrawn: { glyph: "–", label: "Withdrawn", cls: "border-default bg-surface text-ink-2" },
};

const COMMENT_STATUS: Record<string, { glyph: string; label: string; cls: string }> = {
  open: { glyph: "✋", label: "Open — blocks activation until resolved", cls: "border-amber-300 bg-amber-50 text-amber-950" },
  resolved: { glyph: "✓", label: "Resolved", cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  accepted: { glyph: "✓", label: "Accepted", cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  rejected: { glyph: "✕", label: "Not adopted", cls: "border-rose-300 bg-rose-50 text-rose-900" },
  withdrawn: { glyph: "–", label: "Withdrawn", cls: "border-default bg-surface text-ink-2" },
};

function friendlyError(message: string | undefined): string {
  const code = (message ?? "").split(":")[0].trim();
  switch (code) {
    case "signature_must_be_own":
      return "That signature line belongs to another team member — you can only sign your own line.";
    case "no_version_to_sign":
      return "There is no finished version to sign yet. You'll be notified when it's ready.";
    case "not_team_member":
      return "You're not listed on this IEP team yet. Ask the case manager to verify the team roster.";
    case "no_consent_authority":
      return "Only the current parent or decision holder of record can give consent for this plan.";
    case "version_not_found":
      return "This plan changed since the page loaded. Reload and try again.";
    case "no_iep_plan":
      return "No school IEP plan is on file yet. You can save a private family draft below until the school opens one.";
    default:
      return message || "That didn't go through. Your draft was kept — try again.";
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
}: {
  learnerId: string;
  userId: string;
  canonicalEnabled?: boolean;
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

  if (living.status === "loading") return <Loading label="Loading IEP workspace…" />;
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
          largeText && "iep-large-text text-[1.125rem] leading-relaxed [&_.text-sm]:text-[1.0625rem] [&_.text-xs]:text-[0.9375rem]",
        )}
        data-testid="parent-iep-workspace"
        data-text-scale={largeText ? "large" : "default"}
      >
        <span aria-live="polite" role="status" className="sr-only">{announce}</span>
        <header className="rounded-lg border border-default bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold", TONE_BADGE.neutral)}>
                  <span aria-hidden>○</span> No school IEP on file yet
                </span>
              </div>
              <h1 className="mt-2 font-heading text-2xl font-bold text-ink">Your child&rsquo;s IEP</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-2">
                There is no school-maintained IEP on file yet. You can capture strengths, concerns, or meeting questions privately below — school staff cannot read your private drafts unless you explicitly share them once a school plan exists.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              data-testid="iep-larger-text-toggle"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              <Type className="size-4" aria-hidden /> {largeText ? "Standard text" : "Larger text"}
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
        label: "Team status unavailable",
        glyph: "⚠",
        tone: "warn",
        note: "We could not load live team and approval status right now. You can still read the plan below and retry team status.",
      }
    : teamLoading
      ? {
          label: "Checking team status…",
          glyph: "◔",
          tone: "neutral",
          note: "Checking the current review stage and team approval status.",
        }
      : LIFECYCLE_STAGE[lifecycleState] ?? {
          label: lifecycleState ? lifecycleState.replace(/_/g, " ") : "Status unavailable",
          glyph: "○",
          tone: "neutral",
          note: "The IEP team maintains this record. You can review the plan and send input below.",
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
    ? "Review & record your decision"
    : "Send input to the IEP team";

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
        largeText && "iep-large-text text-[1.125rem] leading-relaxed [&_.text-sm]:text-[1.0625rem] [&_.text-xs]:text-[0.9375rem]",
      )}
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
                  ● Current active plan remains in effect
                </span>
              )}
              {iep.schoolYear && (
                <span className="text-xs font-semibold text-muted-strong">School year {iep.schoolYear}</span>
              )}
            </div>

            <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{firstName}&rsquo;s IEP</h1>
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
              <Type className="size-4" aria-hidden /> {largeText ? "Standard text" : "Larger text"}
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
              <p className="font-bold">Team approval and lifecycle status could not be loaded.</p>
              <p className="mt-0.5 text-xs">
                Consent and signature actions are paused until live status is confirmed. You can still read the plan below or retry.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={team.reload}
            data-testid="parent-iep-team-retry"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-amber-400 bg-card px-3.5 text-xs font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <RefreshCw className="size-3.5" aria-hidden /> Retry team status
          </button>
        </div>
      )}

      {/* ── Two-column responsive workspace: main work column + secondary context column ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] lg:items-start">
        {/* MAIN WORK COLUMN */}
        <div className="min-w-0 space-y-5">
          {/* 1. MY NEXT STEP (always BEFORE the plan outline) */}
          <section
            ref={nextStepRef}
            tabIndex={-1}
            aria-labelledby="my-next-step-heading"
            data-testid="parent-iep-next-step"
            className="space-y-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {consentRecs.length > 0 && (
              <div aria-label="Suggestions that need your decision" className="space-y-3">
                {consentRecs.map((r) => (
                  <RecommendationConsentCard
                    key={r.id}
                    rec={r}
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
              Strengths, needs &amp; present performance
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              What current assessments and classroom observations show about {firstName}&rsquo;s academic and functional performance.
            </p>
            {iep.plaafp.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                No present-performance narrative is recorded yet. You can share what you see at home in &ldquo;My next step&rdquo; above.
              </p>
            ) : (
              <div className="mt-3.5 space-y-3">
                {iep.plaafp.map((area) => (
                  <div key={area.id} className="rounded-md border border-subtle bg-surface/40 p-4">
                    <div className="font-bold text-ink">{area.area}</div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-2">{area.text}</p>
                    {area.evidence.length > 0 && (
                      <div className="mt-2 text-xs text-muted-strong">
                        <span className="font-bold text-ink">Linked evidence: </span>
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
            <h2 className="font-heading text-xl font-bold text-ink">Goals &amp; how progress is measured</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Each goal states where {firstName} starts, where the plan aims, how progress is checked, and how often updates are shared.
            </p>
            {iep.goals.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                No goals are written yet. They will appear here once the team prepares a draft.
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
                      Starting point: <strong className="text-ink">{g.baseline || "not recorded yet"}</strong> · Target:{" "}
                      <strong className="text-ink">{g.target || "not recorded yet"}</strong>
                    </p>
                    <p className="mt-2 inline-block rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900">
                      Measured by {g.measure || "the team's progress checks"}
                      {g.probes ? ` — checked ${g.probes.toLowerCase()}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 2c. Supports & accommodations */}
          <Card className="rounded-lg border border-default bg-card" id="supports">
            <h2 className="font-heading text-xl font-bold text-ink">Supports &amp; accommodations</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Supports change <em>how</em> {firstName} accesses learning — not what {firstName} is expected to learn.
            </p>
            {iep.accommodations.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No supports or accommodations are listed yet.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {iep.accommodations.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5 rounded-md border border-subtle bg-surface/50 px-3.5 py-3">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                    <span className="text-sm leading-relaxed text-ink-2">
                      <strong className="text-ink">{a.name}</strong>
                      {a.detail ? ` — ${a.detail}` : ""}
                      {!a.enabled && <span className="ml-1.5 text-xs font-bold text-muted-strong">(currently paused)</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* 2d. Services & schedule */}
          <Card className="rounded-lg border border-default bg-card" id="services">
            <h2 className="font-heading text-xl font-bold text-ink">Services &amp; schedule</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Dedicated services {firstName} receives, how often they happen, where they happen, and who provides them.
            </p>
            {iep.services.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No services are listed yet.</p>
            ) : (
              <div
                className="mt-3 overflow-x-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                tabIndex={0}
                role="region"
                aria-label="Services and schedule"
              >
                <table className="w-full min-w-[480px] text-left">
                  <thead>
                    <tr className="border-b border-default text-xs font-bold uppercase tracking-wide text-muted-strong">
                      <th scope="col" className="pb-2 pr-3">Service</th>
                      <th scope="col" className="pb-2 pr-3">Frequency</th>
                      <th scope="col" className="pb-2 pr-3">Setting</th>
                      <th scope="col" className="pb-2">Provided by</th>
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
            <h2 className="font-heading text-xl font-bold text-ink">Meetings</h2>
            {iep.meetings.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No meetings are scheduled yet. You will be invited to every IEP meeting.</p>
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
        <aside className="min-w-0 space-y-4" aria-label="Plan status, dates, and recent activity">
          <Card className="rounded-lg border border-default bg-card">
            <h2 className="font-heading text-base font-bold text-ink">Plan details &amp; key dates</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2 border-b border-subtle pb-2">
                <dt className="text-muted-strong">Current stage</dt>
                <dd className="text-right font-bold text-ink">{stageInfo.label}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-subtle pb-2">
                <dt className="text-muted-strong">Case manager</dt>
                <dd className="text-right font-semibold text-ink">{iep.caseManager || "Not assigned yet"}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-subtle pb-2">
                <dt className="text-muted-strong">Next annual review</dt>
                <dd className="text-right font-semibold text-ink">{iep.nextReview || "Not scheduled"}</dd>
              </div>
              {iep.lastAutoUpdate?.at && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-strong">Last record update</dt>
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
                <span>Open full IEP document for {firstName}</span>
                <ExternalLink className="size-4 shrink-0 text-action" aria-hidden />
              </Link>
              {canonicalEnabled && (
                <Link
                  href={`/family/${encodeURIComponent(learnerId)}`}
                  data-testid="parent-iep-family-hub-link"
                  className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-md border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                >
                  <span>Open family consent &amp; request hub</span>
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
    ? `IEP team (routed to case manager ${caseManagerName})`
    : "School IEP team (unassigned until a case manager is named)";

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
        const msg = `Sent to the IEP team (reference ${res.data.request.reference}).`;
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
        "Tracked pre-version requests require the canonical IEP workspace. Your text was kept — contact your case manager or wait until a draft version is opened.",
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
      const msg = "Your request was logged on this version for the IEP team.";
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
      const msg = "Your section comment was added to this version.";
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
            My next step — share input with the IEP team
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">
            Add an observation from home, ask a question, or request a change for {firstName}. Sending a request does not change the plan on its own — it goes to the school team for a tracked response.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <label htmlFor={`family-request-topic-${learnerId}`} className="block text-xs font-bold text-ink-2">
            What is this about?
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
            Your observation, question, or requested change
          </label>
          <textarea
            ref={requestTextareaRef}
            id={`family-request-body-${learnerId}`}
            rows={4}
            value={concern}
            onChange={(e) => setConcern(e.target.value)}
            placeholder="Share what you see at home, ask how a support works, or explain what you'd like the team to review…"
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
            <p className="font-bold">Sent to the IEP team · Reference {requestReceipt.reference}</p>
            <p className="mt-0.5 text-xs">
              {requestReceipt.routed
                ? "Routed to the plan's case manager. You will see updates and replies in your tracked requests below."
                : "Received and logged for the school team (no case manager assigned yet — school staff will route it)."}{" "}
              Recorded {formatDate(requestReceipt.createdAt)}.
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
            {sendingRequest ? "Sending…" : "Send to the IEP team"}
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
              Add a section comment on this version
            </button>
          )}
        </div>
      </div>

      {/* Tracked family requests history (distinct from section comments) */}
      {canonicalEnabled && (
        <div className="mt-5 border-t border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-base font-bold text-ink">Tracked requests to the IEP team</h3>
            <span className="text-xs font-semibold text-muted-strong">Needs a school team response</span>
          </div>

          {requestsResult.status === "loading" && <p className="mt-2 text-xs text-muted">Loading tracked requests…</p>}
          {requestsResult.status === "error" && !isCanonicalNotEnabled(requestsResult.error) && (
            <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <span>Could not load your tracked requests.</span>
              <button
                type="button"
                onClick={requestsResult.reload}
                className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink"
              >
                Retry
              </button>
            </div>
          )}
          {requestsResult.status === "success" && requests.length === 0 && (
            <p className="mt-2 text-sm text-muted">No tracked requests sent yet.</p>
          )}
          {requestsResult.status === "success" && requests.length > 0 && (
            <ul className="mt-2.5 space-y-2" aria-label="Tracked requests to the IEP team">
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
                      {req.routed ? "Routed to case manager" : "Unassigned — awaiting school routing"} · Sent {formatDate(req.createdAt)}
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
          <h3 className="font-heading text-base font-bold text-ink">Section comments on this version</h3>
          <span className="text-xs font-semibold text-muted-strong">Bound to a specific plan section</span>
        </div>
        {commentsResult.status === "loading" && <p className="mt-2 text-xs text-muted">Loading section comments…</p>}
        {commentsResult.status === "error" && (
          <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <span>Could not load section comments.</span>
            <button
              type="button"
              onClick={commentsResult.reload}
              className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink"
            >
              Retry
            </button>
          </div>
        )}
        {commentsResult.status === "success" && mySectionComments.length === 0 && (
          <p className="mt-2 text-sm text-muted">No section comments recorded on this version yet.</p>
        )}
        {commentsResult.status === "success" && mySectionComments.length > 0 && (
          <ul className="mt-2.5 flex flex-col gap-2" aria-label="Your section comments">
            {mySectionComments.map((c) => {
              const st = COMMENT_STATUS[c.status] ?? COMMENT_STATUS.open;
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-subtle px-3.5 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-relaxed text-ink-2">{c.body}</span>
                    <span className="mt-0.5 block text-xs text-muted-strong">
                      Section: {CHANGE_SECTIONS.find((s) => s.key === c.sectionKey)?.label ?? c.sectionKey} · {formatDate(c.createdAt)}
                    </span>
                    {c.resolutionNote && (
                      <span className="mt-1 block text-sm text-ink">Team response: {c.resolutionNote}</span>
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
        title="Add a section comment on this version"
        description="This comment attaches to one section of the current draft version. Open comments hold activation until the team resolves them."
        footer={
          <>
            <button
              type="button"
              onClick={() => setCommentOpen(false)}
              className="min-h-[44px] flex-1 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={commentBusy || !commentBody.trim()}
              onClick={() => void sendSectionComment()}
              className="min-h-[44px] flex-1 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              {commentBusy ? "Saving…" : "Save section comment"}
            </button>
          </>
        }
      >
        <label className="block text-xs font-bold text-ink-2" htmlFor="change-section">
          Which section?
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
          Your section comment
        </label>
        <textarea
          ref={commentTextareaRef}
          id="change-body"
          rows={4}
          value={commentBody}
          onChange={(e) => setCommentBody(e.target.value)}
          placeholder="Describe what you would like revised in this section…"
          className="mt-1.5 w-full resize-y rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        />
        {canonicalEnabled && (
          <WritingAssistPanel
            learnerId={learnerId}
            purpose="change_request"
            recipientLabel="IEP team (section comment on this draft version)"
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
      setError("Server-saved private drafts require the canonical IEP workspace to be enabled for your account.");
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
      const msg = "Saved to your private family drafts. School staff cannot see it until you choose to share it.";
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
      onAnnounce("Private family draft deleted.");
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
      const msg = `Shared with the IEP team as tracked request ${res.data.reference}.`;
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
          <h2 className="font-heading text-lg font-bold text-ink">Private family notes &amp; meeting prep</h2>
        </div>
        <span className="rounded-md border border-default bg-surface px-2.5 py-0.5 text-xs font-bold text-ink-2">
          Private to you · Not visible to school staff
        </span>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">
        Capture strengths, concerns, or questions in your own words. Only your account can read or delete these notes; you can explicitly share a note once an eligible school IEP exists.
      </p>

      <div className="mt-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`draft-kind-${learnerId}`} className="block text-xs font-bold text-ink-2">
              Note type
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
              Short title (optional)
            </label>
            <input
              id={`draft-title-${learnerId}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Math homework with visual strips"
              className="mt-1 min-h-[44px] w-full rounded-md border border-default bg-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`draft-body-${learnerId}`} className="block text-xs font-bold text-ink-2">
            Your private note
          </label>
          <textarea
            ref={bodyRef}
            id={`draft-body-${learnerId}`}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write what you notice at home, what helps, or questions for your child's next meeting…"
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
              recipientLabel="Private to your family account (not shared with school staff)"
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
          {busy ? "Saving…" : "Save private draft"}
        </button>
      </div>

      {draftsResult.status === "error" && !isCanonicalNotEnabled(draftsResult.error) && (
        <div role="alert" className="mt-4 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>Could not load your saved private drafts.</span>
          <button type="button" onClick={draftsResult.reload} className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink">
            Retry
          </button>
        </div>
      )}

      {draftsResult.status === "success" && drafts.length > 0 && (
        <ul className="mt-4 space-y-2.5 border-t border-subtle pt-4" aria-label="Your saved private drafts">
          {drafts.map((d) => (
            <li key={d.id} className="rounded-md border border-subtle bg-surface/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-ink">
                  {d.title || DRAFT_KINDS.find((k) => k.key === d.kind)?.label || d.kind}
                </div>
                <span className="rounded-md border border-default bg-card px-2 py-0.5 text-xs font-semibold text-muted-strong">
                  {d.sharedAt ? `Shared ${formatDate(d.sharedAt)}` : "Private (unshared)"}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-2">{d.body}</p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-strong">
                <span>Saved {formatDate(d.updatedAt)} · Kept until {formatDate(d.retentionUntil)}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {hasSchoolPlan && !d.sharedRequestId && (
                    <button
                      type="button"
                      disabled={sharingId === d.id}
                      onClick={() => void shareDraft(d)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-default bg-card px-3 font-bold text-action hover:bg-surface"
                    >
                      <Send className="size-3.5" aria-hidden />
                      {sharingId === d.id ? "Sharing…" : "Share with IEP team"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void removeDraft(d.id)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-default bg-card px-3 font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden /> Delete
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
            Family subscription reports (separate from school IEP)
          </div>
          <p className="mt-1 text-sm text-ink-2">
            Family progress reports and recommendations depend on your family plan (Free, Pro monthly, or Premium weekly) and are separate from your school-maintained IEP record and your right to participate in a school IEP.
          </p>
        </div>
        <Link
          href={`/parent/learners/${encodeURIComponent(learnerId)}/progress`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          View family progress reports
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
  me,
  signers,
  firstName,
  canonicalEnabled,
  onChanged,
}: {
  learnerId: string;
  userId: string;
  versionId: string;
  me: api.IepTeamMemberState;
  signers: IEPSigner[];
  firstName: string;
  canonicalEnabled: boolean;
  onChanged: (announcement: string) => void;
}) {
  const tReceipt = useTranslations("iep.familyNoticeReceipt");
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
          ? "Your consent is recorded for this version."
          : "Your decision not to consent is recorded with your reason.";
      toast(msg, { tone: "success" });
      onChanged(msg);
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Card className="rounded-lg border border-default bg-card" data-testid="parent-iep-decision-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-xl font-bold text-ink">Your decision for version {versionId.slice(0, 8)}</h2>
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
        Reviewing, consenting, and signing are separate decisions. You can take your time, and no one else can sign your line.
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
            <span className="font-bold text-ink">Consent</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
            Consent is your legal permission for the services in this version. Only the current decision holder can give it, and you can withdraw it in writing at any time. Declining keeps {firstName}&rsquo;s current services in place while the team follows up.
          </p>
          {me.consent === "consented" ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-900" role="status">
              <CheckCircle2 className="size-4" aria-hidden /> You gave consent for this version.
            </p>
          ) : me.consent === "declined" ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-bold text-rose-900" role="status">
              <XCircle className="size-4" aria-hidden /> You declined consent for this version. The team will follow up with you.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void decideConsent("consented")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-5 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                <Check className="size-4" aria-hidden /> I consent
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeclineOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rose-300 bg-card px-5 text-sm font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
              >
                <XCircle className="size-4" aria-hidden /> I do not consent
              </button>
            </div>
          )}
        </div>
      )}

      {/* signatures */}
      <div className="mt-4 rounded-md border border-subtle bg-surface/50 p-4">
        <div className="flex items-center gap-2">
          <PenLine className="size-[18px] text-action" aria-hidden />
          <span className="font-bold text-ink">Signatures</span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
          Your signature is bound to this exact version. If the plan changes, open signatures are voided and everyone signs the new version.
        </p>

        {unresolvedOwnSignature && (
          <div
            role="alert"
            data-testid="parent-iep-signer-unmatched"
            className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950"
          >
            Your signature line could not be uniquely matched to your verified account on this roster. To prevent signing another member&rsquo;s line, signing is withheld here — ask the case manager to verify your roster entry
            {canonicalEnabled ? (
              <>
                {" "}or open the{" "}
                <Link href={`/family/${encodeURIComponent(learnerId)}/signature`} className="underline">
                  canonical signature page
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
                    {isOwnRow ? " (you)" : ""}
                  </span>
                  <span className="block text-xs text-muted-strong">{sg.role}</span>
                </span>
                {sg.signed ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                    ✓ Signed{sg.date ? ` ${sg.date}` : ""}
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
                    <PenLine className="size-4" aria-hidden /> Sign my line
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-subtle bg-surface px-2.5 py-1 text-xs font-bold text-muted-strong">
                    <Circle className="size-3" aria-hidden /> Awaiting their signature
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
        title="Tell the team why you do not consent"
        description="Your reason goes to the team with your decision. Declining does not stop current services — it opens the conversation."
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeclineOpen(false)}
              className="min-h-[44px] flex-1 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !declineReason.trim()}
              onClick={() => void decideConsent("consent_declined", declineReason.trim())}
              className="min-h-[44px] flex-1 rounded-md bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
            >
              Record my decision
            </button>
          </>
        }
      >
        <textarea
          rows={4}
          value={declineReason}
          onChange={(e) => setDeclineReason(e.target.value)}
          placeholder="What in the plan doesn't work for your child?"
          aria-label="Reason you do not consent"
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
          onChanged("Your signature is recorded.");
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
      toast("Your signature is recorded.", { tone: "success" });
      onSigned();
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Modal
      open={!!signer}
      onClose={onClose}
      title="Confirm & sign your line"
      description="Read what signing means. Take your time — you can close this and decide later."
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || typedName.trim().length < 3}
            onClick={() => void submit()}
            className="min-h-[44px] flex-1 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            Sign my line
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-2">{t("signatureIntent")}</p>
      <label className="mt-4 block text-xs font-bold text-ink-2" htmlFor="parent-sign-name">
        Type your full name as your signature
      </label>
      <input
        id="parent-sign-name"
        value={typedName}
        onChange={(e) => setTypedName(e.target.value)}
        placeholder="Your full legal name"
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

/* ── AIVO suggestion awaiting consent ────────────────────────────────────── */

function RecommendationConsentCard({
  rec,
  onDecided,
}: {
  rec: api.IepRecommendationRecord;
  onDecided: (announcement: string) => void;
}) {
  const { toast } = useToast();
  const detail = useResult(() => api.getIepRecommendation(rec.id), [rec.id]);
  const [busy, setBusy] = React.useState<"approve" | "defer" | "reject" | null>(null);
  const [error, setError] = React.useState("");
  const [declining, setDeclining] = React.useState(false);
  const [note, setNote] = React.useState("");

  const changes = React.useMemo(() => {
    const impact = detail.data?.impact;
    if (!impact?.current || !impact?.proposed) return [];
    return diffInWords(impact.current, impact.proposed);
  }, [detail.data]);

  const decide = async (decision: "approve" | "defer" | "reject", declineNote?: string) => {
    setBusy(decision);
    setError("");
    const res = await api.decideIepRecommendation(rec.id, decision, declineNote);
    setBusy(null);
    if (res.status === "success") {
      const msg =
        decision === "approve"
          ? res.data?.applied
            ? "You approved this suggestion and it was applied as a new version."
            : `You approved this suggestion.${res.data?.awaiting?.length ? ` Still waiting on: ${res.data.awaiting.join(", ")}.` : ""}`
          : decision === "defer"
            ? "This suggestion was sent to the team to discuss first."
            : "You declined this suggestion. Your note went to the team.";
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
            ✦ Proposed update — your consent decides
          </div>
          <h3 className="mt-0.5 font-heading text-lg font-bold text-ink">{rec.title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">Reason: {rec.rationale}</p>
          {rec.sufficiencyText && (
            <p className="mt-2 rounded-md border border-subtle bg-surface px-3.5 py-2 text-sm text-ink-2">
              Evidence strength: {rec.sufficiencyText}
            </p>
          )}
          {changes.length > 0 && (
            <div className="mt-2.5 rounded-md border border-subtle px-3.5 py-2.5">
              <div className="text-xs font-bold uppercase tracking-wide text-muted-strong">What would change</div>
              <ul className="mt-1.5 flex flex-col gap-1 text-sm text-ink-2">
                {changes.slice(0, 6).map((c) => (
                  <li key={c.label}>
                    {c.label}: now <strong>{c.from}</strong> → proposed <strong>{c.to}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!declining ? (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void decide("approve")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-action px-4 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                <Check className="size-4" aria-hidden /> Approve
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void decide("defer")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                <MinusCircle className="size-4" aria-hidden /> Ask the team first
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setError("");
                  setDeclining(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-rose-300 bg-card px-4 text-sm font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
              >
                <XCircle className="size-4" aria-hidden /> Decline
              </button>
            </div>
          ) : (
            <div className="mt-3">
              <label className="block text-xs font-bold text-ink-2" htmlFor={`decline-note-${rec.id}`}>
                Tell the team why (goes with your decision)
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
                  disabled={busy !== null || !note.trim()}
                  onClick={() => void decide("reject", note.trim())}
                  className="min-h-[44px] rounded-md bg-rose-700 px-5 text-sm font-bold text-white disabled:opacity-60"
                >
                  Send my decline
                </button>
                <button
                  type="button"
                  onClick={() => setDeclining(false)}
                  className="min-h-[44px] rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface"
                >
                  Cancel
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

function diffInWords(
  current: Record<string, unknown>,
  proposed: Record<string, unknown>,
): Array<{ label: string; from: string; to: string }> {
  const flat = (obj: Record<string, unknown>, prefix = "", out: Record<string, string> = {}) => {
    for (const [k, v] of Object.entries(obj)) {
      const label = prefix ? `${prefix} ${k}` : k;
      if (v === null || v === undefined) continue;
      if (typeof v === "object" && !Array.isArray(v)) flat(v as Record<string, unknown>, label, out);
      else out[label] = Array.isArray(v) ? v.join(", ") : String(v);
    }
    return out;
  };
  const a = flat(current);
  const b = flat(proposed);
  const changes: Array<{ label: string; from: string; to: string }> = [];
  for (const key of Object.keys(b)) {
    if (a[key] !== undefined && a[key] !== b[key]) {
      changes.push({ label: key.replace(/[_.]/g, " "), from: a[key], to: b[key] });
    }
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
        onAnnounce("Your download link is ready below (popup was blocked by your browser).");
      } else {
        onAnnounce("Your IEP export opened in a new tab.");
      }
    } else {
      toast(friendlyError(res.error?.message), { tone: "error" });
    }
  };

  const versions = versionsResult.status === "success" ? (versionsResult.data ?? []) : [];

  return (
    <Card className="rounded-lg border border-default bg-card" id="versions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-bold text-ink">Versions &amp; downloads</h2>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void exportPlan()}
          data-testid="parent-iep-download-plan"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          <Download className="size-4 text-action" aria-hidden />
          {exporting ? "Preparing download…" : "Download this plan"}
        </button>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Every version is preserved — proposed updates, active plans, and replaced or archived copies are labeled separately.
      </p>

      {readyDownloadUrl && (
        <p role="status" className="mt-2.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950">
          Download ready:{" "}
          <a href={readyDownloadUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">
            Open exported IEP document
          </a>
        </p>
      )}

      {versionsResult.status === "loading" && <p className="mt-3 text-sm text-muted">Loading version history…</p>}
      {versionsResult.status === "error" && (
        <div role="alert" className="mt-3 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>Could not load version history right now.</span>
          <button
            type="button"
            onClick={versionsResult.reload}
            className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink"
          >
            Retry
          </button>
        </div>
      )}
      {versionsResult.status === "success" && versions.length === 0 && (
        <p className="mt-3 text-sm text-muted">No saved versions yet.</p>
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
                    <span className="font-bold text-ink">v{v.versionNumber}</span>
                    <span className="text-xs font-semibold text-muted-strong">
                      {v.createdByKind === "ai" ? "✦ Aivo draft" : "✎ Team edit"} · {formatDate(v.createdAt)}
                    </span>
                    {isActive && (
                      <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900">
                        ● Active
                      </span>
                    )}
                    {isProposed && (
                      <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-950">
                        ◔ Proposed / Draft
                      </span>
                    )}
                    {isSuperseded && (
                      <span className="rounded-md border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2">
                        ▣ Superseded
                      </span>
                    )}
                    {isArchived && (
                      <span className="rounded-md border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2">
                        ▣ Archived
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
                    <Download className="size-3.5" aria-hidden /> Download signed copy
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
        <h2 className="font-heading text-base font-bold text-ink">Recent activity</h2>
      </div>
      {notifsResult.status === "loading" && <p className="mt-2 text-xs text-muted">Loading updates…</p>}
      {notifsResult.status === "error" && (
        <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span>Could not load recent activity.</span>
          <button type="button" onClick={notifsResult.reload} className="min-h-[44px] rounded-md border border-amber-400 bg-card px-3 font-bold text-ink">
            Retry
          </button>
        </div>
      )}
      {notifsResult.status === "success" && mine.length === 0 && (
        <p className="mt-2 text-xs text-muted">No recent IEP notifications for this learner.</p>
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
                      ● New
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
