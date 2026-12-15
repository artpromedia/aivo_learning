# Family, parent and caregiver dashboards: UX and front-end audit

Head audited: `6749aab79` on the integration branch (read only). Nothing was built or run, so every visual statement below comes from source, from committed snapshots or from the approved sample screenshots, not from a rendered page. Paths are relative to the repository root unless they start with `components/`, `app/` or `lib/`, which are under `apps/web/src/`.

## 1. Summary

A parent can meet at least five different home or dashboard designs on web and two on mobile. These sit inside four different chrome variants: ParentShell with ParentTopbar, RoleAppShell with the generic Topbar, AdultScreen's own forest-green frame, and no chrome at all on `/family/**` and `/profile-review`. The family IEP lives outside the parent shell. When the tenant is cut over, the parent's own "IEP" navigation item redirects there (`app/parent/learners/[learnerId]/iep/page.tsx:16`), so the parent loses the logo, the navigation and the learner switcher in one click.

The token work from CX2-1 means token classes now render the D1 palette. Raw hex, the Tailwind default palette (727 uses in `components/parent` alone), `ring-primary` (violet focus) and local `--focus-ring-color: var(--action-bg)` overrides (ink focus) do not. The adult workspace still ships the old forest and sage theme in hard-coded CSS. CX3-2, which moves parent web onto the primitives, has not started. Neither CI guard (raw colours, official logo) covers any parent, caregiver or family file.

Beyond the visual layer, there are honesty problems in the numbers parents see:
- The home "With support" bar is cumulative and includes independent work.
- Failed reads render as "0", "no goals", "no reports" or "add a learner".
- The progress screen never shows its source time.
- No screen separates did it alone, with a prompt and shown how, which the V2 prototype requires.
- The downloadable report is built in the browser in English and cannot print non-Latin text.

D12 is not done on parent screens. The brain profile animates all 14 tutor avatars with the caption "All {count} tutors read the same Brain". The upgrade page says "Premium unlocks all 14 tutors". The home and sessions screens name the tutor character.

What is good and must stay:
- One registry-driven navigation shared with mobile.
- The shared home contract and its honest degraded states.
- Complete key parity across all ten locales.
- The official logo in the main shells and the mobile header.
- Mobile styling taken from tokens.
- Primitives that already meet D1.

## 2. Inventory

Legend for the "theme/tokens" column:
- "Token" means the surface mostly uses token classes (`bg-canvas`, `text-ink`, `bg-action`, `family-editorial-*` aliases), which now resolve to D1.
- "Mixed" means token classes plus default-palette or arbitrary hex classes.
- "Old" means hard-coded colours from the retired warm or forest themes.

