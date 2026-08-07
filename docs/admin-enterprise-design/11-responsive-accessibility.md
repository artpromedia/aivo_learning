# 11 — Responsive Navigation, Accessibility, Localization

## Responsive navigation (gap H)

**Customer admin** (district/school/SPED — extends unified W4 system with admin chrome):
- ≥1280: persistent 256px sidebar, grouped per 02, badges (tasks/notifications)
- 1024–1279: collapsible 72px icon rail (tooltips + accessible names)
- 768–1023: 88px rail (icon + ≥11px label) + drawer for overflow
- <768 (mobile web): top bar (org chip, page title, bell) + 4 labeled bottom tabs + More — tabs per role (as built in `ADMIN_PHONE_TABS`, `apps/web/src/components/shell/nav-config.tsx`): District {Overview, Learners, Compliance, Reports & exports}+More; School {Overview, Classes, Import, Reports}+More; SPED {Today (`/admin`), Reviews, Caseload, Interventions}+More — the redesign replaced the earlier SPED "Meetings" tab; the SPED families/consent console stays one tap away in More
- 200% zoom: desktop widths behave as the 640–720px class → rail + drawer, no horizontal scroll of chrome
- Always visible: current role area label (exists), org name + orgKind chip, school chip/switcher (school-scoped roles), ScopeSwitcher for multi-school SPED leads; nav never disappears at any width (kills `hidden lg:flex` for admin group)

**Platform Admin** (desktop-first, but resilient):
- ≥1280 wide 264px sidebar (exists) · 1024–1279 compact 76px rail · <1024 and 200% zoom: drawer behind a labeled menu button (internal banner + env chip remain always visible — they never collapse)
- ⌘K command palette (exists) advertised in drawer mode as primary jump; step-up + impersonation chips relocate into a status row under the banner at narrow widths
- Keyboard: skip link, roving tabindex, `aria-current="page"`, Esc closes drawer/palette w/ focus restoration

## Accessibility (WCAG 2.2 AA)

- Keyboard-only completion of every journey in 13 (test-mapped in 16); focus visible (2px primary, offset 2 — token); focus trap + restoration in Modal/Drawer/StepUpDialog; icon-only controls carry names (kebab = "Actions for {row}")
- Tables: `aria-sort` on sortable headers + Enter/Space toggling (fixes D7); row-selection checkboxes labeled "Select {name}"; bulk bar announced via live region; table→card transform <768 preserves DOM order + labels
- Menus/dialogs: real menu semantics for kebab/palette; dialog `aria-describedby` = consequence copy; ConfirmDialog default focus = Cancel for destructive ops
- Mutations: live region announces lifecycle transitions ("Saving… Saved. Receipt available"); background jobs use `role="progressbar"` + value text
- Charts (gap J): every chart = `ChartCard` w/ accessible name/description, period, source, updated-at; "View as table" toggle (tabular equivalent, same data, exportable where authorized); series differentiated by pattern + shape + label, never color alone; keyboard-focusable points w/ value announcements; empty/partial/unavailable states textual
- Non-color status everywhere: badges pair glyph + text (StatusBadge/RiskBadge/FreshnessBadge contracts)
- Targets ≥44px web; zoom 200% reflow (no fixed-height text, no clipped sticky headers); high contrast token overlay; reduced motion honored (existing global rule)
- No critical text <11px (kills 9–10.5px-only labels where they carry meaning; 10.5px table headers keep an accessible full-text name)
- RTL: customer admin fully mirrored (logical properties, mirrored rails/tables/timelines/charts axis order); platform admin LTR-only per documented policy (04)

## Localization

- Customer surfaces: zero embedded copy — all keys under `admin.*` namespaces incl. every state/receipt/policy string; locale-aware dates/times/numbers/percent/currency/plurals/relative-time via i18n-contract format helpers; long-string resilience (+35% de/fr headroom; org names ellipsize w/ full-name tooltip + accessible name)
- Sponsor terminology: `org.term.*` catalog keyed by orgKind (02) — every "district/school" string resolves through it
- Platform Admin: English-only policy documented in 04; copy centralized in `copy.ts` (A1) so audits + future locales are possible
- RTL + long-label fixtures in the responsive matrix (16)
