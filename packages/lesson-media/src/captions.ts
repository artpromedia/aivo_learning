/**
 * Caption/timing utilities (design §19).
 *
 * Captions ARE the narration cues — one clause per cue, so caption/
 * narration parity holds by construction. These helpers flatten a script's
 * scene-local cues onto the global timeline, validate the §19 rules, wrap
 * lines for the early-reader format, and serialize WebVTT for the future
 * captions endpoint (web `<track>` support in the video phase).
 */
import type { ExplainerScript } from "./schema.js";
import { MIN_CUE_DURATION_MS } from "./schema.js";

export interface GlobalCaptionCue {
  /** Global start/end on the storyboard timeline. */
  startMs: number;
  endMs: number;
  text: string;
  sceneId: string;
  sceneIndex: number;
  sceneLabel: string;
}

/** Flatten scene-local cues to the global timeline, in order. */
export function globalCues(script: Pick<ExplainerScript, "scenes">): GlobalCaptionCue[] {
  const cues: GlobalCaptionCue[] = [];
  let offset = 0;
  script.scenes.forEach((scene, sceneIndex) => {
    for (const cue of scene.cues) {
      cues.push({
        startMs: offset + cue.atMs,
        endMs: offset + cue.atMs + cue.durationMs,
        text: cue.text,
        sceneId: scene.id,
        sceneIndex,
        sceneLabel: scene.label,
      });
    }
    offset += scene.durationMs;
  });
  return cues;
}

/**
 * The cue under the playhead. Between cues the LAST cue lingers (early
 * readers need time; captions never flash off mid-scene) — null only
 * before the first cue.
 */
export function cueAt(cues: GlobalCaptionCue[], positionMs: number): GlobalCaptionCue | null {
  let current: GlobalCaptionCue | null = null;
  for (const cue of cues) {
    if (positionMs >= cue.startMs && positionMs < cue.endMs) return cue;
    if (positionMs >= cue.startMs) current = cue;
  }
  return current;
}

/** Scene under the playhead (for "Scene 5 of 8 · Worked example"). */
export function sceneAt(
  script: Pick<ExplainerScript, "scenes">,
  positionMs: number,
): { index: number; label: string; startMs: number } {
  let offset = 0;
  for (const [index, scene] of script.scenes.entries()) {
    if (positionMs < offset + scene.durationMs) return { index, label: scene.label, startMs: offset };
    offset += scene.durationMs;
  }
  const last = script.scenes.length - 1;
  return { index: last, label: script.scenes[last]?.label ?? "", startMs: offset };
}

export interface CaptionTimingIssue {
  cueIndex: number;
  problem: "too_short" | "overlap" | "out_of_order";
}

/** §19 timing lint: ≥1.2s per cue, monotonic, non-overlapping. */
export function validateCaptionTiming(cues: GlobalCaptionCue[]): CaptionTimingIssue[] {
  const issues: CaptionTimingIssue[] = [];
  let lastStart = -1;
  let lastEnd = 0;
  cues.forEach((cue, cueIndex) => {
    if (cue.endMs - cue.startMs < MIN_CUE_DURATION_MS) issues.push({ cueIndex, problem: "too_short" });
    if (cue.startMs < lastStart) issues.push({ cueIndex, problem: "out_of_order" });
    if (cue.startMs < lastEnd) issues.push({ cueIndex, problem: "overlap" });
    lastStart = cue.startMs;
    lastEnd = cue.endMs;
  });
  return issues;
}

/**
 * Wrap caption text for display: early-reader format is 1 line × ~28
 * chars, standard 2 × 32 (design §19). Never breaks words.
 */
export function wrapCaption(text: string, maxCharsPerLine = 32, maxLines = 2): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  // Over-long text overflows into extra lines rather than dropping words;
  // renderers scroll it — captions never silently lose narration.
  return lines.slice(0, Math.max(maxLines, lines.length));
}

function vttTime(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const t = Math.floor(ms % 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(t, 3)}`;
}

/** Serialize the storyboard's cues as a WebVTT document. */
export function buildWebVtt(script: Pick<ExplainerScript, "scenes" | "locale">): string {
  const cues = globalCues(script);
  const body = cues
    .map(
      (cue, i) =>
        `${i + 1}\n${vttTime(cue.startMs)} --> ${vttTime(cue.endMs)}\n${wrapCaption(cue.text).join("\n")}`,
    )
    .join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

/** Learner-facing remaining-time words ("40 seconds left") source data. */
export function remainingSeconds(totalDurationMs: number, positionMs: number): number {
  return Math.max(0, Math.round((totalDurationMs - positionMs) / 1000));
}
