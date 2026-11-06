# BK-F4: Paging for the admin item bank, Gate B report

- **Branch:** `claude/bk-f4-item-bank-paging`, started from `origin/main` at
  `19996a54`. `origin/main` at `dc17e202` was then merged in (a merge
  commit, no rebase): `main` had taken migration number 0384, so this
  branch's migration is now **0385** (see "After merging main" below).
- **Draft PR:** opened by the coordinator (not by this branch).
- **Design note:** `bk-f4-item-bank-paging-design.md` (Gate A).
- Nothing was merged or deployed. No feature flag, secret, environment or
  console setting was changed. All data is synthetic, and every database run
  used a local, throwaway Postgres 16.

## Decisions recorded

1. **Page size:** default 50, maximum 200 (larger requests are clamped),
   matching the admin grid contract and admin-svc's existing cap.
2. **Review state:** the existing `status` parameter.
3. **Wire:** the grid query grammar plus the existing direct parameters; the
   grid envelope plus `items`.
4. **Metadata:** new nullable columns on `domain_items`, with no backfill.
5. **Cursors:** offset-backed opaque cursors over a total order.

## What was built, by prompt item

**1. Paging (default page size 50, stated maximum)**
- **Where:** `services/learning-svc/src/services/domain-item-list.ts`
  (`parseDomainItemListQuery`, the cursor helpers and the SQL builders) and
  `GET /api/learning/domain-items` (`routes/domain-items.ts`).
- **Page size:** `size` (alias `pageSize`) defaults to **50**; the maximum is
  **200** and larger values are clamped. 0, negative, fractional or
  non-numeric values are `400 invalid_query`.
- **Response:** the admin grid envelope, `rows`, `total` (an exact count
  over the same WHERE), `offset` (1-based), `pageSize`, `sort`, `filters`
  (canonical echo), `nextCursor` / `prevCursor`, `hiddenColumns`,
  `missingSources` and `asOf`. The same rows are also sent as `items`, for
  the readers that predate paging.
- **Cursors:** each is tied to its sort, search and filters. A malformed or
  foreign cursor is `400 invalid_cursor`.

**2. Filters (subject, grade, subDomain, review state, surface) and search**
- **Columns:** migration `0385_domain_item_catalogue` (with its down file and
  journal entry) adds nullable `subject`, `grade`, `sub_domain` and `surface`
  to `domain_items`, with index `(subject, grade, sub_domain)`. No existing
  row is rewritten; NULL means not recorded.
- **Filter vocabularies** (a value outside a vocabulary is a 400, never an
  unfiltered list):
  - `subject`: any `canonicalizeSubject` spelling, stored canonical;
  - `grade`: `PRE_K`, `K`, `1`–`12`, `ADULT`, case-insensitive;
  - `subDomain`: kebab-case slug;
  - `status`: the review state (draft, in_review, approved, retired);
  - `surface`: snake_case slug.
- **Existing filters:** `schema` is unchanged. `flagged=true` is now SQL, so
  a flagged item beyond row 500 is found and counted.
- **Grid form:** `f=field:eq:value` for every field. Conflicting values are a
  400.
