import type { TenantContext, TenantRole } from "./tenant-context.js";

export interface RequestContext {
  requestId: string;
  actorId?: string;
  actorRole?: TenantRole;
  tenant?: TenantContext;
  sourceService?: string;
  correlationId?: string;
  /** Causation id propagated from the triggering event/request. */
  causationId?: string;
  /** Idempotency key presented by an internal service caller. */
  idempotencyKey?: string;
  /**
   * Verified calling service name when `actorRole === "service"`. Routes
   * that accept only specific evidence-producing services authorize on
   * this — never on a role alone.
   */
  serviceName?: string;
  /** Set when the request is under impersonation — the real acting admin id. */
  impersonatorId?: string;
  /** Impersonation session id (FK to impersonation_sessions). */
  impersonationSessionId?: string;
  /**
   * Stable login-session id (`sid`) from the verified access token (ninth
   * red-team round). Routes that delegate step-up verification to
   * identity-svc `verify-internal` forward it as `callerSid` so the grant's
   * session binding is enforced. Absent for pre-rollout tokens and service
   * callers.
   */
  authSessionId?: string;
  /** Exact verified JWT role, preserved for bound step-up comparisons. */
  authRole?: string;
}

export interface CreateRequestContextInput {
  requestId?: string;
  actorId?: string;
  actorRole?: TenantRole;
  tenant?: TenantContext;
  sourceService?: string;
  correlationId?: string;
  authSessionId?: string;
  /** Exact verified JWT role, preserved for bound step-up comparisons. */
  authRole?: string;
}

function generateRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `req_${Date.now().toString(36)}_${random}`;
}

export function createRequestContext(
  input: CreateRequestContextInput = {},
): RequestContext {
  const requestId = input.requestId ?? generateRequestId();
  return {
    requestId,
    actorId: input.actorId,
    actorRole: input.actorRole ?? input.tenant?.role,
    tenant: input.tenant,
    sourceService: input.sourceService,
    correlationId: input.correlationId ?? requestId,
    authSessionId: input.authSessionId,
    authRole: input.authRole,
  };
}
