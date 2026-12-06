/**
 * Deterministic narrated-video renderer (Profile Visibility & Recap pack,
 * Prompt 1 §8–§9). Turns a validated storyboard (quick `lesson-explainer/1`
 * or expanded `lesson-explainer-expanded/1`) into real, playable renditions:
 *
 *   mp4          1280×720 H.264 + AAC, faststart, soft caption track (mov_text)
 *   low_data_mp4 640×360, lower bitrate, same audio and captions
 *   audio        AAC audio-only (no-video path)
 *   poster       PNG of the first idea scene
 *   captions     WebVTT timed to the ACTUAL narration audio
 *   transcript   JSON: per-scene narration + visual description, actual times
 *
 * Narration is synthesized cue by cue with the selected speech engine
 * and every cue's real audio
 * duration is MEASURED; the scene and caption timeline is built from those
 * measurements, so captions are aligned to the audio that exists, not to a
 * planned estimate. The planned storyboard duration stays the intended
 * content rendition; the encoded timeline is reported beside it.
 *
 * Nothing here holds learner identity: inputs are the PII-free storyboard
 * and render parameters; every file name is fixed (`scene-3.png`,
 * `narration.wav`), never derived from a learner or a lesson title.
 */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile, copyFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MIN_CUE_DURATION_MS, type ApprovedGeneratedClip, type ExplainerScene } from "@aivo/lesson-media";
import { buildWebVttFromTimeline, type RenderTimeline, type TimelineScene } from "./timeline.js";
import { layoutScene, FRAME_HEIGHT, FRAME_WIDTH, type LayoutFinding } from "./layout.js";
import { runProcess } from "./process.js";
import { runQualityChecks, type QualityReport } from "./qc.js";
import {
  iso639_2Language,
  normalizeLanguageCode,
  parseWavDurationMs,
  PLATFORM_NARRATION_LANGUAGES,
  resolveDefaultNarrationProvider,
  withNarrationFallback,
  type NarrationEngineDescriptor,
  type NarrationFallbackReason,
  type NarrationProvider,
} from "./narration-provider.js";
import { composeSlideshowWithApprovedClips, type ClipCompositionPlan } from "./generated-clips.js";
import { signGeneratedRendition, type C2paSigningOptions } from "./c2pa.js";

export const RENDERER_VERSION = "deterministic-video-renderer/1" as const;
/** Default local-dev speech engine descriptor (libflite, English only). */
export const NARRATION_ENGINE = { engine: "libflite", voice: "slt", language: "en", provider: "libflite" } as const;
/** Languages qualified for local libflite rendering (owned TTS covers PLATFORM_NARRATION_LANGUAGES). */
export const RENDER_LANGUAGES = ["en"] as const;
export { PLATFORM_NARRATION_LANGUAGES };

export const RENDITION_KINDS = ["mp4", "low_data_mp4", "audio", "poster", "captions", "transcript"] as const;
export type RenditionKind = (typeof RENDITION_KINDS)[number];

export const CONTENT_TYPES: Record<RenditionKind, string> = {
  mp4: "video/mp4",
  low_data_mp4: "video/mp4",
  audio: "audio/mp4",
  poster: "image/png",
  captions: "text/vtt",
  transcript: "application/json",
};

/** The storyboard shape the renderer consumes (both schema versions satisfy it). */
export interface RenderableScript {
  schemaVersion: string;
  locale: string;
  narrationPace?: "early_reader";
  tutorName: string;
  lessonTitle: string;
  totalDurationMs: number;
  scenes: ExplainerScene[];
  sections?: Array<{ title: string; sceneIds: string[] }>;
}

export interface RenderArtifact {
  kind: RenditionKind;
  /** Local path inside the render's output dir (the worker uploads it). */
  path: string;
  fileName: string;
  contentType: string;
  bytes: number;
  /** sha256:<hex> */
  checksum: string;
  width?: number;
  height?: number;
  durationMs?: number;
  containsGeneratedClips?: boolean;
  c2paManifestDigest?: string;
}

