# What blocks each new-design switch (D23), 2026-12-15

The owner wants every new-design switch on and the old design removed (D21; the lead's report of 15 Dec). This file says, switch by switch, what turning it on would do on `main` today and what stands in the way. Read on `main` at `0345ef40c` (the merge of #604) and the integration branch at `ba9878335`, at about 21:30 UTC on 15 Dec. Nothing was run against staging or production.

## 1. The switches on `main`

"Callers" are source files outside the switch's own module and its tests. Every switch is off in production; staging turns on only the web Unified Learning Studio (`evidence/cutover-baseline.md`, section 4; the lead's note of 15 Dec that #604 turned nothing on).

| Switch | Read by | What turning it on does today | What blocks it |
| --- | --- | --- | --- |
| `AIVO_FEATURE_ONE_PRODUCT_ACCESS` | `oneProductAccessEnabled()`, `apps/web/src/lib/one-product/area-flags.ts:82` | **Nothing.** No page or layout calls the reader | The rebuilt access frame is not built: D15 Phase B never opened, because the D15 gate is unanswered (section 3, G1) |
| `AIVO_FEATURE_ONE_PRODUCT_FAMILY` | `oneProductFamilyEnabled()`, same file `:100` | **Nothing.** No caller | Same |
| `AIVO_FEATURE_ONE_PRODUCT_EDUCATOR` | `oneProductEducatorEnabled()`, `:105` | **Nothing.** No caller | Same |
| `AIVO_FEATURE_ONE_PRODUCT_IEP` | `oneProductIepEnabled()`, `:114` | **Nothing.** No caller | Same, and most of the legal and clinical choices (18 to 27) are about the IEP |
| `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE` | `oneProductPublicSiteEnabled()`, `:92` | **Nothing.** No caller | Same |
| `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` | `adminDashboardsV3Enabled()`, called by `apps/web/src/app/admin/layout.tsx` and `apps/web/src/app/admin/sponsor/page.tsx` | **The rebuilt frame around today's homes.** The layout draws the new frame (`layout.tsx:27`); the sponsor page changes its outer element (`sponsor/page.tsx:21`). The module's comment says the district and school home pages read it too; they do not yet (`app/admin/page.tsx`, `app/admin/district/overview/page.tsx`) | D14 Phase B step 6 (the homes and the plan reviews queue page), step 7 (input specs) and step 8 (baselines) are not recorded as done. The sponsor console's admission and role questions are open with the owner (G2) |
| `AIVO_PLATFORM_HOME_V3` | `platformHomeV3Enabled()`, `apps/platform-admin/src/lib/control-plane.ts:19` | **Nothing.** No caller | The rebuilt platform home is not wired (D14 choice 4) |
| `AIVO_PLATFORM_CONTROL_PLANE_V2` | `controlPlaneEnabled()`, same file `:4`, called by 26 files | Switches both sign-in pages, the shell and many platform pages to the control plane | **The owner decided on 2026-12-13 that it stays unset** (D14 choice 4). `apps/platform-admin/CONTROL_PLANE.md` says "Do not enable the rollout on the strength of unit tests alone" and lists service work B1 to B10. That work is 13 draft pull requests (#578 to #590), all opened 2026-12-11 (G3) |
| `AIVO_FEATURE_ADULT_EXPERIENCE_V2` | `apps/web/src/app/parent/home/page.tsx:58` (the `prominent` property of one entry card) and `area-flags.ts` | Makes one entry card on the parent home prominent | Nothing recorded. Small |
| `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` | 8 files: the web lesson-shell route, store and answer persistence, and learning-svc's lesson-shell, sessions and representation routes | The age-respectful learner experience and grade-free Studio task projection | No switch-on check has run. D11 remediation items R2 to R11 are recorded as open, with their latest state to verify; R10 waits for D3 (the AAC licence) |
| `AIVO_FEATURE_LEARNER_STAGE_V1` | 11 source files, 12 test files | The bounded lesson frame; its kill switch restores the legacy frame | No switch-on check has run |
| `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` (web), `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` (mobile) | The web stage and studio pages and both `LearningStudioHost` components | The Unified Learning Studio | On in staging (web) and in the mobile `preview` build; off in production and in the mobile store build. Phones change only with a store release (D19, held) |

**What this means.** Six of the twelve rows are wired and would change what people see: the admin frame, the control plane, the adult card, the two learner switches and the Unified Learning Studio, which staging already has on. The other six, the five D15 switches and the platform home switch, would change nothing: the screens they choose are not built or not wired. Building the D15 screens waits for owner gates.

## 2. Defects that show with or without a switch

These are on `main` now and are not behind any switch. They are with their owners already (`cutover/pr-604-devin.md`, `pr-604-codex.md`, `pr-604-antigravity.md`; `evidence/review-23-commits-2026-12-15.md`; lead-status, "#604 is merged into `main`").

- **The learner lesson:**
  - S10: the math keypad puts a numerator's second digit in the denominator (Antigravity);
  - F6: the first-then strip and the visual timer render for no learner (Antigravity);
  - R2: confirmed supports are dropped for a learner with no plan on file (Devin);
  - R5: a corrected maths answer is blocked after an unreadable one (Devin).
- **IEP progress:** S1, the count of independent completions beside an IEP goal is wrong both ways (Devin).
- **Family checkout:** S3 to S6, the reserved discount code.
- **The staff support console and the help center:** S2, S7, S8, F1 to F5, F7, L1 to L4 and the eight D22 rules.
- **The next production deploy:** S9. Migration `0513`'s backfill touches every ticket, so one ticket whose user is under an erasure fence makes the fence refuse the write and every pending migration rolls back. It must be fixed before production applies `0513` (Devin).
- **Sign-in:** R1, R3 and R4 are fixed in pull request #607, which is open.

## 3. Owner gates that block building the new screens

| Gate | What it is | Where it is | What an answer unlocks |
| --- | --- | --- | --- |
| G1 | The D15 gate | `one-product/gate/index.html` (on `main`); the 30 choices in `one-product/BRIEF.md` section 8. Choices 14 to 17 were answered on 14 Dec. Choices 1 to 13 and 28 to 30 are open; 18 to 27 need counsel or a clinical lead. The lead's log of 14 Dec: "Phase B stays closed until the answers are recorded in DECISIONS D15" | D15 Phase B: the access frame, family and educator workspaces, the IEP and assessments, the public site and documents, each behind its own switch |
| G2 | The D14 questions left open | lead-status, "D14", "Open with the owner". Four questions: sponsor roles and admission (Devin's proposal, `admin-dashboards/data-inventory.md` sections 7.3 and 7.4), reading twice (finding 7e), the timing of learner names leaving the homes, and what the sponsor privacy rule costs a sponsor | The sponsor console. It shares `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` with the district and school consoles |
| G3 | The platform console | D14 choice 4 (decided: the control plane stays unset); `apps/platform-admin/CONTROL_PLANE.md` | Whether "every switch on" includes the control plane. If yes: finishing B1 to B10 and the owners' verifications it lists. If no: the rebuilt home in today's shell, and the control plane retired or left for later |
| G4 | The D17 gate | `aivo-focus/gate/index.html` (on `main`); 15 choices and 14a; choice 10 needs a clinical or safety lead | Focus Phase B. Needed only if Focus surfaces are in the cutover |
| G5 | The D20 gate | DECISIONS D20 holds no answer, yet proposals 1 and 3 are on `main` (the lead's log, 15 Dec). The R1 rule: no Clever or Google student keys in any environment until R1 is fixed and deployed | Recording the answer that covers what is already built, or stopping it |
| G6 | Legal and clinical | D3 (AAC licence), D4 (crisis resources), D15 choices 18 to 27, D17 choice 10, D22 item 8 (supports in a tutor session with no approved profile). `one-product/questions-for-counsel.md` holds the D15 questions | The parts of the learner and IEP screens that depend on each answer |
| G7 | Gate B (D7) | Rule 11: a migration, new route or contract change needs its own approval | Each Phase B item that needs one. The badge revocation store (Note 1 on #603) is one |

## 4. The release path

A switch reaches production only in a reviewed pull request that has passed staging with that switch on (D21, Step 6). Today:

- **Staging cannot certify `main`.** `lesson.servable` finds no reviewed lesson for `ccss-math.4.MD.B.4`: run 1300 failed twice and run 1301 once. Run 1302, on the #604 merge, was in progress at 21:04 UTC. Every candidate draft was refused by the math check or the red-team review. With Devin since 15 Dec; no fix is on `main` or the integration branch.
- **Fixture leases:**
  - a cancelled Mobile E2E device job can still take a lease after its release step (run 1300's first attempt). The lead's workflow fix is not built, and "take over a lease whose run has ended" needs the owner;
  - the `pr` fixture family is not on staging.
- **Production:**
  - run 126 rolled `7eaba0228` out, then failed at the host-routing smoke. The record shows no Service Auth policy for the admin host in Cloudflare Access;
  - `media-worker` is HELD;
  - Database Migrations run 472 has been queued since 7 Dec, and the post-rollout verdict counts it as a pending production change;
  - the `production` environment did not pause run 125 for approval, so starting the workflow is the approval.
- **No check has run with any switch on, on any head** (the lead's report, 15 Dec).

## 5. Not checked

- Whether Devin's D14 builders (step 3) and routes (step 2) are complete on `main`; the record of 14 Dec has some routes delivered and not accepted.
- The latest state of each D11 remediation item.
- Whether the D15 gate page still matches `main` after #604.
- The mounted flag maps and tenant overrides on the clusters.
