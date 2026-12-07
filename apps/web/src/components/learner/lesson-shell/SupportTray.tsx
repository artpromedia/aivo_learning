"use client";

/**
 * W2 §4.7 consolidated Support control (Aivo redesign, board 2a/2b): ONE 🛟
 * Support FAB opens a right panel (≥1024px) or a bottom sheet (below),
 * carrying every support in the prototype's fixed order: read aloud · show
 * me differently · hint · scratchpad · ask tutor · take a break · say it
 * again · AAC and input · save and exit, with an emergency-help row pinned
 * at the bottom.
 *
 * RULE 6: nothing in the floor is ever removed. The shared presentation
 * contract (lessonShellPresentation) hands us `supportRepresentation`, a
 * COMPLETE record of how each id is DRAWN, and there is no way to express
 * "absent" in it:
 *   full    emoji + label + sub-line
 *   compact emoji + label (no sub-line)
 *   iconic  icon-first on a larger target, label STILL rendered
 * A label is never emoji-only in any representation. The old first-word
 * string-splitting compaction is gone: it produced nonsense in CJK and in
 * one-word locales, and it was never what "compact" meant.
 *
 * The hint box inside the tray is the shared HintLadder primitive fed by the
 * SERVER's revealed hints for this step (view.revealedHints); the final rung
 * opens the real tutor chat to review the attempt, never an answer.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { HintLadder } from "@aivo/learner-ui";
import { focusTrapDialogProps, useFocusTrap } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";
import type { LessonSessionView } from "@/lib/lesson-shell/useLessonSession";
import type {
  LessonShellPresentation,
  SupportFloorId,
  SupportRepresentation,
  SupportRepresentationId,
} from "@/components/home/contract";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  formatDeliveredToNames,
  notifyMyAdult,
  type AdultNotifyDelivery,
  type AdultNotifyOutcome,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import { FOCUS_RING } from "./identity";

/**
 * The tray's fixed order (board 2a). These are the canonical snake_case ids
 * the analytics plane and the presentation contract both speak.
 */
export const SUPPORT_TRAY_ORDER = [
  "read_aloud",
  "show_differently",
  "hint",
  "scratchpad",
  "ask_tutor",
  "break",
  "repeat",
  "aac_input",
  "save_exit",
] as const;

/** The pinned bottom row. Never gated, never asks why. */
export const EMERGENCY_TRAY_ID = "emergency_help" as const;

/**
 * Which rendered row carries each support-floor id. The floor's "help" is the
 * hint row: the tray names it for what the learner gets (a nudge) rather than
 * for the abstract floor slot, and there is exactly one row for it.
 */
export const FLOOR_TO_TRAY_ID: Readonly<Record<SupportFloorId, SupportRepresentationId>> = {
  help: "hint",
  break: "break",
  read_aloud: "read_aloud",
  repeat: "repeat",
  show_differently: "show_differently",
  scratchpad: "scratchpad",
  aac_input: "aac_input",
  save_exit: "save_exit",
  emergency_help: "emergency_help",
};

export interface SupportTrayProps {
  externalTriggerId?: string;
  /** Learner id for low-urgency "too hard" / "too loud" adult alerts (AG4). */
  learnerId?: string | null;
  tutor: TutorShellIdentity;
  presentation: LessonShellPresentation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Wide = right panel; narrow = bottom sheet (W2 §4.7). */
  wide: boolean;
  /** Server-revealed hints for the current step (view.revealedHints). */
  revealedHints: string[];
  hintsTotal: number;
  supportPending: LessonSessionView["supportPending"];
  supportNotice: LessonSessionView["supportNotice"];
  /** Absent when the task forbids read-aloud: the tray offers no read-aloud. */
  onReadAloud?: () => void;
  onAnotherWay: () => void;
  onHint: () => void;
  /**
   * Required: the scratchpad is a floor support, so its row can never depend
   * on whether a caller remembered to wire it.
   */
  onScratchpad: () => void;
  onAskTutor: () => void;
  onBreak: () => void;
  /** Replays the current step prompt and its read-aloud script. */
  /** Absent when the task forbids read-aloud: "say it again" replays the prompt aloud. */
  onRepeat?: () => void;
  /** Opens the in-lesson response-method sheet. Never leaves the lesson. */
  onAacInput: () => void;
  onSaveExit: () => void;
  /** Pinned emergency row. Never gated, never asks why. */
  onEmergencyAssist: () => void;
  /** Optional override for "too hard" / "too loud" adult alert dispatch. */
  onAdultAlert?: (reason: "too_hard" | "too_loud") => Promise<AdultNotifyOutcome> | void;
}

