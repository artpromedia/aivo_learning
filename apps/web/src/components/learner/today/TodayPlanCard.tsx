"use client";
/**
 * One Today-plan card (LEARNER-TODAY-01,
 * design_handoff_aivo_day_one_intelligence). Kind eyebrow + real tutor
 * identity + learner-safe title + honest status chip. `preparing` renders as
 * a calm dashed card with no primary CTA — never an error, never a dead
 * button.
 *
 * GL-F11 (design pack D02, "Today — phone 390 · stacked, no squeeze"):
 *
 *   1. The card was one fixed row — avatar 52px, flexible text, a 44px
 *      why-this circle, then the CTA. At 390px that is ~230px of fixed
 *      chrome, so the title was squeezed into what remained and wrapped
 *      mid-word or clipped. It now STACKS vertically below the `sm`
 *      breakpoint: the title wraps at full size and the CTA is full width.
 *   2. Both CTAs hardcoded `min-h-[44px]`. D02: "Today may not hardcode 44"
 *      — the target comes from the learner's support density (48px at
 *      standard up to 96px at pre-symbolic), and on phone the primary action
 *      gets at least the 60px D02 specifies. A learner who needs a 96px
 *      target was being handed a 44px one on the surface that is supposed to
 *      be their day.
 *   3. The hover lift ran regardless of the learner's motion budget, which
 *      is 0 at level 5 and 2 at level 4. It is now gated on that budget as
 *      well as the OS reduced-motion setting.
 *   4. `estMinutes` interpolated straight into the meta line, so a plan item
 *      with no estimate read "about 0 minutes" (and, once the type became
 *      honest, "about null minutes"). An unknown estimate now renders
 *      nothing at all — D02: "unknown estimate/progress render nothing —
 *      never 0".
 *
 * The anatomy D02 preserves — kind eyebrow, status chip (red = required work
 * only, never learner performance), meta line, dashed preparing cards with
 * no CTA — is unchanged.
 */
import { useTranslations } from "next-intl";
import { TutorAvatar } from "@aivo/learner-ui";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";
import type { LearnerHomeDensity } from "@/components/home/contract";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

// Every eyebrow tone must clear WCAG AA 4.5:1 on the white card (the
// 10.5px chips are small text — axe scans /learner in CI).
const KIND_COLOR: Record<TodayPlanItemVM["kind"], string> = {
  finished: "text-emerald-700",
  resume: "text-forest",
  due: "text-emerald-700",
  review: "text-amber-700",
  idea: "text-orange-700",
  choice: "text-cyan-700",
  build: "text-slate-600",
  reset: "text-pink-700",
};

/**
 * D02 specifies a 60px full-width primary CTA on phone. A learner whose
 * density asks for more than that keeps the larger target — the floor may
 * raise a target, never lower one.
 */
const PHONE_CTA_MIN_PX = 60;

/**
 * The density floor for a card rendered without a resolved presentation.
 * Matches the safe-unknown density: a read that has not landed is not
 * evidence that a learner needs less support.
 */
const SAFE_CARD_DENSITY: Pick<LearnerHomeDensity, "hitTarget" | "motionBudget"> = {
  hitTarget: 72,
  motionBudget: 0,
};

export interface TodayPlanCardProps {
  item: TodayPlanItemVM;
  onStart: (item: TodayPlanItemVM) => void;
  onWhyThis: (item: TodayPlanItemVM) => void;
  primary?: boolean;
  /**
   * The learner's support density, from the canonical presentation engine
   * (useLearnerPresentation → learnerDensityForMode). Omitted, the card uses
   * the safe-unknown floor rather than the least-supported rendering.
   */
  density?: Pick<LearnerHomeDensity, "hitTarget" | "motionBudget">;
}

