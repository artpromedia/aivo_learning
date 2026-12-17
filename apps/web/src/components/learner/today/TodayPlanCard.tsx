"use client";
/**
 * One Today-plan card (LEARNER-TODAY-01, D12, D11/D13).
 * Renders subject-first identity (neutral SubjectIcon + translated subject name),
 * learner-safe title, honest status chip (only when done, required, or neutral
 * preparing — never repeating the CTA label), and a >=64px Stage-token CTA.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";
import type { LearnerHomeDensity } from "@/components/home/contract";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";

/**
 * D11/D13 learner target floor: 64px minimum. A learner whose density asks
 * for more keeps the larger target — the floor may raise, never lower.
 */
const LEARNER_TARGET_MIN_PX = 64;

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
  onWhyThis?: (item: TodayPlanItemVM) => void;
  primary?: boolean;
  /**
   * The learner's support density, from the canonical presentation engine
   * (useLearnerPresentation → learnerDensityForMode). Omitted, the card uses
   * the safe-unknown floor rather than the least-supported rendering.
   */
  density?: Pick<LearnerHomeDensity, "hitTarget" | "motionBudget">;
}

function isDiscoveryItem(item: TodayPlanItemVM): boolean {
  const targetKind = (item as { target?: { kind?: string } }).target?.kind;
  return (
    targetKind === "discovery" ||
    item.id === "discovery:baseline" ||
    Boolean(item.titleKey && item.titleKey.startsWith("discovery"))
  );
}

export function TodayPlanCard({ item, onStart, density, primary = false }: TodayPlanCardProps) {
  const t = useTranslations("learner.today");
  const tSubject = useTranslations("subjectNames");
  const d = density ?? SAFE_CARD_DENSITY;
  const completed = item.itemState === "completed";
  const unavailable = item.itemState === "unavailable";
  const discovery = isDiscoveryItem(item);
  const title = item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : "");

  // Resolve localized subject name without exposing tutor identity.
  const rawSubject =
    item.subjectKey ??
    item.tutor?.subjectKey ??
    (item.tutor?.id ? subjectKeyForTutor(item.tutor.id) : null) ??
    (item.tutor?.subjectLabel || null);
  const subjectLabel = !discovery && rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";

  // An absent estimate is omitted, not rendered as a number.
  const minutes = typeof item.estMinutes === "number" && item.estMinutes > 0 ? item.estMinutes : null;
  const meta =
    minutes === null
      ? subjectLabel
        ? t("metaLineNoMinutes", { subject: subjectLabel })
        : ""
      : subjectLabel
        ? t("metaLine", { subject: subjectLabel, minutes })
        : t("metaLineNoSubject", { minutes });

  // Only show a status pill when it conveys status distinct from the CTA:
  // completed ("done"), required ("required"), or unavailable ("preparing").
  const statusKey = completed
    ? "done"
    : unavailable
      ? "preparing"
      : item.required
        ? "required"
        : null;

  const ctaKey = completed
    ? "revisit"
    : item.kind === "choice"
      ? "choose"
      : item.kind === "resume"
        ? "resume"
        : "start";
  const primaryCta = primary;

  const ctaMinHeight = Math.max(d.hitTarget, LEARNER_TARGET_MIN_PX);
  const lift =
    d.motionBudget > 0 ? "transition hover:-translate-y-0.5 motion-reduce:transform-none " : "";
  const ctaClass =
    "flex w-full items-center justify-center rounded-xl px-6 text-base font-semibold focus-visible:outline-[3px] focus-visible:outline-offset-[3px] sm:w-auto sm:shrink-0 " +
    lift;

  const startAccess = useLearnerAccessTarget(
    `today-start-${item.id}`,
    `${t(ctaKey)} ${title}`,
    () => onStart(item),
    !unavailable,
  );

  const cardStyle: React.CSSProperties = {
    background: unavailable ? "var(--stage-color-background)" : "var(--stage-color-card)",
    borderColor: "var(--stage-color-line)",
    borderStyle: unavailable ? "dashed" : "solid",
    color: "var(--stage-color-ink)",
  };

  const ctaStyle: React.CSSProperties = {
    minHeight: `${ctaMinHeight}px`,
    minWidth: `${ctaMinHeight}px`,
    ["--stage-action-minimum" as string]: `${ctaMinHeight}px`,
    background: primaryCta ? "var(--stage-color-accent)" : "var(--stage-color-card)",
    color: primaryCta ? "var(--stage-color-onAccent)" : "var(--stage-color-ink)",
    border: primaryCta ? "1px solid transparent" : "1px solid var(--stage-color-border)",
  };

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border p-5 shadow-sm sm:flex-row sm:items-center sm:gap-4"
      style={cardStyle}
      data-testid={"plan-card-" + item.kind}
      data-plan-item-id={item.id}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
        <span
          aria-hidden
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: "var(--stage-color-background)",
            color: "var(--stage-color-ink)",
            border: "1px solid var(--stage-color-line)",
          }}
        >
          <SubjectIcon
            subjectKey={rawSubject}
            tutorId={discovery ? null : item.tutor?.id}
            kind={discovery ? "discovery" : item.kind}
            className="h-7 w-7"
          />
        </span>
        <div className="min-w-0 flex-1">
          {!discovery || statusKey ? (
            <div className="flex flex-wrap items-center gap-2">
              {!discovery ? (
                <span
                  className="text-xs font-extrabold uppercase tracking-[0.12em]"
                  style={{ color: "var(--stage-color-muted)" }}
                >
                  {t("kinds." + item.kind)}
                </span>
              ) : null}
              {statusKey ? (
                <span
                  className="rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    background: "var(--stage-color-background)",
                    borderColor: "var(--stage-color-border)",
                    color: "var(--stage-color-ink)",
                  }}
                >
                  {t(statusKey)}
                </span>
              ) : null}
            </div>
          ) : null}
          <h3
            className="mt-0.5 break-words font-heading text-lg font-semibold"
            style={{ color: "var(--stage-color-ink)" }}
          >
            {title}
          </h3>
          {meta ? (
            <p className="mt-0.5 text-sm font-semibold" style={{ color: "var(--stage-color-muted)" }}>
              {meta}
            </p>
          ) : null}
        </div>
      </div>
      {unavailable ? null : item.href && item.kind !== "choice" ? (
        <a
          ref={startAccess.ref}
          href={item.href}
          onClick={(event) => {
            event.preventDefault();
            onStart(item);
          }}
          style={ctaStyle}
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
          style={ctaStyle}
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
