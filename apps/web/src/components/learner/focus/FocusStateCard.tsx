"use client";

/**
 * FocusStateCard: the learner-facing explanation of what Focus is doing right
 * now, for each of the eight states (design board 3g).
 *
 * Two rules run through every line of this file.
 *
 * SCOPE TRUTH. The words may never claim more control than the platform
 * verified. A web session guarding a tab says exactly that. Screen pinning and
 * the iOS Family Controls family are named for what they are and are never
 * described as a whole-device lock. And the scope is only named while
 * protection is actually running: once it is paused, blocked or over, the card
 * describes the situation instead, because a guard that is not guarding has no
 * scope to advertise.
 *
 * HONEST, NOT ALARMING. Degraded and recovery are not warnings shouted at a
 * child. They say who did what and when, that the work is safe, and what
 * happens next. `releasedBy` and `degradedReason` are rendered as plain words
 * when the server knows them and as NOTHING when it does not: a null field is
 * an absent line, never a guessed certainty and never a placeholder.
 */
import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import {
  FOCUS_SCOPE_DETAIL_KEYS,
  focusChipLabelKey,
  focusScopeIsClaimable,
  type LearnerFocusState,
  type LearnerFocusView,
} from "@/lib/focus/guard";
import { cn } from "@/lib/cn";
import { EmergencyAssist } from "./EmergencyAssist";

interface Tone {
  bg: string;
  border: string;
  fg: string;
}

/**
 * Board 3g palette, from the design tokens only. Engaged wears the focus-scope
 * teal, degraded the amber state pair, recovery and quarantine the recovery
 * red, break and adult release the brand wash, and the two "this is over"
 * states the neutral slate ramp. Status is always icon + text as well as
 * color (WCAG 1.4.1).
 */
export const FOCUS_STATE_TONE: Readonly<Record<LearnerFocusState, Tone>> = Object.freeze({
  engaged: { bg: "var(--focus-scope-bg)", border: "var(--focus-scope-border)", fg: "var(--focus-scope-fg)" },
  break: { bg: "var(--brand-wash)", border: "var(--session-resumed-border)", fg: "var(--brand-800)" },
  released: { bg: "var(--slate-100)", border: "var(--slate-200)", fg: "var(--slate-600)" },
  degraded: {
    bg: "var(--state-degraded-bg)",
    border: "var(--session-saving-border)",
    fg: "var(--state-degraded-fg)",
  },
  recovery_required: {
    bg: "var(--state-recovery-bg)",
    border: "var(--state-recovery-border, var(--state-recovery-fg))",
    fg: "var(--state-recovery-fg)",
  },
  quarantine: {
    bg: "var(--state-recovery-bg)",
    border: "var(--state-recovery-border, var(--state-recovery-fg))",
    fg: "var(--state-recovery-fg)",
  },
  offline_expiry: { bg: "var(--slate-100)", border: "var(--slate-200)", fg: "var(--slate-600)" },
  // Still live: an adult asked, the device is settling — brand wash like the
  // adult states, but the copy never says "ended" (audit F11).
  release_requested: { bg: "var(--brand-wash)", border: "var(--session-resumed-border)", fg: "var(--brand-800)" },
  adult_release: { bg: "var(--brand-wash)", border: "var(--session-resumed-border)", fg: "var(--brand-800)" },
  completed: { bg: "var(--slate-100)", border: "var(--slate-200)", fg: "var(--slate-600)" },
  reconnecting: { bg: "var(--slate-100)", border: "var(--slate-200)", fg: "var(--slate-600)" },
});

/** Board 3g status icons. Decorative: every one sits beside a real word. */
export const FOCUS_STATE_ICON: Readonly<Record<LearnerFocusState, LearnerUiIconName>> = Object.freeze({
  engaged: "activity",
  break: "waves",
  released: "check",
  degraded: "alert",
  recovery_required: "shield",
  quarantine: "shield",
  offline_expiry: "wifiOff",
  release_requested: "hand",
  adult_release: "hand",
  completed: "check",
  reconnecting: "wifiOff",
});

/**
 * Card headline key per state. Engaged says only that focus is on: the pill
 * directly above it carries the verified SCOPE and the body explains it, so
 * the headline never has to stand in for a claim it cannot make.
 */
const TITLE_KEYS: Readonly<Record<LearnerFocusState, string>> = Object.freeze({
  engaged: "state.engaged",
  break: "card.break.title",
  released: "card.released.title",
  degraded: "card.degraded.title",
  recovery_required: "card.recovery.title",
  quarantine: "card.quarantine.title",
  offline_expiry: "card.offlineExpiry.title",
  release_requested: "card.releaseRequested.title",
  adult_release: "card.adultRelease.title",
  completed: "state.completed",
  reconnecting: "card.reconnecting.title",
});

