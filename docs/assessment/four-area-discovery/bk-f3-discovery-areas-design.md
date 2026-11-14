# BK-F3: Placement areas for all 16 subjects (Gate A design note)

Base: `origin/main` at `19996a54`. Branch: `claude/bk-f3-discovery-areas`.
This note covers the contract change, the wire shape Devin's FE-S4 builds
on, how the server decides which subjects to report, compatibility with
2.0 servers and 2.0 readers, and tests. It uses the defaults the prompt
sets; the choices the owner may want to change are under "Open decisions".

## What the code does today (checked)

**Contract (`packages/aivo-intelligence-contracts`)**

- `src/discovery.ts:33`: `DISCOVERY_AREA_KEYS = ["math", "ela", "speech",
  "sel"]`, documented as "the only four Discovery areas, in display and wire
  order". `DISCOVERY_AREA_SUBJECTS` (`:53-58`) maps them to five canonical
  subjects: math; reading and writing (ELA subdomains); speech; social (SEL).
- `src/vocabulary.ts:36-53`: `SUBJECT_IDS`, the 16 canonical subjects.
  `canonicalizeSubject` (`:110-117`) folds the legacy spellings the banks use
  (`social_studies`, `sel`, `life_skills`, `ela` to reading, and so on,
  `:87-101`) and returns null for anything else.
- `src/family-profile.ts:51`: `FAMILY_VIEW_VERSION_2 =
  "family-learning-profile/2.0"`; `discovery: DiscoveryBundleCoverage` is
  "always four areas" (`:202-203`). Out-of-blueprint placements (science,
  social studies) are carried in `academicPlacements` with `baselineArea:
  null, baselineScope: "out_of_blueprint"` (`:130-135`) and have no area
  state anywhere on the wire.
- `src/schema.ts:2553-2591`: `discoveryBundleCoverageSchema.areas` is a
  4-tuple; `:2968-3020`: `familyLearningProfileViewV2Schema` is `.strict()`
  with `familyViewVersion: z.literal("family-learning-profile/2.0")`; `:3310`
  registers it as the `FamilyLearningProfileView` JSON Schema artifact.

**Producer (assessment-svc)**

- `src/services/family-profile-projection.ts:1094`
  `projectFamilyLearningProfile` is pure; `discovery` comes from
  `familyDiscovery` (`:911`): the persisted bundle coverage when valid, else
  the contracts' legacy rule (`legacyInferredCoverage`).
- `src/routes/family-learning-profile.ts:496-531`: the route projects,
  validates against `familyLearningProfileViewV2Schema` (`:526`), and
  serializes through `FAMILY_VIEW_RESPONSE_SCHEMA` (`:212`), a closed schema
  whose `discovery.areas` has `minItems: 4, maxItems: 4` (`:341`).
- The served bank: `src/services/assessment-bank-db.ts:196-211`
  `selectServingBankVersion` is THE serving rule (semver-highest approved
  frozen version; outside production and staging, the highest frozen
  version of any review state when none is approved), used by
  `loadFrozenBank` (`:235-285`) and the bank inventory.
  `servesAsScoredAcademicItem` (`:303-305`) says which items a snapshot may
  score: academic or unrecorded measure, content in `en`. Without a frozen
  bank, dev and test fall back to the `@aivo/item-bank` seed
  (`src/services/baseline-bank-provider.ts:101-120`); production fails
  closed.
- The care-team view (`RoleScopedPlacementSummary`, exactly four areas) is a
  separate projector and wire; it is not changed here.

**Banks**

- `main` serves `packages/item-bank/data/assessment-bank-v2.json`
  (`baseline-core@v2.0.0`, 321 approved items): math 82, reading 81,
  writing 45, science 50, social_studies 41, sel 22. `v1` has the same six
  subjects. No item records `measure` or `contentLanguage`.
- The 16-subject draft (`assessment-bank-v3.json`, 15,810 items, 15
  subjects, no world-languages, all `ai_drafted`, reviewer null) exists only
  on `origin/curriculum/k12-3-grade-4-items`. Its import, calibration and
  delivery are separate decisions (`docs/curriculum/k12-3/README.md` there).
  (Since this note: the bank is on main as
  `packages/item-bank/data/assessment-bank-v3/`, 18,810 items in 16 subjects,
  provenance `ai_drafted`, status `reviewed` with reviewer
  `owner-attested:2026-11-06`, confirmed by the owner on 2026-11-14. Import,
  calibration and delivery are still separate decisions; see
  `docs/curriculum/k12-3/README.md`.)

**Consumers**

