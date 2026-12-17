"use client";
/**
 * L01 — Today with AIVO (LEARNER-TODAY-01, P4, P7): the fallback short plan.
 * Renders a SERVER-composed plan envelope using Stage tokens and >=64px targets.
 * Planner internals (degraded/partial banners, incomplete-plan notices, retry
 * chrome, "How Aivo made this plan", duration promises, and per-card "Why this
 * next?") never appear on the learner view. Required blocked items (such as
 * Discovery waiting on a grown-up) appear above the plan in a calm neutral state.
 */
import * as React from "react";
import { useCallback, useRef, useState } from "react";
import { Compass } from "lucide-react";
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
import { formatDueDateTime } from "@/lib/today-plan-display";
import { useReceiptToast } from "@/components/adaptive/ReceiptToast";
import { ReadAloudButton } from "@/components/learner/ReadAloudButton";
import { WhyThisDrawer } from "@/components/learner/WhyThisDrawer";
import { TopicIntake } from "@/components/learner/TopicIntake";
import { TodayPlanCard } from "./TodayPlanCard";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";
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
   * canonical presentation engine and threaded to every card.
   */
  density?: Pick<LearnerHomeDensity, "hitTarget" | "motionBudget">;
  /**
   * The age register from the presentation read, when it is known. Age styling
   * and support level stay INDEPENDENT axes (D02) — this only selects the
   * greeting register, never the density.
   */
  youngerRegister?: boolean;
  classroomLiveSessions?: boolean;
  learningExperienceFlags?: LearningExperienceFlags;
}

