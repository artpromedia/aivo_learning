"use client";

/**
 * Provider hand-off return leg (design contract screen D).
 *
 * `/signin/callback/oauth` — Clerk redirects back here after the IdP;
 * handleRedirectCallback completes the attempt (including the sign-in ↔
 * sign-up transfer) and navigates to `/signin/callback/complete`, where the
 * context exchange runs. MFA and unverified-email transfers route to the
 * dedicated screens. Errors render the contract's canceled / popup-blocked /
 * provider-unavailable / callback-error states — always with a way back.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { useTranslations } from "next-intl";
import { Loader2, AlertTriangle } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { FocusHeading } from "./FocusHeading";
import { StatusCard } from "./StatusCard";
import { ExchangeRunner } from "./ExchangeRunner";

type CallbackState = "connecting" | "canceled" | "popup_blocked" | "unavailable" | "error";

function mapCallbackError(err: unknown): CallbackState {
  if (isClerkAPIResponseError(err)) {
    const code = err.errors[0]?.code ?? "";
    if (code === "oauth_access_denied" || code === "authorization_invalid" || code === "cancelled") {
      return "canceled";
    }
    if (code === "popup_blocked" || code === "popup_closed") return "popup_blocked";
    if (code === "provider_unavailable" || code.startsWith("oauth_")) return "unavailable";
  }
  return "error";
}

const PROVIDER_NAMES: Record<string, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
};

export function CallbackScreen({ provider }: { provider: string }) {
  const t = useTranslations("auth.social");
  const router = useRouter();
  const clerk = useClerk();
  const [state, setState] = React.useState<CallbackState>("connecting");
  const [providerName, setProviderName] = React.useState<string>(PROVIDER_NAMES[provider] ?? "");
  const startedRef = React.useRef(false);

  const isComplete = provider === "complete";

  React.useEffect(() => {
    // The generic oauth return leg recovers the in-flight provider's display
    // name from the start screen's session note (display copy only).
    if (providerName) return;
    try {
      const stored = sessionStorage.getItem("aivo_oauth_provider");
      if (stored && PROVIDER_NAMES[stored]) setProviderName(PROVIDER_NAMES[stored]);
    } catch {
      /* fall back to generic copy */
    }
  }, [providerName]);

  React.useEffect(() => {
    if (isComplete || startedRef.current) return;
    startedRef.current = true;
    clerk
      .handleRedirectCallback({
        signInFallbackRedirectUrl: "/signin/callback/complete",
        signUpFallbackRedirectUrl: "/signin/callback/complete",
        secondFactorUrl: "/signin/verify",
        verifyEmailAddressUrl: "/signin/email/verify",
        continueSignUpUrl: "/signin/email",
      })
      .then(() => {
        trackAuthEvent("auth_social_completed", { provider: "oauth" });
      })
      .catch((err: unknown) => {
        const mapped = mapCallbackError(err);
        trackAuthEvent("auth_social_failed", { provider: "oauth", reason: mapped });
        setState(mapped);
      });
  }, [clerk, isComplete]);

  if (isComplete) return <ExchangeRunner />;

  if (state === "connecting") {
    return (
      <div className="text-center" aria-live="polite">
        <Loader2 className="mx-auto mb-5 size-10 animate-spin text-primary motion-reduce:hidden" aria-hidden />
        <FocusHeading className="font-heading text-2xl font-bold text-ink">
          {providerName ? t("connecting", { provider: providerName }) : t("connectingTitle")}
        </FocusHeading>
        <p className="mx-auto mt-3 max-w-sm text-[15px] text-muted">
          {providerName ? t("privacy", { provider: providerName }) : t("connectingBody")}
        </p>
        {/* The OAuth sign-up transfer runs while this state shows; Clerk
            mounts its smart CAPTCHA here if the instance challenges it. */}
        <div id="clerk-captcha" data-testid="clerk-captcha" className="empty:hidden mx-auto mt-4" />
      </div>
    );
  }

  const backToStart = () => router.push("/signin");
  const bodies: Record<Exclude<CallbackState, "connecting">, { title: string; body: string }> = {
    canceled: { title: t("canceledTitle"), body: t("canceledBody") },
    popup_blocked: {
      title: t("blockedTitle"),
      body: t("blocked", { provider: providerName || "Google" }),
    },
    unavailable: { title: t("unavailableTitle"), body: t("unavailableBody") },
    error: { title: t("errorTitle"), body: t("errorBody") },
  };
  const copy = bodies[state];
  return (
    <StatusCard
      tone="warn"
      icon={<AlertTriangle className="size-8" aria-hidden />}
      title={copy.title}
      body={copy.body}
      primary={{ label: t("tryAgain"), onPress: backToStart }}
    />
  );
}
