"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Pager } from "@/components/admin/DistrictPager";

function relTime(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

const pretty = (s: string) => s.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** District activity log — real, paginated, tenant-scoped GET /api/district/activity. */
export default function DistrictActivityPage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const [page, setPage] = React.useState(1);
  const res = useResult(() => api.listDistrictActivity({ page }), [page]);
  const data = res.status === "success" ? res.data : undefined;

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("activityTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("activitySub")}</p>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            onGetHelp={() => undefined}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {res.status === "success" && data && (
          data.items.length === 0 ? (
            <EmptyState title={t("activityTitle")} body={t("activitySub")} />
          ) : (
            <>
              <div className="grid grid-cols-[1.6fr_1.2fr_1fr_0.7fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("actionCol")}</span>
                <span>{t("actor")}</span>
                <span>{t("resource")}</span>
                <span>{t("when")}</span>
              </div>
              {data.items.map((a) => (
                <div
                  key={a.id}
                  className="grid grid-cols-[1.6fr_1.2fr_1fr_0.7fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0"
                >
                  <span className="truncate text-[13px] font-bold text-ink">{pretty(a.action)}</span>
                  <span className="truncate text-[13px] text-muted-strong">{a.actorName ?? "—"}</span>
                  <span className="truncate text-[12.5px] text-muted-strong">
                    {a.resourceType ? pretty(a.resourceType) : "—"}
                  </span>
                  <span className="text-[12px] text-muted-faint">{relTime(a.createdAt)}</span>
                </div>
              ))}
              <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
            </>
          )
        )}
      </div>
    </div>
  );
}
