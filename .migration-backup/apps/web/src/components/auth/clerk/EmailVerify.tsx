"use client";

/**
 * Email code verification (design contract screen B2). Works over whichever
 * Clerk attempt is in flight — the sign-in (known address) or the silently
 * pivoted sign-up (new address) — with identical UI either way.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useSignIn, useSignUp } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { CodeVerifyScreen, type VerifyOutcome } from "./CodeVerifyScreen";
import { mapOtpError, signUpBlockedField } from "./clerk-errors";
import { maskEmail, emailDomainTail } from "./mask";
import type { EmailCodeFactor } from "@clerk/nextjs/types";

const OAUTH_PROVIDER_NAMES: Record<string, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
};

export function EmailVerify() {
  const t = useTranslations("auth.code");
  const tSocial = useTranslations("auth.social");
  const params = useSearchParams();
  const { signIn, isLoaded: signInLoaded, setActive: setActiveFromSignIn } = useSignIn();
  const { signUp, isLoaded: signUpLoaded, setActive: setActiveFromSignUp } = useSignUp();
  // Screen D's verify-email leg (spec/06 "provider email unverified"): the
  // provider shared an address it has NOT verified, so the address resolves
  // NOTHING until this code proves it. Name the provider from the in-flight
  // session note; degrade to nothing rather than guessing.
  const fromOauth = params.get("from") === "oauth";
  const [oauthProvider, setOauthProvider] = React.useState<string>("");
  React.useEffect(() => {
    if (!fromOauth) return;
    try {
      const stored = sessionStorage.getItem("aivo_oauth_provider");
      if (stored && OAUTH_PROVIDER_NAMES[stored]) setOauthProvider(OAUTH_PROVIDER_NAMES[stored]);
    } catch {
      /* no note — banner stays generic-less (absent) */
    }
  }, [fromOauth]);

  if (!signInLoaded || !signUpLoaded) return null;

  const signInPending = signIn?.status === "needs_first_factor";
  const signUpPending = !signInPending && typeof signUp?.emailAddress === "string" && !!signUp.emailAddress;

  const email = signInPending ? signIn.identifier : signUpPending ? signUp.emailAddress : null;
  const masked = email ? maskEmail(email) : null;

  const onVerify = async (code: string): Promise<VerifyOutcome> => {
    try {
      if (signInPending && signIn) {
        const res = await signIn.attemptFirstFactor({ strategy: "email_code", code });
        if (res.status === "complete") {
          await setActiveFromSignIn({ session: res.createdSessionId });
          return { kind: "exchange" };
        }
        if (res.status === "needs_second_factor" || res.status === "needs_client_trust") return { kind: "mfa" };
        return { kind: "error", error: "service" };
      }
      if (signUpPending && signUp) {
        const res = await signUp.attemptEmailAddressVerification({ code });
        if (res.status === "complete") {
          await setActiveFromSignUp({ session: res.createdSessionId });
          return { kind: "exchange" };
        }
        // The code verified, but the instance still demands a field this flow
        // never collects (phone/username/password/legal). Say so honestly —
        // "trouble checking codes" would be a lie the person cannot act on.
        const blockedField = signUpBlockedField(res);
        if (blockedField) return { kind: "error", error: "incomplete", blockedField };
        return { kind: "error", error: "service" };
      }
      return { kind: "error", error: "service" };
    } catch (err) {
      return { kind: "error", error: mapOtpError(err) };
    }
  };

  const onResend = async () => {
    if (signInPending && signIn) {
      const factor = (signIn.supportedFirstFactors ?? []).find(
        (f): f is EmailCodeFactor => f.strategy === "email_code",
      );
      if (!factor) throw new Error("no email factor");
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      return;
    }
    if (signUpPending && signUp) {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      return;
    }
    throw new Error("no attempt in flight");
  };

  return (
    <CodeVerifyScreen
      channel="email"
      masked={masked}
      srIdentifier={email ? t("srEmail", { domain: emailDomainTail(email) }) : undefined}
      onVerify={onVerify}
      onResend={onResend}
      changeHref="/signin/email"
      notice={
        fromOauth && oauthProvider && masked
          ? tSocial("verify", { provider: oauthProvider, maskedEmail: masked })
          : null
      }
    />
  );
}
