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

export interface TodayScreenProps {
  envelope: SourceEnvelope<TodayPlanVM> & { data: TodayPlanVM };
  fallbackName: string;
  reload: () => void;
}

export function TodayScreen({ envelope, fallbackName, reload }: TodayScreenProps) {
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
  const greeting =
    plan.ageBand === "younger"
      ? t("greetingYoung", { name })
      : name
        ? t("greeting", { name })
        : t("greetingNoName");
  const subline = t("madeForYou", { minutes: plan.estMinutesTotal });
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
      <header className="flex items-center gap-4">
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
        {plan.ageBand === "younger" ? null : (
          <p className="text-[12.5px] font-extrabold text-slate-600" aria-live="polite">
            {t("progress", { done, total })}
          </p>
        )}
        <ReadAloudButton label={t("readAloud")} text={greeting + ". " + subline} />
      </header>
      <div className="mt-5 flex flex-col gap-3" data-testid="plan-list">
        {plan.items.map((item) => (
          <TodayPlanCard key={item.id} item={item} onStart={onStart} onWhyThis={setWhyItem} />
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
