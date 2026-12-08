# Report — Devin lane, run 1282 JE-2 (collaboration journeys under account entry v2)

## 1. SHAs

- Starting SHA: `08db74cbe`. Pulled the lead's `9746b5a05` and `b5d5448b1` (L7, the Clerk test recipient) before D-2. No conflicts.
- Lane commits: `496dd0ba6` (D-1), `7d294d701` (D-2 + D-3), `3007b7956` (D-4), `16fedcb39` (D-5), then this report. The last commit is the one that adds this file.

## 2. Status per work item

| Item | Status |
|---|---|
| D-1 shared posture helper | Done |
| D-2 posture-aware collaboration journeys | Done. v2 bodies not executed (section 5) |
| D-3 disclosure assertions and fixture contract | Done. Uses the lead's `collab-recipient.ts` |
| D-4 failure-time diagnostics | Done |
| D-5 hermetic unit tests | Done |

## 3. Files

- `e2e/utils/invitation-posture.ts` (new): reads v1/v2 from the page, asserts the live v2 card, and holds the pure D1 checks for live and dead invitations.
- `e2e/utils/invitation-posture.test.ts` (new): 10 hermetic tests for the helper.
- `e2e/tests/staging/invitation-identity-acceptance.spec.ts`: `openIdentityInvite` now calls the shared helper. Behaviour and titles are unchanged.
- `e2e/tests/staging/invitation-collaboration-acceptance.spec.ts`: all six journeys branch on the rendered posture. The recipient comes from the manifest; the spec no longer derives `COLLAB_EMAIL`.
- `e2e/fixtures/staging-journeys.expected.json`: two titles renamed (see below).
- `e2e/utils/invitation-fixtures.ts`: adds the `page-diagnostics-at-failure` attachment. The `invitation-lease` import now uses the `.ts` extension so node can test the file.
- `e2e/utils/invitation-fixtures.test.ts` (new): 3 hermetic tests for the failure snapshot.
- `apps/web/src/components/auth/clerk/AccessInvitation.test.tsx`: adds the `isLoaded: false` test.
- `apps/web/src/app/accept-invite/__tests__/recipient-routing.test.tsx`: adds signed-out and legacy-session v2 collaboration routing tests.

Title changes. The updated `handoff-devin.md` (lead commit `b5d5448b1`) asks the accept journeys to state the closed-door branch in the identity spec's form. The two accept titles are now:

- `acceptance door closed under account entry v2 without a verified Clerk recipient, without consuming the invite; otherwise accepts once, reads the learner grant, and rejects an ID-based replay`
- `acceptance door closed under account entry v2 without a verified Clerk recipient, without consuming the invite; otherwise a lost success response resolves to the accepted state`

The other four titles are unchanged. The suite still has six collaboration journeys. No `scripts/ci/__tests__` file asserts these titles, so none changed.

## 4. Tests proving each item

- **D-1:** `e2e/utils/invitation-posture.test.ts` covers v2 by heading, v1 by marker (checked first on each poll), v1 by the sign-in redirect predicate, a custom v2 marker (the dead state), and a timeout that names the surface but not the token-bearing URL. It also covers `exactAddress`. The identity titles in `--list` match the baseline exactly.
- **D-2:** typecheck passes and `--list` shows six collaboration journeys whose titles all match `staging-journeys.expected.json` (11 of 11 invitation entries match). The bodies themselves need staging (section 5).
- **D-3:** the posture tests check `liveCardDisclosureProblems` (role, inviter and full address shown; learner id and name absent) and `deadInvitationDisclosureProblems` (address, inviter and learner absent). Failures name the clause, never the value. The recipient comes from `collaborationRecipient()`, and a missing `recipientEmail` refuses by alias name. The lead's `collab-recipient-exchange.test.ts` covers the refusal codes for the exchange.
- **D-4:** `e2e/utils/invitation-fixtures.test.ts` checks that a failed or timed-out journey attaches labelled page text with both the raw and the URL-encoded token redacted, and that a passing journey or a closed page attaches nothing. `trace: "off"` is unchanged in both specs.
- **D-5:** both web test files pass, 20 of 20. These tests describe current product behaviour, so they also pass on the base. They guard against regressions; they do not prove a fix. The new e2e helper tests fail on the base because the module or export they import does not exist there.

## 5. Not verified

- **v2 journey bodies:** not executed. This lane has no staging access and no local stack with Clerk test mode. The v1 bodies were not executed either.
- **The 401 refusal:** `/api/auth/clerk/accept-invite` should answer 401 to a visitor without a Clerk session. This comes from reading `route.ts` (`err("unauthorized", 401)`); it was not observed on staging.
- **D1 facts:** these assume `/api/bff/identity/api/users/me` returns the parent's `name` and that the roster `/api/parent/learners` returns `{ data: [{ id, firstName, lastName }] }`. This comes from reading `users.ts` and the existing spec; it was not observed.
- **Real teardown:** the failure snapshot has not run inside an actual failing Playwright run.

