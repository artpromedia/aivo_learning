# Aivo marketing frontend — GTM-aligned redesign · Claude Code handoff

You are implementing a completed design, not designing. Six design files in `designs/` are the **pixel source of truth**. Every value you need is already in them as literal inline CSS. When this README and a design file disagree, **the design file wins**.

## Read in this order

1. `README.md` (you are here) — how to work, rules, PR order
2. `PIXEL-SPEC.md` — every literal token, geometry, and component anatomy needed for pixel parity
3. `COMPONENT-CONTRACTS.md` — component list with props, states, and which design file to copy from
4. `spec/marketing-gtm-aligned-v2.md` — the full GTM specification (IA, funnels, CTA matrix, analytics, a11y, approval flags)
5. `spec/trust-md-copy-change.md` — the one legal-review copy change (PR 1)
6. `ACCEPTANCE.md` — the visual-diff and behavior gate you must pass before opening each PR
7. `code/` — **the implemented slice**: real `.tsx`/`.ts` for PR 2 + PR 3 mirroring `apps/web` paths, plus the flag / pricing / analytics layers PRs 4–6 build on, and `tokens/tailwind-mapping.md` for porting the rest. Start at `code/README.md`.

## How to read a design file

Open `designs/*.dc.html` in a browser. Each file is a self-contained prototype with a dark review toolbar at the top: viewport width switcher, screen switcher, and an **Annotations** toggle that reveals analytics events and accessibility contracts inline.

- **The toolbar and the frame wrapper are review chrome. Do not implement them.** Everything inside the white frame is the design.
- Styles are literal inline CSS on each element. There is no stylesheet to interpret — read the element, read its values, port them.
- `clamp(min, Ncqw, max)` values are **container**-relative (`cqw`), not viewport. In production use container queries on the section wrapper, or convert to the Tailwind responsive steps in `PIXEL-SPEC.md` §2 — the steps are pre-computed at every breakpoint so both approaches agree.
- Asset paths in the designs point at project-relative paths. In the repo they resolve to `/assets/*` (logos, learner avatars) and the tutor avatars in `packages/brand/assets/tutors/*`. Copies of both are in `assets/` here.
- Fonts: **Fredoka** (headings, 400–700) and **Nunito** (body, 400–800) from Google Fonts. `tokens/colors_and_type.css` is the canonical token file; it is already the design system's source in the repo.

## Target repo and stack

`artpromedia/AIVO-LEARNING-ENTERPRISE-READY` · `apps/web` · Next.js App Router, Tailwind v4, `next-intl`.
Marketing routes live under `apps/web/src/app/(marketing)/`. Auth CTAs go to the app host through `appHostUrl()` — never a relative path.

## Non-negotiable rules

**Data sources of truth.** Never hardcode a price, trial length, seat limit, tutor count, or plan inclusion. Read `GET /api/billing/plans` (backed by `packages/billing-entitlements/src/plans.ts`, `PLAN_CATALOG_VERSION` 2026-08-15.1). Trust statuses come from `apps/web/src/content/legal/trust.md`. The literal numbers you see in the designs ($0 / $39.99 / $59.99, 14-day trial, 60 min, seat counts, 14 tutors) are **renderings of catalog data**, not content.

**Approval flags.** Fourteen flags gate commercially or legally sensitive surfaces. Every one fails closed: a missing or unreadable value resolves to the conservative default. Full registry in `spec/marketing-gtm-aligned-v2.md` §11a, and rendered in `designs/MKT W6 …` → Flag registry tab.

**Terminology.** `Aivo` in prose (never AIVO, Aivo AI, Aivo Learning Platform). Retired and forbidden in public copy: Brain Clone, Virtual Brain, Cloud Coach, AIVO Coach as a platform name, AI tutor as the company category, IEP generator, automatic compliant IEP, diagnostic platform, clinical diagnosis, guaranteed outcomes, replacement for teachers or licensed professionals.

**Honesty.** No future milestone rendered as complete. No `0%` where a measure does not exist — the string is "Not yet measured". Solo work and helped work never blended into one score. Every synthetic screenshot or example carries its "Synthetic example" badge.

**Copy.** Port copy verbatim from the design files. Do not rewrite, shorten, or "improve" it — it is legally and strategically reviewed. Extract to `apps/web/messages/en.json` under `marketing.*` and reference by key.

## PR order

| PR | Scope | Design source |
|---|---|---|
| 1 | Terminology and routes: retire `/virtual-brain` (301 → `/platform/learner-profile`), apply the `trust.md` copy change, rename i18n keys, casing pass, reorder the footer Platform column, consolidate institutional routes | `spec/trust-md-copy-change.md`, MW6 → Terminology |
| 2 | Global chrome: header with audience-aware CTA, five-group mega menu, accessible mobile drawer, Trust promoted to top level, consent banner | MW1 |
| 3 | Homepage (8 sections), `/platform` overview, six product pages, product tour page | MW1, MW4 |
| 4 | Family funnel: two audience pages, pricing from the live catalog, signup handoff, authenticated cohort router A–F, recovery flow | MW2 |
| 5 | Institutional and partner funnels: four institutional pages, two-step discovery form with scheduling and fallback, partner routes, partner enquiry, partner landing template | MW3, MW4 |
| 6 | Trust Center, Evidence page, Aivo Pad readiness state machine, all system states | MW5 |

Each PR ships with its `ACCEPTANCE.md` section checked and an axe scan clean on every new route.

## Hard failures — block the merge

- A hardcoded price, trial length, or seat limit
- Any annual price before `pricing.annual.enabled` is true
- A completed-status badge for SOC 2, penetration testing, or an ACR
- "Brain Clone", "Virtual Brain", or "Cloud Coach" in public copy
- A `0%` where a measure does not exist yet
- An upgrade offer on a cohort-F or sponsored-access surface
- A Pad purchase CTA before general availability
- PII in any analytics property, or an event firing before consent opt-in
- A synthetic example without its label
- Three equally dominant CTAs in one header state
- An interactive element under 44×44 CSS px
- Copy paraphrased from the design files

## Working method for pixel parity

1. Open the design file at the target width (toolbar: 1440 → 320).
2. Build the section in Tailwind using `PIXEL-SPEC.md` §2 (type), §3 (spacing/geometry), §4 (color roles), §5 (component anatomy).
3. Screenshot your route at the same width and diff it against the design. Fix drift over ~2px on any measured value in §3.
4. Re-check at 1440 / 1280 / 1024 / 768 / 390 / 320, then RTL desktop and RTL mobile, then 200% and 400% zoom.
5. Run the axe scan. Then check the PR's `ACCEPTANCE.md` block.

Ask before inventing anything the design does not show. An absent state is a decision, not an omission.
