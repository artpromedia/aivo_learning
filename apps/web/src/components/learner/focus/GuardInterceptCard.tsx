"use client";

/**
 * GuardInterceptCard: the ONE supportive blocked-navigation card (design
 * board 1i, all 11 blocked targets funnel here). Copy is deliberately warm
 * and non-punitive: "Let's finish or ask an adult before leaving this
 * activity." with separate actions for a nearby grown-up and an adult message.
 *
 * A11y (docs/09): dialog semantics, focus moves to the heading then Keep
 * going; ESC keeps the session (same as Keep going: leaving is never the
 * accidental default); targets ≥ 64px; async status via the polite live
 * region only when the adult-help hint or an unlock result appears.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@aivo/overlay-kit";
import { EmergencyAssist } from "./EmergencyAssist";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";

export interface GuardInterceptCardProps {
  open: boolean;
  learnerId?: string;
  sessionId?: string | null;
  onEmergencyAssist?: () => void;
  mode?: "save_and_exit" | "strict";
  /** Continue the activity (also ESC / backdrop). Never ends the session. */
  onKeepGoing: () => void;
  /**
   * Optional extra handling when the learner asks for an adult (e.g. surface
   * the adult-help tools). The card always reveals its own supportive hint.
   */
  onAskAdult?: () => void;
  onSaveExit?: () => Promise<void> | void;
  onAskUnlock?: () => Promise<{ notified: boolean; throttled: boolean } | null>;
}

export function GuardInterceptCard({
  open,
  learnerId = "",
  sessionId,
  onEmergencyAssist,
  mode = "save_and_exit",
  onKeepGoing,
  onAskAdult,
  onSaveExit,
  onAskUnlock,
}: GuardInterceptCardProps) {
  const t = useTranslations("learner.focus.guard");
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const [askedAdult, setAskedAdult] = React.useState(false);
  const [unlockFailed, setUnlockFailed] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const titleId = React.useId();
  const bodyId = React.useId();

  React.useEffect(() => setMounted(true), []);
  React.useEffect(() => {
    if (!open) {
      setAskedAdult(false);
      setUnlockFailed(false);
      setPending(false);
    }
  }, [open]);

  // Audit F11: the shared overlay contract — focus moves INTO the dialog
  // (heading first, so screen readers hear the message before "Keep going"),
  // Tab is contained, the page behind goes inert, Escape keeps the session,
  // and focus RETURNS to the opener when the card closes. The trap wraps the
  // whole portal layer so the keep-going backdrop stays clickable.
  const trapRef = useFocusTrap<HTMLDivElement>({
    active: open && mounted,
    onClose: onKeepGoing,
    initialFocus: headingRef,
  });

  if (!open || !mounted) return null;

  return createPortal(
    <div ref={trapRef} className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={onKeepGoing}
        className="absolute inset-0 bg-slate-900/45"
      />
      <div
        data-testid="focus-guard-card"
        data-mode={mode}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="relative min-w-0 max-h-[calc(100dvh-2rem)] [overflow-wrap:anywhere] w-full max-w-md overflow-y-auto overscroll-contain rounded-lg border border-subtle bg-card p-4 text-center shadow-modal"
      >
        <LearnerUiIcon name="target" className="mx-auto size-9" />
        <h2
          id={titleId}
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 font-heading text-xl font-bold text-ink outline-none"
        >
          {mode === "strict" ? t("strictTitle") : t("title")}
        </h2>
        <p id={bodyId} className="mx-auto mt-2 max-w-sm text-lg leading-relaxed text-muted">
          {mode === "strict" ? t("strictBody") : t("body")}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2">
          <button
            data-testid="focus-guard-keep-going"
            type="button"
            onClick={onKeepGoing}
            className="min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg bg-primary px-3 py-2 font-heading text-lg font-bold text-white shadow-purple hover:brightness-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            {t("keepGoing")}
          </button>
          {mode === "strict" ? (
            <button
              type="button"
              data-testid="focus-guard-ask-unlock"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                setUnlockFailed(false);
                try {
                  const result = await onAskUnlock?.();
                  setAskedAdult(result != null && (result.notified || result.throttled));
                  setUnlockFailed(!result?.notified && !result?.throttled);
                } catch {
                  setAskedAdult(false);
                  setUnlockFailed(true);
                } finally {
                  setPending(false);
                }
              }}
              className="min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg border-[1.5px] border-primary/40 bg-card px-3 py-2 font-heading text-lg font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {t("askUnlock")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAskedAdult(true);
                onAskAdult?.();
              }}
              data-testid="focus-guard-ask-adult"
              className="min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg border-[1.5px] border-primary/40 bg-card px-3 py-2 font-heading text-lg font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t("askAdult")}
            </button>
          )}
          {mode === "save_and_exit" ? (
            <button
              type="button"
              data-testid="focus-guard-save-exit"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                try {
                  await onSaveExit?.();
                } finally {
                  setPending(false);
                }
              }}
              className="min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg border border-default bg-card px-3 py-2 font-heading text-lg font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {t("saveExit")}
            </button>
          ) : null}
        </div>
        <p role="status" aria-live="polite" className="mt-3 empty:mt-0 text-lg font-bold text-muted">
          {mode === "strict"
            ? askedAdult
              ? t("unlockRequested")
              : unlockFailed
                ? t("unlockFailed")
                : ""
            : askedAdult
              ? t("askAdultHint")
              : ""}
        </p>
        <EmergencyAssist
          key={learnerId}
          learnerId={learnerId}
          sessionId={sessionId}
          showCalmCorner
          onEmergencyAssist={onEmergencyAssist}
          placement="inline"
          className="mt-3 flex justify-center"
        />
      </div>
    </div>,
    document.body,
  );
}
