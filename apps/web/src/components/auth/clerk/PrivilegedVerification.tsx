"use client";

import * as React from "react";
import { useSession, useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError, isReverificationCancelledError } from "@clerk/nextjs/errors";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { OtpInput } from "./OtpInput";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";

/**
 * Per-call bound for Clerk step-up calls, matching CodeVerifyScreen's 10 s verify
 * timeout so sequential start + enroll calls stay well within J10's 30 s wait.
 */
export const STEP_UP_CALL_TIMEOUT_MS = 10_000;

class StepUpTimeoutError extends Error {
  constructor() {
    super("step-up-timeout");
    this.name = "StepUpTimeoutError";
  }
}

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
  const [error, setError] = React.useState(verificationRejected);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (verificationRejected) setError(true);
  }, [verificationRejected]);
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
    if (user.totpEnabled) throw Error("challenge-unavailable");
    // Call createTOTP directly instead of wrapping with useReverification: when Clerk
    // answers session_reverification_required, useReverification opens an external modal
    // outside this form (or hangs if none is mounted). Catch and show an in-form banner.
    const totp = await boundCall(user.createTOTP());
    if (!totp?.secret) throw Error("enrollment-unavailable");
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
    setError(false);
    try {
      if (step === "start") await start();
      else if (step === "enroll") {
        if (!(await boundCall(user.verifyTOTP({ code })))) throw Error("enrollment-incomplete");
        if (mountedRef.current) {
          setSecret("");
          setCode("");
        }
        // Enrollment alone never upgrades the AIVO session. Ask Clerk for a fresh challenge.
        const verification = await boundCall(session.startVerification({ level: "second_factor" }));
        if (verification.status === "complete") await complete();
        else if (verification.supportedSecondFactors?.some((f) => f.strategy === "totp")) {
          if (mountedRef.current) setStep("verify");
        } else throw Error("challenge-unavailable");
      } else {
        const verification = await boundCall(
          session.attemptSecondFactorVerification({ strategy: "totp", code }),
        );
        if (verification.status !== "complete") throw Error("challenge-incomplete");
        await complete();
      }
    } catch {
      if (mountedRef.current) setError(true);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <FocusHeading className="font-heading text-2xl font-bold">{t("mfa.title")}</FocusHeading>
      {step === "enroll" ? (
        <>
          <p>{t("security.totpSetup")}</p>
          <p dir="ltr" className="break-all rounded-input bg-surface p-2 font-mono">
            {secret}
          </p>
        </>
      ) : (
        <p>{t("mfa.totp")}</p>
      )}
      {step !== "start" && <OtpInput value={code} onChange={setCode} label={t("mfa.inputLabel")} />}
      {error && <Banner tone="error">{t("access.service")}</Banner>}
      <Button
        type="submit"
        fullWidth
        disabled={!session || !user || (step !== "start" && code.length !== 6)}
        loading={busy}
      >
        {t("start.continueEmail")}
      </Button>
      <Button href="/contact?topic=account-access" variant="ghost" fullWidth>
        {t("access.lostDevice")}
      </Button>
    </form>
  );
}
