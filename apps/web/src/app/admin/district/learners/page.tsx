"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Pager } from "@/components/admin/DistrictPager";

/**
 * Per-learner drill-down gate (design §7 — off by default for District).
 * Reads the `perLearnerDrilldown` boolean the settings console stores in the
 * district feature-override row (`district_settings.feature_overrides`);
 * absent or unreadable fails CLOSED, so district reporting stays
 * aggregate-first unless the district explicitly turned drill-down on.
 */
const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";
function perLearnerDrilldownEnabled(d: DistrictSettings): boolean {
  const f = d.features.find((x) => x.key === PER_LEARNER_DRILLDOWN_KEY);
  if (f) return f.enabled;
  const raw = d.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return raw === true || raw === "true";
}

/** District learners — real, paginated, tenant-scoped GET /api/district/learners. */
export default function DistrictLearnersPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);
  const res = useResult(
    () => api.listDistrictLearners({ page, search: search || undefined }),
    [page, search],
  );
  const data = res.status === "success" ? res.data : undefined;
  // Tenant privacy setting — resolved alongside the roster; links render only
  // once the setting is KNOWN to be on (loading/error/off all stay link-free).
  const settingsRes = useResult(() => api.getDistrictSettings(), []);
  const drilldown =
    settingsRes.status === "success" && !!settingsRes.data && perLearnerDrilldownEnabled(settingsRes.data);
  const settingsPending = settingsRes.status === "loading";

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("learnersTitle")}</h1>
          <p className="mb-5 text-sm text-muted-faint">{t("learnersSub")}</p>
        </div>
        <Link
          href="/admin/district/learners/provision"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 font-heading text-[14px] font-semibold text-white shadow-purple"
        >
          <UserPlus className="size-4" aria-hidden /> Provision learner
        </Link>
      </div>

      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={t("search")}
        aria-label={t("search")}
        className="mb-4 w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />

      {/* Honest drill-down notice — the roster stays, per-learner links are closed. */}
      {!settingsPending && !drilldown && res.status === "success" && (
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

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {(res.status === "loading" || settingsPending) && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {res.status === "success" && !settingsPending && data && (
          data.items.length === 0 ? (
            <EmptyState title={t("learnersTitle")} body={t("learnersSub")} />
          ) : (
            <>
              <div className="grid grid-cols-[2fr_0.8fr_1.2fr_1.2fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("name")}</span>
                <span>{t("grade")}</span>
                <span>{tcol("school")}</span>
                <span>{t("parent")}</span>
              </div>
              {data.items.map((l) => {
                const cells = (
                  <>
                    <div>
                      <div className="text-[13.5px] font-extrabold text-ink">{l.name}</div>
                      {l.functioningLevel && (
                        <div className="text-[11px] text-muted-faint">{l.functioningLevel}</div>
                      )}
                    </div>
                    <span className="text-[13px] text-muted-strong">{l.gradeLevel ?? "—"}</span>
                    <span className="truncate text-[13px] text-muted-strong">{l.school?.name ?? "—"}</span>
                    <span className="truncate text-[13px] text-muted-strong">{l.parent?.name ?? "—"}</span>
                  </>
                );
                // Per-learner drill-down off → same roster row, NO detail link.
                return drilldown ? (
                  <Link
                    key={l.id}
                    href={`/admin/district/learners/${l.id}`}
                    className="grid grid-cols-[2fr_0.8fr_1.2fr_1.2fr] items-center gap-2.5 rounded-lg border-b border-subtle py-3 transition-colors last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {cells}
                  </Link>
                ) : (
                  <div
                    key={l.id}
                    className="grid grid-cols-[2fr_0.8fr_1.2fr_1.2fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0"
                  >
                    {cells}
                  </div>
                );
              })}
              <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
            </>
          )
        )}
      </div>
    </div>
  );
}
