"use client";

/**
 * EmergencyAssist: the one control that is never taken away (design board 3g,
 * bottom banner). It is pinned in EVERY focus state, it works offline, and it
 * NEVER asks why.
 *
 * The rules this component exists to keep:
 *
 *  1. NEVER GATED. No setting, no profile, no focus state and no failed read
 *     can remove it or disable it. The button carries no `disabled` attribute
 *     in any state, including while a send is in flight.
 *  2. NEVER ASKS WHY. One press, one message. There is no reason picker, no
 *     free-text box and no confirmation step, and the wire has no field a
 *     learner's words could travel in.
 *  3. THE EVENT ALWAYS FIRES. `emergency_assist_used` is recorded before any
 *     network work, through the learner-analytics offline queue, so a tap made
 *     with no connection is still a real recorded request. When the press
 *     happened inside a lesson, the shell event goes through the DURABLE
 *     outbox for the same reason.
 *  4. NOTHING IS FAKED. "Sent" appears only when family-svc answered with a
 *     real notification id. Offline and failure are described as what they
 *     are, and a queued message is never called a sent one.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { sendLessonShellEventDurable } from "@/lib/api/lesson-shell";
import {
  flushAdultNotifyQueue,
  formatDeliveredToNames,
  notifyMyAdult,
  pendingAdultNotifies,
  type AdultNotifyDelivery,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import type { LearnerFocusScope, LearnerFocusState } from "@/lib/focus/guard";
import { cn } from "@/lib/cn";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

export type EmergencyAssistPlacement = "pinned" | "inline";

export interface EmergencyAssistProps {
  learnerId: string;
  /**
   * The lesson-shell session this press happened inside, when there is one.
   * Absent is normal: emergency help is not a lesson feature.
   */
  sessionId?: string | null;
  /** "pinned" (default) parks it in the corner of the surface; "inline" sits in flow. */
  placement?: EmergencyAssistPlacement;
  /** The focus state it was pressed in. Telemetry only, never shown as a reason. */
  focusState?: LearnerFocusState | null;
  /** The verified scope at press time. Telemetry only. */
  scope?: LearnerFocusScope | null;
  /** Focus cards separate the Calm corner from the notification action. */
  showCalmCorner?: boolean;
  /** The lesson shell owns navigation and records its own help event. */
  onEmergencyAssist?: () => void;
  className?: string;
}

type AssistState = "idle" | "sending" | AdultNotifyDelivery;

/** Retry-safe id for the durable shell event. */
function newClientEventId(): string {
  try {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (typeof c?.randomUUID === "function") return c.randomUUID();
  } catch {
    /* fall through to the arithmetic id */
  }
  return `evt-${Date.now().toString(36)}-${Math.floor(Math.random() * 100000)}`;
}

function isOnline(): boolean {
  try {
    if (typeof navigator === "undefined") return true;
    return navigator.onLine !== false;
  } catch {
    return true;
  }
}

