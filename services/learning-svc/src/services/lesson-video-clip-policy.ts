import { IMPLEMENTED_EXPLAINER_MODES } from "@aivo/lesson-media";

type EnvSource = Record<string, string | undefined>;

export function videoModelKilled(env: EnvSource = process.env): boolean {
  const held = new Set(env.AIVO_MODEL_KILL_SWITCH?.split(",").map((value) => value.trim().toLowerCase()));
  return held.has("*") || held.has("aivo-video");
}

export function requestsGeneratedClips(env: EnvSource = process.env): boolean {
  const mode = "deterministic_plus_generated_clips";
  return env.AIVO_LESSON_EXPLAINER_MODE?.trim().toLowerCase() === mode
    && IMPLEMENTED_EXPLAINER_MODES.includes(mode) && !videoModelKilled(env);
}

export function reportContainsGeneratedClips(qcReport: unknown): boolean {
  return typeof qcReport === "object" && qcReport !== null
    && "containsGeneratedClips" in qcReport && qcReport.containsGeneratedClips === true;
}

export function isVideoRendition(kind: string): boolean {
  return kind === "mp4" || kind === "low_data_mp4" || kind === "hls";
}
