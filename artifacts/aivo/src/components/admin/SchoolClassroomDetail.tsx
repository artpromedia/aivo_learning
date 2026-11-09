"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminEmptyPanel } from "@/components/admin/ui/AdminStatePanels";
import {
  ADMIN_INPUT,
  ADMIN_PANEL,
  ADMIN_PANEL_TITLE,
  ADMIN_PRIMARY_BUTTON,
  ADMIN_SECONDARY_BUTTON,
} from "@/components/admin/ui/admin-console-classes";
import { useToast } from "@/components/primitives/Toast";

const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const SOURCE = "school-classroom-roster";

type StaffRow = api.ClassroomStaffMember & { coTeacher: boolean };
type LearnerRow = api.SchoolClassroomRoster["learners"][number];

/**
 * School → classroom roster detail (R4). Real GET /admin/schools/:id/
 * classrooms/:id/roster (admin-svc), which resolves the classroom's
 * learner/teacher IDs to names. School id comes from the server session; the
 * backend pins a SCHOOL_ADMIN to their own school. Capacity is not part of
 * the contract, so it is not shown (backend gap, see report).
 */
export function SchoolClassroomDetail({ schoolId, dashboardHref }: { schoolId: string | null; dashboardHref?: string | null }) {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.school.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const ts = useTranslations("admin.schoolConsole");
  const locale = useLocale();
  const fmt = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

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
  const d = res.status === "success" ? res.data : null;
  const notFound = res.status === "success" && !d;

  const crumbs = [
    ...(dashboardHref ? [{ label: tc("actions.backToDashboard"), href: dashboardHref }] : []),
    { label: t("classesTitle"), href: "/admin/school/classes" },
    { label: d?.name ?? (notFound ? t("classroomNotFound") : tc("states.loading")) },
  ];

  const staffState: AdminGridState<StaffRow> =
    res.status === "loading"
      ? { status: "loading" }
      : res.status === "error"
        ? { status: "error", reference: res.error?.ref }
        : {
            status: "ready",
            rows: d
              ? [
                  ...d.teachers.map((s) => ({ ...s, coTeacher: false })),
                  ...d.coTeachers.map((s) => ({ ...s, coTeacher: true })),
                ]
              : [],
          };
  const learnerState: AdminGridState<LearnerRow> =
    res.status === "loading"
      ? { status: "loading" }
      : res.status === "error"
        ? { status: "error", reference: res.error?.ref }
        : { status: "ready", rows: d?.learners ?? [], total: d ? d.counts.learners : null };

  const staffColumns: AdminGridColumn<StaffRow>[] = [
    { key: "name", label: t("name"), cell: (s) => s.name ?? ts("notRecorded"), cardRole: "title" },
    { key: "email", label: t("email"), cell: (s) => s.email ?? ts("notRecorded") },
    {
      key: "role",
      label: tcol("role"),
      cell: (s) => (s.coTeacher ? t("coTeachers") : roleLabel(s.role)),
      cardRole: "badge",
    },
  ];
  const learnerColumns: AdminGridColumn<LearnerRow>[] = [
    { key: "name", label: t("name"), cell: (l) => l.name ?? ts("notRecorded"), cardRole: "title" },
    { key: "grade", label: t("grade"), cell: (l) => l.gradeLevel ?? ts("notRecorded") },
  ];

  if (notFound) {
    return (
      <div className="flex flex-col gap-4">
        <AdminPageHeader crumbs={crumbs} crumbsLabel={ts("breadcrumb")} title={t("classroomNotFound")} className="mb-0" />
        <AdminEmptyPanel title={t("classroomNotFound")} body={ts("classDetail.notFoundBody")} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader
        crumbs={crumbs}
        crumbsLabel={ts("breadcrumb")}
        title={d?.name ?? ts("classDetail.titleFallback")}
        lede={d ? `${t("grade")}: ${d.grade ?? ts("notRecorded")}` : undefined}
        className="mb-0"
      />
      <AdminStatStrip
        sourceId={SOURCE}
        label={ts("classDetail.summaryLabel")}
        items={[
          { id: "grade", label: t("grade"), value: d ? (d.grade ?? ts("notRecorded")) : null },
          { id: "teachers", label: t("teachers"), value: d ? fmt.format(d.counts.teachers) : null },
          { id: "coTeachers", label: t("coTeachers"), value: d ? fmt.format(d.coTeachers.length) : null },
          { id: "learners", label: tcol("learners"), value: d ? fmt.format(d.counts.learners) : null },
        ]}
      />
      <AdminDataGrid
        heading={t("teachers")}
        columns={staffColumns}
        state={staffState}
        sourceId={SOURCE}
        onRetry={res.reload}
        rowName={(s) => s.name ?? s.id}
        emptyTitle={ts("classDetail.noTeachersTitle")}
        emptyBody={ts("classDetail.noTeachersBody")}
      />
      <AdminDataGrid
        heading={ts("classDetail.rosterHeading")}
        columns={learnerColumns}
        state={learnerState}
        sourceId={SOURCE}
        onRetry={res.reload}
        rowName={(l) => l.name ?? l.id}
        emptyTitle={ts("classDetail.noLearnersTitle")}
        emptyBody={ts("classDetail.noLearnersBody")}
      />
      {schoolId && d ? (
        <section aria-labelledby="assign-learner-heading" className={ADMIN_PANEL}>
          <h2 id="assign-learner-heading" className={ADMIN_PANEL_TITLE}>
            {t("assignLearner")}
          </h2>
          <AssignLearnerSection
            schoolId={schoolId}
            classroomId={id}
            rosterLearnerIds={d.learners.map((l) => l.id)}
            onAssigned={res.reload}
          />
        </section>
      ) : null}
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
    <div className="mt-3">
      {!openPicker ? (
        <button
          type="button"
          onClick={() => setOpenPicker(true)}
          className={ADMIN_SECONDARY_BUTTON}
        >
          {t("assignLearner")}
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {directory.status === "loading" ? (
            <span className="text-sm text-ink-2" role="status">{tc("states.loading")}</span>
          ) : directory.status === "error" ? (
            <span className="text-sm text-ink-2" role="status">{t("directoryUnavailable")}</span>
          ) : candidates.length === 0 ? (
            <span className="text-sm text-ink-2" role="status">{t("noUnassignedLearners")}</span>
          ) : (
            <>
              <label htmlFor="assign-learner-select" className="text-sm font-semibold text-ink">
                {t("assignLearner")}
              </label>
              <select
                id="assign-learner-select"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                className={ADMIN_INPUT}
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
                className={ADMIN_PRIMARY_BUTTON}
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
            className={ADMIN_SECONDARY_BUTTON}
          >
            {tc("actions.cancel")}
          </button>
        </div>
      )}
    </div>
  );
}