| Route or screen | Purpose | Theme/tokens | Logo | Primitives or ad hoc | States covered | i18n | Mobile equivalent |
|---|---|---|---|---|---|---|---|
| Parent chrome: ParentShell, ParentTopbar, ResponsiveNavigation (all `/parent/**`) | Shell, learner switcher, account menu | Token, `theme-workspace` (`components/parent/ParentShell.tsx:55`). Pink-500 badges (`components/shell/navPrimitives.tsx:130,137`, `components/parent/ParentTopbar.tsx:137`). Focus `ring-primary` = violet (`ParentTopbar.tsx:21,25,65,179`) | Official AivoLogo: sidebar at 1024 px and up, rail from 834 to 1023 px, topbar below 834 px (`ParentTopbar.tsx:60`). Hidden when the sidebar is collapsed (`DesktopSidebar.tsx:77-79`) | Ad hoc buttons. Popover is shared | Learner switch, unread counts | Catalog keys complete. Physical `pl-`, `pr-`, `-right-` classes (`ParentTopbar.tsx:65,137`) | Adult header with AivoWordmark (`apps/mobile/App.tsx:585-596`) plus registry tabs |
| `/parent/home` (ParentHomeV2, 1383 lines) | Daily overview | Mixed. Violet in at least 6 places (lines 473, 807-808, 813, 898, 977, 993, 1213-1214). Emerald lesson pill (454) | From the shell | Shared home framework (RoleHomeShell, PriorityInbox). Many raw buttons | Loading, error, empty, first run, degraded metrics (1345-1351), "not measured" goals (972-980) | Catalog. Tutor names via `tTutors` (204, 454-458) | `apps/mobile/src/screens/ParentHome.tsx` (same contract) |
| `/parent/learners/[id]` overview | Per-learner KPIs and tabs | Mixed (`page.tsx:53-58`: teal-700, sky-700, blue-600) | Shell | Ad hoc KPI grid. 13 tabs (`LearnerTabs.tsx:10-22`) | Loading and error for mastery and IEP only. Lessons and team show 0 on failure | Catalog | `screens/LearnerDetail.tsx` |
| `/parent/learners/[id]/brain-profile` | Learner profile story | Mixed (brain-clone: 56 hex, 107 palette) | Shell | Ad hoc animation (`BrainCloneStory.tsx:351`) | Not fully checked | Catalog. The caption names 14 tutors (`apps/web/messages/en.json:3428`) | `screens/ParentBrainProfile.tsx` |
| `/parent/progress` (ProgressView) | Mastery by subject | Old: `#203E36` default (`ProgressView.tsx:86`), cream track `#F1ECE2` (93). Math and science share `#166534` (19) | Shell | Ad hoc bars, no table | Loading only. An error falls to "add learner" (`app/parent/progress/page.tsx:24-35`) | One English literal (`ProgressView.tsx:62`) | `screens/GuardianProgress.tsx` (mastery grid) |
| `/parent/reports` (ReportsView) plus PDF | Reports and download | Mixed (20 palette uses) | Shell. None in the PDF | Ad hoc | Not fully checked | Screen uses the catalog. PDF body is English (`ReportsView.tsx:101-160`). PDF font is WinAnsi (`lib/download.ts:158`) | `screens/ParentReports.tsx` (not compared) |
| `/parent/sessions` (SessionsView) | Lessons queue and history | Mixed. LessonShellSummaryCard has 38 palette uses | Shell | Ad hoc | Ready, empty (not fully checked) | English "Time", "Focus", "Provider" (227, 231, 235) | `screens/ParentSessions.tsx` (tutor name at line 204) |
| `/parent/messages` (MessagesView, 1226 lines) | Messaging | Mixed | Shell | No primitives | Not checked | Catalog | `screens/Messages.tsx` |
| `/parent/notifications` (NotificationsView, 839 lines) | Notifications | Mixed | Shell | Ad hoc | Not checked | Catalog | `screens/ParentNotifications.tsx` |
| `/parent/settings` (SettingsView) | Account, notifications, privacy, billing, team, security | Mixed (33 palette uses) | Shell | Raw tab buttons, plus Toast, Modal, Input | Partial | English literals (715, 821, 892, 985, 1513, 1533). No accessibility tab (51, 56-58) | `screens/Settings.tsx` |
| `/parent/privacy` (PrivacyView) | Privacy hub | Mixed | Shell | Ad hoc | Static | Catalog. Policy versions live only in the catalog | `screens/Privacy.tsx` |
| `/parent/calendar` | Schedule | Hex event colours, including old forest `#203E36` (`CalendarView.tsx:21-24`) | Shell | Ad hoc | Not checked | Catalog. "Online with Aivo Tutor" | `screens/ParentCalendar.tsx` |
| `/parent/billing/upgrade` (LearnerPlanManager) | Plan change | Mixed | Shell | Ad hoc | Not checked | English "Upgrade options" and "Premium unlocks all 14 tutors" (247-250). Price formatted as `$` (257) | `screens/Billing.tsx` |
| `/parent/team` | Care team | Redirects to the adult workspace. TeamView (934 lines) has no importer | Changes to AdultScreen's | n/a | n/a | n/a | `screens/CareTeam.tsx` |
| `/family/[id]` home (FamilyChrome) | Canonical family IEP home | Token WarmCard. amber at `FamilyChrome.tsx:253`. Ink focus (91) | None: `app/family` has no layout | 0 of 17 files import primitives. 30 raw buttons | Error, not-enabled, freshness | English in error states (161-162, 175-184, 202-203), freshness meta (237-255) and download badge (276-288) | None (W5 home has no mobile twin) |
| `/family/[id]/iep` (FamilyIepCanonical) | Family IEP view | Mixed. Hex pill (75) | None | Ad hoc | Empty states at 334, 379, 394, 475, 524 | 13 English literals, for example "Your child's IEP" (173, 282). Typed brand line (484) | `screens/ParentIepReviewCanonical.tsx` (routeParity.ts:214) |
| `/family/[id]/signature`, `consent`, `consent/decline`, `request`, `requests`, `meetings/next`, `transition`, `recommendations` | IEP actions | Raw hex status colours (`FamilySignature.tsx:448-489`, `ConsentBindingChrome.tsx:100-253`) | None | Ad hoc | Permission gate uses hard-coded English | English consent-kind labels (`FamilyConsentDecline.tsx:54-59`) | `screens/ParentIepFamilyActions.tsx` |
| `/learners/[id]/iep/**` (iep-workspace group) | IEP ingestion and authoring, open to parent (`lib/iep/workspaceAccess.ts:22`) | iep-canonical: 347 hex, 211 palette | Typed area label above 480 px; logo only below 480 px (`components/shell/Topbar.tsx:62`) | 0 of 38 files import primitives. 82 raw buttons | Not checked | Not checked | `screens/IepImport.tsx`, `screens/IepLivingCanonical.tsx` (not compared) |
| `/adult-workspace` (AdultScreen) | Cross-role adult workspace, including the parent P1 and P2 home | Old forest theme, 27 lines and 43 hex values (`workspace.module.css:1,7,13,20,21,34`) | Official logo (`AdultScreen.tsx:109,112`) | Own CSS module, no primitives | Loading | Nav and chrome are English literals (`AdultScreen.tsx:70-85`, 46, 54, 108-127) | `apps/mobile/src/adultJourney/AdultJourneyWorkspace.tsx` (token-styled) |
| `/caregiver` home (CaregiverHomeV2 in RoleAppShell) | Caregiver overview | Token plus 18 palette uses in `app/caregiver` | Topbar logo below 480 px only; rail and sidebar from 834 px. None from 480 to 833 px | Shared home framework | Home framework states | Catalog | `screens/CaregiverHome.tsx` |
| `/caregiver` goals, reports (CaregiverViews) | Goals and reports | Mixed | As above | Ad hoc | Loading and empty only. A failure renders empty (355-361, 494-498) | Client PDF in English (473-490) | `screens/CaregiverIepAdvisory.tsx`, `screens/RoleReports.tsx` (not compared) |
| `/caregiver/settings` | Profile and access | Mixed | As above | Raw buttons | Basic | Catalog. No accessibility section | `screens/Settings.tsx` |
| `/profile-review/[id]` | Profile review before release | 15 hex, 26 palette uses | None | Ad hoc | Partial | English fallback and status text. Hex badges with English labels (`ProfileReviewClient.tsx:39-47`) | Not found |

