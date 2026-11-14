/**
 * Client for the baseline access-mode STATES and the access preferences
 * (assessment-svc, audit B14; contract `baseline-access-states/1`,
 * docs/backend-prek12-adaptive-2026-11-08/contracts-b14-access-states.md).
 * Shared by web and mobile through the BFF assessment proxy.
 *
 *   GET /api/assessment/baseline/access-modes?learnerId=
 *   PUT /api/assessment/baseline/access-preferences
 *
 * Every response mode has ONE server-derived state. The client renders the
 * state — disabled with its reason, a permission path, a retry, a
 * pending-review note — and never pretends a mode is available because the
 * learner tapped it. `requires_permission` (speech → microphone) is the
 * DEVICE's to grant: the client asks the OS, then attests the grant on the
 * write/start; a denial is an explicit state, never a silent fall back to
 * typing labelled as speech.
 *
 * Writes are optimistic-concurrency: the client echoes the
 * `preferencesVersion` it read; `409 stale_version { currentVersion }` means
 * someone changed the preferences meanwhile — reload, never overwrite.
 */
import type { ID, Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export const ACCESS_MODE_KEYS = ["touch", "keyboard", "speech", "partner", "aac", "readAloud"] as const;
export type AccessModeKey = (typeof ACCESS_MODE_KEYS)[number];
export type BaselineResponseMode = Exclude<AccessModeKey, "readAloud">;
export type AccessModeState = "available" | "requires_permission" | "unavailable" | "pending_review";
export type MicrophonePermissionAttestation = "granted" | "denied" | "undetermined";

export interface AccessModeStatus {
  mode: AccessModeKey;
  state: AccessModeState;
  reason: string | null;
  source: string;
  retryable: boolean;
  required: boolean;
  permission?: "microphone";
  recovery?: { action: string; revisionId?: string | null };
}

export interface ConstructRestriction {
  construct: string;
  refuses: Array<"readAloud" | "speech">;
  reason: string;
  itemCount?: number;
}

export interface BaselineAccessPreferences {
  responseMode: BaselineResponseMode | null;
  readAloud: "always" | "onRequest" | "off" | null;
  updatedAt: string | null;
}

export interface BaselineAccessModesResult {
  contract: string;
  learnerId: string;
  modes: AccessModeStatus[];
  constructRestrictions: { source: "bank" | "policy"; restrictions: ConstructRestriction[] };
  preferences: BaselineAccessPreferences | null;
  /** Echo on every write. 0 = nothing stored yet. */
  preferencesVersion: number;
  speech: { language: string | null; reachable: boolean; configured: boolean; mode: "live" | "mock" | null } | null;
  evaluatedAt: string;
}

export interface SaveBaselineAccessPreferencesResult {
  contract: string;
  learnerId: string;
  preferences: BaselineAccessPreferences | null;
  preferencesVersion: number;
  previousVersion: number;
  modeState?: { mode: BaselineResponseMode; state: AccessModeState; source: string; microphonePermission?: MicrophonePermissionAttestation };
}

/** 409: someone changed the preferences meanwhile — `details.currentVersion` is the live version. */
export const ACCESS_PREFERENCES_STALE_VERSION = "stale_version";
/** 409: the chosen mode's server state is not available — `details.state` / `details.reason` say why. */
export const ACCESS_MODE_NOT_AVAILABLE = "mode_not_available";

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: { code: "ADAPTIVE_BASELINE_UNAVAILABLE", message: "The adaptive baseline service is not available.", ref: "AIVO-AB-503" },
  } as Result<T>);
}

/** Re-label the generic SVC_409 with the service's own stable code so callers can branch. */
function relabel<T>(res: Result<T>): Result<T> {
  if (res.status !== "error" || !res.error) return res;
  const d = res.error.details as { code?: unknown; error?: unknown } | undefined;
  const served = typeof d?.code === "string" ? d.code : typeof d?.error === "string" ? d.error : undefined;
  if (served === ACCESS_PREFERENCES_STALE_VERSION || served === ACCESS_MODE_NOT_AVAILABLE) {
    return { status: "error", error: { ...res.error, code: served } };
  }
  return res;
}

export async function getBaselineAccessModes(learnerId: ID): Promise<Result<BaselineAccessModesResult>> {
  return viaService<BaselineAccessModesResult, BaselineAccessModesResult>(
    "assessment",
    `/api/assessment/baseline/access-modes?learnerId=${encodeURIComponent(learnerId)}`,
    (w) => w,
    () => unavailable<BaselineAccessModesResult>(),
  );
}

export async function saveBaselineAccessPreferences(
  learnerId: ID,
  input: {
    expectedVersion: number;
    responseMode?: BaselineResponseMode;
    readAloud?: "always" | "onRequest" | "off";
    microphonePermission?: MicrophonePermissionAttestation;
  },
): Promise<Result<SaveBaselineAccessPreferencesResult>> {
  const res = await viaServiceWrite<SaveBaselineAccessPreferencesResult, SaveBaselineAccessPreferencesResult>(
    "assessment",
    "/api/assessment/baseline/access-preferences",
    {
      method: "PUT",
      body: { learnerId, ...input },
      headers: { "if-match": `"${input.expectedVersion}"` },
    },
    (w) => w,
    () => unavailable<SaveBaselineAccessPreferencesResult>(),
  );
  return relabel(res);
}

/** Typed read of a `stale_version` / `mode_not_available` error's details. */
export function accessModeErrorDetails(error: { code?: string; details?: Record<string, unknown> } | undefined): {
  code: string | null;
  currentVersion: number | null;
  state: AccessModeState | null;
  reason: string | null;
  retryable: boolean;
} {
  const d = error?.details ?? {};
  return {
    code: error?.code ?? null,
    currentVersion: typeof d.currentVersion === "number" ? d.currentVersion : null,
    state: typeof d.state === "string" ? (d.state as AccessModeState) : null,
    reason: typeof d.reason === "string" ? d.reason : null,
    retryable: d.retryable === true,
  };
}
