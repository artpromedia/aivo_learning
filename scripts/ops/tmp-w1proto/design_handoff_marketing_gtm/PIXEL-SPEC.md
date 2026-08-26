# PIXEL-SPEC — literal values for pixel-perfect replication

Every value here is lifted from the design files. Tailwind v4 arbitrary values are given where no default utility matches. Fonts: `--font-heading` = Fredoka, `--font-body` = Nunito.

---

## 1. Color roles

### Brand and semantic (from `tokens/colors_and_type.css`)

| Role | Hex | Tailwind |
|---|---|---|
| Primary (Aivo purple) | `#7C3AED` | `violet-600` |
| Primary light | `#A78BFA` | `violet-400` |
| Primary dark | `#5B21B6` | `violet-800` |
| Secondary (cyan) | `#06B6D4` | `cyan-500` |
| Accent (amber) | `#F59E0B` | `amber-500` |
| Success | `#10B981` | `emerald-500` |
| Error | `#EF4444` | `red-500` |
| Deep hero surface | `#0F172A` | `slate-900` |
| Deep purple section | `#2E1065` | `violet-950` |

### Neutrals in use

`#F8FAFC` slate-50 · `#F1F5F9` slate-100 · `#E2E8F0` slate-200 · `#CBD5E1` slate-300 · `#94A3B8` slate-400 · `#64748B` slate-500 · `#475569` slate-600 · `#334155` slate-700 · `#1E293B` slate-800 · `#0F172A` slate-900

### Text roles

| Role | Light bg | Dark bg |
|---|---|---|
| Heading | `#0F172A` | `#FFFFFF` |
| Body | `#1E293B` | `rgba(255,255,255,.72)` |
| Secondary / caption | `#64748B` | `rgba(255,255,255,.66)` |
| Muted / tertiary | `#94A3B8` | `rgba(255,255,255,.5)` |
| Footer 12px (WCAG-checked) | `#6B6383` on `#FBFAFE` | — |

### Tinted surface pairs (bg / border / text)

| Tint | Background | Border | Text |
|---|---|---|---|
| Violet | `#F5F3FF` | `#EDE9FE` / `#DDD6FE` | `#5B21B6` |
| Cyan | `#ECFEFF` | `#CFFAFE` / `#A5F3FC` | `#0E7490` |
| Emerald | `#ECFDF5` | `#D1FAE5` / `#A7F3D0` | `#047857` |
| Amber | `#FFFBEB` | `#FDE68A` | `#B45309` / `#92400E` |
| Red | `#FEF2F2` | `#FECACA` | `#991B1B` / `#B91C1C` |
| Pink | `#FDF2F8` | `#FBCFE8` | `#BE185D` |
| Teal (Pad) | `#F0FDFA` | `#99F6E4` | `#0F766E` |
| Selected card | `#FBFAFF` | `2px #7C3AED` | — |

### Tutor identity colors

Nova `#7C3AED` · Sage `#10B981` · Spark `#F59E0B` · Chrono `#6366F1` · Pixel `#06B6D4` · Echo `#EC4899` · Harmony `#8B5CF6` · Atlas `#14B8A6` · Cadence `#D946EF` · Vigor `#22C55E` · Lingua `#0EA5E9` · Forge `#EF4444` · Compass `#F97316` · Muse `#A855F7`

---

## 2. Type scale — exact, per role

`cqw` values are container-relative. The **breakpoint columns are the pre-computed values at a 1200px / 1100px container**; use either the clamp or the steps.

