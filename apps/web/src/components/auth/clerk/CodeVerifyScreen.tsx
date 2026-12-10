"use client";

/**
 * Shared OTP verification screen (design contract screens B2 + C2).
 *
 * The wrappers (EmailVerify / PhoneVerify) own the Clerk resource calls and
 * hand this screen pure async handlers; this screen owns the contract states:
 * default, incorrect, expired, rate-limited, offline, service-unavailable,
 * delayed-help (SMS), abuse-paused (SMS) — plus the 10s verify timeout →
 * service banner, and the exchange interstitial once Clerk verification
 * succeeds. The code input keeps its value on recoverable errors.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { FocusHeading } from "./FocusHeading";
import { OtpInput } from "./OtpInput";
import { ResendButton } from "./ResendButton";
import { ExchangeRunner } from "./ExchangeRunner";
import { StatusCard } from "./StatusCard";
import type { OtpErrorKind } from "./clerk-errors";

export type VerifyOutcome =
  | { kind: "exchange" }
  | { kind: "mfa" }
  /** `blockedField` accompanies "incomplete": the Clerk field still required. */
  | { kind: "error"; error: OtpErrorKind; blockedField?: string };

const VERIFY_TIMEOUT_MS = 10_000;
const SMS_DELAYED_HELP_MS = 45_000;

