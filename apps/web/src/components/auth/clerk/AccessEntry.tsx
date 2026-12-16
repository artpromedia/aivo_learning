"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useSignIn, useSignUp } from "@clerk/nextjs/legacy";
import { accessFrameLabels } from "@/components/auth/access-frame";
import { useLocale, useTranslations } from "next-intl";
import { GraduationCap, LockKeyhole, Mail, MailOpen, UserRoundPlus, UsersRound } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { methodAvailable, type AuthCapabilities } from "@/lib/auth/capabilities";
import { organizationLoginPath } from "@/lib/auth/organization-login-path";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { ProviderButton, type SocialProvider } from "./ProviderButton";
import { OtpInput } from "./OtpInput";
import { ResendButton } from "./ResendButton";
import { ExchangeRunner } from "./ExchangeRunner";
import {
  isCredentialMismatch,
  isIdentifierNotFound,
  isOtpStrategyRefused,
  mapIdentifierError,
} from "./clerk-errors";

const providers = ["google", "apple", "microsoft"] as const;
const actionClass =
  "inline-flex min-h-[48px] items-center justify-center px-2 font-bold text-primary focus-visible:outline-offset-2";
type Step = "identifier" | "password" | "code" | "reset";
type Purpose = "signin" | "signup" | "reset";
type Verification = { status: string | null; createdSessionId: string | null };

/** Keep the original and invited flows independent of the switched labels. */
function EntryLabel({ name }: { name: "welcome" | "hint" | "privacy" }) {
  return accessFrameLabels(useLocale())[name];
}

