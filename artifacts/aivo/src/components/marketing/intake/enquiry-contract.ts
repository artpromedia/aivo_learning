/**
 * Wire contract shared by the intake form, the BFF route and the page tests:
 * the two intake kinds, the closed organization-type list, the
 * idempotency-key shape comms-svc validates, the BFF error codes and the
 * bounded upstream wait. There is no learner field here by design — a
 * marketing form never asks about a child.
 */
export const ENQUIRY_KINDS = ["discovery", "partner"] as const;
export type EnquiryKind = (typeof ENQUIRY_KINDS)[number];

export const ENQUIRY_ROLES = ["district", "school", "provider", "foundation", "referral", "research", "other"] as const;
export type EnquiryRole = (typeof ENQUIRY_ROLES)[number];

/** Minted once per mounted form (crypto.randomUUID) and resent verbatim on every retry. */
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Bounded wait on the comms-svc intake. A hung upstream is answered as
 * COMMS_UNREACHABLE (the form shows the unavailable state with the email
 * fallback and keeps the draft) instead of a spinner that never resolves.
 */
export const ENQUIRY_UPSTREAM_TIMEOUT_MS = 8_000;

/**
 * Bounded wait in the BROWSER for the BFF itself (D01 §5). The BFF bounds the
 * comms-svc hop; this bounds the fetch to the BFF, so a stalled connection
 * ends in the honest timeout state (draft kept, same idempotency key) and
 * never in a spinner. Longer than the upstream bound so a slow-but-answered
 * request is not cut off before the BFF has had its full window.
 */
export const ENQUIRY_CLIENT_TIMEOUT_MS = 15_000;

/**
 * BFF error codes (C12). Idempotency is bound to a normalized request
 * fingerprint upstream: an exact replay of the same key answers the original
 * reference with `duplicate: true`; the same key with a CHANGED payload is
 * ENQUIRY_CONFLICT (409) carrying the original reference and the correction
 * path — the form mints a fresh key and the retry lands as a new request.
 */
export const ENQUIRY_ERROR_CODES = [
  "BAD_REQUEST",
  "VALIDATION",
  "RATE_LIMITED",
  "COMMS_UNCONFIGURED",
  "COMMS_UNREACHABLE",
  "ENQUIRY_CONFLICT",
  "ENQUIRY_FAILED",
] as const;
export type EnquiryErrorCode = (typeof ENQUIRY_ERROR_CODES)[number];

export const ENQUIRY_CONFLICT_CORRECTION = "resubmit_with_new_key" as const;

/**
 * What a successful submission IS (UX pack 2026-10-19, M-2): a request
 * received into the sales queue. There is no scheduling workflow behind the
 * intake (no booking table, status or endpoint), so a receipt can never claim
 * an appointment — `appointment` is typed `null` and the status vocabulary
 * has no "booked"/"scheduled" value. A UI that wants to say "Book" must first
 * gain a workflow that returns a confirmed slot here.
 */
export type EnquiryReceiptStatus = "received";

/** The reply commitment the received-state copy states; one source for copy and receipt. */
export const ENQUIRY_REPLY_WITHIN_BUSINESS_DAYS = 1;

/** The genuine next step after a received request, per intake kind. */
export type EnquiryNextStepCode = "team_reply_with_proposed_times" | "partnerships_team_reply";

export interface EnquiryNextStep {
  code: EnquiryNextStepCode;
  replyWithinBusinessDays: number;
}

export const ENQUIRY_NEXT_STEP: Record<EnquiryKind, EnquiryNextStep> = {
  // Discovery: the team replies with proposed times; nothing is booked yet.
  discovery: { code: "team_reply_with_proposed_times", replyWithinBusinessDays: ENQUIRY_REPLY_WITHIN_BUSINESS_DAYS },
  partner: { code: "partnerships_team_reply", replyWithinBusinessDays: ENQUIRY_REPLY_WITHIN_BUSINESS_DAYS },
};

/**
 * The success payload. `reference` is the visitor-facing receipt id from the
 * committed intake row (null ONLY for the honeypot, which never forwards).
 */
export type EnquiryReceipt = {
  success: true;
  reference: string | null;
  duplicate: boolean;
  status: EnquiryReceiptStatus;
  appointment: null;
  nextStep: EnquiryNextStep;
};

/**
 * Upstream (comms-svc) body field → the form field a visitor can fix. A
 * schema rejection naming one of these comes back as VALIDATION with that
 * field, so the form can mark it inline instead of a generic failure.
 */
export const ENQUIRY_UPSTREAM_FIELD: Record<string, "name" | "email" | "organization" | "role" | "message"> = {
  name: "name",
  email: "email",
  company: "organization",
  role: "role",
  message: "message",
};
