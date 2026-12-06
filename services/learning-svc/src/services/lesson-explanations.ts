/**
 * Expanded / recap / targeted-reteach explanations + encoded media
 * (Profile Visibility & Recap pack, Oct 2026 — Prompt 1 §7–§9).
 *
 * Optional and on demand: the quick v1 preview (lesson-explainer.ts) is the
 * only explanation offered at the ready stage; an expanded one is composed
 * only when the learner (or an adult) asks for it, never as a second gate
 * before practice.
 *
 * Composition is the same deterministic, no-new-facts rule as v1, plus a
 * reviewed explanation extension when one exists for the served lesson
 * version (draft extensions serve only where the draft-content policy
 * allows). A lesson that cannot honestly fill the window is `not_applicable`.
 *
 * Cache identity adds the format, purpose, focus item, exposure set,
 * extension digest and the CONTENT AUTHORIZATION SCOPE: an explanation of
 * tenant-private content is a tenant-scoped asset and is never served to
 * another tenant's session. No learner identity enters any key.
 */
import { createHash } from "node:crypto";
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { and, eq, sql } from "drizzle-orm";
import { lessonExplainerAssets, lessonSessionExplanationRequests } from "@aivo/db";
import {
  canonicalCacheKeyInput,
  canonicalProfileFingerprintInput,
  composeExpandedExplainerScript,
  ExpandedNotApplicable,
  ExplainerComposeError,
  expandedExplainerScriptSchema,
  explainerProfileClass,
  EXPANDED_EXPLAINER_SCHEMA_VERSION,
  type ExpandedExplainerDescriptor,
  type ExpandedLessonSource,
  type ExplainerRenderInfo,
  type ExplainerRendition,
  type ExplanationPurpose,
} from "@aivo/lesson-media";
import { explanationExtensionFor, type RenderProfile } from "@aivo/lesson-shell";
import { explanationExtensionPayload } from "./content-review/registry.js";
import { effectiveReviewStatus } from "./content-review/status.js";
import { stableDigest } from "../lib/learning-experience.js";
import { lessonExplainerMode, safeExplainerProfile } from "./lesson-explainer.js";
import { readVerifiedOverviewExtension } from "./lesson-overview-extensions.js";
import { isVideoRendition, videoModelKilled } from "./lesson-video-clip-policy.js";
import {
  renderAttemptLimit,
  renderRetryDelayMs,
  renderStateForAsset,
  requestExplainerRender,
  scaledRenderJobTimeoutMs,
  type RenderRequestOutcome,
} from "./explainer-render-jobs.js";

type EnvSource = Record<string, string | undefined>;

export const DRAFT_EXPLANATION_CONTENT_ENV = "AIVO_DRAFT_EXPLANATION_CONTENT";

/** Same shape as the concept-bundle draft policy: deny in production unless explicitly allowed. */
export function draftExplanationDecision(
  status: "reviewed" | "draft_pending_review",
  env: EnvSource = process.env,
): { serve: boolean; reason: "reviewed" | "draft_allowed" | "draft_denied" | "draft_policy_invalid" } {
  if (status === "reviewed") return { serve: true, reason: "reviewed" };
  const raw = String(env[DRAFT_EXPLANATION_CONTENT_ENV] ?? "").trim().toLowerCase();
  if (raw === "allow") return { serve: true, reason: "draft_allowed" };
  if (raw === "deny") return { serve: false, reason: "draft_denied" };
  if (raw !== "") return { serve: false, reason: "draft_policy_invalid" };
  return env.NODE_ENV === "production" ? { serve: false, reason: "draft_denied" } : { serve: true, reason: "draft_allowed" };
}

