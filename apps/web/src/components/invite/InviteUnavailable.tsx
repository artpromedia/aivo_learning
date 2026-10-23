"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Loader2, MailCheck } from "lucide-react";
import type { InviteReason } from "@/lib/invites/reason";
import { trackInviteEvent } from "@/lib/invites/analytics";

/**
 * Terminal state for the pre-auth invite gate (AIVO-DR-0021-C §02.5): the
 * reason-mapped empty/expired/consumed/… surface for `/accept-invite`.
 * Copy comes from the shared `mobile.pages.inviteGate` namespace (one
 * taxonomy, both platforms); the testid mirrors mobile's
 * `invite-unavailable-<reason>` contract (§04.7).
 */

/** Reasons that can ask the inviter for a fresh invitation. */
const REQUESTABLE: ReadonlySet<InviteReason> = new Set([
  "invalid",
  "unknown",
  "expired",
  "consumed",
  "revoked",
]);

/** Transient reasons — a re-probe ("Try again") can succeed. */
const RETRYABLE: ReadonlySet<InviteReason> = new Set([
  "offline",
  "server_error",
  "rate_limited",
]);

const TITLE_KEY: Record<InviteReason, string> = {
  identity_valid: "unavailableTitle",
  collaboration: "unavailableTitle",
  invalid: "unavailableTitle",
  unknown: "unavailableTitle",
  revoked: "unavailableTitle",
  expired: "expiredTitle",
  consumed: "consumedTitle",
  rate_limited: "rateLimitedTitle",
  offline: "offlineTitle",
  server_error: "serverErrorTitle",
  verification_required: "verificationTitle",
  wrong_account: "wrongAccountTitle",
  reauth_required: "reauthTitle",
  seat_limit: "seatLimitTitle",
};

const BODY_KEY: Record<InviteReason, string> = {
  identity_valid: "unavailableBody",
  collaboration: "unavailableBody",
  invalid: "invalidBody",
  unknown: "unknownBody",
  revoked: "revokedBody",
  expired: "expiredBody",
  consumed: "consumedBody",
  rate_limited: "rateLimitedBody",
  offline: "offlineBody",
  server_error: "serverErrorBody",
  verification_required: "verificationBody",
  wrong_account: "wrongAccountBody",
  reauth_required: "reauthBody",
  seat_limit: "seatLimitBody",
};

type RequestPhase = "idle" | "requesting" | "sent" | "failed";

export function InviteUnavailable({
  reason,
  token,
}: {
  reason: InviteReason;
  /** The invite token from the deep link — needed to request a replacement.
   *  Never rendered, never placed in a data-* attribute. */
  token?: string | null;
}) {
  const t = useTranslations("mobile.pages.inviteGate");
  const router = useRouter();
  const [requestPhase, setRequestPhase] = React.useState<RequestPhase>("idle");

  React.useEffect(() => {
    trackInviteEvent({ event: "invite_gate_shown", reason });
  }, [reason]);

  const requestNew = async () => {
    if (requestPhase === "requesting" || !token) return;
    setRequestPhase("requesting");
    try {
      const res = await fetch("/api/bff/identity/api/auth/invite/request-new", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ token }),
      });
      setRequestPhase(res.ok ? "sent" : "failed");
    } catch {
      setRequestPhase("failed");
    }
  };

  return (
    <div className="theme-cool grid min-h-screen place-items-center bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#F1EAFE_0%,transparent_55%)] bg-[#F4F1FA] px-6">
      <div
        data-testid={`invite-unavailable-${reason}`}
        role="alert"
        aria-live="polite"
        className="w-full max-w-[480px] animate-pop-in rounded-[26px] bg-white px-8 py-9 text-center shadow-[0_24px_60px_-28px_rgba(124,58,237,0.3)]"
      >
        <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-amber-50">
          <AlertTriangle className="size-7 text-amber-600" aria-hidden />
        </div>
        <h1 className="font-heading text-[23px] font-bold text-ink">{t(TITLE_KEY[reason])}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">
          {t(BODY_KEY[reason])}
        </p>

        {REQUESTABLE.has(reason) && token && (
          <div className="mt-5">
            {requestPhase === "sent" ? (
              <p
                aria-live="polite"
                className="inline-flex items-center gap-2 text-[14.5px] font-extrabold text-emerald-600"
              >
                <MailCheck className="size-4" aria-hidden /> {t("requestSent")}
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void requestNew()}
                  disabled={requestPhase === "requesting"}
                  className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[14px] bg-primary/10 text-[15px] font-extrabold text-primary hover:bg-primary/15 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {requestPhase === "requesting" && (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  )}
                  {requestPhase === "requesting" ? t("requesting") : t("requestNew")}
                </button>
                <p aria-live="polite" className="mt-2 text-[13px] font-bold text-error">
                  {requestPhase === "failed" ? t("requestFailed") : null}
                </p>
              </>
            )}
          </div>
        )}

        {RETRYABLE.has(reason) && (
          <button
            type="button"
            onClick={() => router.refresh()}
            className="mt-5 h-[48px] w-full rounded-[14px] bg-primary/10 text-[15px] font-extrabold text-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("tryAgain")}
          </button>
        )}

        <Link
          href="/signin"
          className="mt-4 inline-block text-[14.5px] font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("returnToSignIn")}
        </Link>
      </div>
    </div>
  );
}
