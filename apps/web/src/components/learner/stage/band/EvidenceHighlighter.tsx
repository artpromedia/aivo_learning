"use client";

/**
 * EvidenceHighlighter — the flagship `evidence` band interface: a claim
 * card plus sentences; the learner highlights the one that is DIRECT
 * evidence and confirms. Wrong picks stay visible but dimmed (work on the
 * board) with the design's background-vs-evidence nudge; nothing turns
 * red. Miss #1 auto-reveals the scene's nudge, miss #2 opens
 * solve-together — both land on the host's support rail.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { SupportLadder } from "./useSupportLadder";

export interface EvidenceHighlighterProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  ladder: SupportLadder;
}

export function EvidenceHighlighter({ scene, tutor, awaitingNext, sound, ladder }: EvidenceHighlighterProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const activity = scene.bandActivity?.kind === "evidence" ? scene.bandActivity : null;
  const claim = activity?.claim ?? "";
  const sentences = activity?.sentences ?? [];

  const [selected, setSelected] = React.useState(-1);
  const [tried, setTried] = React.useState<number[]>([]);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  // D01 §1: a verdict the HOST landed for the response this interface sent
  // and never saw verified (the reconnect resend of the same attempt key)
  // is shown here exactly as this interface's own landing would show it.
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  React.useEffect(() => {
    if (ladder.hostLanding) setStatus(ladder.hostLanding.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostLandingSeq]);
  const locked = ladder.resolved || awaitingNext || ladder.pending;

  const confirm = () => {
    if (selected < 0 || locked) return;
    const wrongMessage = scene.oops ?? t("missEvidence");
    const picked = selected;
    const before = status;
    setStatus(t("checking"));
    void ladder.landed({ value: picked }, { wrongMessage }).then((landing) => {
      if (landing === "dropped") {
        setStatus(before); // not sent (already pending): nothing was checked (fix 4)
        return;
      }
      if (landing === "right") {
        setStatus(ladder.serverFeedback() ?? scene.prompt);
        return;
      }
      if (landing === "unverified") {
        setStatus(ladder.unverifiedMessage);
        return;
      }
      // The sentence they tried stays on the board, dimmed — never removed,
      // never red: ruling one out IS the reading skill.
      setTried((prev) => (prev.includes(picked) ? prev : [...prev, picked]));
      setStatus(wrongMessage);
    });
  };

  const nudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  return (
    <div className="rounded-lg bg-white p-5 shadow-md">
      <div className="mb-3 inline-flex items-center gap-2 rounded-pill border px-3.5 py-1.5" style={{ background: "#ECFDF5", borderColor: "#A7F3D0" }}>
        <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "#047857" }}>
          {t("claimLabel")}
        </span>
        <span className="text-sm font-extrabold text-slate-900">{claim}</span>
      </div>
      <div role="radiogroup" aria-label={t("tapSentence")} className="flex flex-col gap-2">
        {sentences.map((sentence, i) => {
          const isSelected = selected === i;
          const isTried = tried.includes(i);
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={locked}
              onClick={() => {
                setSelected(i);
                sound.cue("pick");
              }}
              className={cn(
                "min-h-[44px] rounded-lg border-2 px-3.5 py-2.5 text-left text-base font-bold leading-relaxed text-slate-700 transition",
                FOCUS_RING,
                isSelected ? "shadow-sm" : "border-slate-100 hover:bg-slate-50",
                isTried && !isSelected && "opacity-50",
              )}
              style={isSelected ? { borderColor: tutor.color, background: tutor.tint, ...ringStyle(tutor.color) } : ringStyle(tutor.color)}
            >
              {isSelected && <LearnerUiIcon name="highlighter" className="mr-1 inline size-4 align-text-bottom" />}
              {sentence}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" role="status" className="mt-3 text-xs font-extrabold text-slate-500">
        {status}
      </p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill border border-slate-200 bg-white px-4 text-sm font-extrabold text-slate-600 hover:bg-slate-50", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
        <button
          type="button"
          disabled={selected < 0 || locked}
          onClick={confirm}
          className={cn("h-12 rounded-pill px-6 font-heading text-base font-semibold text-white disabled:opacity-50", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("evidenceConfirm")}
        </button>
      </div>
    </div>
  );
}
