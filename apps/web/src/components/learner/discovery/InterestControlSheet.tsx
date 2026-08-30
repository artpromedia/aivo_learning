"use client";

/**
 * Interest controls (board 1g): the sheet that opens from the overflow button
 * on a "Made for you" card.
 *
 * Four rows, one interest, no free text. The rules this file exists to keep:
 *
 *  1. THE SHEET NEVER CHANGES ANYTHING BY ITSELF. Escape, the close button and
 *     the backdrop all leave the learner's interest exactly as it was. Only a
 *     deliberate tap on one of the four rows sends anything.
 *  2. IT ONLY SAYS WHAT THE SERVER SAID. The header attributes the interest
 *     from the honest reasonCode (who put it here), never from a guess, and
 *     renders no attribution line at all when the server sent none. There is
 *     no "we think you will like it" code, so there is no copy for one.
 *  3. A FAILED WRITE IS A FAILED WRITE. Nothing is applied optimistically. If
 *     the call does not land, the sheet stays open and says nothing changed.
 *  4. "USE" CANNOT OVERRIDE AN ADULT. A learner can undo their own stop, but
 *     an avoid an adult or the learning plan recorded survives. When that
 *     happens the row comes back still off, and the sheet says so plainly
 *     instead of showing a control that pretends to have worked.
 *
 * The footer note is the whole point of the surface: interests move the
 * examples, never the goal.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import { focusTrapDialogProps, useFocusTrap } from "@aivo/overlay-kit";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import type {
  InterestReasonCode,
  LearnerInterestAction,
  LearnerInterestState,
} from "@/lib/api/learner-interests";

/**
 * Decorative glyph per seeded interest. Closed map: a slug that is not in it
 * simply renders no glyph, because a wrong picture is worse than none. The
 * label is always rendered as text, so nothing here is ever emoji-only.
 */
export const INTEREST_EMOJI: Readonly<Record<string, string>> = {
  dinosaurs: "🦕",
  trains: "🚂",
  space: "🚀",
  ocean: "🌊",
  music: "🎵",
  vehicles: "🚗",
  animals_farm: "🐄",
  weather: "⛅",
};

/** The interest this sheet controls, exactly as the server described it. */
export interface InterestControlSubject {
  slug: string;
  /** Server-supplied display label. Never synthesised from the slug. */
  label: string;
  state: LearnerInterestState;
  /** Whether this interest may theme examples right now. */
  active: boolean;
  reasonCode: InterestReasonCode | null;
}

/**
 * What the caller's write actually did. `stillOff` is the honest answer to
 * "use" on an interest an adult turned off: the call succeeded and the
 * interest is still not in rotation.
 */
export type InterestActionOutcome = { ok: true; stillOff: boolean } | { ok: false };

export interface InterestControlSheetProps {
  open: boolean;
  interest: InterestControlSubject;
  /** Closes with no change. Escape and the close button both route here. */
  onClose: () => void;
  /** Performs the write and returns what the server said. Never optimistic. */
  onAction: (action: LearnerInterestAction) => Promise<InterestActionOutcome>;
}

/** Board 1g row order, with the glyph and the copy key for each control. */
const ROWS: readonly { action: LearnerInterestAction; emoji: string; key: string }[] = [
  { action: "use", emoji: "✓", key: "use" },
  { action: "not_today", emoji: "🌙", key: "notToday" },
  { action: "swap", emoji: "🔀", key: "somethingDifferent" },
  { action: "stop", emoji: "⏹", key: "stop" },
];

