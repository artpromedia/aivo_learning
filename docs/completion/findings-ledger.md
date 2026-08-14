# Production-readiness findings ledger

Remediation of the UI audit handoff (`handoff_remediation/`, baseline
`main` tree `babc630db105`, re-verified against `cd78fb6`) plus the findings
the widened scanners surfaced during the sweep. Every finding below is
**resolved** on this branch; none were waived, baselined, or allowlisted.

Commits:

- `63993aa` — Finding C (check1.txt + source-hygiene gate)
- `3897c90` — Finding A (durable notification read state, D-01..D-05)
- `b23a773` — Finding B (durable attachments, D-06..D-08)
- `c1611e7` — Finding D + Phase 1 (four-app scanners, route/control contract)
- `17534b7` — Console State Pass (F17–F26, coupons guard, D-09..D-11)

## Handoff findings (F1–F26)

| ID | P | Area | Finding | Resolution |
|---|---|---|---|---|
| F1 | P0 | platform-admin | Mark-read mutated local React state only; fetch commented out; state lost on reload/other devices | `platform_operator_notification_reads` table (migration 0223+down); POST `/:id/read`, `/:id/unread`, `/read-all {beforeTs}`, DELETE `/:id` in admin-svc — idempotent upserts keyed to the operator from the verified JWT; optimistic UI with 3-retry rollback; durable on fresh GET (handler tests) |
| F2 | P0 | platform-admin | Notification rows were clickable `<div>`s with no destination or keyboard path | Rows are `<Link>`s to real console destinations (`/platform/security`, `/platform/audit`) with sibling read-toggle + dismiss `<button>`s; tone word + unread state in the accessible name; scanner now fails this class repo-wide |
| F3 | P0 | help-center | Attachment bytes discarded; success screen implied a stored file | Upload-first pipeline: validate (ext/MIME/magic/size) → clamd scan → object storage (S3/local) with sha256 → metadata row; submit claims ids transactionally with the request insert; success only after durable state; byte-for-byte round-trip tests |
| F4 | P1 | platform-admin | No pending/failure/rollback/retry on notification mutations | Per-row pending dim + pulse, 3 silent retries then rollback + inline "Couldn't update — Retry"; mark-all full rollback + retry banner |
| F5 | P1 | platform-admin | `catch(() => [])` rendered unavailable admin-svc as an empty inbox | `getPlatformNotifications` returns a `status: "ready"\|"unavailable"` envelope (503 from admin-svc when both sources fail); the panel renders a distinct unavailable state with Retry — never "caught up" |
| F6 | P1 | platform-admin | No loading/empty/pagination; unbounded badge | Skeleton rows, empty copy, cursor `Load more` (20/page), badge caps at 99+ with the exact count in `aria-label` |
| F7 | P1 | help-center | No client-side validation, progress, cancel, remove, replace | AttachmentUploader: client rejects mirror server copy pre-upload; XHR progress + cancel; chip retry/remove; server DELETE frees unassociated uploads |
| F8 | P1 | help-center | Confirmation surfaces never showed attached files | `/contact/success` lists persisted attachments (unlocked by a signed httpOnly owner cookie); `/requests/[id]` lists attachments with authorized downloads |
| F9 | P2 | platform-admin | Badge rendered raw 3-digit counts | 99+ cap; exact count stays in the accessible name |
| F10 | P2 | help-center | Audit event stored the ROLE under the `topic` key | `details: { topic: input.topic, role: input.role }` |
| F11 | P2 | help-center | `contact_support_open` fired on submit success | Renamed `contact_support_submitted`, fired exactly once per success |
| F12 | P2 | platform-admin | No Escape/focus management in the panel | Esc closes + returns focus to the bell; focus enters panel on open; Tab containment; backdrop closes |
| F13 | P2 | platform-admin | `check1.txt` truncated source residue | Deleted (fragments duplicate canonical `intel-shared.ts`; zero importers); `check-source-hygiene` release gate + mutation tests prevent recurrence |
| F14 | P3 | platform-admin | Row click conflated navigation with mark-read | Row navigates (read rides along, fire-and-forget); separate in-row read/unread toggle |
| F15 | P3 | platform-admin | No cross-device/tab read-state sync | 60s poll + window-focus revalidate against the durable per-operator store |
| F16 | P3 | help-center | Max-file policy undefined in UI and server | 3 files / 10 MB each enforced client + server; copy in all 10 locales |
| F17 | P1 | web | Bulk import silently skipped error rows at the decision point; issue list capped at 50 with no export | Decision bar states both counts ("N with errors will be skipped") + full `issues.csv` client download (server `errorReportCsv` when present) |
| F18 | P2 | web | Parse failure and service outage shared one banner | Split states: parse (fix the file) vs service unavailable (retry later), different copy and roles |
| F19 | P2 | web | Issue severity was color-only; CSV textarea unlabeled | Level word + glyph per row; visible label on the textarea |
| F20 | P2 | web | Teacher imports left no provisioning receipt | Success panel links to `/admin/district/invitations` as the batch receipt (D-11 reconcile remains the long-term path, tracked below) |
| F21 | P1 | platform-admin | No way to end a stuck-active impersonation session | identity-svc `POST /api/impersonation/sessions/:id/end` (platform-admin only, step-up, reason, audited, idempotent) + audited End-session row action with receipt |
| F22 | P2 | web | Classroom-sync bulk partials were toast-only | Persistent banner with both counts, per-item failed markers, "Retry N failed" re-running only the failures |
| F23 | P3 | web | Item action failure had no inline state | Inline card banner naming the failed action + retry; toast is secondary |
| F24 | P2 | mobile | Mark-read had no pending/failure feedback | Per-row spinner, failed rows keep the unread tag + inline retry, mark-all failure banner, `AccessibilityInfo` announcements |
| F25 | P3 | mobile | Notification rows had no destination | `kind → screen` map (message→messages, report→reports, session→sessions); read-marking rides the navigation |
| F26 | P3 | mobile | Recommendation save failure offered no retry | Actions disable in flight; failure keeps the chosen mode with Try again re-sending the same decision + announcement |
| — | P2 | platform-admin | Coupons codes-shown-once dialog dismissible without saving | Dismissal without download/copy warns first (Console State Pass §5) |

