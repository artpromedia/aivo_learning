# D15 area 7 · Email and print layouts for Devin

D23 opens document design after the public site. This handoff covers the five approved layouts in [BRIEF §3.9](BRIEF.md#39-documents). The service routes and fields below were checked at `0023b6ae`. Devin owns rendering and delivery. No service, flag, route, permission or dependency changes accompany this handoff.

## Approved sheets

Open either sample locally with its sibling assets. Each link selects one sheet. For output take the sheet alone. Omit the preview rail, sample markings, language switch, print controls, example people, example dates, sample links and scripts.

| Document | English | Arabic | Use |
| --- | --- | --- | --- |
| Sign-in code | [English](../../../../design/samples/2026-12-one-product/documents.html#code-email) | [العربية](../../../../design/samples/2026-12-one-product/documents-ar.html#code-email) | First-party mail only |
| Invitation | [English](../../../../design/samples/2026-12-one-product/documents.html#invitation) | [العربية](../../../../design/samples/2026-12-one-product/documents-ar.html#invitation) | Review the offered role |
| Report ready | [English](../../../../design/samples/2026-12-one-product/documents.html#report-email) | [العربية](../../../../design/samples/2026-12-one-product/documents-ar.html#report-email) | Open the signed-in workspace |
| Progress report | [English](../../../../design/samples/2026-12-one-product/documents.html#report) | [العربية](../../../../design/samples/2026-12-one-product/documents-ar.html#report) | Authorized observations only |
| Family IEP copy | [English](../../../../design/samples/2026-12-one-product/documents.html#plan-copy) | [العربية](../../../../design/samples/2026-12-one-product/documents-ar.html#plan-copy) | **Reference only. Choice 20 keeps today's export.** |

## Name, language and fonts

Use **Aivo Learning** wherever the product is named, including the official logo's alternative text. [Owner decisions](../DECISIONS.md) D15 and D23 and [B1.13, B1.28–30](../switch-on/owner-gates.md) govern this handoff. Set `lang` and `dir` on the root. Use the recipient's catalogue for the subject, preview, HTML, plain text, headings, dates, numbers, time zone, source line and page count. Keep user content in its recorded language. Isolate names and mixed-script text, preserve chronological order in Arabic and keep codes left to right.

| Locale | Direction | Text and logo alt | Font for the script |
| --- | --- | --- | --- |
| en | ltr | Aivo Learning | Inter |
| es | ltr | Aivo Learning | Inter |
| fr | ltr | Aivo Learning | Inter |
| de | ltr | Aivo Learning | Inter |
| pt | ltr | Aivo Learning | Inter |
| zh | ltr | Aivo Learning | Noto Sans SC |
| ja | ltr | Aivo Learning | Noto Sans JP |
| ko | ltr | Aivo Learning | Noto Sans KR |
| ar | rtl | Aivo Learning | Noto Sans Arabic |
| hi | ltr | Aivo Learning | Noto Sans Devanagari |

B1.28 approves Inter plus open-licence script fonts shipped as files. The samples include `assets/inter.woff2`, `inter-bold.woff2`, `arabic.woff2` and `arabic-bold.woff2` with `Inter-OFL.txt` and `Noto-LICENSE.txt`. The other Noto families above are [Devin's proposed choices](documents.md). Verify their actual files, licences, worker packaging, glyph coverage and embedding before shipping. Embed fonts locally for selectable PDF text. Give mail a script-capable system fallback when clients block custom fonts.

## Common page

Use `system.css` and `documents.css` next to the samples for measurements. The original logo in each sheet matches `apps/web/public/assets/aivo-logo-purple-sm.png` byte for byte. Place the intact image once at the reading edge with its proportions preserved. Embed it in print. In email use the approved absolute asset URL from the trusted asset base and keep the alternative text readable with images off.

Derive service constants from D1 in `packages/design-tokens/src/generated/tokens.css:5–19`. Use `--access-page` behind the white `--access-surface`, `--access-soft` for grouped guidance, `--access-line` for dividers, `--access-ink` for primary text and the action fill, white action text, `--access-muted` for source lines and `--access-focus` for focus. The proposed `@aivo/design-tokens/document` export is absent from `packages/design-tokens/package.json:16–21`. Coordinate that generation with the lead before importing it.

**Email.** Centre a fluid column up to 680 px. Use 20–44 px padding, 18 px at or below 650 px, 16 px body at 1.55 line height, 14 px metadata, a 25–32 px heading and 22 px between body groups. Order the content as logo, document type, heading, send time with zone when supplied, message, one action where applicable, then safety or privacy guidance. Keep the action at least 44 px high. Inline email-safe styles. Preserve reading order, wrapping and plain-text parity with styles and images disabled.

**Print.** Use white paper, 15 mm vertical and 16 mm horizontal margins on A4 and Letter. Use a 100 px logo, 20 pt title, 13 pt sections, 11 pt body at 1.4 line height (1.55 for Arabic), 10.5 pt metadata and 12 px block spacing. Keep section titles with their first lines, repeat table headers and avoid splitting rows. Let long records flow across pages. Repeat the source, its time with zone and the actual localized page number and total. Check monochrome output and text extraction. A sample's single-page footer is illustrative.

## Email field mapping

All references in this section are under `services/comms-svc/src/lib/`. `email-layout.ts:13–86` supplies the current shell, asset URL and legacy English typography. `templates.ts:13–83` defines the data, message output, tracking rules and URL checks. Keep escaped dynamic content, validated destinations, subscription rules and security restrictions across `subject`, `html` and `text`. Never substitute a sample destination for an absent or invalid URL.

1. **Code.** `templates.ts:760–777` maps `mfa_code` to `renderMfaCode`. Put the issuer's `code` after the instruction, followed by expiry guidance and the unexpected-request warning. Group six digits 3 + 3 left to right, with one readable, selectable value and an equivalent plain-text value. The specimen dots are decorative. Replace the current all-zero fallback with an explicit missing-input failure before delivery. Keep the real code out of the subject and preview. Do not invent an expiry. B1.29 leaves Clerk delivery unchanged. B1.30 uses a passive sign-up check and an emailed fallback, without a puzzle. The MFA layout does not establish a fallback event or change sign-up behaviour.
2. **Invitation.** `templates.ts:316–354` supplies `collaboration_invite` with `role` and `acceptUrl`. Describe the offered role, ask the recipient to sign in with the invited address, explain that opening grants no access and link to review before acceptance. Keep learner details out of the invitation, including the subject. The present template uses `learnerName` and `inviterName`. For `district_admin_invite`, `parent_invite`, `school_admin_invite` and `teacher_invite` use each template's `inviteUrl` (lines 843, 864, 1350 and 1370). Use staff, parent or caregiver wording appropriate to the actual recipient. Keep the original expiry and acceptance flow.
3. **Report ready.** Show the actual period, a short description and one link to authenticated progress. Keep names, results and files inside the workspace. `progress_report` (lines 600–628) is currently a digest with `period`, `dashboardUrl`, statistics and `unsubscribeUrl`. Confirm the sending event before using a readiness notice in its place. Preserve opt-out handling. The distinct `parent_iep_progress_report_ready` (lines 1716–1739) uses `period`, `evidenceState` and `reportUrl`. Keep incomplete-evidence wording and distinguish practice from a school-issued report.

## Progress report

Start with the authorized learner identity and reporting period, then the summary and observations by subject. Pair each patterned support bar with a labelled table of the same counts, dates, observer, setting and observation type. Separate practice from later checks and identify evidence still due. Show a proposal only with its recorded origin, named decision maker and actual decision state. Preserve today's support terms. Never equate a reminder with a prompt or infer observed counts from mastery percentages. Distinguish a measured zero from missing, stale, failed and denied reads.

| Existing path | Available content and limits |
| --- | --- |
| `apps/web/src/components/parent/views/ReportsView.tsx:103–150` | `buildReportLines` uses `summary`, `datasetVersion`, `sourceAsOf` or `generatedAt` and conditional mastery, IEP and lesson data. Label the generation time separately if the source time is absent. |
| `apps/web/src/components/caregiver/CaregiverViews.tsx:481–511` | Keep `caregiver.reports.download` and the current scope. Use supplied `periodLabel` and `domainLines`. Never borrow the parent read. |
| `services/reports-svc/src/registry/role.reports.ts:89–112,187–203` | `role.learner-reports` reads `/api/family/learners/:learnerId/reports`. Available report fields include `title`, `summary`, `baselineSummary`, `currentSummary`, `supportSummary` and `domainLines`. These summaries alone cannot populate the sample's dated attempts, observer, setting or decision maker. Leave unsupported sections unavailable. |

**Renderer gap.** Web downloads use `apps/web/src/lib/download.ts:59,158–172` with Helvetica and WinAnsi. `services/reports-svc/src/routes/role-exports.ts:224–245` uses `encodeRoleReportPdf` in `src/runners/formats.ts:78–79` and `packages/admin-contracts/src/server/text-pdf.ts:60–62,135–136`. The separate table runner `services/reports-svc/src/runners/pdf.ts:58–86` can return HTML when optional Playwright is absent. Never label HTML as a PDF. A dependable Unicode renderer and authorized evidence read remain outstanding. Adding Playwright to the service needs lead approval under rule 9 ([finding 30.6](../lead-status.md)). Keep filenames free of learner names, for example `progress-YYYY-MM-DD.pdf`.

## Family IEP copy stays as it is

**Choice 20 holds the localized family PDF.** Preserve choices 18–27, including current access, legal wording, plan changes, notices and support vocabulary. The sample describes visual hierarchy only. Do not add a route or change delivery.

The guardian-checked `GET /api/iep/learners/:learnerId/export/parent-package` in `services/iep-svc/src/routes/exports.ts:248–335` returns JSON. Read `planStatus` before describing an active version. `activeVersion.versionNumber` and `effectiveStart` identify the plan in force. Keep `scheduledVersion` separate. The goals use `domain` and `statement`, accommodations carry `name`, `description` and `settings`, and `servicePrescriptions` has `serviceType`, `frequencyCount`, `frequencyPeriod` and `sessionMinutes`. A prescription records planned service. It cannot prove delivery. `plan.annualReviewDue` gives the review date and `exportedAt` the generation time. This response alone does not establish the sample's named manager, provider, message target or proposed revision. Exclude internal IDs, draft text and staff notes.

The existing web export in `apps/web/src/app/api/iep/[learnerId]/export/route.ts:10–36` returns a download URL on POST and serves HTML on GET. Flag the learner name in the legacy filename at `apps/web/src/server/services/iep/service.ts:657–670` to Devin separately. No replacement PDF is authorized here.

## Verification boundary

At `0023b6ae` the five approved sheets in English and Arabic fit 320, 390, 834, 1112 and 1440 px in offline Chromium (50 checks). All 20 A4 and Letter preview prints contained extractable text, including Arabic in each Arabic sheet. These are sample prints. Service output, mail clients, screen readers, long records, font embedding in workers and the eight other languages still require renderer tests. Include invalid links, incomplete evidence, denied access, missing fonts and mixed-script dates in those tests.

## C10 Area 7 renderer check at `ae997ed9`

Devin's `43e88a51` adds three email renderers and updates the table report runner. I checked the functions locally with Node 24.24.0. The five approved sheets above remain the design reference. I sent no mail and did not run a production worker.

- **Email.** With the same inputs, all three subjects and plain-text messages matched English in each of es, fr, de, pt, zh, ja and ko (21 of 21). None matched English in ar or hi. `services/comms-svc/src/lib/document-layout.ts:167–178` falls back to English for seven catalogues. The service source search found definitions only. Devin should complete those translations and test the subject, preview, HTML and plain text per recipient before connecting delivery.
- **Reports.** The local runner returned `text/html; charset=utf-8` starting with `<!doctype html>`. In `services/reports-svc/src/runners/`, `engine.ts:201–213,237–238` retains the requested extension from `formats.ts:74` even for this fallback. Devin should test that the stored suffix, content type and bytes agree when the browser is missing. The date-only filename helper has no service caller. The parent and caregiver views still use `downloadPdf` at lines 521 and 507. Keep the authorized reads separate when connecting the family renderer.
- **Rollout.** The five readers in `apps/web/src/lib/one-product/area-flags.ts` cover web pages. The lead should confirm how document delivery is gated before switching templates. Choice 20 still holds the family IEP copy.

Run from the repository root to repeat the checks.

```bash
(cd services/comms-svc && TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import * as d from './src/lib/document-layout.ts'
const mail = locale => [
  d.renderSignInCodeDocument({locale, code:'123456'}),
  d.renderInvitationDocument({locale, roleLabel:'Teacher', acceptUrl:'https://example.test/accept'}),
  d.renderReportReadyDocument({locale, periodLabel:'2026', reportUrl:'https://example.test/report'})
]
const en = mail('en')
for (const lang of Object.keys(d.DOCUMENT_LOCALE_SPECS))
  console.log(lang, mail(lang).filter((m,i) => m.subject === en[i].subject && m.text === en[i].text).length)
JS
)
node --input-type=module <<'JS'
import {renderReportPdf} from './services/reports-svc/src/runners/pdf.ts'
const pdf = await renderReportPdf('Test', [], [], {locale:'ar'})
console.log(pdf.contentType, pdf.buffer.toString('utf8',0,15))
JS
rg -n 'render(SignInCode|Invitation|ReportReady)Document|buildProgressReportFilename|downloadPdf\(' services/{comms-svc,reports-svc}/src apps/web/src/components/{parent/views/ReportsView,caregiver/CaregiverViews}.tsx
```
