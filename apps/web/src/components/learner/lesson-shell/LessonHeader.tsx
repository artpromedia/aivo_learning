"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Shield, Volume2, VolumeX } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { SessionChip, TutorAvatar, type SessionChipState } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import type { WebFocusSessionSnapshot } from "@/lib/focus/guard";
import { FocusStatusChip } from "@/components/learner/focus/FocusStatusChip";
import { FOCUS_RING, tutorInk } from "./identity";

export interface LessonHeaderProps {
  embedded?: boolean;
  tutor: TutorShellIdentity;
  lessonTitle: string | null;
  /** Roadmap stage index 0–5. */
  stageIndex: number;
  /** Minutes left on the weekly pool, only when the caller wants the chip shown. */
  minutesLeft: number | null;
  /** W2 §8 session state for the header chip ("saved" is the resting truth). */
  sessionState: SessionChipState;
  /**
   * Optional label override for the chip (RT D1: the "saving" token triplet
   * doubles as the honest outbox "Saved · syncing" treatment, whose words
   * differ from a completion write's "Saving…"). Absent, the label stays
   * the catalog string for `sessionState`.
   */
  sessionLabel?: string;
  /** Memory-only workspace owns its local durability notice. */
  hideSessionState?: boolean;
  onExit: () => void;
  exiting?: boolean;
  /** Sound-cue toggle (every cue optional; a muted run is fully playable). */
  soundMuted?: boolean;
  onToggleSound?: () => void;
  /**
   * Active Focus session for this learner (server truth). Optional and
   * non-breaking: leaving it out renders the header exactly as before.
   *
   * Passing it (null included) mounts the eight-state Focus chip, which reads
   * the learner-facing state the focus poll published and stays silent when
   * there is nothing true to show. A settled session is still a fact worth
   * showing for a short while, so `null` here is not the same as absent.
   */
  focusSession?: WebFocusSessionSnapshot | null;
}

/**
 * W2 §4.1 shell header (Aivo redesign): tutor avatar tile · name + subject
 * pill · promise line (wide only) · session chip · Save & exit. The Focus
 * chip, weekly-minutes chip, sound toggle and Safe Space marker are
 * production invariants kept alongside the prototype's composition.
 */
export function LessonHeader({
  embedded,
  tutor,
  lessonTitle,
  stageIndex,
  minutesLeft,
  sessionState,
  sessionLabel,
  hideSessionState,
  onExit,
  exiting,
  soundMuted,
  onToggleSound,
  focusSession,
}: LessonHeaderProps) {
  const t = useTranslations("learner.lesson");
  const avatarSrc = `/images/tutors/${tutor.slug}.png`;
  return (
    <header
      className="sticky top-0 z-30 bg-white/95 backdrop-blur"
      style={{ borderBottom: "1px solid var(--learner-warm-divider)" }}
    >
      <div className="mx-auto grid max-w-[1280px] grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 px-4 py-2.5 sm:flex sm:gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-6">
        <div className="flex items-center gap-2 lg:justify-self-start">
          <TutorAvatar name={tutor.name} src={avatarSrc} tintColor={tutor.tint} size={46} />
        </div>
        <div className="order-3 col-span-2 min-w-0 text-center sm:order-none sm:col-span-1 sm:text-start lg:justify-self-center lg:text-center">
          <div className="flex items-center justify-center gap-2 sm:justify-start lg:justify-center">
            {/* The shell's one h1: the tutor owns this room, and the name is
                present in every step state (the prompt heading changes per
                step and is absent on welcome). */}
            <h1 className="truncate font-heading text-lg font-semibold text-ink">{tutor.name}</h1>
            {tutor.subject && (
              <span
                className="hidden whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-[0.05em] sm:inline-block"
                style={{ background: tutor.tint, color: tutorInk(tutor) }}
              >
                {tutor.subject}
              </span>
            )}
          </div>
          {/* Promise line, hidden on phone (W2 §4.1); falls back to the
              lesson title when the identity payload has no promise. */}
          <div className="hidden truncate text-xs font-semibold text-muted sm:block">
            {tutor.promise ?? lessonTitle ?? ""}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-2 lg:ml-0 lg:justify-self-end">
          {focusSession !== undefined && <FocusStatusChip session={focusSession} />}
          {minutesLeft != null && (
            <span role="status" className="whitespace-nowrap rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">
              {t("minutesLeftWeek", { minutes: minutesLeft })}
            </span>
          )}
          <span
            className="hidden whitespace-nowrap rounded-pill px-3 py-1 text-xs font-extrabold md:inline-block"
            style={{ background: tutor.tint, color: tutorInk(tutor) }}
          >
            {t("stageOf", { current: stageIndex + 1, total: 6 })}
          </span>
          {!hideSessionState && <SessionChip state={sessionState} label={sessionLabel ?? t(`session.${sessionState}`)} />}
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={t("a11y.soundToggle")}
              aria-pressed={!soundMuted}
              className={cn("grid size-11 place-items-center rounded-full text-muted hover:bg-primary/5", FOCUS_RING)}
            >
              {soundMuted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
            </button>
          )}
          <span className="hidden items-center gap-1 whitespace-nowrap rounded-pill bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 lg:inline-flex">
            <Shield className="size-3" aria-hidden /> {t("safeSpace")}
          </span>
          {/* No aria-label: the visible "Save & exit" / "Exit" text IS the
              accessible name (WCAG 2.5.3: an override that reorders the
              words breaks say-what-you-see voice control). */}
          {!embedded && <button
            type="button"
            data-testid="lesson-exit"
            onClick={onExit}
            disabled={exiting}
            className={cn(
              "inline-flex min-h-11 items-center whitespace-nowrap rounded-pill bg-white px-3.5 text-sm font-extrabold disabled:opacity-60 sm:px-4",
              FOCUS_RING,
            )}
            style={{
              border: "1.5px solid var(--learner-warm-control-border)",
              color: "var(--learner-warm-ink-soft)",
            }}
          >
            <span className="sm:hidden">{t("exitShort")}</span>
            <span className="hidden sm:inline">{t("saveAndExit")}</span>
          </button>}
        </div>
      </div>
    </header>
  );
}
