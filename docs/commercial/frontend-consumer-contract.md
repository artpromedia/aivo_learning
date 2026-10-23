# Commercial, deployment and invitation frontend — consumer contract (Prompt 3)

Status: **consumer request from the frontend (Devin)**. The backend (Claude Code,
Prompts 1–2) owns schema, policy, authorization and the final names. When the
backend publishes its handoff, **its route names, field names and codes win**;
the frontend adapts and this file is retired in favour of the backend handoff.

Every surface below fails closed until its route answers: an unreachable or
unimplemented route renders an explicit "not available yet" state, never
fixture data and never a success. Client modules live outside
`apps/web/src/lib/api/index.ts` / `apps/platform-admin/src/lib/platform-api/index.ts`
(`commercial/*`) so the route-parity scanners do not report unshipped routes.

## Common conventions requested

- Error envelope: `{ error: { code, message?, retryable?, recovery?, currentVersion? } }`
  with HTTP 4xx/5xx. The UI branches on `code` only.
- Every mutation accepts `Idempotency-Key` and, for versioned records,
  `expectedVersion` (409 `VERSION_CONFLICT` with `currentVersion`).
- Every read that drives buttons returns `capabilities: string[]` scoped to the
  caller and record. Button visibility follows these; the server re-checks.
- Money is integer minor units + ISO currency. Timestamps are ISO-8601 UTC plus
  an explicit IANA `timezone` where a business window is shown.

### Stable error codes the UI renders

| Code | Meaning shown to user |
|---|---|
| `CAMPAIGN_INELIGIBLE` (+ `reason`: `plan`, `product`, `channel`, `currency`, `customer`, `organization`) | Code can't be used for this purchase |
| `CAMPAIGN_NOT_STARTED` / `CAMPAIGN_EXPIRED` / `CAMPAIGN_EXHAUSTED` / `CAMPAIGN_DISABLED` | Code window/limit state |
| `CAMPAIGN_NOT_COMBINABLE` | Another offer is already selected; server says which wins |
| `CAMPAIGN_UNSUPPORTED_CHANNEL` | e.g. app-store purchase |
| `QUOTE_EXPIRED` / `QUOTE_STALE` / `PREVIEW_CONSUMED` | Re-quote and fresh consent |
| `SCOPE_MISMATCH` | Record outside caller's district/school/learner |
| `COMMERCIAL_AUTHORIZATION_PENDING` | Order not paid / net terms not approved |
| `CAPACITY_CONFLICT` (+ `blockingAllocationIds`, `asOf`) | Seat timeline conflict |
| `IDENTITY_VERIFICATION_REQUIRED` | Invite needs verified email |
| `WRONG_ACCOUNT` | Signed-in account isn't the invite recipient |
| `INVITE_CONSUMED` / `INVITE_REVOKED` / `INVITE_EXPIRED` / `INVITE_DECLINED` | Terminal invite states |
| `ENTITLEMENT_SETUP_INCOMPLETE` | Enterprise limits not provisioned |
| `COLLABORATION_LIMIT_REACHED` (+ `role`, `recovery`) | Role seats full |
| `STEP_UP_REQUIRED` / `APPROVAL_REQUIRED` (+ `approvalRequestId`) | Exception path |

## A. Campaigns (billing-svc, platform plane)

Proposed: `GET/POST /api/billing/admin/campaigns`, `GET/PATCH /api/billing/admin/campaigns/:id`,
`POST /api/billing/admin/campaigns/:id/{publish,revoke,sync}`,
`GET /api/billing/admin/campaign-templates`.