| Role | Font | Weight | Size | Line height | Tracking | 1440 | 768 | 390 |
|---|---|---|---|---|---|---|---|---|
| Hero H1 (homepage) | Fredoka | 700 | `clamp(30px, 4.6cqw, 58px)` | 1.08 | `-0.02em` | 55px | 35px | 30px |
| Page H1 (sub-pages) | Fredoka | 700 | `clamp(28px, 3.8cqw, 46px)` | 1.10 | `-0.015em` | 46px | 29px | 28px |
| Page H1 (compact) | Fredoka | 700 | `clamp(24px, 3cqw, 36px)` | 1.12 | — | 36px | 24px | 24px |
| Section H2 | Fredoka | 700 | `clamp(24px, 2.9cqw, 38px)` | 1.15 | `-0.01em` | 34px | 24px | 24px |
| Section H2 (sub-page) | Fredoka | 700 | `clamp(22px, 2.6cqw, 32px)` | 1.15 | — | 28px | 22px | 22px |
| Card title lg | Fredoka | 600 | 22px | 1.25 | — | | | |
| Card title | Fredoka | 600 | 19px | 1.3 | — | | | |
| Card title sm | Fredoka | 600 | 16–17px | 1.3 | — | | | |
| Eyebrow | Nunito | 800 | 13px | 1.4 | `0.12em` uppercase | | | |
| Eyebrow sm | Nunito | 800 | 11–12px | 1.4 | `0.08em` uppercase | | | |
| Hero body | Nunito | 400 | `clamp(15px, 1.35cqw, 19px)` | 1.65 | — | 16px | 15px | 15px |
| Body lg | Nunito | 400 | 16px | 1.6–1.65 | — | | | |
| Body | Nunito | 400 | 14px | 1.6 | — | | | |
| Body sm | Nunito | 400/700 | 13px | 1.55 | — | | | |
| Caption | Nunito | 700 | 12–12.5px | 1.5–1.55 | — | | | |
| Micro / legal | Nunito | 700 | 11–11.5px | 1.5 | — | | | |
| Chip label | Nunito | 800 | 10–12.5px | 1.4 | — | | | |
| Status chip | Nunito | 800 | 10.5px | 1 | — | | | |
| Mono (annotations, code) | JetBrains Mono | 600/700 | 10–11.5px | 1.4 | — | | | |

Body copy blocks are capped at `max-width: 54–72ch` (heroes 54–60ch, table cells 70–72ch) with `text-wrap: pretty` on hero and lead paragraphs.

---

## 3. Spacing, geometry, containers

### Containers

| Surface | Max width | Side padding |
|---|---|---|
| Homepage (MW1) | `1200px` | `24px` |
| All funnel/product/trust pages (MW2–MW5) | `1100px` | `24px` |
| Narrow forms and handoffs | `680–760px` | `24px` |
| Founder / Why Aivo prose | `820px` | `24px` |
| Product tour | `900px` | `24px` |
| Spec document (MW6) | `1320px` | `28px` |

### Vertical rhythm

| Context | Padding |
|---|---|
| Homepage section | `clamp(48px, 6cqw, 88px) 24px` |
| Homepage hero | `clamp(56px, 7cqw, 104px) 24px clamp(56px, 7cqw, 96px)` |
| Sub-page hero | `clamp(44px, 5cqw, 72px) 24px` |
| Sub-page section | `clamp(36px, 4cqw, 56px) 24px` to `clamp(40px, 5cqw, 64px) 24px` |
| Final CTA band | `clamp(40px, 5cqw, 72px) 24px clamp(56px, 6cqw, 88px)` |
| Footer | `48px 24px 20px`, bottom bar `16px 24px` |

### Header

| Property | MW1 | MW2–MW5 |
|---|---|---|
| Height | `68px` | `64px` |
| Background | `rgba(255,255,255,.92)` + `backdrop-blur` | `rgba(255,255,255,.95)` |
| Border-bottom | `1px solid #F1F5F9` | same |
| Logo height | `28px` | `26px` |
| Nav item | `8px 10px`, radius `10px`, 14px/700 `#475569`; active `#F5F3FF` / `#5B21B6` | 13.5px |
| Gap: nav items | `4px` | `2px` |
| Gap: right cluster | `12px` | `12px` |

### Radii

`999px` pills and CTAs · `28px` largest cards/CTA bands · `24px` primary cards, hero cards · `20px` section cards, tables · `18px` medium cards · `16px` tight cards, inner panels · `14px` inputs, inner rows, small panels · `12px` chip containers, avatars-in-card · `10px` nav items · `8px` step chips · `6px` mono annotation chips

### Grids and gaps

| Pattern | Definition |
|---|---|
| Card row | `repeat(auto-fit, minmax(240px, 1fr))`, gap `14px` |
| Feature row (wide) | `repeat(auto-fit, minmax(300px, 1fr))`, gap `18–24px` |
| Journey steps (5-up) | `repeat(auto-fit, minmax(200px, 1fr))`, gap `14px` |
| Tutor grid | `repeat(auto-fit, minmax(150px, 1fr))`, gap `10px` |
| Hero split | `repeat(auto-fit, minmax(300px, 1fr))`, gap `clamp(28px, 4cqw, 56px)` |
| Comparison table | `1.3fr 1fr 1fr 1fr 1.3fr`, min-width `760px`, scrolls in `overflow-x:auto` |
| Plan comparison | `1.4fr 1fr 1fr 1fr`, min-width `640px` |
| Subprocessor table | `1.3fr 1.1fr 1.4fr 1fr .9fr 1fr`, min-width `820px` |
| Form fields | `repeat(auto-fit, minmax(240px, 1fr))`, gap `14px` |

