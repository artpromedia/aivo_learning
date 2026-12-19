# Design-glitch sweep: learner switch-on (read-only)

Read at `9097713e0` on `claude/b67-regulation-supports`, which is one commit (a lesson-shell fix) ahead of `claude/611-switch-on` (`d04e738c7`). Nothing was edited, committed or pushed. Line numbers are from that tree.

Production switches in scope (`infra/k8s/web/overlays/production/kustomization.yaml:57-72`, `values-production-identity-svc.yaml:25-30`): `LEARNER_STAGE_V1`, `LEARNER_EXPERIENCE_V2`, `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`, `LEARNER_PROJECTS_PORTFOLIO`, `LEARNER_VOICE`, `OFFLINE_LEARNING_PACKAGES`, `CLASSROOM_LIVE_SESSIONS`, the five `ONE_PRODUCT_*`, `ADMIN_DASHBOARDS_V3`, `ADULT_EXPERIENCE_V2`. `CO_LEARNING_COACH` is not switched on in production.

Scripts (in `design-sweep/scan/`; rerun them from the repository root to regenerate the output):
- `design-sweep/scan/scan-keys.mjs` resolves `useTranslations`/`getTranslations` per call site. It checks static keys against `apps/web/messages/en.json` (and, for mobile files, the mobile overlay), and lists every template-literal key with the values that exist under its prefix. Output: `scan.json (written by the script)`.
- `design-sweep/scan/enum-gap.mjs` matches each template prefix's key set against 3,029 string enums and unions from `packages/*/src`, `services/*/src`, `apps/web/src/{lib,server}`. Output: `enum-gaps.txt (written by enum-gap.mjs)` (343 candidates, most of them heuristic noise; the confirmed ones are below).

## Counts

| Area | Confirmed | Notes |
| --- | --- | --- |
| Dynamic key whose server value set is not covered by `en.json` (live in production) | 3 | responseModes (6 of 8 methods missing), voice request keys (17, no keys at all), photo state `deleted` |
| The same, not live in production (flag off) or a narrow path | 3 | co-learning `resume_coaching` on web and mobile; homework subject chips on the legacy home |
| Raw identifiers or server English rendered to users | 9 | |
| Debug-like dumps | 2 | projects capability matrix (16 subjects × 8 methods = 128 lines), workspace "unsupported" list |
| Learner home `/learner` (legacy Today) elements that leak, duplicate or go against D11/D12 | 14 | section D |
| Learn page `/learner/stages` problems | 10 | section E |
| Tutor names, art or wording on learner surfaces outside homework help (D12) | 40+ call sites in 25+ files, ~110 catalog strings | section F |
| Old palette or components on switched-on learner pages | 6 pages | section G |
| Static keys missing from en.json | 0 confirmed | 156 hits from the scanner, all of them concatenation, variable namespaces or the account-entry catalog it did not merge |
| Locale parity | web: 0 missing keys in all 9 locales; mobile overlay: 26 `evidenceForm.*` keys missing in all 9 locales | the web locales hold the same broken sets as English (es `responseModes` = drawing/audio/text/photo) |

Two governance conflicts go to the owner and lead, not to agents (section 0).

---

## 0. For the owner and lead first (not agent work)

1. **Projects, portfolio and voice are on in production, but D12 item 6 says they stay off.** `DECISIONS.md:182`: "Four learner destinations: Today, Subjects, Homework help and My work … Projects, portfolio and voice stay off." Commit `3374e0801` set `AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO` and `AIVO_FEATURE_LEARNER_VOICE` to `"true"` in the production web overlay (`kustomization.yaml:69-70`) and in identity-svc (`values-production-identity-svc.yaml:27-28`). I found no later decision that reverses D12 item 6. This is why the owner sees "My projects", and the "Projects / My goals / Downloads" chips on the home. Turning them off is a production switch line (D23: agents do not flip flags). The prompts below fix the pages either way.
2. **The B6.6 condition.** `DECISIONS.md` (D23, 16 Dec, B6.6): "Condition: no learner switch is turned on until B6.7 delivers these supports." The same commit records the learner Stage and Experience switches as applied to production on 2026-12-16, and the B6.7 work is on the branch this sweep read. The lead should confirm which came first.
3. **`/learner` in production is showing the legacy home, not the Stage home.** `TodayGate` (`apps/web/src/components/learner/today/TodayGate.tsx:76-80`) renders `TodayTasksEntry` (the Stage design) only when `useLearnerStageFlag` is true. Otherwise it falls to `LegacyTodayGate` → `TodayScreen`, which is the page the owner described. `learnerStageEnabled` (`apps/web/src/server/services/learner-stage-config.ts:13-40`) returns false in five cases:
   - a Clerk, LTI or impersonation session with no access token;
   - a non-2xx from identity `/api/users/me/flags`;
   - a 5 s timeout;
   - the kill switch;
   - a tenant whose identity flag is false.

   `useLearnerStageFlag` (`apps/web/src/hooks/useLearnerStageFlag.ts`) polls `/api/learner/stage-config` every 30 s, and `getLearnerStageEnabled` (`apps/web/src/lib/api/learner-stage.ts:3-10`) turns any failure into `false`. So one failed poll swaps a learner's home to the legacy design mid-session. How the owner's session reached it (impersonation, Clerk or a flag read) can only be told from the `learner_stage_flags_unavailable` log lines. That is a read for the lead, not a change.

---

## 1. How missing keys render today

- **Web.** `NextIntlClientProvider` in `apps/web/src/app/layout.tsx:107` and `getRequestConfig` in `apps/web/src/i18n/request.ts:177-180` set neither `getMessageFallback` nor `onError`. next-intl 3.26 (`apps/web/package.json:74`) defaults to returning `namespace.key`, and logs a console error only in development. **So production prints the full key path**, for example `learningExperience.projects.responseModes.writing`. `loadMessages` deep-merges each locale over English, so a key missing in English is missing in every locale. `fallbackTelemetry.ts` counts catalog-level fallbacks only, not keys missing at runtime.
- **Mobile.** `apps/mobile/src/i18n.tsx` with `i18n-resolve.ts:85-104` throws in dev and tests. In production it records the defect and shows recovery copy: "Unavailable" (`i18n-recovery.ts:49`). The same gap shows as "Unavailable" on a phone.
- **Tests.** `apps/web/src/test/render-with-intl.tsx` already collects every next-intl error in `intlErrors`. The learning-experience suites hide the projects bug: `learning-experience.test.tsx:167, 319, 331` mock `getProjectCapabilities` with `cells: []`.

---

## A. Dynamic translation keys against server value sets

