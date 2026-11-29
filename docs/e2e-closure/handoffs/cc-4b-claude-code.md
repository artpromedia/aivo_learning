# CC-4 part B hand-over: E2E-10, E2E-11, E2E-13

Package CC-4, steps 3, 4 and 5. Claude Code, 2026-11-29.

- Worktree branch: `worktree-agent-a181c743ac3c970d3` (local only, not pushed), based on `68fca8b2`.
- Head at the time of writing: the commit that adds this file (see `git log`). The code head before it is `ee8c4877`.
- Findings: E2E-10, E2E-11, E2E-13. Also B-01 (reconciled in brain-svc only, at the coordinator's request).
- Acceptance steps advanced: S2, S3, S4, S13 (E2E-10); S2, S3 (E2E-11). E2E-13 has no S step; it serves S16-style honesty about what the product does.
- No migration was added on this branch. No file under `infra/`, `.github/` or any production values file was changed.

## 1. Commits

Oldest first. The first nine were written by an earlier agent that stopped on a usage limit; I reviewed each one and ran its tests (section 3).

| Commit | Finding | What it does | Review result |
| --- | --- | --- | --- |
| `f921aa16` fix(brain-svc) | E2E-10 | Adds three signals to the clone back-stop level table | Correct against the assessment-svc table at `68fca8b2`. Superseded in part by `817232d1` (B-01). |
| `bb838ceb` test(brain-svc) | E2E-10 | P4 through the clone routes on real Postgres; shared P4 fixture | Ran, passes. |
| `536d3044` fix(learning-svc) | E2E-10 | The Studio scenario theme reads the brain's interests | Ran, passes; the route test fails without the fix (I checked). |
| `8d43a566` test(e2e) | E2E-10 | Playwright P4 discovery, brain approval, first lesson | Written, not run (needs staging). Typechecks and is collected. |
| `e2328d96` test(mobile) | E2E-10 | Maestro flow for P4's first lesson | Written, not run (needs a simulator). YAML parses (2 documents, 17 steps). |
| `125ff941` feat(comms-svc) | E2E-11 | Placement-consent reminder template and its own 20 h digest | Ran, passes. No migration: `template` is `varchar(60)`. |
| `8bafd992` feat(recommendation-svc) | E2E-11 | 24 h and 72 h reminders, 72 h escalation, `placementConsent` on the card | Ran, passes. Wired to a real scheduler. Never applies a placement (see 4.2). |
| `0b9515a6` feat(web) | E2E-11 | Parent card states the level in use and the reminders | Ran, passes. |
| `735c755b` feat(mobile) | E2E-11 | Same on the mobile suggestion screens | Ran, passes. |
| `817232d1` fix(brain-svc) | B-01, E2E-10 | PRE_SYMBOLIC from the communication mode only | New. See 4.1. |
| `6e579182` feat(content-variants) | E2E-13 | Client-safe `LITERACY_POLICY` constant and `./literacy` subpath | New. |
| `b95986af` fix(recommendation-svc) | E2E-11 | Makes `check-wiring-gate.mjs --base 68fca8b2` pass | New. Fixes the earlier reminder commits. |
| `2a68fda3` feat(web) | E2E-13 | Literacy language statement in settings and in literacy lessons | New. |
| `ee8c4877` feat(mobile) ... [skip ci] | E2E-13 | Same on mobile | New. |

Two things about the earlier agent's commits that I did not rewrite:

- `e2328d96` and `735c755b` touch only `apps/mobile/**` but their subjects do not end with `[skip ci]` (finding N-05).
- All nine carry `Co-Authored-By: Claude Fable 5.2`, not the attribution line set for this session.

GitHub reads `[skip ci]` from the head commit of a push only. The head of this branch will be the hand-over commit, which has no marker, so a push of this branch to a `claude/**` branch would start `mobile-build.yml` (it filters on `apps/mobile/**` paths). Push it to `wip/**` (no workflow runs there), or put `[skip ci]` on the head commit.

## 2. What each task now does

### E2E-10: persona P4

- brain-svc builds a P4 brain that carries the functioning level (NON_VERBAL), the supports (the level's own and the finalised IEP's) and the interests, and it cannot teach until the parent approves it. Proved through the real routes on Postgres.
- learning-svc's first Studio lesson for that brain tells generation NON_VERBAL, AAC board responses and the interest as the scenario setting, and serves the learner a NON_VERBAL presentation with the aac input mode, switch scanning and extra wait time. Before `536d3044` the interests had no reader.
- Recorded gap, not fixed: the web discovery baseline sends "Switch access" as the keyboard response mode and has no scan highlight, so a single-switch learner cannot answer discovery without a partner (a `fixme` case in the spec). The mobile discovery screen has no per-choice test ids and no switch scanning.

### E2E-11: placement reminder

- A reminder did not exist. Now: recommendation-svc job `recommendation-placement-consent-reminders` (registered in `packages/scheduling` JOB_REGISTRY, started with `startSafeCron` in `services/recommendation-svc/src/server.ts`, every 30 minutes, advisory lock and run ledger) reminds every parent on the care team at 24 h and 72 h and, at 72 h, tells the other adults the card names that a parent has not answered.
- The parent's card (web `/parent/learners/[learnerId]`, mobile suggestions list and detail) says which level lessons use meanwhile, that it is provisional, what the card proposes, when reminders were sent and when the next is due, and when the care team was told.
- Never auto-applies: the job does not write `profile_recommendations_v2` or `learners.curriculum_alignment`. Test `reminds the parent at 24 h and 72 h, escalates to the teacher at 72 h, and never applies the placement` runs passes at 25 h, 26 h, 60 h, 73 h, 74 h, 96 h, 7 days and 30 days and then asserts (`expectNothingApplied`) that the recommendation is still PENDING with no `decidedAt` or `appliedAt`, that the learner's `curriculum_alignment` equals the held alignment exactly (delivery-policy/1 serving, v2 held), and that no adaptive outbox event was written. A second test shows a teacher still gets 403 on accept after the escalation.
- Weaker than rule 3 asks: a failed delivery is logged and counted in the cron run ledger (`failed`), but there is no Prometheus counter for it.

### E2E-13: literacy language

D6 is unanswered, so no language was added. The product now says which language literacy lessons use.

- Source: `LITERACY_POLICY` in `packages/content-variants/src/literacy.ts` (option A, subjects reading, writing, speech, target language `en`). `DEFAULT_POLICY` is built from it; a test checks it against `data/policy.json`.
- Derivation: `apps/web/src/lib/literacy/literacy-language.ts` decides which tutors teach literacy (Sage, Echo, from the canonical tutor-to-subject map) and which message keys to use. The statement key is named after the policy's subject set (`statement.reading_speech_writing`) and the language key after its target language (`languageName.en`). If the policy changes and the catalogs do not, `literacy-language.test.ts` fails.
- Where it shows:
  - Web Settings > Language & region (`/parent/settings`, `LanguagePreferencesPanel`) and mobile Settings > Language (`LanguageSettings`): a "Literacy lessons" note, to anyone whose interface, notification or content language is not English. English only users see nothing.
  - A Sage or Echo lesson (web `LessonShellClient`, mobile `TutorStage`) for a learner who reads the app, or asked for the lesson, in another language: the same statement plus "Menus and buttons stay in {your language}". It replaces the "This lesson is in English right now" fallback line for literacy lessons, because for literacy English is the policy, not a temporary fallback. Math and other lessons keep the fallback line.
- English copy: "Reading, writing and speech lessons are taught in English." Settings adds: "This does not change with the languages you choose here. Menus, buttons and messages follow your language settings." The copy does not say lesson instructions are translated: under option A the support layer is translatable, but whether it is served in a locale depends on that locale's variants, and the language status copy says lessons are currently in English for many locales.
- Messages: five keys under `language.literacy` in all ten `apps/web/messages/<locale>.json` catalogs (en, es, fr, de, pt, zh, ja, ko, ar, hi), inserted as the last child of `language` with no reordering or reformatting. The translations are mine, not a translator's; they need human review like any machine draft. `apps/web/messages/access/` (nine files) is a separate catalog that these screens do not read; I did not change it.
- Not covered: the Learning Studio host (`StudioSequenceClient`, `LearningStudioHost`), which Today uses for many lessons, has no literacy statement. Its view carries no subject or tutor slug at the point where a note would go.

## 3. Local test commands and real results

Environment: Postgres 16.15, a throwaway cluster on port 5499 under `/var/lib/postgresql/cc4b`, migrated with `pnpm --filter @aivo/db run db:migrate` into one database per service. Python 3.13 venv outside the repo.

| Command (from the package directory unless noted) | Result |
| --- | --- |
| brain-svc: `AIVO_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5499/aivo_brain python -m pytest -q` | Before `817232d1`: `1090 passed, 1 skipped`. After: `1091 passed, 1 skipped, 1 warning, 2 subtests passed`. |
| brain-svc: same, `tests/test_p4_high_support_brain_realdb.py tests/test_clone_pipeline.py` | After `817232d1`: `50 passed`. The three P4 real-Postgres cases ran (not skipped). |
| brain-svc: `test_clone_pipeline.py` with the `68fca8b2` `clone_pipeline.py` | `3 failed, 43 passed`: the new mapping rows fail without `f921aa16`, as intended. |
| learning-svc: `DATABASE_URL=... pnpm exec tsx --test tests/e2e10-p4-first-lesson.integration.test.ts` | `tests 3, pass 3, fail 0, skipped 0`. With the `68fca8b2` `lesson-studio-plan.ts`: `pass 2, fail 1`. |
| learning-svc: the six other suites that import `lesson-studio-plan` (ls1, ls2, ls3, s5, d07-d18, ws4) | `tests 32, pass 32, fail 0`. |
| learning-svc, comms-svc: `npx tsc --noEmit` | Both exit 0. |
| comms-svc: `DATABASE_URL=... node --test --import tsx tests/placement-consent-reminder.test.ts tests/recommendation-pending.test.ts` | `tests 15, pass 15, fail 0, skipped 0` (the Postgres digest case ran). |
| recommendation-svc: `DATABASE_URL=... npx vitest run src/__tests__/placement-consent-reminders.db.test.ts` | `11 passed (11)`. Rerun after `b95986af`: `11 passed`. |
| recommendation-svc: `DATABASE_URL=... npx vitest run` (whole suite) | `Test Files 46 passed (46), Tests 321 passed (321)`. |
| recommendation-svc: `npx tsc --noEmit` | Fails on a fresh checkout with `Cannot find module '@aivo/audit-svc'` until `services/audit-svc` is built (`pnpm run build` there). After that build: exit 0. Not caused by this branch. |
| packages/scheduling: `pnpm test` | `tests 33, pass 33, fail 0`. |
| packages/content-variants: `npx tsc --noEmit && npx vitest run` | `14 files, 199 passed`. |
| e2e: `npx tsc --noEmit -p tsconfig.json; node typecheck-guards.mjs` | exit 0; `typecheck-guards: OK`. |
| e2e: `npx playwright test --config playwright.adaptive-persona.config.ts --list` | The E2E-10 case and its `fixme` case are collected (26 tests in 2 files). |
| web: `npx vitest run src/lib/placement/placement-in-use.test.ts src/components/parent/RecommendationApprovalsCard*.test.tsx` | `3 files, 29 passed`. |
| web: `npx vitest run src/lib/literacy src/components/i18n/LanguagePreferencesPanel.literacy.test.tsx` | `2 files, 18 passed`. |
| web: `npx vitest run src/components/learner/lesson-shell/LessonShellHonesty.test.tsx` | `16 passed` (5 new E2E-13 cases). |
| web: `npx vitest run src/i18n scripts src/components/parent/views/SettingsView.notifications.test.tsx src/components/i18n src/components/learner/lesson-shell src/lib/literacy src/lib/i18n` | `132 passed, 1 failed (133 files); 2618 passed, 1 failed`. The failure was `StepActivity.fallback.test.tsx > template smoke (FE-S1) > nova.comparing-fractions.v1 n4 (teach)`. Rerun alone: `567 passed`. I read it as load-related; this branch does not touch `StepActivity`. |
| web: `pnpm --filter @aivo/web i18n:check` (and `-- --strict`) | `i18n check: 0 issue(s) across 9 locale(s)`, after the E2E-11 keys and again after the E2E-13 keys. |
| web: `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p tsconfig.json` | exit 0. (Killed by memory once when run beside vitest.) |
| web: `npx eslint` on the changed web files | exit 0. |
| mobile: `npx jest --config jest.config.cjs src/__tests__/screens/parent-suggestion-placement.test.tsx` | `6 passed`. |
| mobile: `npx jest --config jest.config.cjs src/__tests__/components/language-settings-literacy.test.tsx src/__tests__/components/language-settings-family.test.tsx src/__tests__/components/lesson-shell-w2.test.tsx` | `3 suites, 66 passed`. |
| mobile: `npm test` (node unit suite) | `tests 1537, pass 1537, fail 0`. |
| mobile: `npx tsc --noEmit` | exit 0, before and after the E2E-13 change. |
| repo root: `node scripts/ci/check-wiring-gate.mjs --base 68fca8b2` | Before `b95986af`: `FAIL`, eight unwired exports from the reminder commits. After: `PASS: check-wiring-gate verified 11 new export(s) (6 allowlisted, 0 unwired)`. |
| repo root: `node scripts/check-doc-hygiene.mjs` | `PASS, 0 findings`. |

## 4. Notes for the lead

### 4.1 `clone_pipeline.py` reconciliation (B-01)

Another agent changed `services/brain-svc/src/brain_svc/services/clone_pipeline.py` in a different worktree. On this branch only `_level_from_parent_signals` (and its docstring) changed, in two commits.

`f921aa16` (earlier agent), against `68fca8b2`:

- PRE_SYMBOLIC: added device `hand_over_hand` (was: comm `pre_symbolic` or device `partner_assisted`).
- NON_VERBAL: added response `eye_gaze` (was: comm `non_verbal` or device `eye_gaze`).
- SUPPORTED: added device `with_prompts` (was: comm `aac_device` or `sign_language`, or device `guided`).
- LOW_VERBAL: unchanged (comm `limited_verbal`, device `switch_access`, response `switch_scan`).
- Docstring: now names `services/assessment-svc/src/services/legacy-functioning-level.ts` `deriveLegacyAccessCompatLevel` instead of `level-router.ts`.

`817232d1` (mine, at the coordinator's request, following B-01 and the CC-4a change to the assessment-svc table):

- PRE_SYMBOLIC: comm `pre_symbolic` only.
- NON_VERBAL: comm `non_verbal`, device `eye_gaze`, response `eye_gaze`.
- LOW_VERBAL: comm `limited_verbal`, device `switch_access`, response `switch_scan`.
- SUPPORTED: comm `aac_device` or `sign_language`, or device `guided`, `with_prompts`, `partner_assisted`, `hand_over_hand`.
- Docstring keeps the pointer to `legacy-functioning-level.ts` and adds the B-01 rule.

Net change from `68fca8b2`: `partner_assisted` moves from PRE_SYMBOLIC to SUPPORTED; `hand_over_hand` (previously unmapped, so STANDARD) becomes SUPPORTED; response `eye_gaze` becomes NON_VERBAL; `with_prompts` becomes SUPPORTED. `tests/test_clone_pipeline.py` covers each, plus `non_verbal` with `partner_assisted` (NON_VERBAL, first branch wins). The order of branches did not change. The docstring of `derive_functioning_level` still mentions `level-router.ts`, which calls the same TypeScript function; I left it. Persona P4 (comm `non_verbal`) is NON_VERBAL under every version; its real-Postgres tests pass after `817232d1`. I did not edit assessment-svc. The two tables match only once CC-4a's assessment-svc change lands.

### 4.2 Placement reminder: scheduler and safety

- Scheduler: `startSafeCron({ jobName: "recommendation-placement-consent-reminders", periodMs: 30 min, tickIntervalMs: 5 min, lock, ledger })` in `buildApp`, stopped in the `onClose` hook, registered in `packages/scheduling` with `staleAfterMs` 90 min for the watchdog. It runs wherever recommendation-svc's other fleet-safe sweeps run.
- Idempotency: one `notification_tasks` row per recipient, card and stage, looked up in every status before insert; comms-svc answers a repeated stage "suppressed" through a 20 h digest on its own template. A missed 24 h stage is never sent after 72 h.
- No auto-apply: proved by the test named in section 2.

### 4.3 Store and help-center copy (E2E-13, for CX-3; not edited)

- App Store and Play Store listings (`apps/mobile/store/*/LISTING.md` and the screenshot HTML): no claim about lesson languages. They list "reading, writing" among the tutors' subjects without a language.
- Help Center (`apps/help-center/src/content`, `messages/en.json`): no claim about multilingual lessons found.
- Web FAQ copy already says lessons are in English (for example "Learners practice with authored lessons in English", "Lessons are currently in English").
- One page to check: `/family-experiences` (`apps/web/src/components/marketing/approved-family/pages/FamilyExperiences.jsx`) has a "Bilingual learning" parent quote: "Having first-language academic bridges right beside English science and ELA terms ... those translation supports gently stepped back as independent reading fluency grew", and a case file "Bilingual / ELL Academic Transfer" (LRN-3133). It does not claim literacy is taught in other languages, but it implies first-language supports beside English ELA. CX-3 should confirm that feature exists. The investor teaser and case-study pages also mention "Bilingual" cohorts.

### 4.4 UI changes, screenshots and accessibility

E2E-11 (earlier agent): the placement notice on the parent's card. Its commits carry no screenshots and I took none for it.

E2E-13: I could not render the signed-in settings page or a lesson locally (both need an account and services). I rendered the two web note components on their own, with the real Spanish and Arabic catalogs and the app's Tailwind build, in the pre-installed Playwright Chromium. These show the notes only, not the full pages:

- `docs/e2e-closure/handoffs/cc-4b/literacy-note-es-375.png`, `literacy-note-es-desktop.png`
- `docs/e2e-closure/handoffs/cc-4b/literacy-note-ar-375.png`, `literacy-note-ar-desktop.png` (right to left)

Light theme only. axe-core (WCAG 2.0 A and AA, 2.1 AA, 2.2 AA) on those renders at 375 px and 1280 px: one violation each, `document-title`, which belongs to my harness page (no `<title>`), not to the component. No colour contrast or other violations.

Mobile: no screenshots (no simulator). The settings note reuses the section's own row title and body styles; the lesson note is a bordered card above the lesson.

Small inconsistency, existing behaviour reused: mobile names the learner's language with `LOCALE_NATIVE_NAMES` ("Español"), so the Spanish lesson note reads "siguen en Español" with a capital letter; web uses `Intl.DisplayNames` ("español").

## 5. What the lead must run

On the staging candidate, after seeding the `p4Discovery` learner described in `e2e/persona/README.md` ("P4 discovery"):

```bash
cd e2e
AIVO_P4_DISCOVERY_ACCEPTANCE=1 E2E_BASE_URL=https://staging.aivolearning.com \
  E2E_PERSONA_FIXTURES_JSON="$(cat persona-fixtures.json)" \
  npx playwright test --config playwright.adaptive-persona.config.ts --grep @p4-discovery
```

On a simulator with the candidate build, after that journey:

```bash
maestro test apps/mobile/.maestro/pending-fixture/e2e10-p4-first-lesson-after-discovery.yaml \
  -e MAESTRO_PARENT_EMAIL=... -e MAESTRO_PARENT_PASSWORD=... \
  -e MAESTRO_P4D_LEARNER_NAME=... -e MAESTRO_P4D_PIN_D1=... -e MAESTRO_P4D_PIN_D2=... \
  -e MAESTRO_P4D_PIN_D3=... -e MAESTRO_P4D_PIN_D4=... -e MAESTRO_P4D_TASK_ID=...
```

In CI (the jobs that already exist): brain-svc Python validate (with a database for the realdb suite), learning-svc and recommendation-svc DB certification, comms-svc tests, web vitest shards and `i18n:check -- --strict`, mobile jest components, and `node scripts/ci/check-wiring-gate.mjs --base <merge base>`.

E2E-11 on staging, by hand: leave a placement card unanswered for more than 24 h (or move its `created_at` back on a synthetic learner) and check that the parent gets one in-app and email reminder, that the card shows the level in use and the next reminder, and that after 72 h the teacher on the card gets the escalation and still cannot approve.

E2E-13 on staging, by hand: as a parent with the interface in Spanish, open Settings > Idioma y región and check the "Lecciones de lectoescritura" note; as a Spanish learner, open a Sage lesson and check the note above the lesson. Then check a Today lesson that opens in the Learning Studio (not covered, see section 2).

## 6. Docs changed

- `docs/i18n/kt1-content-variants-design.md`, section 5: how the apps state the literacy language and where the rule lives.
- `e2e/persona/README.md` and `apps/mobile/.maestro/README.md` (earlier agent): the P4 discovery fixture and how to run the two journeys.
- This file and the screenshots under `docs/e2e-closure/handoffs/cc-4b/`.

## 7. Open questions

1. D6, literacy languages: still open. Nothing was added. If D6 approves languages, `LITERACY_POLICY`, `data/policy.json`, the policy validator (option A only today) and the `language.literacy` keys change together.
2. Should the Learning Studio show the literacy statement too? It needs the subject or tutor at the Studio's header; I did not add it.
3. Should "speech" stay in the literacy statement? The policy lists it, so the copy names it; Echo lessons therefore get the note.
4. B-01: the brain-svc table now follows the B-01 rule; it agrees with assessment-svc only after CC-4a's change merges. Merge them together.
5. Should the reminder job's failed deliveries get a Prometheus counter (rule 3)? Today they are logged and counted in the run ledger only.

## 8. What I could not do

- Run anything against staging, a simulator or a device (the Playwright P4 journey and the Maestro flow are written, not run).
- Render the full signed-in web pages or any mobile screen for screenshots; the screenshots show the web notes in isolation.
- Verify the translations with a native speaker.
- Verify that Hermes supports what the mobile note uses: it uses only the catalog and `LOCALE_NATIVE_NAMES`, no `Intl` API, so I expect no gap, but I did not run it on a device.
