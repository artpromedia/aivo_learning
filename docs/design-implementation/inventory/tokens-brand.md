# AIVO design tokens & brand assets — inventory

Repo: `/home/user/AIVO-LEARNING-ENTERPRISE-READY` (all paths below are repo-relative unless absolute).
Date: 2026-08-25.

There are **two parallel token systems**:

1. `packages/design-tokens` (`@aivo/design-tokens`) — **the live source of truth for apps/web, apps/mobile, apps/platform-admin**. One `tokens.json`, compiled to committed CSS vars + typed TS.
2. `packages/brand` (`@aivo/brand`) — brand identity, semantic TS tokens (`SEMANTIC`), tutor catalogue, contrast guard, register presets (inclusive-warm / playful-calm / steady-signal), its own JSON→CSS build (`--aivo-*` vars, `iw-*` Tailwind preset). Consumed by apps/web only for learner-stage motion/sound (`STAGE_*`) today; comments referencing `apps/web-v2` / `apps/marketing` describe apps not present in this repo.

---

## 1. packages/design-tokens (`@aivo/design-tokens`)

- Source: `packages/design-tokens/tokens.json` — "THE single source of truth for every colour, font stack, radius, spacing step, elevation and motion duration used by apps/web (CSS custom properties) and apps/mobile (typed RN objects)".
- Build: `packages/design-tokens/scripts/build-tokens.mjs` (run via `pnpm --filter @aivo/design-tokens build`; `--check` mode verifies committed output).
- Outputs (COMMITTED):
  - `packages/design-tokens/src/generated/tokens.css` — `:root` CSS custom properties; dotted path `a.b` → `--a-b`; `{a.b}` refs stay `var(--a-b)` in CSS (so selector overrides cascade) but resolve to literals in TS.
  - `packages/design-tokens/src/generated/tokens.ts` — exports `NATIVE_TOKENS` (resolved `native` subtree), `WEB_VARS` (`Record<"--var", literal>` parity map), `ADMIN_TOKENS` (resolved `admin` subtree — literals so Tailwind opacity modifiers work), `BREAKPOINTS`.
- Package exports (`packages/design-tokens/package.json`): `"."` → `./src/index.ts`; `"./tokens.css"` → `./src/generated/tokens.css`; `"./tokens.json"`.
- `src/index.ts` re-exports: `NATIVE_TOKENS`, `WEB_VARS`, `ADMIN_TOKENS`, `BREAKPOINTS`, types `AdminTokens`, `NativeTokens`, `ThemeFamily` (`"adultWarm" | "learnerCool"`), `DensityLevel`, plus `DENSITY` (levels 1–5: hitTarget 48→96, motionBudget 8→0, columns 3→1) and `THEME_FAMILY_BY_ROLE` (learner→learnerCool; parent/teacher/therapist/caregiver/platform_admin/district_admin/school_admin/sped_lead→adultWarm) from `src/types.ts`.

### tokens.json structure (top-level keys)

- `root` — emitted to `:root` in CSS and to `WEB_VARS` in TS. Namespaces: `brand`, `aivo`, `slate`, `fg`, `border`, `role`, `status`, `tutor`, `dataviz`, `admin`, `font`, `fs`, `radius`, `s` (spacing), `shadow`, `ease`, `dur`, flat surface tokens (`card`, `canvas`, `canvas-cool`, `grad-primary-from/to`, `auth-glow-*`, `parent-hero-*`, `mask-stencil`), `nav`, `focus`, `explainer` (dark lesson-explainer stage palette).
- `selectors` — per-selector overrides emitted as extra CSS blocks: `:root[lang="zh"|"ja"|"ko"|"ar"|"hi"]` (CJK/Arabic/Devanagari font stacks), `:root[data-sensory="standard"]`, `:root[data-sensory="focus"]` (also emits a kill-motion rule), `.theme-warm` (adult warm ink/borders/surfaces), `.theme-cool` (learner cool ink/borders/surfaces), `:root[data-contrast="high"]`.
- `native` — RN surface: `color` (~200 semantic names), `gradient` (`brand`, `cta`, `hero`, `homework`, `journey`), `font` (Expo font names: `Fredoka_700Bold`, `Quicksand_600SemiBold`, `Nunito_600SemiBold`, …), `radius` (numeric: sm 8 … card 24, pill 9999), `space` (xs 6 … xxl 32), `type` (navLabelMin 11, navLabelLearnerMin 13, bodyMinAdult 14, bodyMinLearner 16), `target` (min/tab 48, tabLearner 56, simple 96), `elevation`, `roleBadge`, `roleAvatarBg`, `tag` (status pills keyed by label: New/Live/On track/Signed/Aligned/Review/Draft/Pending/To do/Watch/IEP/PDF/Therapy/Locked), `tagFallback`, `iconTint`, `avatarBg`, `kpi`, `tutorColor`, `illustration`, `explainer`.
- `breakpoints` — `phone-s` 320, `phone-m` 375, `phone-l` 390, `tablet-s` 768, `tablet-m` 820, `desktop` 1024, `wide` 1280, `max` 1440.

