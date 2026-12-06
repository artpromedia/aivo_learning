/**
 * Quality checks over the REAL artifacts (Prompt 1 §9). A render that fails
 * any blocking check is never marked ready: the worker records the report
 * and the job ends `failed` — the lesson's storyboard/transcript path is
 * untouched.
 *
 * Checks:
 *   container      ffprobe: H.264 + AAC + caption stream, expected size, duration
 *   duration       encoded file duration matches the measured timeline (±400 ms)
 *   audio_present  the narration is not silent (volumedetect mean)
 *   caption_sync   silencedetect over the narration: every caption window holds
 *                  speech, and no speech falls outside a caption window
 *   caption_timing cues ≥ 1.2 s, monotonic, non-overlapping
 *   layout         no text overflow, no invalid diagram (e.g. 5 of 4 shaded)
 *   contrast       every palette text pair ≥ 4.5:1
 *   fidelity       every string drawn into a frame comes from the storyboard
 *   learner_safety no forbidden clinical/identity vocabulary in any string
 *   language       narration language matches the script's declared language
 */
import { auditLearnerVisibleStrings, MIN_CUE_DURATION_MS } from "@aivo/lesson-media";
import type { LayoutFinding } from "./layout.js";
import type { NarrationFallbackReason } from "./narration-provider.js";
import { auditPaletteContrast } from "./palette.js";
import { runProcess } from "./process.js";
import { timelineCues, type RenderTimeline } from "./timeline.js";
import type { RenderArtifact, RenderableScript, RenderOptions } from "./render.js";
import type { ClipCompositionPlan } from "./generated-clips.js";

export { checkClipPhotosensitivity, type ClipPhotosensitivityCheck, type ClipPhotosensitivityOptions } from "./photosensitivity.js";

export type QcCheckName =
  | "container"
  | "duration"
  | "audio_present"
  | "caption_sync"
  | "caption_timing"
  | "layout"
  | "contrast"
  | "fidelity"
  | "learner_safety"
  | "language";

export interface QcCheck {
  check: QcCheckName;
  passed: boolean;
  detail: string;
}

export interface QualityReport {
  version: "render-qc/1";
  passed: boolean;
  narrationProvider: string;
  narrationFallbackReason?: NarrationFallbackReason;
  c2paManifestDigest?: string;
  c2paRenditionManifestDigests?: { mp4: string; low_data_mp4: string };
  clipComposition?: Pick<ClipCompositionPlan, "requestedMode" | "effectiveMode" | "insertedClipIds" | "rejectedClipIds">;
  checks: QcCheck[];
  measurements: {
    speechSegments: number;
    meanVolumeDb: number | null;
    probedDurationMs: number | null;
  };
}

interface QcInput {
  ffmpeg: string;
  ffprobe: string;
  script: RenderableScript;
  timeline: RenderTimeline;
  narrationProvider: string;
  narrationFallbackReason?: NarrationFallbackReason;
  narrationWav: string;
  artifacts: RenderArtifact[];
  layoutFindings: LayoutFinding[];
  rendered: Array<{ sceneId: string; strings: string[] }>;
  options: RenderOptions;
}

interface Interval {
  start: number;
  end: number;
}

/** Speech intervals = the complement of detected silences over [0, total]. */
export function speechIntervalsFrom(stderr: string, totalMs: number): Interval[] {
  const silences: Interval[] = [];
  let open: number | null = null;
  for (const line of stderr.split("\n")) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (s) open = Math.max(0, Math.round(Number(s[1]) * 1000));
    const e = line.match(/silence_end:\s*([\d.]+)/);
    if (e) {
      silences.push({ start: open ?? 0, end: Math.round(Number(e[1]) * 1000) });
      open = null;
    }
  }
  if (open !== null) silences.push({ start: open, end: totalMs });
  const speech: Interval[] = [];
  let cursor = 0;
  for (const sil of silences.sort((a, b) => a.start - b.start)) {
    if (sil.start > cursor) speech.push({ start: cursor, end: sil.start });
    cursor = Math.max(cursor, sil.end);
  }
  if (cursor < totalMs) speech.push({ start: cursor, end: totalMs });
  return speech.filter((i) => i.end - i.start >= 80);
}

