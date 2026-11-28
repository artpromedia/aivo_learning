# WS3 handoff: Claude Code (`wip/claude-lj-ws3`)

Workstream: WS3, make discovery a child would enjoy (README section 7, "Claude Code"). Base: `96c5678aa`. Evidence read: C (journey 1) and the screenshots in `evidence/`.

## Commits and the findings they serve

| Commit | What | Findings |
| --- | --- | --- |
| `test(e2e): add a gated harness and configs for the LJ wave acceptance journeys` | Shared LJ harness and configs. Byte-identical to the same commit on `wip/claude-lj-ws2` and `wip/claude-lj-ws4` | infrastructure |
| `test(e2e): add gated LJ WS3 discovery journeys a kindergartner can use` | `e2e/tests/learner-journeys/ws3-discovery-child.discovery.spec.ts` | acceptance checks for C-A1, C-A4, C-A5, C-A8, C-A10 (and the `utterance.lang` part of C-A9) |
| `test(mobile): add a pending Maestro flow for the LJ WS3 discovery journeys` | `apps/mobile/.maestro/pending-fixture/lj-ws3-discovery-child.yaml` | mobile twin of the same checks |
| this note | handoff | |

These commits fix no finding. The fixes are Codex's (WS3 items 1, 5, 6, 9, 11) and Devin's (WS3 items 2 and 3). The journeys go green when those land.

## Files touched

- `e2e/playwright.config.ts`, `e2e/discovery-ui/launcher.ts`, `e2e/playwright.lj-discovery.config.ts`, `e2e/playwright.lj-staging.config.ts`, `e2e/tests/learner-journeys/lj-harness.ts` (harness commit)
- `e2e/tests/learner-journeys/ws3-discovery-child.discovery.spec.ts`
- `apps/mobile/.maestro/pending-fixture/lj-ws3-discovery-child.yaml` (new file only; see the lane note below)
- this file

Lane note: the brief allows new Maestro files under `apps/mobile/.maestro/flows/`. A file there is selected by the Mobile E2E lane and must be mapped in `apps/mobile/scripts/e2e-journey-groups.mjs` (`src/__tests__/e2e-journey-groups.test.ts`, "every flow on disk is mapped ... fail-closed") and pass the testID audit, and the testIDs it needs do not exist yet. Putting it in `flows/` would turn the mobile tests red, and the mapping file is outside my lane. So the flow is in `pending-fixture/`, the documented place for flows that wait on UI or fixtures (`.maestro/README.md`, "FD-2 discovery journeys"). It is a new file only. Codex (or the lead) promotes it into `flows/` and maps it once the testIDs exist. If the lead prefers it in `flows/` now, the mapping in `e2e-journey-groups.mjs` and timing baseline must come with it.

## Setup the journeys follow

Same harness as `e2e/tests/discovery-ui/discovery-journeys.spec.ts` (FD-2): the production web build against the real baseline services and a scratch Postgres, booted by `e2e/discovery-ui/launcher.ts`. Each journey seeds a synthetic family with a kindergartner, the guardian consents and submits the intake through the UI, the outbox is drained, the run is started through the production start route (no `readAloud` preference, so the band default applies), and the real runner UI resumes it, as the FD-2 legacy-runner journeys do. No mocks of application responses; the only interception is the dropped connection in C-A8.

What each journey asserts:

- C-A1: speechSynthesis is replaced by an init-script recorder. With no tap, the prompt and every choice label of each spoken item are uttered (letter-sound items with `readAloudSuppressed` must show `baseline-read-aloud-suppressed` instead); every utterance names a language; each choice has `baseline-choice-speak-<choiceId>` and tapping it speaks that label. I checked the recorder itself in local Chromium against a static page: three utterances recorded with their text and language.
- C-A4: the visible text of the intro, access check, every item, the exit ticket and the result has none of `reviewed_bank`, `frozen item`, `llm_preferred`, `llm_required`, `llm_generated`, `presentation individualized`, `verified vs blueprint`, `no generated presentation`, `observational ·`, `sha256:`.
- C-A5: two `baseline-cant-access-skip` taps in a row each send `accessBarrier.kind = "cannot_access"`, each response has `done: false` and a next item, there is no exit ticket, and the session is still `in_progress`.
- C-A8: with a choice picked, the first `/respond` is aborted (`internetdisconnected`). The learner sees `baseline-connection-lost` (or the existing `proctor-connection-lost`) holding the chosen label, never `baseline-error`. "Try again" re-sends the same `servedActivityId` and `response`, and the server reports `itemsAnswered: 1`.
- C-A10: at 390 x 844 with touch, after picking a choice and without scrolling, "That's my answer" and `baseline-skip` are in the viewport and the page has no sideways overflow.