### KEY EXACT TOKEN NAMES + VALUES (the requested list)

**Violet primary / hover / active** (design-tokens, web CSS vars):
- `brand.400` `#A78BFA` → `--brand-400`; `brand.500` `#8B5CF6`; `brand.600` `#7C3AED`; `brand.700` `#6D28D9`; `brand.800` `#5B21B6`; `brand.900` `#4C1D95`
- `aivo.primary` = `{brand.600}` → `--aivo-primary` (#7C3AED); `aivo.primary-light` = `{brand.400}` → `--aivo-primary-light`; `aivo.primary-dark` = `{brand.800}` → `--aivo-primary-dark`
- There is **no `--aivo-primary-hover/active` var in design-tokens** — hover/active steps are the ramp (`--brand-700`, `--brand-800`) and the CTA gradient `--grad-primary-from`={brand.600} / `--grad-primary-to`={brand.700}.
- In `@aivo/brand` `SEMANTIC` the explicit trio exists: `SEMANTIC.color.interactive.primary` `#7C3AED`, `.primaryHover` `#6D28D9`, `.primaryActive` `#5B21B6`, `.primarySoft` `#EDE9FE`, `.primarySoftFg` `#5B21B6`, `.primaryFg` `#FFFFFF`.
- Inclusive-warm sensory vars: `--aivo-sensory-primary` / `--aivo-sensory-primaryHover` (standard mode #7c3aed / #6d28d9). Steady-signal: `signal` #7C3AED / `signalHover` #6D28D9.

**Purple wash**:
- `brand.wash` `#F3EEFE` → `--brand-wash` (also `status.info-bg` = `{brand.wash}`, `admin.perm.narrowed-bg` = `{brand.wash}`, native `color.primaryWash`).
- `role.parent-wash` `#EFEAFB` → `--role-parent-wash`. Native extras: `primaryWash2` #F4F1FB … `primaryWash9`, `primaryWashDeep` #EDE9FE. Canvas variants: `canvas-cool` `#F4F1FA` → `--canvas-cool` (native `color.bg`).

**Teal / homework**:
- `role.teacher` `#0D9488` → `--role-teacher`; `role.teacher-wash` `#E4F6F0` → `--role-teacher-wash`; `role.learner` `#0D9488` / `role.learner-wash` `#E4F6F0` (same teal).
- Native: `color.teal` = `{role.teacher}` (#0D9488), `color.tealDot` = `{tutor.atlas}` (#14B8A6), `color.tealWash` = `{role.teacher-wash}`.
- Homework gradient (native only): `gradient.homework` = `["{role.teacher-wash}", "#EAF4FE"]`. `tutor.atlas` `#14B8A6` → `--tutor-atlas`. Web homework UI (`apps/web/src/components/learner/HomeworkIntakeClient.tsx`) currently uses raw Tailwind `teal-*` classes (default palette intentionally left enabled).
- Brand ramp: `aivoTeal.50..950` in `packages/brand/tokens/core/color.json` (500 #14b8a6, 600 #0d9488) → `--aivo-color-aivoTeal-*` / `iw-teal-*`.

**Success / warning / danger / info tints** (design-tokens `status.*`, adult app pills):
- `status.ok-fg` `#0D7E72` / `status.ok-bg` `#E4F6F0`
- `status.warn-fg` `#B45309` / `status.warn-bg` `#FEF7E6` / `status.warn-fg-strong` `#D97706`
- `status.watch-fg` `#DC2626` / `status.watch-bg` `#FEECEB` (the "danger/watch" pair)
- `status.info-fg` `{brand.700}` / `status.info-bg` `{brand.wash}` (info is violet, not blue, in adult UI)
- `status.therapy-fg` `#BE185D` / `status.therapy-bg` `#FCE7F3`; `status.locked-fg` `#8A8378` / `status.locked-bg` `#F1ECE2`
- Admin namespace: `admin.status.success/-fg/-bg` (#10B981/#047857/#ECFDF5), `warning/-fg/-bg` (#F59E0B/#B45309/#FEF7E6), `danger/-fg/-bg` (#EF4444/#B91C1C/#FEF2F2), `info/-fg/-bg` (#0EA5E9/#1D4ED8/#EFF6FF).
- Native wash families: `successWash` #ECFDF5, `warnWash` #FEF7E6, `dangerWash` #FEF2F2, `infoWash` #EFF6FF (plus many graded variants `*WashSoft/Strong`, `*Border*`, `*Ink*`).
- Brand (`@aivo/brand`): `SEMANTIC.color.feedback.success` #15803D / `successSurface` #DCFCE7, `warning` #B45309 / `warningSurface` #FEF3C7, `danger` #B91C1C / `dangerSurface` #FEE2E2, `info` #1D4ED8 / `infoSurface` #DBEAFE. CSS/Tailwind side (`status-tokens.test.ts` locks these): `--aivo-color-status-{success|warning|error|info}-{subtle|strong}` → Tailwind `bg-iw-*-subtle` / `text-iw-*-strong` (subtle: #dcfce7/#fef3c7/#fee2e2/#ede9fe; strong: #15803d/#b45309/#b91c1c/#6d28d9; note **iw uses `error`, not `danger`** — test forbids a `danger` alias).

**Staff ink** (adult/staff text): no token literally named "staff".
- Adult-warm register (`.theme-warm` selector, applied to adult/staff surfaces): `fg.1` `#1F1B16` → `--fg-1`, `fg.2` `#2A2723`, `fg.3` `#8A8378`, `fg.4` `#A8A092`. Base (`:root`) `fg.1..4` = slate.900/800/500/400, `fg.inverse` #FFFFFF. Tailwind: `text-ink` (=`var(--fg-1)`), `text-ink-2`, `text-muted`, `text-muted-faint`.
- Admin namespace: `admin.ink` = `{slate.900}` (#0F172A) → `--admin-ink`, `admin.body` = slate.700, `admin.muted` = slate.500, `admin.faint` = slate.400. `@aivo/brand`: `SEMANTIC.color.text.primary` #1F1B16 / `secondary` #5E5750 / `muted` #8A847C. Native: `color.ink` #1C1733 (cool learner ink), `color.slateInk` #0F172A.
- Web staff surfaces live under `apps/web/src/app/(staff)/` (teacher/therapist/parent shared IEP + learners routes) using `RoleAppShell`.

**Card**:
- `card` `#FFFFFF` → `--card` (Tailwind `bg-card`); `.theme-cool` re-declares `card: #FFFFFF`. Shadows: `shadow.card` `0 1px 3px rgba(15,23,42,0.08)` → `--shadow-card` (`shadow-card`), `shadow.card-warm`, `shadow.card-cool` (theme-warm/cool override `--shadow-card` via refs). Radius: `radius.3xl` `1.5rem` mapped to Tailwind `rounded-card`; native `radius.card` = 24.

**Focus ring**:
- `focus.ring-width` `2px` → `--focus-ring-width`; `focus.ring-offset` `2px` → `--focus-ring-offset`; `focus.ring-color` = `{aivo.primary}` → `--focus-ring-color`.
- Applied globally in `apps/web/src/app/globals.css`: `:where(a,button,input,select,textarea,[tabindex]):focus-visible { outline: var(--focus-ring-width) solid var(--focus-ring-color); outline-offset: var(--focus-ring-offset); border-radius: var(--radius-md); }`.
- Brand equivalents: `SEMANTIC.color.border.focus` #7C3AED, `SEMANTIC.shadow.focus` `0 0 0 3px rgba(124,58,237,0.35)`; inclusive-warm `--aivo-sensory-ringFocus` (Tailwind `ring-iw-ring`); steady-signal `focus` #7C3AED, elevation.focus `0 0 0 4px rgba(124,58,237,0.28)`.

**Learner / staff (adult) font families**:
- `font.display` = `var(--font-fredoka), 'Fredoka', ui-rounded, system-ui, -apple-system, sans-serif` → `--font-display` (Tailwind `font-display`, alias `font-heading` via `font.heading` = `{font.display}`)
- `font.body-adult` = `var(--font-nunito), 'Nunito', …` → `--font-body-adult` (Tailwind `font-body-adult`; alias `font.body` → `font-body` / `font-sans`) — **the staff/adult body face**
- `font.body-learner` = `var(--font-quicksand), 'Quicksand', ui-rounded, …` → `--font-body-learner` (Tailwind `font-body-learner`; alias `font.rounded` → `font-rounded`) — **the learner body face**
- `font.mono` = `var(--font-jetbrains), 'JetBrains Mono', …` → `--font-mono`.
- Web loads the actual files via `next/font/local` in `apps/web/src/app/layout.tsx` from `apps/web/src/app/fonts/{fredoka,nunito,quicksand,jetbrains-mono}.woff2` (variable-weight, latin subset), exposing `--font-fredoka/--font-nunito/--font-quicksand/--font-jetbrains`. Per-script fallbacks for `zh/ja/ko/ar/hi` come from `tokens.json selectors`. Native fonts: Expo names `Fredoka_700Bold`, `Quicksand_600SemiBold` (learner body), `Nunito_600SemiBold` (adult body) etc. in `native.font`.
- Brand institutional stacks (different system, not wired into apps/web): `SEMANTIC.type.family.display` `'Fredoka','Inter',…`, `.body` `'Nunito','Inter',…`, `.displayInstitutional`/`.bodyInstitutional` `'Inter',…`; `INCLUSIVE_WARM_FONTS` (Satoshi/Inter/Atkinson Hyperlegible dyslexia stack); steady-signal `reading` face `'Atkinson Hyperlegible',…`.

### Other notable design-tokens groups
- `role.*`: parent {brand.600}/`parent-wash` #EFEAFB/`parent-support` {aivo.success}; teacher/teacher-wash; therapist #BE185D/#FCE7F3; caregiver #B45309 + `caregiver-accent` #F59E0B/#FBEFD9; learner/learner-wash.
- `tutor.*` (14): nova {brand.600}, sage {aivo.success}=#10B981, spark {aivo.accent}=#F59E0B, chrono #6366F1, pixel {aivo.secondary}=#06B6D4, echo #EC4899, harmony {brand.500}, atlas #14B8A6, cadence #D946EF, vigor #22C55E, lingua #0EA5E9, forge {aivo.error}=#EF4444, compass #F97316, muse #A855F7 → `--tutor-<slug>` / Tailwind `tutor.<slug>`.
- `dataviz.1..6`: #0D9488, {brand.600}, #0EA5E9, {aivo.accent}, #BE185D, {aivo.success}.
- `admin.*` (doc 04, two contexts: internal control plane `apps/platform-admin` + customer `/admin/*` in apps/web): `plane.50–400` (slate), `ink/body/muted/faint`, `internal` #B91C1C + `internal-wash` (plane-only), `env.production/staging/sandbox`, `perm.{readonly,narrowed,denied,stepup,impersonation,breakglass}-{fg,bg}`, `audit.{pending,confirmed,delayed,failed}`, `danger.{border,wash,confirm}`, `freshness.{live,stale,partial,estimated,unavailable}`, `status.*`, `role.{super,devops,finance,sales,marketing,security,support,engineering,care}`, `chart.1–6/grid/axis`, `row.{dense 36px,comfortable 44px,customer 52px}`, `table.*`, `nav.*`.
- Type scale `fs.xs..6xl` (0.75rem→3.75rem); spacing `s.xs..4xl` (0.25rem→6rem); radii `radius.sm..full` (0.375/0.5/0.75/1/1.5/1.5rem/9999px — note 2xl == 3xl == 1.5rem); shadows incl. `purple`, `purple-lg`, `auth`, `modal`; motion `ease.out/in-out`, `dur.fast 200ms/base 300ms/slow 600ms/xslow 1000ms`; `nav.*` (sidebar-w 256px, rail 72px, tablet rail 88px, bottom-h 60px, label-min 11px, label-min-learner 13px, tap-min 44px, tap-min-native 48px); `explainer.*` dark stage palette.

### apps/web Tailwind consumption
- `apps/web/src/app/layout.tsx` imports `@aivo/design-tokens/tokens.css` then `./globals.css`.
- `apps/web/tailwind.config.ts` maps every theme slot to `var(--…)`: colors `primary{DEFAULT,light,dark}`→`--aivo-primary*`, `secondary/accent/success/warning/error/info`→`--aivo-*`, `canvas`, `canvas-cool`, `surface{,hover,dark}`, `card`, `ink{,2,inverse}`→`--fg-*`, `muted{,strong,faint}`, `tutor.*` (14); `borderColor` default/subtle; `fontFamily` display/body-adult/body-learner/heading/body/rounded/mono/sans; `fontSize` xs–6xl; `borderRadius` sm–3xl + `card`(=3xl) + `input`(=xl) + `pill/full`; `boxShadow` sm–2xl/card/modal/auth/purple/purple-lg; `spacing` `token-xs..token-4xl`→`--s-*`; `backgroundImage` `gradient-primary`(-br); easings/durations; keyframes (shimmer/floaty/wiggle/pop-in/fade-in/pulse-soft/slide-in-up). **Tailwind's default palette stays enabled deliberately** (designs use raw slate/violet/teal/etc. for state surfaces).
- `apps/web/src/app/globals.css` is hex-free by CI mandate; helpers: `.skeleton`, `.hit-target`, `.ph-mask`, `.auth-stage`, `.parent-hero`, `.safe-bottom/.safe-top`, brain-clone `bc-*` keyframes, global reduced-motion + `.shell-reduced-motion`.
- `apps/platform-admin/tailwind.config.ts` builds from `ADMIN_TOKENS` + `WEB_VARS` literals (imports `from "@aivo/design-tokens"`): `ink`, `aivo.*`, `plane.50–900`, etc. — literals (not vars) so opacity modifiers like `bg-aivo-primary/[0.03]` work.
- `apps/mobile/src/theme.ts` re-exports `NATIVE_TOKENS` (`const T = NATIVE_TOKENS`).
- apps/web also has a living style guide route: `apps/web/src/app/design-system/page.tsx`.

### design-tokens tests
- `packages/design-tokens/src/tokens.test.ts`: build `--check` passes; every emitted `var()` resolves (except next/font-injected `--font-fredoka/nunito/quicksand/jetbrains`); web↔native parity — `LEGACY_NATIVE_COLORS` frozen record (subset check; removals forbidden), `NATIVE_TOKENS.color.primary === WEB_VARS["--aivo-primary"]`, `bg === --canvas-cool`, all 14 `tutorColor === --tutor-*`, role badges === `--role-*`; a11y minimums: navLabelMin ≥11, learner ≥13, `--nav-label-min` "11px", `--nav-tap-min` "44px", native target ≥48, breakpoint ladder [320,375,390,768,820,1024,1280,1440].
- `packages/design-tokens/src/admin-tokens.test.ts`: admin namespace carries all perm/audit/freshness/env families; 9 operator role colours; ADMIN_TOKENS fully literal (no `{ref}`/`var(`); row heights ≥44; **internal band forbidden in customer app** (no `bg-internal|text-env-|bg-env-|admin-internal` under `apps/web/src/components/{shell,admin}`); platform-admin tailwind declares no hex of its own and imports ADMIN_TOKENS.

---

## 2. packages/brand (`@aivo/brand`)

- `package.json` exports: `"."` → `dist/index.js`; `"./tokens.css"` → `dist/css/tokens.css`; `"./admin-tokens.css"` → `dist/css/admin-tokens.css`; `"./tokens.json"` → `dist/json/tokens.json`; `"./tailwind-preset"` → `dist/tailwind/preset.cjs`. Build: `node ./scripts/build-tokens.mjs && tsc`.
- `src/index.ts` barrel re-exports everything from: `tokens.js`, `assets.js`, `learner-stage.js`, `role-themes.js`, `playful-calm.js`, `inclusive-warm.js`, `steady-signal.js`, `subjects.js`, `contrast-guard.js`, `generated/tier-themes.js`, `generated/admin-chart.js`, `tutor-themes.js`, `tutors.js`; plus defines `BRAND` (name "AIVO", tagline "A calmer, more personal way to learn", colors/fonts/radii/spacing/logos), `getTutorsForTier()`, `FUNCTIONING_LEVELS` (STANDARD/SUPPORTED/LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC), `ROLES` (13 roles incl. internal), `BRAIN_VISUAL_IDENTITY_PALETTE`, `MARKETING_ACCENTS` (23 named hexes), types `FunctioningLevel`, `UserRole`, `MarketingAccent`.

### src/tokens.ts
- `SEMANTIC` (the layer apps should consume): `color.surface.{page #FAF7F4, card #FFFFFF, raised, muted #F5F2EE, sunken #EFEAE2, inverse #1A1614, overlay}`, `color.text.{primary #1F1B16, secondary, muted, inverse, accent #7C3AED, link #6D28D9}`, `color.interactive.{primary #7C3AED, primaryHover #6D28D9, primaryActive #5B21B6, primaryFg, primarySoft #EDE9FE, primarySoftFg, secondary, secondaryFg, secondaryBorder, ghostHover, disabled, disabledFg}`, `color.feedback.*`, `color.border.{subtle,default,strong,inverse,focus #7C3AED}`, `color.subject.{math #E11D48, reading #2563EB, science #15803D, sel #D97706, art #A855F7, pe #22C55E}`, `radius` (sm 0.5rem → 2xl 2rem, pill), `space` 4-px scale "0"–"32", `type.family/size/weight/leading/tracking` (10-step ramp 2xs–5xl), `shadow` (incl. `focus`), `motion.duration/ease`, `breakpoint`, `register` (learner→"playful-calm", parent/educator/admin/marketing→"inclusive-warm").
- Legacy `COLORS` (primary #7C3AED — deliberately re-aligned from the old unused blue #3B82F6), `GRADIENTS`, `TYPOGRAPHY`, `SPACING`, `RADII`, `SHADOWS`, aggregate `TOKENS`.

### src/assets.ts (exports + asset paths)
- `LEGACY_LOGOS` { dark `/images/aivo-logo-dark.png`, purple, white, favicon `/images/favicon-192.png`, og `/images/og-banner.png` }.
- `CANONICAL_LOGOS` (horizontalPurple/Dark/White in .png + .svg), `CANONICAL_ICONS` (iconPurple/Dark/White .png/.svg), `CANONICAL_FAVICONS` (fav16/32/192/512, appleTouchIcon), `CANONICAL_SPLASH` (light/dark), `CANONICAL_SOCIAL` (ogBanner), `resolveLogo(variant)` → {preferred, fallback}, `REQUIRED_BRAND_ASSETS` {critical, canonical}.
- `PLAYFUL_CALM_LOGOS` → `/packages/brand/assets/logo/{aivo-wordmark-gradient,aivo-wordmark-dark,aivo-wordmark-light,favicon,favicon-maskable}.svg`.
- `PLAYFUL_CALM_MASCOTS` → owl/fox/whale × {idle,happy,thinking,celebrating,encouraging,sleeping} in `/packages/brand/assets/mascots/`.
- NOTE: the comment references `scripts/brand-asset-check.mjs` — **that script does not exist in the repo**. Also, on-disk apps/web public assets live at `apps/web/public/assets/` (aivo-logo-{dark,purple,white}.png, avatar-*.png, mascot-*.png, cloud-coach.png) — NOT `/images/...`; the `/images/*` canonical paths are not currently backed by files in any app.

### src/tutors.ts (exists)
- `AgeTier` = "EARLY"|"MIDDLE"|"HIGH"; `ALL_TIERS`; `TUTORS` (14 entries, keys: nova, sage, spark, chrono, pixel, echo, harmony, atlas, cadence, vigor, lingua, forge, compass, muse) each `{ name, domain, icon (emoji), color (hex, matches design-tokens tutor.*), tier: "core"|"expansion", tiers, avatar: "/images/tutors/<slug>.png", avatarReduced: "/images/tutors/<slug>-reduced.svg" }`; vigor adds `tracks` + `subDomains.dape`. `TutorKey` type. **The actual avatar art ships only in `packages/brand/assets/tutors/` (`<slug>.png` + `<slug>-reduced.svg`, all 14) — no app has `/images/tutors/` on disk.**

### Brand asset file list (`packages/brand/assets/`)
- `logo/`: aivo-wordmark-gradient.svg, aivo-wordmark-dark.svg, aivo-wordmark-light.svg, favicon.svg, favicon-maskable.svg.
- `mascots/`: aivo-owl-*, pip-fox-*, echo-whale-* × 6 poses (18 SVGs) + README.md.
- `tutors/`: 14 × `<slug>.png` + 14 × `<slug>-reduced.svg`.
- `illustrations/`: achievement.svg, onboarding.svg, empty-state.svg. `patterns/`: dots.svg, stars.svg, waves.svg.
- Fonts: **no font binaries in packages/brand**; web fonts are vendored at `apps/web/src/app/fonts/` (fredoka.woff2, nunito.woff2, quicksand.woff2, jetbrains-mono.woff2 + README).

### Brand JSON token build (`packages/brand/scripts/build-tokens.mjs`)
- Merges `tokens/core/{color,typography,radius,spacing,shadow,motion,z-index,breakpoint}.json`, `tokens/semantic/{color,domain,admin}.json` (admin.json feeds generated admin-chart), `tokens/modes/{age-modes,themes,sensory,tier-themes}.json`, `tokens/steady-signal.json` → emits `dist/css/tokens.css` (dual shape: namespaced `--aivo-color-…` + legacy flat `--aivo-…`), `dist/css/admin-tokens.css`, `dist/json/tokens.json`, `dist/ts/tokens.ts`, `dist/tailwind/preset.cjs`, and `src/generated/{tier-themes,admin-chart,steady-signal}.ts`. Mode blocks: `[data-theme=…]`, `[data-age-mode=…]`, `[data-sensory-mode=…]`; motion classes `.aivo-motion-*` + reduced-motion kill block.
- Core ramps: `aivoPurple.50–950` (600 #7c3aed), `aivoTeal.50–950`, `aivoOrange`, `calmSky`, `sunriseCoral`, … and `color.status.{success,warning,error,info}{,-subtle,-strong}` (info is violet #7c3aed).
- `tokens/semantic/color.json` is an OLDER blue-primary semantic layer (interactive.primary.default #3b82f6) — differs from `src/tokens.ts` SEMANTIC (violet); the TS SEMANTIC is what code consumes.
- Tailwind preset (`@aivo/brand/tailwind-preset`): `brand.*` + `iw.*` utilities (`iw-bg`, `iw-card`, `iw-primary`, `iw-primary-hover`, `iw-accent`, `iw-ink`, `iw-ring`, `iw-purple-50..950`, `iw-teal-*`, `iw-{success,warning,error,info}-{subtle,strong}` …) resolving to `--aivo-sensory-*` / `--aivo-color-*` vars.

### Registers / systems in brand
- `inclusive-warm.ts`: adult register. `SensoryMode` = standard|calm|high-contrast; `INCLUSIVE_WARM_PALETTE` (primary #7c3aed, primaryHover #6d28d9, primaryDeep #5b21b6, primarySoft #ede9fe, accent #14b8a6, warm #f97316, ink #090909, status colors, gradientStart/End #7c3aed→#14b8a6, darkSurface #0e1014), `INCLUSIVE_WARM_BY_MODE` (resolved per mode), `INCLUSIVE_WARM_CSS_VARS` (`--aivo-sensory-*`), `INCLUSIVE_WARM_FONTS` (Satoshi/Inter/JetBrains/dyslexia stack), `INCLUSIVE_WARM_RECIPES` (Tailwind class strings: buttonPrimary, cardSoft, …), `CALM_SKY`/`LAVENDER`/`SUNSHINE` ramps, `getInclusiveWarmDataset()` (`data-sensory-mode`, `data-brand`, `data-dyslexia-font`), aggregate `INCLUSIVE_WARM`.
- `playful-calm.ts`: learner register. `AivoAgeMode` = sprout|spark|scholar (`AIVO_AGE_MODES` touch/font/radius/motion scales), `AivoTheme` = light|dark|high-contrast, `resolveAgeMode/resolveTheme/getPlayfulCalmDataset`.
- `steady-signal.ts` + `tokens/steady-signal.json`: neurodiverse-first system ("soft lavender canvas, deep plum ink, AIVO violet signal"): foundation color {canvas #F7F5FF, surface, surfaceRaised #F1ECFE, ink #241B3D, inkMuted, line, signal #7C3AED, signalHover, signalSoft #EDE7FE, beacon #B45309, positive, danger, focus}, modes {appearance light/dark/high-contrast, sensory, age, communication, role}; exports `STEADY_SIGNAL`, `resolveSteadySignal()`, `getSteadySignalDataset()` (`data-design-system="steady-signal"`, `data-ss-*`), `STEADY_SIGNAL_DEFAULT`.
- `role-themes.ts`: `ROLE_THEMES` (parent/learner/teacher/caregiver/therapist/schoolAdmin/districtAdmin/platformAdmin → {label, accent, accentSoft, gradient} composed from COLORS/GRADIENTS), `getRoleTheme()`.
- `tutor-themes.ts`: derives per-tutor `{accent, accentSoft, accentInk}` from `TUTORS[*].color`, darkened until contrast-compliant; exported with `tutorThemeCSSVars`.
- `generated/tier-themes.ts` (from `tokens/modes/tier-themes.json`): `TIER_THEME_DATA` for EARLY "Soft Meadow" (bg #FFFAEF, primary #7C3AED, accent #FFB700), MIDDLE "Study Treehouse", HIGH "Focus Studio" — colors, mobile tab bar, radius, paceMultiplier.
- `generated/admin-chart.ts` (from `tokens/semantic/admin.json`): `ADMIN_CHART_PALETTE` {series [#7C3AED,#0D9488,#EA580C,#DB2777,#64748B], grid, axis, ink #172033}, `ADMIN_SURFACE` {loginSidebar #2E1065, primary #7C3AED, primaryStrong #6D28D9, primaryFg}, `ADMIN_STATUS` {positive/warning/danger/neutral/info bg+fg pairs}.
- `learner-stage.ts`: `STAGE_EASE`, `STAGE_MOTION` (snapSettleMs 400, wrongWiggleMs 400 "never red", celebration caps, …), stage sound cue specs — consumed by apps/web learner stage components + `@aivo/stage-engine`.
- `subjects.ts`: canonical subject registry (slug ↔ `BrainSubject` ↔ `TutorKey` + display metadata).
- `contrast-guard.ts`: `CONTRAST_AA_NORMAL` 4.5, `CONTRAST_NON_TEXT` 3.0, `GUARD_SURFACES` {lightCard, lightPage, darkChrome, textOnColor} wired to SEMANTIC, `contrastRatio()`, `hexToRgb()`, `evaluateBrandPalette()` (white-label tenant palette gate: 4 checks/slot, human-readable failures; used by admin UI + identity-svc write route), `shadeHex()`.

### Contrast tests (all vitest, in packages/brand unless noted)
- `src/contrast-guard.test.ts` — ratio math, shipped AIVO primary must pass all 4 guard checks, teal/orange pass, navy fails only dark-chrome, pale yellow fails light with exact message format, GUARD_SURFACES wired to live tokens.
- `src/tutor-themes.test.ts` — all 14 derived tutor themes: accent ≥3:1 on card+page, accentInk ≥4.5:1 on card/page/accentSoft, soft wash not a contrast trap (#1A1614 on accentSoft ≥4.5:1).
- `src/admin-chart.contrast.test.ts` — every ADMIN_CHART_PALETTE series ≥3:1 non-text on white.
- `src/status-tokens.test.ts` — locks `--aivo-color-status-*-{subtle,strong}` CSS vars + exact hexes + `iw-*` preset wiring + strong-on-subtle ≥4.5:1; forbids `danger` alias.
- `src/steady-signal.test.ts` — signal/signalOn ≥4.5:1 in every appearance, etc.
- `src/tier-themes.equality.test.ts` — tier theme parity.
- Design-tokens side: `tokens.test.ts` + `admin-tokens.test.ts` (see above; parity + a11y floors rather than luminance contrast).

---

## 3. CI enforcement — `scripts/ci/check-design-system.mjs`

Run as `pnpm ci:design-system` (root `package.json` line 20) in `.github/workflows/ci.yml` line 189. Five gates (any failure exits 1):
1. **No hand-written hex** (regex `#[0-9a-fA-F]{3,8}\b`, comments masked) in: `apps/web/src/app/globals.css`, `apps/mobile/src/theme.ts`, `apps/platform-admin/tailwind.config.ts`, `apps/platform-admin/src/app/globals.css`. Fix instruction: add to `packages/design-tokens/tokens.json` and rebuild.
2. **Generated tokens fresh**: runs `packages/design-tokens/scripts/build-tokens.mjs --check` (committed tokens.css/tokens.ts must match tokens.json).
3. **No static persona identity**: `\bROLE_AVATAR\b(?!_BG)` forbidden in `apps/web/src` + `apps/mobile/src` (identity must come from the authenticated user via `@aivo/identity-display`).
4. **No id-as-name labels**: `(userId|learnerId|grantedBy|clientId|parentId).slice(0, N)` forbidden in `.tsx` files.
5. **Nav label floor**: `apps/mobile/src/components/navchrome.tsx` may not set any `fontSize` < 11.

Related eslint enforcement (per comments in brand/tokens.ts): `no-restricted-syntax` hex-literal ban configured for `apps/web-v2` and `apps/marketing` in `eslint.config.mjs` — those apps are absent from this repo, so the practical hex gate today is check-design-system.mjs + the design-tokens/brand test suites.

---

## 4. Quick decision-relevant deltas / gotchas

- Two token systems coexist; **apps/web is wired to `@aivo/design-tokens` only** (`tokens.css` import + tailwind var mapping). `@aivo/brand` reaches apps/web only via `STAGE_MOTION`/sound and data registries (subjects/tutors); its CSS/preset (`iw-*`, sensory vars) is not loaded by apps/web today.
- Violet primary is the same #7C3AED everywhere; hover/active names exist only in brand `SEMANTIC.color.interactive` (`primaryHover`/`primaryActive`), while design-tokens expresses them as ramp steps `--brand-700`/`--brand-800`.
- "Info" is violet in adult app tokens (`status.info-fg` = brand.700, iw info #7c3aed) but blue-ish in `admin.status.info` (#0EA5E9/#1D4ED8) and brand `SEMANTIC.color.feedback.info` (#1D4ED8).
- radius `2xl` and `3xl` are both 1.5rem in design-tokens; Tailwind `rounded-card` = `--radius-3xl`.
- Tutor avatar art exists only under `packages/brand/assets/tutors/`; the `/images/tutors/*` paths in `TUTORS` and most `CANONICAL_*`/`LEGACY_*` `/images/*` paths have no backing files in `apps/web/public` (which uses `/assets/*`). `scripts/brand-asset-check.mjs` referenced in assets.ts does not exist.
- Adult ("staff") register on web = `.theme-warm` tokens + `--font-body-adult` (Nunito); learner register = `.theme-cool` + `--font-body-learner` (Quicksand); display face for both = Fredoka (`--font-display`). Sensory modes via `:root[data-sensory="standard"|"focus"]`, high contrast via `:root[data-contrast="high"]`.
