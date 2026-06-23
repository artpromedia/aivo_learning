"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, ArrowRight } from "lucide-react";
import { AssessmentRunner } from "@/components/assessment/AssessmentRunner";

/** Client wrapper: runs the shared assessment for an invited assessor, then shows a thank-you. */
export function AssessmentInvitee({ learnerId, name, home }: { learnerId: string; name: string; home: string }) {
  const t = useTranslations("onboarding.assessment");
  const [done, setDone] = React.useState(false);

  if (done) {
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] px-6 text-ink">
        <div className="w-full max-w-[480px] animate-pop-in rounded-[26px] bg-white px-8 py-9 text-center shadow-[0_24px_60px_-28px_rgba(124,58,237,0.3)]">
          <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-emerald-50">
            <Check className="size-[38px] text-emerald-500" strokeWidth={2.4} aria-hidden />
          </div>
          <h1 className="font-heading text-[26px] font-bold text-ink">{t("inviteeThanksTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
            {t("inviteeThanksBody", { name })}
          </p>
          <Link
            href={home}
            className="mt-5 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("inviteeBackToDashboard")} <ArrowRight className="size-[18px]" aria-hidden />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AssessmentRunner
      learnerId={learnerId}
      name={name}
      saveExitHref={home}
      finalCtaKey="submitAssessment"
      onComplete={() => setDone(true)}
    />
  );
}