| # | file:line | User sees | Server values | Keys in en.json | Fix |
| --- | --- | --- | --- | --- | --- |
| A1 | `apps/web/src/components/learning-experience/ProjectsExperience.tsx:111`, `ProjectWorkspace.tsx:111` | `learningExperience.projects.responseModes.writing` (also `diagram`, `photo_of_physical_work`, `selection`, `aac`, `scribed`) | `PROJECT_RESPONSE_METHODS` (`packages/aivo-intelligence-contracts/src/learning-experience.ts:463`): writing, drawing, diagram, audio, photo_of_physical_work, selection, aac, scribed. Sent for every subject by `buildCapabilityMatrix` (`services/learning-svc/src/services/projects/templates.ts:251-258`) | drawing, audio, **text**, **photo** (`text` and `photo` are never sent) | Key the map on `PROJECT_RESPONSE_METHODS` in all 10 locales. Type the lookup `Record<ProjectResponseMethod, …>`. Drop `text`/`photo` once nothing else uses them |
| A2 | `apps/web/src/components/learning-experience/VoiceExperience.tsx:45` (learner); `AdultSupportRequests.tsx:76` (parent and teacher); mobile `screens/LearnerVoice.tsx:214` (comma-joined) | The chip reads `more_time`, `show_me_first`, `talk_instead_of_write`, … when a request has no own-words expression | `SUPPORT_REQUEST_KEYS` (`learning-experience.ts:898-916`, 17 values) | **None.** No key for any request value | Add `learningExperience.voice.requestKeys.<key>` for all 17 in all locales. Render `t()` for keyed requests and the learner's words for `own_words`. Never render `requestKey` or `entry.key` |
| A3 | `ProjectWorkspace.tsx:401`; mobile `LearnerProjectWorkspace.tsx:150` | `…projects.photoStates.deleted` | `MEDIA_STATUSES` (`learning-experience.ts:375`) includes `deleted` | pending_upload, pending_validation, processing, ready, rejected | Add `deleted`, or map it to a removed-photo line. Type the switch |
| A4 | `ParentCoLearning.tsx:439` (`actionLabel`, line 83); mobile `ParentCoLearningSession.tsx:243` | `learningExperience.coLearning.option.resume_coaching`. Not live: `CO_LEARNING_COACH` is off in production | `CO_LEARNING_ADULT_ACTIONS` (`learning-experience.ts:100-109`). `resume_coaching` is always offered (`services/learning-svc/src/services/co-learning/cues.ts:133-139`) | wait, ask_question, demonstrate_example, offer_hint, take_break, hand_back, request_support | Add `option.resume_coaching`. Make `actionLabel` exhaustive over the contract |
| A5 | `apps/web/src/components/learner/home/AlsoTodayList.tsx:134` (legacy `LearnerHomeV2` only) | `tutors.subjects.reading` for a homework row whose subject is outside the tutor keys | Homework subject chips (`packages/lesson-shell/src/registry.ts`, `HOMEWORK_CHIP_TO_DOMAIN`: reading, writing, art, engineering, other, social_studies, …) | math, ela, science, history, coding, speech, sel, geography, music, pe, languages, stem, lifeSkills, life_skills, creative | Use `subjectDisplayName(raw, tsn)` (`apps/web/src/lib/subjects/canonical.ts:69`), which humanizes unknowns, not `tutors.subjects.*` |
| A6 | `VoiceExperience.tsx:422-434`, `AdultSupportRequests.tsx:68`, mobile `ParentSupportRequests.tsx:85` | (No defect today.) The field names are hand-mapped: `helpfulSupport`/`usefulSupports` against the contract's `useful_supports`. The no-op ternary at `VoiceExperience.tsx:422` shows the mapping has no owner | `SUPPORT_CARD_SECTIONS` | strengths, preferences, helpfulSupport, requests | Put one `sectionKey(section: SupportCardSection)` beside the registry, and cover it in the test |

Checked and not defects (the error is handled before the template runs): `LessonShellClient.tsx:1776` (`session.error.*`; discovery, paused, resume and resolver codes return earlier at 762, 835, 848, 905-936), `SafetyReviewQueue.tsx:309` (guarded by `isKnownSuppressedReason`), `FamilySignature.tsx:481` (excludes `already_signed`), `KnowledgeCollection` (guarded with `t.has`). The type `LessonSessionErrorCode` still lets the 1776 template take codes that have no key. Narrow it to `"prepare" | "save" | "answer"` there.

Other surfaces (parent, teacher, admin): the rest of `enum-gaps.txt (written by enum-gap.mjs)` is unconfirmed. The ones I spot-checked were guarded or cross-type noise. The registry test in prompt P1 settles them: each enum that is registered either passes or fails.

## B. Raw identifiers and server-side English on user screens

| # | file:line | User sees | Cause | Fix |
| --- | --- | --- | --- | --- |
| B1 | `ProjectsExperience.tsx:111` | `reading:` / `math:` / `social-studies:` / `executive-function:` | `{cell.subjectKey}` printed raw | `subjectDisplayName(cell.subjectKey, tsn)` with `useTranslations("subjectNames")`. The server also sends `subjects[].name`, which is English, so do not use that |
| B2 | `ProjectsExperience.tsx:111`, `ProjectWorkspace.tsx:111` | "There is no reviewed set of choices for this subject yet. Writing, drawing…", "Recordings are kept privately…", "Photos are stored privately…" in English, in every locale | `cell.explanation` is English assembled by the server (`templates.ts:205-230`) | Do not render `explanation`. Use client keys keyed by `(responseMethod, support)`, for example `projects.methodNote.selection_unsupported`, `.aac_with_adult`, `.scribed_with_adult`, `.audio_private`, `.photo_private` |
| B3 | `ProjectsExperience.tsx:121` (`template.title`), `ProjectWorkspace.tsx:109` (objective labels), milestone labels at `:120` | English template, objective and milestone text in every locale. All of it is `draft_pending_review` content (`templates.ts:1-13`) | Server English content | Out of scope to translate. Note it in the report, and keep "draft" content out of anything presented as reviewed (the header rule). The lead decides whether draft templates should reach learners at all |
| B4 | `apps/web/src/server/services/adaptive-plan/composer.ts:1003-1011` | "Your parent or teacher is reviewing your learning profile", "Your grown-up can help plan another check", "Ask a grown-up to finish setup", "Saving your Discovery placement", "Start Discovery", "Continue Discovery". All English | Hard-coded `title` strings | Emit `titleKey` with params (the `TodayPlanItemVM` already supports `titleKey`, as with `resetBreak` at `composer.ts:1060`). Reuse `discoveryHold.waitingTitle` / `waitingBody` ("Almost ready" / "A grown-up is finishing your learning setup") |
| B5 | `apps/web/src/components/learner/today/TodayPlanCard.tsx:93-100` (+ mobile `components/today/TodayPlanCard.tsx:58-65`); `LessonShellClient.tsx:1935` | "Feelings & SEL", "Math", "Executive Function & Life Skills" in English in every locale | `item.tutor.subjectLabel` comes from `tutorRef()` → `TutorShellDefinition.subject` (`packages/lesson-shell/src/registry.ts:59-205`, English literals) | Send a subject key, not a label, and translate it with `subjectNames` |
| B6 | `composer.ts:1028` (`tutor: tutorRef("nova")` for Discovery) | The Discovery card says "Nova · Math", but Discovery is not math | Hard-coded tutor | No tutor and no subject on Discovery. Show the Discovery label only |
| B7 | `ProjectWorkspace.tsx:324`; mobile `LearnerProjectWorkspace.tsx:152` | Revision times use the browser locale, not the app locale | `new Date(...).toLocaleString()` | `useFormatter().dateTime` (web) or `useLocale()` (mobile) |
| B8 | `StagesClient.tsx:983-988` | "CORE" / "EXPANSION" pills on every tutor | Billing tier (`tutor.tier`) shown to the learner | Remove from learner screens. Tier is a billing fact (D12 "Unchanged": tutor keys stay internal) |
| B9 | `ProjectsExperience.tsx:118-123` | A native `<select>` of English template titles | Adult-form pattern | See P3 |

