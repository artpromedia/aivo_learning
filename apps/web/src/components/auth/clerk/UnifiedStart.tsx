"use client";

/**
 * Unified start (design contract screen A): every adult signs in the same way
 * — providers, email, phone, password, SSO — with NO role picker (roles come
 * from AIVO after auth). "New here? The same steps create your account."
 * Learners branch to their own world. States: default, plan-context,
 * invitation-context, provider-error.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSignIn } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { Mail, Smartphone, KeyRound, Building2, Fingerprint } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { ExchangeRunner } from "./ExchangeRunner";
import { FocusHeading } from "./FocusHeading";
import { ProviderButton, type SocialProvider } from "./ProviderButton";
import { clerkErrorCode } from "./clerk-errors";

const OAUTH_STRATEGY: Record<SocialProvider, "oauth_google" | "oauth_apple" | "oauth_microsoft"> = {
  google: "oauth_google",
  apple: "oauth_apple",
  microsoft: "oauth_microsoft",
};

export function UnifiedStart({ smsEnabled = true }: { smsEnabled?: boolean }) {
  const t = useTranslations("auth.start");
  const params = useSearchParams();
  const router = useRouter();
  const { signIn, isLoaded, setActive } = useSignIn();
  const [pendingProvider, setPendingProvider] = React.useState<SocialProvider | null>(null);
  const [providerError, setProviderError] = React.useState(false);
  const [passkeyError, setPasskeyError] = React.useState(false);
  const [passkeyPending, setPasskeyPending] = React.useState(false);
  const [phase, setPhase] = React.useState<"start" | "exchange">("start");
  // WebAuthn support is a client capability — decide after mount so the
  // server render (no window) never mismatches.
  const [passkeySupported, setPasskeySupported] = React.useState(false);
  React.useEffect(() => {
    setPasskeySupported(typeof window !== "undefined" && "PublicKeyCredential" in window);
  }, []);

  const startPasskey = async () => {
    if (!isLoaded || !signIn || passkeyPending) return;
    setPasskeyError(false);
    setProviderError(false);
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
        router.push("/signin/verify");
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
    setProviderError(false);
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
    } catch {
      trackAuthEvent("auth_social_failed", { provider, reason: "start_failed" });
      setPendingProvider(null);
      setProviderError(true);
    }
  };

  const methodLink = (method: string) => () => trackAuthEvent("auth_method_selected", { method });

  if (phase === "exchange") return <ExchangeRunner plan={plan} />;

  return (
    <>
      <FocusHeading className="text-center font-heading text-3xl font-bold text-ink">
        {signupIntent ? t("titleSignup") : t("title")}
      </FocusHeading>
      <p className="mt-2 text-center text-[15px] leading-relaxed text-muted">
        {signupIntent ? t("subtitleSignup") : t("subtitle")}
      </p>

      <div className="mt-5 space-y-3">
        {plan && <Banner tone="info">{t("planBanner", { plan })}</Banner>}
        {invite && <Banner tone="info">{t("inviteBanner")}</Banner>}
        {(providerError || errorParam === "provider") && (
          <Banner tone="error">{t("providerError")}</Banner>
        )}
        {passkeyError && <Banner tone="error">{t("passkeyError")}</Banner>}
      </div>

      <div className="mt-5 space-y-3">
        {(["google", "apple", "microsoft"] as const).map((provider) => (
          <ProviderButton
            key={provider}
            provider={provider}
            loading={pendingProvider === provider}
            disabled={pendingProvider !== null && pendingProvider !== provider}
            onPress={() => void startSocial(provider)}
          >
            {t(provider)}
          </ProviderButton>
        ))}
      </div>

      <div className="my-5 flex items-center gap-3.5" aria-hidden>
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[13px] font-bold text-muted-faint">{t("or")}</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <div className="space-y-3">
        <Link
          href="/signin/email"
          onClick={methodLink("email")}
          className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-input border-[1.5px] border-default bg-card px-4 text-[15px] font-extrabold text-ink transition-colors hover:border-primary-light hover:bg-primary/5"
        >
          <Mail className="size-5 text-primary" aria-hidden />
          {t("email")}
        </Link>
        {smsEnabled && (
          <Link
            href="/signin/phone"
            onClick={methodLink("phone")}
            className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-input border-[1.5px] border-default bg-card px-4 text-[15px] font-extrabold text-ink transition-colors hover:border-primary-light hover:bg-primary/5"
          >
            <Smartphone className="size-5 text-primary" aria-hidden />
            {t("phone")}
          </Link>
        )}
      </div>

      <div className="mt-5 flex flex-col items-center gap-2.5 text-sm">
        {passkeySupported && (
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
          href="/signin/password"
          onClick={methodLink("password")}
          className="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold text-primary hover:underline"
        >
          <KeyRound className="size-4" aria-hidden />
          {t("password")}
        </Link>
        <Link
          href="/signin/sso"
          onClick={methodLink("sso")}
          className="inline-flex min-h-[44px] items-center gap-1.5 font-extrabold text-primary hover:underline"
        >
          <Building2 className="size-4" aria-hidden />
          {t("sso")}
        </Link>
        <Link
          href={toggleHref}
          onClick={methodLink(signupIntent ? "have_account" : "create_account")}
          className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline"
        >
          {signupIntent ? t("haveAccount") : t("createAccount")}
        </Link>
      </div>

      <div className="mt-5 rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5 text-center">
        <Link
          href="/learner/pin"
          onClick={() => trackAuthEvent("auth_method_selected", { method: "learner" })}
          className="inline-flex min-h-[44px] items-center font-heading text-[15px] font-bold text-teal-700 hover:underline"
        >
          {t("learner")}
        </Link>
        <p className="mt-1 text-[13px] leading-snug text-slate-600">{t("learnerHint")}</p>
      </div>
    </>
  );
}
