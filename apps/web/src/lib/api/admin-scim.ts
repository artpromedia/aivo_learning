/**
 * Org SCIM administration API (admin design doc 09; packet A8).
 *
 * Rides admin-svc through the BFF (`admin` key). SCIM *management* — token
 * lifecycle, unmapped-group review, sync activity — lives on admin-svc; the
 * /scim/v2 provisioning endpoints themselves are served by identity-svc to
 * the IdP, never to this console. The caller is the signed-in district
 * admin; admin-svc pins every request to the caller's tenant, so no
 * tenantId is ever sent from the browser.
 *
 *   GET  /api/admin-svc/scim-tokens                       → { tokens }
 *   POST /api/admin-svc/scim-tokens                       issue → plaintext ONCE
 *   POST /api/admin-svc/scim-tokens/:id/rotate            successor + overlap → plaintext ONCE
 *   POST /api/admin-svc/scim-tokens/:id/revoke            { reason?, emergency? }
 *   GET  /api/admin-svc/scim-unmapped-groups              → { groups }
 *   POST /api/admin-svc/scim-unmapped-groups/:id/resolve  mark reviewed
 *   GET  /api/admin-svc/scim-activity                     → { counters, lastSyncAt }
 *   GET  /api/admin-svc/scim-activity/rows?cursor=…       → { rows, nextCursor }
 *
 * There is no org-state aggregate endpoint: getOrgScim composes OrgScimState
 * from the three GETs.
 *
 * The plaintext-once rule is structural: the token value appears ONLY in the
 * issue/rotate response, is never persisted client-side, and the detail rows
 * carry prefix + fingerprint only. The API test the acceptance map requires
 * (DA-05) asserts the GET never returns plaintext.
 *
 * Step-up: admin-svc gates these routes on the tenant-admin session today.
 * The console still runs the StepUpDialog (defense in depth, and the design's
 * UX) and forwards the grant as the `x-step-up-token` header — the channel
 * data-governance-svc already verifies — so admin-svc can turn on server-side
 * enforcement without a client change. The grant never rides the body.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export type ScimTokenScope = "users" | "groups" | "both";
export type ScimTokenStatus = "active" | "revoked" | "expired";

export interface ScimTokenRow {
  id: string;
  name: string;
  scope: ScimTokenScope;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  lastSourceIp: string | null;
  revokedAt: string | null;
  /** Server-derived: revocation wins over expiry; expiry over active. */
  status: ScimTokenStatus;
  /** Display-only identity — NEVER the token value. */
  prefix: string;
  fingerprint: string | null;
}

export interface ScimActivityRow {
  id: string;
  at: string;
  kind: "provision" | "update" | "suspend";
  subject: string;
  /** The audit trail records completed writes only today, so rows arrive
   *  "ok"; the union stands ready for a failure trail. */
  outcome: "ok" | "failed" | "skipped";
  errorClass: string | null;
  skippedWhy: string | null;
}

export interface ScimActivityPage {
  rows: ScimActivityRow[];
  nextCursor: string | null;
}

export interface ScimUnmappedGroup {
  id: string;
  displayName: string;
  externalId: string | null;
  reason: string;
  memberCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  seenCount: number;
}

export interface OrgScimState {
  lastSyncAt: string | null;
  /** Raw SCIM_* audit-action counters (e.g. SCIM_USER_CREATED → n). */
  counters: Record<string, number>;
  tokens: ScimTokenRow[];
  unmappedGroups: ScimUnmappedGroup[];
}

/** Issue/rotate response — the ONLY shape that ever carries plaintext. */
export interface IssuedScimToken {
  token: Omit<ScimTokenRow, "status">;
  /** Shown exactly once by OneTimeSecretDisplay, then gone. */
  plaintext: string;
  warning: string;
}

const noFallback = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "SCIM management is not configured", ref: "AIVO-SCIM-503" },
  });

const stepUpHeader = (stepUpToken: string) => ({ "x-step-up-token": stepUpToken });

/** Compose the console's state from the three real reads (no aggregate endpoint exists). */
export const getOrgScim = async (): Promise<Result<OrgScimState>> => {
  const [tokens, groups, activity] = await Promise.all([
    viaService<{ tokens?: ScimTokenRow[] }, ScimTokenRow[]>(
      "admin", "/api/admin-svc/scim-tokens", (w) => w.tokens ?? [], noFallback,
    ),
    viaService<{ groups?: ScimUnmappedGroup[] }, ScimUnmappedGroup[]>(
      "admin", "/api/admin-svc/scim-unmapped-groups", (w) => w.groups ?? [], noFallback,
    ),
    viaService<
      { counters?: Record<string, number>; lastSyncAt?: string | null },
      { counters: Record<string, number>; lastSyncAt: string | null }
    >(
      "admin", "/api/admin-svc/scim-activity",
      (w) => ({ counters: w.counters ?? {}, lastSyncAt: w.lastSyncAt ?? null }), noFallback,
    ),
  ]);
  // A partial console would misstate org state (e.g. "no unmapped groups"
  // while that read failed) — any failed leg fails the whole composition.
  for (const leg of [tokens, groups, activity]) {
    if (leg.status !== "success") return { status: "error", error: leg.error };
  }
  return {
    status: "success",
    data: {
      tokens: tokens.data ?? [],
      unmappedGroups: groups.data ?? [],
      counters: activity.data?.counters ?? {},
      lastSyncAt: activity.data?.lastSyncAt ?? null,
    },
  };
};

// NOTE: no ipRanges — scim_tokens has no allowlist column, so the client
// neither collects nor sends one until the backend can enforce it.
export const issueScimToken = ({ stepUpToken, ...body }: {
  name: string;
  scope: ScimTokenScope;
  expiryDays: number;
  stepUpToken: string;
}) =>
  viaServiceWrite<IssuedScimToken, IssuedScimToken>(
    "admin", "/api/admin-svc/scim-tokens",
    { method: "POST", body, headers: stepUpHeader(stepUpToken) },
    (w) => w, noFallback,
  );

export const rotateScimToken = (id: string, { stepUpToken, ...body }: { overlapDays: number; stepUpToken: string }) =>
  viaServiceWrite<IssuedScimToken, IssuedScimToken>(
    "admin", `/api/admin-svc/scim-tokens/${encodeURIComponent(id)}/rotate`,
    { method: "POST", body, headers: stepUpHeader(stepUpToken) },
    (w) => w, noFallback,
  );

export const revokeScimToken = (
  id: string,
  { stepUpToken, ...body }: { reason: string; emergency: boolean; stepUpToken: string },
) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "admin", `/api/admin-svc/scim-tokens/${encodeURIComponent(id)}/revoke`,
    { method: "POST", body, headers: stepUpHeader(stepUpToken) },
    (w) => w?.ok === true, noFallback,
  );

export const listScimActivity = (cursor?: string) =>
  viaService<{ rows?: ScimActivityRow[]; nextCursor?: string | null }, ScimActivityPage>(
    "admin",
    `/api/admin-svc/scim-activity/rows${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
    (w) => ({ rows: w.rows ?? [], nextCursor: w.nextCursor ?? null }), noFallback,
  );

// Resolve = mark reviewed (recorded with resolver + audit). Role/school
// mapping is not applied server-side yet, so the client sends no mapping
// body it could not honor.
export const resolveScimGroup = (id: string) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "admin", `/api/admin-svc/scim-unmapped-groups/${encodeURIComponent(id)}/resolve`,
    { method: "POST" },
    (w) => w?.ok === true, noFallback,
  );
