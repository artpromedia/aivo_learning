# Marketing website and cross-surface theme inventory

Reviewer: design systems and front end. Head: `6749aab79` (integration branch), read-only checkout. I ran no builds, no dev servers and made no network requests. All `path:line` references are to this head and were read during this review. Where I could not verify something, I say so.

## 1. Summary

The token layer is in good shape. `packages/design-tokens` now resolves every theme, including the default "warm" workspace theme, to the D1 values (page `#F9F8FE`, ink `#28233F`, violet `#6331C8`, focus `#1649AD`, Inter). The signed-in adult web shells (parent, teacher, therapist, caregiver, staff, IEP, admin, platform admin) render ink primary actions on the D1 canvas with the official logo. The public website does not. For English visitors, every marketing page renders the retired Gate 3 "warm" look from its own CSS modules: cream header, forest ink `#143F35`, violet `#6836AA` pill buttons, Manrope and DM Sans with Georgia italics. Visitors in other languages get a different header built on tokens. The site still sells "14 tutors" and named tutor characters (Nova, Sage, Harmony) on the home page, the families pages, the platform pages and a live tutor directory, which contradicts D12 and the owner's "subject names only" answer, and the public-claims registry still marks `tutor-count` and `subject-count` as verified. The home-page demo is a different lesson from the one a signed-in learner gets (wrong stage names, a tutor character, two of the five help actions, no logo, no preview label). The approved Gate A marketing samples cannot be the basis for the CX3-3 rebuild as they stand, because they predate D11 and D12 (typed "Aivo" mark, Nova, "14 specialized tutors", "16 subjects"). The checks that protect the product do not reach the public site: the claims gate, the raw-colour check, the i18n audit and the logo gate all skip `components/gate3`, which renders most English public pages. Across the product, the remaining inconsistencies are concentrated in a few places: violet focus utilities that override the blue focus colour on almost every surface (696 occurrences), violet adult primary actions on auth, assessment, family web, two onboarding pages and the mobile adult and sign-in screens, Inter not being registered on mobile, old palettes in the adult workspace, prelearner and IEP canonical code, and emails and PDFs that use a separate visual system ("AIVO Learning", Fredoka and Nunito, slate, indigo). I found no P0. Two P1 findings become P0 if a redirect is removed or the release relies on them (MT-8, MT-4).

## 2. Theme matrix

Raw-colour count is "hex literals / files with hex / source files", tests excluded. The command is in section 2.3. "Violet focus" is the number of `focus(-visible):(ring|outline)-(primary|action|violet|purple|brand)` utilities (command in 2.3).

