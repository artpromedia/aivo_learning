# D1 — Design addendum for the eleven-gap closure

**Baseline reviewed:** `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` @ `4651262916ce8a68a5e6b6204e423943dcb3efc2` (main, 2026-09-25 merge of `e2e/web-journey-specs`). Source-based: nothing here was executed on a device or in a browser.

**What this is.** An implementation-ready addendum for the four web gaps (notification destinations, browser Focus, identity + collaboration invitations) and the seven Android journeys. It is **not a platform redesign**: every surface is the shipped component (NotificationsView, ParentNotifications, `/accept-invite` gate, InviteGate → AcceptInvite, FocusStatusChip / FocusStateCard / GuardInterceptCard, TeacherWeekly, SessionReview, CareTeam, IepLiving, BaselineReadiness…). Only missing or misleading transitions change. Where the code has no contract yet, the doc says so ([07](07-BACKEND-CONTRACT-GAPS.md)) and the board draws nothing as working.

**Canvas:** `designs/Gap Closure Addendum.dc.html` (source of truth also at the project root).

| Board | Content |
|---|---|
| 3a | Web inbox — row anatomy: open link + separate mark-read, informational rows, inline failure, URL filters, stale strip |
| 3b | Web destination and edge states (loading, empty, learner context, gone, revoked, wrong role, wrong account, held through sign-in, read-write failure) |
| 3c | Android inbox → exact destination (SessionReview) → Back, with rules |
| 3d | One resolver for in-app rows, OS push taps and cold starts; branch table; invariants |
| 3e | Web invitations — `/accept-invite` gate decision, preview / sign-in-required / accepted, terminal reason grid |
| 3f | Android invitations — InviteGate (signin), AcceptInvite (mismatch), WelcomeAccept (identity only) |
| 3g | Web Focus — ordinary vs strict guard card, nine learner state cards, guardian release path, scope truth |
| 3h | Android seven-journey matrix (compact) |
| 3i | Missing backend contracts + manifest reconciliation |

## Documents

| File | For |
|---|---|
| [01-NOTIFICATION-DESTINATIONS.md](01-NOTIFICATION-DESTINATIONS.md) | C2 — destination contract, resolver, web + Android row behaviour, states, copy, Back restoration, offline/security, acceptance tests |
| [02-INVITATIONS.md](02-INVITATIONS.md) | C4 + C5 — identity vs collaboration flows on web and Android, state matrix, copy, secrecy, acceptance tests |
| [03-WEB-FOCUS.md](03-WEB-FOCUS.md) | C3 — ordinary vs strict lock, state map onto the shipped vocabulary, guard card, guardian release, bounded recovery, acceptance tests |
| [04-ANDROID-JOURNEY-MATRIX.md](04-ANDROID-JOURNEY-MATRIX.md) | C5 — seven journeys: entry, screens, states, transitions, owning API / auth / persistence / error, test IDs, evidence layer |
| [05-TEST-IDS.md](05-TEST-IDS.md) | C2–C6 — stable semantic IDs (web `data-testid`, Android `testID`), existing + proposed |
| [06-ACCESSIBILITY.md](06-ACCESSIBILITY.md) | all — keyboard, TalkBack, large text, reduced motion, focus order, live regions |
| [07-BACKEND-CONTRACT-GAPS.md](07-BACKEND-CONTRACT-GAPS.md) | C1–C3 — the eleven contracts / reconciliations the code does not have yet, with owners and interim behaviour |

## Reading order with the prompt pack

- **C1** → 07 (§3, §8, §9, §11) and 05 (IDs the flows will select on).
- **C2** → 01, then 05 + 06.
- **C3** → 03, then 07 (§4–§7).
- **C4** → 02 (web), 07 (§10).
- **C5** → 04 (+ 01 §5, 02 §3), 05.
- **C6** → the *Acceptance tests* section at the end of 01, 02, 03 and each journey in 04.

## Invariants that apply to every board and doc

1. **Status is glyph + words**, never colour alone (existing design rule, WCAG 1.4.1).
2. **Nothing is rendered from a guess.** An absent server field is an absent line. A destination is never inferred from a title, a kind, or the first learner in a roster.
3. **Every failure state names its recovery** (the `INVITE_RECOVERY` rule, generalised).
4. **Possession is not authorization.** Holding a notification, a link or a token grants nothing; the resource read decides (403/404 render the honest state).
5. **Scope truth.** Browser Focus is *this tab only*; a linked device's protection is described separately and attributed to the device.
6. **Copy** follows the AIVO voice: sentence case, second person, warm and plain; localized through the existing namespaces (`parent.notifications`, `mobile.pages.*`, `team.accept`, `mobile.pages.inviteGate`, `learner.focus`, `teacher.classSync` …). New keys are listed per doc; other locales follow the existing translation process.
