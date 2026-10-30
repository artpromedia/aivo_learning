"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import type { BreakSync } from "@/lib/lesson-shell/redteamD03/engagementRecord";

export interface BreakOverlayProps {
  onResume: () => void;
  onEndSave: () => void;
  saving?: boolean;
  returnPoint?: { stepNumber: number; totalSteps: number } | null;
  breakSync?: BreakSync;
  saveNotice?: string | null;
}

/**
 * Timer-free break screen (state 13). The breathing circle animates on an
 * 8s cycle only when motion is allowed; Esc RESUMES (never ends). Focus is
 * trapped inside the overlay while it is open.
 */
export function BreakOverlay({ onResume, onEndSave, saving, returnPoint, breakSync, saveNotice }: BreakOverlayProps) {
  const t = useTranslations("learner.lesson");
  const td03 = useTranslations("redteamD03");
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onResume(); // Esc = resume, never end (specs/04 §2).
      return;
    }
    if (event.key === "Tab" && ref.current) {
      const focusables = ref.current.querySelectorAll<HTMLElement>("button:not([disabled])");
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t("breakTitle")}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 overflow-y-auto bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)] px-6 py-10 outline-none"
    >
      {/* Keyframes exist only when motion is allowed → static under reduced motion. */}
      <style>{`@media (prefers-reduced-motion: no-preference){@keyframes lessonShellBreathe{0%,100%{transform:scale(1)}50%{transform:scale(1.22)}}}`}</style>
      <img src="/assets/cloud-coach.png" alt="" aria-hidden className="h-20 w-auto motion-safe:animate-floaty" />
      <div
        className="grid size-44 place-items-center rounded-full border border-white/80 bg-white/70 shadow-card"
        style={{ animation: "lessonShellBreathe 8s ease-in-out infinite" }}
      >
        <div className="text-center">
          <div className="text-[15px] font-extrabold text-primary-dark">{t("breakIn")}</div>
          <div className="mt-1 text-[13px] font-bold text-muted">{t("breakOut")}</div>
        </div>
      </div>
      <div className="text-center">
        <h2 className="font-heading text-2xl font-bold text-ink">{t("breakTitle")}</h2>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] font-semibold leading-relaxed text-muted">{t("breakBody")}</p>
        <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] font-semibold text-muted">{td03("break.noProgressLost")}</p>
        {returnPoint && (
          <p className="mx-auto mt-1 max-w-sm text-[12.5px] font-bold text-muted-faint">
            {td03("break.returnPoint", { step: returnPoint.stepNumber, total: returnPoint.totalSteps })}
          </p>
        )}
        {saveNotice && <p role="status" className="mx-auto mt-2 max-w-sm text-sm font-bold text-orange-900">{saveNotice}</p>}
        {breakSync === "queued" ? (
          <p role="status" className="mx-auto mt-1.5 max-w-sm text-[12.5px] font-bold text-muted-faint">
            {td03("break.queued")}
          </p>
        ) : breakSync === "failed" ? (
          <p role="status" className="mx-auto mt-1.5 max-w-sm text-[12.5px] font-bold text-muted-faint">
            {td03("break.failed")}
          </p>
        ) : (
          <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] font-bold text-muted-faint">{t("breakSaved")}</p>
        )}
      </div>
      <div className="flex flex-col items-center gap-2.5 sm:flex-row">
        <Button variant="primary" onClick={onResume} disabled={saving} data-testid="lesson-break-resume">
          {t("breakResume")}
        </Button>
        <Button variant="ghost" onClick={onEndSave} loading={saving}>
          {t("breakEndSave")}
        </Button>
      </div>
    </div>
  );
}
