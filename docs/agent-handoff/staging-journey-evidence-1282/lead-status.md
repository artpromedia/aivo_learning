# Lead status

## Intake: Devin lane (JE-2), 2026-12-08

Integration head at intake: `f91ba13d`. Merged into `claude/zealous-davinci-vvobk5`.

Rules: held. Five commits, all with `Lane: devin`, all inside the lane. No pull request, no workflow run on the integration branch, no rewritten history. No skip, fixme, retry change, floor change or `toHaveURL` added; tracing stays off; the inventory still lists six collaboration journeys (two renamed, none removed).

Checked by the lead:

- `node --test e2e/utils/*.test.ts`: 122 pass, 0 fail.
- `playwright test --list --project=staging-fixture-chromium`: 20 tests in 4 files, six collaboration journeys.
- e2e typecheck: no errors in `e2e/utils` or `e2e/tests`. The full run reports missing workspace packages in this session, which is an environment limit.
- Read the whole collaboration spec. The request shapes match the product: `/api/auth/clerk/accept-invite` accepts `{ token }` and answers 401 without a Clerk session (`route.ts:31-42`), and a retried acceptance answers 200 `alreadyAccepted` (`services/identity-svc/src/routes/clerk-exchange.ts`, `acceptCollaboration`).

The two web vitest files were run by the lead at the Antigravity intake, once web dependencies were installed, and pass. Nothing ran against staging.

Answers to Devin's requests:

1. Direct accept under v2 (`POST /api/access/invitations/:id/accept`, family-svc): confirmed that family-svc has no account-entry-v2 gate. Decided as D5 below and built as a door-tied refusal.
2. Timeout: accepted. 420 s is a ceiling reached only on the verified-acceptance path, and it is the sum of two existing budgets.
3. Clerk never loading on the invitation card: confirmed product gap, recorded as follow-up L8. Not in this pull request unless the owner asks.
4. Recipient password: confirmed. The L7 seed uses the same value the spec resolves (`E2E_STAGING_COLLAB_PASSWORD`, else the parent-derived password).
5. Stale titles in `handoff-devin.md`: fixed.

Open risks carried to the pull request:

- The recipient is now a CAREGIVER account in the shared fixture district tenant, where it was a PARENT in its own family tenant. The malformed-token journey signs it in through `/signin/legacy`; that works only while the tenant door allows the legacy door (`dual` or `legacy`).
- If the acceptance route itself refuses (tenant gate, second factor, identity review at `acceptCollaboration`), no exchange follows and the helper ends on the exchange timeout, not on a named refusal. The card's error text and D-4's failure snapshot then carry the cause.
- Dead-state equality (D1, limit 2) is asserted per state, not by comparing two dead invitations in one test. The fixture provides one invitation per lease.

## Intake: Antigravity lane (JE-3), 2026-12-08

Integration head at intake: `6a908a71`. Merged into `claude/zealous-davinci-vvobk5` as `7304f416`.

Rules: held. Nine commits, all with `Lane: antigravity`, all inside the lane (`PrivilegedVerification`, `ExchangeRunner`, the ten web message files, `completePrivilegedStepUp` in `e2e/utils/clerk-journey.ts`, the release doc, the report). No pull request, no workflow run on the integration branch, no rewritten history. The J10 locator, 30 s bound and assertion are unchanged.

Checked by the lead:

- `vitest run src/components/auth/clerk`: 15 files, 158 pass, 0 fail.
- `i18n:check --namespaces auth --strict`: 0 issues across 9 locales.
- `node --test e2e/utils/*.test.ts`: 122 pass, 0 fail.
- ESLint on the two components: 0 errors, one warning that exists on the base (`ExchangeRunner.tsx:221`).
- Read the full diff of both components and the helper. The repeated `mfa_required` case always shows the banner, because each exchange run passes through the loading phase and remounts the form with `verificationRejected`. The failure snapshot records form structure and HTTP statuses only; it never reads the setup key, a code, a token or a response body.

Not checked by the lead: web typecheck and the fail-on-base proof (Antigravity reports 16 of the new tests fail on `748307f1`). Nothing ran against staging.

Open risks carried to the pull request:

- J10 passes on staging only after authenticator-app (TOTP) multi-factor is enabled on the staging Clerk instance (D2, owner). Until then it fails within seconds with the "setup isn't available" banner, which names the cause.
- An account with an enrolled authenticator whose session has no second-factor verification is released on a `complete` answer (`user.totpEnabled` branch). If identity-svc then refuses, the form shows the service banner and a retry. It does not loop silently, but the retry cannot succeed without a new sign-in.
- The nine non-English strings for `auth.mfa.enrollmentUnavailable` and `auth.mfa.reverificationRequired` are unreviewed machine translation.

## Decisions added

| ID | Decision | Status |
|---|---|---|
| D5 | The direct accept (`POST /api/access/invitations/:id/accept`, family-svc) is not refused wholesale under account entry v2, because the web accept screen, the shared API client and the mobile apps still call it with password sessions. It is refused with 403 `verified_invitation_required` only when the invitation's tenant door is `clerk` and the session's `amr` lacks `clerk`. Replays, cancelled and expired invitations answer 409 or 410 first. `legacy` and `dual` tenants are unchanged. Built in `services/family-svc/src/lib/verified-invitation-door.ts` and the accept handler; pinned by `services/family-svc/test/access-invitation-verified-door.test.ts`. Release condition added to `docs/auth/account-entry-v2-release.md`. | Decided 2026-12-08, built |

## Follow-ups

| ID | Item |
|---|---|
| L8 | `AccessInvitation.tsx:198`: when Clerk never finishes loading, the card shows loading text with no control and no timeout. Add a bounded fallback with a retry. |
| L9 | `AccessSecurity.tsx:85-119` wraps `updateContact`, `savePassword` and `endDevice` in `useReverification` with no in-form handling and no timeout, the same pattern removed from the step-up form. Found by Antigravity, out of lane. |
| L10 | Native review of the nine machine-translated step-up strings before general availability. |
| L11 | Full typechecks of `@aivo/web` and `e2e` exhaust the default Node heap; they need `NODE_OPTIONS=--max-old-space-size=6144` and `4096`. `pnpm --filter @aivo/e2e typecheck` matches no project and checks nothing; use `pnpm --dir e2e typecheck`. |