### Shadows

| Token | Value | Used on |
|---|---|---|
| `shadow-sm` | `0 1px 2px rgba(15,23,42,.05)` | default cards |
| `shadow-md` | `0 4px 6px -1px rgba(15,23,42,.1), 0 2px 4px -2px rgba(15,23,42,.05)` | hover chips |
| `shadow-lg` | `0 10px 15px -3px rgba(15,23,42,.1), 0 4px 6px -4px rgba(15,23,42,.05)` | card hover lift |
| `shadow-xl` | `0 20px 25px -5px rgba(15,23,42,.1), 0 8px 10px -6px rgba(15,23,42,.04)` | hero cards, featured plan |
| `shadow-2xl` | `0 25px 50px -12px rgba(15,23,42,.25)` | mega menu, drawer, dark cards |
| `shadow-purple` | `0 25px 50px -12px rgba(88,28,135,.40)` | **every primary CTA** |
| selected card | `0 20px 25px -5px rgba(124,58,237,.15)` | audience card selected |

---

## 4. Signature surfaces

### Dark hero (MW1 homepage, MW3 districts/pilots, MW4 partners, MW5 trust)

```
background: #0F172A;  position: relative;  overflow: hidden;
/* blob A */ top:-120px; inset-inline-start:-80px; 480×480; border-radius:50%;
             background: radial-gradient(circle, rgba(124,58,237,.4), transparent 65%);
             filter: blur(70px);
/* blob B */ bottom:-140px; inset-inline-end:-60px; 460×460; border-radius:50%;
             background: radial-gradient(circle, rgba(6,182,212,.28), transparent 65%);
             filter: blur(70px);
```
Institutional variant swaps blob A for cyan `rgba(6,182,212,.3)`; partner variant uses violet `rgba(124,58,237,.35)`; blur `60px` on 420×420 blobs.

### Deep purple platform section (MW1 §5)

`background: #2E1065`, one violet blob `rgba(167,139,250,.3)` 420×420 blur 60px top/end. Glass cards inside: `rgba(255,255,255,.1)` fill, `1px solid rgba(255,255,255,.22)`, `backdrop-filter: blur(6px)`, radius `24px`, padding `26px`. Secondary glass cards: `rgba(255,255,255,.06)` / `rgba(255,255,255,.14)`, radius `18px`, padding `16px`. Gated pieces use `1px dashed rgba(255,255,255,.18)` on `rgba(255,255,255,.04)`.

### Light gradient hero (MW2 family, MW4 platform, MW5 evidence)

`linear-gradient(180deg, <tint-50>, #fff)` + `border-bottom: 1px solid #F1F5F9`. Violet `#F5F3FF` for IEP/platform, cyan `#ECFEFF` for homeschool/evidence, emerald `#ECFDF5` for providers.

---

## 5. Component anatomy

### Primary CTA
`border-radius:999px` · `background:linear-gradient(135deg,#7C3AED,#9333EA)` · `box-shadow:shadow-purple` · color `#fff` · weight 700.
Sizes: hero `14px 26px` / 16px · standard `13px 24px` / 15px · compact `11–12px 20px` / 13.5–14px · header `9px 18px` / 14px.
Hover: `translateY(-2px)`. Focus: `ring-[3px] ring-offset-2` in `#7C3AED`. Active (learner surfaces only): `scale(.98)`.

### Secondary CTA
Light: `1.5px solid #CBD5E1`, `#fff`, `#0F172A`, `12px 22px` / 15px, radius 999px.
On dark: `1.5px solid rgba(255,255,255,.35)`, `rgba(255,255,255,.06)`, `#fff`.
Tertiary: text link, 14px/700, `#7C3AED` on light, `#A78BFA` on dark, trailing `→`.

### Card
`background:#fff` · `border:1px solid #F1F5F9` · `border-radius:24px` (or 18–20px for secondary) · `padding:20–24px` · `shadow-sm`. Hover on interactive cards: `translateY(-2px)` + `shadow-lg`.
Selected: `border:2px solid #7C3AED`, `background:#FBFAFF`, `box-shadow:0 20px 25px -5px rgba(124,58,237,.15)`, `transition: all .2s`.
Slot/placeholder cards: `1px dashed #CBD5E1`.

### Status chip (7 statuses — Trust Center)
`font-size:10.5px` · `font-weight:800` · `border-radius:999px` · `padding:4px 11px` · `white-space:nowrap`

