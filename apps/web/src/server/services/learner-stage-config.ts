import { killSwitchEnvVar, readBooleanFromSource, resolveEnterpriseFlags } from "@aivo/feature-flags";
import { HOMEWORK_CAPTURE_CLIENT_BUILD } from "@aivo/stage-runtime";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { isApprovedWebCaptureBuild } from "@/server/services/stage-speech";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";

export async function learnerStageEnabled(
  actor: { role: string; tenantId?: string | null; accessToken?: string } | null,
): Promise<boolean> {
  if (!actor || actor.role !== "learner" || !actor.tenantId || !actor.accessToken) return false;
  const token = actor.accessToken;
  const base = serviceBaseUrl("identity");
  if (!base) return false;
  try {
    const response = await fetch(buildUpstreamUrl(base, ["api", "users", "me", "flags"], ""), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { flags?: { learnerStageV1?: boolean } };
    const flags = resolveEnterpriseFlags({
      ...process.env,
      AIVO_FEATURE_LEARNER_STAGE_V1: body.flags?.learnerStageV1 === true ? "true" : "false",
    });
    return flags.learnerStageV1;
  } catch {
    return false;
  }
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