/** Card body key per state. Engaged explains its scope; degraded uses the shared line. */
const BODY_KEYS: Readonly<Record<LearnerFocusState, string>> = Object.freeze({
  engaged: "",
  break: "card.break.body",
  released: "card.released.body",
  degraded: "degraded",
  recovery_required: "card.recovery.body",
  quarantine: "card.quarantine.body",
  offline_expiry: "card.offlineExpiry.body",
  release_requested: "card.releaseRequested.body",
  adult_release: "card.adultRelease.body",
  completed: "card.completed.body",
  reconnecting: "card.reconnecting.body",
});

/** Roles an adult can hold when they end a session (focus-contract vocabulary). */
const ROLE_KEYS: Readonly<Record<string, string>> = Object.freeze({
  parent: "by.parent",
  caregiver: "by.caregiver",
  teacher: "by.teacher",
  district_admin: "by.district_admin",
  platform_support: "by.platform_support",
});

export interface FocusStateCardProps {
  focus: LearnerFocusView;
  children?: React.ReactNode;
  /** Real destination for "Back to my lesson". Omitted renders no link. */
  lessonHref?: string | null;
  /** Real destination for "Go to home". Omitted renders no link. */
  homeHref?: string | null;
  /** Id for the heading, so a dialog can be named by it. */
  headingId?: string;
  className?: string;
}

export function FocusStateCard({ focus, children, lessonHref, homeHref, headingId, className }: FocusStateCardProps) {
  const t = useTranslations("learner.focus");
  const format = useFormatter();
  const generatedId = React.useId();
  const titleId = headingId ?? generatedId;
  const tone = FOCUS_STATE_TONE[focus.state];
  const scopeClaimable = focusScopeIsClaimable(focus.state);

  /** A time the server dated, or null. Never a guess, never "just now". */
  const clock = (iso: string | null): string | null => {
    if (!iso) return null;
    const at = new Date(iso);
    if (!Number.isFinite(at.getTime())) return null;
    try {
      return format.dateTime(at, { hour: "numeric", minute: "numeric" });
    } catch {
      return null;
    }
  };

  const title = t(TITLE_KEYS[focus.state]);
  const body =
    focus.state === "engaged"
      ? t(FOCUS_SCOPE_DETAIL_KEYS[focus.scope])
      : focus.degradedReason === "lesson_unavailable"
        ? t("card.lessonUnavailable.body")
        : t(BODY_KEYS[focus.state]);

  const endedAt = clock(focus.settledAt);
  const who = focus.releasedBy ? t(ROLE_KEYS[focus.releasedBy]) : null;
  // Who and when, in whatever combination the server actually evidenced. No
  // evidence for either means the line is not rendered at all.
  const endedLine = who
    ? endedAt
      ? t("card.endedByAt", { who, time: endedAt })
      : t("card.endedBy", { who })
    : endedAt
      ? t("card.endedAt", { time: endedAt })
      : null;

  const startedAt = focus.state === "engaged" || focus.state === "break" ? clock(focus.engagedAt) : null;
  const adultRestart =
    focus.state === "degraded" || focus.state === "recovery_required" || focus.state === "quarantine";

  return (
    <section
      aria-labelledby={titleId}
      data-testid="focus-state-card"
      data-state={focus.state}
      data-scope={focus.scope}
      className={cn("rounded-lg border p-4 text-start [overflow-wrap:anywhere]", className)}
      style={{ background: tone.bg, borderColor: tone.border, color: tone.fg }}
    >
      <p
        className="inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-lg font-extrabold"
        style={{ borderColor: tone.border, background: "var(--aivo-surface)" }}
      >
        <LearnerUiIcon name={FOCUS_STATE_ICON[focus.state]} className="size-3.5" />
        {t(focusChipLabelKey(focus.state, focus.scope))}
      </p>

      <h2 id={titleId} className="mt-2 font-heading text-lg font-bold">
        {title}
      </h2>
      <p className="mt-1 text-lg font-semibold leading-relaxed">{body}</p>

      {/* Degraded keeps the learner working: the next line is reassurance,
          not an instruction to stop. */}
      {focus.state === "degraded" ? (
        <p className="mt-1 text-lg font-semibold leading-relaxed">{t("card.degraded.keepGoing")}</p>
      ) : null}

      {/* The reason the device gave, when it gave one. Null renders nothing:
          "we do not know why" is never dressed up as a cause. */}
      {focus.degradedReason ? (
        <p data-testid="focus-degraded-reason" className="mt-1 text-lg font-semibold leading-relaxed">
          {t(`reason.${focus.degradedReason}`)}
        </p>
      ) : null}

      {/* Who ended it and when, only from what the server dated. */}
      {endedLine ? (
        <p data-testid="focus-ended-line" className="mt-1 text-lg font-semibold leading-relaxed">
          {endedLine}
        </p>
      ) : null}
      {startedAt ? (
        <p className="mt-1 text-lg font-semibold leading-relaxed">{t("card.startedAt", { time: startedAt })}</p>
      ) : null}

      {/* The scope line, only while there is protection to describe. */}
      {scopeClaimable && focus.state !== "engaged" ? (
        <p data-testid="focus-scope-line" className="mt-1 text-lg font-semibold leading-relaxed">
          {t(FOCUS_SCOPE_DETAIL_KEYS[focus.scope])}
        </p>
      ) : null}

      {adultRestart ? (
        <p className="mt-1 text-lg font-semibold leading-relaxed">{t("card.adultCanRestart")}</p>
      ) : null}

      {/* Actions are rendered only where the caller has a REAL destination.
          A dead-end button is worse than no button. */}
      {focus.state === "break" && lessonHref ? (
        <a
          href={lessonHref}
          className="mt-3 inline-flex min-h-[max(64px,var(--learner-min-target,0px))] items-center rounded-lg border bg-white px-4 text-lg font-extrabold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2"
          style={{ borderColor: tone.border, color: tone.fg }}
        >
          {t("card.backToLesson")}
        </a>
      ) : null}
      {(focus.state === "released" || focus.state === "adult_release" || focus.state === "offline_expiry") &&
      homeHref ? (
        <a
          href={homeHref}
          className="mt-3 inline-flex min-h-[max(64px,var(--learner-min-target,0px))] items-center rounded-lg border bg-white px-4 text-lg font-extrabold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2"
          style={{ borderColor: tone.border, color: tone.fg }}
        >
          {t("card.goHome")}
        </a>
      ) : null}
      {children}
    </section>
  );
}

