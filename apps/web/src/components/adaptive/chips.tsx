"use client";

/**
 * Workstream 8 shared status vocabulary (design package "Shared status
 * vocabulary", used identically on web, tablet and admin):
 *
 *   EvidenceClassChip  — what a value IS: Measured · Reported · Inferred ·
 *                        Provisional · Not assessed. Icon/text + colour, never
 *                        colour alone.
 *   LessonRoleChip     — target vs bridge (vs unbound / no contract). A bridge
 *                        never credits the target.
 *   TargetStatusChip   — the resolver's truthful target status.
 *   ConfidenceTierChip — early · moderate · high · none, from evidence VOLUME.
 *   EvidenceVolumeMeter— the ONLY bar on any brain surface, labelled as
 *                        volume, never as a mastery percentage.
 *   ContentSourceChip  — adult-only provenance (generated · authored ·
 *                        authored_variant · authored_fallback + reason).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { BookOpenCheck, CircleDashed, FlaskConical, HelpCircle, Link2, Route, ShieldCheck, Sparkles } from "lucide-react";

export type EvidenceClass = "measured" | "reported" | "inferred" | "provisional" | "not_assessed";

const EVIDENCE_STYLE: Record<EvidenceClass, { icon: React.ElementType; tone: string }> = {
  measured: { icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-700 border-emerald-100" },
  reported: { icon: BookOpenCheck, tone: "bg-violet-50 text-violet-700 border-violet-100" },
  inferred: { icon: CircleDashed, tone: "bg-slate-50 text-slate-600 border-dashed border-slate-300" },
  provisional: { icon: FlaskConical, tone: "bg-amber-50 text-amber-700 border-amber-100" },
  not_assessed: { icon: HelpCircle, tone: "bg-slate-100 text-slate-600 border-slate-200" },
};

export function EvidenceClassChip({ cls, detail }: { cls: EvidenceClass; detail?: string | null }) {
  const t = useTranslations("adaptive.evidenceClass");
  const { icon: Icon, tone } = EVIDENCE_STYLE[cls];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}>
      <Icon className="h-3 w-3" aria-hidden />
      {t(cls)}
      {detail ? <span className="font-semibold opacity-80">· {detail}</span> : null}
    </span>
  );
}

export type LessonRole = "target" | "bridge" | "unbound" | "no_contract";

const ROLE_STYLE: Record<LessonRole, { icon: React.ElementType; tone: string }> = {
  target: { icon: Route, tone: "bg-violet-700 text-white border-violet-700" },
  bridge: { icon: Link2, tone: "bg-amber-50 text-amber-800 border-amber-200" },
  unbound: { icon: CircleDashed, tone: "bg-slate-100 text-slate-600 border-slate-200" },
  no_contract: { icon: CircleDashed, tone: "bg-slate-100 text-slate-500 border-slate-200" },
};

export function LessonRoleChip({ role, code }: { role: LessonRole; code?: string | null }) {
  const t = useTranslations("adaptive.role");
  const { icon: Icon, tone } = ROLE_STYLE[role];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}>
      <Icon className="h-3 w-3" aria-hidden />
      {t(role)}
      {code ? <span className="font-mono text-[10.5px] opacity-90">· {code}</span> : null}
    </span>
  );
}

export type TargetStatus = "validated" | "bridge_only" | "unresolved";

export function TargetStatusChip({ status }: { status: TargetStatus }) {
  const t = useTranslations("adaptive.targetStatus");
  const tone =
    status === "validated"
      ? "bg-emerald-50 text-emerald-700 border-emerald-100"
      : status === "bridge_only"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-100";
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}>{t(status)}</span>;
}

export type ConfidenceTier = "none" | "early" | "moderate" | "high";

export function ConfidenceTierChip({ tier }: { tier: ConfidenceTier }) {
  const t = useTranslations("adaptive.confidence");
  const tone =
    tier === "high" ? "bg-emerald-50 text-emerald-700" : tier === "moderate" ? "bg-sky-50 text-sky-700" : tier === "early" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>{t(tier)}</span>;
}

/**
 * Evidence VOLUME meter — never a mastery %. The numerator is independent
 * items on the bound skills; the denominator is the policy's confident-
 * estimate threshold. Both numbers are shown so the bar is never decorative.
 */
export function EvidenceVolumeMeter({ items, required, domain, policyVersion }: { items: number; required: number; domain?: string | null; policyVersion?: string | null }) {
  const t = useTranslations("adaptive.volume");
  const pct = required > 0 ? Math.max(0, Math.min(100, Math.round((items / required) * 100))) : 0;
  // R7: the required count is set by THIS domain's evidence policy — never a
  // hard-coded number in the client, always named with the policy version.
  const label = domain ? t("label", { domain }) : t("label");
  return (
    <div>
      <div className="flex items-center justify-between text-[11.5px] font-bold text-muted">
        <span>{label}{policyVersion ? ` · ${policyVersion}` : ""}</span>
        <span className="tabular-nums">{t("count", { items, required })}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={required}
        aria-valuenow={Math.min(items, required)}
        className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div className="h-full rounded-full bg-violet-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ContentSourceChip({ source, fallbackReason }: { source: string | null; fallbackReason?: string | null }) {
  const t = useTranslations("adaptive.source");
  if (!source) return <span className="text-[11px] font-bold text-slate-400">{t("unknown")}</span>;
  const key = (["generated", "authored", "authored_variant", "authored_fallback"] as const).includes(source as never) ? source : "unknown";
  const tone = key === "generated" ? "bg-violet-50 text-violet-700" : key === "authored_fallback" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>
      {key === "generated" ? <Sparkles className="h-3 w-3" aria-hidden /> : null}
      {t(key)}
      {fallbackReason ? <span className="font-mono text-[10px] opacity-80">· {fallbackReason}</span> : null}
    </span>
  );
}
