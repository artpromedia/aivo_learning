# D01 — Profile-based teaching: visible and controllable (frontend handoff)

Base: `main` @ `aae80ede113e3b68f5d6745e60b23bdcbab154b9`. Findings BR03 and BR04. Backend dependencies B01 and B03.
No `services/**`, `packages/db/**`, `infra/**`, backend contracts or workflows were changed. Companion B01/B03 contract names are treated as requirements, not as APIs.

## What ships

A **"My plan today"** chip in the lesson header, rendered by `WhyLessonPanel` (so `LessonShellClient.tsx` is unchanged). It renders only when tutor-svc composed a plan for the current lesson run.

| State | What the learner sees |
| --- | --- |
| Loading / no agent session / server has no plan (404 `no learning plan for this session`) | Nothing. Deterministic lesson unchanged; no plan is claimed |
| Ready | Server goal, the server's "why this" sentence, ways to answer (union of the stages' `responseMethodOptions`) |
| Plan version moved (re-read on open and on `online`) | "Your plan was updated. Your goal and your progress are kept." |
| Read failed after a plan was shown | The last confirmed plan, plus an "unavailable" or "offline" line with Retry |
| Read failed before any plan | Chip with the unavailable or offline line and Retry, no plan content |
| Pre-symbolic `negotiatedLevel` | Hidden, same as the Why-this-lesson panel |

Interest theme controls ("Not today", "Stop these examples", then "Use these examples again") appear inside the dialog only when the family-svc engine returns a usable top theme for the signed-in learner.
- A tap is a request: the controls are disabled with `aria-busy` while it is pending.
- "Saved" appears only when the service's re-ranked list shows the requested state for that slug (`paused`, `stopped` or `active`).
- A transport failure, or a 200 response whose list contradicts the action, says "That didn't save, so nothing changed."
- The confirmation says the change applies to **new lessons**, and that today's steps, goal and progress stay the same. The pinned plan content does not change mid-session, so the UI never implies the explanation on screen changed.

## Contracts consumed (existing, verified read-only in source)

| Route | Owner | Fields used | Notes |
| --- | --- | --- | --- |
| `POST {agentic.sessionRoute}/open` (existing call) | tutor-svc `routes/agentSession.ts` | `sessionId`, `negotiatedLevel` | Published to a memory-only registry keyed by lesson session id (`lib/lesson-shell/teachingPlan.ts`); cleared when the agent session closes |
| `GET {agentic.sessionRoute}/:agentSessionId/plan` | tutor-svc `routes/learningPlan.ts` (`learnerPlanView`) | `status`, `plan.planId`, `plan.planVersion`, `plan.goal`, `plan.whyThis`, `plan.stages[].{segmentId, stage, responseMethodOptions}` | Newly allowlisted in the web BFF (GET only, plus a MANUAL_REVIEW entry). The server authorizes with `loadAuthorizedLearner` and projects the learner view for LEARNER callers. `contextAnchor` is deliberately **not** rendered: it is either the interest label or the pack title, so it cannot show whether a theme was applied |
| `GET /api/family/learner/interests` | family-svc `routes/learner-interests.ts` | `interests[].{slug, state, active}`, `topTheme.{slug,label}` via `usableInterestTheme` | LEARNER token only; any failure or 403 hides the control |
| `POST /api/family/learner/interests/:slug/action` `{action: not_today\|stop\|use}` | same | Response list → `interestEntryFor(slug).state` | Persisted server-side, so the change holds after refresh, reconnect and on other devices. `stop` writes the self-report avoid signal; `use` undoes only the learner's own stop |

Unknown response methods and stages are dropped. A malformed plan is shown as unavailable, never as a partial plan. Only tutor-svc's own "no learning plan" 404 counts as "none". A BFF `NOT_FOUND`, a missing agent session, 401/403 and 5xx all count as unavailable.

## Pack requirements: implemented vs blocked

