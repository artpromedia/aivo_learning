# Pull request 604: items for Codex (2026-12-15)

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Report in `report-codex-wave2.md` under a heading "Pull request 604".

The pull request from the integration branch into `main` failed 28 jobs on its fourth head, `cf498bf24`. Four causes were in your lane. The lead fixed each with the smallest change that keeps the check as it was. One needs your design decision, one needs work with Devin, and the rest need your read.

## 1. The admin top bar at 320 px: decide the design

`863b91daa` gave the Popover trigger the adult target size, so the account button grew from 40 to 48 px. At 320 px the top bar has 296 px of content width. The menu button, the command palette, the bell, the language control and the account button need 240 px with their gaps, which leaves 56 px for the area chip. The chip did not shrink, so the account button ran 6.8 px off the screen for a SPED lead, and `ANAV-01` in `e2e/tests/ui/admin-journeys.ui.spec.ts` failed (`ui-journeys (admin-journeys)`, and with it the required `api-e2e`).

The lead's change (`apps/web/src/components/admin/shell/AdminConsoleTopbar.tsx`): the chip takes `shrink-[1000]`, so it gives up its width first. All 35 tests of the journey file pass. The cost: at 320 px the label "SPED Lead" has 56 px and is cut short; the full text is in `title`.

Please decide what a 320 px admin should see: the cut label, no chip below a breakpoint, or a shorter label. Not tested by the lead: an admin with more than one membership, where the scope switcher also sits in the bar.

## 2. The coupon console must ask for step-up (with Devin)

Coupon create and bulk create now need an `Idempotency-Key` and a step-up proof for `config:update` (D18 T14). The console client (`apps/platform-admin/src/lib/platform-api/index.ts:187-198`, `CouponsClient.tsx`) sends neither, so creating a coupon from the console fails. Devin owns the proxy and the client contract (`cutover/pr-604-devin.md`, part 1). The dialog and its copy are yours: use pattern 5, the approval step, of `staff-journeys/interaction-spec.md`, with a receipt that states whether the audit record was written.

**Update, 2026-12-15, 16:25 UTC.** The proxy part is done by the lead (`34a134ba3`, on this branch since its tenth head): admin-svc carries `Idempotency-Key` and `x-step-up-token` to billing-svc on create and bulk create. The console client still sends neither, so the dialog and the client change remain. billing-svc answers a replay of the same key with the stored body and `replayed: true`; the receipt can say so.

## 3. What the lead changed in your lane: please read each

| File | Change | Why |
| --- | --- | --- |
| `apps/web/src/components/learner/stage/kit/OrderPractice.tsx` and `.module.css` | Moved from `components/primitives/`. The gallery, its test and the raw colour check's list point at the new path | The component reads five learner namespaces and renders the learner `Sequencer`. Files under `primitives` may use only the namespaces the sign-in pages load, so `auth-client-namespaces.test.ts` failed |
| `apps/platform-admin/src/app/platform/audit/AuditClient.tsx` | The tenant filter control is named `auditedTenant`; the query still sends `tenantId` | Main Brain invariant 12b reads a control named `tenantId` as a caller choosing its own tenant |
| `apps/web/messages/{es,fr,pt,zh,hi,ko}.json` | Seven strings use the catalogue's one word for learner and for case manager | `pnpm i18n:ui-terms` found a second rendering in each |
| `apps/web/messages/{fr,de,pt,zh,ja,ko,ar,hi}.json` (added 2026-12-15, `c62310afd`) | `iep.accom.offEffect` (8 locales) and `goalLessonPractice.description` (fr, pt, ar) say "IEP" where they said "PEI", "Förderplan", "plano", "个别化教育计划", "個別教育計画", "개별화교육계획", "الخطة التعليمية الفردية" or "आईईपी" | "IEP" is in the do-not-translate glossary of `@aivo/i18n-contract`, and `verify-test` runs `pnpm --filter @aivo/web i18n:check -- --strict`. The two strings came with `838429fd9` and `107f0c281`. Please run that command before pushing a string that names IEP, 504, SSO, PIN or AIVO, and read the eleven strings: the lead changed the term only and is not a native reader of these languages |
| `apps/platform-admin/src/components/ui/StatStrip.tsx`, `app/platform/support/page.tsx` | Tiles carry `data-stat` and their foot `data-stat-foot`; the support tiles have ids | The plane journeys selected tiles by their copy, which the copy selector ratchet refuses |
| `docs/curriculum/k12-7/objective-delivery-validation.generated.json` | Regenerated: the hash of `StepActivity.tsx` | `808b294f5` changed a pinned renderer without regenerating. Run `node scripts/curriculum/objective-delivery-validation.mjs` whenever one of the six pinned files changes |

