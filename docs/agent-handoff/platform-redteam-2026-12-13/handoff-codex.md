# Handoff: Codex (design lead)

Read `SHARED-BRIEF.md` first, then `README.md` sections 4 and 7, `DECISIONS.md` D1 and D6, `reference/clean-direction/README.md`, and the approved V2 handoff in `design_handoff_aivo_studio_v15/` (start with its `README.md`, then `Integration/Evidence.md` and `Integration/Implementation.md`). Work only on the wave the lead has opened in `lead-status.md`.

## Your role

You are the design lead. Nothing visual changes in product code until the owner approves your samples (Gate A). In Wave 1 you design samples only; in Waves 2 and 3, once approved, you apply the result across the platform with Devin and Antigravity.

## The design problem in one paragraph

Production still shows V1 because V2 was never built into the apps: of V2's 33 learner states only the sign-in and PIN screens exist in the V2 look, while the marketing site already shows a V2-style lesson demo, so visitors meet V2 before signing in and V1 after (`evidence/v2-ux.md` sections 1 and 2). V2 itself is strong for learners and parents but leaves three gaps: on a 390 × 844 phone the lesson header, support row, six-beat path and tutor bubble take about three quarters of the height and the activity starts below the fold; it has no answer-entry design for typed or handwritten math; and it explicitly excludes the public website, the school admin console and the platform control plane. Four colour systems compete: V2 (action `#6331C8`, Fredoka and Nunito), the canonical tokens (`#7C3AED`), the live warm theme on web and mobile (cream page, forest ink, action `#6836AA`, Manrope and DM Sans), and the Gate 1 proposal in `design/proposal.md` (forest action). V2's art is mostly briefs (480 assets specified, finished art for about 4 worlds and 3 tutors), and its teen register changes only the copy. On 2026-12-12 the owner asked for a cleaner, cooler look that keeps Aivo's colours, and shared the reference in `reference/clean-direction/`. Your samples answer all of this in one visual system.

## Your file lane

- Wave 1: `design/samples/2026-12-clean/**` (static HTML and CSS, no build step, no external network requests), `design/tokens-reconciliation.md`
- Wave 2 and 3 (after Gate A): `packages/design-tokens/**`, `packages/brand/**`, `apps/web/src/components/primitives/**`, `apps/web/src/app/globals.css`, `apps/web/src/app/design-system/**`, `apps/web/src/components/marketing/**`, `apps/web/src/app/(marketing)/**`, `apps/web/src/app/(approved-marketing)/**`, adult and admin visual layers as listed per item below, `apps/platform-admin/src/**` (visual layer), `apps/mobile/src/theme.ts`
- Not yours: `packages/learner-ui/src/CanvasInk.tsx`, `packages/scratch-pad/**`, `packages/stage-engine/**`, `packages/studio-slices/src/native/**` and the learner input surfaces (Antigravity); services and contracts (Devin). Ask before touching shared files.

## Wave 1: samples for the owner (no product code)

### CX1-1 · Token reconciliation (D1)

Write `design/tokens-reconciliation.md`: one token source, with the owner's choices laid out. The owner has asked to keep Aivo's colours, which are violet (`#7C3AED` on `main`; V2 accent `#6331C8`, ink `#28233F`, muted `#5D5671`, page `#F9F8FE`). Treat Gate 1's forest palette as superseded unless the owner says otherwise, and say which Gate 1 ideas survive (for example its contrast and spacing work). Start from the V2 review's recommendation (`evidence/v2-ux.md` section 3.3): build the single source from the `root.access` group in `packages/design-tokens/tokens.json`, which already matches V2; V2 action `#6331C8` for the interface and `#7C3AED` for the logo; V2's blue focus ring; a tint and action colour per tutor, including the Homework tutor; an adult register and an operator theme for platform admin. Map every V2 token and every token in `packages/design-tokens` to the new set, list each contrast pair with its computed ratio (including non-text pairs: V2's borders and seven tutor colours are below 3:1), and list what is deleted. Show the forest-ink-on-cream variant if D1 keeps it open. Define the "monochrome plus violet" usage rule from the clean direction: how many places on a screen may carry violet, and which.

