/**
 * Typed fallback ladder (design §15/§18; ADR 0017 Decision 8).
 *
 * Every rung is truthful and evented; the last rung is always reachable:
 * the lesson starts no matter what. Resolution is a pure function so web,
 * native and tests share one policy.
 *
 *   1. storyboard   — script present + playback possible
 *   2. audio_only   — script present, learner chose listen-only or the
 *                     surface cannot render scenes
 *   3. transcript   — script/transcript present, no TTS or media path
 *   4. key_ideas    — descriptor carries key ideas only
 *   5. start_lesson — nothing usable: the offer simply does not render
 */
import type {
  ExplainerFallbackCause,
  ExplainerFallbackKind,
  LessonExplainerDescriptor,
} from "./types.js";

export interface FallbackContext {
  /** Learner/device chose listen-only mode. */
  audioOnlyPreferred?: boolean;
  /** TTS narration is unavailable on this surface right now. */
  ttsUnavailable?: boolean;
  /** Device knows it is offline (storyboards travel with the lesson, so
   *  offline alone does not drop the storyboard rung). */
  offline?: boolean;
  /** Tenant/guardian policy limits media to reader mode. */
  transcriptOnlyPolicy?: boolean;
}

export interface FallbackResolution {
  kind: ExplainerFallbackKind;
  cause: ExplainerFallbackCause | null;
}

export function resolveExplainerFallback(
  descriptor: Pick<LessonExplainerDescriptor, "status" | "script" | "transcript" | "keyIdeas">,
  context: FallbackContext = {},
): FallbackResolution {
  const hasScript = descriptor.status === "ready" || descriptor.status === "stale" ? Boolean(descriptor.script) : false;
  const hasTranscript = Boolean(descriptor.transcript?.length) || Boolean(descriptor.script?.transcript?.length);
  const hasKeyIdeas = Boolean(descriptor.keyIdeas?.length) || Boolean(descriptor.script?.keyIdeas?.length);

  if (context.transcriptOnlyPolicy && hasTranscript) {
    return { kind: "transcript", cause: "policy" };
  }
  if (hasScript) {
    if (context.audioOnlyPreferred) return { kind: "audio_only", cause: "learner_choice" };
    if (context.ttsUnavailable) {
      // The storyboard still renders visually with captions; TTS loss only
      // drops narration audio, which captions already carry.
      return { kind: "storyboard", cause: "tts_unavailable" };
    }
    return { kind: "storyboard", cause: null };
  }
  if (hasTranscript) {
    return { kind: "transcript", cause: context.offline ? "offline" : "failed" };
  }
  if (hasKeyIdeas) {
    return { kind: "key_ideas", cause: context.offline ? "offline" : "failed" };
  }
  return { kind: "start_lesson", cause: context.offline ? "offline" : "failed" };
}
