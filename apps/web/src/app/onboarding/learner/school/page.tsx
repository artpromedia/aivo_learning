"use client";

import { SetupFrame, useSetupPresentation } from "@/components/onboarding/SetupFrame";

/**
 * "School & curriculum" — the standalone FULL canonical context editor
 * (SchoolAffiliationForm in editor mode). No longer a numbered onboarding
 * step: the Parent Assessment's education-context section owns the INITIAL
 * capture (CTX non-duplication — exactly one onboarding surface asks the
 * schooling mode), and this page serves later changes ("Update learning
 * context" from the Curriculum hub) plus legacy deep links, which continue
 * on to Choose-plan when they carry onboarding params.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/primitives";
import { SchoolAffiliationForm } from "@/components/parent/curriculum/SchoolAffiliationForm";
import { isSignupPlanId } from "@/lib/api/signupPlan";
import { AivoLogo } from "@/components/brand/AivoLogo";

export default function SchoolStepPage() {
  const switched = useSetupPresentation();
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

  // Continue to Choose-plan ONLY for a legacy onboarding deep link (it
  // carries the learner NAME and/or a signup plan). A later change opened
  // from the Curriculum hub or an assistant's context strip carries just
  // learnerId — an already-subscribed parent must land back on the hub,
  // never in the signup billing step.
  const isOnboardingFlow = Boolean(name || carriedPlan);
  const doneUrl = isOnboardingFlow
    ? `/onboarding/plan?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}${carriedPlan ? `&plan=${carriedPlan}` : ""}`
    : `/parent/learners/${encodeURIComponent(learnerId)}/curriculum`;

  const content = (
    <div
      className="theme-warm flex min-h-screen flex-col items-center px-5 text-ink"
      style={switched ? undefined : {
        background:
          "radial-gradient(ellipse 100% 60% at 50% 0%, var(--brand-wash) 0%, transparent 55%), var(--canvas)",
      }}
    >
      {!switched && (
        <header className="flex w-full max-w-[640px] items-center justify-between py-5">
          <AivoLogo className="h-[30px] w-auto" />
          <Link href="/parent/home" className="text-sm font-extrabold text-muted">
            {t("maybeLater")}
          </Link>
        </header>
      )}

      <main className="flex w-full max-w-[640px] flex-1 flex-col pb-10">
        <div className="rounded-3xl border border-default bg-card p-8 shadow-[0_14px_40px_rgba(42,39,35,0.06)]">
          <h1 className="font-heading text-2xl font-bold text-ink">
            {name ? ts("title", { name }) : ts("titleGeneric")}
          </h1>
          <p className="mb-6 mt-1.5 text-sm leading-relaxed text-muted">{ts("subtitle")}</p>

          <SchoolAffiliationForm
            learnerId={learnerId}
            learnerName={name}
            onConfirmed={() => {
              // Persisted PATCH succeeded — only now claim success.
              toast(ts("confirmedToast", { name: name || tc("aLearner") }), { tone: "success" });
              router.push(doneUrl);
            }}
            onSkip={() => {
              toast(ts("skippedToast"));
              router.push(doneUrl);
            }}
          />
        </div>
      </main>
    </div>
  );

  return (
    <SetupFrame progress={isOnboardingFlow ? { current: "addLearner" } : undefined}>
      {content}
    </SetupFrame>
  );
}
