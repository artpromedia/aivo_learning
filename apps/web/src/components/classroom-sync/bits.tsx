"use client";

/**
 * Classroom Sync shared chips (design spec §5) — used by the district
 * console, the teacher inbox, and the learner/parent classwork surfaces.
 *
 * Non-negotiables carried here so no surface can drift:
 *   • every status = symbol + word (●○⊘◐ / ▮ bars) — never color alone;
 *   • source submission status and AIVO practice status are SEPARATE chips;
 *   • a missing submission scope renders a "Check in {provider}" link,
 *     never an empty/unknown chip (callers own that branch);
 *   • learner overdue language is neutral slate — never red/rose.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { CapabilityStatus, ClassroomCapability, MappingStatus, PracticeStatus } from "@/lib/api/classroom-sync";

const chip = "inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-extrabold";

/** Symbol per capability state — the mandatory non-color cue. */
const STATUS_GLYPH: Record<CapabilityStatus, string> = {
  ACTIVE: "●",
  NOT_GRANTED: "○",
  NOT_SUPPORTED: "⊘",
  DISABLED_BY_POLICY: "⊘",
  DEGRADED: "◐",
  REAUTH_REQUIRED: "◐",
};

const STATUS_TONE: Record<CapabilityStatus, string> = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  NOT_GRANTED: "border-default bg-card text-muted-strong",
  NOT_SUPPORTED: "border-transparent bg-slate-100 text-muted-faint",
  DISABLED_BY_POLICY: "border-transparent bg-slate-100 text-muted-faint",
  DEGRADED: "border-amber-200 bg-amber-50 text-amber-800",
  REAUTH_REQUIRED: "border-amber-200 bg-amber-50 text-amber-800",
};

export function CapabilityChip({
  capability,
  status,
  className,
}: {
  capability: ClassroomCapability | string;
  status: CapabilityStatus | string;
  className?: string;
}) {
  const t = useTranslations("integrations.classroomSync");
  const known = status in STATUS_GLYPH;
  const glyph = known ? STATUS_GLYPH[status as CapabilityStatus] : "○";
  const tone = known ? STATUS_TONE[status as CapabilityStatus] : STATUS_TONE.NOT_GRANTED;
  const capLabel = t.has(`capability.${capability}`) ? t(`capability.${capability}`) : capability;
  const statusLabel = t.has(`capabilityStatus.${status}`) ? t(`capabilityStatus.${status}`) : status;
  return (
    <span className={cn(chip, tone, className)}>
      <span aria-hidden>{glyph}</span>
      {/* Capability state is part of the accessible name ("Submission status, not granted"). */}
      <span>
        {capLabel}
        <span className="sr-only">, </span>
        <span className="ms-1 font-bold opacity-80">{statusLabel}</span>
      </span>
    </span>
  );
}

const MAPPING_TONE: Record<MappingStatus, string> = {
  CONFIRMED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  AUTO_MATCHED: "border-sky-200 bg-sky-50 text-sky-800",
  PENDING: "border-default bg-card text-muted-strong",
  CONFLICT: "border-amber-200 bg-amber-50 text-amber-800",
  IGNORED: "border-transparent bg-slate-100 text-muted-faint",
};

const MAPPING_GLYPH: Record<MappingStatus, string> = {
  CONFIRMED: "✓",
  AUTO_MATCHED: "≈",
  PENDING: "○",
  CONFLICT: "⚠",
  IGNORED: "⊘",
};

/** A status this build does not recognise is named as unrecognised — never
 *  rendered as the raw backend enum. The code stays on `data-status` so support
 *  and the route tests can still see exactly what the service sent. */
export function MappingStatusChip({ status, className }: { status: MappingStatus | string; className?: string }) {
  const t = useTranslations("integrations.classroomSync");
  const known = status in MAPPING_TONE;
  return (
    <span data-status={status} className={cn(chip, known ? MAPPING_TONE[status as MappingStatus] : MAPPING_TONE.PENDING, className)}>
      <span aria-hidden>{known ? MAPPING_GLYPH[status as MappingStatus] : "○"}</span>
      {t.has(`mapping.${status}`) ? t(`mapping.${status}`) : t("unknownStatus")}
    </span>
  );
}

/** ▮▮▮ High ≥90 · ▮▮▯ Medium 60–89 · ▮▯▯ Low <60 — glyph bars are the non-color cue. */
export function ConfidenceBar({ confidence, className }: { confidence: number | null | undefined; className?: string }) {
  const t = useTranslations("integrations.classroomSync");
  if (confidence == null) return null;
  const pct = Math.round(confidence <= 1 ? confidence * 100 : confidence);
  const level = pct >= 90 ? "high" : pct >= 60 ? "medium" : "low";
  const bars = level === "high" ? "▮▮▮" : level === "medium" ? "▮▮▯" : "▮▯▯";
  const tone = level === "high" ? "text-emerald-700" : level === "medium" ? "text-amber-700" : "text-muted";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11.5px] font-extrabold", tone, className)}>
      <span aria-hidden>{bars}</span>
      {/* Announced as "High match, 96 percent". */}
      {t(`confidence.${level}`, { pct })}
    </span>
  );
}

