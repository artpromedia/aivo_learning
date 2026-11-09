"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictFamilyRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";

/**
 * District families — real, tenant-scoped GET /api/district/families.
 * Search filters by parent name/email; learners are joined server-side.
 */
export default function DistrictFamiliesPage() {
  const t = useTranslations("admin.district.pages");
  const locale = useLocale();
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(() => api.listDistrictFamilies(search || undefined), [search]);
  const state = gridStateFrom(res, (rows) => ({ rows }));

  const columns: AdminGridColumn<DistrictFamilyRow>[] = [
    {
      key: "parent",
      label: t("familiesColParent"),
      cell: (family) => (
        <span className="flex flex-col">
          <span className="font-semibold text-ink">{family.name}</span>
          <span className="text-xs text-muted">{family.email ?? t("familiesEmailMissing")}</span>
        </span>
      ),
      cardRole: "title",
    },
    {
      key: "learners",
      label: t("familiesColLearners"),
      cell: (family) =>
        family.learners.length > 0
          ? family.learners.map((learner) => learner.name).join(", ")
          : t("familiesNoLearners"),
    },
    {
      key: "lastLoginAt",
      label: t("familiesColLastLogin"),
      cell: (family) => {
        if (!family.lastLoginAt) return t("familiesNeverSignedIn");
        const date = new Date(family.lastLoginAt);
        return Number.isNaN(date.getTime())
          ? t("notRecorded")
          : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
      },
    },
  ];

  return (
    <div>
      <AdminPageHeader title={t("familiesTitle")} description={t("familiesSub")} />
      <AdminDataGrid
        heading={t("familiesTitle")}
        columns={columns}
        state={state}
        rowName={(family) => family.name}
        onRetry={res.reload}
        emptyTitle={t("familiesEmpty")}
        toolbar={
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t("familiesSearch")}
            aria-label={t("familiesSearch")}
            className="w-full max-w-sm rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        }
      />
    </div>
  );
}
