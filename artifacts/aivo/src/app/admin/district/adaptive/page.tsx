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
import { useLocale, useTranslations } from "next-intl";
import { Clock } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { getDistrictAdaptiveDaily } from "@/lib/api";
import type { DistrictAdaptiveRow } from "@/lib/api/main-brain";
import { Card } from "@/components/primitives/Card";
import { HonestState, MetricCell } from "@/components/brain/state-kit";
import { DistrictBrainStatusCard } from "@/components/brain-clone/DistrictBrainStatus";
import { CellEvidenceDetail, CoverageMatrix } from "@/components/admin/adaptive/CoverageMatrix";
import { ConformancePanel } from "@/components/admin/adaptive/ConformancePanel";
import { useSearchParams } from "next/navigation";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { statValue } from "@/lib/admin-dashboard/grid-state";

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
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  const result = useResult(() => getDistrictAdaptiveDaily("current", 30), []);
  const state: AdminGridState<DistrictAdaptiveRow & { id: string }> = (() => {
    if (result.status === "loading") return { status: "loading" };
    if (result.status === "error") return { status: "error" };
    const data = result.data;
    if (!data) return { status: "error" };
    const latest = data.rows[0]?.day;
    return {
      status: "ready",
      rows: data.rows
        .filter((row) => row.day === latest && row.schoolId !== null)
        .map((row) => ({ ...row, id: row.schoolId! })),
      ...(data.generatedAt ? { asOf: data.generatedAt } : {}),
    };
  })();
  // WS8 Admin 1/2: ?cell=<tutorSlug> opens the sealed-scorecard detail.
  const searchParams = useSearchParams();
  const selectedCell = searchParams?.get("cell") ?? null;

  const data = result.status === "success" ? result.data : undefined;
  const rows = data?.rows ?? [];
  const freshness = data?.freshness;
  const generatedAt = data?.generatedAt;
  const smallCellThreshold = data?.smallCellThreshold ?? 0;
  // Latest day per scope (rows arrive newest-first).
  const latestDay = rows[0]?.day;
  const today = data ? rows.filter((r) => r.day === latestDay) : [];
  const district = today.find((r) => r.schoolId === null) ?? null;
  const columns: AdminGridColumn<DistrictAdaptiveRow & { id: string }>[] = [
    { key: "school", label: t("school"), cell: (row) => `${String(row.schoolId).slice(0, 8)}…`, cardRole: "title" },
    { key: "learnersTotal", label: t("metrics.learnersTotal"), cell: (row) => <MetricCell value={row.learnersTotal} /> },
    ...METRICS.map((metric) => ({
      key: String(metric.key),
      label: t(`metrics.${metric.labelKey}` as never),
      cell: (row: DistrictAdaptiveRow & { id: string }) => <MetricCell value={row[metric.key] as number | null} />,
    })),
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <AdminPageHeader
        title={t("title")}
        description={t("subtitle", { threshold: smallCellThreshold })}
        actions={
          data ? (
            <span
              className={`inline-flex items-center gap-1 rounded-chip px-2.5 py-1 text-xs font-bold ${
                freshness === "fresh" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              <Clock className="h-3 w-3" aria-hidden />
              {freshness === "fresh"
                ? t("fresh", { time: generatedAt ? new Date(generatedAt).toLocaleString(locale) : "" })
                : t("delayed", { time: generatedAt ? new Date(generatedAt).toLocaleString(locale) : "" })}
            </span>
          ) : null
        }
      />

      {/* R3 — Learning Brain aggregate (design doc 04 §3; wire BC-07). Counts only, no contents. */}
      <DistrictBrainStatusCard />

      <AdminStatStrip
        sourceId="district-adaptive"
        items={[
          {
            id: "learnersTotal",
            label: t("metrics.learnersTotal"),
            value: district ? statValue(district.learnersTotal, numberFormat) : null,
          },
        ]}
      />

      {result.status === "success" && district === null ? (
        <HonestState kind="insufficientEvidence" />
      ) : district ? (
        <>
          <Card padding="md">
            <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-muted-faint">
              {t("districtTotals", { day: String(latestDay) })}
            </h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              {METRICS.slice(0, 7).map((m) => (
                <div key={m.key as string}>
                  <dt className="text-xs text-muted">{t(`metrics.${m.labelKey}` as never)}</dt>
                  <dd className="text-lg font-extrabold text-ink tabular-nums">
                    <MetricCell value={district[m.key] as number | null} />
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </>
      ) : null}

      <AdminDataGrid
        heading={t("bySchool")}
        columns={columns}
        state={state}
        rowName={(row) => String(row.schoolId)}
        sourceId="district-adaptive"
        onRetry={result.reload}
        emptyTitle={t("noSchools")}
        footer={<p className="px-3.5 py-2.5 text-xs text-muted-faint">{t("reconciliationNote")}</p>}
      />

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
