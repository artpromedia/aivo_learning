"use client";
/**
 * L01 — Today with AIVO (LEARNER-TODAY-01,
 * design_handoff_aivo_day_one_intelligence): the coherent short plan.
 * Renders a SERVER-composed plan envelope — this component holds zero
 * planning logic. Partial/degraded envelopes show an honest banner; progress
 * counts completed plan items, never time-on-task.
 */
import { useCallback, useRef, useState } from "react";
import { todayCommandId } from "@/lib/today-command";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { displayNameFor } from "@aivo/identity-display";
import type { SourceEnvelope, TodayPlanItemVM } from "@aivo/adaptive-states";
import { planProgress } from "@aivo/adaptive-states";
import {
  choosePlanOption,
  startPlanItem,
  type DeferredWorkReason,
  type TodayPlanApiVM,
} from "@/lib/api/adaptive-plan";
import { formatDueDateTime, formatPlanDay } from "@/lib/today-plan-display";
import { useReceiptToast } from "@/components/adaptive/ReceiptToast";
import { ReadAloudButton } from "@/components/learner/ReadAloudButton";
import { WhyThisDrawer } from "@/components/learner/WhyThisDrawer";
import { TopicIntake } from "@/components/learner/TopicIntake";
import { TodayPlanCard } from "./TodayPlanCard";
import { HomePrimaryAction, HomeSecondaryActions } from "@/components/home/HomePrimaryAction";
import type { LearnerHomeDensity } from "@/components/home/contract";
import { CapabilityLinks } from "@/components/learning-experience/CapabilityLinks";
import { ClassroomLiveCard } from "@/components/learning-experience/ClassroomExperience";
import { DEFAULT_LEARNING_EXPERIENCE_FLAGS, type LearningExperienceFlags } from "@/lib/learning-experience/feature-disabled";
import { useCalmDimEverything, useLearnerRenderSettings } from "@/lib/a11y/low-stimulation";

export interface TodayScreenProps {
  envelope: SourceEnvelope<TodayPlanApiVM> & { data: TodayPlanApiVM };
  fallbackName: string;
  learnerId: string;
  reload: () => void;
  /**
   * GL-F11: the learner's support density, resolved by TodayGate through the
   * canonical presentation engine and threaded to every card. Today used to
   * render with no knowledge of the learner's support needs at all — the
   * cards hardcoded a 44px target and a hover animation regardless of a
   * profile that asks for 96px and zero motion.
   */
  density?: Pick<LearnerHomeDensity, "hitTarget" | "motionBudget">;
  /**
   * The age register from the presentation read, when it is known. The plan
   * carries its own server-composed `ageBand`; the profile read is the
   * canonical axis, so it wins where the two disagree. Age styling and
   * support level stay INDEPENDENT axes (D02) — this only selects the
   * greeting register, never the density.
   */
  youngerRegister?: boolean;
  classroomLiveSessions?: boolean;
  learningExperienceFlags?: LearningExperienceFlags;
}

