# Atlas teaching-first geography

## Delivered scope and evidence

Atlas is a deterministic, unscored teaching layer, not a completed geography
authoring system or a claim of curriculum approval. It supplies worked beats,
captions, a key-beat explanation, guided choices, a named misconception, an
alternate representation, a fresh task and acknowledgement. All **256 canonical
geography catalogue rows are mapped; zero are unresolved** in the resolved
crosswalk. This does not close the packet's broader workspace/backend scope.

Source: `packages/lesson-shell/src/teaching/domains/atlas-topic-map.ts`, exported
`ATLAS_TOPIC_MAP`. Counts below use the **resolved authored specification's family**,
not the raw catalogue seed assignments or earlier batch-report counts.

In the table, kind names omit the `atlas_` prefix. P means package generation and
renderability coverage for every row. W/N means representative web/native **kind**
fixtures and teaching-flow tests, not exhaustive client execution of every row,
focus, grade, family, locale, access profile or device.

| Family | Rows mapped | Kinds used | Studio implemented web / native | Tested |
| --- | ---: | --- | --- | --- |
| ATL-01 Spatial language, maps, location, scale, cartography | 31 | data_layers, grid_map, lat_long, place_sort | Yes / Yes | P: 31 rows; W/N: kind fixtures |
| ATL-02 Navigation, routes, transport | 13 | grid_map, lat_long, place_sort, route | Yes / Yes | P: 13 rows; W/N: kind fixtures |
| ATL-03 Landforms and Earth processes | 11 | elevation, flow_chain, lat_long, place_sort | Yes / Yes | P: 11 rows; W/N: kind fixtures |
| ATL-04 Weather and climate | 14 | climate_chart, flow_chain, place_sort | Yes / Yes | P: 14 rows; W/N: kind fixtures |
| ATL-05 Water, rivers, oceans, watersheds | 12 | elevation, flow_chain, place_sort | Yes / Yes | P: 12 rows; W/N: kind fixtures |
| ATL-06 Biomes, ecosystems, biodiversity, land use | 15 | climate_chart, data_layers, flow_chain, place_sort | Yes / Yes | P: 15 rows; W/N: kind fixtures |
| ATL-07 Population, settlement, migration, urbanization | 28 | decision_matrix, flow_chain, place_sort, population | Yes / Yes | P: 28 rows; W/N: kind fixtures |
| ATL-08 Resources, production, economic networks | 15 | flow_chain, place_sort | Yes / Yes | P: 15 rows; W/N: kind fixtures |
| ATL-09 Regions, culture, territory, political geography | 42 | place_sort, region_compare, route | Yes / Yes | P: 42 rows; W/N: kind fixtures |
| ATL-10 Inquiry, fieldwork, GIS, remote sensing | 42 | data_layers, decision_matrix, grid_map, place_sort | Yes / Yes | P: 42 rows; W/N: kind fixtures |
| ATL-11 Hazards, resilience, sustainability, decisions | 33 | decision_matrix, flow_chain, place_sort | Yes / Yes | P: 33 rows; W/N: kind fixtures |
| **Total** | **256** | **11 kinds** | **11 / 11 kinds** | See limits above |

### Kinds and implemented workspace modes

Both studios consume package-validated `state.presentation`: marks, rows, columns,
steps, layer labels, cards, bins and the schematic flag. They do not calculate
geographic answers, classifications, distances or rankings. Package schemas check
derived presentation/input labels against the engines; `presentation.result` is
not displayed as a pre-selection answer. Local structural client types avoid
unsupported deep package imports.

| Kind | Implemented teaching workspace |
| --- | --- |
| `atlas_grid_map` | Lettered/numbered grid, symbol key, rotated north arrow, relevant scale; positions, references, directions, mental-map clues and exact 2D range-circle demonstrations |
| `atlas_route` | Labelled node/link network, landmark turns, path lengths/times/access markers where appropriate, connectivity; early routes use step-count givens, not km/min/access jargon |
| `atlas_lat_long` | Graticule, equator and prime meridian, public places, hemispheres/extents, coordinate routes and boundary corridors; world rendering is explicitly schematic |
| `atlas_climate_chart` | Twelve monthly precipitation bars and temperature line, monthly/annual comparisons, weather versus climate, latitude and biome examples |
| `atlas_elevation` | Height grid or supplied profile, contour values, downhill arrows/steps, climb, gradients and named-route comparisons |
| `atlas_data_layers` | Small cell-grid layers with visibility toggles, buffer ring, overlay, classes, density, missing values, joins and before/after land-cover records |
| `atlas_population` | Supplied population zones, age-group/pyramid values or time series, growth, urban share and demographic interpretation |
| `atlas_flow_chain` | Directed process/dependency graph, signed feedback links, disruption, loops and downstream traces |
| `atlas_region_compare` | Regional attribute matrix and member values, contrasting claims, overlapping membership and dated boundary changes |
| `atlas_decision_matrix` | Supplied criteria, weights, reversed costs, option ratings, stakeholder comparisons and classroom risk index |
| `atlas_place_sort` | Evidence cards and category bins or ordered slots; accessible tap/keyboard movement on web and tap movement on native; no drag required or move scoring |

