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
  sign_in_required: "signInTitle",
  wrong_account: "wrongAccountTitle",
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
  sign_in_required: "signInBody",
  wrong_account: "wrongAccountBody",
  seat_limit: "seatLimitBody",
};

type RequestPhase = "idle" | "requesting" | "sent" | "failed";

/** Resume only this invitation. Keep credentials out of link attributes and prefetches. */
export function InviteSignInButton({ token, inviteId }: { token?: string | null; inviteId?: string | null }) {
  const router = useRouter();
  const t = useTranslations("mobile.pages.inviteGate");
  const signIn = () => {
    const query = new URLSearchParams();
    if (token) {
      query.set("token", token);
      const current = new URLSearchParams(window.location.search);
      if (current.get("token") === token) {
        const revision = current.get("revision");
        if (revision) query.set("revision", revision);
        if (current.get("review") === "recipient") query.set("review", "recipient");
      }
    } else if (inviteId) query.set("invite", inviteId);
    const target = query.size ? `/accept-invite?${query}` : "/accept-invite";
    router.push(`/signin?returnTo=${encodeURIComponent(target)}`);
  };
  return (
    <button
      type="button"
      onClick={signIn}
      data-testid="invite-sign-in-required"
      className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center px-4 py-3"
    >
      {t("signInCta")}
    </button>
  );
}

export function InviteUnavailable({
  reason,
  token,
  district = false,
  embedded = false,
}: {
  district?: boolean;
  /** The V2 route already provides an AuthCard and the full-height access shell. */
  embedded?: boolean;
  reason: InviteReason;
  /** The deep-link token for an explicit sign-in or replacement request.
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
    <div className={embedded ? undefined : "aivo-access grid min-h-screen place-items-center px-4 py-10"}>
      <div
        data-testid={`invite-unavailable-${reason}`}
        role="alert"
        aria-live="polite"
        className={embedded ? "text-center" : "aivo-access-card w-full text-center"}
      >
        <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-amber-50">
          <AlertTriangle className="size-7 text-amber-600" aria-hidden />
        </div>
        <h1 className="aivo-access-heading text-center">{t(TITLE_KEY[reason])}</h1>
        <p className="aivo-access-lede mt-2 text-center">
          {t(BODY_KEY[reason])}
        </p>

        {REQUESTABLE.has(reason) && token && (
          <div className="mt-5">
            {requestPhase === "sent" ? (
              <p
                aria-live="polite"
                className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-700"
              >
                <MailCheck className="size-4" aria-hidden /> {t("requestSent")}
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void requestNew()}
                  disabled={requestPhase === "requesting"}
                  className="aivo-access-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3"
                >
                  {requestPhase === "requesting" && (
                    <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden />
                  )}
                  {requestPhase === "requesting" ? t("requesting") : t("requestNew")}
                </button>
                <p aria-live="polite" className={requestPhase === "failed" ? "aivo-access-alert mt-2" : undefined}>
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
            className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3"
          >
            {t("tryAgain")}
          </button>
        )}

        {reason === "sign_in_required" && !district ? (
          <InviteSignInButton token={token} />
        ) : (
          <Link
            href={district ? "/signin?returnTo=%2Fadmin%2Fdistrict%2Flaunch%2Fda2" : "/signin"}
            className="aivo-access-back mt-4 inline-flex min-h-11 items-center justify-center font-bold text-primary"
          >
            {t("returnToSignIn")}
          </Link>
        )}
      </div>
    </div>
  );
}
