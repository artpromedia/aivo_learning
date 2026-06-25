"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * District classrooms — Phase 2 of the admin-review plan (Inc 37).
 *
 * Real, tenant-scoped GET /api/district/classrooms. The optional
 * ?schoolId= filter is enforced server-side; passing a schoolId from
 * another tenant returns an empty list rather than a cross-tenant
 * leak. The school filter dropdown is built from the result set so we
 * don't hardcode a school list (consistent with the
 * /admin/district/admins picker).
 */
export default function DistrictClassroomsPage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const [schoolFilter, setSchoolFilter] = React.useState("");

  const res = useResult(
    () => api.listDistrictClassrooms(schoolFilter || undefined),
    [schoolFilter],
  );
  const classrooms = res.status === "success" && res.data ? res.data : [];

  // Build school options only from the unfiltered result. We pre-fetch
  // the unfiltered list whenever the filter is cleared so toggling the
  // filter back to "All schools" doesn't lose the dropdown options.
  const allRes = useResult(() => api.listDistrictClassrooms(undefined), []);
  const allClassrooms = allRes.status === "success" && allRes.data ? allRes.data : [];
  const schoolOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of allClassrooms) {
      if (c.schoolName && !seen.has(c.schoolId)) {
        seen.set(c.schoolId, c.schoolName);
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [allClassrooms]);

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {t("classroomsTitle")}
      </h1>
      <p className="mb-5 text-sm text-muted-faint">{t("classroomsSub")}</p>

      {schoolOptions.length > 0 && (
        <div className="mb-4">
          <select
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            aria-label={t("classroomsColSchool")}
            className="rounded-[11px] border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="">{t("classroomsAllSchools")}</option>
            {schoolOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
          />
        )}
        {res.status === "success"
          && (classrooms.length === 0 ? (
            <EmptyState title={t("classroomsEmpty")} />
          ) : (
            <>
              <div className="grid grid-cols-[1.6fr_1.6fr_0.8fr_1fr_0.8fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("classroomsColName")}</span>
                <span>{t("classroomsColSchool")}</span>
                <span>{t("classroomsColGrade")}</span>
                <span>{t("classroomsColSubject")}</span>
                <span className="text-right">{t("classroomsColCapacity")}</span>
              </div>
              {classrooms.map((c) => (
                <div
                  key={c.id}
                  className="grid grid-cols-[1.6fr_1.6fr_0.8fr_1fr_0.8fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0"
                >
                  <span className="truncate text-[13.5px] font-extrabold text-ink">
                    {c.name}
                  </span>
                  <span className="truncate text-[13px] text-muted-strong">
                    {c.schoolName ?? "—"}
                  </span>
                  <span className="text-[12.5px] text-muted-strong">
                    {c.gradeLevel ?? "—"}
                  </span>
                  <span className="truncate text-[12.5px] text-muted-strong">
                    {c.subject ?? "—"}
                  </span>
                  <span className="text-right tabular-nums text-[13px] text-muted-strong">
                    {c.capacity != null ? c.capacity.toLocaleString() : "—"}
                  </span>
                </div>
              ))}
            </>
          ))}
      </div>
    </div>
  );
}
