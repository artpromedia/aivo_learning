# Role review: parents, caregivers and families (web and phone)

Read at `5acd13a7` with `AIVO_FEATURE_ONE_PRODUCT_FAMILY`, `_ACCESS`, `_IEP`, `AIVO_AUTH_ENTRY_V2` and `AIVO_FEATURE_ADULT_EXPERIENCE_V2` assumed on. The phone has no family switch: `oneProductFamily` appears nowhere in `apps/mobile`. The lead re-read FAM-01, FAM-02 and FAM-05 and confirms them, and captured the parent and caregiver homes locally (`../evidence/roles/`).

Not read: sign-in details; phone `AccountEntry`, `AccountInvitation`, `WelcomeAccept`, `preparation/**`, `IepCreate`, `IepImport`; Focus, holiday, co-learning, portfolio, calendar, sessions, resources, redeem and edit-learner screens; `NotificationsView` and `ParentIepReview` beyond the lines cited.

## Journey map

| Step | Route | Top component | Shell |
| --- | --- | --- | --- |
| Sign up | `/signup` → `/signin?intent=signup` (`app/(auth)/signup/page.tsx:20-27`) | sign-in | `AccessFrame` |
| Consent | `/welcome` → `/parent/home` (`WelcomeScreen.tsx:42`) | `WelcomeScreen` | `AccessFrame` |
| Empty home | `/parent/home` | `AdultWorkspaceEntry` (`home/page.tsx:58`), then `RoleHomeShell` + `EmptyState` (`ParentHomeV2.tsx:139-153`) | `ParentWorkspace` |
| Add a child, plan, assessment | `/onboarding/learner/new`, `/plan`, `/assessment` | `PlanStep`, assessment runner | `SetupFrame` |
| Invite during setup | `/onboarding/contributors` | its own form | `SetupFrame` |
| Record, baseline, review, build | `/official-record`, `/baseline-adaptive`, `/brain-review`, `/brain-build` | `IepIngestionFlow`, `AdaptiveBaselineRunner`, `BrainCloneWatch` | `SetupFrame` |
| PIN, first lesson | `/create-pin`, `/pin-gate` | `PinGate` | `SetupFrame` |
| First-run home | `/parent/home` | `FirstRunChecklist` in `RoleHomeShell` (`ParentHomeV2.tsx:1176`) | `ParentWorkspace` |
| Invite after setup | `/parent/learners/:id/team` → `/adult-workspace?screen=AC1` | `AdultScreen` | the retired workspace |
| Returning home | `/parent/home` | `FamilyHome` (`ParentHomeV2.tsx:456-486`) | `ParentWorkspace` |
| Progress | `/parent/progress`, `/parent/learners/:id/progress` or `/family/:id/progress` | three different screens | `ParentWorkspace` or `FamilyPlanWorkspace` |
| Plan | `/parent/learners/:id/iep` → `/family/:id/iep` with the cutover | `ParentIepReview` or `FamilyIepCanonical` | learner tabs or `FamilyPlanWorkspace` |
| Plan sub-pages | `/learners/:id/iep/**` | `LivingIEP`, `IepIngestionFlow` | `RoleAppShell` (old sidebar) |
| Messages | `/parent/messages`, `/parent/notifications` | `MessagesView`, `NotificationsView` | `ParentWorkspace` |
| Billing, settings | `/parent/billing`, `/parent/settings`, `/account/security` | `HouseholdBillingCenter`, `SettingsView` | `ParentWorkspace`; security uses `AppShell` |
| Caregiver invite | `/invite/[token]` or `/accept-invite` | `AccessInvitation`, or the retired workspace | `AccessFrame` or retired workspace |
| Caregiver home | `/caregiver` | two `AdultWorkspaceEntry` links, then `CaregiverHomeV2` | `CaregiverWorkspace` |
| Phone | parent tabs Home, Progress, IEP, Messages + More (10 items); caregiver tab 3 is Assignments (`packages/nav-registry/src/registry.ts:125-230,434`); onboarding "Step x of 8" | | native |

## What the family screens are built from

