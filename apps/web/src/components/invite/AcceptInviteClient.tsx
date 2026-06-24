"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Check, X, ArrowRight, Shield, AlertTriangle } from "lucide-react";
import * as api from "@/lib/api";

type Phase = "confirm" | "accepted" | "declined" | "empty" | "error";

/**
 * Real (non-demo) invitation accept/decline, reached from the email deep link
 * `/accept-invite?token=…&email=…`. Unlike the fixture-backed `/invite/[token]`
 * preview, this drives the actual token-bound family-svc endpoints for the
 * already-signed-in, email-verified invitee.
 */
export function AcceptInviteClient({
  token,
  inviteEmail,
  currentEmail,
  homeHref,
}: {
  token: string | null;
  inviteEmail: string | null;
  currentEmail: string;
  homeHref: string;
}) {
  const [phase, setPhase] = React.useState<Phase>("confirm");
  const [busy, setBusy] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState<string | null>(null);

  const wrongAccount =
    !!inviteEmail && inviteEmail.toLowerCase() !== currentEmail.toLowerCase();

  const onAccept = async () => {
    setBusy(true);
    setErrMsg(null);
    const res = await api.acceptInvite(token ?? undefined);
    setBusy(false);
    if (res.status === "success") {
      setPhase((res.data?.accepted.length ?? 0) > 0 ? "accepted" : "empty");
    } else {
      setErrMsg(res.error?.message ?? null);
      setPhase("error");
    }
  };

  const onDecline = async () => {
    setBusy(true);
    setErrMsg(null);
    const res = await api.declineInvite(token ?? undefined);
    setBusy(false);
    if (res.status === "success") setPhase("declined");
    else {
      setErrMsg(res.error?.message ?? null);
      setPhase("error");
    }
  };

  return (
    <div className="theme-cool flex min-h-screen flex-col bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#F1EAFE_0%,transparent_55%)] bg-[#F4F1FA]">
      <header className="mx-auto flex w-full max-w-[1080px] items-center justify-between px-7 py-[18px]">
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[30px] w-auto" />
        <span className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> Secure invitation
        </span>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-16 pt-2">
        <div className="w-full max-w-[480px] animate-pop-in rounded-[26px] bg-white px-8 py-9 text-center shadow-[0_24px_60px_-28px_rgba(124,58,237,0.3)]">
          {phase === "confirm" && (
            <>
              <h1 className="font-heading text-[25px] font-bold text-ink">Accept your invitation</h1>
              <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
                You&apos;re signed in as <span className="font-extrabold text-ink">{currentEmail}</span>.
                Joining a learner&apos;s care team lets you contribute insights and follow their progress.
              </p>

              {wrongAccount && (
                <div className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-amber-50 px-3.5 py-3 text-left">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                  <p className="text-[13px] leading-relaxed text-amber-800">
                    This invitation was sent to <span className="font-extrabold">{inviteEmail}</span>, but
                    you&apos;re signed in as <span className="font-extrabold">{currentEmail}</span>. Accepting
                    will only work for invitations addressed to your verified email.{" "}
                    <Link href="/signin?returnTo=/accept-invite" className="font-extrabold text-amber-900 underline">
                      Switch account
                    </Link>
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onAccept}
                disabled={busy}
                className="mt-5 h-[54px] w-full rounded-[16px] bg-gradient-primary font-heading text-[18px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {busy ? "Working…" : "Accept invitation"}
              </button>
              <button
                type="button"
                onClick={onDecline}
                disabled={busy}
                className="mt-2.5 h-12 w-full text-[14.5px] font-extrabold text-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Decline
              </button>
              <p className="mt-2.5 flex items-start justify-center gap-1.5 text-xs leading-relaxed text-muted-faint">
                <Shield className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                Invitations are single-use and expire automatically.
              </p>
            </>
          )}

          {phase === "accepted" && (
            <>
              <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-emerald-50">
                <Check className="size-[38px] text-emerald-500" strokeWidth={2.4} aria-hidden />
              </div>
              <h1 className="font-heading text-[26px] font-bold text-ink">You&apos;re on the team!</h1>
              <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
                Your invitation has been accepted. You can now access the learner&apos;s information from your dashboard.
              </p>
              <Link
                href={homeHref}
                className="mt-5 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Go to dashboard <ArrowRight className="size-[18px]" aria-hidden />
              </Link>
            </>
          )}

          {phase === "declined" && (
            <>
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
                <X className="size-[30px] text-muted-strong" aria-hidden />
              </div>
              <h1 className="font-heading text-[23px] font-bold text-ink">Invitation declined</h1>
              <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">
                We&apos;ve let the person who invited you know. You can close this page.
              </p>
            </>
          )}

          {phase === "empty" && (
            <>
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
                <AlertTriangle className="size-[28px] text-muted-strong" aria-hidden />
              </div>
              <h1 className="font-heading text-[23px] font-bold text-ink">No pending invitation</h1>
              <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">
                We couldn&apos;t find an open invitation for your verified email. It may have already been
                accepted, declined, or expired.
              </p>
              <Link href={homeHref} className="mt-5 inline-block text-[14.5px] font-extrabold text-primary">
                Go to dashboard
              </Link>
            </>
          )}

          {phase === "error" && (
            <>
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-red-50">
                <X className="size-[30px] text-error" aria-hidden />
              </div>
              <h1 className="font-heading text-[23px] font-bold text-ink">Something went wrong</h1>
              <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">
                {errMsg ??
                  "We couldn't process your invitation. If you haven't verified your email address yet, please do that first and try again."}
              </p>
              <button
                type="button"
                onClick={() => setPhase("confirm")}
                className="mt-5 h-[50px] w-full rounded-[14px] bg-primary/10 text-[15px] font-extrabold text-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Try again
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