```ts
interface Campaign {
  id: string; version: number; name: string; templateKey: string | null; // "black_friday" | "christmas" | "thanksgiving" | null
  status: "draft" | "scheduled" | "active" | "ended" | "revoked";
  providerSync: { state: "not_required" | "pending" | "synced" | "failed"; provider: "stripe" | null; error?: string | null; syncedAt?: string | null };
  offer: { kind: "percent_off"; percentOff: number } | { kind: "amount_off"; amountOffMinor: number; currency: string };
  codes: { mode: "public"; code: string } | { mode: "bulk"; generated: number; batchIds: string[] };
  eligibility: { planIds: string[]; products: string[]; channels: ("web_checkout" | "household_checkout" | "apple" | "google")[]; currencies: string[]; customerRestriction: "none" | "new_customers" | "email_bound" | "organization" };
  window: { startsAt: string; endsAt: string; timezone: string };
  limits: { maxRedemptions: number | null; maxPerCustomer: number | null; budgetMinor: number | null };
  duration: { kind: "once" | "repeating" | "forever"; months?: number | null }; // renewal treatment
  usage: { reserved: number; confirmed: number; released: number; expired: number };
  outcomes: { paidOrders: number; discountMinor: number; netRevenueMinor: number; currency: string; source: "provider_invoices" } | null;
  capabilities: ("campaign.draft" | "campaign.publish" | "campaign.revoke" | "campaign.exception.approve")[];
  createdAt: string; updatedAt: string;
}
interface CampaignTemplate { key: string; name: string; description: string } // NO dates or percentages
```

`outcomes` must come from provider invoices / order records, never from code lookups.

## B. Parent checkout (billing-svc, customer plane)

Extend the existing signed preview — do not add a parallel engine:
`POST /api/billing/learners/:learnerId/price-preview` body adds optional `campaignCode`.
Response (`LearnerPricePreview`) adds:

```ts
campaign: null | {
  code: string; campaignId: string; campaignVersion: number; name: string;
  state: "included_in_price" | "not_selected"; // not_selected = household offer chosen instead
  discountAmountCents: number; reason?: "better_household_offer" | "not_combinable";
};
taxSemantics: "excluded" | "included" | "not_applicable";
firstChargeCents: number; renewalAmountCents: number; renewalStartsAt: string | null;
```

Ineligible codes: 422 with the campaign codes above (plus `CAMPAIGN_NOT_FOUND`); the UI keeps the code in the input.
The household `successUrl` now carries `session_id={CHECKOUT_SESSION_ID}`; billing must pass it to Stripe unchanged.

Checkout status: `GET /api/billing/checkout/sessions/:sessionId/status` →
`{ state: "checkout_pending" | "payment_confirmed" | "access_ready" | "payment_failed" | "expired"; learnerId; planId; updatedAt }`.
The success page polls this; the redirect alone never claims payment.

## C. Sales workspace (admin-svc / billing-svc, platform plane)

Proposed: `GET /api/admin-svc/leads/:id/deals`, `POST /api/admin-svc/deals` (from lead),
`GET/PATCH /api/admin-svc/deals/:id`, `POST /api/admin-svc/deals/:id/quotes` (new revision),
`POST /api/admin-svc/quotes/:id/{issue,accept}`, `POST /api/admin-svc/orders/:id/fulfillment/retry`,
`GET /api/admin-svc/sales/price-options`.

```ts
interface Deal {
  id: string; leadId: string; version: number; salesOwner: { id: string; name: string } | null;
  contractingOrganization: { id: string | null; name: string }; payer: { id: string | null; name: string };
  recipients: { organizationId: string | null; name: string; kind: "district" | "school" | "partner_beneficiary" }[];
  pipeline: "discovery" | "quoting" | "negotiation" | "closed_won" | "closed_lost";
  quotes: QuoteRevision[]; order: Order | null; history: { at: string; actor: string; event: string }[];
  capabilities: ("sales.quote.create" | "sales.quote.issue" | "sales.order.create" | "sales.fulfillment.request" | "sales.fulfillment.retry")[];
}
interface QuoteRevision {
  id: string; revision: number; status: "draft" | "issued" | "accepted" | "superseded" | "expired";
  lines: { offerId: string; offerVersion: string; label: string; seats: number; unitMinor: number; discountMinor: number; totalMinor: number }[];
  currency: string; termStart: string; termEnd: string; billing: "card" | "invoice_net_terms";
  netTermsDays: number | null; poReference: string | null;
  collaborationLimits: Record<"parent" | "caregiver" | "therapist" | "teacher", number | null> | null;
  validation: { ok: boolean; issues: { code: string; message: string }[]; requiresApproval: boolean; approvalRequestId?: string | null };
  expiresAt: string | null;
}
interface Order {
  id: string; reference: string; quoteId: string;
  status: "pending" | "commercially_authorized" | "provisioning" | "active" | "partially_failed" | "suspended" | "expired" | "cancelled";
  authorization: { kind: "payment" | "net_terms" | null; at: string | null };
  fulfillment: { step: "contract" | "collaboration_limits" | "seat_pool" | "entitlements" | "deployment"; state: "pending" | "done" | "failed"; error?: string | null; retryable: boolean }[];
  contractId: string | null; tenantIds: string[];
  partnerInventory: { purchased: number; assigned: number; redeemed: number; remaining: number } | null; // counts only
}
```

