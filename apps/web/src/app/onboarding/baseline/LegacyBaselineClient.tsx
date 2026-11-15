"use client";

import styles from "@/components/assessment/FlowSurface.module.css";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Smile, Moon, Zap, Clock, VolumeX, ArrowDown, Maximize2, Leaf, Shield, AlertTriangle, Star,
  TreePine, Pause, Sparkles, Check, X, ArrowRight, type LucideIcon,
} from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { learnerNameParam } from "@/lib/onboarding/learner-name";

interface Opt { id: string; correct: boolean; icon: LucideIcon; color: string }
interface QData { keyKey: string; opts: Opt[] }

const QUESTIONS: QData[] = [
  { keyKey: "q1", opts: [
    { id: "glad", correct: true, icon: Smile, color: "#F59E0B" },
    { id: "tired", correct: false, icon: Moon, color: "var(--brand-600)" },
    { id: "fast", correct: false, icon: Zap, color: "#EF4444" },
  ] },
  { keyKey: "q2", opts: [
    { id: "slow", correct: false, icon: Clock, color: "#2563EB" },
    { id: "fast", correct: true, icon: Zap, color: "#F59E0B" },
    { id: "quiet", correct: false, icon: VolumeX, color: "#10B981" },
  ] },
  { keyKey: "q3", opts: [
    { id: "short", correct: true, icon: ArrowDown, color: "#10B981" },
    { id: "big", correct: false, icon: Maximize2, color: "#2563EB" },
    { id: "green", correct: false, icon: Leaf, color: "#0D9488" },
  ] },
  { keyKey: "q4", opts: [
    { id: "brave", correct: false, icon: Shield, color: "#2563EB" },
    { id: "afraid", correct: true, icon: AlertTriangle, color: "#EF4444" },
    { id: "happy", correct: false, icon: Smile, color: "#F59E0B" },
  ] },
];
const TOTAL = QUESTIONS.length;

/**
 * Legacy four-question, CLIENT-SCORED baseline. Dev / self-contained topologies
 * ONLY — `page.tsx` is a server component that 404s this whole route in
 * production and staging (see server/onboarding/baselinePolicy.ts). Do not
 * render it from anywhere else; it cannot measure ability and its answer key
 * ships in the browser bundle.
 */