## 6. Commands and counts

| Command | Baseline (`08db74cbe`) | Final (`16fedcb39`) |
|---|---|---|
| `pnpm --filter @aivo/e2e typecheck` (run as `npm run typecheck` in `e2e/`; the package is outside the pnpm workspace) | pass | pass |
| `pnpm --filter @aivo/e2e exec playwright test --list --project=staging-fixture-chromium` (run as `npx playwright …` in `e2e/`) | 20 tests in 4 files | 20 tests in 4 files, same titles apart from the two renames |
| `pnpm --filter @aivo/web exec vitest run src/components/auth/clerk/AccessInvitation.test.tsx src/app/accept-invite/__tests__` | 2 files, 17 passed | 2 files, 20 passed |
| `node --test scripts/ci/__tests__/` (directory form) | fails, 1 "test": node treats the directory as a module | not used |
| `node --test scripts/ci/__tests__/*.test.mjs` | 1475 tests: 1470 pass, 1 fail, 4 skipped | 1480 tests: 1475 pass, 1 fail, 4 skipped (the extra tests are the lead's L7) |
| `node --test e2e/utils/*.test.ts` | 104 pass, 0 fail | 122 pass, 0 fail |

The single failure in both CI runs is `every scrubber, end to end, …` in `ios-driver-warmup-pin-scrub.test.mjs`. It fails with `Path.read_text() got an unexpected keyword argument 'newline'` because this VM has Python 3.12 and the test needs 3.13. It is unrelated to this lane and fails identically on the base.

## 7. Requests for the lead

1. **Direct accept endpoint under v2.** `POST /api/access/invitations/:id/accept` (family-svc, reached through the BFF catch-all) still accepts for any authenticated session under v2. family-svc has no account-entry-v2 gate. A legacy password session for the recipient that holds the token can therefore still accept, bypassing "verified sign-in only". The v1 bodies and the 409 replay checks use this endpoint; the v2 bodies never use it to accept. Decide whether it should refuse non-Clerk sessions under v2.
2. **Timeout budget.** The verified-acceptance path raises the test timeout to `OTP_JOURNEY_TEST_TIMEOUT_MS + 2 × CONTROLLER_TIMEOUT_MS` (420 s), only after `canProveVerifiedAcceptance`. It adds the Clerk lane's OTP budget on top of the lease's renew and cleanup budget; it is not a longer poll. Please confirm this is acceptable.
3. **Clerk loading state.** `AccessInvitation` shows only `exchange.loadingTitle` while `isLoaded` is false, even after the context has loaded. There is no control and no timeout, so a page whose Clerk script never loads has no way forward. This is product code outside this lane; D-5 pins the current behaviour.
4. **Recipient password.** The malformed-token journey (v1 body, unchanged) signs the recipient in through `/signin/legacy` with `E2E_STAGING_COLLAB_PASSWORD`, or the parent-derived password if that is unset. Please confirm the L7 seed gives the `+clerk_test` recipient that password.
5. **Stale titles in the handoff.** Lines 36–37 of `handoff-devin.md` still use the old titles. Docs are outside this lane.

## 8. Predicted behaviour on staging v2

| Journey | Clerk test mode on + verified recipient (`STAGING_CLERK_TEST_MODE=1`) | Without it |
|---|---|---|
| 1 accept once / replay | Card plus D1 checks, OTP sign-in as the recipient, accept, one grant for the invitation, replay answers 409. Fails by name (`CollaborationRecipientRefusal`) if the exchange does not link to the converged account | Card plus D1 checks, then the door answers 401 with the invitation still PENDING and no new grant; an `unproven` annotation is added. Passes |
| 2 lost response | Accept, then a retry of `/api/auth/clerk/accept-invite` answers 200 with the same grant, the reopened link shows `invite-unavailable-*` with no accept control, and the replay answers 409 | Same closed-door proof as journey 1. Passes |
| 3 wrong recipient | The parent's legacy session gets the card naming the recipient and no accept control; grants unchanged. Passes | Same |
| 4 interrupted sign-in | Sign-in started, address prefilled read-only, context closed before any code is requested (no Clerk call); reopened card unchanged; invitation PENDING. Passes | Same |
| 5 revoked | Revoke, then signed out the page shows `invite-unavailable-*` with no accept, sign-in button or password field and no address, inviter or learner; the parent's direct accept answers 409; state CANCELLED; no grant. Passes | Same |
| 6 malformed | Unchanged; already passes under v2 | Same |

## 9. New gaps

- **Dead-state equality:** not asserted. Journey 2 reaches the used state and journey 5 the revoked state, but in separate tests with separate leases, so their page texts are not compared. Both are asserted to show `invite-unavailable-*` and, for revoked, none of the D1 facts. An equality check needs one test with two dead invitations, which the current fixture does not provide; I did not fabricate one.
- **Learner-name check:** uses the roster's full name and last name, keeping names of 3 or more characters. A learner named like ordinary card copy would cause a false failure.
