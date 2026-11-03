"use client";

import * as React from "react";
import { TeacherPage, TeacherPageHeader, TeacherSection, TeacherStateFrame, TeacherStatePanel, TeacherSkeleton, TEACHER_PRIMARY_BUTTON, TEACHER_SECONDARY_BUTTON, TEACHER_COMPACT_BUTTON, TEACHER_ROW } from "@/components/teacher/ui/TeacherPage";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, FileText, Upload, Plus, PenLine } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { RosterStudent } from "@/lib/contracts/types";
import { ErrorState } from "@/components/states/ErrorState";
import { IepCreateWizard } from "@/components/iep/IepCreateWizard";

export default function TeacherIepCaseloadPage() {
  const t = useTranslations("iep.caseload");
  const tcreate = useTranslations("iep.create");
  const tc = useTranslations("common");
  const r = useResult(() => api.listStudentsForTeacher(), []);
  const [authoring, setAuthoring] = React.useState(false);

  if (authoring) {
    return <TeacherPage><TeacherSection><TeacherStateFrame className="[&_.bg-primary]:bg-action [&_.bg-primary\/10]:bg-surface [&_.border-violet-200]:border-default [&_.rounded-pill]:rounded-sm [&_.bg-gradient-primary]:bg-none [&_.bg-gradient-primary]:bg-action [&_.shadow-purple]:shadow-none [&_.text-primary]:text-ink [&_.text-muted]:text-ink-2 [&_.text-muted-faint]:text-ink-2"><IepCreateWizard backHref="/teacher/iep" /></TeacherStateFrame></TeacherSection></TeacherPage>;
  }

  return (
    <TeacherPage>
      <TeacherPageHeader title={t("title")} description={t("subtitle")} actions={
        <>
          <Link href="/teacher/implementation" className={TEACHER_SECONDARY_BUTTON}>{t("implementationCta")}</Link>
          <button type="button" onClick={() => setAuthoring(true)} className={TEACHER_PRIMARY_BUTTON}>
            <Plus className="size-4" aria-hidden /> {tcreate("cta")}
          </button>
        </>
      } />

      <TeacherSection aria-label={t("title")}>
        {r.status === "loading" && <TeacherSkeleton label={tc("states.loading")} />}
        {r.status === "error" && <TeacherStateFrame><ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} /></TeacherStateFrame>}
        {r.status === "success" && (r.data!.length === 0 ? (
          <TeacherStatePanel kind="empty" title={t("empty")} />
        ) : (
          <div className="flex flex-col gap-2.5">
            {r.data!.map((s) => <CaseRow key={s.id} s={s} />)}
          </div>
        ))}
      </TeacherSection>
    </TeacherPage>
  );
}

function CaseRow({ s }: { s: RosterStudent }) {
  const t = useTranslations("iep.caseload");
  const tcreate = useTranslations("iep.create");
  const avatar = (
    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-sm font-bold text-ink">{s.initials}</span>
  );
  const meta = (
    <div className="min-w-0 flex-1 basis-32">
      <div className="text-base font-bold text-ink">{s.name}</div>
      <div className="text-sm text-ink-2">{s.focus}</div>
    </div>
  );

  if (!s.hasIep) {
    return (
      <div className={TEACHER_ROW + " flex flex-wrap items-center gap-3"}>
        {avatar}{meta}
        <Link
          href={`/learners/${s.id}/iep/create`}
          className={TEACHER_COMPACT_BUTTON}
        >
          <PenLine className="size-3.5" aria-hidden /> {tcreate("authorCta")}
        </Link>
        <Link
          href={`/learners/${s.id}/iep/ingestion`}
          className={TEACHER_COMPACT_BUTTON}
        >
          <Upload className="size-3.5" aria-hidden /> {t("importIep")}
        </Link>
      </div>
    );
  }
  return (
    <Link
      href={`/learners/${s.id}/iep`}
      className="flex flex-wrap items-center gap-3 rounded-md border border-default bg-card px-4 py-3.5 transition-colors hover:border-default hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {avatar}{meta}
      <span className={TEACHER_COMPACT_BUTTON}>
        <FileText className="size-3.5" aria-hidden /> {t("openIep")}
      </span>
      <ChevronRight className="size-4 text-ink-2" aria-hidden />
    </Link>
  );
}
