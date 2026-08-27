"use client";
/**
 * One Today-plan card (LEARNER-TODAY-01,
 * design_handoff_aivo_day_one_intelligence). Kind eyebrow + real tutor
 * identity + learner-safe title + honest status chip. `preparing` renders as
 * a calm dashed card with no primary CTA — never an error, never a dead
 * button. Red chips mark required work only, never learner performance.
 */
import { useTranslations } from "next-intl";
import { TutorAvatar } from "@aivo/learner-ui";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";

// Every eyebrow tone must clear WCAG AA 4.5:1 on the white card (the
// 10.5px chips are small text — axe scans /learner in CI).
const KIND_COLOR: Record<TodayPlanItemVM["kind"], string> = {
  finished: "text-emerald-700",
  resume: "text-violet-600",
  due: "text-emerald-700",
  review: "text-amber-700",
  idea: "text-orange-700",
  choice: "text-cyan-700",
  build: "text-slate-600",
  reset: "text-pink-700",
};

export interface TodayPlanCardProps {
  item: TodayPlanItemVM;
  onStart: (item: TodayPlanItemVM) => void;
  onWhyThis: (item: TodayPlanItemVM) => void;
}

export function TodayPlanCard({ item, onStart, onWhyThis }: TodayPlanCardProps) {
  const t = useTranslations("learner.today");
  const completed = item.itemState === "completed";
  const unavailable = item.itemState === "unavailable";
  const title = item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : "");
  const meta = item.tutor.subjectLabel
    ? t("metaLine", { tutor: item.tutor.name, subject: item.tutor.subjectLabel, minutes: item.estMinutes })
    : t("metaLineNoSubject", { tutor: item.tutor.name, minutes: item.estMinutes });
  const statusKey = completed
    ? "done"
    : unavailable
      ? "preparing"
      : item.required
        ? "required"
        : item.kind === "review"
          ? "review"
          : item.kind === "choice"
            ? "flexible"
            : item.kind === "resume"
              ? "resume"
              : "start";
  const ctaKey = completed
    ? "revisit"
    : item.kind === "choice"
      ? "choose"
      : item.kind === "resume"
        ? "resume"
        : "start";
  const primaryCta = !completed && item.kind !== "choice";

  return (
    <div
      className={
        "flex items-center gap-4 rounded-3xl border bg-white p-4 shadow-sm " +
        // No opacity mute on completed cards: axe blends ancestor opacity
        // into every child's computed colors (emerald-700 → 4.31:1 on CI),
        // so the muted look comes from the tint + ghost CTA alone.
        (completed
          ? "border-emerald-100 bg-emerald-50/30 "
          : unavailable
            ? "border-dashed border-slate-200 bg-slate-50/60 "
            : "border-slate-100 ")
      }
      data-testid={"plan-card-" + item.kind}
    >
      <TutorAvatar
        name={item.tutor.name}
        src={"/images/tutors/" + item.tutor.id + ".png"}
        tintColor={item.tutor.tint}
        size={52}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={
              "text-[10.5px] font-extrabold uppercase tracking-[0.12em] " + KIND_COLOR[item.kind]
            }
          >
            {t("kinds." + item.kind)}
          </span>
          <span
            className={
              "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold " +
              (item.required && !completed
                ? "bg-red-50 text-red-700"
                : completed
                  ? "bg-emerald-50 text-emerald-800"
                  : unavailable
                    ? "bg-slate-100 text-slate-600"
                    : "bg-violet-50 text-violet-600")
            }
          >
            {t(statusKey)}
          </span>
        </div>
        <h3 className="mt-0.5 font-heading text-lg font-semibold text-slate-900">{title}</h3>
        <p className="mt-0.5 text-[13px] font-bold text-slate-600">{meta}</p>
      </div>
      {item.whyThis ? (
        <button
          type="button"
          aria-label={t("whyThis")}
          onClick={() => onWhyThis(item)}
          className="h-11 w-11 shrink-0 rounded-full border border-slate-100 bg-white text-[15px] font-extrabold text-violet-600 hover:bg-violet-50 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2"
        >
          ?
        </button>
      ) : null}
      {unavailable ? null : item.href && item.kind !== "choice" ? (
        // Navigation CTAs are real links (the destination is honest, and the
        // primary mission CTA stays keyboard-reachable as an anchor); the
        // click handler only layers best-effort start telemetry on top.
        <a
          href={item.href}
          onClick={(event) => {
            event.preventDefault();
            onStart(item);
          }}
          className={
            "flex min-h-[44px] shrink-0 items-center rounded-full px-5 text-[13px] font-extrabold transition hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-offset-2 motion-reduce:transform-none " +
            (primaryCta
              ? "bg-gradient-to-r from-violet-600 to-violet-700 text-white shadow-2xl shadow-purple-900/40 focus-visible:ring-violet-400"
              : "border border-slate-200 bg-white text-slate-600 focus-visible:ring-slate-300")
          }
        >
          {t(ctaKey)}
        </a>
      ) : (
        <button
          type="button"
          onClick={() => onStart(item)}
          className={
            "min-h-[44px] shrink-0 rounded-full px-5 text-[13px] font-extrabold transition hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-offset-2 motion-reduce:transform-none " +
            (primaryCta
              ? "bg-gradient-to-r from-violet-600 to-violet-700 text-white shadow-2xl shadow-purple-900/40 focus-visible:ring-violet-400"
              : "border border-slate-200 bg-white text-slate-600 focus-visible:ring-slate-300")
          }
        >
          {t(ctaKey)}
        </button>
      )}
    </div>
  );
}