export function CodeVerifyScreen({
  channel,
  masked,
  srIdentifier,
  onVerify,
  onResend,
  changeHref,
  notice,
}: {
  channel: "email" | "sms";
  /** Masked identifier for display; null = no in-flight attempt (restart). */
  masked: string | null;
  /** SR-friendly identifier reading (no bullet chars). */
  srIdentifier?: string;
  onVerify: (code: string) => Promise<VerifyOutcome>;
  onResend: () => Promise<void>;
  changeHref: string;
  /** Contextual status line (e.g. the OAuth verify-email transfer note). */
  notice?: string | null;
}) {
  const t = useTranslations("auth.code");
  const tAccess = useTranslations("auth.access");
  const tSms = useTranslations("auth.sms");
  const tCommon = useTranslations("auth.common");
  const router = useRouter();
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<OtpErrorKind | null>(null);
  const [phase, setPhase] = React.useState<"enter" | "exchange">("enter");
  const [delayedHelp, setDelayedHelp] = React.useState(false);

  // C2 delayed-help: after a while without a completed verify, offer resend/email.
  React.useEffect(() => {
    if (channel !== "sms" || phase !== "enter") return;
    const timer = setTimeout(() => setDelayedHelp(true), SMS_DELAYED_HELP_MS);
    return () => clearTimeout(timer);
  }, [channel, phase]);

  const verify = React.useCallback(
    (submitted: string) => {
      if (pending || phase !== "enter" || submitted.length < 6) return;
      setPending(true);
      setError(null);
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          // Verify timeout (§8): surface the service banner; the code stays
          // valid and a late success below still proceeds.
          setError("service");
          setPending(false);
        }
      }, VERIFY_TIMEOUT_MS);
      onVerify(submitted)
        .then((outcome) => {
          settled = true;
          clearTimeout(timer);
          if (outcome.kind === "exchange") {
            trackAuthEvent("auth_otp_verified", { channel });
            setPhase("exchange");
          } else if (outcome.kind === "mfa") {
            trackAuthEvent("auth_otp_verified", { channel });
            router.replace("/signin/verify");
          } else {
            trackAuthEvent("auth_otp_failed", {
              channel,
              // Report the kind itself: the previous chain collapsed service,
              // offline and incomplete into "rate", so a config failure looked
              // like a rate limit in telemetry.
              reason: outcome.error === "abuse_paused" ? "abuse" : outcome.error,
              ...(outcome.blockedField ? { missing: outcome.blockedField } : {}),
            });
            setError(outcome.error);
            setPending(false);
          }
        })
        .catch(() => {
          settled = true;
          clearTimeout(timer);
          setError("service");
          setPending(false);
        });
    },
    [channel, onVerify, pending, phase, router],
  );

  if (phase === "exchange") {
    return <ExchangeRunner />;
  }

  if (channel === "sms" && error === "abuse_paused") {
    // C2 — abuse paused (spec/07): a dedicated, honest, non-punitive state.
    // Email stays one tap away and NOTHING promises an unpause.
    return (
      <div data-testid="auth-clerk-sms-screen">
        <StatusCard
          tone="warn"
          icon={<AlertTriangle className="size-8" aria-hidden />}
          title={tSms("abuseTitle")}
          body={tSms("abuse")}
          primary={{
            label: tSms("useEmail"),
            onPress: () => router.replace("/signin/email"),
          }}
          secondary={{
            label: tCommon("contactSupport"),
            onPress: () => router.push("/contact"),
          }}
        >
          <span data-testid="auth-use-email-instead" hidden />
          <p className="mx-auto mt-4 max-w-sm text-sm leading-snug text-muted">
            {tSms("abuseFootnote")}
          </p>
        </StatusCard>
      </div>
    );
  }

  if (channel === "sms" && error === "incomplete") {
    // C2 — sign-up pivot dead end: the code was RIGHT, but no account holds
    // this number and the instance demands a field this lane never collects.
    // Steer to the email door instead of stranding a disabled input.
    return (
      <div data-testid="auth-clerk-sms-screen">
        <StatusCard
          tone="warn"
          icon={<AlertTriangle className="size-8" aria-hidden />}
          title={tSms("incompleteTitle")}
          body={tSms("incompleteBody")}
          primary={{
            label: tSms("useEmail"),
            onPress: () => router.replace("/signin/email"),
          }}
          secondary={{
            label: tCommon("contactSupport"),
            onPress: () => router.push("/contact"),
          }}
        >
          <span data-testid="auth-use-email-instead" hidden />
        </StatusCard>
      </div>
    );
  }

  if (masked === null) {
    // Refresh/deep-link without an in-flight attempt: restart cleanly.
    return (
      <div className="text-center">
        <FocusHeading className="aivo-access-heading font-heading text-2xl font-bold text-ink">{t("restartTitle")}</FocusHeading>
        <p className="mx-auto mt-3 max-w-sm text-base text-muted">{t("restartBody")}</p>
        <div className="mt-6">
          <Button href={changeHref} size="lg" shape="rounded" fullWidth>
            {t("restartCta")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div data-testid={channel === "email" ? "auth-clerk-code-screen" : "auth-clerk-sms-screen"}>
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {channel === "email" ? t("titleEmail") : t("titleSms")}
      </FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base text-muted">
        <span aria-hidden={srIdentifier ? true : undefined} className="break-words">
          {channel === "email"
            ? t("sentEmail", { maskedEmail: masked })
            : t("sentSms", { maskedPhone: masked })}
        </span>
        {srIdentifier && <span className="sr-only">{srIdentifier}</span>}
      </p>
      <p className="mt-1 text-center text-sm text-muted">{t("expiresIn")}</p>

      {notice && !error && (
        <Banner tone="info" className="mt-4">
          {notice}
        </Banner>
      )}

      {error && (
        <Banner tone={error === "incorrect" || error === "expired" ? "error" : "warn"} className="mt-4">
          {error === "incorrect"
            ? t("incorrect")
            : error === "expired"
              ? t("expired")
              : error === "rate_limited"
                ? t("rate")
                : error === "abuse_paused"
                  ? tSms("abuse")
                  : error === "offline"
                    ? t("offline")
                    : error === "incomplete"
                      ? t("incomplete")
                      : t("service")}
        </Banner>
      )}

      {channel === "sms" && delayedHelp && !error && (
        <Banner tone="info" className="mt-4">
          {tSms("delayed")}
        </Banner>
      )}

      <div className="mt-6">
        <OtpInput
          value={code}
          onChange={(next) => {
            setCode(next);
            if (error === "incorrect") setError(null);
          }}
          onComplete={verify}
          disabled={pending || error === "abuse_paused" || error === "incomplete"}
          error={error === "incorrect" || error === "expired"}
          label={t("inputLabel")}
          data-testid={channel === "email" ? "auth-clerk-code-input" : "auth-clerk-sms-input"}
        />
      </div>

      <div className="mt-6">
        <Button
          type="button"
          size="lg"
          shape="rounded"
          fullWidth
          loading={pending}
          disabled={code.length < 6 || error === "abuse_paused" || error === "incomplete"}
          onClick={() => verify(code)}
          className="aivo-access-primary"
          data-testid="auth-clerk-code-submit"
        >
          {t("cta")}
        </Button>
      </div>

      <div className="mt-4 text-center" data-testid="auth-resend">
        <ResendButton
          seconds={30}
          disabled={error === "abuse_paused" || error === "rate_limited" || error === "incomplete"}
          onResend={async () => {
            setError(null);
            setCode("");
            trackAuthEvent("auth_otp_requested", { channel, resend: true });
            try {
              await onResend();
            } catch {
              setError("service");
            }
          }}
          renderCountdown={(seconds) =>
            tAccess.has?.("resendWait")
              ? tAccess("resendWait", { seconds })
              : t("resendIn", { time: `0:${String(seconds).padStart(2, "0")}` })
          }
          readyLabel={t("resend")}
          readyAnnouncement={t("resendReady")}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-center text-sm">
        <Link href={changeHref} className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline">
          {channel === "email" ? t("changeEmail") : t("changePhone")}
        </Link>
        {/* N3 entry: "Use another method" goes to the recovery MENU, not the
            bare start — every certified door plus identity review, one place. */}
        <Link
          href="/signin/recovery"
          data-testid="auth-another-method"
          className="inline-flex min-h-[44px] items-center font-extrabold text-primary hover:underline"
        >
          {t("anotherMethod")}
        </Link>
      </div>
    </div>
  );
}
