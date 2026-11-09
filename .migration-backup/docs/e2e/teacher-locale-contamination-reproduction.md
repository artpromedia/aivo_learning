# Teacher-parity locale contamination — reproduction & root cause

**Status:** reproduced deterministically, fixed, regression-guarded.
**Failure class:** cross-invocation database state leak (not a flake, not a timing issue).

## Baseline

| Fact | Value |
| --- | --- |
| `main` at time of analysis | `74f74879fb77de2316f9446d614751b0090b1cdd` |
| `main` at branch time | identical — `74f74879fb77de2316f9446d614751b0090b1cdd` (verified via `git fetch origin main`) |
| Branch base SHA | `74f74879fb77de2316f9446d614751b0090b1cdd` |
| Failed E2E run analyzed | `33427367631` (workflow `E2E (API + UI journeys)`, job `api-e2e` = `99604102942`) |
| Retained artifact | `playwright-report-74f74879fb77de2316f9446d614751b0090b1cdd-1` |

In that run: API shards 1/4–4/4 green, canonical IEP green, family golden journey green,
browser UI shards 1–7 green, **browser UI shard 8 red** with `teacher-parity.ui.spec.ts`
failing on English assertions against pages rendered in Spanish.

## Root cause, verified link by link

1. `e2e/tests/ui/language-picker.ui.spec.ts` — the journey
   *"guardian capability gates the family card"* signs in a teacher context as the **seeded
   roster teacher `ppl-alvarez`** (`mintCookie("teacher")` → `SEEDED.teacher`) and clicks the
   topbar picker to Spanish (`lp-option-es`), asserting the family cascade never appears.
2. That interaction leaves a **durable Spanish row** in the canonical account-language store
   for `ppl-alvarez`. The observed row (`source: "device_hint"`, `explicit: false`) identifies
   the writer: the signed-in switcher's device→account **seeding** effect in
   `apps/web/src/hooks/useLocalePreferences.tsx` — a signed-in account with *no* stored row
   plus an `aivo_locale=es` cookie gets the cookie written into the account. Whichever client
   path performs the write, the end state is the same: a canonical
   `web_user_language_preferences` row saying Spanish for `ppl-alvarez`.
3. Closing the browser context restores **nothing** — the row is server state, not browser
   state.
4. `e2e/tests/ui/teacher-parity.ui.spec.ts` signs in as the **same** `ppl-alvarez` and asserts
   English strings (`"Quizzes"`, `"Something went wrong"`, …), assuming a language it never
   established.
5. `e2e/playwright.config.ts` pinned **every** sequential Playwright invocation to one fixed
   PGlite directory (`e2e/.aivo-e2e-data`). Each CI step boots a fresh dev server —
   which *looks* like isolation — but the database underneath persists across all ~17
   invocations of the `api-e2e` job. `language-picker` runs in an early UI shard;
   `teacher-parity` sorts into shard 8; the row travels between them.
6. `apps/web/src/i18n/request.ts` reads that row on **every server render** for a signed-in
   actor, and `EffectiveLanguageResolver` ranks the account tier **above** the `aivo_locale`
   cookie (`explicit route override → user preference → org default → cookie →
   Accept-Language → en`). So a fresh context with no cookie still renders Spanish. That is
   also why "add an English cookie" could never have been a fix on its own.

## Reproduction (clean checkout of `74f74879`)

All commands from `e2e/`, with the standalone deps installed (`npm install`) and root deps
installed (`pnpm install --frozen-lockfile`). No cookies, tokens or credentials are printed by
any step below; the probe reads locale codes and ids only.

```sh
# 1 · delete ONLY the isolated local E2E database
rm -rf .aivo-e2e-data

# 2 · run the locale-mutating language-picker journey (boots its own dev server)
npx playwright test tests/ui/language-picker.ui.spec.ts \
  --project=ui-chromium -g "guardian capability"

# 3 · read the canonical account-language record for ppl-alvarez
#     (any GET /api/account/language-preferences authenticated as ppl-alvarez/teacher)

# 4 · run teacher-parity against the SAME PGlite directory
npx playwright test tests/ui/teacher-parity.ui.spec.ts --project=ui-chromium
```

### Recorded canonical state (step 3, redacted probe output)

Before step 2 (clean database):

```json
{"actor":"ppl-alvarez","httpStatus":200,"stored":false,"uiLocale":"en","effectiveUiLocale":"en","source":"device_hint","explicit":false,"updatedAt":null}
```

After step 2:

```json
{"actor":"ppl-alvarez","httpStatus":200,"stored":true,"uiLocale":"es","effectiveUiLocale":"es","source":"device_hint","explicit":false,"updatedAt":"2026-09-01T00:06:19.682Z"}
```

### Step 4 result at the base SHA

