/**
 * Frontend client for the learner-scoped access grant / invitation API.
 *
 * Wraps `/api/bff/family/api/access/...` so callers don't repeat the
 * BFF prefix and so we keep the response shapes in one place. The BFF
 * service key is `family` (see lib/services/registry.ts SERVICE_ENV); the
 * earlier `family-svc` prefix was unregistered and returned 503, which
 * silently broke every caregiver/therapist scope read (no accessible
 * learners ⇒ "no access" splash) and every parent TeamView invitation.
 *
 * All endpoints require an authenticated session. The BFF injects the
 * identity token; this layer only handles JSON envelopes.
 */
import { apiUrl, authHeaders } from "./base";
import type {
  AccessGrantSummary,
  AccessInvitationSummary,
  EffectivePermissionResult,
  RelationshipKind,
} from "@/lib/contracts/learner-permissions";

const BASE = "/api/bff/family/api/access";

async function asJson<T>(res: Response, opts: { allowEmpty?: boolean } = {}): Promise<T> {
  if (res.status === 204 || (opts.allowEmpty && res.status === 200)) {
    return undefined as unknown as T;
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
    const err = new Error(body?.error ?? `Request failed (${res.status})`) as Error & {
      code?: string;
      status: number;
    };
    err.status = res.status;
    err.code = body?.code;
    throw err;
  }
  return (await res.json()) as T;
}

function fetchOpts(init: RequestInit = {}): RequestInit {
  return {
    ...init,
    headers: {
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
      ...authHeaders(),
    },
    credentials: "include",
  };
}

// ── invitations ───────────────────────────────────────────────────────────

export interface InviteCaregiverInput {
  email: string;
  preset?: string;
  permissions?: string[];
  relationshipNote?: string;
}
export interface InviteTherapistInput {
  email: string;
  source: "parent_invited" | "district";
  preset?: string;
  permissions?: string[];
  organizationId?: string;
  specialty?: string;
}
export interface InviteEmailDelivery {
  /** Real delivery outcome from family-svc — `failed` means the invitation row
   * was created but the email did NOT go out (comms-svc down/misconfigured),
   * so the UI must warn instead of claiming success. */
  status: "sent" | "pending" | "failed";
  reason?: string;
}
export interface CreatedInvitation {
  id: string;
  publicRef: string;
  token: string;
  status: "PENDING";
  expiresAt: string;
  emailDelivery?: InviteEmailDelivery;
}

export async function inviteCaregiver(
  learnerId: string,
  body: InviteCaregiverInput,
): Promise<CreatedInvitation> {
  const res = await fetch(
    apiUrl(`${BASE}/learner/${learnerId}/invite/caregiver`),
    fetchOpts({ method: "POST", body: JSON.stringify(body) }),
  );
  return asJson<CreatedInvitation>(res);
}
export async function inviteTherapist(
  learnerId: string,
  body: InviteTherapistInput,
): Promise<CreatedInvitation> {
  const res = await fetch(
    apiUrl(`${BASE}/learner/${learnerId}/invite/therapist`),
    fetchOpts({ method: "POST", body: JSON.stringify(body) }),
  );
  return asJson<CreatedInvitation>(res);
}

/**
 * The signed-in recipient's invitations: open ones by default, every status
 * with `status: "all"`. The listing is bounded to the open and the newest
 * ended rows, so a caller looking for ONE invitation passes its `id`, and one
 * looking for a learner's invitations passes `learnerId`; family-svc applies
 * both before the bound. Callers still match on the rows they get.
 */
export async function listMyInvitations(
  opts?: { status?: "all"; id?: string; learnerId?: string },
): Promise<{ invitations: AccessInvitationSummary[] }> {
  const params = new URLSearchParams();
  if (opts?.status === "all") params.set("status", "all");
  if (opts?.id) params.set("id", opts.id);
  if (opts?.learnerId) params.set("learnerId", opts.learnerId);
  const encoded = params.toString();
  const query = encoded ? `?${encoded}` : "";
  const res = await fetch(apiUrl(`${BASE}/invitations/me${query}`), fetchOpts());
  return asJson(res);
}

export async function listInvitationsForLearner(
  learnerId: string,
): Promise<{ invitations: AccessInvitationSummary[] }> {
  const res = await fetch(apiUrl(`${BASE}/learner/${learnerId}/invitations`), fetchOpts());
  return asJson(res);
}

export interface ResolvedInvitation {
  invitation: AccessInvitationSummary & {
    acceptedAt: string | null;
    /** Which credential matched: the live single-use hash, or the fingerprint recorded at consumption. */
    matchedBy: "token" | "consumed_token";
  };
  /** The grant this invitation produced (null until accepted, or when it never did). */
  grant: { id: string; status: string; relationship: string; learnerId: string } | null;
}

/**
 * Resolve the EXACT invitation an emailed link names — including after it was
 * consumed (accepted / declined / cancelled), when the single-use hash is
 * gone. family-svc scopes this to the invitation's recipient: anyone else gets
 * the same 404 an unknown token gets, so a null here means "not mine or
 * unknown", never "revoked". The token travels in the body, not the URL.
 */
export async function resolveInvitationByToken(token: string): Promise<ResolvedInvitation | null> {
  const res = await fetch(
    apiUrl(`${BASE}/invitations/resolve`),
    fetchOpts({ method: "POST", body: JSON.stringify({ token }) }),
  );
  if (res.status === 404) return null;
  return asJson<ResolvedInvitation>(res);
}

/**
 * Accept an invitation. The token (from the email deep link) is optional: a
 * signed-in invitee whose verified email matches the invitation may accept
 * without it — family-svc verifies the session email server-side.
 */
