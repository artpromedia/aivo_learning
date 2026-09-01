# CC-12 follow-ups — ai-svc consumer pins and the platform-admin preview

Base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · program start
`2026-09-01T19:55:22Z` · follow-up end `2026-09-01T23:40:34Z` · digests in
`followup-digests.json` (this directory). Implemented by the follow-up
implementer outside CC-12's original file areas (the `orchestratorActions`
entries for `curriculum_client.py` and `CurriculumMappingsClient.tsx`). No
commit was made.

## A. ai-svc consumer — explicit evidence to the resolver, fail closed

| Path | Change |
|---|---|
| `services/ai-svc/src/ai_svc/services/curriculum_client.py` | `_resolve_location` / `load_curriculum_grounding` accept `district_id`, `school_id`, `language`; forwarded as `districtId` / `schoolId` / `language` — the exact query names `routes/jurisdictions.py::resolve_jurisdiction` and `routes/lookup.py::lookup` accept. Non-US: pins ride `/jurisdictions/resolve` AND `/lookup`. US ZIP: `/districts/resolve` stays ZIP-only, pins ride `/lookup` (the resolver gives `districtId` precedence over the ZIP). US without ZIP but with a `districtId`/`schoolId`: `/jurisdictions/resolve?country=US&…`. Any non-200 — including the explicit `409 unresolved` body — returns empty grounding; the unresolved `reason` token (never learner data) is logged. A `200` with `districtId: null` is an honest resolution (id `None`), `/lookup` then serves nothing. File was `ruff format`ted (pre-existing format drift; 33 lines). |
| `services/ai-svc/src/ai_svc/routes/generate.py` | `_district_pins(district)` extracts `districtId` (the curriculum-catalogue id identity-svc persists from the resolver — `learners.district_id varchar(100)`, `identity-svc/src/routes/users.ts:1092`), `schoolId`, `language` (or `curriculumLanguage`) from the district-context payload; both callers (`generate_baseline`, `generate_discovery_chapter`) pass them. assessment-svc's `buildDistrictContext` carries `districtId` only today → `school_id` / `language` are `None` (not invented). File was `ruff format`ted (pre-existing drift; 81 lines). |
| `services/ai-svc/tests/test_curriculum_grounding_pins.py` | NEW, 17 tests: pins forwarded to resolve+lookup (non-US), unknown pins not sent, 409/409/404 unresolved → `EMPTY` with no lookup and no US path, `_unresolved_reason`, resolved-without-district honest empty, US ZIP path, US districtId-without-ZIP path, no-evidence no-call, `_district_pins` (4), both route callers thread the pins (3). |

## B. admin-svc preview + platform-admin panel

| Path | Change |
|---|---|
| `services/admin-svc/src/routes/curriculum-mappings.ts` | Preview forwards `language`; an upstream `status: "unresolved"` verdict (curriculum-svc wraps it in the HTTP error `detail`; 409 / 404) is unwrapped to a **200** with `status, reason, message, selectionRequired, candidates, availableLanguages, warnings, graphVersion, upstreamStatus` at the top level (explicit `authority/coverage/districtId/districtName: null`). Resolved bodies (already carrying `status/authority/coverage`) and non-verdict errors pass through verbatim as before. `unresolvedVerdict()` exported for tests. Reason for the 200: the browser wrapper `bffMutate` discards non-2xx bodies, so the verdict could never reach the panel otherwise; the upstream status is preserved. |
| `services/admin-svc/tests/curriculum-mappings.test.ts` | +6 no-DB tests against a stub curriculum-svc: resolved with `districtId: null` passes through; 409 `language_selection_required` → 200 with reason/availableLanguages/upstreamStatus 409; `language` forwarded and resolves; 404 `country_unknown` unwrapped; 401 non-verdict passes through verbatim; `unresolvedVerdict` normalisation. |
| `apps/platform-admin/src/lib/platform-api/curriculum-preview.ts` | NEW pure module: `JurisdictionPreview` type + `describeJurisdictionPreview()` (the reviewer's snippet, with absent coverage rendered as `unknown`, never a claimed default). |
| `apps/platform-admin/src/lib/platform-api/index.ts` | `previewJurisdiction` typed `bffMutate<JurisdictionPreview>`, accepts `language`. |
| `apps/platform-admin/src/app/platform/curriculum-mappings/CurriculumMappingsClient.tsx` | PreviewPanel: language input; renders a resolved authority (id, edition, language, coverage state) even with `districtId` null; renders `Unresolved: <reason> (languages: …) — <message>`; transport errors named; legacy district-only answers still render. |
| `apps/platform-admin/src/lib/__tests__/curriculum-preview.test.ts` | NEW, 7 tests over the rendering rule. |

## Commands (all PASS)

| command | result |
|---|---|
| `cd services/ai-svc && python -m pytest -q tests/test_curriculum_grounding_pins.py tests/test_curriculum_grounding.py tests/test_curriculum_grounded_generation.py tests/test_curriculum_grounding_default.py` | 63 passed |
| `cd services/ai-svc && python -m pytest -q -x tests` | 1079 passed, 15 skipped |
| `cd services/ai-svc && ruff check src/ai_svc/services/curriculum_client.py src/ai_svc/routes/generate.py tests/test_curriculum_grounding_pins.py` | All checks passed |
| `cd services/ai-svc && ruff format --check <same 3 files>` | 3 files already formatted |
| `cd services/ai-svc && python -m mypy src/ai_svc/services/curriculum_client.py src/ai_svc/routes/generate.py` | no issues in 2 source files |
| `cd services/admin-svc && node --test --import tsx tests/curriculum-mappings.test.ts` | 9 tests: 8 pass, 1 skipped (DB-backed create test, `DATABASE_URL` unset) |
| `cd apps/platform-admin && npx tsc --noEmit` / `-p tsconfig.tests.json` | exit 0 / exit 0 |
| `cd apps/platform-admin && npx vitest run` | 41 files, 338 passed |
| `node scripts/check-platform-admin-no-fixtures.mjs` | PASS |
| `node scripts/check-curriculum-state-claims.mjs` (+ `--self-test`) | no claims found / 13 samples classified correctly |

## Honest limits

- `school_id` / `language` reach ai-svc only if a caller adds them to the
  district-context payload; assessment-svc does not today (out of this
  follow-up's scope) — they are passed as `None`, never invented.
- The admin-svc DB-backed test group still skips without `DATABASE_URL`
  (unchanged; the preview route needs no DB).

## Rollback

Revert the two ai-svc source files and delete `tests/test_curriculum_grounding_pins.py`;
revert `services/admin-svc/src/routes/curriculum-mappings.ts` and the appended
tests; delete `curriculum-preview.ts` + its test and revert `index.ts` and
`CurriculumMappingsClient.tsx`. No data or schema is touched.
