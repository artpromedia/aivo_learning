"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { SchoolClassroomRow } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const fmt = (n: number) => n.toLocaleString();

/**
 * School classes — real, school-scoped GET /admin/schools/:id/classrooms
 * (admin-svc). The caller passes their own school id (= session.tenantId); the
 * backend pins a SCHOOL_ADMIN to their own school.
 */
export function SchoolClasses({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.school.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");

  const res = useResult<SchoolClassroomRow[]>(
    () =>
      schoolId
        ? api.listSchoolClassrooms(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolClassroomRow[]>),
    [schoolId],
  );
  const rows = res.status === "success" ? res.data ?? [] : [];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("classesTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("classesSub")}</p>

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
        {res.status === "success" &&
          (rows.length === 0 ? (
            <EmptyState title={t("classesTitle")} body={t("classesSub")} />
          ) : (
            <>
              <div className="grid grid-cols-[2fr_0.8fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{tcol("classCol")}</span>
                <span>{t("grade")}</span>
                <span>{t("teachers")}</span>
                <span>{tcol("learners")}</span>
              </div>
              {rows.map((c) => (
                <Link
                  key={c.id}
                  href={`/admin/school/classes/${c.id}`}
                  className="grid grid-cols-[2fr_0.8fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="text-[13.5px] font-extrabold text-primary">{c.name}</span>
                  <span className="text-[13px] text-muted-strong">{c.grade ?? "—"}</span>
                  <span className="text-[13px] font-bold text-ink">
                    {fmt((c.teacherIds?.length ?? 0) + (c.coTeacherIds?.length ?? 0))}
                  </span>
                  <span className="text-[13px] font-bold text-ink">{fmt(c.learnerIds?.length ?? 0)}</span>
                </Link>
              ))}
            </>
          ))}
      </div>
    </div>
  );
}
