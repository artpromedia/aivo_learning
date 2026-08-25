"use client";

/**
 * W3 §5.14 — the homework break screen: zero-pressure, timer-free. Same
 * mechanics as the lesson shell's BreakOverlay (focus trap, Esc RESUMES —
 * never ends, breathing animation only when motion is allowed) with the
 * homework design's teal palette and honest copy ("your homework will wait"
 * — no saved-state claim this screen can't back).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "@/components/learner/lesson-shell/identity";

export interface HomeworkBreakOverlayProps {
  onResume: () => void;
  /** "Stop for today" → the save & exit screen. */
  onStop: () => void;
}

export function HomeworkBreakOverlay({ onResume, onStop }: HomeworkBreakOverlayProps) {
  const t = useTranslations("homeworkHelper.breakScreen");
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onResume(); // Esc = resume, never end.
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
      aria-label={t("title")}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-testid="homework-break"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-5 overflow-y-auto px-6 py-10 outline-none"
      style={{ background: "linear-gradient(160deg,#EBF7F8,#F5F3FF)" }}
    >
      {/* Keyframes exist only when motion is allowed → static otherwise. */}
      <style>{`@media (prefers-reduced-motion: no-preference){@keyframes homeworkBreathe{0%,100%{transform:scale(1)}50%{transform:scale(1.2)}}}`}</style>
      <div
        aria-hidden
        className="grid size-[130px] place-items-center rounded-full"
        style={{
          background: "radial-gradient(circle at 35% 30%, #FFFFFF, #BFE3E8)",
          boxShadow: "0 16px 40px rgba(14,116,144,0.25)",
          animation: "homeworkBreathe 8s ease-in-out infinite",
        }}
      >
        <div className="text-center">
          <div className="text-[13px] font-extrabold" style={{ color: "#0E7490" }}>{t("breatheIn")}</div>
          <div className="mt-0.5 text-[12px] font-bold" style={{ color: "#155E75" }}>{t("breatheOut")}</div>
        </div>
      </div>
      <div className="max-w-[400px] text-center">
        <h2 className="font-heading text-[26px] font-semibold" style={{ color: "#0E7490" }}>
          {t("title")}
        </h2>
        <p className="mt-2 text-[15px] font-semibold leading-[1.6]" style={{ color: "#155E75" }}>
          {t("body")}
        </p>
      </div>
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className={cn("inline-flex min-h-[52px] items-center rounded-pill px-7 font-heading text-[16px] font-semibold text-white", FOCUS_RING)}
          style={{ background: "#0891B2" }}
        >
          {t("back")}
        </button>
        <button
          type="button"
          onClick={onStop}
          className={cn("inline-flex min-h-12 items-center rounded-pill bg-white px-6 text-[13.5px] font-extrabold", FOCUS_RING)}
          style={{ border: "1.5px solid #BFE3E8", color: "#0E7490" }}
        >
          {t("stop")}
        </button>
      </div>
    </div>
  );
}
