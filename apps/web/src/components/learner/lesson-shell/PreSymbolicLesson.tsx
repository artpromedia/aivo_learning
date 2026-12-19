"use client";

/**
 * W2 §3 Pre-Symbolic cause-and-effect screen (Aivo redesign): for this
 * profile the entire lesson shell is replaced by ONE giant cause-effect tile.
 * Tap and the tutor responds with the word spoken aloud (real speech output),
 * and the interaction lands in the durable session event log.
 *
 * Motion budget is ZERO at this profile (the shared density contract, plus
 * the implementation prompt's hard rule), so the prototype's pulse animation
 * is intentionally not rendered. No roadmap, no session pill, no CTA.
 *
 * D1 rule 6: this screen replaces the shell, INCLUDING the support tray, so
 * it carries its own support floor instead. The row below the tile is that
 * floor in the representation this profile asks for: icon-first, one row,
 * huge targets, and a real word under every icon. Hear it, help, break, save
 * and exit, and get help now are all reachable in one press from the lesson,
 * exactly as they are in the tray. What this screen does NOT get is the rest
 * of the shell: no hint ladder, no chat, no roadmap, nothing that would turn
 * a cause-and-effect surface back into the standard lesson.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { cn } from "@/lib/cn";
import { openHelp } from "@/lib/help";
import { FOCUS_RING } from "./identity";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";

/** Per-tutor cause-effect emoji (W2 §3 PRE map, approved copy); the word is
 *  the catalog's `learner.lesson.presym.tiles.<tutor>`. */
export const PRESYM_TILES: Record<string, { emoji: string }> = {
  nova: { emoji: "🔵" },
  sage: { emoji: "📖" },
  spark: { emoji: "💧" },
  chrono: { emoji: "🕰️" },
  pixel: { emoji: "🤖" },
  echo: { emoji: "🎵" },
  harmony: { emoji: "💜" },
  atlas: { emoji: "🌍" },
  cadence: { emoji: "🥁" },
  vigor: { emoji: "🏃" },
  lingua: { emoji: "👋" },
  forge: { emoji: "⚙️" },
  compass: { emoji: "⭐" },
  muse: { emoji: "🎨" },
};

/** One floor cell: icon over word, 92px, identical at every width. */
const FLOOR_CELL =
  "flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-lg px-2 text-center text-lg font-extrabold";

export interface PreSymbolicLessonProps {
  tutor: TutorShellIdentity;
  /** Speaks through the shell's real speech seam (never fakes audio). */
  speak: (text: string) => void;
  /** Durable session event sink: every tap is a real logged interaction. */
  onTileEvent: (payload: Record<string, string | number | boolean>) => void;
  onBreak: () => void;
  /** Save the session and leave, through the shell's one exit path. */
  onSaveExit?: () => void;
  /** Pinned emergency help. Never gated, never asks why. */
  onEmergencyAssist?: () => void;
}

export function PreSymbolicLesson({
  tutor,
  speak,
  onTileEvent,
  onBreak,
  onSaveExit,
  onEmergencyAssist,
}: PreSymbolicLessonProps) {
  const t = useTranslations("learner.lesson.presym");
  const tSupport = useTranslations("learner.lesson.support");
  const tFocus = useTranslations("learner.focus");
  const tSubject = useTranslations("subjectNames");
  const rawSubject = subjectKeyForTutor(tutor.slug) ?? tutor.subject ?? "";
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";
  const tile = PRESYM_TILES[tutor.slug]
    ? // i18n-dynamic: every PRESYM_TILES id has a learner.lesson.presym.tiles.<id> entry.
      { emoji: PRESYM_TILES[tutor.slug].emoji, word: t(`tiles.${tutor.slug}`) }
    : { emoji: tutor.emoji, word: subjectLabel };
  const [taps, setTaps] = React.useState(0);

  const onTile = () => {
    speak(tile.word);
    setTaps((n) => n + 1);
    onTileEvent({ presym: true, word: tile.word, taps: taps + 1 });
  };

  return (
    <main
      id="main"
      className="flex min-h-[85vh] flex-col gap-[18px] p-6"
      style={{ background: "var(--learner-warm-page)" }}
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="flex size-[72px] shrink-0 items-center justify-center rounded-2xl border border-subtle bg-surface text-ink"
        >
          <SubjectIcon subjectKey={rawSubject} tutorId={tutor.slug} className="size-9" />
        </span>
        <h1 className="flex-1 font-heading text-2xl font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
          {subjectLabel}
        </h1>
      </div>

      <button
        type="button"
        aria-label={t("tapFor", { word: tile.word })}
        onClick={onTile}
        className={cn(
          "flex min-h-[200px] flex-1 flex-col items-center justify-center gap-3 rounded-lg text-white transition-transform active:scale-[0.98]",
          FOCUS_RING,
        )}
        style={{
          border: `4px solid ${tutor.color}`,
          background: "linear-gradient(150deg, var(--brand-600), var(--brand-700))",
          boxShadow: "0 14px 34px rgba(91,33,182,0.35)",
        }}
      >
        <span aria-hidden className="text-[110px] leading-none">{tile.emoji}</span>
        <span className="font-heading text-3xl font-semibold">{tile.word}</span>
      </button>

      {/* The support floor for this screen (rule 6). Icon-first with a real
          word under every icon: a label is never emoji-only, whatever the
          representation. Targets are 92px, well past this profile's floor. */}
      <nav aria-label={tSupport("label")} className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => speak(tile.word)}
          className={cn(FLOOR_CELL, FOCUS_RING)}
          style={{
            border: "2.5px solid var(--learner-floor-border)",
            background: "var(--learner-floor-bg)",
            color: "var(--learner-floor-fg)",
          }}
        >
          <LearnerUiIcon name="volume" className="size-6" /> {t("hearIt")}
        </button>
        <button
          type="button"
          onClick={() => openHelp()}
          className={cn(FLOOR_CELL, FOCUS_RING)}
          style={{ border: "2.5px solid #F4D9A6", background: "#FFF7E6", color: "#8A5A00" }}
        >
          <LearnerUiIcon name="hand" className="size-6" /> {t("help")}
        </button>
        <button
          type="button"
          onClick={onBreak}
          className={cn(FLOOR_CELL, FOCUS_RING)}
          style={{
            border: "2.5px solid var(--learner-warm-calm-border)",
            background: "var(--learner-warm-calm-bg)",
            color: "var(--learner-warm-calm-fg)",
          }}
        >
          <LearnerUiIcon name="waves" className="size-6" /> {t("break")}
        </button>
        {onSaveExit && (
          <button
            type="button"
            onClick={onSaveExit}
            className={cn(FLOOR_CELL, FOCUS_RING)}
            style={{
              border: "2.5px solid var(--learner-warm-control-border)",
              background: "var(--card)",
              color: "var(--learner-warm-ink)",
            }}
          >
            <LearnerUiIcon name="save" className="size-6" /> {tSupport("saveExit")}
          </button>
        )}
        {onEmergencyAssist && (
          <button
            type="button"
            onClick={onEmergencyAssist}
            className={cn(FLOOR_CELL, FOCUS_RING)}
            style={{
              border: "2.5px solid var(--state-recovery-fg)",
              background: "var(--state-recovery-bg)",
              color: "var(--state-recovery-fg)",
            }}
          >
            <LearnerUiIcon name="lifeBuoy" className="size-6" /> {tFocus("emergency")}
          </button>
        )}
      </nav>
    </main>
  );
}