| # | Requirement | Status | Missing dependency (owner) |
| --- | --- | --- | --- |
| 1 | Render server goal, response methods, applied adaptations | **Partial.** Goal, why-this and response methods are rendered from the plan. Adaptations are still only the existing `renderProfile.supports` (MadeForYouCard), `supports` (RequiredSupportsStrip) and `whyLesson.adaptations` | B03: the learner plan view must expose learner-safe `plannedAdaptations[].{kind, reason}` and a typed interest delivery status (requested / selected / delivered / rejected / unavailable). Today `learnerPlanView` drops both |
| 2 | Offer "nature example / another example / plain examples / show me / read it to me / take a break" only when usable | **Partial.** Existing server-gated controls stay as they are (Another way via `hasAnotherWay`, show-me rung, read-aloud, break). Theme pause/stop is offered only when the engine has a usable theme | B03: no representation-request API ("use a nature example", "use plain examples"). The engine now has nature seed themes (nature, plants, habitats, ecosystems; see Backend status), but there are still no per-step availability flags for theme or plain variants |
| 3 | Request ≠ applied | **Done** for theme controls (pending → saved only on a confirmed state) and the plan version. The existing Another way flow already shows text only from the server response | — |
| 4 | Concept visuals, narration, descriptions and response activity delivered together | **Blocked** | B03: a representation payload (visual + narration + alt description + response activity, with revision id) and a delivered/failed receipt. Nothing exists to render |
| 5 | Keep goal, position and progress when the example changes; apply new versions through the canonical engine | **Partial.** The plan version is read from the server and a newer version is announced. No client mutation of plan or scoring | B03: a mid-session representation swap that the lesson-shell engine applies. Today `replan` is adult/service-driven, and learning-svc prepare has no interest input |
| 6 | Stop/pause a theme, see a plain explanation, honored across refresh/devices | **Partial.** Stop, pause and undo are persisted by family-svc, on web and native | B01: plan composition must re-read stored controls on every entry point (BR04). B03: a plain alternative for the current step |
| 7 | Required supports kept during representation changes; compatible response methods | **Unchanged.** RequiredSupportsStrip and ResponseMethodSwitcher already render the server plan. The new chip lists the plan's `responseMethodOptions` | B03: per-representation compatibility from the server |
| 8 | Stale/withdrawn profile, content unavailable, timeout, failed media, quota | **Partial.** Plan unavailable/offline/updated states added. The existing supports reconcile notices, `ExpandedExplanation` media failure and usage states are unchanged | B01/B03: typed plan refusal codes on the learner read (withdrawn profile, content_unavailable, generation timeout, quota) |
| 9 | Adult explanation of actual supports, context, objective, freshness, missing evidence | **Blocked** | B03: adult plan read by lesson-run id (the plan GET accepts only the agent session id; the adult review routes `…/sessions/:id/actions` resolve lessonRunId but not `/plan`), with `whyThis.adultExplanation`, `plannedAdaptations` and freshness |

## Changed files

- `apps/web/src/lib/api/learner-plan.ts` (+ test): strict learner-plan parser and reader.
- `apps/web/src/lib/lesson-shell/teachingPlan.ts`: memory-only, per-lesson-session registry for the agent route and session id.
- `apps/web/src/lib/lesson-shell/useLessonSession.ts`: publishes to the registry after a successful open and clears it in `closeAgentIfOpen`.
- `apps/web/src/components/learner/lesson-shell/TeachingPlanChip.tsx` (+ test): the chip, dialog and theme controls.
- `apps/web/src/components/learner/lesson-shell/WhyLessonPanel.tsx`: renders the chip beside the existing panel/chip.
- `apps/web/src/lib/services/bff-allowlist.ts`: `GET tutor /api/tutor/agent/session/:param/plan` plus its MANUAL_REVIEW entry.
- `apps/web/messages/*.json`: new `redteamD01.plan.*` namespace in all 10 locales, inserted textually. `docs/i18n/platform-i18n-matrix.json` was regenerated by the audit.

## Accessibility

- Trigger uses `aria-expanded`/`aria-controls`; the dialog is labelled.
- Escape closes the dialog and returns focus (tested).
- All targets are at least 44 px. Status lines use `role="status"` and `aria-live="polite"`; the pending section uses `aria-busy`.
- Animation is `motion-safe` only.
- No diagnosis, functioning-level label or model detail is shown. The level is used only to hide the chip for pre-symbolic delivery.

## Tests run

