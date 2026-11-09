"use client";

/**
 * Guardian-consent blocker (FD-1). Renders only when the canonical readiness
 * projection carries `required_guardian_consent`, and links straight to the
 * consent step of the discovery runner — the one place the consent is given.
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { guardianConsentHref } from "@/lib/readiness/model";

export function GuardianConsentCard({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.readiness.consent");
  return (
    <section
      aria-labelledby="guardian-consent-title"
      data-testid="readiness-guardian-consent"
      className="mt-4 flex flex-wrap items-start gap-3.5 rounded-lg border border-default bg-white p-5"
    >
      <ShieldCheck className="mt-0.5 size-6 shrink-0 text-action" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="guardian-consent-title" className="font-heading text-lg font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-0.5 text-sm leading-relaxed text-muted-strong">{t("body", { learner: learnerName })}</p>
      </div>
      <Link
        href={guardianConsentHref(learnerId, learnerName)}
        data-testid="readiness-guardian-consent-cta"
        className="inline-flex min-h-[44px] items-center rounded-lg bg-action px-4 font-heading text-sm font-semibold text-white hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
      >
        {t("cta")}
      </Link>
    </section>
  );
}