/** Ⓖ/Ⓒ/Ⓢ provider chip — brand-neutral letter, provenance never inferred from styling. */
export function ProviderChip({ provider, className }: { provider: string | null | undefined; className?: string }) {
  const label = providerLabel(provider);
  const letter = label.charAt(0).toUpperCase();
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-default bg-surface text-[11px] font-extrabold text-muted-strong",
        className,
      )}
      aria-hidden
      title={label}
    >
      {letter}
    </span>
  );
}

export function providerLabel(provider: string | null | undefined): string {
  switch (provider) {
    case "google_classroom": return "Google Classroom";
    case "canvas_lms": return "Canvas";
    case "schoology": return "Schoology";
    default: return provider ? provider.replace(/_/g, " ") : "—";
  }
}

/**
 * DueDateChip — amber when due within 48h, neutral slate "was due — still
 * open" when past (NEVER red on learner surfaces), omitted when no due date.
 */
export function DueDateChip({ dueAt, className }: { dueAt: string | null | undefined; className?: string }) {
  const t = useTranslations("integrations.classroomSync");
  if (!dueAt) return null;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return null;
  const day = due.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const delta = due.getTime() - Date.now();
  if (delta < 0) {
    return (
      <span className={cn(chip, "border-transparent bg-slate-100 text-muted-strong", className)}>
        {t("due.past", { day })}
      </span>
    );
  }
  const soon = delta <= 48 * 3600_000;
  return (
    <span
      className={cn(
        chip,
        soon ? "border-amber-200 bg-amber-50 text-amber-800" : "border-default bg-card text-muted-strong",
        className,
      )}
    >
      {t("due.on", { day })}
    </span>
  );
}

/** Source-truth submission chip — render ONLY when sourceStatus is non-null. */
export function SourceStatusChip({ status, className }: { status: string; className?: string }) {
  const t = useTranslations("integrations.classroomSync");
  const known = ["ASSIGNED", "TURNED_IN", "RETURNED", "RECLAIMED", "NEW", "CREATED"].includes(status);
  const tone =
    status === "TURNED_IN" || status === "RETURNED"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-default bg-card text-muted-strong";
  return (
    <span data-status={status} className={cn(chip, tone, className)}>
      {status === "TURNED_IN" ? <span aria-hidden>✓</span> : null}
      {known ? t(`source.${status}`) : t("unknownStatus")}
    </span>
  );
}

/** ✦ AIVO practice chip — always separate from the source chip. */
export function PracticeChip({ status, className }: { status: PracticeStatus | string; className?: string }) {
  const t = useTranslations("integrations.classroomSync");
  const known = ["NOT_STARTED", "IN_PROGRESS", "COMPLETE"].includes(status);
  const tone =
    status === "COMPLETE"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "IN_PROGRESS"
        ? "border-primary/30 bg-primary/10 text-primary"
        : "border-default bg-card text-muted-strong";
  return (
    <span data-status={status} className={cn(chip, tone, className)}>
      <span aria-hidden>✦</span>
      {known ? t(`practice.${status}`) : t("unknownStatus")}
    </span>
  );
}

/**
 * AttachmentRow — readable vs permission-denied. A restricted attachment
 * renders a dashed border and the generic provider label with the source
 * link only; the withheld title is never shown.
 */
export function AttachmentRow({
  title,
  url,
  accessState,
  mimeType,
  provider,
  className,
}: {
  title: string | null;
  url: string | null;
  accessState: string;
  mimeType?: string | null;
  provider?: string | null;
  className?: string;
}) {
  const t = useTranslations("integrations.classroomSync");
  const restricted = accessState === "ACCESS_RESTRICTED";
  const label = restricted ? t("attachment.restricted", { provider: providerLabel(provider) }) : (title ?? t("attachment.untitled"));
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-[13px]",
        restricted ? "border-dashed border-default bg-surface text-muted" : "border-default bg-card text-ink",
        className,
      )}
    >
      <span aria-hidden>{restricted ? "🛡" : "📎"}</span>
      <span className="min-w-0 flex-1 truncate font-bold">{label}</span>
      {!restricted && mimeType ? (
        <span className="rounded-pill bg-surface px-2 py-0.5 text-[10.5px] font-bold text-muted">{mimeType}</span>
      ) : null}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[12px] font-extrabold text-primary underline-offset-2 hover:underline"
        >
          {restricted ? t("attachment.openAtSource") : t("attachment.open")} ↗
        </a>
      ) : null}
    </div>
  );
}
