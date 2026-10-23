"use client";

import * as React from "react";
import Link from "next/link";
import { getLearnerCheckoutState, type CheckoutState } from "@/lib/api/commercial/checkout-status";

const COPY: Record<CheckoutState, { title: string; body: string; tone: "pending" | "ok" }> = {
  checkout_pending: {
    title: "We're confirming your payment",
    body: "Billing hasn't recorded the payment yet. This page updates on its own — please don't pay again.",
    tone: "pending",
  },
  access_ready: {
    title: "Your learner's plan is active",
    body: "Billing has recorded the subscription and the new plan is ready to use.",
    tone: "ok",
  },
  unknown: {
    title: "We're confirming your payment",
    body: "We can't show a live status for this checkout here. Billing will show the plan once your payment is confirmed — please don't pay again.",
    tone: "pending",
  },
};

const POLL_MS = [2000, 3000, 5000, 8000, 13000, 21000];

/**
 * Truthful post-checkout status. Reaching the provider's success redirect is
 * NOT treated as payment: the panel says "active" only once billing's
 * household summary lists the learner's subscription as active/trialing.
 * Without a learner to check it stays pending.
 */
export function CheckoutStatusPanel({
  learnerId,
  planLabel,
  backHref,
  headingLevel = "h1",
}: {
  learnerId: string | null;
  planLabel: string;
  backHref: string;
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  const [state, setState] = React.useState<CheckoutState>(learnerId ? "checkout_pending" : "unknown");
  const [attempt, setAttempt] = React.useState(0);
  const [checking, setChecking] = React.useState(!!learnerId);

  React.useEffect(() => {
    if (!learnerId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async (n: number) => {
      const next = await getLearnerCheckoutState(learnerId);
      if (cancelled) return;
      setState(next);
      setAttempt(n + 1);
      if (next === "access_ready" || n + 1 >= POLL_MS.length) {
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
  }, [learnerId]);

  const copy = COPY[state];
  const iconTone = copy.tone === "ok" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800";

  return (
    <section aria-labelledby="checkout-status-title" data-testid="checkout-status" data-state={state} className="text-center">
      <div className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full ${iconTone}`} aria-hidden="true">
        {copy.tone === "ok" ? "✓" : "…"}
      </div>
      <Heading id="checkout-status-title" className="mb-2 font-heading text-2xl font-bold text-ink">{copy.title}</Heading>
      <p className="mb-1 text-[15px] text-muted">
        Plan: <span className="font-semibold text-ink">{planLabel}</span>
      </p>
      <p role="status" aria-live="polite" className="mb-7 text-sm text-muted">{copy.body}</p>
      {!checking && state !== "access_ready" && learnerId ? (
        <button
          type="button"
          onClick={() => {
            setChecking(true);
            void getLearnerCheckoutState(learnerId).then((next) => {
              setState(next);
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
          Back to my learner
        </Link>
        <Link href="/parent/billing" className="text-[13px] font-semibold text-muted underline hover:text-ink">
          View billing
        </Link>
      </div>
    </section>
  );
}
