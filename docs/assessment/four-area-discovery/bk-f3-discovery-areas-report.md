# BK-F3: Placement areas for all 16 subjects, Gate B report

- **Branch:** `claude/bk-f3-discovery-areas`, started from `origin/main` at
  `19996a54`.
- **Draft PR:** opened by the coordinator (not by this branch).
- **Design note:** `bk-f3-discovery-areas-design.md` (Gate A).
- Nothing was merged or deployed. No feature flag, secret, environment or
  console setting was changed. All data is synthetic, and every database
  run used a local, throwaway Postgres 16.

## Decisions recorded

1. **Version:** the family view is versioned as `family-learning-profile/2.1`
   (additive), with an independent `placement-areas/1` rule tag; the
   contracts go to 1.7.0.
2. **Area set:** the five Discovery subjects are always reported. Other
   subjects come from the served bank's placement items and the revision's
   placements.
3. **States and reasons:** the state vocabulary is the existing
   `CoverageState`. Two reasons are added, for subjects outside the
   blueprint only.
4. **Groups:** the five FE-S4 groups are a contract constant, not a wire
   field.
5. **Web:** the web app gets a data-layer reader. Components, copy and
   native screens are FE-S4.
6. **Care-team view:** keeps four areas.

## What was built, by prompt item

**1. Extend the contract to every subject with placement items**

- **Contract additions** (`packages/aivo-intelligence-contracts/src/discovery.ts`,
  zero-dependency):
  - `DISCOVERY_SUBJECT_IDS` (math, reading, writing, speech, social) and
    `placementAreaSourceOf` (the section each Discovery subject reads);
  - `PLACEMENT_AREA_REASONS`: the coverage reasons, `placement_evidence` and
    `no_placement_yet`;
  - `PLACEMENT_AREA_GROUPS` / `placementAreaGroupOf` (the five FE-S4 groups);
  - the `PlacementArea` / `PlacementAreas` types;
  - **`derivePlacementAreas`**, the one rule.
- **Untouched:** `DISCOVERY_AREA_KEYS` and the four-area coverage are
  unchanged. Placement areas are subject rows beside the four areas, never a
  fifth area; the 2.1 schema still refuses a fifth Discovery area.
- **How the server decides** (`services/assessment-svc/src/services/placement-area-bank.ts`):
  - **Served bank:** THE serving rule (`selectServingBankVersion`, unchanged)
    over the frozen versions of `baseline-core`. Outside production and
    staging, with no frozen version, it is the dev seed the baseline falls
    back to.
  - **Placement items:** items a snapshot may score
    (`servesAsScoredAcademicItem`) whose subject canonicalizes.
  - **Not hard-coded:** the subject set is read from those items. With the
    v2 bank it is math, reading, writing, science, social-studies and
    social; an approved 16-subject bank needs no code change.
  - **Caching:** a frozen version's subjects are cached by `bankId@version`;
    the serving version is looked up on every request.
  - **Read failure:** logged as `family_view_served_bank_unavailable` and
    served as `servedBank: null`. Only Discovery and placed subjects are then
    reported.
- **Producer** (`family-profile-projection.ts`, the route):
  - The projector builds `placementAreas` with the contracts rule over the
    same `discovery` and placements it already projects.
  - The route validates against `familyLearningProfileViewV2_1Schema`, and its
    closed response schema carries the new field.

**2. Version the contract (2.0 responses still read correctly)**

- **Server:** `family-learning-profile/2.1` is exactly 2.0 plus
  `placementAreas`.
  - The projector test proves it: the 2.1 output, without `placementAreas`
    and labelled 2.0, is byte for byte the 2.0 golden. That file is frozen,
    not regenerated, and still passes the unchanged 2.0 schema.
- **2.0 readers on a 2.1 server:** the web server-wire test feeds the 2.1
  golden to every reader written for 2.0 (`familyViewSections`,
  `discoveryAreasFor`, `discoveryCoverageCount`, `subdomainRows`,
  `precisionLabelFor`, `placementLevelDisplay`, `isEvidenceStale`). Each
  gives identical results for the 2.0 and 2.1 payloads.
- **Version check:** `discoveryAreasFor`'s 2.0 check now uses
  `isFamilyViewVersion2x`, so a 2.1 view with unusable coverage is never
  mistaken for a 1.0 revision.
