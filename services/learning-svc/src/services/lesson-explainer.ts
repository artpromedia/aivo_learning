/**
 * Personalized Lesson Explainer serving (ADR 0017), the learning-svc side
 * of the storyboard-first pipeline.
 *
 * Responsibilities:
 *  - policy: enterprise flags (personalizedLessonExplainers OR the
 *    lessonExplainerStoryboardPilot rollout gate) +
 *    AIVO_KILL_LESSON_EXPLAINERS kill switch +
 *    AIVO_LESSON_EXPLAINER_MODE (off | storyboard_only | deterministic_video
 *    | deterministic_plus_generated_clips). The job pipeline attaches
 *    encoded renditions after QC. A ready storyboard is available during
 *    rendering and when narration or clip generation is unavailable.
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
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { and, eq, sql } from "drizzle-orm";
import {
  districtSettings,
  lessonExplainerAssets,
  lessonExplainerDailyQuota,
  lessonExplainerEvents,
  lessonExplainerServeReceipts,
  lessonSessionExplainers,
} from "@aivo/db";
import {
  applyExplainerLedgerEvent,
  buildExplainerAdultRollup,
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
  IMPLEMENTED_EXPLAINER_MODES,
  SUPPORTED_EXPLAINER_LOCALES,
  type ExplainerAdultRollup,
  type ExplainerLedger,
  type ExplainerLessonSource,
  type ExplainerMode,
  type ExplainerProfile,
  type ExplainerScript,
  type LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import {
  createTenantFlagResolver,
  isValidFlagKey,
  readBooleanFromSource,
  resolveEnterpriseFlags,
  type EnterpriseFeatureFlags,
  type TenantFlagResolver,
  type TenantOverrides,
} from "@aivo/feature-flags";
import { createLogger } from "@aivo/observability";
import type { RenderProfile, TutorShellIdentity } from "@aivo/lesson-shell";
import {
  recordExplainerServe,
  recordExplainerComposeFailure,
  recordExplainerPlayback,
} from "../lib/metrics.js";
import { decideServingLocale, lessonSubjectsFor } from "./instructional-locale.js";
import { isTenantFlagEnabled, resolveLearningTenantFlags } from "../lib/tenant-flags.js";
import { videoModelKilled } from "./lesson-video-clip-policy.js";

export const LESSON_EXPLAINER_MODE_ENV = "AIVO_LESSON_EXPLAINER_MODE";
export const LESSON_EXPLAINER_KILL_ENV = "AIVO_KILL_LESSON_EXPLAINERS";

type EnvSource = Record<string, string | undefined>;

const modeLogger = createLogger("learning-svc:lesson-explainer");
let loggedGeneratedClipModeFallback = false;

export function lessonExplainerMode(env: EnvSource = process.env): ExplainerMode {
  const raw = String(env[LESSON_EXPLAINER_MODE_ENV] ?? "").trim().toLowerCase();
  if (raw === "deterministic_plus_generated_clips" && (!IMPLEMENTED_EXPLAINER_MODES.includes(raw) || videoModelKilled(env))) {
    if (!loggedGeneratedClipModeFallback) {
      loggedGeneratedClipModeFallback = true;
      modeLogger.warn({
        requestedMode: raw,
        effectiveMode: "deterministic_video",
        reason: videoModelKilled(env) ? "video_model_kill_switch" : "generated_clip_pipeline_unavailable",
      }, "Explainer mode fell back to deterministic video");
    }
    return "deterministic_video";
  }
  if ((EXPLAINER_MODES as readonly string[]).includes(raw)) return raw as ExplainerMode;
  // Unset/invalid: the enterprise flag decides between off and the baseline.
  return "storyboard_only";
}

/**
 * Flag-level enablement for the storyboard explainer: either the GA flag or
 * the explicit pilot rollout gate opens it. Callers check the kill switch
 * first, which beats both.
 */