| Surface | Page background | Ink | Primary action | Fonts | Logo | Card style | Focus ring | Token source | Raw colours | Matches D1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Learner web | `bg-canvas-cool` (token), `components/shell/LearnerShell.tsx:25` | token ink | Violet `#6331C8` via `theme-cool` (correct for learner Start), forced for learner shells at `globals.css:121-135` | Inter by default; Fredoka and Nunito loaded as the rounded option (`app/layout.tsx:98`) | `AivoLogo` in `components/learner/LearnerAppShell.tsx:235` | Token surfaces | Global `#1649AD`, overridden by 105 violet focus utilities in `components/learner` | tokens.css, plus raw hex | 657 / 70 / 479, and 158 inline style colours | Partly |
| Learner mobile | `C.bg` = `#F9F8FE` (`colorWarm`) | `#28233F` | Violet `C.primary` | Tokens say Inter (`tokens.ts:731-739`); Inter is not registered, so the system font renders (MT-11) | Official PNG in `LearnerHeader.tsx`, `lessonShellW2.tsx` | Token cards | Native, not inspected | `NATIVE_TOKENS` via `apps/mobile/src/theme.ts` | 2 / 2 / 85 | Partly |
| Auth web `(auth)` | Access stage `#F9F8FE` | Ink | Violet: `.aivo-access` sets `--action-bg: var(--access-accent)` (`app/account-access.css:26`) | Inter | `AivoLogo`, `(auth)/layout.tsx:22` | White card on the access stage | `--access-focus` `#1649AD` (`account-access.css:33`); 8 violet focus utilities in `components/auth` | tokens.css | 0 / 0 / 90 | Partly (violet adult primary) |
| Auth mobile `ClerkAuth.tsx` | `ACCESS` page `#F9F8FE` | Ink | Violet: method primary `C.primary` (`ClerkAuth.tsx:1813`); `MobileButton` on account screens uses `ACCESS.accent` (`mobile-foundation/index.tsx:103`) | Inter names, unregistered (system font) | Official PNG, `mobile-foundation/index.tsx:79` | White card (`ACCESS`) | `ACCESS.focus` outline | `NATIVE_TOKENS` | 0 / 0 / 1 | Partly |
| Onboarding | Token canvas; `official-record/page.tsx:97` adds a raw radial gradient `#ECE7FB` | Ink | Mixed: plan, learner/new and learner/school use `theme-warm` (ink); setup and official-record use `theme-cool` (violet); `official-record/page.tsx:254` uses `bg-gradient-primary shadow-purple` | Inter; official-record forces `font-rounded` (`:97`) | Not checked page by page | Token surfaces | 72 violet focus utilities in `app/onboarding`, 9 in `components/onboarding` | tokens.css plus raw hex | 31 / 7 / 29 | Partly |
| Parent web | `bg-canvas` under `theme-workspace` (`components/parent/ParentShell.tsx:55`) | Ink | Ink (`--action-bg: var(--access-adult-action)`, `tokens.css:2021`) | Inter | `AivoLogo`, `ParentTopbar.tsx:60` | Token surfaces | Mixed: 182 violet focus utilities; `ParentPageSurface.module.css` sets focus to `--action-bg` (ink) | tokens.css | 59 / 16 / 171 | Partly (focus) |
| Caregiver web | `RoleAppShell` `theme-workspace bg-canvas` (`components/shell/RoleAppShell.tsx:28`) | Ink | Ink | Inter | `AivoLogo` via `Topbar`, `DesktopSidebar`, `TabletRail` | Token surfaces | 5 violet focus utilities | tokens.css | 0 / 0 / 25 | Yes, except focus |
| Family web (`app/family/**`, family IEP, adult workspace) | `/family/[learnerId]/*` has no layout (no shell, no `theme-workspace`); `/adult-workspace` uses `#F4F6F1` (`components/adult-workspace/workspace.module.css:1`) | `#143F35` in adult workspace | Violet on `/family/[learnerId]/*` (root `--action-bg`, `tokens.css:97`) | Inter | None on `/family/[learnerId]/*`; adult workspace has its own `.brand` image | Adult workspace: white panels, `#CED6C9` borders (`workspace.module.css:12`) | `FamilyHome.tsx:386` sets focus to `--action-bg` (violet here) | Own CSS module plus tokens | 93 / 7 / 48 (43 of them in `workspace.module.css`) | No |
| Teacher web | `RoleAppShell` | Ink | Ink | Inter | `AivoLogo` | Token surfaces | 26 violet focus utilities | tokens.css | 0 / 0 / 86 | Yes, except focus |
| Therapist web | `RoleAppShell` | Ink | Ink | Inter | `AivoLogo` | Token surfaces | 6 violet focus utilities | tokens.css | 0 / 0 / 20 | Yes, except focus |
| Staff `(staff)` | `RoleAppShell` | Ink | Ink | Inter | `AivoLogo` | Token surfaces | `StaffPage` sets focus to `--action-bg` (ink) | tokens.css plus raw hex | 31 / 7 / 59 | Partly |
| IEP workspace `(iep-workspace)` | `RoleAppShell` | Ink, plus a second palette in `components/iep-canonical/tokens.ts` (238 hex) | Ink | Inter | `AivoLogo` | Token surfaces and canonical-palette panels | 104 violet focus utilities in `components/iep` | tokens.css and `iep-canonical/tokens.ts` | 584 / 28 / 73 | Partly |
| Assessment (adult invitee runner, assessment-request, discovery) | Runner: `bg-canvas` (`RoleAssessmentRunner.tsx:257,382`); assessment-request: prelearner palette (`components/prelearner/preparation.css:1-19`) | Runner: ink. Prelearner: `#1A1A2E` (`preparation.css:9`) | Violet: runner uses `bg-action` without `theme-workspace` (`RoleAssessmentRunner.tsx:301,333,361`), raw `bg-[#C9BEE8]` disabled state (`:569`); prelearner `--purple: #6d28d9` (`preparation.css:12`) | Runner Inter; prelearner DM Sans first (`preparation.css:2-8`) | Runner `AivoLogo` (`:387`); prelearner types `<h2>AIVO Learning</h2>` (`prelearner/AccessAndLearner.tsx:40`) | Prelearner radius 22 px (`preparation.css:18`) | Runner `ring-action` (violet); `FlowSurface.module.css:2,15` focus = `--action-bg`; prelearner `3px solid #7357df` (`preparation.css:90`) | Mixed | 136 / 4 / 34 | No |
| District and school admin (`app/admin/**`) | OrgShell `#f9f8fe` raw (`components/admin/v2/shell/shell.module.css:10`) or `AdminConsoleShell` `theme-workspace` | `--org-ink: #28233f` raw (`shell.module.css:3`) | Ink | Inter (`--font-heading: var(--font-body)`, `shell.module.css:8`) | `AivoLogo` via `AdminResponsiveNav` | White panels, `#e4e0ec` lines | `var(--focus-ring-color, #1649ad)` in the shell (`shell.module.css:136-138`); 89 + 48 violet focus utilities in components and pages | tokens.css plus D1 values copied as raw hex | 130 / 12 / 207 | Partly |
| Sponsor admin (`app/admin/sponsor`) | Inherits the admin layout | Ink | Ink | Inter | Inherits admin shell | Not inspected | Inherits admin | tokens.css | 0 / 0 / 2 | Yes, as far as inspected |
| Platform admin (`apps/platform-admin`) | Token canvas | Ink | Ink (`packages/design-tokens/src/approved-frontend.css:90-91`) | Inter (`approved-frontend.css:1` imports the faces) | Official artwork in `PlatformTopbar`, `PlatformSidebar`, `PlaneFrame`, but the purple-sm copy is not the pinned file (MT-16) | Token surfaces | Not counted separately | tokens.css plus raw hex | 68 / 10 / 462 | Partly |
| Marketing, English (`(marketing)`, `(approved-marketing)`, `(campaign)`) | White body, cream header `#fffaf1` (`components/gate3/Shell.module.css:15-22,47-51`) | Forest `#143f35` (`Shell.module.css:18`) | Violet `#6836aa` pills (`Shell.module.css:129-134`, `Family.module.css:59-66`, `Platform.module.css:125-128`) | Manrope and DM Sans from `/gate3/` (`Shell.module.css:1-14,16-31`), Georgia italics (`Family.module.css:33`) | Official bytes at `/gate3/logo.png` (`Shell.tsx:31-39`) | Module CSS panels in the forest and cream palette | `3px solid #1649ad` in the shell (`Shell.module.css:40`); approved-family uses `#8a54ca` | Own CSS modules (gate3, approved-family), not tokens | 48 / 6 / 67 (routes), 256 / 2 / 23 (approved-marketing and approved-family), 150 / 8 / 22 (gate3), 242 / 14 / 96 (other marketing components) | No |
| Marketing, other locales | Token canvas | Token ink | Token action (violet root) | Inter | `AivoLogo` in `SiteHeader` (`Shell.tsx:59`) | Token surfaces, `MarketingSurface.module.css` | `MarketingSurface.module.css` focus `2px solid var(--action-bg)` (violet) | tokens.css | Included above | Partly |
| Emails (`services/comms-svc`) | `#F1F5F9` (`email-layout.ts:49`) | Slate | Violet `#7C3AED` pill (`email-layout.ts:13,136`) and violet gradient hero (`:103`) | Fredoka and Nunito (`:24-25`) | Hosted `aivo-logo-purple.png` (`:19`), CDN bytes not verified; Cloud Coach raster (`:20,98`) | White card `#ffffff` (`:49`) | Not applicable | Constants in the file | 165 / 2 / 2 | No |
| PDF reports (`services/reports-svc/src/runners/pdf.ts`) | White | `#111` (`pdf.ts:35`) | Accent `#4f46e5` by default (`:26`) | `system-ui` (`:35`) | Tenant logo only if configured, `alt="logo"` (`:44`); fallback name "AIVO" (`:46`) | Plain | Not applicable | Constants in the file | 5 / 1 / 5 | No |
| Mobile adult screens (`src/adultJourney/**`) | `C.bg` `#F9F8FE` | `#28233F` | Violet `C.primary` (`NativeJourneyView.tsx:296`) | Inter names, unregistered | `AivoWordmark` (official PNG) | Token cards, 48 px buttons (`NativeJourneyView.tsx:286`) | Native, not inspected | `NATIVE_TOKENS` | 0 / 0 / 7 | Partly |
| `apps/mobile/src/theme.ts` | Re-exports `colorWarm` (`theme.ts:33`) | D1 | `WORKSPACE.actionBg` is ink (`theme.ts:34`), but adult screens use `C.primary` | `FONT = T.fontWarm` (Inter) (`theme.ts:86`) | Not applicable | Not applicable | `ACCESS` | Generated tokens | 0 / 0 / 1 | Yes (source); the gap is in consumers and font registration |

### 2.1 How themes are applied today

- Web root: `apps/web/src/app/layout.tsx:96` sets `data-workspace-theme={resolveWorkspaceTheme()}`, which returns "warm" unless `AIVO_WORKSPACE_THEME=classic` (`lib/theme/workspace-theme.ts:1-7`). The root also imports the generated `tokens.css` and `approved-frontend.css` (`layout.tsx:24`), which imports the Inter faces (`approved-frontend.css:1`). Fredoka, Nunito, JetBrains Mono and Atkinson are attached as CSS variables on `<html>` (`layout.tsx:98`).
- Primary action colour: the root `--action-bg` is violet (`tokens.css:97`). `.theme-workspace` and `.theme-warm` set it to `--access-adult-action`, which is ink (`tokens.css:24,1938,2021`). `.theme-cool` does not, so it stays violet. `.aivo-access` sets it back to violet (`account-access.css:26`). `globals.css:121-135` forces violet inside learner shells. Any page that sits outside a `theme-workspace` or `theme-warm` wrapper therefore gets violet adult buttons by default. This is how the assessment runner and `/family/[learnerId]/*` end up violet.
- Focus: `globals.css:41-45` applies `--focus-ring-color` (`#1649AD`, `tokens.css:498`) through a zero-specificity `:where()` rule. Any Tailwind `focus-visible:ring-*` or `outline-*` utility wins. `tailwind.config.ts` defines `primary` (line 116), `action` (121) and `canvas` (133) but no focus colour, so authors reach for `ring-primary` or `ring-action`.
- Mobile: `apps/mobile/src/theme.ts:22-34` reads the stored theme and exports `C = T.colorWarm`, `WORKSPACE = T.workspaceWarm` and `FONT = T.fontWarm` (`:86`). All three are generated from the same `tokens.json`.
- Public site: `(marketing)/layout.tsx` wraps every page in the gate3 `Shell`, which branches on locale (`Shell.tsx:17,24,59`). English gets the gate3 header and the forest and cream palette from `Shell.module.css`. `(approved-marketing)/layout.tsx` imports `parity-isolation.css`, which forces Manrope and DM Sans. `(campaign)` uses the `.campaign` class in `Shell.module.css:259-269`, which overrides `--font-display`, `--font-body-adult` and `--action-bg` with Manrope, DM Sans and `#6836aa`.
- Emails and PDFs are rendered by services with their own constants and do not read the token package.

