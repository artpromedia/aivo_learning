"use client";

/**
 * Adult MFA second factor (design contract screen M): totp / sms / backup
 * per the factors the in-flight Clerk sign-in actually supports. Success
 * hands off to the context exchange; a sign-in without a pending second
 * factor restarts cleanly.
 */
import * as React from "react";
import { useSignIn } from "@clerk/nextjs/legacy";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { OtpInput } from "./OtpInput";
import { ExchangeRunner } from "./ExchangeRunner";
import { mapOtpError, type OtpErrorKind } from "./clerk-errors";
import { emailDomainTail, maskEmail, maskPhone, phoneTail } from "./mask";

type MfaMethod = "totp" | "phone_code" | "email_code" | "backup_code";
type SecondFactor = {
  strategy: string;
  phoneNumberId?: string;
  emailAddressId?: string;
  safeIdentifier?: string;
};

export function MfaScreen({ emailOnly = false, invitation = false }: { emailOnly?: boolean; invitation?: boolean } = {}) {
  const t = useTranslations("auth.mfa");
  const states = useTranslations("common.states");
  const tCode = useTranslations("auth.code");
  const { signIn, isLoaded, setActive } = useSignIn();
  const [method, setMethod] = React.useState<MfaMethod | null>(null);
  const [code, setCode] = React.useState("");
  const [backup, setBackup] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<OtpErrorKind | null>(null);
  const [phase, setPhase] = React.useState<"enter" | "exchange">("enter");
  const smsPreparedRef = React.useRef(false);
  const emailPreparedRef = React.useRef(false);

  // needs_client_trust = Device Trust new-device challenge; Clerk resolves it
  // through the same second-factor machinery (email code included).
  const needsSecond =
    isLoaded &&
    (signIn?.status === "needs_second_factor" || signIn?.status === "needs_client_trust");
  const factors: SecondFactor[] = React.useMemo(
    () => (needsSecond ? ((signIn?.supportedSecondFactors ?? []) as SecondFactor[]) : []),
    [needsSecond, signIn],
  );
  const access = useTranslations("auth.access");
  const has = React.useCallback(
    (strategy: string) => !(emailOnly && strategy === "phone_code") && factors.some((f) => f.strategy === strategy),
    [factors, emailOnly],
  );

  // Default to the strongest available factor.
  React.useEffect(() => {
    if (!needsSecond || method !== null) return;
    const initial: MfaMethod | null = has("totp")
      ? "totp"
      : has("phone_code")
        ? "phone_code"
        : has("email_code")
          ? "email_code"
          : has("backup_code")
            ? "backup_code"
            : null;
    if (initial) {
      setMethod(initial);
      trackAuthEvent("auth_mfa_challenged", { method: initial === "phone_code" ? "sms" : initial });
    }
  }, [needsSecond, method, has]);

  // SMS second factor needs an explicit prepare (sends the text) once.
  React.useEffect(() => {
    if (method !== "phone_code" || !signIn || smsPreparedRef.current) return;
    smsPreparedRef.current = true;
    const factor = factors.find(
      (f): f is SecondFactor & { phoneNumberId: string } =>
        f.strategy === "phone_code" && typeof f.phoneNumberId === "string",
    );
    signIn
      .prepareSecondFactor({ strategy: "phone_code", ...(factor ? { phoneNumberId: factor.phoneNumberId } : {}) })
      .catch(() => setError("service"));
  }, [method, signIn, factors]);

  // Email second factor (Device Trust's default challenge) — same one-shot
  // prepare pattern as SMS.
  React.useEffect(() => {
    if (method !== "email_code" || !signIn || emailPreparedRef.current) return;
    emailPreparedRef.current = true;
    const factor = factors.find(
      (f): f is SecondFactor & { emailAddressId: string } =>
        f.strategy === "email_code" && typeof f.emailAddressId === "string",
    );
    signIn
      .prepareSecondFactor({
        strategy: "email_code",
        ...(factor ? { emailAddressId: factor.emailAddressId } : {}),
      } as Parameters<typeof signIn.prepareSecondFactor>[0])
      .catch(() => setError("service"));
  }, [method, signIn, factors]);

  if (phase === "exchange" && invitation) {
    return (
      <Link href="/invite/access" className="aivo-access-back inline-flex min-h-[48px] items-center justify-center font-bold text-primary">
        {access("acceptInvite")}
      </Link>
    );
  }
  if (phase === "exchange") return <ExchangeRunner />;

  if (isLoaded && !needsSecond) {
    return (
      <div className="text-center">
        <FocusHeading className="aivo-access-heading font-heading text-2xl font-bold text-ink">{tCode("restartTitle")}</FocusHeading>
        <p className="mx-auto mt-3 max-w-sm text-base text-muted">{tCode("restartBody")}</p>
        <div className="mt-6">
          <Button href="/signin" size="lg" shape="rounded" fullWidth>
            {tCode("restartCta")}
          </Button>
        </div>
      </div>
    );
  }
  if (!isLoaded) return <p className="aivo-access-status" role="status">{states("loading")}</p>;

  const attempt = async (submitted: string) => {
    if (!signIn || !method || pending) return;
    setError(null);
    setPending(true);
    try {
      const res =
        method === "backup_code"
          ? await signIn.attemptSecondFactor({ strategy: "backup_code", code: submitted })
          : method === "totp"
            ? await signIn.attemptSecondFactor({ strategy: "totp", code: submitted })
            : method === "email_code"
              ? await signIn.attemptSecondFactor({ strategy: "email_code", code: submitted })
              : await signIn.attemptSecondFactor({ strategy: "phone_code", code: submitted });
      if (res.status === "complete") {
        trackAuthEvent("auth_mfa_verified", { method: method === "phone_code" ? "sms" : method });
        await setActive({ session: res.createdSessionId });
        setPhase("exchange");
        return;
      }
      setError("service");
    } catch (err) {
      setError(mapOtpError(err));
    } finally {
      setPending(false);
    }
  };

  const smsFactor = factors.find((f) => f.strategy === "phone_code");
  const smsMasked = smsFactor?.safeIdentifier ? maskPhone(smsFactor.safeIdentifier) : maskPhone(null);
  const emailFactor = factors.find((f) => f.strategy === "email_code");
  const emailMasked = maskEmail(emailFactor?.safeIdentifier ?? null);

  return (
    <>
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base text-muted">
        {method === "totp" ? (
          t("totp")
        ) : method === "phone_code" ? (
          <>
            <span aria-hidden>{t("sms", { maskedPhone: smsMasked })}</span>
            <span className="sr-only">
              {tCode("srPhone", { digits: phoneTail(smsFactor?.safeIdentifier) })}
            </span>
          </>
        ) : method === "email_code" ? (
          <>
            <span aria-hidden>{t("emailSent", { maskedEmail: emailMasked })}</span>
            <span className="sr-only">
              {tCode("srEmail", { domain: emailDomainTail(emailFactor?.safeIdentifier) })}
            </span>
          </>
        ) : (
          t("backup")
        )}
      </p>

      {error && (
        <Banner tone="error" className="mt-4">
          {error === "incorrect" ? t("incorrect") : error === "rate_limited" ? tCode("rate") : error === "offline" ? tCode("offline") : tCode("service")}
        </Banner>
      )}

      <div className="mt-6">
        {method === "backup_code" ? (
          <>
            <Label htmlFor="backup-code">{t("backupLabel")}</Label>
            <Input
              id="backup-code"
              autoCapitalize="none"
              dir="ltr"
              spellCheck={false}
              containerClassName="aivo-access-field"
              value={backup}
              onChange={(e) => setBackup(e.target.value)}
              autoComplete="off"
              autoFocus
              state={error === "incorrect" ? "error" : "default"}
            />
          </>
        ) : (
          <OtpInput
            value={code}
            onChange={(next) => {
              setCode(next);
              if (error === "incorrect") setError(null);
            }}
            onComplete={(full) => void attempt(full)}
            disabled={pending}
            error={error === "incorrect"}
            label={t("inputLabel")}
          />
        )}
      </div>

      <div className="mt-6">
        <Button
          type="button"
          size="lg"
          shape="rounded"
          fullWidth
          className="aivo-access-primary"
          loading={pending}
          disabled={method === "backup_code" ? backup.trim().length < 4 : code.length < 6}
          onClick={() => void attempt(method === "backup_code" ? backup.trim() : code)}
        >
          {t("cta")}
        </Button>
      </div>

      <div className="mt-4 flex flex-col items-stretch gap-2 text-center text-sm">
        {emailOnly && (
          <Link href="/signin/recovery" className="aivo-access-back inline-flex min-h-[48px] items-center justify-center font-bold text-primary">
            {access("lostDevice")}
          </Link>
        )}
        {method !== "totp" && has("totp") && (
          <button type="button" onClick={() => { setMethod("totp"); setCode(""); setError(null); }} className="aivo-access-secondary min-h-[44px] font-extrabold text-primary hover:underline">
            {t("useTotp")}
          </button>
        )}
        {method !== "phone_code" && has("phone_code") && (
          <button type="button" onClick={() => { setMethod("phone_code"); setCode(""); setError(null); }} className="aivo-access-secondary min-h-[44px] font-extrabold text-primary hover:underline">
            {t("useSms")}
          </button>
        )}
        {method !== "email_code" && has("email_code") && (
          <button type="button" onClick={() => { setMethod("email_code"); setCode(""); setError(null); }} className="aivo-access-secondary min-h-[44px] font-extrabold text-primary hover:underline">
            {t("useEmail")}
          </button>
        )}
        {method !== "backup_code" && has("backup_code") && (
          <button type="button" onClick={() => { setMethod("backup_code"); setError(null); }} className="aivo-access-secondary min-h-[44px] font-extrabold text-primary hover:underline">
            {t("useBackup")}
          </button>
        )}
      </div>
    </>
  );
}
