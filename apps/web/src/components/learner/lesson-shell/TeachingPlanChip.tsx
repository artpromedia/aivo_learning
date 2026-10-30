"use client";

/**
 * "My plan today" — the server teaching plan, made visible and controllable
 * in the lesson (red-team D01, findings BR03/BR04).
 *
 * Renders ONLY what tutor-svc's learner plan view says: the objective
 * statement, the learner-safe "why this" sentence and the response methods
 * each stage offers. Nothing is derived locally — no level, no interest
 * rank, no "nature examples" claim. The learner view carries no
 * "interest applied" flag, so this surface never says a theme was delivered;
 * the server's own whyThis sentence is the only place that can.
 *
 * Interest controls (family-svc learner interests, LEARNER token only) are
 * offered only when the engine has a usable top theme. A tap is a REQUEST
 * until the service answers with the re-ranked list showing the new state;
 * only then does the learner see "Saved". The current lesson's steps were
 * pinned when the plan was composed, so the confirmation says the change
 * applies to new lessons and that today's goal and progress stay — it never
 * implies the explanation on screen changed.
 *
 * States kept distinct: loading (no chip), none (no chip: deterministic
 * lesson, nothing to claim), ready, updated (planVersion moved), unavailable
 * and offline (last plan kept, with retry). Hidden for pre-symbolic
 * delivery, like the Why-this-lesson panel.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ListChecks, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useTeachingPlanSource } from "@/lib/lesson-shell/teachingPlan";
import type { RepresentationState } from "@/lib/lesson-shell/representations";
import { planResponseMethods, readAgentLearningPlan, type LearnerTeachingPlan } from "@/lib/api/learner-plan";
import {
  actOnLearnerInterest,
  getLearnerInterests,
  interestEntryFor,
  usableInterestTheme,
  type LearnerInterestAction,
  type LearnerInterestTheme,
} from "@/lib/api/learner-interests";
import { FOCUS_RING } from "./identity";

type PlanState =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "ready"; plan: LearnerTeachingPlan; updated: boolean; problem: null | "unavailable" | "offline" }
  | { kind: "unavailable"; offline: boolean };

type ThemeState =
  | { kind: "hidden" }
  | { kind: "idle"; theme: LearnerInterestTheme }
  | { kind: "pending"; theme: LearnerInterestTheme; action: LearnerInterestAction }
  | { kind: "saved"; theme: LearnerInterestTheme; result: "paused" | "stopped" | "restored" }
  | { kind: "failed"; theme: LearnerInterestTheme; previous: "idle" | "stopped" };

const EXPECTED_STATE: Record<LearnerInterestAction, "active" | "paused" | "stopped"> = {
  use: "active",
  not_today: "paused",
  swap: "paused",
  stop: "stopped",
};

export function TeachingPlanChip({ sessionId, representations }: { sessionId: string; representations?: RepresentationState }) {
  const t = useTranslations("redteamD01.plan");
  const tr = useTranslations("redteamD01.representation");
  const labels = { nature_example: tr("nature"), plain_example: tr("plain"), another_example: tr("another"), simplify_words: tr("simplifyWords"), show_me: tr("show"), read_aloud: tr("read"), break: tr("break") };
  const source = useTeachingPlanSource(sessionId);
  const [plan, setPlan] = React.useState<PlanState>({ kind: "loading" });
  const [theme, setTheme] = React.useState<ThemeState>({ kind: "hidden" });
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const readSeq = React.useRef(0);

  const sourceKey = source ? `${source.lessonSessionId}|${source.agentSessionId}` : null;
  // Theme answers are bound to the run they were requested under: a late
  // read/action for a previous run (sibling, re-entry) must not land here.
  const themeSeq = React.useRef(0);

  const readPlan = React.useCallback(async () => {
    if (!source) return;
    const seq = ++readSeq.current;
    const res = await readAgentLearningPlan(source.sessionRoute, source.agentSessionId);
    if (seq !== readSeq.current) return;
    setPlan((prev) => {
      if (res.kind === "ready") {
        const updated = prev.kind === "ready" && res.plan.planVersion > prev.plan.planVersion;
        return { kind: "ready", plan: res.plan, updated: updated || (prev.kind === "ready" && prev.updated), problem: null };
      }
      if (prev.kind === "ready") {
        // Keep the last confirmed plan, say plainly it could not be refreshed.
        const problem = res.kind === "unavailable" && res.offline ? "offline" : "unavailable";
        return { ...prev, problem: res.kind === "none" ? "unavailable" : problem };
      }
      return res.kind === "none" ? { kind: "none" } : { kind: "unavailable", offline: res.offline };
    });
  }, [source]);

  // A new lesson run (or a sibling's) starts from nothing: no carried plan or theme.
  React.useEffect(() => {
    readSeq.current += 1;
    themeSeq.current += 1;
    setPlan({ kind: "loading" });
    setTheme({ kind: "hidden" });
    setOpen(false);
    if (sourceKey) void readPlan();
  }, [sourceKey, readPlan]);

  React.useEffect(() => {
    if (!sourceKey) return;
    const onOnline = () => void readPlan();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [sourceKey, readPlan]);

  const loadTheme = React.useCallback(async () => {
    const epoch = themeSeq.current;
    const res = await getLearnerInterests();
    if (epoch !== themeSeq.current) return;
    if (res.status !== "success" || !res.data) {
      // Unreadable (or not a learner token): offer no theme control at all.
      setTheme((prev) => (prev.kind === "pending" || prev.kind === "saved" ? prev : { kind: "hidden" }));
      return;
    }
    const usable = usableInterestTheme(res.data);
    setTheme((prev) => {
      if (prev.kind === "pending" || prev.kind === "saved") return prev;
      return usable ? { kind: "idle", theme: usable } : { kind: "hidden" };
    });
  }, []);

  const act = async (current: LearnerInterestTheme, action: LearnerInterestAction, previous: "idle" | "stopped") => {
    const epoch = themeSeq.current;
    setTheme({ kind: "pending", theme: current, action });
    const res = await actOnLearnerInterest(current.slug, action);
    if (epoch !== themeSeq.current) return;
    const entry = res.status === "success" ? interestEntryFor(res.data, current.slug) : null;
    if (!entry || entry.state !== EXPECTED_STATE[action]) {
      setTheme({ kind: "failed", theme: current, previous });
      return;
    }
    setTheme({
      kind: "saved",
      theme: current,
      result: entry.state === "stopped" ? "stopped" : entry.state === "paused" ? "paused" : "restored",
    });
  };

  if (!source) return null;
  if (/pre[_-]?symbolic/i.test(source.negotiatedLevel ?? "")) return null;
  if (plan.kind === "loading" || plan.kind === "none") return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void readPlan();
      void loadTheme();
    } else {
      triggerRef.current?.focus();
    }
  };

  const ready = plan.kind === "ready" ? plan : null;
  const methods = ready ? planResponseMethods(ready.plan) : [];
  const problem = ready ? ready.problem : plan.kind === "unavailable" ? (plan.offline ? "offline" : "unavailable") : null;

  return (
    <div
      className="relative inline-block"
      data-testid="teaching-plan"
      data-plan-state={ready ? "ready" : "unavailable"}
      data-plan-version={ready?.plan.planVersion}
      data-plan-id={process.env.NODE_ENV !== "production" ? ready?.plan.planId : undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        data-testid="teaching-plan-chip"
        className={cn(
          "inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-dashed border-violet-300 bg-violet-50 px-3.5 py-1 text-[12px] font-extrabold text-violet-700 hover:bg-violet-100",
          FOCUS_RING,
        )}
      >
        <ListChecks className="size-3.5" aria-hidden /> {t("chip")}
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={t("title")}
          className="absolute right-0 top-[calc(100%+8px)] z-30 max-h-[70vh] w-[min(380px,calc(100vw-2rem))] overflow-y-auto rounded-[20px] border border-violet-100 bg-white text-left shadow-modal motion-safe:animate-pop-in"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <h2 className="text-[13px] font-extrabold text-slate-700">{t("title")}</h2>
            <button
              type="button"
              aria-label={t("close")}
              onClick={toggle}
              className={cn("grid size-11 place-items-center rounded-full text-slate-500 hover:bg-slate-100", FOCUS_RING)}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="flex flex-col gap-2.5 p-3.5">
            {representations?.applied && <p data-testid="teaching-plan-step-representation" className="text-sm text-slate-700">{tr("stepUses", { kind: labels[representations.applied.kind] })}</p>}
            {representations?.status !== "unavailable" && representations?.status !== "unauthorized" && representations?.offers?.offers.some((offer) => offer.available && (offer.kind === "nature_example" || offer.kind === "plain_example")) && <p data-testid="teaching-plan-step-hint" className="text-sm text-slate-700">{tr("stepHint")}</p>}
            {problem && (
              <div role="status" data-testid="teaching-plan-problem" data-problem={problem} className="rounded-[14px] border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12.5px] font-semibold text-amber-900">
                <p>{t(problem === "offline" ? "offline" : "unavailable")}</p>
                <button
                  type="button"
                  onClick={() => void readPlan()}
                  className={cn("mt-1 min-h-11 rounded-xl px-1 font-extrabold underline", FOCUS_RING)}
                >
                  {t("retry")}
                </button>
              </div>
            )}
            {ready?.updated && (
              <p role="status" data-testid="teaching-plan-updated" className="rounded-[14px] border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[12.5px] font-semibold text-emerald-900">
                {t("updated")}
              </p>
            )}
            {ready && (
              <>
                <section aria-label={t("goalHeading")} className="rounded-[16px] border border-violet-200 bg-violet-50 px-3.5 py-3">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-violet-600">{t("goalHeading")}</h3>
                  <p data-testid="teaching-plan-goal" className="mt-1 text-[14px] font-bold leading-snug text-violet-900">
                    {ready.plan.goal}
                  </p>
                </section>
                {ready.plan.whyThis && (
                  <section aria-label={t("whyHeading")} className="px-1">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">{t("whyHeading")}</h3>
                    <p data-testid="teaching-plan-why" className="mt-1 text-[13px] font-semibold leading-snug text-slate-700">
                      {ready.plan.whyThis}
                    </p>
                  </section>
                )}
                {methods.length > 0 && (
                  <section aria-label={t("answerHeading")} className="rounded-[16px] border border-slate-200 bg-white px-3.5 py-3">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">{t("answerHeading")}</h3>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5" data-testid="teaching-plan-methods">
                      {methods.map((m) => (
                        <li key={m} data-method={m} className="rounded-pill border border-slate-200 bg-slate-50 px-2.5 py-1 text-[12px] font-bold text-slate-700">
                          {t(`methods.${m}`)}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
            <ThemeControls state={theme} onAct={act} />
          </div>
        </div>
      )}
    </div>
  );
}

function ThemeControls({
  state,
  onAct,
}: {
  state: ThemeState;
  onAct: (theme: LearnerInterestTheme, action: LearnerInterestAction, previous: "idle" | "stopped") => void;
}) {
  const t = useTranslations("redteamD01.plan.theme");
  if (state.kind === "hidden") return null;
  const label = state.theme.label;
  const pending = state.kind === "pending";
  const showChoices = state.kind === "idle" || pending || (state.kind === "failed" && state.previous === "idle");
  const showUndo =
    (state.kind === "saved" && state.result === "stopped") || (state.kind === "failed" && state.previous === "stopped");
  return (
    <section
      aria-label={t("heading", { label })}
      aria-busy={pending}
      data-testid="teaching-plan-theme"
      data-theme-state={state.kind}
      className="rounded-[16px] border border-slate-200 bg-white px-3.5 py-3"
    >
      <h3 className="text-[13px] font-extrabold text-slate-800">{t("heading", { label })}</h3>
      <p className="mt-0.5 text-[12.5px] font-semibold leading-snug text-slate-600">{t("body")}</p>
      {showChoices && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            data-testid="teaching-plan-theme-not-today"
            onClick={() => onAct(state.theme, "not_today", "idle")}
            className={cn("min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-[13px] font-extrabold text-slate-800 disabled:opacity-60", FOCUS_RING)}
          >
            {t("notToday")}
          </button>
          <button
            type="button"
            disabled={pending}
            data-testid="teaching-plan-theme-stop"
            onClick={() => onAct(state.theme, "stop", "idle")}
            className={cn("min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-[13px] font-extrabold text-slate-800 disabled:opacity-60", FOCUS_RING)}
          >
            {t("stop")}
          </button>
        </div>
      )}
      <div role="status" aria-live="polite" className="mt-2 text-[12.5px] font-semibold leading-snug">
        {pending && <p className="text-slate-600">{t("pending")}</p>}
        {state.kind === "saved" && (
          <p data-testid="teaching-plan-theme-saved" data-result={state.result} className="text-emerald-800">
            {t(state.result === "stopped" ? "stoppedSaved" : state.result === "paused" ? "pausedSaved" : "restoredSaved", { label })}
          </p>
        )}
        {state.kind === "saved" && state.result !== "restored" && <p className="mt-1 text-slate-600">{t("thisLessonNote")}</p>}
        {state.kind === "failed" && (
          <p data-testid="teaching-plan-theme-failed" className="text-orange-900">
            {t("failed")}
          </p>
        )}
      </div>
      {showUndo && (
        <button
          type="button"
          data-testid="teaching-plan-theme-undo"
          onClick={() => onAct(state.theme, "use", "stopped")}
          className={cn("mt-2 min-h-11 rounded-xl px-1 text-[13px] font-extrabold text-primary underline", FOCUS_RING)}
        >
          {t("undo")}
        </button>
      )}
    </section>
  );
}
