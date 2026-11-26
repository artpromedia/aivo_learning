/**
 * Privacy-safe Clerk auth metrics + structured events (ADR 0022, Phase 14).
 *
 * Metric names follow the migration contract verbatim (no identity_ prefix).
 * PAYLOAD BAN: no raw email, phone, name, OTP, child id, invitation token, or
 * Clerk token ever reaches a metric label or log line from this module —
 * labels are bounded enums only; log context carries AIVO UUIDs at most.
 * learner_pin_auth metrics live elsewhere and stay separate by design.
 */
import { createCounter, createHistogram, createLogger } from "@aivo/observability";

const logger = createLogger("identity-svc.clerk-auth");

const exchangeRequests = createCounter("clerk_exchange_requests_total");
const exchangeSuccess = createCounter("clerk_exchange_success_total", ["resolution"]);
const exchangeFailure = createCounter("clerk_exchange_failure_total", ["reason"]);
const exchangeDuration = createHistogram("clerk_exchange_duration_seconds");
const identityLinkCreated = createCounter("clerk_identity_link_created_total", ["source"]);
const identityCollision = createCounter("clerk_identity_collision_total", ["kind"]);
const webhookReceived = createCounter("clerk_webhook_received_total", ["type"]);
const webhookFailure = createCounter("clerk_webhook_failure_total", ["reason"]);
const bootstrapParent = createCounter("clerk_bootstrap_parent_total");
const invitationAcceptance = createCounter("clerk_invitation_acceptance_total", ["outcome"]);
const legacyAuthUsage = createCounter("legacy_auth_usage_total", ["surface"]);
const authProviderUsage = createCounter("auth_provider_usage_total", ["provider"]);
const revocationOutcome = createCounter("clerk_revocation_total", ["outcome"]);
const unlockOutcome = createCounter("clerk_unlock_total", ["outcome"]);

export type ExchangeResolution =
  | "linked"
  | "ledger"
  | "invitation"
  | "email"
  | "phone"
  | "bootstrap";

export function recordExchangeRequest(): void {
  exchangeRequests.increment(1);
}

export function recordExchangeSuccess(input: {
  resolution: ExchangeResolution;
  aivoUserId: string;
  durationMs: number;
}): void {
  exchangeSuccess.increment(1, { resolution: input.resolution });
  authProviderUsage.increment(1, { provider: "clerk" });
  exchangeDuration.record(input.durationMs / 1000);
  logger.info("clerk exchange ok", {
    resolution: input.resolution,
    userId: input.aivoUserId,
    durationMs: input.durationMs,
  });
}

export type ExchangeFailureReason =
  | "token_invalid"
  | "token_expired"
  | "token_expiring"
  | "issuer_mismatch"
  | "authorized_party_mismatch"
  | "wrong_token_type"
  | "clerk_unconfigured"
  | "identity_review"
  | "account_deactivated"
  | "tenant_suspended"
  | "tenant_legacy_only"
  | "platform_surface_required"
  | "mfa_required"
  | "signup_disabled"
  | "rate_limited"
  | "clerk_api_error"
  | "internal_error";

export function recordExchangeFailure(reason: ExchangeFailureReason): void {
  exchangeFailure.increment(1, { reason });
  logger.info("clerk exchange refused", { reason });
}

/**
 * Operator classification of a resolution THROW (as opposed to a typed
 * refusal): schema/permission classes are deterministic deploy faults that
 * page on first occurrence (infra/prometheus/clerk-auth-alerts.yaml);
 * db_unavailable is transient capacity/network. Bounded enum — never a raw
 * error string.
 */
export type ExchangeFaultCode =
  | "schema_missing"
  | "db_permission"
  | "db_unavailable"
  | "clerk_key_invalid"
  | "resolution_error";

const exchangeFault = createCounter("clerk_exchange_fault_total", ["code"]);

export function recordExchangeFault(code: ExchangeFaultCode): void {
  exchangeFault.increment(1, { code });
  logger.error("clerk exchange fault", { code });
}

const auditAppendFailure = createCounter("clerk_audit_append_failure_total", ["context"]);

/**
 * An audit append on the resolution path failed. The typed outcome (409
 * review, 200 link, …) must still stand — converting a lost audit line into
 * a 500 strands the very user the audit was about (that conversion was a
 * live 500 path in the incident's code: auditCollision awaited appendAudit
 * uncaught on every known-adult sign-in while migration is OFF). Loud
 * counter + error log so a broken audit chain pages operators instead of
 * users.
 */
export function recordAuditAppendFailure(context: string, err: unknown): void {
  auditAppendFailure.increment(1, { context });
  const e = err as Partial<Record<"name" | "message" | "code", unknown>>;
  logger.error("clerk auth: audit append failed", {
    context,
    name: e?.name,
    message: e?.message,
    code: e?.code,
  });
}

/**
 * The one log line naming WHY identity resolution threw. Lives here (the
 * observability logger) because Fastify is registered with `logger: false` —
 * `req.log` is a silent no-op in this service, which is exactly how the
 * incident's cause vanished. Fields are picked, never the raw error: a
 * driver's `detail`/`where` can quote the offending row (email/phone), which
 * this service's payload ban forbids.
 */
