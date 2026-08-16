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
import { useRouter } from "next/navigation";
import { useSignIn, useSignUp } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { Mail } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { mapIdentifierError, isIdentifierNotFound, type IdentifierErrorKind } from "./clerk-errors";
import type { EmailCodeFactor } from "@clerk/nextjs/types";

export function EmailEntry() {
  const t = useTranslations("auth.email");
  const tCode = useTranslations("auth.code");
  const router = useRouter();
  const { signIn, isLoaded: signInLoaded } = useSignIn();
  const { signUp, isLoaded: signUpLoaded } = useSignUp();
  const [email, setEmail] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<IdentifierErrorKind | null>(null);

  const ready = signInLoaded && signUpLoaded;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (!address || !ready || !signIn || !signUp || pending) return;
    setError(null);
    setPending(true);
    try {
      const attempt = await signIn.create({ identifier: address });
      const factor = (attempt.supportedFirstFactors ?? []).find(
        (f): f is EmailCodeFactor => f.strategy === "email_code",
      );
      if (!factor) {
        setError("service");
        return;
      }
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      trackAuthEvent("auth_otp_requested", { channel: "email", resend: false });
      router.push("/signin/email/verify");
    } catch (err) {
      if (isIdentifierNotFound(err)) {
        // Unknown address → the SAME next screen via sign-up (no account
        // existence signal leaves this device).
        try {
          await signUp.create({ emailAddress: address });
          await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
          trackAuthEvent("auth_otp_requested", { channel: "email", resend: false });
          router.push("/signin/email/verify");
          return;
        } catch (signUpErr) {
          setError(mapIdentifierError(signUpErr));
          return;
        }
      }
      setError(mapIdentifierError(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <FocusHeading className="text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="mt-2 text-center text-[15px] text-muted">{t("subtitle")}</p>

      {error && (
        <Banner tone={error === "rate_limited" ? "warn" : "error"} className="mt-4">
          {error === "invalid"
            ? t("invalid")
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
          autoComplete="email"
          autoFocus
          required
          placeholder={t("placeholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          state={error === "invalid" ? "error" : "default"}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
        />
        <p className="mb-5 mt-1.5 text-[13px] leading-snug text-muted-faint">{t("help")}</p>
        <Button type="submit" size="lg" shape="rounded" fullWidth loading={pending} disabled={!ready}>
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