- Web: `apps/web/src/lib/api/family-learning-profile.ts:383-430`
  `parseDiscoveryCoverage` keeps only the four Discovery keys and drops any
  other area with a console warning (`:405`). The model
  (`apps/web/src/lib/family/learning-profile-model.ts:364-394`
  `discoveryAreasFor`) returns exactly four rows; it treats a view as 2.0
  only when `familyViewVersion === FAMILY_VIEW_VERSION_2` (`:376`).
  `components/parent/learning-profile/area-meta.ts:49-50` (`AREA_ORDER`)
  renders four tiles.
- Mobile: `apps/mobile/src/screens/LearningProfile.tsx:36-46` imports the
  same web wire and model modules (`@/lib/api/family-learning-profile`,
  `@/lib/family/learning-profile-model`); no native-only parser.
- BFF: `apps/web/src/lib/services/bff-allowlist.ts:99` passes
  `GET /api/assessments/learner/:param/profile/family-view` through
  unchanged. learning-svc only links to the route
  (`services/learning-svc/src/services/adult-oversight.ts:279`).

## 1. Compatibility approach

- **Version.** The family view becomes `family-learning-profile/2.1`:
  every 2.0 field keeps its name, type and meaning, and one field is added,
  `placementAreas`. `discovery` stays the exact four-area Discovery coverage,
  so a 2.0 reader keeps its four tiles and is never handed a fifth area.
  The contracts package goes from 1.6.0 to 1.7.0 (additive minor).
- **Minor-version rule.** A new helper, `isFamilyViewVersion2x`, accepts any
  `family-learning-profile/2.<n>`. A 2.x reader reads 2.y as 2.0 plus fields
  it may ignore. The web model's version check (`:376`) moves to it, so
  later 2.x minors do not need a reader change.
- **New server, 2.0 reader.** The deployed web and native builds read the
  view structurally and ignore unknown keys. `discovery` is unchanged and is
  always valid from the server (the route validates it), so the old reader's
  exact `=== "…/2.0"` check, which runs only for an unusable `discovery`, is
  never reached. Proof: a test projects a 2.1 view and feeds it to the
  current readers (`familyViewSections`, `discoveryAreasFor`,
  `subdomainRows`, `precisionLabelFor`); their output is identical to their
  output for the same view served as 2.0. The 2.1 golden also matches the
  2.0 golden byte for byte once `placementAreas` is removed and the version
  is set back to 2.0.
- **2.0 server, new reader.** A 2.0 response has no `placementAreas`, so the
  server's area set is unknown. A new reader derives rows only from what the
  2.0 server reported: the Discovery subjects from `discovery`, and each
  subject with a placement from that placement's own evidence level. It
  applies the same contracts function the server uses
  (`derivePlacementAreas`), so the two cannot disagree. A subject with
  neither is not reported and gets no row. A 1.0 response goes through the
  existing legacy rule first.
- **JSON Schema.** The existing `FamilyLearningProfileView` artifact is
  unchanged and still describes 2.0. Two artifacts are added:
  `FamilyLearningProfileViewV2_1` and `PlacementAreas`. No Python consumer
  reads any of them today. Every artifact's `$id` moves to `/1.7.0/`, as
  with every minor bump, and so does the version recorded in the
  binding-invariants corpus.

## 2. Wire shape (for FE-S4)

New top-level field on `GET …/profile/family-view` (2.1):

```ts
placementAreas: {
  version: "placement-areas/1";           // the area-set rule below
  servedBank: { bankId: string; bankVersion: string } | null;
  areas: PlacementArea[];                 // reported subjects only, in SUBJECT_IDS order
}

interface PlacementArea {
  subject: SubjectId;                     // canonical id, e.g. "social-studies", "life"
  discoveryArea: DiscoveryAreaKey | null; // math | ela | speech | sel; null outside the four-area blueprint
  subdomain?: ElaSubdomainKey;            // present iff discoveryArea === "ela"
  state: CoverageState;                   // the existing closed vocabulary
  reason: PlacementAreaReason;            // COVERAGE_REASONS + "placement_evidence" | "no_placement_yet"
  placementSubjectKey: string | null;     // the academicPlacements[].subjectKey holding this subject's level
}
```

Example (`baseline-core@v2.0.0` served; persisted math and reading coverage;
a science placement; no social-studies placement):