export function recordResolutionThrow(input: {
  err: unknown;
  faultCode: ExchangeFaultCode;
  requestId: string;
  ref: string;
}): void {
  const e = input.err as Partial<
    Record<"name" | "message" | "code" | "table" | "constraint" | "status" | "clerkTraceId", unknown>
  >;
  logger.error("clerk-exchange: identity resolution threw", {
    name: e?.name,
    message: e?.message,
    code: e?.code,
    table: e?.table,
    constraint: e?.constraint,
    // Clerk Backend API throws (faultCode clerk_key_invalid) carry the HTTP
    // status and Clerk's own trace id — both PII-free, both what support
    // needs when raising it with Clerk.
    status: e?.status,
    clerkTraceId: e?.clerkTraceId,
    faultCode: input.faultCode,
    request_id: input.requestId,
    ref: input.ref,
  });
}

/**
 * The Clerk Backend API call failed in a way we treat as TRANSIENT (network,
 * Clerk 5xx/429, an edge 403 with no Clerk body). The exchange answers the
 * typed 502 identity_temporarily_unavailable — but that refusal used to be
 * the only trace, with the underlying cause swallowed by the catch. Same
 * discipline as recordResolutionThrow: one error line through the REAL
 * logger (Fastify runs `logger: false` here), picked fields only.
 */
export function recordClerkApiUnavailable(input: {
  err: unknown;
  requestId: string | null;
  ref: string | null;
}): void {
  const e = input.err as Partial<
    Record<"name" | "message" | "code" | "status" | "clerkTraceId" | "errors", unknown>
  >;
  const firstError = Array.isArray(e?.errors)
    ? (e.errors[0] as Partial<Record<"code", unknown>> | undefined)
    : undefined;
  logger.error("clerk-exchange: clerk backend api unavailable", {
    name: e?.name,
    message: e?.message,
    code: typeof firstError?.code === "string" ? firstError.code : e?.code,
    status: e?.status,
    clerkTraceId: e?.clerkTraceId,
    request_id: input.requestId,
    ref: input.ref,
  });
}

const secretKeyCheck = createCounter("clerk_secret_key_check_total", ["outcome"]);

/**
 * Boot-time (advisory) proof of CLERK_SECRET_KEY against the live instance.
 * key_rejected is the 2026-08-21 outage class caught BEFORE the first
 * affected sign-in: networkless token verification means a dead secret key
 * otherwise boots clean and strands every unlinked adult at the exchange.
 * Never fatal, never gating readiness — alerting is the enforcement
 * (ClerkSecretKeyRejected pages on first occurrence).
 */
export function recordSecretKeyCheck(outcome: string, status?: number): void {
  secretKeyCheck.increment(1, { outcome });
  if (outcome === "key_rejected") {
    logger.error("clerk secret key check: Clerk REFUSED the configured key", {
      outcome,
      status,
    });
  } else if (outcome === "unreachable") {
    logger.warn("clerk secret key check: api.clerk.com not reachable/answering", {
      outcome,
      status,
    });
  } else {
    logger.info("clerk secret key check", { outcome });
  }
}

export function recordIdentityLinkCreated(input: {
  source: string;
  aivoUserId: string;
}): void {
  identityLinkCreated.increment(1, { source: input.source });
  logger.info("clerk identity link created", input);
}

export function recordIdentityCollision(kind: "email" | "phone" | "link" | "invitation"): void {
  identityCollision.increment(1, { kind });
  logger.warn("clerk identity collision", { kind });
}

export function recordWebhookReceived(type: string): void {
  // Event types are a bounded Clerk-defined vocabulary; unknown types are
  // collapsed so a hostile payload can't mint unbounded label values.
  const known = /^(user|session|email|sms|organization)\.[a-z_]+$/.test(type);
  webhookReceived.increment(1, { type: known ? type : "other" });
}

export type WebhookFailureReason =
  | "signature_invalid"
  | "payload_invalid"
  | "processing_error"
  | "unconfigured";

export function recordWebhookFailure(reason: WebhookFailureReason): void {
  webhookFailure.increment(1, { reason });
  logger.warn("clerk webhook failure", { reason });
}

export function recordBootstrapParent(aivoUserId: string): void {
  bootstrapParent.increment(1);
  logger.info("clerk parent bootstrap", { userId: aivoUserId });
}

export function recordInvitationAcceptance(outcome: "accepted" | "mismatch" | "invalid"): void {
  invitationAcceptance.increment(1, { outcome });
}

/** Called from legacy password/SSO logins so cutover dashboards can compare doors. */
export function recordLegacyAuthUsage(surface: "public" | "admin" | "district" | "sso"): void {
  legacyAuthUsage.increment(1, { surface });
  authProviderUsage.increment(1, { provider: "legacy" });
}

export function recordClerkRevocation(outcome: "ok" | "retry" | "failed"): void {
  revocationOutcome.increment(1, { outcome });
}

/** The inverse of a revocation: a reactivated account's Clerk user was unlocked, or the unlock was deferred to the next tick. */
export function recordClerkUnlock(outcome: "ok" | "retry"): void {
  unlockOutcome.increment(1, { outcome });
}
