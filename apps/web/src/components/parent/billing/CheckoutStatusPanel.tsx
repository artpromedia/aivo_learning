"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getLearnerCheckoutState, type CheckoutState } from "@/lib/api/commercial/checkout-status";

const COPY: Record<CheckoutState, { key: "pending" | "ready" | "unknown"; tone: "pending" | "ok" }> = {
  checkout_pending: { key: "pending", tone: "pending" },
  access_ready: { key: "ready", tone: "ok" },
  unknown: { key: "unknown", tone: "pending" },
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

  const t = useTranslations("billing.checkout");
  const copy = COPY[state];
  const iconTone = copy.tone === "ok" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800";

  return (
    <section aria-labelledby="checkout-status-title" data-testid="checkout-status" data-state={state} className="text-center">
      <div className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full ${iconTone}`} aria-hidden="true">
        {copy.tone === "ok" ? "✓" : "…"}
      </div>
      <Heading id="checkout-status-title" className="mb-2 font-heading text-2xl font-bold text-ink">{t(`${copy.key}.title`)}</Heading>
      <p className="mb-1 text-[15px] text-muted">
        {t.rich("plan", { plan: planLabel, b: (chunks) => <span className="font-semibold text-ink">{chunks}</span> })}
      </p>
      <p role="status" aria-live="polite" className="mb-7 text-sm text-muted">{t(`${copy.key}.body`)}</p>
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
          {t("checkAgain")}
        </button>
      ) : null}
      <span className="sr-only">{attempt > 0 ? t("checkedTimes", { count: attempt }) : ""}</span>
      <div className="flex flex-col items-center gap-3">
        <Link
          href={backHref}
          className="rounded-[11px] bg-pink-700 px-6 py-3 text-[14px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("backToLearner")}
        </Link>
        <Link href="/parent/billing" className="text-[13px] font-semibold text-muted underline hover:text-ink">
          {t("viewBilling")}
        </Link>
      </div>
    </section>
  );
}