function isDiscoveryItem(item: TodayPlanItemVM): boolean {
  const targetKind = (item as { target?: { kind?: string } }).target?.kind;
  return (
    targetKind === "discovery" ||
    item.id === "discovery:baseline" ||
    Boolean(item.titleKey && item.titleKey.startsWith("discovery"))
  );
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
  const tDiscovery = useTranslations("discoveryHold");
  const locale = useLocale();
  const router = useRouter();
  const { show } = useReceiptToast();
  const [whyItem, setWhyItem] = useState<TodayPlanItemVM | null>(null);
  const { dimmed: calmDimmed } = useCalmDimEverything(learnerId);
  const { renderSettings, accessSupport } = useLearnerRenderSettings(learnerId);
  const photosensitive = accessSupport.photosensitive;
  const lowStimulation = calmDimmed || renderSettings.lowStimulation || photosensitive;
  const effectiveDensity = lowStimulation
    ? { hitTarget: density?.hitTarget ?? 64, motionBudget: 0 as const }
    : density;
  const targetPx = Math.max(64, effectiveDensity?.hitTarget ?? 64);
  const plan = envelope.data;

  const startLocked = useRef(false);
  const startCommands = useRef(new Map<string, string>());
  const onStart = useCallback(
    async (item: TodayPlanItemVM) => {
      if (item.kind === "choice") {
        setWhyItem(item);
        return;
      }
      if (!item.href) return;
      const href = item.href;
      if (startLocked.current) return;
      startLocked.current = true;
      const key = `${plan.planId}:${item.id}`;
      const id = startCommands.current.get(key) ?? todayCommandId();
      startCommands.current.set(key, id);
      router.push(href);
      void startPlanItem(plan.planId, item.id, id).catch(() => undefined);
    },
    [plan.planId, router],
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
  const subline = t("madeForYouNoEstimate");
  const { done, total } = planProgress(plan.items);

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

  // Required blocked items (e.g., Discovery waiting for adult approval) render
  // above the plan in a calm neutral waiting state, never under "Other choices".
  const waitingRequiredItems = plan.items.filter(
    (item) => item.required && item.itemState === "unavailable",
  );
  const waitingIds = new Set(waitingRequiredItems.map((item) => item.id));
  const activePlanItems = plan.items.filter((item) => !waitingIds.has(item.id));

  const primaryItem =
    activePlanItems.find(
      (item) =>
        item.kind === "resume" &&
        item.itemState !== "completed" &&
        item.itemState !== "unavailable",
    ) ??
    activePlanItems.find(
      (item) => item.itemState !== "completed" && item.itemState !== "unavailable",
    );
  const otherPlanItems = activePlanItems.filter((item) => item.id !== primaryItem?.id);

  return (
    <section
      data-learner-stage=""
      data-theme="light"
      className={lowStimulation ? "mx-auto max-w-4xl shell-reduced-motion" : "mx-auto max-w-4xl"}
      style={
        {
          color: "var(--stage-color-ink)",
          ["--stage-action-minimum" as string]: `${targetPx}px`,
        } as React.CSSProperties
      }
      data-low-stimulation={lowStimulation ? "true" : "false"}
      data-lowstim={lowStimulation ? "on" : "off"}
      data-photosensitive={photosensitive ? "true" : "false"}
      aria-label={greeting}
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1
            className="font-heading text-3xl font-semibold tracking-tight"
            style={{ color: "var(--stage-color-ink)" }}
          >
            {greeting}
          </h1>
          <p className="mt-1 text-sm font-semibold" style={{ color: "var(--stage-color-muted)" }}>
            {subline}
          </p>
        </div>
        <div className="flex items-center gap-3 sm:shrink-0">
          {younger ? null : (
            <p
              className="text-xs font-bold"
              style={{ color: "var(--stage-color-muted)" }}
              aria-live="polite"
            >
              {t("progress", { done, total })}
            </p>
          )}
          <ReadAloudButton label={t("readAloud")} text={greeting + ". " + subline} size={targetPx} />
        </div>
      </header>
      <CapabilityLinks learnerId={learnerId} flags={learningExperienceFlags} />
      <TopicIntake learnerId={learnerId} />
      <ClassroomLiveCard enabled={classroomLiveSessions} />
      {waitingRequiredItems.map((item) => {
        const discovery = isDiscoveryItem(item);
        const heading = discovery
          ? tDiscovery("waitingTitle")
          : item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : t("preparing"));
        const body = discovery ? tDiscovery("waitingBody") : t("preparing");
        return (
          <section
            key={item.id}
            data-testid="today-waiting-state"
            role="status"
            className="mt-4 flex items-start gap-4 rounded-2xl border p-5"
            style={{
              background: "var(--stage-color-card)",
              borderColor: "var(--stage-color-line)",
              color: "var(--stage-color-ink)",
            }}
          >
            <Compass
              className="mt-1 h-6 w-6 shrink-0"
              style={{ color: "var(--stage-color-accent)" }}
              strokeWidth={1.75}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <h2
                className="font-heading text-xl font-semibold"
                style={{ color: "var(--stage-color-ink)" }}
              >
                {heading}
              </h2>
              <p
                className="mt-1 text-base leading-relaxed"
                style={{ color: "var(--stage-color-muted)" }}
              >
                {body}
              </p>
            </div>
          </section>
        );
      })}
      {!plan.workload?.conflict && typeof plan.workload?.remainingMinutes === "number" ? (
        <p className="mt-3 text-sm font-semibold" style={{ color: "var(--stage-color-muted)" }}>
          {t("remainingToday", { minutes: plan.workload.remainingMinutes })}
        </p>
      ) : null}
      {plan.workload?.conflict ? (
        <p
          role="status"
          className="mt-3 rounded-xl border px-4 py-3 text-sm font-semibold"
          style={{
            background: "var(--stage-color-coach)",
            borderColor: "var(--stage-color-coachBorder)",
            color: "var(--stage-color-ink)",
          }}
        >
          {t("adultWillHelp")}
        </p>
      ) : null}
      {plan.requiredWork?.some((item) => item.requiredToday) ? (
        <section className="mt-5" aria-labelledby="needed-today-heading">
          <h2
            id="needed-today-heading"
            className="mb-2 font-heading text-lg font-bold"
            style={{ color: "var(--stage-color-ink)" }}
          >
            {t("neededToday")}
          </h2>
          <ul className="flex flex-col gap-2">
            {plan.requiredWork
              .filter((item) => item.requiredToday)
              .map((item) => {
                const due = formatDueDateTime(item.dueAt, plan.timezone, locale);
                return (
                  <li
                    key={item.id}
                    className="rounded-2xl border px-4 py-3"
                    style={{
                      background: "var(--stage-color-card)",
                      borderColor: "var(--stage-color-line)",
                    }}
                  >
                    {item.href ? (
                      <a
                        href={item.href}
                        className="inline-flex items-center font-bold hover:underline"
                        style={{
                          minHeight: `${targetPx}px`,
                          color: "var(--stage-color-accent)",
                        }}
                      >
                        {item.title}
                      </a>
                    ) : (
                      <span className="font-bold" style={{ color: "var(--stage-color-ink)" }}>
                        {item.title}
                      </span>
                    )}
                    {due ? (
                      <p
                        className="mt-1 text-xs font-semibold"
                        style={{ color: "var(--stage-color-muted)" }}
                      >
                        {t("dueAt", { date: due })}
                      </p>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </section>
      ) : null}
      <section className="mt-5" aria-labelledby="today-plan-heading">
        <h2
          id="today-plan-heading"
          className="mb-2 font-heading text-lg font-bold"
          style={{ color: "var(--stage-color-ink)" }}
        >
          {t("todayPlan")}
        </h2>
        <div className="flex flex-col gap-3" data-testid="plan-list">
          {primaryItem ? (
            <TodayPlanCard
              key={primaryItem.id}
              item={primaryItem}
              onStart={onStart}
              density={effectiveDensity}
              primary
            />
          ) : (
            <HomePrimaryAction href="/learner/stages">{t("chooseLesson")}</HomePrimaryAction>
          )}
          {otherPlanItems.length > 0 ? (
            <section aria-labelledby="other-choices-heading" className="mt-2">
              <h3
                id="other-choices-heading"
                className="mb-2 font-heading text-base font-bold"
                style={{ color: "var(--stage-color-ink)" }}
              >
                {t("otherChoices")}
              </h3>
              <div className="flex flex-col gap-3">
                {otherPlanItems.map((item) => (
                  <TodayPlanCard
                    key={item.id}
                    item={item}
                    onStart={onStart}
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
          <h2
            id="can-wait-heading"
            className="mb-2 font-heading text-lg font-bold"
            style={{ color: "var(--stage-color-ink)" }}
          >
            {t("canWait")}
          </h2>
          <div className="flex flex-col gap-3">
            {canWaitItems.map((item) => (
              <div key={item.id}>
                <TodayPlanCard item={item} onStart={onStart} density={effectiveDensity} />
                <p
                  className="mt-1 px-2 text-xs font-semibold"
                  style={{ color: "var(--stage-color-muted)" }}
                >
                  {reasonCopy(deferredReasons.get(item.id))}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <WhyThisDrawer
        item={whyItem}
        onClose={() => setWhyItem(null)}
        onStart={onStart}
        onChoose={onChoose}
      />
    </section>
  );
}
