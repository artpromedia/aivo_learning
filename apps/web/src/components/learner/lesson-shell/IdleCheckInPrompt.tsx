"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@aivo/overlay-kit";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
import { cn } from "@/lib/cn";
import {
  formatDeliveredToNames,
  notifyMyAdult,
  type AdultNotifyOutcome,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import { FOCUS_RING } from "./identity";

/** Default wait before escalating an unanswered idle check-in when checkWhenUnresponsive is enabled. */
export const DEFAULT_UNRESPONSIVE_TIMEOUT_MS = 60_000;

export interface IdleCheckInPromptProps {
  open: boolean;
  learnerId: string;
  /** HM2 / AG15: when true, an unanswered check-in sends an `unresponsive` AdultAlert. */
  checkWhenUnresponsive?: boolean;
  /** Override response timeout in ms (defaults to 60s). */
  responseTimeoutMs?: number;
  onYes: () => void;
  onBreak: () => void;
  onHelp: () => void;
  onUnresponsiveAlertSent?: (outcome: AdultNotifyOutcome) => void;
}

/**
 * Reusable idle check-in dialog shared between AG15 (lesson idle) and AG7 (focus/calm).
 *
 * Asks "Are you OK?" with large, switch/eye-gaze/head-pointer accessible
 * "Yes", "I need a break", and "I need help" buttons. Traps focus, focuses the
 * primary action on open, and closes on Escape. When the learner's profile
 * requests `checkWhenUnresponsive` and no answer arrives before
 * `responseTimeoutMs`, sends an `unresponsive` AdultAlert via `notifyMyAdult`.
 */
export function IdleCheckInPrompt({
  open,
  learnerId,
  checkWhenUnresponsive = false,
  responseTimeoutMs = DEFAULT_UNRESPONSIVE_TIMEOUT_MS,
  onYes,
  onBreak,
  onHelp,
  onUnresponsiveAlertSent,
}: IdleCheckInPromptProps) {
  const t = useTranslations("learner.lesson.idleCheckIn");
  const tCalm = useTranslations("learner.calm");

  const [alertState, setAlertState] = React.useState<"idle" | "sending" | "sent" | "queued" | "no_adult" | "failed">("idle");
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentForCycleRef = React.useRef(false);
  const onAlertRef = React.useRef(onUnresponsiveAlertSent);
  onAlertRef.current = onUnresponsiveAlertSent;
  const yesButtonElRef = React.useRef<HTMLButtonElement | null>(null);

  const clearTimer = React.useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    if (!open) {
      clearTimer();
      sentForCycleRef.current = false;
      setAlertState("idle");
      setDeliveredTo([]);
      return;
    }
    if (!checkWhenUnresponsive || sentForCycleRef.current) return;

    let live = true;
    const ms = Math.max(0, responseTimeoutMs);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (!live || sentForCycleRef.current) return;
      sentForCycleRef.current = true;
      setAlertState("sending");
      void notifyMyAdult({ learnerId, reason: "unresponsive" })
        .then((outcome) => {
          if (!live) return;
          if (outcome.delivery === "sent") {
            setAlertState("sent");
            setDeliveredTo(outcome.deliveredTo ?? []);
          } else {
            setAlertState(outcome.delivery);
            setDeliveredTo([]);
          }
          onAlertRef.current?.(outcome);
        })
        .catch(() => {
          if (!live) return;
          setAlertState("failed");
          setDeliveredTo([]);
        });
    }, ms);

    return () => {
      live = false;
      clearTimer();
    };
  }, [open, checkWhenUnresponsive, learnerId, responseTimeoutMs, clearTimer]);

  const handleYes = React.useCallback(() => {
    clearTimer();
    onYes();
  }, [clearTimer, onYes]);

  const handleBreak = React.useCallback(() => {
    clearTimer();
    onBreak();
  }, [clearTimer, onBreak]);

  const handleHelp = React.useCallback(() => {
    clearTimer();
    onHelp();
  }, [clearTimer, onHelp]);

  const dialogRef = useFocusTrap<HTMLDivElement>({ active: open, onClose: handleYes });

  React.useEffect(() => {
    if (!open) return;
    yesButtonElRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleYes();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleYes]);

  const yesTarget = useLearnerAccessTarget("idle-checkin-yes", t("yes"), handleYes, open);
  const breakTarget = useLearnerAccessTarget("idle-checkin-break", t("needBreak"), handleBreak, open);
  const helpTarget = useLearnerAccessTarget("idle-checkin-help", t("needHelp"), handleHelp, open);

  const setYesRef = React.useCallback(
    (el: HTMLButtonElement | null) => {
      yesButtonElRef.current = el;
      yesTarget.ref(el);
    },
    [yesTarget],
  );

  if (!open) return null;

  const names =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => tCalm(`adult.roles.${role}`))
      : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="idle-checkin-title"
      data-testid="idle-check-in-prompt"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md space-y-4 rounded-xl border border-default bg-card p-6 shadow-lg"
      >
        <div className="space-y-1 text-center">
          <h2 id="idle-checkin-title" className="font-heading text-xl font-bold text-ink">
            {t("title")}
          </h2>
          <p className="text-sm text-ink-soft">{t("body")}</p>
        </div>

        <div className="flex flex-col gap-3">
          <button
            ref={setYesRef}
            type="button"
            data-testid="idle-checkin-yes"
            data-aac-highlighted={yesTarget.isHighlighted ? "true" : undefined}
            onClick={handleYes}
            className={cn(
              "min-h-[56px] w-full rounded-lg bg-action px-5 py-3 text-base font-bold text-on-accent hover:opacity-95",
              FOCUS_RING,
              yesTarget.isHighlighted && "ring-[3px] ring-offset-2",
            )}
          >
            {t("yes")}
          </button>

          <button
            ref={breakTarget.ref}
            type="button"
            data-testid="idle-checkin-break"
            data-aac-highlighted={breakTarget.isHighlighted ? "true" : undefined}
            onClick={handleBreak}
            className={cn(
              "min-h-[56px] w-full rounded-lg border-2 border-default bg-surface px-5 py-3 text-base font-bold text-ink hover:bg-card",
              FOCUS_RING,
              breakTarget.isHighlighted && "ring-[3px] ring-offset-2",
            )}
          >
            {t("needBreak")}
          </button>

          <button
            ref={helpTarget.ref}
            type="button"
            data-testid="idle-checkin-help"
            onClick={handleHelp}
            className={cn(
              "min-h-[56px] w-full rounded-lg border-2 border-default bg-surface px-5 py-3 text-base font-bold text-ink hover:bg-card",
              FOCUS_RING,
              helpTarget.isHighlighted && "ring-[3px] ring-offset-2",
            )}
          >
            {t("needHelp")}
          </button>
        </div>

        {alertState !== "idle" && (
          <p
            role="status"
            aria-live="polite"
            data-testid="idle-checkin-alert-status"
            className="rounded-lg border border-default bg-surface px-3 py-2 text-center text-sm text-ink"
          >
            {alertState === "sending"
              ? t("notifyingAdult")
              : alertState === "sent"
                ? names
                  ? t("adultNotifiedNames", { names })
                  : t("adultNotified")
                : alertState === "queued"
                  ? tCalm("adult.queuedWaiting")
                  : alertState === "no_adult"
                    ? tCalm("adult.noAdult")
                    : tCalm("adult.failed")}
          </p>
        )}
      </div>
    </div>
  );
}
