# Aivo market-ready redesign — proposal (Gate 1)

Read with `audit/findings.md` (F-ids) and `audit/hypotheses.md`. Nothing here is implemented; this is the plan for your approval.

## 1. Direction in one paragraph

Keep the warm system that is already live (cream canvas `#FFFEFA`, forest action `#203E36`, Manrope + DM Sans) and make it the **only** system. The product already has the right bones — truthful state models, an accessible tour, RTL, low-stimulation mode. What makes it look unfinished is drift (46 font sizes, 53 radii, 1,928 hex literals, two primary colours), duplicated chrome, emoji-as-icons, internal surfaces leaking into customer UI, inconsistent naming, and slow marketing pages. The redesign is mostly **subtraction and consolidation**, not a new look.

## 2. Foundations (R1)

**One source of truth:** `packages/design-tokens/tokens.json` → generated `tokens.css` (web, PA, help-center, shop) and native objects (mobile). `packages/brand` becomes assets + contrast helpers + tutor identities only; delete the unused playful-calm / inclusive-warm / steady-signal / role-theme exports after a no-import check (H2).

**Named themes (5, down from ~12 selector families):**
| Theme | Used for | Selector |
|---|---|---|
| `adult` (default) | marketing, parent, educator, customer admin | `:root[data-workspace-theme=warm]` |
| `learner` | learner app, lesson shell | `.theme-learner` (today `.theme-warm` under learner) |
| `operator` | platform-admin (denser, cooler surface) | `.theme-operator` (today `.theme-cool`) |
| `lowstim` | modifier on learner/adult | `[data-lowstim=on]` |
| `high-contrast` | modifier on any | `[data-contrast=high]` |
Classic (`:root` purple) stays as the kill-switch rollback for one release, then retires.

**Type ramp (9 steps, replaces 46 arbitrary sizes).** Manrope for display/headings, DM Sans for everything else; learner body one step larger.
| Token | px / line-height | Use |
|---|---|---|
| `fs.display` | 56/60 (mobile 36/40) | marketing H1 only |
| `fs.h1` | 40/44 (mobile 30/36) | page title |
| `fs.h2` | 28/34 | section |
| `fs.h3` | 22/28 | card title |
| `fs.lg` | 18/28 | lead, learner body |
| `fs.base` | 16/24 | body (minimum for learner) |
| `fs.sm` | 14/20 | secondary, table |
| `fs.xs` | 12/16 | captions, labels (minimum anywhere; replaces 10.5 px) |
| `fs.mono` | 13/20 | ids, code |

**Fonts (H1):** keep **Manrope** (display; strong at large sizes, small file 24.8 KB) and **DM Sans** (body; legible, wide language coverage, 36.9 KB). Keep **JetBrains Mono** only in PA and only `preload:false`. Drop Fredoka, Nunito, Quicksand from default loading (classic rollback loads them lazily). CJK/Arabic/Hindi keep system Noto stacks (already intentional). Mobile loads Manrope 700 + DM Sans 400/500/700 only. Saves ~130 KB per first visit on web.

**Colour roles:** `action.primary` forest (every primary button on every surface), `action.secondary` outline, `brand.purple` only for the logo, learner accents and illustrations (never a CTA, never a pill on adult screens), `status.ok/warn/danger/info` (existing), `fg.1–3` with `fg.3` ≥ 4.5:1 on canvas (warm `slate-400 #8F9C93` is ~2.9:1 — retire it for text; F11).

**Spacing:** existing 4-pt `s.*` scale; page gutters 16/24/32 at 375/834/1440; section rhythm 64/96 px on marketing.
**Radius (4):** `sm 6` (inputs, chips, buttons), `md 8` (cards, rows), `lg 12` (panels, dialogs), `full` (avatars, toggles only). Codemod `rounded-[10/11/12/14/16/18px]`.
**Elevation (4):** `0` flat + border (default), `1` card hover, `2` popover/menu, `3` dialog. No coloured shadows.
**Iconography:** Lucide only, 20 px adult / 24 px learner, 1.75 stroke; **no emoji as icons** (F10). Tutor identities = illustrated avatars, not emoji.
**Illustration / photography:** cloud mascot and tutor robots for learner + onboarding only; adult surfaces use **real product captures** with synthetic learners (H5): a Playwright capture job over the E2E seed (`ppl-*`, `liam`) generating marketing screenshots per locale, labelled "Example with a fictional learner".
**Motion:** 150/250 ms, `ease.standard`; no motion on content entry for learners in lowstim; `prefers-reduced-motion` removes all non-essential transitions.
**Density modes:** learner = comfortable (48 px targets, 1 primary per screen); adult = default (44 px targets); operator = compact (36 px rows, 32 px controls, table-first).

