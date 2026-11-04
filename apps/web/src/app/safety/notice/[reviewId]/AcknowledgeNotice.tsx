"use client";

import * as React from "react";
import { AlertTriangle, Check, Info } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { SentenceWithTime } from "./LocalTime";

export interface AcknowledgeNoticeLabels {
  /** Why confirming matters: a delivered message alone does not tell the school the adult has seen it. */
  prompt: string;
  button: string;
  working: string;
  done: string;
  /** "Recorded {when}." — `{when}` is filled here from the SERVER timestamp, never
   *  from the click, and rendered by `LocalTime` (UTC on the server, the
   *  reader's zone once hydrated) so the from-row done state never hydrates
   *  against different text (verify-2 F-1). */
  doneAt: string;
  /** Transient failure (network, 5xx, 429): the button stays and takes focus. */
  failed: string;
  /** 403/404: the notice is no longer available to this account — no retry is offered. */
  gone: string;
  /** 409 NOT_ACKNOWLEDGEABLE: nothing of the caller's can be acknowledged — no retry is offered. */
  nothing: string;
  /** 401 UNAUTHENTICATED: the session ended while the page was open — sign in again (with a return to this notice). */
  signedOut: string;
  /** The sign-in link's label for the signed-out state. */
  signIn: string;
  backHome: string;
}

type Phase =
  | { kind: "idle" }
  | { kind: "working" }
  /** Only ever entered with a server-confirmed safety_notifications.acknowledged_at. */
  | { kind: "done"; at: string }
  | { kind: "failed" }
  | { kind: "gone" }
  | { kind: "nothing" }
  | { kind: "signedOut" };

type AckBody =
  | { status: "success"; data?: { acknowledgedAt?: string | null } }
  | { status: "error"; error?: { code?: string } }
  | null;

/**
 * "I have seen this and I am checking in." Posts to
 * /api/safety/notice/:reviewId/ack, which acknowledges only the caller's own
 * rows. The done state is shown from a server-confirmed
 * safety_notifications.acknowledged_at ONLY: the one the page read from the
 * row, or the one the ack route answered with — never from the click itself
 * (a 2xx without the timestamp is a failure here). Delivered ≠ acknowledged:
 * the prompt above the button says so, and the button is described by it.
 *
 * Refusals are told apart (D01 §4): a transient failure keeps the button and
 * moves focus to it (≥44px, the retry); 403/404 means the notice is no
 * longer available to this account (authority is re-resolved on every ack —
 * services/safety/authority.ts) and 409 NOT_ACKNOWLEDGEABLE means nothing of
 * the caller's can be acknowledged — neither offers a retry that would only
 * refuse again, and focus moves to the alert. 401 is the route's
 * UNAUTHENTICATED (the session ended while the page was open): the honest
 * recovery is to sign in again and come back to this notice, the same
 * `/signin?returnTo=` the page uses for a signed-out load — never "no longer
 * available to your account".
 */
