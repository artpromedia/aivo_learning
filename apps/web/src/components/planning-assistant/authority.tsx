"use client";

/**
 * Planning Assistant — authority vocabulary (WS13 Slice 0).
 *
 * The visible trust model, rendered identically on every assistant
 * surface: what the AI proposed, what deterministic services verified,
 * what a human decided — never a merged "AI completed" state. Chips are
 * dot + text (never color-only, WCAG 1.4.1); palettes are the handoff's
 * exact tokens.
 */
import * as React from "react";
import { useTranslations } from "next-intl";

export type AssistantAuthority =
  | "ai"
  | "verified"
  | "human"
  | "inferred"
  | "missing"
  | "conflict";

const AUTHORITY_STYLES: Record<
  AssistantAuthority,
  { bg: string; border: string; fg: string; dot: string; symbol: string }
> = {
  ai: { bg: "#F5F3FF", border: "var(--brand-200)", fg: "#6D28D9", dot: "#7C3AED", symbol: "✦" },
  verified: { bg: "#ECFEFF", border: "#A5F3FC", fg: "#0E7490", dot: "#06B6D4", symbol: "●" },
  human: { bg: "#ECFDF5", border: "#A7F3D0", fg: "#047857", dot: "#10B981", symbol: "✓" },
  inferred: { bg: "#FFFBEB", border: "#FDE68A", fg: "#92400E", dot: "#F59E0B", symbol: "◐" },
  missing: { bg: "#FEF2F2", border: "#FECACA", fg: "#B91C1C", dot: "#EF4444", symbol: "○" },
  conflict: { bg: "#FEF2F2", border: "#FECACA", fg: "#B91C1C", dot: "#EF4444", symbol: "▲" },
};

export function AssistantSourceBadge({ authority }: { authority: AssistantAuthority }) {
  const t = useTranslations("assistant.shared.authority");
  const s = AUTHORITY_STYLES[authority];
  return (
    <span
      data-authority={authority}
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
      style={{ backgroundColor: s.bg, borderColor: s.border, color: s.fg }}
    >
      <span aria-hidden="true" style={{ color: s.dot }}>
        {s.symbol}
      </span>
      {t(authority)}
    </span>
  );
}

/**
 * The server's persistence receipt — the ONLY thing that may announce a
 * successful applied change (no optimistic success anywhere).
 */
export function PersistedReceipt({
  version,
  at,
  changedCount,
  href,
}: {
  version: string | number;
  at: string;
  changedCount?: number;
  href?: string;
}) {
  const t = useTranslations("assistant.shared.receipt");
  return (
    <div
      role="status"
      data-testid="persisted-receipt"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
    >
      <span aria-hidden="true">✓</span>
      <span className="font-semibold">{t("saved")}</span>
      <span>{t("version", { version: String(version) })}</span>
      <span className="text-emerald-700/80">{new Date(at).toLocaleString()}</span>
      {typeof changedCount === "number" ? <span>{t("changes", { count: changedCount })}</span> : null}
      {href ? (
        <a className="font-semibold underline" href={href}>
          {t("view")}
        </a>
      ) : null}
    </div>
  );
}

/**
 * Typed degradation banner. MODEL_UNAVAILABLE (and friends) never dead-end:
 * the manual workflow link is always present and the tone is factual.
 */
export function AssistantFallbackBanner({
  state,
  manualHref,
  onRetry,
}: {
  state: "MODEL_UNAVAILABLE" | "SERVICE_UNAVAILABLE" | "SESSION_EXPIRED" | "FEATURE_DISABLED" | string;
  manualHref: string;
  onRetry?: () => void;
}) {
  const t = useTranslations("assistant.shared.fallback");
  const known = ["MODEL_UNAVAILABLE", "SERVICE_UNAVAILABLE", "SESSION_EXPIRED", "FEATURE_DISABLED"];
  const key = known.includes(state) ? state : "SERVICE_UNAVAILABLE";
  return (
    <div
      role="alert"
      data-testid="assistant-fallback"
      data-state={state}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
    >
      <span aria-hidden="true">⚠</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t(`${key}.title`)}</p>
        <p>{t(`${key}.body`)}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-amber-300 px-3 py-1.5 font-semibold hover:bg-amber-100"
        >
          {t("retry")}
        </button>
      ) : null}
      <a
        href={manualHref}
        className="rounded-full bg-amber-900 px-3 py-1.5 font-semibold text-amber-50 hover:bg-amber-800"
      >
        {t("manual")}
      </a>
    </div>
  );
}

