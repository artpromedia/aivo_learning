"use client";

/**
 * Parent bootstrap landing (design contract screen E). The server has ALREADY
 * assigned PARENT (no role UI); this screen collects the guardian attestation
 * + terms consent, shows the plan-preserved banner and the child-data note,
 * then continues into the EXISTING onboarding flow. Each checkbox is stored
 * as its OWN versioned record through
 * `POST /api/parent/onboarding/confirmations` — one post per kind, never
 * merged (docs/onboarding/dob-grade-wire-contract.md). The records are
 * idempotent, so a retry after a failure is safe.
 * States: default, plan-preserved, phone-only, consent-missing, save-failed.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { Banner } from "./Banner";
import { ConsentCheck } from "./ConsentCheck";
import { FocusHeading } from "./FocusHeading";
import { rememberSignupPlan, type SignupPlanId } from "@/lib/api/signupPlan";
import { recordOnboardingConfirmations } from "@/lib/api";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { documentNavigation } from "@/lib/auth/document-navigation";

/**
 * Document versions the records are bound to. Terms follow the published
 * terms document; the attestation copy is shown beside it and governed by the
 * COPPA notice, so its record carries that document's version.
 */
export const TERMS_DOCUMENT_VERSION = `terms-${LEGAL_PUBLICATION.terms.version}`;
export const GUARDIAN_ATTESTATION_DOCUMENT_VERSION = `guardian-attestation-${LEGAL_PUBLICATION.coppa.version}`;

/**
 * Where Continue goes. With a carried plan the parent enters the canonical
 * signup journey — learner setup → plan selection (which preselects the
 * plan) — exactly as the legacy signup does; without one, the parent home
 * hosts the add-learner entry.
 */
export function welcomeContinueHref(carriedPlan: SignupPlanId | null | undefined): string {
  return carriedPlan ? `/onboarding/learner/new?plan=${carriedPlan}` : "/parent/home";
}

