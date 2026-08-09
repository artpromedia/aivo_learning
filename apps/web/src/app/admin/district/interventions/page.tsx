"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const fmt = (n: number) => n.toLocaleString();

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
  const tc = useTranslations("common");
  const res = useResult(() => api.getDistrictInterventions(), []);
  const [status, setStatus] = React.useState<string>("");
  // Tenant privacy setting — links render only once drill-down is KNOWN on.
  const settingsRes = useResult(() => api.getDistrictSettings(), []);
  const drilldown =
    settingsRes.status === "success" && !!settingsRes.data && perLearnerDrilldownEnabled(settingsRes.data);
  const settingsPending = settingsRes.status === "loading";

  const rows = res.status === "success" ? res.data?.interventions ?? [] : [];

  const statuses = React.useMemo(
    () => Array.from(new Set(rows.map((r) => r.status).filter(Boolean))).sort(),
    [rows],
  );
  const filtered = status ? rows.filter((r) => r.status === status) : rows;

  const tierCount = (tier: number) => rows.filter((r) => r.tier === tier).length;
  const tiles = [
    { label: t("total"), value: rows.length, tone: "text-ink" },
    { label: t("tier1"), value: tierCount(1), tone: "text-emerald-600" },
    { label: t("tier2"), value: tierCount(2), tone: "text-amber-600" },
    { label: t("tier3"), value: tierCount(3), tone: "text-red-600" },
  ];

  const COLS = "grid min-w-[760px] grid-cols-[1.6fr_1.2fr_0.6fr_0.9fr_0.9fr_0.9fr] gap-2.5";

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("interventionsTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("interventionsSub")}</p>

      {/* Honest drill-down notice — MTSS rows stay, per-learner links are closed. */}
      {!settingsPending && !drilldown && (
        <div className="mb-4 flex items-start gap-2.5 rounded-[14px] border border-default bg-surface px-4 py-3">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
          <p className="text-[13px] text-muted-strong">
            {t("drilldownOffNote")}{" "}
            <Link
              href="/admin/district/settings"
              className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("drilldownOpenSettings")}
            </Link>
          </p>
        </div>
      )}

      {res.status === "loading" && <Loading label={tc("states.loading")} />}
      {res.status === "error" && (
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      )}

      {res.status === "success" && (
        <>
          {/* tier distribution, derived from the real rows */}
          <div className="mb-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-[16px] border border-default bg-card p-[18px]">
                <div className="text-xs font-extrabold text-muted">{tile.label}</div>
                <div className={cn("mt-1 font-heading text-[26px] font-bold", tile.tone)}>{fmt(tile.value)}</div>
              </div>
            ))}
          </div>

          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            {statuses.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                <FilterChip label={t("allFilter")} active={status === ""} onClick={() => setStatus("")} />
                {statuses.map((st) => (
                  <FilterChip key={st} label={titleCase(st)} active={status === st} onClick={() => setStatus(st)} />
                ))}
              </div>
            )}

            {filtered.length === 0 ? (
              <EmptyState title={t("interventionsTitle")} body={t("noInterventions")} />
            ) : (
              <div className="overflow-x-auto">
                <div
                  className={cn(
                    COLS,
                    "border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint",
                  )}
                >
                  <span>{t("learnerCol")}</span>
                  <span>{t("type")}</span>
                  <span>{t("tier")}</span>
                  <span>{tcol("status")}</span>
                  <span>{t("start")}</span>
                  <span>{t("end")}</span>
                </div>
                {filtered.map((row) => (
                  <div key={row.id} className={cn(COLS, "items-center border-b border-subtle py-3 last:border-0")}>
                    <LearnerName id={row.learnerId} name={row.learnerName} drilldown={drilldown} />
                    <span className="truncate text-[13px] text-muted-strong">{titleCase(row.type)}</span>
                    <span>
                      <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-extrabold", tierBadge(row.tier))}>
                        {`T${row.tier}`}
                      </span>
                    </span>
                    <span className="text-[13px] text-muted-strong">{titleCase(row.status)}</span>
                    <span className="text-[13px] text-muted-strong">{fmtDate(row.startDate)}</span>
                    <span className="text-[13px] text-muted-strong">{fmtDate(row.endDate)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Learner name cell. The MTSS row is unchanged when drill-down is off — the
 * intervention list is aggregate work either way — only the per-learner deep
 * link is withheld.
 */
function LearnerName({ id, name, drilldown }: { id: string; name: string; drilldown: boolean }) {
  if (!drilldown) return <span className="truncate text-[13.5px] font-extrabold text-ink">{name}</span>;
  return (
    <Link
      href={`/admin/district/learners/${id}`}
      className="truncate text-[13.5px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
        "rounded-full border px-3 py-1 text-[12px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-default bg-card text-muted-strong hover:border-primary/50",
      )}
    >
      {label}
    </button>
  );
}
