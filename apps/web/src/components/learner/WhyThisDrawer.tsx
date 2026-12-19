"use client";
/**
 * L02 — "Why this next?" explainer (LEARNER-WHYTHIS-02,
 * design_handoff_aivo_day_one_intelligence). Right drawer ≥1024px; bottom
 * sheet below (CSS only). Section bodies are either REAL authored content
 * (lesson byEnd/why, tutor promise) or chrome keys from the catalog — never
 * client-invented explanations, never probabilities for learners.
 */
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";

export interface WhyThisDrawerProps {
  item: TodayPlanItemVM | null;
  onClose: () => void;
  onStart: (item: TodayPlanItemVM) => void;
  onChoose: (item: TodayPlanItemVM, choiceId: string) => void;
}

export function WhyThisDrawer({ item, onClose, onStart, onChoose }: WhyThisDrawerProps) {
  const t = useTranslations("learner.whyThis");
  const tt = useTranslations("learner.today");
  const closeRef = useRef<HTMLButtonElement>(null);
  const why = item?.whyThis ?? null;

  useEffect(() => {
    if (!item) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item || !why) return null;

  const title =
    item.title ?? (item.titleKey ? tt("titles." + item.titleKey, item.titleParams ?? {}) : "");
  const isChoice = item.kind === "choice";

  return (
    <>
      <button
        aria-hidden
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 z-40 cursor-default bg-slate-900/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[86vh] flex-col rounded-t-3xl bg-white shadow-2xl lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:h-full lg:max-h-none lg:w-[432px] lg:rounded-none"
      >
        <header className="flex items-center gap-3 border-b border-slate-100 p-5">
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-xl text-xl"
            style={{ backgroundColor: "var(--stage-color-background, #f6f4fb)" }}
          >
            <SubjectIcon subjectKey={item.subjectKey ?? item.tutor?.subjectKey} tutorId={item.tutor?.id} kind={item.kind} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-violet-600">
              {t("title")}
            </p>
            <h2 className="truncate font-heading text-lg font-semibold text-slate-900">
              {title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="h-11 w-11 rounded-full bg-slate-100 text-sm font-extrabold text-slate-600 hover:bg-slate-200 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2"
          >
            ✕
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {why.sections.map((section) => (
            <section key={section.headingKey}>
              <h3 className="mb-1 text-xs font-extrabold uppercase tracking-[0.12em] text-slate-600">
                {t(section.headingKey)}
              </h3>
              <p className="text-sm font-semibold leading-relaxed text-slate-700">
                {section.body ??
                  (section.bodyKey ? t("bodies." + section.bodyKey, section.params ?? {}) : "")}
              </p>
            </section>
          ))}
          {why.evidence.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {why.evidence.map((chip) => (
                <StateChip key={chip.label} tone={chip.tone}>
                  {chip.label}
                </StateChip>
              ))}
            </div>
          ) : null}
          {why.choices.length > 0 ? (
            <section>
              <h3 className="mb-2 text-xs font-extrabold uppercase tracking-[0.12em] text-slate-600">
                {t("chooseHow")}
              </h3>
              <div className="flex flex-col gap-2">
                {why.choices.map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => onChoose(item, choice.id)}
                    className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3 text-left hover:border-violet-200 hover:bg-violet-50/40 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2"
                  >
                    <span aria-hidden className="text-xl">
                      {choice.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-extrabold text-slate-900">
                        {choice.title}
                      </span>
                      <span className="block text-xs font-semibold text-slate-600">
                        {choice.subtitle}
                      </span>
                    </span>
                    <span aria-hidden className="font-extrabold text-violet-600">
                      →
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
        <footer className="flex items-center gap-3 border-t border-slate-100 p-4">
          <p className="flex-1 text-xs font-bold text-slate-600">{t("footers." + why.footerKey)}</p>
          {isChoice ? null : (
            <button
              type="button"
              onClick={() => onStart(item)}
              className="min-h-[44px] rounded-full bg-gradient-to-r from-violet-600 to-violet-700 px-6 text-sm font-extrabold text-white shadow-2xl shadow-purple-900/40 hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transform-none"
            >
              {t(why.ctaLabelKey)}
            </button>
          )}
        </footer>
      </aside>
    </>
  );
}