- **Search:** `q` (alias `search`) is a case-insensitive substring of the
  item key, construct or schema, at most 200 characters. `%`, `_` and `\`
  match literally.
- **Create:** `POST /api/learning/domain-items` accepts the four metadata
  fields, normalized, and an invalid value is `400 invalid_item` naming the
  field. Rows (list and governance responses) now carry `subject`, `grade`,
  `subDomain`, `surface` and `createdAt`.

**3. Stable sorting and total counts**
- **Sorts:** `itemKey:asc` (the default, as before), `itemKey:desc`,
  `createdAt:asc` and `createdAt:desc`. Each is a total order down to the row
  id, so paging forward and back returns every row exactly once.
- **Totals:** `total` uses the same filters and search as the page.

**4. Backing API and consumer**
- **admin-svc** (`routes/domain-items.ts`): the proxy forwards the caller's
  raw query string (`rawQueryString`). Before, it rebuilt the string from
  Fastify's parsed query, which joined a repeated `f=` into one
  comma-separated value. Auth (`content.manage`) is unchanged.
- **platform-admin** (`src/lib/platform-api/domain-items.ts`, re-exported from
  `@/lib/platform-api`):
  - `listDomainItems` keeps its signature and `{ items }` result. It now
    follows the cursors in pages of 200 up to the old 500-row cap, so
    `ItemBankClient` is unchanged.
  - For FE-S6, `domainItemsFetcher` (an AdminDataGrid `GridFetcher` built on
    `cursorFetcher`), `adaptDomainItemRow`, the metadata fields on
    `DomainItemRow`, and the vocabularies (`DOMAIN_ITEM_FILTER_FIELDS`,
    `DOMAIN_ITEM_SORTS`, `DOMAIN_ITEM_STATUSES`, `DOMAIN_ITEM_GRADES`, the
    50 / 200 bounds).
- **BFF allowlist:** unchanged; `GET /api/admin-svc/domain-items` was already
  listed.

## Changes to existing tests (none weakened, skipped or deleted)

None. No existing test file was edited. `ItemBankClient.test.tsx`,
`ws2-item-bank.test.ts`, `domain-item-scoring.test.ts` and
`b13-safe-error-masking.test.ts` pass unchanged.

`scripts/ci/db-certification-manifest.json` gains the new real-Postgres
suite (`tests/domain-item-list-route.test.ts`, 11 cases), because the
manifest must list every DB suite.

## Tests and commands

All runs used this worktree against a local Postgres 16 (throwaway
databases), with dependencies built as CI builds them. The base-commit runs
used the same worktree before any change. The table below is the run on
the branch before `main` was merged in; the post-merge reruns follow it.

| Check | Base `19996a54` | This branch |
|---|---|---|
| learning-svc `tsc --noEmit` | — | clean |
| learning-svc domain-item suites (`domain-item-scoring`, `b13-safe-error-masking`, `task-support-runtime`, `banked-domain-answer-route`) | 29/29 | pass, within the full run below |
| new `tests/domain-item-list-query.test.ts` (pure) | — | **13/13** |
| new `tests/domain-item-list-route.test.ts` (Postgres) | — | **11/11** |
| learning-svc full suite (`tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`, Postgres) | — | 1119/1122. The 3 failures are environmental (below); both files pass 6/6 once their dependencies are built. |
| admin-svc `tsc --noEmit` | — | clean |
| admin-svc full suite (`node --test --import tsx tests/*.test.ts`, Postgres) | `ws2-item-bank` 2/2 | **445/445**, including 4 new in `domain-items-list-proxy.test.ts` |
| platform-admin `tsc --noEmit` (4 GB heap, as CI) | — | clean |
| platform-admin full vitest | — | **161 files, 1471/1471**. New: 5 in `domain-items-client.test.ts`; `ItemBankClient.test.tsx` unchanged and passing. |
| eslint on the touched platform-admin files | — | clean |
| `@aivo/db` `tsc --noEmit` | — | clean |
| `pnpm --filter @aivo/db run db:check:down` | — | OK, all 402 migrations have a down file |
| `tsx scripts/check-schema-drift.ts` | — | OK |
| `verify-reversibility.mjs` with `K=1` (the migration up, down, up again, schema diffed against a fresh HEAD-1; then numbered 0384) | — | PASS |
| `@aivo/db` vitest: `schema-migration-parity`, `four-area-discovery-migrations`, `tutor-outcome-session-unique`, `learner-misconception-hypotheses-migration` (with `AIVO_TEST_DATABASE_URL`) | — | 25/25. Every drizzle column, the four new ones included, exists after migration. |
| `node apps/web/scripts/extract-bff-calls.mjs --check` | platform-admin 213 sites ok | platform-admin 214 sites ok (the new calls resolve and are covered) |
| `pnpm platform-admin:no-fixtures`, `pnpm admin:separation` | — | pass |
| `node scripts/ci/db-certification.mjs check-manifest`; `node --test scripts/ci/__tests__/db-certification.test.mjs` | — | ok; 97/97 |

**Fail before, pass after.**
- **New files:** the new test files import code this branch adds
  (`parseDomainItemListQuery`, `rawQueryString`, `domainItemsFetcher`), so
  they cannot pass on the base commit.
- **On the base routes:** the list returns `{ items }` with no `total`,
  `offset` or cursors and ignores `subject` / `grade` / `q`, and the proxy
  joins repeated `f=` values.
- **Old client:** `listDomainItems` sent no `size` and would receive one
  50-row page, not 500.

**Environmental failures (not caused by this branch).**
- **`lx-a01-connected-journey.integration.test.ts` (2 cases):** imports
  family-svc routes whose `@aivo/rate-limit` dist was not built in this
  worktree.
- **`problem-session-ledger-service-auth.test.ts`:** cannot load an unbuilt
  `@aivo/audit-svc` dist. The same failure appears on the base commit in
  the BK-F3 worktree.
- **After `pnpm --filter "@aivo/family-svc^..." run build` and building
  `@aivo/audit-svc`:** both files pass, 6/6.

### After merging main (`dc17e202`)

**Merge.**
- **Migration:** `main` added `0384_whole_learner_policy`. This branch's
  migration is renamed to `0385_domain_item_catalogue` (forward and down
  files) and journaled as idx 385, right after main's 0384 entry. The down
  file, the drizzle schema comment and the Gate A note name 0385.
- **Conflicts**, resolved keeping both sides:
  - `_journal.json`: main's 0384, then 0385.
  - `db-certification-manifest.json`: main's two whole-learner suites, then
    `tests/domain-item-list-route.test.ts`.
  - learning-svc `routes/domain-items.ts`: main's new `itemIssues` gate
    (whole-learner and task-support), then this branch's catalogue-metadata
    check.

Reruns on the merged branch, fresh Postgres 16 with dependencies rebuilt:

| Check | Result |
|---|---|
| `db:check:down` | OK, all 403 migrations have a down file |
| `check-schema-drift.ts` | OK (812 tables) |
| `verify-reversibility.mjs` with `K=2` | PASS: 0385 and main's 0384 rolled back, re-applied, schema identical |
| `@aivo/db` schema parity and migration suites (4 files, with `AIVO_TEST_DATABASE_URL`) | 25/25; the four new columns exist after migration |
| `db-certification.mjs check-manifest`; `db-certification.test.mjs` | ok; 97/97 |
| `tsc --noEmit`: `@aivo/db`, learning-svc, admin-svc, platform-admin (4 GB) | all clean |
| learning-svc `domain-item-list-query` / `domain-item-list-route` | 13/13; 11/11 |
| learning-svc `domain-item-scoring`, `b13-safe-error-masking`, `task-support-runtime`, `banked-domain-answer-route` | 20/20, 2/2, 4/4, 3/3 |
| learning-svc `whole-learner-item-bank-policy-topic` (main's; drives the merged create route) | 1/1 |
| admin-svc full suite (Postgres) | 445/445 (see note) |
| platform-admin `domain-items-client`, `ItemBankClient`, `grid-adapter` | 3 files, 14/14 |
| BFF allowlist gate | ok (platform-admin 214 sites) |

**Pre-existing on `main`, not caused by this branch.**
- `whole-learner-policy-resolution.test.ts` and
  `whole-learner-district-approval.test.ts` (both new on `main`) fail 10
  cases here: their `seedFamily` inserts a JS `Date` into
  `learners.date_of_birth`, a string-mode `date` column since 0382.
- **Proof:** on a clean worktree of `origin/main` at `dc17e202`, against a
  fresh migrated database, the same 10 cases fail (1 of 11 passes).
- No file they exercise is touched by this branch.

**Admin-svc note.** The first post-merge admin-svc run failed one case,
`lead-intake-backfill-recovery`. The Postgres log shows `lead_submissions`
briefly missing while suites ran concurrently. The file passed 2/2 alone,
twice, and a full rerun passed 445/445.

**Not run here:**
- **`learning-migration-compatibility`:** needs Docker.
- **The full web vitest suite:** this branch does not touch `apps/web`.
- **Repo-wide `pnpm turbo typecheck` / `lint`:** only the touched packages
  were checked.

## Operator steps (not performed)

1. **Migration:** apply `0385_domain_item_catalogue` through the usual
   migration workflow, after `main`'s `0384_whole_learner_policy`. If
   another PR lands `0385` first, renumber this one.
2. **Deploy order:** ship platform-admin with, or before, learning-svc.
   - An old platform-admin build against the new learning-svc would see the
     first 50 rows instead of up to 500. That is the page default the prompt
     asks for, but it changes what the current screen shows.
   - The new client against the old server is fine: with no cursor in the
     response, it reads the old list.
3. **Data:** existing items record no metadata. They appear only when no
   metadata filter is set, until they are re-versioned or backfilled (open
   decision 1). The K12 item import, a separate decision, should write the
   four fields.

## Open decisions

1. **Backfill.** Default: none. The task-support rows record their subject
   in `payload.subjects`; an operator script could copy it into the new
   column once approved.
2. **Surface vocabulary.** Default: an open snake_case slug. Choosing the
   learner surface list (`multiple_choice`, `tap_image`, …) or the band
   activity kinds would make it a closed list with 400s for unknown values.
3. **"Not recorded" filter.** No way yet to list items missing a field (for
   example `subject=none`); it can be added for review queues.
4. **Keyset cursors.** They can replace the offset-backed token without a
   wire change if item counts grow far beyond tens of thousands.