**Raw hex and default palette per folder.** Counted on this head over non-test `.ts`, `.tsx` and `.css` files. Hex is `#rgb` or `#rrggbb` occurrences. Palette is Tailwind default colour classes (for example `text-sky-700`).

| Folder (`apps/web/src/`) | Files | Hex occurrences | Files with hex | Default-palette classes | TSX files importing primitives | Raw `<button>` | `<Button>` |
|---|---|---|---|---|---|---|---|
| app/parent | 57 | 2 | 1 | 78 | 9 of 56 | 9 | 9 |
| app/caregiver | 18 | 0 | 0 | 18 | 0 of 18 | 2 | 0 |
| app/family | 16 | 0 | 0 | 0 | 0 of 16 | 0 | 0 |
| app/profile-review | 2 | 15 | 1 | 26 | not counted | | |
| components/parent | 110 | 57 | 15 | 727 | 35 of 98 | 189 | 94 |
| components/caregiver | 7 | 0 | 0 | 22 | 3 of 7 | 8 | 0 |
| components/family-iep | 22 | 49 | 5 | 77 | 0 of 17 | 30 | 0 |
| components/iep-canonical | 41 | 347 | 16 | 211 | 0 of 38 | 82 | 0 |
| components/adult-workspace | 9 | 43 | 1 | 0 | 0 of 5 | 4 | 0 |
| components/home | 15 | 0 | 0 | 11 | 0 of 9 | 8 | 0 |
| components/brain-clone | 27 | 56 | 6 | 107 | not counted | | |
| components/shell | 17 | 0 | 0 | 4 | 4 of 15 | 20 | 0 |

Mobile:
- The mobile adult screens (`screens/Parent*.tsx`, `Caregiver*.tsx`, `GuardianProgress.tsx`, `CareTeam.tsx`, `Billing.tsx`, `adultJourney/*.tsx`) contain 3 hex values, all `#fff`.
- `apps/mobile/src/theme.ts` takes everything from NATIVE_TOKENS.

## 3. Findings

### FA-1. A parent meets at least five home designs inside four kinds of chrome (P1)

**What is wrong.** There is no single "family home".

Web homes:
1. ParentHomeV2 at `/parent/home`.
2. The W5 FamilyHome at `/family/[id]`, with no chrome.
3. The adult-workspace P1/P2 home, in the forest theme, defined at `packages/adult-journeys/src/workspaces.ts:353`.
4. The learner overview KPI grid at `/parent/learners/[id]`.
5. Summary pages (this-week FamilyAdaptiveOverview, digest).

Mobile has ParentHome plus the native AdultJourneyWorkspace. A caregiver gets CaregiverHomeV2 plus the adult workspace.

Chrome variants:
- ParentShell with ParentTopbar.
- RoleAppShell with the generic Topbar (in `/learners/[id]/iep/**`, which parents may enter per `lib/iep/workspaceAccess.ts:22`).
- AdultScreen's own frame.
- None on `/family/**` and `/profile-review`.

Overlaps:
- IEP: `/parent/learners/[id]/iep` and `/family/[id]/iep` each redirect to the other depending on `iep_canonical_cutover`.
- Reports: `/parent/reports` and `/family/[id]/reports`.
- Progress: `/parent/progress`, `/parent/learners/[id]/progress` and `/family/[id]/progress`.
- Consent: data consent at `/parent/privacy/consent`, IEP consent at `/family/[id]/consent`.
- Team: the Settings Team tab, `/parent/learners/[id]/team`, and `/parent/team`, which goes to the adult workspace.
- Billing: the Settings billing tab, `/parent/billing`, `/parent/billing/upgrade` and adult workspace B1.

**Evidence.**
- `app/parent/home/page.tsx:58`
- `app/family/page.tsx` (redirects to `/parent/home`)
- `app/parent/learners/[learnerId]/iep/page.tsx:16`
- `app/family/[learnerId]/iep/page.tsx:23`
- `components/shell/Topbar.tsx:36-37,61-64`
- `components/parent/views/ReportsView.tsx:379,385` (links into `/family/[id]`)

