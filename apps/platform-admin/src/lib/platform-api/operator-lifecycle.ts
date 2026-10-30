/**
 * D04 operator lifecycle — frontend consumer for the PROPOSED identity-svc
 * v1 platform-staff contracts (docs/backend-redteam-2026-10-29/contracts/d04-operators.md).
 *
 * Nothing here is evidence that the backend exists. Every response is
 * runtime-validated; anything absent, denied, malformed or bound to another
 * actor/target/version fails closed. Action availability is ONLY what the
 * server granted for (actor, target, target version) until `expiresAt` —
 * never inferred from role strings or `manageable` flags.
 *
 * Current B07 (`GET /api/admin/staff` → `{staff:[...]}`) stays a supported
 * "legacy" directory: one unpaged list, no server search/filter, and only the
 * existing suspend/reactivate/reset/create routes.
 */
import { serializeQuery, type GridFetcher, type GridPage, type GridQueryState } from "@aivo/admin-contracts/grid";
import { INVITATION_STATES, type InvitationState } from "@aivo/admin-contracts/operation";
import { adaptOperator } from "./operator-access";
import { bffMutate } from "./client";
import type { OperatorRow, Result } from "./types";

export const DIRECTORY_CONTRACT = "platform-staff-directory.v1";
export const LIFECYCLE_CONTRACT = "platform-staff-lifecycle.v1";
export const INVITATION_CONTRACT = "platform-staff-invitation.v1";
export const OPERATION_CONTRACT = "platform-staff-operation.v1";

export const LIFECYCLE_ACTIONS = [
  "role_change",
  "suspend",
  "reactivate",
  "reset_credential",
  "revoke_sessions",
  "invite_resend",
  "invite_revoke",
] as const;
export type LifecycleAction = (typeof LIFECYCLE_ACTIONS)[number];
export type OperationAction = LifecycleAction | "invite_create";

export const DENIAL_CODES = [
  "self",
  "last_admin",
  "privileged_seat",
  "seat_limit",
  "insufficient_permission",
  "invalid_state",
] as const;
export type DenialCode = (typeof DENIAL_CODES)[number] | "unknown";

export type AccountState = "invited" | "active" | "suspended";
const ACCOUNT_STATES: readonly AccountState[] = ["invited", "active", "suspended"];

/** A server grant, already checked against the current actor/target/version. */
export interface ActionGrant {
  action: OperationAction;
  targetId: string | null;
  targetVersion: string | null;
  expiresAt: string;
  /** Registered step-up operation the server will demand, if any. */
  stepUp: "role.change" | null;
  /** Assignable target roles (role_change / invite_create only). */
  roles: string[];
}

export interface ActionDenial {
  action: OperationAction;
  denial: DenialCode;
}

export interface OperatorInvitation {
  invitationId: string;
  state: InvitationState;
  expiresAt: string | null;
}

export interface OperatorLifecycle {
  version: string;
  accountState: AccountState;
  privilegedSeat: boolean;
  invitation: OperatorInvitation | null;
  grants: ActionGrant[];
  denials: ActionDenial[];
}

/** Grid row: legacy fields plus the v1 lifecycle projection (null in legacy mode). */
export interface AccessRow extends OperatorRow {
  lifecycle: OperatorLifecycle | null;
}

export type DirectoryMode =
  | { kind: "legacy" }
  | {
      kind: "v1";
      createGrant: ActionGrant | null;
      createDenial: DenialCode | null;
      filterRoles: string[];
    };

