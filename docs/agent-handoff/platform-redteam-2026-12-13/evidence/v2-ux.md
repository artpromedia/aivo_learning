# Aivo Studio v15 ("V2") vs aivo_learning main@8771b9f1: UI/UX and full-stack red-team review

Reviewer role: senior UI/UX design engineer plus senior full-stack engineer. Read-only review on 2026-12-13.
Sources:
- Design bundle: the Aivo Studio v15 handoff, committed at `design_handoff_aivo_studio_v15/` (read as text; none of its scripts were run).
- Repo: main 8771b9f1. The working branch `claude/laughing-ritchie-8qm4se` is main plus b208d337, which only adds `design_handoff_aivo_studio_v15/`.
- Branch check: `git diff origin/main origin/claude/busy-goldberg-upcblj` on every cited path touches only platform-admin manifests, identity Helm values, ai-svc production values and external secrets. No experience, studio or learner flag differs. origin/main 8771b9f1 is itself the merge of PR #595 from that branch.

Repo paths below are relative to the repository root. "Unverified" marks claims I could not confirm from files.

---

## 0. Executive answer

Production shows "version 1" because main contains no V2 learner UI. The V2 bundle says so itself: `Integration/Evidence.md` reports the Studio is not wired into learner entry points, and states that flipping `learnerExperienceV2` cannot install screens. Main's flag of that name changes only the wording of a grade-free task label, and it is not even present in the web ConfigMap. Only three V2-related pieces are live in production:
1. the account-entry and PIN access design;
2. the org-admin v2 shell;
3. a V2-style "Share a sandwich" demo on the marketing site.

Visitors therefore see V2 on the public site and then V1 once signed in. That mismatch is the most likely source of the owner's report.

---

## 1. Why production shows V1: per-surface flag map

Flag mechanics:
- Enterprise flags are read from `process.env` once, at module load: `packages/feature-flags/src/enterprise-flags.ts:539` `export const enterpriseFeatureFlags = resolveEnterpriseFlags();`. A value is therefore global per pod, not per tenant.
- `learnerExperienceV2` and `adultExperienceV2` are declared at `enterprise-flags.ts:29-30` and default to false at `:245-246`.
- `learnerStageV1` is per learner. It is fetched from identity `/api/users/me/flags` (`apps/web/src/lib/learner-stage-config.ts:9-31`).

