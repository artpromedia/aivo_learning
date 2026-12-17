# Brand sweep: public pages that are off the chosen direction

Read-only research, 2026-12-17. Repo read at worktree HEAD `9097713e0`. That is three commits ahead of `origin/claude/611-switch-on` (`d04e738c7`), and the only file under `apps/web` that differs is `components/learner/lesson-shell/LessonShellClient.tsx`, so every finding below also holds on `claude/611-switch-on`. Production (`https://aivolearning.com`) was checked with plain read-only `curl` requests. In the fetched HTML I matched the CSS-module class prefixes (`PublicSite_`, `PublicPages_`, `Institutions_`, `Pilot_`, `MarketingSurface_`), `data-marketing-surface` and `data-aivo-family-control`, and I confirmed the warm override rule in the shipped stylesheet `/_next/static/css/9a919d05d0bead5a.css`.

Scope: the brand and design sweep only. The learner "start a project" strings on the switched-on learner page are not covered here.

---

## (a) The chosen direction, and how a request reaches the old or the new page

### What the owner chose

| Rule | Source |
| --- | --- |
| **D1 visual system.** Cool white page, white cards, violet-tinted ink, one accent used sparingly, one type system. "Forest ink on cream is not the default." Inter. Adult primary action is ink `#28233F`; violet appears only for the brand and at most one other place per screen. Focus `#1649AD`. The template is not licensed. | `docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md:40-58` (owner's Gate A answer, lines 52-58) |
| **D11 official logo.** Use the official PNG assets. "Never substitute manually typed, reconstructed or AI-generated branding." | `DECISIONS.md:142-148` |
| **D15 one product.** "The marketing website is to match it as well." "The current visual system" is defined as D1, the D11 logo rule, the approved samples and the D14 parts. | `DECISIONS.md:259-261` |
| **D15 gate answers (2026-12-15).** Choice 6: "the public site samples approved as the basis". Choice 17: robot portraits removed from the public site. Choice 1: ink buttons. | `DECISIONS.md:316-318` |
| **The name.** B1.13 / choice 13: text says "Aivo Learning". | `DECISIONS.md:782` |
| **Public-site target.** "One public shell built on the tokens and primitives, replacing the gate3 and approved-family modules", for "every marketing, trust, legal and campaign page, in every locale". | `docs/agent-handoff/platform-redteam-2026-12-13/one-product/BRIEF.md:65` |
| **BRIEF §3.8.** One shell for every locale, with the official logo, the D1 page and ink, Inter, ink calls to action with one violet brand moment, and the blue focus ring. Claims come only from the registry, rendered the way `/trust/security` renders them. "Dead pages behind redirects are deleted." | `one-product/BRIEF.md:165-172` |
| **BRIEF §2 item 7, the problem as already recorded.** "The public site shows English visitors the retired warm look." | `one-product/BRIEF.md:46` |
| **How rebuilt pages ship.** "Rebuilt shells and pages are new files beside the current ones. With a flag off, nothing … changes. The current files are removed in the removal step, not rewritten in place." | `one-product/BRIEF.md:188` |
| **Tokens.** `root.access`: page `#F9F8FE`, ink `#28233F`, muted `#5D5671`, accent `#6331C8`, focus `#1649AD`, line `#E4E0EC`, surface `#FFFFFF`, soft `#F1F0F6`, card radius 20 px, field radius 14 px, button radius 16 px, shadow. | `packages/design-tokens/tokens.json:92`; generated `packages/design-tokens/src/generated/tokens.css:5-27` (`--access-*`) |
| **Colour placement.** At most two violet locations per view; underline, weight and shape for the other links; blue reserved for focus. | `design/tokens-reconciliation.md` ("Where color belongs") |
| **Approved public samples.** 12 files under `design/samples/2026-12-one-product/marketing/`: index, families, schools, special-education, subjects, tutors, homework, pricing, trust, preview, plus 2 portrait variants. Canvas `#F9F8FE`, white paper, inset `#F1F0F6`, line `#E4E0EC`, 3 px `#1649AD` focus, adult targets 44 px. | `design/samples/2026-12-one-product/README.md:34,47,64,92-105` |
| **Implementation of the direction.** `apps/web/src/components/public-site/*`. Shell: `PublicSite.tsx` and `PublicSite.module.css`, which use `var(--access-page)`, `--access-ink`, `--access-surface`, `--access-line`, `--access-focus`, `--access-soft`, `--access-shadow`, `--access-field-radius` and Inter. Page compositions: `Trust.tsx`, `Families.tsx`, `Schools.tsx`, `Subjects.tsx`, `Platform.tsx`, `Preview.tsx`/`PreviewPage.tsx`, `Experiences.tsx`, `PublicHome.tsx`. Each has a `*.module.css` and a `*.messages.json` in ten locales. | — |

What the new direction looks like in practice:
- Header and footer are white rounded cards with a hairline border on the cool `#F9F8FE` page. The official purple logo is an image.
- Text is Inter in ink `#28233F`, with muted `#5D5671` for secondary copy. Headings are 700 weight.
- The sign-in button is an ink fill with white text, and the focus ring is blue.
- Content sits in white panels or cards, start-aligned, with a max width of about 1216 px. One violet eyebrow or the selected item carries the brand.
- Claims are read through `readGovernedPublicClaim()`.

### What the owner saw on `/trust/ai-governance`

The page is a hybrid. The new `PublicSite` shell surrounds a Gate 3 body.
- **Body:** `app/(marketing)/trust/ai-governance/page.tsx` renders `<Trust page="ai" />` from `components/gate3/PublicPages.tsx:144`.
- **Styles:** `components/gate3/PublicPages.module.css`:
  - `.page`: colour `#143f35`, `"DM Sans"` body text and `text-align: center`.
  - `.intro`, `.cream` and `.hero`: background `#fffaf1`.
  - `.sage`: background `#e0eddb`.
  - `h1`–`h3`: Manrope 750, colour `#143f35`.
  - `em`: `italic Georgia` in `#6836aa`. This is the purple italic phrase "with learners?" in `PublicPages.tsx:64`.
  - Links: underlined `#6836aa`. This is "Try a sample lesson" at `PublicPages.tsx:205`.
- **Production HTML:** the classes are `PublicSite_header…` around `PublicPages_page`, `PublicPages_intro`, `PublicPages_cream` and `PublicPages_sage`.

### Routing: old page or new page

1. **The flag.** `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE` is read through `oneProductPublicSiteEnabled()` (`apps/web/src/lib/one-product/area-flags.ts`, server env, fails closed).
   - Base: `"false"` (`infra/k8s/web/base/feature-flags-configmap.yaml:129`).
   - Production: `"true"` (`infra/k8s/web/overlays/production/kustomization.yaml:59`).
   - Staging: `"true"` (`overlays/staging/kustomization.yaml:157`).
   - CI switch-on: `scripts/ci/switch-on/switches-on.env:15`.
   - Production is therefore on the new path.
2. **The flag only swaps the shell for a whole group.** `app/(marketing)/layout.tsx` renders `<PublicSite>{children}</PublicSite>` when the flag is on and the gate3 `<Shell>` when it is off. `app/(campaign)/layout.tsx` renders `<PublicSite campaign>`.
3. **Page bodies change only where the page itself branches on the flag.** 11 routes do (listed in the table below). Every other page renders its old body inside the new shell. This is the root cause of the ai-governance look.
4. **English-only gate3 branches.** Many unbranched pages also have an `if (locale === "en") return <gate3 component/>` branch. English visitors get the gate3 cream body, and other locales get a `MarketingSurface` or `InnerPage` body.
5. **`(approved-marketing)` is not the new direction.** The name suggests it is, but it is the earlier Gate 3 "approved family" site. The layout comment (`app/(approved-marketing)/layout.tsx`) says it holds the "five integrated approved family marketing pages". `parity-isolation.css` forces Manrope, and `components/marketing/approved-family/family-control.css` hard-codes `#fffaf1`, `#143f35` and `#6836aa`.
   - Only `/` and `/family-experiences` branch to `public-site` when the flag is on.
   - `/educators`, `/how-it-works`, `/pricing` and `/testimonials` are redirected in `apps/web/next.config.mjs` (lines 85, 97, 119 and 122).
6. **The token layer has already moved.** `--workspace-warm-canvas` resolves to `--family-editorial-paper`, then to `--access-page` (`tokens.css:284,611`). `--canvas` and `--ink` resolve to the D1 values. Components that use tokens are therefore cool already. The old look survives only where hex values, fonts or per-module variables are hard-coded.
7. **New finding: legacy pages are live under every locale prefix.**
   - The 27 `(marketing)` redirects, the 4 `(approved-marketing)` redirects and `/case-study` in `next.config.mjs:82-124` have unprefixed sources only.
   - `src/middleware.ts:318-336` rewrites `/<locale>/x` to `/x` after redirects have been evaluated, so the redirect never fires for `/es/…`, `/fr/…` and the other locales.
   - Production checks:
     - `/careers` returns 308 to `/about#careers`, but `/es/careers` and `/fr/careers` return 200 with `data-marketing-surface="editorial"`.
     - `/es/pricing`, `/es/educators`, `/es/how-it-works` and `/es/testimonials` return 200 and render the complete old approved-family site, with its own `<header class="sitehead">`, `data-aivo-family-control` and no `PublicSite` shell at all.
     - `/es/case-study` returns 200 with the old token-era `SiteHeader`.
   - The sitemap publishes hreflang alternates in every locale for the live routes (`app/sitemap.ts`), so visitors switching language reach these too.

### Old-style markers used in the sweep

| ID | Marker | Where it is defined |
| --- | --- | --- |
| M1 | Hard-coded warm hex: `#fffaf1` (cream), `#143f35` (forest ink), `#e0eddb` / `#d9e9d5` (sage band), `#6836aa` (old violet), `#425c52` (green muted), `#cad9ca` / `#ced6c9` (green line), `#e9dcfa` (lavender) | `components/gate3/*.module.css`; `components/marketing/inner-pages/MarketingSurface.module.css:293-312`; `components/marketing/approved-family/family-control.css`; `components/gate3/Shell.module.css:15-20,259-285` |
| M2 | Old fonts: Manrope for headings, `"DM Sans"` for body text, Georgia italic `em` accents; `@font-face` `/gate3/manrope.woff2` and `/gate3/dm-sans.woff2` | `gate3/Shell.module.css:1-14`, `PublicPages.module.css`, `Institutions.module.css:21,118,314`, `Platform.module.css:64,578`, `Pilot.module.css:24`, `Family.module.css:9-10,39`, `MarketingSurface.module.css:298-299`, `app/(approved-marketing)/parity-isolation.css` |
| M3 | Old section components: `gate3/PublicPages` (`Trust`, `Legal`, `About`), `gate3/Institutions`, `gate3/Platform`, `gate3/Pilot`, `gate3/Family`, `gate3/Shell`, `marketing/approved-family/ApprovedMarketingPage`, and `MarketingSurface` (whose `[data-marketing-surface]` block re-imposes cream, Manrope, DM Sans and `#6836aa` on the first section of the `editorial`, `journey`, `legal` and `form` variants) | as listed |
| M4 | Old layout traits: centred prose (`text-align:center`), italic Georgia accent phrase, underlined violet text link as the CTA, asymmetric image radius `6px 76px 6px 40px` with a lavender offset shadow, violet pill buttons | `PublicPages.module.css`, `MarketingSurface.module.css:308-312` |
| M5 | Token-era legacy, milder: the palette resolves to D1 but the page uses old templates (`marketing/inner/InnerPage.tsx`, `gtm/GtmSubPage.tsx`, `inner/LegalDocumentPage.tsx`, `inner/PlatformFeaturePage.tsx`, `landing/*`). Traits: violet focus `focus-visible:outline-action` / `ring-primary` (D1 wants blue), violet `text-action` links and eyebrows, violet-filled `bg-action` CTAs (D1 wants ink), and inline hex such as `bg-[#FBFAFE]` and `bg-[#F4F1FB]` on `/privacy` | as listed |

---

## (b) Route table

Legend:
- **Redesigned** = the production body is a `components/public-site/*` composition.
- **Tier A** = hard warm look like ai-governance (M1–M4).
- **Tier B** = token-era legacy template (M5).
- **Locale-only** = redirected in English but live under `/<locale>/…`.

### Redesigned (11 routes; flag-branched page bodies, confirmed in production)

| Route | File | Redesigned? | Notes |
| --- | --- | --- | --- |
| `/` | `app/(approved-marketing)/page.tsx` | Yes, `PublicHome` | — |
| `/families` | `app/(marketing)/families/page.tsx` | Yes, `public-site/Families` | Small leak: `Families.tsx:10` uses gate3 `Questions` (`gate3/familyInteractive`). Its `.questions` rule in `Family.module.css:156` reads `var(--line)`, which is defined only inside gate3 `.root`; production HTML shows `Family_questions__…` |
| `/families/pricing` | `…/families/pricing/page.tsx` | Yes, `FamiliesPricing` | — |
| `/family-experiences` | `app/(approved-marketing)/family-experiences/page.tsx` | Yes, `Experiences` | Uses gate3 `ParentAccounts` in its localized, uncoloured mode |
| `/institutions/schools-districts` | `…/schools-districts/page.tsx` | Yes, `SchoolPage` | — |
| `/institutions/special-education` | `…/special-education/page.tsx` | Yes, `SchoolPage` | — |
| `/platform` | `…/platform/page.tsx` | Yes, `PlatformOverview` | — |
| `/platform/tour` | `…/platform/tour/page.tsx` | Yes, `renderPreview` | — |
| `/tutors` | `…/tutors/page.tsx` | Yes, `Subjects` | — |
| `/tutors/[slug]` | `…/tutors/[slug]/page.tsx` | Yes, `Subjects` | — |
| `/trust` | `…/trust/page.tsx` | Yes, `TrustOverview` (when `LEGAL_PUBLICATION.trust` is published) | Falls back to gate3 `Trust page="home"`. Its directory links send visitors straight to the Tier A sub-pages below |

Shared parts of the new shell that are still off the direction:
- `components/i18n/LanguageSwitcher.tsx` (3 hits) uses `focus-visible:ring-primary/45`, a violet focus ring, and `border-[#ECE7F6]` in the `PublicSite` header on every page.

### Live in English and off the direction (27 routes)

| Route | File(s) | Redesigned? | Evidence of old style |
| --- | --- | --- | --- |
| `/trust/ai-governance` | `app/(marketing)/trust/ai-governance/page.tsx` → `gate3/PublicPages.tsx` `Trust page="ai"` | No, Tier A (all locales) | M1–M4: `.intro`/`.cream` `#fffaf1`, `.page` `#143f35`, centred, Manrope, Georgia italic `em` `#6836aa`, text-link CTA. Production: `PublicPages_intro`, `PublicPages_cream`, `PublicPages_sage` |
| `/trust/privacy-child-data` | `…/trust/privacy-child-data/page.tsx` → `Trust page="privacy"` | No, Tier A | Same module. Production: `PublicPages_*` |
| `/trust/subprocessors` | `…/trust/subprocessors/page.tsx` → `Trust page="providers"` | No, Tier A | Same module, plus the `Providers` details list with `#cad9ca` rules |
| `/legal` | `…/legal/page.tsx` → `gate3/PublicPages.tsx` `Legal()` | No, Tier A | Same module. Production: `PublicPages_*` (also `/es/legal`) |
| `/about` | `…/about/page.tsx`. English: `PublicPages` `About()`; other locales: `MarketingSurface variant="editorial"` | No, Tier A in both | English: `.hero` cream, `.sage` band, image radius `6px 76px 6px 40px` with `#e9dcfa` shadow, violet pill. Locales: `MarketingSurface` warm block (cream first section, Manrope, DM Sans). Also 4 hex in `page.tsx` |
| `/trust/evidence` | `…/trust/evidence/page.tsx` → `InnerPage` + `gate3/Pilot evidenceOnly` | No, Tier A | `Pilot.module.css`: `--pilot-ink #143f35`, `--pilot-brand #6836aa`, Manrope, `#fffaf1` (l.358). Production: `Pilot_*` |
| `/trust/security` | `…/trust/security/page.tsx` → `InnerPage` + `LegalDocumentPage embedded` + `GovernedClaim` | No, Tier B | `focus-visible:outline-action` (violet focus), `text-action` links. Claims pattern is right (BRIEF §3.8) |
| `/trust/accessibility` | `…/trust/accessibility/page.tsx` → `InnerPage` + `LegalDocumentPage` + `StatusChip` | No, Tier B | Same as `/trust/security` |
| `/privacy`, `/terms` | `…/privacy/page.tsx`, `…/terms/page.tsx` → `marketing/inner/LegalDocumentPage.tsx` | No, Tier B | Production: 54× `bg-[#FBFAFE]`, 10× `bg-[#F4F1FB]`, 31× `outline-action`, violet `text-action` |
| `/cookie`, `/coppa`, `/ferpa`, `/delete-account` | `…/{cookie,coppa,ferpa,delete-account}/page.tsx` → `MarketingSurface variant="legal"` + `marketing/LegalPage.tsx` | No, Tier A | Production `data-marketing-surface="legal"`. Shipped CSS: `[data-marketing-surface]{--marketing-soft:#e0eddb;--action-bg:#6836aa;--font-display:Manrope…}` and `…first-of-type{background:#fffaf1;color:#143f35}` |
| `/contact` | `…/contact/page.tsx` → `MarketingSurface variant="form"` + `ContactForm` | No, Tier A | Same block (cream first section) |
| `/blog` | `…/blog/page.tsx` → `MarketingSurface variant="editorial"` | No, Tier A | Same block; 1 hex |
| `/blog/[slug]` | `…/blog/[slug]/page.tsx` → `MarketingSurface variant="article"` | No, Tier A (fonts and violet, no cream) | Manrope, DM Sans, `#6836aa` from the block; 1 hex |
| `/partners` | `…/partners/page.tsx`. English: `gate3/Institutions`; other locales: `InnerPage` | No. English Tier A; locales Tier B | `Institutions.module.css:2-6` (`--ink #143f35`, `--paper #fffaf1`, `--violet #6836aa`), Manrope l.21, Georgia l.118/314. Production: `Institutions_*` |
| `/partners/enquiry` | `…/partners/enquiry/page.tsx`. English: `gate3/Institutions`; other locales: `InnerPage` + `IntakeForm` | No. English Tier A; locales Tier B | Same |
| `/institutions/discovery` | `…/institutions/discovery/page.tsx`. English: `gate3/Institutions`; other locales: `MarketingSurface journey` + `GtmSubPage` + `IntakeForm` | No, Tier A in both | Same, plus the `MarketingSurface` block |
| `/aivo-pad` | `…/aivo-pad/page.tsx`. English: `gate3/Platform path="/aivo-pad"`; other locales: `MarketingSurface variant="product"` + `marketing/pad/*` | No, Tier A | `Platform.module.css` Georgia l.64/578, `#e9dcfa`. `page.tsx` has 31 hex; `pad/*` has 113 hex (some may be device-finish swatches, see Q3) |
| `/aivo-pad/reserve`, `/aivo-pad/thank-you` | `…/aivo-pad/{reserve,thank-you}/page.tsx` → `MarketingSurface variant="form"` + `PadReserveFlow` (38 hex) / `PadThankYou` (16 hex) | No, Tier A | Warm block plus raw hex |
| `/families/get-started`, `/families/recover`, `/families/welcome-back` | `…/families/{get-started,recover,welcome-back}/page.tsx` → `MarketingSurface variant="journey"` + `GtmSubPage` / `GetStartedJourney` / `primitives/Cta` | No, Tier A | Warm block (cream first section, Manrope); centred hero (`MarketingSurface.module.css:308-310`) |
| `/start` (campaign) | `app/(campaign)/start/page.tsx` → `landing/StartHero`, `JourneyStrip`, `FreeVsPaid`, `StartBand` inside `PublicSite campaign` | No, Tier B | `bg-[var(--workspace-warm-canvas)]` / `--workspace-warm-panel` (now resolve cool), violet `!bg-action` filled CTAs, `focus-visible:outline-action`; no approved campaign sample |

### Redirected in English but live under `/<locale>/` (32 routes)

The English redirect targets are in `next.config.mjs:82-124`. Production 200s checked under `/es` for 14 of them; the rest share the same mechanism.

| Route (English redirect target) | File | Redesigned? | Evidence |
| --- | --- | --- | --- |
| `/pricing`, `/educators`, `/how-it-works`, `/testimonials` (to `/families/pricing`, `/institutions/schools-districts`, `/platform/tour`, `/family-experiences`) | `app/(approved-marketing)/{pricing,educators,how-it-works,testimonials}/page.tsx` → `marketing/approved-family/ApprovedMarketingPage` | No, **full old site** | Production `/es/pricing` etc.: `data-aivo-family-control`, `<header class="sitehead">`, no `PublicSite` shell. `family-control.css` holds M1. Six unverified parent quotes (BRIEF MT-8) |
| `/case-study` (to `/family-experiences`) | `app/case-study/page.tsx` → `marketing/nav/SiteHeader`, `SiteFooter`, `FamilyExperiencesView` | No, old shell | Production `/es/case-study`: old sticky `SiteHeader`, no `PublicSite` |
| `/accessibility` | `(marketing)/accessibility/page.tsx` → `MarketingSurface legal` + `LegalPage` | No, Tier A | Production `/es/accessibility`: `surface=legal` |
| `/careers` | `(marketing)/careers/page.tsx` → `MarketingSurface editorial` | No, Tier A | Production `/es/careers`, `/fr/careers`: `surface=editorial`; `bg-teal-600` CTA |
| `/families/homeschool`, `/families/iep-support` | `(marketing)/families/{homeschool,iep-support}/page.tsx` → `MarketingSurface journey` + `GtmSubPage` | No, Tier A | Production `/es/families/homeschool`: `surface=journey` |
| `/institutions/implementation` | `(marketing)/institutions/implementation/page.tsx` → `MarketingSurface journey` | No, Tier A | Production: `surface=journey` |
| `/features`, `/focus`, `/functioning-levels` | `(marketing)/{features,focus,functioning-levels}/page.tsx` → `MarketingSurface solution` + `marketing/PlatformPage` | No, Tier A (fonts and violet) | Production `/es/features`, `/es/functioning-levels`: `surface=solution` |
| `/for-districts`, `/for-families`, `/for-iep-integration`, `/for-schools`, `/for-special-education` | `(marketing)/for-*/page.tsx` → `MarketingSurface solution` + `marketing/AudiencePage` | No, Tier A (fonts and violet) | Production `/es/for-schools`, `/es/for-families`: `surface=solution` |
| `/institutions` | `(marketing)/institutions/page.tsx` → `GtmSubPage` | No, Tier B | Production `/es/institutions`: 200, `PublicSite` + token template |
| `/institutions/pilots`, `/institutions/providers` | `(marketing)/institutions/{pilots,providers}/page.tsx` → `InnerPage` | No, Tier B | Production `/es/institutions/pilots`: 200 |
| `/partners/foundations`, `/partners/government`, `/partners/referral`, `/partners/research` | `(marketing)/partners/*/page.tsx` → `InnerPage` | No, Tier B | Production `/es/partners/research`: 200 |
| `/platform/iep-support`, `/platform/insights`, `/platform/learner-profile`, `/platform/teams` | `(marketing)/platform/*/page.tsx` → `InnerPage` | No, Tier B | Production `/es/platform/insights`, `/es/platform/teams`: 200 |
| `/why-aivo` | `(marketing)/why-aivo/page.tsx` → `InnerPage` | No, Tier B | Production `/es/why-aivo`: 200 |
| `/security` | `(marketing)/security/page.tsx` → `LegalDocumentPage` | No, Tier B | Production `/es/security`: 200 |
| `/virtual-brain` | `(marketing)/virtual-brain/page.tsx` → `PlatformFeaturePage` | No, Tier B | Production `/es/virtual-brain`: 200 |

Not counted: `app/legal/{privacy,terms,coppa,ferpa}/page.tsx` are `redirect()` aliases (`/es/legal/privacy` returns 307). `apps/mobile/src/marketing/approved-family/` (`theme.js`: `paper #FFFAF1`, `ink #143F35`, `serif: Georgia`) is the same old look, but nothing in `apps/mobile` imports it, so it is dead code.

### Counts

| | Count |
| --- | ---: |
| Public marketing page files: 63 in `(marketing)` + `(campaign)`, 6 in `(approved-marketing)`, 1 in `app/case-study` | 70 |
| Redesigned | 11 |
| Live in English and off the direction | 27 (22 Tier A, 5 Tier B) |
| Redirected in English but live under a locale prefix, all off the direction | 32 (4 full old approved-family site, 1 old `SiteHeader`, 13 `MarketingSurface` warm, 14 token-era templates) |
| Partial leaks inside redesigned pages: gate3 `Questions` on `/families`; violet focus in the shared `LanguageSwitcher` | 2 |

---

## (c) Fixing prompts

### Rules for every prompt below (already written into each prompt)

- Base: `git fetch origin && git switch -c <agent>/611-brand-<slug> origin/claude/611-switch-on`.
- Push only to that branch: `git push -u origin <agent>/611-brand-<slug>`. Never push to `claude/*`, `main`, `release/*`, the integration branch or any tag, and never force-push.
- No pull request of any kind. No GitHub Actions: do not dispatch, re-run or edit workflows. When done, report to the lead, Claude Code: branch, last SHA, files, commands run and results, and anything unverified.
- Follow BRIEF §4 rule 2 (`one-product/BRIEF.md:188`). Add new files under `apps/web/src/components/public-site/`, branch on `oneProductPublicSiteEnabled()` in the page, and leave the old body as the flag-off path. Delete nothing from `components/gate3` or `components/marketing`.
- Make no copy changes. Move existing strings verbatim. Do not translate or reword them, and do not add claims. Read claims only through `readGovernedPublicClaim()` (`lib/marketing/public-site-reads.ts`).
- Lead-only, do not touch: flags or K8s overlays, workflows, visual baselines, `scripts/ci/*` coverage lists, the claims registry, `DECISIONS.md`.
- Use only `--access-*` tokens (`packages/design-tokens/src/generated/tokens.css:5-27`) and the `PublicSite.module.css` primitives. No hex literals, no Manrope, DM Sans or Georgia, no `text-align:center` prose blocks. Use ink actions (`background: var(--access-ink)`), the blue focus ring (`outline: 3px solid var(--access-focus)`) and Inter (`var(--font-inter, Inter)`), with violet `var(--access-accent)` at most once per view for the eyebrow. Use the official logo only from the existing `PublicSite` header.
- Before pushing, run from `apps/web`: `pnpm exec vitest run <your tests> src/components/public-site`, then `pnpm exec tsc --noEmit -p .`. From the repo root, run `node scripts/ci/check-design-ratchets.mjs` (if a count fell, run `--lower` and commit the lowered ledger), `node scripts/check-language-surface-copy.mjs` (lower with `--update-ratchet` if gate3 fell), `node scripts/i18n-audit.mjs` and `node scripts/ci/check-official-logo.mjs`.

---

### Prompt 0: Stop-gap (one small CSS change, ships the biggest visible win first). Suggested: Codex

```
Repo: aivo_learning. Branch from origin/claude/611-switch-on:
  git fetch origin && git switch -c codex/611-brand-stopgap origin/claude/611-switch-on
Push only to codex/611-brand-stopgap. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code) with the branch, last SHA and test output.

Problem. With AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE on (production), every page wrapped in
apps/web/src/components/marketing/inner-pages/MarketingSurface.tsx still gets the retired
Gate 3 warm look from the block at apps/web/src/components/marketing/inner-pages/MarketingSurface.module.css:293-312.
That block sets --action-bg:#6836aa, --marketing-soft:#e0eddb, --marketing-muted:#425c52,
--marketing-line:#ced6c9, Manrope and DM Sans, paints the first section #fffaf1 / #143f35, and
centres the hero. It affects /contact, /blog, /blog/[slug], /cookie, /coppa, /ferpa,
/delete-account, /families/get-started, /families/recover, /families/welcome-back,
/aivo-pad/reserve, /aivo-pad/thank-you, and the locale versions of /about, /institutions/discovery,
/aivo-pad, /careers, /features, /focus, /functioning-levels, /for-*, /accessibility,
/families/homeschool, /families/iep-support and /institutions/implementation.
The token layer already resolves --canvas, --ink and --font-display to the D1 values (cool page #F9F8FE,
ink #28233F, Inter: packages/design-tokens/src/generated/tokens.css). The block above overrides them.

Change.
1. Scope lines 293-312 to the old shell only. The old shell root is
   apps/web/src/components/gate3/Shell.tsx:23 (<div className={s.shell} data-gate3="">), and the new
   shell root is apps/web/src/components/public-site/PublicSite.tsx (data-public-site="").
   Prefix every selector in that block with :global([data-gate3]) so it no longer matches under
   [data-public-site]. With the flag off, nothing changes.
2. Under :global([data-public-site]) .page, set the focus ring to D1 blue:
   outline: 3px solid var(--access-focus); outline-offset: 3px (the rule at lines 30-34 uses --action-bg, which is violet).
3. Do not touch any copy, component or other file.

Tests (add apps/web/src/components/marketing/inner-pages/MarketingSurface.scope.test.ts):
- Read MarketingSurface.module.css as text. Assert that every rule containing #fffaf1, #143f35, #e0eddb,
  #6836aa, #425c52, #ced6c9, Manrope or "DM Sans" has a selector that starts with :global([data-gate3]).
- Assert that the file has a [data-public-site] rule that uses var(--access-focus).
Run: cd apps/web && pnpm exec vitest run MarketingSurface.scope && pnpm exec tsc --noEmit -p .
Then from root: node scripts/ci/check-design-ratchets.mjs (run --lower if the count fell, and commit the ledger).
In your report, list each route above and say you did not open them in a browser if you did not.
```

### Prompt 1: Trust sub-pages and the legal hub, the pages the owner flagged. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-trust origin/claude/611-switch-on
Push only to codex/611-brand-trust. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

Direction (do not invent beyond this). D1 in docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md:40-58:
cool page, white cards, violet-tinted ink, ink adult actions, violet at most one place besides the
logo, blue focus, Inter. D15 (DECISIONS.md:259-261, choice 6 at :318): the public site matches the
approved samples in design/samples/2026-12-one-product/marketing/ (trust.html is the trust reference).
BRIEF one-product/BRIEF.md:65 and :165-172: one public shell for every public page, replacing gate3.
The implemented reference is apps/web/src/components/public-site/Trust.tsx + Trust.module.css
(TrustOverview, used by /trust).

Problem. These routes render the Gate 3 body apps/web/src/components/gate3/PublicPages.tsx inside
the new PublicSite shell: cream #fffaf1, sage #e0eddb, forest #143f35, Manrope, centred text, Georgia
italic violet <em>, underlined text-link CTA (PublicPages.module.css).
  /trust/ai-governance      app/(marketing)/trust/ai-governance/page.tsx       -> <Trust page="ai" />
  /trust/privacy-child-data app/(marketing)/trust/privacy-child-data/page.tsx  -> <Trust page="privacy" />
  /trust/subprocessors      app/(marketing)/trust/subprocessors/page.tsx       -> <Trust page="providers" />
  /legal                    app/(marketing)/legal/page.tsx                     -> <Legal />
  /trust (fallback when LEGAL_PUBLICATION.trust is not published)              -> <Trust page="home" />

Build.
1. New apps/web/src/components/public-site/TrustPages.tsx + TrustPages.module.css. Export
   TrustAiGovernance, TrustChildData, TrustProviders, LegalHub and TrustUnavailable. Compose them from
   the existing Trust.module.css classes (intro, panel, directory, contacts) or an extension of them.
   Everything is start-aligned. The page heading is a plain h1 with no italic accent span: drop the
   <em> styling and keep the words. The eyebrow ("AI governance", "Trust Center", "Privacy and child data") uses
   var(--access-accent) as the one violet moment. Text links are underlined ink. "Try a sample lesson",
   "Read the privacy policy" and "Inside the pilot" become a link styled like Trust.module.css .primary
   (ink fill) or a plain underlined ink link, matching trust.html.
   The provider list (PublicPages.tsx:8-44 data and its <Providers/>) becomes a white card table with
   --access-line rules. The legal list becomes the same directory pattern as TrustOverview's nav.
2. Copy: move the English strings from PublicPages.tsx VERBATIM. The model text must come from
   readGovernedPublicClaim("model-disclosure") (lib/marketing/public-site-reads.ts) and be rendered with
   lang="en" dir="ltr" like Trust.tsx's <Claim>. Do not keep the hard-coded duplicate at
   PublicPages.tsx:46. If the registry read is unavailable, show what TrustOverview shows. The other
   strings are English-only today. Keep them English and wrap them in lang="en" dir="ltr" for non-en
   locales. Do NOT machine-translate, and list "translations for TrustPages" as an open item for the lead.
   Keep LEGAL_PUBLICATION gating exactly as in PublicPages.tsx (status checks, lastUpdated, and the
   security/accessibility links to /trust/<key>#statement). Keep ReopenConsentButton on /legal.
   Keep every id anchor that other pages link to: #ai-governance, #your-controls, #subprocessors,
   #assurance, #research, #reliability, #contact, #dpa.
   Links use localePath(locale, href) as Trust.tsx does.
3. In each page.tsx above, branch: oneProductPublicSiteEnabled() ? <new component locale=…/> : <old gate3 call>.
   Keep generateMetadata as is (gtmMetadata / legalPageMetadata). In app/(marketing)/trust/page.tsx,
   render TrustUnavailable instead of gate3 Trust when the flag is on and the trust publication is not published.
4. Do not edit gate3/PublicPages.tsx or its CSS (it stays the flag-off path). Do not delete anything.

Tests.
- apps/web/src/components/public-site/TrustPages.test.tsx. Follow the pattern of Trust.test.tsx and
  PublicSite.test.tsx (mock area-flags, next-intl/server, next/link). For each of the 4 pages plus
  the fallback, flag on, locales en/es/ar:
  * the markup has no element with a class from gate3 PublicPages.module.css and no data-gate3;
  * the model-disclosure registry text appears in full on ai-governance and subprocessors (keep
    gate3/PublicPages.disclosure.test.tsx passing too);
  * dir="rtl" on the page root for ar, while the English blocks carry lang="en" dir="ltr";
  * every anchor id listed above exists.
- A static CSS test: TrustPages.module.css contains no #hex, no Manrope, no "DM Sans", no Georgia,
  no "text-align: center" on p, and uses var(--access-focus) for :focus-visible.
- Flag off: the gate3 output is unchanged (snapshot the class names, not the copy).
Run: cd apps/web && pnpm exec vitest run TrustPages PublicPages.disclosure Trust.test PublicSite.test && pnpm exec tsc --noEmit -p .
Root: node scripts/ci/check-design-ratchets.mjs; node scripts/check-language-surface-copy.mjs; node scripts/i18n-audit.mjs.
Report to the lead with the branch, SHA, the test output, and any string you could not place.
```

### Prompt 2: Pilot evidence, security and accessibility statements. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-trust-statements origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

Direction: as in DECISIONS.md:40-58 (D1) and one-product/BRIEF.md:165-172. Reference composition:
apps/web/src/components/public-site/Trust.tsx and Experiences.tsx (PilotSummary is already the
approved rendering of the pilot figures via the pilot-summary registry record).

Problem.
- /trust/evidence: app/(marketing)/trust/evidence/page.tsx renders InnerPage + gate3 <Pilot evidenceOnly/>
  (components/gate3/Pilot.module.css: --pilot-ink #143f35, --pilot-brand #6836aa, Manrope, #fffaf1).
- /trust/security and /trust/accessibility: InnerPage + LegalDocumentPage embedded
  (components/marketing/inner/InnerPage.tsx, inner/LegalDocumentPage.tsx). The palette resolves to D1,
  but violet focus (focus-visible:outline-action), violet text-action links and the old template remain.
  /trust/security's GovernedClaim pattern is correct and must be kept (BRIEF §3.8).

Build.
1. New public-site/TrustStatement.tsx (+ .module.css): a page frame with an intro panel, an optional rows
   block and a statement block, start-aligned on white cards, using the --access-* tokens and ink actions.
   It renders the existing children: AssuranceRows/GovernedClaim (security), AcrRow/StatusChip
   (accessibility), EvidenceRows (evidence). Keep their copy and data untouched.
2. /trust/evidence with the flag on: render PilotSummary from public-site/Experiences.tsx in place of
   gate3 Pilot, then the page's existing EvidenceRows. If PilotSummary lacks something that Pilot
   evidenceOnly shows (caveats, the 47-learner source, modeled/simulated labels), STOP and report.
   The owner requires the caveats to stay (DECISIONS.md D15, "oh those caveats should remain").
3. Give LegalDocumentPage an appearance="public" prop (default unchanged). With it, drop the
   bg-[#FBFAFE] / bg-[#F4F1FB] literals and the outline-action/ring-primary focus classes in favour of
   tokens (bg-canvas/bg-card, the global blue focus). Use it only from the flag-on branches.
4. Branch each page on oneProductPublicSiteEnabled(). The flag-off output stays the same.

Tests.
- public-site/TrustStatement.test.tsx: flag on, en/es/ar, for the 3 routes: no data-gate3 and no
  Pilot.module class; the pilot caveat strings and data-claim-id (non-production) present on evidence;
  the GovernedClaim output present on security; zero class tokens matching
  /focus(-visible)?:(ring|outline)-(primary|action|violet|purple|brand)/ and zero /\[#[0-9a-f]{3,8}\]/i in the markup.
- LegalDocumentPage: a unit test that appearance="public" removes the hex classes and that the default is unchanged.
Run vitest for these files, tsc, then node scripts/ci/check-design-ratchets.mjs (lower if fallen).
```

### Prompt 3: Legal documents. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-legal origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

Direction: D1 (DECISIONS.md:40-58); BRIEF one-product/BRIEF.md:65 ("every marketing, trust, legal and
campaign page"). There is no approved sample for a policy document. Use the trust sample
(design/samples/2026-12-one-product/marketing/trust.html) for the frame and keep the document body
as a readable single column. If you think a different layout is needed, ask the lead before building it.

Problem.
- /cookie, /coppa, /ferpa, /delete-account (and /es/accessibility): app/(marketing)/<route>/page.tsx →
  <MarketingSurface variant="legal"><LegalPage …/></MarketingSurface>. The warm block in
  MarketingSurface.module.css:293-312 paints the first section #fffaf1 and #143f35 and sets
  Manrope/DM Sans/#6836aa. Verified on production (data-marketing-surface="legal").
- /privacy, /terms (and /es/security): LegalDocumentPage. Tokens are mostly D1, but there are hex literals
  bg-[#FBFAFE] and bg-[#F4F1FB] and violet focus.

Build.
1. New public-site/LegalDocument.tsx (+ .module.css): an intro card (eyebrow, h1, lastUpdated from
   LEGAL_PUBLICATION, the "on this page" nav) and an article body on a white card. --access-* tokens,
   Inter, ink links underlined, blue focus, print styles (keep what MarketingSurface.module.css:288-290 does for print).
2. Render the existing LegalPage / LegalDocumentPage content inside it under the flag
   (appearance="public" prop or a content-only export). Do not change any policy text, heading order,
   anchor id or LEGAL_PUBLICATION gating.
3. Branch each of the 6 page.tsx files (and app/(marketing)/accessibility/page.tsx, security/page.tsx)
   on oneProductPublicSiteEnabled(). The flag-off output stays the same.

Tests: public-site/LegalDocument.test.tsx. For each route, flag on, en and ar: no data-marketing-surface,
no data-gate3, no hex in class names, no violet focus utilities; every heading id that existed before
still exists (snapshot the list of ids, not the text); the lastUpdated string renders. Flag off: unchanged.
Run vitest, tsc, node scripts/ci/check-design-ratchets.mjs, node scripts/i18n-audit.mjs.
```

### Prompt 4: Company, blog, contact and Aivo Pad pages. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-company origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

Direction: D1 (DECISIONS.md:40-58), D15 (DECISIONS.md:259-261, :316-318), BRIEF §3.8
(one-product/BRIEF.md:165-172). Shell and primitives: apps/web/src/components/public-site/PublicSite.tsx
and PublicSite.module.css (.hero, .tile, .actions .action). Closest approved samples:
design/samples/2026-12-one-product/marketing/index.html and families.html.
There is NO approved sample for /about, /contact, /blog, /careers or /aivo-pad. Build them from those
primitives only, and list each one as "built without a sample" in your report so the owner can review it.

Routes and today's bodies.
  /about          app/(marketing)/about/page.tsx. English: gate3/PublicPages About() (cream hero, sage band,
                  image radius 6px 76px 6px 40px, #e9dcfa shadow, Georgia em). Other locales: MarketingSurface editorial.
  /contact        app/(marketing)/contact/page.tsx. MarketingSurface form + marketing/ContactForm
  /blog           app/(marketing)/blog/page.tsx. MarketingSurface editorial
  /blog/[slug]    app/(marketing)/blog/[slug]/page.tsx. MarketingSurface article
  /aivo-pad       app/(marketing)/aivo-pad/page.tsx. English: gate3/Platform path="/aivo-pad". Other locales:
                  MarketingSurface product + components/marketing/pad/* (113 hex literals across pad/*)
  /aivo-pad/reserve, /aivo-pad/thank-you. MarketingSurface form + pad/PadReserveFlow (38 hex), PadThankYou (16 hex)

Build.
1. One new public-site component per family: PublicAbout, PublicContact, PublicBlog (index and article)
   and PublicPad (overview, reserve and thank-you frame). Same content, same data reads, same forms and the
   same analytics events (do not rename data-cta, data-testid or event names). The about page's English
   copy comes from PublicPages.tsx About() verbatim. The other locales keep their current next-intl keys.
   Use a single content source per page if possible. If English and other locales differ today, keep both
   sources as-is and report it.
2. Ink filled actions, one violet moment per view, blue focus, Inter, white cards on the --access-page,
   start-aligned. Photos from apps/web/public/gate3 may stay (owner: "We own the rights to the photos").
   Drop the asymmetric radius and lavender shadow; use --access-card-radius.
3. Aivo Pad: replace the interface hex values with tokens. If a hex is a device-finish swatch (product
   colour shown to the buyer), keep it, move it into a named constant, and list it for the owner (open
   question Q3). Do not change pricing, the reserve flow logic or Stripe calls.
4. Branch each page.tsx on oneProductPublicSiteEnabled(). The flag-off output stays the same. Delete nothing.

Tests: public-site/<Component>.test.tsx for each: flag on, en/es/ar render without data-gate3,
data-marketing-surface or gate3 class names; no class token matching /\[#[0-9a-f]{3,8}\]/i outside the
named pad-swatch constant; ContactForm and PadReserveFlow still render their fields (query by role);
the blog article keeps its JSON-LD. Flag off unchanged.
Run vitest, tsc, node scripts/ci/check-design-ratchets.mjs (lower ledger), node scripts/check-language-surface-copy.mjs.
```

### Prompt 5: Partners and the institutions discovery and enquiry pages. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-partners origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

Direction: D1, D15, BRIEF §3.8 as cited above. The closest implemented page is
apps/web/src/components/public-site/Schools.tsx + Schools.module.css + SchoolsQuestions.tsx
(sample: design/samples/2026-12-one-product/marketing/schools.html).

Routes.
  /partners                app/(marketing)/partners/page.tsx. English: gate3/Institutions; locales: InnerPage + RoleGrid
  /partners/enquiry        app/(marketing)/partners/enquiry/page.tsx. English: gate3/Institutions; locales: InnerPage + EnquiryBand + IntakeForm
  /institutions/discovery  app/(marketing)/institutions/discovery/page.tsx. English: gate3/Institutions; locales: MarketingSurface journey + GtmSubPage + PrepareBand + IntakeForm
gate3/Institutions.module.css: --ink #143f35, --paper #fffaf1, --violet #6836aa, Manrope (l.21), Georgia (l.118, l.314).

Build public-site/Partners.tsx and public-site/Discovery.tsx using the Schools.tsx structure and the
existing content sources (components/gate3/institutionsContent.ts for English; the next-intl namespaces
for the other locales). Copy stays verbatim. components/marketing/intake/IntakeForm stays the form, with
its submit endpoint, fields, consent text and analytics unchanged; restyle it only through a wrapper
class. Branch each page.tsx on oneProductPublicSiteEnabled(). The flag-off output stays the same.

Tests: public-site/Partners.test.tsx and Discovery.test.tsx, flag on, en/es/ar: no data-gate3, no
Institutions.module classes, no data-marketing-surface; IntakeForm fields present by label; anchors
#providers, #foundations, #government, #referral, #research still exist on /partners (next.config.mjs
redirects /partners/* to them). Flag off unchanged. Run vitest, tsc, design ratchets, i18n audit.
```

### Prompt 6: Family account-entry pages and the `/start` campaign. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-family-entry origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

Direction: D1 and D15 as cited; BRIEF §3.8 "ink calls to action with one violet brand moment".
Reference: public-site/Families.tsx + Families.module.css (sample marketing/families.html).

Routes.
  /families/get-started    MarketingSurface journey + GtmSubPage + get-started/GetStartedJourney
  /families/recover        MarketingSurface journey + primitives/Cta
  /families/welcome-back   MarketingSurface journey + primitives/Cta
  /start (campaign)        app/(campaign)/start/page.tsx: landing/StartHero, JourneyStrip, FreeVsPaid, StartBand
                           inside <PublicSite campaign>. Today: bg-[var(--workspace-warm-canvas)] and
                           --workspace-warm-panel (legacy names, now resolving cool), violet !bg-action filled
                           CTAs, focus-visible:outline-action.

Build public-site/FamilyEntry.tsx for the three /families pages (frame only; GetStartedJourney logic,
links to the app host, the plan query parameters and analytics stay unchanged). For /start, replace the
legacy var names with --access-page / --access-soft, give the CTAs the ink action (keep CampaignCta's
analytics "from" values), and use the global blue focus. Whether the campaign's main CTA may stay violet
is open question Q2: build ink, and leave a one-line constant so the lead can flip it.
Branch each page on oneProductPublicSiteEnabled() (for /start, branch inside the page; the layout already branches).

Tests: FamilyEntry.test.tsx and an update to the existing /start tests: flag on, en/es/ar: no
data-marketing-surface; no --workspace-warm-* in class names; no violet focus utilities; CTA hrefs and
data attributes unchanged (snapshot hrefs). Run vitest, tsc, design ratchets.
```

### Prompt 7: Legacy pages live under locale prefixes (routing). Suggested: Devin, with the lead's approval before integration (this is a route change)

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c devin/611-locale-legacy-redirects origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code) and
say clearly that this changes routing, so the lead must approve it before it is integrated.

Problem (verified on production 2026-12-17). apps/web/next.config.mjs:82-124 redirects 32 legacy public
paths (e.g. /careers -> /about#careers, /pricing -> /families/pricing, /educators, /how-it-works,
/testimonials, /case-study, /features, /for-*, /platform/teams …) but only for unprefixed paths.
apps/web/src/middleware.ts:318-336 rewrites /<locale>/x to /x after Next has evaluated redirects, so
/es/careers, /fr/careers, /es/pricing, /es/educators, /es/how-it-works, /es/testimonials, /es/case-study,
/es/for-schools, /es/features, /es/platform/teams and the others return 200 and render the retired designs.
/es/pricing etc. render the whole old approved-family site with no PublicSite header.

Change.
1. Make every existing permanent redirect in next.config.mjs's marketing list also apply to
   /<locale>/<source> for every non-default locale in SUPPORTED_LOCALES (apps/web/src/i18n/config.ts),
   with the destination keeping the same locale prefix (/es/careers -> /es/about#careers). Keep the
   query-conditional /pricing?for=schools rule ahead of the plain /pricing rule. Prefer generating
   the locale variants in next.config.mjs from one list, so the English and locale rules cannot drift. Do not
   add any new destination or remove any rule.
2. Do not delete the page files. BRIEF §3.8 says dead pages behind redirects are deleted, but that is
   the removal step, which the lead schedules.

Tests: apps/web/src/__tests__/locale-legacy-redirects.test.ts. Load next.config.mjs's redirects(), and for
every unprefixed marketing redirect assert that a matching /:locale variant exists for all nine
non-default locales, with the same permanent flag and the locale-preserving destination. Add a middleware
unit test showing that /es/careers is not rewritten to a page once the redirect matches (or document why
Next applies the redirect first). Run vitest for both files, plus the existing middleware tests and tsc.
```

### Prompt 8: Shared leaks inside the redesigned pages. Suggested: Codex

```
Repo: aivo_learning. Branch: git fetch origin && git switch -c codex/611-brand-shell-leaks origin/claude/611-switch-on
Push only to that branch. No PR, no GitHub Actions, never force-push. Report to the lead (Claude Code).

1. apps/web/src/components/i18n/LanguageSwitcher.tsx: the variant="light" button in the PublicSite header
   uses focus-visible:ring-primary/45 (violet) and border-[#ECE7F6]. D1 sets focus to #1649AD
   (DECISIONS.md:57). Use the focus utilities named in scripts/ci/check-design-ratchets.mjs's header
   (ring-focus / outline-focus) or none, and border-[var(--access-line)] / a token class. Only the light variant.
   Also check FamilyCascadeDialog.tsx and LanguagePreferencesPanel.tsx for the same pattern, and fix them only if they render in the public shell.
2. apps/web/src/components/public-site/Families.tsx:10 imports Questions from gate3/familyInteractive, whose
   .questions styles (gate3/Family.module.css:156-158) use var(--line), defined only inside gate3 .root.
   Give Families.module.css its own .questions rules (border-block-end: 1px solid var(--access-line);
   summary min-height 44px), passed through a className prop on Questions (add the prop; default unchanged).
No copy changes. Tests: extend Families.test.tsx (no Family.module class on the questions; border var is
--access-line) and add a LanguageSwitcher test asserting no ring-primary/outline-action in the light variant.
Run vitest, tsc, node scripts/ci/check-design-ratchets.mjs (lower the focus count).
```

### Prompt 9: Guards so this cannot come back. Lead (Claude Code) only, because it touches CI coverage and e2e lanes

```
Repo: aivo_learning, lead branch from origin/claude/611-switch-on. No PR until the owner/lead process says so.

1. apps/web/src/app/__tests__/public-route-design.test.ts (vitest, static):
   - Glob app/(marketing)/**/page.tsx, app/(campaign)/**/page.tsx, app/(approved-marketing)/**/page.tsx,
     app/case-study/page.tsx.
   - For each live route (not covered by a next.config redirect for every locale), assert that the page
     imports a component from @/components/public-site/ AND calls oneProductPublicSiteEnabled(), or is
     on an explicit allowlist in the test that may only shrink. Seed it with the routes that are off the direction
     today: the trust sub-pages, /legal, /about, /trust/evidence, /trust/security, /trust/accessibility, /privacy,
     /terms, /cookie, /coppa, /ferpa, /delete-account, /contact, /blog, /blog/[slug], /partners, /partners/enquiry,
     /institutions/discovery, /aivo-pad (+ reserve, thank-you), /families/get-started, /recover, /welcome-back
     and /start. It must reach zero.
   - Assert that no file under components/public-site/** imports @/components/gate3/* except data modules
     (familyMessages.json, pilotMessages.json, institutionsContent.ts, ParentAccounts in localized mode),
     and that it imports no MarketingSurface and no approved-family module.
   - Assert that no CSS under components/public-site/** contains #fffaf1, #143f35, #e0eddb, #6836aa, #425c52,
     #cad9ca, #ced6c9, #e9dcfa, Manrope, "DM Sans" or Georgia.
2. Add apps/web/src/components/public-site to the strict lists in scripts/ci/design-ratchets.json
   (focus and rawColours, both at zero today; confirm with --print).
3. e2e/tests/ui/public-brand.ui.spec.ts (no screenshots, so no baselines): for every path in
   apps/web/src/app/sitemap.ts ROUTES, in en, es and ar, with switches-on.env loaded:
   - exactly one header[data-aivo-masthead] inside [data-public-site];
   - no element whose computed background-color is rgb(255, 250, 241) (#fffaf1) or rgb(224, 237, 219) (#e0eddb);
   - no h1/h2/h3 or em whose computed font-family includes Manrope or Georgia;
   - focus the first link in main and assert the outline colour is rgb(22, 73, 173).
   Also: each /es/<legacy redirect source> answers 308.
```

### Prompt 10 (optional, low priority): dead mobile marketing module. Suggested: Antigravity

```
Branch: git fetch origin && git switch -c antigravity/611-dead-mobile-marketing origin/claude/611-switch-on.
Push only there. No PR, no GitHub Actions. Report to the lead.
apps/mobile/src/marketing/approved-family/ (theme.js: paper #FFFAF1, ink #143F35, serif Georgia) exports
FamilyMarketingScreen and AdminWorkspace, but nothing in apps/mobile imports them (grep for
"marketing/approved-family", "FamilyMarketingScreen" and "AdminWorkspace" from outside the folder).
Confirm that with grep, and also check the Metro/Expo entry points and the app.json plugins. Then write the
finding to the lead. DO NOT delete it: deletion is the lead's removal step (one-product/BRIEF.md:188).
If you find an importer, report the screen and route instead.
```

---

## Open questions for the owner (the repo does not settle these)

- **Q1. Pages with no approved sample.** The approved set (`design/samples/2026-12-one-product/marketing/`, 12 files) has no layout for:
  - the trust sub-pages, the legal hub and the policy documents;
  - `/about`, `/contact`, `/blog`, `/careers` and `/aivo-pad`;
  - partners and discovery, the `/families/get-started`, `/families/recover` and `/families/welcome-back` pages, and the `/start` campaign.

  The prompts build them from the approved shell and the trust, schools and families patterns. Does the owner accept that, or does he want Codex samples first? BRIEF §3.8 required a sample set before the rebuild, and choice 6 approved the set "as the basis".
- **Q2. Violet filled CTAs on `/start` and Aivo Pad.** D1 makes adult actions ink, with violet "for brand moments". Is a paid-campaign or device-reservation CTA a brand moment? The prompts build ink and leave a switch.
- **Q3. Aivo Pad hex values.** Some of the 113 hex literals in `components/marketing/pad/*` may be the device finishes shown to buyers, which would be content rather than interface. Keep those?
- **Q4. Separate trust pages or anchors?** `/trust/ai-governance`, `/privacy-child-data` and `/subprocessors` largely repeat sections of the new `/trust`, which already has `#ai-governance`, `#your-controls` and `#subprocessors` ids. Keep them as separate pages (the prompts assume yes, so no URL changes), or redirect them to the anchors?
- **Q5. English-only copy.** The trust sub-pages, `/legal` and English `/about` are hard-coded English today. BRIEF requires ten locales. Translating them is a copy change, which this sweep keeps out. Approve translations as a follow-up?
- **Q6. Locale routing.** Applying the existing English redirects to `/<locale>/…` (Prompt 7) changes what 32 locale URLs return. It matches the owner's existing decisions, but it is a route change, so it needs the lead's or owner's line.