export function AccessEntry({
  capabilities,
  family = false,
  oneProduct = false,
  invitedEmail,
  inviteSetup = false,
  plan,
  initialRecovery = false,
  sessionExpired = false,
}: {
  capabilities: AuthCapabilities;
  family?: boolean;
  oneProduct?: boolean;
  invitedEmail?: string;
  inviteSetup?: boolean;
  plan?: string | null;
  initialRecovery?: boolean;
  sessionExpired?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("auth");
  const tStates = useTranslations("common.states");
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { signIn, isLoaded: inLoaded, setActive } = useSignIn();
  const { signUp, isLoaded: upLoaded } = useSignUp();
  const [step, setStep] = React.useState<Step>("identifier");
  const [email, setEmail] = React.useState(invitedEmail ?? "");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [purpose, setPurpose] = React.useState<Purpose>("signin");
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState(sessionExpired ? tStates("sessionTimeoutBody") : "");
  const [busy, setBusy] = React.useState(false);
  const [exchange, setExchange] = React.useState(false);
  const busyRef = React.useRef(false);
  const attempt = React.useRef<string | null>(null);
  const ready = inLoaded && upLoaded && authLoaded;
  const registering = family || inviteSetup;

  async function finish(result: Verification) {
    if (result.status === "complete" && result.createdSessionId && setActive) {
      await setActive({ session: result.createdSessionId });
      if (invitedEmail) router.refresh();
      else setExchange(true);
      return true;
    }
    if (result.status === "needs_second_factor" || result.status === "needs_client_trust") {
      router.push(invitedEmail ? "/signin/verify?flow=invitation" : "/signin/verify");
      return true;
    }
    return false;
  }

  // Conditional mediation on the first field. Unmounting or changing methods
  // must never activate a credential from an abandoned attempt.
  React.useEffect(() => {
    if (
      !ready ||
      !signIn ||
      !setActive ||
      isSignedIn ||
      registering ||
      invitedEmail ||
      step !== "identifier" ||
      !methodAvailable(capabilities, "passkey")
    )
      return;
    let current = true;
    async function autofill() {
      try {
        if (!(await window.PublicKeyCredential?.isConditionalMediationAvailable?.())) return;
        if (!current) return;
        const result = await signIn!.authenticateWithPasskey({ flow: "autofill" });
        if (!current || busyRef.current) return;
        if (result.status === "complete" && result.createdSessionId) {
          await setActive!({ session: result.createdSessionId });
          setExchange(true);
        } else if (result.status === "needs_second_factor" || result.status === "needs_client_trust")
          router.push("/signin/verify");
      } catch {
        /* Cancellation and unavailable conditional UI leave email entry usable. */
      }
    }
    void autofill();
    return () => {
      current = false;
    };
  }, [ready, signIn, setActive, isSignedIn, registering, invitedEmail, step, router, capabilities]);

  async function run(fn: () => Promise<void>, fallback: string) {
    if (!ready || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      const kind = mapIdentifierError(e);
      setError(
        kind === "offline" ? t("code.offline") : kind === "rate_limited" ? t("code.rate") : fallback,
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function requestCode(next: Purpose, resend = false) {
    if (!signIn || !signUp) return;
    const identifier = email.trim();
    attempt.current = null;
    setPassword("");
    setCode("");
    try {
      if (next === "signup") {
        const result = resend && signUp.id ? signUp : await signUp.create({ emailAddress: identifier });
        await result.prepareEmailAddressVerification({ strategy: "email_code" });
        attempt.current = result.id ?? null;
      } else if (next === "reset") {
        const result = await signIn.create({ strategy: "reset_password_email_code", identifier });
        attempt.current = result.id ?? null;
      } else {
        const result = await signIn.create({ identifier });
        const factor = result.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        if (factor?.strategy === "email_code") {
          await result.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor.emailAddressId,
          });
          attempt.current = result.id ?? null;
        }
      }
    } catch (e) {
      // Only operational failures interrupt this screen. A suppressed send,
      // unknown address or unavailable factor all advance to the same form.
      const kind = mapIdentifierError(e);
      if (kind === "offline" || kind === "rate_limited") throw e;
      if (
        !(
          isIdentifierNotFound(e) ||
          isOtpStrategyRefused(e) ||
          isCredentialMismatch(e) ||
          (e as { errors?: { code?: string }[] } | null)?.errors?.[0]?.code === "form_identifier_exists"
        )
      )
        throw e;
    }
    setPurpose(next);
    setStep("code");
    if (resend) setNotice(t("access.resent"));
    trackAuthEvent("auth_otp_requested", { channel: "email", resend });
  }

  async function discover() {
    if (invitedEmail) {
      await requestCode(registering ? "signup" : "signin");
      return;
    }
    const response = await fetch("/api/bff/identity/api/auth/discover", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
      cache: "no-store",
    });
    if (!response.ok) {
      setError(response.status === 429 ? t("code.rate") : t("access.service"));
      return;
    }
    const result = await response.json();
    if (result.mode === "sso") {
      const target = organizationLoginPath(result.ssoLoginUrl);
      if (!target) {
        setError(t("access.service"));
        return;
      }
      trackAuthEvent("auth_sso_started");
      // Discovery proves the domain belongs to an organization. Clerk starts
      // its configured enterprise connection and returns to the same exchange
      // as other adult providers; never redirect to a client-supplied host.
      if (!signIn) {
        setError(t("access.service"));
        return;
      }
      await signIn.authenticateWithRedirect({
        strategy: "enterprise_sso",
        identifier: email.trim(),
        redirectUrl: "/signin/callback/oauth",
        redirectUrlComplete: "/signin/callback/complete",
      });
    } else if (result.mode !== "password") setError(t("access.service"));
    else if (family) await requestCode("signup");
    else if (initialRecovery) await requestCode("reset");
    else setStep("password");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!signIn || !signUp) return;
    if (step === "identifier") return run(discover, t("access.service"));
    if (step === "password")
      return run(async () => {
        try {
          const result = await signIn.create({ identifier: email.trim(), password });
          if (!(await finish(result))) setError(t("access.noMatch"));
        } catch (e) {
          const kind = mapIdentifierError(e);
          if (kind === "offline" || kind === "rate_limited") throw e;
          setError(t("access.noMatch"));
        }
      }, t("access.service"));
    if (step === "reset")
      return run(async () => {
        if (!(await finish(await signIn.resetPassword({ password, signOutOfOtherSessions: true }))))
          setError(t("access.service"));
      }, t("access.passwordError"));
    return run(async () => {
      if (!attempt.current || attempt.current !== (purpose === "signup" ? signUp.id : signIn.id)) {
        setError(t("access.badCode"));
        return;
      }
      const result =
        purpose === "signup"
          ? await signUp.attemptEmailAddressVerification({ code })
          : await signIn.attemptFirstFactor({
              strategy: purpose === "reset" ? "reset_password_email_code" : "email_code",
              code,
            });
      if (purpose === "reset" && result.status === "needs_new_password") {
        setPassword("");
        setCode("");
        setStep("reset");
        return;
      }
      if (await finish(result)) trackAuthEvent("auth_otp_verified", { channel: "email" });
      else setError(t("access.service"));
    }, t("access.badCode"));
  }

  async function social(provider: SocialProvider) {
    if (!signUp || !signIn) return;
    trackAuthEvent("auth_social_started", { provider });
    try {
      sessionStorage.setItem("aivo_oauth_provider", provider);
    } catch {
      /* diagnostic hint */
    }
    const resource = family ? signUp : signIn;
    await resource.authenticateWithRedirect({
      strategy: `oauth_${provider}`,
      redirectUrl: "/signin/callback/oauth",
      redirectUrlComplete: "/signin/callback/complete",
    });
  }

  function changeEmail() {
    setStep("identifier");
    setError("");
    setNotice("");
    setPassword("");
    setCode("");
    attempt.current = null;
  }

  if (exchange || (isSignedIn && !invitedEmail))
    return <ExchangeRunner plan={plan} familySignup={family} />;
  const title =
    step === "identifier"
      ? inviteSetup
        ? t("access.inviteSetup")
        : family
          ? t("access.family")
          : oneProduct
            ? <EntryLabel name="welcome" />
            : t("access.signIn")
      : step === "password"
        ? t("access.password")
        : step === "reset"
          ? t("access.reset")
          : t("access.codeTitle");
  const StepIcon =
    step === "identifier"
      ? registering ? UsersRound : Mail
      : step === "code" ? MailOpen : LockKeyhole;
  const passwordInvalid =
    Boolean(error) && (error === t("access.noMatch") || error === t("access.passwordError"));
  const errorDescription = error ? "aivo-entry-error" : undefined;
  return (
    <section data-testid="auth-entry-v2" aria-busy={busy} className="space-y-5">
      <div className={oneProduct ? "space-y-2 text-start" : "space-y-3 text-center"}>
        {!oneProduct && (
          <span aria-hidden className="mx-auto grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
            <StepIcon className="size-8" />
          </span>
        )}
        <FocusHeading key={step} className="aivo-access-heading font-heading text-3xl font-bold text-ink">
          {invitedEmail && registering && step === "identifier" ? t("invite.title") : title}
        </FocusHeading>
        {oneProduct && !registering && !invitedEmail && step === "identifier" && (
          <p className="aivo-access-lede"><EntryLabel name="hint" /></p>
        )}
        {family && step === "identifier" && (
          <p className="aivo-access-lede text-muted">{t("access.familyHint")}</p>
        )}
      </div>
      {step !== "identifier" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-input bg-surface px-3 py-1">
          <bdi className="min-w-0 break-all text-ink" dir="ltr">
            {email.trim()}
          </bdi>
          {!invitedEmail && (
            <button type="button" disabled={busy} className={actionClass} onClick={changeEmail}>
              {t("access.changeEmail")}
            </button>
          )}
        </div>
      )}
      {error && (
        <div id="aivo-entry-error">
          <Banner tone="error">{error}</Banner>
        </div>
      )}
      {notice && <Banner tone="info">{notice}</Banner>}
      <form onSubmit={submit} className="space-y-4">
        {step === "identifier" && (
          <div>
            <Label htmlFor="aivo-entry-email">{t("start.emailLabel")}</Label>
            <Input
              className="min-h-[48px] min-w-0"
              containerClassName="aivo-access-field border-muted/75"
              leftIcon={<Mail className="size-5" aria-hidden />}
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={errorDescription}
              id="aivo-entry-email"
              name="username"
              autoComplete="username webauthn"
              type="email"
              dir="ltr"
              required
              readOnly={!!invitedEmail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        )}
        {(step === "password" || step === "reset") && (
          <div>
            <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
            <Label htmlFor="aivo-entry-password">
              {step === "reset" ? t("access.newPassword") : t("password.passwordLabel")}
            </Label>
            <PasswordInput
              className="min-h-[48px] min-w-0"
              containerClassName={passwordInvalid ? "aivo-access-field" : "aivo-access-field border-muted/75"}
              state={passwordInvalid ? "error" : "default"}
              aria-describedby={errorDescription}
              showLabel={t("access.showPassword")}
              hideLabel={t("access.hidePassword")}
              id="aivo-entry-password"
              name="password"
              required
              autoComplete={step === "reset" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        {step === "code" && (
          <>
            <p className="aivo-access-lede text-center text-muted">
              {t(
                purpose === "signup"
                  ? "access.familyInbox"
                  : purpose === "reset"
                    ? "access.resetInbox"
                    : "access.inbox",
              )}
            </p>
            <OtpInput
              value={code}
              onChange={setCode}
              error={Boolean(error) && error === t("access.badCode")}
              disabled={busy}
              label={t("code.inputLabel")}
            />
          </>
        )}
        {registering && <div id="clerk-captcha" />}
        <Button
          type="submit"
          size="lg"
          shape="rounded"
          className="aivo-access-primary !min-h-12"
          fullWidth
          loading={busy}
          disabled={!ready || (step === "code" && code.length !== 6)}
        >
          {step === "password"
            ? t("password.cta")
            : step === "reset"
              ? t("access.savePassword")
              : t("start.continueEmail")}
        </Button>
      </form>
      {step === "password" && (
        <div className="grid">
          <button
            className={actionClass}
            disabled={busy}
            onClick={() => void run(() => requestCode("reset"), t("access.service"))}
          >
            {t("signin.forgot")}
          </button>
          <button
            className={`aivo-access-secondary gap-2 ${actionClass}`}
            disabled={busy}
            onClick={() => void run(() => requestCode("signin"), t("access.service"))}
          >
            <Mail className="size-5 shrink-0" aria-hidden />
            {t("password.emailCodeInstead")}
          </button>
        </div>
      )}
      {step === "code" && (
        <ResendButton
          className="w-full"
          seconds={30}
          disabled={busy}
          onResend={() => run(() => requestCode(purpose, true), t("access.service"))}
          renderCountdown={(seconds) => t("access.resendWait", { seconds })}
          readyLabel={t("access.resend")}
          readyAnnouncement={t("code.resendReady")}
        />
      )}
      {step === "identifier" && !invitedEmail && (
        <>
          {providers.some((p) => methodAvailable(capabilities, p)) && (
            <div className="space-y-3">
              <p className="text-center text-muted">{t("start.or")}</p>
              {providers
                .filter((p) => methodAvailable(capabilities, p))
                .map((p) => (
                  <ProviderButton
                    key={p}
                    provider={p}
                    disabled={busy || !ready}
                    className="w-full"
                    onPress={() => void run(() => social(p), t("access.service"))}
                  >
                    {t(`start.${p}`)}
                  </ProviderButton>
                ))}
            </div>
          )}
          <div className="grid gap-1 border-t border-default pt-4 text-center">
            <Link
              className={family ? actionClass : `aivo-access-secondary gap-2 ${actionClass}`}
              href={family ? "/signin?adult=1&intent=signin" : "/signup"}
            >
              {!family && <UserRoundPlus className="size-5 shrink-0" aria-hidden />}
              {family ? t("start.haveAccount") : t("access.family")}
            </Link>
            <Link className={`gap-2 ${actionClass}`} href="/signin/learner">
              <GraduationCap className="size-5 shrink-0" aria-hidden />
              {t("access.learner")}
            </Link>
            <Link className={actionClass} href="/signin/recovery">
              {t("access.help")}
            </Link>
            <Link className={actionClass} href="/legal/privacy">
              {oneProduct ? <EntryLabel name="privacy" /> : t("access.privacy")}
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
