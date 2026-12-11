"use client";

import * as React from "react";
import { useSession, useUser, useReverification } from "@clerk/nextjs";
import { isClerkAPIResponseError, isReverificationCancelledError } from "@clerk/nextjs/errors";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { ShieldCheck } from "lucide-react";
import { OtpInput } from "./OtpInput";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";

/**
 * Per-call bound for Clerk step-up calls, matching CodeVerifyScreen's 10 s verify
 * timeout so sequential start + enroll calls stay well within J10's 30 s wait.
 */
export const STEP_UP_CALL_TIMEOUT_MS = 10_000;

type StepUpErrorKind = "service" | "unavailable" | "incorrect_code" | "reverification";

class StepUpTimeoutError extends Error {
  constructor() {
    super("step-up-timeout");
    this.name = "StepUpTimeoutError";
  }
}

class StepUpUnavailableError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "StepUpUnavailableError";
  }
}

class StepUpCodeRejectedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "StepUpCodeRejectedError";
  }
}

const UNAVAILABLE_ERROR_CODES = new Set([
  "feature_not_enabled",
  "totp_not_enabled",
  "second_factor_not_enabled",
  "mfa_not_enabled",
  "strategy_not_allowed",
  "strategy_for_user_invalid",
  "verification_strategy_invalid",
  "unsupported_strategy",
]);

const CODE_REJECTED_ERROR_CODES = new Set([
  "form_code_incorrect",
  "verification_failed",
  "verification_expired",
  "incorrect_code",
  "totp_code_invalid",
  "form_param_format_invalid",
  "form_param_invalid",
]);