```json
{
  "version": "placement-areas/1",
  "servedBank": { "bankId": "baseline-core", "bankVersion": "v2.0.0" },
  "areas": [
    { "subject": "math", "discoveryArea": "math", "state": "provisional", "reason": "stopped_stable", "placementSubjectKey": "math" },
    { "subject": "reading", "discoveryArea": "ela", "subdomain": "reading", "state": "sufficient", "reason": "stopped_precise", "placementSubjectKey": "reading" },
    { "subject": "writing", "discoveryArea": "ela", "subdomain": "writing", "state": "not_started", "reason": "section_pending", "placementSubjectKey": null },
    { "subject": "science", "discoveryArea": null, "state": "provisional", "reason": "placement_evidence", "placementSubjectKey": "science" },
    { "subject": "social-studies", "discoveryArea": null, "state": "not_started", "reason": "no_placement_yet", "placementSubjectKey": null },
    { "subject": "speech", "discoveryArea": "speech", "state": "unsupported", "reason": "no_reviewed_speech_tasks", "placementSubjectKey": null },
    { "subject": "social", "discoveryArea": "sel", "state": "not_started", "reason": "section_pending", "placementSubjectKey": null }
  ]
}
```

Contract additions (zero-dependency, React Native safe, in `discovery.ts`;
Zod mirrors in `./schema`):

- `PLACEMENT_AREAS_VERSION`, `DISCOVERY_SUBJECT_IDS` (the five Discovery
  subjects) with `isDiscoverySubject` and `placementAreaSourceOf` (the
  section each subject reads), `OUT_OF_BLUEPRINT_AREA_REASONS`,
  `PLACEMENT_AREA_REASONS`, the `PlacementArea` / `PlacementAreas` types and
  `derivePlacementAreas` (the single rule, used by the server and by readers
  of a 2.0 server).
- `PLACEMENT_AREA_GROUPS` and `placementAreaGroupOf(subject)` for FE-S4's
  five groups (see Open decision 2): core academics (math, reading,
  writing, science, social-studies, geography); communication and SEL
  (speech, social, world-languages); STEM and making (coding,
  engineering); arts and movement (art, music, physical-education); life
  and independence (executive-function, life). Groups are a contract
  constant, not a wire field.
- `FAMILY_VIEW_VERSION_2_1`, `isFamilyViewVersion2x`,
  `FamilyLearningProfileViewV2_1`, `familyLearningProfileViewV2_1Schema`,
  `placementAreasSchema`.

## 3. How the server decides which subjects to report (`placement-areas/1`)

1. **Served bank.** The bank version that THE serving rule selects for
   `baseline-core` right now (`selectServingBankVersion`, unchanged). With no
   frozen version, outside production and staging only, the dev seed the
   baseline falls back to (`baseline-fallback@itembank-v1`, same identity
   `buildBaselineSnapshot` stamps). Otherwise `servedBank: null`.
2. **Placement item.** An item of that version that a snapshot may score
   as a placement (`servesAsScoredAcademicItem`: academic or unrecorded
   measure, content in `en`) and whose subject canonicalizes to a
   `SubjectId`. A Speech or SEL task with its own measure never makes an
   academic subject, and an unknown spelling is never guessed.
3. **Area set.** The five Discovery subjects are always reported, because
   their state is the Discovery coverage the view always reports (Speech is
   `unsupported` / `no_reviewed_speech_tasks` today, and that must stay
   visible). Every other subject is reported when the served bank holds at
   least one placement item for it, or when the governing revision holds a
   placement for it (a measured result is never hidden). Nothing else is
   reported. With `servedBank: null`, only the Discovery subjects and placed
   subjects are reported.
4. **State.**
   - A Discovery subject takes its section's coverage exactly as `discovery`
     reports it: math ← area `math`; reading and writing ← the ELA
     subdomains (never the ELA roll-up, never each other); speech ← `speech`;
     social ← `sel`. `placementSubjectKey` is the placement the projector
     already uses for that section (exact key first, then an alias such as
     `ela` for reading). It is always null for speech and social: an
     academic `speech` / `sel` placement is never a Speech or SEL result.
   - Any other subject with a placement: the placement's own evidence level,
     the same rule as a closed Discovery section (contract §4): `sufficient`,
     `provisional`, `insufficient`; `not_assessed` becomes `insufficient`.
     Reason `placement_evidence`.
   - Any other subject without a placement: `not_started`, reason
     `no_placement_yet`.
5. **Bank reads.** The route asks for the serving version on each request
   (one small query) and reads that version's distinct
   `(subject, measure, content_language)` once per frozen version (frozen
   versions are immutable, so the result is cached in-process by
   `bankId@version`). A failed bank read is logged
   (`family_view_served_bank_unavailable`) and served as `servedBank: null`;
   it never fails the view and never invents subjects.

With the v2 bank, a learner's view reports math, reading, writing, science,
social-studies, speech and social. When an approved 16-subject bank is
served, the same code reports every subject in it, with no code change.

## 4. Validation and errors

