/**
 * Device build provenance (red-team AIVO P0 §D).
 *
 * "Is the iPad even running the fix?" was unanswerable from the device: the
 * app exposed no version, no OTA update id, no API target, and no backend
 * SHAs. This module collects exactly that — locally via the guarded-require
 * convention (crashReport.ts / push.ts: never crash when a native module is
 * absent in dev/web preview), and remotely from the health endpoints that
 * already publish each deployment's git SHA.
 *
 * Everything here is build/deployment identity — no learner data, no PII.
 */
import { API_BASE } from "@/lib/api/wire/base";
import { viaService } from "@/lib/api/wire/transport";

export interface MobileBuildInfo {
  /** Marketing version (CFBundleShortVersionString / versionName). */
  appVersion: string;
  /** Native build number (CFBundleVersion / versionCode). */
  nativeBuildNumber: string;
  /** expo-updates runtime version the binary accepts OTA bundles for. */
  runtimeVersion: string;
  /** The OTA update currently running ("embedded" when none applied). */
  otaUpdateId: string;
  /** Commit the JS bundle was built from (EXPO_PUBLIC_GIT_SHA, inlined at build). */
  gitSha: string;
  /** EAS update channel (development/preview/production) when known. */
  releaseChannel: string;
  /** The API origin this build talks to (EXPO_PUBLIC_API_URL). */
  apiBaseUrl: string;
}

/** expo-application identity (guarded — absent in dev/web preview). */
function nativeAppIdentity(): { appVersion: string; nativeBuildNumber: string } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const app = require("expo-application") as {
      nativeApplicationVersion?: string | null;
      nativeBuildVersion?: string | null;
    };
    return {
      appVersion: app.nativeApplicationVersion ?? "unknown",
      nativeBuildNumber: app.nativeBuildVersion ?? "unknown",
    };
  } catch {
    return { appVersion: "unknown", nativeBuildNumber: "unknown" };
  }
}

/** expo-updates bundle identity (guarded — same convention as crashReport.ts). */
function otaIdentity(): { runtimeVersion: string; otaUpdateId: string; channel: string } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Updates = require("expo-updates");
    return {
      runtimeVersion: typeof Updates?.runtimeVersion === "string" ? Updates.runtimeVersion : "unknown",
      otaUpdateId: typeof Updates?.updateId === "string" && Updates.updateId ? Updates.updateId : "embedded",
      channel: typeof Updates?.channel === "string" && Updates.channel ? Updates.channel : "",
    };
  } catch {
    return { runtimeVersion: "unknown", otaUpdateId: "embedded", channel: "" };
  }
}

export function collectBuildInfo(): MobileBuildInfo {
  const app = nativeAppIdentity();
  const ota = otaIdentity();
  let gitSha = "unknown";
  let envChannel = "";
  try {
    // Direct member access — babel-preset-expo inlines EXPO_PUBLIC_* statically.
    gitSha = process.env.EXPO_PUBLIC_GIT_SHA || "unknown";
    envChannel = process.env.EXPO_PUBLIC_ENV || "";
  } catch {
    /* keep defaults */
  }
  return {
    appVersion: app.appVersion,
    nativeBuildNumber: app.nativeBuildNumber,
    runtimeVersion: ota.runtimeVersion,
    otaUpdateId: ota.otaUpdateId,
    gitSha,
    releaseChannel: ota.channel || envChannel || "unknown",
    apiBaseUrl: API_BASE || "unknown",
  };
}

export interface BackendShas {
  /** apps/web (the BFF) — GET /api/health `sha`. */
  webSha: string | null;
  /** identity-svc — GET /health `sha` via the BFF proxy. */
  identitySha: string | null;
  /** assessment-svc — GET /health `sha` via the BFF proxy. */
  assessmentSha: string | null;
}

type HealthWire = { sha?: string | null; data?: { sha?: string | null } };

/** A health payload's sha, whether the endpoint wraps its body or not. */
function shaOf(wire: HealthWire | null): string | null {
  const sha = wire?.sha ?? wire?.data?.sha;
  return typeof sha === "string" && sha ? sha : null;
}

const noSha = (): Promise<{ status: "success"; data: string | null }> =>
  Promise.resolve({ status: "success" as const, data: null });

/**
 * Live deployment identity of the backends this build actually talks to.
 * Null means "identity unknown" (older deployment, unreachable, unauth) —
 * NEVER a match; the About panel renders it as such.
 */
export async function fetchBackendShas(): Promise<BackendShas> {
  const web = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/health`, { headers: { accept: "application/json" } });
      if (!res.ok) return null;
      return shaOf((await res.json().catch(() => null)) as HealthWire | null);
    } catch {
      return null;
    }
  })();
  const identity = viaService<HealthWire, string | null>("identity", "/health", shaOf, noSha);
  const assessment = viaService<HealthWire, string | null>("assessment", "/health", shaOf, noSha);
  const [webSha, identityRes, assessmentRes] = await Promise.all([web, identity, assessment]);
  return {
    webSha,
    identitySha: (identityRes.status === "success" ? identityRes.data : null) ?? null,
    assessmentSha: (assessmentRes.status === "success" ? assessmentRes.data : null) ?? null,
  };
}

/**
 * The PII-free diagnostics bundle for the non-production share/copy action:
 * build + deployment identity only — never a learner name, school, email,
 * token, or answer.
 */
export function diagnosticsText(info: MobileBuildInfo, backend: BackendShas | null): string {
  return [
    "AIVO build diagnostics",
    `app_version: ${info.appVersion}`,
    `native_build: ${info.nativeBuildNumber}`,
    `runtime_version: ${info.runtimeVersion}`,
    `ota_update_id: ${info.otaUpdateId}`,
    `mobile_git_sha: ${info.gitSha}`,
    `release_channel: ${info.releaseChannel}`,
    `api_base_url: ${info.apiBaseUrl}`,
    `web_bff_sha: ${backend?.webSha ?? "unknown"}`,
    `identity_svc_sha: ${backend?.identitySha ?? "unknown"}`,
    `assessment_svc_sha: ${backend?.assessmentSha ?? "unknown"}`,
    `captured_at: ${new Date().toISOString()}`,
  ].join("\n");
}