function explainerFlagEnabled(flags: EnterpriseFeatureFlags): boolean {
  return flags.personalizedLessonExplainers || flags.lessonExplainerStoryboardPilot;
}

/**
 * The one serving-policy question: may this process attach explainer
 * descriptors right now? Kill switch wins over everything.
 */
export function lessonExplainersEnabled(env: EnvSource = process.env): boolean {
  if (readBooleanFromSource(env, LESSON_EXPLAINER_KILL_ENV, false)) return false;
  const flags = resolveEnterpriseFlags(env as Record<string, string | undefined>);
  if (!explainerFlagEnabled(flags)) return false;
  return lessonExplainerMode(env) !== "off";
}

// ---------------------------------------------------------------------------
// Tenant policy (ADR 0017 Decision 7): districts may narrow the flag through
// the canonical per-tenant override store (district_settings.feature_overrides
// via createTenantFlagResolver, kill switch > tenant override > env default).
// A tenant can only toggle availability; the contract-level invariants
// (captions, transcript, skip, no mastery coupling) are not policy knobs.
// ---------------------------------------------------------------------------

let tenantResolver: TenantFlagResolver | null = null;
let tenantResolverDb: unknown = null;

function resolverFor(db: any): TenantFlagResolver {
  if (tenantResolver && tenantResolverDb === db) return tenantResolver;
  tenantResolverDb = db;
  tenantResolver = createTenantFlagResolver({
    loadOverrides: async (tenantId: string): Promise<TenantOverrides> => {
      const [settings] = await db
        .select({ featureOverrides: districtSettings.featureOverrides })
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, tenantId))
        .limit(1);
      const raw = (settings?.featureOverrides || {}) as Record<string, unknown>;
      const out: TenantOverrides = {};
      for (const [key, value] of Object.entries(raw)) {
        if (isValidFlagKey(key) && typeof value === "boolean") out[key] = value;
      }
      return out;
    },
  });
  return tenantResolver;
}

/**
 * The serving-policy question with the tenant layer applied. Resolver
 * failure degrades to the env default, never to a crash and never to a
 * silently-widened rollout (the kill switch is checked first either way).
 */
export async function lessonExplainersEnabledForTenant(
  db: any,
  tenantId: string | null | undefined,
  env: EnvSource = process.env,
): Promise<boolean> {
  if (readBooleanFromSource(env, LESSON_EXPLAINER_KILL_ENV, false)) return false;
  if (lessonExplainerMode(env) === "off") return false;
  try {
    const flags = await resolverFor(db).resolveForTenant(tenantId);
    return explainerFlagEnabled(flags);
  } catch {
    return lessonExplainersEnabled(env);
  }
}

/**
 * teaching-program/v1 rollout gate with the tenant layer applied (the same
 * district_settings override resolver the explainer flags use). Resolver
 * failure degrades to the env default — never a silently-widened rollout.
 */
export async function teachingProgramsEnabledForTenant(
  db: any,
  tenantId: string | null | undefined,
  env: EnvSource = process.env,
): Promise<boolean> {
  try {
    return (await resolverFor(db).resolveForTenant(tenantId)).teachingPrograms;
  } catch {
    return resolveEnterpriseFlags(env as Record<string, string | undefined>).teachingPrograms;
  }
}

/**
 * scored-lesson/v1 rollout gate with the tenant layer applied (same
 * resolver). Resolver failure degrades to the env default, never to a
 * silently widened rollout.
 */
export async function scoredLessonsEnabledForTenant(
  db: any,
  tenantId: string | null | undefined,
  env: EnvSource = process.env,
): Promise<boolean> {
  try {
    return (await resolverFor(db).resolveForTenant(tenantId)).scoredLessons;
  } catch {
    return resolveEnterpriseFlags(env as Record<string, string | undefined>).scoredLessons;
  }
}

/**
 * studio-practice/v1 rollout gate with the tenant layer applied (same
 * resolver). Resolver failure degrades to the env default, never to a
 * silently widened rollout.
 */