Every scene has a text/table equivalent. Reteach respects `state.view` (`map`,
`table`, `steps`). Wide tables scroll inside their own container. Controls support
large text; native actions have at least 44-point targets. Reduced-motion handling,
replay/back/next, all-steps, feedback, fresh tasks and unscored completion are
covered by component tests. Native is learner-paced, without automatic animation.
Route lists omit grid references because the route scene has no lettered grid.

## Crosswalk and attachment

- Catalogue authority: `packages/skill-graphs/data/catalogue.generated.json`;
  universe: `packages/skill-graphs/data/k12-universe/geography.json`.
- `atlas-topic-map.ts` retains catalogue IDs and `universeRefs`. Its exported map
  overlays `ATLAS_AUTHORED_TOPICS` from `atlas-authored-topics.ts` and the family,
  evidence-case, semantic-audit and topic-spec builder modules. An authored spec
  supplies kind, focus, family and scenario; catalogue grade is applied afterward.
  Raw seed rows marked unresolved are not the exported resolved result.
- `resolveAtlasTopic(ids)` checks candidate IDs in order, matching a canonical
  skill ID or a row's universe reference, and returns a mapped row. It does not
  infer a missing binding from a similar title.
- `attachAtlasTeachingSegments` in `atlas.ts` accepts Atlas lessons only. It uses
  a valid structured scene/visual spec first, then graph skill IDs/skill code.
  It attaches to the eligible learn/teach step, avoids exposing scored-answer
  tokens and leaves existing authored fallback content intact if generation fails.
- The teaching domain registry supplies runtime schemas/attachment. Web and mobile
  domain registries each register all eleven kinds; no shared entry point was
  edited to make the studios work.

## Telemetry and resume

Both Atlas studios use the shared teaching telemetry hook for all eleven kinds:
model/reteach beat views (including Show all steps), each guided choice check,
misconception answers, entering reteach, and Skip to my turn. Guided attempts
include attempt count, correctness and the number of hints displayed. Fresh
choices are teaching participation, not guided-attempt events or scored evidence.
Calls without a provider are no-ops. Beat indices use model beats followed by
reteach beats so the provider's segment/beat deduplication does not hide reteach.

Web retains its sessionStorage stage/beat cursor and the enclosing server cursor
bridge. Native now accepts TeachingCursorProps: a matching in-process cursor
takes precedence, otherwise initialCursor restores a validated stage and a
clamped beat; onCursorChange reports the initial and subsequent stage/beat.
Atlas has no generated picture variants, and native server resume uses plain.
This does not add persistence for scene edits or turn teaching into scored credit.

## Server lessons and learner journeys

Server content exists, but studio coverage is not delivery of every objective.
The registered tutor-svc pack (`src/content-packs/index.ts` → `atlasStarterPack`
in `atlas.pack.ts`, pack `atlas-geography-k2-starter`) contains authored
activities for `ncge.k2.S1.1`, `S2.1`, `S3.1`, `S4.1`, and `S10.1`:
map reading, familiar-place maps/routes, globe/continents, natural versus
human-made features, and homes/meals across cultures. These authored starter
journeys have server content; this is not a claim that all eleven new studio
kinds have a delivered server lesson or that a production learner run was verified.

The broader Atlas objective journeys (latitude/longitude, climate, elevation,
data layers, population, flow chains, region comparisons and decision matrices)
remain **pending** server lessons for their specific objectives. Generated topic
fixtures and catalogue mappings alone do not mark them delivered. The documented
server-realized teaching-program example is Nova 3.NF.A.1
(`docs/learning-experience/teaching-runtime-v1.md` and learning-svc's
`teaching-program-prepare.integration.test.ts`), not an Atlas teaching program.
The server template registry also registers `ATLAS_TEMPLATES`
(`packages/lesson-shell/src/templates/atlas.ts`): delivered server-lesson
objectives are naming continents/oceans (`atlas.continents-and-oceans.v1`)
and matching East African places to clues (`atlas.match-place-to-clue.v1`),
both bound to `ncge.std1.elem`. These are existing lessons, not proof of
an Atlas server-realized teaching program or a verified production run.
No end-to-end Atlas teaching-program journey is marked delivered here.