## Dependencies (D-01–D-11)

| ID | Status | Where |
|---|---|---|
| D-01 | ✅ | GET `/api/admin-svc/notifications` — `{items, nextCursor, unreadCount, degraded}` envelope, cursor + filters, unavailable propagation |
| D-02 | ✅ | POST `/:id/read` · `/:id/unread` · DELETE `/:id` (per-operator, idempotent, audited) |
| D-03 | ✅ | POST `/read-all {beforeTs}` — timestamp-bounded (mid-flight arrivals stay unread; handler test) |
| D-04 | ✅ | `/platform/notifications` page — URL-persisted filters, pagination, >50 confirm; nav (all nine roles, read) + rbac matrix |
| D-05 | ✅ | Notification payload carries `{ts, href, resourceType, resourceId}` |
| D-06 | ✅ | POST `/api/support/attachments` (+DELETE, +status, +authorized download) — durable object storage, scan, orphan TTL sweep |
| D-07 | ✅ | `SupportRequestRecord.attachments[]` + `help_support_attachments` (migration 0002 + Drizzle mirror); confirmations read the record |
| D-08 | ✅ | Audit topic/role keys fixed (F10) |
| D-09 | ✅ | identity-svc `POST /api/impersonation/sessions/:id/end` |
| D-10 | ✅ | `issues.csv` client-side download of the FULL validation issue list |
| D-11 | ➖ | Provisioning-invite reconcile (long-term). The shipped remediation is the honest F20 receipt (Invitations link + explanatory copy); reconciling invites against accounts-created-on-accept is a product decision recorded here, not silently faked with a false batch row |

## Findings surfaced by the widened scanners (fixed in this sweep)

| P | File | Finding | Resolution |
|---|---|---|---|
| P1 | apps/help-center/src/app/admin/articles/page.tsx | Filter form had no explicit submission contract | Explicit `method="get" action="/admin/articles"`; scanner recognizes native navigation forms |
| P1 | apps/platform-admin …/SourceRegistryClient.tsx | Clickable `<tr>` without keyboard semantics | role="button" + tabIndex + Enter/Space + focus outline |
| P1 | apps/platform-admin …/intel/sync/SyncRunsClient.tsx | Clickable `<tr>` without keyboard semantics | Same treatment |
| P1 | apps/platform-admin …/ui/AdminDataGrid.tsx | Per-cell `<td onClick>` row activation, pointer-only | Guarded `<tr>`-level activation with role/tabIndex/keys; interactive children excluded |
| P1 | apps/web …/explainer/ExplainerPlayer.tsx | Stage tap surface was a clickable `<div>` | Real overlay `<button>` (tab-order-exempt; controls bar + shortcuts are the primary paths) |
| P2 | apps/web/src/app/legal/{terms,ferpa,coppa,privacy} | Duplicate-content orphan routes | Declared alias `redirect()`s to the canonical marketing pages |
| P1 | apps/mobile/src/screens/AccessHub.tsx | Dead screen (superseded by AccessScope, unreachable from any navigator) | Deleted with its orphaned i18n block (10 locales); unreachable screens now fail the inventory gate P1 |

## Scanner-strength changes (regression can't return silently)

- `source:hygiene` (new gate): scratch files, editor backups, conflict markers, patch fragments, code-in-.txt under all production roots; three mutation tests prove detection.
- `check-clicks-audit`: help-center + shared UI packages; clickable non-semantic element class; comment stripping; callback-prop effects; spread-wrapper recognition.
- `check-forms-audit`: platform-admin + help-center roots; native-action form recognition.
- `check-route-audit`: per-app inventories for all three Next apps; orphan-route detection (nav-registry, template return-URLs, alias-redirect pages as documented deep links).
- `check-no-coming-soon`: platform-admin + help-center roots; dead prefix fixed.
- `generate-journey-inventory`: four-app semantic tracer + `docs/completion/route-control-contract.{json,md}` with drift gate; unreachable mobile screens and dangling api.* references fail P1.