**Who it affects.** Every parent, most of all those who rely on predictable layout (many of Aivo's caregivers are neurodiverse themselves or are under load).

**Fix direction.** One family shell and one home, defined in section 5. Each overlapping topic gets exactly one canonical route. The others become server redirects that keep the shell.

**Lane.** lead (route and destination decision), then Codex.

### FA-2. The family IEP and all `/family/**` pages have no shell, logo, navigation or learner switcher (P1)

**What is wrong.** `apps/web/src/app/family/` has no `layout.tsx`. When a tenant is cut over, the parent's "IEP" destination leaves ParentShell. The committed W5 snapshot `e2e/tests/ui/aivo-redesign-w5-a11y.ui.spec.ts-snapshots/w5-family-home-notenabled-1440-ui-chromium-linux.png` shows the old warm theme (cream page, forest ink), the title "Your child's IEP", no logo and no navigation.

That snapshot covers only the not-enabled state and runs only with `E2E_VISUAL=1` (spec lines 75-115). It is therefore not a gate, and its warm look predates CX2-1. Whether the live page now renders the D1 palette through the aliased tokens was not verified, because nothing was built. The missing chrome follows from the route tree regardless.

**Evidence.**
- `app/parent/learners/[learnerId]/iep/page.tsx:16`
- `components/family-iep/home/FamilyChrome.tsx:91`
- `FamilyIepWorkspace.tsx:25` (sends parents on to `/learners/${id}/iep/ingestion`, a third chrome)

**Who it affects.** Parents in cut-over tenants. Their only way back is the browser back button.

**Fix direction.** Render the family IEP inside the family shell, for example as `/parent/learners/[id]/iep` with the canonical component, or add a `family/layout.tsx` that mounts ParentShell. Then delete the ping-pong redirects.

**Lane.** Codex (layout), lead (cutover flag behaviour).

### FA-3. The adult workspace is in the retired forest theme, its chrome is English-only, and it is linked whatever the flag says (P1)

**What is wrong.** `workspace.module.css` hard-codes the old palette:
- `.frame { color: #143f35; background: #f4f6f1 }` (line 1)
- hero `#d9e9d5` (13)
- primary button `#6836aa` (21)
- focus outline `3px solid #55278b` (34)

None of these is a D1 value. The nav labels "Overview", "My roster", "Household billing", "Learner plan" and others are literals (`AdultScreen.tsx:70-85`), as are "Skip to workspace", "Workspace navigation" and "Loading workspace…" (46, 54, 108-127).

The parent home always renders the entry link. `adultExperienceV2` only changes emphasis (`app/parent/home/page.tsx:58`), and the flag is `"false"` in `infra/k8s/web/base/feature-flags-configmap.yaml:204`. `/parent/team` redirects into it. The caregiver home has two entry links. `/adult-workspace` has no flag check.

**Who it affects.** Parents and caregivers in all nine non-English locales, and anyone who follows the team link.

**Fix direction.** Owner decision (see open questions). Either retire it for families, or restyle it on tokens and primitives and move its labels into `adultWorkspace.*` keys. Until then, gate the entry link on the flag.

**Lane.** lead (flag gate), Codex (restyle).

### FA-4. The home "With support" bar is cumulative, so it overstates how much support the learner needed (P0)

**What is wrong.** The home splits mastery into "On their own" and "With support" (en `parent.home.story.onOwn` / `withSupport`). The second figure is computed as:

```
withSupportPct: Math.round(((independent + withSupport) / assessed) * 100)
```

That includes independent mastery. A learner with 50% mastered alone and 10% with support is shown as 50% "On their own" and 60% "With support". The two bars sit side by side as if they were separate categories. There is no time window, no source line and no table. The bars use teal and violet.

The V2 prototype (`components.csv`) requires did it alone, with a prompt and shown how to stay separate, every chart to have a sentence and a table, and missing signals never to mean the learner is fine.

**Evidence.**
- `components/parent/ParentHomeV2.tsx:751-764` (computation at 763)
- `ParentHomeV2.tsx:795-808` (bars)

**Who it affects.** Parents who bring these numbers to IEP meetings.

**Fix direction.** Show disjoint counts (alone, prompted, shown how, not yet assessed), with a one-sentence summary, a data table, the time window and a source line. If the service only has two levels, label them truthfully and do not imply a third.

**Lane.** Devin (field semantics and window), then Codex.

### FA-5. Failed reads render as zero, empty or "add a learner" (P0)

**What is wrong.**
- `/parent/progress` handles only `loading`. A failed roster read falls through to the "add a learner" empty state (`app/parent/progress/page.tsx:24-35`).
- The learner overview shows `lessons.data?.length ?? 0` and `team.data?.length ?? 0` when those reads fail (`app/parent/learners/[learnerId]/page.tsx:53-58`).
- `listLessonRuns` uses `degradeSetupToEmpty`, and SERVICE_UNREACHABLE is a degrade code, so an unreachable service becomes a successful empty list (`lib/api/index.ts:797, 957-967`).
- The label "Lessons (30d)" has no 30-day filter in the client. Whether the server applies one was not verified.
- Caregiver Goals and Reports treat any non-loading state with no data as "no goals" / "no reports" (`components/caregiver/CaregiverViews.tsx:355-361, 494-498`).

**Who it affects.** Parents and caregivers, who are told there are no goals, no lessons or no learners when the truth is "we could not load this". This breaks the V2 rule that missing signals never mean the learner is fine.

**Fix direction.** Every family read distinguishes loading, error or unavailable, empty and ready. Error shows the shared unavailable state with a retry. Stop degrading unreachable services to empty for family surfaces.

**Lane.** Devin (degrade policy), Codex (states).

### FA-6. The downloadable family report is English-only and cannot print non-Latin text (P1)

**What is wrong.** Two client-side builders write the report PDF body in hard-coded English:
- `ReportsView.tsx:101-160`, for example "Snapshot version" (120), "Overall mastery" (138), "Recent lessons:" (157).
- `CaregiverViews.tsx:473-490`.

`lib/download.ts` embeds Type1 Helvetica with WinAnsiEncoding (158). `toPdfSafeText` (59-87):
- strips accents after NFKD (66), so "José" becomes "Jose";
- writes every character above U+00FF as the literal text `\uXXXX` (84).

So Arabic, Hindi, Chinese, Japanese and Korean learner names and lesson titles cannot appear. The output was not rendered, so the exact glyphs a reader shows were not verified. The footer "Page X of Y" is English (174), and the filename strips non-ASCII (`ReportsView.tsx:501`).

**Who it affects.** Families in ar, hi, zh, ja and ko, and every non-English family, since the body is English.

**Fix direction.** Generate the report on the server from the approved progress-report design, with localized strings and an embedded Unicode font that covers all ten locales, including right-to-left layout for Arabic.

**Lane.** Devin (service), Codex (layout). The font licence is an owner question.

### FA-7. D12 is not done: parents still see tutor characters and "14 tutors" (P1)

**What is wrong.** The owner answered "subject names only". Remaining places:

Web:
- `BrainCloneStory.tsx:351` maps every entry of `STORY_TUTORS` (the whole tutor registry) into an animated ring. Its caption is "All {count} tutors read the same Brain" (`apps/web/messages/en.json:3428`). It is mounted on `/parent/learners/[id]/brain-profile`.
- `LearnerPlanManager.tsx:249`: "Premium unlocks all 14 tutors, including Speech and…" (hard-coded English).
- `ParentHomeV2.tsx:454-458`: "{subject} with {tutor}" via `tTutors(activeRun.tutorId)`.
- SessionsView builds a tutor name by capitalising the id (line 67, readyBody at 100).
- TutorMemoriesClient (45-48).
- Catalog strings: `parent.calendar.onlineWith` "Online with Aivo Tutor", `parent.home.nextSessionMeta` "AI lesson with {tutor}", `parent.lessonSummary.finished`, `parent.sessionReview.timelineTitle` "What {tutor} did", `parentAdaptive.overview.choices.item` "{name} chose to work with {tutor}" (FamilyAdaptiveOverview.tsx:335), `parent.learnerProfile.overview.persona`.

Mobile:
- `screens/ParentSessions.tsx:204` (capitalised tutor id).
- `screens/ParentHome.tsx:635-636` (pill) and 547 ("What tutors remember").
- `screens/LearnerDetail.tsx:874` and `screens/ParentBrainProfile.tsx:491` (tutor persona).

**Who it affects.** All parents. The pricing copy is also a commercial claim.

**Fix direction.** Replace with subject wording ("Maths lesson in progress"). Drop the 14-avatar ring. Rewrite plan copy around subjects. The Cloud Coach is the only character, and a tutor name appears only in homework help.

**Lane.** Codex (copy and visuals), lead (pricing copy sign-off).

### FA-8. Focus is not the approved `#1649AD` on most family surfaces (P1)

**What is wrong.**
- `ParentPageSurface.module.css:2` sets `--focus-ring-color: var(--action-bg)`, and lines 32-35 draw `outline: 2px solid var(--action-bg)` on every focusable element. Under `theme-workspace` the action colour is ink, so every parent inner page has an ink outline, 2 px instead of 3 px.
- FamilyChrome does the same (`FamilyChrome.tsx:91`).
- `ring-primary` (violet) appears 74 times in scope, including the topbar (`ParentTopbar.tsx:21,25,65,179`).
- The adult workspace uses `#55278b` (`workspace.module.css:34`).
- Primitives already do it right (`Primitives.module.css:79-85`).

**Who it affects.** Keyboard and switch users. An ink outline beside ink primary buttons is hard to see.

**Fix direction.** Remove the local overrides and use `--focus-ring-color` (which defaults to `--access-focus`). Replace `ring-primary` and `outline-action` focus classes with the focus token.

**Lane.** Codex. Antigravity to verify with keyboard.

### FA-9. Unread badges and the freshness badge fail text contrast (P1)

**What is wrong.**
- White 12 px text on `bg-pink-500` (computed 3.53:1) in:
  - `navPrimitives.tsx:130,137`
  - `DesktopSidebar.tsx:181`
  - `ParentTopbar.tsx:137`
- DataFreshnessBadge uses 12 px `text-emerald-600` (3.77:1) and `text-amber-600` (3.19:1) on white (`components/home/DataFreshnessBadge.tsx:42-56`).
- It also pulses a dot for live data (55), against the V2 `motion: "none"`.

**Who it affects.** Low-vision parents. These are the "you have something to read" and "this data is stale" signals.

**Fix direction.** Use the D1 status tokens at 4.5:1 or better. Badge count text at least 12 px bold on a dark fill, or use ink. Remove the pulse, or honour reduced motion and V2 "none".

**Lane.** Codex.

### FA-10. "Accessibility settings" leads nowhere for parents and caregivers (P1)

**What is wrong.**
- ParentTopbar (`ParentTopbar.tsx:221`) and MoreMenu (`MoreMenu.tsx:145`) link to `?tab=accessibility`.
- SettingsView only knows account, notifications, privacy, billing, team and security (`SettingsView.tsx:51`), and falls back to account (56-58). The `parent.settings.accessibility.*` strings exist but are unused.
- For a caregiver, `roleSettings` returns `/caregiver/settings` (`lib/auth/roles.ts:53-59`). CaregiverSettingsClient (140 lines) has no accessibility section and no tab handling.

**Who it affects.** Exactly the users who need display or motion settings.

**Fix direction.** Build one accessibility settings panel for adults (text size, motion, contrast, read aloud). Make both links land on it.

**Lane.** Antigravity (settings behaviour), Codex (panel).

### FA-11. Charts lack support-level breakdown, a table and a source, and the home shows a streak (P1)

**What is wrong.**
- No family screen separates alone, prompted and shown how.
- ProgressView draws coloured bars with no data table and never renders `MasteryMap.sourceAsOf` (`lib/contracts/types.ts:210`).
- The home shows a streak metric with a Flame icon (`ParentHomeV2.tsx:1354-1360`). V2 rules: "Avoid blame, urgency, streaks and comparisons between learners" (system.js:97) and "No streak, rank or loss from absence" (Reference/Visual/components.csv:39).
- The home freshness badge is given the client clock (`readAt: new Date()`, `ParentHomeV2.tsx:330`), not the time the data was computed.

**Who it affects.** Parents interpreting progress, and screen-reader users, who get no table.

**Fix direction.** Every chart gets a sentence, a table, a window and "as of" from the server. Replace the streak with a neutral "days learned this week" count, or drop it. The freshness time should come from the projection.

**Lane.** Codex (chart pattern), Devin (computedAt field).

### FA-12. Family IEP and family action pages are largely English-only (P1)

**What is wrong.** Locale catalogs have full key parity, but many strings bypass them:
- FamilyIepCanonical has 13 literals, for example "Your child's IEP" (173, 282), "Consent center" (384) and empty states (334, 379, 394, 475, 524).
- FamilyChrome error, freshness and download text (161-162, 175-184, 202-203, 237-255, 276-288).
- Every `/family/**` page gate renders hard-coded English PermissionDenied text.
- FamilyConsentDecline consent-kind labels (54-59).
- ProfileReviewClient badges (39-47).
- SettingsView literals (715, 821, 892, 985, 1513, 1533).
- SessionsView "Time", "Focus", "Provider" (227, 231, 235).
- ProgressView "no prior comparable window" (62).
- 16 locale-less `toLocale*String()` calls in scope, for example `TutorMemoriesClient.tsx:51`.
- Prices are formatted with `$` and `toFixed` (`LearnerPlanManager.tsx:257`).

**Who it affects.** Non-English families, especially in consent and signature, where comprehension is legally meaningful.

**Fix direction.** Move the literals into `familyIep.*` and `parent.*`, pass the locale to every date and number formatter, and use `Intl.NumberFormat` for currency. Add a lint rule for JSX text in these folders.

**Lane.** Codex, with lead for the lint rule.

### FA-13. Navigation is too broad: 14 destinations per role and 13 learner tabs (P1)

**What is wrong.**
- Parent has 14 registry destinations (`packages/nav-registry/src/registry.ts:124-231`). Caregiver has 14 (417-520).
- Desktop shows the first 7 plus More (`packages/nav-registry/src/index.ts:77`).
- The learner page adds 13 tabs (`LearnerTabs.tsx:10-22`).
- V2 `adult-register.json` sets `primaryDestinationsMax: 5`. The approved sample has four (Home, Progress, Decisions, Report).

**Who it affects.** All family users, and cognitively loaded caregivers most.

**Fix direction.** See section 5: four or five destinations, with the rest reached from those pages or the account menu.

**Lane.** lead (registry change, shared with mobile), Antigravity (phone tabs).

### FA-14. Primitives are barely adopted and no guard stops regressions (P1)

**What is wrong.**
- Only 35 of 98 `components/parent` files import primitives, with 189 raw `<button>` against 94 `<Button>`.
- family-iep and iep-canonical have zero primitive imports.
- Default-palette classes total 727 in `components/parent` (top: LessonShellSummaryCard 38, SettingsView 33, ReportsView 20).
- CX3-2 (`handoff-codex.md:130`) has no status in lead-status, so it has not started.
- `packages/design-tokens/scripts/check-raw-colours.mjs` lists no parent, caregiver or family file in its adopted list (11-58) and checks only hex, not default-palette classes.
- `scripts/ci/check-official-logo.mjs` checks only LEARNER_HEADERS (83-97).
- Screenshot diffs are not a gate.

**Who it affects.** Every family user, through drift. It is also the root cause of FA-8, FA-9 and FA-16.

**Fix direction.** Run CX3-2 against section 5. Add these folders to the raw-colour guard and extend it to default-palette classes. Register ParentShell, RoleAppShell's Topbar and the mobile adult header with the logo guard.

**Lane.** Codex (migration), lead (CI).

### FA-15. Logo gaps and typed brand text (D11) (P1)

**What is wrong.**
- No logo on `/family/**` or `/profile-review` (no shell).
- RoleAppShell's Topbar shows the logo only below 480 px (`components/shell/Topbar.tsx:62`). Above that it shows a typed area label, and TabletRail and DesktopSidebar take over only from 834 px. Caregivers therefore see no logo from 480 to 833 px, and the same holds for parents in the iep-workspace.
- The collapsed desktop sidebar hides the logo (`DesktopSidebar.tsx:77-79`).
- Typed brand lines: "Powered by the Aivo Adaptive Learning Engine" (`FamilyIepCanonical.tsx:484`), the uppercase "AIVO" fallback (`SessionsView.tsx:236`, `HolidayPlanClient.tsx:726`), and catalog strings `adultJourneys.account.welcome.title` "Welcome to AIVO" and `adultJourneys.invitation.notice.title`.

**Who it affects.** All family users. Brand trust matters on consent and signature pages.

**Fix direction.** One family shell with AivoLogo at every width. Show the mark when the sidebar is collapsed. Change "AIVO" to "Aivo" and remove the "Powered by" line.

**Lane.** Codex, with lead for the logo guard.

### FA-16. Old warm colours and a colour clash remain in charts and status chips (P2)

**What is wrong.**
- ProgressView: forest `#203E36` default (86) and cream track `#F1ECE2` (93). Math and science both use `#166534` (19), so they cannot be told apart.
- CalendarView: hex event colours (21-24).
- FamilySignature (448-489), ConsentBindingChrome (100-253) and ProfileReviewClient (39-47): raw hex status colours.

**Who it affects.** All users. Colour-blind users cannot separate math from science.

**Fix direction.** Use the D1 data and status tokens, and pair colour with a pattern or label.

**Lane.** Codex.

### FA-17. Targets under 44 px (P2)

**What is wrong.**
- Topbar icon buttons are `size-10`, 40 px (`ParentTopbar.tsx:25`).
- Account menu items use `py-2` with `text-sm`, about 36 px (21).
- The sidebar collapse toggle is `size-9`, 36 px (`DesktopSidebar.tsx:85`).
- SettingsView tabs use `pb-3 text-sm`, which is under 44 px going by the classes.
- Mobile sign-out is `paddingVertical: 7`, `fontSize: 12.5` (`apps/mobile/App.tsx:1231-1232`).

**Who it affects.** Users with motor difficulties, and tablet users.

**Fix direction.** Minimum 44 px for adult targets, per D1 and V2 `minimumTargetPx: 44`.

**Lane.** Antigravity (touch), Codex (web classes).

### FA-18. Body text under 16 px is the norm (P2)

**What is wrong.**
- In scope, `text-xs` (12 px) appears 1316 times and `text-sm` (14 px) 1010 times, against 122 `text-base`.
- On mobile, fontSize under 16 appears 8 times in ParentHome, 12 in CaregiverHome, 38 in Billing, 43 in ParentIepReviewCanonical, 39 in LearnerDetail, 28 in CareTeam and 27 in ParentBrainProfile.
- Some are metadata, which V2 allows at 14 px. Many are body copy, for example ParentHome lines 1028, 1033, 1053, 1077-1078 and the CaregiverHome week narrative.

**Who it affects.** Low-vision and older caregivers.

**Fix direction.** Body text at least 16 px, metadata at 14 px, no 12 px text except counts inside badges.

**Lane.** Codex (web), Antigravity (native).

### FA-19. Right-to-left risk from physical direction classes (P2)

**What is wrong.** Physical classes (`ml-`, `pl-`, `-right-`, `text-left`, `border-right`) appear:
- 101 times in components/parent
- 43 in iep-canonical
- 13 in family-iep
- 12 in app/parent
- 4 in shell

The adult workspace CSS uses `border-right`. Arabic is one of the ten locales.

**Who it affects.** Arabic-reading families.

**Fix direction.** Use logical classes (`ms-`, `ps-`, `end-`, `text-start`). The home framework already has none.

**Lane.** Codex.

### FA-20. Violet is used too often on the parent home (P2)

**What is wrong.** D1 allows violet for brand moments plus at most one other use per screen. ParentHomeV2 uses `bg-primary` or `text-primary` in at least six places (lines 473, 807-808, 813, 898, 977, 993, 1213-1214). Topbar menu icons are `text-primary`.

**Who it affects.** All parents, through visual noise.

**Fix direction.** Ink for actions, neutral for data, violet in one place.

**Lane.** Codex.

### FA-21. Mobile adult chrome differs from D1 (P2)

**What is wrong.**
- The adult page background is `C.slateSurface` (white) at `App.tsx:603` and 620, not the `#F9F8FE` page colour, so white cards sit on white.
- The AdultJourneyEntry labels "Open adult workspace" and "My school assignments" are English literals (`AdultJourneyWorkspace.tsx:50-51`, also 55-56, 138, 406), as are strings in `SchoolSelections.tsx:106-147`.
- Native Inter registration is still open with Antigravity, so phones may show the system font.

**Who it affects.** Mobile parents and caregivers.

**Fix direction.** Use the page token, localize the entry labels and register Inter.

**Lane.** Antigravity.

### FA-22. Duplicate and dead implementations (P2)

**What is wrong.**
- Two topbars (ParentTopbar and the generic Topbar).
- Two messaging views (parent MessagesView, 1226 lines; `shell/RoleMessages` for caregivers).
- Two notification views (NotificationsView, 839 lines; CaregiverNotificationsView).
- TeamView (934 lines) has no importer outside tests.

**Who it affects.** Users, indirectly, because each fix has to be made twice and drifts.

**Fix direction.** One family messaging and one notifications component, parameterised by role permissions. Delete TeamView.

**Lane.** Codex.

### FA-23. The caregiver "Brain" destination shows the Home icon (P2)

**What is wrong.** The registry gives `icon: "Brain"` (`registry.ts:469`), but the web ICONS map in `components/shell/nav-config.tsx` has no Brain entry, so `iconFor` falls back to Home. A caregiver sees two Home icons.

**Who it affects.** Caregivers, especially those who navigate by icon.

**Fix direction.** Add the icon, or rename the destination under D12 wording.

**Lane.** Codex.

### FA-24. Client-made documents and catalog-only facts (P2, partly unverified)

**What is wrong.**
- SettingsView builds a fallback receipt titled "Aivo Receipt" / "Aivo Invoice" in the browser (761).
- PrivacyView shows policy versions ("v3.2", "v2.0", "v1.8") and subprocessors that exist only in the message catalog. No canonical source was found, so whether they match the published policies is unverified.
- The catalog carries fixture strings (`settings.account.connected.googleAccount` "sarah.hamilton@gmail.com", `settings.security.device1`). No renderer was found for them.

**Who it affects.** Parents relying on receipts and privacy facts.

**Fix direction.** Receipts come from billing. Policy versions come from the policy service. Remove the fixture strings.

**Lane.** Devin.

### FA-25. Source documents disagree (P2)

**What is wrong.** Two of the source documents conflict with D1 or D11:
- V2 `adult-register.json` names Nunito as the font and a 4 px focus outline. D1 says Inter and the primitives use 3 px.
- The approved sample `design/samples/2026-12-clean/parent.html` draws the brand as a symbol plus typed "Aivo" (`.aivo-mark` in base.css), which D11 forbids in the product.

**Who it affects.** Implementers copying the sample.

**Fix direction.** Note in ADULTS.md that the sample's wordmark and V2's font are superseded, and fix the focus width to one value.

**Lane.** lead.

## 4. What is right today and must stay

- **One navigation source.** `@aivo/nav-registry` drives desktop, tablet, phone and More for web, with the same ids for mobile. Phone tabs for parent are home, progress, iep and messages.
- **The shared home contract.** `components/home/contract.ts`, RoleHomeShell and PriorityInbox are mirrored in mobile HomeKit, so parent web and mobile homes come from one contract.
- **Honest degraded states on the home.**
  - Degraded metrics show as unavailable (`ParentHomeV2.tsx:1345-1351`).
  - A failed task source shows a degraded inbox.
  - Null goal progress reads "not measured" (972-980).
  - A code comment forbids narrating the placeholder delta as a trend (789-791).
- **NotEnabledState** says plainly that a feature is not turned on, rather than showing empty data.
- **RecommendationApprovalsCard's promise** "nothing happens until you say so". This matches the V2 rule that an AI proposal needs a named reviewer.
- **Locale catalogs.** parent (3032 keys), caregiver, familyIep, adultWorkspace, adultJourneys and parentAdaptive have no missing keys in any of the ten locales.
- **The official logo** in ParentShell, the rail and sidebar, AdultScreen, and the mobile adult header (AivoWordmark from the official PNG).
- **Mobile styling.** Adult screens take colour from NATIVE_TOKENS, with only `#fff` literals, and AdultJourneyWorkspace is token-styled.
- **Permissions.** The caregiver scope model is the same on web and mobile, and authority is server-side (V2 authority.md, 108 permission rows).
- **Learner switching.** The switch announcer and the revoked-access notice.
- **Primitives.** Ink primary, 3 px `#1649AD` focus (`Primitives.module.css:39-40, 79-85`). These are the right base for the rebuild.

## 5. Target experience under D1

### One family shell

Parent, family and caregiver use one shell, scoped by server permissions:
- The page is `#F9F8FE` with white cards that keep a 1 px border. Text is ink `#28233F` and muted `#5D5671`.
- Inter throughout. Body text at least 16 px, metadata 14 px, targets at least 44 px, primary buttons 48 px high, content at most 1160 px wide.
- The header carries AivoLogo at every width, the learner switcher and the account menu.

### Destinations

There are four primary destinations (V2 allows five; the sample uses four):
1. **Home.** Today, things to decide, and the learner's week.
2. **Progress.** Per subject, with support levels.
3. **Plan.** IEP, goals, consent and signatures, with the canonical family IEP rendered here and never outside the shell.
4. **Messages.** Including notifications as a filter.

The account menu holds Settings, Accessibility, Billing and plan, Privacy, Care team and Sign out.

A caregiver gets the same four where permitted. A destination the role cannot use is absent, not disabled. The `/family/**` and adult-workspace routes become redirects into this shell, unless the owner keeps the workspace (open question 1).

### Home, matching the approved sample

- One greeting line.
- The "to decide" list, where an AI proposal names its reviewer and has Approve trial and Decline buttons. The copy states that approval does not prove the change took effect.
- The learner's week as counts of did it alone, prompted and shown how, with a sentence, a pattern-plus-colour bar, a data table and "as of" from the server.
- Goals with "not measured" where there is no data.
- No streaks, ranks or comparisons between learners.

### Rules

- Primary action is ink. Violet appears once per screen at most, beyond the logo. Focus is `#1649AD` and 3 px everywhere.
- Every figure shows its source and time. Every read has loading, unavailable (with retry), empty and ready states. Missing data is never shown as zero or "none".
- Subjects, not tutors. The Cloud Coach is the only character.
- All strings in catalogs. Dates and currency through `Intl` with the active locale. Logical direction classes only.
- Reports are generated on the server, localized, with Unicode fonts.
- Reuse from `packages/admin-ui` is limited: ChartFrame (chart/table switch), SourceLine and DashboardState (loading, empty, permission_limited, not_configured, unavailable, partial, stale) are usable patterns. KpiCard is not. It is typed to admin contracts and shows favourable and adverse deltas with sparklines, which suit operators, not families. BRIEF.md scopes admin-ui to admin consoles, so the owner must approve sharing (open question 7). The alternative is to copy the pattern into the family primitives.
- CI: raw-colour and default-palette guards plus the logo guard cover every family folder. Screenshot comparison at 1440 and 390 px becomes a gate for the family shell.

## 6. Open questions only the owner can answer

1. Retire the adult workspace for parents and caregivers, or restyle it and keep it? Should `adultExperienceV2` gate the home link meanwhile?
2. Should caregivers share the parent shell, with permission-scoped destinations, or keep RoleAppShell?
3. Four destinations or five? If five, what is the fifth (Reports, or Care team)?
4. Should the canonical family IEP move inside the family shell at `/parent/learners/[id]/iep`, ending the `/family/**` routes?
5. Is "overall mastery" allowed as a single headline figure for families, given the rule against one global level?
6. Streaks: remove from adult screens entirely, or keep as a neutral count of days learned?
7. May family screens use `packages/admin-ui` parts (ChartFrame, SourceLine, DashboardState), or must they be copied into family primitives?
8. For tutor memories, tutor persona and the session-review "What {tutor} did", should the wording become the Cloud Coach, subject wording, or be removed?
9. Which Unicode font family is licensed for server-generated PDFs in all ten locales?
10. What is the source of truth for privacy policy versions and the subprocessor list?
11. On progress bars, should data use ink and neutral tones, or one allowed violet?
