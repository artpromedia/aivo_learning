"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, Check } from "lucide-react";
import type { ActivityEvent, Result } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/time";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { useCaregiverScope } from "./CaregiverScope";

const FEED_EMOJI: Record<ActivityEvent["kind"], { emoji: string; bg: string }> = {
  lesson: { emoji: "📚", bg: "bg-emerald-50" },
  mastery: { emoji: "📈", bg: "bg-sky-50" },
  message: { emoji: "💬", bg: "bg-primary/10" },
  streak: { emoji: "🎯", bg: "bg-primary/10" },
  iep: { emoji: "📋", bg: "bg-amber-50" },
  tutor: { emoji: "⭐", bg: "bg-amber-50" },
};
const KPI_COLOR = ["text-teal-600", "text-primary", "text-amber-600", "text-sky-500"];

export function CaregiverHome({ name }: { name: string }) {
  const t = useTranslations("caregiver.home");
  const tca = useTranslations("caregiver");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const { status: scopeStatus, activeLearnerId, activeLearner, invitingParentName, nameFor } = useCaregiverScope();
  const learnerId = activeLearnerId ?? "";
  // The child's real name, or a localized stand-in — never an id fragment.
  const learnerName = (activeLearner ? nameFor(activeLearner.learnerId) : null) ?? tc("aLearner");
  const inviterName = invitingParentName ?? tc("theParent");
  // Never fire with an empty learnerId (family-svc would 404 on
  // `/api/family/learners//engagement`), but once the scope settles with no
  // learner, resolve empty — a caregiver with no grants yet must see the real
  // empty state, not a spinner that never ends.
  const scoped = <T,>(fetcher: (id: string) => Promise<Result<T>>, empty: T) =>
    () => {
      if (learnerId) return fetcher(learnerId);
      if (scopeStatus === "loading") return new Promise<never>(() => {});
      return Promise.resolve({ status: "success" as const, data: empty });
    };
  const engagement = useResult(scoped((id) => api.getLearnerEngagement(id), undefined as never), [learnerId, scopeStatus]);
  const mastery = useResult(scoped((id) => api.getMasteryMap(id), undefined as never), [learnerId, scopeStatus]);
  const feed = useResult(scoped((id) => api.getActivityFeed(id), []), [learnerId, scopeStatus]);

  // Cheers are REAL messages into the caregiver's care-team thread (comms-svc),
  // matching the mobile app — never a local-state-only fake success.
  const conversations = useResult(() => api.listConversations(), []);
  const [cheerSent, setCheerSent] = React.useState(false);
  const [cheerPending, setCheerPending] = React.useState(false);
  const cheers = t.raw("cheers") as string[];
  const [lastCheer, setLastCheer] = React.useState<string | null>(null);
  const sendCheer = async (cheer: string) => {
    if (cheerPending) return;
    const firstThread = conversations.data?.[0];
    if (!firstThread) {
      toast(t("cheerNoThread"), { tone: "error" });
      return;
    }
    setCheerPending(true);
    const res = await api.sendMessage(firstThread.id, cheer);
    setCheerPending(false);
    if (res.status !== "success") {
      toast(res.error?.message ?? tc("states.errorBody"), { tone: "error" });
      return;
    }
    setLastCheer(cheer);
    setCheerSent(true);
    toast(t("cheerSent", { learner: learnerName }), { tone: "success" });
    window.setTimeout(() => setCheerSent(false), 2600);
  };

  const kpis = [
    { key: "dayStreak", value: engagement.data ? String(engagement.data.currentStreakDays) : "—" },
    { key: "lessonsToday", value: engagement.data ? String(engagement.data.lessonsToday) : "—" },
    { key: "stars", value: engagement.data ? String(engagement.data.stars) : "—" },
    { key: "readingMastery", value: mastery.data ? `${mastery.data.overallPct}%` : "—" },
  ];

  return (
    <div>
      {/* access banner — parent-derived scope */}
      <div className="mb-5 flex items-start gap-3 rounded-[16px] border border-amber-200 bg-amber-50/70 px-4 py-3.5">
        <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />
        <div>
          <div className="text-[13px] font-extrabold text-amber-800">{tca("accessTitle")}</div>
          <div className="text-[12.5px] text-amber-900/80">{tca("accessBody", { inviter: inviterName, learner: learnerName })}</div>
        </div>
      </div>

      <h1 className="font-heading text-[30px] font-bold text-ink">{t("greeting", { name })}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: learnerName })}</p>
      <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-muted">{t("intro", { learner: learnerName, inviter: inviterName })}</p>

      <h2 className="mb-3 mt-6 text-xs font-extrabold uppercase tracking-[0.1em] text-muted-faint">{t("glance", { learner: learnerName })}</h2>
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <div key={k.key} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{t(`kpis.${k.key}`)}</div>
            <div className={cn("mt-1 font-heading text-[28px] font-bold", KPI_COLOR[i % 4])}>{k.value}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* live updates */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-heading text-base font-bold text-ink">{t("liveTitle")}</div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-500">
              <span className="size-2 animate-pulse-soft rounded-full bg-emerald-500" /> {t("live")}
            </span>
          </div>
          <p className="mb-2 text-[12.5px] text-muted">{t("liveSubtitle", { learner: learnerName })}</p>
          {feed.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {feed.status === "error" && (
            <ErrorState title={t("errorTitle", { learner: learnerName })} onRetry={feed.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {feed.status === "success" && (feed.data?.length ?? 0) === 0 && <p className="py-4 text-[13px] text-muted">{t("liveEmpty")}</p>}
          {feed.status === "success" && feed.data!.map((f) => {
            const e = FEED_EMOJI[f.kind];
            return (
              <div key={f.id} className="flex items-start gap-3 border-b border-subtle py-3 last:border-0">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-[10px] text-base", e.bg)}>{e.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold leading-snug text-ink">{f.text}</div>
                  <div className="mt-0.5 text-[11px] text-muted-faint">{relativeTime(f.occurredAt)}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* send encouragement */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="font-heading text-base font-bold text-ink">{t("cheerTitle")}</div>
          <p className="mb-3.5 mt-0.5 text-[12.5px] text-muted">{t("cheerSubtitle")}</p>
          <div className="grid grid-cols-2 gap-2.5">
            {cheers.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => void sendCheer(c)}
                disabled={cheerPending}
                className="rounded-[12px] border border-default bg-surface px-3 py-3 text-[13.5px] font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
              >
                {c}
              </button>
            ))}
          </div>
          {cheerSent && (
            <div className="mt-3 flex animate-slide-in-up items-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-extrabold text-teal-700">
              <Check className="size-4" strokeWidth={2.4} aria-hidden />
              {lastCheer ? `${lastCheer} · ${t("cheerSent", { learner: learnerName })}` : t("cheerSent", { learner: learnerName })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