- **New readers on a 2.0 or 1.0 server:** `placementAreasOf(view)` in
  `apps/web/src/lib/family/learning-profile-model.ts` (shared with native)
  returns:
  - the served rows for 2.1;
  - for 2.0, only what that server reported: the Discovery subjects from
    `discovery`, and placed subjects from their own evidence. These are the
    same rows the 2.1 server sends for those subjects (tested on the
    goldens);
  - for 1.0, the existing legacy rule first.

  `parsePlacementAreas` in `apps/web/src/lib/api/family-learning-profile.ts`
  drops unknown subjects, wrong areas, malformed rows and duplicates with a
  warning.
- **JSON Schema:** `FamilyLearningProfileViewV2_1` and `PlacementAreas`
  artifacts are added. `FamilyLearningProfileView` (2.0) is unchanged apart
  from its `$id`.

**3. A subject the server did not report has no state**

- **Server:** `derivePlacementAreas` reports a subject only from a reported
  section, a placement, or served-bank items. A missing ELA subdomain leaves
  that subject without a row; it is never filled from its sibling or the
  roll-up.
- **Speech and SEL:** never carry a placement key (an academic `sel` or
  `speech` placement is never a Speech or SEL result).
- **Unknown values:** an unknown spelling or evidence level is never guessed.
- **Client:** `placementAreasOf` adds nothing the server did not report. A
  bank-only subject is absent when reading a 2.0 server.
- **Wire check:** the 2.1 schema requires `placementAreas` to equal the rule
  over the view's own `discovery` and placements.
- **Existing rules kept:** the four-area, ELA, Speech/SEL and point-rule
  tests are unchanged and pass.

**4. Wire shape for FE-S4**

The design note section 2 gives the wire shape. The 2.1 golden
(`packages/aivo-intelligence-contracts/schemas/golden/family-learning-profile-2.1.wire.json`)
is the projector's real output. FE-S4 renders from `placementAreasOf` and
groups with `placementAreaGroupOf`.

## Changes to existing tests (none weakened, skipped or deleted)

- **assessment-svc, `family-view-projection.test.ts`:**
  - The shared `project()` helper validates against the 2.1 schema (the wire
    the projector now emits).
  - The rich input now names the served v2 bank.
  - The "2.0 shape" case asserts `familyViewVersion` 2.1; every 2.0 field
    assertion is unchanged.
  - The golden case regenerates and compares
    `family-learning-profile-2.1.wire.json`. The 2.0 golden is now checked by
    a new, stricter case (strip `placementAreas`, byte-equal, 2.0 schema).
  - One schema check moved to the 2.1 schema.
- **assessment-svc, `family-learning-profile-v2.test.ts`:** the route helper
  validates against the 2.1 schema, and the wire case asserts version 2.1.
  It also gains placement-area assertions against the bank the database
  serves.
- **assessment-svc, `p07-four-area-certification.test.ts` and
  `speech-sel-profile.test.ts`:** validate the served family view against
  the 2.1 schema instead of 2.0.
- **Contracts, `schemas/golden/binding-invariants.json`:** `contractVersion`
  1.6.0 → 1.7.0. `binding-invariants.test.ts` requires the corpus to name the
  version its artifacts carry, and every minor bump moves it.
- **Web, `family-learning-profile.server-wire.test.ts`:** a new 2.1 block was
  added; the 2.0 and 1.0 cases are unchanged.

## Tests and commands

All runs used this worktree against a local Postgres 16 (port 55434,
throwaway databases), with dependencies built as CI builds them
(`pnpm --filter <pkg>^... run build`). The base-commit runs used the same
worktree before any change.

