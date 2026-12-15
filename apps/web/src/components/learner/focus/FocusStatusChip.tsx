"use client";

/**
 * FocusStatusChip: the header pill that says what Focus is doing (design
 * boards 1b and 3g). It carries all eight learner-facing states, and its
 * words are bounded by the SCOPE the platform verified.
 *
 * Truth rules:
 *  · Engaged is labelled by its scope, so a session that can only guard this
 *    tab says exactly that. Screen pinning and the iOS Family Controls family
 *    are named for what they are and are never a whole-device claim.
 *  · A state word this build does not know renders NOTHING rather than a
 *    guess, exactly as an unrecognized capability already did.
 *  · Minutes left appear only while protection is genuinely running. A paused,
 *    blocked or finished session has no honest countdown.
 *  · Status is icon + text, never color alone (WCAG 1.4.1).
 *
 * The live region stays mounted whether or not there is a pill, so a change of
 * state is ANNOUNCED politely rather than silently swapped in.
 */
import * as React from "react";
import { Target } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { focusTrapDialogLabelledBy, useFocusTrap } from "@aivo/overlay-kit";
import {
  focusChipData,
  focusChipLabelKey,
  focusStateChip,
  type LearnerFocusView,
  type WebFocusSessionSnapshot,
} from "@/lib/focus/guard";
import { useLearnerFocusView } from "@/lib/focus/focusView";
import { FOCUS_STATE_ICON, FOCUS_STATE_TONE, FocusStatePanel } from "./FocusStateCard";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";

export interface FocusStatusChipProps {
  session: WebFocusSessionSnapshot | null | undefined;
  /**
   * The learner-facing view. Left out (the default) the chip reads whatever
   * the focus poll last published, because the header sits several components
   * away from the client that owns that poll. Pass null to render only the
   * legacy capability chip.
   */
  focus?: LearnerFocusView | null;
  /** Overrides the learner id the poll published (the details sheet needs one). */
  learnerId?: string;
  /** The lesson-shell session this chip is rendered inside, when there is one. */
  sessionId?: string | null;
  hideCountdown?: boolean;
  lessonHref?: string | null;
  homeHref?: string | null;
}

