/**
 * Personalized Lesson Explainer serving (ADR 0017) — the learning-svc side
 * of the storyboard-first pipeline.
 *
 * Responsibilities:
 *  - policy: enterprise flag + AIVO_KILL_LESSON_EXPLAINERS kill switch +
 *    AIVO_LESSON_EXPLAINER_MODE (off | storyboard_only | deterministic_video
 *    | deterministic_plus_generated_clips). Only the storyboard baseline is
 *    implemented: the video modes serve the storyboard and never fabricate
 *    a rendition — `media[]` stays absent until the render pipeline exists.
 *  - ensure: derive the learner-safe ExplainerProfile from the RenderProfile
 *    (never the raw adaptation profile), compose the deterministic storyboard
 *    from the exact served lesson, and cache it in lesson_explainer_assets
 *    under the PII-free cache key. Idempotent + concurrency-safe (unique
 *    cache key, ON CONFLICT DO NOTHING + re-read).
 *  - assignment: one lesson_session_explainers row per session carrying the
 *    cross-device playback ledger. A changed lesson content hash replaces
 *    the assignment (freshness rule); a retired asset never serves.
 *  - events: append-only engagement ledger, idempotent on
 *    (lesson_session_id, client_event_id). NEVER learning evidence.
 *
 * Every path here is best-effort by contract: a failure returns null (the
 * descriptor is simply absent) and the lesson serves exactly as before.
 */
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  lessonExplainerAssets,
  lessonExplainerEvents,
  lessonSessionExplainers,
} from "@aivo/db";
import {
  applyExplainerLedgerEvent,
  canonicalCacheKeyInput,
  canonicalProfileFingerprintInput,
  composeExplainerScript,
  deriveExplainerProfile,
  ExplainerComposeError,
  explainerProfileClass,
  explainerScriptSchema,
  EXPLAINER_COMPOSER_VERSION,
  EXPLAINER_MODES,
  EXPLAINER_SCHEMA_VERSION,
  type ExplainerLedger,
  type ExplainerMode,
  type ExplainerProfile,
  type ExplainerScript,
  type LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import { readBooleanFromSource, resolveEnterpriseFlags } from "@aivo/feature-flags";
import type { Lesson, RenderProfile, TutorShellIdentity } from "@aivo/lesson-shell";
import {
  recordExplainerServe,
  recordExplainerComposeFailure,
  recordExplainerPlayback,
} from "../lib/metrics.js";

export const LESSON_EXPLAINER_MODE_ENV = "AIVO_LESSON_EXPLAINER_MODE";
export const LESSON_EXPLAINER_KILL_ENV = "AIVO_KILL_LESSON_EXPLAINERS";

type EnvSource = Record<string, string | undefined>;

export function lessonExplainerMode(env: EnvSource = process.env): ExplainerMode {
  const raw = String(env[LESSON_EXPLAINER_MODE_ENV] ?? "").trim().toLowerCase();
  if ((EXPLAINER_MODES as readonly string[]).includes(raw)) return raw as ExplainerMode;
  // Unset/invalid: the enterprise flag decides between off and the baseline.
  return "storyboard_only";
}

/**
 * The one serving-policy question: may this process attach explainer
 * descriptors right now? Kill switch wins over everything.
 */
export function lessonExplainersEnabled(env: EnvSource = process.env): boolean {
  if (readBooleanFromSource(env, LESSON_EXPLAINER_KILL_ENV, false)) return false;
  const flags = resolveEnterpriseFlags(env as Record<string, string | undefined>);
  if (!flags.personalizedLessonExplainers) return false;
  return lessonExplainerMode(env) !== "off";
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

interface MinimalLog {
  info: (obj: unknown, msg: string) => void;
  warn: (obj: unknown, msg: string) => void;
}

export interface EnsureExplainerArgs {
  tenantId: string;
  lessonSessionId: string;
  lesson: Lesson;
  lessonTemplateId: string;
  lessonVersion: number;
  /** sha256:<hex> of the served lesson content — the freshness binding. */
  lessonContentHash: string;
  renderProfile: RenderProfile;
  pacing: "slow" | "moderate" | "fast";
  locale: string;
  tutor: Pick<TutorShellIdentity, "slug" | "name" | "emoji">;
  log: MinimalLog;
}

/**
 * Derive the safe profile from the render profile ONLY. Sensory render
 * parameters (reduced motion, high contrast, AAC, caption size) are applied
 * client-side at render time in the storyboard architecture, so they do not
 * change the composed script and stay out of the server-side derivation —
 * the storyboard is one asset with render-parameter variants (design §16).
 */
export function safeExplainerProfile(args: {
  renderProfile: RenderProfile;
  pacing: "slow" | "moderate" | "fast";
  locale: string;
  tutorSlug: string;
}): ExplainerProfile {
  return deriveExplainerProfile({
    renderProfile: {
      readAloudAuto: args.renderProfile.readAloudAuto,
      chunking: args.renderProfile.chunking,
      reducedChoices: args.renderProfile.reducedChoices,
      largeText: args.renderProfile.largeText,
      visualsFirst: args.renderProfile.visualsFirst,
      simplifiedCopy: args.renderProfile.simplifiedCopy,
      confidenceGoal: args.renderProfile.confidenceGoal,
      extraWaitTime: args.renderProfile.extraWaitTime,
    },
    pacing: args.pacing,
    // Composition is English-only today (mirrors lesson generation); the
    // client chrome localizes and the offer states the content language.
    locale: "en",
    tutorSlug: args.tutorSlug,
  });
}

function ledgerOf(row: {
  playbackState: string;
  progressMs: number | null;
  completedAt: Date | null;
  skippedAt: Date | null;
}): ExplainerLedger {
  return {
    state: (row.playbackState as ExplainerLedger["state"]) ?? "not_started",
    progressMs: row.progressMs,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    skippedAt: row.skippedAt ? row.skippedAt.toISOString() : null,
  };
}

function descriptorFrom(args: {
  asset: {
    id: string;
    status: string;
    storyboard: unknown;
    durationMs: number;
    lessonTemplateId: string;
    lessonVersion: number;
    lessonContentHash: string;
    profileFingerprint: string;
    source: string;
    createdAt: Date;
  };
  ledger: ExplainerLedger;
  visualsFirst: boolean;
}): LessonExplainerDescriptor | null {
  const parsed = explainerScriptSchema.safeParse(args.asset.storyboard);
  if (args.asset.status !== "active" || !parsed.success) {
    // Retired (or integrity-failed) assets never play — the descriptor says
    // so honestly and the client's fallback ladder resolves to the lesson.
    return {
      schemaVersion: EXPLAINER_SCHEMA_VERSION,
      explainerId: args.asset.id,
      status: "unavailable",
      lessonTemplateId: args.asset.lessonTemplateId,
      lessonVersion: args.asset.lessonVersion,
      contentHash: args.asset.lessonContentHash,
      durationSec: 0,
      posterKind: "tutor",
      profileHash: args.asset.profileFingerprint,
      canSkip: true,
      playback: args.ledger,
      source: args.asset.source === "generated" ? "generated" : "deterministic",
      reasonCode: args.asset.status !== "active" ? "asset_retired" : "schema_invalid",
    };
  }
  const script: ExplainerScript = parsed.data;
  const hasDiagram = script.scenes.some(
    (s) => s.visual && (s.visual.type === "bars" || s.visual.type === "codeTrace" || s.visual.type === "sentence"),
  );
  return {
    schemaVersion: EXPLAINER_SCHEMA_VERSION,
    explainerId: args.asset.id,
    status: "ready",
    lessonTemplateId: args.asset.lessonTemplateId,
    lessonVersion: args.asset.lessonVersion,
    contentHash: args.asset.lessonContentHash,
    durationSec: Math.round(script.totalDurationMs / 1000),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    posterKind: args.visualsFirst && hasDiagram ? "diagram" : "tutor",
    profileHash: args.asset.profileFingerprint,
    canSkip: true,
    playback: args.ledger,
    source: args.asset.source === "generated" ? "generated" : "deterministic",
    generatedAt: args.asset.createdAt.toISOString(),
  };
}

/**
 * Compose-or-reuse the storyboard asset for this session and bind the
 * session to it. Returns the serve-ready descriptor, or null when the
 * feature cannot serve (compose failure, retired cell) — the caller
 * attaches nothing and the lesson proceeds untouched.
 */
export async function ensureExplainerForSession(
  db: any,
  args: EnsureExplainerArgs,
): Promise<LessonExplainerDescriptor | null> {
  const profile = safeExplainerProfile({
    renderProfile: args.renderProfile,
    pacing: args.pacing,
    locale: args.locale,
    tutorSlug: args.tutor.slug,
  });
  const fingerprint = sha256Hex(canonicalProfileFingerprintInput(profile));
  const cacheKey = sha256Hex(
    canonicalCacheKeyInput({
      lessonContentHash: args.lessonContentHash,
      profileFingerprint: fingerprint,
      locale: profile.locale,
      tutorSlug: profile.tutorSlug,
    }),
  );

  let [asset] = await db
    .select()
    .from(lessonExplainerAssets)
    .where(eq(lessonExplainerAssets.cacheKey, cacheKey));

  let cacheHit = Boolean(asset);
  if (!asset) {
    let script: ExplainerScript;
    try {
      script = composeExplainerScript({
        lesson: args.lesson,
        profile,
        tutor: { slug: args.tutor.slug, name: args.tutor.name, emoji: args.tutor.emoji },
        lessonTemplateId: args.lessonTemplateId,
        lessonVersion: args.lessonVersion,
        lessonContentHash: args.lessonContentHash,
      });
    } catch (err) {
      const reason = err instanceof ExplainerComposeError ? err.reason : "compose_failed";
      recordExplainerComposeFailure(reason);
      args.log.warn(
        { event: "lesson_explainer.compose_failed", reason, tutorSlug: args.tutor.slug, detail: String(err) },
        "explainer composition failed — serving the lesson without a preview",
      );
      return null;
    }
    await db
      .insert(lessonExplainerAssets)
      .values({
        schemaVersion: EXPLAINER_SCHEMA_VERSION,
        lessonContentHash: args.lessonContentHash,
        profileFingerprint: fingerprint,
        cacheKey,
        lessonTemplateId: args.lessonTemplateId,
        lessonVersion: args.lessonVersion,
        tutorSlug: args.tutor.slug,
        skillCode: script.skillCode,
        locale: profile.locale,
        generationStrategy: "profile_cell",
        status: "active",
        storyboard: script,
        durationMs: script.totalDurationMs,
        source: "deterministic",
        composerVersion: EXPLAINER_COMPOSER_VERSION,
        profileClass: explainerProfileClass(profile),
        qualityGateResult: {
          schemaValid: true,
          learnerSafeCopy: true,
          durationMs: script.totalDurationMs,
          captionCueCount: script.scenes.reduce((a, s) => a + s.cues.length, 0),
        },
      })
      .onConflictDoNothing();
    // Concurrency: whoever won the unique cache key owns the row.
    [asset] = await db
      .select()
      .from(lessonExplainerAssets)
      .where(eq(lessonExplainerAssets.cacheKey, cacheKey));
    if (!asset) return null;
    cacheHit = false;
  }
  if (asset.status !== "active") {
    // A retired cell stays retired: the same inputs would recompose the
    // same reviewed-away storyboard, so the session simply gets no preview.
    recordExplainerServe({ outcome: "retired_cell", tutorSlug: args.tutor.slug, cacheHit });
    return null;
  }

  // ---- Session assignment (one per session; new content hash replaces) ----
  const [existing] = await db
    .select()
    .from(lessonSessionExplainers)
    .where(eq(lessonSessionExplainers.lessonSessionId, args.lessonSessionId));
  let ledger: ExplainerLedger;
  if (existing && existing.lessonContentHash === args.lessonContentHash && existing.assetId === asset.id) {
    ledger = ledgerOf(existing);
  } else if (existing) {
    await db
      .update(lessonSessionExplainers)
      .set({
        assetId: asset.id,
        lessonContentHash: args.lessonContentHash,
        playbackState: "not_started",
        progressMs: null,
        completedAt: null,
        skippedAt: null,
        fallbackUsed: null,
        version: sql`${lessonSessionExplainers.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(lessonSessionExplainers.id, existing.id));
    ledger = { state: "not_started", progressMs: null, completedAt: null, skippedAt: null };
  } else {
    await db
      .insert(lessonSessionExplainers)
      .values({
        lessonSessionId: args.lessonSessionId,
        tenantId: args.tenantId,
        assetId: asset.id,
        lessonContentHash: args.lessonContentHash,
        playbackState: "not_started",
      })
      .onConflictDoNothing();
    const [after] = await db
      .select()
      .from(lessonSessionExplainers)
      .where(eq(lessonSessionExplainers.lessonSessionId, args.lessonSessionId));
    ledger = after ? ledgerOf(after) : { state: "not_started", progressMs: null, completedAt: null, skippedAt: null };
  }

  recordExplainerServe({ outcome: "ready", tutorSlug: args.tutor.slug, cacheHit });
  return descriptorFrom({ asset, ledger, visualsFirst: profile.visualsFirst });
}

/**
 * Load the descriptor for an existing session (resume / cross-device /
 * watch-again). Returns null when the session has no assignment or the
 * feature is off — never an error the learner can see.
 */
export async function getExplainerForSession(
  db: any,
  args: { lessonSessionId: string; visualsFirst: boolean },
): Promise<LessonExplainerDescriptor | null> {
  const [assignment] = await db
    .select()
    .from(lessonSessionExplainers)
    .where(eq(lessonSessionExplainers.lessonSessionId, args.lessonSessionId));
  if (!assignment) return null;
  const [asset] = await db
    .select()
    .from(lessonExplainerAssets)
    .where(eq(lessonExplainerAssets.id, assignment.assetId));
  if (!asset) return null;
  return descriptorFrom({ asset, ledger: ledgerOf(assignment), visualsFirst: args.visualsFirst });
}

const LEDGER_EVENT_TYPES: Record<string, "played" | "progress" | "completed" | "skipped" | "replayed"> = {
  explainer_played: "played",
  explainer_paused: "progress",
  explainer_completed: "completed",
  explainer_skipped: "skipped",
  explainer_replayed: "replayed",
};

export interface RecordExplainerEventArgs {
  lessonSessionId: string;
  tenantId: string;
  learnerId: string;
  explainerId: string;
  eventType: string;
  payload: Record<string, unknown>;
  clientEventId: string;
  positionMs: number | null;
  surface: string | null;
  log: MinimalLog;
}

export interface RecordExplainerEventResult {
  accepted: boolean;
  duplicate: boolean;
  playback: ExplainerLedger;
}

/**
 * Persist one engagement event (idempotent on client_event_id) and advance
 * the cross-device ledger. The insert commits BEFORE the response claims
 * acceptance — no fabricated success.
 */
export async function recordExplainerEvent(
  db: any,
  args: RecordExplainerEventArgs,
): Promise<RecordExplainerEventResult | null> {
  const [assignment] = await db
    .select()
    .from(lessonSessionExplainers)
    .where(eq(lessonSessionExplainers.lessonSessionId, args.lessonSessionId));
  if (!assignment) return null;
  // The event must reference the asset actually assigned to this session —
  // cross-asset event writes are rejected, not silently re-pointed.
  if (assignment.assetId !== args.explainerId) return null;

  const inserted = await db
    .insert(lessonExplainerEvents)
    .values({
      lessonSessionId: args.lessonSessionId,
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      assetId: assignment.assetId,
      eventType: args.eventType,
      playbackPositionMs: args.positionMs,
      payload: args.payload,
      clientEventId: args.clientEventId,
      surface: args.surface,
    })
    .onConflictDoNothing()
    .returning({ id: lessonExplainerEvents.id });
  const duplicate = inserted.length === 0;

  let ledger = ledgerOf(assignment);
  const ledgerType = LEDGER_EVENT_TYPES[args.eventType];
  if (!duplicate && ledgerType) {
    const next = applyExplainerLedgerEvent(ledger, {
      type: ledgerType,
      positionMs: args.positionMs ?? 0,
      at: new Date().toISOString(),
    } as never);
    if (
      next.state !== ledger.state ||
      next.progressMs !== ledger.progressMs ||
      next.completedAt !== ledger.completedAt ||
      next.skippedAt !== ledger.skippedAt
    ) {
      await db
        .update(lessonSessionExplainers)
        .set({
          playbackState: next.state,
          progressMs: next.progressMs,
          completedAt: next.completedAt ? new Date(next.completedAt) : null,
          skippedAt: next.skippedAt ? new Date(next.skippedAt) : null,
          version: sql`${lessonSessionExplainers.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(lessonSessionExplainers.id, assignment.id),
            eq(lessonSessionExplainers.version, assignment.version),
          ),
        );
      ledger = next;
    }
  } else if (!duplicate && args.eventType === "explainer_shown" && !assignment.shownAt) {
    await db
      .update(lessonSessionExplainers)
      .set({ shownAt: new Date(), updatedAt: new Date() })
      .where(eq(lessonSessionExplainers.id, assignment.id));
  } else if (!duplicate && args.eventType === "explainer_fallback_used") {
    const fallbackUsed = typeof args.payload.fallbackKind === "string" ? (args.payload.fallbackKind as string) : null;
    if (fallbackUsed) {
      await db
        .update(lessonSessionExplainers)
        .set({ fallbackUsed, updatedAt: new Date() })
        .where(eq(lessonSessionExplainers.id, assignment.id));
    }
  }

  if (!duplicate) {
    recordExplainerPlayback({
      eventType: args.eventType,
      surface: args.surface ?? "web",
    });
  }
  return { accepted: true, duplicate, playback: ledger };
}
