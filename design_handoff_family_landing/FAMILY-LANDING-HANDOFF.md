# Family Landing Page — Implementation Handoff

**Deliverable:** `Aivo Meta Ads.dc.html` (design source) → `family-landing.handoff.html` (self-contained bundle).
**Purpose:** Ad destination for `AIVO_US_FAMILIES_FREE_TEST_01`. One primary action: **Start on AIVO Free**.

## What ships
- Dark brand hero with the crafted product hero image (`assets/family-hero.png`), the headline "Learning that adapts to the learner," and the primary CTA.
- Journey strip: profile → adapted session → plain-language summary.
- Free-vs-paid block (Free $0/no card; Pro $39.99 & Premium $59.99 with 14-day trials).
- Secondary, visibly separate "Book a discovery call" for schools.

## Build it for real (Next.js + Tailwind)
The production React slices already exist in `slices/` — reuse them:
1. Route: add `app/(marketing)/start/page.tsx` as the campaign destination (keep it off the shared homepage).
2. Compose from existing slices: `marketing/Hero` (swap copy to the landing hero strings), the journey cards, and a trimmed `PricingTable`. Pull prices from `lib/plans.ts` (catalog), never hard-code.
3. i18n: strings live in `slices/messages/*.json`. Add a `landing` namespace mirroring the copy in this page for all 10 locales; Arabic renders RTL via `LocaleHtml`.
4. Tailwind: use the `tailwind.aivo-preset.js` tokens (`text-primary`, `bg-gradient-primary`, `font-heading`).

## Hero image
- `assets/family-hero.png` is a **synthetic** product mock rendered from the design (1600×1080). Keep the on-image "SYNTHETIC" label.
- Replace with a **team-verified** product capture before spend if you want a real screen; do not swap in an invented score chart. The `<image-slot>` accepts a dropped image or an updated `src`.

## Copy & compliance guardrails (carry into code)
- "No credit card required" stays on the primary CTA area. Paid trials are **14 days** (not 30).
- Product/hero data is labeled synthetic; scoring keys stay server-side.
- Product-led language only — no diagnosis/health claims or targeting.
- School pilots are a **separate** campaign/form; never request learner records on a marketing form.

## Launch checklist before spend
1. Test the full Free journey: ad → account creation → Free plan → learner setup → first session.
2. Confirm the Meta conversion event carries **no** learner/sensitive data (Pixel, CAPI, params, auto-events).
3. Verify the "Start on AIVO Free" CTA links to `app.aivolearning.com/signup` with the campaign param.
4. Swap the hero to a verified capture if using real product UI.

## Regenerating the bundle
Open `Aivo Meta Ads.dc.html`, then re-run the inline bundler to refresh `family-landing.handoff.html` (a single offline file with CSS/JS/image embedded).
