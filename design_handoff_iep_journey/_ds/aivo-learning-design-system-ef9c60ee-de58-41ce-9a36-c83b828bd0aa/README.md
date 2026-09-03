# AIVO Learning — Design System

> **AIVO Learning** is an AI-powered adaptive learning platform for children of all abilities, including those with autism and special needs. It combines **Brain Clone technology** (a living digital twin of each learner), **14 AI tutors** across core and expansion subjects, and **5 functioning levels** that let the product serve learners from standard grade-level academics all the way down to pre-symbolic cause-and-effect interaction.

**Tagline:** *AI-Powered Adaptive Learning for Every Child*
**Audience:** Parents/guardians, learners (ages 5–17), teachers, caregivers, therapists, district admins
**Compliance:** COPPA, FERPA, SOC 2
**Founded:** 2024 · Washington, DC

---

## Sources

- **Codebase:** `github.com/artpromedia/aivo-ai-learning` (main branch)
  - `packages/brand/` — brand tokens (colors, fonts, radii, spacing, logos)
  - `packages/learner-ui/` — accessibility-first learner primitives (Button, Card, tokens)
  - `apps/marketing/` — Next.js marketing site (Tailwind v4)
  - `apps/web/` — web app (parent dashboard, learner experience)
  - `apps/mobile/` — Expo / React Native mobile app
- **Copy reference:** `apps/marketing/src/i18n/messages/en.json`

---

## Products

| Surface | Purpose | Location in repo |
|---|---|---|
| **Marketing site** | Public-facing aivolearning.com — hero, features, tutors, pricing, trust | `apps/marketing/` |
| **Parent & admin web app** | Dashboards, billing, Brain Clone review, IEP goal tracking | `apps/web/` + `packages/learner-ui/` |
| **Learner experience** | Adaptive child-facing UI that morphs by functioning level | `packages/learner-ui/` |
| **Mobile app** | iOS/Android companion | `apps/mobile/` + `packages/mobile-ui/` |

---

## Cast of Characters (Tutors)

AIVO's personality lives in its 14 named AI tutors. Each has a distinct subject domain and signature color:

**Core (7):** Nova (Math), Sage (ELA), Spark (Science), Chrono (History), Pixel (Coding), Echo (Speech), Harmony (SEL)
**Expansion (7):** Atlas (Geography), Cadence (Music), Vigor (PE/Health), Lingua (Languages), Forge (STEM), Compass (Life Skills), Muse (Creative Arts)

---

## Content Fundamentals

### Voice & tone
AIVO writes like a **warm, competent educator-advocate**, not a tech company. Copy is encouraging, evidence-backed, and plain-spoken. It never talks *down* to parents and never talks *around* disability.

- **Point of view:** Second person ("your child," "you") when speaking to parents; first person ("I," "my") inside the learner UI when speaking as a learner. Never "we" bragging about the company.
- **Casing:** Sentence case for headings *and* buttons (`Start Free Trial`, `Meet the AI Learning Team`). Title case only for proper product names (Brain Clone, Tutor Store).
- **Numbers as hooks:** "14 AI tutors," "5 functioning levels," "10 languages." Stats are used as rhythm — repeat, don't hide.
- **Named tutors always capitalized:** "Nova" never "nova." Tutors are characters, not features.

### Signature phrases
> "Every child deserves a brilliant education."
> "Learning adventures for every mind."
> "A digital twin of how your child learns best."
> "No Learner Left Behind."
> "From standard curriculum to pre-symbolic communication."

### Inclusive language
- Describe learners by **functioning level, never deficit** — "Level 4 learner" or "learner who communicates through AAC," never "low-functioning."
- **Growth framing:** "growth opportunities, not limitations."
- Always name the accommodation explicitly: "switch scanning," "partner-assisted," "picture-based," "eye-gaze compatible."

### Formatting patterns
- Section eyebrow (small, uppercase, tracking-widest, primary color) → big heading (slate-900) → one-sentence subtitle (slate-500).
- Feature lists always use the same green checkmark (emerald-500) in a soft circle.
- Emoji are used as **feature-card icons and tutor signifiers** (🧠 Brain Clone, 🔢 Nova, 📚 Sage). Never used as decoration or bullets.

---

## Visual Foundations

### Color
- **Primary:** Violet `#7C3AED` — "AIVO purple." Used for the logo, primary CTAs, eyebrows, and brand accents.
- **Secondary:** Cyan `#06B6D4` · **Accent:** Amber `#F59E0B` · **Success:** Emerald `#10B981`
- **Neutrals:** Slate scale (50–900). Body text is `slate-800`, secondary text is `slate-500`, borders are `slate-100/200`.
- **Functional backgrounds:** Tint cards use 50-level pastels (`purple-50`, `cyan-50`, `amber-50`, `emerald-50`, `pink-50`, `indigo-50`) with matching 100-level borders.
- **Hero mode:** Dark slate-900 with a violet → purple → cyan glow field; white text at 60–90% opacity.
- **Tutor palette:** Each tutor owns a hex (Nova `#7C3AED`, Sage `#10B981`, Spark `#F59E0B`, Echo `#EC4899`, etc.) used for that tutor's card accent and CTA.

### Typography
- **Display / Headings:** **Fredoka** (Google Fonts) — rounded, friendly, 400–700. Used for H1–H4 and bold CTAs.
- **Body:** **Nunito** (Google Fonts) — humanist sans, 400–800. Used for paragraphs, lists, UI labels.
- **Mono:** JetBrains Mono.
- Hero headlines are `text-4xl → text-6xl` with `leading-[1.08]` and tight tracking. Paragraph is `text-lg → text-xl` at 70% white on dark.

