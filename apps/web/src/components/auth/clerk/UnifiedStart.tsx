"use client";

/**
 * Unified start (design contract screen A): every adult signs in the same way
 * — providers, email, phone, password, SSO — with NO role picker (roles come
 * from AIVO after auth). "New here? The same steps create your account."
 * Learners branch to their own world. States: default, plan-context,
 * invitation-context, provider-error, provider-outage, signup-intent.
 *
 * Method rendering is CAPABILITY-DRIVEN (spec/03 via lib/auth/capabilities):
 * a method renders only when its capability state is "available" — there is
 * no disabled/greyed-out method state anywhere, and the method list order is
 * stable so muscle memory survives a withdrawn method. A provider that is
 * down for everyone (capability temporarily_unavailable across the board)
 * surfaces as the honest outage banner instead of a silent, shorter list.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { Mail, Smartphone, KeyRound, Building2, Fingerprint } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import {
  defaultAuthCapabilities,
  methodAvailable,
  type AuthCapabilities,
} from "@/lib/auth/capabilities";
import { Banner } from "./Banner";
import { ExchangeRunner } from "./ExchangeRunner";
import { FocusHeading } from "./FocusHeading";
import { ProviderButton, type SocialProvider } from "./ProviderButton";
import { clerkErrorCode, mapSocialError, type SocialErrorKind } from "./clerk-errors";

const OAUTH_STRATEGY: Record<SocialProvider, "oauth_google" | "oauth_apple" | "oauth_microsoft"> = {
  google: "oauth_google",
  apple: "oauth_apple",
  microsoft: "oauth_microsoft",
};

const PROVIDER_ORDER: readonly SocialProvider[] = ["google", "apple", "microsoft"];
const PROVIDER_NAMES: Record<SocialProvider, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
};

export function UnifiedStart({ capabilities }: { capabilities?: AuthCapabilities }) {
  const t = useTranslations("auth.start");
  const tEmail = useTranslations("auth.email");
  const tSocial = useTranslations("auth.social");
  const tCode = useTranslations("auth.code");
  const tExchange = useTranslations("auth.exchange");
  const params = useSearchParams();
  const router = useRouter();
  const { signIn, isLoaded, setActive } = useSignIn();
  const caps = capabilities ?? defaultAuthCapabilities();
  const [pendingProvider, setPendingProvider] = React.useState<SocialProvider | null>(null);
  const [socialFailure, setSocialFailure] = React.useState<{
    provider: SocialProvider;
    kind: SocialErrorKind;
  } | null>(null);
  const [passkeyError, setPasskeyError] = React.useState(false);
  const [passkeyPending, setPasskeyPending] = React.useState(false);
  const [phase, setPhase] = React.useState<"start" | "exchange">("start");
  const [email, setEmail] = React.useState("");
  const [otherWaysOpen, setOtherWaysOpen] = React.useState(false);
  // WebAuthn support is a client capability — decide after mount so the
  // server render (no window) never mismatches.
  const [passkeySupported, setPasskeySupported] = React.useState(false);
  React.useEffect(() => {
    setPasskeySupported(typeof window !== "undefined" && "PublicKeyCredential" in window);
  }, []);

  // A LIVE Clerk session landing back on /signin (mid-exchange limbo: signed
  // in to Clerk, not yet to AIVO — e.g. a 409 identity_review dead end, or a
  // closed tab) must go straight to the exchange. Offering sign-in methods
  // here strands them: every signIn.create against an active session answers
  // 400 session_exists (production red-team 2026-08-24).
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  React.useEffect(() => {
    if (authLoaded && isSignedIn) setPhase("exchange");
  }, [authLoaded, isSignedIn]);

  // Canonical-host analytics (contract 08 auth_host_redirected): the apex→app
  // 308 happens server-side where no analytics bus exists, so the arrival leg
  // reports it — referrer host names the hop source; only bounded enums ride.
  React.useEffect(() => {
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      if (!ref || ref.host === window.location.host) return;
      const from =
        ref.hostname === "aivolearning.com"
          ? "apex"
          : ref.hostname === "www.aivolearning.com"
            ? "www"
            : null;
      if (from) trackAuthEvent("auth_host_redirected", { from, path_class: "signin" });
    } catch {
      /* referrer parsing is best-effort */
    }
  }, []);

  const startPasskey = async () => {
    if (!isLoaded || !signIn || passkeyPending) return;
    setPasskeyError(false);
    setSocialFailure(null);
    setPasskeyPending(true);
    trackAuthEvent("auth_method_selected", { method: "passkey" });
    try {
      const res = await signIn.authenticateWithPasskey({ flow: "discoverable" });
      if (res.status === "complete") {
        await setActive({ session: res.createdSessionId });
        setPhase("exchange");
        return;
      }
      if (res.status === "needs_second_factor" || res.status === "needs_client_trust") {
        router.replace("/signin/verify");
        return;
      }
      setPasskeyError(true);
    } catch (err) {
      const code = clerkErrorCode(err);
      // The user closing the browser's passkey sheet is not an error.
      if (code !== "passkey_retrieval_cancelled" && code !== "passkey_operation_aborted") {
        setPasskeyError(true);
      }
    } finally {
      setPasskeyPending(false);
    }
  };

  const plan = params.get("plan");
  const invite = params.get("invite");
  const errorParam = params.get("error");
  // ?intent=signup reframes the SAME unified flow as account creation
  // (/signup redirects here in Clerk modes). One flow, two doors — the
  // enumeration-safe silent pivot means the steps really are identical.
  const signupIntent = params.get("intent") === "signup";
  const toggleHref = React.useMemo(() => {
    const qs = new URLSearchParams(params.toString());
    if (signupIntent) qs.delete("intent");
    else qs.set("intent", "signup");
    const s = qs.toString();
    return s ? `/signin?${s}` : "/signin";
  }, [params, signupIntent]);

  const startSocial = async (provider: SocialProvider) => {
    if (!isLoaded || !signIn) return;
    setSocialFailure(null);
    setPendingProvider(provider);
    trackAuthEvent("auth_social_started", { provider });
    try {
      // Remember which provider is in flight so the callback screen can name
      // it in its copy (the oauth return leg is provider-agnostic).
      sessionStorage.setItem("aivo_oauth_provider", provider);
    } catch {
      /* storage may be unavailable — copy falls back to a generic name */
    }
    try {
      await signIn.authenticateWithRedirect({
        strategy: OAUTH_STRATEGY[provider],
        redirectUrl: "/signin/callback/oauth",
        redirectUrlComplete: "/signin/callback/complete",
      });
    } catch (err) {
      // Sanitized machine-code mapping only (spec/06): the raw provider/SDK
      // response never reaches copy, analytics, or state.
      const kind = mapSocialError(err);
      trackAuthEvent("auth_social_failed", { provider, reason: kind, stage: "start" });
      setPendingProvider(null);
      setSocialFailure({ provider, kind });
    }
  };

  const methodLink = (method: string) => () => trackAuthEvent("auth_method_selected", { method });
  const continueWithEmail = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new URLSearchParams(params.toString());
    query.set("email", email.trim());
    trackAuthEvent("auth_method_selected", { method: "email" });
    router.push(`/signin/email?${query.toString()}`);
  };

  if (phase === "exchange") return <ExchangeRunner plan={plan} />;

  const visibleProviders = PROVIDER_ORDER.filter((p) => methodAvailable(caps, p));
  const phoneVisible = methodAvailable(caps, "phone_code");

  const socialFailureBanner = (): React.ReactNode => {
    if (!socialFailure) return null;
    const provider = PROVIDER_NAMES[socialFailure.provider];
    switch (socialFailure.kind) {
      case "canceled":
        // Dismissing the provider sheet is not an error — neutral tone.
        return <Banner tone="info">{tSocial("canceledBody")}</Banner>;
      case "popup_blocked":
        return <Banner tone="error">{tSocial("blocked", { provider })}</Banner>;
      case "offline":
        return <Banner tone="warn">{tExchange("offlineBody")}</Banner>;
      case "rate_limited":
        return <Banner tone="warn">{tCode("rate")}</Banner>;
      case "provider_disabled":
      case "credentials_missing":
      case "redirect_invalid":
      case "service":
        return <Banner tone="error">{t("providerError")}</Banner>;
    }
  };

  return (
    <div data-testid="auth-clerk-start-screen">
      {/* The web IS the sign-up surface — native's web-signup hand-off lands
          here, so the signup framing carries the cross-platform id. */}
      {signupIntent && <span data-testid="auth-web-signup-open" hidden />}
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {signupIntent ? t("titleSignup") : t("title")}
      </FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base leading-relaxed text-muted">
        {signupIntent ? t("subtitleSignup") : t("subtitle")}
      </p>

      <div className="mt-5 space-y-3">
        {plan && <Banner tone="info">{t("planBanner", { plan })}</Banner>}
        {invite && <Banner tone="info">{t("inviteBanner")}</Banner>}
        {caps.providerOutage && <Banner tone="warn">{t("providerOutage")}</Banner>}
        {socialFailureBanner()}
        {errorParam === "provider" && !socialFailure && (
          <Banner tone="error">{t("providerError")}</Banner>
        )}
        {passkeyError && <Banner tone="error">{t("passkeyError")}</Banner>}
      </div>

      <form className="mt-5 space-y-3" onSubmit={continueWithEmail}>
        <label htmlFor="auth-start-email" className="block text-sm font-extrabold text-ink">
          {t("emailLabel")}
        </label>
        <div className="aivo-access-field flex min-h-[52px] items-center gap-3 rounded-input border-[1.5px] border-default bg-card px-4 focus-within:border-primary">
          <Mail className="size-5 shrink-0 text-primary" aria-hidden />
          <input
            id="auth-start-email"
            type="email"
            inputMode="email"
            dir="ltr"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={tEmail("placeholder")}
            className="min-w-0 flex-1 bg-transparent text-base font-semibold text-ink outline-none"
          />
        </div>
        <button
          type="submit"
          data-testid="auth-clerk-email-method"
          className="aivo-access-primary action-primary inline-flex min-h-[52px] w-full items-center justify-center rounded-input px-4 text-base font-extrabold text-white"
        >
          {t("continueEmail")}
        </button>
      </form>

      {visibleProviders.length > 0 && (
        <>
          <div className="mt-4 grid gap-2">
            {visibleProviders.map((provider) => (
              <ProviderButton
                key={provider}
                provider={provider}
                loading={pendingProvider === provider}
                disabled={pendingProvider !== null && pendingProvider !== provider}
                onPress={() => void startSocial(provider)}
                data-testid={`auth-clerk-${provider}`}
                className="w-full min-w-0 gap-2 px-3 text-center text-base"
              >
                {t(provider)}
              </ProviderButton>
            ))}
          </div>

          <div className="my-5 flex items-center gap-3.5" aria-hidden>
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-sm font-bold text-muted">{t("or")}</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </>
      )}

      <div className="mt-4">
        <button
          type="button"
          aria-expanded={otherWaysOpen}
          onClick={() => setOtherWaysOpen((open) => !open)}
          className="aivo-access-secondary inline-flex min-h-[48px] w-full items-center justify-center font-extrabold text-primary hover:underline"
        >
          {t("otherWays")}
        </button>
        {otherWaysOpen ? (
          <div className="mt-2 grid gap-1 rounded-input bg-surface p-2 text-base">
            {phoneVisible && (
              <Link
                replace
                href="/signin/phone"
                onClick={methodLink("phone")}
                data-testid="auth-clerk-phone-method"
                className="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold text-primary hover:underline"
              >
                <Smartphone className="size-4" aria-hidden />
                {t("phone")}
              </Link>
            )}
            {methodAvailable(caps, "passkey") && passkeySupported && (
          <button
            type="button"
            onClick={() => void startPasskey()}
            disabled={passkeyPending}
            className="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold text-primary hover:underline disabled:opacity-60"
          >
            <Fingerprint className="size-4" aria-hidden />
            {t("passkey")}
          </button>
            )}
            <Link
          replace
          href="/signin/password"
          onClick={methodLink("password")}
          data-testid="auth-clerk-password-link"
          className="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold text-primary hover:underline"
        >
          <KeyRound className="size-4" aria-hidden />
          {t("password")}
            </Link>
        {/* Pre-Clerk accounts are NOT migrated yet (dual mode): their password
            lives in identity-svc, not Clerk, so the Clerk password screen
            cannot sign them in. This door must stay prominent until the
            legacy-migration ledger says every eligible adult is linked. */}
            <Link
          href="/signin/legacy"
          data-testid="auth-legacy-signin-link"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-center font-extrabold text-primary hover:underline"
        >
          {t("legacyAccount")}
            </Link>
            {methodAvailable(caps, "enterprise_sso") && <Link
          replace
          href="/signin/sso"
          onClick={methodLink("enterprise_sso")}
          data-testid="auth-clerk-sso-link"
          className="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold text-primary hover:underline"
        >
          <Building2 className="size-4" aria-hidden />
          {t("sso")}
            </Link>}
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-col items-center gap-2.5 text-sm">
        <Link
          replace
          href={toggleHref}
          onClick={methodLink(signupIntent ? "have_account" : "create_account")}
          data-testid="auth-clerk-intent-toggle"
          className="aivo-access-secondary inline-flex min-h-[48px] w-full items-center justify-center font-extrabold text-primary hover:underline"
        >
          {signupIntent ? t("haveAccount") : t("createAccount")}
        </Link>
      </div>

      <div className="mt-5 rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5 text-center">
        <Link
          href="/learner/pin"
          onClick={() => trackAuthEvent("auth_method_selected", { method: "learner" })}
          data-testid="auth-learner-mode"
          className="inline-flex min-h-[44px] items-center font-heading text-base font-bold text-teal-700 hover:underline"
        >
          {t("learner")}
        </Link>
        <p className="mt-1 text-sm leading-snug text-slate-600">{t("learnerHint")}</p>
      </div>
    </div>
  );
}
