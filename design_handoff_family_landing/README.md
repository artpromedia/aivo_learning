# Handoff: Aivo Family-Focused Landing Page

## Overview
Ad-destination landing page for the Meta campaign `AIVO_US_FAMILIES_FREE_TEST_01`. Its single job is parent acquisition through **AIVO Free** — one primary action ("Start on AIVO Free"), a product-led hero, a first-journey explainer, an honest Free-vs-paid block, and a visibly separate school route.

## About the Design Files
The files in this bundle are **design references created in HTML** — a prototype showing the intended look and behavior, **not production code to copy directly**. The task is to **recreate this design in the target codebase's existing environment** (this product is Next.js App Router + Tailwind) using its established patterns. Production React/Tailwind slices already exist under `slices/` in the project and should be reused rather than re-derived.

## Fidelity
**High-fidelity.** Final colors, typography, spacing, copy, and the crafted hero image are set. Recreate pixel-accurately using the codebase's existing component library and the Aivo Tailwind preset. Prices must be read from the entitlements catalog, not hard-coded.

## Screens / Views

### Family Landing Page (single scrolling page, `max-width: 1100px`, centered)
**Purpose:** Convert an ad click into a created parent account on AIVO Free.

**1 · Top bar** — white, 1px bottom border (`--border-subtle`). Left: Aivo purple logo (height 26px). Right: nav text "Families / Schools (muted) / Pricing" (12.5px, 600) + a filled purple pill "Start free" (12.5px, 8×16px padding).

**2 · Hero** — 2-col grid `1.15fr .85fr`, 32px gap, padding 52×40px, on the dark brand gradient `linear-gradient(135deg,#1E1B4B,#0F172A 60%,#134E4A)`, white text. A blurred violet glow blob sits top-right.
- Left column: eyebrow pill (glass `rgba(255,255,255,.1)`, 1px `rgba(255,255,255,.2)` border, green dot + "Neurodiverse-first adaptive learning"); H1 "Learning that adapts to the learner." (Fredoka 700, `clamp(30px,4vw,42px)`, line-height 1.05, letter-spacing -.02em); paragraph (17px, `rgba(255,255,255,.78)`); CTA row = purple gradient pill "Start on AIVO Free" (16px, 15×30px padding, shadow `0 20px 30px -10px rgba(88,28,135,.5)`) + supporting text "Two tutors · 60 minutes weekly / No credit card required".
- Right column: hero art container `aspect-ratio:1600/1080`, radius 18px, 1px `rgba(255,255,255,.18)` border, containing the crafted synthetic product image (see Assets), with a "SYNTHETIC" tag overlay.

**3 · First-journey strip** — white, padding 36×40px, 1px bottom border. Eyebrow "See the first journey" (uses `.aivo-eyebrow`), H2 "Profile to session to a plain-language summary" (Fredoka 700, 24px). Auto-fit grid, `minmax(240px,1fr)`, 16px gap. Three cards (`--slate-50` bg, 1px `--border-subtle`, radius 16px, 20px padding): numbered chip (36px, radius 11px — tints: purple `rgba(124,58,237,.1)`/primary, cyan `rgba(6,182,212,.12)`/secondary, emerald `rgba(16,185,129,.12)`/success), title 15px 700, body 13px `--fg-3`.

**4 · Free-vs-paid block** — `--slate-50` bg, padding 36×40px. Auto-fit grid `minmax(260px,1fr)`, 16px gap, two cards (white, 1px `--border-default`, radius 18px, 22px padding):
- Left "Free vs paid, clearly": three rows — AIVO Free · 2 tutors, 60 min/week → **$0**; AIVO Pro · more subjects, 14-day trial → **$39.99**; AIVO Premium · all 14 tutors, 14-day trial → **$59.99**. Footnote: "Free needs no card. Paid trials are 14 days and do not auto-convert."
- Right "Are you a school instead?": body + outline pill "Book a discovery call →" (1.5px `--border-default`, white, primary text).