## How they are gated

- No CI job runs `playwright.lj-discovery.config.ts`; the FD-2 lane runs only `playwright.discovery-ui.config.ts` (and fails on any skip, so nothing gated is in `tests/discovery-ui/`). The `api` project ignores `tests/learner-journeys/`. Every test skips unless `AIVO_LJ_ACCEPTANCE=1`. CI typechecks the spec (`npm run typecheck`).
- Run, from the repo root, once the fixes land: `AIVO_LJ_ACCEPTANCE=1 DISCOVERY_UI_PLAYWRIGHT_CONFIG=playwright.lj-discovery.config.ts DISCOVERY_UI_MIN_PASSED=1 pnpm e2e:discovery-ui` (set `NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED=true` for the web build, as the CI job does).
- Maestro: `maestro test apps/mobile/.maestro/pending-fixture/lj-ws3-discovery-child.yaml -e MAESTRO_LJ_PARENT_EMAIL=... -e MAESTRO_LJ_PARENT_PASSWORD=... -e MAESTRO_LJ_K_LEARNER_ID=...` against a staging build, Android only (it uses airplane mode).

## Commands run (real results)

- `e2e`: `npm install --no-package-lock`, then `NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck`: tsc clean, "typecheck-guards: OK".
- `npx playwright test -c playwright.lj-discovery.config.ts --list`: 5 tests in 1 file. Run without the gate: 5 skipped.
- Speech recorder check in local Chromium (static page, no app): recorded `[{"text":"How many?","lang":"en-US"},{"text":"6","lang":""},{"text":"8","lang":""}]`.
- `apps/mobile`: `node scripts/audit-maestro-flows.mjs`: consistent (244 strings matched, no credentials, app ids aligned); `node scripts/lint-maestro-tags.mjs`: OK; `node --experimental-strip-types --test src/__tests__/e2e-journey-groups.test.ts src/__tests__/e2e-flow-contracts.test.ts src/__tests__/e2e-timing-baseline.test.ts`: 57 tests, 57 pass. The flow YAML parses (two documents).
- Not run: the journeys on the FD-2 stack (they target unbuilt UI and would fail by design; the stack also needs a production web build), the Maestro flow on a device (no device here).

## Contract shapes other lanes must match

Codex, web runner (`apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx`):
- each choice tile `data-testid="baseline-choice-<choiceId>"` (the journeys fall back to `main button[aria-pressed]` with the label), with a speaker button `data-testid="baseline-choice-speak-<choiceId>"`;
- read-aloud `always` by default for K to 2, speaking the prompt then each choice, with `utterance.lang` set;
- the held-answer retry dialog for every context: `data-testid="baseline-connection-lost"` showing the chosen label, with a "Try again" button that re-sends the same answer (same `operationId`);
- "Can't access" (`baseline-cant-access-skip`) sends `accessBarrier: { kind: "cannot_access", responseMode }`;
- no provenance chip on learner or parent surfaces.

Codex, mobile (`apps/mobile/src/screens/Baseline.tsx`): `baseline-choice-<id>`, `baseline-choice-speak-<id>`, `baseline-confirm` (select then confirm, WS3 item 8), `baseline-not-sure`, `baseline-cant-access`, `baseline-connection-lost`, `baseline-connection-retry`.

Devin (assessment-svc): `/respond` with `accessBarrier` never counts toward `SKIP_STREAK_STOP`, so two in a row return `done: false` with a next item (WS3 Devin item 2).

## Requests for other lanes

- Codex: build the contract above; then move `apps/mobile/.maestro/pending-fixture/lj-ws3-discovery-child.yaml` into `flows/` and map it in `apps/mobile/scripts/e2e-journey-groups.mjs`.
- Devin: access barriers outside the skip streak, and the skip warning before the stop rule (WS3 Devin items 2 and 3).
- Lead: a staging fixture for the Maestro flow (a K learner with consent and a submitted intake, no run yet).

## Merge risks

- The harness commit is identical on WS2, WS3 and WS4.
- Codex may rename the runner's "That's my answer" or "Skip this one" copy (C-A14 renames Skip to "Not sure yet"). The journeys select confirm by `/that.s my answer|esa es mi respuesta/` and skip by `baseline-skip`; if the confirm copy changes, add `data-testid="baseline-confirm"` on web too and switch the selector.

## Still open

- C-A1, C-A4, C-A5, C-A8, C-A10 stay open until the fixes land and these journeys pass. C-A2, C-A3, C-A6, C-A7, C-A9 (beyond `lang`), C-A11 to C-A15 are not covered by these journeys.