export async function studioPracticeLessonsEnabledForTenant(
  db: any,
  tenantId: string | null | undefined,
  env: EnvSource = process.env,
): Promise<boolean> {
  try {
    return (await resolverFor(db).resolveForTenant(tenantId)).studioPracticeLessons;
  } catch {
    return resolveEnterpriseFlags(env as Record<string, string | undefined>).studioPracticeLessons;
  }
}

/** Cross-domain learning support rollout gate, tenant layer applied (same resolver). */
export async function crossDomainSupportEnabledForTenant(
  db: any,
  tenantId: string | null | undefined,
  env: EnvSource = process.env,
): Promise<boolean> {
  try {
    return (await resolverFor(db).resolveForTenant(tenantId)).crossDomainSupport;
  } catch {
    return resolveEnterpriseFlags(env as Record<string, string | undefined>).crossDomainSupport;
  }
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export const SESSION_UNIQUE_DAILY_CAP_ENV = "AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP";
const SESSION_UNIQUE_DAILY_CAP_DEFAULT = 1000;

/**
 * Pick the generation strategy for this serve. session_unique requires its
 * own flag AND headroom under the per-(day, tenant) quota ledger. Budget
 * exhaustion degrades to the shared profile_cell strategy, never to a
 * blocked lesson.
 *
 * A2 quota semantics (GL-A2-3): the slot is RESERVED atomically, an
 * upsert-increment whose RETURNING value decides the grant, so two
 * concurrent serves can never both squeeze under the cap the way the old
 * global read-then-act count(*) could. A request whose reservation
 * overshoots releases its slot (the decrement can only return capacity that
 * was never consumed, so the cap is never exceeded).
 */
async function resolveGenerationStrategy(
  db: any,
  tenantId: string,
  env: EnvSource = process.env,
): Promise<{ strategy: "profile_cell" | "session_unique"; quotaDegraded: boolean }> {
  const flags = await resolveLearningTenantFlags(db, tenantId, env);
  const sessionUniqueEnabled = flags.sessionUniqueExplainers;
  if (!sessionUniqueEnabled) return { strategy: "profile_cell", quotaDegraded: false };
  const capRaw = Number(env[SESSION_UNIQUE_DAILY_CAP_ENV]);
  const cap = Number.isFinite(capRaw) && capRaw >= 0 ? capRaw : SESSION_UNIQUE_DAILY_CAP_DEFAULT;
  if (cap === 0) return { strategy: "profile_cell", quotaDegraded: true };
  try {
    const day = new Date().toISOString().slice(0, 10);
    const [reserved] = await db
      .insert(lessonExplainerDailyQuota)
      .values({ day, tenantId, used: 1 })
      .onConflictDoUpdate({
        target: [lessonExplainerDailyQuota.day, lessonExplainerDailyQuota.tenantId],
        set: { used: sql`${lessonExplainerDailyQuota.used} + 1` },
      })
      .returning({ used: lessonExplainerDailyQuota.used });
    if (Number(reserved?.used ?? Number.POSITIVE_INFINITY) > cap) {
      // Overshoot: release the never-consumed slot and degrade.
      await db
        .update(lessonExplainerDailyQuota)
        .set({ used: sql`${lessonExplainerDailyQuota.used} - 1` })
        .where(
          and(
            eq(lessonExplainerDailyQuota.day, day),
            eq(lessonExplainerDailyQuota.tenantId, tenantId),
          ),
        );
      return { strategy: "profile_cell", quotaDegraded: true };
    }
  } catch {
    // Ledger unreadable → the conservative choice is the shared cell.
    return { strategy: "profile_cell", quotaDegraded: true };
  }
  return { strategy: "session_unique", quotaDegraded: false };
}

interface MinimalLog {
  info: (obj: unknown, msg: string) => void;
  warn: (obj: unknown, msg: string) => void;
}

export interface EnsureExplainerArgs {
  tenantId: string;
  /** Owning learner, required for history events and serve receipts. */
  learnerId: string;
  lessonSessionId: string;
  lesson: ExplainerLessonSource;
  lessonTemplateId: string;
  lessonVersion: number;
  /** sha256:<hex> of the served lesson content, the freshness binding. */
  lessonContentHash: string;
  overviewLevel?: OverviewLevelInput | null;
  contentScope?: string;
  renderProfile: RenderProfile;
  pacing: "slow" | "moderate" | "fast";
  locale: string;
  tutor: Pick<TutorShellIdentity, "slug" | "name" | "emoji">;
  /**
   * Composition-relevant accessibility prefs from the learner's canonical
   * stored profile (learner_accessibility_prefs). audioFirst selects the
   * described-narration variant (design §19); purely-visual render params
   * (reduced motion, high contrast, AAC) stay client-side.
   */
  accessibility?: { audioDescriptionPreferred?: boolean };
  log: MinimalLog;
}

/**
 * The locale a composed storyboard may be stamped with: the requested one
 * when the tutor's subject(s) are certified in it (K-T0, the same
 * per-subject gate as the prepare state) AND the composer can author it,
 * English otherwise. `SUPPORTED_EXPLAINER_LOCALES` is a fact about the
 * composer, not a certification, so it stays as a second clamp. Without a
 * tutor the locale must be certified for every subject. Exported so the
 * clamp is testable without composing an asset.
 */
export function explainerLocaleFor(
  requested: string | null | undefined,
  tutorSlug?: string | null,
): string {
  const gated = decideServingLocale({
    path: "explainer_profile",
    requestedLocale: String(requested ?? "").trim().toLowerCase(),
    subjects: tutorSlug === undefined ? undefined : lessonSubjectsFor(tutorSlug),
  }).servedLocale;
  return (SUPPORTED_EXPLAINER_LOCALES as readonly string[]).includes(gated) ? gated : "en";
}

/**
 * Derive the safe profile from the render profile ONLY. Sensory render
 * parameters (reduced motion, high contrast, AAC, caption size) are applied
 * client-side at render time in the storyboard architecture, so they do not
 * change the composed script and stay out of the server-side derivation:
 * the storyboard is one asset with render-parameter variants (design §16).
 */
export function safeExplainerProfile(args: {
  renderProfile: RenderProfile;
  pacing: "slow" | "moderate" | "fast";
  locale: string;
  tutorSlug: string;
  accessibility?: { audioDescriptionPreferred?: boolean };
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
    // The caller's locale, clamped to what the composer can actually author
    // in. Composition is English-only today, so an unsupported locale serves
    // English AND the asset row keeps saying "en": a storyboard stamped with
    // a locale whose words it does not contain would make the cross-learner
    // cache serve English to everyone who asked for that language while
    // claiming otherwise. The chrome localizes and the offer states the
    // content language honestly (design §26).
    locale: explainerLocaleFor(args.locale, args.tutorSlug),
    tutorSlug: args.tutorSlug,
    accessibility: {
      audioDescriptionPreferred: Boolean(args.accessibility?.audioDescriptionPreferred),
    },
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
    // Retired (or integrity-failed) assets never play: the descriptor says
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
 * feature cannot serve (compose failure, retired cell), the caller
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
    accessibility: args.accessibility,
  });
  const fingerprint = sha256Hex(canonicalProfileFingerprintInput(profile, args.overviewLevel));
  const contentScope = args.contentScope ?? "global";

  // Generation strategy (ADR 0017 Decision 5): profile_cell shares one asset
  // per (content × safe profile) cell across learners. session_unique
  // (pilot-only flag, budget-capped) mints a PER-SESSION asset row instead:
  // the deletion/retention unit becomes the session, so learner-record
  // deletion can remove it without touching anyone else's asset. The salt is
  // the opaque session id hash, still zero learner identity in the key.
  const { strategy, quotaDegraded } = await resolveGenerationStrategy(db, args.tenantId);
  const cacheKey = sha256Hex(
    canonicalCacheKeyInput({
      lessonContentHash: args.lessonContentHash,
      profileFingerprint: fingerprint,
      locale: profile.locale,
      tutorSlug: profile.tutorSlug,
      overviewLevel: args.overviewLevel,
    }) + (contentScope === "global" ? "" : `|scope:${contentScope}`) +
      (strategy === "session_unique" ? `|session:${sha256Hex(args.lessonSessionId).slice(0, 16)}` : ""),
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
        overviewLevel: args.overviewLevel,
        tutor: { slug: args.tutor.slug, name: args.tutor.name, emoji: args.tutor.emoji },
        lessonTemplateId: args.lessonTemplateId,
        lessonVersion: args.lessonVersion,
        lessonContentHash: args.lessonContentHash,
      });
    } catch (err) {
      const reason = err instanceof ExplainerComposeError ? err.reason : "compose_failed";
      recordExplainerComposeFailure(reason);
      args.log.warn(
        { event: "lesson_explainer.compose_failed", reason, tutorSlug: args.tutor.slug, err },
        "explainer composition failed, serving the lesson without a preview",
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
        generationStrategy: strategy,
        contentScope,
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
  const serveReceipt = async (outcome: string, assetId: string | null) => {
    // Durable serve-decision receipt (GL-A2-6) for feature-enabled tenants.
    // Best-effort: a receipt failure must never block the lesson.
    try {
      await db.insert(lessonExplainerServeReceipts).values({
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        lessonSessionId: args.lessonSessionId,
        assetId,
        strategy,
        outcome,
        cacheHit,
        quotaDegraded,
      });
    } catch (err) {
      args.log.warn({ err }, "explainer serve receipt failed (non-fatal)");
    }
  };

  if (asset.status !== "active") {
    // A retired cell stays retired: the same inputs would recompose the
    // same reviewed-away storyboard, so the session simply gets no preview.
    recordExplainerServe({ outcome: "retired_cell", tutorSlug: args.tutor.slug, cacheHit });
    await serveReceipt("retired_cell", asset.id);
    return null;
  }

  // ---- Session assignment (one per session; new content hash replaces) ----
  const [existing] = await db
    .select()
    .from(lessonSessionExplainers)
    .where(eq(lessonSessionExplainers.lessonSessionId, args.lessonSessionId));
  let ledger: ExplainerLedger;
  let outcome = "ready";
  if (existing && existing.lessonContentHash === args.lessonContentHash && existing.assetId === asset.id) {
    ledger = ledgerOf(existing);
  } else if (existing) {
    // Freshness rewrite (GL-A2-2): the lesson content changed under the
    // session, so the assignment re-points and playback resets. The rewrite
    // is version-CAS'd (a concurrent event writer moving the ledger loses no
    // update silently) and the REPLACED revision is preserved as an
    // append-only history event in the same transaction, assignment
    // revisions leave a durable trail instead of being destroyed in place.
    outcome = "replaced_stale";
    let row = existing;
    let replaced = false;
    for (let attempt = 0; attempt < 3 && !replaced; attempt++) {
      replaced = await db.transaction(async (tx: any) => {
        const updated = await tx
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
          .where(
            and(
              eq(lessonSessionExplainers.id, row.id),
              eq(lessonSessionExplainers.version, row.version),
            ),
          )
          .returning({ version: lessonSessionExplainers.version });
        if (updated.length === 0) return false;
        await tx.insert(lessonExplainerEvents).values({
          lessonSessionId: args.lessonSessionId,
          tenantId: args.tenantId,
          learnerId: args.learnerId,
          assetId: row.assetId,
          eventType: "explainer_assignment_replaced",
          playbackPositionMs: row.progressMs,
          payload: {
            previousAssetId: row.assetId,
            previousContentHash: row.lessonContentHash,
            previousState: row.playbackState,
            previousVersion: row.version,
            newAssetId: asset.id,
            newContentHash: args.lessonContentHash,
            reason: "lesson_content_changed",
          },
          clientEventId: null,
          surface: "server",
        });
        return true;
      });
      if (!replaced) {
        const [fresh] = await db
          .select()
          .from(lessonSessionExplainers)
          .where(eq(lessonSessionExplainers.id, row.id));
        if (!fresh) break;
        row = fresh;
        if (fresh.lessonContentHash === args.lessonContentHash && fresh.assetId === asset.id) {
          // A concurrent prepare already carried the rewrite.
          replaced = true;
        }
      }
    }
    const [after] = await db
      .select()
      .from(lessonSessionExplainers)
      .where(eq(lessonSessionExplainers.lessonSessionId, args.lessonSessionId));
    ledger = after
      ? ledgerOf(after)
      : { state: "not_started", progressMs: null, completedAt: null, skippedAt: null };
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
  await serveReceipt(outcome, asset.id);
  return descriptorFrom({ asset, ledger, visualsFirst: profile.visualsFirst });
}

/**
 * Load the descriptor for an existing session (resume / cross-device /
 * watch-again). Returns null when the session has no assignment or the
 * feature is off, never an error the learner can see.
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
  if (!asset || asset.lessonContentHash !== assignment.lessonContentHash ||
      (asset.contentScope !== "global" && asset.contentScope !== `tenant:${assignment.tenantId}`)) return null;
  return descriptorFrom({ asset, ledger: ledgerOf(assignment), visualsFirst: args.visualsFirst });
}

/**
 * Adult-visibility rollup for the SessionSummary (design §23). Reports the
 * session's HISTORY: if an assignment exists the learner really was offered
 * the preview, so the rollup is attached regardless of the flag's current
 * state. Returns null when the session never had an explainer (fields stay
 * absent, the summary is byte-identical to a pre-feature one).
 */
export async function explainerAdultRollupForSession(
  db: any,
  lessonSessionId: string,
): Promise<ExplainerAdultRollup | null> {
  const [assignment] = await db
    .select()
    .from(lessonSessionExplainers)
    .where(eq(lessonSessionExplainers.lessonSessionId, lessonSessionId));
  if (!assignment) return null;

  const [asset] = await db
    .select({ durationMs: lessonExplainerAssets.durationMs, status: lessonExplainerAssets.status })
    .from(lessonExplainerAssets)
    .where(eq(lessonExplainerAssets.id, assignment.assetId));

  // Captions/speed come from the accepted completion event, when one exists.
  // That is the only per-playback detail adults may see (design §23).
  let completionStats: { speedUsed?: number; captionsOn?: boolean } | null = null;
  const [completedEvent] = await db
    .select({ payload: lessonExplainerEvents.payload })
    .from(lessonExplainerEvents)
    .where(
      and(
        eq(lessonExplainerEvents.lessonSessionId, lessonSessionId),
        eq(lessonExplainerEvents.eventType, "explainer_completed"),
      ),
    )
    .limit(1);
  if (completedEvent?.payload && typeof completedEvent.payload === "object") {
    const p = completedEvent.payload as Record<string, unknown>;
    completionStats = {
      ...(typeof p.speedUsed === "number" ? { speedUsed: p.speedUsed } : {}),
      ...(typeof p.captionsOn === "boolean" ? { captionsOn: p.captionsOn } : {}),
    };
  }

  return buildExplainerAdultRollup({
    playbackState: (assignment.playbackState as ExplainerLedger["state"]) ?? "not_started",
    progressMs: assignment.progressMs,
    durationMs: asset?.durationMs ?? null,
    fallbackUsed: assignment.fallbackUsed,
    assetUnavailable: asset ? asset.status !== "active" : true,
    completionStats,
  });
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
  /** True iff THIS call's committed transaction advanced the ledger. */
  ledgerAdvanced: boolean;
  playback: ExplainerLedger;
}

/** Bounded CAS retries: applyExplainerLedgerEvent is monotone (settled
 *  states absorb), so re-applying onto the current row converges fast. */
const LEDGER_CAS_MAX_ATTEMPTS = 3;

/**
 * Persist one engagement event (idempotent on client_event_id) and advance
 * the cross-device ledger. Event insert and ledger transition share ONE
 * transaction, an evented-but-unledgered (or vice versa) partial write is
 * structurally impossible. The compare-and-swap result is checked: a lost
 * race reconciles against the current durable row and retries; the returned
 * playback is always durable state, never an optimistic local value. A
 * duplicate (replayed) event returns the CURRENT ledger, not the pre-insert
 * snapshot. The response is assembled after commit, no fabricated success.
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
  // The event must reference the asset actually assigned to this session:
  // cross-asset event writes are rejected, not silently re-pointed.
  if (assignment.assetId !== args.explainerId) return null;

  const outcome: { duplicate: boolean; ledgerAdvanced: boolean; ledger: ExplainerLedger } =
    await db.transaction(async (tx: any) => {
      const inserted = await tx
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

      if (duplicate) {
        // Offline replay / retry: answer with the CURRENT durable ledger:
        // the assignment read before the insert may be stale by now.
        const [fresh] = await tx
          .select()
          .from(lessonSessionExplainers)
          .where(eq(lessonSessionExplainers.id, assignment.id));
        return { duplicate: true, ledgerAdvanced: false, ledger: ledgerOf(fresh ?? assignment) };
      }

      let row = assignment;
      let ledger = ledgerOf(row);
      let ledgerAdvanced = false;
      const ledgerType = LEDGER_EVENT_TYPES[args.eventType];
      if (ledgerType) {
        for (let attempt = 0; attempt < LEDGER_CAS_MAX_ATTEMPTS; attempt++) {
          const next = applyExplainerLedgerEvent(ledger, {
            type: ledgerType,
            positionMs: args.positionMs ?? 0,
            at: new Date().toISOString(),
          } as never);
          const unchanged =
            next.state === ledger.state &&
            next.progressMs === ledger.progressMs &&
            next.completedAt === ledger.completedAt &&
            next.skippedAt === ledger.skippedAt;
          if (unchanged) break; // concurrent writer already carried the transition
          const updated = await tx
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
                eq(lessonSessionExplainers.id, row.id),
                eq(lessonSessionExplainers.version, row.version),
              ),
            )
            .returning({ version: lessonSessionExplainers.version });
          if (updated.length > 0) {
            ledger = next;
            ledgerAdvanced = true;
            break;
          }
          // CAS lost: reconcile on the row the concurrent writer committed.
          const [fresh] = await tx
            .select()
            .from(lessonSessionExplainers)
            .where(eq(lessonSessionExplainers.id, row.id));
          if (!fresh) break;
          row = fresh;
          ledger = ledgerOf(fresh);
        }
      } else if (args.eventType === "explainer_shown" && !assignment.shownAt) {
        await tx
          .update(lessonSessionExplainers)
          .set({ shownAt: new Date(), updatedAt: new Date() })
          .where(eq(lessonSessionExplainers.id, assignment.id));
      } else if (args.eventType === "explainer_fallback_used") {
        const fallbackUsed = typeof args.payload.fallbackKind === "string" ? (args.payload.fallbackKind as string) : null;
        if (fallbackUsed) {
          await tx
            .update(lessonSessionExplainers)
            .set({ fallbackUsed, updatedAt: new Date() })
            .where(eq(lessonSessionExplainers.id, assignment.id));
        }
      }
      return { duplicate: false, ledgerAdvanced, ledger };
    });

  if (!outcome.duplicate) {
    recordExplainerPlayback({
      eventType: args.eventType,
      surface: args.surface ?? "web",
    });
  }
  return {
    accepted: true,
    duplicate: outcome.duplicate,
    ledgerAdvanced: outcome.ledgerAdvanced,
    playback: outcome.ledger,
  };
}