| Check | Base `19996a54` | This branch |
|---|---|---|
| `@aivo/aivo-intelligence-contracts` `vitest run` | 30 files, 987/987 | 31 files, **1021/1021**: 30 new in `placement-areas.test.ts`, plus 4 registry cases (fixture and artifact for `PlacementAreas` and `FamilyLearningProfileViewV2_1`) |
| contracts `tsc --noEmit` | clean | clean |
| contracts `schemas:check` (`generate-json-schemas.mjs --check`) | in sync | in sync. The 65 existing artifacts changed only in `$id` / `contractVersion`, so the 2.0 schema refactor is structurally identical. |
| assessment-svc `tsc --noEmit` | clean | clean |
| assessment-svc full suite, real Postgres, v2 bank imported (`tsx --test test/*.test.ts`, as the `db-certification-assessment` leg) | 723/724 (see pre-existing below) | **736/736** on a fresh database |
| new `test/placement-area-bank.test.ts` | — | 5/5 (3 on Postgres) |
| new / changed projector cases (`family-view-projection.test.ts`) | — | 22/22 |
| web `tsc --noEmit` (`NODE_OPTIONS=--max-old-space-size=4096`, as CI) | — | clean |
| web vitest: `src/lib/api/family-learning-profile*`, `src/lib/family/learning-profile-model.test.ts`, `src/components/parent/learning-profile`, `DiscoveryProgress`, `baseline-discovery` | — | 17 files, **227/227**. New: 10 in `family-learning-profile.placement-areas.test.ts`, 6 in the server-wire 2.1 block. |
| eslint on the touched web files; `lint:admin-no-mock`; `lint:api-no-fabricated-success` | — | clean; pass; pass |
| `node apps/web/scripts/extract-bff-calls.mjs --check` | ok | ok (no new call site) |
| `node scripts/ci/db-certification.mjs check-manifest` | — | ok (the new DB suite is listed) |
| `node --test scripts/ci/__tests__/db-certification.test.mjs` | — | 97/97 |

**Fail before, pass after.**
- Every new test imports code this branch adds (`derivePlacementAreas`,
  the 2.1 schema, `loadServedPlacementBank`, `parsePlacementAreas`,
  `placementAreasOf`), so none can pass on the base commit.
- The changed route assertions expect `family-learning-profile/2.1` and a
  `placementAreas` block, which the base commit does not serve.
- The additivity case compares against the frozen 2.0 golden, so it fails
  if any 2.0 field changes.

**Pre-existing and environmental failures (not caused by this branch).**
- **`problem-session-ledger-service-auth.test.ts`** failed on the base
  commit: it could not load `@aivo/audit-svc/dist`, which assessment-svc's
  build does not produce. After `pnpm --filter "@aivo/audit-svc..." run build`
  it passes on this branch.
- **`n5-document-retention.test.ts`** fails 3 cases when it runs a second
  time in the same database: fixed storage keys, already recorded in
  `docs/onboarding/dob-grade-report.md`. On a fresh database it passed 4/4;
  rerun in the same database, the same 3 cases failed. The 736/736 run
  above used a fresh database.

**Not run here:**
- **mobile jest / node suites:** mobile dependencies are not installed in
  this worktree (it is outside the pnpm workspace). No mobile file changed;
  it imports the web modules tested above.
- **Python parity tests:** pytest is not installed. The binding corpus
  changed only in its `contractVersion` field, which the Python test does
  not read, and no Python file reads the new artifacts.
- **the full web vitest suite, `next build` and repo-wide `pnpm turbo
  typecheck` / `lint`:** only the touched packages were checked.

## Operator steps (not performed)

1. **Deploy order:** none required. A 2.0 reader ignores `placementAreas`,
   and a new reader reads a 2.0 server through `placementAreasOf`.
2. **More subjects:** the family view reports more than the current v2
   subjects only once a bank with them is imported, reviewed and approved.
   The v3 draft (`origin/curriculum/k12-3-grade-4-items`, all
   `ai_drafted`) is not importable or servable as is.
3. **Importing v3:** it must record `measure` for its Speech and SEL tasks
   (`communication_measure`, `sel_task`). The database already refuses a
   Speech item without `communication_measure`. Both are Discovery subjects,
   so this does not change which subjects are reported.

## Open decisions

1. **Placed subject missing from the served bank.** Default: still
   reported, from its placement. The alternative is the strict reading of
   the prompt: only bank subjects, plus Discovery.
2. **Group membership.**
   - Default: core academics (math, reading, writing, science,
     social-studies, geography); communication and SEL (speech, social,
     world-languages); STEM and making (coding, engineering); arts and
     movement (music, physical-education, art); life and independence
     (executive-function, life).
   - Alternatives: science and geography could sit under STEM and making,
     and world languages under core academics.
3. **Care-team view.** It still has four areas; adding the subject rows
   under its allowlist rules is a follow-up.
4. **Dev seed.** Default: treated as the served bank outside production
   when no frozen bank exists, because that is what the baseline serves
   there.
