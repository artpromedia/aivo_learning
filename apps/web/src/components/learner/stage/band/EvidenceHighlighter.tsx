"use client";

/**
 * EvidenceHighlighter — the flagship `evidence` band interface: a claim
 * card plus sentences; the learner highlights the one that is DIRECT
 * evidence and confirms. Wrong picks stay visible (work on the board)
 * with the design's background-vs-evidence nudge; nothing turns red.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { SceneSpec } from "@aivo/content-pack";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";

export interface EvidenceHighlighterProps {
  scene: SceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  onSubmit: (response: { sceneResponse: Record<string, unknown> }, opts: { hintsUsed: number }) => void;
}

export function EvidenceHighlighter({ scene, tutor, awaitingNext, sound, onSubmit }: EvidenceHighlighterProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const activity = scene.bandActivity?.kind === "evidence" ? scene.bandActivity : null;
  const claim = activity?.claim ?? "";
  const sentences = activity?.sentences ?? [];

  const [selected, setSelected] = React.useState(-1);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const submittedRef = React.useRef(false);

  const confirm = () => {
    if (selected < 0 || awaitingNext || submittedRef.current) return;
    submittedRef.current = true;
    onSubmit({ sceneResponse: { value: selected } }, { hintsUsed });
  };

  const nudge = () => {
    if (scene.nudge) setStatus(scene.nudge);
    setHintsUsed((h) => h + 1);
    sound.cue("tap");
  };

  return (
    <div className="rounded-[22px] bg-white p-5 shadow-md">
      <div className="mb-3 inline-flex items-center gap-2 rounded-pill border px-3.5 py-1.5" style={{ background: "#ECFDF5", borderColor: "#A7F3D0" }}>
        <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: "#047857" }}>
          {t("claimLabel")}
        </span>
        <span className="text-[14.5px] font-extrabold text-slate-900">{claim}</span>
      </div>
      <div role="radiogroup" aria-label={t("tapSentence")} className="flex flex-col gap-2">
        {sentences.map((sentence, i) => {
          const isSelected = selected === i;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={awaitingNext}
              onClick={() => {
                setSelected(i);
                sound.cue("pick");
              }}
              className={cn(
                "min-h-[44px] rounded-[14px] border-2 px-3.5 py-2.5 text-left text-[15.5px] font-bold leading-relaxed text-slate-700 transition",
                FOCUS_RING,
                isSelected ? "shadow-sm" : "border-slate-100 hover:bg-slate-50",
              )}
              style={isSelected ? { borderColor: tutor.color, background: tutor.tint, ...ringStyle(tutor.color) } : ringStyle(tutor.color)}
            >
              {isSelected && <span aria-hidden>🖍️ </span>}
              {sentence}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" role="status" className="mt-3 text-[12.5px] font-extrabold text-slate-500">
        {status}
      </p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill border border-slate-200 bg-white px-4 text-[13.5px] font-extrabold text-slate-600 hover:bg-slate-50", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
        <button
          type="button"
          disabled={selected < 0 || awaitingNext}
          onClick={confirm}
          className={cn("h-12 rounded-pill px-6 font-heading text-[16px] font-semibold text-white disabled:opacity-50", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("evidenceConfirm")}
        </button>
      </div>
    </div>
  );
}
