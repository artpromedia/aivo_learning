"use client";

/**
 * BreakOfferDialog — the agent's break OFFER, confirm-first.
 *
 * Design: AIVO Learner Shell spec §2 — confirmed agent actions. The agent
 * never starts a break; it may only ask. Accept runs the EXISTING
 * startBreak() flow; decline is honored without re-offering on this step
 * (useLessonSession tracks the declined step index).
 *
 * Interaction contract (focus-trap pattern shared with BreakOverlay):
 *  - focus moves to "Keep going" on open (never opt-in by accident) and
 *    returns to the opener on close;
 *  - Left/Right/Tab cycle between the two buttons (trapped), Enter selects
 *    the focused one, Escape = keep going;
 *  - both buttons are at least 48px tall.
 */
import * as React from "react";
import { Cloud } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "./identity";

export interface BreakOfferDialogProps {
  onAccept: () => void;
  onDecline: () => void;
}

export function BreakOfferDialog({ onAccept, onDecline }: BreakOfferDialogProps) {
  const t = useTranslations("learner.lesson.agent");
  const td03 = useTranslations("redteamD03");
  const ref = React.useRef<HTMLDivElement | null>(null);
  const keepRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    keepRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onDecline(); // Escape = keep going, always.
      return;
    }
    if (event.key === "Enter") {
      // Enter selects the focused button — made explicit (and the native
      // duplicate suppressed) so activation is deterministic everywhere.
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement && ref.current?.contains(el)) {
        event.preventDefault();
        el.click();
      }
      return;
    }
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "Tab") && ref.current) {
      const focusables = Array.from(ref.current.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
      if (focusables.length === 0) return;
      event.preventDefault();
      const idx = focusables.indexOf(document.activeElement as HTMLButtonElement);
      const dir = event.key === "ArrowLeft" || (event.key === "Tab" && event.shiftKey) ? -1 : 1;
      focusables[(idx + dir + focusables.length) % focusables.length]?.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-slate-900/40 px-4">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="break-offer-title"
        aria-describedby="break-offer-body"
        onKeyDown={onKeyDown}
        className="w-full max-w-sm rounded-card border border-subtle bg-card px-6 py-7 text-center shadow-card motion-safe:animate-pop-in"
      >
        <div className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-surface" aria-hidden>
          <Cloud className="size-7" />
        </div>
        <h2 id="break-offer-title" className="font-heading text-xl font-bold text-ink">
          {t("breakOfferTitle")}
        </h2>
        <p id="break-offer-body" className="mx-auto mt-2 max-w-sm text-sm font-semibold leading-relaxed text-muted">
          {td03("breakOffer.voluntary")}
        </p>
        <div className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onAccept}
            className={cn(
              "min-h-[48px] rounded-pill bg-gradient-primary px-6 font-heading font-semibold text-white shadow-purple",
              FOCUS_RING,
              "focus-visible:ring-primary",
            )}
          >
            {t("breakOfferYes")}
          </button>
          <button
            ref={keepRef}
            type="button"
            onClick={onDecline}
            className={cn(
              "min-h-[48px] rounded-pill border border-subtle bg-card px-6 font-body font-extrabold text-muted-strong hover:bg-surface",
              FOCUS_RING,
              "focus-visible:ring-primary",
            )}
          >
            {t("breakOfferKeep")}
          </button>
        </div>
      </div>
    </div>
  );
}
