# Handoff: Codex (design lead)

Read `SHARED-BRIEF.md` first, then `README.md` sections 4 and 7, `DECISIONS.md` D1, D6, D10 and D11, `evidence/d11-alignment.md`, `reference/clean-direction/README.md`, and the approved V2 handoff in `design_handoff_aivo_studio_v15/` (start with its `README.md`, then `Integration/Evidence.md` and `Integration/Implementation.md`). Work only on the wave the lead has opened in `lead-status.md`.

## Your role

You are the design lead. Nothing visual changes in product code until the owner approves your samples (Gate A). In Wave 1 you design samples only; in Waves 2 and 3, once approved, you apply the result across the platform with Devin and Antigravity.

## The design problem in one paragraph

Production still shows V1 because V2 was never built into the apps: of V2's 33 learner states only the sign-in and PIN screens exist in the V2 look, while the marketing site already shows a V2-style lesson demo, so visitors meet V2 before signing in and V1 after (`evidence/v2-ux.md` sections 1 and 2). V2 itself is strong for learners and parents but leaves three gaps: on a 390 × 844 phone the lesson header, support row, six-beat path and tutor bubble take about three quarters of the height and the activity starts below the fold; it has no answer-entry design for typed or handwritten math; and it explicitly excludes the public website, the school admin console and the platform control plane. Four colour systems compete: V2 (action `#6331C8`, Fredoka and Nunito), the canonical tokens (`#7C3AED`), the live warm theme on web and mobile (cream page, forest ink, action `#6836AA`, Manrope and DM Sans), and the Gate 1 proposal in `design/proposal.md` (forest action). V2's art is mostly briefs (480 assets specified, finished art for about 4 worlds and 3 tutors), and its teen register changes only the copy. On 2026-12-12 the owner asked for a cleaner, cooler look that keeps Aivo's colours, and shared the reference in `reference/clean-direction/`. Your samples answer all of this in one visual system. On 2026-12-13 the owner also decided how learning is organised (`DECISIONS.md` D10): subjects, topic areas and skills instead of tutor characters, one guide in lessons with fixed help actions instead of chat, the conversational tutor only in homework help, four learner destinations, and handwriting practice with printable sheets. Every learner sample follows D10. The owner also asked (`DECISIONS.md` D11) that the design work for learners at every functioning level and every grade, and that it adapt to whatever lesson the Aivo models generate; CX1-4 turns that into a matrix you design against.

## Your file lane

- Wave 1: `design/samples/2026-12-clean/**` (static HTML and CSS, no build step, no external network requests), `design/tokens-reconciliation.md`
- Wave 2 and 3 (after Gate A): `packages/design-tokens/**`, `packages/brand/**`, `apps/web/src/components/primitives/**`, `apps/web/src/app/globals.css`, `apps/web/src/app/design-system/**`, `apps/web/src/components/marketing/**`, `apps/web/src/app/(marketing)/**`, `apps/web/src/app/(approved-marketing)/**`, adult and admin visual layers as listed per item below, `apps/platform-admin/src/**` (visual layer), `apps/mobile/src/theme.ts`, the Cloud Coach assets (`apps/web/public/assets/cloud-coach*`, `apps/mobile/assets/cloud-coach*`)
- Not yours: `packages/learner-ui/src/CanvasInk.tsx`, `packages/scratch-pad/**`, `packages/stage-engine/**`, `packages/studio-slices/src/native/**` and the learner input surfaces (Antigravity); services and contracts (Devin). Ask before touching shared files.

## Wave 1: samples for the owner (no product code)

### CX1-1 · Token reconciliation (D1)

Write `design/tokens-reconciliation.md`: one token source, with the owner's choices laid out. The owner has asked to keep Aivo's colours, which are violet (`#7C3AED` on `main`; V2 accent `#6331C8`, ink `#28233F`, muted `#5D5671`, page `#F9F8FE`). Treat Gate 1's forest palette as superseded unless the owner says otherwise, and say which Gate 1 ideas survive (for example its contrast and spacing work). Start from the V2 review's recommendation (`evidence/v2-ux.md` section 3.3): build the single source from the `root.access` group in `packages/design-tokens/tokens.json`, which already matches V2; V2 action `#6331C8` for the interface and `#7C3AED` for the logo; V2's blue focus ring; a tint and action colour per tutor, including the Homework tutor; an adult register and an operator theme for platform admin. Map every V2 token and every token in `packages/design-tokens` to the new set, list each contrast pair with its computed ratio (including non-text pairs: V2's borders and seven tutor colours are below 3:1), and list what is deleted. Show the forest-ink-on-cream variant if D1 keeps it open. Define the "monochrome plus violet" usage rule from the clean direction: how many places on a screen may carry violet, and which.

### CX1-2 · Static samples

