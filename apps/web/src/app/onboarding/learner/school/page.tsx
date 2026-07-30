"use client";

/**
 * Parent onboarding — "School & curriculum" (step 3, right after Add
 * learner). Connects the learner's schooling mode + district/school so
 * lessons can follow what their class is working on. Skippable at every
 * point: the parent can always connect a school later from the Curriculum
 * tab (the skip toast says exactly that).
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/primitives";
import { StepperRow, type Step } from "@/components/onboarding/Stepper";
import { SchoolAffiliationForm } from "@/components/parent/curriculum/SchoolAffiliationForm";
import { isSignupPlanId } from "@/lib/api/signupPlan";

export default function SchoolStepPage() {
  const t = useTranslations("onboarding");
  const ts = useTranslations("onboarding.school");
  const tc = useTranslations("common");
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();

  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "";
  const qpPlan = params.get("plan");
  const carriedPlan = qpPlan && isSignupPlanId(qpPlan) ? qpPlan : null;

  const planUrl = `/onboarding/plan?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}${carriedPlan ? `&plan=${carriedPlan}` : ""}`;

  const steps: Step[] = [
    { label: t("steps.aboutYou"), state: "done" },
    { label: t("steps.addLearner"), state: "done" },
    { label: t("steps.school"), state: "active", num: "3" },
    { label: t("steps.plan"), state: "todo", num: "4" },
    { label: t("steps.assessment"), state: "todo", num: "5" },
  ];

  return (
    <div
      className="theme-warm flex min-h-screen flex-col items-center px-5 text-ink"
      style={{
        background:
          "radial-gradient(ellipse 100% 60% at 50% 0%, #F3EEFE 0%, transparent 55%), #FBF8F2",
      }}
    >
      <header className="flex w-full max-w-[640px] items-center justify-between py-5">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[30px] w-auto" />
        <Link href="/parent/home" className="text-[13.5px] font-extrabold text-muted">
          {t("maybeLater")}
        </Link>
      </header>

      <main className="flex w-full max-w-[640px] flex-1 flex-col pb-10">
        <div className="mb-[22px]">
          <StepperRow steps={steps} />
        </div>

        <div className="rounded-3xl border border-default bg-card p-8 shadow-[0_14px_40px_rgba(42,39,35,0.06)]">
          <h1 className="font-heading text-[26px] font-bold text-ink">
            {name ? ts("title", { name }) : ts("titleGeneric")}
          </h1>
          <p className="mb-6 mt-1.5 text-[14.5px] leading-relaxed text-muted">{ts("subtitle")}</p>

          <SchoolAffiliationForm
            learnerId={learnerId}
            learnerName={name}
            onConfirmed={() => {
              // Persisted PATCH succeeded — only now claim success.
              toast(ts("confirmedToast", { name: name || tc("aLearner") }), { tone: "success" });
              router.push(planUrl);
            }}
            onSkip={() => {
              toast(ts("skippedToast"));
              router.push(planUrl);
            }}
          />
        </div>
      </main>
    </div>
  );
}
