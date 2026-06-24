"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import * as api from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const fmt = (n: number) => n.toLocaleString();
const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * School → classroom roster detail. Real GET /admin/schools/:id/classrooms/:id/
 * roster (admin-svc), which resolves the classroom's learner/teacher IDs to
 * names. School id comes from the server session; the backend pins a
 * SCHOOL_ADMIN to their own school.
 */
export function SchoolClassroomDetail({ schoolId }: { schoolId: string | null }) {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.school.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");

  const res = useResult<api.SchoolClassroomRoster>(
    () =>
      schoolId
        ? api.getSchoolClassroomRoster(schoolId, id)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<api.SchoolClassroomRoster>),
    [schoolId, id],
  );

  const back = (
    <Link
      href="/admin/school/classes"
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
    </Link>
  );

  if (res.status === "loading") return <div>{back}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
          onGetHelp={() => undefined}
          helpLabel={tc("actions.getHelp")}
        />
      </div>
    );
  const d = res.data;
  if (!d) return <div>{back}<EmptyState title={t("classroomNotFound")} /></div>;

  const teachers = [...d.teachers, ...d.coTeachers];

  return (
    <div>
      {back}
      <h1 className="font-heading text-[28px] font-bold text-ink">{d.name}</h1>
      <div className="mb-5 text-sm text-muted-faint">
        {t("grade")}: {d.grade ?? "—"}
      </div>

      <div className="mb-5 grid gap-3.5 sm:grid-cols-2">
        <div className="rounded-[16px] border border-default bg-card p-[18px]">
          <div className="text-xs font-extrabold text-muted">{t("teachers")}</div>
          <div className="mt-1 font-heading text-[26px] font-bold text-ink">{fmt(d.counts.teachers)}</div>
        </div>
        <div className="rounded-[16px] border border-default bg-card p-[18px]">
          <div className="text-xs font-extrabold text-muted">{tcol("learners")}</div>
          <div className="mt-1 font-heading text-[26px] font-bold text-ink">{fmt(d.counts.learners)}</div>
        </div>
      </div>

      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("teachers")}</div>
        {teachers.length === 0 ? (
          <p className="text-[13px] text-muted-faint">{t("none")}</p>
        ) : (
          <div className="flex flex-col">
            {teachers.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 border-b border-subtle py-2.5 last:border-0"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-extrabold text-ink">{s.name ?? "—"}</div>
                  {s.email && <div className="truncate text-xs text-muted-faint">{s.email}</div>}
                </div>
                <span className="shrink-0 text-[12px] font-bold text-muted-strong">{roleLabel(s.role)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{tcol("learners")}</div>
        {d.learners.length === 0 ? (
          <p className="text-[13px] text-muted-faint">{t("none")}</p>
        ) : (
          <div className="flex flex-col">
            {d.learners.map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between gap-3 border-b border-subtle py-2.5 last:border-0"
              >
                <span className="truncate text-[13.5px] font-bold text-ink">{l.name ?? "—"}</span>
                <span className="shrink-0 text-[12px] text-muted-strong">
                  {t("grade")} {l.gradeLevel ?? "—"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