/** Stage rail / stepper — server state decides `current`, never the client. */
export function AssistantProgress({
  stages,
  current,
}: {
  stages: Array<{ id: string; label: string }>;
  current: string;
}) {
  const currentIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === current),
  );
  return (
    <ol aria-label="progress" className="flex flex-col gap-1" data-testid="assistant-progress">
      {stages.map((stage, i) => {
        const stateKind = i < currentIndex ? "done" : i === currentIndex ? "current" : "todo";
        return (
          <li
            key={stage.id}
            aria-current={stateKind === "current" ? "step" : undefined}
            data-stage-state={stateKind}
            className={
              "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm " +
              (stateKind === "current"
                ? "bg-violet-50 font-semibold text-violet-800"
                : stateKind === "done"
                  ? "text-slate-500"
                  : "text-slate-400")
            }
          >
            <span aria-hidden="true">{stateKind === "done" ? "✓" : `${i + 1}.`}</span>
            {stage.label}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Pinned education-context strip (CTX program). Renders the session's
 * canonical learning-context summary with the verified badge, and — when
 * the context is not fully confirmed — an HONEST note naming the
 * unsettled facts plus a link to the canonical editor (parent surfaces
 * only). The assistant itself never re-asks or edits foundational
 * context; this strip is how the missing pieces get resolved.
 */
export function EducationContextStrip({
  context,
  editorHref,
}: {
  context: {
    schoolingMode: string | null;
    complete: boolean;
    missing: string[];
    summaryLine: string;
  } | null;
  /** Canonical context editor (parent surfaces); omit for teacher views. */
  editorHref?: string;
}) {
  const t = useTranslations("assistant.shared.educationContext");
  if (!context) return null;
  const KNOWN_FACTS = new Set([
    "schooling_mode",
    "affiliation",
    "subject_sources",
    "academic_year",
    "curriculum_framework",
    "schedule_rhythm",
  ]);
  const missingLabels = context.missing.map((f) =>
    KNOWN_FACTS.has(f) ? t(`facts.${f}`) : f.replace(/_/g, " "),
  );
  return (
    <section data-testid="assistant-education-context">
      <h2 className="mb-1 text-sm font-bold text-slate-900">{t("title")}</h2>
      <p className="flex items-start gap-2 text-sm text-slate-700">
        <AssistantSourceBadge authority={context.complete ? "verified" : "inferred"} />
        <span className="min-w-0">{context.summaryLine}</span>
      </p>
      {!context.complete ? (
        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p>{t("incomplete", { facts: missingLabels.join(", ") })}</p>
          {editorHref ? (
            <a href={editorHref} className="mt-1 inline-block font-semibold underline">
              {t("editorCta")}
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Pinned ownership strip (education-contexts §E): who owns, who proposed,
 * who approves, whom it applies to, when it takes effect — rendered from
 * SERVER-known facts only, in the shared authority vocabulary. The builder
 * stages are shared across roles; terminology and the final action adapt,
 * never the review rigor.
 */
export function OwnershipStrip({
  rows,
}: {
  rows: Array<{ label: string; value: string; authority?: AssistantAuthority }>;
}) {
  const t = useTranslations("assistant.shared.ownership");
  return (
    <section
      data-testid="assistant-ownership-strip"
      className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2"
    >
      <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
        {t("title")}
      </h2>
      <dl className="mt-1 flex flex-col gap-1">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
            <dt className="shrink-0 font-semibold text-slate-500">{row.label}</dt>
            <dd className="flex min-w-0 items-center gap-1.5 text-right font-bold text-slate-800">
              {row.authority ? <AssistantSourceBadge authority={row.authority} /> : null}
              <span className="truncate">{row.value}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
