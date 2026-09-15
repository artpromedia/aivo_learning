"use client";
/**
 * L01 — Today with AIVO (LEARNER-TODAY-01,
 * design_handoff_aivo_day_one_intelligence): the coherent short plan.
 * Renders a SERVER-composed plan envelope — this component holds zero
 * planning logic. Partial/degraded envelopes show an honest banner; progress
 * counts completed plan items, never time-on-task.
 */
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { SourceEnvelope, TodayPlanItemVM, TodayPlanVM } from "@aivo/adaptive-states";
import { planProgress } from "@aivo/adaptive-states";
import { choosePlanOption, startPlanItem } from "@/lib/api/adaptive-plan";
import { useReceiptToast } from "@/components/adaptive/ReceiptToast";
import { ReadAloudButton } from "@/components/learner/ReadAloudButton";
import { WhyThisDrawer } from "@/components/learner/WhyThisDrawer";
import { TodayPlanCard } from "./TodayPlanCard";
import type { LearnerHomeDensity } from "@/components/home/contract";

export interface TodayScreenProps {
  envelope: SourceEnvelope<TodayPlanVM> & { data: TodayPlanVM };
  fallbackName: string;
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
}

export function TodayScreen({
  envelope,
  fallbackName,
  reload,
  density,
  youngerRegister,
}: TodayScreenProps) {
  const t = useTranslations("learner.today");
  const router = useRouter();
  const { show } = useReceiptToast();
  const [whyItem, setWhyItem] = useState<TodayPlanItemVM | null>(null);
  const plan = envelope.data;

  const onStart = useCallback(
    async (item: TodayPlanItemVM) => {
      if (!item.href) return;
      if (item.kind === "choice") {
        setWhyItem(item);
        return;
      }
      const href = item.href;
      const result = await startPlanItem(plan.planId, item.id);
      if (!result.ok && result.state === "conflict") {
        // Stale plan — refetch rather than acting on yesterday's items.
        reload();
        return;
      }
      // Start events are best-effort telemetry; navigation still works and
      // the destination renders its own authoritative source state.
      router.push(href);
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

  const name = plan.greetingName || fallbackName;
  const younger = youngerRegister ?? plan.ageBand === "younger";
  const greeting = younger
    ? t("greetingYoung", { name })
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

  return (
    <section className="mx-auto max-w-4xl" aria-label={greeting}>
      {banner ? (
        <p
          role="status"
          className="mb-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-[13px] font-bold text-amber-800"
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
            <p className="text-[12.5px] font-extrabold text-slate-600" aria-live="polite">
              {t("progress", { done, total })}
            </p>
          )}
          <ReadAloudButton label={t("readAloud")} text={greeting + ". " + subline} />
        </div>
      </header>
      <div className="mt-5 flex flex-col gap-3" data-testid="plan-list">
        {plan.items.map((item) => (
          <TodayPlanCard
            key={item.id}
            item={item}
            onStart={onStart}
            onWhyThis={setWhyItem}
            density={density}
          />
        ))}
      </div>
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
