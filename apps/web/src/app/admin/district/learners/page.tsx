"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictLearnerRow, DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";
import { Pager } from "@/components/admin/DistrictPager";

const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";
function perLearnerDrilldownEnabled(settings: DistrictSettings): boolean {
  const feature = settings.features.find((item) => item.key === PER_LEARNER_DRILLDOWN_KEY);
  if (feature) return feature.enabled;
  const override = settings.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return override === true || override === "true";
}

/** District learners — real, paginated, tenant-scoped GET /api/district/learners. */
export default function DistrictLearnersPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tb = useTranslations("brain.districtReview");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [school, setSchool] = React.useState("");
  const [grade, setGrade] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(
    () => api.listDistrictLearners({ page, search: search || undefined, school: school || undefined, grade: grade || undefined }),
    [page, search, school, grade],
  );
  const data = res.status === "success" ? res.data : undefined;
  const state = gridStateFrom(res, (result) => ({ rows: result.items, total: result.total }));
  const settingsRes = useResult(() => api.getDistrictSettings(), []);
  const settingsSettled = settingsRes.status !== "loading";
  const drilldown = settingsRes.status === "success" && !!settingsRes.data && perLearnerDrilldownEnabled(settingsRes.data);
  const schoolRes = useResult(() => api.listDistrictSchools(), []);
  const schools = schoolRes.status === "success" ? schoolRes.data ?? [] : [];
  const grades = [...new Set((data?.items ?? []).map((learner) => learner.gradeLevel).filter((value): value is string => !!value))].sort();

  const columns: AdminGridColumn<DistrictLearnerRow>[] = [
    {
      key: "name",
      label: t("name"),
      cell: (learner) => (
        <span className="flex flex-col">
          <span className="font-semibold text-ink">{learner.name}</span>
          {learner.functioningLevel ? <span className="text-xs text-muted">{learner.functioningLevel}</span> : null}
        </span>
      ),
      cardRole: "title",
    },
    { key: "grade", label: t("grade"), cell: (learner) => learner.gradeLevel ?? t("notRecorded") },
    { key: "school", label: tcol("school"), cell: (learner) => learner.school?.name ?? t("learnersNoSchool") },
    { key: "parent", label: t("parent"), cell: (learner) => learner.parent?.name ?? t("learnersNoParent") },
    {
      key: "brainReview",
      label: tb("title"),
      cell: (learner) => learner.schoolId && !learner.parent?.email ? (
        <Link className="font-semibold text-action underline" href={`/admin/district/learners/${encodeURIComponent(learner.id)}/brain`}>
          {tb("reviewLink")}
        </Link>
      ) : null,
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title={t("learnersTitle")}
        description={t("learnersSub")}
        actions={
          <Link
            href="/admin/district/learners/provision"
            className="inline-flex items-center gap-1.5 rounded-sm bg-action hover:bg-action-hover px-4 py-2.5 font-heading text-sm font-semibold text-action-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <UserPlus className="size-4" aria-hidden /> {t("learnersProvision")}
          </Link>
        }
      />

      {settingsSettled && !drilldown && res.status === "success" ? (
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
      ) : null}

      <AdminDataGrid
        heading={t("learnersTitle")}
        columns={columns}
        state={state}
        rowName={(learner) => learner.name}
        rowHref={(learner) => drilldown ? `/admin/district/learners/${learner.id}` : null}
        sourceId="district-learners"
        onRetry={res.reload}
        emptyTitle={t("learnersEmptyTitle")}
        emptyBody={t("learnersEmptyBody")}
        toolbar={
          <>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
              className="w-full max-w-sm rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
            <select
              value={school}
              onChange={(event) => {
                setSchool(event.target.value);
                setPage(1);
              }}
              aria-label={tcol("school")}
              className="rounded-sm border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <option value="">{t("learnersAllSchools")}</option>
              {schools.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <select
              value={grade}
              onChange={(event) => {
                setGrade(event.target.value);
                setPage(1);
              }}
              aria-label={t("grade")}
              className="rounded-sm border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <option value="">{t("learnersAllGrades")}</option>
              {grades.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </>
        }
        footer={data ? <div className="px-3.5 pb-3.5"><Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} /></div> : null}
      />
    </div>
  );
}