| Status | Text | Background | Border |
|---|---|---|---|
| Independently verified | `#047857` | `#ECFDF5` | `#A7F3D0` |
| Internally tested | `#0E7490` | `#ECFEFF` | `#A5F3FC` |
| Contractual | `#5B21B6` | `#F5F3FF` | `#DDD6FE` |
| Self-assessed | `#475569` | `#FFFFFF` | `#E2E8F0` |
| In progress | `#B45309` | `#FFFBEB` | `#FDE68A` |
| Planned | `#64748B` | `#F1F5F9` | `#E2E8F0` |
| Not publicly disclosed | `#64748B` | `#FFFFFF` | `1px dashed #CBD5E1` |

### Evidence level chip
Same geometry. Capability = emerald, customer observation = cyan, pilot finding = amber, independent evaluation = violet, causal result = slate.

### Synthetic-data badge
`position:absolute; top:10–14px; inset-inline-end:10–14px` · `font-size:9–10px` · `font-weight:800` · `#B45309` on `#FFFBEB` · `1px solid #FDE68A` · radius 999px · `padding:1–2px 7–8px`. Text: "Synthetic example" (or "Synthetic" in tight cards).

### Filter / segment pill
`padding:7px 14px` · `font-size:12.5px` · `font-weight:800` · radius 999px · `white-space:nowrap`.
Off: `1px solid #E2E8F0`, `#fff`, `#475569`. On: `2px solid #7C3AED`, `#F5F3FF`, `#5B21B6`.

### Input / select / textarea
`width:100%` · `box-sizing:border-box` · `border:1.5px solid #E2E8F0` · `border-radius:14px` · `padding:11–12px 14px` · `font-size:14px` · Nunito · color `#0F172A` · `outline:none`.
Focus: `border-color:#7C3AED` + `box-shadow:0 0 0 3px rgba(124,58,237,.15)`.
Label: 12px/800 `#1E293B`, `margin-bottom:4px`, required marked `*`.

### Error summary
`role="alert"` · `background:#FEF2F2` · `border:1.5px solid #FECACA` · radius 16px · `padding:12–14px 16px` · title 13px/800 `#991B1B` · body 13px/1.6 `#B91C1C`.

### Step indicator
Dot `26px` circle, 12–13px/800. Done `#10B981`/white · current `#7C3AED`/white · upcoming `#E2E8F0`/`#64748B`. Connector `36px × 2px` `#E2E8F0`, radius 999px. Label 12px/800, `#1E293B` when reached else `#94A3B8`.

### Progress bar (honest metrics)
Track `height:6–7px`, radius 999px, `#F1F5F9` (light) or `#E2E8F0` (on tint). Fill: independent/solo `#10B981`, supported `#06B6D4`, engagement `#7C3AED`. Label 10–11px/800 `#64748B` above. **Missing measure renders the "Not yet measured" chip, never a 0-width fill.**

### Readiness meter (Aivo Pad)
Five equal segments, `flex:1`, `height:6px`, radius 999px, gap `4px`. Filled `#10B981`, empty `rgba(255,255,255,.18)` on dark. Labels 8.5px/800 `rgba(255,255,255,.45)` in a `space-between` row.

### Mobile nav drawer
Overlay `rgba(15,23,42,.45)`. Panel `width:min(340px, 92%)`, `background:#fff`, `shadow-2xl`, `padding:20px`, `overflow:auto`, anchored `inset-inline-end`.
Rows: `padding:11px 10px`, radius 10px, 15px/700, `min-height:44px`, hover `#F5F3FF`.
Group label: 11px/800, `0.1em`, uppercase, `#94A3B8`.
Close button: `44×44`, `1px solid #E2E8F0`, radius 12px.
CTAs at the bottom: full-width, `min-height:48px`, radius 999px.
Behavior: focus trapped, Esc closes, focus restored to the trigger, body scroll locked, slide honors `prefers-reduced-motion`.

### Mega menu
`position:absolute; top:100%; left:50%; transform:translateX(-50%)` · `width:min(620px, 94%)` · `#fff` · `1px solid #F1F5F9` · radius 20px · `shadow-2xl` · `padding:20px`.
Items grid `repeat(auto-fit, minmax(240px, 1fr))`, gap 6px; item `padding:10px 12px`, radius 12px, 14px/700, hover `#F5F3FF`/`#5B21B6`.

### Footer
`background:#FBFAFE` · `border-top:1px solid #F1F5F9`. Columns `repeat(auto-fit, minmax(160px, 1fr))`, gap 28px. Column head 12px/800 `#0F172A`. Links 13px `#64748B`, hover `#7C3AED`, stacked gap 7px. Bottom bar `border-top:1px solid #F1F5F9`, 12px `#6B6383`.

