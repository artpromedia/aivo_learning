# Role review: learners (web and phone)

Read at `5acd13a7`, switches assumed on as in staging. `web/` is `apps/web/src/`, `mob/` is `apps/mobile/src/`. The lead re-read LRN-01, LRN-02, LRN-03 and LRN-04 and confirms them, with one correction to LRN-01 (the other two phone bands are cream and beige, not off-white). The local capture of `/learner` (`../evidence/roles/learner-home-1440.png`) shows the home still on skeletons with no services behind it, a bottom tab bar stretched across a 1440 px screen, and the line "You're doing great this week." above content that has not loaded.

What already works: the token layer resolves to D1 (`--access-page #F9F8FE`, ink `#28233F`, accent `#6331C8`, focus `#1649AD`, Inter; `packages/design-tokens/src/generated/tokens.css:5-9,418`), and the phone's learner screens hold no raw hex. Most problems come from components that ignore those tokens.

Not read: `TutorPreviewClient`, `PathMapClient`, `HomeworkHelperClient` internals, `mob/screens/Homework.tsx`, `StudioSequence.tsx`.

## Journey map

| Step | Web | Phone |
| --- | --- | --- |
| Sign in | `/signin/learner` → `LearnerProfileForm` in `AccessFrame`, or `AuthShell` + `AuthAside` (`app/(auth)/signin/learner/page.tsx:47-71`); `/learner/pin` has its own card layout (`app/learner/pin/page.tsx:44-56`) | `screens/PinGate.tsx` + `PinPad` |
| Today | `/learner` → `PreparationInvites` + `TodayGate` → `TodayTasksEntry` → `stage/TodayTasks`, in `LearnerAppShell` + `LearnerNav` | `LearnerHome` → `TodayTasksEntry` → `learner-stage/TodayTasks`, in `LearnerAppLayout` + `LearnerHeader` + `LearnerTabBar` |
| Choose a subject | `/learner/stages` → `StagesClient`; `/stages/[id]` → `TutorPreviewClient`; `/path/[id]` → `PathMapClient` | `Tutors.tsx`, `TutorPreview.tsx` |
| Lesson or quiz | `/learner/stage/[tutorId]` → `KStageSwitch` (K band → `KStageClient`) or `LearnerStageHost` → `LessonShellClient` → `LearnerStageFrame`; `/learner/studio/[id]` → `StudioSequenceClient`; `/quiz/[id]` → `QuizRunnerClient` (no shell) | `TutorStage.tsx` → `LearnerStageHost.native` or the old `PhoneLessonFrame` |
| Help | `SupportTray`, two `StageAction` Help buttons, a "Get help" jump, `CompanionGuidance` | `SupportLauncher`, `LearnerStageFrame.native` |
| Finish | `CompletionCeremony` / `MasteryCeremony`; review at `/learner/lessons/[id]` | native `CompletionCeremony`; old `Complete.tsx` |
| Rewards | `/learner/rewards` → `RecognitionClient` | `Rewards.tsx`, `Badges.tsx`, `Play.tsx` |
| Calm, work | `/learner/calm` → `RegulationHub`; `/learner/work` → `WorkFeedClient` | `Calm.tsx`, `LearnerMyWork.tsx` |
| Leave | avatar menu → `/learner/exit` (grown-ups only) | drawer Sign out, one tap |

## What the learner screens are built from

- **Six lesson frames on the web** (`LearnerStageFrame`, the old `LessonHeader` layout, `KStageClient`, Studio `LessonSequenceScreen`, `QuizRunnerClient` with no shell, `PreparationWorkspace`), two more on the phone (`PhoneLessonFrame`, `LearnerStageFrame.native`).
- **No shared page header.** Today, Learn, Calm, Rewards, Homework and Work each draw their own title and back control (`TodayTasks.module.css:25`; `StagesClient.tsx:389-417`; `RegulationHub.tsx:197-219`; `RecognitionClient.tsx:155`; `HomeworkHelperClient.tsx:177`; `WorkFeedClient.tsx:77`).
- **Buttons:** `StageAction` (13 files), `primitives/Button` (16), the `PRIMARY_CTA_STYLE` gradient (11, `lesson-shell/identity.ts:102-105`), `HomePrimaryAction` (2), and 950 raw `<button>` in 183 files.
- **Radii change at each step:** Today cards radius-xl (`TodayTasks.module.css:26`), Learn cards 8 px, the stage workspace 22 px, and `inner-pages.module.css:24-26,52-60` forces cards to 8 px and buttons and pills to 6 px; the tokens say buttons 16 px, cards 20 px (`tokens.css:13-15`).
- **States:** `EmptyState` in 5 files, `ErrorState` in 14, 132 files with a hand-made `role="status"`, 13 with their own skeletons; `ReceiptToast` only on the old Today path (`TodayScreen.tsx:73`).
- **Colour:** 701 raw hex in 64 files of `components/learner`, 102 in `prelearner/preparation.css`, 29 in the Discovery player.
- **Web and phone differ on the same step:** PIN keys 56 px on web, 64 on the phone; two Help buttons on web, one on the phone; the logo in the lesson footer on web, in the breadcrumb on the phone; sign-out through the grown-ups screen on web, one tap on the phone; grades 6 to 8 light on web, dark on the phone.