export function TodayPlanCard({ item, onStart, onWhyThis, density, primary = false }: TodayPlanCardProps) {
  const t = useTranslations("learner.today");
  const d = density ?? SAFE_CARD_DENSITY;
  const completed = item.itemState === "completed";
  const unavailable = item.itemState === "unavailable";
  const title = item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : "");

  // An absent estimate is omitted, not rendered as a number.
  const minutes = typeof item.estMinutes === "number" && item.estMinutes > 0 ? item.estMinutes : null;
  const meta =
    minutes === null
      ? item.tutor.subjectLabel
        ? t("metaLineNoMinutes", { tutor: item.tutor.name, subject: item.tutor.subjectLabel })
        : t("metaLineTutorOnly", { tutor: item.tutor.name })
      : item.tutor.subjectLabel
        ? t("metaLine", { tutor: item.tutor.name, subject: item.tutor.subjectLabel, minutes })
        : t("metaLineNoSubject", { tutor: item.tutor.name, minutes });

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
  const primaryCta = primary;

  // The CTA target: the learner's density floor, and at least D02's 60px for
  // the phone-width full-width button.
  const ctaMinHeight = Math.max(d.hitTarget, PHONE_CTA_MIN_PX);
  // A learner with no motion budget gets no hover lift. `motion-reduce:`
  // still covers the OS setting for everyone else.
  const lift =
    d.motionBudget > 0 ? "transition hover:-translate-y-0.5 motion-reduce:transform-none " : "";
  const ctaClass =
    "flex w-full items-center justify-center rounded-action px-5 text-sm font-extrabold focus-visible:ring-[3px] focus-visible:ring-offset-2 sm:w-auto sm:shrink-0 " +
    lift +
    (primaryCta
      ? "action-primary bg-primary text-white focus-visible:ring-primary"
      : "border border-slate-200 bg-white text-slate-600 focus-visible:ring-slate-300");

  const whyAccess = useLearnerAccessTarget(
    `today-why-${item.id}`,
    `${title} — ${t("whyThis")}`,
    () => onWhyThis(item),
    Boolean(item.whyThis),
  );
  const startAccess = useLearnerAccessTarget(
    `today-start-${item.id}`,
    `${t(ctaKey)} ${title}`,
    () => onStart(item),
    !unavailable,
  );

  return (
    <div
      className={
        // Stacked by default (phone), one row from `sm` up. This is the F11
        // fix: no fixed avatar/text/why/CTA row at 390px.
        "flex flex-col gap-3 rounded-3xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:gap-4 " +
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
      data-plan-item-id={item.id}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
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
                "text-xs font-extrabold uppercase tracking-[0.12em] " + KIND_COLOR[item.kind]
              }
            >
              {t("kinds." + item.kind)}
            </span>
            <span
              className={
                "rounded-chip px-2.5 py-0.5 text-xs font-extrabold " +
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
          {/* Wraps at full size — never truncated to make room for chrome. */}
          <h3 className="mt-0.5 break-words font-heading text-lg font-semibold text-slate-900">
            {title}
          </h3>
          <p className="mt-0.5 text-sm font-bold text-slate-600">{meta}</p>
          {item.whyThis ? (
            // A DISCLOSURE under the meta line, not squeezed metadata in the
            // row. Labelled, so it is not a bare "?" to a screen reader.
            <button
              ref={whyAccess.ref}
              type="button"
              onClick={() => onWhyThis(item)}
              style={{ minHeight: d.hitTarget }}
              data-aac-highlighted={whyAccess.isHighlighted ? "true" : undefined}
              data-dwell-active={whyAccess.isDwelling ? "true" : undefined}
              className={
                "mt-1 inline-flex items-center gap-1 rounded-full px-2 text-xs font-extrabold text-ink hover:bg-surface focus-visible:ring-[3px] focus-visible:ring-forest focus-visible:ring-offset-2 " +
                lift +
                (whyAccess.isHighlighted ? " ring-[3px] ring-primary ring-offset-2" : "")
              }
            >
              {t("whyThis")}
              <span aria-hidden>▾</span>
            </button>
          ) : null}
        </div>
      </div>
      {unavailable ? null : item.href && item.kind !== "choice" ? (
        // Navigation CTAs are real links (the destination is honest, and the
        // primary mission CTA stays keyboard-reachable as an anchor); the
        // click handler only layers best-effort start telemetry on top.
        <a
          ref={startAccess.ref}
          href={item.href}
          onClick={(event) => {
            event.preventDefault();
            onStart(item);
          }}
          style={{ minHeight: ctaMinHeight }}
          className={
            ctaClass + (startAccess.isHighlighted ? " ring-[3px] ring-primary ring-offset-2" : "")
          }
          data-aac-highlighted={startAccess.isHighlighted ? "true" : undefined}
          data-dwell-active={startAccess.isDwelling ? "true" : undefined}
          data-primary-action={primary ? "" : undefined}
        >
          {t(ctaKey)}
        </a>
      ) : (
        <button
          ref={startAccess.ref}
          type="button"
          onClick={() => onStart(item)}
          style={{ minHeight: ctaMinHeight }}
          className={
            ctaClass + (startAccess.isHighlighted ? " ring-[3px] ring-primary ring-offset-2" : "")
          }
          data-aac-highlighted={startAccess.isHighlighted ? "true" : undefined}
          data-dwell-active={startAccess.isDwelling ? "true" : undefined}
          data-primary-action={primary ? "" : undefined}
        >
          {t(ctaKey)}
        </button>
      )}
    </div>
  );
}