**5 · CTA band** — `linear-gradient(90deg,#4F46E5,#7C3AED,#9333EA)`, white, padding 30×40px, space-between wrap. Left: "Start with learning, not a subscription commitment." (Fredoka 700, 20px) + "Create a parent account and begin without a credit card." Right: white pill "Start on AIVO Free" (primary text, 15px).

**6 · Footer** — `#0F172A`, 12px, `rgba(255,255,255,.5)`: "© 2026 Aivo Learning · Educational guidance, not a medical or autism diagnosis · COPPA · FERPA · SOC 2".

## Interactions & Behavior
- **Primary CTA** (all three "Start on AIVO Free" instances + top-bar "Start free"): navigate to `app.aivolearning.com/signup?plan=free` with the campaign UTM params appended.
- **"Book a discovery call"**: routes to the separate institutional discovery flow — never the parent signup.
- **Hover**: pills lift slightly / darken one step (`--aivo-primary` → `--aivo-primary-dark`); cards may lift with `shadow`. Focus-visible ring `3px` at the component accent (accessibility-critical).
- **Responsive**: hero 2-col collapses to 1-col under ~720px; both card grids already wrap via auto-fit `minmax`. Use logical properties so Arabic mirrors RTL.
- No client state beyond nav; page is static/RSC.

## State Management
None beyond routing. If the Free-vs-paid figures are made live, fetch them from the plan catalog (`@aivo/billing-entitlements`) via `slices/lib/plans.ts`; do not hard-code.

## Design Tokens
- **Colors:** primary `#7C3AED`, primary-dark `#5B21B6`, secondary `#06B6D4`, success `#10B981`, tutor-nova `#7C3AED`; ink `#0F172A`, `#1E293B`; muted `#64748B`; surfaces `#F1F5F9` / `#F8FAFC` / `#FFFFFF`; borders `--border-subtle` / `--border-default`. Hero gradient `135deg,#1E1B4B,#0F172A 60%,#134E4A`; CTA-band gradient `90deg,#4F46E5,#7C3AED,#9333EA`; primary-button gradient `135deg,#7C3AED,#9333EA`.
- **Type:** Fredoka (headings 700), Nunito (body 400–800), JetBrains Mono (labels). H1 `clamp(30px,4vw,42px)`/1.05/-.02em.
- **Radius:** cards 16–22px, pills 9999px, hero art 18px.
- **Shadow:** card `0 1px 2px rgba(15,23,42,.05)`; primary CTA `0 20px 30px -10px rgba(88,28,135,.5)`.
- **Spacing:** 4px base; section padding 36×40px; grid gap 16px.

## Assets
- **`assets/family-hero.png`** — the crafted hero image (1600×1080, 1.48:1). A **synthetic** product mock rendered from this design (learner profile → recommended lesson → "why this next" → demonstrated/next). Keep the on-image "SYNTHETIC" label. **Replace with a team-verified product capture before spend** if real UI is wanted; do not substitute an invented score chart.
- Logos: `apps/web/public/assets/aivo-logo-purple.png`, `aivo-logo-white.png` (real Aivo brand PNGs).

## Compliance guardrails (must survive into code)
- "No credit card required" stays with the primary CTA; paid trials are **14 days** (not 30).
- Product/hero data labeled synthetic; scoring keys stay server-side.
- Product-led language only — no diagnosis/health claims or targeting.
- School pilots are a **separate** campaign/form; never request learner records on a marketing form.
- Verify the Meta conversion event carries no learner/sensitive data (Pixel, CAPI, params, auto-events).

## Files
- `Aivo Meta Ads.dc.html` — the editable design source (open in a browser to view).
- `family-landing.handoff.html` — self-contained offline bundle (CSS/JS/image embedded) for quick review.
- `assets/family-hero.png` — crafted hero image.
- `FAMILY-LANDING-HANDOFF.md` — build notes and launch checklist.
- Reusable production code: project `slices/` (React/Tailwind components, i18n catalogs for 10 locales, `tailwind.aivo-preset.js`, `lib/plans.ts`).
