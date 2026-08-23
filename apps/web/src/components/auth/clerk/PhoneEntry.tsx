"use client";

/**
 * Phone entry (design contract screen C1): PhoneField with E.164 canonical
 * value; states default / invalid / unsupported-region / abuse-paused /
 * rate-limited / offline / sms-unavailable / send-failed. The unknown-number
 * path silently pivots to sign-up — same enumeration-safe contract as email.
 *
 * Pre-code copy discipline (spec/07): NOTHING on this screen may claim a code
 * exists or that we "couldn't check" one — no code has been sent yet. Every
 * failure here speaks about the CHANNEL (sending, the number, connectivity),
 * and the typed value survives every recoverable error.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn, useSignUp } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { PhoneField } from "./PhoneField";
import {
  clerkErrorCode,
  mapIdentifierError,
  isIdentifierNotFound,
  type IdentifierErrorKind,
} from "./clerk-errors";
import type { PhoneCodeFactor } from "@clerk/nextjs/types";

type PhoneEntryError =
  | IdentifierErrorKind
  | "unavailable"
  /**
   * signIn.create SUCCEEDED but the instance offers no phone_code factor for
   * this identifier — phone identification is off or SMS is unconfigured
   * (spec/07 "No phone_code factor"). Distinct from every error path: the
   * request worked, the CHANNEL does not exist. Renders channel copy, never
   * the code-checking error.
   */
  | "sms_unavailable";

/**
 * Server-side rejections of a number OUR OWN plausibility check accepted mean
 * the instance can't take it (phone identification off, SMS not configured) —
 * not that the user typed it wrong. "That number doesn't look complete" would
 * gaslight them, so surface the SMS-unavailable guidance instead.
 */
function mapPhoneEntryError(err: unknown, locallyPlausible: boolean): PhoneEntryError {
  if (clerkErrorCode(err) === "form_param_unknown") return "unavailable";
  const mapped = mapIdentifierError(err);
  if (mapped === "invalid" && locallyPlausible) return "unavailable";
  return mapped;
}

export function PhoneEntry() {
  const t = useTranslations("auth.phone");
  const tCode = useTranslations("auth.code");
  const tSms = useTranslations("auth.sms");
  const router = useRouter();
  const { signIn, isLoaded: signInLoaded } = useSignIn();
  const { signUp, isLoaded: signUpLoaded } = useSignUp();
  const [country, setCountry] = React.useState("US");
  const [phone, setPhone] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<PhoneEntryError | null>(null);

  const ready = signInLoaded && signUpLoaded;
  // E.164 minimum plausibility: + then 8–15 digits.
  const plausible = /^\+\d{8,15}$/.test(phone);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plausible) {
      setError("invalid");
      return;
    }
    if (!ready || !signIn || !signUp || pending) return;
    setError(null);
    setPending(true);
    try {
      const attempt = await signIn.create({ identifier: phone });
      const factor = (attempt.supportedFirstFactors ?? []).find(
        (f): f is PhoneCodeFactor => f.strategy === "phone_code",
      );
      if (!factor) {
        // A successful create with no phone_code factor is the instance
        // telling us SMS does not exist here. Never the code-checking error —
        // no code was ever sent (spec/07 regression case).
        setError("sms_unavailable");
        return;
      }
      await signIn.prepareFirstFactor({ strategy: "phone_code", phoneNumberId: factor.phoneNumberId });
      trackAuthEvent("auth_otp_requested", { channel: "sms", resend: false });
      router.replace("/signin/phone/verify");
    } catch (err) {
      if (isIdentifierNotFound(err)) {
        try {
          await signUp.create({ phoneNumber: phone });
          await signUp.preparePhoneNumberVerification({ strategy: "phone_code" });
          trackAuthEvent("auth_otp_requested", { channel: "sms", resend: false });
          router.replace("/signin/phone/verify");
          return;
        } catch (signUpErr) {
          setError(mapPhoneEntryError(signUpErr, plausible));
          return;
        }
      }
      setError(mapPhoneEntryError(err, plausible));
    } finally {
      setPending(false);
    }
  };

  const bannerCopy: Record<Exclude<PhoneEntryError, "not_found">, string> = {
    invalid: t("invalid"),
    unsupported_region: t("unsupported"),
    unavailable: t("unavailable"),
    sms_unavailable: t("channelUnavailable"),
    abuse_paused: tSms("abuse"),
    rate_limited: tCode("rate"),
    offline: t("offline"),
    service: t("sendFailed"),
  };
  const bannerTone = (kind: PhoneEntryError): "info" | "warn" | "error" =>
    kind === "unavailable" || kind === "sms_unavailable"
      ? "info"
      : kind === "rate_limited" || kind === "abuse_paused" || kind === "offline"
        ? "warn"
        : "error";

  return (
    <>
      <FocusHeading className="text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="mt-2 text-center text-[15px] text-muted">{t("rates")}</p>

      {error && error !== "not_found" && (
        <Banner tone={bannerTone(error)} className="mt-4">
          {bannerCopy[error]}
        </Banner>
      )}

      <form onSubmit={submit} className="mt-5">
        <Label htmlFor="phone-input">{t("label")}</Label>
        <PhoneField
          country={country}
          onCountryChange={setCountry}
          value={phone}
          onChange={(next) => {
            setPhone(next);
            if (error === "invalid") setError(null);
          }}
          label={t("label")}
          searchLabel={t("searchCountries")}
          listLabel={t("countryList")}
          error={error === "invalid"}
        />
        {/* Clerk mounts its smart CAPTCHA here during signUp.create when the
            instance has bot protection on; stays empty unless challenged. */}
        <div id="clerk-captcha" data-testid="clerk-captcha" className="empty:hidden mt-3" />
        <div className="mt-5">
          <Button
            type="submit"
            size="lg"
            shape="rounded"
            fullWidth
            loading={pending}
            disabled={!ready}
            data-testid="auth-clerk-phone-submit"
          >
            {t("cta")}
          </Button>
        </div>
      </form>

      <p className="mt-5 text-center">
        <Link href="/signin" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary hover:underline">
          {t("allOptions")}
        </Link>
      </p>
    </>
  );
}
