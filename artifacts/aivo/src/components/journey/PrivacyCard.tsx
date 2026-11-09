"use client";

/**
 * PrivacyCard (#10) and CoachNote (#11).
 *
 * The three privacy commitments are the SAME three sentences everywhere they
 * appear — setup home rail, every assessment intro, every contributor intro
 * (Station 1 pin 7, Station 2 acceptance "reassurance line verbatim"). They
 * live in one component and one catalog array so the promise cannot drift
 * between screens.
 *
 * The middle commitment is load-bearing for the whole product: adult answers
 * choose supports and presentation; only the learner's own baseline responses
 * determine academic placement.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const COMMITMENTS = ["supports", "placement", "audience"] as const;

export function PrivacyCard({
  learnerName,
  onReadPromise,
  className,
}: {
  learnerName: string;
  onReadPromise?: () => void;
  className?: string;
}) {
  const t = useTranslations("parent.journey.privacy");
  return (
    <section className={cn("rounded-card border border-subtle bg-card p-6 shadow-card", className)}>
      <h2 className="font-display text-base font-bold text-journey-ink">{t("title")}</h2>
      <ul className="mt-3 flex flex-col gap-2.5">
        {COMMITMENTS.map((key) => (
          <li key={key} className="flex gap-2.5 text-sm leading-relaxed text-ink-2">
            <span aria-hidden className="text-primary">
              ◗
            </span>
            <span>{t(`commitments.${key}`, { name: learnerName })}</span>
          </li>
        ))}
      </ul>
      {onReadPromise ? (
        <button
          type="button"
          onClick={onReadPromise}
          className="mt-3 text-sm font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("readMore")}
        </button>
      ) : null}
    </section>
  );
}

/** One reassurance note per screen, maximum (inventory #11). */
export function CoachNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <aside className={cn("rounded-2xl bg-journey-coach p-4 text-sm leading-relaxed text-ink-2", className)}>
      {children}
    </aside>
  );
}
