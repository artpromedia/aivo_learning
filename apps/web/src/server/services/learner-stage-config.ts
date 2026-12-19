import { killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";
import { HOMEWORK_CAPTURE_CLIENT_BUILD } from "@aivo/stage-runtime";
import { isImpersonationSessionData } from "@/lib/auth/impersonation-policy";
import type { SessionData } from "@/lib/auth/session";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { logEvent } from "@/server/core/observability";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { isApprovedWebCaptureBuild } from "@/server/services/stage-speech";
import { fetchIdentityTenantFlags, resolveWebTenantFlags } from "@/server/services/tenant-flags";

type LearnerIdentityFlags = { learnerStageV1?: boolean; learnerExperienceV2?: boolean };

/**
 * Reads identity's effective flags for the learner's own tenant, or null. Every null logs which
 * branch produced it, with no user data, so the lead can see why a production learner was given
 * the legacy home (design sweep P4).
 */
async function fetchLearnerIdentityFlags(session: SessionData | null): Promise<LearnerIdentityFlags | null> {
  if (!session?.userId || session.role !== "learner" || !session.tenantId) {
    logEvent({ level: "info", msg: "learner_stage_disabled", branch: "session" });
    return null;
  }
  const base = serviceBaseUrl("identity");
  if (!base) {
    logEvent({ level: "warn", msg: "learner_stage_disabled", branch: "unconfigured" });
    return null;
  }
  try {
    // PIN sign-in creates a verified web session, not an identity bearer.
    // Read identity's effective decision, never the web default or a client-supplied tenant.
    if (!session.accessToken) {
      if (session.provider === "clerk") {
        logEvent({ level: "info", msg: "learner_stage_disabled", branch: "provider" });
        return null;
      }
      if (session.lti) {
        logEvent({ level: "info", msg: "learner_stage_disabled", branch: "lti" });
        return null;
      }
      if (isImpersonationSessionData(session)) {
        logEvent({ level: "info", msg: "learner_stage_disabled", branch: "impersonation" });
        return null;
      }
      const body = await fetchIdentityTenantFlags(session.tenantId);
      if (!body || body.tenantId !== session.tenantId) {
        logEvent({ level: "warn", msg: "learner_stage_disabled", branch: "tenant_mismatch" });
        return null;
      }
      return (body.flags ?? {}) as LearnerIdentityFlags;
    }
    const response = await fetch(buildUpstreamUrl(base, ["api", "users", "me", "flags"], ""), {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      logEvent({ level: "warn", msg: "learner_stage_flags_unavailable", branch: "status", status: response.status });
      return null;
    }
    const body = (await response.json()) as { flags?: LearnerIdentityFlags };
    return body.flags ?? {};
  } catch (error) {
    const reason = error instanceof Error ? error.name : "unknown";
    const branch = reason === "TimeoutError" || reason === "AbortError" ? "timeout" : "error";
    logEvent({ level: "warn", msg: "learner_stage_flags_unavailable", branch, reason });
    return null;
  }
}

export async function resolveLearnerStageConfig(
  session: SessionData | null,
): Promise<{ learnerStageV1: boolean; learnerExperienceV2: boolean }> {
  const stageKilled = readBooleanFromSource(process.env, killSwitchEnvVar("learnerStageV1"), false);
  const v2Killed = readBooleanFromSource(process.env, killSwitchEnvVar("learnerExperienceV2"), false);
  if (stageKilled && v2Killed) {
    logEvent({ level: "info", msg: "learner_stage_disabled", branch: "kill_switch" });
    return { learnerStageV1: false, learnerExperienceV2: false };
  }
  const flags = await fetchLearnerIdentityFlags(session);
  if (!flags) {
    return { learnerStageV1: false, learnerExperienceV2: false };
  }
  if (flags.learnerStageV1 !== true) logEvent({ level: "info", msg: "learner_stage_disabled", branch: "flag_off" });
  return {
    learnerStageV1: !stageKilled && flags.learnerStageV1 === true,
    learnerExperienceV2: !v2Killed && flags.learnerExperienceV2 === true,
  };
}

export async function learnerStageEnabled(session: SessionData | null): Promise<boolean> {
  if (readBooleanFromSource(process.env, killSwitchEnvVar("learnerStageV1"), false)) {
    logEvent({ level: "info", msg: "learner_stage_disabled", branch: "kill_switch" });
    return false;
  }
  const flags = await fetchLearnerIdentityFlags(session);
  if (!flags) return false;
  if (flags.learnerStageV1 !== true) {
    logEvent({ level: "info", msg: "learner_stage_disabled", branch: "flag_off" });
    return false;
  }
  return true;
}

export async function learnerExperienceV2Enabled(session: SessionData | null): Promise<boolean> {
  if (readBooleanFromSource(process.env, killSwitchEnvVar("learnerExperienceV2"), false)) return false;
  const flags = await fetchLearnerIdentityFlags(session);
  return flags?.learnerExperienceV2 === true;
}

export interface LearnerSpeechCaptureEligibility {
  speechCaptureEnabled: boolean;
  stageRealSpeechCapture: boolean;
  consented: boolean;
  providerConfigured: boolean;
  localeSupported: boolean;
  approvedCaptureBuild: boolean;
  acousticEvidence: false;
  reasons: string[];
}

function normalizeBaseLanguage(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
}

function configuredWebSpeechLocales(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): string[] {
  const raw = (env.SPEECH_EVAL_SUPPORTED_LANGUAGES ?? "").trim();
  if (!raw) return ["en-US", "es-ES"];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isWebSpeechLocaleSupported(
  locale: string | null | undefined,
  supportedLocales: readonly string[] = configuredWebSpeechLocales(),
): boolean {
  const base = normalizeBaseLanguage(locale ?? "en-US");
  if (!base) return false;
  return supportedLocales.some((candidate) => normalizeBaseLanguage(candidate) === base);
}

/**
 * Enforces all 4 server-side prerequisites before enabling microphone capture UI
 * in Learner Stage or Homework:
 *   1. Tenant `stageRealSpeechCapture` enabled AND `!isKilled("stageRealSpeechCapture")`.
 *   2. Active guardian `speech_capture` consent matching `(tenantId, learnerId)`.
 *   3. Supported locale and configured speech provider (`SPEECH_EVAL_SVC_URL` or `ai` service).
 *   4. Approved capture client build/version (`approvedCaptureBuild`).
 */
export async function resolveLearnerSpeechCaptureEligibility(
  actor: {
    userId: string;
    role: string;
    tenantId?: string | null;
    accessToken?: string | null;
  } | null,
  opts: {
    locale?: string | null;
    captureBuild?: string | null;
    approvedCaptureBuild?: boolean;
    providerConfigured?: boolean;
    supportedLocales?: readonly string[];
    checkConsent?: (tenantId: string, learnerId: string) => Promise<boolean>;
  } = {},
): Promise<LearnerSpeechCaptureEligibility> {
  const failClosed = (reasons: string[]): LearnerSpeechCaptureEligibility => ({
    speechCaptureEnabled: false,
    stageRealSpeechCapture: false,
    consented: false,
    providerConfigured: false,
    localeSupported: false,
    approvedCaptureBuild: false,
    acousticEvidence: false,
    reasons,
  });

  if (!actor || actor.role !== "learner" || !actor.tenantId || !actor.userId) {
    return failClosed(["unauthorized"]);
  }

  const killed = readBooleanFromSource(
    process.env as Record<string, string | undefined>,
    killSwitchEnvVar("stageRealSpeechCapture"),
    false,
  );
  const flags = await resolveWebTenantFlags(actor.tenantId);
  const stageRealSpeechCapture = flags.stageRealSpeechCapture && !killed;

  const captureBuild = opts.captureBuild === undefined ? HOMEWORK_CAPTURE_CLIENT_BUILD : opts.captureBuild;
  const approvedCaptureBuild =
    opts.approvedCaptureBuild !== false && isApprovedWebCaptureBuild(captureBuild);

  const speechEvalConfigured = (process.env.SPEECH_EVAL_SVC_URL ?? "").trim().length > 0;
  const aiSvcConfigured = Boolean(serviceBaseUrl("ai")) || (process.env.AI_SVC_URL ?? "").trim().length > 0;
  const providerConfigured = opts.providerConfigured ?? (speechEvalConfigured || aiSvcConfigured);

  const localeSupported = isWebSpeechLocaleSupported(
    opts.locale ?? "en-US",
    opts.supportedLocales ?? configuredWebSpeechLocales(),
  );

  let consented = false;
  if (stageRealSpeechCapture && approvedCaptureBuild && providerConfigured && localeSupported) {
    consented = opts.checkConsent
      ? await opts.checkConsent(actor.tenantId, actor.userId)
      : await hasSpeechCaptureConsent(await getDb(), actor.tenantId, actor.userId, {
          accessToken: actor.accessToken,
        });
  }

  const reasons: string[] = [];
  if (!stageRealSpeechCapture) reasons.push("feature_disabled");
  if (!approvedCaptureBuild) reasons.push("unapproved_capture_build");
  if (!providerConfigured) reasons.push("provider_unbound");
  if (!localeSupported) reasons.push("language_unsupported");
  if (stageRealSpeechCapture && approvedCaptureBuild && providerConfigured && localeSupported && !consented) {
    reasons.push("consent_required");
  }

  return {
    speechCaptureEnabled:
      stageRealSpeechCapture && approvedCaptureBuild && providerConfigured && localeSupported && consented,
    stageRealSpeechCapture,
    consented,
    providerConfigured,
    localeSupported,
    approvedCaptureBuild,
    acousticEvidence: false,
    reasons,
  };
}
