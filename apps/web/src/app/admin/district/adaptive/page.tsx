"use client";

/**
 * District adaptive posture (design handoff MB-09 — boards D1/D2).
 *
 * Reads ONLY the materialized `district_adaptive_daily` read model through
 * admin-svc ("current" tenant = the caller's own, resolved server-side from
 * verified claims — the browser never names a tenant). Aggregate counts
 * only; server-suppressed cells render the privacy state, missing metrics
 * render "—" (never zero), and staleness renders the designed delayed /
 * unavailable banners. District rows reconcile to school rows by
 * construction; both are shown.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Building2, Clock } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { getDistrictAdaptiveDaily } from "@/lib/api";
import type { DistrictAdaptiveRow } from "@/lib/api/main-brain";
import { Card } from "@/components/primitives/Card";
import { HonestState, MetricCell } from "@/components/brain/state-kit";
import { DistrictBrainStatusCard } from "@/components/brain-clone/DistrictBrainStatus";
import { CellEvidenceDetail, CoverageMatrix } from "@/components/admin/adaptive/CoverageMatrix";
import { ConformancePanel } from "@/components/admin/adaptive/ConformancePanel";
import { useSearchParams } from "next/navigation";

const METRICS: Array<{ key: keyof DistrictAdaptiveRow; labelKey: string }> = [
  { key: "learnersWithEvidence", labelKey: "withEvidence" },
  { key: "evidenceFresh", labelKey: "evidenceFresh" },
  { key: "evidenceStale", labelKey: "evidenceStale" },
  { key: "progressing", labelKey: "progressing" },
  { key: "independentMastery", labelKey: "independentMastery" },
  { key: "supportedMastery", labelKey: "supportedMastery" },
  { key: "plateau", labelKey: "plateau" },
  { key: "sustainedRegression", labelKey: "sustainedRegression" },
  { key: "accessBarrier", labelKey: "accessBarrier" },
  { key: "prerequisiteGap", labelKey: "prerequisiteGap" },
  { key: "recommendationsPending", labelKey: "recsPending" },
  { key: "recommendationsApplied", labelKey: "recsApplied" },
  { key: "recommendationsFailed", labelKey: "recsFailed" },
  { key: "rebaselineRequests", labelKey: "rebaselines" },
  { key: "modelCoverage", labelKey: "modelCoverage" },
];

export default function DistrictAdaptivePage() {
  const t = useTranslations("brain.district");
  const result = useResult(() => getDistrictAdaptiveDaily("current", 30), []);
  // WS8 Admin 1/2: ?cell=<tutorSlug> opens the sealed-scorecard detail.
  const searchParams = useSearchParams();
  const selectedCell = searchParams?.get("cell") ?? null;

  if (result.status === "loading") {
    return <div className="m-4 h-64 animate-pulse rounded-xl bg-slate-100" aria-hidden />;
  }
  if (result.status === "error" || !result.data) {
    return (
      <div className="m-4">
        <HonestState kind="unavailable" onRetry={result.reload} />
      </div>
    );
  }
  const { rows, freshness, generatedAt, smallCellThreshold } = result.data;
  // Latest day per scope (rows arrive newest-first).
  const latestDay = rows[0]?.day;
  const today = rows.filter((r) => r.day === latestDay);
  const district = today.find((r) => r.schoolId === null) ?? null;
  const schools = today.filter((r) => r.schoolId !== null);

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-primary" aria-hidden />
          <div>
            <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
            <p className="text-[12px] text-muted">
              {t("subtitle", { threshold: smallCellThreshold })}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            freshness === "fresh"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-700"
          }`}
        >
          <Clock className="h-3 w-3" aria-hidden />
          {freshness === "fresh"
            ? t("fresh", {
                time: generatedAt ? new Date(generatedAt).toLocaleString() : "",
              })
            : t("delayed", {
                time: generatedAt ? new Date(generatedAt).toLocaleString() : "",
              })}
        </span>
      </header>

      {/* R3 — Learning Brain aggregate (design doc 04 §3; wire BC-07). Counts only, no contents. */}
      <DistrictBrainStatusCard />

      {district === null ? (
        <HonestState kind="insufficientEvidence" />
      ) : (
        <>
          <Card padding="md">
            <h2 className="mb-2 text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">
              {t("districtTotals", { day: String(latestDay) })}
            </h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-muted">{t("metrics.learnersTotal")}</dt>
                <dd className="text-lg font-extrabold text-ink tabular-nums">
                  <MetricCell value={district.learnersTotal} />
                </dd>
              </div>
              {METRICS.slice(0, 7).map((m) => (
                <div key={m.key as string}>
                  <dt className="text-[11px] text-muted">{t(`metrics.${m.labelKey}` as never)}</dt>
                  <dd className="text-lg font-extrabold text-ink tabular-nums">
                    <MetricCell value={district[m.key] as number | null} />
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card padding="md">
            <h2 className="mb-2 text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">
              {t("bySchool")}
            </h2>
            {schools.length === 0 ? (
              <p className="text-[13px] text-muted">{t("noSchools")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-left text-[10px] font-extrabold uppercase tracking-wide text-muted-faint">
                      <th className="py-1.5 pr-3">{t("school")}</th>
                      <th className="py-1.5 pr-3">{t("metrics.learnersTotal")}</th>
                      {METRICS.map((m) => (
                        <th key={m.key as string} className="py-1.5 pr-3">
                          {t(`metrics.${m.labelKey}` as never)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {schools.map((row) => (
                      <tr key={row.schoolId} className="border-t border-slate-100">
                        <td className="py-2 pr-3 font-semibold text-ink">
                          {String(row.schoolId).slice(0, 8)}…
                        </td>
                        <td className="py-2 pr-3">
                          <MetricCell value={row.learnersTotal} />
                        </td>
                        {METRICS.map((m) => (
                          <td key={m.key as string} className="py-2 pr-3">
                            <MetricCell value={row[m.key] as number | null} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-2 text-[11px] text-muted-faint">{t("reconciliationNote")}</p>
          </Card>
        </>
      )}

      {/* WS8 Admin 1/2 — coverage & qualification across all 14 tutors (verbatim
          from the CI-synced matrix copy), the selected cell's sealed scorecard,
          and the contract/cache conformance read model. No control here can
          change a qualification state. */}
      <CoverageMatrix selectedTutor={selectedCell} />
      {selectedCell ? <CellEvidenceDetail tutorSlug={selectedCell} /> : null}
      <ConformancePanel days={7} />
    </div>
  );
}