### Spacing & radii
- Base unit: 4px. Scale: `xs 4 · sm 8 · md 16 · lg 24 · xl 32 · 2xl 48`.
- Corners are **generously rounded**: cards `rounded-3xl` (24px), CTAs `rounded-full`, inputs `rounded-2xl`.
- Learner buttons enforce a `min-h[48–96px]` hit target that scales by functioning level.

### Elevation & shadows
- Default cards: `shadow-sm` + `border-slate-100`.
- Hover lift: `hover:shadow-xl hover:-translate-y-1` on feature cards.
- Primary CTA: `shadow-2xl shadow-purple-900/40` — purple-tinted drop shadow, not neutral gray.
- Sticky header (scrolled): `bg-white/90 backdrop-blur-lg` with `shadow-sm` and a 1px slate border.

### Backgrounds
- Hero uses **full-bleed photography** of real children learning (Arab boy with Chromebook, mother & son on sofa) with a diagonal slate-900 gradient overlay.
- Sections alternate: **white → slate-50 wash → tutor-carousel emerald/sky gradient → deep purple-950 Brain Clone → white.**
- Deep sections use **blurred color blobs** (`blur-3xl`, `opacity-5–20`) in purple, cyan, amber for depth.
- Ambient patterns are rare; imagery and gradients do the work.

### Motion
- Tailwind-style named animations: `fade-in`, `scale-in`, `slide-up`, `bounce-in`, `pulse-gentle`, `float`, `glow`, `bounce-gentle`, `ping-slow`.
- Durations: 300–1000ms with ease-out; feature cards use `duration-300`, hero transitions `duration-1000`.
- **Motion budget per functioning level** — Standard allows 8 concurrent animations, Pre-Symbolic allows 0. All components honor `motion-reduce:animate-none`.
- CTAs lift on hover: `hover:-translate-y-0.5`. Icons shift right: `group-hover:translate-x-1`.

### Interactive states
- Hover (dark backgrounds): background opacity +10%, border opacity +10%.
- Hover (light backgrounds): tint shifts one shade deeper, card lifts.
- Primary CTA: `from-primary to-purple-600 hover:from-primary-dark hover:to-purple-700` (violet → deeper violet).
- Press: `active:scale-[0.98]` on learner primary buttons only.
- Focus: **`focus-visible:ring-[3px] ring-offset-2`** with the component's accent color — critical for accessibility.

### Borders & transparency
- Hairline borders (`border-slate-100`) on most cards; soft-tint borders (`border-purple-200`) on "best value" plan.
- Glass morphism: `bg-white/85 backdrop-blur-sm` on logo chip over hero; `bg-white/10 border-white/20 backdrop-blur-md` on hero badge pills.
- Dark-mode card on deep backgrounds: `bg-white/95 backdrop-blur-sm` with `border-slate-100`.

### Imagery vibe
Real, diverse children in natural settings, slightly warm color grade. No stock-y whiteboard shots. Photos are always overlaid with dark slate gradients so text stays readable.

### Layout
- Max container: `max-w-6xl mx-auto px-6 md:px-8`.
- Hero min-height: `92vh`.
- Section vertical rhythm: `py-24`.
- Grids: 3-up feature cards on desktop, 1-up on mobile. Pricing is always 3-up.

---

## Iconography

AIVO uses three icon sources:

1. **Inline stroke SVGs** in the Heroicons style (stroke-width 2, `round` caps/joins, 24×24 viewBox) for UI chrome — checkmarks, arrows, hamburger, close, info. These are written inline in components, not imported from a library.
2. **Emoji as product signifiers** — each AI tutor has a color emoji (🔢 Nova, 📚 Sage, 🔬 Spark, 🏛️ Chrono, 💻 Pixel, 🗣️ Echo, 💜 Harmony, 🌍 Atlas, 🎵 Cadence, 🏃 Vigor, 🌐 Lingua, ⚙️ Forge, 🧭 Compass, 🎨 Muse). Feature sections also use emoji icons (🧠, 🎮, 🎯) inside soft tinted squares.
3. **Raster logos** — the AIVO wordmark ships in three variants (purple, white, dark) as PNG.

> **Substitution note:** This design system uses **Heroicons (outline)** via CDN as the closest match to the hand-rolled inline SVGs in the codebase. If you need pixel-for-pixel fidelity, reach for the inline SVG strings in `apps/marketing/src/components/marketing/*.tsx`.

---

## Index

| File | Purpose |
|---|---|
| `README.md` | You are here |
| `SKILL.md` | Cross-compatible skill entry for Claude Code |
| `colors_and_type.css` | CSS vars for colors, typography, shadows, radii, spacing |
| `fonts/` | Fredoka + Nunito webfonts (Google Fonts CDN links) |
| `assets/` | Logos, tutor avatar placeholders, hero imagery references |
| `preview/` | Design System cards (typography, colors, components, brand) |
| `ui_kits/marketing/` | Marketing site UI kit (hero, features, tutor carousel, pricing) |
| `ui_kits/learner/` | Child-facing learner experience UI kit (functioning-level aware) |
| `ui_kits/parent/` | Parent dashboard UI kit (Brain Clone review, billing, IEP) |

---

## Caveats

- **Tutor avatar photos** (`/images/tutors/*.png`) and **hero photography** (`/images/hero/*.webp`) are referenced in the codebase but not in the open repo tree. We use colored placeholder chips that match each tutor's brand color.
- **Fredoka** and **Nunito** are loaded from Google Fonts at the CDN rather than bundled `.ttf`/`.woff2` files.
- **Heroicons** is substituted for the codebase's inline SVGs.
