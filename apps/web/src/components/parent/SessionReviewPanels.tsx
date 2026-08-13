"use client";

/**
 * Spec 4 — adult session-review panels (Design: AIVO Parent Educator Review):
 *
 *  - TutorActionsTimeline: "What <tutor> did, and why" — one row per stored
 *    decision trace ("what" + "Because: <stored rationale>"; a missing
 *    rationale renders NO because-line, never an invented one), with the
 *    rendered count coming straight from the API rows. A fallback marker on
 *    any row raises the tool-unavailability strip — learner impact first,
 *    cause second, NEVER a provider name.
 *  - EvidencePanel: the evidence the tutor filed (server-capped at 5).
 *  - ScaffoldsPanel: per-session scaffold counts, honestly labeled as
 *    this-session counts (no cross-week fading claim without real data).
 *  - IndependentVsSupportedPanel: supported work never credits mastery —
 *    "growing" vocabulary.
 *  - ProvenancePanel: template id / tutor profile version / served tier
 *    (full | checkpoint | deterministic — never provider/model names).
 *
 * Every panel renders NOTHING when its data is absent or the tutor service
 * is not wired in this topology (quiet-surface contract) — an honest
 * absence, never a placeholder.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ClipboardList, HandHelping, ListTree, Route } from "lucide-react";
import type { SessionSummary } from "@aivo/lesson-shell";
import {
  isTutorReviewQuiet,
  listTutorSessionActions,
  listTutorSessionEvidence,
  type TutorActionRow,
  type TutorSessionActions,
  type TutorSessionEvidence,
} from "@/lib/api/tutor-session-review";
import { useResult } from "@/lib/api/useResult";

const ACTION_LABEL_KEYS: Record<string, string> = {
  advance: "actionAdvance",
  remediate: "actionRemediate",
  switch_modality: "actionSwitchModality",
  insert_scaffold: "actionInsertScaffold",
  offer_break: "actionOfferBreak",
  end_early: "actionEndEarly",
  present_surface: "actionPresentSurface",
  say: "actionSay",
  fallback: "actionFallback",
  rejected: "actionRejected",
  skipped: "actionSkipped",
};

const TIER_LABEL_KEYS: Record<string, string> = {
  full: "tierFull",
  checkpoint: "tierCheckpoint",
  deterministic: "tierDeterministic",
};

function PanelShell({
  title,
  icon: Icon,
  children,
  label,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <section className="mt-4 rounded-card border border-subtle bg-card p-5 shadow-card" aria-label={label ?? title}>
      <h2 className="flex items-center gap-2 font-heading text-[15px] font-bold text-ink">
        <Icon className="size-4 text-muted-faint" aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

/** Panel (a): the decision timeline + (e) the tool-unavailability strip. */
export function TutorActionsTimeline({ sessionId, tutorName }: { sessionId: string; tutorName: string }) {
  const t = useTranslations("parent.sessionReview");
  const row = useResult<TutorSessionActions>(() => listTutorSessionActions(sessionId), [sessionId]);

  // Quiet surface: unwired topology or a session that never had an agent
  // renders NOTHING (an honest absence). A real transport failure says so
  // honestly and offers a retry — never a silent gap pretending "no agent".
  if (row.status === "loading") return null;
  if (row.status === "error") {
    if (isTutorReviewQuiet(row.error)) return null;
    return (
      <p className="mt-4 text-[12.5px] text-muted" data-testid="timeline-error">
        {t("timelineError")}{" "}
        <button
          type="button"
          onClick={row.reload}
          className="font-extrabold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("timelineRetry")}
        </button>
      </p>
    );
  }
  const data = row.data;
  if (!data || !Array.isArray(data.actions) || data.actions.length === 0) return null;

  const hadFallback = data.actions.some((a) => a.fallback);

  return (
    <PanelShell title={t("timelineTitle", { tutor: tutorName })} icon={ListTree}>
      <p className="mt-1 text-[12.5px] font-bold text-muted-faint" data-testid="timeline-count">
        {t("timelineCount", { count: data.actions.length })}
      </p>

      {/* (e) Tool unavailability — learner impact first, cause second. */}
      {hadFallback && (
        <div className="mt-3 rounded-[12px] border border-amber-200 bg-amber-50 px-4 py-3" data-testid="unavailability-strip">
          <p className="text-[13px] font-bold text-amber-800">{t("unavailableTitle")}</p>
          <p className="mt-0.5 text-[12.5px] text-amber-700">{t("unavailableBody", { tutor: tutorName })}</p>
        </div>
      )}

      <ol className="mt-3 flex flex-col gap-2.5" data-testid="timeline-rows">
        {data.actions.map((action) => (
          <TimelineRow key={action.seq} action={action} />
        ))}
      </ol>
    </PanelShell>
  );
}