- `vitest run src/lib/api/learner-plan.test.ts src/components/learner/lesson-shell/ src/server/__tests__/bff-allowlist.test.ts`: 52 files, 398 tests passed.
- `tsc --noEmit` (web) clean. `next lint` on the changed files clean.
- `node scripts/extract-bff-calls.mjs --check` ok.
- `node scripts/i18n-audit.mjs` PASS, 0 EN-identical. `check-i18n-call-sites` 0 defects.
- `check-backend-values-in-ui`: no findings in the changed files; the 58 "NEW" findings are identical on base.
- `check-public-claims` PASS.
- No browser, native-device or real-backend evidence was produced; the parent owns UI testing. The acceptance journeys below remain unverified.

## Native parity (follow-up on the integrated branch)

`apps/mobile/src/components/TeachingPlanChip.tsx` (already mounted by `TutorStage`) now has the same theme controls as web.
- They read the theme through `apps/mobile/src/lib/teachingPlanTheme.ts`, a thin wrapper over the web `getLearnerInterests` / `actOnLearnerInterest` / `usableInterestTheme` / `interestEntryFor`, with no cache. The actor's token decides whose list is read.
- `not_today`, `stop` and undo (`use`) show "Saved" only when family-svc's re-ranked list shows `paused`, `stopped` or `active` for that slug.
- An error, a thrown request or a contradicting 200 says "That didn't save, so nothing changed."
- Confirmations use the existing `redteamD01.plan.theme.*` keys: new lessons only, today's steps, goal and progress stay. No claim that the current explanation changed. No catalog, hook or `TutorStage` edits.
- Controls are at least 44 pt, with `accessibilityState={{ busy, disabled }}` while pending and a polite live region for status.
- Theme state is bound to the lesson run it was read under. A late answer after a run or sibling switch is dropped.
- Tests: `apps/mobile/src/__tests__/components/teaching-plan-chip.test.tsx` covers no theme on 403, request → confirmed stop → undo, the failure, thrown and contradicted cases, a confirmed pause, and no sibling leak.

## Registry / hook audit

| Finding | Severity | Fix |
| --- | --- | --- |
| Web chip: a theme read or action answering after the lesson run changed could write the previous run's theme state into the new run's chip | Low: same device, plan reads stay server-authorized, but it could show a stale "Saved" | Fixed in a separate commit (`TeachingPlanChip.tsx` epoch guard, plus a regression test that fails without it) |
| Registry entries were cleared only by `closeAgentIfOpen`. A lesson that unmounted without closing its agent session (navigation away, sign-out, app kill) left its handle in memory | Low: keyed by an unguessable lesson-run id; no cross-actor read is possible without that id, and the server authorizes `/plan` | Fixed in the same separate commit: `publishTeachingPlanSource` keeps only the newest lesson run (plus a test) |
| `useLessonSession` has no unmount cleanup that clears its published handle | Wiring note | Not changed (global hook). Recommended: in the hook's unmount cleanup, call `clearTeachingPlanSourceForAgent(agentRef.current?.agentSessionId)` without closing the agent session |
| The plan and interests are never persisted (memory only, no localStorage/SecureStore) | — | None needed |

## Backend status (integrated head `10940d9d3`)

- B03 added nature seed themes to `special-interest-engine`: `nature`, `plants` ("Plants & Gardens"), `habitats`, `ecosystems`, with age bands.
- A nature preference can now surface as the learner's usable top theme, and the controls above pause or stop it.
- Theme labels come from the engine in English and are rendered verbatim, so localizing theme labels is a backend/catalog dependency.
- Still absent: a representation-request API and a mid-session swap. The chip keeps the "applies to new lessons" boundary.
- Still absent: learner-safe `plannedAdaptations`/delivery status in the learner plan view, a representation payload with receipt, an adult plan read by lesson run, and typed plan refusals.

## Acceptance journeys: not yet evidenced

The grade-7/grade-5 ecosystem, fraction visuals+narration, non-speaking completion, nature-stopped mid-session, failed audio, sibling isolation and keyboard/SR/reduced-motion journeys all need real backend plan/representation responses. They depend on B01/B03 (no nature theme, no representation payload, no mid-session swap). Sibling isolation on the new surface is covered by a unit test: the registry is keyed per lesson run and memory-only, and the server authorizes each read. That test is not deployed evidence.