function overlap(a: Interval, b: Interval): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/** Pure caption↔speech alignment (exported for tests). */
export function alignCaptionsToSpeech(cues: Interval[], speech: Interval[], toleranceMs = 300): { passed: boolean; detail: string } {
  const silentCues = cues.filter((c) => speech.reduce((a, s) => a + overlap(c, s), 0) < (c.end - c.start) * 0.4);
  const orphanSpeech = speech.filter((s) => {
    const widened = cues.map((c) => ({ start: c.start - toleranceMs, end: c.end + toleranceMs }));
    const covered = widened.reduce((a, c) => a + overlap(s, c), 0);
    return covered < (s.end - s.start) * 0.8;
  });
  if (silentCues.length === 0 && orphanSpeech.length === 0) {
    return { passed: true, detail: `${cues.length} caption cues each hold speech; ${speech.length} speech segments all inside caption windows` };
  }
  return {
    passed: false,
    detail: [
      silentCues.length ? `${silentCues.length} caption cue(s) without audio (first at ${silentCues[0]!.start}ms)` : null,
      orphanSpeech.length ? `${orphanSpeech.length} speech segment(s) outside any caption (first at ${orphanSpeech[0]!.start}ms)` : null,
    ].filter(Boolean).join("; "),
  };
}

function allowedStrings(script: RenderableScript): Set<string> {
  const out = new Set<string>([script.tutorName, "Goal", `${script.tutorName} · your tutor (a recorded, computer-voiced explanation)`]);
  for (const s of script.sections ?? []) out.add(s.title);
  for (const scene of script.scenes) {
    out.add(scene.label);
    for (const sec of script.sections ?? []) if (sec.sceneIds.includes(scene.id)) out.add(`${sec.title} · ${scene.label}`);
    for (const t of scene.onScreenText) out.add(t);
    for (const c of scene.cues) out.add(c.text);
    const v = scene.visual;
    if (!v) continue;
    switch (v.type) {
      case "goalCard": out.add(v.text); break;
      case "chips": case "keyIdeas": v.items.forEach((i, n) => { out.add(i); out.add(`${n + 1}.`); }); break;
      case "bars": v.bars.forEach((b) => out.add(b.label)); break;
      case "sentence": out.add(v.words.join(" ")); break;
      case "scene": out.add(v.caption); break;
      case "compare": out.add(v.left); out.add(v.right); out.add(v.verdict); break;
      case "codeTrace": v.blocks.forEach((b, i) => out.add(`${i + 1}. ${b}`)); if (v.runLine) out.add(v.runLine); break;
      case "tutor": out.add(script.tutorName.slice(0, 1).toUpperCase()); break;
    }
  }
  return out;
}