function TimelineRow({ action }: { action: TutorActionRow }) {
  const t = useTranslations("parent.sessionReview");
  const labelKey = ACTION_LABEL_KEYS[action.kind];
  const timeText = action.at && Number.isFinite(Date.parse(action.at))
    ? new Date(action.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <li className="rounded-[12px] bg-surface px-3.5 py-2.5" data-timeline-row>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13.5px] font-extrabold text-ink">
          {labelKey ? t(labelKey) : action.kind}
          {action.what ? <span className="font-semibold text-ink-2"> — {action.what}</span> : null}
        </span>
        {timeText && <span className="shrink-0 text-[11.5px] font-bold text-muted-faint">{timeText}</span>}
      </div>
      {/* The stored rationale VERBATIM — absent rationale renders no line. */}
      {action.why && (
        <p className="mt-1 text-[12.5px] text-muted">{t("timelineBecause", { why: action.why })}</p>
      )}
    </li>
  );
}

/** Panel (d): evidence the tutor filed (max 5/session, server-enforced). */
export function EvidencePanel({ sessionId }: { sessionId: string }) {
  const t = useTranslations("parent.sessionReview");
  const row = useResult<TutorSessionEvidence>(() => listTutorSessionEvidence(sessionId), [sessionId]);

  if (row.status !== "success") return null;
  const rows = (row.data?.evidence ?? []).slice(0, 5);
  if (rows.length === 0) return null;

  return (
    <PanelShell title={t("evidenceTitle")} icon={ClipboardList}>
      <p className="mt-1 text-[12px] text-muted-faint">{t("evidenceMax")}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {rows.map((evidence) => (
          <li key={evidence.id} className="rounded-[12px] bg-surface px-3.5 py-2.5">
            <p className="text-[13.5px] text-ink-2">{evidence.text}</p>
            <p className="mt-1 text-[11.5px] font-bold text-muted-faint">
              {[evidence.skill, evidence.at && Number.isFinite(Date.parse(evidence.at)) ? new Date(evidence.at).toLocaleDateString() : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </li>
        ))}
      </ul>
    </PanelShell>
  );
}

const SCAFFOLD_LABEL_KEYS: Record<string, string> = {
  hint: "scaffoldHint",
  solve_together: "scaffoldSolveTogether",
  retaught_another_way: "scaffoldReteach",
};

/** Panel (b): per-session scaffold counts — honestly labeled as such. */
export function ScaffoldsPanel({ summary }: { summary: SessionSummary }) {
  const t = useTranslations("parent.sessionReview");
  const scaffolds = summary.scaffoldsUsed ?? [];
  if (scaffolds.length === 0) return null;
  return (
    <PanelShell title={t("scaffoldsTitle")} icon={HandHelping}>
      <ul className="mt-2 flex flex-wrap gap-2">
        {scaffolds.map((scaffold) => {
          const key = SCAFFOLD_LABEL_KEYS[scaffold.name];
          return (
            <li key={scaffold.name} className="rounded-pill bg-surface px-3 py-1.5 text-[13px] font-bold text-ink-2">
              {key ? t(key) : scaffold.name} × {scaffold.count}
            </li>
          );
        })}
      </ul>
      {/* Per-session counts only: no "4x last week → 2x this week" fading
          claim is rendered because no cross-week data backs one here. */}
      <p className="mt-2 text-[12px] text-muted-faint">{t("scaffoldsNote")}</p>
    </PanelShell>
  );
}

/** Panel (c): independent vs supported — supported work is "growing". */
export function IndependentVsSupportedPanel({ summary }: { summary: SessionSummary }) {
  const t = useTranslations("parent.sessionReview");
  const independent = summary.independent;
  if (!independent) return null;
  return (
    <PanelShell title={t("independentTitle")} icon={HandHelping}>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-[12px] bg-surface px-3 py-2.5">
          <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-faint">{t("independentSolo")}</dt>
          <dd className="mt-0.5 font-heading text-[18px] font-bold text-ink">{independent.solo}</dd>
        </div>
        <div className="rounded-[12px] bg-surface px-3 py-2.5">
          <dt className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-faint">{t("independentSupported")}</dt>
          <dd className="mt-0.5 font-heading text-[18px] font-bold text-ink">{independent.supported}</dd>
        </div>
      </dl>
      <p className="mt-2 text-[12.5px] text-muted">{t("independentNote")}</p>
    </PanelShell>
  );
}

/** Panel (f): provenance — template, profile version, served tier. */
export function ProvenancePanel({ summary }: { summary: SessionSummary }) {
  const t = useTranslations("parent.sessionReview");
  const tierKey = summary.servedTier ? TIER_LABEL_KEYS[summary.servedTier] : undefined;
  const rows: Array<{ key: string; label: string; value: string }> = [];
  if (summary.templateId) rows.push({ key: "template", label: t("provTemplate"), value: summary.templateId });
  if (summary.profileVersion) rows.push({ key: "profile", label: t("provProfile"), value: summary.profileVersion });
  if (tierKey) rows.push({ key: "tier", label: t("provTier"), value: t(tierKey) });
  if (rows.length === 0) return null;
  return (
    <PanelShell title={t("provenanceTitle")} icon={Route}>
      <dl className="mt-2 flex flex-col gap-2">
        {rows.map((row) => (
          <div key={row.key} className="flex justify-between gap-4 border-b border-subtle pb-2 last:border-b-0 last:pb-0">
            <dt className="text-[13px] font-bold text-muted-faint">{row.label}</dt>
            <dd className="text-right text-[13px] font-semibold text-ink-2">{row.value}</dd>
          </div>
        ))}
      </dl>
    </PanelShell>
  );
}
