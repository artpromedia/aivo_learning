/**
 * Focus device protocol v2 API — EVERY server path the device agent talks
 * to lives in THIS file so a server-route reconciliation is a one-file
 * change. Auth is the device-token Bearer (aivo.device.enrollToken), the
 * same mechanism LessonLockProvider uses for /api/devices/** — never the
 * user session.
 *
 * Pure + dependency-injected (fetch, apiBase, credentials) so the mapping
 * logic is node-tested in src/__tests__/focus-agent.test.ts. The React
 * provider wires the real fetch + SecureStore credentials in.
 *
 * Error taxonomy mirrors the house convention: `transient` (offline / 5xx /
 * 408 / 429) means "queue and retry"; anything else is permanent. A missing
 * credential is permanent-and-silent — an unenrolled/unpaired device makes
 * no device calls at all.
 */
import {
  FOCUS_PAIRING_PROTOCOL_VERSION,
  parseFocusPairResponse,
  type FocusCapabilityReport,
  type FocusPairRequest,
  type FocusSessionStartRequest,
  type FocusSessionStartResponse,
  type FocusSessionTerminalRequest,
  type FocusSessionTerminalResponse,
  type FocusSyncRequest,
  type FocusSyncResponse,
  type PairableDevicePlatform,
} from "./contract.ts";

/** The protocol v2 route paths (server implemented in parallel — keep here). */
export const FOCUS_ROUTES = {
  /** POST FocusSyncRequest → FocusSyncResponse (sync IS the heartbeat). */
  sync: "/api/devices/focus/sync",
  /** POST FocusSessionStartRequest → FocusSessionStartResponse. */
  sessionStart: "/api/devices/focus/sessions",
  /** POST FocusSessionTerminalRequest → FocusSessionTerminalResponse. */
  sessionTerminal: "/api/devices/focus/sessions/terminal",
  /** POST FocusPairRequest → FocusPairResponse (BYOD pairing / re-attach). */
  pair: "/api/devices/focus/pair",
  /**
   * POST { deviceId, token, clientOperationId } → { verified }. The
   * recovery QR is SERVER-verified (HMAC + single-use + TTL live on the
   * server), so this rail requires connectivity — it is the ONLINE adult
   * recovery path, never an offline unlock (audit F13). The genuinely
   * offline rail is the local adult sign-in.
   */
  recoveryVerify: "/api/devices/focus/recovery/verify",
} as const;

/** Per-command release rail paths (ack = received; verify = platform truth). */
export const focusReleaseAckPath = (releaseId: string): string =>
  `/api/devices/focus/release/${encodeURIComponent(releaseId)}/ack`;
export const focusReleaseVerifyPath = (releaseId: string): string =>
  `/api/devices/focus/release/${encodeURIComponent(releaseId)}/verify`;

export interface FocusDeviceCredentials {
  deviceId: string;
  enrollToken: string;
}

export interface FocusApiDeps {
  fetchFn: typeof fetch;
  /** Absolute API origin ("" for same-origin dev). */
  apiBase: string;
  /** Current device credentials, or null when unenrolled/unpaired. */
  credentials(): FocusDeviceCredentials | null;
}

export type FocusApiResult<T> =
  | { ok: true; data: T; status: number }
  /** `code` is the server's typed error code from the house `{error:{code}}`
   *  envelope (null when the body carried none). Callers deciding between
   *  "retry offline" and "definitively refused" MUST read it — flattening a
   *  403 ENTITLEMENT_DENIED into a bare permanent failure was audit F06. */
  | { ok: false; transient: boolean; status: number; code: string | null };

/** Input to pairDevice — mirrors FocusPairRequest minus the transport fields
 *  the client owns (protocolVersion; deviceId + bearer ride automatically
 *  when the device is already enrolled). */
export interface FocusPairInput {
  code: string;
  /** Durable opaque installation identity (lessonLock/deviceEnrollment.ts). */
  installationId: string;
  platform: PairableDevicePlatform;
  model?: string;
  capabilityReport: FocusCapabilityReport;
}

