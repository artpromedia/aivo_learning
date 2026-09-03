"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, FileText, Upload, Plus, PenLine } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { RosterStudent } from "@/lib/contracts/types";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { IepCreateWizard } from "@/components/iep/IepCreateWizard";

export default function TeacherIepCaseloadPage() {
  const t = useTranslations("iep.caseload");
  const tcreate = useTranslations("iep.create");
  const tc = useTranslations("common");
  const r = useResult(() => api.listStudentsForTeacher(), []);
  const [authoring, setAuthoring] = React.useState(false);

  if (authoring) {
    return <IepCreateWizard backHref="/teacher/iep" />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/teacher/implementation" className="inline-flex items-center gap-1.5 rounded-[11px] border border-default bg-card px-4 py-2.5 text-[13px] font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {t("implementationCta")}
          </Link>
          <button type="button" onClick={() => setAuthoring(true)} className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Plus className="size-[15px]" aria-hidden /> {tcreate("cta")}
          </button>
        </div>
      </div>

      <div className="mt-5">
        {r.status === "loading" && <Loading label={tc("states.loading")} />}
        {r.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />}
        {r.status === "success" && (r.data!.length === 0 ? (
          <EmptyState title={t("empty")} />
        ) : (
          <div className="flex flex-col gap-2.5">
            {r.data!.map((s) => <CaseRow key={s.id} s={s} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

function CaseRow({ s }: { s: RosterStudent }) {
  const t = useTranslations("iep.caseload");
  const tcreate = useTranslations("iep.create");
  const avatar = (
    <span className="grid size-11 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: s.avatarColor }}>{s.initials}</span>
  );
  const meta = (
    <div className="flex-1">
      <div className="text-[15px] font-extrabold text-ink">{s.name}</div>
      <div className="text-[13px] text-muted">{s.focus}</div>
    </div>
  );

  if (!s.hasIep) {
    return (
      <div className="flex flex-wrap items-center gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5">
        {avatar}{meta}
        <Link
          href={`/learners/${s.id}/iep/create`}
          className="inline-flex items-center gap-1.5 rounded-pill bg-primary/10 px-3 py-1.5 text-xs font-extrabold text-primary-dark transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <PenLine className="size-3.5" aria-hidden /> {tcreate("authorCta")}
        </Link>
        <Link
          href={`/learners/${s.id}/iep/ingestion`}
          className="inline-flex items-center gap-1.5 rounded-pill bg-surface px-3 py-1.5 text-xs font-extrabold text-muted-faint transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Upload className="size-3.5" aria-hidden /> {t("importIep")}
        </Link>
      </div>
    );
  }
  return (
    <Link
      href={`/learners/${s.id}/iep`}
      className="flex items-center gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      {avatar}{meta}
      <span className="inline-flex items-center gap-1.5 rounded-pill bg-primary/10 px-3 py-1.5 text-xs font-extrabold text-primary-dark">
        <FileText className="size-3.5" aria-hidden /> {t("openIep")}
      </span>
      <ChevronRight className="size-4 text-muted-faint" aria-hidden />
    </Link>
  );
}
