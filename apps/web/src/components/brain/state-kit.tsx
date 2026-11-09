"use client";

/**
 * Main Brain shared state kit (design handoff MB-00 / board F1).
 *
 * The honest-state vocabulary every brain surface composes from:
 *   - SixStateChip — the six evidence states, icon + label + tone (never
 *     color-only); bridge/access semantics stay distinct.
 *   - FindingTypeChip — monitor classification chips (P2 legend).
 *   - EvidenceFreshnessBadge — timestamp-derived freshness (doc 15
 *     thresholds: fresh <24h · aging <7d · stale ≥7d), icon + text.
 *   - HonestState — insufficient-evidence / monitoring-off / model-not-
 *     certified / temporarily-unavailable / partial-data panels. Missing
 *     data renders THESE, never zero, never fabricated values.
 *   - PrivacySuppressedCell — server-suppressed aggregate cells.
 *   - ConfidencePhrase — doc-20 confidence tiers as words, never bare
 *     probabilities as the primary message.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { EVIDENCE_AGING_DAYS, EVIDENCE_FRESH_HOURS } from "@aivo/state-contract";
import {
  AlertTriangle,
  CircleSlash,
  Clock,
  EyeOff,
  FlaskConical,
  HandHelping,
  HelpCircle,
  Link2,
  Medal,
  PauseCircle,
  Plug,
  Sprout,
  TrendingDown,
  TrendingUp,
  Waves,
} from "lucide-react";

export type SixState =
  | "mastered_independent"
  | "mastered_with_support"
  | "emerging"
  | "prerequisite_gap"
  | "access_barrier"
  | "not_assessed";

const SIX_STATE_STYLE: Record<SixState, { icon: React.ElementType; tone: string }> = {
  mastered_independent: { icon: Medal, tone: "bg-emerald-50 text-emerald-700" },
  mastered_with_support: { icon: HandHelping, tone: "bg-sky-50 text-sky-700" },
  emerging: { icon: Sprout, tone: "bg-amber-50 text-amber-700" },
  prerequisite_gap: { icon: Link2, tone: "bg-violet-50 text-violet-700" },
  access_barrier: { icon: CircleSlash, tone: "bg-rose-50 text-rose-700" },
  not_assessed: { icon: HelpCircle, tone: "bg-slate-100 text-slate-500" },
};

export function SixStateChip({ state, count }: { state: SixState; count?: number }) {
  const t = useTranslations("brain.states");
  const { icon: Icon, tone } = SIX_STATE_STYLE[state];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${tone}`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {t(state)}
      {typeof count === "number" ? <span className="tabular-nums">{count}</span> : null}
    </span>
  );
}

export type FindingKind =
  | "progressing"
  | "plateau"
  | "volatile"
  | "sustained_regression"
  | "stale_evidence"
  | "rebaseline_due"
  | "insufficient_evidence"
  | "mastered_independent"
  | "mastered_with_support"
  | "access_barrier"
  | "prerequisite_gap"
  | "not_assessed"
  | "transfer_hypothesis";

const FINDING_STYLE: Record<string, { icon: React.ElementType; tone: string }> = {
  progressing: { icon: TrendingUp, tone: "bg-emerald-50 text-emerald-700" },
  mastered_independent: { icon: Medal, tone: "bg-emerald-50 text-emerald-700" },
  mastered_with_support: { icon: HandHelping, tone: "bg-sky-50 text-sky-700" },
  plateau: { icon: Waves, tone: "bg-amber-50 text-amber-700" },
  volatile: { icon: Waves, tone: "bg-amber-50 text-amber-700" },
  sustained_regression: { icon: TrendingDown, tone: "bg-rose-50 text-rose-700" },
  access_barrier: { icon: CircleSlash, tone: "bg-rose-50 text-rose-700" },
  prerequisite_gap: { icon: Link2, tone: "bg-violet-50 text-violet-700" },
  stale_evidence: { icon: Clock, tone: "bg-slate-100 text-slate-600" },
  rebaseline_due: { icon: Clock, tone: "bg-slate-100 text-slate-600" },
  insufficient_evidence: { icon: Sprout, tone: "bg-slate-100 text-slate-500" },
  not_assessed: { icon: HelpCircle, tone: "bg-slate-100 text-slate-500" },
  transfer_hypothesis: { icon: Link2, tone: "bg-sky-50 text-sky-700" },
};

export function FindingTypeChip({ type }: { type: string }) {
  const t = useTranslations("brain.findings.types");
  const style = FINDING_STYLE[type] ?? FINDING_STYLE.not_assessed;
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${style.tone}`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {t(type)}
    </span>
  );
}

/** Doc-15 thresholds — canonical values live in @aivo/state-contract so web
 *  and mobile can never drift; re-exported here for existing consumers. */
export const FRESH_HOURS = EVIDENCE_FRESH_HOURS;
export const AGING_DAYS = EVIDENCE_AGING_DAYS;