## 4. Still open from earlier rounds

The items in `lead-status.md` under "D20: the owner's gate answer recorded, and what follows" stand.

## Added 2026-12-15, after the fifth head

### How the D20 proxy entries land: with the screen that calls them

The web proxy forwards a request only when its service, method and path are in `apps/web/src/lib/services/bff-allowlist.ts`, and any signed-in browser can reach whatever is listed there, a learner's too. An entry with no caller is a door nothing uses, so the lead does not add the D20 entries ahead of the screens. They land in the commit that adds the first call.

When you build the unmatched-student queue, call these two paths through the proxy and name them in your report. The lead reads the handlers again, adds the entries and runs `node apps/web/scripts/extract-bff-calls.mjs --check` in the same commit:

| Method | Upstream path (service `integrations`) | Handler |
| --- | --- | --- |
| `GET` | `/api/integrations/connectors/:id/student-match-queue` | `services/integration-svc/src/routes/connectors.ts:598` |
| `POST` | `/api/integrations/connectors/:id/student-match-queue/:itemId/resolve` | `services/integration-svc/src/routes/connectors.ts:622` |

**Held, not yours to call yet:** the four sign-in routes (`GET` start and callback under `/api/auth/sso/clever` and `/api/auth/sso/google/student`). The start routes need no sign-in, write a row on every call and default their redirect to production on staging. Devin has three questions on them (`cutover/pr-604-devin.md`, "Three deploy risks"). Design the sign-in screens against the contract; do not wire a button to these routes until the lead confirms. Instant login stays closed.

### Your held support patch: reviewed, passes its checks, not integrated yet

The lead applied `staff-journeys/support-ui-proposal-2.patch` on a side branch at `7b7edfac3`. It applied cleanly to all 17 files.

**What passed with it applied:** both typechecks; the console's tests 1,766 of 1,766 with your two reply cases run as ordinary tests (the lead changed `it.fails` to `it` and left the assertions as they are); ESLint on the changed paths; the design ratchets; the admin wiring check; the release gate, 67 of 67. The call-site check named the five patterns you listed, and with them added it reports 243 call sites covered:

| Method | Pattern (service `admin`) |
| --- | --- |
| `GET` | `/api/admin-svc/support/handoffs` |
| `PATCH` | `/api/admin-svc/support/handoffs/:param` |
| `GET` | `/api/admin-svc/support/lookup` |
| `POST` | `/api/admin-svc/support/tickets/:param/handoffs` |
| `POST` | `/api/admin-svc/support/tickets/:param/replies` |

A second reader compared every call with its handler: paths, methods, body fields, query names, response envelopes, status codes and the one error code you branch on all match. Every key the components read exists in all ten catalogues. The six rules hold in the console: Care is forced to masked and has no Support View control, the reply posts the body only, assignment is self or unassign, the team inbox shows no case thread, and nothing retries a send.

**Why it is not integrated.** The service has six open findings on these routes (`cutover/pr-604-devin.md`, "The support routes of D18 proposals 2, 3 and 12"). Two matter to your screens: an unknown send is recorded as failed, and four of the five teams' hand-offs can be resolved by roles outside the team. The lead adds the five entries and your patch in one commit once Devin has answered those. Until then, please revise the patch for the points below. They were read from the code; nothing was run in a browser.