export function TodayScreen({
  envelope,
  fallbackName,
  learnerId,
  reload,
  density,
  youngerRegister,
  classroomLiveSessions = false,
  learningExperienceFlags = DEFAULT_LEARNING_EXPERIENCE_FLAGS,
}: TodayScreenProps) {
  const t = useTranslations("learner.today");
  const locale = useLocale();
  const router = useRouter();
  const { show } = useReceiptToast();
  const [whyItem, setWhyItem] = useState<TodayPlanItemVM | null>(null);
  const { dimmed: calmDimmed } = useCalmDimEverything(learnerId);
  const { renderSettings, accessSupport } = useLearnerRenderSettings(learnerId);
  const photosensitive = accessSupport.photosensitive;
  const lowStimulation = calmDimmed || renderSettings.lowStimulation || photosensitive;
  const effectiveDensity = lowStimulation
    ? { hitTarget: density?.hitTarget ?? 48, motionBudget: 0 as const }
    : density;
  const plan = envelope.data;

  const startLocked = useRef(false);
  const startCommands = useRef(new Map<string, string>());
  const onStart = useCallback(
    async (item: TodayPlanItemVM) => {
      if (!item.href) return;
      if (item.kind === "choice") {
        setWhyItem(item);
        return;
      }
      const href = item.href;
      if (startLocked.current) return;
      startLocked.current = true;
      const key = `${plan.planId}:${item.id}`;
      const id = startCommands.current.get(key) ?? todayCommandId();
      startCommands.current.set(key, id);
      router.push(href);
      void startPlanItem(plan.planId, item.id, id).catch(() => undefined);
    },
    [plan.planId, router, reload],
  );

  const onChoose = useCallback(
    async (item: TodayPlanItemVM, choiceId: string) => {
      const result = await choosePlanOption(plan.planId, item.id, choiceId);
      setWhyItem(null);
      if (result.ok) {
        show({ message: t("choiceSaved"), receipt: result.receipt });
        reload();
      } else {
        show({ message: t("planUnavailableBody") });
      }
    },
    [plan.planId, show, t, reload],
  );

  const name =
    displayNameFor({ name: plan.greetingName, userId: learnerId }) ??
    displayNameFor({ name: fallbackName, userId: learnerId }) ??
    "";
  const younger = youngerRegister ?? plan.ageBand === "younger";
  const greeting = younger
    ? name
      ? t("greetingYoung", { name })
      : t("greetingYoungNoName")
    : name
      ? t("greeting", { name })
      : t("greetingNoName");
  // An unknown total renders no duration at all. This used to interpolate
  // `estMinutesTotal` unconditionally, so a plan whose items carried no
  // estimate promised "about 0 minutes" of work.
  const totalMinutes =
    typeof plan.estMinutesTotal === "number" && plan.estMinutesTotal > 0
      ? plan.estMinutesTotal
      : null;
  const coverage = plan.estMinutesKnownOf;
  const subline =
    totalMinutes === null
      ? t("madeForYouNoEstimate")
      : coverage && coverage.known < coverage.total
        // The total covers only part of the plan; say so rather than letting
        // it read as the whole day.
        ? t("madeForYouPartial", { minutes: totalMinutes })
        : t("madeForYou", { minutes: totalMinutes });
  const { done, total } = planProgress(plan.items);
  const banner =
    envelope.state === "partial"
      ? t("partialBanner")
      : envelope.state === "degraded"
        ? t("degradedBanner")
        : null;
  const deferredReasons = new Map(
    (plan.workload?.deferred ?? []).map(({ id, reason }) => [id, reason]),
  );
  const canWaitItems = [
    ...(plan.optionalItems ?? []),
    ...(plan.deferredItems ?? []),
  ].filter((item, index, items) => items.findIndex((candidate) => candidate.id === item.id) === index);
  const reasonCopy = (reason: DeferredWorkReason | undefined) => {
    if (reason === "time_budget") return t("savedForAnotherDay");
    if (reason === "rest_day" || reason === "offline_day") return t("restDay");
    return t("fitWhenWeKnowMore");
  };
  const planDay = formatPlanDay(plan.day, plan.timezone, locale);
  const primaryItem = plan.items.find(
    (item) =>
      item.kind === "resume" &&
      item.itemState !== "completed" &&
      item.itemState !== "unavailable",
  ) ?? plan.items.find(
    (item) => item.itemState !== "completed" && item.itemState !== "unavailable",
  );
  const otherPlanItems = plan.items.filter((item) => item.id !== primaryItem?.id);

  return (
    <section
      className={lowStimulation ? "mx-auto max-w-4xl shell-reduced-motion" : "mx-auto max-w-4xl"}
      data-low-stimulation={lowStimulation ? "true" : "false"}
      data-lowstim={lowStimulation ? "on" : "off"}
      data-photosensitive={photosensitive ? "true" : "false"}
      aria-label={greeting}
    >
      {banner ? (
        <p
          role="status"
          className="mb-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800"
        >
          {banner}
        </p>
      ) : null}
      {/* Stacks on phone for the same reason the cards do (F11): a fixed
          row put the greeting, the progress count and the read-aloud button
          in competition for 390px. */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-slate-900">
            {greeting}
          </h1>
          <p className="mt-1 text-sm font-bold text-slate-600">
            {subline}
            {" · "}
            <button
              type="button"
              className="font-extrabold text-violet-600 underline-offset-2 hover:underline"
              onClick={() => setWhyItem(plan.items.find((i) => i.whyThis) ?? null)}
            >
              {t("howMade")}
            </button>
          </p>
        </div>
        <div className="flex items-center gap-3 sm:shrink-0">
          {younger ? null : (
            <p className="text-xs font-extrabold text-slate-600" aria-live="polite">
              {t("progress", { done, total })}
            </p>
          )}
          <ReadAloudButton label={t("readAloud")} text={greeting + ". " + subline} />
        </div>
      </header>
      <CapabilityLinks learnerId={learnerId} flags={learningExperienceFlags} />
      <TopicIntake learnerId={learnerId} />
      <ClassroomLiveCard enabled={classroomLiveSessions} />
      {planDay ? <p className="mt-3 text-sm font-bold text-slate-600">{t("planDay", { date: planDay })}</p> : null}
      {!plan.workload?.conflict && typeof plan.workload?.remainingMinutes === "number" ? (
        <p className="mt-3 text-sm font-bold text-slate-600">
          {t("remainingToday", { minutes: plan.workload.remainingMinutes })}
        </p>
      ) : null}
      {plan.workloadSourceState && plan.workloadSourceState !== "live" ? (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-3 text-sm font-bold text-slate-600">
          <p>{t("planMayBeIncomplete")}</p>
          <HomeSecondaryActions>
            <button
              type="button"
              onClick={reload}
              className="inline-flex min-h-11 items-center rounded-action border border-default bg-card px-4 font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("retryPlan")}
            </button>
          </HomeSecondaryActions>
        </div>
      ) : null}
      {plan.workload?.conflict ? (
        <p role="status" className="mt-3 rounded-xl bg-violet-50 px-4 py-3 text-sm font-bold text-violet-900">
          {t("adultWillHelp")}
        </p>
      ) : null}
      {plan.requiredWork?.some((item) => item.requiredToday) ? (
        <section className="mt-5" aria-labelledby="needed-today-heading">
          <h2 id="needed-today-heading" className="mb-2 font-heading text-lg font-bold text-slate-900">
            {t("neededToday")}
          </h2>
          <ul className="flex flex-col gap-2">
            {plan.requiredWork.filter((item) => item.requiredToday).map((item) => {
              const due = formatDueDateTime(item.dueAt, plan.timezone, locale);
              return (
                <li key={item.id} className="rounded-2xl border border-default bg-card px-4 py-3">
                  {item.href ? (
                    <a href={item.href} className="font-extrabold text-primary hover:underline">{item.title}</a>
                  ) : (
                    <span className="font-extrabold text-slate-900">{item.title}</span>
                  )}
                  {due ? <p className="mt-1 text-xs font-bold text-slate-600">{t("dueAt", { date: due })}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <section className="mt-5" aria-labelledby="today-plan-heading">
        <h2 id="today-plan-heading" className="mb-2 font-heading text-lg font-bold text-slate-900">{t("todayPlan")}</h2>
        <div className="flex flex-col gap-3" data-testid="plan-list">
          {primaryItem ? (
            <TodayPlanCard
              key={primaryItem.id}
              item={primaryItem}
              onStart={onStart}
              onWhyThis={setWhyItem}
              density={effectiveDensity}
              primary
            />
          ) : (
            <HomePrimaryAction href="/learner/stages">{t("chooseLesson")}</HomePrimaryAction>
          )}
          {otherPlanItems.length > 0 ? (
            <section aria-labelledby="other-choices-heading" className="mt-2">
              <h3 id="other-choices-heading" className="mb-2 font-heading text-base font-bold text-slate-900">
                {t("otherChoices")}
              </h3>
              <div className="flex flex-col gap-3">
                {otherPlanItems.map((item) => (
                  <TodayPlanCard
                    key={item.id}
                    item={item}
                    onStart={onStart}
                    onWhyThis={setWhyItem}
                    density={effectiveDensity}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </section>
      {canWaitItems.length ? (
        <section className="mt-5" aria-labelledby="can-wait-heading">
          <h2 id="can-wait-heading" className="mb-2 font-heading text-lg font-bold text-slate-900">{t("canWait")}</h2>
          <div className="flex flex-col gap-3">
            {canWaitItems.map((item) => (
              <div key={item.id}>
                <TodayPlanCard item={item} onStart={onStart} onWhyThis={setWhyItem} density={effectiveDensity} />
                <p className="mt-1 px-2 text-xs font-semibold text-slate-600">
                  {reasonCopy(deferredReasons.get(item.id))}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <p className="mt-3 text-xs font-bold text-slate-600">{t("noTimers")}</p>
      <WhyThisDrawer
        item={whyItem}
        onClose={() => setWhyItem(null)}
        onStart={onStart}
        onChoose={onChoose}
      />
    </section>
  );
}
