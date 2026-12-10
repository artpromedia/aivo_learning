"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  flushAdultNotifyQueue,
  formatDeliveredToNames,
  notifyMyAdult,
  pendingAdultNotifies,
  type AdultNotifyDelivery,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import { ToolPanel } from "./ToolPanel";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

/**
 * Get my adult (design handoff D5, boards 3b and 3f).
 *
 * The one control on this surface that reaches a person. It is never gated,
 * never asks why, and never says a thing that is not true.
 *
 * Four honest endings, and no fifth:
 *
 *   sent      the service answered with a real notification id. ONLY then does
 *             the screen say an adult has the message.
 *   queued    the device is offline, or the service could not be reached. The
 *             message is held on the device and the screen says, in those
 *             words, that it has not been seen by anybody yet. It replays on
 *             the next `online` event and on the next visit.
 *   no_adult  the service answered 409 no_adult_to_notify: there is no grown-up
 *             on this account, so nobody would ever receive this. That is
 *             surfaced as its own state with a real next step, never swallowed
 *             into a spinner and never dressed up as a send.
 *   failed    a refusal a replay cannot fix. The learner can try again by hand.
 *
 * There is deliberately no optimistic state. A tap does not paint "sent" and
 * then quietly correct itself, because the whole point of the button is that
 * the learner can believe what it tells them.
 */
export interface GetMyAdultProps {
  learnerId: string;
  onDone: () => void;
  /** Render without the tool frame, for the AAC board's inline use. */
  bare?: boolean;
  /**
   * Send once on mount. The AAC board's red cell passes this: board 3f says
   * that cell messages an adult right away, so pressing it IS the ask, and
   * making the learner confirm a second time would be a gate.
   */
  autoSend?: boolean;
}

type AdultState = "idle" | "sending" | AdultNotifyDelivery;

