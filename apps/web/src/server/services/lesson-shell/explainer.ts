/**
 * Personalized Lesson Explainer, web-local (in-process PGlite) runtime
 * (ADR 0017). The first-party mirror of learning-svc's explainer serving
 * for the default service-less topology: the SAME deterministic composer
 * and ledger transitions from @aivo/lesson-media, different durable store:
 * the storyboard + playback ledger live inside
 * web_lesson_shell_sessions.session_data (the same JSONB the shell state
 * lives in), and engagement events append to web_lesson_shell_events.
 *
 * Same invariants as the service path: descriptor absent when the flag is
 * off; composition failure serves the lesson unchanged; the ledger only
 * settles forward; nothing here can touch the step machine.
 */
import { createHash } from "node:crypto";
import {
  applyExplainerLedgerEvent,
  composeExplainerScript,
  deriveExplainerProfile,
  explainerScriptSchema,
  EXPLAINER_SCHEMA_VERSION,
  INITIAL_EXPLAINER_LEDGER,
  type ExplainerLedger,
  type ExplainerScript,
} from "@aivo/lesson-media";
import { readBooleanFromSource, resolveEnterpriseFlags } from "@aivo/feature-flags";
import type { LessonExplainerDescriptor, TutorShellIdentity } from "@aivo/lesson-shell/server";
import type { ShellSessionData } from "./store";

export const LESSON_EXPLAINER_KILL_ENV = "AIVO_KILL_LESSON_EXPLAINERS";

export function localExplainersEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (readBooleanFromSource(env, LESSON_EXPLAINER_KILL_ENV, false)) return false;
  // Either gate opens the storyboard explainer: the GA flag or the explicit
  // pilot rollout gate. The kill switch above still beats both.
  const flags = resolveEnterpriseFlags(env);
  return flags.personalizedLessonExplainers || flags.lessonExplainerStoryboardPilot;
}

/** The explainer block persisted inside session_data (additive, optional). */
export interface LocalExplainerData {
  assetId: string;
  contentHash: string;
  profileHash: string;
  script: ExplainerScript;
  ledger: ExplainerLedger;
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Compose the storyboard for a freshly-prepared local session. Returns null
 * (attach nothing) on any failure, the lesson always serves.
 */
export function composeLocalExplainer(args: {
  sessionData: Pick<ShellSessionData, "lesson" | "renderProfile" | "adaptation" | "templateId" | "lessonVersion">;
  tutor: Pick<TutorShellIdentity, "slug" | "name" | "emoji">;
}): LocalExplainerData | null {
  try {
    const profile = deriveExplainerProfile({
      renderProfile: args.sessionData.renderProfile,
      pacing: args.sessionData.adaptation.pacing,
      locale: "en",
      tutorSlug: args.tutor.slug,
    });
    const contentHash =
      "sha256:" +
      sha256Hex(
        `web-local|${args.sessionData.templateId}|${args.sessionData.lessonVersion}|${JSON.stringify(args.sessionData.lesson)}`,
      );
    const script = composeExplainerScript({
      lesson: args.sessionData.lesson,
      profile,
      tutor: { slug: args.tutor.slug, name: args.tutor.name, emoji: args.tutor.emoji },
      lessonTemplateId: args.sessionData.templateId,
      lessonVersion: args.sessionData.lessonVersion,
      lessonContentHash: contentHash,
    });
    return {
      assetId: crypto.randomUUID(),
      contentHash,
      profileHash: sha256Hex(JSON.stringify(profile)),
      script,
      ledger: INITIAL_EXPLAINER_LEDGER,
    };
  } catch {
    return null;
  }
}

/** Build the serve descriptor from the persisted block. */
export function localExplainerDescriptor(data: LocalExplainerData): LessonExplainerDescriptor | null {
  const parsed = explainerScriptSchema.safeParse(data.script);
  if (!parsed.success) return null;
  const script = parsed.data;
  return {
    schemaVersion: EXPLAINER_SCHEMA_VERSION,
    explainerId: data.assetId,
    status: "ready",
    lessonTemplateId: script.lessonTemplateId,
    lessonVersion: script.lessonVersion,
    contentHash: data.contentHash,
    durationSec: Math.round(script.totalDurationMs / 1000),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    posterKind: "tutor",
    profileHash: data.profileHash,
    canSkip: true,
    playback: data.ledger,
    source: "deterministic",
  };
}

const LEDGER_EVENT_TYPES: Record<string, "played" | "progress" | "completed" | "skipped" | "replayed"> = {
  explainer_played: "played",
  explainer_paused: "progress",
  explainer_completed: "completed",
  explainer_skipped: "skipped",
  explainer_replayed: "replayed",
};

/** Advance the persisted ledger for one accepted event (pure). */
export function applyLocalExplainerEvent(
  data: LocalExplainerData,
  eventType: string,
  positionMs: number | null,
  now: Date,
): LocalExplainerData {
  const type = LEDGER_EVENT_TYPES[eventType];
  if (!type) return data;
  const next = applyExplainerLedgerEvent(data.ledger, {
    type,
    positionMs: positionMs ?? 0,
    at: now.toISOString(),
  } as never);
  return next === data.ledger ? data : { ...data, ledger: next };
}
