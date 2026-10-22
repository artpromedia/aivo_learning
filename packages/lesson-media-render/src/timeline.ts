/**
 * The ENCODED timeline: every cue's start/end measured from the narration
 * audio actually synthesized. Captions are serialized from this, so their
 * timing describes the audio that exists — never the storyboard estimate.
 */
import { wrapCaption } from "@aivo/lesson-media";

export interface TimelineCue {
  startMs: number;
  endMs: number;
  text: string;
}

export interface TimelineScene {
  sceneId: string;
  label: string;
  section: string | null;
  startMs: number;
  durationMs: number;
  /** The storyboard's planned scene duration (intended rendition). */
  plannedDurationMs: number;
  cues: TimelineCue[];
  description: string;
}

export interface RenderTimeline {
  /** Storyboard's intended duration. */
  plannedDurationMs: number;
  /** Duration of the encoded rendition (measured narration + settles). */
  encodedDurationMs: number;
  scenes: TimelineScene[];
  /** Language of the narration actually synthesized. */
  language: string;
}

function vttTime(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const t = Math.floor(ms % 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(t, 3)}`;
}

export function timelineCues(timeline: RenderTimeline): TimelineCue[] {
  return timeline.scenes.flatMap((s) => s.cues);
}

/** WebVTT with a language header note; cue text wrapped for readability. */
export function buildWebVttFromTimeline(timeline: RenderTimeline): string {
  const body = timelineCues(timeline)
    .map((cue, i) => `${i + 1}\n${vttTime(cue.startMs)} --> ${vttTime(cue.endMs)}\n${wrapCaption(cue.text, 42, 2).join("\n")}`)
    .join("\n\n");
  return `WEBVTT\nKind: captions\nLanguage: ${timeline.language}\n\n${body}\n`;
}
