"use client";

import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import { RosterTable } from "@/components/teacher/RosterTable";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { RosterStudent, TeacherRosterEntry } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { TeacherReadFailure, useTeacherList } from "@/components/teacher/TeacherListRead";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { AttentionReason, MasteryBar, MasteryChip } from "@/components/teacher/MasteryChip";
import { ClassOversightExceptions } from "@/components/oversight/ClassOversightExceptions";
import { StaffDiscoveryEntryCard } from "@/components/discovery/StaffDiscoveryEntryCard";
import { TeacherPage, TeacherPageHeader, TeacherSection, TeacherStateFrame, TeacherStatePanel, TeacherSkeleton, TeacherChip, TEACHER_PRIMARY_BUTTON, TEACHER_COMPACT_BUTTON, TEACHER_MODAL, TEACHER_TABLE_WRAP, TEACHER_TH, TEACHER_TD } from "@/components/teacher/ui/TeacherPage";

function SourceChip({ source }: { source: TeacherRosterEntry["source"] }) {
  const t = useTranslations("teacher.students");
  return <TeacherChip>{t(`sources.${source}`)}</TeacherChip>;
}

export function TeacherStudentsClient() {
  const rebuilt = useEducatorChoice();
  const review = useTranslations("homeworkOversight");
  const t = useTranslations("teacher.students");
  const tc = useTranslations("common");
  const tWorkspace = useTranslations("adultWorkspace.entry");
  const students = useTeacherList(() => api.listStudentsForTeacher());
  const roster = useTeacherList(() => api.listTeacherRoster());
  const rows = students.rows;
  const ready = rows !== undefined && roster.rows !== undefined;
  const loading = students.loading || roster.loading;
  const enrollmentById = React.useMemo(
    () => new Map((roster.rows ?? []).map((e) => [e.learnerId, e])),
    [roster.rows],
  );
  // Classes come from the server roster only (never inferred); first-seen order.
  const classrooms = React.useMemo(() => {
    const seen = new Map<string, string | undefined>();
    for (const e of roster.rows ?? []) {
      if (e.classroomId && !seen.has(e.classroomId)) seen.set(e.classroomId, e.classroomName ?? undefined);
    }
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [roster.rows]);
  const [selected, setSelected] = React.useState<RosterStudent | null>(null);
  const selectedEnrollment = selected ? enrollmentById.get(selected.id) : undefined;

  return (
    <TeacherPage>
      <AdultWorkspaceEntry route={{ screen: "AC1", subview: "roster" }}>{tWorkspace("chooseLearner")}</AdultWorkspaceEntry>
      <TeacherPageHeader
        title={t("title")}
        description={ready ? rebuilt ? undefined : t("subtitle", { count: rows.length }) : loading ? tc("states.loading") : undefined}
        actions={ready && (
          <Link href="/teacher/learners/provision" className={TEACHER_PRIMARY_BUTTON}>
            <UserPlus className="size-4" aria-hidden /> {t("addLearner")}
          </Link>
        )}
      />

      <TeacherSection padded={false} aria-label={t("title")}>
        {loading && <TeacherStateFrame className="p-4"><TeacherSkeleton label={tc("states.loading")} /></TeacherStateFrame>}
        {students.failed && <TeacherReadFailure title={t("errorTitle")} read={students} />}
        {roster.failed && <TeacherReadFailure title={t("enrollment")} read={roster} />}
        {ready && rows.length === 0 && <TeacherStatePanel kind="empty" title={t("empty")} body={t("emptyBody")} />}
        {rebuilt && rows && rows.length > 0 && (
          <RosterTable rows={rows} onOpen={setSelected} source={id => {
            const enrollment = enrollmentById.get(id);
            return enrollment && <SourceChip source={enrollment.source} />;
          }} />
        )}
        {!rebuilt && rows && rows.length > 0 && (
          <div className={cn(TEACHER_MODAL, TEACHER_TABLE_WRAP, "border-0")}>
            <div className="min-w-[760px]">
            <div className={cn(TEACHER_TH, "grid grid-cols-[2fr_0.6fr_1fr_1fr_0.6fr] gap-3")}>
              <span>{t("colStudent")}</span><span>{t("colIep")}</span><span>{t("colMastery")}</span><span>{t("colActive")}</span><span />
            </div>
            {rows.map((r) => (
              <div key={r.id} className={cn(TEACHER_TD, "grid grid-cols-[2fr_0.6fr_1fr_1fr_0.6fr] items-center gap-3 last:border-0")}>
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-xs font-bold text-ink">{r.initials}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-ink">{r.name}</span>
                      {enrollmentById.get(r.id) && <SourceChip source={enrollmentById.get(r.id)!.source} />}
                      <AttentionReason attention={r.attention} />
                    </div>
                    <div className="text-xs text-ink-2">{r.focus}</div>
                  </div>
                </div>
                <span>
                  {r.hasIep
                    ? <TeacherChip>{t("iepYes")}</TeacherChip>
                    : <span className="text-sm text-ink-2">{t("iepNo")}</span>}
                </span>
                <MasteryChip mastery={r.mastery} pct={r.masteryPct} />
                <span className="text-xs text-ink-2">{r.lastActive}</span>
                <button type="button" onClick={() => setSelected(r)} className={cn(TEACHER_COMPACT_BUTTON, "justify-self-start")}>{t("open")}</button>
              </div>
            ))}
            </div>
          </div>
        )}
      </TeacherSection>

      {classrooms.length > 0 && (
        <div className="mt-6 space-y-4" data-testid="teacher-class-exceptions">
          {classrooms.map((c) => (
            <ClassOversightExceptions key={c.id} classroomId={c.id} classroomName={c.name} />
          ))}
        </div>
      )}

      <Modal
        className={TEACHER_MODAL}
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={selected?.focus}
        icon={
          selected ? (
            <span className="grid size-12 place-items-center rounded-full bg-surface text-base font-bold text-ink">{selected.initials}</span>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-4">
            {(selectedEnrollment?.source === "classroom" || selectedEnrollment?.source === "both") && <div className="flex flex-wrap gap-2">
              <AdultWorkspaceEntry route={{ screen: "ST1", source: "district", learnerId: selected.id }}>{tWorkspace("schoolSupportTeam")}</AdultWorkspaceEntry>
              <AdultWorkspaceEntry route={{ screen: "INV1", source: "district", learnerId: selected.id, subview: "guardian-request" }}>{tWorkspace("guardianContactRequest")}</AdultWorkspaceEntry>
            </div>}
            <Link className={TEACHER_COMPACT_BUTTON} href={`/teacher/students/${encodeURIComponent(selected.id)}/work`}>{review("title")}</Link>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="mb-1 text-xs font-bold text-ink-2">{t("colIep")}</dt>
                <dd className="text-sm font-bold text-ink">{selected.hasIep ? t("iepYes") : t("iepNo")}</dd>
              </div>
              <div>
                <dt className="mb-1 text-xs font-bold text-ink-2">{t("colMastery")}</dt>
                <dd className="text-sm font-bold">
                  <MasteryChip mastery={selected.mastery} pct={selected.masteryPct} />
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-xs font-bold text-ink-2">{t("colActive")}</dt>
                <dd className="text-sm font-bold text-ink">{selected.lastActive}</dd>
              </div>
              {selected.goalsCount != null && (
                <div>
                  <dt className="mb-1 text-xs font-bold text-ink-2">{t("goals")}</dt>
                  <dd className="text-sm font-bold text-ink">{selected.goalsCount}</dd>
                </div>
              )}
              {selectedEnrollment && (
                <div>
                  <dt className="mb-1 text-xs font-bold text-ink-2">{t("enrollment")}</dt>
                  <dd className="mt-0.5"><SourceChip source={selectedEnrollment.source} /></dd>
                </div>
              )}
              {selectedEnrollment?.parentEmail && (
                <div>
                  <dt className="mb-1 text-xs font-bold text-ink-2">{t("parent")}</dt>
                  <dd className="text-sm font-bold text-ink">{selectedEnrollment.parentName ?? selectedEnrollment.parentEmail}</dd>
                  {selectedEnrollment.parentName && <dd className="text-xs text-ink-2">{selectedEnrollment.parentEmail}</dd>}
                </div>
              )}
              <div className="col-span-2">
                <dt className="mb-1.5 text-xs font-bold text-ink-2">{t("colMastery")}</dt>
                <dd>
                  <MasteryBar mastery={selected.mastery} pct={selected.masteryPct} />
                </dd>
              </div>
            </dl>

            <StaffDiscoveryEntryCard
              learnerId={selected.id}
              learnerName={selected.name}
              returnTo="/teacher/students"
            />
          </div>
        )}
      </Modal>
    </TeacherPage>
  );
}

export default TeacherStudentsClient;
