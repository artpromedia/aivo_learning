export interface SpeechTarget {
  lang: string;
  voiceHint?: string;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function languageTag(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const tag = value.trim();
  return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(tag) ? tag : null;
}

function target(lang: string | null, voiceHint?: unknown): SpeechTarget | null {
  if (!lang) return null;
  return {
    lang,
    ...(typeof voiceHint === "string" && voiceHint.trim() ? { voiceHint: voiceHint.trim() } : {}),
  };
}

/** Resolve authored speech language before Stage scene and session fallbacks. */
export function speechTargetOf(step: unknown, sessionLanguage?: unknown): SpeechTarget | null {
  const wireStep = recordOf(step);
  const authored = recordOf(wireStep?.speechTarget);
  const explicit = target(languageTag(authored?.lang), authored?.voiceHint);
  if (explicit) return explicit;

  const scene = recordOf(wireStep?.scene);
  const sceneVoice = languageTag(scene?.targetVoice);
  const sources = Array.isArray(scene?.sources) ? scene.sources : [];
  const sourceLanguage = sources
    .map((source) => languageTag(recordOf(source)?.lang))
    .find((lang): lang is string => lang !== null) ?? null;
  const sceneTarget = target(sceneVoice ?? sourceLanguage);
  if (sceneTarget) return sceneTarget;

  return target(languageTag(sessionLanguage));
}
