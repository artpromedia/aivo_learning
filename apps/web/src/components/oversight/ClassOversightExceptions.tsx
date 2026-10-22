"use client";

/**
 * Class-level actionable exceptions (Prompt 2 §6). Learners stay in roster
 * (display-name) order exactly as the server returns them — never ranked by
 * need or disability — and only factual exception kinds are listed. A
 * learner whose record could not be read is shown as unavailable, never as
 * "no exceptions".
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ClassOversightExceptions as ClassExceptions } from "@aivo/lesson-shell";
import { useResult } from "@/lib/api/useResult";
import { getClassOversightExceptions } from "@/lib/api/profile-visibility";
import { StateChip, failureReason } from "./OversightPanel";

export function ClassOversightExceptions({ classroomId, classroomName }: { classroomId: string; classroomName?: string }) {
  const t = useTranslations("oversight");
  const res = useResult(() => getClassOversightExceptions(classroomId), [classroomId]);
  let body: React.ReactNode;
  if (res.status === "loading") body = <p className="text-[12.5px] text-muted">{t("loading")}</p>;
  else if (res.status !== "success" || !res.data) {
    const reason = failureReason(res);
    body = (
      <div role="status" className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
        <StateChip state="unavailable" reason={reason} />
        <span>{t(`stateHelp.${reason}`)}</span>
        {reason === "service_unavailable" && (
          <button type="button" onClick={res.reload} className="min-h-11 rounded-lg px-2 font-extrabold text-primary underline">
            {t("retry")}
          </button>
        )}
      </div>
    );
  } else {
    const data: ClassExceptions = res.data;
    const flagged = data.learners.filter((l) => l.exceptions.length > 0);
    body = (
      <>
        {flagged.length === 0 && data.unavailable.length === 0 && (
          <p className="text-[13px] text-muted" data-testid="class-exceptions-none">{t("class.none")}</p>
        )}
        {flagged.length > 0 && (
          <ul className="space-y-2">
            {flagged.map((l) => (
              <li key={l.learnerId} className="rounded-xl border border-default bg-surface p-3" data-testid="class-exception-learner">
                <Link
                  href={`/teacher/students/${encodeURIComponent(l.learnerId)}/adaptive`}
                  className="text-[13.5px] font-extrabold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {l.displayName}
                </Link>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {l.exceptions.map((e, i) => (
                    <li key={`${e.kind}-${e.tutorSlug}-${i}`} className="rounded-full border border-default bg-card px-2 py-0.5 text-[11.5px] font-bold text-ink-2" data-kind={e.kind}>
                      {t(`gap.${e.kind}`)} · <span className="capitalize">{e.tutorSlug}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {data.unavailable.length > 0 && (
          <p role="status" className="mt-2 text-[12.5px] font-bold text-amber-800" data-testid="class-exceptions-unavailable">
            {t("class.unavailable", { count: data.unavailable.length })}
          </p>
        )}
      </>
    );
  }
  return (
    <section aria-labelledby={`class-ex-${classroomId}`} data-testid="class-exceptions" className="rounded-2xl border border-default bg-card p-5 shadow-card">
      <h3 id={`class-ex-${classroomId}`} className="font-heading text-[16px] font-bold text-ink">
        {classroomName ? t("class.titleNamed", { name: classroomName }) : t("class.title")}
      </h3>
      <p className="mt-0.5 text-[12.5px] text-muted">{t("class.subtitle")}</p>
      <div className="mt-3">{body}</div>
    </section>
  );
}