## C. Debug-like dumps

- **C1.** `ProjectsExperience.tsx:109-113` maps the whole capability matrix. That is 16 `SubjectId`s per `PROJECT_SUBJECT_KEYS = Object.keys(SUBJECT_CATALOG)` (`templates.ts:194`), so up to 16 × 8 = 128 lines. Each line is `subjectKey: <key path | English explanation>`, under the "Start a project" heading, before the learner has chosen anything. The matrix is a contract for clients to decide what to offer (`templates.ts:16-18`: "explicit where a response method is unsupported BEFORE the learner invests work"). It is not copy.
  - **Fix:** after a template is chosen, show only that template's `responseMethods`, limited to `support !== "unsupported"` for its `subjectKeys`, as up to 8 localized icon chips. Mark `supported_with_adult` methods "with a grown-up". Show nothing for unsupported ones.
- **C2.** `ProjectWorkspace.tsx:102,111` lists every unsupported cell across all subjects in the project header. Selection is unsupported for 15 of 16 subjects (`templates.ts:203-209`), so it prints 15 near-identical lines: `"<key path> isn't available: <English>"`. **Fix:** at most one line per method across the project's own `subjectKeys`, or none.

## D. Learner home `/learner` (legacy `TodayScreen`)

Approved design: `design/samples/2026-12-clean/d12/index.html` (D12 Today; reviewed with `report-codex-wave2.md`, which the owner approved under D11), and `home.html`. It shows:
- the nav (Today, Subjects, Homework help, My work, Display);
- one "Next up" card: "Math · Fractions" / "Put fractions on a number line" / Start;
- "Here if you need it": Calm corner, Get my adult, Talk board;
- states: loading, "No lesson is ready yet / You can return when a lesson is ready", error "Try again", offline.

It shows no planner explanation, no plan-health line, no date line, no tutor, no footer slogan.

D12 rules cited below:
- **D12 item 1** (`DECISIONS.md:178`): "The learner sees 'Math: Fractions', not a tutor's name."
- **The owner's answer** (`DECISIONS.md:192`): "subject names only … A sample or screen that heads a learner screen with a tutor's name (for example 'Nova · Math') is changed to the subject."
- **D12 item 6** (`:182`): the destinations.
- **D12 item 8** (`:186`): "the subject tutors' characters leave learner screens."

D1 (`:58-64`) sets the palette and controls. The D11/D13 64 px learner target floor is at `:204`.

| # | Element (file:line) | Verdict | Approved design instead |
| --- | --- | --- | --- |
| D1 | "Made for you today · about 2 minutes" (`TodayScreen.tsx:138-146,206`) | Planner metadata; repeats the card's own "about 2 min" | Sample has no subline. Remove it, or keep a greeting only |
| D2 | "How Aivo made this plan" (`TodayScreen.tsx:202-210`, opens `WhyThisDrawer` on the first item that has `whyThis`) | Explanation of the planner, aimed at adults | None on the sample. Remove from the learner home. Adult explainability lives in `parent/AdaptationExplainabilityCard.tsx` |
| D3 | Chips "Projects / My goals / Downloads" (`CapabilityLinks.tsx:57-63`, mounted at `TodayScreen.tsx:222` and `TodayTasksEntry.tsx:44`) | Destinations D12 item 6 turns off. 44 px targets (`min-h-11`) under the 64 px floor | Not on the sample. Removing them follows from section 0.1. Until then, put them under My work, not on Today |
| D4 | "Today · Thursday, December 17" (`TodayScreen.tsx:225`) | Duplicates the date context; not on the sample | Remove |
| D5 | "Today's plan may be incomplete" + "Check the plan again" (`TodayScreen.tsx:231-244`; `composer.ts:2352-2356` sets `workloadSourceState` from `dayContext` truncation, identity accounting or a missing timezone) | **Plan-degradation diagnostics shown to a child.** 44 px button | Sample shows a recovery state only when the plan cannot open. No decision found that requires a partial-plan notice for learners. `TodayGate.test.tsx:282` ("learner-safe workload guidance") pins it as current behaviour; changing it means replacing that assertion openly, never deleting it. Report to the adult surface (telemetry or the parent plan view) |
| D6 | `partialBanner` / `degradedBanner` (`TodayScreen.tsx:147-152`): "Some evidence is still syncing … nothing is shown as 0%", "Aivo is running on fallback activities…" | Same: system state | Remove from the learner. The Stage design's one-line `todayTasks.partial` is the most the learner sees |
| D7 | "TAKE A RESET" kicker + "Start" pill + "Start" button (`TodayPlanCard.tsx:103-122,176-200,237`) | Duplicated. `statusKey` falls through to `"start"` and `ctaKey` is `"start"` | One action per card. Drop the status pill unless it carries Done or Needed today. The sample has no kicker or pill |
| D8 | "Harmony · Feelings & SEL · about 2 min" + robot avatar (`TodayPlanCard.tsx:93-100,170-175`) | D12 item 1, owner's answer, item 8. English subject label (B5) | "Feelings" / "Calm" by subject only, with a neutral subject icon. No tutor name or art |
| D9 | "Why this next?" on each card (`TodayPlanCard.tsx:226-247`) | Planner rationale per card | Not on the sample. Remove from the learner home |
| D10 | "Other choices" heading holding the **required** Discovery item (`TodayScreen.tsx:167-174,287-299`) | The primary pick skips `unavailable` items, so a required, blocked item drops below an optional reset | Discovery waiting is a state of the home ("Almost ready", `discoveryHold.waitingTitle`), not a plan card. `DiscoveryReadyCard` already exists at `TodayGate.tsx:190` |
| D11 | "BUILD THE NEXT STEP" kicker on the Discovery card (`composer.ts:1018,1023` uses `kind: "build"`) | Internal kind label, and the wrong one | Same as D10 |
| D12 | Red "Preparing" pill (`TodayPlanCard.tsx:103-107,207-213`): `unavailable` wins the text, `required` wins the red colour | Alarm colour on a waiting state | Neutral waiting state per the discovery-hold copy |
| D13 | "Your parent or teacher is reviewing your learning profile" (`composer.ts:1008`) | Approval state (`awaiting_guardian_approval`) told to the child; hard-coded English | `discoveryHold.waitingTitle` / `waitingBody` ("Almost ready" / "A grown-up is finishing your learning setup"). That still tells the learner a grown-up is involved, which the discovery-hold state needs, but it gives neither review status nor profile language. **Do not remove the waiting state itself**: without it the learner sees no reason the lesson will not start |
| D14 | "Nova · Math" under the Discovery card (`composer.ts:1028`); footer "Finished items stay green. No timers, no clock-watching." (`TodayScreen.tsx:322`) | Wrong tutor and subject (B6); footer is product copy, not on the sample | Remove both |