export function WelcomeScreen({
  oneProduct = false,
  plan,
  carriedPlan = null,
  maskedEmail,
  srEmailTail,
}: {
  oneProduct?: boolean;
  /** Display name of the carried plan (banner only). */
  plan?: string | null;
  /** The validated plan id chosen before sign-up; carried into onboarding. */
  carriedPlan?: SignupPlanId | null;
  /** Masked verified email; null for a phone-only bootstrap. */
  maskedEmail: string | null;
  srEmailTail?: string;
}) {
  const t = useTranslations("auth.bootstrap");
  const [terms, setTerms] = React.useState(false);
  const [guardian, setGuardian] = React.useState(false);
  const [missing, setMissing] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);

  const continueOn = async () => {
    if (!terms || !guardian) {
      setMissing(true);
      return;
    }
    setPending(true);
    setSaveFailed(false);
    // One post per checkbox — each kind is its own versioned record, and a
    // repeat returns the same record, so retrying after a failure is safe.
    const [termsRec, attestRec] = await Promise.all([
      recordOnboardingConfirmations([{ kind: "terms", documentVersion: TERMS_DOCUMENT_VERSION }]),
      recordOnboardingConfirmations([
        { kind: "guardian_attestation", documentVersion: GUARDIAN_ATTESTATION_DOCUMENT_VERSION },
      ]),
    ]);
    if (termsRec.status !== "success" || attestRec.status !== "success") {
      setPending(false);
      setSaveFailed(true);
      return;
    }
    // No learner/tenant/subscription is created here (canonical flows own
    // that). A carried plan also rides sessionStorage, the same fallback the
    // legacy SignupForm uses, so plan selection preselects it even if the
    // query parameter is lost between steps.
    if (carriedPlan) rememberSignupPlan(carriedPlan);
    // Leaving the auth surface is a FULL document load (as ExchangeRunner
    // does): the auth document's client catalog carries only the auth
    // namespaces, and a soft navigation would keep it for the parent shell.
    documentNavigation.replace(welcomeContinueHref(carriedPlan));
  };

  return (
    <div data-testid="auth-welcome" aria-busy={pending}>
      <FocusHeading className={oneProduct
        ? "aivo-access-heading text-start font-heading text-2xl font-bold leading-snug text-ink"
        : "aivo-access-heading text-center font-heading text-3xl font-bold text-ink"}>
        {t(oneProduct ? "confirmationTitle" : "title")}
      </FocusHeading>
      {!oneProduct && <p className="aivo-access-lede mt-2 text-center text-base text-muted">{t("subtitle")}</p>}

      <div className="mt-5 space-y-3">
        {plan ? (
          <Banner tone="success">
            {plan.toLowerCase() === "free" ? t("planPreservedFree") : t("planPreserved", { plan })}
          </Banner>
        ) : null}
        {maskedEmail ? (
          <div className="flex items-center gap-2.5 rounded-input border border-default bg-surface px-4 py-3">
            <CheckCircle2 className="size-[18px] shrink-0 text-teal-600" aria-hidden />
            <span className="min-w-0 break-words text-sm font-bold text-ink">
              <span aria-hidden={srEmailTail ? true : undefined}>{t("verified", { identifier: `\u2066${maskedEmail}\u2069` })}</span>
              {srEmailTail && <span className="sr-only">{t("srVerifiedEmail", { domain: srEmailTail })}</span>}
            </span>
          </div>
        ) : (
          <Banner tone="info">{t("phoneOnly")}</Banner>
        )}
      </div>

      {missing && (
        <Banner tone="error" className="mt-4">
          {t("consentMissing")}
        </Banner>
      )}
      {saveFailed && (
        <Banner tone="error" className="mt-4">
          {t("confirmSaveError")}
        </Banner>
      )}

      <div className="mt-5 space-y-3">
        <ConsentCheck
          checked={terms}
          onChange={(next) => {
            setTerms(next);
            if (next) setMissing(false);
          }}
          error={missing && !terms}
        >
          {oneProduct ? t.rich("terms", {
            termsLink: (chunks) => chunks,
            privacyLink: (chunks) => chunks,
          }) : t.rich("terms", {
            termsLink: (chunks) => (
              <Link
                href="/legal/terms"
                className="font-extrabold text-primary underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {chunks} <span className="font-normal">({t("newTab")})</span>
              </Link>
            ),
            privacyLink: (chunks) => (
              <Link
                href="/legal/privacy"
                className="font-extrabold text-primary underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {chunks} <span className="font-normal">({t("newTab")})</span>
              </Link>
            ),
          })}
        </ConsentCheck>
        <ConsentCheck
          checked={guardian}
          onChange={(next) => {
            setGuardian(next);
            if (next) setMissing(false);
          }}
          error={missing && !guardian}
        >
          {t("guardianAttest")}
        </ConsentCheck>
      </div>

      {oneProduct && (
        <div className="mt-3 flex flex-col items-start">
          {(["terms", "privacy"] as const).map((document) => (
            <Link
              key={document}
              href={document === "terms" ? "/legal/terms" : "/legal/privacy"}
              className="max-w-full flex-wrap gap-x-1 text-start font-bold text-ink underline underline-offset-4"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t(document === "terms" ? "confirmationTerms" : "confirmationPrivacy")}{" "}
              <span className="font-normal">({t("newTab")})</span>
            </Link>
          ))}
        </div>
      )}

      <p className="mt-4 rounded-input bg-surface px-4 py-3 text-sm leading-snug text-muted">
        {t(oneProduct ? "confirmationChildData" : "childDataNote")}
      </p>

      <div className="mt-6">
        <Button type="button" className="aivo-access-primary" size="lg" shape="rounded" fullWidth loading={pending} onClick={continueOn}>
          {t("cta")}
        </Button>
      </div>
    </div>
  );
}