## Findings

**LRN-01 (P0) On the phone, each grade band gets a different product.** Mobile learner screens take colour from three grade-band themes instead of D1 (`mob/tierTheme.ts:40-50`; `packages/brand/src/generated/tier-themes.ts:51-91`). Grades 6 to 8 get a dark purple page `#1F1535` with an amber `#FFB700` accent and active tab; the younger band gets a cream `#FFFAEF` page with amber accent; the older band a beige `#F4EFE6` page. Today goes dark for grades 6 to 8 (`mob/components/today/TodayTasksEntry.tsx:73`) but the lesson stays light (`mob/screens/TutorStage.tsx:892`), so the learner flips between dark and light while moving through one journey. Learners can also pick a theme in the drawer (`mob/components/LearnerHeader.tsx:123-133`); web is always light. Fix: one D1 palette for every band; adapt to age through type size, target size and density only.

**LRN-02 (P0) Learners see scores, traffic-light colours and XP.** The quiz runner shows "You scored {pct}%" and "{score} of {max} points" coloured by mastery (`web/components/learner/work/QuizRunnerClient.tsx:261-266`); the quiz list does the same on both platforms (`QuizzesClient.tsx:93-96`; `mob/screens/Quizzes.tsx:102-126`), red below 40 % (`web/lib/grade.ts:8-13`); the supports page shows "Mastery {pct}% · gate {gate}%" (`SpecialNeedsExperience.tsx:73`); the finish screen still shows XP (`web/components/learner/stage/MasteryCeremony.tsx:68,81`; mobile `MasteryCeremony.tsx:73,85`), though Rewards retired it. D11 forbids scores in a learner view. Fix: "Done, sent to your teacher"; no percentages, red or amber, or XP on any learner screen.

**LRN-03 (P0) The design swaps between old and new while the learner uses it.** The learner-stage switch is read in the browser, starts as false, is polled every 30 seconds, and a failed fetch returns false (`web/hooks/useLearnerStageFlag.ts:5,12`; `web/lib/api/learner-stage.ts`). Every home load paints the old `LearnerHomeV2` first and then swaps (`TodayGate.tsx:75-77`; `mob/screens/LearnerHome.tsx:62-64`), and a network drop mid-lesson swaps the lesson frame back to the old layout (`LessonShellClient.tsx:286-295`; `mob/screens/TutorStage.tsx:225-232`). An unexpected change of context is worst for the neurodiverse learners Aivo is built for. Fix: decide on the server, never fall back on a fetch error, apply a change only at the next session.

**LRN-04 (P0) Screens are organised by tutor, not by subject (D12).** The Learn page is "Choose a tutor" or "Pick a friend" with "See all 14 tutors" (`apps/web/messages/en.json:414,6736-6738`; `StagesClient.tsx:320-330,670-700`); Today's browse link says "Choose a tutor" with tutor pictures (`stage/TodayTasks.tsx:33`); the lesson h1 is the tutor's name (`LessonHeader.tsx:93,99`); the help tray offers "Ask {tutor}" free chat (`SupportTray.tsx:55-65`); the lesson shell is "One shell, 14 skins" (`identity.ts:5`) with 103 tutor-colour uses and 84 tutor-coloured focus rings. Fix: a Subjects page by subject and topic, the Cloud Coach as the one character, one violet skin.

**LRN-05 (P0) Kindergarten lessons use a separate, older design.** `KStageClient` and `KLessonStep` use cream `#FFFCF4`/`#FBF1DE`, `bg-violet-600`, a `blue-500` avatar and `rounded-3xl` (`KLessonStep.tsx:119,122`; `KStageClient.tsx:226,301`); "Hear again" is about 28 px tall (`KLessonStep.tsx:133`); there is no Save & exit; progress uses `StageRoadmap` instead of `StagePhaseTrack`. Fix: render kindergarten through `LearnerStageFrame` with `band="early"`.

**LRN-06 (P1) Start and Continue look four ways:** a flat `#6331C8` pill (`LearnerStageFrame.module.css:118-131`), a gradient with a purple shadow (`identity.ts:102-105`), the logo colour `#7C3AED` on Learn's Continue (`StagesClient.tsx:559`), and `bg-violet-600` at 72 px in kindergarten. Fix: one learner button for web and phone from the `access-*` tokens.

