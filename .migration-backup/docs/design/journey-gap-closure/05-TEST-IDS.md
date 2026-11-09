# 05 — Stable semantic test IDs

Rules: IDs name the **state or control**, never the copy; variable parts go in `data-*` attributes (web) or a suffix from a closed vocabulary (Android `testID` cannot carry data attributes — use `{id}-{value}` only for closed sets like reasons). Raw tokens, emails, learner names never appear in IDs. Existing IDs are kept; proposed ones are marked ●.

## Notifications (web `data-testid` · Android `testID`)

| ID | Element | Notes |
|---|---|---|
| `notif-root` ● | inbox section | |
| `notif-row` ● | `<li>` / Card | web: `data-notification-id`, `data-destination-kind`, `data-read` |
| `notif-row-open` ● | `<a>` / Pressable | only when `destination.kind ≠ none` |
| `notif-row-notice` ● | informational title block | `kind = none` |
| `notif-row-unread` ● | unread dot / tag | |
| `notif-row-mark-read` ● | sibling button | unread only |
| `notif-row-retry` ● | inline retry after failed write | `role="status"` |
| `notif-stale` ● | offline/stale banner | contains saved time |
| `notif-loading` ● · `notif-empty` ● | | empty only after a successful read |
| `notif-context-strip` ● | destination page strip | shows learner |
| `notif-gone` ● · `notif-revoked` ● · `notif-wrong-account` ● · `notif-held` ● | destination / gate states | |
| `link-recovery` (screen) · `link-recovery-wrong-role` ● · `link-recovery-unsupported` ● | native recovery | |

## Invitations

| ID | Where | Status |
|---|---|---|
| `invite-gate` | web `/accept-invite` wrapper | existing (manifest) |
| `invite-unavailable-{reason}` | web `InviteUnavailable` | existing |
| `invite-preview` ● · `invite-accept-cta` ● · `invite-decline` ● · `invite-decline-confirm` ● · `invite-accepted` ● · `invite-declined` ● · `invite-expired` ● · `invite-used` ● · `invite-wrong-account` ● · `invite-wrong-account-signin` ● · `invite-interrupted` ● | web `AcceptInviteView` / `AcceptInviteClient` | proposed |
| `auth-invite-gate`, `auth-invite-gate-probing`, `auth-invite-gate-signin`, `auth-invite-gate-signin-cta`, `auth-invite-gate-retry`, `auth-invite-gate-request-new`, `auth-invite-back-to-sign-in`, `auth-invite-unavailable-{reason}` | Android `InviteGate` | existing |
| `auth-invite-accept`, `auth-invite-guardian-scope`, `auth-invite-mismatch`, `auth-invite-accepted`, `auth-invite-accepted-continue`, `auth-invite-empty`, `auth-invite-unavailable-consumed` | Android `AcceptInvite` | existing |
| `auth-invite-welcome` | Android `WelcomeAccept` (identity only) | existing |
| `auth-invite-accept` (manifest requiredTestIds) | | keep |

## Web Focus

| ID | Element | Status |
|---|---|---|
| `focus-status-chip` (`data-state`, `data-scope`) · `focus-status-chip-unknown` · `focus-chip-live` · `focus-details-sheet` · `focus-state-card` (`data-state`, `data-scope`) · `focus-state-unknown` · `focus-degraded-reason` · `focus-ended-line` · `focus-scope-line` · `focus-state-panel` | learner | existing |
| `focus-guard` ● (`data-mode="save_and_exit\|strict"`) · `focus-guard-keep-going` ● · `focus-guard-ask-adult` ● · `focus-guard-save-exit` ● · `focus-guard-ask-unlock` ● · `focus-guard-unlock-requested` ● | GuardInterceptCard | proposed |
| `lesson-start`, `lesson-complete-done` | stage | existing (manifest) |
| `focus-browser-session-row` ● (`data-session-id`, `data-mode`) · `focus-release-browser` ● · `focus-release-confirm` ● · `focus-release-cancel` ● · `focus-release-done` ● · `focus-browser-unavailable` ● (`data-reason`) | parent Focus Center | proposed |

## Android journeys (proposed unless marked existing)

- Care team: `care-team-root`, `care-team-invite-cta`, `care-team-invite-form`, `care-team-invite-email`, `care-team-invite-role-{role}`, `care-team-invite-scope-{section}`, `care-team-invite-send`, `care-team-invite-cancel`, `care-team-invite-error`, `care-team-seat-{state}` (state ∈ `INVITE_STATES`), `care-team-seat-scope`; member: `caregiver-section-{key}`, `caregiver-section-denied`.
- IEP: `iep-root`, `iep-readiness-{item}`, `iep-create`, `iep-draft-saved`, `iep-submit-review`, `iep-transition-error`, `iep-review-root`, `iep-review-sign`, `iep-review-signed`, `iep-living-root`, `iep-denied`. Document identity is asserted through the intent (`params.documentId`) rather than an ID suffix.
- Baseline: `baseline-finalize-retry` (existing), `baseline-finalize-ref` (existing), `readiness-root`, `readiness-missing-{contributor}`, `readiness-ready`, `readiness-handoff-cta`, `baseline-root`, `baseline-submit`, `auth-pin-screen` (existing), `learner-baseline-root`, `learner-baseline-resume`, `learner-baseline-progress`.
- Session review: `sessions-root`, `sessions-row`, `session-review-root`, `session-review-completed`, `session-review-not-found`, `session-review-back`.
- Classroom sync: `weekly-root`, `weekly-context-{id}`, `class-sync-card`, `class-sync-freshness-{fresh|stale|never}`, `class-sync-now`, `class-sync-running`, `class-sync-results`, `class-sync-item-{synced|skipped|failed}`, `class-sync-item-retry`, `class-sync-error`, `class-sync-open-web`.

## Manifest `requiredTestIds` to add

`messages-notification-destinations`: `notif-row-open`, `notif-row-mark-read`, `notif-row-notice`, `notif-context-strip`. `collaboration-invitation-acceptance`: `auth-invite-gate-signin`, `auth-invite-accept`, `auth-invite-accepted`. `focus-mode-lesson-lock` (web): `focus-status-chip`, `focus-guard`, `focus-state-card`. Others per journey above once the screens ship them.
