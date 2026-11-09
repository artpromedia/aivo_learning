# BK-F2: readable skill data for adult screens (Gate A design note)

Base: `origin/main` at `19996a54`. Branch `claude/bk-f2-readable-skills`.
Nothing is merged or deployed. This note covers the wire shapes, how the
catalogue is read, paging and filters, compatibility, and tests. Devin's
FE-S5 consumes these responses; no screen is changed here.

## What the code does today (checked)

**learning-svc `GET /api/learning/learners/:learnerId/mastery-evidence`**
(`services/learning-svc/src/routes/adaptive.ts:643-717`)
- Query `subject`, `skill`, `limit`. `limit` defaults to 50 and is clamped to
  1..200 (`:656`); `subject` filters `subject_key = canonicalSubjectKey(subject)`
  (`:658-662`); `skill` is an exact `skill_id` match (`:663`).
- Rows are ordered `created_at DESC` (`:671`); there is no cursor, so a client
  can never read past the newest 200 rows.
- Each row carries `skillId` and `standardCode`, no label, sub-domain or grade
  (`:695-715`). Envelope: `contract: "mastery-evidence.v2"`, `state`,
  `reason` (`no_evidence_recorded` | `no_match_for_filter`), `readAt`,
  `sourceAsOf`; a failed read is a typed 503 (`:682-685`).
- Callers: web `listMasteryEvidence` (`apps/web/src/lib/api/index.ts:6886-6901`)
  returns only the `evidence` array; `SkillEvidenceTable` asks for 25 rows, or
  40 on the teacher and therapist pages, and never sends `subject`
  (`SkillEvidenceTable.tsx:40`; `TeacherAdaptiveView.tsx:122`;
  `therapist/clients/[learnerId]/adaptive/page.tsx:56`); mobile
  `BrainInsights.tsx:230` asks for 30. No service calls this route.

**learning-svc adaptive domains** (`adaptive.ts:738-792`)
- `GET /adaptive/domains` returns one summary per tutor with skill counts, no
  per-skill rows.
- `GET /adaptive/domains/:tutorSlug` returns `independent` and `supported`
  skill tiles and a `ledger` of evidence rows (`adaptive-domain-view.ts:288-344`,
  `:638-657`), each with `skillId` and `standardCode` only. The tiles come
  from the newest 200 evidence rows of the domain (`adaptive.ts:1344-1352`).
  Mobile renders `standardCode ?? skillId` (`apps/mobile/src/components/AdaptiveDomain.tsx:74,211`).
- The adult-oversight read model reuses the same loader and builder but
  projects tiles field by field (`services/adult-oversight.ts:473-493`), so
  new tile fields do not reach its wire.

**family-svc `GET /api/family/learners/:learnerId/mastery`**
(`services/family-svc/src/routes/engagement.ts:193-232, 286-297`)
- Reads `brain_states.mastery_levels` and returns
  `skills: [{ skill, subject, pct, level }]` and `bySubject`. `subject` is a
  legacy slug from `KNOWN_SUBJECTS` with a fallback to `"math"` (`:34-37, :206`).
- The per-skill keys are mostly lesson topic strings or `"General"`
  (`services/learning-svc/src/services/completion-rollup.ts:247-262`), not
  catalogue skill ids. `/dashboard` uses the same loader (`engagement.ts:363-385`).

