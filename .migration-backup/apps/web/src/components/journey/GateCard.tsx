"use client";

/**
 * GateCard — inventory #9.
 *
 * "No disabled Continue anywhere — gates are explained cards" (Station 1
 * acceptance criteria, pin 6). This component REPLACES a disabled button: it
 * names how many required items are outstanding, lists each blocker by its
 * PII-safe server code with a link to the row it points at, states the unlock
 * rule in plain language, and offers exactly one secondary action.
 *
 * `locked` is the server's `canStartBaseline`, inverted by
 * buildSetupChecklist and passed straight through — this card can never open
 * a gate the server has closed.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Lock, Sparkles } from "lucide-react";
import type { ChecklistBlocker } from "@/lib/journey/setup-checklist";
import Link from "next/link";
import { blockerKeyFor, GUARDIAN_CONSENT_BLOCKER } from "@/lib/readiness/model";
import { cn } from "@/lib/cn";

export interface GateCardProps {
  locked: boolean;
  /** Unmet REQUIRED rows the family is waiting on. */
  waitingOn: number;
  blockers: readonly ChecklistBlocker[];
  learnerName: string;
  /** Primary way forward when the gate is OPEN (the hand-off). */
  onProceed?: () => void;
  /** The one secondary action when the gate is closed ("See what's left"). */
  onSeeWhatsLeft?: () => void;
  /** Focus a blocker's checklist row. */
  onFocusBlocker?: (itemId: string) => void;
  /** Direct link to the guardian-consent step (the consent blocker has no checklist row). */
  consentHref?: string;
  className?: string;
}

export function GateCard({
  locked,
  waitingOn,
  blockers,
  learnerName,
  onProceed,
  onSeeWhatsLeft,
  onFocusBlocker,
  consentHref,
  className,
}: GateCardProps) {
  const t = useTranslations("parent.journey.gate");
  const tb = useTranslations("parent.readiness.blockers");

  if (!locked) {
    return (
      <section
        className={cn(
          "rounded-card border border-journey-status-complete-border bg-journey-status-complete-bg p-6",
          className,
        )}
        data-gate="open"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-journey-status-complete-fg">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <div className="flex flex-col gap-1.5">
            <h3 className="font-display text-lg font-bold text-journey-status-complete-fg">
              {t("readyTitle", { name: learnerName })}
            </h3>
            <p className="text-sm text-ink-2">{t("readyBody")}</p>
          </div>
        </div>
        {onProceed ? (
          <button
            type="button"
            onClick={onProceed}
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-pill bg-gradient-primary px-5 text-sm font-extrabold text-ink-inverse shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("handOff", { name: learnerName })}
          </button>
        ) : null}
      </section>
    );
  }

  return (
    <section
      className={cn(
        "rounded-card border border-journey-status-blocked-border bg-journey-status-blocked-bg p-6",
        className,
      )}
      data-gate="locked"
      aria-labelledby="journey-gate-title"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-journey-status-blocked-fg">
          <Lock className="size-4" aria-hidden />
        </span>
        <div className="flex flex-col gap-2">
          <h3 id="journey-gate-title" className="font-display text-lg font-bold text-journey-status-blocked-fg">
            {t("lockedTitle", { name: learnerName, count: waitingOn })}
          </h3>
          {blockers.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {blockers.map((blocker, index) => (
                <li key={`${blocker.code}-${blocker.requirementId ?? index}`} className="text-sm text-ink-2">
                  {blocker.code === GUARDIAN_CONSENT_BLOCKER && consentHref ? (
                    <Link
                      href={consentHref}
                      data-testid="gate-guardian-consent-link"
                      className="font-bold text-primary-dark underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      {tb(blockerKeyFor(blocker.code))}
                    </Link>
                  ) : blocker.itemId && onFocusBlocker ? (
                    <button
                      type="button"
                      onClick={() => onFocusBlocker(blocker.itemId!)}
                      className="text-left font-bold text-primary-dark underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      {tb(blockerKeyFor(blocker.code))}
                    </button>
                  ) : (
                    <span>{tb(blockerKeyFor(blocker.code))}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          {/* The unlock rule, always stated — a gate that does not say how it
              opens is indistinguishable from a bug. */}
          <p className="text-sm text-ink-2">{t("unlockRule")}</p>
        </div>
      </div>
      {onSeeWhatsLeft ? (
        <button
          type="button"
          onClick={onSeeWhatsLeft}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-pill border border-journey-status-blocked-border bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("seeWhatsLeft")}
        </button>
      ) : null}
    </section>
  );
}