export interface FocusStatePanelProps {
  learnerId: string;
  /** The narrowed server view, or null when there is none to show. */
  focus: LearnerFocusView | null;
  /** True when the focus read itself failed. Emergency help never depends on it. */
  readFailed?: boolean;
  sessionId?: string | null;
  lessonHref?: string | null;
  homeHref?: string | null;
  /** "pinned" parks emergency help in the corner; "inline" keeps it in flow. */
  assistPlacement?: "pinned" | "inline";
  /** Id for the card heading, so a dialog can be named by it. */
  headingId?: string;
  className?: string;
}

/**
 * Keep both supports inside the current card, even if the read fails.
 *
 * EmergencyAssist is rendered unconditionally, BEFORE anything is known about
 * the session. That is the point: in all eight states, and when the focus read
 * failed outright, the way to a grown-up is on screen. Focus knowledge is a
 * precondition for describing focus, never for asking for help.
 */
export function FocusStatePanel({
  learnerId,
  focus,
  readFailed = false,
  sessionId,
  lessonHref,
  homeHref,
  assistPlacement = "pinned",
  headingId,
  className,
}: FocusStatePanelProps) {
  const t = useTranslations("learner.focus");
  const help = (
    <EmergencyAssist
      key={learnerId}
      learnerId={learnerId}
      showCalmCorner
      className={assistPlacement === "inline" ? "mt-3 flex justify-center" : undefined}
      sessionId={sessionId}
      placement={assistPlacement}
      focusState={focus?.state ?? null}
      scope={focus?.scope ?? null}
    />
  );
  return (
    <div data-testid="focus-state-panel" className={cn("flex flex-col gap-3", className)}>
      {focus ? (
        <FocusStateCard focus={focus} lessonHref={lessonHref} homeHref={homeHref} headingId={headingId}>
          {help}
        </FocusStateCard>
      ) : readFailed ? (
        // A failed read is reported as a failed read. It is not "focus is
        // off", and it is not a reason to hide anything.
        <section
          data-testid="focus-state-unknown"
          aria-labelledby={headingId}
          className="rounded-lg border p-4 text-start [overflow-wrap:anywhere]"
          style={{ background: "var(--slate-100)", borderColor: "var(--slate-200)", color: "var(--slate-600)" }}
        >
          <h2 id={headingId} className="font-heading text-lg font-bold">
            {t("card.unknown.title")}
          </h2>
          <p className="mt-1 text-lg font-semibold leading-relaxed">{t("card.unknown.body")}</p>
          {help}
        </section>
      ) : help}
    </div>
  );
}