| Surface | Code on main | Gate | Production value (evidence) | Status |
|---|---|---|---|---|
| Learner Home / Today | `apps/web/src/components/learner/today/TodayGate.tsx:75-78` routes to TodayTasksEntry when learnerStageV1 is on; otherwise LegacyTodayGate, then TodayScreen or LearnerHomeV2 (`:153-184`). Mobile: `apps/mobile/src/screens/LearnerHome.tsx:62`, `apps/mobile/src/components/today/TodayGate.tsx:56` | `AIVO_FEATURE_LEARNER_STAGE_V1` (an older redesign, not V2) | "false": `infra/k8s/web/base/feature-flags-configmap.yaml:58`; `infra/k8s/base/enterprise/feature-flags-configmap.yaml:257` | Not built (V2 home does not exist) |
| Today's plan as its own view | none. The nav registry has Home, Tutors, My work and Rewards, with Calm pinned; there is no Plan (`packages/nav-registry/src/registry.ts:24-117`) | none | n/a | Not built |
| Studio lesson frame (stage) | `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:71` (learnerStageV1), `:98` passes `unifiedStudioEnabled={process.env.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO === "true"}`; `LessonShellClient.tsx:1667-1668` | `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` | Absent from the web base map and the production overlay (`infra/k8s/web/overlays/production/kustomization.yaml:47-76`). Only staging adds it (`infra/k8s/web/overlays/staging/kustomization.yaml:103`) | Built but off. The host itself is not V2: `LearningStudioHost.tsx:129-133` uses Tailwind slate/indigo (`bg-indigo-600`) |
| Assigned sequence `/learner/studio/[occurrenceId]` | `studio/[occurrenceId]/page.tsx:14-16` | same | same | Built but off; not V2 |
| Mobile Studio | `TutorStage.tsx:1425-1426`, `StudioSequence.tsx:112-113` | `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` (inlined at build) | "true" only in preview (`apps/mobile/eas.json:34`); "false" in production (`:51`) and production-focus-future (`:69`) | Built but off; not V2 |
| learnerExperienceV2 | Only `packages/lesson-shell/src/answer-key.ts:273-285` (`learnerProjectors(v2)`), which rewrites `projected.studioTask` labels to grade-free text. Consumers: web store.ts:745,1050, answerPersistence.ts:299, api/lesson-shell/[sessionId]/route.ts:36; learning-svc sessions.ts:2426 and lesson-shell.ts | `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` | Not present in either ConfigMap or in any Helm values file. Default false | Built (label copy only), off, and has no UI effect |
| CI guard for the above | `scripts/ci/check-web-feature-flags.mjs:139` regex `\bflags\.${key}\b` | n/a | The regex does not match `enterpriseFeatureFlags.learnerExperienceV2` (capital F), so the missing key passes CI | Defect |
| Sign-in / PIN / profile (access design) | `apps/web/src/app/learner/pin/page.tsx` (`aivo-access-learner`); `account-access.css:1-34,177-189`; `access-entry.ts:4-5`; mobile `accountEntry.ts:2-3`, PinPad, PinGate | `AIVO_AUTH_ENTRY_V2` (plus Clerk) | "true": web map `:204`, enterprise map `:264`, `eas.json:50,68` | Built to V2 and live. Deviation: DM Sans instead of Nunito |
| Parent, caregiver, teacher and therapist workspaces | parent 53 pages, caregiver 17, teacher 33, therapist 13; mobile 41 adult screens. `/adult-workspace` has 27 screen IDs (`packages/adult-journeys/src/ui.ts:5-33`), styled family-editorial (`workspace.module.css:1,22`: #143f35, #6836aa) | `AIVO_FEATURE_ADULT_EXPERIENCE_V2` | "false" (`web map :198`). Its only UI read is `parent/home/page.tsx:58` `prominent={flags.adultExperienceV2}`, which changes link styling | Old design. No V2 adult register is built |
| Org admin (school/district) | `admin/layout.tsx` uses OrgShell when `orgAdminContext()` passes (`lib/admin/org-admin-v2.ts:26`); shell CSS uses the V2 palette as raw hex (`admin/v2/shell/shell.module.css:1-12`) | `AIVO_FEATURE_ORG_ADMIN_V2` | "true" (`web map :117`) | Built and live. Closest to V2, but tokens are hard-coded |
| Platform-admin control plane v2 | `apps/platform-admin/src/lib/control-plane.ts:4-5` | `AIVO_PLATFORM_CONTROL_PLANE_V2` | Set in no manifest on main or on the branch. Unverified: whether a secret sets it | Built but off |
| Projects, portfolio, voice/Echo, co-learning, classroom live, offline | pages pass `flags.learnerProjectsPortfolio` and similar | various | "false" (`web map :192-196`); staging turns them on (`staging kustomization :104-119`) | Old design, off in production, on in staging |
| Marketing / public site | Gate 3 shell `components/gate3/Shell.module.css:1-30`; `LessonButton.tsx:27`; `Lesson.module.css` (#6331c8, #28233f) | none | Live | V2-style lesson demo, family-editorial shell |

Distinction asked for:
- **Built but flagged off in production:** unified Studio host (web and mobile), platform control plane v2, projects/portfolio/voice/co-learning/classroom live, the learnerExperienceV2 copy projection, adultExperienceV2 (link prominence only).
- **Not built:** every V2 learner screen (home, plan, Studio frame with BeatPath, HelpStrip, the 6-beat path, the 18 new activity templates and 11 v2 versions, the teen register, V2 tutor identities), the V2 adult register, the V2 public site, and the V2 operator theme.

Staging differs from production in about 15 keys (unified studio, generated lessons, scored lessons, voice, speech capture, projects/portfolio, classroom live, LTI, sync, Focus). Anyone comparing staging with production will see a different product, but still not V2.

Production learning-svc runs with `AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"` (Helm production values `:54`). Flagged here for the release owner; I have not investigated it.

---

## 2. V2 to main implementation map

### 2.1 The 33 learner states (from `Integration/learner-integration.csv`; all 66 entry paths exist on main)

Legend:
- **Built**: matches the V2 design.
- **Partial**: behaviour matches V2, visuals do not.
- **Old**: the surface exists in the pre-V2 design.
- **Old/off**: old design and flagged off in production.
- **Missing**: no surface.

| # | Key | V2 surface | Web (main) | Mobile (main) | Notes |
|---|---|---|---|---|---|
| 1 | signin | Sign in | Built | Built | access v2 live; DM Sans |
| 2 | pin | My PIN | Built | Built | 64px learner targets (`account-access.css:177-182`) |
| 3 | interests | My interests | Old | Old | setup flow |
| 4 | meet | Meet my tutors | Old | Old | stages page; no tutor tint or action identity |
| 5 | preferences | How I like to learn | Partial | Partial | support-floor chips exist (`components/learner/setup/catalog.ts:110-119`) |
| 6 | discovery | Discovery Adventure | Old | Old | baseline |
| 7 | entry | Before the lesson | Old | Old | entry-check |
| 8 | home | My Studio | Old | Old | TodayGate / LearnerHomeV2 |
| 9 | plan | Today's plan | Missing | Missing | no Plan destination |
| 10 | path | Tutor path | Old | Old | |
| 11 | tutors | All tutors | Old | Old | |
| 12 | lesson | Studio lesson | Old | Old | 6 stages vs V2's 6 beats; unified host is off and not V2 |
| 13 | recall | Review check | Old | Old | |
| 14 | homework | Bring my homework | Old | Old | |
| 15 | helpwork | Homework help | Old | Old | no Homework tutor identity in tokens |
| 16 | classwork | Classwork | Old | Old | |
| 17 | quiz | Quiz | Old | Old | |
| 18 | projects | Projects | Old/off | Old/off | `learnerProjectsPortfolio` false |
| 19 | project | Project workspace | Old/off | Old/off | |
| 20 | echo | Practice with Echo | Old/off | Old/off | LEARNER_VOICE false |
| 21 | complete | Lesson complete | Old | Old | CompleteOverlay |
| 22 | work | My work | Old | Old | |
| 23 | artifact | What I made | Old/off | Old/off | portfolio |
| 24 | recognition | My collection | Partial | Partial | no streaks already (rewards page comment; mobile `Rewards.tsx:26-32`) |
| 25 | calm | Calm corner | Partial | Partial | mobile `Calm.tsx:344,814,883` |
| 26 | adult | Get my adult | Partial | Partial | honest sent/queued/no_adult/failed states (`GetMyAdult.tsx`) |
| 27 | break | Take a break | Old | Old | BreakOverlay |
| 28 | idle | Are you OK? | Old | Old | IdleCheckInPrompt |
| 29 | saved | Ended early | Old | Old | inside LessonShellClient |
| 30 | settings | My supports | Partial | Partial | setup catalogue |
| 31 | board | Talk board | Partial | Partial | `packages/studio-slices/src/web/CommunicationBoard.tsx` is learner-specific and used only inside Studio sequences (which are off) |
| 32 | exit | Leave My Studio | Old | Missing | web `/learner/exit` is the adult-release screen; mobile has only `navigation/sessionLifecycle.ts` |
| 33 | handback | Back to my adult | Old | Missing | same |

**Counts**

| | Built to V2 | Partial | Old design only | Missing | of which old and flagged off in production |
|---|---|---|---|---|---|
| Web | 2 | 6 | 24 | 1 | 4 |
| Mobile | 2 | 6 | 22 | 3 | 4 |

So V2 visual coverage of learner states is 2 of 33 on each platform (6%), and both are access screens, not Studio.

The activity layer is also unbuilt:
- Main has 11 v1 templates (`packages/lesson-shell/src/generated-activity.ts:164-220`).
- V2 needs 29 tags: 11 at v2 and 18 new at v1, with zero ID/version pairs identical to main's.
- The 8-slot plan (`generated-activity.ts:559-568`) and `LESSON_STAGES` (`packages/lesson-shell/src/types.ts:52`) need a server-to-beat mapping.

### 2.2 Adult design (circle/surfaces.json: parent 28, caregiver 13, teacher 15, therapist 16, plus 8 journeys; 72 surfaces)

This mapping is route-level and approximate (unverified at state level).

| Role | V2 surfaces | Route exists (old design) | Partial | Missing | V2 visual |
|---|---|---|---|---|---|
| Parent | 28 | 24 | 3 (levels/goals, observations, supports) | 1 (life after school) | 0 |
| Caregiver | 13 | about 10 | 2 (sit beside, my tasks) | 1 (help) | 0 |
| Teacher | 15 | about 10-11 | 2 | 2-3 (resources, help, notifications: not in the teacher nav) | 0 |
| Therapist | 16 | about 10 | 0 | about 6 (discipline tools; propose a change, which `services/family-svc/src/routes/therapist.ts:642-645` rejects through a closed-shape allowed set; notifications; calendar route is ""; resources; help) | 0 |

The adult V2 register (Nunito 600, radius 14/20, 44px controls, 48px primary, at most 5 primary destinations; `adult/adult-register.json`) has no counterpart in the repo. Adult screens use either classic purple or family-editorial.

### 2.3 Access design

- All 233 rows of `flows.csv` point to files that exist on main, and the access v2 flag is live. Count: 233 of 233 present and live.
- Per the bundle's own `coverage.csv`, keyboard is Unchecked for 232 rows, screen reader for 233 and native for 233. Treat accessibility as unverified until those checks run.

---

## 3. Design-system conflict

### 3.1 Token conflict table

| Attribute | V2 (`Reference/Visual/design-tokens.json`) | Repo canonical (`packages/design-tokens/tokens.json`) | globals.css / warm web theme | Mobile theme (`apps/mobile/src/theme.ts`) | design/proposal.md (Gate 1) |
|---|---|---|---|---|---|
| Page | #F9F8FE | classic background; `root.access.page` = #F9F8FE (`:92-106`); learner-warm #FAF7F4 (`:337`); learnerStage light #FFFAF1 (`:3-60`) | warm paper #FFFAF1 (family-editorial `:826-838`) | colorWarm paper | #FFFEFA cream |
| Ink | #28233F | access.ink #28233F; family-editorial ink #143F35 | #143F35 forest | forest | forest ink |
| Primary action | #6331C8 | brand.600 = aivo.primary = action.bg #7C3AED (`:155-196`); access.accent #6331C8; warm action.bg #6836AA (`:883+`) | #6836AA | colorWarm actionBg #6836AA | forest #203E36 (purple only for logo and learner accents) |
| Focus ring | #1649AD, 4px, offset 3, white halo | access focus #1649AD; workspace-warm focus-ring-color = violet (`:447`) | violet, the same as action, so focus and selection look alike | violet | not specified |
| Heading font | Fredoka (teen: Nunito 850) | display Fredoka (`:585-592`); warm non-CJK Manrope (`:1133-1141`) | Manrope 750, -0.04em | AivoHeading = Manrope | Manrope |
| Body font | Nunito (learners and adults); Arial "readable" option | body-adult Nunito, body-learner Quicksand; warm: DM Sans everywhere | DM Sans | AivoBody = DM Sans | DM Sans for all, including learners |
| Radii | chip 12, button 18, primary 22, panel 26, dialog 28; teen 15/14/11; adult 14/20 | warm action 999 (pill), card 16, panel 20 | same | radiusWarm action 99 | 6/8/12/full |
| Learner target | 64x64 minimum; start button 206x68 | learnerStage target 56, earlyPrimary 64; register prek2 72, g35 64, g68 48, g912 44 (native same); access learner 64 | per register | min 48, learner tab 56, simple 96 | 48 |
| Adult target | 44 controls, 48 primary | access adult 48 | n/a | 48 | n/a |
| Tutor identity | 15 tutors, each with brand, tint and dark action, plus Homework #0D9488 | brand only, no tint or action, no Homework (`:380-396`; native tutorColor `:1985`) | n/a | brand only | n/a |
| Motion | 160ms; none in reduced and calm modes; no auto-advance | partial | n/a | n/a | n/a |

Repo drift today (literal counts across the repo):
- **Violets:** #7c3aed 492, #6836aa 23, #6d28d9 21, #6331c8 7.
- **Forests:** #143f35 21, #203e36 7.

The repo carries five visual languages at once: classic purple, family-editorial warm, the V2 access/admin palette, the monochrome control plane, and the Gate 3 marketing shell with its own @font-face. Main has also already departed from proposal.md: the warm action moved from forest to violet #6836AA.

### 3.2 Contrast check (my own script; values are WCAG ratios)

- V2 text pairs all pass: muted/page 6.55, later 6.55, done 5.99, ink/highlight 13.30, focus/white 8.11, white-on-action 5.84-8.46, action-on-tint 5.6-7.51.
- Non-text contrast fails 1.4.11 where it carries meaning:
  - line #E4E0EC on white is 1.30; buttonLine is 1.41;
  - seven bright tutor brand colours on white are under 3:1 (sage 2.54, spark 2.15, pixel 2.43, atlas 2.49, vigor 2.28, lingua 2.77, compass 2.80).
- The prototype uses tutor brand only as a 25% border mix, so the risk only becomes real if implementers use brand for icons, progress or selected state.

### 3.3 Recommended resolution (one token source)

1. **Single source:** `packages/design-tokens/tokens.json`. Promote the existing `root.access` group, which already matches V2 exactly, to the global base. Generate the CSS variables and `NATIVE_TOKENS` from it as today. Ban raw hex in TSX and module CSS through a ratchet, starting with `admin/v2/shell/shell.module.css` and `components/gate3/*`.
2. **Themes:** add a `v2` workspace theme and make it the default in `workspace-theme.ts`. Keep `warm` as a one-release rollback (`AIVO_WORKSPACE_THEME=warm`), then retire `classic`.
3. **Colour:** primary action #6331C8 and ink #28233F. Keep #7C3AED as the logo and brand colour only, and remove #6836AA and #6D28D9. Record in design/proposal.md that V2 supersedes its forest and cream decisions, and that the F07 resolution is #6331C8.
4. **Focus:** #1649AD everywhere, including adult and admin, so focus is never the action colour.
5. **Type:** Fredoka for headings and Nunito for body. Both files are already vendored and byte-identical to V2's (29,732 B and 39,128 B); the cost is about +7 KB over Manrope and DM Sans. Keep Atkinson Hyperlegible as the implementation of V2's "readable" font, and log it as a deviation from V2's Arial. Drop Quicksand, and drop Manrope and DM Sans after rollback.
6. **Tutors:** add `tint` and `action` per tutor plus a Homework identity, on both web and native. Forbid tutor `brand` as a text or icon foreground.
7. **Registers:** add learner registers early, middle and teen (radius and type), an adult register (Nunito, radius 14/20, targets 44/48) and an operator theme derived from V2 neutrals for platform-admin.
8. **Targets:** set a 64px floor for every learner register. This replaces g68 48 and g912 44, and the mobile 48 and 56.

---

## 4. Critique of V2 as a market-ready design

### Keep (strong)
- **Honest states:** queued and sent for Get my adult, saved/ended early, and no optimistic success.
- **No pressure mechanics:** no timers, streaks, auto-advance or keyframes; reduced motion and calm mode set motion to none.
- **Support ladder** and the two-selection-per-lesson principle.
- **Accessibility basics:** a blue focus ring distinct from action, text contrast that passes everywhere, 64px learner targets, and AAC language kept separate from lesson language.
- **Home that limits choice:** one Next up card, Today's plan and a resume card (`Studio-home.jpg`).
- **Integration evidence:** the bundle is frank about what is unwired, and all of its integration paths are real.

### Will fail or is not market-ready
1. **No maths numeric entry.** The prototype has keypads only for the PIN. There is no number, fraction or expression template, yet main already renders a number pad (`apps/web/src/components/learner/stage/SpatialWorkspace.tsx:259`). This blocks Nova from grade 3 upward and is serious for grades 6-12.
2. **Teen register is copy-only.**
   - `learner/registers.js` is "A copy-only register".
   - Teen Nova copy is still "Two people packed one sandwich for the train ride", with the same Trains/Ocean/Space/Dinosaurs worlds and the robot bot at 76-120px (`studio.css:195-203`).
   - This contradicts the bundle's own P-principle that nothing in the teen register may look or sound made for a small child. Teens aged 13-18 will reject it.
3. **Art is briefs, not assets.** assets.json lists 480 assets (90 world x 3 registers, 70 kit x 3), 10 packs, 19 kits and 79 bindings, but the art fields are text briefs. Finished art covers about 4 worlds, 3 bots, 4 props and a picnic. Still missing: 14 tutors x 5 poses, teen art, and every kit. Visual parity cannot ship.
4. **Activity contract debt.** There are 18 new template IDs plus 11 v2 versions, and 9 have no example: build-from-pieces, plan-the-steps, first-then, choose-answer@2, work-it-together@2, build-the-model@2, find-the-evidence@2, explain-your-thinking@2, draw-to-show@2. The planner replay shows 32 of 44 stored plans breaking the two-selection cap (26 of 44 with accessibleActions). The pilot "Count to five" alone needs place-on-a-line@1, put-in-order@2, sort-into-groups@2 and look-back@2.
5. **Beat mapping conflicts with the server model.** V2 maps 8 slots to 6 beats (Start = s1+s2 ... Show = s7+s8) and merges check with reflection. The repo's 6 stages split them (`types.ts:52`). "Extra" also reads as optional to children and parents.
6. **Phone geometry.** At 394x852, the header (74), help row (about 80) and footer (83) leave a small stage. With 64px ticks, a number line fits about 5 ticks per row, so it needs a stepper or zoom variant.
7. **Support chrome is heavy.** Five always-visible support controls add cognitive load for many profiles. Make the row collapsible per profile, but never hide Break or Get my adult.
8. **Switch and scanning fatigue.** A lesson with a lot of doing costs many more activations. Specify scan order, grouping and an effort budget per beat.
9. **Talk board is a regression.** A fixed 12-message core board with Mulberry placeholders is weaker than main's learner-specific CommunicationBoard, and it is absent from the approved home image. Check the Mulberry licence (I believe it is CC BY-SA; unverified).
10. **Speech is on at entry.** This is a risk in classrooms and for sensory profiles. Default it to off for school accounts, or ask during setup.
11. **RTL is not designed.**
    - `studio.css` uses 35 physical properties against 7 logical ones.
    - Number-line direction under RTL is undefined.
    - The adult RTL redline "retains English copy".
12. **Latin-only fonts.** Fredoka and Nunito do not cover Arabic, Hindi or CJK, so a fallback stack and per-script type scale are needed.
13. **Non-text contrast** fails for borders and seven tutor brands (section 3.2).
14. **Adult density.** There are 28 parent views under a 5-destination cap. The IA needs a tested hierarchy, not just a cap.
15. **Get my adult in schools** needs routing to the teacher and alert semantics; V2 designs it for the home case.

---

## 5. Scope gaps

V2 covers the learner, adult and access surfaces only. `Integration/Implementation.md` says: "The school administration console, platform control plane and public website require their own specifications." Today those surfaces use three different languages:
- **Public site:** Gate 3 family-editorial, plus its own Manrope and DM Sans @font-face (`components/gate3/Shell.module.css:1-30`) with raw hex.
- **School/district admin:** OrgShell in V2 palette raw hex, with the heading font set to the body font (`admin/v2/shell/shell.module.css:1-12`). The legacy AdminConsoleShell is the fallback.
- **Platform-admin:** loads Fredoka, Nunito, Manrope, DM Sans and JetBrains; control plane v2 is dark and monochrome (DM Sans, radii 6-10) and is off.

What Codex must design:
1. **Public website** in V2: home, pricing, schools and districts, trust and safety, help centre, legal, blog, sign-up and trial, and the demo lesson, fixed to the shipped beat names (the demo uses "Your turn"; V2 uses "My turn").
2. **School and district admin console:** data grid (filter, bulk, export), roster import and SIS sync errors, compliance and consent, reporting charts with a data-visualisation palette, role and permission management, and audit log.
3. **Platform control plane:** an operator theme derived from V2 neutrals, plus incident, tenant and flag consoles.
4. **Cross-cutting:** transactional email, PDF progress reports, app-store screenshots, Focus and Pad device screens, an iconography set to replace emoji (F10), an illustration system, and a data-visualisation palette that passes 3:1.
5. **Learner gaps inside V2:** a maths entry template (number, fraction, expression, with keypad and stepper), a real teen visual register with its own art, an RTL specification, and a CJK and Indic type fallback.

---

## 6. Prior audit F01-F28 status on main

The audit's base commit (9bf2850a) is not present in this shallow clone (447 commits), so I checked each finding against current main.

| ID | Topic | Status | Evidence |
|---|---|---|---|
| F01 | Marketing performance | Likely open | Saved staging home is 346,843 B with 42 script tags. It renders dynamically (getLocale/getTranslations), and the middleware sets no cache headers for marketing. LCP unverified |
| F02 | SEO/social | Partly fixed | X-Robots-Tag noindex outside production (`middleware.ts:97`); opengraph-image.tsx exists |
| F03 | AIVO/Aivo naming | Mostly fixed | en.json has 16 AIVO vs 922 Aivo. Remaining: `apps/web/messages/access/en.json:2` "Sign in to AIVO" (the staging sign-in H1) and `:6`; `seo.ts:67,274` JSON-LD "AIVO Learning"; about 60 mobile strings; 15 in platform-admin |
| F04 | Unregistered trust claim | Fixed | Claim removed. `AuthBrandPanel.tsx` (SOC 2/FERPA/COPPA) is imported nowhere; it is dead code and should be deleted |
| F05 | Internal evidence page exposed | Open | `apps/web/src/components/admin/v2/sections.ts:62` `["district", "safety", "Evidence", "/admin/evidence"]`; `apps/web/src/components/shell/nav-config.tsx:161`; the page calls itself "an internal operator surface" (`app/admin/evidence/page.tsx:12`) |
| F06 | Style drift | Mostly fixed | text-[px] 4 uses, rounded-[px] 0. Still open: 1,819 hex literals in TSX and 435 in module CSS |
| F07 | Two primary colours | Open, and worse | Three violets plus forest (section 3.1) |
| F08 | One learner action | Open on main | V2 resolves it once built |
| F09 | Raw IDs shown as names | Fixed | `session.ts:351`; identity-display `index.ts:86-112`. Signed-in visual unverified |
| F10 | Emoji used as icons | Partial | 107 non-test TSX files still contain emoji or dingbats |
| F11-F13 | Platform-admin | Likely open | Control plane v2 is off |
| F18-F19 | Mobile sign-in | Likely fixed | Access v2 is live in eas production. Unverified on device |
| F20 | Marketing IA | Improved | 4 nav groups: Explore, Families, Schools & districts, Trust |
| F22 | Font sprawl | Open | 7 families declared (`apps/web/src/app/layout.tsx:42-88`), plus duplicate Gate 3 font files |
| F26 | Trial copy | Fixed | 0 occurrences |
| F28 | Parent home at 375px | Fixed in code | `Checklist.tsx:72` has flex-wrap and min-w-0 and stacks below 480px. Visual unverified |

Findings not listed above (F14-F17, F21, F23-F25, F27) were not re-checked in this pass.

---

## 7. Findings

| ID | Sev | Finding | Evidence | Impact | Fix |
|---|---|---|---|---|---|
| R01 | P0 | No V2 learner UI exists on main; nothing can be flagged on | 2 of 33 states built (section 2.1); Evidence.md says the Studio is not wired; `answer-key.ts:273-285` is the only learnerExperienceV2 effect | Owner expectation vs reality; every deploy will keep showing V1 | Plan V2 as a build (13 slices per Implementation.md), not a release toggle. Start with the Nova "Count to five" pilot behind a real per-tenant flag |
| R02 | P0 | Finished V2 art does not exist | assets.json: 480 briefs and 79 bindings; real art for about 4 worlds and 3 bots | Visual parity cannot launch; placeholders would ship | Commission an art pipeline (tutor poses, kits, teen register) before Studio GA; gate GA on asset coverage |
| R03 | P1 | No maths numeric, fraction or expression entry in V2 | Prototype keypads are PIN only; main has `SpatialWorkspace.tsx:259` number pad | Blocks Nova beyond early grades | Codex designs a `type-the-number` / fraction / expression template; reuse the existing keypad logic |
| R04 | P1 | Teen register is copy-only and child-coded | `learner/registers.js`; `studio.css:195-203`; teen Nova "sandwich for the train ride" | Rejection by ages 13-18; breaks the brief's own principle | Design a teen visual register: real-world imagery, no robot or bot, adult-grade type |
| R05 | P1 | 18 new templates and 11 v2 versions lack backend contracts; 9 have no example; planner breaks the cap in 32 of 44 plans | Template-crosswalk.csv; `generated-activity.ts:164-220,559-568` | Lessons cannot be generated to V2; cap principle unmet | Version the registry (keep v1 alongside v2); write contracts and fixtures; fix the planner before the UI |
| R06 | P1 | Marketing shows a V2 lesson the product does not have | `components/gate3/LessonButton.tsx:27`, `Lesson.module.css` (#6331c8) | Trust and expectation gap ("why does the app look different?") | Label it as a preview, or align the demo to the shipped UI until V2 learner ships |
| R07 | P1 | Token conflict: three violets, forest, five visual languages | Section 3.1; literal counts | Inconsistent brand; F07 unresolved; every V2 slice will re-litigate | Adopt section 3.3: tokens.json single source, `v2` theme default, hex ratchet |
| R08 | P1 | F05 internal evidence page in the district admin nav | `components/admin/v2/sections.ts:62`; `components/shell/nav-config.tsx:161`; `app/admin/evidence/page.tsx:12` | Internal operator content exposed to customers | Remove from customer nav; move to platform-admin |
| R09 | P2 | learnerExperienceV2 is global per pod, absent from the ConfigMap, and the CI guard misses it | `enterprise-flags.ts:29,245,539`; `check-web-feature-flags.mjs:139` | A pilot cannot be scoped per tenant; missing keys pass CI | Make it per tenant (like learnerStageV1); add it to ConfigMaps; widen the guard regex to `\b[A-Za-z]*[Ff]lags\.key\b` |
| R10 | P2 | Unified Studio host is off in production and is not V2 visually | prod overlay `:47-76` lacks the key; `eas.json:51,69`; `LearningStudioHost.tsx:129-133` | Confusion between "Unified Studio" and "V2 Studio" | Rename it or re-skin it to V2 tokens; decide whether it is the V2 host |
| R11 | P2 | Warm theme focus ring equals the action colour | `tokens.json:447` | Focus and selected states look the same (WCAG 2.4.7/2.4.11 risk) | V2 blue focus ring everywhere |
| R12 | P2 | RTL not designed; physical CSS properties | `studio.css` 35 physical vs 7 logical; adult RTL sample in English | Arabic and Hebrew markets blocked | Logical properties only; define number-line direction; real RTL copy |
| R13 | P2 | Fixed 12-message Talk board weaker than main's | Master brief; `packages/studio-slices/src/web/CommunicationBoard.tsx` | AAC users regress | Keep the learner-specific board; V2 provides the frame only |
| R14 | P2 | 8-slot to 6-beat mapping conflicts with server stages; "Extra" ambiguous | BeatPath in components.csv; `types.ts:52` | Progress and reporting mismatch; children skip "Extra" | Define the mapping in lesson-shell; rename "Extra" (for example "One more") |
| R15 | P2 | Phone stage too small for 64px manipulatives | 394x852 redlines | Number lines and sorting cramped | Collapsible help row; stepper or zoom number line |
| R16 | P2 | Adult density: 28 parent views, cap of 5 destinations | circle/surfaces.json; adult-register.json | Navigation burden for parents | Tree test the IA; merge views |
| R17 | P2 | Projects, portfolio and voice in V2 scope but off in production | `web map :192-196` | V2 scope cannot be validated in production | Decide production intent per feature before V2 slices |
| R18 | P2 | Mulberry symbol licence unconfirmed | Master brief placeholders | Licence risk (share-alike) | Legal review, or a licensed set |
| R19 | P2 | Get my adult routing for schools undefined | GetMyAdult designed for home | A learner in class gets no response | Teacher alert routing and SLA states |
| R20 | P2 | Platform control plane v2 built but off | `control-plane.ts:4-5`; no manifest key | Operators keep the old UI (F11-F13) | Set the flag in staging and validate; then production |
| R21 | P2/P3 | Speech on at entry | Prototype default | Classroom and sensory disruption | Default off for school tenants; ask at setup |
| R22 | P3 | Non-text contrast: borders 1.30-1.41; 7 tutor brands under 3:1 | Section 3.2 | 1.4.11 failures if used as indicators | Use tutor `action` for meaning; darken borders on inputs |
| R23 | P3 | Latin-only fonts | Fredoka and Nunito | Fallback mismatch for Arabic, Hindi and CJK | Per-script fallback stack (Noto) and type scale |
| R24 | P3 | Gate 3 loads duplicate fonts and raw hex | `components/gate3/Shell.module.css:1-30` | Extra bytes (F01, F22); drift | Use shared tokens and next/font |
| R25 | P3 | "Sign in to AIVO" and JSON-LD "AIVO Learning" | `apps/web/messages/access/en.json:2,6`; `seo.ts:67,274` | Brand inconsistency (F03) | Change to "Aivo" |
| R26 | P3 | Access design keyboard, screen-reader and native checks unchecked | coverage.csv: 232, 233 and 233 unchecked | Live surface with unverified accessibility | Run axe, NVDA/VoiceOver and native audits on the 233 flows |
| R27 | P3 | Dead `AuthBrandPanel.tsx` carries the old compliance claims | imported nowhere | Could be re-imported by accident (F04 regression) | Delete it |

---

## 8. Unverified

- Production runtime config: whether any tenant override, secret or ConfigMap edit outside git sets the studio, experience or control-plane flags.
- The production image tag actually running versus main@8771b9f1.
- The identity per-user value of learnerStageV1 in production.
- F01 LCP and other real performance numbers. I only measured saved HTML size and script count.
- Signed-in visuals for F09, F18/F19 and F28. Checked in code only.
- The Mulberry Symbols licence terms.
- Adult route-level mapping (section 2.2), which is approximate.
- Accessibility of the live access screens; the bundle marks it unchecked.
- `AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"` in production learning-svc: intent not investigated.