export interface RenderResult {
  rendererVersion: typeof RENDERER_VERSION;
  ffmpegVersion: string;
  narration: NarrationEngineDescriptor;
  timeline: RenderTimeline;
  artifacts: RenderArtifact[];
  qc: QualityReport;
  timings: { narrationMs: number; framesMs: number; encodeMs: number; qcMs: number; totalMs: number };
  outDir: string;
  /** Composition summary when deterministic_plus_generated_clips is active. */
  clipComposition?: ClipCompositionPlan;
}

export class RenderRefusal extends Error {
  constructor(public readonly reason: "language_unsupported" | "empty_script", message: string) {
    super(message);
    this.name = "RenderRefusal";
  }
}

export interface RenderOptions {
  ffmpegPath?: string;
  ffprobePath?: string;
  /** Per-process wall-clock limit. */
  stepTimeoutMs?: number;
  /** Total encode budget for one rendition. */
  encodeTimeoutMs?: number;
  signal?: AbortSignal;
  /** Where artifacts land (created). Defaults to a fresh temp dir. */
  outDir?: string;
  /** Keep the scratch working dir (debugging). */
  keepWorkDir?: boolean;
  /**
   * Narration provider override. Defaults to OwnedTtsNarrationProvider when
   * `AIVO_OWNED_TTS_URL` is configured. If owned TTS is unavailable, all cues
   * are synthesized locally, using libflite for English and espeak-ng for
   * the other supported languages.
   */
  narrationProvider?: NarrationProvider;
  /** Target explainer render mode. Defaults to `deterministic_video`. */
  explainerMode?: "deterministic_video" | "deterministic_plus_generated_clips";
  /** Gate-verified clips eligible for insertion in `deterministic_plus_generated_clips`. */
  approvedClips?: ApprovedGeneratedClip[];
  /** When true (daily tenant budget reached), forces slideshow-only fallback. */
  budgetFallbackToSlideshowOnly?: boolean;
  /** Explicit signing configuration is mandatory when generated clips are inserted. */
  c2pa?: C2paSigningOptions;
}

export interface NarrationCaptionsResult {
  narration: NarrationEngineDescriptor;
  timeline: RenderTimeline;
  captionsVtt: string;
  transcript: {
    language: string;
    narration: string;
    sections: string[];
    blocks: Array<{
      sceneId: string;
      label: string;
      section: string | null;
      startMs: number;
      text: string;
      description: string;
    }>;
  };
  captionsPath: string;
  transcriptPath: string;
  outDir: string;
}

const CUE_GAP_MS = 250;
const SCENE_SETTLE_MS = 900;

function sha256File(buf: Buffer): string {
  return `sha256:${createHash("sha256").update(buf).digest("hex")}`;
}

