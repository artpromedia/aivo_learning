"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Shield, Volume2, VolumeX } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { SessionChip, TutorAvatar, type SessionChipState } from "@aivo/learner-ui";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { cn } from "@/lib/cn";
import type { WebFocusSessionSnapshot } from "@/lib/focus/guard";
import { FocusStatusChip } from "@/components/learner/focus/FocusStatusChip";
import { StagePhaseTrack } from "@/components/learner/stage/StagePhaseTrack";
import { FOCUS_RING, tutorInk } from "./identity";

export interface LessonHeaderProps {
  embedded?: boolean;
  tutor: TutorShellIdentity;
  lessonTitle: string | null;
  /** Roadmap stage index 0–5. */
  stageIndex: number;
  /** Minutes left on the weekly pool, only when the caller wants the chip shown. */
  minutesLeft: number | null;
  hideCountdown?: boolean;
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
  /** The current learner and lesson, even if the Focus lookup failed. */
  learnerId?: string;
  sessionId?: string | null;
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
  hideCountdown,
  sessionState,
  sessionLabel,
  hideSessionState,
  onExit,
  exiting,
  soundMuted,
  onToggleSound,
  focusSession,
  learnerId,
  sessionId,
}: LessonHeaderProps) {
  const t = useTranslations("learner.lesson");
  const avatarSrc = `/images/tutors/${tutor.slug}.png`;
  return (
    <header
      className={cn(
        "sticky top-0 z-30 [--header-target:max(var(--access-learner-target),var(--learner-min-target,0px))]",
        "[[data-register=prek2]_&]:[--header-target:max(var(--register-prek2-target),var(--access-learner-target),var(--learner-min-target,0px))]",
        embedded ? "bg-transparent" : "bg-canvas",
      )}
      style={embedded ? undefined : { borderBottom: "1px solid var(--border-default)" }}
    >
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
        <div className="flex min-w-0 max-w-full items-center gap-2 sm:gap-3">
          <AivoLogo className="h-auto w-20 shrink-0 sm:w-24" />
          <TutorAvatar name={tutor.name} src={avatarSrc} tintColor={tutor.tint} size={44} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {/* The shell's one h1: the tutor owns this room, and the name is
                  present in every step state (the prompt heading changes per
                  step and is absent on welcome). */}
              <h1 className="truncate font-heading text-lg font-bold text-ink">{tutor.name}</h1>
              {tutor.subject && (
                <span
                  className="hidden whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold sm:inline-block"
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
        </div>
        {!embedded && (
          <div className="order-3 flex w-full justify-center border-t border-default pt-2 md:order-2 md:w-auto md:border-t-0 md:pt-0">
            <StagePhaseTrack stageIndex={stageIndex} />
          </div>
        )}
        <div className="order-2 flex max-w-full flex-wrap items-center gap-2 md:order-3">
          {focusSession !== undefined && <FocusStatusChip session={focusSession} learnerId={learnerId} sessionId={sessionId} hideCountdown={hideCountdown} />}
          {!hideCountdown && minutesLeft != null && (
            <span role="status" className="whitespace-nowrap rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">
              {t("minutesLeftWeek", { minutes: minutesLeft })}
            </span>
          )}
          <span
            className="hidden whitespace-nowrap rounded-pill px-3 py-1 text-xs font-extrabold lg:inline-block"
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
              className={cn("grid size-[var(--header-target)] place-items-center rounded-full text-muted hover:bg-primary/5 focus-visible:ring-[var(--access-focus)]", FOCUS_RING)}
            >
              {soundMuted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
            </button>
          )}
          <span className="hidden items-center gap-1 whitespace-nowrap rounded-pill bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 xl:inline-flex">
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
              "inline-flex min-h-[var(--header-target)] min-w-[var(--header-target)] items-center justify-center rounded-full border border-default bg-card px-4 text-lg focus-visible:ring-[var(--access-focus)] font-bold text-ink hover:border-action disabled:opacity-60",
              FOCUS_RING,
            )}
          >
            <span className="sm:hidden">{t("exitShort")}</span>
            <span className="hidden sm:inline">{t("saveAndExit")}</span>
          </button>}
        </div>
      </div>
    </header>
  );
}
