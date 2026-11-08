"use client";

/**
 * K-A1 — a parent's view of K progress (contract K4), PreK observations kept
 * separate (prek-observation/1, adult-reported) and try-at-home tasks (K5).
 * Each section fails on its own with a retry; none invents a status.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { KPrekStatus, KResult, KSubjectProgress, KTryAtHomeTask } from "./kModel";

export type KProgressSection = "subjects" | "prek" | "tryAtHome";

export interface KParentProgressProps {
  learnerName: string;
  subjects: KResult<KSubjectProgress[]>;
  prek?: KResult<{ subject: string; title: string; status: KPrekStatus }[]> | null;
  tryAtHome?: KResult<KTryAtHomeTask[]> | null;
  onTryAtHome?: (taskId: string, outcome: "tried" | "not_yet") => Promise<KResult<unknown>>;
  onRetry?: (section: KProgressSection) => void;
}

const STATUS_KEY = {
  not_started: "status.not_started",
  emerging: "status.emerging",
  developing: "status.developing",
  secure: "status.secure",
} as const;
const PREK_STATUS_KEY = {
  not_measured: "prekStatus.not_measured",
  emerging: "prekStatus.emerging",
  observed_independent: "prekStatus.observed_independent",
} as const;

const STATUS_CLASS = { not_started: "bg-gray-100", emerging: "bg-amber-100", developing: "bg-violet-100", secure: "bg-emerald-100" } as const;

export function KParentProgress({ learnerName, subjects, prek, tryAtHome, onTryAtHome, onRetry }: KParentProgressProps) {
  const t = useTranslations("learner.kindergarten");
  const [answered, setAnswered] = React.useState<Record<string, "tried" | "not_yet" | "failed">>({});

  const failed = (section: KProgressSection) => (
    <div role="alert" className="rounded-xl bg-amber-100 p-3 text-sm" data-testid={`k-progress-failed-${section}`}>
      {t("progress.loadFailed")}{" "}
      {onRetry ? (
        <button type="button" className="font-bold underline" onClick={() => onRetry(section)}>
          {t("retry")}
        </button>
      ) : null}
    </div>
  );

  return (
    <section className="flex flex-col gap-4 lg:flex-row" data-testid="k-parent-progress" aria-label={`${learnerName} · ${t("progress.title")}`}>
      <div className="flex flex-1 flex-col gap-4">
        <h2 className="text-lg font-bold">{t("progress.title")}</h2>
        {!subjects.ok ? failed("subjects") : subjects.data.length === 0 ? (
          <p className="text-sm text-gray-600">{t("progress.empty")}</p>
        ) : (
          subjects.data.map((s) => (
            <div key={s.subject} className="rounded-2xl border border-[#e4def0] bg-white p-4" data-subject={s.subject}>
              <h3 className="mb-2 font-bold">{s.title}</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="py-1">{t("progress.skill")}</th>
                    <th className="py-1">{t("progress.status")}</th>
                    <th className="py-1">{t("progress.basis")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.skills.map((k) => (
                    <tr key={k.skillId} className="border-t border-gray-100">
                      <td className="py-1">{k.title}</td>
                      <td className="py-1">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLASS[k.status]}`} data-status={k.status}>
                          {t(STATUS_KEY[k.status])}
                        </span>
                      </td>
                      <td className="py-1">
                        {k.status === "not_started" ? "—" : t("progress.basisCounts", { independent: k.independentCount, supported: k.supportedCount })}
                        {k.teacherChecked ? ` · ${t("progress.teacherChecked")}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 rounded-lg bg-violet-50 p-2 text-xs">{t("progress.withHelpNote")}</p>
            </div>
          ))
        )}
      </div>
      <div className="flex w-full flex-col gap-4 lg:w-72">
        {tryAtHome ? (
          <div className="rounded-2xl border border-[#e4def0] bg-white p-4">
            <h3 className="mb-2 font-bold">{t("tryAtHome.title")}</h3>
            {!tryAtHome.ok ? failed("tryAtHome") : tryAtHome.data.map((task) => (
              <div key={task.taskId} className="mb-3" data-testid={`k-try-${task.taskId}`}>
                <b className="block text-sm">{task.title}</b>
                <p className="text-sm text-gray-600">{task.body}</p>
                {onTryAtHome ? (
                  <div className="mt-2 flex gap-2">
                    {(["tried", "not_yet"] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={answered[task.taskId] === o}
                        className="flex-1 rounded-lg border-2 border-[#e4def0] p-2 text-xs font-bold aria-pressed:border-violet-600"
                        onClick={async () => {
                          const r = await onTryAtHome(task.taskId, o);
                          setAnswered((a) => ({ ...a, [task.taskId]: r.ok ? o : "failed" }));
                        }}
                      >
                        {o === "tried" ? t("tryAtHome.tried") : t("tryAtHome.notYet")}
                      </button>
                    ))}
                  </div>
                ) : null}
                {answered[task.taskId] === "failed" ? <p role="alert" className="mt-1 text-xs">{t("submitFailed")}</p> : null}
              </div>
            ))}
          </div>
        ) : null}
        {prek ? (
          <div className="rounded-2xl border border-[#e4def0] bg-white p-4" data-testid="k-prek-panel">
            <h3 className="mb-2 font-bold">{t("progress.prekTitle")}</h3>
            {!prek.ok ? failed("prek") : (
              <ul className="text-sm">
                {prek.data.map((p) => (
                  <li key={p.subject}>
                    {p.title}: <span className="font-bold">{t(PREK_STATUS_KEY[p.status])}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-gray-600">{t("progress.prekNote")}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