### 2.2 Checks that exist, what they cover and what they exempt

| Check | Where it runs | Covers | Exempts or misses |
| --- | --- | --- | --- |
| `packages/design-tokens/scripts/check-raw-colours.mjs` | `ci.yml:301-304` ("Raw colours in files moved to tokens (CX2-1)") | An allowlist of 48 adopted files (`check-raw-colours.mjs:10`): 37 under `apps/web/src/components`, 3 under `lib`, 2 under `app`, 4 in platform admin, mobile `theme.ts` and one test. Fails on any hex literal in those files (`:70`) | Every file not on the list (`:79` checks only adopted files plus arguments). Hex only, so `rgb()`, `hsl()` and named colours pass. Skips `packages/design-tokens/` (`:67`). No marketing, gate3, IEP, email or PDF file is on the list |
| `apps/mobile/scripts/audit-design-tokens.mjs` | `mobile.yml:225-226`, blocking | All of `apps/mobile/src` except `__tests__` (`:129`): typefaces and hex | `src/theme.ts`, `src/tierTheme.ts` (`:50`) and `#fff`, `#ffffff`, `#000`, `#000000` (`:49`). Its comments still describe Quicksand and Nunito as the faces (`:11,172`), which is stale after CX2-1. It does not check that the named fonts are registered |
| `scripts/ci/check-official-logo.mjs` | `ci.yml:169-171` | Pins of the official logo files and one bundled copy (`:65`), the samples that declare `<header id="learner-header">` (`:143,299`), one evidence sample (`:70`) and four learner headers (`:83`) | Marketing pages, adult samples (marketing, pricing, families, email, parent), platform admin's logo copies, `packages/brand` SVGs |
| `scripts/check-public-claims.mjs` | Claims gate | Denylist of withdrawn patterns and approved renderings over `TARGET_GLOBS` (`:101-125`): `(marketing)`, `(approved-marketing)`, `components/marketing`, `messages`, onboarding, billing, mobile store, comms templates and others | `components/gate3`, `app/(campaign)`, `app/case-study`, `app/investor-teaser`, `app/quiz`, `app/legal`, `services/reports-svc`. It is not an allowlist, so an unregistered claim passes unless it matches a withdrawn pattern |
| `scripts/i18n-audit.mjs` | Audit | `apps/web/messages`, `apps/help-center/messages`, `apps/platform-admin/messages`, `services/i18n-svc` (`:17,300-304`) | `components/gate3/familyMessages.json` and `pilotMessages.json` (10 locales each), English hard-coded in gate3 `Platform`, `Institutions`, `LessonButton` and the approved-family JSX |
| Screenshot comparisons | `e2e/tests/ui/`, only with `E2E_VISUAL=1` | 92 stored screenshots | Not a gate today; no workflow sets the variable (`lead-status.md:165`) |

### 2.3 Commands used for the counts