**Guardrails in CI (`ci:design-system`):** block new `text-[Npx]`, hex literals and `rounded-[Npx]` under `apps/**`; block emoji in JSX text outside user content; axe over PA routes too.

## 3. Naming rule (H7, F03)

- Running text and product names: **Aivo** ("Aivo Free", "Aivo Pro", "Aivo Tutor Network", "Aivo Learning" for the company). `AIVO` never in prose; the logo is the only all-caps-looking mark.
- Logo: every surface (web, admin, platform-admin, mobile, emails, OG cards) uses the existing Aivo logo asset (`apps/web/public/assets/aivo-logo-purple.png`, white variant on dark; mobile `apps/mobile/assets/aivo-logo-purple.png`) — never a typed "Aivo" wordmark. Alt text "Aivo Learning" (current shells say "AIVO Learning"). R1 adds an SVG export of the same mark to `packages/brand` so it stays crisp and light (the PNG is 3935×1585, 197 KB).
- All product nouns come from `packages/public-terminology`; add an i18n lint that fails on `AIVO` in `apps/*/messages/**` except the platform-admin internal banner key.
- Every public claim (incl. `auth.*`) through `public-claims-registry`; remove "trusted by school districts across the country" until registered (F04).

## 4. Information architecture per role

| Role | Home primary action | Nav (≤ 7 + More) | Changes |
|---|---|---|---|
| Visitor (parent) | **Start my child's free assessment** | Families · Schools & districts · Pricing · Trust · Log in · Start free | Platform/Partners/Shop to footer + audience pages; home 10 → 6 sections (Hero, How it works in 3 steps, Price teaser, Proof via Trust, Audience split, Final CTA); cookie bar ≤ 72 px (F16, F20) |
| Visitor (district) | **Book a discovery call** (shown when on Schools pages and as the second hero CTA) | same | Pricing gets Families / Schools toggle (F21) |
| Parent / caregiver | Next setup step, then "Today for {learner}" | Home · Progress · Living IEP · Messages · Calendar · More | Caregiver = parent shell with capability-scoped sections (merge 11 twins, F15); one logo; no promo card in nav (F14) |
| Learner | **One** "Start: {next step} · {min}" | Home · Learn · My work · Rewards | Other choices below; rail ≥ 834 only; no hamburger + rail (F08, F24) |
| Teacher / therapist | Top item of today's queue (review, session, IEP task) | Home · Students · Review queue · Calendar · IEP · More | Title once; name never an id (F09) |
| District admin | First unresolved setup or attention item (roster, SSO, IEP overdue) | Overview · Schools · People · Learning · Compliance · Data & ops · Settings | 25 items → 7 groups; `/admin/evidence` moves to PA (F05); one page-state banner (F17); index pages for `/admin/compliance`, `/admin/receipts` |
| School admin | Today's roster/attendance exceptions | Overview · Learners · Staff · Classes · Reports · Settings | same shell, scope bar |
| Aivo staff (PA) | ⌘K search (tenant/user/ticket) | Left rail with 7 groups (Command, Intelligence, Customers, Learning, Operations, Trust, Admin) | Replace 11+ horizontal sub-tabs with rail sub-items (F13); bring `AdminDataGrid` (already complete in PA) to customer admin tables; KPI+list one state (F12) |
| Mobile parent / learner | Same as web | Tab bar = nav-registry `phoneTab` entries (≤ 5) | Retire `*Canonical` twins; email-first sign-in, role after identity (F18, F19) |

`packages/nav-registry` stays the single nav source; add `primaryAction` per role home and a CI parity check that web + mobile render the same ≤ 5 phone tabs.

## 5. Component changes

- **`RoleHomeShell`**: slots `title`, `primaryAction` (required), `attention`, `sections`; enforces one primary button; greeting via `identity-display.displayNameFor()` (name → email local-part → localised role noun; never an id).
- **`PageState`** (from `ui-state-contracts`): one page-level banner component; KPIs/lists consume the same section state; empty-positive captions suppressed when page health ≠ current.
- **Buttons**: primary (forest), secondary (outline), tertiary (text); 3 sizes by density; no gradient buttons.
- **Chips/pills**: one `Badge` (neutral/ok/warn/danger/info), 6 px radius, 12 px text; replaces purple eyebrow pills.
- **Cards**: `Card` (8 px, border, elevation 0→1 on hover); `KpiCard` with value / unknown / permission-limited states, source + freshness line in `fg.2`.
- **Tables**: `AdminDataGrid` everywhere in PA and customer admin; card mode < 834 px.
- **Auth**: `AuthChooser` email-first + social row + "Other ways" disclosure.
- **Consent**: `ConsentBar` compact.
- **OG cards**: `opengraph-image.tsx` per route family (home, families, institutions, pricing, trust, tour), 1200×630, generated from tokens.
- **Icons**: `Icon` wrapper over Lucide; tutor avatars as SVG.

