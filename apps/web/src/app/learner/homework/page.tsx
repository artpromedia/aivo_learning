"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Camera, ImageIcon, PenLine, X, Star, Check, ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

type Step = "start" | "capture" | "scanning" | "confirm" | "work" | "done";
const QKEYS = ["q1", "q2", "q3"] as const;

export default function HomeworkHelperPage() {
  const t = useTranslations("homeworkHelper");
  const [step, setStep] = React.useState<Step>("start");
  const [qi, setQi] = React.useState(0);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [hint, setHint] = React.useState<string>("");

  const railIdx = { start: 0, capture: 1, scanning: 1, confirm: 2, work: 3, done: 3 }[step];
  const inFlow = step !== "start" && step !== "done";
  const qk = QKEYS[Math.min(qi, 2)];

  const doScan = () => {
    setStep("scanning");
    window.setTimeout(() => setStep("confirm"), 1600);
  };
  const pick = (i: number, correct: boolean) => {
    if (picked !== null) return;
    setPicked(i);
    window.setTimeout(() => {
      if (correct && qi + 1 >= 3) setStep("done");
      else if (correct) {
        setQi((n) => n + 1);
        setPicked(null);
        setHint("");
      } else setPicked(null);
    }, 1100);
  };

  return (
    <div>
      <div className="mx-auto flex max-w-[980px] items-center justify-between px-6 sm:px-8">
        <Link href="/learner" className="flex items-center gap-1.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("home")}
        </Link>
        <div className="flex items-center gap-2 font-heading text-base font-semibold text-primary">
          <span className="text-xl">📸</span> {t("title")}
        </div>
        <div className="flex items-center gap-2 rounded-pill border border-subtle bg-white px-4 py-2 text-sm font-extrabold text-ink">
          <Star className="size-[17px] fill-amber-400 text-amber-400" aria-hidden /> 36
        </div>
      </div>

      {inFlow && (
        <div className="mx-auto max-w-[560px] px-6 pt-1.5 sm:px-8">
          <div className="flex items-center gap-1.5">
            {(["snap", "check", "solve", "done"] as const).map((k, i) => (
              <span key={k} className={cn("h-[7px] flex-1 rounded-full", i <= railIdx ? "bg-primary" : "bg-[#E2DCF0]")} />
            ))}
          </div>
          <div className="mt-2 text-center text-[12.5px] font-bold text-muted-faint">
            {t(`railLabel.${(["snap", "check", "solve", "done"] as const)[railIdx]}`)}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[680px] px-6 pb-16 pt-[18px] sm:px-8">
        {step === "start" && (
          <div className="text-center">
            <img src="/assets/mascot-coach.png" alt="" className="mx-auto h-[150px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
            <h1 className="mt-1.5 font-heading text-[34px] font-bold text-ink">{t("start.title")}</h1>
            <p className="mx-auto mb-6 mt-2 max-w-md text-base leading-relaxed text-muted">{t("start.body")}</p>
            <div className="mx-auto flex max-w-sm flex-col gap-3">
              <button type="button" onClick={() => setStep("capture")} className="flex items-center justify-center gap-2.5 rounded-[18px] bg-gradient-primary px-4 py-[18px] font-heading text-[18px] font-semibold text-white shadow-purple">
                <Camera className="size-[22px]" aria-hidden /> {t("start.takePhoto")}
              </button>
              <button type="button" onClick={() => setStep("capture")} className="flex items-center justify-center gap-2.5 rounded-[18px] border-[1.5px] border-[#E4DDF4] bg-white px-4 py-[17px] font-heading text-[17px] font-semibold text-primary">
                <ImageIcon className="size-5" aria-hidden /> {t("start.upload")}
              </button>
              <button type="button" onClick={() => setStep("confirm")} className="flex items-center justify-center gap-2.5 rounded-[18px] border-[1.5px] border-[#E4DDF4] bg-white px-4 py-[17px] font-heading text-[17px] font-semibold text-primary">
                <PenLine className="size-5" aria-hidden /> {t("start.type")}
              </button>
            </div>
          </div>
        )}

        {step === "capture" && (
          <div className="text-center">
            <h1 className="font-heading text-[28px] font-bold text-ink">{t("capture.title")}</h1>
            <p className="mb-5 mt-1.5 text-[15px] text-muted">{t("capture.body")}</p>
            <div className="relative mx-auto flex aspect-[4/3] max-w-[420px] items-center justify-center overflow-hidden rounded-[22px] bg-[#1C1733]">
              <div className="absolute inset-[18px] rounded-[14px] border-[3px] border-dashed border-white/50" />
              <div className="absolute left-[10%] right-[10%] top-1/2 h-0.5 bg-gradient-to-r from-transparent via-teal-300 to-transparent" />
              <div className="text-center text-white/85">
                <div className="text-[46px]">📄</div>
                <div className="mt-1.5 text-[13.5px] font-bold">{t("capture.detected")}</div>
              </div>
              <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-pill bg-emerald-500/90 px-2.5 py-1 text-[11.5px] font-extrabold text-white">
                <span className="size-1.5 rounded-full bg-white" /> {t("capture.goodLighting")}
              </span>
            </div>
            <div className="mt-6 flex items-center justify-center gap-[18px]">
              <button type="button" onClick={() => setStep("start")} aria-label="Close" className="grid size-[52px] place-items-center rounded-full border border-subtle bg-white text-muted-faint">
                <X className="size-[22px]" aria-hidden />
              </button>
              <button type="button" onClick={doScan} aria-label="Capture" className="grid size-[74px] place-items-center rounded-full border-4 border-white bg-gradient-primary shadow-purple">
                <Camera className="size-[30px] text-white" aria-hidden />
              </button>
              <button type="button" onClick={() => setStep("confirm")} aria-label="Gallery" className="grid size-[52px] place-items-center rounded-full border border-subtle bg-white text-primary">
                <ImageIcon className="size-[22px]" aria-hidden />
              </button>
            </div>
          </div>
        )}

        {step === "scanning" && (
          <div className="pt-8 text-center">
            <img src="/assets/mascot-coach.png" alt="" className="mx-auto h-[130px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
            <h1 className="mt-2.5 font-heading text-[26px] font-bold text-ink">{t("scanning.title")}</h1>
            <p className="mb-5 mt-1.5 text-[15px] text-muted">{t("scanning.body")}</p>
            <div className="mx-auto h-2.5 max-w-[300px] overflow-hidden rounded-full bg-[#ECE7F6]">
              <div className="h-full w-[70%] rounded-full bg-gradient-primary" />
            </div>
          </div>
        )}

        {step === "confirm" && (
          <div>
            <div className="mb-[18px] text-center">
              <h1 className="font-heading text-[28px] font-bold text-ink">{t("confirm.title")}</h1>
              <p className="mt-1.5 text-[15px] text-muted">{t("confirm.body")}</p>
            </div>
            <div className="flex items-start gap-[18px]">
              <div className="relative flex aspect-[3/4] w-[150px] shrink-0 items-center justify-center rounded-2xl bg-[#1C1733] text-[38px] text-white/60">
                📄
                <span className="absolute inset-x-2 bottom-2 rounded-md bg-white/15 px-1 py-1 text-center text-[10px] font-bold text-white">{t("confirm.worksheet")}</span>
              </div>
              <div className="flex flex-1 flex-col gap-2.5">
                {QKEYS.map((k, i) => (
                  <div key={k} className="flex items-center gap-3 rounded-[14px] border border-subtle bg-white px-4 py-3.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-[13px] font-extrabold text-primary">{i + 1}</span>
                    <span className="flex-1 text-[15px] font-semibold text-ink">{t(`questions.${k}.q`)}</span>
                    <PenLine className="size-4 text-muted-faint" aria-hidden />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={() => setStep("capture")} className="rounded-[14px] border-[1.5px] border-[#E4DDF4] bg-white px-[22px] py-[15px] font-heading text-base font-semibold text-primary">{t("confirm.retake")}</button>
              <button type="button" onClick={() => { setStep("work"); setQi(0); setPicked(null); }} className="flex flex-1 items-center justify-center gap-2.5 rounded-[14px] bg-gradient-primary px-4 py-[15px] font-heading text-base font-semibold text-white shadow-purple">
                {t("confirm.start")} <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </div>
          </div>
        )}

        {step === "work" && (
          <div>
            <div className="mb-[18px] flex items-center gap-3 rounded-[14px] border border-subtle bg-white px-[18px] py-3.5">
              <span className="grid size-[30px] shrink-0 place-items-center rounded-full bg-primary text-sm font-extrabold text-white">{qi + 1}</span>
              <div className="flex-1">
                <div className="text-[15px] font-extrabold text-ink">{t(`questions.${qk}.q`)}</div>
                <div className="text-[12.5px] text-muted-faint">{t("work.meta", { n: qi + 1 })}</div>
              </div>
            </div>
            <div className="mb-4 flex gap-3">
              <img src="/assets/mascot-coach.png" alt="" className="size-[46px] shrink-0 self-start" aria-hidden />
              <div className="rounded-[4px_18px_18px_18px] border border-subtle bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]">
                <div className="font-heading text-[19px] font-semibold leading-snug text-ink">{t(`questions.${qk}.hintTitle`)}</div>
                <div className="mt-1.5 text-[15px] font-semibold text-muted">{t(`questions.${qk}.hintBody`)}</div>
              </div>
            </div>
            <div className="mb-4 ml-[58px] flex flex-col gap-3">
              {(["a", "b", "c"] as const).map((opt, i) => {
                const correct = i === 0;
                const showCorrect = picked !== null && correct;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => pick(i, correct)}
                    className={cn(
                      "flex min-h-[44px] items-center gap-4 rounded-[20px] border-2 px-[22px] py-[18px] text-left shadow-[0_6px_18px_rgba(60,40,110,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                      showCorrect ? "border-emerald-500 bg-emerald-50" : picked !== null ? "border-[#EFEAFA] bg-[#FBFAFE]" : "border-[#EFEAFA] bg-white hover:border-primary-light",
                    )}
                  >
                    <span className="flex-1 font-heading text-xl font-semibold text-ink">{t(`questions.${qk}.${opt}`)}</span>
                    {showCorrect && <span className="grid size-[30px] place-items-center rounded-full bg-emerald-500"><Check className="size-4 text-white" strokeWidth={3.4} aria-hidden /></span>}
                  </button>
                );
              })}
            </div>
            {hint && (
              <div className="mb-3.5 ml-[58px] flex gap-2.5">
                <img src="/assets/mascot-coach.png" alt="" className="size-[38px] shrink-0 self-start" aria-hidden />
                <div className="rounded-[4px_16px_16px_16px] border border-[#E6DFF6] bg-[#F6F1FE] px-4 py-3.5 text-[13.5px] font-semibold leading-relaxed text-[#3A2E5E]">{hint}</div>
              </div>
            )}
            <div className="ml-[58px] flex flex-wrap gap-2.5">
              <button type="button" onClick={() => setHint(t("work.hintText"))} className="rounded-[13px] bg-amber-50 px-4 py-2.5 text-[13px] font-bold text-amber-700">{t("work.hint")}</button>
              <button type="button" onClick={() => setHint(t("work.explainText"))} className="rounded-[13px] bg-blue-50 px-4 py-2.5 text-[13px] font-bold text-blue-600">{t("work.explainDiff")}</button>
              <Link href="/learner" className="rounded-[13px] bg-[#F4F1FB] px-4 py-2.5 text-[13px] font-bold text-primary">{t("work.takeBreak")}</Link>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="pt-2.5 text-center">
            <img src="/assets/mascot-coach.png" alt="" className="mx-auto h-[160px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
            <h1 className="mt-2 font-heading text-[32px] font-bold text-ink">{t("done.title")}</h1>
            <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-muted">{t("done.body")}</p>
            <div className="mb-6 inline-flex items-center gap-2.5 rounded-2xl bg-amber-50 px-6 py-3.5">
              <Star className="size-6 fill-amber-400 text-amber-400" aria-hidden />
              <span className="font-heading text-lg font-bold text-amber-700">{t("done.stars")}</span>
            </div>
            <div className="mx-auto flex max-w-sm flex-col gap-2.5">
              <button type="button" onClick={() => { setStep("start"); setQi(0); setPicked(null); setHint(""); }} className="rounded-2xl bg-gradient-primary px-4 py-4 font-heading text-[17px] font-semibold text-white shadow-purple">{t("done.more")}</button>
              <Link href="/learner" className="rounded-2xl border-[1.5px] border-[#E4DDF4] bg-white px-4 py-[15px] font-heading text-base font-semibold text-primary">{t("done.homeBtn")}</Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