export async function runQualityChecks(input: QcInput): Promise<QualityReport> {
  const checks: QcCheck[] = [];
  const step = input.options.stepTimeoutMs ?? 60_000;
  const mp4 = input.artifacts.find((a) => a.kind === "mp4")!;

  // container + duration
  let probedDurationMs: number | null = null;
  try {
    const r = await runProcess(input.ffprobe, ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", mp4.path], { timeoutMs: step, signal: input.options.signal });
    const probe = JSON.parse(r.stdout) as { streams: Array<{ codec_type: string; codec_name: string; width?: number; height?: number; tags?: { language?: string } }>; format: { duration?: string } };
    const video = probe.streams.find((s) => s.codec_type === "video");
    const audio = probe.streams.find((s) => s.codec_type === "audio");
    const subs = probe.streams.find((s) => s.codec_type === "subtitle");
    probedDurationMs = Math.round(Number(probe.format.duration ?? 0) * 1000);
    const ok = video?.codec_name === "h264" && video.width === mp4.width && video.height === mp4.height && audio?.codec_name === "aac" && subs?.codec_name === "mov_text";
    checks.push({ check: "container", passed: Boolean(ok), detail: `video=${video?.codec_name}/${video?.width}x${video?.height} audio=${audio?.codec_name}(${audio?.tags?.language ?? "?"}) captions=${subs?.codec_name ?? "none"}` });
    const drift = Math.abs(probedDurationMs - input.timeline.encodedDurationMs);
    checks.push({ check: "duration", passed: drift <= 400, detail: `file ${probedDurationMs}ms vs timeline ${input.timeline.encodedDurationMs}ms (planned ${input.timeline.plannedDurationMs}ms)` });
  } catch (err) {
    checks.push({ check: "container", passed: false, detail: `ffprobe failed: ${String(err)}` });
    checks.push({ check: "duration", passed: false, detail: "not measurable" });
  }

  // audio present
  let meanVolumeDb: number | null = null;
  try {
    const r = await runProcess(input.ffmpeg, ["-hide_banner", "-nostats", "-i", input.narrationWav, "-af", "volumedetect", "-f", "null", "-"], { timeoutMs: step, signal: input.options.signal });
    const m = r.stderr.match(/mean_volume:\s*(-?[\d.]+) dB/);
    meanVolumeDb = m ? Number(m[1]) : null;
    checks.push({ check: "audio_present", passed: meanVolumeDb !== null && meanVolumeDb > -45, detail: `mean volume ${meanVolumeDb ?? "unknown"} dB` });
  } catch (err) {
    checks.push({ check: "audio_present", passed: false, detail: `volumedetect failed: ${String(err)}` });
  }

  // caption ↔ audio sync on the narration actually encoded
  let speechSegments = 0;
  try {
    const r = await runProcess(input.ffmpeg, ["-hide_banner", "-nostats", "-i", input.narrationWav, "-af", "silencedetect=noise=-38dB:d=0.18", "-f", "null", "-"], { timeoutMs: step, signal: input.options.signal });
    const speech = speechIntervalsFrom(r.stderr, input.timeline.encodedDurationMs);
    speechSegments = speech.length;
    const cues = timelineCues(input.timeline).map((c) => ({ start: c.startMs, end: c.endMs }));
    const aligned = alignCaptionsToSpeech(cues, speech);
    checks.push({ check: "caption_sync", passed: aligned.passed, detail: aligned.detail });
  } catch (err) {
    checks.push({ check: "caption_sync", passed: false, detail: `silencedetect failed: ${String(err)}` });
  }

  // caption timing lint
  const cues = timelineCues(input.timeline);
  const badTiming = cues.filter((c, i) => c.endMs - c.startMs < MIN_CUE_DURATION_MS || (i > 0 && c.startMs < cues[i - 1]!.endMs));
  checks.push({ check: "caption_timing", passed: badTiming.length === 0, detail: badTiming.length ? `${badTiming.length} cue(s) too short or overlapping` : `${cues.length} cues monotonic and non-overlapping` });

  // layout
  checks.push({ check: "layout", passed: input.layoutFindings.length === 0, detail: input.layoutFindings.length ? input.layoutFindings.map((f) => `${f.sceneId}: ${f.kind} ${f.detail}`).join("; ") : "no overflow, every diagram valid" });

  // contrast
  const contrast = auditPaletteContrast();
  const failing = contrast.filter((c) => !c.passes);
  checks.push({ check: "contrast", passed: failing.length === 0, detail: failing.length ? failing.map((c) => `${c.foreground}/${c.background} ${c.ratio}:1`).join(", ") : `all ${contrast.length} text pairs ≥ 4.5:1 (min ${Math.min(...contrast.map((c) => c.ratio))}:1)` });

  // fidelity: nothing drawn that the storyboard does not carry
  const allowed = allowedStrings(input.script);
  const invented = input.rendered.flatMap((r) => r.strings.filter((s) => !allowed.has(s)).map((s) => `${r.sceneId}: "${s.slice(0, 40)}"`));
  checks.push({ check: "fidelity", passed: invented.length === 0, detail: invented.length ? `strings not in the storyboard: ${invented.join("; ")}` : "every drawn string comes from the validated storyboard" });

  // learner safety
  const strings = [...allowed, ...input.timeline.scenes.map((s) => s.description)];
  const findings = auditLearnerVisibleStrings(strings);
  checks.push({ check: "learner_safety", passed: findings.length === 0, detail: findings.length ? `${findings.length} forbidden-vocabulary finding(s)` : "no clinical/identity vocabulary" });

  // language
  const declared = String(input.script.locale).toLowerCase().split("-")[0];
  checks.push({ check: "language", passed: declared === input.timeline.language, detail: `script ${input.script.locale}, narration ${input.timeline.language}` });

  return {
    version: "render-qc/1",
    passed: checks.every((c) => c.passed),
    narrationProvider: input.narrationProvider,
    ...(input.narrationFallbackReason ? { narrationFallbackReason: input.narrationFallbackReason } : {}),
    checks,
    measurements: { speechSegments, meanVolumeDb, probedDurationMs },
  };
}
