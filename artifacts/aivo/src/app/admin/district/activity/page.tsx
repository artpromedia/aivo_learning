"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictActivityRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";
import { Pager } from "@/components/admin/DistrictPager";

/** District activity log — real, paginated, tenant-scoped GET /api/district/activity. */
export default function DistrictActivityPage() {
  const t = useTranslations("admin.district.pages");
  const locale = useLocale();
  const [page, setPage] = React.useState(1);
  const res = useResult(() => api.listDistrictActivity({ page }), [page]);
  const data = res.status === "success" ? res.data : undefined;
  const state = gridStateFrom(res, (result) => ({ rows: result.items, total: result.total }));

  const columns: AdminGridColumn<DistrictActivityRow>[] = [
    {
      key: "createdAt",
      label: t("when"),
      cell: (row) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.createdAt)),
      cardRole: "meta",
    },
    {
      key: "actor",
      label: t("actor"),
      cell: (row) => row.actorName ?? t("activityActorNotRecorded"),
      cardRole: "title",
    },
    {
      key: "action",
      label: t("actionCol"),
      cell: (row) => <code className="font-mono text-xs">{row.action}</code>,
    },
    {
      key: "resource",
      label: t("resource"),
      cell: (row) => {
        const resource = [row.resourceType, row.resourceId].filter(Boolean).join(" · ");
        return <code className="font-mono text-xs">{resource || t("notRecorded")}</code>;
      },
    },
  ];

  return (
    <div>
      <AdminPageHeader title={t("activityTitle")} description={t("activitySub")} />
      <AdminDataGrid
        heading={t("activityTitle")}
        columns={columns}
        state={state}
        rowName={(row) => row.action}
        onRetry={res.reload}
        emptyTitle={t("activityEmptyTitle")}
        emptyBody={t("activityEmptyBody")}
        footer={
          <div className="px-3.5 pb-3.5">
            <p className="text-xs text-muted">{t("activityAppendOnly")}</p>
            {data ? <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} /> : null}
          </div>
        }
      />
    </div>
  );
}