/** True when encoded renditions are produced (generated clips are never claimed). */
export function explainerVideoModeEnabled(env: EnvSource = process.env): boolean {
  const mode = lessonExplainerMode(env);
  return mode === "deterministic_video" || mode === "deterministic_plus_generated_clips";
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Session-scoped, authenticated media endpoints for an asset's ready renditions. */
export async function mediaForAsset(
  db: any,
  args: { lessonSessionId: string; assetId: string; env?: EnvSource; now?: Date },
): Promise<{
  render: ExplainerRenderInfo;
  media?: ExplainerRendition[];
  fallbackReason?: "render_timeout" | "render_failed" | "render_dead_lettered";
  playbackMode?: "encoded_video" | "storyboard_client_tts";
}> {
  const state = await renderStateForAsset(db, args.assetId);
  if (!state.job) return { render: { status: "not_requested", pending: false, narration: null }, playbackMode: "storyboard_client_tts" };
  const env = args.env ?? process.env;
  const attemptTimeoutMs = scaledRenderJobTimeoutMs(
    state.job.durationMs,
    Number(env.EXPLAINER_RENDER_JOB_TIMEOUT_MS),
    Number(env.EXPLAINER_RENDER_JOB_TIMEOUT_CAP_MS),
  );
  const maxAttempts = renderAttemptLimit(state.job.maxAttempts, Number(env.EXPLAINER_RENDER_MAX_ATTEMPTS));
  const retries = maxAttempts - 1;
  // Bound the total pending window while allowing the timed-out job to retry
  // after backoff. The last possible retry gives an upper bound for each delay.
  const pendingTimeoutMs = maxAttempts * attemptTimeoutMs + retries * renderRetryDelayMs(retries);
  const nowMs = (args.now ?? new Date()).getTime();
  const isInFlight = ["queued", "running", "quality_check"].includes(state.job.status);
  const queuedOrStarted = state.job.queuedAt ?? state.job.startedAt;
  const elapsedMs = queuedOrStarted ? nowMs - new Date(queuedOrStarted).getTime() : 0;
  const timedOut = isInFlight && elapsedMs >= pendingTimeoutMs;

  if (timedOut) {
    return {
      render: {
        status: "failed",
        pending: false,
        narration: null,
        reasonCode: "render_timeout",
      },
      fallbackReason: "render_timeout",
      playbackMode: "storyboard_client_tts",
    };
  }

  if (state.job.status !== "ready") {
    const isFailed = state.job.status === "failed";
    const isDeadLetter = isFailed && /dead_letter|max_attempts|timeout/i.test(String(state.job.lastError ?? ""));
    return {
      render: {
        status: state.job.status,
        pending: isInFlight,
        narration: null,
        ...(state.job.status === "failed" || state.job.status === "cancelled" || state.job.status === "retired"
          ? { reasonCode: (state.job.lastError ?? state.job.status).split(":")[0]!.slice(0, 60) }
          : {}),
      },
      ...(isFailed
        ? {
            fallbackReason: isDeadLetter ? ("render_dead_lettered" as const) : ("render_failed" as const),
            playbackMode: "storyboard_client_tts" as const,
          }
        : {}),
    };
  }
  const containsGeneratedClips = state.job.containsGeneratedClips;
  if (containsGeneratedClips && videoModelKilled(env)) {
    return {
      render: { status: "not_requested", pending: false, reasonCode: "video_model_kill_switch", narration: null },
      playbackMode: "storyboard_client_tts",
    };
  }
  const media: ExplainerRendition[] = state.renditions
    .filter((r) => !r.expiresAt || new Date(r.expiresAt).getTime() > nowMs)
    .map((r) => ({
      kind: r.kind as ExplainerRendition["kind"],
      renditionId: r.id,
      endpoint: `/api/learning/lesson-shell/${args.lessonSessionId}/explainer/media/${r.id}`,
      bytes: Number(r.bytes),
      ...(r.width ? { width: r.width } : {}),
      ...(r.height ? { height: r.height } : {}),
      checksum: r.checksum,
      contentType: r.contentType,
      ...(r.durationMs ? { durationMs: r.durationMs } : {}),
      language: r.language,
      containsGeneratedClips: isVideoRendition(r.kind) && containsGeneratedClips,
    }));
  return media.length > 0
    ? { render: { status: "ready", pending: false, narration: "synthetic_voice" }, media, playbackMode: "encoded_video" }
    : { render: { status: "retired", pending: false, narration: null, reasonCode: "renditions_expired" }, playbackMode: "storyboard_client_tts" };
}

/** Request a render (video mode only) and report the asset's media state. */
export async function renderInfoFor(
  db: any,
  args: { lessonSessionId: string; assetId: string; tenantId: string; request: boolean; env?: EnvSource; now?: Date },
): Promise<{
  render?: ExplainerRenderInfo;
  media?: ExplainerRendition[];
  fallbackReason?: "render_timeout" | "render_failed" | "render_dead_lettered";
  playbackMode?: "encoded_video" | "storyboard_client_tts";
}> {
  const env = args.env ?? process.env;
  if (!explainerVideoModeEnabled(env)) return {};
  let requested: RenderRequestOutcome | null = null;
  if (args.request) {
    requested = await requestExplainerRender(db, { assetId: args.assetId, tenantId: args.tenantId, env, now: args.now });
    if (requested.status === "unavailable") {
      return {
        render: { status: "unavailable", pending: false, narration: null, reasonCode: requested.reasonCode },
        playbackMode: "storyboard_client_tts",
      };
    }
  }
  return mediaForAsset(db, { lessonSessionId: args.lessonSessionId, assetId: args.assetId, env, now: args.now });
}

export interface EnsureExpandedArgs {
  tenantId: string;
  learnerId: string;
  lessonSessionId: string;
  lesson: ExpandedLessonSource;
  lessonTemplateId: string;
  lessonVersion: number;
  lessonContentHash: string;
  overviewLevel?: OverviewLevelInput | null;
  locale?: string;
  renderProfile: RenderProfile;
  pacing: "slow" | "moderate" | "fast";
  tutor: { slug: string; name: string; emoji: string };
  purpose: ExplanationPurpose;
  focusStepId: string | null;
  /** recap: keyed steps the learner already worked or was shown. */
  alreadyExposedStepIds: string[];
  /** global, or tenant:<id> for tenant-private content. */
  contentScope: string;
  audioDescriptionPreferred: boolean;
  env?: EnvSource;
  log: { warn: (o: unknown, m: string) => void };
}

type ExtensionReview = NonNullable<ExpandedExplainerDescriptor["extensionReview"]>;

function descriptorBase(args: EnsureExpandedArgs, format: "expanded" | "targeted") {
  return {
    schemaVersion: EXPANDED_EXPLAINER_SCHEMA_VERSION,
    format,
    purpose: args.purpose,
    lessonTemplateId: args.lessonTemplateId,
    lessonVersion: args.lessonVersion,
    contentHash: args.lessonContentHash,
    canSkip: true as const,
  };
}

async function upsertRequest(
  db: any,
  args: EnsureExpandedArgs,
  values: { format: string; status: string; reasonCode: string | null; assetId: string | null; narratedStepIds: string[] },
) {
  const focus = args.focusStepId ?? "";
  const bindingChanged = sql`${lessonSessionExplanationRequests.assetId} IS DISTINCT FROM excluded.asset_id
    OR ${lessonSessionExplanationRequests.lessonContentHash} IS DISTINCT FROM excluded.lesson_content_hash`;
  await db
    .insert(lessonSessionExplanationRequests)
    .values({
      lessonSessionId: args.lessonSessionId,
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      purpose: args.purpose,
      format: values.format,
      focusStepId: focus,
      status: values.status,
      reasonCode: values.reasonCode,
      assetId: values.assetId,
      lessonContentHash: args.lessonContentHash,
      narratedStepIds: values.narratedStepIds,
    })
    .onConflictDoUpdate({
      target: [lessonSessionExplanationRequests.lessonSessionId, lessonSessionExplanationRequests.purpose, lessonSessionExplanationRequests.focusStepId],
      // Re-requesting keeps the playback ledger unless the asset changed.
      set: {
        format: values.format,
        status: values.status,
        reasonCode: values.reasonCode,
        assetId: values.assetId,
        lessonContentHash: args.lessonContentHash,
        narratedStepIds: values.narratedStepIds,
        playbackState: sql`CASE WHEN ${bindingChanged} THEN 'not_started' ELSE ${lessonSessionExplanationRequests.playbackState} END`,
        progressMs: sql`CASE WHEN ${bindingChanged} THEN NULL ELSE ${lessonSessionExplanationRequests.progressMs} END`,
        completedAt: sql`CASE WHEN ${bindingChanged} THEN NULL ELSE ${lessonSessionExplanationRequests.completedAt} END`,
        skippedAt: sql`CASE WHEN ${bindingChanged} THEN NULL ELSE ${lessonSessionExplanationRequests.skippedAt} END`,
        exposureAppliedAt: sql`CASE WHEN ${bindingChanged} THEN NULL ELSE ${lessonSessionExplanationRequests.exposureAppliedAt} END`,
        updatedAt: new Date(),
      },
    });
  const [row] = await db
    .select()
    .from(lessonSessionExplanationRequests)
    .where(
      and(
        eq(lessonSessionExplanationRequests.lessonSessionId, args.lessonSessionId),
        eq(lessonSessionExplanationRequests.tenantId, args.tenantId),
        eq(lessonSessionExplanationRequests.purpose, args.purpose),
        eq(lessonSessionExplanationRequests.focusStepId, focus),
      ),
    );
  return row;
}

function playbackOf(row: any): ExpandedExplainerDescriptor["playback"] {
  return {
    state: (row?.playbackState ?? "not_started") as never,
    progressMs: row?.progressMs ?? null,
    completedAt: row?.completedAt ? new Date(row.completedAt).toISOString() : null,
    skippedAt: row?.skippedAt ? new Date(row.skippedAt).toISOString() : null,
  };
}

export type ExpandedExplanationAssetInput = Omit<EnsureExpandedArgs, "tenantId" | "learnerId" | "lessonSessionId">;

type ExpandedExplanationAssetResult =
  | {
      status: "ready";
      asset: typeof lessonExplainerAssets.$inferSelect;
      script: ReturnType<typeof expandedExplainerScriptSchema.parse>;
      extensionReview: ExtensionReview | null;
    }
  | {
      status: "not_applicable" | "unavailable";
      reasonCode: string;
      extensionReview: ExtensionReview | null;
    };

/** Compose or reuse a lesson-cell asset without writing a learner session. */
export async function ensureExpandedExplanationAsset(
  db: any,
  args: ExpandedExplanationAssetInput,
): Promise<ExpandedExplanationAssetResult> {
  const env = args.env ?? process.env;
  const format: "expanded" | "targeted" = args.purpose === "reteach" ? "targeted" : "expanded";
  const locale = args.locale ?? "en";
  if (!/^en(?:-|$)/i.test(locale)) {
    return { status: "not_applicable", reasonCode: "language_unsupported", extensionReview: null };
  }
  const profile = safeExplainerProfile({
    renderProfile: args.renderProfile,
    pacing: args.pacing,
    locale,
    tutorSlug: args.tutor.slug,
    accessibility: { audioDescriptionPreferred: args.audioDescriptionPreferred },
  });

  // Reviewed extension (draft only where policy allows).
  const authored = explanationExtensionFor(args.lessonTemplateId, args.lessonVersion);
  let extension: {
    source: NonNullable<Parameters<typeof composeExpandedExplainerScript>[0]["extension"]>;
    review: ExtensionReview;
    digest: string;
  } | null = null;
  if (authored) {
    const digest = stableDigest(explanationExtensionPayload(authored));
    let review: "reviewed" | "draft_pending_review" = "draft_pending_review";
    try {
      review = await effectiveReviewStatus(db, "explanation_extension", authored.extensionId);
    } catch (err) {
      args.log.warn({ event: "lesson_explanation.review_status_unreadable", err }, "extension review status unreadable; treated as draft");
    }
    if (draftExplanationDecision(review, env).serve) {
      extension = {
        source: { extensionId: authored.extensionId, digest, ideas: authored.ideas, workedExamples: authored.workedExamples, misconceptions: authored.misconceptions, connections: authored.connections },
        review,
        digest,
      };
    }
  } else if (args.purpose === "preview" && args.overviewLevel) {
    const generated = await readVerifiedOverviewExtension(db, {
      lessonContentHash: args.lessonContentHash, overviewLevel: args.overviewLevel, locale,
    }, env);
    if (generated) {
      const digest = stableDigest(generated);
      extension = {
        source: {
          extensionId: generated.extension_id, digest, ideas: generated.ideas,
          workedExamples: generated.worked_examples, misconceptions: generated.misconceptions,
          connections: generated.connections,
        },
        review: "verified_generated",
        digest,
      };
    }
  }

  const exposureKey = args.purpose === "recap" ? [...args.alreadyExposedStepIds].sort().join(",") : "";
  const fingerprint = sha256Hex(canonicalProfileFingerprintInput(profile, args.overviewLevel));
  const cacheKey = sha256Hex(
    canonicalCacheKeyInput({
      lessonContentHash: args.lessonContentHash,
      profileFingerprint: fingerprint,
      locale: profile.locale,
      tutorSlug: profile.tutorSlug,
      overviewLevel: args.overviewLevel,
    }) +
      `|${EXPANDED_EXPLAINER_SCHEMA_VERSION}|${format}|${args.purpose}|focus:${args.focusStepId ?? ""}|exposed:${exposureKey}|ext:${extension?.digest ?? "none"}|scope:${args.contentScope}`,
  );

  let [asset] = await db.select().from(lessonExplainerAssets).where(eq(lessonExplainerAssets.cacheKey, cacheKey));
  if (!asset) {
    let script;
    try {
      script = composeExpandedExplainerScript({
        purpose: args.purpose,
        lesson: args.lesson as never,
        profile,
        overviewLevel: args.overviewLevel,
        tutor: args.tutor,
        lessonTemplateId: args.lessonTemplateId,
        lessonVersion: args.lessonVersion,
        lessonContentHash: args.lessonContentHash,
        alreadyExposedStepIds: args.alreadyExposedStepIds,
        focusStepId: args.focusStepId,
        extension: extension?.source ?? null,
      });
    } catch (err) {
      const notApplicable = err instanceof ExpandedNotApplicable;
      const reason = notApplicable ? err.reason : err instanceof ExplainerComposeError ? err.reason : "compose_failed";
      return { status: notApplicable ? "not_applicable" : "unavailable", reasonCode: reason, extensionReview: extension?.review ?? null };
    }
    await db
      .insert(lessonExplainerAssets)
      .values({
        schemaVersion: EXPANDED_EXPLAINER_SCHEMA_VERSION,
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
        composerVersion: script.composerVersion,
        profileClass: explainerProfileClass(profile),
        qualityGateResult: {
          schemaValid: true, learnerSafeCopy: true, durationMs: script.totalDurationMs,
          sections: script.sections.length, narratedStepIds: script.narratedStepIds,
          ...(extension?.review === "verified_generated" ? {
            generatedOverviewCell: { lessonContentHash: args.lessonContentHash, overviewLevel: args.overviewLevel, locale },
          } : {}),
        },
        format,
        purpose: args.purpose,
        contentScope: args.contentScope,
        extensionId: extension?.source?.extensionId ?? null,
        extensionDigest: extension?.digest ?? null,
      })
      .onConflictDoNothing();
    [asset] = await db.select().from(lessonExplainerAssets).where(eq(lessonExplainerAssets.cacheKey, cacheKey));
  }
  if (!asset || asset.status !== "active") {
    return { status: "unavailable", reasonCode: "asset_retired", extensionReview: null };
  }
  const parsed = expandedExplainerScriptSchema.safeParse(asset.storyboard);
  if (!parsed.success) {
    return { status: "unavailable", reasonCode: "schema_invalid", extensionReview: null };
  }
  return { status: "ready", asset, script: parsed.data, extensionReview: extension?.review ?? null };
}

/**
 * Bind a prepared asset to a session with independent playback and exposure
 * ledgers. Session preparation never calls an overview text model.
 */
export async function ensureExpandedExplanation(db: any, args: EnsureExpandedArgs): Promise<ExpandedExplainerDescriptor> {
  const { env = process.env } = args;
  const format = args.purpose === "reteach" ? "targeted" : "expanded";
  const base = descriptorBase(args, format);
  const composed = await ensureExpandedExplanationAsset(db, args);
  if (composed.status !== "ready") {
    const row = await upsertRequest(db, args, {
      format, status: composed.status, reasonCode: composed.reasonCode, assetId: null, narratedStepIds: [],
    });
    return { ...base, ...composed, playback: playbackOf(row) };
  }
  const { asset, script, extensionReview } = composed;
  const row = await upsertRequest(db, args, { format, status: "ready", reasonCode: null, assetId: asset.id, narratedStepIds: script.narratedStepIds });
  const media = await renderInfoFor(db, { lessonSessionId: args.lessonSessionId, assetId: asset.id, tenantId: args.tenantId, request: true, env });
  return {
    ...base,
    status: "ready",
    explainerId: asset.id,
    durationSec: Math.round(script.totalDurationMs / 1000),
    sections: script.sections.map((s) => ({ id: s.id, kind: s.kind, title: s.title, startMs: s.startMs, durationMs: s.durationMs })),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    language: script.locale,
    extensionReview,
    narratedStepIds: script.narratedStepIds,
    ...media,
    playback: playbackOf(row),
  };
}

/** Read the session's current request for a purpose (resume / poll for render). */
export function expandedExplanationOffer(
  descriptor: ExpandedExplainerDescriptor,
): ExpandedExplainerDescriptor {
  if (!descriptor.narratedStepIds?.length) return descriptor;
  const { script: _script, transcript: _transcript, keyIdeas: _keyIdeas, media: _media,
    narratedStepIds: _narratedStepIds, sections: _sections, ...offer } = descriptor;
  return { ...offer, requiresRequest: true };
}

export async function getExpandedExplanation(
  db: any,
  args: {
    lessonSessionId: string; tenantId: string; purpose: ExplanationPurpose;
    focusStepId: string | null; env?: EnvSource; offerOnly?: boolean;
  },
): Promise<ExpandedExplainerDescriptor | null> {
  const [row] = await db
    .select()
    .from(lessonSessionExplanationRequests)
    .where(
      and(
        eq(lessonSessionExplanationRequests.lessonSessionId, args.lessonSessionId),
        eq(lessonSessionExplanationRequests.tenantId, args.tenantId),
        eq(lessonSessionExplanationRequests.purpose, args.purpose),
        eq(lessonSessionExplanationRequests.focusStepId, args.focusStepId ?? ""),
      ),
    );
  if (!row) return null;
  const format = row.format as "expanded" | "targeted";
  const base = {
    schemaVersion: EXPANDED_EXPLAINER_SCHEMA_VERSION,
    format,
    purpose: args.purpose,
    contentHash: row.lessonContentHash,
    canSkip: true as const,
    playback: playbackOf(row),
  };
  if (row.status !== "ready" || !row.assetId) {
    return { ...base, lessonTemplateId: "", lessonVersion: 0, status: row.status, reasonCode: row.reasonCode ?? undefined };
  }
  const [asset] = await db.select().from(lessonExplainerAssets).where(eq(lessonExplainerAssets.id, row.assetId));
  const parsed = asset && asset.status === "active" ? expandedExplainerScriptSchema.safeParse(asset.storyboard) : null;
  if (!asset || !parsed?.success || asset.lessonContentHash !== row.lessonContentHash
      || (asset.contentScope !== "global" && asset.contentScope !== `tenant:${args.tenantId}`)) {
    return { ...base, lessonTemplateId: asset?.lessonTemplateId ?? "", lessonVersion: asset?.lessonVersion ?? 0, status: "unavailable", reasonCode: "asset_retired" };
  }
  const script = parsed.data;
  const needsExposure = script.narratedStepIds.length > 0 && !row.exposureAppliedAt;
  if (needsExposure && !args.offerOnly) {
    return { ...base, lessonTemplateId: asset.lessonTemplateId, lessonVersion: asset.lessonVersion, status: "unavailable", reasonCode: "exposure_pending" };
  }
  const media = await renderInfoFor(db, { lessonSessionId: args.lessonSessionId, assetId: asset.id, tenantId: args.tenantId, request: false, env: args.env });
  let extensionReview: ExtensionReview | null = null;
  if (asset.extensionId) {
    const generatedCell = (asset.qualityGateResult as {
      generatedOverviewCell?: Parameters<typeof readVerifiedOverviewExtension>[1];
    } | null)?.generatedOverviewCell;
    if (generatedCell) {
      const extension = await readVerifiedOverviewExtension(db, generatedCell, args.env);
      if (!extension || extension.extension_id !== asset.extensionId || stableDigest(extension) !== asset.extensionDigest) {
        return { ...base, lessonTemplateId: asset.lessonTemplateId, lessonVersion: asset.lessonVersion, status: "unavailable", reasonCode: "extension_unverified" };
      }
      extensionReview = "verified_generated";
    } else {
      extensionReview = await effectiveReviewStatus(db, "explanation_extension", asset.extensionId).catch(() => "draft_pending_review" as const);
      if (!draftExplanationDecision(extensionReview, args.env).serve) {
        return { ...base, lessonTemplateId: asset.lessonTemplateId, lessonVersion: asset.lessonVersion, status: "unavailable", reasonCode: "extension_unreviewed" };
      }
    }
  }
  const descriptor: ExpandedExplainerDescriptor = {
    ...base,
    lessonTemplateId: asset.lessonTemplateId,
    lessonVersion: asset.lessonVersion,
    status: "ready",
    explainerId: asset.id,
    durationSec: Math.round(script.totalDurationMs / 1000),
    sections: script.sections.map((s) => ({ id: s.id, kind: s.kind, title: s.title, startMs: s.startMs, durationMs: s.durationMs })),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    language: script.locale,
    extensionReview,
    narratedStepIds: script.narratedStepIds,
    ...media,
  };
  return needsExposure ? expandedExplanationOffer(descriptor) : descriptor;
}

const LEDGER_TYPES: Record<string, "played" | "progress" | "completed" | "skipped" | "replayed"> = {
  explainer_played: "played",
  explainer_paused: "progress",
  explainer_completed: "completed",
  explainer_skipped: "skipped",
  explainer_replayed: "replayed",
};

/**
 * Engagement event for an EXPANDED/recap/reteach explanation bound to the
 * session (the quick preview keeps its own assignment ledger). Same rules:
 * idempotent on clientEventId, the asset must be bound to THIS session, the
 * ledger only moves forward, and nothing here is learning evidence. Returns
 * null when the asset is not bound to the session (caller answers 409).
 */
export async function recordExpandedExplanationEvent(
  db: any,
  args: {
    lessonSessionId: string;
    tenantId: string;
    learnerId: string;
    explainerId: string;
    eventType: string;
    payload: Record<string, unknown>;
    clientEventId: string;
    positionMs: number | null;
    surface: string | null;
  },
): Promise<{ accepted: true; duplicate: boolean; ledgerAdvanced: boolean; playback: NonNullable<ExpandedExplainerDescriptor["playback"]> } | null> {
  const { lessonExplainerEvents } = await import("@aivo/db");
  const { applyExplainerLedgerEvent } = await import("@aivo/lesson-media");
  const [request] = await db
    .select()
    .from(lessonSessionExplanationRequests)
    .where(
      and(
        eq(lessonSessionExplanationRequests.lessonSessionId, args.lessonSessionId),
        eq(lessonSessionExplanationRequests.assetId, args.explainerId),
        eq(lessonSessionExplanationRequests.status, "ready"),
      ),
    )
    .limit(1);
  if (!request) return null;
  return db.transaction(async (tx: any) => {
    const inserted = await tx
      .insert(lessonExplainerEvents)
      .values({
        lessonSessionId: args.lessonSessionId,
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        assetId: args.explainerId,
        eventType: args.eventType,
        playbackPositionMs: args.positionMs,
        payload: { ...args.payload, explanationPurpose: request.purpose },
        clientEventId: args.clientEventId,
        surface: args.surface,
      })
      .onConflictDoNothing()
      .returning({ id: lessonExplainerEvents.id });
    const [current] = await tx.select().from(lessonSessionExplanationRequests).where(eq(lessonSessionExplanationRequests.id, request.id)).for("update");
    const ledger = playbackOf(current)!;
    if (inserted.length === 0) return { accepted: true as const, duplicate: true, ledgerAdvanced: false, playback: ledger };
    const type = LEDGER_TYPES[args.eventType];
    if (!type) return { accepted: true as const, duplicate: false, ledgerAdvanced: false, playback: ledger };
    const next = applyExplainerLedgerEvent(ledger as never, { type, positionMs: args.positionMs ?? 0, at: new Date().toISOString() } as never);
    const changed = next.state !== ledger.state || next.progressMs !== ledger.progressMs || next.completedAt !== ledger.completedAt || next.skippedAt !== ledger.skippedAt;
    if (changed) {
      await tx
        .update(lessonSessionExplanationRequests)
        .set({
          playbackState: next.state,
          progressMs: next.progressMs,
          completedAt: next.completedAt ? new Date(next.completedAt) : null,
          skippedAt: next.skippedAt ? new Date(next.skippedAt) : null,
          version: current.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(lessonSessionExplanationRequests.id, request.id));
    }
    return { accepted: true as const, duplicate: false, ledgerAdvanced: changed, playback: { state: next.state, progressMs: next.progressMs, completedAt: next.completedAt, skippedAt: next.skippedAt } };
  });
}