export class DirectoryError extends Error {
  constructor(
    readonly code:
      | "QUERY_UNSUPPORTED"
      | "MALFORMED"
      | "ACTOR_MISMATCH"
      | "HTTP_401"
      | "HTTP_403"
      | "UNAVAILABLE",
  ) {
    super(code);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isIso = (v: unknown): v is string => nonEmpty(v) && Number.isFinite(Date.parse(v));
const optIso = (v: unknown): string | null | undefined => (v === null ? null : isIso(v) ? v : undefined);

function isAction(v: unknown): v is OperationAction {
  return v === "invite_create" || (LIFECYCLE_ACTIONS as readonly unknown[]).includes(v);
}

/**
 * Bind one wire grant to (actor, target, version, now). Returns null when it
 * must not be honoured: wrong actor, wrong target, stale version, expired,
 * unregistered step-up, or malformed.
 */
export function bindGrant(
  wire: unknown,
  bind: { actorId: string; targetId: string | null; targetVersion: string | null; now: number },
): { grant: ActionGrant } | { denial: ActionDenial } | null {
  if (!isObj(wire) || !isAction(wire.action) || typeof wire.allowed !== "boolean") return null;
  if (wire.actorId !== bind.actorId) return null;
  if ((wire.targetId ?? null) !== bind.targetId) return null;
  if ((wire.targetVersion ?? null) !== bind.targetVersion) return null;
  if (!wire.allowed) {
    const denial = (DENIAL_CODES as readonly unknown[]).includes(wire.denial) ? (wire.denial as DenialCode) : "unknown";
    return { denial: { action: wire.action, denial } };
  }
  if (!isIso(wire.expiresAt) || Date.parse(wire.expiresAt) <= bind.now) return null;
  const stepUp = wire.stepUp ?? null;
  if (stepUp !== null && stepUp !== "role.change") return null;
  const needsRoles = wire.action === "role_change" || wire.action === "invite_create";
  const roles = Array.isArray(wire.roles) ? wire.roles.filter(nonEmpty).map((r) => r.trim().toUpperCase()) : [];
  if (needsRoles && roles.length === 0) return null;
  return {
    grant: {
      action: wire.action,
      targetId: bind.targetId,
      targetVersion: bind.targetVersion,
      expiresAt: wire.expiresAt,
      stepUp,
      roles: needsRoles ? roles : [],
    },
  };
}

/** True while a bound grant may still be used (re-checked at click time). */
export function grantUsable(grant: ActionGrant | null | undefined, now = Date.now()): grant is ActionGrant {
  return !!grant && Date.parse(grant.expiresAt) > now;
}

function parseInvitation(wire: unknown): OperatorInvitation | null | undefined {
  if (wire === null || wire === undefined) return null;
  if (!isObj(wire) || !nonEmpty(wire.invitationId)) return undefined;
  if (!(INVITATION_STATES as readonly unknown[]).includes(wire.state)) return undefined;
  const expiresAt = optIso(wire.expiresAt ?? null);
  if (expiresAt === undefined) return undefined;
  return { invitationId: wire.invitationId, state: wire.state as InvitationState, expiresAt };
}

function parseRowV1(wire: unknown, actorId: string, now: number): AccessRow | null {
  if (!isObj(wire) || !nonEmpty(wire.id) || !nonEmpty(wire.version) || !nonEmpty(wire.email) || !nonEmpty(wire.role)) {
    return null;
  }
  if (!(ACCOUNT_STATES as readonly unknown[]).includes(wire.accountState)) return null;
  if (typeof wire.privilegedSeat !== "boolean" || !Array.isArray(wire.actions)) return null;
  const invitation = parseInvitation(wire.invitation);
  if (invitation === undefined) return null;
  const accountState = wire.accountState as AccountState;
  if (accountState === "invited" && !invitation) return null;
  const grants: ActionGrant[] = [];
  const denials: ActionDenial[] = [];
  for (const candidate of wire.actions) {
    const bound = bindGrant(candidate, { actorId, targetId: wire.id, targetVersion: wire.version, now });
    if (!bound) continue;
    if ("grant" in bound) {
      if (bound.grant.action !== "invite_create") grants.push(bound.grant);
    } else denials.push(bound.denial);
  }
  return {
    id: wire.id,
    name: nonEmpty(wire.name) ? wire.name : wire.email,
    email: wire.email,
    role: wire.role.trim().toUpperCase(),
    status: accountState === "suspended" ? "suspended" : "active",
    credentialPending: accountState === "invited",
    // v1 authority is the grant list; `manageable` is never consulted.
    manageable: false,
    lastActive: isIso(wire.lastLoginAt) ? wire.lastLoginAt : "—",
    lifecycle: {
      version: wire.version,
      accountState,
      privilegedSeat: wire.privilegedSeat,
      invitation,
      grants,
      denials,
    },
  };
}

export type ParsedDirectory =
  | { kind: "legacy"; page: GridPage<AccessRow> }
  | { kind: "v1"; page: GridPage<AccessRow>; mode: Extract<DirectoryMode, { kind: "v1" }> };

function hasServerQuery(query: GridQueryState): boolean {
  return Boolean(query.cursor || query.search.trim() || query.tab || query.filters.length || query.sort);
}

/** Validate a directory response for the current actor and query. Throws DirectoryError. */
export function parseDirectory(wire: unknown, query: GridQueryState, actorId: string, now = Date.now()): ParsedDirectory {
  if (isObj(wire) && wire.contractVersion === undefined && Array.isArray(wire.staff)) {
    // Legacy B07: the server ignored every query parameter, so a non-empty
    // query would silently show an unfiltered list. Refuse instead.
    if (hasServerQuery(query)) throw new DirectoryError("QUERY_UNSUPPORTED");
    const rows = wire.staff.map((row) => ({ ...adaptOperator(row), lifecycle: null }));
    return {
      kind: "legacy",
      page: { rows, nextCursor: null, prevCursor: null, total: rows.length, offset: 1, hiddenColumns: [], missingSources: [], asOf: new Date(now).toISOString() },
    };
  }
  if (!isObj(wire) || wire.contractVersion !== DIRECTORY_CONTRACT || !Array.isArray(wire.rows) || !isIso(wire.asOf)) {
    throw new DirectoryError("MALFORMED");
  }
  if (wire.actorId !== actorId) throw new DirectoryError("ACTOR_MISMATCH");
  const nextCursor = wire.nextCursor ?? null;
  const prevCursor = wire.prevCursor ?? null;
  if ((nextCursor !== null && !nonEmpty(nextCursor)) || (prevCursor !== null && !nonEmpty(prevCursor))) {
    throw new DirectoryError("MALFORMED");
  }
  const total = wire.total ?? null;
  if (total !== null && (typeof total !== "number" || !Number.isInteger(total) || total < 0)) {
    throw new DirectoryError("MALFORMED");
  }
  const rows: AccessRow[] = [];
  for (const candidate of wire.rows) {
    const row = parseRowV1(candidate, actorId, now);
    // One unverifiable row poisons the page: dropping it would hide an operator.
    if (!row) throw new DirectoryError("MALFORMED");
    rows.push(row);
  }
  let createGrant: ActionGrant | null = null;
  let createDenial: DenialCode | null = null;
  if (wire.create !== null && wire.create !== undefined) {
    const bound = bindGrant(wire.create, { actorId, targetId: null, targetVersion: null, now });
    if (bound && "grant" in bound && bound.grant.action === "invite_create") createGrant = bound.grant;
    else if (bound && "denial" in bound) createDenial = bound.denial.denial;
  }
  const filterRoles = isObj(wire.filters) && Array.isArray(wire.filters.roles)
    ? wire.filters.roles.filter(nonEmpty).map((r) => r.toUpperCase())
    : [];
  return {
    kind: "v1",
    page: {
      rows,
      nextCursor: nextCursor as string | null,
      prevCursor: prevCursor as string | null,
      total: total as number | null,
      offset: typeof wire.offset === "number" ? wire.offset : 1,
      hiddenColumns: [],
      missingSources: Array.isArray(wire.missingSources) ? wire.missingSources.filter(nonEmpty) : [],
      asOf: wire.asOf,
    },
    mode: { kind: "v1", createGrant, createDenial, filterRoles },
  };
}

/** Directory query string: the grid's server query plus the v1 opt-in. */
export function directorySearch(query: GridQueryState): string {
  const params = serializeQuery(query);
  params.set("contract", "v1");
  return params.toString();
}

/**
 * Grid fetcher for the operator directory. `onMode` reports which contract
 * answered; `isCurrent` lets the caller drop late responses after an
 * actor/permission change.
 */
export function operatorDirectoryFetcher(opts: {
  actorId: string;
  onMode: (mode: DirectoryMode) => void;
  isCurrent: () => boolean;
  now?: () => number;
}): GridFetcher<AccessRow> {
  return async (query) => {
    let res: Response;
    try {
      res = await fetch(`/api/bff/identity/api/admin/staff?${directorySearch(query)}`, {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
    } catch {
      throw new DirectoryError("UNAVAILABLE");
    }
    if (res.status === 401) throw new DirectoryError("HTTP_401");
    if (res.status === 403) throw new DirectoryError("HTTP_403");
    if (!res.ok) throw new DirectoryError("UNAVAILABLE");
    const wire: unknown = await res.json().catch(() => null);
    const parsed = parseDirectory(wire, query, opts.actorId, opts.now?.() ?? Date.now());
    if (opts.isCurrent()) opts.onMode(parsed.kind === "legacy" ? { kind: "legacy" } : parsed.mode);
    return parsed.page;
  };
}

// ── mutations ────────────────────────────────────────────────────────────────

export interface LifecycleBody {
  contractVersion: typeof LIFECYCLE_CONTRACT;
  action: LifecycleAction;
  expectedVersion: string;
  reason: string;
  role?: string;
}

export interface InvitationBody {
  contractVersion: typeof INVITATION_CONTRACT;
  email: string;
  name: string;
  role: string;
}

export const postOperatorLifecycle = (
  targetId: string,
  body: LifecycleBody,
  idempotencyKey: string,
  stepUpToken?: string,
) =>
  bffMutate<unknown>(
    "POST",
    `identity/api/admin/staff/${encodeURIComponent(targetId)}/lifecycle`,
    body,
    stepUpToken,
    { idempotencyKey },
  );

export const postOperatorInvitation = (body: InvitationBody, idempotencyKey: string, stepUpToken?: string) =>
  bffMutate<unknown>("POST", "identity/api/admin/staff/invitations", body, stepUpToken, { idempotencyKey });

export type DeliveryState = "none" | "queued" | "provider_accepted" | "delivered" | "failed";
export type SessionRevocationState = "none" | "revoked" | "queued" | "failed";

export interface OperationReceipt {
  operationId: string;
  idempotencyKey: string;
  action: OperationAction;
  targetId: string;
  persistence: "committed" | "queued" | "rolled_back";
  replayed: boolean;
  targetVersion: string | null;
  accountState: AccountState | null;
  role: string | null;
  invitation: OperatorInvitation | null;
  delivery: { state: DeliveryState; reason: string | null; retryable: boolean };
  sessions: { state: SessionRevocationState; count: number | null };
}

export interface ReceiptExpectation {
  actorId: string;
  idempotencyKey: string;
  action: OperationAction;
  /** Null for invite_create (the server assigns the account id). */
  targetId: string | null;
}

const DELIVERY_STATES: readonly DeliveryState[] = ["none", "queued", "provider_accepted", "delivered", "failed"];
const SESSION_STATES: readonly SessionRevocationState[] = ["none", "revoked", "queued", "failed"];

/** Validate an operation receipt against the request that produced it. */
export function parseOperationReceipt(wire: unknown, expect: ReceiptExpectation): OperationReceipt | null {
  if (!isObj(wire) || wire.contractVersion !== OPERATION_CONTRACT || !isObj(wire.operation)) return null;
  const op = wire.operation;
  if (!nonEmpty(op.operationId) || op.idempotencyKey !== expect.idempotencyKey) return null;
  if (op.actorId !== expect.actorId || op.action !== expect.action || !nonEmpty(op.targetId)) return null;
  if (expect.targetId !== null && op.targetId !== expect.targetId) return null;
  if (op.persistence !== "committed" && op.persistence !== "queued" && op.persistence !== "rolled_back") return null;
  if (typeof op.replayed !== "boolean") return null;
  const targetVersion = op.targetVersion ?? null;
  if (targetVersion !== null && !nonEmpty(targetVersion)) return null;
  const accountState = op.accountState ?? null;
  if (accountState !== null && !(ACCOUNT_STATES as readonly unknown[]).includes(accountState)) return null;
  const invitation = parseInvitation(op.invitation);
  if (invitation === undefined) return null;
  if (!isObj(op.delivery) || !(DELIVERY_STATES as readonly unknown[]).includes(op.delivery.state)) return null;
  if (typeof op.delivery.retryable !== "boolean") return null;
  if (!isObj(op.sessions) || !(SESSION_STATES as readonly unknown[]).includes(op.sessions.state)) return null;
  const count = op.sessions.count ?? null;
  if (count !== null && (typeof count !== "number" || !Number.isInteger(count) || count < 0)) return null;
  return {
    operationId: op.operationId,
    idempotencyKey: op.idempotencyKey as string,
    action: expect.action,
    targetId: op.targetId,
    persistence: op.persistence,
    replayed: op.replayed,
    targetVersion: targetVersion as string | null,
    accountState: accountState as AccountState | null,
    role: nonEmpty(op.role) ? op.role.toUpperCase() : null,
    invitation,
    delivery: {
      state: op.delivery.state as DeliveryState,
      reason: nonEmpty(op.delivery.reason) ? op.delivery.reason : null,
      retryable: op.delivery.retryable,
    },
    sessions: { state: op.sessions.state as SessionRevocationState, count: count as number | null },
  };
}

export type LifecycleOutcome =
  | { kind: "receipt"; receipt: OperationReceipt }
  | { kind: "step_up_expired" }
  | { kind: "version_conflict" }
  | { kind: "denied"; code: "self" | "last_admin" | "privileged_seat" | "seat_limit" | "forbidden" }
  | { kind: "session_expired" }
  | { kind: "key_conflict" }
  | { kind: "rejected"; message: string }
  /** The route is not deployed (BFF/allowlist 404, 405, 501): definitively not applied. */
  | { kind: "unavailable" }
  /** Network/5xx/unverifiable 2xx: may or may not have been applied. */
  | { kind: "unknown" };

const DENIAL_BY_CODE: Record<string, "self" | "last_admin" | "privileged_seat" | "seat_limit"> = {
  SELF_ACTION: "self",
  LAST_ADMIN: "last_admin",
  PRIVILEGED_SEAT: "privileged_seat",
  SEAT_LIMIT: "seat_limit",
};

/** Classify a lifecycle/invitation mutation result. A write is confirmed ONLY by a bound receipt. */
export function classifyLifecycleResult(res: Result<unknown>, expect: ReceiptExpectation): LifecycleOutcome {
  if (res.status === "success") {
    const receipt = parseOperationReceipt(res.data, expect);
    return receipt ? { kind: "receipt", receipt } : { kind: "unknown" };
  }
  if (res.status === "empty") return { kind: "unknown" };
  const code = (res.code ?? "").toUpperCase();
  const status = res.httpStatus;
  if (res.error === "step_up_required" || code === "STEP_UP_EXPIRED" || code === "STEP_UP_INVALID") {
    return { kind: "step_up_expired" };
  }
  if (res.error === "SESSION_EXPIRED" || status === 401) return { kind: "session_expired" };
  if (code === "VERSION_CONFLICT") return { kind: "version_conflict" };
  if (code === "IDEMPOTENCY_KEY_REUSED") return { kind: "key_conflict" };
  if (DENIAL_BY_CODE[code]) return { kind: "denied", code: DENIAL_BY_CODE[code] };
  if (status === 403) return { kind: "denied", code: "forbidden" };
  if ((status === 404 && (code === "NOT_FOUND" || code === "")) || status === 405 || status === 501) {
    return { kind: "unavailable" };
  }
  if (status !== undefined && status >= 400 && status < 500) return { kind: "rejected", message: res.error };
  return { kind: "unknown" };
}

export type ReceiptLookup =
  | { kind: "found"; receipt: OperationReceipt }
  /** The server has no record of the key: never applied; resending the SAME request is safe. */
  | { kind: "not_found" }
  /** Receipt route not deployed. */
  | { kind: "unavailable" }
  | { kind: "denied" }
  | { kind: "session_expired" }
  | { kind: "unknown" };

/** Resolve an uncertain operation by its idempotency key — never by re-sending under a new key. */
export async function readOperationReceipt(expect: ReceiptExpectation): Promise<ReceiptLookup> {
  let res: Response;
  try {
    res = await fetch(`/api/bff/identity/api/admin/staff/operations/${encodeURIComponent(expect.idempotencyKey)}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    return { kind: "unknown" };
  }
  const body = (await res.json().catch(() => null)) as unknown;
  const code = isObj(body) && typeof body.code === "string" ? body.code.toUpperCase() : "";
  if (res.ok) {
    const receipt = parseOperationReceipt(body, expect);
    return receipt ? { kind: "found", receipt } : { kind: "unknown" };
  }
  if (res.status === 401) return { kind: "session_expired" };
  if (res.status === 403) return { kind: "denied" };
  if (res.status === 404 && code === "OPERATION_NOT_FOUND") return { kind: "not_found" };
  if (res.status === 404 || res.status === 405 || res.status === 501) return { kind: "unavailable" };
  return { kind: "unknown" };
}

// ── uncertain-operation journal ──────────────────────────────────────────────

/**
 * Write-ahead record of a lifecycle/invitation request whose outcome is not
 * yet known. Holds the exact body and idempotency key so recovery never
 * re-sends under a new key. Never holds a step-up grant. Scoped to the actor
 * scope (operator + role + permissions) and bounded by the proposed 24 h
 * idempotency retention window.
 */
export interface PendingOperation {
  v: 1;
  actorScope: string;
  actorId: string;
  idempotencyKey: string;
  createdAt: string;
  label: string;
  request:
    | { kind: "lifecycle"; targetId: string; body: LifecycleBody }
    | { kind: "invitation"; body: InvitationBody };
}

export const PENDING_OPERATION_KEY = "aivo.access.pendingOperation.v1";
export const PENDING_OPERATION_TTL_MS = 24 * 60 * 60 * 1000;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function savePendingOperation(storage: StorageLike, op: PendingOperation): void {
  try {
    storage.setItem(PENDING_OPERATION_KEY, JSON.stringify(op));
  } catch {
    // Storage unavailable: the in-memory record still blocks a re-send.
  }
}

export function clearPendingOperation(storage: StorageLike): void {
  try {
    storage.removeItem(PENDING_OPERATION_KEY);
  } catch {
    // ignore
  }
}

/** Restore a pending record for THIS actor scope; anything else is discarded. */
export function loadPendingOperation(storage: StorageLike, actorScope: string, now = Date.now()): PendingOperation | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem(PENDING_OPERATION_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearPendingOperation(storage);
    return null;
  }
  const op = parsed as Partial<PendingOperation> | null;
  const req = op?.request as PendingOperation["request"] | undefined;
  const valid =
    op?.v === 1 &&
    op.actorScope === actorScope &&
    nonEmpty(op.actorId) &&
    nonEmpty(op.idempotencyKey) &&
    isIso(op.createdAt) &&
    now - Date.parse(op.createdAt) < PENDING_OPERATION_TTL_MS &&
    typeof op.label === "string" &&
    !!req &&
    ((req.kind === "lifecycle" && nonEmpty(req.targetId) && req.body?.contractVersion === LIFECYCLE_CONTRACT &&
      (LIFECYCLE_ACTIONS as readonly unknown[]).includes(req.body.action)) ||
      (req.kind === "invitation" && req.body?.contractVersion === INVITATION_CONTRACT));
  if (!valid) {
    clearPendingOperation(storage);
    return null;
  }
  return op as PendingOperation;
}

export function expectationFor(op: PendingOperation): ReceiptExpectation {
  return op.request.kind === "lifecycle"
    ? { actorId: op.actorId, idempotencyKey: op.idempotencyKey, action: op.request.body.action, targetId: op.request.targetId }
    : { actorId: op.actorId, idempotencyKey: op.idempotencyKey, action: "invite_create", targetId: null };
}

/** Send (or re-send, byte-identical) the journaled request. */
export function sendPendingOperation(op: PendingOperation, stepUpToken?: string) {
  return op.request.kind === "lifecycle"
    ? postOperatorLifecycle(op.request.targetId, op.request.body, op.idempotencyKey, stepUpToken)
    : postOperatorInvitation(op.request.body, op.idempotencyKey, stepUpToken);
}

export function newIdempotencyKey(): string {
  return globalThis.crypto.randomUUID();
}