### Consent banner
`width:min(720px, 92%)` · `#fff` · `1px solid #F1F5F9` · radius 20px · `shadow-2xl` · `padding:18px 20px`. Two equal-weight buttons (`1.5px solid #CBD5E1`, `min-height:44px`) — **never a styled "accept all" against a muted decline** — plus a text "Settings" link. Analytics stay off until opt-in.

---

## 6. Motion

Durations `200ms` (fast) · `300ms` (base) · `600ms` (slow) · `1000ms` (hero). Easing `cubic-bezier(0,0,.2,1)` out, `cubic-bezier(.4,0,.2,1)` in-out.
Card hover `translateY(-2px)` at 200–300ms. CTA hover `translateY(-2px)`. Icon nudge `translateX(4px)` on group hover.
`prefers-reduced-motion: reduce` → no autoplay on the product tour, instant transitions, no hover translate. Motion budget by functioning level: Standard 8 concurrent, Pre-Symbolic 0.

---

## 7. Responsive and directional behavior

Breakpoints to verify: **1440, 1280, 1024, 768, 390, 320**, plus RTL desktop, RTL mobile, 200% zoom, 400% zoom.

- Desktop nav collapses to the drawer at `≤768px`; the header keeps one primary CTA plus the hamburger.
- All multi-column grids are `auto-fit minmax()`, so they reflow without extra breakpoints.
- Wide tables (`min-width` set) scroll horizontally inside `overflow-x:auto` with an accessible name; they never squash.
- 320px: single column, no horizontal page scroll, no clipped CTA labels (`white-space:nowrap` is on every pill and CTA — verify labels still fit or wrap the container, not the label).
- **RTL:** the designs use logical properties throughout — `inset-inline-start/end`, `margin-inline-*`, `padding-inline-*`, `border-start-*`. Port them as logical, not `left`/`right`. Arrow glyphs (`→`) flip with direction. Radial blob positions mirror automatically because they use `inset-inline-*`.
- 400% zoom: content reflows to a single column with no loss of function; sticky header must not consume more than ~25% of viewport height at that scale.

---

## 8. Accessibility contracts (implementation-level)

One `header[role=banner]`, `nav[aria-label]` per menu, `main#main`, `footer[role=contentinfo]`; skip link is the first tab stop. Exactly one `h1` per page, no skipped levels.
Drawer and dialogs: focus trapped, Esc closes, focus restored to trigger, `aria-modal`, body scroll locked.
Forms: programmatic labels, `aria-describedby` hints, `role="alert"` summary, focus to first invalid field, typed values never cleared.
Targets: 44×44 CSS px minimum everywhere, including drawer rows and language toggles.
Contrast: body ≥ 4.5:1; the 12px footer uses `#6B6383` on `#FBFAFE` — do not lighten it.
Product tour: captions, transcript, pause, keyboard (← → space), static alternative, accessible page not a modal.

---

## 9. Where each screen lives

| Route | Design file → screen |
|---|---|
| `/` | MW1 (audience path toolbar switches the CTA state) |
| Global header, mega menu, drawer, footer, consent | MW1 |
| `/families/iep-neurodiverse` | MW2 → IEP families |
| `/families/homeschool` | MW2 → Homeschool |
| `/families/pricing` | MW2 → Pricing |
| `/families/get-started` | MW2 → Signup handoff |
| `/families/welcome-back` | MW2 → Return cohorts (A–F picker) |
| `/families/recover` | MW2 → Service recovery (3 phases) |
| `/institutions/schools-districts` | MW3 → Districts |
| `/institutions/special-education` | MW3 → SPED & MTSS |
| `/institutions/providers` | MW3 → Providers (6-role picker) |
| `/institutions/pilots` | MW3 → Paid pilots (pricing-state tweak) |
| `/institutions/discovery` | MW3 → Discovery form (3 steps incl. confirmation) |
| `/platform` | MW4 → Overview |
| `/platform/{learner-profile,tutors,teams,insights,iep-support,focus}` | MW4 → Product pages (sub-picker) |
| `/platform/tour` | MW4 → Product tour |
| `/partners/*` | MW4 → Partners |
| `/partners/enquiry` | MW4 → Partner enquiry |
| `/why-aivo` | MW4 → Why Aivo |
| `/trust` + subpages | MW5 → Trust Center (5 tabs) |
| `/trust/evidence` | MW5 → Evidence (5 tabs) |
| `/aivo-pad` | MW5 → Pad (5 readiness states) |
| `/contact` | MW5 → Contact |
| 404 / 500 / outage / offline / validation / rate-limit | MW5 → Contact + states picker |