## D. District → school deployment (billing-svc + tenant-svc, customer plane)

Proposed: `GET /api/district/deployment` (caller's district), `POST /api/district/deployment/allocations`,
`POST /api/district/deployment/allocations/:id/{cancel,amend}`, `GET /api/school/:schoolId/deployment`.

```ts
interface DistrictDeployment {
  districtId: string; asOf: string; version: number;
  capacity: { purchased: number; allocatedNow: number; futureCommitted: number; used: number; available: number };
  schools: { schoolId: string; name: string; eligible: boolean; ineligibleReason?: string | null;
    allocatedNow: number; futureCommitted: number; used: number;
    readiness: { adminInvite: "none" | "queued" | "sent" | "accepted" | "failed" | "expired"; roster: "not_started" | "importing" | "partial" | "ready" | "failed"; openTasks: number; blockers: string[] };
  }[];
  allocations: { id: string; schoolId: string; seats: number; effectiveAt: string; status: "scheduled" | "effective" | "cancelled" | "rejected" | "conflict"; conflictReason?: string | null }[];
  capabilities: ("deployment.allocate" | "deployment.amend" | "deployment.cancel" | "deployment.nominate_admin")[];
}
// POST allocations body: { schoolId, seats, effectiveAt, nominateAdminEmail?, expectedVersion }
// 409 CAPACITY_CONFLICT details: { blockingAllocationIds, asOf, availableAt }
```

School endpoint returns the same shape restricted to the caller's school (no district totals beyond what is delegated).

## E. Learner-team invitations (family-svc, customer plane)

1. Team eligibility (extends `GET /api/learners/:learnerId/team/entitlements`):
   per role add `invitable: boolean`, `denialCode?`, `recovery?`, `planSource: "consumer" | "household" | "coupon_grant" | "enterprise" | "grandfathered" | "free"`,
   and `districtRestrictions?: string[]`.
2. Invite preview (new): `POST /api/learners/:learnerId/team/invite-preview` `{ role, email }` →
   `{ learnerName, relationship, permissions: string[], seatSource: "family_seat" | "district_assignment", consentRequired: string[], allowed: boolean, denialCode? }`.
3. Invite send response: today's wire is `emailDelivery.status: "sent" | "pending" | "failed"`. The web shows
   "sent" only for `sent`; `pending` or a missing field renders as "queued, not yet confirmed" (never "sent").
   Send denials the team page maps to recovery copy: `SEAT_LIMIT_REACHED` / `ENTITLEMENT_REQUIRED`
   (active + pending both count), `DUPLICATE_INVITE`, `ALREADY_MEMBER`, `INVITE_NOT_ALLOWED` / `SCOPE_DENIED`.
4. Accept: `IDENTITY_VERIFICATION_REQUIRED`, `WRONG_ACCOUNT`, `SSO_REAUTH_REQUIRED` and `SEAT_LIMIT_REACHED` (with `code`) on
   `POST /api/access/invitations/:id/accept` and the collaboration accept route, including pre-bound tokenless invites (RT-04).
   Body detail for `WRONG_ACCOUNT`: `{ expectedEmailHint: "j***@example.com" }` only — no raw address.