export function GetMyAdult({ learnerId, onDone, bare, autoSend }: GetMyAdultProps) {
  const t = useTranslations("learner.calm");
  const [state, setState] = React.useState<AdultState>("idle");
  const [offline, setOffline] = React.useState(false);
  const [pending, setPending] = React.useState(0);
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);

  // Anything already waiting from an earlier visit gets one more try as soon
  // as this surface opens, and the count shown is the real queue length.
  React.useEffect(() => {
    let live = true;
    const sync = () => {
      if (live) setPending(pendingAdultNotifies(learnerId).length);
    };
    sync();
    void flushAdultNotifyQueue(learnerId).then(sync).catch(sync);
    const onOnline = () => {
      void flushAdultNotifyQueue(learnerId).then(sync).catch(sync);
    };
    window.addEventListener("online", onOnline);
    return () => {
      live = false;
      window.removeEventListener("online", onOnline);
    };
  }, [learnerId]);

  const send = React.useCallback(async () => {
    if (state === "sending") return;
    setState("sending");
    setDeliveredTo([]);
    const outcome = await notifyMyAdult({ learnerId, reason: "get_my_adult" });
    setOffline(outcome.offline);
    setPending(outcome.pending);
    setDeliveredTo(outcome.deliveredTo ?? []);
    setState(outcome.delivery);
    trackLearnerEvent("adult_rescue_requested", {
      reason: "get_my_adult",
      delivery: outcome.delivery === "no_adult" ? "failed" : outcome.delivery,
      ...(outcome.delivery === "no_adult" ? { state: "unavailable" } : {}),
    });
  }, [learnerId, state]);

  // One send per mount, guarded by a ref so a re-run of the effect (React
  // development double-invoke) cannot put two rows in an adult's inbox.
  const autoSentRef = React.useRef(false);
  React.useEffect(() => {
    if (!autoSend || autoSentRef.current) return;
    autoSentRef.current = true;
    void send();
    // `send` is stable enough for this one-shot; the ref is the real guard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSend]);

  // The button word changes with the state. The CONTROL never does: it is
  // enabled in every state, including while a send is in flight, so a learner
  // is never left tapping something that has stopped responding.
  const retrying = state === "failed" || state === "queued";
  const recipientNames =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => t(`adult.roles.${role}`))
      : "";

  const adultBtnAccess = useLearnerAccessTarget(
    "calm-get-my-adult",
    retrying ? t("adult.tryAgain") : t("adult.button"),
    () => void send(),
    true,
  );

  const body = (
    <div className="text-center">
      <p className="mx-auto max-w-[420px] text-base font-semibold text-muted">
        {t("adult.body")}
      </p>

      <button
        ref={adultBtnAccess.ref}
        type="button"
        onClick={() => void send()}
        aria-busy={state === "sending"}
        data-testid="get-my-adult-button"
        data-aac-highlighted={adultBtnAccess.isHighlighted ? "true" : undefined}
        data-dwell-active={adultBtnAccess.isDwelling ? "true" : undefined}
        className={`mt-5 inline-flex min-h-[56px] w-full max-w-[360px] items-center justify-center gap-2.5 rounded-2xl border-2 border-red-200 bg-red-50 px-7 py-3 font-heading text-lg font-bold text-red-800 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2${
          adultBtnAccess.isHighlighted ? " ring-[3px] ring-red-500 ring-offset-2" : ""
        }`}
      >
      <LearnerUiIcon name="user" className="size-5" />
        {retrying ? t("adult.tryAgain") : t("adult.button")}
      </button>

      {/* The one place delivery is described. Polite, because a jolt is the
          last thing this learner needs, and never more than what happened. */}
      <div
        role="status"
        aria-live="polite"
        data-testid="get-my-adult-status"
        data-state={state}
        className="mx-auto mt-4 max-w-[420px]"
      >
        {state === "sending" ? (
          <p className="text-base font-bold text-muted">{t("adult.sending")}</p>
        ) : null}
        {state === "sent" ? (
          <>
            <p className="text-base font-bold text-emerald-700">{t("adult.sent")}</p>
            {recipientNames ? (
              <p data-testid="get-my-adult-delivered-to" className="mt-1 text-sm font-bold text-emerald-800">
                {t("adult.sentTo", { recipients: recipientNames })}
              </p>
            ) : null}
            <p className="mt-1 text-sm font-semibold text-muted">{t("adult.sentSub")}</p>
          </>
        ) : null}
        {state === "queued" ? (
          <>
            <p className="text-base font-bold text-amber-700">
              {offline ? t("adult.queuedOffline") : t("adult.queuedWaiting")}
            </p>
            <p className="mt-1 text-sm font-semibold text-muted">{t("adult.queuedNotSeen")}</p>
          </>
        ) : null}
        {state === "no_adult" ? (
          <>
            <p className="text-base font-bold text-red-800">{t("adult.noAdult")}</p>
            <p className="mt-1 text-sm font-semibold text-muted">{t("adult.noAdultSub")}</p>
          </>
        ) : null}
        {state === "failed" ? (
          <>
            <p className="text-base font-bold text-red-800">{t("adult.failed")}</p>
            <p className="mt-1 text-sm font-semibold text-muted">{t("adult.failedSub")}</p>
          </>
        ) : null}
        {pending > 0 && state !== "sent" ? (
          <p data-testid="get-my-adult-pending" className="mt-2 text-sm font-bold text-muted-faint">
            {t("adult.pending", { count: pending })}
          </p>
        ) : null}
      </div>

      <p className="mx-auto mt-5 max-w-[420px] text-sm font-bold text-muted-faint">
        {t("adult.alwaysWorks")}
      </p>
    </div>
  );

  if (bare) return body;

  return (
    <ToolPanel title={t("adult.title")} emoji={<LearnerUiIcon name="user" />} doneLabel={t("done")} onDone={onDone}>
      {body}
    </ToolPanel>
  );
}