**10 of 11 tests failed** (the eleventh is the learner-actor RBAC denial, which does not
depend on the teacher's language). First failed assertion — exactly the class the CI artifact
shows:

```
teacher-parity.ui.spec.ts:183
Error: expect(locator).toBeVisible() failed
Locator: getByRole('heading', { name: 'Quizzes', level: 1 })
```

The accompanying accessibility snapshot of `/teacher/quizzes` (document URL
`/teacher/quizzes`, document language Spanish) contains:

```yaml
- link "Saltar al contenido"
- heading "Cuestionarios" [level=1]
- heading "Algo salió mal" [level=3]
```

The failure screenshot shows the full teacher shell in Spanish — sidebar («Estudiantes»,
«Mensajes», «Libro de calificaciones»), topbar language pill «Español», error card «Algo salió
mal» — for actor `ppl-alvarez`.

### Order reversal (proof it is state, not code)

Same base SHA, clean database, **teacher-parity first**: all 11 tests pass (1.0 m). Then
language-picker second passes as well — and leaves the Spanish row behind for whoever runs
next. Execution order alone flips the outcome; no timing, retry or selector explanation
survives that.

| Order (shared PGlite dir, base SHA) | teacher-parity result |
| --- | --- |
| language-picker → teacher-parity | **10/11 failed** |
| teacher-parity → language-picker | 11/11 passed |

## The fix (defense in depth)

1. **Actor separation** — the locale-mutating teacher journey now runs as the dedicated
   `e2e-language-teacher` identity (`LOCALE_MUTATION_TEACHER` in `e2e/utils/locale-fixture.ts`);
   `ppl-alvarez` is never written by a locale test, and the test itself asserts, through the
   canonical API, that the parity actor's record stayed English. The capability assertion
   (teacher sees no family card) is unchanged: it derives from guardianship rows, and both
   actors guard nobody.
2. **Explicit locale ownership** — `e2e/utils/locale-fixture.ts` reads/provisions/verifies
   locales through the real `/api/account/language-preferences` contract (never the database,
   never only a cookie), can restore the prior record in a `finally`, and logs nothing but ids
   and locale codes.
3. **Pinned preconditions** — `teacher-parity.ui.spec.ts` establishes English for its actor in
   `beforeAll` via the canonical contract, refuses to run unless the server reports
   `effective.uiLocale === "en"`, and only then adds the `aivo_locale=en` cache cookie.
   Selectors remain English-only.
4. **Namespace isolation** — `e2e/utils/db-namespace.ts` + `playwright.config.ts` honour
   `PGLITE_DATA_DIR` / `E2E_DB_NAMESPACE`; `.github/workflows/e2e.yml` gives every invocation
   `<run_id>-<run_attempt>-<step-id>`, each auto-migrating and seeding its own state, with
   cleanup scoped to the current run's prefix. Local development keeps the stable
   `e2e/.aivo-e2e-data` default when no namespace is set.
5. **Regression** — `e2e/tests/ui/locale-actor-isolation.ui.spec.ts` runs the
   Spanish-actor/English-actor sequence in both orders (plus a third-locale variant) inside one
   invocation and fails if the two accounts ever resolve to one preference row.
6. **Evidence** — every invocation writes a redacted state manifest
   (`e2e/state-manifest/`, uploaded with the Playwright artifact): run id/attempt, SHA,
   namespace, and per-actor expected/effective locale rows.

## Verification performed on the fixed tree (this branch)

All runs single-worker with `E2E_CHROMIUM_PATH` pinned to the pre-provisioned browser; every
invocation in a fresh `E2E_DB_NAMESPACE`.

| Run | Result |
| --- | --- |
| `locale-actor-isolation.ui.spec.ts` `--repeat-each=20 --workers=1` (60 executions: both orders ×20 + scoped-restore variant ×20) | **60/60 passed**, twice (two independent 20× batteries, 6.4 m / 6.5 m) |
| Order A: `language-picker` → `teacher-parity`, one namespace | teacher-parity **11/11 passed** after the Spanish mutation (the fix); language-picker 8/9 + one unrelated pre-existing flake, see below |
| Order B: `teacher-parity` → `language-picker`, one namespace | **11/11** then **9/9 passed** |
| `teacher-parity.ui.spec.ts` independently, clean namespace | **11/11 passed** (three separate runs) |
| `language-picker.ui.spec.ts` full file, clean namespace | **9/9 passed** (two separate runs) |
| RBAC + cross-tenant step and ALL FOUR `--project=api` shards, each in a fresh namespace | 22 + 21/41/20/35 — **all passed**; invocation manifests written with run/namespace identity |

The one local failure observed (twice across six full `language-picker` runs) is the
*marketing mobile drawer* journey: the hamburger click lands before hydration attaches the
handler, so `#marketing-drawer` never opens. It reproduces on the UNMODIFIED file at the same
line, runs BEFORE the modified teacher journey, involves no signed-in actor and no locale
state, and passes on every immediate re-run — a pre-existing timing sensitivity covered by
CI's `retries: 1`, deliberately not touched by this focused change (and "add a wait" is a
prohibited fix class here anyway).

## Re-running the proof on the fixed tree

```sh
rm -rf .aivo-e2e-runs/proof
export E2E_DB_NAMESPACE=proof
npx playwright test tests/ui/language-picker.ui.spec.ts --project=ui-chromium
npx playwright test tests/ui/teacher-parity.ui.spec.ts  --project=ui-chromium   # 11/11 green
npx playwright test tests/ui/locale-actor-isolation.ui.spec.ts --project=ui-chromium
```