export async function acceptInvitation(
  id: string,
  token?: string,
): Promise<{ grantId: string; status: string }> {
  const res = await fetch(
    apiUrl(`${BASE}/invitations/${id}/accept`),
    fetchOpts({ method: "POST", body: JSON.stringify(token ? { token } : {}) }),
  );
  return asJson(res);
}
export async function declineInvitation(id: string): Promise<{ ok: true }> {
  const res = await fetch(
    apiUrl(`${BASE}/invitations/${id}/decline`),
    fetchOpts({ method: "POST", body: "{}" }),
  );
  return asJson(res);
}
export async function resendInvitation(
  id: string,
): Promise<{
  id: string;
  token: string;
  publicRef: string;
  expiresAt: string;
  emailDelivery?: InviteEmailDelivery;
}> {
  const res = await fetch(
    apiUrl(`${BASE}/invitations/${id}/resend`),
    fetchOpts({ method: "POST", body: "{}" }),
  );
  return asJson(res);
}
export async function cancelInvitation(id: string): Promise<{ ok: true }> {
  const res = await fetch(apiUrl(`${BASE}/invitations/${id}`), fetchOpts({ method: "DELETE" }));
  return asJson(res);
}

// ── grants ────────────────────────────────────────────────────────────────

export async function listGrantsForLearner(
  learnerId: string,
): Promise<{ grants: AccessGrantSummary[] }> {
  const res = await fetch(apiUrl(`${BASE}/learner/${learnerId}/grants`), fetchOpts());
  return asJson(res);
}
export async function updateGrantPermissions(
  grantId: string,
  permissions: string[],
  reason?: string,
): Promise<{ ok: true; grantId: string; permissions: string[] }> {
  const res = await fetch(
    apiUrl(`${BASE}/grants/${grantId}/permissions`),
    fetchOpts({ method: "PATCH", body: JSON.stringify({ permissions, reason }) }),
  );
  return asJson(res);
}
export async function suspendGrant(grantId: string, reason?: string): Promise<{ ok: true }> {
  const res = await fetch(
    apiUrl(`${BASE}/grants/${grantId}/suspend`),
    fetchOpts({ method: "POST", body: JSON.stringify({ reason }) }),
  );
  return asJson(res);
}
export async function restoreGrant(grantId: string): Promise<{ ok: true }> {
  const res = await fetch(
    apiUrl(`${BASE}/grants/${grantId}/restore`),
    fetchOpts({ method: "POST", body: "{}" }),
  );
  return asJson(res);
}
export async function revokeGrant(grantId: string, reason?: string): Promise<{ ok: true }> {
  const res = await fetch(
    apiUrl(`${BASE}/grants/${grantId}/revoke`),
    fetchOpts({ method: "POST", body: JSON.stringify({ reason }) }),
  );
  return asJson(res);
}
export async function getGrantHistory(grantId: string): Promise<{
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actorUserId: string | null;
    reason: string | null;
    occurredAt: string;
  }>;
}> {
  const res = await fetch(apiUrl(`${BASE}/grants/${grantId}/history`), fetchOpts());
  return asJson(res);
}

// ── effective / accessible ───────────────────────────────────────────────

export async function getEffectivePermissions(
  learnerId: string,
  signal?: AbortSignal,
): Promise<EffectivePermissionResult> {
  const res = await fetch(apiUrl(`${BASE}/learner/${learnerId}/effective`), fetchOpts({ signal }));
  return asJson(res);
}

export interface EndedGrantRef {
  learnerId: string;
  endedAt: string | null;
  reason: "revoked" | "expired";
}

export async function listAccessibleLearners(signal?: AbortSignal): Promise<{
  learners: Array<{ learnerId: string; relationship: RelationshipKind; status: string }>;
  endedGrants?: EndedGrantRef[];
}> {
  const res = await fetch(apiUrl(`${BASE}/learners`), fetchOpts({ signal }));
  return asJson(res);
}

// ── caseload ─────────────────────────────────────────────────────────────

export async function listMyCaseload(): Promise<{
  caseload: Array<{
    id: string;
    learnerId: string;
    organizationId: string | null;
    schoolId: string | null;
    status: string;
    assignedAt: string;
  }>;
}> {
  const res = await fetch(apiUrl(`${BASE}/caseload/me`), fetchOpts());
  return asJson(res);
}

export async function assignCaseload(body: {
  therapistUserId: string;
  learnerId: string;
  organizationId: string;
  schoolId?: string;
}): Promise<{ id: string }> {
  const res = await fetch(
    apiUrl(`${BASE}/caseload`),
    fetchOpts({ method: "POST", body: JSON.stringify(body) }),
  );
  return asJson(res);
}
export async function removeCaseload(id: string): Promise<{ ok: true }> {
  const res = await fetch(apiUrl(`${BASE}/caseload/${id}`), fetchOpts({ method: "DELETE" }));
  return asJson(res);
}

// ── catalogue ────────────────────────────────────────────────────────────

export interface PermissionCatalogueDef {
  key: string;
  validFor: RelationshipKind[];
  defaults: Partial<Record<RelationshipKind, "grant" | "deny">>;
  sensitive?: string;
  presets?: string[];
}
export interface PermissionPresetRow {
  key: string;
  relationship: RelationshipKind | "any";
  label: string;
}

export async function getCatalogue(): Promise<{
  permissions: PermissionCatalogueDef[];
  presets: PermissionPresetRow[];
}> {
  const res = await fetch(apiUrl(`${BASE}/catalogue`), fetchOpts());
  return asJson(res);
}