**LRN-07 (P1) "Help" is five different controls.** Two footer buttons both say "Help" (one opens the tray, `LessonShellClient.tsx:1950`; one asks for scaffolding), a "Get help" jump hard-coded in English (`LearnerStageFrame.tsx:82`), Repeat / Show me / Break in the coach area (`CompanionGuidance.tsx:18-23`), and a tray of 9 rows, 2 alerts and an emergency row. The phone hides the first Help (`mob/screens/TutorStage.tsx:2003`). Fix: one Help button opening D12's closed set (Read it to me, Show me again, Hint, Break, Get my adult).

**LRN-08 (P1) Learners cannot always tell where they are or how to go back.** Four back patterns (a menu icon that is a 42 px Home link, `LearnerAppShell.tsx:226-232`; a round "←", `StagesClient.tsx:389-396`; a "‹ Home" pill, `RegulationHub.tsx:197-201`; a text link on the exit page). Save & exit lands on `/learner/stages`, not where the lesson started (`LessonShellClient.tsx:664`). In stage mode the lesson header is drawn in the footer (`LearnerStageFrame.module.css:132-134`). Progress shows three ways at once (phase track, stage chip, "3 / 12"). The logo is in the lesson footer on web and the breadcrumb on the phone; D11 puts it in the header.

**LRN-09 (P1) Navigation differs between web and phone.** Web: Home, Learn, My work, Rewards, and "More" with Quizzes, "Surfaces", My supports, My setup (`packages/nav-registry/src/registry.ts:25-121`). Phone drawer: ten hard-coded items including Homework, Play and Settings (`mob/components/LearnerHeader.tsx:21-32`). Fix: four destinations plus Calm on both, from the registry, leaving through the grown-ups screen on both.

**LRN-10 (P1) More learner controls below 64 px:** web PIN keys 56 px (`LearnerProfileForm.tsx:76`), bottom nav 52 px and rail 60 (`LearnerNav.tsx:112-113`), "More" items about 36 px (`LearnerNav.tsx:178,253`), header controls 42 and 40 px (`LearnerAppShell.tsx:229,245`), Today 56 px floor (`TodayTasks.module.css:19`), capability links 44 px (`CapabilityLinks.tsx:59-62`), inner pages 48 px (`inner-pages.module.css:28-34`), tray close 40 px (`SupportTray.tsx:413`), Discovery 44 px (`Discovery.module.css:101-181`), preparation 34 to 44 px (`preparation.css:723,767,1146`).

**LRN-11 (P1) The focus ring is rarely the approved `#1649AD`:** `#6D28D9` on inner pages (`inner-pages.module.css:44-47`), grey `#817D94` on the stage and finish screens (`LearnerStageFrame.module.css:115`; `MasteryCeremony.module.css:6`), 84 tutor-coloured rings, violet on the exit page, `#7844cf` in Discovery, and `ring-forest` on Today cards, which maps to no token (`TodayPlanCard.tsx:216`).

**LRN-12 (P1) Lesson type is off-system on the phone:** Manrope and DM Sans are hard-coded (`mob/screens/TutorStage.tsx:1993-2001`; `LearnerStageFrame.native.tsx:48,84`; `StageAction.native.tsx:29`); the web stage names them as fallbacks (`LearnerStageFrame.module.css:17,58`); preparation puts DM Sans first (`preparation.css:2-8`).

**LRN-13 (P1) Separate palettes inside learner screens:** Homework warm greys and creams (48 hex in `HomeworkWorkspace.tsx`); Studio slices `#f7f8f4`, forest `#193f38` and Georgia (`packages/studio-slices/src/web/FieldNotes.css:77`, `Gallery.css:38`, `Studio.css:125`); Discovery's own violet `#5429a3` (`Discovery.module.css:2-6`); a teal homework card on Learn (`StagesClient.tsx:695,726-735`); Safe Space teal in the shell, emerald in lessons (`LearnerAppShell.tsx:250`; `LessonHeader.tsx:147`).

**LRN-14 (P1) Feedback is uneven and some copy is not translated:** no toast on the stage path; "Lessons are paused for now", "Your saved work is safe." (`StagesClient.tsx:423-424`) and "Get help" are English in code.

**LRN-15 (P1) Copy is too technical for a child:** the finish screen is "Your learning", says "learning evidence is still being checked", and lists Completed at, Outcome, Knowledge cards, Avatar unlocks (`MasteryCeremony.tsx:76-85`); "Work surfaces", "AAC & input", "Pick a friend"; Today's stage greeting is a bare "Hello" with no name, while the home header says "Hi, Liam".

**LRN-16 (P2)** `PreparationInvites` renders a bare h2 and underlined links above Today (`PreparationInvites.tsx:41-60`); the offline "Start · ready offline" link is a chip with no card (`LearnerAppShell.tsx:316-323`).

**LRN-17 (P2)** Sign-in has three compositions; the phone's old finish screen is blank while the switch loads and shows a growth ring (`mob/screens/Complete.tsx:14-26,39`).
