# Handoff: Antigravity (the browser lock as a product)

You are one of two implementation agents. Claude Code is the lead and the only agent that pushes. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence is in `README.md`, section F-4.

- **Local branch:** `focus/antigravity` from the lead branch `claude/trusting-ramanujan-euqnvk` at the commit named in `lead-status.md` ("Base for the lanes"). No lead commit touches your lane.
- **Commit trailer:** `Lane: antigravity`
- **Delivery:** `focus-antigravity-<n>.patch` (see `SHARED-BRIEF.md`)
- **Do not:** push, open a pull request, start any workflow, run anything against staging.

## Why this lane matters

In strict mode a parent is told the lesson "stays open in this tab until you finish it or a grown-up unlocks it". In fact the child can close the tab or type another address, the session row stays `active` until its deadline, and the parent hears nothing. A browser cannot hold a child, so the product has to do the two things it can: tell the parent promptly, and describe the lock truthfully. Decisions D1 and D2 in `README.md` are open; build the recommended option for each, one commit per item, so either can be dropped.

## Your file lane

- `apps/web/src/lib/focus/**` (not the `*.test.ts` files Devin owns: `useBrowserFocusSession.test.ts`)
- `apps/web/src/server/services/focus/browserSessions.ts` and new files beside it
- `apps/web/src/app/api/learn/focus/browser-session/**`
- `apps/web/src/app/api/parent/learners/[learnerId]/focus/browser-sessions/**`
- `apps/web/src/components/learner/focus/**`
- `apps/web/src/components/parent/focus/**`
- `apps/web/src/lib/api/wire/focus.ts` and `apps/web/src/lib/api/focusAdmin.ts`
- `apps/web/messages/*.json`, Focus keys only
- `packages/focus-contract/**`, additive changes only
- Unit and route tests beside the files above, except Devin's

Out of lane: `apps/web/src/components/learner/lesson-shell/**` (request changes through the lead), `e2e/**` (Devin), `apps/mobile/**` (Devin), `services/**`, `scripts/**`, `infra/**`, `.github/**`.

## Work items, in priority order

### A-1 · The tab says it is leaving

`useBrowserFocusSession.ts` reconciles every 30 s while visible (`RECONCILE_MS`, line 36) and does nothing when the page goes away. Add a `pagehide` handler that sends one `navigator.sendBeacon` to a new learner route, `POST /api/learn/focus/browser-session/[id]/left`, with the browser context id.

- The route records `leftAt` on the session. It never settles the session and never rejects on a session that is already settled (answer 200, no write).
- A later successful reconcile from the same browser context clears `leftAt` (bfcache restore, reload, back to the tab). `pagehide` also fires for a reload, so the signal is "left and not back", decided in A-2, not here.
- Use `pagehide`, not `unload` or `beforeunload`. Do not add a leave prompt.
- If `leftAt` needs a column, stop and ask the lead before writing a migration. Prefer an existing column or JSON field on `browserFocusSessions` if one fits; say which you used.

Tests: the hook sends exactly one beacon per `pagehide` for the session it owns and none when it owns no session; the route ignores a mismatched browser context and a settled session; a reconcile clears `leftAt`.

### A-2 · The parent is told

In `browserSessions.ts`, add one function that decides "the learner has left": the session is `active`, in strict mode or save-and-exit mode alike, and either `leftAt` is older than a grace period with no reconcile since, or `lastSeenAt` is older than three reconcile intervals. Make the grace period a named constant (start at 60 s, long enough for a reload).

- When that becomes true, queue one guardian notification of a new kind, `focus_learner_left`, through the same `queueNotifications` path the release request uses (`browserSessions.ts:486`), with a deep link to `/parent/focus?learner=<id>`. At most one per session per leave; a return and a second leave may notify again, throttled at five minutes like the release request (line 38).
- Evaluate it lazily where the code already evaluates expiry (the parent's listing read and the learner's reconcile), not with a new timer or job. State this limit in your report: a parent who is not looking at the Focus Center is told when something next reads the session. Ask the lead under "Requests for the lead" whether a sweep is wanted.
- The notification text says the lesson tab was closed or left. It does not say where the child went. No URL, title or app name is collected.

Tests: one notification on leave, none on a reload inside the grace period, none after settle, throttle holds.

### A-3 · The parent can see it

`lastSeenAt` is already on the wire (`apps/web/src/lib/api/wire/focus.ts:214`) and is not rendered. In `apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx`, show for each active browser session one of: "In the lesson now", "Last seen N minutes ago", or "Left the lesson N minutes ago". Add the derived state to the wire type; do not compute "left" a second time in the component. Keep the existing row test id and `data-session-id` attribute, which the staging spec reads (`focus-browser-session-row`).

Tests: the three states render from wire data; the row keeps its test id and attribute.

### A-4 · A strict session is not silently released (D2)

`browserSessions.ts:212-229` settles every open session of the same browser context as `released` / `session_end` before a new start, whatever its lock mode. Change the outcome to `superseded` as fixed in `SHARED-BRIEF.md`, "Where the lanes meet". Lock mode is not carried on the old row; the new session takes its mode from the current policy as it does today. Update the parent history rendering so a superseded row reads as replaced by a newer lesson, not as unlocked.

Check every reader of `outcome === "released"` in your lane and in `apps/platform-admin/src/app/platform/focus-ops/**` (read only; report what needs changing there). Devin updates the two tests that assert the old value.

Tests: a new start over an open strict session writes `superseded`; an adult release still writes `released` / `adult_release`; the learner terminal in strict mode still answers 409 `STRICT_LOCKED`.

### A-5 · Copy that matches enforcement (D1)

`apps/web/messages/en.json:9592` (`strictBody`) and `:5552` (the policy option label). Replace the claim that the lesson "stays open" with what happens: leaving through the lesson needs a grown-up, the lesson cannot stop the tab from being closed, and the grown-up is told if it is. Line 9606 already says this for the tab scope; reuse its wording. Update all ten locale files; mark the nine non-English strings as unreviewed machine translation in your report. Run `pnpm audit:focus-truth` and the web i18n check in strict mode for the namespaces you touched.

### A-6 · The guard dialog (only if time remains)

Read `GuardInterceptCard.tsx` for the state after an adult release while the card is open. The staging spec expects the product to take the card down on the next reconcile with no reload (spec lines 712-720). Add a component test for exactly that if none exists. Change nothing if it already holds.

## Verification

Baseline first, then after each item:

```bash
pnpm --filter @aivo/web exec vitest run src/lib/focus src/server/services/focus src/components/learner/focus src/components/parent/focus src/app/api/learn/focus
pnpm --filter @aivo/web exec vitest run src/server/__tests__/focus-policy.test.ts src/server/__tests__/learn-focus-session-states.test.ts
pnpm audit:focus-truth
NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @aivo/web typecheck
pnpm --filter @aivo/web lint
```

If a path above matches no test file, find the real one and record it.

## What "done" looks like

A parent watching the Focus Center sees a strict session change to "Left the lesson" within about a minute of the tab closing and gets one notification. A new lesson in the same tab leaves a `superseded` row. The strict copy no longer promises what a browser cannot do. Every item has a test that fails on the base.