**BFF** (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:90-98`,
`apps/web/src/lib/services/bff-allowlist.ts:295, 633-636, 648`)
- The allowlist matches `(service, method, path)` only. The query string is
  forwarded unchanged and the response body is relayed as is. There is no
  field-level allowlist: learning-svc declares its 200 bodies as
  `additionalProperties: true` (`adaptive.ts:78`) and family-svc uses
  `passthroughObject` (`routes/schemas.ts:1063-1069`). New query parameters
  therefore need no allowlist change; a new path does.

**The catalogue** (`packages/skill-graphs`)
- `data/catalogue.generated.json`: 1,946 skills, each with `label`, `subject`
  (one of the 16 canonical ids), `subDomain`, `gradeBand` and `frameworkRefs`
  (311 with an empty list). Ids are dotted lowercase
  (`normalizeCurriculumSkillId`, `src/index.ts`). It is generated from the seed
  graphs by `scripts/export-catalogue.mjs` (`label: skill.title` at `:76`;
  sub-domains joined from `data/subdomain-tags/` at `:42-55, :88-92`) and CI
  fails when it is stale (`.github/workflows/ci.yml:1405`).
- 356 of the 1,946 skills have their sub-domain only in those tag files, not
  in the seed modules (counted against `SEED_GRAPHS` at the base commit).
- How services read it today: TypeScript services import `SEED_GRAPHS` from
  the `@aivo/skill-graphs` root (family-svc `weekly-highlights.ts:99-108`,
  learning-svc `skill-sequencer.ts:24-29`); mastery-svc reads the generated
  JSON from the package directory (`services/mastery-svc/src/mastery_svc/services/skill_registry.py`).
- The package's `files` list includes `data`, and the service image is built
  with `pnpm deploy --prod` (`docker/Dockerfile.service:82`), so the JSON is in
  every Node service image that depends on the package.
- Mastery-evidence rows store the seed's original id (for example
  `ccss-math.4.NF.A.1`, `services/learning-svc/tests/adaptive-domain-view.test.ts`),
  so a lookup must normalize before matching.

**Paging conventions in these services**
- learning-svc clamps `limit` instead of rejecting it (`adaptive.ts:111-115`, `:656`);
  `settlement.ts:278-301` pages by `since`; `corrections.ts:286-292` uses offset.
- admin-svc's console reads (`admin-svc/src/lib/console-reads.ts`,
  `routes/pad-waitlist.ts:188-195`) use an opaque base64url keyset `cursor`,
  `limit`, `q`, and return `nextCursor`, `matched` and `filters`; bad input is
  `422 { error: "validation", code: "invalid_<field>" }`. This design follows
  that convention, except that `limit` keeps learning-svc's clamp.

## Design

### 1. Catalogue fields on every skill row

Added to each mastery-evidence row, each domain tile and ledger row, each
row of the new skills list, and each family-svc `skills[]` entry:

| Field | Type | Value |
|---|---|---|
| `label` | `string \| null` | catalogue `label` |
| `subject` | `SubjectId \| null` | catalogue `subject` (family-svc: `catalogueSubject`, see below) |
| `subDomain` | `string \| null` | catalogue `subDomain` |
| `gradeBand` | `string \| null` | catalogue `gradeBand` (`PRE_K`, `K`, `1`..`12`, `ADULT`) |
| `frameworkRefs` | `{ framework, code, label? }[] \| null` | catalogue refs; `[]` when the skill has none |

- The lookup normalizes the row's id with `normalizeCurriculumSkillId`, so the
  seed form and the catalogue form find the same record.
- **A skill id that is not in the catalogue** keeps every existing field and
  gets `null` for all five new ones (`frameworkRefs: null`, which is different
  from `[]`). Nothing is matched by label or guessed from the subject.
- Each response also gets `skillCatalogue: "available" | "unavailable"`, so a
  client can tell "unknown skill" from "catalogue not loaded".
- **family-svc** already has `skills[].subject` with a different meaning (the
  legacy slug). It keeps that field and value; the catalogue subject is
  returned as `catalogueSubject`. Because most `mastery_levels` keys are topic
  strings, most family rows will carry nulls until that projection is keyed
  by skill id. That is reported, not filled in.

### 2. How the catalogue is read (server only)

- One small module per service: `services/learning-svc/src/services/skill-catalogue.ts`
  and `services/family-svc/src/lib/skill-catalogue.ts`. Each finds the
  installed `@aivo/skill-graphs` package (`createRequire(import.meta.url).resolve`,
  then up to its `package.json`), reads `data/catalogue.generated.json` once,
  and keeps an id-indexed map. `normalizeCurriculumSkillId` comes from the
  package root, the same import server code uses today.
- Why the JSON and not `SEED_GRAPHS`: the JSON is the catalogue the owner's
  document names (it is where `label` exists), it carries the 356 sub-domains
  the seed modules lack, and its subjects are already canonical. It is the
  file mastery-svc reads, and CI keeps it in sync with the seeds.
- Nothing reaches a client bundle: the modules use `node:fs`, live under
  `services/`, and are imported by no app or shared package. Clients receive
  only the five fields per row.
- If the file cannot be read, the service logs one warning, every field is
  `null`, `skillCatalogue` is `"unavailable"`, and a request that filters by
  `subDomain`, `grade` or `q` gets `503 { code: "skill_catalogue_unavailable",
  retryable: false }` rather than an empty page that would read as "no
  match". `subject` then falls back to the row's `subjectKey`, which is the
  current behaviour.
- **BK-F1 dependency:** BK-F1 is splitting the package's entry points. These
  modules need only that the root keeps resolving and keeps
  `normalizeCurriculumSkillId` (a pure helper). The package directory is found
  by walking up to `package.json`, so it does not depend on which file the
  root points at. If BK-F1 adds a server entry that serves the catalogue, both
  modules should switch to it (open decision 5).

### 3. Mastery-evidence: paging, filters, search

Query parameters (all optional; values may be comma-separated lists):

| Param | Rule |
|---|---|
| `limit` | default 50 (also for `0` or junk), clamped to 1..200 (unchanged) |
| `cursor` | the previous page's `nextCursor`; malformed → `422 invalid_cursor` |
| `subject` | each value canonicalized (`math`, `writing`, `life`, legacy spellings such as `ela` or `life-skills`). A row matches when its skill's catalogue subject is in the set, or, for a skill not in the catalogue, when its `subjectKey` maps to the set |
| `skill` | exact `skillId` (unchanged) |
| `subDomain` | catalogue `subDomain`; malformed token → `422 invalid_subDomain` |
| `grade` | catalogue `gradeBand`: `PRE_K` (also `pre-k`, `prek`, `pk`), `K`, `1`..`12`, `ADULT`, any case; else `422 invalid_grade` |
| `state` | the row's `outcome`, one of the six states; else `422 invalid_state` |
| `q` | 1 to 200 characters, case-insensitive substring of the catalogue label, a catalogue framework code, the row's `standardCode`, or the `skillId`; longer → `422 invalid_q` |

- **Order:** newest first, `(created_at to the millisecond DESC, id DESC)`.
  This is today's order with a tie-break, which a keyset cursor needs.
- **Cursor:** opaque base64url JSON `{ t, id }` of the last row on the page.
  The next page is the rows strictly after it, so rows written while a client
  pages appear on a later first page, never as duplicates.
- **SQL, not memory:** catalogue filters become id sets, matched in SQL against
  the normalized id: `regexp_replace(lower(btrim(skill_id)), '^([a-z0-9]+)-', '\1.') = ANY($1::text[])`.
  `state` and `skill` are plain columns; `q` also matches `standard_code` and
  `skill_id` with `ILIKE`. The page reads `limit + 1` rows, and one `count(*)`
  gives `matched`.
- **Response additions:** `limit`, `nextCursor` (`null` on the last page),
  `matched` (rows matching the filters, all pages), `filters` (the values as
  applied), `skillCatalogue`, and the five fields on each row. The empty-state
  `reason` treats any filter or cursor as a filter.
- **`subject` change:** today `subject` matches the tutor domain the row was
  recorded under. With the catalogue it matches the skill's own subject, so
  Sage's writing skills (recorded under `reading`) answer `subject=writing`.
  Rows whose skill is not in the catalogue behave exactly as before. No
  current client sends `subject`.

### 4. Adaptive domains

- `GET /adaptive/domains/:tutorSlug`: tiles and ledger rows gain the five
  fields, plus top-level `skillCatalogue`. No other change, no paging: the
  response holds two tile lists, the ledger, the target and the estimate;
  paging them in place would change what the old fields mean whenever a
  parameter is sent.
- `GET /adaptive/domains` has no per-skill rows and is unchanged.
- **New:** `GET /api/learning/learners/:learnerId/adaptive/domains/:tutorSlug/skills`,
  a paged list of the same tiles the detail builds (same loader, same
  `skillTiles` builder, so the two never disagree):

```
{
  contract: "adaptive-domain-skills.v1",
  learnerId, tutorSlug, subject, subjectKey,
  state: "ok" | "empty",
  reason: null | "no_evidence_recorded" | "no_match_for_filter",
  readAt,
  skills: SkillTile[],              // detail tile shape + the five fields
  limit, nextCursor, matched, sort, filters,
  groups: [{ subDomain: string | null, skills: number,
             byState: Record<SixState, number>, catalogueSkills: number | null }],
  evidenceWindow: { rows: number, rowLimit: 200, truncated: boolean },
  skillCatalogue: "available" | "unavailable"
}
```

- Parameters: the same `limit`, `cursor`, `subject`, `subDomain`, `grade`,
  `state` (the tile's latest outcome) and `q` (label, framework code,
  `standardCode`, `skillId`), plus `sort`: `subdomain` (default: sub-domain,
  then label, then id; unknown values last) or `recent` (latest evidence
  first, the detail's order). An unknown `sort` is `422 invalid_sort`.
- The cursor carries the sort and the last tile's sort key; a cursor from the
  other sort is `422 invalid_cursor`.
- `groups` count the skills that match every filter except `state`, so
  "X of Y mastered" stays stable while a state chip is on. `catalogueSkills`
  is the number of catalogue skills in that sub-domain for the tutor's
  subjects (`TUTOR_SUBJECTS`), within `grade` when it is set; `null` for the
  group of skills without a sub-domain.
- `evidenceWindow` states that tiles come from the newest 200 evidence rows,
  as in the detail today (open decision 2).
- Errors: `404 unknown_tutor`; typed access denials (`requireLearnerAccessTyped`);
  `422 invalid_*`; a failed read is `503 temporarily_unavailable`.

### 5. BFF, web contract and mobile

- `bff-allowlist.ts`: add `GET /api/learning/learners/:param/adaptive/domains/:param/skills`.
  Existing entries need no change (query strings are forwarded).
- Typed wire (no screens): optional new fields on `MasteryEvidenceRow`
  (`lib/api/main-brain.ts`), `AdaptiveSkillTile` and the ledger row
  (`lib/api/adaptive-learning.ts`) and `SkillMastery` (`lib/contracts/types.ts`);
  new `listMasteryEvidencePage` (returns the envelope with `nextCursor`) and
  `listAdaptiveDomainSkills`. The existing `listMasteryEvidence` is unchanged.
  Mobile uses the same `lib/api`, so it gets the same functions.

## Error handling and compatibility

- Every existing field keeps its name, type and value. A request with no new
  parameter returns the same rows in the same order as today (ties apart).
- Unknown skills: existing fields plus nulls. Catalogue unreadable: nulls,
  `skillCatalogue: "unavailable"`, and a 503 only for filters that need it.
- Invalid new parameters are 422 with a field code; existing parameters keep
  their lenient handling (`limit` clamp, any `subject` string accepted).
- No migration, no new table, no config, flag or secret.

## Tests (each fails before the change and passes after)

learning-svc, pure:
1. Catalogue lookup: seed-form and catalogue-form ids resolve to one record;
   unknown → five nulls; a skill without refs → `frameworkRefs: []`; the
   packaged file loads and every record has the four string fields; an
   unreadable path → `"unavailable"`, nulls, one warning.
2. Query parsing: `limit` bounds (0, -4, 1, 200, 201, junk), each 422 code,
   grade aliases, comma lists.
3. Tile list: each filter, search by label, by framework code and by id,
   both sorts, page bounds (limit 1, the last page's `nextCursor` is null,
   cursors neither repeat nor skip), `groups` ignoring `state`.
4. Domain builder: tiles and ledger rows carry the fields; nulls for an
   unknown skill and when no catalogue is supplied.

learning-svc, real Postgres:
5. Mastery-evidence rows carry the fields for a seed-form id and nulls for an
   unknown id, and every v2 field is still present.
6. Paging: nine rows (two in the same millisecond) at `limit=2` give five
   pages with no repeat or gap, `matched: 9`, `nextCursor: null` at the end;
   `limit=0` gives 50 as today, `limit=-3` and `limit=1000` clamp; a bad
   cursor is 422.
7. Each filter and search, alone and with a cursor, including
   `subject=writing` for a writing skill recorded under `reading`.
8. Skills route: shape, paging, filters, groups, `404 unknown_tutor`, a
   stranger's 404, a 503 on a failed read; the detail's tiles and ledger carry
   the fields.

family-svc, real Postgres:
9. `/mastery`: a catalogue-id key gets the fields, a topic key gets nulls,
   `subject`/`pct`/`level`/`bySubject` are unchanged, and `/dashboard`'s
   `mastery` equals `/mastery`.

web (vitest):
10. BFF: the skills route is allowlisted and both routes forward the paging
    and filter query unchanged; the extractor coverage test covers the new
    call sites.
11. Client: `listMasteryEvidencePage` and `listAdaptiveDomainSkills` build the
    query and return `nextCursor`.

## Decisions recorded

1. Page size 50, maximum 200 (mastery-evidence's current numbers) for both
   lists; out-of-range `limit` is clamped, as learning-svc does today.
2. Keyset cursor (opaque), not offset, following admin-svc; stable while new
   evidence arrives.
3. Unpaged default kept: no new parameter means the newest 50 rows, as today.
   The domain detail is not paged; the paged tile list is a new sub-resource.
4. Mastery-evidence sort stays newest first. Skills default to sub-domain then
   label, so groups stay together across pages; `sort=recent` gives the
   detail's order.
5. `grade` filters the skill's catalogue grade band, not the row's
   `targetGrade` (the curriculum target at lesson time).
6. Filters accept comma-separated lists.
7. Unknown skill ids return nulls, never a guessed label.

## Open decisions

1. **Adult-language label:** no such field is seeded yet, so `label` is the
   catalogue `label`. When one is seeded, `label` should prefer it; the owner
   names the field.
2. **Evidence window:** domain tiles come from the newest 200 rows (existing).
   The skills list inherits this and says so in `evidenceWindow`. Raising it
   changes the summary counts the domain list shows, so it is left as is.
3. **family-svc subject name:** `catalogueSubject` beside the legacy
   `subject`. A nested object or a versioned rename are the alternatives.
4. **Session summary** (`/sessions/:id/adaptive-summary`) still shows raw
   skill ids in `independent`, `supported` and `uncertain`. It is not in the
   prompt's list; the same five fields could be added.
5. **Shared lookup:** the catalogue module is duplicated in two services to
   stay out of BK-F1's package changes. After BK-F1, it can move to a
   skill-graphs server entry.