The approved Stage home (`components/learner/stage/TodayTasks.tsx`) already matches the sample far more closely: one primary task, calm and help, "More tasks". It still has two D12 breaks of its own: tutor art at `TodayTasks.tsx:33` and `todayTasks.browse` = "Choose a tutor".

## E. Learn page `/learner/stages`

- **Route.** `apps/web/src/app/learner/(app)/stages/page.tsx` renders `StagesClient` unconditionally. No switch serves it, and no subject-first alternative is wired. It is also the nav "Learn" destination: `packages/nav-registry/src/registry.ts:32` has `id: "tutors"`, `route: "/learner/stages"`, label `learner.nav.stages` = "Learn". The fallback `todayTasks.browse` link points there (`packages/stage-runtime/src/learner/today.ts:41`).
- **Mobile.** The equivalent is `apps/mobile/src/screens/Tutors.tsx` (`mobileScreen: "tutors"`), which shows the same roster: `tut.name` at `:495`, "Meet {name}" at `:472`, readiness lines at `:451-520`, and `LearnerNextStepNative` per tutor.

What D12 says it should be:
- **Item 1** (`DECISIONS.md:178`): subject → topic area → skill, from `packages/skill-graphs/data/catalogue.generated.json` (`subject`, `subDomain`).
- **Item 6** (`:182`): the destination is "Subjects", and "V2's Tutors tab becomes Subjects" (`:189`).
- **Item 7** (`:184`): shown by default are Reading, Writing, Math, Science, Social studies, Geography plus the four support areas; the rest only when an adult turns them on.
- **Item 8:** the Cloud Coach is the only character.

The design sample is `design/samples/2026-12-clean/d12/subjects.html`: subject tiles → topic areas → skills, "Math → Fractions and decimals → Explore the number line", plus the optional-subjects adult preview (`report-codex-wave2.md:141,170,245`).

Build status:
- **Not built.** No learner component reads `subDomain` or topic areas (grep of `apps/web/src/components/learner`, `apps/web/src/app/learner`, `apps/mobile/src/screens`, `apps/mobile/src/components`: none).
- **Work items.** Codex CX3-5 (`handoff-codex.md:160`: "Web learner navigation, subject browser … per D12"), Antigravity AG3-1 (`handoff-antigravity.md:124`: the four destinations in `nav-registry` and mobile) and Devin DV3-6 (`handoff-devin.md:207`: subject-first projections, subject visibility).
- **Held.** DV2-8, the server proposal, waits at Gate B (`lead-status.md:422,424`), and Gate B waits on D7.

So a subject browser fed by a server projection cannot ship under the switch-on rules. The client-only half can be built now (P5): subject → topic area → skill from the existing catalogue, behind a new flag, with the tutor roster removed from the learner page.

Defects on the current page:

| # | file:line | Problem |
| --- | --- | --- |
| E1 | `StagesClient.tsx:334-336,600-612` | "Made for you today" lists up to `recCount` ready runs with no de-duplication. Three "Math lesson · Nova · Math" cards are the same tutor's runs. Also a second "made for you" next to the home's |
| E2 | `StagesClient.tsx:835` (`MadeForYouCard`) | "Nova · Math": tutor name heading a learner card (D12 owner's answer) |
| E3 | `StagesClient.tsx:617-640` | "Recently visited" chips by tutor name with "9 days ago" |
| E4 | `StagesClient.tsx:640-670` | Goal chips tinted with each tutor's colour (`shell?.tint`). Closest to the approved intent, but keyed to tutors |
| E5 | `StagesClient.tsx:676-722` | "The whole team · 14 tutors · every subject stays available" roster, 14 `TutorCard`s, robot or letter avatars (`:78` `/images/tutors/`), "Meet Nova →" (`:939`), "FOR YOU" / "RECENT" pills (`:900-904`). Breaks D12 items 1, 6 and 8, and the "14 AI tutors" retirement (`DECISIONS.md:189`) |
| E6 | `StagesClient.tsx:983-988` | CORE / EXPANSION tier pills (billing tier) |
| E7 | `StagesClient.tsx:1017-1023` | `LearnerNextStep` mounted under **every** tutor card whose outcome is not `ready`. One readiness state is repeated 14 times ("Practice is ready. A lesson for your goal isn't ready yet. [Practice]" / "An educator can help find an available activity. [Ask an adult]") |
| E8 | `StagesClient.tsx` (level bars "Level N · your path") | Path keyed by tutor (`/learner/path/[tutorId]`) |
| E9 | `StagesClient.tsx:724-740` | Homework card in hard-coded teal hexes (`#99F6E4`, `#F0FDFA`, `#0F766E`), outside the D1 palette |
| E10 | `StagesClient.tsx:690-697` | 48 px "See all" button and hard-coded `#5B4B8A`, `#F8F5FF`. Under the 64 px floor |

## F. Tutor names, art and "tutor" wording on learner surfaces (D12)

D12 items cited:
- **i1** "The learner sees 'Math: Fractions', not a tutor's name."
- **i2** "One consistent guide in every lesson … no free chat in lessons; help is a closed set of actions: Read it to me, Show me again, Hint, Break, Get my adult."
- **i3** "The conversational AI tutor lives only in homework help."
- **i6** Destinations.
- **i8** "the subject tutors' characters leave learner screens."
- **Owner's answer** (`:192`): "A tutor appears by name only in homework help."

Web (all live: Stage, Experience V2 or the default learner pages):

| Surface | file:line | What | D12 |
| --- | --- | --- | --- |
| Today (Stage, new design) | `components/learner/stage/TodayTasks.tsx:33` | `/images/tutors/${tutorId}.png` art on every task | i8 |
| Today (Stage) | `messages/en.json` `todayTasks.browse` "Choose a tutor" (`TodayTasks.tsx`, More links) | wording, and the link goes to the tutor roster | i1, i6 |
| Today (legacy) | `learner/today/TodayPlanCard.tsx:93-100,170-175`; `learner.today.titles.buildNext` "Next step with {tutor}"; `metaLine*` | name, avatar | i1, i8 |
| Today (legacy) | `learner/WhyThisDrawer.tsx:64` | `TutorAvatar` | i8 |
| Home (legacy V2) | `learner/LearnerHomeV2.tsx:93-94,469-470,807-815`; `learner/home/MissionCard.tsx:85,124,204-206`; `learner.home.mission.withTutor`, `pickTutor*`, `learner.home.tutors` | name, avatar, "Pick a tutor" | i1, i8 |
| Learn | `learner/StagesClient.tsx` (section E) | roster, names, art, "Meet {name}" | i1, i6, i8 |
| Path | `learner/PathMapClient.tsx:42,54,110`; `learner.progress.pathTitle` "{tutor}'s path" | name in heading; tutor-keyed route `/learner/path/[tutorId]` | i1 (the route may stay as an internal ID per "Unchanged") |
| Tutor preview | `learner/TutorPreviewClient.tsx` (14 sites); `learner.preview.pickAnotherTutor` | name, art | i1, i8 |
| Lesson header | `learner/lesson-shell/LessonHeader.tsx:80,93,99` | avatar and the tutor's name as the lesson **h1** | i1, i8 |
| Lesson loading | `LessonShellClient.tsx:812` `states.loadingTitle` {tutor} | name | i1 |
| Lesson chat | `LessonShellClient.tsx:2062` "Ask {tutor} about this step"; `lesson-shell/ChatDrawer.tsx:209-317` (avatar, "Chat with {tutor}", placeholder); `lesson-shell/TalkBar.tsx` | **free chat with a named tutor inside lessons** | i2, i3 |
| Lesson help | `lesson-shell/SupportTray.tsx:251` "Ask {tutor}", `:276` "Review with {tutor}", `:391-392`; `FeedbackBanner.tsx:63-64` | name; "ask tutor" is not in the five help actions | i2 |
| Lesson studios | `lesson-shell/teaching/domains/{vigor,spark,sage,pixel,muse,forge,compass,chrono}/*Studio.tsx`, `explainer/ExplainerCard.tsx`, `ExplainerPlayer.tsx`, `PreSymbolicLesson.tsx`, `GoalCard.tsx`, `DomainSurfaceSlot.tsx`, `AttemptSyncStatus.tsx`, `LessonStateScreen.tsx` | per-tutor name or art | i8 |
| Kindergarten | `learner/kindergarten/KLessonStep.tsx`, `KStageClient.tsx` | name or art | i8 |
| Review | `learner/review/ReviewCheck.tsx` | name | i1 |
| Projects | `learningExperience.projects.tutorIdeas`, `tutorSuggestion`, `askTutorFeedback` ("Ask the tutor for feedback") | wording | i3 |
| My work | `learner.work.subtitle`, `emptyBody`, `homeworkContext` | wording | i1 |
| Nav | `packages/nav-registry/src/registry.ts:32` id `tutors`; `learner.nav` also lists Quizzes, Rewards, Play | destinations | i6 |
| Catalog | ~110 learner-facing strings in `en.json` contain `{tutor}` or "tutor": `learner.lesson` 54, `learner.stages` 14, `learner.home` 10, `learner.today` 5, `learningExperience.projects` 5, `learner.progress` 4, `learner.work` 4, … | wording | i1, i3 |

Mobile:
- **Today (Stage):** `components/learner-stage/TodayTutorArt.tsx:6-22` (all 14 PNGs), used by `learner-stage/TodayTasks.tsx:13`.
- **Home:** `screens/LearnerHome.tsx:411-423,659-664,779-855` ("Continue with {tutor}", `presymPlay`).
- **Legacy Today:** `components/today/TodayPlanCard.tsx:58-65`, `WhyThisSheet.tsx`.
- **Learn:** `screens/Tutors.tsx:472-495` (roster).
- **Lesson:** `screens/TutorStage.tsx` and `screens/TutorPreview.tsx` (whole tutor screens), `screens/Path.tsx:34-47`, `components/lessonShell.tsx:355,712-713,1389`, `lessonShellW2.tsx`, `LessonChat.tsx` (in-lesson chat), `explainerShell.tsx`, `TeachingStudioNative.tsx`, `teaching/domains/*/…StudioNative.tsx`, `kindergarten/KLessonStepNative.tsx`, `KStageNative.tsx`, `ReviewCheck.tsx`, `AttemptSyncCard.tsx`.
- **Nav:** `mobile.nav.tutor`.

Allowed: homework help (`learner/homework/*`, mobile `Homework.tsx`, `homeworkJourney.tsx`) per D12 item 3 and the owner's answer.

## G. Old palette or components on switched-on learner pages

- **D1 reference** (`DECISIONS.md:58-64`): cool white page, white cards, violet-tinted ink `#28233F`; learner Start `#6331C8`; Inter by default; violet in at most one more place.
- **D11/D13 floor:** 64 px learner targets (`:204`).
- **The new learner design is the Stage system:** `components/learner/stage/*` with `data-learner-stage`, `StageAction`, `TodayTasks.module.css`, targets 56-64 px.

| Page | file | Evidence |
| --- | --- | --- |
| `/learner/projects`, `/learner/projects/[id]` | `ProjectsExperience.tsx`, `ProjectWorkspace.tsx` | Adult `Card`/`Button` primitives, underlined `text-primary` links, native `<select>`/`<textarea>`, `min-h-11`/`min-h-12` (44/48 px; `inner-pages.module.css` raises them to 48, not 64). Five `emerald`/`slate`/`violet` Tailwind literals in the workspace. No `data-learner-stage` |
| `/learner/portfolio` | `PortfolioExperience.tsx` | same primitives, 5 × `min-h-1x` |
| `/learner/voice` | `VoiceExperience.tsx` | same, 14 × `min-h-1x` |
| `/learner/downloads` | `DownloadsExperience.tsx` | same shell (`inner-pages.module.css`) |
| `/learner` legacy | `TodayScreen.tsx`, `TodayPlanCard.tsx` | 41 raw Tailwind palette classes (`slate-600/900`, `amber-50/800`, `violet-50/600/900`, `emerald-*`, `red-50/700`), a 44 px retry button |
| `/learner/stages` | `StagesClient.tsx` | 12 hard-coded hexes, 6 sub-64 px targets |
| all inner learner pages | `apps/web/src/app/learner/inner-pages.module.css:1-60` | `--learner-warm-page`/`--learner-warm-ink` ("warm" names; D1 says forest-on-cream is not the default; I did not trace the token values), 6 px radii, 48 px min targets |

---

# Fixing prompts

Shared rules: paste these with every prompt. They come from `learner-switch-on/README.md`.

> Base branch: `claude/611-switch-on`. Create your own branch from it (`<agent>/611-<topic>`), push only to that branch. Do not open a pull request, do not push to any branch that has one, and do not start, re-run or cancel any GitHub Actions workflow. Do not touch staging or production, and change no flag lines. Write each new test so it fails on today's code first, then make it pass. Never skip, disable, loosen or delete a test, and never lower a floor. If an existing assertion pins behaviour this prompt changes, replace it with an assertion of the new behaviour and list it in your report. Stop and report if the work needs a migration, a new route, a contract change or a permission change this prompt does not name. Commit trailer `Lane: <agent>`, no model names in commits or files. When done, write `docs/agent-handoff/platform-redteam-2026-12-13/learner-switch-on/report-<agent>-<topic>.md` on your branch (commits, every test run with counts, what you did not run) and report to the lead.

### P1: A server enum must have a message key in every locale (any agent; web and mobile)

> **Goal.** Production prints raw key paths (`learningExperience.projects.responseModes.writing`) because components build keys from server enums that `apps/web/messages/en.json` does not cover. next-intl's default `getMessageFallback` returns `namespace.key`; the app sets neither it nor `onError` (`apps/web/src/app/layout.tsx:107`, `apps/web/src/i18n/request.ts:177`). Mobile shows "Unavailable" for the same gap (`apps/mobile/src/i18n-resolve.ts:85-104`). Make the gap impossible to ship.
>
> 1. **Registry.** Create `apps/web/src/i18n/server-enum-keys.ts`. It exports a list of `{ prefix: string, values: readonly string[], keyOf?: (v) => string }` where `values` is IMPORTED from the contract, never copied. Register at least:
>    - `learningExperience.projects.responseModes` ← `PROJECT_RESPONSE_METHODS`;
>    - `learningExperience.projects.photoStates` ← `MEDIA_STATUSES`;
>    - `learningExperience.voice.requestKeys` ← `SUPPORT_REQUEST_KEYS`;
>    - `learningExperience.voice.cardFields` ← `SUPPORT_CARD_SECTIONS` (with `keyOf`);
>    - `learningExperience.coLearning.option` ← `CO_LEARNING_ADULT_ACTIONS` (with `keyOf` for `request_human_support`);
>    - `learningExperience.voice.goalStates` ← `LEARNER_GOAL_STATUSES`;
>    - `learningExperience.supportRequests.audiences` ← `PORTFOLIO_SHARE_AUDIENCES`;
>    - `learningExperience.classroom.attendanceValues` ← `CLASSROOM_JOIN_STATUSES`.
>
>    All of these come from `packages/aivo-intelligence-contracts/src/learning-experience.ts`. Add the other learner-facing enums you find in `apps/web/src/components/{learner,learning-experience}` and `apps/mobile/src/screens/Learner*.tsx`.
> 2. **Test** `apps/web/src/i18n/__tests__/server-enum-keys.test.ts`. For every entry, every value and every locale in `@aivo/i18n-contract` `SUPPORTED_LOCALES`, the key resolves to a non-empty string **in that locale's own catalog** (`apps/web/messages/<locale>.json`, not the English-merged one), with the same ICU arguments as English. It must fail today on responseModes (writing, diagram, photo_of_physical_work, selection, aac, scribed), photoStates (`deleted`), requestKeys (all 17) and coLearning.option (`resume_coaching`).
> 3. **Coverage test.** In the same file, scan `apps/web/src/components/{learner,learning-experience}` and `apps/mobile/src/{screens,components}` for `t(` template literals with `${…}`. Each one must either start with a registered prefix, be inside a `t.has(` guard on the same or the previous line, or carry a `// i18n-dynamic: <reason>` comment. A new unregistered dynamic key fails the build. List the current unannotated ones (about 130 in those folders) in your report, rather than mass-annotating them blindly.
> 4. **Add the keys** in all 10 locales through the repo's i18n process (`scripts/i18n`, `apps/web/src/i18n/__tests__/coverage.test.ts` must stay green). Remove `responseModes.text`/`.photo` if nothing else reads them. Type each lookup as `Record<ContractType, …>` or use `keyOf`.
> 5. **Production fallback.** Propose in your report, but do not merge without the lead, a `getMessageFallback` + `onError` pair in `layout.tsx` and `request.ts`. It should never return a key path in production, return an empty string, and record the missing key name through `fallbackTelemetry.ts` (no message values), the same way mobile does. Changing it hides defects, so it ships only with step 2 in place.
> 6. **Mobile.** Add a Jest test `apps/mobile/src/__tests__/server-enum-keys.test.ts` that runs the same registry against the merged mobile catalogs (`mergeCatalogOverlay`), and expects `resolveMessage` never to take the defect path for any registered value. Also report the 26 `evidenceForm.*` keys the mobile overlay lacks in all 9 locales (`apps/mobile/src/messages/<locale>.json`).
>
> **Tests to run:** `cd apps/web && npx vitest run src/i18n` and `cd apps/mobile && npx jest src/__tests__/server-enum-keys.test.ts`.

### P2: Projects page: no key paths, no raw subject keys, no capability dump (Codex; web, plus the mobile parity check)

> Read `apps/web/src/components/learning-experience/ProjectsExperience.tsx` and `ProjectWorkspace.tsx`. In production, "Start a project" prints one line per subject × response method from `getProjectCapabilities` (the server sends 16 subjects × 8 methods, `services/learning-svc/src/services/projects/templates.ts:194,251-258`). Each line is `{cell.subjectKey}: <key path | English server explanation>`.
>
> 1. Remove the capability list at `ProjectsExperience.tsx:109-113`. After the learner picks a template, show that template's `responseMethods`, limited to methods whose cell is not `unsupported` for every one of the template's `subjectKeys`. Use localized labels from `learningExperience.projects.responseModes.*` (from P1) and an icon each. Mark `supported_with_adult` methods with a localized "with a grown-up" tag. Show nothing for unsupported methods.
> 2. Never render `cell.explanation` (server English). Where a note is needed, add client keys `learningExperience.projects.methodNote.{selection_unsupported,aac_with_adult,scribed_with_adult,audio_private,photo_private}` in all locales.
> 3. Wherever a subject is named, use `subjectDisplayName(key, tsn)` from `apps/web/src/lib/subjects/canonical.ts` with `useTranslations("subjectNames")`. Never `cell.subjectKey`.
> 4. `ProjectWorkspace.tsx:102,111`: replace the per-cell unsupported list with at most one localized line per method across the project's own subjects, or remove it.
> 5. `ProjectWorkspace.tsx:324`: format revision times with next-intl `useFormatter().dateTime`.
> 6. **Tests** (new, in `apps/web/src/components/learning-experience/projects-copy.test.tsx`, using `renderWithIntl` from `apps/web/src/test/render-with-intl.tsx` with the REAL catalogs):
>    - feed `getProjectCapabilities` a full matrix built from `PROJECT_RESPONSE_METHODS` × the 16 `SubjectId`s, using the server's support rules (selection unsupported except math; aac and scribed `supported_with_adult`);
>    - assert `intlErrors` is empty;
>    - assert no text node matches `/learningExperience\.|\b[a-z]+_[a-z_]+\b|There is no reviewed|^(reading|math|science|social-studies|executive-function):/`;
>    - assert the start card shows at most 8 method chips;
>    - run it for `en`, `es` and `ar`.
>
>    The existing mocks with `cells: []` (`learning-experience.test.tsx:167,319,331`) stay; add the full-matrix case beside them.
> 7. Mobile parity: confirm `apps/mobile/src/screens/LearnerProjects.tsx` and `LearnerProjectWorkspace.tsx` render no capability cells or raw keys (A3 `photoStates.deleted` is covered by P1). Add a native test if they do.
>
> **Out of scope:** restyling (P6) and the server's English template, objective and milestone content.

### P3: Learner voice: request keys and card fields (Codex web, Antigravity mobile)

> `apps/web/src/components/learning-experience/VoiceExperience.tsx:45` and `AdultSupportRequests.tsx:76`, plus mobile `apps/mobile/src/screens/LearnerVoice.tsx:214` and `ParentSupportRequests.tsx:85`, render raw `requestKey` / `entry.key` values (`more_time`, `show_me_first` …) when a request has no own-words expression. Render `t("learningExperience.voice.requestKeys.<key>")` (keys from P1) for keyed requests, and the learner's own words for `own_words`. Replace the three hand mappings of `useful_supports`/`usefulSupports`/`helpfulSupport` with one exported `supportSectionKey(section)` and use it on web and mobile.
>
> **Tests:** a `renderWithIntl` test with a card whose requests are all 17 `SUPPORT_REQUEST_KEYS` with `expression: null` asserts no text matches `/\b[a-z]+_[a-z_]+\b/` and `intlErrors` is empty, for the learner view and the adult view. Add the mobile Jest equivalent.

### P4: Learner home `/learner`: one Today, the learner sees no planner or adult state (Codex web; Devin for `composer.ts`; Antigravity mobile parity)

> **Context.** `apps/web/src/components/learner/today/TodayGate.tsx:76-80` shows the Stage home (`TodayTasksEntry` → `components/learner/stage/TodayTasks.tsx`) only when `learnerStageEnabled` (`apps/web/src/server/services/learner-stage-config.ts:13-40`) is true. Otherwise it shows the legacy `TodayScreen`. The approved Today is `design/samples/2026-12-clean/d12/index.html`: one "Next up" card (subject · topic, title, Start), then "Here if you need it" (Calm corner, Get my adult, Talk board), with loading, empty, error and offline states. D12 (`docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md:169-196`) puts subject names only on learner screens.
>
> 1. **Flag stability.** `apps/web/src/hooks/useLearnerStageFlag.ts` polls every 30 s, and `apps/web/src/lib/api/learner-stage.ts:3-10` maps any failure to `false`, so one failed poll swaps the learner to the legacy design. Keep the last known value on a failed or non-OK read, and change only on a successful answer.
>    - **Test:** initial true, then a rejected fetch, then the hook still returns true. An explicit `{ learnerStageV1: false }` still turns it off.
>    - In `learnerStageEnabled`, log which branch returned false (`provider`, `lti`, `impersonation`, `status`, `timeout`) without user data, so the lead can see why a production learner got the legacy home. Do not change the policy itself (impersonation and Clerk exclusions stay).
> 2. **Legacy `TodayScreen` while it remains the fallback** (D21 removes it later). Remove from the learner view:
>    - `howMade` (`TodayScreen.tsx:202-210`);
>    - the subline's minutes (`:138-146`);
>    - `planDay` (`:225`);
>    - `planMayBeIncomplete` + `retryPlan` (`:231-244`);
>    - `partialBanner` / `degradedBanner` (`:147-152,184-191`);
>    - the `noTimers` footer (`:322`);
>    - the per-card "Why this next?" (`TodayPlanCard.tsx:226-247`).
>
>    Keep `adultWillHelp` only if it is the learner's one cue that a grown-up must choose. Show one action per card: no status pill that repeats the CTA (`TodayPlanCard.tsx:103-122` gives "Start" + "Start"). Keep `done` and `required`.
>    - `TodayGate.test.tsx:282` asserts the incomplete-plan line as "learner-safe workload guidance". Replace that assertion with one that the line is absent and the plan still renders, and list it in your report. Do not delete the test.
> 3. **No tutor on Today** (D12 item 1, item 8, the owner's answer at `DECISIONS.md:192`).
>    - In `TodayPlanCard.tsx:93-100,170-175`, show the subject (translated, see step 4) and a neutral subject icon. No `item.tutor.name`, no `/images/tutors/*`.
>    - Retire the `{tutor}` parameter from `learner.today.metaLine*` and `titles.buildNext`.
>    - In the Stage home, `TodayTasks.tsx:33`: replace tutor art with a subject icon; `todayTasks.browse` "Choose a tutor" becomes "Choose a subject".
>    - Mobile: the same in `apps/mobile/src/components/learner-stage/TodayTutorArt.tsx` (or its use in `learner-stage/TodayTasks.tsx`) and `components/today/TodayPlanCard.tsx`.
> 4. **Server copy** (`apps/web/src/server/services/adaptive-plan/composer.ts`; Devin):
>    - Discovery titles at `:1003-1011` are hard-coded English. Emit `titleKey` (the VM already supports `titleKey` + `titleParams`, see `resetBreak` at `:1060`) and use `discoveryHold.waitingTitle` / `waitingBody` for `awaiting_adult`, including `awaiting_guardian_approval`. The learner keeps a waiting state; it must not name a review or a learning profile.
>    - Remove `tutor: tutorRef("nova")` from the Discovery item (`:1028`), and give Discovery no `kind: "build"` kicker on the client.
>    - Send `subjectKey` instead of the English `TutorShellDefinition.subject` label (`packages/lesson-shell/src/registry.ts:59-205`) and translate it with `subjectNames` on the client. If this changes the wire shape of `TodayPlanApiVM` (`apps/web/src/lib/api/adaptive-plan.ts`), it is additive; stop and report if it is not.
> 5. **Required, blocked items.** In `TodayScreen.tsx:167-174`, a `required` item that is `unavailable` (Discovery waiting) must not sit under "Other choices" with a red "Preparing" pill. Render it as the home's waiting state above the plan (reuse `DiscoveryReadyCard`), with neutral colour.
> 6. **Tests** (`apps/web/src/components/learner/today/today-learner-copy.test.tsx`, `renderWithIntl`, en and ar):
>    - with a plan carrying `workloadSourceState: "partial"`, `envelope.state: "degraded"`, a Discovery `awaiting_guardian_approval` item and a reset item, assert the rendered text contains none of: `How Aivo made this plan`, `may be incomplete`, `fallback activities`, `syncing`, `reviewing your learning profile`, `Why this next`, `No timers`, any tutor display name from `listTutorShells()`;
>    - assert no `img[src*="/images/tutors/"]`;
>    - assert exactly one element with the CTA text per card;
>    - assert all targets are at least 64 px where the density allows (D11/D13 floor);
>    - add the `composer.ts` unit test that no item `title` is a hard-coded English string when `titleKey` is set.
>
>    Mobile: a Jest test for `TodayTasks` with no `TodayTutorArt` image.

### P5: Learn page: subjects first, no tutor roster (Codex web; Antigravity mobile; Devin only if a projection is needed)

> **Context.**
> - `apps/web/src/app/learner/(app)/stages/page.tsx` renders `apps/web/src/components/learner/StagesClient.tsx` unconditionally, as the nav "Learn" (`packages/nav-registry/src/registry.ts:32`, id `tutors`).
> - It shows "Made for you today" with duplicate same-tutor cards (`:334-336,600-612`), "Recently visited" tutors (`:617-640`), and "The whole team · 14 tutors" (`:676-722`), with per-tutor CORE/EXPANSION pills (`:983-988`), "Meet {name}" (`:939`), level bars, and a `LearnerNextStep` card repeated under every tutor (`:1017-1023`).
> - Mobile: `apps/mobile/src/screens/Tutors.tsx`.
> - D12 (`DECISIONS.md:169-196`): subject → topic area → skill from `packages/skill-graphs/data/catalogue.generated.json` (`subject`, `subDomain`); the Tutors tab becomes Subjects; default subjects are Reading, Writing, Math, Science, Social studies, Geography plus the four support areas; the others only when an adult enables them; subject names only; the Cloud Coach is the one character.
> - Design: `design/samples/2026-12-clean/d12/subjects.html` (`report-codex-wave2.md:141,170,245`). Work items CX3-5 (`handoff-codex.md:160`) and AG3-1 (`handoff-antigravity.md:124`).
> - The server projection (DV2-8, DV3-6) waits at Gate B (`lead-status.md:422`). **Do not build server projections, routes or migrations.**
>
> 1. **Client-only Subjects page.**
>    - Build `apps/web/src/components/learner/subjects/SubjectsBrowser.tsx`: subject tiles → topic areas → skills from the catalogue, with Stage primitives (`StageAction`, `data-learner-stage`) and 64 px targets.
>    - Starting a skill launches through the existing lesson-start path for that subject. Map subject to the internal tutor slug only in code (D12 "Unchanged"); never display it.
>    - Visibility: the D12 default set. Optional subjects show only if the learner's existing entitlement and availability data says an adult enabled them. If no such signal exists, show the default set and report the gap. Do not invent a permission.
> 2. **Mount it behind a new flag** `AIVO_FEATURE_LEARNER_SUBJECTS_V1` (default false in `@aivo/feature-flags` and `infra/k8s/web/base/feature-flags-configmap.yaml`; no overlay changes). When the flag is on, `/learner/stages` renders `SubjectsBrowser` and the nav label is "Subjects". Old `/learner/stage/[tutorId]` and `/learner/path/[tutorId]` links keep resolving (`LEAD-INTEGRATION.md:80`). A new flag counts as a config change: stop and ask the lead first if the README rules forbid it.
> 3. **With the flag off, fix the current page's learner-facing leaks anyway:**
>    - remove the tier pills (`:983-988`);
>    - render one `LearnerNextStep` for the page (the most relevant outcome), not one per tutor (`:1017-1023`);
>    - de-duplicate "Made for you today" by subject or run identity and title (`:334-336`);
>    - replace the tutor names in `MadeForYouCard` (`:835`) and "Recently visited" (`:617-640`) with translated subject names;
>    - move the hard-coded hexes (`:690-740`) to tokens.
> 4. **Mobile** `apps/mobile/src/screens/Tutors.tsx`: the same leak fixes (names, tiers, the repeated `LearnerNextStepNative`). Build a native `SubjectsBrowserNative` behind the same flag only if Antigravity has capacity; otherwise report.
> 5. **Tests.**
>    - Web `renderWithIntl` test of `StagesClient` with 14 tutors, 3 ready runs for nova and readiness `practice_only` for all: no `CORE`/`EXPANSION` text, at most one `[data-testid^="learner-next-step"]`, no duplicate made-for-you titles, no tutor display name.
>    - `SubjectsBrowser` test: the six default subjects plus four support areas render, an un-enabled optional subject does not, and every subject, topic and skill label resolves without `intlErrors`.
>    - Mobile Jest equivalents.

### P6: Tutor names and art leave learner surfaces outside homework help (Codex web, Antigravity mobile)

> D12 (`docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md:169-196`) applies:
> - items 1, 2, 3 and 8;
> - the owner's answer: "subject names only … A tutor appears by name only in homework help";
> - "Unchanged": tutor keys stay as internal IDs in routes, billing and the persona registry.
>
> 1. **Guard test first.**
>    - Web: `apps/web/src/components/learner/__tests__/no-tutor-identity.test.tsx` renders, with `renderWithIntl` (en) and fixtures, `TodayTasks`, `TodayScreen`, `StagesClient` (or `SubjectsBrowser`), `LessonHeader`, `SupportTray`, `FeedbackBanner`, `PathMapClient`, `WorkFeedClient`, `ProjectWorkspace` and `ReviewCheck`. It fails if any text node contains a display name from `listTutorShells()` (Nova, Sage, Spark, Chrono, Pixel, Echo, Harmony, Atlas, Cadence, Vigor, Lingua, Forge, Compass, Muse), if any `img` has `src` under `/images/tutors/`, or if any `TutorAvatar` mounts.
>    - Add a catalog test: no string under `learner.*`, `todayTasks.*`, `learnerStage*`, `learningExperience.projects.*` or `mobile.nav.*` contains `{tutor}` or the word "tutor", except under `homeworkHelper.*` and an explicit allow-list you justify in the report.
>    - Mobile: a Jest test over `learner-stage/TodayTasks`, `LearnerHome`, `Tutors`, `Path`, `lessonShell` for the same names and for `TodayTutorArt` images.
> 2. **Fix the call sites** listed in `design-sweep/learner-glitches.md` section F. Use subject names via `subjectNames`, and the Cloud Coach (`apps/web/public/assets/cloud-coach.png`, D12 item 8) as the only character. In lessons, "Ask {tutor}" and the chat drawer (`lesson-shell/ChatDrawer.tsx`, `SupportTray.tsx:251,276`, `LessonShellClient.tsx:2062`, mobile `LessonChat.tsx`) become the five fixed help actions of D12 item 2. If removing in-lesson chat needs a server or contract change, stop and report it as AG3-6 / CX3-5 work instead.
> 3. **Do not touch** homework help (`components/learner/homework/*`, mobile `Homework.tsx`, `homeworkJourney.tsx`), routes or billing.

### P7: Switched-on learner pages on the learner design system (Codex)

> D1 (`DECISIONS.md:58-64`): white page and cards, violet-tinted ink, learner Start `#6331C8`, violet in at most one more place, Inter by default. D11/D13: learner targets of at least 64 px (`DECISIONS.md:204`). The new learner design is the Stage system (`apps/web/src/components/learner/stage/*`, `data-learner-stage`, `StageAction`, `TodayTasks.module.css`). The pages `/learner/projects`, `/learner/projects/[id]`, `/learner/portfolio`, `/learner/voice`, `/learner/downloads` (`components/learning-experience/{Projects,ProjectWorkspace,Portfolio,Voice,Downloads}Experience.tsx`) and the legacy `TodayScreen`/`TodayPlanCard` use adult `Card`/`Button` primitives, underlined text links, raw Tailwind palette classes (`slate`, `emerald`, `amber`, `violet`, `red`) and 44-48 px targets.
>
> Ask the lead first whether D12 item 6 ("Projects, portfolio and voice stay off") means these pages are being retired. If yes, do only the target-size and palette fixes needed for any page still reachable. Otherwise:
> - move them onto the Stage primitives and tokens, with no raw palette classes and no hex literals in these files;
> - every interactive element at least 64 px.
>
> **Tests:**
> - a source test that greps these files for `\b(text|bg|border)-(slate|emerald|amber|violet|red|teal)-\d` and `#[0-9A-Fa-f]{6}`, and fails on any match;
> - a jsdom test that every button or link in each page has `min-height` of at least 64 px computed through the Stage target variable;
> - axe (existing harness) on each page in en and ar.
