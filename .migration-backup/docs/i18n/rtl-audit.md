# RTL (Right-to-Left) Audit — Arabic

Arabic (`ar`) is the one shipped RTL locale. RTL must be a fully mirrored experience, not just
translated text. The contract recognizes a wider RTL set (`ar, he, fa, ur, ps, sd, yi, dv`) so a
future RTL locale lays out correctly, but only `ar` is active today.

## Direction source of truth

`dirForLocale(locale)` / `isRTL(locale)` come from `@aivo/i18n-contract` and are tolerant of
region suffixes (`ar-SA` → rtl). Every surface derives direction from there — no surface
hardcodes `dir`.

## Web (`apps/web`, `apps/help-center`)

| Area | Status | Notes |
|---|---|---|
| Root `<html dir>` | ✅ | `layout.tsx` sets `dir={dirForLocale(locale)}` from the contract |
| Locale negotiation → direction | ✅ | request config + middleware resolve locale; direction follows |
| Logical CSS (margin/padding/inset/border, `text-align: start`) | ⚠️ partial | Tailwind logical utilities used in newer surfaces; **physical properties remain in older components** and are the audited replacement work (Phase 5). Replace `ml-/pl-/left-/right-/border-l` and `text-align:left` with `ms-/ps-/start-/end-/border-s` and `text-align:start`. |
| Directional icons (chevrons/back/forward), carousels, progress, timelines | ⚠️ review | Audit per-component for mirrored glyphs; numerals/codes/URLs stay LTR |
| Mixed RTL/LTR (numbers, codes, phone) | ✅ helper | `@aivo/i18n-contract/format` `withLatinDigits()` keeps codes/PINs Western-digit and LTR |
| Mirrored visual-regression tests for `ar` | ❌ TODO | Add Playwright snapshots in `ar` for critical screens (Phase 5/7) |

## Mobile (`apps/mobile`)

| Area | Status | Notes |
|---|---|---|
| RTL detection at runtime | ✅ new | `LocaleProvider` calls `I18nManager.allowRTL(true)` and `forceRTL(isRTL(locale))` |
| Native layout flip | ⚠️ restart | RN mirrors fully only after a reload; the provider exposes `needsRestart` so a settings screen can show a **localized restart prompt** (then `expo-updates` `reloadAsync()`). Until reload, text is Arabic but some layout stays LTR — matches the brief's guidance. |
| Device language → Arabic | ✅ new | `detectDeviceLocale()` (Hermes `Intl`) selects `ar` on Arabic devices |
| Per-component logical styles | ⚠️ review | StyleSheets using `marginLeft`/`left` should move to `marginStart`/`start`; tracked |
| Device QA in Arabic | ❌ TODO | Requires a real iOS/Android run (not possible in CI export); on the Phase 5 checklist |

## Definition of done for RTL

- [ ] All audited RTL-sensitive web components use logical properties (gate: `i18n:rtl:check`).
- [ ] Mirrored Playwright snapshots for `ar` on the critical journeys pass.
- [ ] Mobile Arabic device QA confirms full mirroring after the localized restart flow.
- [ ] Numerals, codes, phone numbers, and URLs verified LTR within RTL context.
