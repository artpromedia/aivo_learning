"use client";

/**
 * Main Brain findings feed (boards P2/T1/H1 — BD-01 wire).
 *
 * Renders the deterministic monitor's findings for one learner. The
 * explanation string arrives ALREADY audience-projected by the server
 * (parent/teacher/therapist/learner) — this component never selects or
 * synthesizes audience copy. Contract highlights:
 *   - No findings ⇒ the section simply doesn't render cards — never a
 *     "no concerns" claim (doc 15 rule 3).
 *   - Every card carries period + confidence phrasing + model/policy
 *     version provenance, and resolved findings say why.
 *   - One difficult session can never appear here by construction
 *     (server rules require sustained multi-session evidence).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Activity } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { getFindingsReport } from "@/lib/api";
import type { MainBrainFinding } from "@/lib/api/main-brain";
import { Card } from "@/components/primitives/Card";
import {
  ConfidencePhrase,
  FindingTypeChip,
  HonestState,
} from "@/components/brain/state-kit";

function period(f: MainBrainFinding): string | null {
  if (!f.windowStart || !f.windowEnd) return null;
  const from = new Date(f.windowStart);
  const to = new Date(f.windowEnd);
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${fmt(from)} – ${fmt(to)}`;
}

export function FindingCard({ finding }: { finding: MainBrainFinding }) {
  const t = useTranslations("brain.findings");
  const window = period(finding);
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <FindingTypeChip type={finding.findingType} />
        <span className="text-[11px] font-bold uppercase tracking-wide text-muted-faint">
          {finding.subjectKey}
          {finding.skillId ? ` · ${finding.skillId}` : ""}
        </span>
        {finding.status === "resolved" ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            {t("resolved")}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-ink">{finding.explanation}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        {window ? <span>{t("period", { window })}</span> : null}
        <ConfidencePhrase confidence={finding.confidence} />
        <span>{t("evidence", { level: finding.evidenceSufficiency })}</span>
        <span className="text-muted-faint">
          {t("provenance", { model: finding.modelVersion, policy: finding.policyVersion })}
        </span>
      </div>
      {finding.status === "resolved" && finding.resolvedReason ? (
        <p className="mt-1 text-[11px] text-emerald-700">
          {t("resolvedBecause", { reason: finding.resolvedReason.replace(/_/g, " ") })}
        </p>
      ) : null}
    </li>
  );
}

export function FindingsFeed({
  learnerId,
  learnerName,
  includeResolved = false,
}: {
  learnerId: string;
  learnerName?: string;
  includeResolved?: boolean;
}) {
  const t = useTranslations("brain.findings");
  const findings = useResult(
    () => getFindingsReport(learnerId, includeResolved ? "all" : "open"),
    [learnerId, includeResolved],
  );

  if (findings.status === "loading") {
    return <div className="h-24 animate-pulse rounded-xl bg-slate-100" aria-hidden />;
  }
  if (findings.status === "error") {
    return <HonestState kind="unavailable" name={learnerName} onRetry={findings.reload} />;
  }
  const rows = findings.data?.findings ?? [];
  // ATM-08: an empty feed with monitoring OFF is "not enabled", never
  // "insufficient evidence" — the server says which (absent field = older
  // server = unknown, which keeps the evidence framing).
  const monitoringOff = findings.data?.monitoring === "off";
  return (
    <Card padding="md">
      <div className="mb-2.5 flex items-center gap-2">
        <Activity className="h-4 w-4 text-primary" aria-hidden />
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">
          {t("title")}
        </h2>
      </div>
      {rows.length === 0 ? (
        <HonestState kind={monitoringOff ? "monitoringOff" : "insufficientEvidence"} name={learnerName} />
      ) : (
        <ul className="space-y-2.5">
          {rows.map((f) => (
            <FindingCard key={f.id} finding={f} />
          ))}
        </ul>
      )}
    </Card>
  );
}