export type FocusPairResult =
  | {
      ok: true;
      credentials: FocusDeviceCredentials;
      /** First name only, for the "is this X's device?" confirm screen. */
      learnerFirstName: string | null;
    }
  | { ok: false; reason: "denied" | "network" | "invalid" };

const transientStatus = (status: number): boolean =>
  status === 0 || status >= 500 || status === 408 || status === 429;

function url(apiBase: string, path: string): string {
  return `${apiBase.replace(/\/+$/, "")}${path}`;
}

async function devicePost<T>(
  deps: FocusApiDeps,
  path: string,
  body: Record<string, unknown>,
): Promise<FocusApiResult<T>> {
  const creds = deps.credentials();
  if (!creds) return { ok: false, transient: false, status: 0, code: null };
  let status = 0;
  let json: unknown = null;
  try {
    const res = await deps.fetchFn(url(deps.apiBase, path), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${creds.enrollToken}`,
      },
      // Every device route requires `deviceId` in the body alongside the
      // bearer token (authenticateDevice matches the pair). The contract
      // envelopes deliberately do not carry it — identity is transport-level
      // — so it is injected HERE, once, for every authenticated call. This
      // was a P0: without it the server answered 400 VALIDATION, the outbox
      // retried a permanently-rejected op into the dead-letter queue, and
      // the terminal carrying the real releaseVerified value was destroyed.
      body: JSON.stringify({ ...body, deviceId: creds.deviceId }),
    });
    status = res.status;
    json = await res.json().catch(() => null);
  } catch {
    return { ok: false, transient: true, status: 0, code: null };
  }
  if (status === 200 && json && typeof json === "object") {
    // Accept both bare payloads and the house `{ data: … }` envelope.
    const data = ((json as { data?: unknown }).data ?? json) as T;
    return { ok: true, data, status };
  }
  const errorCode = (json as { error?: { code?: unknown } } | null)?.error?.code;
  return {
    ok: false,
    transient: transientStatus(status),
    status,
    code: typeof errorCode === "string" ? errorCode : null,
  };
}

export interface FocusDeviceApi {
  sync(req: FocusSyncRequest): Promise<FocusApiResult<FocusSyncResponse>>;
  startSession(
    req: FocusSessionStartRequest,
  ): Promise<FocusApiResult<FocusSessionStartResponse>>;
  terminalSession(
    req: FocusSessionTerminalRequest,
  ): Promise<FocusApiResult<FocusSessionTerminalResponse>>;
  /**
   * Redeem a learner-device pairing code (the versioned FocusPairRequest →
   * FocusPairResponse contract, runtime-validated both ways). A FRESH device
   * is not device-authenticated — the single-use code IS the authorization —
   * and receives its minted identity; an ALREADY-ENROLLED device re-attaches
   * automatically (deviceId + bearer ride along) and keeps its existing
   * credentials (the server answers deviceToken null). The wire `deviceToken`
   * is stored under the existing enrollToken key — same value, two names.
   * Denials are generic by contract.
   */
  pairDevice(input: FocusPairInput): Promise<FocusPairResult>;
  /**
   * Verify a signed recovery QR token with the SERVER (single use, 10-min
   * TTL, bound to the active session's clientOperationId; repeated failures
   * cool down server-side with a security audit event). ONLINE by
   * construction — the HMAC verification lives on the server, so this rail
   * needs connectivity and must never be presented as an offline unlock
   * (audit F13). Success authorizes an adult release without an adult
   * sign-in on THIS device. The token is never persisted or logged here.
   */
  verifyRecovery(
    deviceId: string,
    token: string,
    clientOperationId: string,
  ): Promise<FocusApiResult<{ verified: boolean }>>;
  /**
   * Acknowledge receipt of a remote release command (delivered →
   * device_acknowledged). Receipt only — never a release claim.
   */
  ackRelease(releaseId: string): Promise<FocusApiResult<{ id: string; state: string }>>;
  /**
   * Submit the independently observed platform evidence for a release
   * command. releaseVerified:false marks the command failed for the adult
   * rail to retry — the honest verdict, never normalized to success.
   */
  verifyRelease(
    releaseId: string,
    evidence: { releaseVerified: boolean; releaseEvidence?: "released" | "held" | "unknown"; detail?: string },
  ): Promise<FocusApiResult<{ id: string; state: string }>>;
}

export function createFocusDeviceApi(deps: FocusApiDeps): FocusDeviceApi {
  return {
    sync: (req) => devicePost<FocusSyncResponse>(deps, FOCUS_ROUTES.sync, { ...req }),
    startSession: (req) =>
      devicePost<FocusSessionStartResponse>(deps, FOCUS_ROUTES.sessionStart, { ...req }),
    terminalSession: (req) =>
      devicePost<FocusSessionTerminalResponse>(deps, FOCUS_ROUTES.sessionTerminal, { ...req }),
    verifyRecovery: (deviceId, token, clientOperationId) =>
      devicePost<{ verified: boolean }>(deps, FOCUS_ROUTES.recoveryVerify, {
        deviceId,
        token,
        clientOperationId,
      }),
    ackRelease: (releaseId) =>
      devicePost<{ id: string; state: string }>(deps, focusReleaseAckPath(releaseId), {}),
    verifyRelease: (releaseId, evidence) =>
      devicePost<{ id: string; state: string }>(deps, focusReleaseVerifyPath(releaseId), {
        releaseVerified: evidence.releaseVerified,
        ...(evidence.releaseEvidence ? { releaseEvidence: evidence.releaseEvidence } : {}),
        ...(evidence.detail ? { detail: evidence.detail } : {}),
      }),

    async pairDevice(input) {
      const creds = deps.credentials();
      const body: FocusPairRequest = {
        protocolVersion: FOCUS_PAIRING_PROTOCOL_VERSION,
        code: input.code,
        installationId: input.installationId,
        platform: input.platform,
        ...(input.model !== undefined ? { model: input.model } : {}),
        capabilityReport: input.capabilityReport,
        // Re-attach: an enrolled device proves who it is; the server then
        // preserves its identity/credentials instead of minting a fresh row.
        ...(creds ? { deviceId: creds.deviceId } : {}),
      };
      let status = 0;
      let json: unknown = null;
      try {
        const res = await deps.fetchFn(url(deps.apiBase, FOCUS_ROUTES.pair), {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(creds ? { authorization: `Bearer ${creds.enrollToken}` } : {}),
          },
          body: JSON.stringify(body),
        });
        status = res.status;
        json = await res.json().catch(() => null);
      } catch {
        return { ok: false, reason: "network" };
      }
      if (status !== 200) {
        return { ok: false, reason: transientStatus(status) ? "network" : "denied" };
      }
      const payload = (json as { data?: unknown } | null)?.data ?? json;
      const parsed = parseFocusPairResponse(payload);
      if (!parsed.ok) return { ok: false, reason: "invalid" };
      const v = parsed.value;
      if (v.deviceToken !== null) {
        // Freshly minted identity (or a lost-response retry rotation): the
        // wire deviceToken becomes the stored enrollToken.
        return {
          ok: true,
          credentials: { deviceId: v.deviceId, enrollToken: v.deviceToken },
          learnerFirstName: v.learnerFirstName,
        };
      }
      // deviceToken null = the server preserved this device's existing
      // credentials (re-attach). Without matching credentials on hand that
      // answer is unusable — treat it as a malformed exchange, not success.
      if (!creds || creds.deviceId !== v.deviceId) return { ok: false, reason: "invalid" };
      return { ok: true, credentials: creds, learnerFirstName: v.learnerFirstName };
    },
  };
}

/* ------------------------------------------------------------------ */
/* Outbox endpoints (generalized offline settlement)                    */
/* ------------------------------------------------------------------ */

/**
 * Outbox op ids for the idempotent start/terminal pair. Both ops share the
 * clientOperationId identity; the server settles them in EITHER order
 * (terminal carries the start echo). A queued start is NEVER deleted just
 * because no response came back — the v2 server replays settled operations
 * idempotently, which is the fix for the historical pair-cancel bug where
 * a response-lost (but server-applied) start was dropped from the queue.
 */
export const focusStartOpId = (clientOperationId: string): string =>
  `focus-start:${clientOperationId}`;
export const focusTerminalOpId = (clientOperationId: string): string =>
  `focus-terminal:${clientOperationId}`;