- **Shells:** a parent meets five (`ParentWorkspace`, `FamilyPlanWorkspace`, `SetupFrame`, `RoleAppShell` in the IEP workspace, the retired `AdultScreen`). `FamilyPlanWorkspace` uses `div#main` instead of `<main>` and turns the language control into a link (`FamilyWorkspace.tsx:112-118,174`).
- **Page frames:** `ParentPageSurface`, `CarePage` (shared with therapists) and `FamilyPageHeader`; about 25 different `<h1>` class strings from 20 to 38 px; learner pages render two `<h1>`s (`learners/[id]/layout.tsx:99` and `page.tsx:72`).
- **Buttons:** at least seven (`Button` 111 uses, `HomePrimaryAction` 10, `careButtonClass` at 36 to 40 px, FamilyHome `.action`, `aivo-access-primary` 23, the workspace `.button`, 370 raw `<button>` and 122 inline `bg-action` strings).
- **Cards:** 8 px (`FamilyChrome.tsx:33`), 12 px and 20 px (`FamilyHome.module.css:37`) on the same plan journey.
- **States:** `Loading` 54 files, `ErrorState` 44, `EmptyState` 33, `PartialDataState` 11, `FamilyCanonicalErrorState` 12, `CompactEmptyState` 7, `HomeSkeleton` 4, `CareState` 3, `WorkspaceState` 1.
- **Forms:** input primitives in 5 files, 17 raw `<select>`; no shared tabs.
- **Type:** `text-xs` 893, `text-sm` 950, `text-base` 119, against D15 choice 4 (16 px body).
- **Colour:** 179 hex literals and 955 raw Tailwind palette classes. `bg-primary` is violet everywhere except inside `ParentPageSurface` and `SetupFrame` (`tailwind.config.ts:117`, `tokens.css:83`). 234 focus rings draw ink, not `#1649AD`.
- **Phone:** actions use violet `C.primary`/`C.actionBg` (Billing 16 uses, CareTeam 11); the ink token `WORKSPACE.actionBg` is used 0 times in these screens.

## Findings

**FAM-01 (P0) After setup, a parent can invite a co-parent or caregiver only through the retired workspace.** The learner Team page has no invite control, only an English link "Choose this learner's account to manage their team" into the old workspace (`app/parent/learners/[learnerId]/team/page.tsx:101`); `TeamView.tsx` is imported by no route; "Care team" in the account menu goes to `/parent/team`, which redirects into the workspace (`app/parent/team/page.tsx:6`); the first-run "Invite" link ends there too (`ParentHomeV2.tsx:1324`). That workspace draws forest `#143f35` on `#f4f6f1` with `#6836aa` buttons (`components/adult-workspace/workspace.module.css:1,21`). Fix: team and invite inside the family shell, reusing the contributors form; remove every AC1 link for families.

**FAM-02 (P0) The retired workspace is still the first thing on both homes.** A new parent sees a prominent "Choose a learner workspace" above "Add a learner" (`app/parent/home/page.tsx:58-60`, `prominent` when `adultExperienceV2` is on); the caregiver home starts with two such links (`app/caregiver/page.tsx:17-20`); invitation acceptance can render it (`accept-invite/page.tsx:163-165`, `ColdInvitation.tsx:82`); the phone sends an accepted parent invite there (`apps/mobile/src/AppContext.tsx:949-950`). D15 choice 9 retired it for families. The local captures show the link as the first element on both homes.

**FAM-03 (P0) The four approved destinations hold only on the surface.** The avatar menu holds 12 to 13 more destinations and sensory radios (`FamilyWorkspace.tsx:205-219`); the learner profile has 13 to 14 tabs (Virtual Brain, Readiness, Gradebook, Curriculum, Classwork, Work, Continuity …, `LearnerTabs.tsx:9-23`); "Progress" opens three different screens depending on where you are; "Back to plan" goes to `/family/:id` while the Plan tab goes to `/family/:id/iep` (`FamilyGoalExplanation.tsx:82`). With the switch off (production today), the parent sidebar shows Home, Progress, Living IEP, Messages, Learners, Sessions, Calendar and More (local capture). Fix: one route per destination, learner tabs folded into Progress and Plan, the menu cut to Settings, Help and Sign out.

**FAM-04 (P0) Plan sub-pages drop parents into the old sidebar shell.** The IEP workspace layout always renders `RoleAppShell` (`app/(iep-workspace)/layout.tsx:26`); parents reach it through Upload, the full-document link (`ParentIepReview.tsx:445`), and `LivingIEP` with the cutover off. Fix: render `FamilyPlanWorkspace` for parents there.

**FAM-05 (P1) Streaks and one overall figure remain on adult screens (against D15 choice 11):** "{streak}-day streak" in every learner page header (`app/parent/learners/[learnerId]/layout.tsx:69-79`); "Overall mastery" on the learner overview, Learners, Reports and the learner Progress tab; on the phone a streak chip on the parent home (`ParentHome.tsx:471-479`) and a large percentage on Progress (`RoleBits.tsx:237-242`); a hard-coded "Active learning" badge for every learner (`layout.tsx:102`).