function safeText(text: string): string {
  // Control characters out; the text goes to TTS safely, never a filter string.
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

async function probeDurationMs(ffprobe: string, file: string, opts: RenderOptions): Promise<number> {
  const buf = await readFile(file);
  const wavMs = parseWavDurationMs(buf);
  if (wavMs !== null && wavMs > 0) return wavMs;
  const r = await runProcess(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { timeoutMs: opts.stepTimeoutMs ?? 30_000, signal: opts.signal });
  const seconds = Number(r.stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`could not measure duration of ${path.basename(file)}`);
  return Math.round(seconds * 1000);
}

async function silence(ffmpeg: string, file: string, ms: number, opts: RenderOptions): Promise<void> {
  await runProcess(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", (ms / 1000).toFixed(3), "-c:a", "pcm_s16le", file],
    { timeoutMs: opts.stepTimeoutMs ?? 30_000, signal: opts.signal },
  );
}

function sectionTitleFor(script: RenderableScript, sceneId: string): string | null {
  return script.sections?.find((s) => s.sceneIds.includes(sceneId))?.title ?? null;
}

function buildTranscriptDocument(script: RenderableScript, scenes: TimelineScene[], language: string) {
  return {
    language,
    narration: "computer-generated voice (not a live person)",
    sections: script.sections?.map((s) => s.title) ?? [],
    blocks: scenes.map((s) => ({
      sceneId: s.sceneId,
      label: s.label,
      section: s.section,
      startMs: s.startMs,
      text: s.cues.map((c) => c.text).join(" "),
      description: s.description,
    })),
  };
}

/**
 * Synthesize every cue through the configured `NarrationProvider`, measure
 * real WAV audio durations, and emit aligned WebVTT captions + transcript JSON.
 * Works identically with owned TTS, libflite, or deterministic test WAV providers
 * (no FFmpeg required for caption + transcript synthesis verification).
 */
export async function renderNarrationCaptionsAndTranscript(
  script: RenderableScript,
  options: RenderOptions = {},
): Promise<NarrationCaptionsResult> {
  const provider = options.narrationProvider ?? resolveDefaultNarrationProvider(process.env, options);
  return withNarrationFallback(provider, { ...options, espeakPath: process.env.AIVO_ESPEAK_NG_PATH }, (narration) =>
    renderNarrationCaptionsAndTranscriptOnce(script, options, narration),
  );
}

async function renderNarrationCaptionsAndTranscriptOnce(
  script: RenderableScript,
  options: RenderOptions,
  provider: NarrationProvider,
): Promise<NarrationCaptionsResult> {
  const ffprobe = options.ffprobePath ?? "ffprobe";
  const lang = normalizeLanguageCode(script.locale);

  if (!provider.supportsLanguage(script.locale)) {
    // UI locale never masquerades as narration language: an unqualified
    // narration language is refused, not rendered in English and relabelled.
    throw new RenderRefusal(
      "language_unsupported",
      `narration language ${script.locale} is not qualified for provider ${provider.id} (qualified: ${provider.supportedLanguages.join(", ")})`,
    );
  }
  if (script.scenes.length === 0) throw new RenderRefusal("empty_script", "script has no scenes");

  const work = await mkdtemp(path.join(tmpdir(), "aivo-narr-"));
  const outDir = options.outDir ?? (await mkdtemp(path.join(tmpdir(), "aivo-narr-out-")));

  try {
    await mkdir(outDir, { recursive: true });
    const scenes: TimelineScene[] = [];
    let cursor = 0;
    let engine = provider.describeEngine(script.locale);

    for (const [si, scene] of script.scenes.entries()) {
      const sceneStart = cursor;
      const cues: TimelineScene["cues"] = [];
      for (const [ci, cue] of scene.cues.entries()) {
        const text = safeText(cue.text);
        const wavFile = path.join(work, `cue-${si}-${ci}.wav`);
        const synth = await provider.synthesizeToWav({
          text,
          locale: script.locale,
          outWavPath: wavFile,
          ...(script.narrationPace === "early_reader" ? { slowTalk: true } : {}),
          signal: options.signal,
          timeoutMs: options.stepTimeoutMs ?? 60_000,
        });
        engine = synth.engine;
        const spoken = synth.durationMs && synth.durationMs > 0 ? synth.durationMs : await probeDurationMs(ffprobe, wavFile, options);
        const ms = Math.max(spoken, MIN_CUE_DURATION_MS);
        cues.push({ startMs: cursor, endMs: cursor + ms, text });
        cursor += ms;
        if (ci < scene.cues.length - 1) cursor += CUE_GAP_MS;
      }
      cursor += SCENE_SETTLE_MS;
      scenes.push({
        sceneId: scene.id,
        label: scene.label,
        section: sectionTitleFor(script, scene.id),
        startMs: sceneStart,
        durationMs: cursor - sceneStart,
        plannedDurationMs: scene.durationMs,
        cues,
        description: scene.accessibilityDescription,
      });
    }

    const timeline: RenderTimeline = {
      plannedDurationMs: script.totalDurationMs,
      encodedDurationMs: cursor,
      scenes,
      language: lang,
    };
    const captionsVtt = buildWebVttFromTimeline(timeline);
    const captionsPath = path.join(outDir, "captions.vtt");
    await writeFile(captionsPath, captionsVtt, "utf8");

    const transcript = buildTranscriptDocument(script, scenes, lang);
    const transcriptPath = path.join(outDir, "transcript.json");
    await writeFile(transcriptPath, JSON.stringify(transcript, null, 2), "utf8");

    return {
      narration: engine,
      timeline,
      captionsVtt,
      transcript,
      captionsPath,
      transcriptPath,
      outDir,
    };
  } catch (error) {
    if (!options.outDir) await rm(outDir, { recursive: true, force: true });
    throw error;
  } finally {
    if (!options.keepWorkDir) await rm(work, { recursive: true, force: true });
  }
}

export async function renderExplainerVideo(script: RenderableScript, options: RenderOptions = {}): Promise<RenderResult> {
  const t0 = Date.now();
  const provider = options.narrationProvider ?? resolveDefaultNarrationProvider(process.env, options);
  return withNarrationFallback(provider, { ...options, espeakPath: process.env.AIVO_ESPEAK_NG_PATH }, (narration, reason) =>
    renderExplainerVideoOnce(script, options, narration, t0, reason),
  );
}

async function renderExplainerVideoOnce(
  script: RenderableScript,
  options: RenderOptions,
  provider: NarrationProvider,
  t0: number,
  narrationFallbackReason?: NarrationFallbackReason,
): Promise<RenderResult> {
  const ffmpeg = options.ffmpegPath ?? "ffmpeg";
  const ffprobe = options.ffprobePath ?? "ffprobe";
  const lang = normalizeLanguageCode(script.locale);

  if (!provider.supportsLanguage(script.locale)) {
    // UI locale never masquerades as narration language: an unqualified
    // narration language is refused, not rendered in English and relabelled.
    throw new RenderRefusal(
      "language_unsupported",
      `narration language ${script.locale} is not qualified for provider ${provider.id} (qualified: ${provider.supportedLanguages.join(", ")})`,
    );
  }
  if (script.scenes.length === 0) throw new RenderRefusal("empty_script", "script has no scenes");

  const work = await mkdtemp(path.join(tmpdir(), "aivo-render-"));
  const outDir = options.outDir ?? (await mkdtemp(path.join(tmpdir(), "aivo-render-out-")));
  const isoLang = iso639_2Language(lang);

  try {
    if (/[:'\\\s]/.test(work)) throw new Error("render work dir must not contain filter-special characters");
    await mkdir(outDir, { recursive: true });
    const versionRun = await runProcess(ffmpeg, ["-hide_banner", "-version"], { timeoutMs: 10_000, signal: options.signal });
    const ffmpegVersion = versionRun.stdout.split("\n")[0]?.trim() ?? "unknown";

    // ---- 1. Narration: synthesize + measure every cue ----------------------
    const tNarr = Date.now();
    const gapFile = path.join(work, "gap.wav");
    const settleFile = path.join(work, "settle.wav");
    await silence(ffmpeg, gapFile, CUE_GAP_MS, options);
    await silence(ffmpeg, settleFile, SCENE_SETTLE_MS, options);
    const audioList: string[] = [];
    const scenes: TimelineScene[] = [];
    let engine = provider.describeEngine(script.locale);
    let cursor = 0;
    for (const [si, scene] of script.scenes.entries()) {
      const sceneStart = cursor;
      const cues: TimelineScene["cues"] = [];
      for (const [ci, cue] of scene.cues.entries()) {
        const text = safeText(cue.text);
        const wavFile = path.join(work, `cue-${si}-${ci}.wav`);
        const synth = await provider.synthesizeToWav({
          text,
          locale: script.locale,
          outWavPath: wavFile,
          ...(script.narrationPace === "early_reader" ? { slowTalk: true } : {}),
          signal: options.signal,
          timeoutMs: options.stepTimeoutMs ?? 60_000,
        });
        engine = synth.engine;
        // Normalize synthesized WAV to 16kHz mono PCM s16le so concat demuxer stays uniform across providers.
        const normWavFile = path.join(work, `cue-${si}-${ci}-norm.wav`);
        await runProcess(
          ffmpeg,
          ["-hide_banner", "-loglevel", "error", "-y", "-i", wavFile, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", normWavFile],
          { timeoutMs: options.stepTimeoutMs ?? 60_000, signal: options.signal },
        );
        const spoken = await probeDurationMs(ffprobe, normWavFile, options);
        audioList.push(`file '${normWavFile}'`);
        // A caption must stay up long enough to read (≥ 1.2 s): a short cue's
        // audio is followed by stillness rather than flashing the caption.
        const ms = Math.max(spoken, MIN_CUE_DURATION_MS);
        if (ms > spoken) {
          const padFile = path.join(work, `pad-${si}-${ci}.wav`);
          await silence(ffmpeg, padFile, ms - spoken, options);
          audioList.push(`file '${padFile}'`);
        }
        cues.push({ startMs: cursor, endMs: cursor + ms, text });
        cursor += ms;
        if (ci < scene.cues.length - 1) {
          audioList.push(`file '${gapFile}'`);
          cursor += CUE_GAP_MS;
        }
      }
      audioList.push(`file '${settleFile}'`);
      cursor += SCENE_SETTLE_MS;
      scenes.push({
        sceneId: scene.id,
        label: scene.label,
        section: sectionTitleFor(script, scene.id),
        startMs: sceneStart,
        durationMs: cursor - sceneStart,
        plannedDurationMs: scene.durationMs,
        cues,
        description: scene.accessibilityDescription,
      });
    }
    const audioListFile = path.join(work, "audio-list.txt");
    await writeFile(audioListFile, audioList.join("\n") + "\n", "utf8");
    const narrationWav = path.join(work, "narration.wav");
    await runProcess(
      ffmpeg,
      ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", audioListFile, "-c:a", "pcm_s16le", narrationWav],
      { timeoutMs: options.encodeTimeoutMs ?? 300_000, signal: options.signal },
    );
    const timeline: RenderTimeline = {
      plannedDurationMs: script.totalDurationMs,
      encodedDurationMs: cursor,
      scenes,
      language: lang,
    };
    const narrationMs = Date.now() - tNarr;

    // ---- 2. Frames: deterministic SVG → PNG per scene + optional approved clip insertion ----
    const tFrames = Date.now();
    const layoutFindings: LayoutFinding[] = [];
    const rendered: Array<{ sceneId: string; strings: string[] }> = [];
    const sceneFrames: Array<{ scene: ExplainerScene; durationMs: number; slideshowFramePath: string }> = [];
    for (const [si, scene] of script.scenes.entries()) {
      const layout = layoutScene(scene, { tutorName: script.tutorName, chapter: sectionTitleFor(script, scene.id) });
      layoutFindings.push(...layout.findings);
      rendered.push({ sceneId: scene.id, strings: layout.renderedStrings });
      const svgFile = path.join(work, `scene-${si}.svg`);
      const pngFile = path.join(work, `scene-${si}.png`);
      await writeFile(svgFile, layout.svg, "utf8");
      await runProcess(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-i", svgFile, "-frames:v", "1", pngFile], { timeoutMs: options.stepTimeoutMs ?? 60_000, signal: options.signal });
      sceneFrames.push({ scene, durationMs: scenes[si]!.durationMs, slideshowFramePath: pngFile });
    }

    const requestedMode = options.explainerMode ?? "deterministic_video";
    const clipComposition = composeSlideshowWithApprovedClips({
      scenes: sceneFrames,
      approvedClips: options.approvedClips,
      requestedMode,
      budgetFallbackToSlideshowOnly: options.budgetFallbackToSlideshowOnly,
    });

    const videoListFile = path.join(work, "video-list.txt");
    const containsGeneratedClips = clipComposition.effectiveMode === "deterministic_plus_generated_clips";
    if (containsGeneratedClips && !options.c2pa) throw new Error("c2pa_signing_unconfigured");
    if (containsGeneratedClips) {
      // Build normalized per-scene silent video segments so approved MP4 clips
      // splice cleanly alongside deterministic PNG slideshow frames.
      const segmentList: string[] = [];
      for (const [si, seg] of clipComposition.segments.entries()) {
        const segMp4 = path.join(work, `seg-${si}.mp4`);
        const durSec = (seg.durationMs / 1000).toFixed(3);
        if (seg.kind === "generated_clip" && seg.clipVideoPath) {
          await runProcess(
            ffmpeg,
            [
              "-hide_banner", "-loglevel", "error", "-y",
              "-i", seg.clipVideoPath,
              "-an", "-t", durSec,
              "-vf", `scale=${FRAME_WIDTH}:${FRAME_HEIGHT}:force_original_aspect_ratio=decrease,pad=${FRAME_WIDTH}:${FRAME_HEIGHT}:(ow-iw)/2:(oh-ih)/2,fps=15,format=yuv420p`,
              "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
              segMp4,
            ],
            { timeoutMs: options.stepTimeoutMs ?? 60_000, signal: options.signal },
          );
        } else {
          await runProcess(
            ffmpeg,
            [
              "-hide_banner", "-loglevel", "error", "-y",
              "-loop", "1", "-i", seg.slideshowFramePath,
              "-an", "-t", durSec,
              "-vf", `scale=${FRAME_WIDTH}:${FRAME_HEIGHT}:flags=lanczos,fps=15,format=yuv420p`,
              "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage", "-crf", "26",
              segMp4,
            ],
            { timeoutMs: options.stepTimeoutMs ?? 60_000, signal: options.signal },
          );
        }
        segmentList.push(`file '${segMp4}'`);
      }
      await writeFile(videoListFile, segmentList.join("\n") + "\n", "utf8");
    } else {
      const videoList: string[] = [];
      let lastPng = "";
      for (const frame of sceneFrames) {
        videoList.push(`file '${frame.slideshowFramePath}'`, `duration ${(frame.durationMs / 1000).toFixed(3)}`);
        lastPng = frame.slideshowFramePath;
      }
      // The concat demuxer needs the last file repeated to honour its duration.
      videoList.push(`file '${lastPng}'`);
      await writeFile(videoListFile, videoList.join("\n") + "\n", "utf8");
    }
    const framesMs = Date.now() - tFrames;

    // ---- 3. Captions + transcript from the ACTUAL timeline -----------------
    const vtt = buildWebVttFromTimeline(timeline);
    const captionsFile = path.join(outDir, "captions.vtt");
    await writeFile(captionsFile, vtt, "utf8");
    const transcriptFile = path.join(outDir, "transcript.json");
    await writeFile(
      transcriptFile,
      JSON.stringify(buildTranscriptDocument(script, scenes, lang), null, 2),
      "utf8",
    );

    // ---- 4. Encode the renditions ------------------------------------------
    const tEncode = Date.now();
    const mp4 = path.join(outDir, "explainer.mp4");
    const lowData = path.join(outDir, "explainer-low-data.mp4");
    const audio = path.join(outDir, "explainer-audio.m4a");
    const poster = path.join(outDir, "poster.png");
    const encode = (out: string, width: number, height: number, crf: number, audioKbps: number) =>
      runProcess(
        ffmpeg,
        [
          "-hide_banner", "-loglevel", "error", "-y",
          "-f", "concat", "-safe", "0", "-i", videoListFile,
          "-i", narrationWav,
          "-i", captionsFile,
          "-map", "0:v", "-map", "1:a", "-map", "2:s",
          "-vf", `scale=${width}:${height}:flags=lanczos,fps=15,format=yuv420p`,
          "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage", "-crf", String(crf), "-g", "150",
          "-c:a", "aac", "-b:a", `${audioKbps}k`, "-ar", "44100",
          "-c:s", "mov_text",
          "-metadata:s:a:0", `language=${isoLang}`, "-metadata:s:s:0", `language=${isoLang}`,
          "-metadata", "title=Lesson explanation",
          "-movflags", "+faststart",
          "-t", (timeline.encodedDurationMs / 1000).toFixed(3),
          out,
        ],
        { timeoutMs: options.encodeTimeoutMs ?? 600_000, signal: options.signal },
      );
    await encode(mp4, FRAME_WIDTH, FRAME_HEIGHT, 28, 64);
    await encode(lowData, 640, 360, 33, 48);
    let c2paRenditionManifestDigests: QualityReport["c2paRenditionManifestDigests"];
    if (containsGeneratedClips && options.c2pa) {
      const limits = { timeoutMs: options.stepTimeoutMs, signal: options.signal };
      c2paRenditionManifestDigests = {
        mp4: await signGeneratedRendition(mp4, options.c2pa, limits),
        low_data_mp4: await signGeneratedRendition(lowData, options.c2pa, limits),
      };
    }
    await runProcess(
      ffmpeg,
      ["-hide_banner", "-loglevel", "error", "-y", "-i", narrationWav, "-c:a", "aac", "-b:a", "64k", "-ar", "44100", "-metadata:s:a:0", `language=${isoLang}`, "-movflags", "+faststart", audio],
      { timeoutMs: options.encodeTimeoutMs ?? 300_000, signal: options.signal },
    );
    const posterIndex = Math.max(0, script.scenes.findIndex((s) => s.kind === "concept"));
    await copyFile(path.join(work, `scene-${posterIndex}.png`), poster);
    const encodeMs = Date.now() - tEncode;

    // ---- 5. Artifacts + quality checks ------------------------------------
    const artifact = async (kind: RenditionKind, file: string, extra: Partial<RenderArtifact> = {}): Promise<RenderArtifact> => {
      const buf = await readFile(file);
      const st = await stat(file);
      return { kind, path: file, fileName: path.basename(file), contentType: CONTENT_TYPES[kind], bytes: st.size, checksum: sha256File(buf), ...extra };
    };
    const artifacts: RenderArtifact[] = [
      await artifact("mp4", mp4, { width: FRAME_WIDTH, height: FRAME_HEIGHT, durationMs: timeline.encodedDurationMs, containsGeneratedClips, c2paManifestDigest: c2paRenditionManifestDigests?.mp4 }),
      await artifact("low_data_mp4", lowData, { width: 640, height: 360, durationMs: timeline.encodedDurationMs, containsGeneratedClips, c2paManifestDigest: c2paRenditionManifestDigests?.low_data_mp4 }),
      await artifact("audio", audio, { durationMs: timeline.encodedDurationMs }),
      await artifact("poster", poster, { width: FRAME_WIDTH, height: FRAME_HEIGHT }),
      await artifact("captions", captionsFile),
      await artifact("transcript", transcriptFile),
    ];
    const tQc = Date.now();
    const qc = await runQualityChecks({
      ffmpeg,
      ffprobe,
      script,
      timeline,
      narrationProvider: provider.id,
      narrationFallbackReason,
      narrationWav,
      artifacts,
      layoutFindings,
      rendered,
      options,
    });
    if (options.explainerMode === "deterministic_plus_generated_clips") {
      qc.clipComposition = {
        requestedMode: clipComposition.requestedMode,
        effectiveMode: clipComposition.effectiveMode,
        insertedClipIds: clipComposition.insertedClipIds,
        rejectedClipIds: clipComposition.rejectedClipIds,
      };
    }
    if (c2paRenditionManifestDigests) {
      qc.c2paManifestDigest = c2paRenditionManifestDigests.mp4;
      qc.c2paRenditionManifestDigests = c2paRenditionManifestDigests;
    }
    const qcMs = Date.now() - tQc;
    return {
      rendererVersion: RENDERER_VERSION,
      ffmpegVersion,
      narration: engine,
      timeline,
      artifacts,
      qc,
      timings: { narrationMs, framesMs, encodeMs, qcMs, totalMs: Date.now() - t0 },
      outDir,
      clipComposition,
    };
  } catch (error) {
    if (!options.outDir) await rm(outDir, { recursive: true, force: true });
    throw error;
  } finally {
    if (!options.keepWorkDir) await rm(work, { recursive: true, force: true });
  }
}