function readClerkErrorCode(err: unknown): string {
  if (isClerkAPIResponseError(err)) return err.errors[0]?.code ?? "";
  if (typeof err === "object" && err !== null) {
    const errors = (err as { errors?: Array<{ code?: unknown }> }).errors;
    if (Array.isArray(errors) && typeof errors[0]?.code === "string") return errors[0].code;
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}

function isReverificationError(err: unknown): boolean {
  if (isReverificationCancelledError(err)) return true;
  const code = readClerkErrorCode(err);
  return code === "session_reverification_required" || code === "reverification_cancelled";
}

function classifyStepUpError(err: unknown): StepUpErrorKind {
  if (err instanceof StepUpUnavailableError) return "unavailable";
  if (err instanceof StepUpCodeRejectedError) return "incorrect_code";
  if (isReverificationError(err)) return "reverification";
  const code = readClerkErrorCode(err);
  if (UNAVAILABLE_ERROR_CODES.has(code)) return "unavailable";
  if (CODE_REJECTED_ERROR_CODES.has(code)) return "incorrect_code";
  return "service";
}

function hasVerifiedSecondFactor(
  session: { factorVerificationAge?: [number, number] | null },
  verification?: {
    session?: { factorVerificationAge?: [number, number] | null } | null;
    secondFactorVerification?: { status?: string | null } | null;
  } | null,
): boolean {
  if (verification?.secondFactorVerification?.status === "verified") return true;
  const secondFactorAge =
    verification?.session?.factorVerificationAge?.[1] ?? session.factorVerificationAge?.[1];
  return typeof secondFactorAge === "number" && secondFactorAge >= 0;
}

/** Only used after identity-svc refuses a verified Clerk session for insufficient MFA. */
export function PrivilegedVerification({
  onVerified,
  verificationRejected = false,
}: {
  onVerified: () => void;
  verificationRejected?: boolean;
}) {
  const t = useTranslations("auth");
  const { session } = useSession();
  const { user } = useUser();
  const [step, setStep] = React.useState<"start" | "enroll" | "verify">("start");
  const [secret, setSecret] = React.useState("");
  const [code, setCode] = React.useState("");
  const errorSeqRef = React.useRef(verificationRejected ? 1 : 0);
  const [errorState, setErrorState] = React.useState<{
    kind: StepUpErrorKind;
    seq: number;
  } | null>(() => (verificationRejected ? { kind: "service", seq: 1 } : null));
  const [busy, setBusy] = React.useState(false);
  const bannerRef = React.useRef<HTMLDivElement>(null);
  const showError = React.useCallback((kind: StepUpErrorKind) => {
    errorSeqRef.current += 1;
    setErrorState({ kind, seq: errorSeqRef.current });
  }, []);
  React.useEffect(() => {
    if (verificationRejected) showError("service");
  }, [verificationRejected, showError]);
  React.useEffect(() => {
    if (errorState) bannerRef.current?.focus({ preventScroll: false });
  }, [errorState]);
  const mountedRef = React.useRef(true);
  const pendingTimersRef = React.useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  React.useEffect(() => {
    mountedRef.current = true;
    const timers = pendingTimersRef.current;
    return () => {
      mountedRef.current = false;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);
  const boundCall = React.useCallback(
    <T,>(call: Promise<T> | T): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          pendingTimersRef.current.delete(timer);
          reject(new StepUpTimeoutError());
        }, STEP_UP_CALL_TIMEOUT_MS);
        pendingTimersRef.current.add(timer);
        Promise.resolve(call).then(
          (value) => {
            clearTimeout(timer);
            pendingTimersRef.current.delete(timer);
            resolve(value);
          },
          (err) => {
            clearTimeout(timer);
            pendingTimersRef.current.delete(timer);
            reject(err);
          },
        );
      }),
    [],
  );

  // Clerk may ask the adult to confirm their sign-in before it lets them add
  // an authenticator. Staging run 1282 (J10) shows it does: its own
  // "Verification required" dialog opened and asked for an email code.
  // useReverification owns that dialog and repeats the call once the adult
  // answers it. Each network attempt is bounded; the time the adult spends in
  // the dialog is not. A cancelled dialog lands on the in-form banner.
  const createTotp = useReverification(async () => (user ? boundCall(user.createTOTP()) : undefined));
  const verifyTotp = useReverification(async () =>
    user ? boundCall(user.verifyTOTP({ code })) : undefined,
  );

  const complete = async () => {
    if (!session) return;
    await boundCall(session.getToken({ skipCache: true }));
    if (mountedRef.current) onVerified();
  };
  const start = async () => {
    if (!user || !session) return;
    // Some Clerk instances reject startVerification when there is no enrolled
    // factor, while others return `complete` based on first-factor freshness.
    // Enrollment may continue, but only a verified second factor can release access.
    try {
      const verification = await boundCall(session.startVerification({ level: "second_factor" }));
      if (verification.status === "complete") {
        if (user.totpEnabled || hasVerifiedSecondFactor(session, verification)) {
          await complete();
          return;
        }
      }
      if (verification.supportedSecondFactors?.some((f) => f.strategy === "totp")) {
        if (mountedRef.current) {
          setStep("verify");
          setCode("");
        }
        return;
      }
    } catch (err) {
      if (user.totpEnabled || err instanceof StepUpTimeoutError || isReverificationError(err)) {
        throw err;
      }
    }
    if (user.totpEnabled) throw new StepUpUnavailableError("challenge-unavailable");
    const totp = await createTotp();
    if (!totp?.secret) throw new StepUpUnavailableError("enrollment-unavailable");
    if (mountedRef.current) {
      setSecret(totp.secret);
      setCode("");
      setStep("enroll");
    }
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !session || !user) return;
    setBusy(true);
    setErrorState(null);
    try {
      if (step === "start") await start();
      else if (step === "enroll") {
        const verified = await verifyTotp();
        if (!verified || verified.verified === false) {
          throw new StepUpCodeRejectedError("enrollment-incomplete");
        }
        if (mountedRef.current) {
          setSecret("");
          setCode("");
        }
        // Enrollment alone never upgrades the AIVO session. Ask Clerk for a fresh challenge.
        const verification = await boundCall(session.startVerification({ level: "second_factor" }));
        if (verification.status === "complete") await complete();
        else if (verification.supportedSecondFactors?.some((f) => f.strategy === "totp")) {
          if (mountedRef.current) setStep("verify");
        } else throw new StepUpUnavailableError("challenge-unavailable");
      } else {
        const verification = await boundCall(
          session.attemptSecondFactorVerification({ strategy: "totp", code }),
        );
        if (verification.status !== "complete") {
          throw new StepUpCodeRejectedError("challenge-incomplete");
        }
        await complete();
      }
    } catch (err) {
      if (mountedRef.current) showError(classifyStepUpError(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }
  const bannerMessage =
    errorState?.kind === "unavailable"
      ? t("mfa.enrollmentUnavailable")
      : errorState?.kind === "incorrect_code"
        ? t("mfa.incorrect")
        : errorState?.kind === "reverification"
          ? t("mfa.reverificationRequired")
          : t("access.service");
  return (
    <form onSubmit={submit} aria-busy={busy} data-testid="auth-step-up" data-step={step} className="space-y-4">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
        <ShieldCheck className="size-7" aria-hidden />
      </div>
      <FocusHeading key={step} focus={!verificationRejected} className="aivo-access-heading text-center font-heading text-2xl font-bold">
        {step === "enroll" ? t("access.setupAuthenticator") : t("mfa.title")}
      </FocusHeading>
      {step === "enroll" ? (
        <>
          <p className="aivo-access-lede">{t("security.totpSetup")}</p>
          <p dir="ltr" className="select-all break-all rounded-input bg-surface p-3 text-center font-mono">
            {secret}
          </p>
        </>
      ) : (
        <p className="aivo-access-lede text-center">{step === "start" ? t("access.stepUpIntro") : t("mfa.totp")}</p>
      )}
      {step !== "start" && (
        <OtpInput
          value={code}
          onChange={setCode}
          error={errorState?.kind === "incorrect_code"}
          label={t("mfa.inputLabel")}
        />
      )}
      {errorState && (
        <div ref={bannerRef} tabIndex={-1} className="outline-none">
          <Banner tone="error">{bannerMessage}</Banner>
        </div>
      )}
      <Button
        type="submit"
        fullWidth
        disabled={!session || !user || (step !== "start" && code.length !== 6)}
        className="aivo-access-primary"
        loading={busy}
      >
        {t("start.continueEmail")}
      </Button>
      <Button href="/contact?topic=account-access" className="aivo-access-back" variant="ghost" fullWidth>
        {t("access.lostDevice")}
      </Button>
    </form>
  );
}
