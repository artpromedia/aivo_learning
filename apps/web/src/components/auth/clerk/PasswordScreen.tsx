"use client";

/**
 * Migrated-password sign-in (design contract screen P). Enumeration-safe: a
 * wrong password and an unknown email surface the SAME no-match copy, and the
 * recovery path is "email yourself a code instead" (→ /signin/email).
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import { useTranslations } from "next-intl";
import { Mail } from "lucide-react";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { ExchangeRunner } from "./ExchangeRunner";
import { clerkErrorCode, isCredentialMismatch, isSessionAlreadyActive, mapIdentifierError } from "./clerk-errors";

type PasswordError = "no_match" | "no_password" | "rate_limited" | "offline" | "service";

export function PasswordScreen() {
  const t = useTranslations("auth.password");
  const tCode = useTranslations("auth.code");
  const router = useRouter();
  const { signIn, isLoaded, setActive } = useSignIn();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<PasswordError | null>(null);
  const [phase, setPhase] = React.useState<"enter" | "exchange">("enter");

  // A LIVE Clerk session cannot start a new sign-in (400 session_exists) —
  // hand straight to the exchange, same contract as the unified start screen.
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  React.useEffect(() => {
    if (authLoaded && isSignedIn) setPhase("exchange");
  }, [authLoaded, isSignedIn]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoaded || !signIn || pending) return;
    const identifier = email.trim();
    if (!identifier || !password) {
      setError("no_match");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const res = await signIn.create({ identifier, password });
      if (res.status === "complete") {
        await setActive({ session: res.createdSessionId });
        setPhase("exchange");
        return;
      }
      if (res.status === "needs_second_factor" || res.status === "needs_client_trust") {
        // needs_client_trust = Device Trust new-device challenge — resolved
        // by the same second-factor verify screen (email code included).
        router.replace("/signin/verify");
        return;
      }
      setError("service");
    } catch (err) {
      const code = clerkErrorCode(err);
      if (code === "strategy_for_user_invalid" || code === "form_strategy_invalid") {
        // The account exists but has no password credential (signed up via
        // code/social; migration hasn't set one). Guide to the code flow
        // instead of surfacing a generic service error.
        setError("no_password");
      } else if (isCredentialMismatch(err)) {
        setError("no_match");
      } else if (isSessionAlreadyActive(err)) {
        setPhase("exchange");
      } else {
        const mapped = mapIdentifierError(err);
        setError(
          mapped === "rate_limited" ? "rate_limited" : mapped === "offline" ? "offline" : "service",
        );
      }
    } finally {
      setPending(false);
    }
  };

  if (phase === "exchange") return <ExchangeRunner />;

  return (
    <>
      <FocusHeading className="text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="mt-2 text-center text-[15px] text-muted">{t("subtitle")}</p>

      {error && (
        <Banner
          tone={error === "no_password" ? "info" : error === "rate_limited" ? "warn" : "error"}
          className="mt-4"
        >
          {error === "no_match"
            ? t("noMatch")
            : error === "no_password"
              ? t("noPassword")
              : error === "rate_limited"
                ? tCode("rate")
                : error === "offline"
                  ? tCode("offline")
                  : t("serviceError")}
        </Banner>
      )}

      <form onSubmit={submit} className="mt-5">
        <Label htmlFor="password-email">{t("emailLabel")}</Label>
        <Input
          id="password-email"
          type="email"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="size-[18px]" aria-hidden />}
          containerClassName="mb-4"
        />
        <Label htmlFor="password-password">{t("passwordLabel")}</Label>
        <PasswordInput id="password-password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="mt-5">
          <Button type="submit" size="lg" shape="rounded" fullWidth loading={pending} disabled={!isLoaded}>
            {t("cta")}
          </Button>
        </div>
      </form>

      <div className="mt-5 flex flex-col items-center gap-2 text-sm">
        <Link
          href="/signin/email"
          onClick={() => trackAuthEvent("auth_recovery_method_selected", { method: "email_code" })}
          className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline"
        >
          {t("emailCodeInstead")}
        </Link>
        <Link href="/signin" className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline">
          {t("allOptions")}
        </Link>
      </div>
    </>
  );
}