export default function LegacyBaselineClient() {
  const t = useTranslations("onboarding.baseline");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const tOnboarding = useTranslations("onboarding");
  // The translated stand-in is copy for this page; links carry only a real name.
  const givenName = params.get("name") || "";
  const name = givenName || tOnboarding("yourChild");

  const [qi, setQi] = React.useState(0);
  const [stars, setStars] = React.useState(12);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [done, setDone] = React.useState(false);
  const [breaking, setBreaking] = React.useState(false);
  // Honest save state: "All done" must only render after submitBaseline
  // succeeded; a failed write shows an error card with retry instead.
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "error">("idle");
  const pendingRef = React.useRef<"complete" | "break">("complete");
  const responsesRef = React.useRef<Array<{ q: string; picked: string; correct: boolean }>>([]);

  const persistResponses = React.useCallback(async (): Promise<boolean> => {
    const responses = responsesRef.current;
    const score = responses.filter((r) => r.correct).length;
    const result = await api.submitBaseline(learnerId, { score, total: TOTAL, responses });
    return result.status === "success";
  }, [learnerId]);

  const finishQuiz = React.useCallback(async () => {
    // Legacy deep-link without a learnerId has nothing to persist against.
    if (!learnerId) {
      setDone(true);
      return;
    }
    pendingRef.current = "complete";
    setSaveState("saving");
    if (await persistResponses()) {
      setSaveState("idle");
      setDone(true);
    } else {
      setSaveState("error");
    }
  }, [learnerId, persistResponses]);

  const takeBreak = async () => {
    if (breaking) return;
    setBreaking(true);
    // Persist whatever the learner has answered so far so a "break" doesn't
    // silently throw away their progress — and surface a real error (with
    // retry) instead of navigating away as if it saved. When nothing was
    // answered yet there is nothing to persist and the break navigates.
    if (learnerId && responsesRef.current.length > 0) {
      pendingRef.current = "break";
      setSaveState("saving");
      const responses = responsesRef.current;
      const score = responses.filter((r) => r.correct).length;
      const saved = await api.submitBaseline(learnerId, { score, total: TOTAL, responses });
      if (saved.status !== "success") { setBreaking(false); setSaveState("error"); return; }
      setSaveState("idle");
    }
    router.push("/parent/home");
  };

  const retrySave = () => {
    if (pendingRef.current === "break") void takeBreak();
    else void finishQuiz();
  };

  const q = QUESTIONS[Math.min(qi, TOTAL - 1)];
  const correctNow = picked !== null && q.opts[picked].correct;

  const pick = (i: number) => {
    if (picked !== null) return;
    const correct = q.opts[i].correct;
    setPicked(i);
    if (correct) setStars((s) => s + 1);
    responsesRef.current.push({ q: q.keyKey, picked: q.opts[i].id, correct });
    window.setTimeout(() => {
      if (qi + 1 >= TOTAL) {
        // Persist the baseline result (real score = correct answers) and only
        // show "All done" once the save is confirmed.
        void finishQuiz();
      } else {
        setQi((n) => n + 1);
        setPicked(null);
      }
    }, 1300);
  };

  const coachTag =
    picked === null ? t("coachTag") : correctNow ? t("correct") : t("tryAgain");

  if (saveState === "saving") {
    return (
      <div data-workspace-theme="warm" className={`${styles.surface} font-sans grid min-h-screen place-items-center bg-canvas px-6 text-ink`}>
        <div className="max-w-[520px] animate-pop-in rounded-lg bg-white px-9 py-11 text-center ">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto h-[130px] w-auto animate-floaty" aria-hidden />
          <p className="mt-4 text-base font-semibold text-muted">{t("saving")}</p>
        </div>
      </div>
    );
  }

  if (saveState === "error") {
    // The save FAILED — never show "All done" over an unsaved result.
    return (
      <div data-workspace-theme="warm" className={`${styles.surface} font-sans grid min-h-screen place-items-center bg-canvas px-6 text-ink`}>
        <div className="max-w-[520px] animate-pop-in rounded-lg bg-white px-9 py-11 text-center " role="alert">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto h-[130px] w-auto" aria-hidden />
          <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{t("saveErrorTitle")}</h1>
          <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-muted">{t("saveErrorBody")}</p>
          <button
            type="button"
            onClick={retrySave}
            className="inline-flex items-center gap-2.5 rounded-sm bg-action hover:bg-action-hover px-8 py-4 text-lg font-bold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("saveRetry")}
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div data-workspace-theme="warm" className={`${styles.surface} font-sans grid min-h-screen place-items-center bg-canvas px-6 text-ink`}>
        <div className="max-w-[520px] animate-pop-in rounded-lg bg-white px-9 py-11 text-center ">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto h-[170px] w-auto animate-floaty" aria-hidden />
          <h1 className="mt-2 font-heading text-3xl font-bold text-ink">{t("doneTitle")}</h1>
          <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-muted">
            {t("doneBody", { count: stars })}
          </p>
          <button
            type="button"
            onClick={() => router.push(`/onboarding/brain-review?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(givenName)}`)}
            className="inline-flex items-center gap-2.5 rounded-sm bg-action hover:bg-action-hover px-8 py-4 text-lg font-bold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("cta")} <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-workspace-theme="warm" className={`${styles.surface} font-sans flex min-h-screen flex-col bg-canvas text-ink`}>
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-5 sm:px-8">
        <div className="flex flex-wrap items-center gap-3.5 rounded-sm bg-white py-2 pl-3.5 pr-[18px] ">
          <div className="flex gap-1.5" aria-hidden>
            {Array.from({ length: TOTAL + 3 }).map((_, i) => (
              <span key={i} className={cn("size-2.5 rounded-full", i <= qi + 2 ? "bg-emerald-400" : "bg-[#E0DAEE]")} />
            ))}
          </div>
          <span className="h-[18px] w-px bg-[#E6E0F0]" />
          <span className="flex items-center gap-1.5 text-sm font-bold text-action">
            <TreePine className="size-[17px]" aria-hidden /> {t("world")}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-sm bg-white px-[18px] py-2.5 text-base font-extrabold text-ink ">
            <Star className="size-[18px] fill-amber-400 text-amber-400" aria-hidden /> {t("stars", { count: stars })}
          </div>
          <button
            type="button"
            onClick={takeBreak}
            disabled={breaking}
            className="flex items-center gap-2 rounded-sm bg-white px-[18px] py-2.5 text-base font-bold text-action  disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <Pause className="size-[17px]" aria-hidden /> {t("takeBreak")}
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-16 sm:px-10">
        <div className="grid w-full max-w-[1200px] items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="flex flex-col items-center">
            <img src="/assets/cloud-coach.png" alt="" className="h-auto w-[230px] animate-floaty" aria-hidden />
            <div className="-mt-2.5 max-w-[420px] animate-pop-in rounded-lg bg-white px-[26px] py-6 ">
              <div className="font-heading text-xl font-semibold leading-snug text-ink">
                {t(`questions.${q.keyKey}.pre`)}
                <span className="text-amber-800">{t(`questions.${q.keyKey}.keyword`)}</span>
                {t(`questions.${q.keyKey}.post`)}
              </div>
              <div className="mt-2 text-lg font-semibold text-muted">
                {t(`questions.${q.keyKey}.ask`)}
              </div>
              <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-sm bg-surface px-3.5 py-1.5 text-xs font-bold text-action">
                <Sparkles className="size-3.5" aria-hidden /> {coachTag}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {q.opts.map((o, i) => {
              const reveal = picked !== null;
              const isPicked = picked === i;
              const showCorrect = reveal && o.correct;
              const showWrong = isPicked && !o.correct;
              return (
                <button
                  key={o.id}
                  type="button"
                  disabled={reveal}
                  onClick={() => pick(i)}
                  className={cn(
                    "flex w-full items-center gap-[18px] rounded-lg border-2 p-5 text-left  transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                    showCorrect && "border-emerald-500 bg-emerald-50",
                    showWrong && "border-red-400 bg-red-50",
                    !showCorrect && !showWrong && (reveal ? "border-[#EFEAFA] bg-surface" : "border-[#EFEAFA] bg-white hover:border-action"),
                  )}
                  style={{ minHeight: 84 }}
                >
                  <span className="grid size-[52px] shrink-0 place-items-center rounded-lg" style={{ background: `${o.color}1A` }}>
                    <o.icon className="size-[26px]" style={{ color: o.color }} aria-hidden />
                  </span>
                  <span className="flex-1 font-heading text-2xl font-semibold text-ink">
                    {t(`options.${o.id}`)}
                  </span>
                  {(showCorrect || showWrong) && (
                    <span className={cn("grid size-[30px] shrink-0 place-items-center rounded-full", showCorrect ? "bg-emerald-500" : "bg-red-500")}>
                      {showCorrect ? (
                        <Check className="size-4 text-white" strokeWidth={3.4} aria-hidden />
                      ) : (
                        <X className="size-4 text-white" strokeWidth={3.4} aria-hidden />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
