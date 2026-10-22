"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { RosterStudent, TeacherRosterEntry } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { AttentionReason, MasteryBar, MasteryChip } from "@/components/teacher/MasteryChip";
import { ClassOversightExceptions } from "@/components/oversight/ClassOversightExceptions";

// How each learner reached this teacher's roster — the two onboarding tracks converging
// (family-svc /api/teacher/roster `source`). Labels are English source-of-truth; lift to
// next-intl keys when the rest of teacher.students copy is translated.
const SOURCE_META: Record<TeacherRosterEntry["source"], { label: string; cls: string }> = {
  classroom: { label: "District", cls: "bg-sky-50 text-sky-600" },
  parent_invite: { label: "Parent invite", cls: "bg-primary/10 text-primary-dark" },
  both: { label: "District + Parent", cls: "bg-teal-50 text-teal-600" },
};

function SourceChip({ source }: { source: TeacherRosterEntry["source"] }) {
  const m = SOURCE_META[source];
  if (!m) return null;
  return <span className={cn("rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", m.cls)}>{m.label}</span>;
}

export default function TeacherStudentsPage() {
  const t = useTranslations("teacher.students");
  const tc = useTranslations("common");
  const students = useResult(() => api.listStudentsForTeacher(), []);
  const roster = useResult(() => api.listTeacherRoster(), []);
  const rows = students.data ?? [];
  const enrollmentById = React.useMemo(
    () => new Map((roster.data ?? []).map((e) => [e.learnerId, e])),
    [roster.data],
  );
  // Classes come from the server roster only (never inferred); first-seen order.
  const classrooms = React.useMemo(() => {
    const seen = new Map<string, string | undefined>();
    for (const e of roster.data ?? []) {
      if (e.classroomId && !seen.has(e.classroomId)) seen.set(e.classroomId, e.classroomName ?? undefined);
    }
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [roster.data]);
  const [selected, setSelected] = React.useState<RosterStudent | null>(null);
  const selectedEnrollment = selected ? enrollmentById.get(selected.id) : undefined;

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-[15px] text-muted">
            {students.status === "success" ? t("subtitle", { count: rows.length }) : tc("states.loading")}
          </p>
        </div>
        <Link
          href="/teacher/learners/provision"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <UserPlus className="size-4" aria-hidden /> Add learner
        </Link>
      </div>

      <div className="mt-4">
        {students.status === "loading" && <Loading label={tc("states.loading")} />}
        {students.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={students.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {students.status === "success" && rows.length === 0 && <EmptyState title={t("empty")} body={t("emptyBody")} variant="compact" />}
        {students.status === "success" && rows.length > 0 && (
          <div className="overflow-hidden rounded-[18px] border border-default bg-card">
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_0.8fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("colStudent")}</span><span>{t("colIep")}</span><span>{t("colMastery")}</span><span>{t("colActive")}</span><span />
            </div>
            {rows.map((r) => (
              <div key={r.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_0.8fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: r.avatarColor }}>{r.initials}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-extrabold text-ink">{r.name}</span>
                      {enrollmentById.get(r.id) && <SourceChip source={enrollmentById.get(r.id)!.source} />}
                      <AttentionReason attention={r.attention} />
                    </div>
                    <div className="text-xs text-muted">{r.focus}</div>
                  </div>
                </div>
                <span>
                  {r.hasIep
                    ? <span className="rounded-pill bg-primary/10 px-2.5 py-1 text-[11px] font-extrabold text-primary-dark">{t("iepYes")}</span>
                    : <span className="text-[13px] text-muted-faint">{t("iepNo")}</span>}
                </span>
                <MasteryChip mastery={r.mastery} pct={r.masteryPct} />
                <span className="text-[12.5px] text-muted">{r.lastActive}</span>
                <button type="button" onClick={() => setSelected(r)} className="justify-self-start rounded-[9px] border border-subtle bg-card px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("open")}</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {classrooms.length > 0 && (
        <div className="mt-6 space-y-4" data-testid="teacher-class-exceptions">
          {classrooms.map((c) => (
            <ClassOversightExceptions key={c.id} classroomId={c.id} classroomName={c.name} />
          ))}
        </div>
      )}

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={selected?.focus}
        icon={
          selected ? (
            <span className="grid size-12 place-items-center rounded-full text-[15px] font-extrabold text-white" style={{ background: selected.avatarColor }}>{selected.initials}</span>
          ) : undefined
        }
      >
        {selected && (
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="mb-1 text-xs font-bold text-muted-faint">{t("colIep")}</dt>
              <dd className="text-[14.5px] font-extrabold text-ink">{selected.hasIep ? t("iepYes") : t("iepNo")}</dd>
            </div>
            <div>
              <dt className="mb-1 text-xs font-bold text-muted-faint">{t("colMastery")}</dt>
              <dd className="text-[14.5px] font-extrabold">
                <MasteryChip mastery={selected.mastery} pct={selected.masteryPct} />
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-xs font-bold text-muted-faint">{t("colActive")}</dt>
              <dd className="text-[14.5px] font-extrabold text-ink">{selected.lastActive}</dd>
            </div>
            {selected.goalsCount != null && (
              <div>
                <dt className="mb-1 text-xs font-bold text-muted-faint">Goals</dt>
                <dd className="text-[14.5px] font-extrabold text-ink">{selected.goalsCount}</dd>
              </div>
            )}
            {selectedEnrollment && (
              <div>
                <dt className="mb-1 text-xs font-bold text-muted-faint">Enrollment</dt>
                <dd className="mt-0.5"><SourceChip source={selectedEnrollment.source} /></dd>
              </div>
            )}
            {selectedEnrollment?.parentEmail && (
              <div>
                <dt className="mb-1 text-xs font-bold text-muted-faint">Parent</dt>
                <dd className="text-[14.5px] font-extrabold text-ink">{selectedEnrollment.parentName ?? selectedEnrollment.parentEmail}</dd>
                {selectedEnrollment.parentName && <dd className="text-xs text-muted">{selectedEnrollment.parentEmail}</dd>}
              </div>
            )}
            <div className="col-span-2">
              <dt className="mb-1.5 text-xs font-bold text-muted-faint">{t("colMastery")}</dt>
              <dd>
                <MasteryBar mastery={selected.mastery} pct={selected.masteryPct} />
              </dd>
            </div>
          </dl>
        )}
      </Modal>
    </div>
  );
}
