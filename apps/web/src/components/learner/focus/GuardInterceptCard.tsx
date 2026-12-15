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
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
import { cn } from "@/lib/cn";

const LEARNER_ACCESS_ROOT_SELECTOR =
  "[data-learner-lesson-shell], [data-learner-studio-surface], [data-learner-shell]";

function resolvePortalContainer(anchor: HTMLElement | null): HTMLElement {
  const nearest = anchor?.closest<HTMLElement>(LEARNER_ACCESS_ROOT_SELECTOR);
  if (nearest) return nearest;
  return document.querySelector<HTMLElement>(LEARNER_ACCESS_ROOT_SELECTOR) ?? document.body;
}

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
  onAskUnlock?: () => Promise<{
    notified: boolean;
    throttled: boolean;
    releaseRequestedAt?: string | null;
  } | null>;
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
  const anchorRef = React.useRef<HTMLSpanElement>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const [askedAdult, setAskedAdult] = React.useState(false);
  const [unlockFailed, setUnlockFailed] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [portalContainer, setPortalContainer] = React.useState<HTMLElement | null>(null);
  const titleId = React.useId();
  const bodyId = React.useId();

  React.useEffect(() => {
    setMounted(true);
    setPortalContainer(resolvePortalContainer(anchorRef.current));
  }, []);

  React.useEffect(() => {
    if (open) {
      setPortalContainer(resolvePortalContainer(anchorRef.current));
    } else {
      setAskedAdult(false);
      setUnlockFailed(false);
      setPending(false);
    }
  }, [open]);

  const handleAskUnlock = React.useCallback(async () => {
    if (pending) return;
    setPending(true);
    setUnlockFailed(false);
    try {
      const result = await onAskUnlock?.();
      // Finding 38: the server records releaseRequestedAt before queueing
      // notifications; treat any recorded request (or notified/throttled) as
      // recorded success and show failure only when none of those hold.
      const recorded = Boolean(
        result && (result.releaseRequestedAt || result.notified || result.throttled),
      );
      setAskedAdult(recorded);
      setUnlockFailed(!recorded);
    } catch {
      setAskedAdult(false);
      setUnlockFailed(true);
    } finally {
      setPending(false);
    }
  }, [onAskUnlock, pending]);

  const handleAskAdult = React.useCallback(() => {
    setAskedAdult(true);
    onAskAdult?.();
  }, [onAskAdult]);

  const handleSaveExit = React.useCallback(async () => {
    if (pending) return;
    setPending(true);
    try {
      await onSaveExit?.();
    } finally {
      setPending(false);
    }
  }, [onSaveExit, pending]);

  const visible = open && mounted;
  const keepGoingTarget = useLearnerAccessTarget("focus-guard-keep-going", t("keepGoing"), onKeepGoing, visible);
  const askUnlockTarget = useLearnerAccessTarget(
    "focus-guard-ask-unlock",
    t("askUnlock"),
    () => {
      void handleAskUnlock();
    },
    visible && mode === "strict" && !pending,
  );
  const askAdultTarget = useLearnerAccessTarget(
    "focus-guard-ask-adult",
    t("askAdult"),
    handleAskAdult,
    visible && mode !== "strict",
  );
  const saveExitTarget = useLearnerAccessTarget(
    "focus-guard-save-exit",
    t("saveExit"),
    () => {
      void handleSaveExit();
    },
    visible && mode === "save_and_exit" && !pending,
  );

  // Audit F11: the shared overlay contract — focus moves INTO the dialog
  // (heading first, so screen readers hear the message before "Keep going"),
  // Tab is contained, the page behind goes inert, Escape keeps the session,
  // and focus RETURNS to the opener when the card closes. The trap wraps the
  // whole portal layer so the keep-going backdrop stays clickable.
  const trapRef = useFocusTrap<HTMLDivElement>({
    active: visible,
    onClose: onKeepGoing,
    initialFocus: headingRef,
  });

  return (
    <>
      <span ref={anchorRef} hidden aria-hidden="true" />
      {visible && portalContainer
        ? createPortal(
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
                    ref={keepGoingTarget.ref}
                    data-testid="focus-guard-keep-going"
                    data-aac-highlighted={keepGoingTarget.isHighlighted ? "true" : undefined}
                    type="button"
                    onClick={onKeepGoing}
                    className={cn(
                      "min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg bg-primary px-3 py-2 font-heading text-lg font-bold text-white shadow-purple hover:brightness-105 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2",
                      keepGoingTarget.isHighlighted && "ring-[3px] ring-focus ring-offset-2",
                    )}
                  >
                    {t("keepGoing")}
                  </button>
                  {mode === "strict" ? (
                    <button
                      ref={askUnlockTarget.ref}
                      type="button"
                      data-testid="focus-guard-ask-unlock"
                      data-aac-highlighted={askUnlockTarget.isHighlighted ? "true" : undefined}
                      disabled={pending}
                      onClick={() => void handleAskUnlock()}
                      className={cn(
                        "min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg border-[1.5px] border-primary/40 bg-card px-3 py-2 font-heading text-lg font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-60",
                        askUnlockTarget.isHighlighted && "ring-[3px] ring-focus ring-offset-2",
                      )}
                    >
                      {t("askUnlock")}
                    </button>
                  ) : (
                    <button
                      ref={askAdultTarget.ref}
                      type="button"
                      onClick={handleAskAdult}
                      data-testid="focus-guard-ask-adult"
                      data-aac-highlighted={askAdultTarget.isHighlighted ? "true" : undefined}
                      className={cn(
                        "min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg border-[1.5px] border-primary/40 bg-card px-3 py-2 font-heading text-lg font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2",
                        askAdultTarget.isHighlighted && "ring-[3px] ring-focus ring-offset-2",
                      )}
                    >
                      {t("askAdult")}
                    </button>
                  )}
                  {mode === "save_and_exit" ? (
                    <button
                      ref={saveExitTarget.ref}
                      type="button"
                      data-testid="focus-guard-save-exit"
                      data-aac-highlighted={saveExitTarget.isHighlighted ? "true" : undefined}
                      disabled={pending}
                      onClick={() => void handleSaveExit()}
                      className={cn(
                        "min-h-[max(64px,var(--learner-min-target,0px))] rounded-lg border border-default bg-card px-3 py-2 font-heading text-lg font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-60",
                        saveExitTarget.isHighlighted && "ring-[3px] ring-focus ring-offset-2",
                      )}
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
            portalContainer,
          )
        : null}
    </>
  );
}
