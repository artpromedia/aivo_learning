# BK-F4: Paging for the admin item bank (Gate A design note)

Base: `origin/main` at `19996a54`. Branch: `claude/bk-f4-item-bank-paging`.
This note covers the list API, the item fields the new filters need, the
migration, compatibility for the current console, and tests. It uses the
defaults the prompt sets; the choices the owner may want to change are
under "Open decisions".

## What the code does today (checked)

- **Console.** `apps/platform-admin/src/app/platform/item-bank/ItemBankClient.tsx:38`
  calls `listDomainItems({ schema, status, flagged })` and renders every
  returned row (`:126`). `apps/platform-admin/src/lib/platform-api/index.ts:584-590`
  builds `?schema=&status=&flagged=true` and expects `{ items }`.
  `server.ts:1597-1603` (`readDomainItemsSource`) reads the same list for
  the page's provenance strip only.
- **Proxy.** `services/admin-svc/src/routes/domain-items.ts:115-121`
  (`GET /api/admin-svc/domain-items`, `content.manage`) forwards to
  learning-svc by rebuilding the query with
  `new URLSearchParams(req.query)` (`:117`). A repeated parameter (such as
  the grid's `f=`) arrives as an array and is joined with commas, so it does
  not survive the trip.
- **Backing API.** `services/learning-svc/src/routes/domain-items.ts:201-221`
  (`GET /api/learning/domain-items`, platform admin or service only):
  - exact `schema` and `status` filters;
  - `ORDER BY item_key, version` with `LIMIT 500` (`:212-213`);
  - `flagged=true` is applied in JavaScript after the limit (`:215-219`), so
    a flagged item beyond row 500 is never found;
  - no paging, no total, no search;
  - an unknown `status` value silently returns nothing.
- **Table.** `packages/db/src/schema/domain-items.ts:33-63` (migration
  `0319_domain_item_bank.sql`): `item_key`, `version`, `schema`,
  `construct`, `payload`, `answer_key`, `scoring_mode`, `rubric`, `status`
  (the review state: draft, in_review, approved, retired), authorship and
  timestamps, unique `(item_key, version)`, index `(schema, status)`. There
  is **no subject, grade, sub-domain or surface column**. Only the
  task-support items carry a subject and a grade band, inside the
  learner-visible `payload` (`services/learning-svc/src/services/task-support/content-word-problems.ts:89-92`).
- **Vocabularies that exist.**
  - Subjects: `SUBJECT_IDS` and `canonicalizeSubject` in
    `@aivo/aivo-intelligence-contracts`, a learning-svc dependency.
  - Grades and sub-domains: the skill catalogue
    (`packages/skill-graphs/data/catalogue.generated.json`) spells grades
    `PRE_K`, `K`, `1`–`12`, `ADULT` and sub-domains as kebab-case slugs of
    at most 35 characters; the K12-3 draft items use the same grade spelling.
  - Surface: the learner item surfaces (`multiple_choice`, `tap_image`,
    `drag_sort`, …) live only in assessment-svc
    (`baselineSurfaceNormalizer.ts:13-34`) and ai-svc. learning-svc has no
    shared copy.
- **Grid contract.** `packages/admin-contracts/src/grid.ts`:
  - `DEFAULT_PAGE_SIZE = 50`, page sizes 25, 50 and 100;
  - query `cursor`, `size`, `sort=col:dir`, `q`, `f=field:op:value`;
  - page envelope `{ rows, nextCursor, prevCursor, total, offset,
    hiddenColumns, missingSources, asOf }`;
  - `apps/platform-admin/src/lib/platform-api/grid.ts` (`cursorFetcher`,
    `adaptPage`) speaks this wire, and admin-svc caps page size at 200
    (`routes/platform.ts:214`).
- **BFF.** `apps/platform-admin/src/lib/platform-api/bff-allowlist.ts:64`
  already allows `GET /api/admin-svc/domain-items`, and the BFF forwards the
  query string verbatim. No allowlist change is needed.

## 1. List API

`GET /api/learning/domain-items` (learning-svc owns the query) and
`GET /api/admin-svc/domain-items` (unchanged auth; the proxy now forwards
the raw query string). The query follows the admin grid contract, and the
direct parameters the console already sends keep working.

| Parameter | Meaning | Rule |
|---|---|---|
| `size` (alias `pageSize`) | rows per page | integer; default **50**; maximum **200** (larger values are clamped to 200); 0, negative, fractional or non-numeric → 400 |
| `cursor` | opaque page position | from `nextCursor` / `prevCursor`; it is tied to its sort, filters and search; malformed, or minted for another query → 400 `invalid_cursor` |
| `sort` | `itemKey:asc` (default), `itemKey:desc`, `createdAt:asc`, `createdAt:desc` | anything else → 400 |
| `q` (alias `search`) | search | case-insensitive substring of `itemKey`, `construct` or `schema`; trimmed; at most 200 characters; `%`, `_` and `\` match literally |
| `subject` | subject | any spelling `canonicalizeSubject` knows (stored canonical: `social-studies`, `life`, …); unknown → 400 |
| `grade` | grade | `PRE_K`, `K`, `1`–`12`, `ADULT`, case-insensitive (`k`, `pre-k` accepted); unknown → 400 |
| `subDomain` | catalogue sub-domain | kebab-case slug, at most 64 characters; otherwise 400 |
| `status` | review state | `draft`, `in_review`, `approved`, `retired`; unknown → 400 |
| `surface` | item surface | snake_case slug, at most 64 characters (open vocabulary, see Open decision 2); otherwise 400 |
| `schema` | task schema (existing) | exact match, as today |
| `flagged` | `true`: only items with a calibration flag (existing) | now applied in SQL, so totals and pages are right |
| `f` (repeatable) | grid filter `field:eq:value` for any filter field above | an unknown field or operator → 400; the same field given twice, or as both `f` and a direct parameter with different values → 400 |

Errors are `400 { error: "invalid_query", field, reason }` (or
`invalid_cursor`); the auth errors stay as today (401, 403
`platform_admin_required`).

**Sorting.** The order is always total and deterministic:
- `itemKey`: `item_key, version, id`;
- `createdAt`: `created_at, id`.

The two directions are exact mirrors.

**Response** (the grid envelope, plus the `items` key current readers use):

```json
{
  "rows": [ { "itemId": "…", "itemKey": "nova.wp.compare-smaller.k2-001", "version": 1,
              "schema": "NOVA-WP@v1", "construct": "…", "payload": { }, "scoringMode": "auto",
              "status": "in_review", "authoredBy": "…", "reviewedBy": null, "hasAnswerKey": true,
              "subject": "math", "grade": null, "subDomain": null, "surface": null,
              "createdAt": "2026-11-06T12:00:00.000Z" } ],
  "items": [ "…the same rows…" ],
  "total": 1234,
  "offset": 51,
  "pageSize": 50,
  "sort": "itemKey:asc",
  "filters": { "subject": "math", "status": "in_review" },
  "nextCursor": "eyJvIjoxMDAs…",
  "prevCursor": "eyJvIjowLC…",
  "hiddenColumns": [],
  "missingSources": [],
  "asOf": "2026-11-06T12:00:00.000Z"
}
```

- `total` is the exact count for the filters and search; `offset` is the
  1-based position of the first row; `filters` echoes the effective,
  canonical values.
- The cursor is an offset-backed opaque token (the same bridge
  `routes/platform.ts` uses for identity pages): base64url of the offset,
  the sort and a hash of the filters and search. If rows are added while
  someone pages, a boundary can shift by those rows, as with any offset
  display. Moving to keyset cursors later does not change the wire.
- The answer key is still never serialized: rows go through the existing
  `adminProjection`.

## 2. Item fields and migration

Migration `0385_domain_item_catalogue.sql` (and its down file) adds four
nullable text columns to `domain_items` and one index:

```sql
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "subject" text;
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "grade" text;
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "sub_domain" text;
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "surface" text;
CREATE INDEX IF NOT EXISTS "idx_domain_items_catalogue" ON "domain_items" ("subject", "grade", "sub_domain");
```

- NULL means not recorded. No existing row is rewritten: metadata is never
  guessed from a schema prefix or a payload. An unrecorded item appears
  only when that filter is not set.
- `POST /api/learning/domain-items` accepts optional `subject`, `grade`,
  `subDomain`, `surface`. The same normalizers as the filters apply, and an
  invalid value is `400 invalid_item` with the field named.
- The drizzle schema gains the four columns. The down file drops the index
  and columns only, so no core row is touched.
- Numbering: `0385`. This note first proposed `0384`; `main` then took
  that number for `0384_whole_learner_policy`, so the branch merged `main`
  and renumbered to the next free number.

## 3. Compatibility

- **learning-svc and admin-svc.** The response keeps `items` with the same
  row fields (new fields are added), the existing `schema`, `status` and
  `flagged` parameters keep their meaning, and the default order is the
  same. Two things change, as the prompt requires: a request without `size`
  gets 50 rows instead of up to 500, and an invalid `status` is now a 400
  instead of an empty list.
- **Console (UI unchanged).** `listDomainItems(filter)` keeps its signature
  and its `{ items }` result. It now pages through the API (size 200,
  following `nextCursor`) up to the old 500-row cap in the same order, so
  `ItemBankClient` shows exactly what it showed before. FE-S6 switches it to
  the paged API.
- **New client entry points for FE-S6.** `domainItemsFetcher` (a
  `GridFetcher` over the grid wire, built on `cursorFetcher`), the
  `DomainItemRow` metadata fields, and the filter and sort vocabularies
  (`DOMAIN_ITEM_FILTER_FIELDS`, `DOMAIN_ITEM_SORTS`, the 50 and 200 bounds).
- `readDomainItemsSource` (provenance strip) keeps working on the first page.

## 4. Tests (each fails before and passes after)

- **learning-svc, pure (`parseDomainItemListQuery`, cursor helpers):**
  - default, maximum and clamp; invalid sizes;
  - every filter's normalization and rejection;
  - the `f` grammar, duplicates and conflicts;
  - search trimming, length and wildcard escaping;
  - the sort allowlist;
  - cursor round trip, and rejection of a cursor from another query.
- **learning-svc, Postgres (route):** rows seeded under a unique marker,
  with metadata:
  - each filter alone and combined, with `total`;
  - search over key, construct and schema, including a literal `%`;
  - paging 120 rows by 50: every row exactly once, in order, forward and
    back, with `offset`, `total` and cursors;
  - `size` bounds (201 clamped, 0 refused), both sorts and directions;
  - `flagged` beyond the first page;
  - 400s for unknown values and foreign cursors; auth;
  - `items` equals `rows`; no answer key in the body;
  - the create route stores normalized metadata and refuses invalid values.
- **admin-svc:**
  - the proxy forwards the raw query string, repeated `f` included, to a
    stubbed learning-svc and passes the status through;
  - 403 without `content.manage`.
- **platform-admin:**
  - `listDomainItems` pages to the 500-row cap with the same filters and
    stops at the last page;
  - `domainItemsFetcher` adapts the envelope;
  - the existing `ItemBankClient` tests pass unchanged.
- **Database:** `db:check:down`; the migration runs up and down on a fresh
  database.
- **Commands:**
  - learning-svc, admin-svc and platform-admin typecheck and tests;
  - `node apps/web/scripts/extract-bff-calls.mjs --check`;
  - `node scripts/ci/db-certification.mjs check-manifest`;
  - `pnpm --filter @aivo/db run db:check:down`.

## Decisions recorded

1. Default page size 50, maximum 200 (clamped), matching the admin grid
   contract and admin-svc's existing cap.
2. The review state is the existing `status` parameter.
3. Grid query grammar plus the existing direct parameters; grid envelope
   plus `items`.
4. Metadata columns on `domain_items`, nullable, no backfill.
5. Offset-backed opaque cursors with a total order.

## Open decisions

1. **Backfill.** Default: none. The task-support rows record their subject
   in `payload.subjects`; an operator script could copy it into the new
   column once approved.
2. **Surface vocabulary.** Default: an open slug. Choosing the learner
   surface list (`multiple_choice`, `tap_image`, …) or the band activity
   kinds would make it a closed list with 400s for unknown values.
3. **"Not recorded" filter.** There is no way today to list items missing a
   field (for example `subject=none`). It can be added if review queues need
   it.
4. **Keyset cursors.** Can replace the offset-backed token without a wire
   change if item counts grow far beyond tens of thousands.