## Open on backend (owner: Claude backend)

- Picture variants beyond Nova's four (`plain | train_cargo | orange | apple`).
- Web in-process prepare parity with learning-svc.
- Reviewer queues for teaching content, with qualified review decisions.
- Invalidating stale evidence when content, rubrics or scenarios change.

## Personalization and safety

- Plain is the default. Both studios can display explicit segment-provided interest
  variants; selecting one changes supplied beats, not the mathematical/geographic
  truth or scoring. An interest slug does not silently select a theme. Current Atlas
  generation does **not** author interest variants; the optional rendering path is
  tested with a variant fixture. Further reviewed themed content remains work.
- Local neighbourhood, school, home and community examples are fictional. Never
  read or infer the learner's own location. Required public geography uses real
  continents, oceans, reference lines and approximate well-known city coordinates.
- Boundary examples use dated fictional cases; any real contested boundary must
  be dated and labelled disputed, without endorsing a side. The existing comparison
  cases are not a live geopolitical boundary service.
- `H × E × V` is a supplied **classroom comparison index**, not a disaster
  prediction, probability, personal safety instruction or forecast of losses.
- The exact 2D range-circle exercise is a classroom model, not real GPS positioning;
  real GPS also estimates height and receiver clock offset using more signals.
- Watching, guided choices, sorting and acknowledgement are teaching participation,
  not scored independent evidence or mastery. Scored tasks require separate
  qualified server-side paths.

## Open scope: packet workspace comparison

Reference: the bundle's `Tutor_Frontend_Prompts/05_ATLAS_Devin_Frontend.txt`,
**WORKSPACE/TOOL MODES** under each family. Each row below accounts for all five
listed packet modes. A worked display of supplied data is not an editable builder,
simulation, inquiry workflow, portfolio or publication service. Availability of a
kind in another family does not prove that family's requested tool is delivered.

| Family | Packet modes compared with what exists | Still open |
| --- | --- | --- |
| ATL-01 | Accessible map/globe: schematic/grid with equivalent text; symbol/key builder: key viewer only; coordinate grid: worked; scale/distance tools: supplied calculations; projection/thematic comparison: worked examples | Symbol/key authoring, editable map/globe and measurement tools, interactive projection/thematic design and export |
| ATL-02 | Fictional route planner: supplied routes; landmark/direction sequence: worked; distance/time calculator: supplied totals; accessible transport-network model: supplied constraints; constraint table: worked | Learner-authored routes, editable networks, arbitrary calculator inputs, multimodal/access planning and saved route artifacts |
| ATL-03 | Landform/cross-section viewer: cards and height/profile subset; erosion/deposition sandbox: explanatory examples only; aerial time series: absent; topographic profile: supplied; process/cause diagram: worked | Manipulable landforms/cross-sections, erosion sandbox, time-series aerial imagery, profile drawing/editing and process experiments |
| ATL-04 | Weather log: record-reading cards, not entry; climate graph builder: chart viewer; global climate layers: no global raster workspace; scenario/feedback model: fixed diagrams; adaptation tradeoff board: supplied cases | Observation logging, graph authoring, global layer exploration, adjustable climate scenarios and editable adaptation plans |
| ATL-05 | Watershed/flow model: supplied heights and paths; river/ocean layers: categorical/process subset; water-budget calculator: no dedicated tool; pollution pathways: directed examples; stakeholder board: supplied evidence | Editable hydrology/ocean layers, water-budget calculator, dynamic pollution/flow simulation and authored stakeholder decisions |
| ATL-06 | Biome/habitat map: cards/climate interpretation subset; food-web/human–environment model: directed examples; land-cover images: cell records, not imagery; biodiversity viewer: evidence subset; land-use studio: supplied cases | Navigable biome/habitat atlas, interactive ecosystem experiments, land-cover image comparison, biodiversity dataset explorer and editable land-use plans |
| ATL-07 | Population/demographic tools: chart/zone viewer; settlement sandbox: absent; migration story/map: supplied cases, not authored map comparison; service-access model: fixed dependencies; urban tradeoff board: supplied ratings | Settlement design, editable migration maps/stories, spatial service-access experiments and authored urban plans |
| ATL-08 | Product journey: process graph, not geospatial map; resource/energy layers: evidence cards; transport model: fixed supply links; indicator chart: records/cards; resource decision matrix: no dedicated family workspace | Spatial product journeys, resource/energy layer exploration, transport optimization, interactive indicator chart and editable resource decision matrix |
| ATL-09 | Region exploration atlas: supplied regional records; boundary/naming selector: before/after comparison only; place/source portfolio: absent; regional matrix: worked; political evidence board: supplied cards | Browsable regional atlas, selectable dated naming/boundary layers, source portfolio, authored comparative matrices and political-geography evidence board |
| ATL-10 | Inquiry planner: sequence cards, not planner; provided-data/supervised fieldwork log: absent; GIS workspace: small supplied cells/tables with toggles; remote-sensing slider: absent; map/chart/report publication: absent | Inquiry planning, fieldwork logging, learner geometry/annotations, full GIS editing, remote-sensing time slider and publication studio |
| ATL-11 | Historical hazard/exposure map: no dedicated geospatial historical layers; resilience sandbox: absent; scenario/tradeoff table: worked; stakeholder board: supplied viewpoints; proposal builder: absent | Historical hazard mapping, resilience simulation/planning, editable stakeholder/tradeoff boards and evidence-based proposal authoring |

