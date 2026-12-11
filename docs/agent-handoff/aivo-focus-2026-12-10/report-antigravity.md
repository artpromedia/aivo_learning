# Report: Antigravity lane (Aivo Focus browser lock)

## 1. Commits

- **Base SHA:** `05f14d466326d62e0383aab9560ea9437d6628f5`
- **Last code commit SHA:** `7074af543fcdb8feb28131f2400ce9d54634a5e3`
- **Branch:** `focus/antigravity` (local only; nothing pushed)
- **Commit sequence (one per work item, each droppable independently):**
  1. `9143b57a1a9622593ac1af77d8c0fb6ca5138ab1` — A-1: `feat(web): send pagehide beacon and track browser focus leave state`
  2. `902ae9d2ba6d56cad50224f59a5ee63f048522a5` — A-2: `feat(web): notify guardians lazily when a learner leaves a browser focus session`
  3. `5d3d355115818577d8c481d9ed470dd79a77649cd8` — A-3: `feat(web): render server-derived browser focus presence in parent panel`
  4. `3714ff4a1cbb4e1091a82f35d49b601966a76b0b` — A-4 (D2): `fix(web): record superseded browser focus sessions instead of released`
  5. `8b261ba584cb199dd414b5402f3024c4ab3ea28d` — A-5 (D1): `fix(web): align strict browser focus copy with tab-level enforcement`
  6. `7074af543fcdb8feb28131f2400ce9d54634a5e3` — A-6: `test(web): cover guard card teardown on adult release reconcile`
  7. Final commit adds this report (`docs/agent-handoff/aivo-focus-2026-12-10/report-antigravity.md`).

---

## 2. Work items

### A-1 · The tab says it is leaving — **closed**

- **Storage choice (no migration):** `browser_focus_sessions` (`apps/web/src/server/db/schema/focus.ts:174-206`) has no spare timestamp or JSON column. Rather than writing a schema migration outside our lane, leave/return markers are persisted in the existing append-only `audit_events` table (`focus_browser_session_left` / `focus_browser_session_returned`) indexed by `(tenant_id, subject_id)` and `(tenant_id, action)`, ordered by monotonic per-tenant `seq`. Normal 30 s heartbeats do not write audit rows; only an actual `pagehide` beacon or a return that clears an open `leftAt` appends a row.
- **Changes:**
  - `apps/web/src/lib/api/wire/focus.ts`: added optional `leftAt?: string | null` to `BrowserFocusSessionViewWire`.
  - `apps/web/src/server/services/focus/browserSessions.ts`: added `loadBrowserSessionLeftAtMap`, `recordBrowserFocusSessionLeft`, optional `browserContextId` and `leftAt`-clearing on same-context reconcile (and active same-context reload replay), and populated `leftAt` on guardian/learner views.
  - `apps/web/src/app/api/learn/focus/browser-session/[id]/left/route.ts`: added learner-authenticated `POST /api/learn/focus/browser-session/[id]/left` returning HTTP 200 without writes for settled sessions or mismatched `browserContextId`.
  - `apps/web/src/app/api/learn/focus/browser-session/[id]/reconcile/route.ts`: accepted optional `browserContextId` and forwarded it to `reconcileBrowserFocusSession`.
  - `apps/web/src/lib/focus/useBrowserFocusSession.ts`: registered a `pagehide` listener (no `unload`/`beforeunload`, no leave prompt) that fires one `navigator.sendBeacon` to `/api/learn/focus/browser-session/:id/left` when this tab owns an active, non-conflicted session.
  - `apps/web/src/lib/focus/useBrowserFocusSessionPagehide.test.tsx`: added hook beacon tests (active owner sends 1 beacon; denied start and settled session send 0).
  - `apps/web/src/app/api/learn/focus/browser-session/__tests__/left-route.test.ts`: added real-route + migrated-PGlite tests for leave recording, mismatched context ignore, settled ignore, mismatched reconcile ignore, and same-context reconcile clearing `leftAt`.
- **Proof test failed on base:** Ran `vitest run src/lib/focus/useBrowserFocusSessionPagehide.test.tsx` on untouched base `05f14d46`; failed with `AssertionError: expected "spy" to be called 1 times, but got 0 times` (1 failed, 2 passed). Passed 3/3 after A-1, alongside 3/3 in `left-route.test.ts`.
- **Not verified:** Real browser `pagehide` beacon delivery on tab close / bfcache restore (hermetic jsdom + route tests only; no staging run).

