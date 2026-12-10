"use client";

/**
 * Email entry (design contract screen B1). Enumeration-safe by construction:
 * a known email prepares a sign-in email code; an unknown one silently pivots
 * to sign-up (signUp.create + prepareEmailAddressVerification) — the UI and
 * copy are IDENTICAL either way ("If this address is new to us, we'll set up
 * your parent or guardian account after you verify.").
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useSignIn, useSignUp } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { Mail } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { ExchangeRunner } from "./ExchangeRunner";
import {
  clerkErrorCode,
  mapIdentifierError,
  isIdentifierNotFound,
  isOtpStrategyRefused,
  isSessionAlreadyActive,
  type IdentifierErrorKind,
} from "./clerk-errors";
import type { EmailCodeFactor } from "@clerk/nextjs/types";

type EmailEntryError =
  | IdentifierErrorKind
  /**
   * signIn.create SUCCEEDED but the account/instance offers no email_code
   * first factor — email codes are off in the instance, or this account has
   * only other factors (spec/07 "No email_code factor"; production red-team
   * 2026-08). Distinct from every error path: the request worked, the CHANNEL
   * does not exist and NO code was sent. Renders channel copy, never the
   * code-checking error.
   */
  | "email_unavailable";

export function EmailEntry() {
  const t = useTranslations("auth.email");
  const tCode = useTranslations("auth.code");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, isLoaded: signInLoaded, setActive } = useSignIn();
  const { signUp, isLoaded: signUpLoaded } = useSignUp();
  const [email, setEmail] = React.useState(() => searchParams.get("email") ?? "");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<EmailEntryError | null>(null);
  const [phase, setPhase] = React.useState<"enter" | "exchange">("enter");
  const autofillStartedRef = React.useRef(false);

  const ready = signInLoaded && signUpLoaded;

  // A LIVE Clerk session cannot start a new sign-in (400 session_exists) —
  // hand straight to the exchange, same contract as the unified start screen.
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  React.useEffect(() => {
    if (authLoaded && isSignedIn) setPhase("exchange");
  }, [authLoaded, isSignedIn]);

  // Passkey autofill (WebAuthn conditional UI): when the browser supports it,
  // arm a background request so the email field's autofill sheet can offer
  // saved passkeys. Resolves only if the user PICKS one; dismissals and
  // unsupported browsers stay silent — the email flow is untouched.
  React.useEffect(() => {
    if (!signInLoaded || !signIn || autofillStartedRef.current) return;
    const pkc = (
      window as unknown as {
        PublicKeyCredential?: { isConditionalMediationAvailable?: () => Promise<boolean> };
      }
    ).PublicKeyCredential;
    if (!pkc?.isConditionalMediationAvailable) return;
    autofillStartedRef.current = true;
    let alive = true;
    void (async () => {
      try {
        if (!(await pkc.isConditionalMediationAvailable!())) return;
        const res = await signIn.authenticateWithPasskey({ flow: "autofill" });
        if (!alive) return;
        if (res.status === "complete") {
          trackAuthEvent("auth_method_selected", { method: "passkey_autofill" });
          await setActive({ session: res.createdSessionId });
          setPhase("exchange");
        } else if (res.status === "needs_second_factor" || res.status === "needs_client_trust") {
          router.replace("/signin/verify");
        }
      } catch {
        // Cancelled/aborted/unsupported — silent by design.
      }
    })();
    return () => {
      alive = false;
    };
  }, [signInLoaded, signIn, setActive, router]);

  // The email-code CHANNEL is off for this attempt — a deterministic
  // instance/account configuration state, never a transient "code checking"
  // fault. Name the cause on the analytics bus (bounded reason enum) and tell
  // the user the truth: no code was sent, retrying will not send one.
  const emailChannelFailed = (
    reason: "missing_email_code_factor" | "email_code_strategy_refused" | "identifier_race_diverged",
  ): void => {
    trackAuthEvent("auth_otp_request_failed", { channel: "email", reason });
    setError("email_unavailable");
  };

  // Start a sign-in and prepare the email_code factor. A successful create
  // with no email_code factor is the instance/account telling us the channel
  // does not exist here (the production red-team's exact pre-send failure).
  const startEmailSignIn = async (address: string): Promise<void> => {
    if (!signIn) return;
    const attempt = await signIn.create({ identifier: address });
    const factor = (attempt.supportedFirstFactors ?? []).find(
      (f): f is EmailCodeFactor => f.strategy === "email_code",
    );
    if (!factor) {
      emailChannelFailed("missing_email_code_factor");
      return;
    }
    await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
    trackAuthEvent("auth_otp_requested", { channel: "email", resend: false });
    router.replace("/signin/email/verify");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (!address || !ready || !signIn || !signUp || pending) return;
    setError(null);
    setPending(true);
    try {
      await startEmailSignIn(address);
    } catch (err) {
      if (isIdentifierNotFound(err)) {
        // Unknown address → the SAME next screen via sign-up (no account
        // existence signal leaves this device).
        try {
          await signUp.create({ emailAddress: address });
          await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
          trackAuthEvent("auth_otp_requested", { channel: "email", resend: false });
          router.replace("/signin/email/verify");
          return;
        } catch (signUpErr) {
          if (clerkErrorCode(signUpErr) === "form_identifier_exists") {
            // Account race: the address existed after all (created between
            // our not-found sign-in and the sign-up pivot, or the not-found
            // was transient). One clean sign-in retry — the account is real,
            // so this is the path that actually sends the code; a stored
            // "not_found" would fall through to the generic service banner.
            try {
              await startEmailSignIn(address);
            } catch (retryErr) {
              const mapped = mapIdentifierError(retryErr);
              if (mapped === "not_found") {
                // The retry RE-diverged (sign-up says exists, sign-in says
                // not found). "not_found" has no truthful rendering on this
                // screen — surface the channel copy (nothing was sent), never
                // the code-checking banner.
                emailChannelFailed("identifier_race_diverged");
              } else {
                setError(mapped);
              }
            }
            return;
          }
          if (isOtpStrategyRefused(signUpErr)) {
            // The instance refused the email_code strategy on the sign-up
            // leg — the same channel-off state as a factorless sign-in, and
            // the SAME banner, so a code-less instance shows known and
            // unknown addresses identical copy (enumeration safety).
            emailChannelFailed("email_code_strategy_refused");
            return;
          }
          setError(mapIdentifierError(signUpErr));
          return;
        }
      }
      if (isOtpStrategyRefused(err)) {
        emailChannelFailed("email_code_strategy_refused");
        return;
      }
      if (isSessionAlreadyActive(err)) {
        setPhase("exchange");
        return;
      }
      setError(mapIdentifierError(err));
    } finally {
      setPending(false);
    }
  };

  if (phase === "exchange") return <ExchangeRunner />;

  return (
    <>
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base text-muted">{t("subtitle")}</p>

      {error && (
        <Banner
          tone={
            error === "email_unavailable" ? "info" : error === "rate_limited" ? "warn" : "error"
          }
          className="mt-4"
        >
          {error === "invalid"
            ? t("invalid")
            : error === "email_unavailable"
              ? t("channelUnavailable")
              : error === "rate_limited"
                ? tCode("rate")
                : error === "offline"
                  ? tCode("offline")
                  : tCode("service")}
        </Banner>
      )}

      <form onSubmit={submit} className="mt-5">
        <Label htmlFor="email-entry">{t("label")}</Label>
        <Input
          id="email-entry"
          type="email"
          inputMode="email"
          dir="ltr"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="email webauthn"
          autoFocus
          containerClassName="aivo-access-field"
          aria-describedby="email-entry-help"
          required
          placeholder={t("placeholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          state={error === "invalid" ? "error" : "default"}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p id="email-entry-help" className="mb-5 mt-1.5 text-sm leading-snug text-muted">{t("help")}</p>
        {/* Clerk mounts its smart CAPTCHA here during signUp.create when the
            instance has bot protection on; stays empty unless challenged.
            Without this element clerk-js falls back to an invisible widget
            that can hard-block suspicious sign-ups with no recourse. */}
        <div id="clerk-captcha" data-testid="clerk-captcha" className="empty:hidden mb-3" />
        <Button type="submit" className="aivo-access-primary" size="lg" shape="rounded" fullWidth loading={pending} disabled={!ready}>
          {t("cta")}
        </Button>
      </form>

      <p className="mt-5 text-center">
        <Link href="/signin" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline">
          {t("allOptions")}
        </Link>
      </p>
    </>
  );
}