**Artifact persistence is open across all families.** Learner geometry, annotations
and sort placements are not durable server artifacts; sort placements are local
component state. Current teaching cursor maps are process-memory resume aids, not
cross-device/server persistence.

### Review, binding and verification limits

- **No native visual/device verification** has been done. Mocked native component
  tests do not establish on-device SVG, screen-reader, font scaling or 390-point
  layout qualification.
- **Authenticated learner-shell end-to-end testing has not been run.** Prior web
  isolated-studio screenshots are not authenticated runtime evidence. Full
  program/lesson/evidence/report/next-action paths remain unqualified here.
- The bundle's `Canonical_Skill_Work_Order.csv` has 256 geography rows whose
  `reviewedFamilyId` is still **`unverified`**. Our family assignments are proposed
  teaching mappings pending curriculum review, not changes to that review ledger.
- Of 252 geography universe entries, **18 have no catalogue skill binding**. These
  remain open and cannot be counted as taught because a related card focus exists.
- **22 catalogue rows have no `universeRefs`**. They resolve by canonical ID only;
  their missing universe linkage still needs curriculum/engine review. Lists below.
- Translation coverage is UI chrome, not localization of package-authored English
  scenario prose, captions or geographic input labels. Subject-language review,
  all-locale runtime checks, RTL/device checks and translated scenario authoring
  remain open. No human curriculum/translation approval is implied by audit passes.

## Backend dependencies and owners

Owner names refer to the bundle's `Tutor_Backend_Prompts/05_ATLAS_Claude_Backend.txt`
and the shared teaching-engine authority, not an invented parallel backend.

| Dependency | Owner | Required completion |
| --- | --- | --- |
| Server teaching cursor | Teaching engine owner, coordinated with Claude backend ATLAS packet owner | Versioned learner/session/segment cursor, authorized durable resume, stale-segment handling and cross-device conflict rules |
| Teaching participation evidence/events | Teaching engine owner + Claude backend ATLAS packet owner | Idempotent participation/exposure receipts, support/representation context and reports; never infer independent mastery from teaching acknowledgement |
| Artifact persistence | Claude backend ATLAS packet owner + engine artifact/retention owner | Persist learner geometry, annotations and sort placements with provenance, permissions, versioning, retention/deletion and offline/conflict handling |
| Authored-scenario review queues | Claude backend ATLAS packet owner + curriculum review/engine owner | Actual qualified reviewers, source/rubric/scenario versions, auditable queue assignment/decisions, rejected/pending states and evidence invalidation |
| Server-side scoring paths for scored tasks | Claude backend ATLAS packet owner + teaching engine/scoring owner | Authoritative subject-valid scored responses/artifacts, validated rubric/engine paths and independent evidence; client teaching correctness is not that scoring path |

## Shared-file requests (not implemented in this domain change)

1. Export the supported Atlas client contract from `@aivo/lesson-shell/client`
   (`packages/lesson-shell/src/client.ts`); do not require private deep imports.
