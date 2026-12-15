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

## Report

For each item, give:

- the commit;
- the screenshots with the switch off (before and after) and with it on, at four widths and in Arabic;
- the tests with both states and the commands you ran;
- what you did not check.