export function FocusStatusChip({
  session,
  focus,
  hideCountdown = false,
  learnerId,
  sessionId,
  lessonHref,
  homeHref,
}: FocusStatusChipProps) {
  const t = useTranslations();
  // Re-derive each half minute so the countdown stays honest without a re-fetch.
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (hideCountdown) return;
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [hideCountdown]);
  const published = useLearnerFocusView();
  const [open, setOpen] = React.useState(false);

  const view = focus !== undefined ? focus : published.focus;
  const stateChip = focusStateChip(view, now);
  const legacy = stateChip ? null : focusChipData(session, now);
  const assistLearnerId = learnerId ?? published.learnerId ?? "";

  if (!stateChip || !view) {
    // A FAILED read renders the honest "we could not check" chip with the
    // details sheet (and emergency help) behind it — mobile has always had
    // this branch; without it, a failed read on web meant no chip, no sheet
    // and no visible emergency affordance at all.
    if (published.readFailed) {
      return (
        <span className="inline-flex items-center">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            data-testid="focus-status-chip-unknown"
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-pill border border-subtle bg-surface px-2.5 text-xs font-extrabold text-ink-soft focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2"
          >
            {t("learner.focus.card.unknown.title")}
          </button>
          <FocusDetailsSheet
            open={open}
            onClose={() => setOpen(false)}
            focus={null}
            readFailed
            learnerId={assistLearnerId}
            sessionId={sessionId}
            lessonHref={lessonHref}
            homeHref={homeHref}
          />
        </span>
      );
    }
    // Nothing to say and nothing that could change: no region to keep mounted.
    if (!legacy) return null;
    // Older server, or a vocabulary this build does not know: the capability
    // chip is still true, so it still renders.
    const tierLabel = t(legacy.labelKey);
    return (
      <span
        role="status"
        aria-label={hideCountdown ? tierLabel : t("learner.focus.chip.a11y", { tier: tierLabel, minutes: legacy.minutesLeft })}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-indigo-700"
      >
        <span aria-hidden className="inline-block size-2 shrink-0 rounded-full bg-indigo-500" />
        <Target className="size-3.5" aria-hidden />
        {t("learner.focus.chip.on")}
        <span className="hidden sm:inline" aria-hidden>
          · {tierLabel}
        </span>
        {!hideCountdown && <span aria-hidden>· {t("learner.focus.chip.minutesLeft", { minutes: legacy.minutesLeft })}</span>}
      </span>
    );
  }

  const tone = FOCUS_STATE_TONE[stateChip.state];
  const label = t(`learner.focus.${focusChipLabelKey(stateChip.state, stateChip.scope)}`);
  const timeLabel =
    hideCountdown || stateChip.minutesLeft === null
      ? null
      : t("learner.focus.chip.minutesLeft", { minutes: stateChip.minutesLeft });
  const announcement =
    hideCountdown || stateChip.minutesLeft === null
      ? t("learner.focus.chip.a11yState", { state: label })
      : t("learner.focus.chip.a11yStateTime", { state: label, minutes: stateChip.minutesLeft });

  return (
    <span className="inline-flex items-center">
      {/* Mounted in every state so the next change is announced, not just drawn. */}
      <span role="status" aria-live="polite" className="sr-only" data-testid="focus-chip-live">
        {announcement}
      </span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="focus-status-chip"
        data-state={stateChip.state}
        data-scope={stateChip.scope}
        className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 text-xs font-extrabold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2"
        style={{ background: tone.bg, borderColor: tone.border, color: tone.fg }}
      >
        <LearnerUiIcon name={FOCUS_STATE_ICON[stateChip.state]} className="size-3.5" />
        {label}
        {timeLabel ? (
          <span className="hidden sm:inline" aria-hidden>
            · {timeLabel}
          </span>
        ) : null}
      </button>
      <FocusDetailsSheet
        open={open}
        onClose={() => setOpen(false)}
        focus={view}
        learnerId={assistLearnerId}
        sessionId={sessionId}
        lessonHref={lessonHref}
        homeHref={homeHref}
      />
    </span>
  );
}

/**
 * The details behind the chip (board 3g, "chip goes to a details sheet"): the
 * state card in full, and emergency help inside the dialog where the focus
 * trap can reach it.
 */
function FocusDetailsSheet({
  open,
  onClose,
  focus,
  readFailed = false,
  learnerId,
  sessionId,
  lessonHref,
  homeHref,
}: {
  open: boolean;
  onClose: () => void;
  /** Null with readFailed renders the honest could-not-check panel. */
  focus: LearnerFocusView | null;
  readFailed?: boolean;
  learnerId: string;
  sessionId?: string | null;
  lessonHref?: string | null;
  homeHref?: string | null;
}) {
  const t = useTranslations("learner.focus");
  const titleId = React.useId();
  const containerRef = useFocusTrap<HTMLDivElement>({ active: open, onClose });
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/40"
      />
      <div
        ref={containerRef}
        {...focusTrapDialogLabelledBy(titleId)}
        data-testid="focus-details-sheet"
        className="relative min-w-0 max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-lg border border-subtle bg-card p-4 shadow-modal"
      >
        <FocusStatePanel
          learnerId={learnerId}
          focus={focus}
          readFailed={readFailed}
          headingId={titleId}
          sessionId={sessionId}
          lessonHref={lessonHref}
          homeHref={homeHref}
          assistPlacement="inline"
        />
        <button
          type="button"
          onClick={onClose}
          className="mt-3 min-h-[max(64px,var(--learner-min-target,0px))] w-full rounded-lg border border-subtle bg-card px-4 text-lg font-extrabold text-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          {t("card.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