export function EvidenceFreshnessBadge({ lastAt }: { lastAt: string | null | undefined }) {
  const t = useTranslations("brain.freshness");
  if (!lastAt) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        <Clock className="h-3 w-3" aria-hidden />
        {t("noEvidence")}
      </span>
    );
  }
  const ageMs = Date.now() - new Date(lastAt).getTime();
  const rel = relativeTime(ageMs);
  if (ageMs < FRESH_HOURS * 3_600_000) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
        <Clock className="h-3 w-3" aria-hidden />
        {t("current", { rel })}
      </span>
    );
  }
  if (ageMs < AGING_DAYS * 86_400_000) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        <Clock className="h-3 w-3" aria-hidden />
        {t("lastUpdated", { rel })}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
      <Clock className="h-3 w-3" aria-hidden />
      {t("stale", { rel })}
    </span>
  );
}

function relativeTime(ageMs: number): string {
  const minutes = Math.round(ageMs / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export type HonestStateKind =
  | "insufficientEvidence"
  | "monitoringOff"
  | "modelNotCertified"
  | "unavailable"
  | "partial";

const HONEST_ICON: Record<HonestStateKind, React.ElementType> = {
  insufficientEvidence: Sprout,
  monitoringOff: PauseCircle,
  modelNotCertified: FlaskConical,
  unavailable: Plug,
  partial: AlertTriangle,
};

/**
 * The designed honest runtime states (F1). Neutral tone by contract —
 * "temporarily unavailable" is never alarm-red, and none of these ever
 * render as zero.
 */
export function HonestState({
  kind,
  name,
  onRetry,
}: {
  kind: HonestStateKind;
  /** Learner first name for the parent-level copy where used. */
  name?: string;
  onRetry?: () => void;
}) {
  const t = useTranslations("brain.honest");
  const Icon = HONEST_ICON[kind];
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600"
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      <div>
        <p>{t(kind, { name: name ?? t("theLearner") })}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 text-xs font-bold text-primary underline-offset-2 hover:underline"
          >
            {t("retry")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Server-suppressed aggregate cell (privacy threshold) — never a count. */
export function PrivacySuppressedCell() {
  const t = useTranslations("brain.honest");
  return (
    <span
      className="inline-flex items-center gap-1 text-xs text-slate-400"
      title={t("suppressedTitle")}
    >
      <EyeOff className="h-3 w-3" aria-hidden />
      {t("suppressed")}
    </span>
  );
}

/** Metric cell honoring suppression + missing-is-not-zero. */
export function MetricCell({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <PrivacySuppressedCell />;
  return <span className="tabular-nums font-semibold">{value}</span>;
}

/**
 * R3 — the five contributor-status fields, each its own pill (§15 D-row).
 * A field that has no source in the read is simply not rendered — never a
 * guessed pill. Icon + text, keys under `team.pill.*`.
 */
export function ContributorStatusPills({ row }: { row: import("@/lib/journey/contributor-row").ContributorRow }) {
  const t = useTranslations("team.pill");
  const pill = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold";
  return (
    <span className="inline-flex flex-wrap items-center gap-1" data-testid="contributor-status-pills">
      {row.access ? (
        <span className={`${pill} ${row.access === "active" ? "border-emerald-100 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
          {row.access === "active" ? <Plug className="h-3 w-3" aria-hidden /> : <CircleSlash className="h-3 w-3" aria-hidden />}
          {t(`access.${row.access}`)}
        </span>
      ) : null}
      {row.submission ? (
        <span className={`${pill} ${row.submission.state === "submitted" ? "border-emerald-100 bg-emerald-50 text-emerald-700" : row.submission.state === "invited" || row.submission.state === "started" ? "border-sky-100 bg-sky-50 text-sky-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
          <Clock className="h-3 w-3" aria-hidden />
          {t(`submission.${row.submission.state}`)}
          {row.submission.expiresAt ? <span className="opacity-80">· {t("expiresOn", { date: new Date(row.submission.expiresAt).toLocaleDateString() })}</span> : null}
        </span>
      ) : null}
      {row.policy ? (
        <span className={`${pill} ${row.policy === "required" ? "border-violet-200 bg-violet-50 text-violet-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
          {t(`policy.${row.policy}`)}
        </span>
      ) : null}
      {row.review ? (
        <span className={`${pill} border-amber-100 bg-amber-50 text-amber-800`}>
          {t(`review.${row.review.state}`)}
          {row.review.rev ? <span className="opacity-80">· r{row.review.rev}</span> : null}
        </span>
      ) : null}
      {(row.conflicts?.length ?? 0) > 0 ? (
        <span className={`${pill} border-rose-200 bg-rose-50 text-rose-700`}>
          <AlertTriangle className="h-3 w-3" aria-hidden />
          {t("conflict")}
        </span>
      ) : null}
    </span>
  );
}

/** Doc-20 confidence tiers — words as the primary message. */
export function ConfidencePhrase({ confidence }: { confidence: number }) {
  const t = useTranslations("brain.confidence");
  const tier = confidence >= 0.8 ? "high" : confidence >= 0.55 ? "moderate" : "early";
  return (
    <span className="text-xs text-muted">
      {t(tier, { pct: Math.round(confidence * 100) })}
    </span>
  );
}