interface TrayItem {
  id: SupportRepresentationId;
  icon: LearnerUiIconName;
  label: string;
  sub: string;
  onPress: () => void;
}

type TrayAlertState = "idle" | "sending" | AdultNotifyDelivery;

export function SupportTray({
  externalTriggerId,
  learnerId,
  tutor,
  presentation,
  open,
  onOpenChange,
  wide,
  revealedHints,
  hintsTotal,
  supportPending,
  supportNotice,
  onReadAloud,
  onAnotherWay,
  onHint,
  onScratchpad,
  onAskTutor,
  onBreak,
  onRepeat,
  onAacInput,
  onSaveExit,
  onEmergencyAssist,
  onAdultAlert,
}: SupportTrayProps) {
  const t = useTranslations("learner.lesson.support");
  const tFocus = useTranslations("learner.focus");
  const tCalm = useTranslations("learner.calm");
  const [alertState, setAlertState] = React.useState<TrayAlertState>("idle");
  const [alertDeliveredTo, setAlertDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const alertSeqRef = React.useRef(0);

  const sendQuickAlert = React.useCallback(
    (reason: "too_hard" | "too_loud") => {
      alertSeqRef.current += 1;
      const seq = alertSeqRef.current;
      setAlertState("sending");
      setAlertDeliveredTo([]);

      const promise = onAdultAlert
        ? Promise.resolve(onAdultAlert(reason))
        : learnerId
          ? notifyMyAdult({ learnerId, reason })
          : Promise.resolve(null);

      void promise
        .then((outcome) => {
          if (alertSeqRef.current !== seq) return;
          if (!outcome) {
            setAlertState("failed");
            return;
          }
          setAlertDeliveredTo(outcome.deliveredTo ?? []);
          setAlertState(outcome.delivery);
        })
        .catch(() => {
          if (alertSeqRef.current !== seq) return;
          setAlertDeliveredTo([]);
          setAlertState("failed");
        });
    },
    [learnerId, onAdultAlert],
  );

  const fabRef = React.useRef<HTMLButtonElement | null>(null);
  // Set whenever the tray closes itself (Escape, the close button, an item
  // that dismisses the surface) so focus lands back on the FAB instead of
  // being dropped on the document.
  const returnFocusRef = React.useRef(false);

  const close = React.useCallback(() => {
    returnFocusRef.current = true;
    onOpenChange(false);
  }, [onOpenChange]);

  React.useEffect(() => {
    if (open || !returnFocusRef.current) return;
    returnFocusRef.current = false;
    (externalTriggerId ? document.getElementById(externalTriggerId) : fabRef.current)?.focus();
  }, [open, externalTriggerId]);

  // The narrow surface is a real modal: @aivo/overlay-kit traps focus inside
  // it, inerts the background, locks scroll and wires Escape → close. The wide
  // panel is a persistent complementary region and keeps its aside semantics,
  // so it gets Escape only (below).
  const sheetRef = useFocusTrap<HTMLDivElement>({
    active: open && !wide,
    onClose: close,
    fallbackFocus: "first-focusable",
  });

  React.useEffect(() => {
    if (!open || !wide) return;
    if (typeof document === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, open, wide]);

  // support_opened fires on the OPEN transition only, so a re-render while the
  // tray is up never re-reports it.
  const wasOpenRef = React.useRef(open);
  React.useEffect(() => {
    if (open && !wasOpenRef.current) {
      trackLearnerEvent("support_opened", { mode: presentation.mode });
    }
    wasOpenRef.current = open;
  }, [open, presentation.mode]);

  const items: TrayItem[] = [
    ...(onReadAloud ? [{ id: "read_aloud" as const, icon: "volume" as const, label: t("readAloud"), sub: t("readAloudSub"), onPress: onReadAloud }] : []),
    { id: "show_differently", icon: "repeat", label: t("showDifferently"), sub: t("showDifferentlySub"), onPress: onAnotherWay },
    { id: "hint", icon: "lightbulb", label: t("hint"), sub: t("hintSub"), onPress: onHint },
    { id: "scratchpad", icon: "pencil", label: t("scratchpad"), sub: t("scratchpadSub"), onPress: onScratchpad },
    { id: "ask_tutor", icon: "message", label: t("askTutor", { tutor: tutor.name }), sub: t("askTutorSub"), onPress: onAskTutor },
    { id: "break", icon: "waves", label: t("takeBreak"), sub: t("takeBreakSub"), onPress: onBreak },
    ...(onRepeat ? [{ id: "repeat" as const, icon: "repeat" as const, label: t("repeat"), sub: t("repeatSub"), onPress: onRepeat }] : []),
    { id: "aac_input", icon: "language", label: t("aacInput"), sub: t("aacInputSub"), onPress: onAacInput },
    { id: "save_exit", icon: "save", label: t("saveExit"), sub: t("saveExitSub"), onPress: onSaveExit },
  ];

  const representationFor = (id: SupportRepresentationId): SupportRepresentation =>
    presentation.supportRepresentation[id] ?? "full";

  const press = (item: Pick<TrayItem, "id" | "onPress">) => {
    if (supportPending && (item.id === "hint" || item.id === "show_differently")) return;
    trackLearnerEvent("support_used", { id: item.id, representation: representationFor(item.id) });
    item.onPress();
  };

  const hintCount = revealedHints.length;
  const hintBox =
    hintCount > 0 ? (
      <HintLadder
        rung={Math.min(hintCount, hintsTotal || hintCount)}
        totalRungs={hintsTotal || hintCount}
        headerLabel={t("hintHeader", { n: Math.min(hintCount, hintsTotal || hintCount), total: hintsTotal || hintCount })}
        hintText={revealedHints[hintCount - 1] ?? ""}
        nextLabel={t("nextHint")}
        finalLabel={t("reviewWithTutor", { tutor: tutor.name })}
        onNext={onHint}
        onFinal={onAskTutor}
      />
    ) : null;

  // The FAB is a disclosure toggle and stays MOUNTED while the surface is
  // open (aria-expanded flips true; activating it again closes). Unmounting
  // the trigger orphans screen-reader focus and breaks the expanded
  // announcement. While open it tucks under the panel on wide widths, so the
  // panel's own close button is the visible way out there.
  const fab = (
    <button
      ref={fabRef}
      hidden={Boolean(externalTriggerId)}
      type="button"
      onClick={() => (open ? close() : onOpenChange(true))}
      aria-label={open ? t("closeAria") : t("openAria")}
      aria-expanded={open}
      className={cn(
        "fixed bottom-4 right-4 inline-flex min-h-14 items-center gap-2 rounded-pill px-5 text-sm font-extrabold text-white shadow-[0_10px_26px_rgba(26,26,46,0.35)] transition-transform hover:-translate-y-0.5",
        open ? "z-30" : "z-40",
        FOCUS_RING,
      )}
      style={{ display: externalTriggerId ? "none" : undefined, background: "var(--learner-warm-toast-bg)" }}
    >
        <LearnerUiIcon name="lifeBuoy" className="size-5" /> {t("label")}
    </button>
  );

  if (!open) return fab;

  // Every row clears 52px; iconic rows take a bigger target, and the mode's
  // own floor (safe_unknown asks for 72px) raises all of them together.
  const floorTarget = presentation.vars.hitTarget;
  const rowMinHeight = (rep: SupportRepresentation) =>
    Math.max(rep === "iconic" ? 64 : 52, floorTarget);
  const tileMinHeight = (rep: SupportRepresentation) =>
    Math.max(rep === "iconic" ? 84 : 72, floorTarget);

  /** Doc-09 stable ids for the contract supports (invisible semantic hooks). */
  const SUPPORT_TESTIDS: Partial<Record<TrayItem["id"], string>> = {
    hint: "lesson-support-hint",
    show_differently: "lesson-support-another-way",
    read_aloud: "lesson-support-read-aloud",
    break: "lesson-support-break",
    ask_tutor: "lesson-support-ask-tutor",
  };

  const row = (item: TrayItem) => {
    const rep = representationFor(item.id);
    const iconic = rep === "iconic";
    const isSupportPending =
      supportPending !== null && (item.id === "hint" || item.id === "show_differently");
    return (
      <button
        key={item.id}
        type="button"
        data-tray-id={item.id}
        data-testid={SUPPORT_TESTIDS[item.id]}
        data-representation={rep}
        aria-disabled={isSupportPending}
        aria-busy={isSupportPending}
        onClick={() => press(item)}
        className={cn(
          "rounded-lg bg-white px-3 py-2 text-left hover:border-violet-300 hover:bg-[#FBFAFF]",
          wide ? "flex items-center gap-2.5" : "flex flex-col items-center justify-center gap-1 text-center",
          FOCUS_RING,
        )}
        style={{
          border: "1.5px solid var(--learner-warm-card-border)",
          minHeight: wide ? rowMinHeight(rep) : tileMinHeight(rep),
        }}
      >
        <span
          aria-hidden
          className={cn(
            "leading-none",
            iconic ? (wide ? "text-2xl" : "text-2xl") : wide ? "text-lg" : "text-xl",
          )}
        >
          <LearnerUiIcon name={item.icon} className={cn(iconic ? "size-7" : "size-5")} />
        </span>
        <span className="min-w-0">
          {/* The label is ALWAYS rendered, in every representation. An
              icon-only control is unreadable to anyone who does not already
              know the icon, which is the opposite of a support. It WRAPS
              rather than truncating: a clipped label at 200% text, or in a
              language with longer words, is the same problem again. */}
          <span className={cn("block break-words font-bold text-ink", iconic ? "text-base" : "text-sm")}>
            {item.label}
          </span>
          {rep === "full" && (
            <span className="block break-words text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
              {item.sub}
            </span>
          )}
        </span>
      </button>
    );
  };

  const list = (
    <div className={cn(wide ? "flex flex-col gap-2" : "grid grid-cols-2 gap-2")}>{items.map(row)}</div>
  );

  const supportNoticeLine = supportNotice ? (
    <p
      role="status"
      aria-live="polite"
      data-testid="lesson-support-notice"
      className="rounded-lg bg-violet-50 px-3 py-2 text-sm font-semibold leading-relaxed text-[#4338CA]"
    >
      {supportNotice.kind === "none_available"
        ? supportNotice.control === "hint"
          ? t("hintUnavailable", { tutor: tutor.name })
          : t("anotherWayUnavailable", { tutor: tutor.name })
        : t(supportNotice.kind)}
    </p>
  ) : null;

  const alertRecipientNames =
    alertDeliveredTo.length > 0
      ? formatDeliveredToNames(alertDeliveredTo, (role) => tCalm(`adult.roles.${role}`))
      : "";

  const quickAlerts = (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        data-testid="support-alert-too_hard"
        onClick={() => sendQuickAlert("too_hard")}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-2 text-center text-xs font-bold text-ink hover:border-violet-300 hover:bg-[#FBFAFF]",
          FOCUS_RING,
        )}
        style={{
          border: "1.5px solid var(--learner-warm-card-border)",
          minHeight: Math.max(52, floorTarget),
        }}
      >
        <LearnerUiIcon name="hand" className="size-4 shrink-0" />
        <span className="break-words">{t("tooHard")}</span>
      </button>
      <button
        type="button"
        data-testid="support-alert-too_loud"
        onClick={() => sendQuickAlert("too_loud")}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-2 text-center text-xs font-bold text-ink hover:border-violet-300 hover:bg-[#FBFAFF]",
          FOCUS_RING,
        )}
        style={{
          border: "1.5px solid var(--learner-warm-card-border)",
          minHeight: Math.max(52, floorTarget),
        }}
      >
        <LearnerUiIcon name="volume" className="size-4 shrink-0" />
        <span className="break-words">{t("tooLoud")}</span>
      </button>
    </div>
  );

  const alertStatusLine =
    alertState !== "idle" ? (
      <p
        role="status"
        aria-live="polite"
        data-testid="support-alert-status"
        data-state={alertState}
        className="rounded-lg bg-surface px-3 py-2 text-xs font-bold text-ink"
      >
        {alertState === "sending" ? t("alertSending") : null}
        {alertState === "sent"
          ? alertRecipientNames
            ? t("alertSentTo", { recipients: alertRecipientNames })
            : t("alertSent")
          : null}
        {alertState === "queued" ? t("alertQueued") : null}
        {alertState === "no_adult" ? tCalm("adult.noAdult") : null}
        {alertState === "failed" ? t("alertFailed") : null}
      </p>
    ) : null;

  // Pinned emergency help. It is not part of the representation ladder: it is
  // the same size and the same words at every mode, it is never gated behind
  // a reason, and it never asks why.
  const emergency = (
    <button
      type="button"
      data-tray-id={EMERGENCY_TRAY_ID}
      onClick={() => {
        trackLearnerEvent("support_used", { id: EMERGENCY_TRAY_ID });
        onEmergencyAssist();
      }}
      className={cn(
        "mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-extrabold",
        FOCUS_RING,
      )}
      style={{
        minHeight: Math.max(56, floorTarget),
        background: "var(--state-recovery-bg)",
        color: "var(--state-recovery-fg)",
        border: "1.5px solid var(--state-recovery-fg)",
      }}
    >
        <LearnerUiIcon name="lifeBuoy" className="size-5 shrink-0" />
      <span className="text-sm">{tFocus("emergency")}</span>
    </button>
  );

  const header = (
    <div className="flex items-center justify-between">
      <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--learner-warm-ink-soft)" }}>
        {t("label")}
      </span>
      <button
        type="button"
        onClick={close}
        aria-label={t("closeAria")}
        className={cn("grid size-10 place-items-center rounded-full hover:bg-surface", FOCUS_RING)}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );

  if (wide) {
    return (
      <>
        {fab}
        <aside
          aria-label={t("label")}
          className="fixed bottom-0 right-0 top-0 z-40 flex w-[252px] flex-col gap-3 overflow-y-auto bg-white p-3"
          style={{ borderLeft: "1px solid var(--learner-warm-divider)" }}
        >
          {header}
          {list}
          {quickAlerts}
          {alertStatusLine}
          {emergency}
          {hintBox}
          {supportNoticeLine}
        </aside>
      </>
    );
  }

  return (
    <>
      {fab}
      <div
        ref={sheetRef}
        {...focusTrapDialogProps(t("label"))}
        className="fixed inset-x-0 bottom-0 z-40 max-h-[70%] overflow-y-auto rounded-t-lg bg-white p-4 shadow-[0_-12px_40px_rgba(26,26,46,0.25)]"
      >
        <div className="mx-auto mb-3 h-[5px] w-11 rounded-pill" style={{ background: "var(--learner-warm-control-border)" }} aria-hidden />
        <div className="mb-2">{header}</div>
        {list}
        <div className="mt-2">{quickAlerts}</div>
        {alertStatusLine && <div className="mt-2">{alertStatusLine}</div>}
        {emergency}
        {hintBox && <div className="mt-3">{hintBox}</div>}
        {supportNoticeLine && <div className="mt-3">{supportNoticeLine}</div>}
      </div>
    </>
  );
}
