"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { getFamilyPlanVMs } from "../../lib/plans";
import { Button } from "../_primitives";
import clsx from "clsx";

const STEP_KEYS = ["stepAccount", "stepChild", "stepPlan", "stepAssess", "stepReview", "stepLearn"] as const;

export function GetStartedFlow({ onFinish }: { onFinish: () => void }) {
  const t = useTranslations("getStarted");
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<"free" | "pro" | "premium">("free");
  const plans = getFamilyPlanVMs("monthly");
  const isForm = step === 0 || step === 1;
  const isPlan = step === 2;
  const isInfo = step >= 3;

  return (
    <section className="bg-slate-50 px-6 py-8 sm:px-8">
      <ol className="mb-6.5 flex flex-wrap gap-2">
        {STEP_KEYS.map((k, i) => (
          <li key={k} className={clsx("flex items-center gap-1.5 text-xs font-bold",
            i === step ? "text-ink" : i < step ? "text-success" : "text-muted")}>
            <span className={clsx("inline-flex h-5.5 w-5.5 items-center justify-center rounded-pill text-[11px] font-extrabold",
              i === step ? "bg-primary text-white" : i < step ? "bg-success text-white" : "bg-slate-200 text-muted")}>
              {i < step ? "✓" : i + 1}
            </span>{t(k)}
          </li>
        ))}
      </ol>

      <div className="mx-auto max-w-[640px] animate-[fadeUp_.3s_ease-out] rounded-card border border-slate-200/70 bg-white p-7.5 shadow-card">
        <p className="mb-1.5 text-xs font-extrabold uppercase tracking-[.12em] text-primary">{t("stepOf", { n: step + 1 })}</p>
        <h2 className="mb-2 font-heading text-[25px] font-bold text-ink">{t(stepTitleKey(step))}</h2>
        <p className="mb-5.5 text-[14.5px] leading-relaxed text-muted">{t(stepBodyKey(step))}</p>

        {isPlan && (
          <div className="flex flex-col gap-2.5">
            {plans.map((p) => (
              <button key={p.id} onClick={() => setPlan(p.id)}
                className={clsx("rounded-input p-4 text-left transition",
                  plan === p.id ? "border-2 border-primary bg-violet-50" : "border-[1.5px] border-slate-300 bg-white")}>
                <div className="flex items-center justify-between gap-2.5">
                  <span className="font-heading text-base font-bold text-ink">{p.name}</span>
                  <span className="text-[15px] font-extrabold text-ink">{p.displayPrice}</span>
                </div>
                <div className={clsx("mt-2 inline-block rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold",
                  p.id === "free" ? "bg-emerald-50 text-success" : "bg-primary/10 text-primary")}>
                  {p.id === "free" ? t("planBadgeFree") : t("planBadgePaid")}
                </div>
              </button>
            ))}
          </div>
        )}

        {isInfo && (
          <div className="rounded-input border border-slate-200/70 bg-slate-50 p-4.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-2.5 py-1.5 text-[13.5px] leading-snug text-ink-2">
                <span className="shrink-0 font-extrabold text-primary">•</span>{t(infoRowKey(step, i))}
              </div>
            ))}
          </div>
        )}

        {isForm && (
          <div className="flex flex-col gap-3.5">
            <FormField label={step === 0 ? t("accountTitle") : t("childTitle")} />
          </div>
        )}

        <div className="mt-6.5 flex items-center justify-between gap-3">
          <Button variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))}
            className={clsx("px-5 py-3 text-[15px]", step === 0 && "invisible")}>← {useTranslations("common")("back")}</Button>
          <Button onClick={() => (step === 5 ? onFinish() : setStep((s) => s + 1))} className="px-6 py-3 text-[15px]">
            {step === 5 ? t("finishCta") : useTranslations("common")("continue")} →
          </Button>
        </div>
      </div>
    </section>
  );
}

function FormField({ label }: { label: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12.5px] font-bold text-ink-2">{label}</span>
      <input className="h-11 rounded-input border-[1.5px] border-slate-300 bg-slate-50 px-3.5 text-sm text-ink
        focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/40" />
    </label>
  );
}
const stepTitleKey = (s: number) => ["accountTitle","childTitle","planTitle","assessTitle","reviewTitle","learnTitle"][s];
const stepBodyKey = (s: number) => ["accountBody","childBody","planBody","assessBody","reviewBody","learnBody"][s];
const infoRowKey = (s: number, i: number) => ({3:"assess",4:"review",5:"learn"} as Record<number,string>)[s] + "R" + i;