export function EmergencyAssist({
  learnerId,
  sessionId,
  placement = "pinned",
  focusState,
  scope,
  showCalmCorner = false,
  onEmergencyAssist,
  className,
}: EmergencyAssistProps) {
  const t = useTranslations("learner.focus");
  const tCalm = useTranslations("learner.calm");
  const tHome = useTranslations("learner.home");
  const calmLabel = React.useId();
  const calmDescription = React.useId();
  const [state, setState] = React.useState<AssistState>("idle");
  const [offline, setOffline] = React.useState(false);
  const [pending, setPending] = React.useState(0);
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const sendingRef = React.useRef(false);

  // What is genuinely still waiting to send, on this device. Reconnecting
  // drains it; nothing here claims delivery on its own.
  React.useEffect(() => {
    let live = true;
    const sync = () => {
      if (live) setPending(pendingAdultNotifies(learnerId).length);
    };
    sync();
    const onOnline = () => {
      void flushAdultNotifyQueue(learnerId).then(sync).catch(sync);
    };
    window.addEventListener("online", onOnline);
    return () => {
      live = false;
      window.removeEventListener("online", onOnline);
    };
  }, [learnerId]);

  const recordHelp = React.useCallback(() => {
    // The record of the ask is made FIRST and unconditionally: it does not
    // wait for the network, and it does not care whether an adult exists.
    trackLearnerEvent("emergency_assist_used", {
      state: isOnline() ? "online" : "offline",
      ...(scope ? { scope } : {}),
    });
    if (sessionId) {
      void sendLessonShellEventDurable(sessionId, {
        eventType: "emergency_assist_used",
        clientEventId: newClientEventId(),
      }).catch(() => {
        /* the durable outbox already owns the retry */
      });
    }
  }, [scope, sessionId]);

  const press = React.useCallback(() => {
    recordHelp();
    if (sendingRef.current) return;
    if (!learnerId) {
      // Nobody to attribute the message to, so nothing is sent and nothing
      // claims to have been. The ask above was still recorded.
      setDeliveredTo([]);
      setState("failed");
      return;
    }
    sendingRef.current = true;
    setDeliveredTo([]);
    setState("sending");
    void notifyMyAdult({ learnerId, reason: "get_my_adult" })
      .then((outcome) => {
        sendingRef.current = false;
        setOffline(outcome.offline);
        setPending(outcome.pending);
        setDeliveredTo(outcome.deliveredTo ?? []);
        setState(outcome.delivery);
        trackLearnerEvent("adult_rescue_requested", {
          reason: "get_my_adult",
          // "no adult on file" delivered nothing, which is what failed means
          // in this closed set; the learner is told the precise reason on
          // screen, where there is room to say it kindly.
          delivery: outcome.delivery === "no_adult" ? "failed" : outcome.delivery,
        });
      })
      .catch(() => {
        sendingRef.current = false;
        setDeliveredTo([]);
        setState("failed");
      });
  }, [learnerId, recordHelp]);

  // "Try again" only where trying again is a real option. With no adult on
  // file a replay gets the same answer, so the button keeps its plain word.
  const retryWord = state === "failed" || state === "queued";
  const recipientNames =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => tCalm(`adult.roles.${role}`))
      : "";

  const calmLinkRef = React.useRef<HTMLAnchorElement | null>(null);
  const activateCalm = React.useCallback(() => {
    if (onEmergencyAssist) {
      onEmergencyAssist();
      return;
    }
    recordHelp();
    calmLinkRef.current?.click();
  }, [onEmergencyAssist, recordHelp]);

  const accessScopeId = React.useId();
  const calmTarget = useLearnerAccessTarget(
    `focus-emergency-calm-${accessScopeId}`,
    t("emergency"),
    activateCalm,
    showCalmCorner,
  );
  const adultTarget = useLearnerAccessTarget(
    `focus-emergency-adult-${accessScopeId}`,
    showCalmCorner ? tCalm("tools.getMyAdult.label") : retryWord ? t("assist.tryAgain") : t("emergency"),
    press,
    true,
  );

  const setCalmLinkRef = React.useCallback(
    (el: HTMLAnchorElement | null) => {
      calmLinkRef.current = el;
      calmTarget.ref(el);
    },
    [calmTarget],
  );

  const calmProps = {
    "data-testid": "focus-calm-corner",
    "data-aac-highlighted": calmTarget.isHighlighted ? "true" : undefined,
    "aria-labelledby": calmLabel,
    "aria-describedby": calmDescription,
    className: cn(
      "flex min-h-[max(64px,var(--learner-min-target,0px))] w-full items-center justify-center gap-2 rounded-lg border border-default bg-card px-3 py-2 text-lg font-bold text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2",
      calmTarget.isHighlighted && "ring-[3px] ring-focus ring-offset-2",
    ),
  };
  const calmContents = showCalmCorner ? (
    <>
      <LearnerUiIcon name="waves" className="size-6 shrink-0" />
      <span className="min-w-0">
        <span id={calmLabel} className="block">{t("emergency")}</span>
        <span id={calmDescription} className="block font-normal">{tHome("calmCorner")}</span>
      </span>
    </>
  ) : null;

  return (
    <div
      data-testid="emergency-assist"
      data-placement={placement}
      // The state it is standing by in. A hook for the acceptance checks that
      // it really is present in all eight; never rendered as words.
      data-focus-state={focusState ?? "unknown"}
      className={cn(
        placement === "pinned"
          ? "pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-end p-3 sm:p-4"
          : "w-full",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-auto min-w-0 w-full max-w-[24rem] rounded-lg p-2.5 [overflow-wrap:anywhere]",
          placement === "pinned" ? "border shadow-modal" : "border",
        )}
        style={{
          background: "var(--state-recovery-bg)",
          borderColor: "var(--state-recovery-fg)",
        }}
      >
        {showCalmCorner && (
          onEmergencyAssist ? (
            <button ref={calmTarget.ref} {...calmProps} type="button" onClick={onEmergencyAssist}>{calmContents}</button>
          ) : (
            <Link ref={setCalmLinkRef} {...calmProps} href="/learner/calm" prefetch={false} onClick={recordHelp}>{calmContents}</Link>
          )
        )}
        {/* No `disabled`, in any state: the way to a grown-up is never closed. */}
        <button
          ref={adultTarget.ref}
          type="button"
          onClick={press}
          aria-busy={state === "sending"}
          data-testid="emergency-assist-button"
          data-aac-highlighted={adultTarget.isHighlighted ? "true" : undefined}
          className={cn(
            "inline-flex min-h-[max(64px,var(--learner-min-target,0px))] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 font-heading text-lg font-bold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2",
            adultTarget.isHighlighted && "ring-[3px] ring-focus ring-offset-2",
          )}
          style={{ color: "var(--state-recovery-fg)" }}
        >
          <LearnerUiIcon name={showCalmCorner ? "user" : "lifeBuoy"} className="size-6 shrink-0" />
          <span className="min-w-0">
            {showCalmCorner ? tCalm("tools.getMyAdult.label") : retryWord ? t("assist.tryAgain") : t("emergency")}
          </span>
        </button>
        <p className="mt-1 px-2 text-center text-lg font-semibold" style={{ color: "var(--state-recovery-fg)" }}>
          {t("assist.hint")}
        </p>
        <div
          role="status"
          aria-live="polite"
          data-testid="emergency-assist-status"
          data-state={state}
          className="px-2 text-center text-lg font-bold"
          style={{ color: "var(--state-recovery-fg)" }}
        >
          {state === "sending" ? <p>{t("assist.sending")}</p> : null}
          {state === "sent" ? (
            <>
              <p>{t("assist.sent")}</p>
              {recipientNames ? (
                <p data-testid="emergency-assist-delivered-to" className="mt-0.5">
                  {t("assist.sentTo", { recipients: recipientNames })}
                </p>
              ) : null}
            </>
          ) : null}
          {state === "queued" ? (
            <p>{offline ? t("assist.queuedOffline") : t("assist.queuedNotSeen")}</p>
          ) : null}
          {state === "no_adult" ? <p>{t("assist.noAdult")}</p> : null}
          {state === "failed" ? <p>{t("assist.failed")}</p> : null}
          {state !== "queued" && pending > 0 ? <p>{t("assist.queuedNotSeen")}</p> : null}
        </div>
      </div>
    </div>
  );
}
