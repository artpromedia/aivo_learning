/**
 * Wire contract shared by the intake form, the BFF route and the page tests:
 * the two intake kinds, the closed organization-type list and the
 * idempotency-key shape comms-svc validates. There is no learner field here by
 * design — a marketing form never asks about a child.
 */
export const ENQUIRY_KINDS = ["discovery", "partner"] as const;
export type EnquiryKind = (typeof ENQUIRY_KINDS)[number];

export const ENQUIRY_ROLES = ["district", "school", "provider", "foundation", "referral", "research", "other"] as const;
export type EnquiryRole = (typeof ENQUIRY_ROLES)[number];

/** Minted once per mounted form (crypto.randomUUID) and resent verbatim on every retry. */
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9-]{8,64}$/;