Raw colours. A short Node script (`count-colours.mjs` in this folder) applies the same hex regex as `check-raw-colours.mjs:70`, `/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi`, to files ending in `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.css` or `.scss`. It skips `node_modules`, `.next`, `dist` and `build`. It counts files whose path matches `__tests__`, `.test.`, `.spec.`, `test-utils`, `/e2e/` or `.stories.` separately. Inline style colours use `/style=\{\{[^}]*\b(?:color|background|backgroundColor|borderColor|fill|stroke|outlineColor)\s*:\s*["'`](?:#|rgb|hsl|[a-z]+["'`])/gi`. Exact command:

```
node docs/agent-handoff/platform-redteam-2026-12-13/evidence/one-product/count-colours.mjs . docs/agent-handoff/platform-redteam-2026-12-13/evidence/one-product/surfaces.json
```

`surfaces.json` maps each matrix row to folders, for example learner web = `app/learner`, `app/student`, `components/learner`, `components/lesson`, `components/prelearner`, `components/home`; assessment = `app/assessment`, `app/assessment-request`, `components/assessment`, `app/discovery`, `app/discovery-preparation`, `components/discovery`, `components/prelearner` (prelearner is therefore counted in both rows); emails = `services/comms-svc/src/lib/email-layout.ts` and `templates.ts`. Both helper files are in this folder; run the command from the repository root. Further reference counts from the same run: `packages/brand` 262 / 5 / 12, `packages/admin-ui` 0 / 0 / 17, web primitives 0 / 0 / 16, web shell 0 / 0 / 17, mobile `src` overall 159 / 43 / 721 (all allowed by the mobile audit).

Violet focus utilities, per folder, run from `apps/web/src`, excluding tests:

```
grep -rEo --include=*.tsx --include=*.ts --include=*.jsx 'focus(-visible)?:(ring|outline)-(primary|action|violet|purple|brand)\b' <dir> | grep -v '__tests__\|\.test\.\|\.spec\.' | wc -l
```

Results: `components/learner` 105, `components/parent` 182, `components/teacher` 26, `components/therapist` 6, `components/caregiver` 5, `components/iep` 104, `components/admin` 89, `app/admin` 48, `components/marketing` 16, `app/(marketing)` 3, `components/auth` 8, `components/onboarding` 9, `app/onboarding` 72, `components/shell` 23; total 696. Utilities naming a blue or focus colour: 0.

Mobile primary backgrounds, from `apps/mobile/src`: `grep -rn "backgroundColor: C.primary\b\|backgroundColor: C.actionBg" --include=*.tsx | wc -l` gives 164; the ink variants (`C.ink`, `C.slateInk`, `WORKSPACE.actionBg`, `ACCESS.adultAction`, `ACCESS.ink`) give 19.

## 3. Marketing inventory

Redirect status comes from matching each `page.tsx` route against the `source` entries in `apps/web/next.config.mjs:80-130`. The redirects carry `missing: NOT_WWW_HOST` (`:26,130`), and the comment at `:23-25` explains that www is first canonicalised to the apex by middleware, so they apply to every visitor. Result: 27 of 62 `(marketing)` pages and 4 of 6 `(approved-marketing)` pages are unreachable. "Theme" means the English rendering unless stated.

| Route family | Purpose | Theme | Logo | Claims source | "14 tutors" or tutor characters | i18n | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` (`(approved-marketing)/page.tsx:63-76`) | Home | gate3 `Shell` and `Family` (forest, cream, `#6836aa`, Manrope, DM Sans) | `/gate3/logo.png` (official bytes); JSON-LD points at `/family-editorial/logo.png` (`page.tsx:59`) | One registry claim (`virtual-brain-governance`, `Family.tsx:47`); everything else hard-coded in `familyMessages.json` | Yes: tutor tiles Nova, Sage, Harmony (`Family.tsx:70-72`), links to `/tutors` (`:149-152`), Nova lesson card (`:58-61`) | `familyMessages.json`, 10 locales, outside next-intl | Embeds the gate3 demo (MT-3) |
| `/families`, `/families/pricing` | Family landing and pricing | gate3 `Family` | As above | As above | Yes, same component | As above | `/pricing` redirects here (`next.config.mjs:119`) |
| `/families/get-started`, `/families/recover`, `/families/welcome-back` | Account entry | gate3 shell header; page body not gate3 | Shell logo | Not checked | Not checked | next-intl | Not inspected in depth |
| `/platform`, `/platform/tour`, `/aivo-pad` | Product tour, device | gate3 `Platform` for English, next-intl and tokens otherwise | Shell logo | Hard-coded English; other locales from `messages` | Yes: "Meet the tutors" (`Platform.tsx:162`), "Explore the tutor directory" (`:388`); other locales "fourteen specialist tutors" (`en.json:20844,20905`) | Two sources per page | `/how-it-works` redirects to `/platform/tour` (`next.config.mjs:97`) |
| `/tutors`, `/tutors/[slug]` | Tutor directory and profiles | gate3 `Platform` `TutorDirectory` for English (`(marketing)/tutors/page.tsx:72`, `Platform.tsx:413-420,588`) | Shell logo | Hard-coded; other locales `marketing.tutorsPage` | Yes: "Meet the Aivo tutors." (English); "Fourteen patient tutors. One for every subject." (`en.json:17360`, used for other locales and metadata) | Two sources | Live; no redirect exists for `/tutors` |
| `/institutions/schools-districts`, `/institutions/special-education`, `/institutions/discovery`, `/partners`, `/partners/enquiry` | Schools, districts, partners | gate3 `Institutions` for English (Georgia, `Institutions.module.css:118,314`) | Shell logo | Hard-coded | Not checked line by line; `Institutions.tsx` also embeds `LessonButton` | Two sources | |
| `/about`, `/legal`, `/trust`, `/trust/ai-governance`, `/trust/privacy-child-data`, `/trust/subprocessors` | Company and trust | gate3 `PublicPages` | Shell logo | Hard-coded | Not checked | gate3 | |
| `/trust/security` | Security | gate3 shell, `GovernedClaim` body | Shell logo | Registry (`GovernedClaim`), the only marketing page that renders claims this way | No | next-intl | The right pattern |
| `/trust/evidence` | Pilot evidence | gate3 `Pilot` | Shell logo | Hard-coded in `pilotMessages.json`; no registry record | No | `pilotMessages.json`, 10 locales | MT-4 |
| `/family-experiences` (`(approved-marketing)/family-experiences/page.tsx:28`) | Pilot and parent accounts | gate3 `Pilot` and `ParentAccounts` | Shell logo | Pilot: hard-coded (metadata "12-week pilot with 47 learners", `:15`); parent accounts: publication projection with withdrawn ids | No | `pilotMessages.json` | `ParentAccounts` is correct (section 5) |
| `/trust/accessibility`, `/privacy`, `/terms`, `/cookie`, `/coppa`, `/ferpa`, `/delete-account`, `/contact`, `/blog`, `/blog/[slug]`, `/aivo-pad/reserve`, `/aivo-pad/thank-you` | Legal, contact, blog, device | gate3 shell header (English) and token bodies | Shell logo | Not checked page by page | Not checked | next-intl | `PadReserveFlow.tsx` has 38 hex lines |
| `/start` (`(campaign)`) | Paid campaign landing | `.campaign` (Manrope, DM Sans, `#6836aa`, `Shell.module.css:259-269`) | `AivoLogo` in `CampaignHeader` | `messages` | Yes: "All {tutors} tutors" (`en.json:23021`), "{tutors} tutors" (`:23019`) | next-intl | Outside the claims gate |
| 27 redirected `(marketing)` pages: `/accessibility`, `/careers`, `/families/homeschool`, `/families/iep-support`, `/features`, `/focus`, `/for-districts`, `/for-families`, `/for-iep-integration`, `/for-schools`, `/for-special-education`, `/functioning-levels`, `/institutions`, `/institutions/implementation`, `/institutions/pilots`, `/institutions/providers`, `/partners/foundations`, `/partners/government`, `/partners/referral`, `/partners/research`, `/platform/iep-support`, `/platform/insights`, `/platform/learner-profile`, `/platform/teams`, `/security`, `/virtual-brain`, `/why-aivo` | None (unreachable) | Mixed | Mixed | `messages` | Several use the 14-tutor keys (`en.json:18344,18666,21427`) | next-intl | Dead code (MT-8) |
| 4 redirected `(approved-marketing)` pages: `/pricing`, `/how-it-works`, `/educators`, `/testimonials` | None (unreachable) | `ApprovedFamilySite` (`family-control.css`: `#fffaf1`, `#143f35`, `#6836aa`, focus `#8a54ca`) | Typed and image variants inside the JSX | Hard-coded | Yes (current tutor catalogue references) | English only | Contains six unregistered parent quotes (MT-8) |
| `/case-study` | Old case study | Not inspected | | | | | Redirected to `/family-experiences` (`next.config.mjs:84`), noindex |
| `/investor-teaser` | Investor page | `theme-workspace` | | | | | Role-gated to admin and internal users |
| `/quiz`, `app/legal`, `/safety`, `/discovery`, `/discovery-preparation` | Various public entries | Not inspected in depth; 0 hex in `quiz`, `legal`, `safety` | | | | | `discovery` and `discovery-preparation` share the prelearner palette (MT-12) |

## 4. Findings

Severity: P0 harm, false claim or blocked; P1 broken or clearly inconsistent; P2 polish.

### MT-1 (P1) The public site still sells 14 tutors and named tutor characters

What is wrong. D12 (decided 2026-12-13) says "marketing stops selling '14 AI tutors' (copy and `packages/public-claims-registry`)" and the owner answered "subject names only" (`DECISIONS.md:157,159`). The live site does the opposite in both of its content sources.

Evidence.
- English gate3 pages: tutor tiles Nova, Sage and Harmony and links to `/tutors` (`components/gate3/Family.tsx:70-72,149-152`); Nova lesson card (`Family.tsx:58-61`, image `/gate3/family/nova.webp`); "Meet the tutors" (`Platform.tsx:162`), "Explore the tutor directory" (`:388`), a whole tutor directory "Meet the Aivo tutors." (`:413-420`, routed at `:588`). `familyMessages.json` labels the card "Math with Nova" in all 10 locales.
- `messages/en.json`: `onboarding.plan.premiumSubjects` "All catalogued subjects with all 14 AI tutors" (`:2457`); "14 subject tutors plus a Cloud Coach" (`:17129`); "Fourteen patient tutors. One for every subject." (`:17360`); tutors page answers (`:17371,17373,17412`); features FAQ (`:18344`); "All 14 AI tutors teach to the same Virtual Brain" (`:18666`); platform description "fourteen specialist tutors" (`:20844`); "Meet the fourteen specialists" (`:20905`); why-Aivo body (`:21427`); campaign plans "All {tutors} tutors" (`:23019,23021`); activation "all 14 tutors & every subject" (`:31482`).
- The 3D robot portraits in `public/gate3/tutors/*.webp` and `public/gate3/family/nova.webp` sell the characters D12 replaces with the Cloud Coach.

Who it affects. Every family and district visitor; anyone comparing the site to the signed-in product, which is moving to subjects and the Cloud Coach.

Fix direction. Rewrite the copy as subjects adapted to each learner, from an approved D12 marketing sample (MT-2). Replace the tutor tiles with subject tiles and the Nova card with the Cloud Coach. Redirect `/tutors` and `/tutors/[slug]` to a subjects page, or keep the slugs as subject pages. Change the `messages` keys listed above in all locales. Withdraw or rewrite the registry records (MT-5) in the same change so the claims gate can then deny "14 tutors".

Lane. Codex (copy, gate3, images); lead (claims registry approval, redirect manifest).

### MT-2 (P1) The approved Gate A marketing samples predate D11 and D12, so CX3-3 has no valid sample to build from

What is wrong. `handoff-codex.md:131` asks CX3-3 to rebuild marketing "from the approved samples" and to replace the 14-tutor positioning. The approved samples themselves carry the positioning and the typed brand.

Evidence. `design/samples/2026-12-clean/marketing.html:6` (also `pricing.html:6`, `families.html:6`, `email.html:7`) uses `<span class="aivo-mark">`, which `base.css:30-31` renders as Inter-typed "Aivo" text beside a CSS-masked emblem. D11 says "Never substitute manually typed, reconstructed or AI-generated branding" (`DECISIONS.md:108`) and requires the official logo. `marketing.html:13` claims "14 specialized tutors covering 16 subjects" under `data-claim-id="tutor-count"`; `marketing.html:16` titles the demo "Math with Nova". "16 subjects" is already withdrawn in `docs/release/launch-coverage-matrix.json:241-247`. `MARKETING.md:17` maps Home to `tutor-count` and `subject-count`. The `d12/` folder holds only learner samples (lesson, homework, handwriting, home-ar); there is no D12 marketing sample. The logo gate does not catch this because these samples have no `learner-header` (`check-official-logo.mjs:143,299`).

Who it affects. Codex (CX3-3 cannot start correctly), the owner (approval), every future visitor.

Fix direction. Produce a D12 marketing sample set (home, families, pricing, email letterhead) with the official logo PNG, subject-first copy, the Cloud Coach, ink CTAs and only registry claims; get owner approval; then build CX3-3 from it. Extend the logo gate to all samples (MT-16).

Lane. Codex (samples); owner approval; lead (gate scope).

### MT-3 (P1) The public lesson demo is not the lesson a signed-in learner gets, and has no preview label

What is wrong. `MARKETING.md:9` says "R06 remains a release condition. Keep the preview label until the signed-in experience matches the public demonstration." The live demo has no preview label and differs from the product and from D11 and D12.

Evidence. `components/gate3/LessonButton.tsx`: beats "Start", "Watch", "Together", "Your turn", "Practice", "Show" (`:9,15,21,27,33,39`), while the product stages are Get Ready, Learn, Try Together, Practice, Show What You Know, Reflect (`messages/en.json:7267-7273`; D11-R8 at `lead-status.md:276` requires product labels and a Reflect step). The tutor character is shown as "Nova · Math" (`:138`) with a Nova image (`:158`), against D12's one guide. Help is only "I need a break" and "Hint" (`:220-223`), against the closed set "Read it to me, Show me again, Hint, Break, Get my adult" (`DECISIONS.md:139`). The dialog is fixed to `lang="en"` and labelled "Share a sandwich with Nova" (`:261-263`). No logo appears inside the demo. `Lesson.module.css` hard-codes `#6836aa` (`:2`) and falls back to DM Sans and Manrope. The demo is embedded on home, families, institutions and platform pages (`Family.tsx`, `Institutions.tsx`, `Platform.tsx`).

Who it affects. Parents deciding whether to sign up; they are shown a product that does not exist (R06). Learners in other languages see an English-only dialog.

Fix direction. Add a visible preview label now. For CX3-3, embed the approved D11 and D12 lesson presentation with a learner-safe fixture shared with the product, as `MARKETING.md:9` describes: product stage labels, Cloud Coach, the full help set, the logo, localised strings.

Lane. Codex.

### MT-4 (P1, P0 if the release relies on it) Pilot outcome figures are published without a registry record while efficacy is withdrawn

What is wrong. `/family-experiences` and `/trust/evidence` publish "47 learners took part in the 12-week pilot" and average mastery at week 1 and week 12 (`components/gate3/pilotMessages.json:6,14-16`; metadata "Explore the 12-week pilot with 47 learners, group averages and six modeled examples", `(approved-marketing)/family-experiences/page.tsx:15`). The registry has no pilot record (the 28 claim ids include no pilot or outcome record), and `efficacy-metrics` is withdrawn with "No efficacy study exists. Efficacy claims require an independent study recorded as external_report evidence." (`records.json:890,922`).

Evidence. Above. The copy carries honest caveats (no comparison group, not independent, modeled examples, `pilotMessages.json:14-16`), which is good, but the numbers are still public claims outside the registry, and `components/gate3` is outside the claims gate (MT-7).

Who it affects. Families and districts reading outcome numbers; the company's claims discipline.

Fix direction. Either register a `pilot-summary` record with evidence, wording and review date, and render the figures through it (as `/trust/security` does with `GovernedClaim`), or remove the numbers until such a record exists. Owner decision (section 7).

Lane. Lead (registry approval); Codex (rendering through the registry).

### MT-5 (P1) The claims registry contradicts the launch matrix and D12, and 20 records are past review

What is wrong. The registry is the declared single source for public claims, but it disagrees with other approved sources.

Evidence. `subject-count` is `verified` (`records.json:1050,1065`) with public text "16 subjects across 14 tutors: Sage teaches Reading and Writing, and Compass teaches Executive Function and Life Skills." (`:1066`), while `launch-coverage-matrix.json:241-247` marks `subject-count-16` withdrawn with pattern `\b16\s+subjects\b`. `tutor-count` is `verified` (`records.json:996,1011`) with "14 AI tutors" among its renderings (`:1039`) and next review 2027-02-15 (`:1032`), against D12. Twenty records have a `nextReviewAt` in the past at today's date of 2026-12-14: 19 at 2026-11-15 and 1 (`app-availability`) at 2026-10-15. `MARKETING.md:23` already asked owners to reconfirm several of them.

Who it affects. Anyone rendering from the registry (the sample `data-claim-id` attributes, `GovernedClaim`, `renderableClaims`); the claims gate's approved renderings.

Fix direction. Withdraw or rewrite `tutor-count` and `subject-count` to match D12 and the launch matrix; reconfirm or expire the 20 stale records; consider making `renderableClaims` exclude records past review.

Lane. Lead (registry approval); Devin if the package logic changes.

### MT-6 (P1) English marketing renders the retired warm theme, and the header depends on the visitor's language

What is wrong. D1 says "Forest ink on cream is not the default", adult primary actions are ink and the type is Inter (`DECISIONS.md:44-47`); the clean direction applies to the marketing site "Fully" (`reference/clean-direction/README.md:54`). The English public site uses none of that.

Evidence. `components/gate3/Shell.module.css:1-14` declares Manrope and DM Sans from `/gate3/`; `:16-31` sets `--ink: #143f35`, `--violet: #6836aa`, `--paper: #fffaf1`, DM Sans body, Manrope headings; `:47-51` cream header with forest text; `:129-134` violet `#6836aa` pill CTA. `Family.module.css:33` Georgia italics, `:59-66` violet pill CTA; `Platform.module.css:125-128` the same. `approved-family/family-control.css` repeats the palette with a `#8a54ca` focus ring. `Shell.tsx:24-59` renders the gate3 header for `locale === "en"` and `SiteHeader` (tokens, Inter, `AivoLogo`) for every other locale, so the site has two headers and two looks depending on language, plus `.campaign` and `ApprovedFamilySite` (four header systems in the code). The approved sample uses ink CTAs by default (`base.css:9`, `--cta:var(--ink)`) and keeps the warm palette only behind `data-palette=warm` (`base.css:10`).

Who it affects. Every visitor; the brand reads differently in marketing than in the product a parent signs into.

Fix direction. One public shell built on tokens: D1 page and ink, Inter, `AivoLogo`, ink CTAs with violet for one brand moment, the global blue focus. Delete the gate3 palette and font faces. Use the same header for every locale.

Lane. Codex.

### MT-7 (P1) The public site is outside the claims gate, the raw-colour check, the i18n audit and the logo gate

What is wrong. The checks that protect the product skip the code that renders most English public pages.

Evidence. `scripts/check-public-claims.mjs:101-125` covers `(marketing)`, `(approved-marketing)` and `components/marketing`, but not `apps/web/src/components/gate3`, `app/(campaign)`, `app/case-study`, `app/investor-teaser` or `app/quiz`. A grep of gate3 for the withdrawn patterns found none today, but nothing would stop one. `check-raw-colours.mjs:10` lists no marketing or gate3 file. `scripts/i18n-audit.mjs:17,300-304` covers `messages` catalogues only, so the gate3 catalogues (`familyMessages.json`, `pilotMessages.json`) and the English-only JSX are unchecked. `check-official-logo.mjs` checks learner headers only (`:83`). No CI script references `gate3`.

Who it affects. The release lead, who relies on these gates; visitors, who could be shown a withdrawn claim.

Fix direction. Add `components/gate3`, `(campaign)`, `case-study`, `investor-teaser` and `quiz` to `TARGET_GLOBS`; add the rebuilt marketing files to the raw-colour allowlist as they move; move gate3 strings into `messages` or add the gate3 catalogues to the i18n audit; extend the logo gate to the public header.

Lane. Lead (CI checks); Codex (moving strings).

### MT-8 (P1, latent; P0 if a redirect is removed) A third of the marketing pages are dead, and the dead code includes six unregistered parent testimonials

What is wrong. 27 of 62 `(marketing)` pages and 4 of 6 `(approved-marketing)` pages can never render because of permanent redirects (`next.config.mjs:80-130`). The `ApprovedFamilySite` system is used only by those four redirected pages and by the gated design-system preview (`app/design-system/approved-family/[page]/page.tsx:15`). It is a client component that statically imports all five page modules; the pages and `behaviors.js` total 311,828 bytes of source. One of those pages, `FamilyExperiences.jsx`, hard-codes a section "Parents on learning at home" (`:2750`) introduced as "These six parents describe their own experiences" (`:2753`), with six quotes each captioned "Parent in the Aivo pilot" (`:2764,2773,2782,2791,2800,2809`). The registry's `testimonials` record is withdrawn (`records.json:927,937`) with the disclosure "Testimonials render only once real, consented quotes exist with documented provenance recorded here." (`:958`). `/testimonials` redirects to `/family-experiences` (`next.config.mjs:122`), which renders the correct, permission-based `ParentAccounts` instead.

Who it affects. Today nobody sees the quotes. Anyone who removes the redirect (for example while "restoring" a page) publishes testimonials without provenance. The dead pages also carry the 14-tutor keys and double the surface every copy change must touch.

Fix direction. Delete `components/marketing/approved-family/**`, the four `(approved-marketing)` pages that use it, and the 27 redirected `(marketing)` pages, keeping the redirects. Keep `ParentAccounts`.

Lane. Codex (deletion); lead (approve the deletion and keep the redirect manifest).

### MT-9 (P1) Violet focus utilities override the approved blue focus ring on almost every surface

What is wrong. D1 sets focus to `#1649AD` (`DECISIONS.md:47`). The global rule is correct but has zero specificity (`globals.css:41-45`), and 696 utility classes replace it with violet (counts in 2.3). Some surfaces set `--focus-ring-color` to `--action-bg`, which is ink in workspaces and violet elsewhere. Others hard-code their own colours.

Evidence. Counts per folder in 2.3 (for example `components/parent` 182, `components/learner` 105, `components/iep` 104, `app/onboarding` 72). `tailwind.config.ts` defines no focus colour (`:116,121,133` define `primary`, `action`, `canvas`). Overrides: `components/family-iep/home/FamilyHome.tsx:386,417`; `components/assessment/FlowSurface.module.css:2,15`; `RoleAssessmentRunner.tsx:301` (`focus-visible:ring-action`); `prelearner/preparation.css:90` (`#7357df`); `approved-family/family-control.css` (`#8a54ca`); `components/marketing/inner-pages/MarketingSurface.module.css` (`var(--action-bg)`). The primitives, auth CSS, admin v2 shell and gate3 shell use the blue ring correctly.

Who it affects. Keyboard and switch users on every surface; a violet ring on a violet button is hard to see.

Fix direction. Add `focus: "var(--focus-ring-color)"` to the Tailwind colours, codemod `ring-primary`, `ring-action`, `outline-primary` and similar focus utilities to `ring-focus` (or delete them so the global rule applies), remove the `--focus-ring-color: var(--action-bg)` overrides, and add a lint rule that forbids focus utilities with other colours.

Lane. Codex.

### MT-10 (P1) Adult primary actions are violet on several adult surfaces

What is wrong. D1: "Adult primary action: ink (`#28233F`). Violet is kept for brand moments and at most one other place per screen" (`DECISIONS.md:46`).

Evidence. Web: auth (`account-access.css:26`); the adult assessment runner, whose buttons use `bg-action` with no `theme-workspace` wrapper (`RoleAssessmentRunner.tsx:257,301,333,361`), so the root violet applies (`tokens.css:97`); `/family/[learnerId]/*`, which has no layout; onboarding setup and official record (`theme-cool`, `official-record/page.tsx:97`). Mobile: adult journey primaries `C.primary` (`adultJourney/NativeJourneyView.tsx:292-296`); sign-in method primary `C.primary` (`ClerkAuth.tsx:1813`); account `MobileButton` uses `ACCESS.accent` (`mobile-foundation/index.tsx:103`). Across `apps/mobile/src`, `backgroundColor: C.primary` or `C.actionBg` appears 164 times against 19 for ink variants. Marketing CTAs are violet `#6836aa` (MT-6). The mobile token for adult actions exists (`WORKSPACE.actionBg`, ink, `theme.ts:34`) but these screens do not use it.

Who it affects. Parents, invited educators and therapists, district staff on these screens; the same adult sees ink on the parent dashboard and violet on the assessment runner.

Fix direction. Wrap the assessment runner, the family pages and adult onboarding steps in `theme-workspace`; on mobile, switch adult primaries to `WORKSPACE.actionBg` or an adult button variant; decide whether sign-in is a brand moment (section 7) and record it.

Lane. Codex (web); Antigravity (mobile).

### MT-11 (P1) Inter is not registered on mobile, so phones render the system font

What is wrong. The generated mobile font tokens name Inter for every warm role (`packages/design-tokens/src/generated/tokens.ts:731-739`), but neither the runtime loader nor the native embed includes Inter.

Evidence. `apps/mobile/App.tsx:1183-1196` loads the family-editorial faces, Atkinson, Fredoka, Quicksand, Manrope, DM Sans and Nunito, but no Inter; `apps/mobile/app.json:164-176` embeds only the family-editorial faces and Atkinson; `apps/mobile/package.json` has `expo-font` but no Inter package. `lead-status.md:169` acknowledges "Until it lands a phone can show the system font" and assigns it to Antigravity. The mobile design audit still describes Quicksand and Nunito (`audit-design-tokens.mjs:11,172`) and does not check that named families are registered.

Who it affects. Every mobile user, learner and adult; type metrics differ from web and from the approved samples.

Fix direction. Register `Inter_400Regular` and `Inter_700Bold` before first paint and embed them; update the audit text; add an audit step that fails if a family named in `NATIVE_TOKENS` is not loaded.

Lane. Antigravity.

### MT-12 (P1) Assessment-request and discovery screens use a separate palette and a typed brand name

What is wrong. Invitees to an assessment see a third visual system and a typed "AIVO Learning" heading instead of the official logo.

Evidence. `components/prelearner/preparation.css:1-19`: DM Sans first, ink `#1a1a2e`, `--purple: #6d28d9`, radius 22 px; focus `3px solid #7357df` (`:90`). `components/prelearner/AccessAndLearner.tsx:40` renders `<h2>AIVO Learning</h2>`; the mobile counterpart does the same (`apps/mobile/src/preparation/Respondent.tsx:241`). The heading is hard-coded English. D11 forbids typed branding. The assessment surface has 136 hex literals.

Who it affects. Parents, teachers and therapists who open an assessment invitation, often their first contact with Aivo.

Fix direction. Replace the heading with `AivoLogo` (web) and the official PNG (mobile); move the prelearner screens to tokens and the adult workspace shell.

Lane. Codex (web); Antigravity (mobile).

### MT-13 (P1) Emails use a separate visual system and the brand name "AIVO Learning"

What is wrong. The email layout is not on tokens and does not follow D1 or D11.

Evidence. `services/comms-svc/src/lib/email-layout.ts`: `BRAND = "#7C3AED"` (`:13`), `BRAND_NAME = "AIVO Learning"` (`:15`), Fredoka and Nunito (`:24-25`), page `#F1F5F9` (`:49`), violet gradient hero (`:103`), violet pill CTA (`:136`), Cloud Coach mascot raster (`:20,98`). Layout and templates hold 165 hex literals. The logo is a hosted `aivo-logo-purple.png` (`:19`); I could not verify the CDN bytes.

Who it affects. Every adult who receives an Aivo email.

Fix direction. Generate email constants from `tokens.json` (page, ink, muted, adult action ink, focus not needed), use Inter with a system fallback, use ink for the CTA, keep violet for the mark, and settle the display name (section 7). Add the template files to a raw-colour check once they move.

Lane. Devin (email rendering service); Codex for the visual spec.

### MT-14 (P1) Family web and the adult workspace sit outside the shared shells

What is wrong. Adult family pages use no shell or an old palette. (Other reviewers cover the family screens in depth; this is the theme view.)

Evidence. `app/family/[learnerId]/` has no `layout.tsx` (consent, documents, goals, iep, meetings, progress, recommendations, reports, request), so these pages have no shell, no logo and violet actions. `components/adult-workspace/workspace.module.css:1-12` uses forest `#143f35`, page `#f4f6f1`, borders `#ced6c9`, link `#4c287c` (43 hex literals). `/parent/home` links into it through `AdultWorkspaceEntry` (`app/parent/home/page.tsx:4`).

Who it affects. Parents moving from the parent dashboard into family IEP and adult workspace pages.

Fix direction. Put `/family/[learnerId]/*` under `ParentShell` or `RoleAppShell`; move `adult-workspace` to tokens and the same shell.

Lane. Codex.

### MT-15 (P2) The PDF report renderer has no Aivo visual identity

What is wrong. The only PDF renderer found uses an indigo accent and generic type.

Evidence. `services/reports-svc/src/runners/pdf.ts:26` default accent `#4f46e5`; `:35` `system-ui`, `#111`; `:44` optional tenant logo with `alt="logo"`; `:46` fallback name "AIVO". I found no product generator for the approved `progress-report.pdf` sample.

Who it affects. Parents and districts who download reports.

Fix direction. Default to the official logo, D1 ink and muted, Inter, and an accessible `alt`; keep tenant branding as an option.

Lane. Devin.

### MT-16 (P2) Logo files are duplicated, one copy is not the pinned file, and the logo gate does not cover adults or marketing

What is wrong. The artwork in use is official, but it is held in several places and not all are pinned.

Evidence. `apps/web/public/gate3/logo.png` and `apps/web/public/family-editorial/logo.png` are byte-identical to `assets/aivo-logo-purple-sm.png` (sha256 prefix `3b7eb36d`). `apps/platform-admin/public/assets/aivo-logo-purple-sm.png` differs (prefix `82ed19a1`, 54,537 bytes against 37,470); it looked visually identical when compared, but it is not the pinned file, and `BUNDLED_COPIES` (`check-official-logo.mjs:65`) does not list platform admin. The gate checks learner headers (`:83`) and samples with a learner header (`:143,299`) only. `packages/brand/assets/logo/aivo-wordmark-*.svg` are typed `<text>AIVO</text>` in Fredoka, exported as `PLAYFUL_CALM_LOGOS` (`packages/brand/src/assets.ts:107-113`); I found no app consumer.

Who it affects. Platform staff (wrong file), future authors who pick up a typed wordmark.

Fix direction. Serve one set of logo files; replace the platform-admin copy with the pinned bytes and add it to `BUNDLED_COPIES`; delete the typed SVGs; extend the gate to public and adult headers and to all samples.

Lane. Codex (assets); lead (gate scope).

### MT-17 (P2) Second palettes remain, and the raw-colour check only protects files already moved

What is wrong. Several folders keep their own palettes alongside tokens.

Evidence. `components/iep-canonical/tokens.ts` holds 238 hex literals (a second palette); the IEP surface has 584. Learner web has 657 hex literals and 158 inline style colours. The admin v2 shell copies D1 values as raw hex (`shell.module.css:1-14`). `packages/brand` holds 262 hex literals in source plus JSON tokens, a second token source. `check-raw-colours.mjs` only checks its 48 adopted files (`:10,79`) and only hex (`:70`).

Who it affects. Future theme changes, which will miss these files; high-contrast and low-stimulation modes, which depend on tokens.

Fix direction. Map the IEP canonical palette and admin v2 values to token names; retire `packages/brand` tokens; add a ratchet that counts raw colours repo-wide and fails if the count rises; extend the regex to `rgb()` and `hsl()`.

Lane. Codex; lead for the CI ratchet.

### MT-18 (P2) Each English marketing page has two content sources, and gate3 strings live outside next-intl

What is wrong. Many `(marketing)` pages render gate3 components with hard-coded English for `locale === "en"` and `messages` content for other locales (`(marketing)/tutors/page.tsx:72`, `tutors/[slug]/page.tsx:95`, and `about`, `aivo-pad`, `institutions/*`, `partners`, `platform`, `platform/tour`). Gate3 `Family` and `Pilot` read `familyMessages.json` and `pilotMessages.json`, 10 locales each, outside `messages/`. The approved-family pages are English only.

Who it affects. Translators and copy owners (a claim must be changed in two places, and the two drift: English says "Meet the Aivo tutors.", other locales say "Fourteen patient tutors."); non-English visitors who see different pages.

Fix direction. One content source per page in `messages`, rendered by one component for all locales.

Lane. Codex.

### MT-19 (P2) Marketing performance is unbudgeted in code

What is wrong. The approved budget (`MARKETING.md:27`: LCP under 2.5 s, CLS under 0.10, HTML under 20,000 bytes, initial resources under 250,000 bytes) has no enforcement, and the code works against it.

Evidence. The root layout calls `headers()` (`app/layout.tsx:75`) and `getLocale()` (`:62,73`), and no marketing route calls `setRequestLocale` or sets static rendering, so marketing pages render per request; I did not build to confirm. Middleware sets `Cache-Control` only for assessment, invite, prelearner and sign-in paths (`middleware.ts:90-91,110-111`). Manrope and DM Sans exist three times byte-identically (`src/app/fonts`, `public/gate3`, `public/family-editorial`) behind two different `@font-face` URL sets (`Shell.module.css:1-14`, `family-control.css:1`), so a browser can download them twice. `public/gate3/family/picnic.webp` is 302,964 bytes. 32 of 107 `components/marketing` files and 7 of 15 gate3 files are client components. F01 measured 346,843 bytes of home HTML and 42 scripts (`evidence/v2-ux.md:240`); I did not measure LCP.

Who it affects. Visitors on slow phones; search ranking.

Fix direction. Make marketing static or cached (move request-dependent reads out of the root layout for public routes), use Inter from the token faces only, resize images, and add a CI budget check against `MARKETING.md:27`.

Lane. Codex; lead for the CI budget.

### MT-20 (P2) Marketing does not use the shared primitives

What is wrong. Zero files under `components/marketing`, `components/gate3` or the marketing route groups import `@/components/primitives` (230 other app files do). Marketing has its own `components/marketing/primitives` (Cta, Editorial, StatusChip), and `MarketingSurface.module.css` restyles children by class-name substrings with a violet focus ring.

Who it affects. Consistency between the site and the product; every future change to buttons and focus.

Fix direction. Build the rebuilt public shell on the CX2-2 primitives.

Lane. Codex.

### MT-21 (P2) The onboarding official-record page uses learner styling on an adult step

Evidence. `app/onboarding/official-record/page.tsx:97`: `theme-cool font-rounded` with a raw `#ECE7FB` radial gradient; `:254`: `bg-gradient-primary ... shadow-purple` button.

Who it affects. Parents uploading an official record.

Fix direction. `theme-workspace`, Inter, ink primary, no gradient.

Lane. Codex.

## 5. What is right today and must stay

- One generated token source with D1 values. `packages/design-tokens/tokens.json` generates `tokens.css` and `tokens.ts`; `--access-accent` `#6331C8`, `--access-focus` `#1649AD` (`tokens.css:8-9`), `--access-adult-action: var(--access-ink)` (`:24`). The warm theme now resolves to D1, so most surfaces moved without code changes.
- The workspace shells. `RoleAppShell` (`components/shell/RoleAppShell.tsx:28`) and `ParentShell` (`ParentShell.tsx:55`) use `theme-workspace` with ink actions; caregiver, teacher and therapist have zero raw colours; auth web has zero.
- `AivoLogo` (`components/brand/AivoLogo.tsx`) serves the official PNG with a localised `alt`, and every signed-in shell uses it. The gate3 logo bytes are official.
- The primitives (`components/primitives/Primitives.module.css`) use `--access-focus` and `--primitive-action`, with zero raw colours. `packages/admin-ui` has zero raw colours.
- The gate3 shell and admin v2 shell use the blue focus ring correctly (`Shell.module.css:40`, `shell.module.css:136-138`).
- `ParentAccounts` and `server/marketing/family-experiences.ts`: parent accounts publish only when verified, channel-approved and not withdrawn, and the page shows an honest empty state instead of falling back to payload testimonials.
- `Family.tsx:47` reads a claim from the registry with `renderableClaims`, and `/trust/security` renders through `GovernedClaim`. That is the pattern every claim should follow.
- Honest caveats in the pilot copy (`pilotMessages.json:14-16`) and the demo's English-only statements.
- The mobile design audit is blocking and clean (`mobile.yml:225-226`), and the web raw-colour check is in CI (`ci.yml:301-304`); both are ratchets that should only grow.
- The claims gate's withdrawn patterns are clean in gate3 today.

## 6. Target and migration order

Target: one token source (`packages/design-tokens/tokens.json`, emitting CSS variables for web, `NATIVE_TOKENS` for mobile, and a small constants module for email and PDF renderers) and one set of shells built on the CX2-2 primitives and `packages/admin-ui`:

1. Public shell: one header and footer for every locale, `AivoLogo`, D1 canvas and ink, Inter, ink CTAs with one violet brand moment, global blue focus.
2. Access shell: the current `(auth)` shell, with the primary-action colour decided by the owner.
3. Adult workspace shell: `RoleAppShell` and `ParentShell` (`theme-workspace`), also used by assessment, family, onboarding adult steps and the adult workspace; admin consoles via `packages/admin-ui` under the D14 flags.
4. Learner shell: `LearnerShell` and `LearnerAppShell` with violet Start, Inter by default and the rounded option.
5. Document shells: email layout and PDF layout fed by the token constants, official logo, Inter with a fallback.

Retire: gate3 module palettes and fonts, approved-family CSS, `prelearner/preparation.css`, `adult-workspace/workspace.module.css`, `iep-canonical/tokens.ts`, the admin v2 raw hex, the `packages/brand` tokens and typed SVGs, the email and PDF constants.

Order:

1. Checks first (lead): add gate3 and the other public folders to the claims gate; add a Tailwind `focus` colour and a lint rule; extend the logo gate; add a repo-wide raw-colour ratchet. This stops new drift while the rest moves.
2. Claims (lead, owner): withdraw or rewrite `tutor-count` and `subject-count`; decide on the pilot figures; reconfirm stale records. Add a preview label to the demo immediately (Codex).
3. Marketing (Codex), after the owner approves a D12 marketing sample: public shell, subject-first copy in `messages`, D11 and D12 demo, deletion of approved-family and the redirected pages, performance budget.
4. Adult web outliers (Codex): assessment runner, `/family/[learnerId]/*`, adult workspace, prelearner, onboarding setup and official record.
5. Focus codemod across all web surfaces (Codex).
6. Mobile (Antigravity): register Inter, switch adult and sign-in primaries to ink, replace the typed heading in `Respondent.tsx`.
7. Email and PDF (Devin) from the token constants.
8. Remaining palettes (Codex): IEP canonical, learner raw hex and inline styles, admin v2 raw hex, `packages/brand`.

## 7. Open questions only the owner can answer

1. Will you approve a D12 marketing sample (official logo, subjects, Cloud Coach, ink CTAs) to replace `marketing.html`, `families.html` and `pricing.html` before CX3-3 starts? Should the public demo show the Cloud Coach and the product stage names?
2. Should `tutor-count` and `subject-count` be withdrawn before the 2026-12-16 release, or at CX3-3? Should `/tutors` and `/tutors/[slug]` redirect to a subjects page now?
3. May the 12-week pilot figures (47 learners, average mastery at week 1 and week 12) stay public, and if so, who owns a registry record for them?
4. Are the six "Parent in the Aivo pilot" quotes real and consented, with provenance? If not, may the approved-family code that holds them be deleted?
5. Is sign-in a brand moment that may keep a violet primary, or should it follow the adult ink rule?
6. Which display name is correct in emails, page titles and image `alt` text: "Aivo", "Aivo Learning" or "AIVO Learning"? (The code uses all three: `Shell.tsx:30,34`, `email-layout.ts:15`, `AccessAndLearner.tsx:40`.)
7. May adult emails keep the Cloud Coach mascot, and is the hosted `aivo-logo-purple.png` the pinned file? I could not verify the CDN copy.
8. What is the provenance of the photorealistic children images and the 3D robot tutor portraits in `public/gate3`, and should the robots be removed under D10 and D12?
