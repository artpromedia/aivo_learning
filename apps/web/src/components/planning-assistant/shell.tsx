"use client";

/**
 * Planning Assistant — responsive shell (WS13 Slice 0).
 *
 * Desktop (≥1280): 3-pane rail | main | context. Tablet (≥834): rail
 * collapses to a top stepper, context becomes a toggled panel. Phone:
 * single stacked column. Panes are slots — the shell owns layout only;
 * every piece of state it renders arrives from the server via props.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AssistantProgress } from "./authority";

export function PlanningAssistantShell({
  mode,
  stages,
  currentStage,
  banner,
  rail,
  main,
  context,
  onExit,
}: {
  mode: "teacher" | "parent";
  stages: Array<{ id: string; label: string }>;
  currentStage: string;
  banner?: React.ReactNode;
  rail?: React.ReactNode;
  main: React.ReactNode;
  context?: React.ReactNode;
  onExit?: () => void;
}) {
  const t = useTranslations("assistant.shared.shell");
  const [contextOpen, setContextOpen] = React.useState(false);
  return (
    <div data-testid="assistant-shell" data-mode={mode} className="flex h-full min-h-0 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-violet-600">
            ✦
          </span>
          <h1 className="text-base font-bold text-slate-900">
            {mode === "teacher" ? t("teacherTitle") : t("parentTitle")}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {context ? (
            <button
              type="button"
              className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 xl:hidden"
              aria-expanded={contextOpen}
              onClick={() => setContextOpen((v) => !v)}
            >
              {t("context")}
            </button>
          ) : null}
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t("exit")}
            </button>
          ) : null}
        </div>
      </header>
      {banner ? <div className="px-4 pt-3">{banner}</div> : null}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-slate-50/60 p-3 md:block">
          <AssistantProgress stages={stages} current={currentStage} />
          {rail}
        </aside>
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4">
          {/* Phone stepper (rail hidden below md) */}
          <div className="mb-3 md:hidden">
            <AssistantProgress stages={stages} current={currentStage} />
          </div>
          {main}
        </main>
        {context ? (
          <aside
            className={
              "w-80 shrink-0 overflow-y-auto border-l border-slate-200 bg-white p-4 " +
              (contextOpen ? "block" : "hidden xl:block")
            }
          >
            {context}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
