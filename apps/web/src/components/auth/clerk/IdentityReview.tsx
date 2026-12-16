"use client";

/**
 * Identity review (design contract screens N1 + N2, spec/08).
 *
 * ONE component, two framings of the SAME server state — every 409
 * identity_review collision (duplicate identifier, privileged-role match,
 * unresolved Clerk-first identity) is indistinguishable by design:
 *
 *   variant="adopt"  (N1, safe adoption): rendered by the exchange
 *     interstitial on a first-time sign-in — a known Clerk identity whose
 *     AIVO link is unresolved. "We won't guess, and we won't start you an
 *     empty one" is the fix for the duplicate-family defect.
 *   variant="generic" (N2): the /signin/review route — re-entry, support
 *     hand-off, recovery menu. Same body from the server, warmer door.
 *
 * Copy discipline (the enumeration oracle this screen exists to avoid): no
 * "we found an account", no "already in use", no role name, no tenant name,
 * no count. The Clerk session is KEPT; nothing is created or mutated.
 *
 * "Request access review" POSTs /api/auth/clerk/review (one tap, no form) —
 * the additive intake that writes CLERK_IDENTITY_REVIEW_REQUESTED against
 * the collision's audit event and returns the IR-XXXX-XXXX reference shown
 * for support calls. The reference derives from the audit event id only.
 */
import * as React from "react";
import Link from "next/link";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { ShieldCheck, Hourglass, Sparkles } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { AccessStepText } from "../AccessStepText";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { clearSessionPendingLearnerCreate } from "@/lib/api/pending-learner-create";

export type IdentityReviewVariant = "adopt" | "generic";

async function requestReview(surface: string): Promise<string | null> {
  try {
    const res = await fetch("/api/auth/clerk/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ surface }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { reference?: string };
    return typeof body.reference === "string" ? body.reference : null;
  } catch {
    return null;
  }
}

export function IdentityReview({ variant, oneProduct = false }: {
  variant: IdentityReviewVariant;
  oneProduct?: boolean;
}) {
  const genericStep = oneProduct && variant === "generic";
  const t = useTranslations("auth.review");
  const tLearner = useTranslations("auth.learner");
  const clerk = useClerk();
  const surface = variant === "adopt" ? "exchange" : "review_route";
  const [phase, setPhase] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [reference, setReference] = React.useState<string | null>(null);

  React.useEffect(() => {
    trackAuthEvent("auth_identity_review_entered", { surface });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendRequest = async () => {
    if (phase === "sending" || phase === "sent") return;
    setPhase("sending");
    const ref = await requestReview(surface);
    if (ref) {
      setReference(ref);
      setPhase("sent");
    } else {
      setPhase("failed");
    }
  };

  const switchMethod = () => {
    // The account in this tab is being left: forget its unsaved child.
    clearSessionPendingLearnerCreate();
    void clerk.signOut().finally(() => {
      window.location.assign("/signin");
    });
  };

  return (
    <div data-testid="auth-identity-review" className="text-center">
      {!genericStep && (
        <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-sm font-extrabold text-teal-700">
            <ShieldCheck className="size-4" aria-hidden />
            {t("badgeIdentity")}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-sm font-extrabold text-amber-700">
            <Hourglass className="size-4" aria-hidden />
            {t("badgePending")}
          </span>
        </div>
      )}

      <FocusHeading className="aivo-access-heading font-heading text-2xl font-bold text-ink sm:text-3xl">
        {variant === "adopt" ? t("adoptTitle") : t("title")}
      </FocusHeading>
      <p className={genericStep ? "aivo-access-lede mt-3" : "mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted"}>
        {genericStep ? <AccessStepText name="review" /> : variant === "adopt" ? t("adoptBody") : t("body")}
      </p>

      {variant === "adopt" && (
        <div className="mx-auto mt-5 max-w-sm rounded-input border border-default bg-card px-4 py-3.5 text-start">
          <p className="font-heading text-sm font-bold text-ink">{t("nextTitle")}</p>
          <ol className="mt-2 list-decimal space-y-1.5 ps-5 text-sm leading-snug text-muted">
            <li>{t("step1")}</li>
            <li>{t("step2")}</li>
            <li>{t("step3")}</li>
          </ol>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {phase === "sent" && (
          <Banner tone="success">
            {genericStep ? <AccessStepText name="received" /> : t("requestSent")}
            {reference && (
              <span className="mt-1 block break-all font-mono text-sm">
                {t("reference", { reference })}
              </span>
            )}
          </Banner>
        )}
        {phase === "sent" && <p className="text-sm text-muted">{t("referenceNote")}</p>}
        {phase === "failed" && <Banner tone="warn">{t("requestFailed")}</Banner>}
      </div>

      <div className="mt-6 flex flex-col gap-3">
        {phase !== "sent" && (
          <Button
            type="button"
            size="lg"
            shape="rounded"
            fullWidth
            loading={phase === "sending"}
            onClick={() => void sendRequest()}
            data-testid="auth-identity-review-request"
          >
            {t("requestCta")}
          </Button>
        )}
        {variant === "generic" && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            shape="rounded"
            fullWidth
            onClick={() => window.location.assign("/contact")}
          >
            {t("support")}
          </Button>
        )}
        {variant === "generic" && (
          <Link
            href="/signin/sso"
            className="inline-flex min-h-[44px] items-center justify-center font-extrabold text-primary hover:underline"
          >
            {t("orgSignin")}
          </Link>
        )}
        <button
          type="button"
          onClick={switchMethod}
          data-testid="auth-identity-review-switch"
          className="inline-flex min-h-[44px] items-center justify-center text-sm font-extrabold text-primary hover:underline"
        >
          {variant === "adopt" ? t("switchMethod") : t("tryDifferent")}
        </button>
      </div>

      <div className="mt-5 rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5 text-start">
        <p className="flex items-start gap-2 text-sm font-bold leading-snug text-teal-800">
          <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
          {tLearner("unaffected")}
        </p>
      </div>
    </div>
  );
}
