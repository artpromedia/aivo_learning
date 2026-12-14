# Documents proposal: emails and PDFs (D15 Phase A.4)

**Author:** Devin
**Branch:** `integration/platform-redteam-2026-12-13`
**Refs:** FA-6, AU-14, IA-4, MT-13, MT-15, BRIEF §8 item 28

---

## 1. How emails and PDFs are rendered today

| Document surface | Current implementation (`file:line`) | Current visual / i18n / font gaps |
|---|---|---|
| **Transactional & invite emails** | `services/comms-svc/src/lib/email-layout.ts:13-80` + `services/comms-svc/src/lib/templates.ts` | Hard-coded legacy palette (`#7C3AED`, `#5B21B6`, page bg `#F1F5F9`), legacy fonts (`Fredoka` / `Nunito` via Google Fonts), hard-coded `<html lang="en">` (no `dir="rtl"` for `ar`), English-only strings, and recipient-role copy bugs (`AU-14`: e.g. `"your child"` used on teacher/staff invitations). |
| **Admin / analytics PDFs** | `services/reports-svc/src/runners/pdf.ts:20-80` | Inline HTML with hard-coded accent `#4f46e5`, `system-ui,sans-serif`, English header `"generated ..."`, optional Playwright Chromium worker (falls back to raw HTML bytes when Playwright is absent). |
| **Family progress report PDF** | Client-side builders in `apps/web/src/components/parent/views/ReportsView.tsx:101-160` and `CaregiverViews.tsx:473-490` → `apps/web/src/lib/download.ts:59-174` | **Broken for non-Latin locales (`FA-6`):** hard-coded English body & `"Page X of Y"` footer; embeds Type1 Helvetica (`WinAnsiEncoding`); `toPdfSafeText` strips Latin accents (`José` → `Jose`) and outputs literal `\uXXXX` for every character above U+00FF (`ar`, `hi`, `zh`, `ja`, `ko`). Filename strips non-ASCII and leaks learner name (`IA-28`). |
| **Family IEP export** | `apps/web/src/server/services/iep/service.ts` (`exportIep` / `renderIepExport`) | Server-rendered HTML download, English-only, legacy styling, not a printable localized PDF with embedded Unicode fonts. |

---

## 2. Generated design-token constants for services

To keep `comms-svc`, `reports-svc`, `family-svc`, and `iep-svc` synchronized with the current visual system (`#F9F8FE` cool white page, white cards, violet-tinted ink `#28233F`, Inter typography, blue focus ring `#1649AD`, single violet brand accent) without duplicating hex literals:

- **Source of truth:** `packages/design-tokens` (already built by `pnpm turbo build --filter="./packages/*"`).
- **Proposed addition (Phase B):** Generate a zero-dependency TypeScript/ESM constants entry point `@aivo/design-tokens/document` (`packages/design-tokens/src/generated/document-tokens.ts`) from the same token source that builds `tokens.css`:
  - `PAGE_BG = "#F9F8FE"`
  - `CARD_BG = "#FFFFFF"`
  - `INK = "#28233F"` (adult primary button fill + body ink)
  - `MUTED_INK`, `BORDER_SUBTLE`, `BRAND_VIOLET`, `STATUS_TONES`
  - `FONT_SANS = "'Inter', Arial, sans-serif"`
  - `BRAND_NAME` (from the owner's brand-name decision) and `OFFICIAL_LOGO_URL`
- **Consumers:** `services/comms-svc/src/lib/email-layout.ts`, `services/reports-svc/src/runners/pdf.ts`, and the new server-side family report / IEP PDF renderers import `@aivo/design-tokens/document` directly. No hand-typed hex codes remain in email or PDF templates.

---

## 3. Server-side PDFs for the family report and family IEP copy

- **Move family report & IEP PDF generation off the browser** (retire `downloadPdf` Type1 Helvetica writer for family reports in `apps/web/src/lib/download.ts`).
- **Rendering path:** Reuse `reports-svc`'s Playwright Chromium HTML-to-PDF pipeline (or a shared HTML-to-PDF renderer backed by the same worker) with:
  1. **Localized HTML templates** taking `locale` (`en`, `es`, `fr`, `de`, `pt`, `ar`, `hi`, `ja`, `ko`, `zh`) and setting `<html lang="{locale}" dir="{locale === 'ar' ? 'rtl' : 'ltr'}">`.
  2. **Embedded Unicode fonts shipped as repo/container assets** (no external Google Fonts network fetch in PDF workers; deterministic offline rendering):
     - Latin / European: **Inter** (SIL OFL)
     - Arabic (`ar`): **Noto Sans Arabic** (SIL OFL)
     - Devanagari (`hi`): **Noto Sans Devanagari** (SIL OFL)
     - CJK (`ja`, `ko`, `zh`): **Noto Sans JP / KR / SC** (SIL OFL) — *font licence & bundle choice awaits owner sign-off on BRIEF §8 item 28*.
  3. **Safe filenames (`IA-28`):** Use opaque date + document type (`aivo-progress-report-2026-12-13.pdf`, `aivo-iep-summary-2026-12-13.pdf`) — never put the learner's name in URLs or `Content-Disposition` filenames.
  4. **Hermetic verification (Phase B):** Render an Arabic (`ar`) and a Hindi (`hi`) report PDF in test, extract text/glyphs, and assert real Unicode characters appear with zero `\uXXXX` escapes and `dir="rtl"` for `ar`.

---

## 4. Localized auth & invitation emails and role-appropriate copy (`AU-14`)

- **Localization:** Pass the recipient's `locale` (from user preference, invite payload, or `Accept-Language`, defaulting to `en`) into `comms-svc` template rendering. Load strings from a shared localized email catalogue covering all 10 locales, setting `<html lang="..." dir="rtl|ltr">` on `emailShell`.
- **Role-appropriate copy (`AU-14`):** Parameterize every invitation and notification template by `recipientRole` (`parent`, `caregiver`, `teacher`, `therapist`, `school_admin`, `sped_lead`, `district_admin`, `community_facilitator`, `counselor`, `paraprofessional`, `case_manager`, `intervener`, `school_nurse`):
  - Only `parent` receives *"your child"*.
  - `caregiver` receives *"the learner you support"* / learner's first name when permitted post-acceptance (never before acceptance per `permissions.csv` line 93).
  - `teacher`, `therapist`, and school staff receive *"a student at {school}"* / *"your school workspace"* — never *"your child"*.
- **Brand & visual alignment:** Replace `#7C3AED`/`#F1F5F9`/`Fredoka`/`Nunito` in `email-layout.ts` with `@aivo/design-tokens/document` (`#F9F8FE` page, `#FFFFFF` card, `#28233F` ink primary CTA, `Inter` font stack, official logo asset).

---

## 5. Surfaces Clerk renders that Aivo cannot directly template

When Clerk owns authentication under V2:
- **Clerk-delivered emails/SMS** (email OTP verification codes, magic links, password reset codes, new-device security alerts, and SMS OTPs) are rendered and sent by **Clerk's own email/SMS engine**, not `comms-svc`.
- **What Aivo CAN configure in Clerk (lead-owned, not Devin code):** Clerk dashboard branding (logo, primary color `#28233F`, app name) and custom Liquid templates per Clerk email type (note: Clerk's per-locale template support is bounded by Clerk's instance configuration).
- **What Aivo CANNOT change in code:** Clerk's internal OTP delivery pipeline, Clerk's default fallback copy when a custom template is not configured, and Clerk's hosted security-alert envelope. All Aivo-owned invitations (caregiver, teacher, therapist, district/school staff, sponsor facilitator, IEP notices, and family reports) remain in `comms-svc` / `reports-svc` and will be 100% localized and token-driven by Aivo.
