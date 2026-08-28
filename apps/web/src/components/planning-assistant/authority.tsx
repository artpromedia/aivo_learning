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
  ai: { bg: "#F5F3FF", border: "#DDD6FE", fg: "#6D28D9", dot: "#7C3AED", symbol: "✦" },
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
