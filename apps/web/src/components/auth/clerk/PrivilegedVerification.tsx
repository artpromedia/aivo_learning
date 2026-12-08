"use client";

import * as React from "react";
import { useSession, useUser, useReverification } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { OtpInput } from "./OtpInput";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";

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
  const createTotp = useReverification(async () => user?.createTOTP());
  const verifyTotp = useReverification(async () => user?.verifyTOTP({ code }));

  const complete = async () => {
    if (!session) return;
    await session.getToken({ skipCache: true });
    onVerified();
  };
  const start = async () => {
    if (!user || !session) return;
    // Some Clerk instances reject startVerification when there is no enrolled
    // factor, while others return `complete` based on first-factor freshness.
    // Enrollment may continue, but only a verified second factor can release access.
    try {
      const verification = await session.startVerification({ level: "second_factor" });
      if (verification.status === "complete") {
        if (user.totpEnabled || hasVerifiedSecondFactor(session, verification)) {
          await complete();
          return;
        }
      }
      if (verification.supportedSecondFactors?.some((f) => f.strategy === "totp")) {
        setStep("verify");
        setCode("");
        return;
      }
    } catch (error) {
      if (user.totpEnabled) throw error;
    }
    if (user.totpEnabled) throw Error("challenge-unavailable");
    const totp = await createTotp();
    if (!totp?.secret) throw Error("enrollment-unavailable");
    setSecret(totp.secret);
    setCode("");
    setStep("enroll");
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !session || !user) return;
    setBusy(true);
    setError(false);
    try {
      if (step === "start") await start();
      else if (step === "enroll") {
        if (!(await verifyTotp())) throw Error("enrollment-incomplete");
        setSecret("");
        setCode("");
        // Enrollment alone never upgrades the AIVO session. Ask Clerk for a fresh challenge.
        const verification = await session.startVerification({ level: "second_factor" });
        if (verification.status === "complete") await complete();
        else if (verification.supportedSecondFactors?.some((f) => f.strategy === "totp"))
          setStep("verify");
        else throw Error("challenge-unavailable");
      } else {
        const verification = await session.attemptSecondFactorVerification({ strategy: "totp", code });
        if (verification.status !== "complete") throw Error("challenge-incomplete");
        await complete();
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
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