export function AcknowledgeNotice({
  reviewId,
  acknowledgedAt,
  labels,
  locale,
  homeHref,
  signInHref,
}: {
  reviewId: string;
  /** safety_notifications.acknowledged_at as the page read it, or null. */
  acknowledgedAt: string | null;
  labels: AcknowledgeNoticeLabels;
  /** BCP-47 tag for the recorded-at time (formatted by `LocalTime`, never during SSR in the server's zone). */
  locale: string;
  /** Where "back to your home" goes when the notice can no longer be acknowledged. */
  homeHref: string;
  /** The app's sign-in with a return to THIS notice, for a session that ended mid-page (401). */
  signInHref: string;
}) {
  const [phase, setPhase] = React.useState<Phase>(acknowledgedAt ? { kind: "done", at: acknowledgedAt } : { kind: "idle" });
  // The Button primitive spreads its props onto the element, so the retry
  // control is reached through its host rather than a forwarded ref.
  const hostRef = React.useRef<HTMLDivElement>(null);
  const alertRef = React.useRef<HTMLParagraphElement>(null);
  const promptId = React.useId();
  const alertId = React.useId();

  // Focus management (D01): a retryable failure lands the keyboard on the
  // retry button; a refusal with no retry lands it on the alert that explains.
  React.useEffect(() => {
    if (phase.kind === "failed") hostRef.current?.querySelector<HTMLButtonElement>('[data-testid="safety-notice-ack"]')?.focus();
    else if (phase.kind === "gone" || phase.kind === "nothing" || phase.kind === "signedOut") alertRef.current?.focus();
  }, [phase.kind]);

  const acknowledge = async () => {
    setPhase({ kind: "working" });
    try {
      const res = await fetch(`/api/safety/notice/${encodeURIComponent(reviewId)}/ack`, {
        method: "POST",
        headers: { "content-type": "application/json" },
      });
      const body = (await res.json().catch(() => null)) as AckBody;
      const confirmedAt = res.ok && body?.status === "success" ? body.data?.acknowledgedAt : null;
      if (typeof confirmedAt === "string" && confirmedAt !== "") {
        setPhase({ kind: "done", at: confirmedAt });
        return;
      }
      const code = body?.status === "error" ? (body.error?.code ?? "") : "";
      if (res.status === 401 || code === "UNAUTHENTICATED") setPhase({ kind: "signedOut" });
      else if (res.status === 403 || res.status === 404) setPhase({ kind: "gone" });
      else if (res.status === 409 || code === "NOT_ACKNOWLEDGEABLE") setPhase({ kind: "nothing" });
      else setPhase({ kind: "failed" });
    } catch {
      setPhase({ kind: "failed" });
    }
  };

  if (phase.kind === "done") {
    return (
      <div
        role="status"
        className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm text-ink"
        data-testid="safety-notice-ack-done"
      >
        <p className="font-bold">
          <Check className="mr-1 inline size-4" aria-hidden />
          {labels.done}
        </p>
        {/* The server's own timestamp — the only thing that makes this "done".
            Shown through LocalTime: the from-row state is server-rendered and
            hydrated in the guardian's zone, so the time is never formatted
            into the SSR text in the server's zone (verify-2 F-1). */}
        <p className="mt-1 text-sm text-muted-strong" data-testid="safety-notice-ack-done-at">
          <SentenceWithTime template={labels.doneAt} iso={phase.at} locale={locale} testId="safety-notice-ack-done-time" />
        </p>
      </div>
    );
  }

  if (phase.kind === "gone" || phase.kind === "nothing" || phase.kind === "signedOut") {
    // Signed out mid-page: the way forward is sign-in with a return to this
    // notice, not "home" — the check-in is still wanted.
    const signedOut = phase.kind === "signedOut";
    return (
      <div className="flex flex-col items-start gap-2">
        <p
          ref={alertRef}
          id={alertId}
          role="alert"
          tabIndex={-1}
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-action"
          data-testid={signedOut ? "safety-notice-ack-signed-out" : phase.kind === "gone" ? "safety-notice-ack-gone" : "safety-notice-ack-nothing"}
        >
          <Info className="mr-1 inline size-4" aria-hidden />
          {signedOut ? labels.signedOut : phase.kind === "gone" ? labels.gone : labels.nothing}
        </p>
        <a
          href={signedOut ? signInHref : homeHref}
          className="inline-block min-h-[44px] py-2.5 text-sm font-extrabold text-action underline-offset-2 hover:underline"
          data-testid={signedOut ? "safety-notice-ack-sign-in" : undefined}
        >
          {signedOut ? labels.signIn : labels.backHome}
        </a>
      </div>
    );
  }

  const working = phase.kind === "working";
  return (
    <div ref={hostRef} className="flex flex-col items-start gap-2">
      <p id={promptId} className="text-sm leading-relaxed text-muted-strong" data-testid="safety-notice-ack-prompt">
        {labels.prompt}
      </p>
      <Button
        type="button"
        onClick={acknowledge}
        loading={working}
        disabled={working}
        aria-describedby={phase.kind === "failed" ? `${promptId} ${alertId}` : promptId}
        className="!h-auto min-h-[44px] !whitespace-normal text-start"
        data-testid="safety-notice-ack"
      >
        {working ? labels.working : labels.button}
      </Button>
      {phase.kind === "failed" && (
        <p id={alertId} role="alert" className="text-sm font-bold text-error" data-testid="safety-notice-ack-failed">
          <AlertTriangle className="mr-1 inline size-4" aria-hidden />
          {labels.failed}
        </p>
      )}
    </div>
  );
}