2. Widen `TeachingSegment.model`'s TypeScript type in
   `packages/lesson-shell/src/teaching-segment.ts` to registered domain models.
   Runtime domain-schema registration currently exceeds that static model union;
   local structural types/casts are the boundary workaround, not the final contract.
3. Include domain-local tests in `apps/mobile/jest.config.cjs`'s components glob.
   Until then, use the explicit Atlas `--testMatch` command below.
4. Add Atlas kinds to `TEACHING_STUDIOS.geography.modelKinds` in
   `packages/lesson-shell/src/teaching-segment.ts`; that metadata array remains empty
   despite the runtime domain registries implementing the studios.
5. Repair the **two pre-existing `tests/entry-points.test.ts` guards**, reproduced
   on `/home/ubuntu/atlas-base`: the exact client/root export partition list omits
   domain registry exports, and the side-effect-free module guard flags
   `src/teaching-generators.ts: registerNovaTeachingAttach(attachNovaTeachingSegments);`.
   Do not hide them or loosen the guards as part of this Atlas documentation change.

## Full gate and reproducible commands

Use Node 24. Mobile is npm-standalone, not a pnpm-filter workspace.

```sh
# Repository root
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/lesson-shell test
pnpm i18n:audit
pnpm i18n:call-sites
git diff --check

# apps/web
pnpm exec vitest run src/components/learner/lesson-shell/teaching
pnpm exec tsc --noEmit

# apps/mobile
npm run test:components -- --runInBand --testMatch '**/components/teaching/domains/atlas/**/*.test.tsx'
npm run typecheck
npm run audit:copy
```

Batch 7 results: lesson-shell build passes; full package suite is **1499 passed,
2 failed** (only the two base guards above; 84 test files). Web teaching folder:
**65 passed** (3 files). Native Atlas: **15 passed**, including all eleven kinds.
Web/native TypeScript and mobile copy audit pass. These are scoped test results,
not subject-review, device or end-to-end qualification.

All 10 web and all 10 mobile catalog files parse with Python `json.loads`; Atlas
has 43 web and 41 mobile string keys per locale. Nine non-English locales have
exact source-key/ICU-placeholder parity and no English-identical Atlas values.
Language-neutral units/notation are not separate Atlas message values. Both the
branch and `/home/ubuntu/atlas-base` return **0 i18n audit findings**; finding
signature difference is **0 new**. The call-site audit reports **0 defects**;
there are **no mobile MISSING_KEY false positives to list** in this run (the
current checker reads the mobile overlay, including its `hideTable` key).
Generated `docs/i18n/*` reports are not part of this delivery.

### Catalogue rows without universe references (22)

```text
ncge.depth.1.s1.symbols
ncge.depth.1.s3.position
ncge.depth.1.s4.community
ncge.depth.2.s1.directions
ncge.depth.2.s12.settlement
ncge.depth.2.s4.compare-places
ncge.k2.s1.1
ncge.k2.s10.1
ncge.k2.s2.1
ncge.k2.s3.1
ncge.k2.s4.1
ncge.std1.elem
ncge.std10.hs
ncge.std11.ms
ncge.std14.ms
ncge.std15.hs
ncge.std18.hs
ncge.std2.hs
ncge.std4.elem
ncge.std5.ms
ncge.std9.elem
prek.geography.place
```

### Universe entries without catalogue skills (18)

```text
u.geography.aivo.environment-society.prek.pick-weather-gear
u.geography.aivo.environment-society.prek.sort-trash-recycle
u.geography.aivo.environment-society.prek.water-class-plant
u.geography.aivo.human-systems.prek.match-helper-workplace
u.geography.aivo.human-systems.prek.pair-people-places
u.geography.aivo.human-systems.prek.pick-job-props
u.geography.aivo.physical-systems.prek.place-animal-habitat
u.geography.aivo.physical-systems.prek.show-todays-weather
u.geography.aivo.physical-systems.prek.sort-weather-pictures
u.geography.aivo.places-regions.prek.choose-place-activity
u.geography.aivo.places-regions.prek.sort-place-photos
u.geography.aivo.places-regions.prek.touch-room-features
u.geography.aivo.uses-of-geography.prek.follow-picture-path
u.geography.aivo.uses-of-geography.prek.pick-best-spot
u.geography.aivo.uses-of-geography.prek.show-story-places
u.geography.aivo.world-in-spatial-terms.prek.go-to-shown-spot
u.geography.aivo.world-in-spatial-terms.prek.match-photo-place
u.geography.aivo.world-in-spatial-terms.prek.place-object-position
```