- `placementAreasSchema`: strict; subjects unique and in `SUBJECT_IDS` order;
  all five Discovery subjects present; `discoveryArea` and `subdomain` follow
  the subject; a Discovery row's reason is a Discovery coverage reason; an
  out-of-blueprint row is `placement_evidence` (sufficient, provisional or
  insufficient, with a placement key) or `no_placement_yet` (not_started,
  no key); speech and social never carry a key; `servedBank: null` allows no
  `no_placement_yet` row.
- The 2.1 view schema also checks the rows against the rest of the view:
  they must equal `derivePlacementAreas(discovery, academicPlacements, the
  no_placement_yet subjects)`. This means they agree with `discovery`, every
  key names a real placement, and a placed subject is never reported as
  `no_placement_yet`.
- The route validates with the 2.1 schema and serializes through the closed
  response schema extended with `placementAreas`. As today, a projection that
  fails validation is a 500 `family_view_unavailable`. No new error codes.

## 5. Web reader (data layer only; no component changes)

- `parsePlacementAreas` (structural, like `parseDiscoveryCoverage`): an
  unknown subject, a duplicate or a malformed row is dropped with a warning,
  never rendered.
- `placementAreasOf(view)` in the model: the served list for 2.1; the
  derived list (section 1) for 2.0 and 1.0, marked `basis: "derived"`; a 2.1
  view with an unusable list is warned and derived. Subjects not reported
  have no row. FE-S4 renders from this. Native picks it up through the
  shared module.
- `discoveryAreasFor` uses `isFamilyViewVersion2x` for its 2.0 check. No
  existing behaviour changes.

## 6. Tests (each fails before and passes after)

- **Contracts:** the vocabulary (five Discovery subjects; reasons; groups
  cover all 16 subjects once); `derivePlacementAreas` truth table
  (persisted and legacy coverage; reading and writing never borrow from each
  other; `ela` umbrella placement stands for reading only; academic `sel`
  and `speech` placements never give SEL or Speech a key; science placed;
  bank-only subject is `no_placement_yet`; unknown spellings ignored; order);
  `placementAreasSchema` rejections (order, duplicate, missing Discovery
  subject, wrong area, out-of-blueprint reason on a Discovery row and the
  reverse, key on speech, `no_placement_yet` without a bank); the 2.1 view
  schema rejects rows that disagree with `discovery` or the placements, and
  still rejects five Discovery areas; the 2.0 schema is unchanged and still
  rejects a 2.1 payload; `isFamilyViewVersion2x`; regenerated artifacts.
- **assessment-svc, pure:** `placementSubjectsOf` (academic and unrecorded
  items count, SEL-measure items and `es` items do not, snake_case spellings
  canonicalize, unknown subjects dropped); the projector reports the
  expected rows for persisted, legacy and no-placement revisions and for
  `servedBank: null`; the 2.1 golden is the projector's output; stripping
  `placementAreas` gives the 2.0 golden exactly.
- **assessment-svc, Postgres:** `loadServedPlacementBank` over a test-only
  bank id: the approved version wins over a newer pending one in production
  mode, a pending-only bank serves only outside production, per-version
  caching, and the area set follows the served items. The family-view route
  test asserts 2.1, the rows and their agreement with the served bank.
- **Web:** `parsePlacementAreas` and `placementAreasOf` for 2.1, 2.0 and 1.0
  payloads (including a malformed list); the server-wire test reads the 2.1
  golden and proves the current readers give identical output for 2.0 and
  2.1.
- **Commands:** contracts `typecheck`, `test`, `schemas:check`;
  assessment-svc typecheck and the real-Postgres suites with the v2 bank
  imported (as the CI leg does); the web typecheck and the learning-profile
  vitest suites; `node scripts/ci/db-certification.mjs check-manifest`.

## Decisions recorded

1. The contract is versioned as `family-learning-profile/2.1` (additive)
   with an independent `placement-areas/1` rule tag; contracts 1.7.0.
2. The five Discovery subjects are always reported; other subjects are
   reported from the served bank's placement items and the revision's
   placements.
3. The state vocabulary is the existing `CoverageState`; two new reasons are
   added for subjects outside the blueprint only.
4. Groups are a contract constant (no wire field).
5. Web gets a data-layer reader; components, copy and native screens are
   FE-S4.
6. The care-team view keeps four areas.

## Open decisions

1. **Placed subject missing from the served bank.** Default: still reported
   (from its placement). The alternative is the strict reading of the
   prompt: only bank subjects (plus Discovery).
2. **Group membership.** Default as listed in section 2. Science and
   geography could sit under STEM and making; world languages could sit
   under core academics.
3. **Care-team view.** Teachers and therapists still see four areas. A
   follow-up can add the same rows to `RoleScopedPlacementSummary` under its
   allowlist rules.
4. **The dev seed as a served bank.** Default: used outside production when
   no frozen bank exists, because that is what the baseline serves there.
