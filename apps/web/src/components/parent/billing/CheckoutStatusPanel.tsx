"use client";

import * as React from "react";
import Link from "next/link";
import { getCheckoutStatus, isRealSessionId, type CheckoutState } from "@/lib/api/commercial/checkout-status";

const COPY: Record<CheckoutState, { title: string; body: string; tone: "pending" | "ok" | "bad" }> = {
  checkout_pending: {
    title: "We're confirming your payment",
    body: "Your payment provider hasn't confirmed the charge yet. This page updates on its own — please don't pay again.",
    tone: "pending",
  },
  payment_confirmed: {
    title: "Payment confirmed",
    body: "We're switching on your learner's plan now. Subjects and features appear as soon as access is ready.",
    tone: "pending",
  },
  access_ready: {
    title: "Your learner's plan is active",
    body: "Payment is confirmed and the new plan is ready to use.",
    tone: "ok",
  },
  payment_failed: {
    title: "The payment didn't go through",
    body: "Nothing was activated. You can try again from billing with the same or a different payment method.",
    tone: "bad",
  },
  expired: {
    title: "This checkout expired",
    body: "No charge was completed. Start again from billing to get a fresh price.",
    tone: "bad",
  },
  unknown: {
    title: "We're confirming your payment",
    body: "We can't show a live status for this checkout here. Billing will show the plan once your payment is confirmed — please don't pay again.",
    tone: "pending",
  },
};

const POLL_MS = [2000, 3000, 5000, 8000, 13000, 21000];
const TERMINAL: CheckoutState[] = ["access_ready", "payment_failed", "expired"];

/**
 * Truthful post-checkout status. Reaching the provider's success redirect is
 * NOT treated as payment: the panel says "paid" only after billing reports
 * `payment_confirmed`, and "active" only at `access_ready`. Without a real
 * session id (or before billing ships the status route) it stays pending.
 */
export function CheckoutStatusPanel({
  sessionId,
  planLabel,
  backHref,
  headingLevel = "h1",
}: {
  sessionId: string | null;
  planLabel: string;
  backHref: string;
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  const [state, setState] = React.useState<CheckoutState>(isRealSessionId(sessionId) ? "checkout_pending" : "unknown");
  const [attempt, setAttempt] = React.useState(0);
  const [checking, setChecking] = React.useState(isRealSessionId(sessionId));

  React.useEffect(() => {
    if (!isRealSessionId(sessionId)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async (n: number) => {
      const r = await getCheckoutStatus(sessionId);
      if (cancelled) return;
      const next: CheckoutState = r.status === "success" ? (r.data?.state ?? "unknown") : "unknown";
      setState(next);
      setAttempt(n + 1);
      if (TERMINAL.includes(next) || n + 1 >= POLL_MS.length || (r.status === "error" && n > 0)) {
        setChecking(false);
        return;
      }
      timer = setTimeout(() => void tick(n + 1), POLL_MS[n]);
    };
    void tick(0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId]);

  const copy = COPY[state];
  const iconTone =
    copy.tone === "ok" ? "bg-emerald-100 text-emerald-700" : copy.tone === "bad" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800";

  return (
    <section aria-labelledby="checkout-status-title" data-testid="checkout-status" data-state={state} className="text-center">
      <div className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full ${iconTone}`} aria-hidden="true">
        {copy.tone === "ok" ? "✓" : copy.tone === "bad" ? "!" : "…"}
      </div>
      <Heading id="checkout-status-title" className="mb-2 font-heading text-2xl font-bold text-ink">{copy.title}</Heading>
      <p className="mb-1 text-[15px] text-muted">
        Plan: <span className="font-semibold text-ink">{planLabel}</span>
      </p>
      <p role="status" aria-live="polite" className="mb-7 text-sm text-muted">{copy.body}</p>
      {!checking && !TERMINAL.includes(state) && isRealSessionId(sessionId) ? (
        <button
          type="button"
          onClick={() => {
            setChecking(true);
            void getCheckoutStatus(sessionId).then((r) => {
              setState(r.status === "success" ? (r.data?.state ?? "unknown") : "unknown");
              setChecking(false);
            });
          }}
          className="mb-4 text-[13px] font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Check again
        </button>
      ) : null}
      <span className="sr-only">{attempt > 0 ? `Checked ${attempt} times.` : ""}</span>
      <div className="flex flex-col items-center gap-3">
        <Link
          href={backHref}
          className="rounded-[11px] bg-pink-700 px-6 py-3 text-[14px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {state === "payment_failed" || state === "expired" ? "Back to billing" : "Back to my learner"}
        </Link>
        <Link href="/parent/billing" className="text-[13px] font-semibold text-muted underline hover:text-ink">
          View billing
        </Link>
      </div>
    </section>
  );
}
