"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { ArrowLeft } from "lucide-react";
import * as api from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useToast } from "@/components/primitives/Toast";

const fmt = (n: number) => n.toLocaleString();
const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * School → classroom roster detail. Real GET /admin/schools/:id/classrooms/:id/
 * roster (admin-svc), which resolves the classroom's learner/teacher IDs to
 * names. School id comes from the server session; the backend pins a
 * SCHOOL_ADMIN to their own school.
 */
export function SchoolClassroomDetail({ schoolId, dashboardHref }: { schoolId: string | null; dashboardHref?: string | null }) {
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
    <div className="mb-4 flex flex-wrap items-center gap-4">
      <Link
        href="/admin/school/classes"
        className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
      </Link>
      {dashboardHref ? (
        <Link href={dashboardHref} className="text-[13px] font-bold text-primary hover:underline">
          {tc("actions.backToDashboard")}
        </Link>
      ) : null}
    </div>
  );

  if (res.status === "loading") return <div>{back}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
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
        {schoolId ? (
          <AssignLearnerSection
            schoolId={schoolId}
            classroomId={id}
            rosterLearnerIds={d.learners.map((l) => l.id)}
            onAssigned={res.reload}
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * "Resolve roster conflict" work-queue action (Round 2): assign a learner
 * who is NOT yet on this class roster, through the real audited roster
 * mutation (POST .../classrooms/:id/roster → classroom_roster_changed).
 * Candidates come from the school's REAL learner directory; after the write
 * the component re-reads the roster from the server (read-back) — the list
 * the admin sees is what the server now stores, not a local echo.
 */
function AssignLearnerSection({
  schoolId,
  classroomId,
  rosterLearnerIds,
  onAssigned,
}: {
  schoolId: string;
  classroomId: string;
  rosterLearnerIds: string[];
  onAssigned: () => void;
}) {
  const t = useTranslations("admin.school.pages");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [openPicker, setOpenPicker] = React.useState(false);
  const [selected, setSelected] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // Directory loads only when the picker opens — no hidden reads.
  const directory = useResult<api.SchoolLearnerDirectoryRow[]>(
    () =>
      openPicker
        ? api.listSchoolLearnersDirectory()
        : Promise.resolve({ status: "success", data: [] } satisfies Result<api.SchoolLearnerDirectoryRow[]>),
    [openPicker],
  );
  const onRoster = new Set(rosterLearnerIds);
  const candidates =
    directory.status === "success" ? (directory.data ?? []).filter((l) => !onRoster.has(l.id)) : [];

  const assign = async () => {
    if (!selected || busy) return;
    setBusy(true);
    const result = await api.updateSchoolClassroomRoster(schoolId, classroomId, {
      addLearnerIds: [selected],
    });
    setBusy(false);
    if (result.status === "success") {
      toast(t("learnerAssigned"), { tone: "success" });
      setSelected("");
      setOpenPicker(false);
      onAssigned(); // server re-read — the roster below is the read-back
    } else {
      toast(errorText(result.error, t("assignFailed")), { tone: "error" });
    }
  };

  return (
    <div className="mt-4 border-t border-subtle pt-4">
      {!openPicker ? (
        <button
          type="button"
          onClick={() => setOpenPicker(true)}
          className="inline-flex min-h-[44px] items-center rounded-input border border-default bg-card px-4 text-sm font-semibold text-ink transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("assignLearner")}
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {directory.status === "loading" ? (
            <span className="text-sm text-muted" role="status">{tc("states.loading")}</span>
          ) : directory.status === "error" ? (
            <span className="text-sm text-muted" role="status">{t("directoryUnavailable")}</span>
          ) : candidates.length === 0 ? (
            <span className="text-sm text-muted">{t("noUnassignedLearners")}</span>
          ) : (
            <>
              <label htmlFor="assign-learner-select" className="text-sm font-semibold text-ink">
                {t("assignLearner")}
              </label>
              <select
                id="assign-learner-select"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                className="min-h-[44px] rounded-input border border-default bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">{t("selectLearner")}</option>
                {candidates.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                    {l.gradeLevel ? ` · ${l.gradeLevel}` : ""}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selected || busy}
                onClick={() => void assign()}
                className="inline-flex min-h-[44px] items-center rounded-input bg-primary px-4 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
              >
                {busy ? tc("states.loading") : t("assignConfirm")}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setOpenPicker(false);
              setSelected("");
            }}
            className="inline-flex min-h-[44px] items-center rounded-input border border-default bg-card px-4 text-sm font-semibold text-muted-strong transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {tc("actions.cancel")}
          </button>
        </div>
      )}
    </div>
  );
}