Build the samples below in `design/samples/2026-12-clean/`, one HTML file per surface, each at 390, 834 and 1440 px, plus one Arabic right-to-left version of the learner Home. Use real data shapes from the codebase (field names and states from `packages/ui-state-contracts` and the Today projection), not V2's hard-coded learner "Alex" or invented lessons. Every sample shows its empty, loading, error and offline state.

1. **Learner Home**, in the clean direction: one dominant Start in violet, neutral canvas, white cards. Four destinations only (Today, Subjects, Homework help, My work) with the Calm corner always reachable (D10); no tutor characters on Home. Two variants of the learner type: V2's Fredoka and Nunito, and one neutral sans across the platform (D1).
2. **Phone lesson layout fix:** the activity visible without scrolling on 390 × 844, with the beat path collapsed and support reachable (V2's Calm corner, Get my adult, Talk board). The Cloud Coach replaces V2's tutor bubble, and the five help actions (Read it to me, Show me again, Hint, Break, Get my adult) replace any chat (D10).
3. **Math answer entry:** a labelled answer field with a format hint; a keypad with 0 to 9, `/`, `.`, `−`, parentheses, fraction template and backspace (64 px keys for learners); a "work it out" pad with honest copy, no claim that the tutor reads handwriting; a confirm step that shows "Couldn't read it" and lets the learner type the answer; tap-to-place on a number line; the switch-scan order drawn on the sample. Antigravity builds this in Wave 2 (AG2-2) from your approved sample.
4. **Teen register:** the same Home and lesson for a 14-year-old, with its own worlds and art direction, not V2's robot, sandwich and train worlds with older copy.
5. **Pre-symbolic and AAC learner Home:** symbols with labels, one choice at a time, no text-heavy cards (placeholder symbols until the licence in D3 is decided).
6. **Parent, teacher and therapist:** home and one learner's progress view. Keep V2's did-it-alone, prompted and shown-how bars and its rule that AI proposals need an adult's decision.
7. **District and school admin console** (V2 does not cover it): overview with KPI tiles, a roster table with empty and error states, one settings form.
8. **Platform admin** (V2 does not cover it): one operator dashboard and one detail page. Look at `apps/platform-admin/CONTROL_PLANE.md` for what it does.
9. **Marketing:** home, pricing and families pages in the clean direction. The lesson demo on the public pages (`apps/web/src/components/gate3/`) must show what a learner actually gets after signing in. Use only claims that exist in `packages/public-claims-registry`; no logo wall unless the owner gives real customers. Name the product "Aivo" consistently. Set a performance budget (for example, largest contentful paint under 2.5 s on a mid-range phone) and say how the page meets it; the V2 review measured a 347 KB HTML response with 42 scripts on the current home page (audit F01).
10. **Art plan:** the illustration style in the clean direction, the Cloud Coach pose set in place of the subject tutors' art (D10), the minimum asset set for the Nova "Count to five" pilot, and an estimate of the rest of V2's 480 specified assets.
11. **Right-to-left and non-Latin type:** the learner Home and lesson mirrored for Arabic, logical CSS properties only, and the paired font families for scripts Fredoka and Nunito do not cover.
12. **Outside the screen:** one email, one PDF progress report, app-store screenshots, the icon set rules and a chart palette (safe for colour-blind readers, every series distinguishable without colour).
13. **Subjects:** the subject list, then one subject's topic areas, then one topic's skills, using real names from the skill map (`packages/skill-graphs/data/catalogue.generated.json`, `subject` and `subDomain`). Show the default set (Reading, Writing, Math, Science, Social studies, Geography, and the support areas: social-emotional learning, executive function, speech and AAC, life skills) and how an adult turns on an optional subject (coding, music, art, PE and health, world languages, engineering).
14. **The Cloud Coach as the one character** (D10). You own the character. The current art (`apps/web/public/assets/cloud-coach.png`, one 472 KB raster image in one waving pose) was made earlier with Claude Code; redraw it as the master character sheet in vector form (SVG), refining proportions, line and colour to fit the clean direction while keeping it recognisably the same character: cloud body, face and headset. A bigger change needs the owner's approval at Gate A. The sheet shows the pose set for its jobs (presenting, showing on the work, hint, reading aloud and listening, break, getting an adult, a quiet well done), a small icon version, how it sits on light pages (the current white body is 1.04:1 against `#F9F8FE`, so give it a tinted backdrop or an outline), its teen treatment, its static form in low-stimulation mode, a CVI form (one simple figure in one or two high-contrast colours on a plain ground, no fine detail), how it steps back when a screen is at its simplest (two choices, no reading: a small fixed figure at the edge, or absent), and its right-to-left mirroring. Note in your report how the art was made, for the rights check in D10.
15. **Homework help:** the one conversational helper, presented by the Cloud Coach. Intake by photo, typing or a teacher's assignment, the detected subject, and guided steps that never give the answer.
16. **Handwriting practice:** a letter-formation screen with writing lines, a start dot, direction arrows and stroke-order numbers; feedback that names one fix ("Start at the top"); a too-hard-pressure cue; a grip model with the adult's check (did it alone, with a prompt, shown how); and two printable sheets (letters with start dots, and one math page) with the adult's one-tap result. Antigravity and Devin build it from your approved sample.

### CX1-4 · The D11 design matrix: every level, every grade, any generated lesson

The owner's direction (`DECISIONS.md` D11): learners at every functioning level and in every grade must be able to use the design, and it must adapt to any lesson the Aivo models generate. Read `evidence/d11-alignment.md` first. Build `design/samples/2026-12-clean/matrix.html` and a short `matrix.md`, and keep the samples above consistent with it.

- **Design for the dimensions, not the five labels.** STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC are legacy combinations. The server describes a learner by the presentation from `presentationFor` (`packages/aivo-intelligence-contracts/src/learner-support.ts`): choice load 2, 3, 4 or 6; reading load none, symbols, short or grade; response modes typing, speech, touch, switch, eye gaze, AAC and partner-assisted; speech required or not; pacing standard or extended; stimulation standard or low; CVI presentation; captions and audio required; confirm before submit. The access settings add `minTargetPx`, one-handed use, scan delay and dwell time.
- **Design for the four grade registers:** pre-K to 2 (`prek2`), grades 3 to 5 (`g35`), 6 to 8 (`g68`) and 9 to 12 (`g912`), from `packages/design-tokens`. The register follows the learner's age or enrolled grade, so a 15-year-old on early content still gets the teen register; the content level follows the placement. Target size is the larger of the register floor and `minTargetPx`. Say how this squares with V2's 64 px floor (see the checklist).
- **Design per carrier and per Studio task, not per lesson.** Generated lessons are built from 11 templates on 8 carriers (`packages/lesson-shell/src/generated-activity.ts`): choose, guided, check-in, reflect, order, manipulate, draw and speak, drawn by `apps/web/src/components/learner/lesson-shell/StepActivity.tsx` and `apps/mobile/src/components/lessonShell.tsx`. For each carrier, show its layout at 2, 3, 4 and 6 choices where that applies; at each reading load (none and symbols lead with audio and pictures); its switch-scan order and its eye-gaze dwell state; its low-stimulation and CVI forms; its extended-pacing and confirm-before-submit states; and its look in each register. Where a carrier cannot serve a response mode, name the alternate the server swaps in, or design the reachable version. Order, manipulate, draw and speak already have scanned equivalents on web (`apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.tsx`) that mobile does not request yet; design these as first-class states, not fallbacks, so Antigravity can build them on both clients (AG2-8).
- **Stress cases from generated content:** the longest passage a grade 9 to 12 `find-the-evidence` step can carry, six options on a 390 px phone, two options at 72 px, a missing image or audio file, right-to-left, and all ten locales.
- **The lowest levels V2 never designed:** pre-symbolic and non-verbal states (one choice at a time, partner-assisted turns, AAC symbols as placeholders until D3), and a pre-K register sample. Item 5 is one screen of this; the matrix covers the lesson as well.

You do not need a mock-up for every cell. A component sheet per carrier with its variants, plus a table that maps each cell to a variant, is enough, as long as no cell is left blank. If a cell needs a server or client change (for example, a field the apps are not told yet), mark it and name the item that supplies it: Devin DV2-9 or Antigravity AG2-8.

### CX1-3 · Acceptance checklist for the samples

Include `design/samples/2026-12-clean/CHECKLIST.md` and check every sample against it:

- Every text and icon colour pair passes 4.5:1 (3:1 for large text and non-text boundaries); list the pairs.
- Learner targets at least 64 px (72 px in the pre-K to grade 2 register), or the learner's own `minTargetPx` if larger; adult targets at least 44 px; learner body text at least 18 px. If you propose the token floors of 48 and 44 px for grades 6 to 12 instead of V2's 64 px, show both and leave the choice to the owner at Gate A.
- No entrance motion on learner samples; adult motion short, no blur on text, none under reduced motion.
- Cards keep a border that shows in forced-colours mode.
- Learner icons have labels; status is never colour alone; nothing is hover-only.
- Keyboard and switch order drawn for learner Home, the lesson and math entry.
- Right-to-left Home mirrors correctly, including the beat path and keypad.
- No fabricated people, numbers, testimonials or customer logos.
- Low-stimulation and dyslexia-font variants of the learner Home and the lesson.
- Learner samples follow D10: the Cloud Coach is the only character, no subject tutor names or characters on learner screens, help inside lessons is the five fixed actions, four learner destinations.
- The Cloud Coach stays recognisable on light and dark pages and at icon size.
- Every learner sample and component appears in the CX1-4 matrix, or the matrix says why it does not apply.
- Every carrier has a state for each response mode, or names the alternate the server swaps in.
- Generated-content stress cases render without clipping, overlap or horizontal scrolling at 390 px.
- No learner sample depends on the wording of one lesson; copy slots are labelled with the field they come from.

### Gate A

Push the samples to the integration branch and write `report-codex-wave1.md` with screenshots at each width. The lead publishes a private preview for the owner. The owner approves, asks for changes, or picks between the variants in D1 and D6. Wave 2 visual work starts only after the owner's approval is recorded in `DECISIONS.md`.

## Wave 2: the foundation (after Gate A)

### CX2-1 · One token source

Implement the approved tokens in `packages/design-tokens` as the single source for web, mobile (`apps/mobile/src/theme.ts`) and platform admin, following V2 `Integration/Implementation.md` slice 1. Keep the generated outputs and their tests; update the tests that pin colour values (`tokens.test.ts`, `rgb-colors.test.ts`, `learner-stage-tokens.test.ts`) to the approved values in the same commit, with the old and new values in the commit body. Add a CI guard that fails on raw hex colours outside the token package in the files you touch (propose it to the lead as a check; the lead owns `.github/`).

### CX2-2 · Core components

Rebuild `apps/web/src/components/primitives` (Button, Card, Badge, Input, Tabs, Modal, Popover, Toast, Eyebrow) in the clean direction, with learner and adult size registers. Keep their public props, or migrate every caller in the same commit. Each component gets forced-colours, reduced-motion, right-to-left and focus-visible tests.

### CX2-3 · Carried audit fixes

Fix the findings from `audit/findings.md` that the V2 review found still open on `main` (`evidence/v2-ux.md` section 6), and name each finding ID in the commit body:

- **F03:** "Sign in to AIVO" remains in `apps/web/messages/access/en.json:2`, `seo.ts` and about 60 mobile strings; use "Aivo".
- **F05:** the internal evidence page is in the customer admin navigation (`apps/web/src/components/admin/v2/sections.ts:62`, `apps/web/src/components/shell/nav-config.tsx:161`). Move it out of customer navigation; ask the lead if access control changes.
- **F06 and F07:** hex literals in TSX files (1,819) and the competing violets; move touched files to tokens and propose the ratchet to the lead.
- **F22:** seven font families in use; reduce to the approved set.
- **F04 clean-up:** `AuthBrandPanel.tsx` is unused; delete it.
- F04 (the claim), F09, F26 and F28 are already fixed; do not reopen them.

### CX2-4 · The Cloud Coach assets

Replace the raster coach with the approved vector set in `apps/web/public/assets/` and `apps/mobile/assets/`, and move the web components that show it (`grep -rl cloud-coach apps/web/src` lists about 20) to the approved poses. Antigravity moves the mobile screens (AG3-6). Keep the old file until no caller uses it.

## Wave 3: across the board (after Gate A; server-side parts after Gate B)

- **CX3-1** Web learner V2 surfaces with the approved look, following V2 slices 2 to 7, mounted only from the server eligibility decision (Devin's DV3-1). Coordinate with Antigravity, who builds the native side.
- **CX3-2** Parent, teacher and therapist web on the new components.
- **CX3-3** Marketing site rebuild from the approved samples, within the performance budget, claims from the registry only. Replace the "14 AI tutors" positioning with subjects adapted to each learner (D10); send the claims-registry changes to the lead.
- **CX3-5** Web learner navigation, subject browser, lesson help actions and homework help per D10, and a print view for the practice sheets (print stylesheet, no learner data beyond the first name), from the approved samples and Devin's DV3-6 contracts.
- **CX3-4** District and school admin, and platform admin, restyled from the approved samples.
- Every changed screen keeps its test ids, or you update the Playwright and Maestro flows that use them in the same commit and tell the lead.

## Verification

- Samples: open each HTML file locally at 390, 834 and 1440 px; run an automated contrast and target-size check (axe or a short Playwright script) and paste the results into the checklist.
- Wave 2 and 3: `pnpm --filter @aivo/design-tokens test`, `pnpm --filter @aivo/web test` for touched files, `pnpm --filter @aivo/web typecheck`, `pnpm --filter @aivo/platform-admin test`, `cd apps/mobile && npm run typecheck && npm test`, plus the Playwright accessibility suites the lead names.

## What a correct Wave 1 predicts

- The owner can approve or reject the direction from the samples alone, without reading code.
- Every sample passes its own checklist, with the contrast pairs listed.
- The learner Home fits above the fold on 390 × 844 with Start visible, and the phone lesson shows its activity without scrolling.
