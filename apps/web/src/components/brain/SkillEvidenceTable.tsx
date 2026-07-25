"use client";

/**
 * Skill evidence table (boards P2/T1 — BD-02 wire).
 *
 * The immutable per-session evidence behind every conclusion: outcome
 * (six states), support level in force, real hint totals, captured input
 * mode/latency, and the exact governed-profile version the lesson ran
 * under. Bridge skills are labeled — they never credit the standard.
 * Uncaptured values render "—", never zero (doc 15 rule 2).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Table2 } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { listMasteryEvidence } from "@/lib/api/main-brain";
import { Card } from "@/components/primitives/Card";
import {
  EvidenceFreshnessBadge,
  HonestState,
  SixStateChip,
  type SixState,
} from "@/components/brain/state-kit";

const dash = <span className="text-slate-300">—</span>;

export function SkillEvidenceTable({
  learnerId,
  learnerName,
  subject,
  limit = 25,
}: {
  learnerId: string;
  learnerName?: string;
  subject?: string;
  limit?: number;
}) {
  const t = useTranslations("brain.evidence");
  const evidence = useResult(
    () => listMasteryEvidence(learnerId, { subject, limit }),
    [learnerId, subject, limit],
  );

  if (evidence.status === "loading") {
    return <div className="h-32 animate-pulse rounded-xl bg-slate-100" aria-hidden />;
  }
  if (evidence.status === "error") {
    return <HonestState kind="unavailable" name={learnerName} onRetry={evidence.reload} />;
  }
  const rows = evidence.data ?? [];
  return (
    <Card padding="md">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">
            {t("title")}
          </h2>
        </div>
        <EvidenceFreshnessBadge lastAt={rows[0]?.createdAt ?? null} />
      </div>
      {rows.length === 0 ? (
        <HonestState kind="insufficientEvidence" name={learnerName} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-left text-[10px] font-extrabold uppercase tracking-wide text-muted-faint">
                <th className="py-1.5 pr-3">{t("colSkill")}</th>
                <th className="py-1.5 pr-3">{t("colOutcome")}</th>
                <th className="py-1.5 pr-3">{t("colCorrect")}</th>
                <th className="py-1.5 pr-3">{t("colSupport")}</th>
                <th className="py-1.5 pr-3">{t("colHints")}</th>
                <th className="py-1.5 pr-3">{t("colInput")}</th>
                <th className="py-1.5 pr-3">{t("colProfileVersion")}</th>
                <th className="py-1.5">{t("colWhen")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 align-top">
                  <td className="py-2 pr-3">
                    <span className="font-semibold text-ink">{r.skillId}</span>
                    {r.isBridgeSkill ? (
                      <span className="ml-1.5 rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                        {t("bridge")}
                      </span>
                    ) : r.standardCode ? (
                      <span className="ml-1.5 text-[10px] text-muted">{r.standardCode}</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    <SixStateChip state={r.outcome as SixState} />
                  </td>
                  <td className="py-2 pr-3 tabular-nums">
                    {r.correct}/{r.attempted}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{t("rung", { rung: r.supportLevel })}</td>
                  <td className="py-2 pr-3 tabular-nums">{r.hintsUsed}</td>
                  <td className="py-2 pr-3">{r.inputMode ?? dash}</td>
                  <td className="py-2 pr-3 tabular-nums">
                    {r.profileVersion != null ? `v${r.profileVersion}` : dash}
                  </td>
                  <td className="py-2 text-muted">
                    {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : dash}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
