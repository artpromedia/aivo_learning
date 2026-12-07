"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { useSpeech } from "@/lib/useSpeech";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  formatDeliveredToNames,
  notifyMyAdult,
  type AdultNotifyDelivery,
  type AdultNotifyRecipient,
  type LearnerNotifyReason,
} from "@/lib/api/learner-notify";
import { ToolPanel } from "./ToolPanel";
import { GetMyAdult } from "./GetMyAdult";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

/**
 * The "I need…" board (design handoff D5, board 3f).
 *
 * Eight cells, every one at least 84px tall, every one a real button with a
 * WORD on it. The emoji is decoration: a learner who cannot read the picture
 * still has the label, and a screen reader never announces an icon alone.
 *
 * What a press actually does, honestly:
 *
 *   · It shows the chosen words large on the screen, and speaks them when the
 *     device can speak.
 *   · "A break", "Quiet" and "I feel bad" (AG4 / RS1) also notify the learner's
 *     adults with their closed AdultAlert reason ("break", "quiet",
 *     "i_feel_bad"), rendering the honest delivery status and who was told.
 *   · "Get my adult" is urgent and styled apart: pressing it messages a
 *     trusted adult right away with full retry and offline queue status.
 *   · "I'm okay now" clears the board. It is a way to say the moment passed,
 *     not a confirmation anybody collects.
 *
 * Everything except the adult message works with no network at all.
 */

const NEED_IDS = [
  "a_break",
  "help",
  "bathroom",
  "water",
  "quiet",
  "feel_bad",
  "feel_sick",
  "get_my_adult",
  "im_okay",
] as const;
type NeedId = (typeof NEED_IDS)[number];

/** Low/normal-urgency cells that send an AdultAlert reason (DV1 / AG4 / AG15). */
const NEED_ALERT_REASON: Partial<Record<NeedId, LearnerNotifyReason>> = {
  a_break: "break",
  quiet: "quiet",
  feel_bad: "i_feel_bad",
  feel_sick: "feel_sick",
};

const NEED_EMOJI: Record<NeedId, string> = {
  a_break: "🫧",
  help: "🙋",
  bathroom: "🚻",
  water: "💧",
  quiet: "🔇",
  feel_bad: "🤕",
  feel_sick: "🤒",
  get_my_adult: "🧑‍🏫",
  im_okay: "✅",
};

/** i18n leaf under learner.calm.aac.needs.*, one per cell. */
const NEED_KEY: Record<NeedId, string> = {
  a_break: "aBreak",
  help: "help",
  bathroom: "bathroom",
  water: "water",
  quiet: "quiet",
  feel_bad: "feelBad",
  feel_sick: "feelSick",
  get_my_adult: "getMyAdult",
  im_okay: "imOkay",
};

export interface AacNeedBoardProps {
  learnerId: string;
  onDone: () => void;
}

type NeedAlertState = "idle" | "sending" | AdultNotifyDelivery;

