/**
 * Org SCIM administration API (admin design doc 09; packet A8).
 *
 * Rides integration-svc through the BFF (`integrations` key). Endpoints (the
 * packet's flagged backend requirement — integration-svc has SIS/SSO/SCIM
 * adapters; the org-facing token-lifecycle + activity surface is net-new):
 *
 *   GET  /api/scim/org                          → OrgScimState
 *   POST /api/scim/org/tokens                   issue (step-up `org:scim`) → plaintext ONCE
 *   POST /api/scim/org/tokens/:id/rotate        successor + overlap → plaintext ONCE
 *   POST /api/scim/org/tokens/:id/revoke        reason + step-up; emergency flag
 *   GET  /api/scim/org/activity?cursor=…        server-cursor sync rows
 *   POST /api/scim/org/activity/retry           single/batch retry → partial table
 *   POST /api/scim/org/groups/:id/resolve       map to role/school, or ignore
 *
 * The plaintext-once rule is structural: the token value appears ONLY in the
 * issue/rotate response, is never persisted client-side, and the detail rows
 * carry prefix + fingerprint only. The API test the acceptance map requires
 * (DA-05) asserts the GET never returns plaintext.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export type ScimTokenStatus = "active" | "revoked" | "expired";

export interface ScimTokenRow {
  id: string;
  name: string;
  scope: "users" | "groups" | "both";
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  lastSourceIp: string | null;
  status: ScimTokenStatus;
  /** Display-only identity — NEVER the token value. */
  prefix: string;
  fingerprint: string;
}

export interface ScimActivityRow {
  id: string;
  at: string;
  kind: "provision" | "update" | "suspend" | "deprovision";
  subject: string;
  outcome: "ok" | "failed" | "skipped";
  errorClass: string | null;
  skippedWhy: string | null;
}

export interface ScimUnmappedGroup {
  id: string;
  name: string;
  memberCount: number;
}

export interface OrgScimState {
  lastSyncAt: string | null;
  counts: { provisioned: number; updated: number; suspended: number; failed: number };
  tokens: ScimTokenRow[];
  unmappedGroups: ScimUnmappedGroup[];
  endpointUrl: string;
  schemas: string[];
  history: { at: string; actor: string; action: string }[];
}

/** Issue/rotate response — the ONLY shape that ever carries plaintext. */
export interface IssuedScimToken {
  token: ScimTokenRow;
  /** Shown exactly once by OneTimeSecretDisplay, then gone. */
  plaintext: string;
}

const noFallback = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "SCIM management is not configured", ref: "AIVO-SCIM-503" },
  });

export const getOrgScim = () =>
  viaService<OrgScimState, OrgScimState>("integrations", "/api/scim/org", (w) => w, noFallback);

export const issueScimToken = (body: {
  name: string;
  scope: "users" | "groups" | "both";
  expiryDays: number;
  ipRanges: string[];
  stepUpToken: string;
}) =>
  viaServiceWrite<IssuedScimToken, IssuedScimToken>(
    "integrations", "/api/scim/org/tokens", { method: "POST", body }, (w) => w, noFallback,
  );

export const rotateScimToken = (id: string, body: { overlapDays: number; stepUpToken: string }) =>
  viaServiceWrite<IssuedScimToken, IssuedScimToken>(
    "integrations", `/api/scim/org/tokens/${encodeURIComponent(id)}/rotate`, { method: "POST", body },
    (w) => w, noFallback,
  );

export const revokeScimToken = (
  id: string,
  body: { reason: string; emergency: boolean; stepUpToken: string },
) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "integrations", `/api/scim/org/tokens/${encodeURIComponent(id)}/revoke`, { method: "POST", body },
    (w) => w?.ok === true, noFallback,
  );

export const listScimActivity = () =>
  viaService<{ rows?: ScimActivityRow[] } | ScimActivityRow[], ScimActivityRow[]>(
    "integrations", "/api/scim/org/activity",
    (w) => (Array.isArray(w) ? w : w.rows ?? []), noFallback,
  );

export const retryScimActivity = (ids: string[]) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "integrations", "/api/scim/org/activity/retry", { method: "POST", body: { ids } },
    (w) => w?.ok === true, noFallback,
  );

export const resolveScimGroup = (
  id: string,
  body: { action: "map" | "ignore"; role?: string; schoolId?: string },
) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "integrations", `/api/scim/org/groups/${encodeURIComponent(id)}/resolve`, { method: "POST", body },
    (w) => w?.ok === true, noFallback,
  );