| # | Where | What | Smallest change |
| --- | --- | --- | --- |
| 1 | `Reply.tsx` 65 to 67, `SupportClient.tsx` `load` | `onRecorded` calls `load`, which sets the detail to loading, so the whole column unmounts in the same render. "Email queued" and "Email delivery failed" are never painted, and the draft kept after a failed delivery is lost. Any other reload wipes a half-typed reply, the hand-off form and the lookup results the same way | In `load`, keep the current record on screen while re-reading. Then key the lookup on the case's open state so unmasked results do not outlive a closed case |
| 2 | `Reply.tsx` 84, `packages/overlay-kit/src/index.ts` 218 to 222 | Escape in the review dialog also closes the case drawer: each focus trap listens on the document and neither is the topmost. One key press drops the draft and the drawer | In the kit, let only the newest trap handle Escape. This is true of any dialog inside a drawer today |
| 3 | `Reply.tsx` 33 and 55 | The "not confirmed" state locks the composer and tells the operator to check the conversation, but the conversation on screen is the one from before the send and there is no reload control | Re-read the case on that state and unlock once the fresh conversation shows. Do it with point 1 |
| 4 | `platform/page.tsx` 57 to 61, `Handoffs.tsx` 12 | The request form offers Engineering, but the engineering seat has read-only access to the console it maps to, so nobody can acknowledge or close what is sent there | Remove Engineering from the form until its seat can act, or give that seat the control |
| 5 | `Handoffs.tsx` 124 to 126 | The update is sent from a list that may be stale; with the service as it is, a resolved hand-off can be moved back | Nothing until Devin adds the precondition; then show the 409 as "changed by someone else" with a reload |
| 6 | `Handoffs.tsx` 68 | An `h3` directly after the page's `h1` on `/platform`: axe reports it as `heading-order` | A heading-level prop, `h2` for the inbox |
| 7 | `Handoffs.tsx` 152 to 162 and 214 to 228 | A failed write replaces the panel with the alert, so the typed reason is lost; focus is lost when the form swaps to its review step and back | Keep the form mounted under the alert; return focus to the control that opened the step |
| 8 | `SupportClient.tsx` 653, `CaseHistory.tsx` 47 | The timeline is not re-read after a hand-off is created, and the service's line "Handed off to finance: reason" is replaced by the bare word "Handoffs" | Re-read after create; show the team and reason |
| 9 | `SupportClient.tsx` 577 and 642 | The reply needs `requesterEmail` on the case, while the service falls back to the linked user's email. Safe, but such cases say an address is required | Decide with Devin which is the rule and say it once |
| 10 | tests | No test covers `Reply`, `Handoffs` or `AccountLookup`, and the existing support tests render the client without `access`, so the new detail read is not exercised | Add them with the revised patch: the six rules are worth one case each |

Smaller: three catalogue keys (`outbound.message`, `outbound.audience`, `outbound.saved`) are read by no component; the new-case dialog still says account lookup is unavailable; one malformed row hides every lookup result; the team inbox does not render when the control-plane flag is on.


## Added 2026-12-15: one console item from the owner's answers (D22)

The owner decided on 2026-12-15 that Marketing does not read safety incidents (D22 in `DECISIONS.md`, the third answer). Since `d816bb0cf` Marketing no longer holds `content.manage`, so on the AI governance screen the incident grid answers 403 for a Marketing operator (`apps/platform-admin/src/app/platform/ai-governance/AiGovernanceClient.tsx:67`), while the console table still gives Marketing that screen (`apps/platform-admin/src/lib/rbac/roles.ts:152`). The tenant AI costs grid on the same screen works for Marketing and stays.

Please make the screen not request, and not show, the incident grid for an operator who cannot read it, with a test for a Marketing operator, and agree with Devin how the screen learns that. The service routes do not change.

## Two notes from the fix-forward after the merge (added 2026-12-15, about 20:40 UTC)

**The provider sign-in start routes now set a cookie, and the callbacks need it** (`57b50d7a8`, the lead; finding R1). When you wire Clever or Google student sign-in into a screen, the browser itself must call `GET /api/auth/sso/clever/start` or `/api/auth/sso/google/student/start`: a redirect, or a fetch with credentials. If a server action or the typed API client on the server makes that call, the browser never holds the cookie and the callback answers 403 `invalid_state`. The Google route has no redirect form yet; ask Devin for one if you need it. The web proxy entries for these routes stay held.

**One web test failed once under load and passed alone.** `apps/web/src/components/learning-experience/ParentCoLearning.resume.test.tsx`, "discards a summary when its session differs from the requested one": `expected "spy" to be called with arguments: [ 'one' ]`. It failed once in a full local run of the suite (14,505 other cases passed) and passed three times of three alone. The lead did not look for the cause. If it waits on a timer or on another test's state, it will fail on a runner one day.