### CX1-2 · Static samples

Build the samples below in `design/samples/2026-12-clean/`, one HTML file per surface, each at 390, 834 and 1440 px, plus one Arabic right-to-left version of the learner Home. Use real data shapes from the codebase (field names and states from `packages/ui-state-contracts` and the Today projection), not V2's hard-coded learner "Alex" or invented lessons. Every sample shows its empty, loading, error and offline state.

1. **Learner Home**, in the clean direction: one dominant Start in violet, neutral canvas, white cards. Two variants of the learner type: V2's Fredoka and Nunito, and one neutral sans across the platform (D1).
2. **Phone lesson layout fix:** the activity visible without scrolling on 390 × 844, with the beat path collapsed and support reachable (V2's Calm corner, Get my adult, Talk board).
3. **Math answer entry:** a labelled answer field with a format hint; a keypad with 0 to 9, `/`, `.`, `−`, parentheses, fraction template and backspace (64 px keys for learners); a "work it out" pad with honest copy, no claim that the tutor reads handwriting; a confirm step that shows "Couldn't read it" and lets the learner type the answer; tap-to-place on a number line; the switch-scan order drawn on the sample. Antigravity builds this in Wave 2 (AG2-2) from your approved sample.
4. **Teen register:** the same Home and lesson for a 14-year-old, with its own worlds and art direction, not V2's robot, sandwich and train worlds with older copy.
5. **Pre-symbolic and AAC learner Home:** symbols with labels, one choice at a time, no text-heavy cards (placeholder symbols until the licence in D3 is decided).
6. **Parent, teacher and therapist:** home and one learner's progress view. Keep V2's did-it-alone, prompted and shown-how bars and its rule that AI proposals need an adult's decision.
7. **District and school admin console** (V2 does not cover it): overview with KPI tiles, a roster table with empty and error states, one settings form.
8. **Platform admin** (V2 does not cover it): one operator dashboard and one detail page. Look at `apps/platform-admin/CONTROL_PLANE.md` for what it does.
9. **Marketing:** home, pricing and families pages in the clean direction. The lesson demo on the public pages (`apps/web/src/components/gate3/`) must show what a learner actually gets after signing in. Use only claims that exist in `packages/public-claims-registry`; no logo wall unless the owner gives real customers. Name the product "Aivo" consistently. Set a performance budget (for example, largest contentful paint under 2.5 s on a mid-range phone) and say how the page meets it; the V2 review measured a 347 KB HTML response with 42 scripts on the current home page (audit F01).
10. **Art plan:** the illustration and tutor style in the clean direction, the minimum asset set for the Nova "Count to five" pilot, and an estimate of the rest of V2's 480 specified assets.
11. **Right-to-left and non-Latin type:** the learner Home and lesson mirrored for Arabic, logical CSS properties only, and the paired font families for scripts Fredoka and Nunito do not cover.
12. **Outside the screen:** one email, one PDF progress report, app-store screenshots, the icon set rules and a chart palette (safe for colour-blind readers, every series distinguishable without colour).

### CX1-3 · Acceptance checklist for the samples

Include `design/samples/2026-12-clean/CHECKLIST.md` and check every sample against it:

- Every text and icon colour pair passes 4.5:1 (3:1 for large text and non-text boundaries); list the pairs.
- Learner targets at least 64 px, adult targets at least 44 px; learner body text at least 18 px.
- No entrance motion on learner samples; adult motion short, no blur on text, none under reduced motion.
- Cards keep a border that shows in forced-colours mode.
- Learner icons have labels; status is never colour alone; nothing is hover-only.
- Keyboard and switch order drawn for learner Home, the lesson and math entry.
- Right-to-left Home mirrors correctly, including the beat path and keypad.
- No fabricated people, numbers, testimonials or customer logos.
- Low-stimulation and dyslexia-font variants of the learner Home and the lesson.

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

## D11: adaptive exploratory learner experience (owner, 2026-12-13)

Read `DECISIONS.md` D11 and the "D11" section of `lead-status.md`. Your D11 lane: the design system, official branding, reusable web activity components, adaptive presentation and accessibility.

- **Official logo, mandatory for CX2-1, CX2-2, CX2-3 and CX3-1.** Use the files in `apps/web/public/assets/` (`aivo-logo-purple.png`, `aivo-logo-purple-sm.png`, `aivo-logo-white.png`, `aivo-logo-white-sm.png`, `aivo-logo-dark.png`) through `apps/web/src/components/brand/AivoLogo.tsx` or its successor. Keep the logo, symbol, typography, colours and proportions as they are; show the complete identity where space permits; put it in the learner header, visible without competing with the activity, with the translated alt text, on phone, tablet and desktop. Never type, trace, redraw or generate it. An item that misses this is not done.
- **D11-R1 first.** In `design/samples/2026-12-clean/adaptive-explore/`, replace the typed "aivo" in the sample and in the PDF page headers with the official logo embedded from the repository file's own bytes, in a learner header rather than the reviewer toolbar. Regenerate the PDF. Make `check.py` fail if the header brand is text or its image bytes differ from the repository file. Keep every existing count; add the logo checks on top.
- **Three dimensions, independent of each other.** Age and grade presentation (Pre-K to Grade 12, age-respectful for older learners on foundational skills), academic functioning per subject, skill and concept (never one global level), and access and communication. Adults confirm access needs; nothing in the interface infers them from performance.
- **CX2-2** includes a learner header component that carries the logo (D11-R2: the lesson header has none today).
- **CX3-1 is now the D11 learner experience,** replacing the button-heavy sequential treatment wherever educational requirements permit: exploration preferred for practice, structured instruction available on request or by plan, independent checks separate and protected, the Cloud Coach, immersive subject workspaces, restrained controls, a visible objective and accessible answer mechanisms. Prepare it after CX2-1 and CX2-2 as reusable components for the existing step kinds and scene kinds (see `d11-coverage.md`), built and tested on the design-system route and not mounted in learner lessons until the eligibility decision (DV3-1, Gate B). Show the product's stage labels (Get Ready, Learn, Try Together, Practice, Show What You Know, Reflect), including Reflect, not the sample's beats (D11-R8).
- **Exploration is never evidence.** Reversible edits stay drafts on the client; only a deliberate answer enters the existing submission flow. No component computes a score or a mastery signal.
- Antigravity owns `StageScene.tsx` and the other input surfaces; your `report-codex-wave2.md` requests 1 to 3 are assigned to Antigravity as D11-R4.

## Wave 3: across the board (after Gate A; server-side parts after Gate B)

- **CX3-1** Web learner V2 surfaces with the approved look, following V2 slices 2 to 7, mounted only from the server eligibility decision (Devin's DV3-1). Coordinate with Antigravity, who builds the native side.
- **CX3-2** Parent, teacher and therapist web on the new components.
- **CX3-3** Marketing site rebuild from the approved samples, within the performance budget, claims from the registry only.
- **CX3-4** District and school admin, and platform admin, restyled from the approved samples.
- Every changed screen keeps its test ids, or you update the Playwright and Maestro flows that use them in the same commit and tell the lead.

## Verification

- Samples: open each HTML file locally at 390, 834 and 1440 px; run an automated contrast and target-size check (axe or a short Playwright script) and paste the results into the checklist.
- Wave 2 and 3: `pnpm --filter @aivo/design-tokens test`, `pnpm --filter @aivo/web test` for touched files, `pnpm --filter @aivo/web typecheck`, `pnpm --filter @aivo/platform-admin test`, `cd apps/mobile && npm run typecheck && npm test`, plus the Playwright accessibility suites the lead names.

## What a correct Wave 1 predicts

- The owner can approve or reject the direction from the samples alone, without reading code.
- Every sample passes its own checklist, with the contrast pairs listed.
- The learner Home fits above the fold on 390 × 844 with Start visible, and the phone lesson shows its activity without scrolling.
