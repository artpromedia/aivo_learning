"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";

type Phase = "in" | "hold" | "out";
const PHASES: { key: Phase; secs: number }[] = [
  { key: "in", secs: 4 },
  { key: "hold", secs: 4 },
  { key: "out", secs: 4 },
];
const TOTAL_SECS = 60; // ~1 minute

export default function CalmPage() {
  const t = useTranslations("learner.calm");
  const [running, setRunning] = React.useState(false);
  const [phaseIdx, setPhaseIdx] = React.useState(0);
  const [remaining, setRemaining] = React.useState(TOTAL_SECS);

  const stop = React.useCallback(() => {
    setRunning(false);
    setPhaseIdx(0);
    setRemaining(TOTAL_SECS);
  }, []);

  const start = React.useCallback(() => {
    setPhaseIdx(0);
    setRemaining(TOTAL_SECS);
    setRunning(true);
  }, []);

  // advance breathing phase on a 4-4-4 cadence
  React.useEffect(() => {
    if (!running) return;
    const id = window.setInterval(
      () => setPhaseIdx((i) => (i + 1) % PHASES.length),
      PHASES[phaseIdx].secs * 1000,
    );
    return () => window.clearInterval(id);
  }, [running, phaseIdx]);

  // countdown — auto-stops after ~1 minute
  React.useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          stop();
          return TOTAL_SECS;
        }
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, stop]);

  const phase = PHASES[phaseIdx].key;
  // scale: grow on inhale, hold large, shrink on exhale
  const scale = phase === "in" ? 1 : phase === "hold" ? 1 : 0.55;
  const phaseLabel = t(phase);

  return (
    <div className="mx-auto max-w-[680px] px-6 pb-16 pt-2 text-center sm:px-8">
      <div className="text-left">
        <Link href="/learner" className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
      </div>
      <h1 className="mt-10 font-heading text-[34px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1.5 text-base text-muted">{t("subtitle")}</p>

      {!running ? (
        <>
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mt-4 h-[170px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
          <p className="my-5 text-lg font-semibold text-muted">
            {t("breathePrefix")} <span className="text-primary">{t("in")}</span> <span className="text-teal-500">{t("hold")}</span> {t("breatheMid")} <span className="text-primary">{t("out")}</span>
          </p>
          <button
            type="button"
            onClick={start}
            className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-primary px-9 py-4 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("startBreathing")}
          </button>
        </>
      ) : (
        <div className="mt-8 flex flex-col items-center" role="status" aria-live="polite">
          <div className="grid h-[280px] w-[280px] place-items-center">
            <span
              className="absolute size-[230px] rounded-full bg-gradient-primary opacity-20 transition-transform duration-[3800ms] ease-in-out motion-reduce:transition-none"
              style={{ transform: `scale(${scale})` }}
              aria-hidden
            />
            <span
              className="absolute size-[180px] rounded-full bg-gradient-primary opacity-30 transition-transform duration-[3800ms] ease-in-out motion-reduce:transition-none"
              style={{ transform: `scale(${scale})` }}
              aria-hidden
            />
            <span
              className="grid size-[150px] place-items-center rounded-full bg-gradient-primary text-white shadow-purple transition-transform duration-[3800ms] ease-in-out motion-reduce:transition-none"
              style={{ transform: `scale(${scale})` }}
            >
              <span className="font-heading text-2xl font-bold capitalize">{phaseLabel}</span>
            </span>
          </div>
          <p className="mt-6 text-base font-semibold text-muted-faint" aria-hidden>
            {remaining}s
          </p>
          <button
            type="button"
            onClick={stop}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl border border-subtle bg-white px-8 py-3.5 font-heading text-lg font-semibold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Stop
          </button>
        </div>
      )}
    </div>
  );
}