### A-2 · The parent is told — **closed**

- **Lazy evaluation limit:** Leave detection is evaluated lazily in `listBrowserFocusSessionsForGuardian` and `reconcileBrowserFocusSession`, with no new timer or background job. Consequently, a parent who is not viewing the Focus Center is notified only when something next reads the session (their next Focus Center load, another guardian read, or the learner's next reconcile).
- **Changes:**
  - `apps/web/src/server/services/focus/browserSessions.ts`: exported named constants `BROWSER_RECONCILE_INTERVAL_MS` (30 s), `BROWSER_LEAVE_GRACE_MS` (60 s), `BROWSER_STALE_LEAVE_MS` (90 s), `LEARNER_LEFT_NOTIFY_COOLDOWN_MS` (5 min), and `evaluateBrowserSessionLeft`; added `maybeNotifyGuardiansOfBrowserSessionLeft` queuing `focus_learner_left` via `queueNotifications` with deep link `/parent/focus?learner=<id>`, per-episode dedupe, and 5-minute cooldown across return + second leave; copy reports only that the lesson tab was closed or left (no URL, title, or app name collected).
  - `apps/web/src/server/services/focus/__tests__/browser-session-leave.test.ts`: added 5 migrated-PGlite tests covering grace period, reload inside grace period, settled session, 5-minute throttle across return + second leave, and stale heartbeat without a beacon.
- **Proof test failed on base:** Ran `vitest run src/server/services/focus/__tests__/browser-session-leave.test.ts` before A-2; 3/5 failed with `AssertionError: expected 0 to be greater than 0` (no `focus_learner_left` rows queued). Passed 5/5 after A-2.
- **Not verified:** Email relay delivery (`EMAIL_WEBHOOK_URL` is unset in hermetic tests; in-app `iep_notification_outbox` rows were verified directly).

### A-3 · The parent can see it — **closed**

- **Changes:**
  - `apps/web/src/lib/api/wire/focus.ts`: added `BrowserFocusPresenceState` (`"in_lesson" | "last_seen" | "left"`), `BrowserFocusPresenceWire`, and optional `presence?: BrowserFocusPresenceWire | null` on `BrowserFocusSessionViewWire`.
  - `apps/web/src/server/services/focus/browserSessions.ts`: exported `BROWSER_LAST_SEEN_THRESHOLD_MS` (60 s) and `deriveBrowserSessionPresence` delegating to `evaluateBrowserSessionLeft`; populated `presence` in `toView` using the evaluated clock.
  - `apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx`: rendered `row.presence` ("In the lesson now", "Last seen N minutes ago", "Left the lesson N minutes ago") without recomputing leave logic in the component, kept `data-testid="focus-browser-session-row"` and `data-session-id`, and added visibility-aware 30 s polling in `BrowserSessionsCard`.
  - `apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json`: added `parent.focus.browser.presence.{inLesson,lastSeen,left}` with ICU plural parity across all 10 locales. The 9 non-English strings (`ar`, `de`, `es`, `fr`, `hi`, `ja`, `ko`, `pt`, `zh`) are **unreviewed machine translation**.
  - `apps/web/src/components/parent/focus/FocusActiveSessionPanel.test.tsx`: added component test proving all three states render from wire data while preserving `focus-browser-session-row` and `data-session-id`.
  - `apps/web/src/server/services/focus/__tests__/browser-session-presence.test.ts`: added 5 pure unit tests for `deriveBrowserSessionPresence`.
- **Proof test failed on base:** Ran `vitest run src/components/parent/focus/FocusActiveSessionPanel.test.tsx` before A-3; failed with `AssertionError: expected 'Liam · Browser · this tab only · strict · 25 min left · asked to unlock 0 agoUnlock now' to contain 'In the lesson now'`. Passed after A-3.
- **Not verified:** Live visual layout in a desktop/mobile browser viewport.

### A-4 · A strict session is not silently released (D2) — **closed**

- **Schema / union audit:** `browser_focus_sessions.outcome` is `text("outcome")` with no PostgreSQL enum or CHECK constraint (`apps/web/src/server/db/schema/focus.ts:189`, `0060_browser_focus_sessions.sql:21`), so no migration was required. Extended TypeScript unions `BrowserFocusOutcome` and `BrowserFocusSessionViewWire["outcome"]` with `"superseded"`.
- **Readers of `outcome === "released"` audited:**
  - In lane: `useBrowserFocusSession.ts:105-111` (falls through to ended `"released"` learner view without `releasedBy`, safe for `"superseded"`); `FocusSessionHistoryCard.tsx` (added `superseded` tone); `FocusActiveSessionPanel.tsx` (rendered browser session history so `superseded` displays "Replaced by a newer lesson", adult release displays "Released by an adult", and ordinary learner exit displays "Ended").
  - Out of lane (read-only): `apps/platform-admin/src/app/platform/focus-ops/FocusOpsClient.tsx:75,133-139,239` only reads device `focus_sessions` (`deviceId` is required in `adaptSession`), falls back to `"neutral"` in `stateTone`, and calls `wireValueLabel(r.outcome, common)` whose `STATUS_KEYS` (`apps/platform-admin/src/i18n/wire-value-label.ts`) lists neither `released` nor `superseded` (no break today; see Requests for the lead).
  - Out of lane test: `apps/web/src/server/__tests__/focus-browser-sessions.test.ts:129` asserts `outcome: "released"` on same-tab supersede and now fails with `Expected "released", Received "superseded"` (see Requests for the lead).
- **Changes:**
  - `apps/web/src/lib/api/wire/focus.ts`: extended `outcome` union with `"superseded"`.
  - `apps/web/src/server/services/focus/browserSessions.ts`: extended `BrowserFocusOutcome` with `"superseded"` and changed same-context supersede in `startBrowserFocusSession` from `outcome: "released"` to `outcome: "superseded"` (`releaseReason: "session_end"`).
  - `apps/web/src/components/parent/focus/FocusSessionHistoryCard.tsx`: added `superseded` entry to `OUTCOME_TONE`.
  - `apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx`: rendered settled browser session history rows (`data-testid="focus-browser-history-row"`) mapping `superseded` to "Replaced by a newer lesson".
  - `apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json`: added `parent.focus.history.outcome.superseded`, `parent.focus.browser.historyTitle`, and `parent.focus.browser.historyOutcome.exited`. The 9 non-English strings are **unreviewed machine translation**.
  - `apps/web/src/server/services/focus/__tests__/browser-session-supersede.test.ts`: added 3 migrated-PGlite + route tests proving same-tab strict supersede writes `superseded`, adult release still writes `released` / `adult_release`, and strict learner terminal route still returns HTTP 409 `STRICT_LOCKED`.
  - `apps/web/src/components/parent/focus/FocusActiveSessionPanel.test.tsx`: added test verifying `superseded` history rows render "Replaced by a newer lesson" and never "Released by an adult" / "unlock".
- **Proof test failed on base:** Ran `vitest run src/server/services/focus/__tests__/browser-session-supersede.test.ts` before A-4; failed on line 111 with `Expected outcome: "superseded", Received outcome: "released"` (1 failed, 2 passed). Passed 3/3 after A-4.
- **Not verified:** Integration with Devin's D-4 staging spec update (separate lane; integrated by the lead).

### A-5 · Copy that matches enforcement (D1) — **closed**

- **Changes:**
  - `apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json`: replaced `learner.focus.guard.strictBody` and `parent.focus.policy.browserLock.strict` across all 10 locales, reusing each locale's `learner.focus.scope.detail.tab` phrasing ("can't stop the tab from closing or the browser from being left") and adding that the grown-up is told if the learner leaves. All 9 non-English translations (`ar`, `de`, `es`, `fr`, `hi`, `ja`, `ko`, `pt`, `zh`) are **unreviewed machine translation**.
  - `apps/web/src/components/learner/focus/GuardInterceptCard.test.tsx`: added test asserting neither `strictBody` nor `browserLock.strict` claims the lesson "stays open" and both state tab-close limits and grown-up involvement.
- **Proof test failed on base:** Ran `vitest run src/components/learner/focus/GuardInterceptCard.test.tsx` with the new test before updating messages; failed with `AssertionError: expected ... not to contain 'stays open'` (1 failed, 7 passed). Passed 8/8 after A-5.
- **Not verified:** Native-speaker review of the 9 non-English translations.

### A-6 · The guard dialog — **closed**

- **Findings:** `GuardInterceptCard.tsx` already holds. When `open` transitions from `true` to `false` (which `LessonShellClient.tsx:476-481` derives from `guardDecision(browserFocus.snapshot ?? focusSession).block`), the portal (dialog + backdrop) unmounts immediately with no reload, `useFocusTrap` releases focus/inert state, and `askedAdult` / `unlockFailed` / `pending` reset. No product source change was needed.
- **Changes:**
  - `apps/web/src/components/learner/focus/GuardInterceptCard.test.tsx`: added component test driving `GuardInterceptCard` through `guardDecision(browserGuardSnapshot(session)).block` from an active strict session (after clicking "Ask a grown-up to unlock") to an adult-released settled session, confirming immediate teardown of dialog + backdrop with no reload and clean state reset on reopen.
- **Proof:** `GuardInterceptCard.test.tsx` passed 9/9; `LessonShellFocusLifecycle.test.tsx` also passed 16/16.

---

## 3. Verification commands (baseline vs final)

Notes on verification paths:
- At baseline `05f14d46`, `src/app/api/learn/focus` matched 0 test files; after A-1 it matches `src/app/api/learn/focus/browser-session/__tests__/left-route.test.ts`.
- `pnpm turbo build --filter="./packages/*"` failed in this VM with `Exec format error (os error 8)` when Turbo attempted to spawn child processes, while `pnpm install --frozen-lockfile` ran every workspace package's `prepare` build script cleanly (`Done in 6m 41.4s`).

| Command | Baseline (`05f14d46`) | Final (`7074af54`) |
|---|---|---|
| `pnpm --filter @aivo/web exec vitest run src/lib/focus src/server/services/focus src/components/learner/focus src/components/parent/focus src/app/api/learn/focus` *(final also included `LessonShellFocusLifecycle.test.tsx`)* | 11 files, 101 passed, 0 failed | 18 files, 140 passed, 0 failed *(17 files / 124 passed in handoff paths + 16 passed in `LessonShellFocusLifecycle.test.tsx`)* |
| `pnpm --filter @aivo/web exec vitest run src/server/__tests__/focus-policy.test.ts src/server/__tests__/learn-focus-session-states.test.ts` | 2 files, 30 passed, 0 failed | 2 files, 30 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run src/server/__tests__/focus-browser-strict-lock.test.ts src/server/__tests__/focus-browser-sessions.test.ts` *(extra cross-check)* | 2 files, 17 passed, 0 failed | 1 passed (`focus-browser-strict-lock.test.ts` 8/8), 1 failed (`focus-browser-sessions.test.ts` 8/9 — line 129 expects old `outcome: "released"` on supersede; out of lane) |
| `pnpm audit:focus-truth` | PASS (5767 files, 0 findings) | PASS (5774 files, 0 findings) |
| `pnpm --filter @aivo/web exec tsx scripts/i18n-mt.ts --check --strict --namespaces parent,learner` | PASS (0 issues across 9 locales) | PASS (0 issues across 9 locales) |
| `pnpm i18n:audit -- --quiet` | PASS (0 findings, 0 missing, 0 empty, 0 EN-identical) | PASS (0 findings, 0 missing, 0 empty, 0 EN-identical) |
| `NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @aivo/web typecheck` | PASS (exit 0) | PASS (exit 0) |
| `pnpm --filter @aivo/web lint` | PASS (exit 0) | PASS (exit 0) |

---

## 4. Requests for the lead

1. **Out-of-lane test update required with A-4 (D2):** `apps/web/src/server/__tests__/focus-browser-sessions.test.ts:129` asserts `expect(old).toMatchObject({ state: "settled", outcome: "released", releaseReason: "session_end" })` for same-tab supersede. Please update `outcome: "released"` -> `outcome: "superseded"` when merging A-4 alongside Devin's D-4.
2. **Optional `browserContextId` forwarding in `apps/web/src/lib/api/index.ts` (out of lane):** `apps/web/src/app/api/learn/focus/browser-session/[id]/reconcile/route.ts` now accepts optional `browserContextId`, while `api.reconcileBrowserFocusSession(id, learnerId)` in `apps/web/src/lib/api/index.ts:3202-3209` still sends `{ learnerId }` only. Reconciles work today because omitted `browserContextId` clears `leftAt` (the session id is already learner- and tab-bound), but passing `browserContextId` from `useBrowserFocusSession` through `api.reconcileBrowserFocusSession` would enforce strict tab-context matching on reconcile from the browser too.
3. **Decision on `leftAt` storage (A-1):** `browser_focus_sessions` has no spare column or JSON field, so A-1 records `leftAt` / return transitions in `audit_events`. Confirm whether that suffices or whether you want a dedicated migration adding `left_at` (and optionally `left_notified_at`) columns to `browser_focus_sessions`.
4. **Decision on background leave sweep (A-2 / L-5):** A-2 evaluates `focus_learner_left` lazily on guardian listing reads and learner reconciles. If a parent is not watching the Focus Center and the child closes the tab and never returns, the alert fires only on the next read. Decide whether a periodic sweep job is wanted (L-5).
5. **`apps/platform-admin` focus-ops note (A-4):** `FocusOpsClient.tsx` currently displays device `focus_sessions` only. If `browser_focus_sessions` are added to `focus-ops` in the future, add `superseded` to `STATUS_KEYS` in `apps/platform-admin/src/i18n/wire-value-label.ts` (and `platformB.common` catalogs) so it renders with a localized label rather than falling through raw.
6. **Human translation review:** Review the 9 non-English machine-translated strings added/updated in A-3, A-4, and A-5 (`ar`, `de`, `es`, `fr`, `hi`, `ja`, `ko`, `pt`, `zh`).

---

## 5. Predicted staging behaviour

- **With L-1 + L-2 + D-4 + A-1..A-6 merged together:**
  - All five Focus journeys in `e2e/tests/staging/focus-browser-strict-lock.spec.ts` should pass once `lesson.servable` provides a reviewed lesson.
  - On reload in strict mode (journey 2), when a fresh lesson mints a new browser Focus session in the same tab, the predecessor row appears in parent history with `state: "settled", outcome: "superseded", releaseReason: "session_end"` (matching D-4's updated assertion).
  - In the Parent Focus Center (`/parent/focus?learner=...`), active browser rows keep `[data-testid="focus-browser-session-row"][data-session-id="..."]` and now additionally show the server-derived presence pill ("In the lesson now", "Last seen N minutes ago", or "Left the lesson N minutes ago"), while settled browser rows appear below with "Replaced by a newer lesson" for superseded sessions.
  - If a strict lesson tab is closed or navigated away from, `pagehide` posts `/api/learn/focus/browser-session/:id/left` and, after the 60 s grace period, the next parent Focus Center poll flips the row to "Left the lesson N minutes ago" and queues one `focus_learner_left` notification.
- **What would show instead if our diagnosis/integration is wrong:**
  - If A-4 is merged without Devin's D-4 (or without updating `focus-browser-sessions.test.ts:129`), journey 2 in staging fails at lines 611-615 with `Expected outcome: "released", Received outcome: "superseded"`, and web CI fails on `focus-browser-sessions.test.ts:129`.
  - If staging still refuses lesson generation (F-1 unresolved), Focus still fails in setup before any lock assertion; Antigravity's changes do not touch lesson generation.
  - If a reverse proxy or CSP/CSRF policy blocks `navigator.sendBeacon` with `application/json` `Blob`, `POST .../left` would not land, and leave detection would fall back to the 90 s stale-heartbeat rule (`BROWSER_STALE_LEAVE_MS`) rather than the 60 s `pagehide` grace period.

---

## 6. New gaps found and not fixed

1. **Same-origin `sendBeacon` without CSRF/header nuance:** `useBrowserFocusSession` sends a same-origin `Blob` (`application/json`) via `navigator.sendBeacon`, relying on the `aivo_session` cookie (matching `authorize("learn:participate")`). It does not attach `x-aivo-surface` (`sendBeacon` cannot set custom headers), which is fine for the web route today, but worth noting if any future middleware requires custom headers on `POST /api/learn/focus/**`.
2. **`BrowserSessionsCard` relative timestamps only refresh on poll:** While `BrowserSessionsCard` polls every 30 s when visible, the minute count shown in "Last seen N minutes ago" / "Left the lesson N minutes ago" recomputes on each render/poll rather than on a separate local tick. At a 30 s poll cadence this is accurate within 30 s.
3. **Out-of-lane `api.reconcileBrowserFocusSession` does not yet pass `browserContextId`:** Noted under Requests for the lead (#2); today's omitted-context compatibility allows existing callers to clear `leftAt`, which means a hypothetical second tab holding the same session id could clear `leftAt` until `apps/web/src/lib/api/index.ts` forwards `browserContextId`.
