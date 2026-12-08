# Handoff: Devin (JE-2, collaboration invitation journeys under account entry v2)

You are one of three implementation agents. Claude Code is the lead. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence is in `README.md`, section JE-2.

- **Branch:** the shared integration branch `integration/staging-1282-journey-evidence` (see `SHARED-BRIEF.md`, "One integration branch"). No branch of your own on the remote.
- **Commit trailer:** `Lane: devin`
- **Do not:** open a PR, start or re-run any GitHub Actions workflow, run anything against staging, force-push, or push to any ref except the integration branch.

## Why this lane matters

Staging now runs account entry v2. A collaboration invitation link opens the `/invite/<token>` card instead of redirecting to `/signin?returnTo=`. The collaboration spec still asserts the old redirect and old test ids, so five required journeys fail on every run. The sibling identity spec was already made posture-aware and passes. Bring the collaboration spec to the same standard without losing any invariant it protects: one acceptance, no grant for the wrong recipient, no grant from a revoked invite, an interrupted sign-in consumes nothing.

## Your file lane

- `e2e/tests/staging/invitation-collaboration-acceptance.spec.ts`
- `e2e/tests/staging/invitation-identity-acceptance.spec.ts` (only to extract the posture helper; behaviour unchanged)
- `e2e/utils/invitation-fixtures.ts` and a new `e2e/utils/invitation-posture.ts`
- `e2e/fixtures/staging-journeys.expected.json` (collaboration titles only, and only if a title changes)
- `apps/web/src/components/auth/clerk/AccessInvitation.test.tsx` and `apps/web/src/app/accept-invite/__tests__/recipient-routing.test.tsx` (tests only)
- `scripts/ci/__tests__/**` only where a renamed journey title is asserted

Out of lane: all product source under `apps/web/src` and `services/**`, `e2e/utils/clerk-journey.ts` (Antigravity), `scripts/ops/**` (lead), `scripts/ci/assert-journeys-ran.mjs`, `infra/**`, `.github/**`.

## Work items, in priority order

### D-1 · Extract one posture helper

`openIdentityInvite` (`invitation-identity-acceptance.spec.ts:65`) detects whether the deployed build answers with the v1 screens or the v2 card. Move the detection into `e2e/utils/invitation-posture.ts` so both specs use one implementation. The detection must read what the page renders; it must not read an environment variable or assume a flag value. The identity spec's assertions and titles stay exactly as they are.

### D-2 · Make each failing collaboration journey posture-aware

For every test, keep the v1 body as it is and add the v2 body. Under v2 (`apps/web/src/app/accept-invite/page.tsx:70-73`, `apps/web/src/components/auth/clerk/AccessInvitation.tsx`):

| Test (spec line) | v2 assertions |
|---|---|
| accepts once, reads the learner grant, rejects an ID-based replay (141) | Signed out, the link lands on the card, which names the invited address and role and offers sign-in, with no password form and no accept control. Then the server-side invariants as today: grant counts and the 409 on replay. |
| a lost success response resolves to the accepted state (168) | Same entry assertion; the lost-response and resolved-state invariants through the same reads the v1 body uses. |
| wrong recipient cannot accept (197) | A parent with a legacy session opens the link: the card offers no accept control, and the parent's grants for that learner are unchanged (the existing `accessState` read at 209-212). Do not look for `invite-wrong-account`; it exists only in v1. |
| interrupted sign-in does not consume the invitation (215) | Open the card, start sign-in, leave, reopen: the card still previews the same pending invitation and the fixture's state read is still PENDING. |
| revoked invitations cannot be accepted (230) | See D-3. No accept control and no grant created (`CANCELLED`, `grantId` null). |

Decision D3 is yes: the lead is changing the fixture controller so the collaboration recipient is a dedicated Clerk test address with an existing AIVO account. Under v2, write the accept step as a verified sign-in as the invited address through the card, using the helpers the Clerk lane already uses for J7 to J9 (`e2e/utils/clerk-journey.ts`, read-only for you; import, do not edit). Read the recipient address from the fixture manifest, never from a constant. If the manifest does not mark the recipient as a Clerk test address, the journey refuses by name, as an unverified fixture; it does not fall back to a weaker assertion. In your report, list the manifest fields you need from the lead (address, a flag that it is a Clerk test address). Do not sign in through `/signin/legacy` and call that an acceptance. Check whether the direct accept endpoint the v1 body uses is still a valid route for a legacy session under v2; if it is not, say so in your report.

`signInAndReturn` (spec 37-40) reopens the link after a legacy sign-in and expects v1 test ids. It will fail under v2 after the redirect assertion is fixed. Give it a v2 path in the same change.

### D-3 · Signed-out disclosure, as decided (D1)

The comment at spec 242-247 ("reveals NOTHING about its state") is retired. Replace it with the decided contract and assert each part under v2:

- **Live invitation, signed out:** the card shows the role and the inviter. The invited address appears only in masked form: assert the full address from the manifest is absent from the page text, and that a masked form is present. The lead is adding the masking (it is not in the base), so this assertion fails until the lead's change is merged; say so in your report and do not soften it.
- **Learner privacy, signed out, live or dead:** the page text contains neither the learner's name nor the learner id from the manifest.
- **Dead invitation:** revoke the invite, open the link signed out, and assert the unavailable screen with no accept control, no sign-in controls for this invite, no address, no inviter. Then assert the same page text for a second dead state the fixture can produce without fabrication (an already accepted invite, after the accept journey). The two must be indistinguishable apart from nothing at all. If the fixture cannot produce a second dead state, assert the revoked one and list the gap.
- **Server invariants unchanged:** no grant created (`CANCELLED`, `grantId` null), and 409 on a direct accept.

### D-4 · Diagnostics that show the failure, not the load state

`e2e/utils/invitation-fixtures.ts:90-99` attaches the page text right after `goto`, which is why run 1282 showed "Signing you in…". Also attach the redacted page text when a test fails, labelled as the failure-time snapshot. Tokens stay redacted through the existing `redactTokens`. Do not enable tracing for these specs.

### D-5 · Hermetic coverage for what staging exposed

In `AccessInvitation.test.tsx`: Clerk never finishes loading (`isLoaded: false`) must be asserted as it behaves today, and reported to the lead as a product gap if the user is left on the loading text with no way forward. In `recipient-routing.test.tsx`: a collaboration token under v2 redirects to `/invite/<token>` signed out and signed in with a legacy session. Product fixes for anything these reveal go under "Requests for the lead".

## Verification

```bash
pnpm --filter @aivo/e2e typecheck
pnpm --filter @aivo/e2e exec playwright test --list --project=staging-fixture-chromium
pnpm --filter @aivo/web exec vitest run src/components/auth/clerk/AccessInvitation.test.tsx src/app/accept-invite/__tests__
node --test scripts/ci/__tests__/
```

`--list` must show the same six collaboration journeys, and every title must match `e2e/fixtures/staging-journeys.expected.json`. You cannot run the spec against staging. To exercise the v2 bodies before the lead's run, use the local stack if you can bring it up (`docker-compose.e2e.yml`) and say exactly what ran; otherwise say that the v2 bodies are unexecuted.

## What a correct fix predicts on staging

All six collaboration journeys pass with the card posture detected as v2, once the lead's masking (L5) and fixture change (L7) are on the integration branch. Pull them before your final verification. If the wrong-recipient journey fails on an accept control being present, that is a product defect to report, not a spec defect to soften.