**FAM-06 (P1) Violet in several places on one screen and on buttons:** the selected nav item, "AI proposal" and "AI summary" labels and striped bars on FamilyHome (`FamilyHome.module.css:71-72,145`); violet buttons and markers in `LearnerDetailsCard.tsx:48`, `ParentHomeV2.tsx:1273-1274`, `CaregiverHomeV2.tsx:635`; violet phone actions (`CareTeam.tsx:219`). Fix: map `primary` to ink inside the workspace theme; `WORKSPACE.actionBg` on the phone.

**FAM-07 (P1) Focus rings are ink, not `#1649AD`** (`ParentPageSurface.module.css:2,37-41`; `CarePage.tsx:29,202`; `HomePrimaryAction.tsx:8`), and red in `ConsentBindingChrome.tsx:246`.

**FAM-08 (P1) The next action on each home is unclear.** "Open learning for {name}", the action most parents want, is an underlined link while tasks are filled buttons (`FamilyHome.tsx:235-237`); "Weekly support details are unavailable." shows on every home (`FamilyHome.tsx:292`); empty copy reads like system output ("No decisions in the tasks returned."); the AI consent card sits on top of every page until answered, with 40 px buttons (`ThirdPartyAiConsentPrompt.tsx:101-110`); the empty, first-run and caregiver homes use the older `RoleHomeShell`, and the first-run card mixes three action styles (`ParentHomeV2.tsx:1281-1330`).

**FAM-09 (P1) Onboarding is long:** about 12 screens and a 17-section assessment before the first lesson; the web stepper shows 5 stages (`SetupFrame.tsx:60`), the phone 8 steps.

**FAM-10 (P1) Jargon a parent should not have to learn:** one concept under four names ("Virtual Brain", "Main Brain", "Brain Clone", "learning profile"); "baseline" in 41 strings; "canonical learning-profile version"; designer notes shown to parents ("Provenance chips and the closing promise", "All {count} tutors gather around the one brain", `BrainCloneStory.tsx:618`); "Inbox scope".

**FAM-11 (P1) English in code:** `team/page.tsx:101`, `family/[id]/iep/page.tsx:15-18`, "Back to IEP overview" (`GoalProgressDetail.tsx:398`), report exports (`CaregiverViews.tsx:490-505`, `ReportsView.tsx:140`).

**FAM-12 (P1) Messages at 390 px** stacks four controls before the first message (learner select, Messages/Notifications, a 30 px child/household toggle, All/Unread/Archived), each with a different selected state (`MessagesView.tsx:240-293`); a hard-coded "↑ 18%" highlights card appears in any thread with id `tutor` (`MessagesView.tsx:1029,1205-1225`).

**FAM-13 (P1) The learner switcher is drawn several ways, sometimes twice on one screen** (native select in the shell, `FamilyWorkspace.tsx:252,337`; a second switcher on the first-run and caregiver homes, `ParentHomeV2.tsx:348`, `CaregiverHomeV2.tsx:177,520`; chips on the phone).

**FAM-14 (P1) Billing looks like another product:** its own container, a 20 px title, an amber pill and a dashed pill button, rainbow avatars including the brand violet (`HouseholdBillingCenter.tsx:28,165,190,452`); Billing is also a Settings tab.

**FAM-15 (P1) "Accessibility" in the menu opens the Account tab**, because `?tab=accessibility` does not exist (`FamilyWorkspace.tsx:208`; `SettingsView.tsx:52,73`).

**FAM-16 (P1) Consent and signature screens use hard-coded colours** (`FamilySignature.tsx:448-489`; `ConsentBindingChrome.tsx:100-253`), an old warm-brown selected border (`FamilyConsentDecline.tsx:178`), and 12 px errors with raw codes in monospace (`FamilySignature.tsx:457`).

**FAM-17 (P2)** Nested `<main>` on `brain-clone-watch/page.tsx:14` and `brain-profile/[domain]/page.tsx:62`.

**FAM-18 (P2)** `EmptyState` puts the Cloud Coach mascot on adult screens and uses an `<h4>` title (`EmptyState.tsx:19,38`); `FamilyProgress` stacks two full error cards.

**FAM-19 (P2)** The official-record page still declares `font-rounded` with a violet gradient (`official-record/page.tsx:103`); the learner header puts a pill button beside a rounded one (`layout.tsx:110-124`).
