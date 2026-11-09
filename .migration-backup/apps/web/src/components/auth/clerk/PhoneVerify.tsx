"use client";

/**
 * SMS code verification (design contract screen C2) — sign-in or silently
 * pivoted sign-up, identical UI. Adds the delayed-help and abuse-paused
 * states via the shared screen.
 */
import * as React from "react";
import { useSignIn, useSignUp } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { CodeVerifyScreen, type VerifyOutcome } from "./CodeVerifyScreen";
import { mapOtpError, signUpBlockedField } from "./clerk-errors";
import { maskPhone, phoneTail } from "./mask";
import type { PhoneCodeFactor } from "@clerk/nextjs/types";

export function PhoneVerify() {
  const t = useTranslations("auth.code");
  const { signIn, isLoaded: signInLoaded, setActive: setActiveFromSignIn } = useSignIn();
  const { signUp, isLoaded: signUpLoaded, setActive: setActiveFromSignUp } = useSignUp();

  if (!signInLoaded || !signUpLoaded) return null;

  const signInPending = signIn?.status === "needs_first_factor";
  const signUpPending = !signInPending && typeof signUp?.phoneNumber === "string" && !!signUp.phoneNumber;

  const phone = signInPending ? signIn.identifier : signUpPending ? signUp.phoneNumber : null;
  const masked = phone ? maskPhone(phone) : null;

  const onVerify = async (code: string): Promise<VerifyOutcome> => {
    try {
      if (signInPending && signIn) {
        const res = await signIn.attemptFirstFactor({ strategy: "phone_code", code });
        if (res.status === "complete") {
          await setActiveFromSignIn({ session: res.createdSessionId });
          return { kind: "exchange" };
        }
        if (res.status === "needs_second_factor" || res.status === "needs_client_trust") return { kind: "mfa" };
        return { kind: "error", error: "service" };
      }
      if (signUpPending && signUp) {
        const res = await signUp.attemptPhoneNumberVerification({ code });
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
        (f): f is PhoneCodeFactor => f.strategy === "phone_code",
      );
      if (!factor) throw new Error("no phone factor");
      await signIn.prepareFirstFactor({ strategy: "phone_code", phoneNumberId: factor.phoneNumberId });
      return;
    }
    if (signUpPending && signUp) {
      await signUp.preparePhoneNumberVerification({ strategy: "phone_code" });
      return;
    }
    throw new Error("no attempt in flight");
  };

  return (
    <CodeVerifyScreen
      channel="sms"
      masked={masked}
      srIdentifier={phone ? t("srPhone", { digits: phoneTail(phone) }) : undefined}
      onVerify={onVerify}
      onResend={onResend}
      changeHref="/signin/phone"
    />
  );
}
