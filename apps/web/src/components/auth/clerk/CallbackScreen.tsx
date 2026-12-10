"use client";

/**
 * Provider hand-off return leg (design contract screen D).
 *
 * `/signin/callback/oauth` — Clerk redirects back here after the IdP;
 * handleRedirectCallback completes the attempt (including the sign-in ↔
 * sign-up transfer) and navigates to `/signin/callback/complete`, where the
 * context exchange runs. MFA and unverified-email transfers route to the
 * dedicated screens. Errors render the contract's sanitized states —
 * canceled / popup-blocked / provider-unavailable / rate-limited / offline /
 * callback-error — each with a retry of THAT provider, an email-code
 * fallback, and a way back to every option. The provider's name is recovered
 * from the start screen's in-flight session note; when it is missing, copy
 * degrades to generic rather than guessing. The raw provider response, the
 * OAuth state param, and Clerk machine codes never reach the user.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Loader2, AlertTriangle } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { FocusHeading } from "./FocusHeading";
import { StatusCard } from "./StatusCard";
import { ExchangeRunner } from "./ExchangeRunner";
import { mapSocialError, type SocialErrorKind } from "./clerk-errors";

const PROVIDER_NAMES: Record<string, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
};

/** Analytics value: the stored provider enum, or "unknown" — never free text. */
function providerEnum(stored: string | null): string {
  return stored !== null && stored in PROVIDER_NAMES ? stored : "unknown";
}

export function CallbackScreen({ provider }: { provider: string }) {
  const t = useTranslations("auth.social");
  const router = useRouter();
  const clerk = useClerk();
  const [state, setState] = React.useState<SocialErrorKind | "connecting">("connecting");
  const startedRef = React.useRef(false);
  // The generic oauth return leg recovers the in-flight provider from the
  // start screen's session note. Display copy AND the analytics enum both
  // come from this one validated source.
  const [storedProvider, setStoredProvider] = React.useState<string | null>(
    provider in PROVIDER_NAMES ? provider : null,
  );
  const providerName = storedProvider !== null ? PROVIDER_NAMES[storedProvider]! : "";

  const isComplete = provider === "complete";

  React.useEffect(() => {
    if (storedProvider !== null) return;
    try {
      const stored = sessionStorage.getItem("aivo_oauth_provider");
      if (stored && PROVIDER_NAMES[stored]) setStoredProvider(stored);
    } catch {
      /* fall back to generic copy */
    }
  }, [storedProvider]);

  React.useEffect(() => {
    if (isComplete || startedRef.current) return;
    startedRef.current = true;
    let noted: string | null = null;
    try {
      noted = sessionStorage.getItem("aivo_oauth_provider");
    } catch {
      /* provider stays unknown in diagnostics */
    }
    clerk
      .handleRedirectCallback({
        signInFallbackRedirectUrl: "/signin/callback/complete",
        signUpFallbackRedirectUrl: "/signin/callback/complete",
        secondFactorUrl: "/signin/verify",
        verifyEmailAddressUrl: "/signin/email/verify?from=oauth",
        continueSignUpUrl: "/signin/email",
      })
      .then(() => {
        trackAuthEvent("auth_social_completed", { provider: providerEnum(noted) });
      })
      .catch((err: unknown) => {
        // Sanitized machine-code mapping only (spec/06); provider + stage are
        // the privacy-safe diagnostic pair — never the raw response.
        const mapped = mapSocialError(err);
        trackAuthEvent("auth_social_failed", {
          provider: providerEnum(noted),
          reason: mapped,
          stage: "callback",
        });
        setState(mapped);
      });
  }, [clerk, isComplete]);

  if (isComplete) return <ExchangeRunner />;

  if (state === "connecting") {
    return (
      <div className="text-center" aria-live="polite">
        <Loader2 className="mx-auto mb-5 size-10 animate-spin text-primary motion-reduce:hidden" aria-hidden />
        <FocusHeading className="aivo-access-heading font-heading text-2xl font-bold text-ink">
          {providerName ? t("connecting", { provider: providerName }) : t("connectingTitle")}
        </FocusHeading>
        <p className="aivo-access-lede mx-auto mt-3 max-w-sm text-base text-muted">
          {providerName ? t("privacy", { provider: providerName }) : t("connectingBody")}
        </p>
        {/* The OAuth sign-up transfer runs while this state shows; Clerk
            mounts its smart CAPTCHA here if the instance challenges it. */}
        <div id="clerk-captcha" data-testid="clerk-captcha" className="empty:hidden mx-auto mt-4" />
      </div>
    );
  }

  const backToStart = () => router.replace("/signin");
  const emailInstead = () => router.replace("/signin/email");
  const retryProvider = () => router.replace("/signin");

  // Canceled is NOT an error (spec/06): neutral tone, every method available.
  if (state === "canceled") {
    return (
      <StatusCard
        tone="info"
        icon={<AlertTriangle className="size-8" aria-hidden />}
        title={t("canceledTitle")}
        body={t("canceledBody")}
        primary={{ label: t("backToOptions"), onPress: backToStart }}
      />
    );
  }

  const copy: Record<Exclude<SocialErrorKind, "canceled">, { title: string; body: string }> = {
    popup_blocked: {
      title: t("blockedTitle"),
      body: t("blocked", { provider: providerName || "Google" }),
    },
    // Provider-side outage / disabled connection / missing credentials all
    // read the same to the person: the provider didn't come back. The
    // DISTINCTION lives in diagnostics (reason enum above), not in copy.
    provider_disabled: providerCopy(),
    credentials_missing: providerCopy(),
    service: providerCopy(),
    redirect_invalid: { title: t("errorTitle"), body: t("errorBody") },
    rate_limited: { title: t("errorTitle"), body: t("rateBody") },
    offline: { title: t("offlineTitle"), body: t("offlineBody") },
  };

  function providerCopy(): { title: string; body: string } {
    return providerName
      ? {
          title: t("unavailableProviderTitle", { provider: providerName }),
          body: t("unavailableProviderBody", { provider: providerName }),
        }
      : { title: t("unavailableTitle"), body: t("unavailableBody") };
  }

  const { title, body } = copy[state];
  return (
    <StatusCard
      tone="warn"
      icon={<AlertTriangle className="size-8" aria-hidden />}
      title={title}
      body={body}
      primary={{
        label: providerName ? t("tryProviderAgain", { provider: providerName }) : t("tryAgain"),
        onPress: retryProvider,
      }}
      secondary={{ label: t("useEmailInstead"), onPress: emailInstead }}
    >
      <p className="mt-4">
        <button
          type="button"
          onClick={backToStart}
          className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline"
        >
          {t("backToOptions")}
        </button>
      </p>
    </StatusCard>
  );
}