export function InterestControlSheet({
  open,
  interest,
  onClose,
  onAction,
}: InterestControlSheetProps) {
  const t = useTranslations("learner.discovery.interest");
  const [pending, setPending] = React.useState<LearnerInterestAction | null>(null);
  // What the last write actually did. Only ever set from a server answer.
  const [outcome, setOutcome] = React.useState<"failed" | "still_off" | null>(null);

  const containerRef = useFocusTrap<HTMLDivElement>({
    active: open,
    onClose,
    fallbackFocus: "container",
  });

  // Reopening is a clean slate: a message about the previous tap must not
  // survive into a session where it is no longer true.
  React.useEffect(() => {
    if (!open) {
      setPending(null);
      setOutcome(null);
    }
  }, [open]);

  if (!open) return null;

  const glyph = INTEREST_EMOJI[interest.slug];

  async function choose(action: LearnerInterestAction) {
    if (pending !== null) return;
    setPending(action);
    setOutcome(null);
    trackLearnerEvent("interest_action", { action });
    if (action === "stop") trackLearnerEvent("interest_opt_out", { action });
    if (action !== "use") trackLearnerEvent("recommendation_rejected", { action });

    const result = await onAction(action);
    setPending(null);
    if (!result.ok) {
      setOutcome("failed");
      return;
    }
    if (result.stillOff) {
      // The write landed and the interest is still out of rotation. Saying so
      // is the only honest option: the control worked, the answer is no.
      setOutcome("still_off");
      return;
    }
    onClose();
  }

  return (
    <>
      {/* The overlay kit already makes the page behind inert; this only makes
          that visible. Decorative, so it carries no name and no handlers: the
          ways out are the close button and Escape, both of which are announced. */}
      <div aria-hidden className="fixed inset-0 z-40 bg-[rgba(31,27,22,0.38)]" />
      <div
        ref={containerRef}
        {...focusTrapDialogProps(t("dialogTitle", { interest: interest.label }))}
        data-testid="interest-control-sheet"
        className="fixed inset-x-0 bottom-0 z-50 max-h-[88%] overflow-y-auto rounded-t-[24px] bg-white p-5 shadow-[0_-12px_40px_rgba(31,27,22,0.24)] sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[calc(100%-3rem)] sm:w-[420px] sm:rounded-[24px]"
      >
        <div className="flex items-start gap-3">
          {glyph && (
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-[16px] text-[26px]"
              style={{ background: "var(--brand-wash, #F3EEFE)" }}
            >
              {glyph}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2
              className="font-heading text-[18px] font-semibold"
              style={{ color: "var(--learner-warm-ink, #1F1B16)" }}
            >
              {interest.label}
            </h2>
            <p
              className="text-[12.5px] font-semibold leading-snug"
              style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}
            >
              {/* Attribution only when the server actually attributed it. */}
              {interest.reasonCode
                ? `${t(`source.${interest.reasonCode}` as never)} ${t("shapesExamples")}`
                : t("shapesExamples")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[17px]"
            style={{
              border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
              color: "var(--learner-warm-ink-soft, #6B6459)",
            }}
          >
            <span aria-hidden>✕</span>
          </button>
        </div>

        <ul className="mt-4 flex list-none flex-col gap-2 p-0">
          {ROWS.map((row) => {
            // "Use" is the live state only when the interest is genuinely in
            // rotation. A paused or blocked interest shows no "on now" chip,
            // because it is not on.
            const isCurrent = row.action === "use" && interest.active;
            const destructive = row.action === "stop";
            const busy = pending === row.action;
            return (
              <li key={row.action}>
                <button
                  type="button"
                  onClick={() => void choose(row.action)}
                  disabled={pending !== null}
                  data-testid={`interest-action-${row.action}`}
                  aria-pressed={row.action === "use" ? isCurrent : undefined}
                  className="flex min-h-[52px] w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left text-[15px] font-extrabold disabled:opacity-70"
                  style={{
                    background: isCurrent ? "var(--brand-wash, #F3EEFE)" : "#FFFFFF",
                    border: `1.5px solid ${
                      isCurrent ? "#DDD6FE" : "var(--learner-warm-card-border, #EFE8DF)"
                    }`,
                    color: destructive
                      ? "var(--state-recovery-fg, #991B1B)"
                      : isCurrent
                        ? "var(--brand-900, #4C1D95)"
                        : "var(--learner-warm-ink, #1F1B16)",
                  }}
                >
                  <span aria-hidden className="text-[18px]">
                    {row.emoji}
                  </span>
                  <span className="min-w-0 flex-1">{t(row.key as never)}</span>
                  {isCurrent && (
                    <span
                      className="shrink-0 text-[12.5px] font-extrabold"
                      style={{ color: "var(--aivo-primary, #7C3AED)" }}
                    >
                      {t("onNow")}
                    </span>
                  )}
                  {busy && (
                    <span
                      className="shrink-0 text-[12.5px] font-bold"
                      style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}
                    >
                      {t("saving")}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* One live region for everything the sheet has to say after a tap.
            Empty until the server has actually answered. */}
        <p
          role="status"
          aria-live="polite"
          data-testid="interest-sheet-status"
          className="mt-3 min-h-[1.25rem] text-[12.5px] font-bold"
          style={{
            color: outcome
              ? "var(--state-recovery-fg, #991B1B)"
              : "var(--learner-warm-ink-soft, #6B6459)",
          }}
        >
          {outcome === "failed" && t("failed")}
          {outcome === "still_off" && t("stillOff", { interest: interest.label })}
        </p>

        <p
          className="mt-1 rounded-[14px] px-3.5 py-3 text-[12.5px] font-semibold leading-snug"
          style={{
            background: "var(--learner-warm-soft-bg, #FAF7F2)",
            color: "var(--learner-warm-ink-soft, #6B6459)",
          }}
        >
          {t("goalNote")}
        </p>
      </div>
    </>
  );
}
