"use client";

/**
 * GateChecklist — renders the SERVER's readiness payload verbatim (design
 * handoff 2026-09, Surface E ann. 6; red-team P0-01). Every row is a
 * server-evaluated check; every structured blocker deep-links to the
 * owning authoring section. Nothing here is computed client-side, and the
 * caller never renders an activation control while any blocking row fails.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ActivationCheckWire, ReadinessBlockerWire } from "@/components/staff-iep/decide/canonicalWire";

function checkVisual(check: ActivationCheckWire): { dot: string; label: "clear" | "blocking" | "required" | "advisory"; text: string; bg: string } {
  if (check.passed) return { dot: "#10B981", label: "clear", text: "#047857", bg: "#ECFDF5" };
  if (check.severity === "blocking") return { dot: "#EF4444", label: "blocking", text: "#B91C1C", bg: "#FEF2F2" };
  if (check.severity === "required") return { dot: "#F59E0B", label: "required", text: "#92400E", bg: "#FFFBEB" };
  return { dot: "#94A3B8", label: "advisory", text: "#475569", bg: "#F1F5F9" };
}

const SECTION_ANCHOR: Record<string, string> = {
  accommodations: "accommodations",
  services: "services",
  goals: "goals",
};

export function GateChecklist({
  checks,
  blockers,
  learnerId,
}: {
  checks: ActivationCheckWire[];
  blockers: ReadinessBlockerWire[];
  learnerId: string;
}) {
  const t = useTranslations("iep.canonical.gate");
  const tTag = useTranslations("staffIep.author.activate.tag");
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2" aria-label={t("checksHeading")}>
        {checks.map((check, i) => {
          const v = checkVisual(check);
          return (
            <li key={`${check.ruleId}-${i}`} className="flex flex-wrap items-start gap-3 rounded-[14px] border border-default bg-card p-3.5">
              <span aria-hidden className="mt-1.5 size-[9px] shrink-0 rounded-full" style={{ background: v.dot }} />
              <div className="min-w-[200px] flex-1">
                <div className="font-mono text-[11px] font-bold text-muted">{check.ruleId}</div>
                <p className="mt-0.5 text-[12.5px] font-bold leading-relaxed text-ink-2">{check.finding ?? t("checkPassed")}</p>
                <div className="mt-0.5 text-[11px] text-muted">{check.ruleLayer.replace(/_/g, " ")}</div>
              </div>
              <span className="self-center rounded-pill px-2.5 py-1 text-[11px] font-extrabold" style={{ color: v.text, backgroundColor: v.bg }}>
                {tTag(v.label)}
              </span>
            </li>
          );
        })}
      </ul>

      {blockers.length > 0 && (
        <section aria-labelledby="gate-blockers" className="rounded-[14px] border border-red-200 bg-red-50 p-3.5">
          <h3 id="gate-blockers" className="text-[12.5px] font-extrabold text-red-800">{t("blockersHeading", { count: blockers.length })}</h3>
          <ul className="mt-2 flex flex-col gap-1.5">
            {blockers.map((b) => (
              <li key={`${b.subjectKind}:${b.subjectId}`} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <span className="text-red-900">
                  <span className="font-mono text-[10.5px] font-bold text-red-700">{b.code}</span> · {b.summary}
                </span>
                <Link
                  href={`/staff/iep/${encodeURIComponent(learnerId)}/edit#${SECTION_ANCHOR[b.section] ?? b.section}`}
                  className="rounded-pill border border-red-300 bg-card px-3 py-1 text-[11.5px] font-extrabold text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("openSection", { section: t(`sections.${SECTION_ANCHOR[b.section] ?? "other"}`) })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
