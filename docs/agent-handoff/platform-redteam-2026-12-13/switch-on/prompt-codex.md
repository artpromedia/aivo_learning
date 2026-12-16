# D23: Codex's part in turning the new design on

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Never skip, loosen or delete a test to make a check pass. Report in `report-codex-wave2.md` under a heading "D23".

## Why

The owner wants every new-design switch on and the old design removed (D21). Six of the twelve switches choose screens that are not built or not wired (`evidence/switch-blockers.md`, section 1):

- the five `AIVO_FEATURE_ONE_PRODUCT_*` switches, which no page reads;
- `AIVO_PLATFORM_HOME_V3`, which nothing calls.

The rebuilt admin frame reads its switch, but the two home pages do not. Building those screens is mostly yours. An item marked "when the lead opens it" waits for the lead's line naming that area.

## Rules for every screen in this prompt

- **Off means today.** With the switch off, the page renders exactly as it does now. Prove it: compare screenshots before and after your commit with the switch off.
- **Read the switch where the page chooses.** Use the reader that already exists:
  - `adminDashboardsV3Enabled()` in the admin layout, the district and school home pages and the sponsor page, as its own comment says;
  - `platformHomeV3Enabled()` in `apps/platform-admin/src/app/platform/page.tsx`, as its comment says;
  - the readers in `apps/web/src/lib/one-product/area-flags.ts` for the D15 areas.

  Components below the page take the choice as a prop. Add no new switch: that is the lead's, with the owner.
- **Test both states** in the same commit. Add the page to the lead's switch-on job list under "Requests for the lead".
- **Use the approved samples** and the current tokens. No new runtime dependency.

## 1. Your open items first

Finish `cutover/pr-604-codex.md` in its order. It includes the coupon console's step-up with Devin, the admin top bar at 320 px and the D22 console item.

## 2. D14 step 6: the console homes and the queue page

D14 Phase B is open, and step 5, your console frames, is accepted as its base. As each of Devin's step 3 builders lands:

1. Draw that home in the rebuilt frame:
   - district (`app/admin/district/overview/page.tsx`);
   - school (`app/admin/page.tsx`, or the page that serves the school home; say which);
   - special education;
   - sponsor.
2. **The plan reviews queue page** lands in the same commit series as the home rows without names. In its first commit, say whether it is the special education deadlines tab rebuilt on the queue pattern or a new page that replaces it. Two pages for one list are sent back (D14).
3. No learner's name in a home's visible text or accessible names.

The sponsor console stays on today's admission until the owner answers. Change no guard or role.

## 3. The rebuilt platform home

D14 choice 4: the platform home has its own switch and is drawn in the shell operators have today. Build it in `apps/platform-admin`. Wire `platformHomeV3Enabled()` in `app/platform/page.tsx`, so that with it off today's home renders unchanged.

Today that page returns the control plane's `CommandHome` first when `AIVO_PLATFORM_CONTROL_PLANE_V2` is on. Write down, in the commit and in your report, what renders when both switches are on. The lead confirms it with the owner. Neither switch may turn the other on.

## 4. D15 Phase B: the screens, area by area (when the lead opens it)

The lead opens each area once the owner's answers for it are recorded in `DECISIONS.md` D15 (the gate page is `one-product/gate/index.html`). Build in BRIEF section 6's order:

1. shared patterns;
2. access;
3. family;
4. educator and the learner record;
5. IEP and assessments;
6. public site;
7. document designs.

Each area's pages read their switch:

- access: `oneProductAccessEnabled()`;
- family: `oneProductFamilyEnabled()`;
- educator: `oneProductEducatorEnabled()`;
- IEP: `oneProductIepEnabled()`;
- public site: `oneProductPublicSiteEnabled()`.

Read it in the area's layout where one layout serves the whole area, otherwise in each page. Devin's data for an area comes first; Antigravity's behaviour follows your structure.

- Who is admitted to a page does not change in a layout commit. Admission follows the owner's answer to choice 7, with its own tests.
- The public site waits for the owner's approval of the new marketing sample set (choice 6).
- Choices 18 to 27 are answered "Keep as is": the IEP and family screens draw today's behaviour there (consent text, turning an accommodation off, the family's copy, notices, caregivers, the support-level words) and add nothing those questions held back.

## Opened on 2026-12-15

**Lead, 2026-12-15: opened by the owner's answers.** The owner answered the gates on 15 Dec: "all approved" and "follow all your recommendations" (`DECISIONS.md`, D14, D15, D20, D21, D22, D23; every id in `switch-on/owner-gates.md`, "Answered by the owner, 2026-12-15").

- **Section 4, D15 Phase B: areas 1 (shared patterns), 3 (family), 4 (educator and the learner record) and 5 (IEP and assessments) are open,** each behind its own switch, in that order, on Devin's data for each. Areas 2 (access), 6 (public site) and 7 (documents) wait for choice 13, the name: build nothing in them, and write no name into shared text that the answer would change. The choices are as the gate page lists first; `DECISIONS.md` D15 has them in one paragraph.
- **Section 2, D14:** the sponsor home and its frame are open, on Devin's builders. Learner names leave a home when its organisation is switched. Choices 2, 3, 5 and 6 stand.
- **Section 3, the platform home:** D14 choice 4 is kept. Your `b66157d2` is consistent with it: the home switch chooses the page content only and neither switch turns the other on. Both switches on is a state nobody plans and no check covers; do not build for it.
- **Review of #607, 15 Dec 22:35 UTC: one finding on your coupon work.** `CouponApproval.tsx:194`: a bulk write whose outcome is uncertain may already have committed codes without its idempotency record (`services/billing-svc/src/routes/coupons.ts:556-605`), so a retry can create a second batch under the same key. Check it; if true, stop offering the retry for an uncertain bulk write until the first result can be reconciled. The service side is Devin's.
- **D22 rule 6 (O5), your half:** Devin's `84faa83b` adds `unappliedDiscount: { code, reason }` to the checkout response when a reserved code did not apply and the checkout went ahead at full price. Nothing in `apps/` reads it yet. Show it where the family starts the checkout, in the ten languages, with the reasons Devin's schema lists.
- **No checks run on a push:** #607 is closed until the owner says all fixes are in. Your own test commands and captures are the evidence; the lead has not yet reviewed your nine commits of 15 Dec.
- **No switch line** in any values file. Each is the owner's, line by line.

## Report

For each item, give:

- the commit;
- the screenshots with the switch off (before and after) and with it on, at four widths and in Arabic;
- the tests with both states and the commands you ran;
- what you did not check.

**Lead, 2026-12-16: the close-out list for this lane is `closeout/prompt-codex.md`.** It was written against the branch at `bd2f8999`, item by item against the code. Where it and this file disagree, the close-out list governs; the detail of each item here still stands.
