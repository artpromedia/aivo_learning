# BK-F2: readable skill data for adult screens (Gate B report)

- **Branch:** `claude/bk-f2-readable-skills`, started from `origin/main` at
  `19996a54`.
- **Design note:** `bk-f2-readable-skills-design.md` (Gate A).
- Nothing was merged, deployed or run against a shared database. No flag,
  secret, environment or console value was changed.

## What was built, by brief item

**1. Readable fields on every adult skill row**
- `label`, `subject`, `subDomain`, `gradeBand` and `frameworkRefs` from the
  skill catalogue are now on:
  - learning-svc `GET /mastery-evidence`, each row;
  - learning-svc `GET /adaptive/domains/:tutorSlug`, each `independent` and
    `supported` tile and each `ledger` row;
  - the new learning-svc skills list (item 3), each tile;
  - family-svc `GET /mastery` (and `/dashboard`'s `mastery`), each `skills[]`
    entry. Here the catalogue subject is `catalogueSubject`, because
    `subject` already holds the legacy bucket and keeps it.
- A skill id that is not in the catalogue keeps every existing field and gets
  `null` for all five (`frameworkRefs: null`; a known skill with no standards
  gets `[]`). Nothing is matched by label or guessed.
- Each of these responses also says `skillCatalogue: "available" | "unavailable"`.
- `GET /adaptive/domains` has no per-skill rows and is unchanged.

**2. How the catalogue is read**
- `services/learning-svc/src/services/skill-catalogue.ts` and its twin
  `services/family-svc/src/lib/skill-catalogue.ts` read
  `@aivo/skill-graphs/data/catalogue.generated.json` once, from the installed
  package directory, and index it by normalized id
  (`normalizeCurriculumSkillId`, imported from the package root as server
  code does today). Seed ids (`ccss-math.6.RP.A.3`) and catalogue ids
  (`ccss.math.6.rp.a.3`) resolve to the same record.
- The generated JSON is used rather than `SEED_GRAPHS` because 356 of the
  1,946 skills carry their sub-domain only in the exporter's tag files; a test
  pins one of them (`cec.ls.6.advocacy.request` → `self-advocacy`).
- The modules use `node:fs` and are imported only by service code, so the
  catalogue never enters a web or mobile bundle.
- If the file cannot be read: one warning, nulls,
  `skillCatalogue: "unavailable"`, and `503 skill_catalogue_unavailable` only
  for the filters that need it (`subDomain`, `grade`, `q`).

**3. Paging, filters and search**
- `GET /mastery-evidence` takes `cursor`, `subject`, `subDomain`, `grade`,
  `state` and `q`, keeps `skill` and `limit` (default 50, clamped to 1..200,
  `0` still means 50), and returns `limit`, `nextCursor`, `matched` and
  `filters`. Paging is a keyset over `(created_at to the ms, id)`, newest
  first; catalogue filters become id sets matched in SQL against the
  normalized id, so paging stays in Postgres.
- New `GET /api/learning/learners/:learnerId/adaptive/domains/:tutorSlug/skills`
  (`adaptive-domain-skills.v1`): the detail's tiles from the same loader and
  builder, paged with the same parameters plus `sort` (`subdomain`, the
  default, or `recent`), with `groups` per sub-domain (`skills`, six-state
  `byState`, `catalogueSkills`) and `evidenceWindow`.
- `subject` now means the skill's own subject when the catalogue knows the
  skill, so Sage's writing skills (recorded under `reading`) answer
  `subject=writing`; rows of unknown skills match on their recorded key as
  before.
- Malformed new parameters are `422 { error: "validation", code: "invalid_<field>" }`.
- With no new parameter, the mastery-evidence response is today's newest 50
  rows plus the additive fields.

**4. BFF allowlist and contract tests**
- The allowlist gates `(service, method, path)` only and forwards the query
  string unchanged, so the only new entry is
  `GET /api/learning/learners/:param/adaptive/domains/:param/skills`.
- Typed web wire (shared with mobile), no screens: optional new fields on
  `MasteryEvidenceRow`, `AdaptiveSkillTile`, the ledger row and `SkillMastery`;
  new `listMasteryEvidencePage` and `listAdaptiveDomainSkills`; the query
  helper `lib/api/skill-list-params.ts`. `listMasteryEvidence` is unchanged.
- The two new DB suites are registered in
  `scripts/ci/db-certification-manifest.json`.

## Changes to existing tests

- None weakened, skipped or deleted.
- `services/learning-svc/tests/adaptive-domain-view.test.ts`: two tests added
  at the end; the existing ones are unchanged.
- `apps/web/src/server/__tests__/bff-allowlist.test.ts`: the local `call()`
  helper takes an optional query string (default empty, so existing calls are
  unchanged), and a `BK-F2 paged skill reads` block is added.

## New tests

Each fails on `origin/main` (the fields, parameters, route and modules do
not exist there) and passes on this branch.

| File | Cases | What it pins |
|---|---|---|
| `services/learning-svc/tests/bk-f2-skill-catalogue.test.ts` | 8 | packaged catalogue loads (1,946 records, each with label, subject, subDomain, gradeBand); seed and catalogue ids agree; a tag-file-only sub-domain is served; every seed id resolves; unknown → five nulls; no refs → `[]`; unreadable → `unavailable` + one warning |
| `services/learning-svc/tests/bk-f2-skill-list-query.test.ts` | 13 | `limit` bounds; every 422 code; grade and subject spellings; cursor round-trip; both sorts; paging at limits 1, 2, 4, 6, 200 with no repeat or skip; each filter; search by label, framework code, standard code and id; groups ignore `state` |
| `services/learning-svc/tests/adaptive-domain-view.test.ts` (2 added) | 2 | tiles and ledger rows carry the fields; unknown skill and missing catalogue give nulls; the summary is unchanged |
| `services/learning-svc/tests/bk-f2-readable-skills.test.ts` (Postgres) | 7 | mastery-evidence fields and every v2 field; keyset paging incl. a same-millisecond tie, `limit` 0 / -3 / 1000, bad cursor 422; every filter alone and with a cursor (incl. `subject=writing` under Sage); detail tiles and ledger; the skills route (shape, paging, filters, search, groups, typed 404s, 422s, 503); catalogue unavailable |
| `services/family-svc/test/bk-f2-mastery-catalogue-fields.test.ts` (1 Postgres) | 2 | lookup; `/mastery` fields for catalogue keys, nulls for topic keys, legacy fields and `bySubject` unchanged, `/dashboard` mastery identical |
| `apps/web/src/server/__tests__/bff-allowlist.test.ts` (3 added) | 3 | skills route allowlisted (GET only, nothing below it); both routes forward the paging / filter / search query unchanged |
| `apps/web/src/lib/api/__tests__/skill-list-paging.test.ts` | 6 | query building; envelope with `nextCursor`; older server without the envelope; `listMasteryEvidence` unchanged; skills route path and query |

## Commands run and results

Run in the worktree, against a private Postgres 16 cluster on
`127.0.0.1:55442` (databases migrated with `pnpm --filter @aivo/db run db:migrate`).

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts` | done |
| `pnpm --filter "@aivo/learning-svc^..." --filter "@aivo/family-svc^..." run build` | done |
| `npx tsc --noEmit` (services/learning-svc) | 0 errors |
| `npx tsc` (services/family-svc, the service build) | 0 errors |
| `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit` (apps/web, as CI) | 0 errors, after building web's workspace packages; the first run, before that build, reported only unbuilt-package errors plus five in the new web test, which were fixed |
| `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit` (apps/mobile) | 2,393 errors here and 2,409 on a clean `origin/main` worktree; no error is new (diffed by file and message); they come from this host's install (missing `expo` and node types) |
| `npx eslint` on the 8 changed web files; `npm run lint:api-no-fabricated-success`; `npm run lint:admin-no-mock` | clean; PASS; PASS |
| `DATABASE_URL=… pnpm --filter @aivo/learning-svc test` | 1,128 tests: 1,127 pass, 1 fail, 0 skipped. The failure is `tests/problem-session-ledger-service-auth.test.ts`, which could not load `@aivo/audit-svc/dist` (that service was not built); after `pnpm --filter "@aivo/audit-svc..." run build` it passes 4/4 |
| `DATABASE_URL=… pnpm --filter @aivo/family-svc test` | 834 tests: 826 pass, 3 fail, 5 skipped. The failures (`care-support-evidence.test.ts` case 8 and its parent, `role-task-http.test.ts`) assert that `AIVO_RLS_RUNTIME_DATABASE_URL` is set; with the role provisioned as CI does (`db-certification.mjs provision-runtime-role --disposable-cluster`) both files pass 12/12. The skips are live clamd (3) and tesseract OCR (2), tools not installed here |
| `npx vitest run src/lib/api src/server/__tests__/bff-allowlist.test.ts src/server/__tests__/bff-rate-limit-headers.test.ts src/components/brain src/components/adaptive` (apps/web) | 91 files, 798 tests pass |
| `npm test` (apps/mobile) | 1,321 tests: 1,319 pass, 2 fail (`aivo-focus-contract`, `metro-singleton-resolution`: `expo/config-plugins` and `expo/metro-config` not resolvable). Both fail the same way on a clean `origin/main` worktree |
| `node apps/web/scripts/extract-bff-calls.mjs --check` | ok: 692 web call sites, 213 platform-admin |
| `node scripts/ci/db-certification.mjs check-manifest`; `node --test scripts/ci/__tests__/db-certification*.test.mjs` | manifest matches discovery; 97/97 |
| `pnpm --filter @aivo/family-svc run check:openapi-coverage` | 246/311 routes with a response schema (baseline allows 65 uncovered) |
| `check-mastery-write-authority`, `check-service-workspace-entrypoints`, `check-no-hosted-sdk-imports`, `check-no-mock-inference`, `check-unbound-fetch` | PASS |
| `node scripts/generate-journey-inventory.mjs` | 0 findings |
| `pnpm deploy --filter=@aivo/family-svc --prod --legacy --ignore-scripts <scratch dir>`, then the compiled `skill-catalogue.js` loaded from that bundle | `node_modules/@aivo/skill-graphs/data/catalogue.generated.json` is in the bundle; the module resolved it and loaded 1,946 skills |

Not run: the full web unit suite (CI runs it in four shards); the targeted
web run above covers every changed web file and the screens that read these
wires.

## Operator steps not performed

- No image was built. A local `pnpm deploy --prod --legacy` bundle (the image's
  own step) carries the catalogue and the module loads it; the first deploy
  should still confirm `skillCatalogue: "available"` on a mastery-evidence read.
- Nothing was run against staging or production data.

## Open decisions

1. **Adult-language label:** `label` is the catalogue `label`; when an
   adult-language description is seeded, `label` should prefer it (the owner
   names the field).
2. **Evidence window:** domain tiles come from the newest 200 evidence rows,
   as before; the skills list reports it in `evidenceWindow`. Raising it
   changes the summary counts on the domain list.
3. **family-svc subject name:** `catalogueSubject` beside the legacy `subject`.
4. **Session summary** (`/sessions/:id/adaptive-summary`) still shows raw
   skill ids; it is outside the prompt's list.
5. **Shared lookup:** the catalogue module is duplicated in two services to
   stay out of BK-F1's package changes; it can move to a skill-graphs server
   entry after BK-F1.
6. **family-svc keys:** most `brain_states.mastery_levels` keys are lesson
   topics, so most family rows read `null` until that projection is keyed by
   skill id.