## 6. Performance plan (F01)

Marketing routes → static/ISR with cacheable HTML (`s-maxage`, stale-while-revalidate); hero as server component with zero client JS; nav dropdowns and consent as tiny islands; defer tour/FAQ/shop/app-download hydration to visibility; drop unused fonts (F22); JS budget 170 KiB / route enforced in CI; Lighthouse CI on mobile profile for `/`, `/pricing`, `/families`, `/institutions`, `/signup` with LCP ≤ 2.5 s, TBT ≤ 200 ms, CLS ≤ 0.1. Field INP via existing RUM if available.

## 7. Conflicts among prior handoffs — recommendation

| Conflict | Sources | Recommendation |
|---|---|---|
| Which token source is canonical | `packages/brand/src/tokens.ts` ("single source of truth") vs CI-enforced `design-tokens/tokens.json` | `design-tokens` wins (it is enforced and consumed); brand keeps assets/helpers only |
| Classic purple vs warm Shop language | classic `:root` purple + gradients still in code; PR #299/#300 made warm default and "Shop visual language on every surface" | Warm for everything incl. learner; purple = brand mark + learner accents; classic kept one release as rollback |
| Learner typography | classic: Quicksand/Fredoka for learners; warm: DM Sans everywhere | DM Sans one step larger for learners (legibility, fewer bytes); revisit only with learner testing evidence |
| "AIVO" vs "Aivo" | marketing/pricing strings vs public-terminology | "Aivo" (§3) |
| Admin enterprise design (`docs/admin-enterprise-design`, two-context system) vs warm theme | admin docs specify a separate operator look | Keep two contexts as **themes of one system** (`adult` + `operator`), same components and tokens |
| Parent vs caregiver | separate route trees | One family shell, capability-scoped (caregiver = restricted parent) |
| Evidence dashboard placement | built under `/admin` for district | Move to PA; design a customer "Implementation evidence" later if wanted |
| Free plan vs trial language | "Start Free Trial" legacy keys vs "Free is a plan, not a trial" | Free = plan; "trial" only for paid plans; delete legacy keys |

## 8. Benchmark (desk review of public product pages, no accounts created)

| Product | Pattern worth adopting |
|---|---|
| Khan Academy / Khanmigo | Audience split on first screen (Learners / Teachers / Parents) with one CTA each; plain-language price for families vs "free for teachers" |
| IXL | Skill-level "what to do next" recommendations as the single home action; strong per-standard progress tables for adults |
| Prodigy Education | Parent vs teacher entry split at signup; parent upgrade value shown inside the parent dashboard, not on marketing alone |
| ClassDojo | One-tap teacher home ("today"), very short nav, consistent illustration system across web and mobile |
| Seesaw | Family-friendly multi-language messaging and clear school-vs-family account separation |
| Frontline Education (IEP / special education) | Compliance-first district dashboard: deadlines/overdue at the top, every number linkable to the record, exportable audit |

## 9. Phased plan (after Gate 1 approval)

| Phase | Scope | Findings | Effort |
|---|---|---|---|
| R1 Foundations | Theme consolidation, type/radius/elevation tokens, font diet, `Icon`, `Badge`, `Card`, `PageState`, `displayNameFor`, CI guardrails; codemod per package | F06 F07 F09 F10 F22 | L (≈1.5 wk) |
| R2 Marketing & acquisition | Header/IA, home 6 sections, pricing toggle, consent bar, OG cards, SITE_URL/noindex, naming + claims, perf budget | F01 F02 F03 F04 F16 F20 F21 F26 | L (≈1.5 wk) |
| R3 Role homes & onboarding | `RoleHomeShell` v2, learner one-action today, parent/caregiver merge, teacher/therapist, auth chooser, `/onboarding` + `/family` index | F08 F14 F15 F19 F24 F25 | L (≈1.5 wk) |
| R4 Customer admin | Nav groups, page-state banner, move evidence, compliance/receipts indexes | F05 F14 F17 | M (≈1 wk) |
| R5 Platform admin | Rail nav, contrast, KPI/list state, env chip; port AdminDataGrid to customer admin | F11 F12 F13 | M (≈1 wk) |
| R6 Mobile | Tokens/fonts, tab parity via nav-registry, retire twins, sign-in order, false reset banner | F15 F18 F19 F27 | M–L (≈1–1.5 wk; needs staging test accounts) |
| R7 Help center / shop | Apply tokens, header/footer, type ramp | F06 | S–M |

Each phase = its own reviewable diff grouped by work package; all uncommitted until Gate 2.

## 10. Prototype

`design/prototype/index.html` (open directly; no server) — before (screenshots) / after (static HTML on the generated `tokens.css`) for the ten required views.
