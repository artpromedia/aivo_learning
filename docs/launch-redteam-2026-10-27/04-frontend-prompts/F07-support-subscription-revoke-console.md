# [F07] platform-admin: find a subscription, revoke and refund

## Gaps closed
- G-033 (frontend half) Support has no tool to revoke access after a refund or dispute
- G-092 Support has no refund/revoke console (P2)

## Prerequisites
B15 merged. Final API shapes (billing-svc, called through platform-admin's existing billing BFF path):
```
GET /api/billing/admin/subscriptions?email=&tenantId=&cursor=
  200 { items: [{ id, tenantId, ownerEmailMasked, plan, status, currentPeriodEnd, provider, lastInvoiceAmountCents }], nextCursor: string|null }
POST /api/billing/admin/subscriptions/:id/revoke
  body { reason: "refund"|"fraud"|"support", refund: "none"|"full"|"prorated", note: string (1..500) }
  200 { subscriptionId, status: "canceled", refundId: string|null, entitlementsRevoked: number }
  403 not permitted | 409 already canceled | 428 step-up required
```

## App and routes
`apps/platform-admin`, billing console `src/app/platform/billing/` (`page.tsx`, `BillingClient.tsx`). Add a "Subscriptions" tab or sub-route `src/app/platform/billing/subscriptions/page.tsx`, gated by the existing `requireConsole` key for billing.

## Context
In week one, support will get refund and chargeback tickets. After B15, billing-svc revokes access automatically on provider refunds and lost disputes, but support also needs to find a subscription by email or tenant and revoke it manually (fraud, goodwill refunds, mistaken purchases). Operators are on desktop. Step-up (fresh MFA) is already implemented in platform-admin for other high-risk actions; reuse it.

## Files to read first
1. `apps/platform-admin/src/app/platform/billing/page.tsx`, `BillingClient.tsx`
2. `apps/platform-admin/src/lib/platform-api/client.ts`, `server.ts`
3. An existing step-up-gated action in platform-admin (grep `step-up|stepUp|428`)
4. platform-admin table, dialog and form components (grep `components/` used by other consoles)
5. `packages/design-tokens/src/index.ts`, `packages/overlay-kit` (dialogs)

## Required changes
1. Search: inputs "Email" and "Tenant ID" (either); results table columns Owner (masked email), Plan, Status, Renews/ends, Provider, Last invoice. Pagination via `nextCursor` ("Load more"). States: loading ("Searching…"), empty ("No subscriptions match. Check the email or tenant ID."), error (shared error state with "Try again").
2. Row action "Revoke access" opens a dialog:
   - Title: "Revoke this subscription?"
   - Body: "The customer loses paid features immediately and their learners move to the Free plan. This cannot be undone from here."
   - Fields: Reason (Refund, Fraud, Support), Refund (No refund, Full refund, Prorated refund), Note (required, 1 to 500 chars, counter).
   - Buttons: "Revoke access" (destructive style), "Cancel".
3. On 428, run the existing step-up flow, then retry once. On 200 show a success toast "Subscription revoked. {n} learner plan(s) moved to Free." and update the row status. On 409: "This subscription is already canceled." On 403: "You don't have permission to revoke subscriptions."
4. Hide the action for statuses `canceled`; disable while the request is in flight (no double submit).

## Design constraints
- Use existing design tokens and platform-admin shared components, and `packages/overlay-kit` for the dialog. Do not introduce new colors, spacing values, or one-off components.
- Accessibility: dialog traps focus and returns it to the row action; required fields have labels and error text linked via `aria-describedby`; destructive button is not the default focus (focus "Cancel" first); table has proper headers.
- Responsive: must work at 360px, 768px, and 1280px widths (table collapses to stacked rows on narrow widths).

## Do not
- Do not modify API clients outside `apps/platform-admin/src/lib/platform-api/` or change request shapes.
- Do not add dependencies.
- Do not show full customer emails (use the masked field).

## Tests to write
- Component tests: search states; dialog validation (note required); 428 triggers step-up then retry; 409 and 403 messages; no double submit.
- `e2e/tests/plane/billing-revoke.spec.ts` with fixture-fed upstream: search, revoke, success toast.

## Verification
```
pnpm --filter @aivo/platform-admin typecheck && pnpm --filter @aivo/platform-admin lint && pnpm --filter @aivo/platform-admin test
pnpm e2e:plane
node scripts/check-platform-admin-no-fixtures.mjs
```
Manual on staging after B15: find a Stripe test-mode subscription by email, revoke with full refund, confirm the learner's plan shows Free in the parent app.

## Definition of done
- Verification passes.
- Screenshots of search results, empty state, dialog, success and error states at 360, 768, 1280 attached to the PR.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