export function AacNeedBoard({ learnerId, onDone }: AacNeedBoardProps) {
  const t = useTranslations("learner.calm");
  const { speak, supported: speechSupported } = useSpeech();
  const [chosen, setChosen] = React.useState<NeedId | null>(null);
  const [alertState, setAlertState] = React.useState<NeedAlertState>("idle");
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const alertSeqRef = React.useRef(0);

  const labelFor = (id: NeedId) => t(`aac.needs.${NEED_KEY[id]}`);

  const choose = (id: NeedId) => {
    alertSeqRef.current += 1;
    const seq = alertSeqRef.current;

    if (id === "im_okay") {
      setChosen(null);
      setAlertState("idle");
      setDeliveredTo([]);
      if (speechSupported) speak(labelFor(id));
      return;
    }
    setChosen(id);
    if (speechSupported) speak(labelFor(id));
    if (id === "get_my_adult") {
      setAlertState("idle");
      setDeliveredTo([]);
      trackLearnerEvent("regulation_selected", { tool: "get_my_adult" });
      return;
    }

    const reason = NEED_ALERT_REASON[id];
    if (!reason) {
      setAlertState("idle");
      setDeliveredTo([]);
      return;
    }

    setAlertState("sending");
    setDeliveredTo([]);
    void notifyMyAdult({ learnerId, reason })
      .then((outcome) => {
        if (alertSeqRef.current !== seq) return;
        setDeliveredTo(outcome.deliveredTo ?? []);
        setAlertState(outcome.delivery);
      })
      .catch(() => {
        if (alertSeqRef.current !== seq) return;
        setDeliveredTo([]);
        setAlertState("failed");
      });
  };

  const recipientNames =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => t(`adult.roles.${role}`))
      : "";

  const cellBase =
    "flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-3 text-center text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

  return (
    <ToolPanel title={t("aac.title")} emoji={<LearnerUiIcon name="language" />} doneLabel={t("done")} onDone={onDone}>
      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label={t("aac.groupAria")}>
        {NEED_IDS.map((id) => {
          const selected = chosen === id;
          const urgent = id === "get_my_adult";
          const className = urgent
            ? `${cellBase} border-red-200 bg-red-50 text-red-800 hover:bg-red-100 focus-visible:ring-red-500`
            : selected
              ? `${cellBase} border-violet-200 bg-brand-wash text-violet-900 focus-visible:ring-primary`
              : `${cellBase} border-subtle bg-white text-ink hover:bg-surface focus-visible:ring-primary`;
          return (
            <AacNeedCell
              key={id}
              id={id}
              label={labelFor(id)}
              emoji={NEED_EMOJI[id]}
              urgent={urgent}
              selected={selected}
              className={className}
              onChoose={() => choose(id)}
            />
          );
        })}
      </div>

      {/* The ask, made big and said out loud. */}
      <p role="status" aria-live="polite" data-testid="aac-chosen" className="mt-5 min-h-[34px]">
        {chosen && chosen !== "get_my_adult" ? (
          <span className="font-heading text-2xl font-bold text-ink">
            {t("aac.chosen", { need: labelFor(chosen) })}
          </span>
        ) : null}
      </p>

      {chosen && chosen !== "get_my_adult" && alertState !== "idle" ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="aac-alert-status"
          data-state={alertState}
          className="mx-auto mt-2 max-w-[420px] text-center text-sm font-bold"
        >
          {alertState === "sending" ? (
            <p className="text-muted">{t("aac.alertSending")}</p>
          ) : null}
          {alertState === "sent" ? (
            <p className="text-emerald-700">
              {recipientNames
                ? t("aac.alertSentTo", { recipients: recipientNames })
                : t("aac.alertSent")}
            </p>
          ) : null}
          {alertState === "queued" ? (
            <p className="text-amber-700">{t("aac.alertQueued")}</p>
          ) : null}
          {alertState === "no_adult" ? (
            <p className="text-red-800">{t("adult.noAdult")}</p>
          ) : null}
          {alertState === "failed" ? (
            <p className="text-red-800">{t("aac.alertFailed")}</p>
          ) : null}
        </div>
      ) : null}

      {chosen === "get_my_adult" ? (
        <div className="mt-4">
          <GetMyAdult learnerId={learnerId} onDone={onDone} bare autoSend />
        </div>
      ) : null}

      <p className="mx-auto mt-5 max-w-[420px] text-sm font-bold text-muted-faint">
        {t("aac.footer")}
      </p>
    </ToolPanel>
  );
}

function AacNeedCell({
  id,
  label,
  emoji,
  urgent,
  selected,
  className,
  onChoose,
}: {
  id: NeedId;
  label: string;
  emoji: string;
  urgent: boolean;
  selected: boolean;
  className: string;
  onChoose: () => void;
}) {
  const access = useLearnerAccessTarget(`calm-need-${id}`, label, onChoose, true);
  return (
    <button
      ref={access.ref}
      type="button"
      data-need={id}
      data-aac-highlighted={access.isHighlighted ? "true" : undefined}
      data-dwell-active={access.isDwelling ? "true" : undefined}
      aria-pressed={urgent ? undefined : selected}
      onClick={onChoose}
      className={`${className}${access.isHighlighted ? " ring-[3px] ring-primary ring-offset-2" : ""}`}
    >
      <span aria-hidden className="text-2xl leading-none">
        {emoji}
      </span>
      {label}
    </button>
  );
}
