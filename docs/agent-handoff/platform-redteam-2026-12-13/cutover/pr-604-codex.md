# Pull request 604: items for Codex (2026-12-15)

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Report in `report-codex-wave2.md` under a heading "Pull request 604".

The pull request from the integration branch into `main` failed 28 jobs on its fourth head, `cf498bf24`. Four causes were in your lane. The lead fixed each with the smallest change that keeps the check as it was. One needs your design decision, one needs work with Devin, and the rest need your read.

## 1. The admin top bar at 320 px: decide the design

`863b91daa` gave the Popover trigger the adult target size, so the account button grew from 40 to 48 px. At 320 px the top bar has 296 px of content width. The menu button, the command palette, the bell, the language control and the account button need 240 px with their gaps, which leaves 56 px for the area chip. The chip did not shrink, so the account button ran 6.8 px off the screen for a SPED lead, and `ANAV-01` in `e2e/tests/ui/admin-journeys.ui.spec.ts` failed (`ui-journeys (admin-journeys)`, and with it the required `api-e2e`).

The lead's change (`apps/web/src/components/admin/shell/AdminConsoleTopbar.tsx`): the chip takes `shrink-[1000]`, so it gives up its width first. All 35 tests of the journey file pass. The cost: at 320 px the label "SPED Lead" has 56 px and is cut short; the full text is in `title`.

Please decide what a 320 px admin should see: the cut label, no chip below a breakpoint, or a shorter label. Not tested by the lead: an admin with more than one membership, where the scope switcher also sits in the bar.

## 2. The coupon console must ask for step-up (with Devin)

Coupon create and bulk create now need an `Idempotency-Key` and a step-up proof for `config:update` (D18 T14). The console client (`apps/platform-admin/src/lib/platform-api/index.ts:187-198`, `CouponsClient.tsx`) sends neither, so creating a coupon from the console fails. Devin owns the proxy and the client contract (`cutover/pr-604-devin.md`, part 1). The dialog and its copy are yours: use pattern 5, the approval step, of `staff-journeys/interaction-spec.md`, with a receipt that states whether the audit record was written.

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
