"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { gridStateFrom, statValue } from "@/lib/admin-dashboard/grid-state";

const titleCase = (s: string | null) =>
  s ? s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

function fmtDate(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

// Tier → badge color (MTSS convention: 1 universal, 2 targeted, 3 intensive).
const TIER_BADGE: Record<number, string> = {
  1: "bg-emerald-50 text-emerald-700",
  2: "bg-amber-50 text-amber-700",
  3: "bg-red-50 text-red-700",
};
const tierBadge = (tier: number) => TIER_BADGE[tier] ?? "bg-[#F1ECE2] text-muted-strong";

/**
 * Per-learner drill-down gate (design §7 — off by default for District),
 * resolved exactly as the district roster does
 * (app/admin/district/learners/page.tsx). Absent, loading or unreadable all
 * fail CLOSED: the MTSS rows stay, the per-learner deep link does not.
 */
const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";
function perLearnerDrilldownEnabled(d: DistrictSettings): boolean {
  const f = d.features.find((x) => x.key === PER_LEARNER_DRILLDOWN_KEY);
  if (f) return f.enabled;
  const raw = d.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return raw === true || raw === "true";
}

/**
 * District interventions — real, tenant-scoped MTSS / RTI records
 * (GET /api/district/interventions). Tier tiles and the status filter are
 * both derived from the returned rows, so they always reflect real data and
 * the filter can never offer a value that returns nothing.
 */
export default function DistrictInterventionsPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const locale = useLocale();
  const res = useResult(() => api.getDistrictInterventions(), []);
  const [status, setStatus] = React.useState<string>("");
  // Tenant privacy setting — links render only once drill-down is KNOWN on.
  const settingsRes = useResult(() => api.getDistrictSettings(), []);
  const drilldown =
    settingsRes.status === "success" && !!settingsRes.data && perLearnerDrilldownEnabled(settingsRes.data);
  const settingsPending = settingsRes.status === "loading";

  const rows = React.useMemo(
    () => (res.status === "success" ? res.data?.interventions ?? [] : []),
    [res.data, res.status],
  );

  const statuses = React.useMemo(
    () => Array.from(new Set(rows.map((r) => r.status).filter(Boolean))).sort(),
    [rows],
  );
  const numberFormat = new Intl.NumberFormat(locale);
  const valueFor = (predicate: (row: (typeof rows)[number]) => boolean) =>
    res.status === "success" ? statValue(rows.filter(predicate).length, numberFormat) : null;
  const state = gridStateFrom(res, (data) => ({
    rows: data.interventions.filter((row) => !status || row.status === status),
  }));
  const columns: AdminGridColumn<(typeof rows)[number]>[] = [
    {
      key: "learner",
      label: t("learnerCol"),
      cell: (row) => <LearnerName id={row.learnerId} name={row.learnerName} drilldown={drilldown} />,
      cardRole: "title",
    },
    { key: "type", label: t("type"), cell: (row) => titleCase(row.type) },
    {
      key: "tier",
      label: t("tier"),
      cell: (row) => (
        <span className={cn("inline-block rounded-chip px-2 py-0.5 text-xs font-extrabold", tierBadge(row.tier))}>
          {`T${row.tier}`}
        </span>
      ),
      cardRole: "badge",
    },
    { key: "status", label: tcol("status"), cell: (row) => titleCase(row.status) },
    { key: "start", label: t("start"), cell: (row) => fmtDate(row.startDate) },
    { key: "end", label: t("end"), cell: (row) => fmtDate(row.endDate) },
  ];

  return (
    <div>
      <AdminPageHeader title={t("interventionsTitle")} description={t("interventionsSub")} />

      {/* Honest drill-down notice — MTSS rows stay, per-learner links are closed. */}
      {!settingsPending && !drilldown && (
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-default bg-surface px-4 py-3">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
          <p className="text-sm text-muted-strong">
            {t("drilldownOffNote")}{" "}
            <Link
              href="/admin/district/settings"
              className="font-bold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("drilldownOpenSettings")}
            </Link>
          </p>
        </div>
      )}

      <AdminStatStrip
        sourceId="district-interventions"
        items={[
          { id: "total", label: t("total"), value: valueFor(() => true) },
          { id: "tier1", label: t("tier1"), value: valueFor((row) => row.tier === 1) },
          { id: "tier2", label: t("tier2"), value: valueFor((row) => row.tier === 2) },
          { id: "tier3", label: t("tier3"), value: valueFor((row) => row.tier === 3) },
        ]}
      />
      <AdminDataGrid
        heading={t("interventionsTitle")}
        columns={columns}
        state={state}
        rowName={(row) => row.learnerName}
        sourceId="district-interventions"
        onRetry={res.reload}
        emptyTitle={t("interventionsTitle")}
        emptyBody={t("noInterventions")}
        toolbar={
          statuses.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <FilterChip label={t("allFilter")} active={status === ""} onClick={() => setStatus("")} />
              {statuses.map((st) => (
                <FilterChip key={st} label={titleCase(st)} active={status === st} onClick={() => setStatus(st)} />
              ))}
            </div>
          ) : null
        }
      />
    </div>
  );
}

/**
 * Learner name cell. The MTSS row is unchanged when drill-down is off — the
 * intervention list is aggregate work either way — only the per-learner deep
 * link is withheld.
 */
function LearnerName({ id, name, drilldown }: { id: string; name: string; drilldown: boolean }) {
  if (!drilldown) return <span className="truncate text-sm font-extrabold text-ink">{name}</span>;
  return (
    <Link
      href={`/admin/district/learners/${id}`}
      className="truncate text-sm font-extrabold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {name}
    </Link>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-sm border px-3 py-1 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-default bg-card text-muted-strong hover:border-primary/50",
      )}
    >
      {label}
    </button>
  );
}
