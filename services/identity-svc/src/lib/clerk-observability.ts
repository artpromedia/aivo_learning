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
  | "signup_disabled"
  | "rate_limited"
  | "clerk_api_error"
  | "internal_error";

export function recordExchangeFailure(reason: ExchangeFailureReason): void {
  exchangeFailure.increment(1, { reason });
  logger.info("clerk exchange refused", { reason });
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
