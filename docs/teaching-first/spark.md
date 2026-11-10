# SPARK science teaching

## Delivery status and scope boundary

All 14 families now have an engine, generator, schema and web + native renderer. “Tested” means package domain coverage plus web/native studio tests (render, guided check, telemetry, native cursor restore); it does **not** mean visual approval. **No SPARK learner journey is delivered yet:** the only server teaching program is Nova 3.NF.A.1 (`packages/lesson-shell/src/teaching/programs/nova-unit-fractions.ts`), so no science objective has a server lesson. SPARK teaching attaches only through the lesson-shell domain hook.

| Family | Kind | Rows mapped | Studio implemented | Tested |
| --- | --- | ---: | --- | --- |
| S01 | `fair_test` | 36 | Yes | Yes |
| S02 | `measurement_lab` | 9 | Yes | Yes |
| S03 | `particle_matter` | 15 | Yes | Yes |
| S04 | `reaction_ledger` | 12 | Yes | Yes |
| S05 | `force_motion` | 13 | Yes | Yes |
| S06 | `energy_bar` | 16 | Yes | Yes |
| S07 | `wave_lab` | 15 | Yes | Yes |
| S08 | `circuit_bench` | 5 | Yes | Yes |
| S09 | `life_process` | 21 | Yes | Yes |
| S10 | `inheritance_lab` | 23 | Yes | Yes |
| S11 | `food_web` | 23 | Yes | Yes |
| S12 | `rock_record` | 16 | Yes | Yes |
| S13 | `sky_model` | 10 | Yes | Yes |
| S14 | `earth_cycle` | 29 | Yes | Yes |
| **Total mapped** | | **243** | **243 implemented rows; 0 pending** | |

Canonical totals: **252 science catalogue rows = 243 mapped + 9 unresolved**. The nine unresolved IDs are `ngss.3-5-ets1-1`, `ngss.hs-ets1-1`, `ngss.hs-ets1-2`, `ngss.hs-ets1-4`, `ngss.k-2-ets1-1`, `ngss.k-2-ets1-2`, `ngss.ms-ets1-1.g6`, `ngss.ms-ets1-3.g6`, and `ngss.ms-ets1-4.g6`. Each carries the exact reason **“engineering design practice outside SPARK families; owner: forge/curriculum review”** and stays explicitly unresolved. No speculative SPARK studio substitutes for those rows.

## Teaching runtime wiring (teaching-runtime/v1)

`SparkStudio` (web) and `SparkStudioNative` render all 14 kinds and call `useTeachingTelemetry()`; payload types come from `@aivo/lesson-shell/client` via the shared hook:

| Learner action | Event |
| --- | --- |
| A model or reteach beat is shown (player view) | `beatViewed({ segmentId, beat, beatId, stage })` (provider debounces per segment and beat) |
| A guided or fresh choice is checked | `guidedAttempt({ segmentId, taskId, pickedCount, correct, hintIndex })` |
| Yes/No on the misconception claim | `misconceptionAnswered({ segmentId, claimId, correct })` |
| Reteach begins | `reteachViewed({ segmentId })` |
| “Skip to my turn” | `skipped({ segmentId, stage: "model" })` |

Without a provider every call is a no-op. Web cursors stay in sessionStorage under `cursorKey`, which `ServerCursorBridge` seeds and syncs. Native implements `TeachingCursorProps`: `initialCursor` restores the same stage and beat (clamped to the beats available; unknown stages start at the first beat; an in-memory cursor for the same `cursorKey` wins), and `onCursorChange` reports later moves, never the mount. Teaching events carry no answers or scores; the guided-check payload is a pick count and a boolean only. Scored-answer collisions still regenerate with another scenario, and generation declines when every scenario collides.

Tests: `SparkTelemetry.test.tsx` (web) and `__tests__/SparkTelemetryNative.test.tsx` (native) loop over all 14 kinds: one event per action, no events and no crash without a provider, plus (native) cursor restore, clamping and reporting.

## Life and Earth/space studios (S09–S14)

`spark-field-kit.ts` is a shared engine kit. Each focus declares a zod inputs schema, at least three named scenarios (optionally grade-band limited), an answer engine, misconception claim evaluator and a counterexample scenario. The state carries `inputs` plus engine-`derived` `{ answer, display }`; the model schema re-derives every state, rejects inputs that fail the focus schema, checks each correct choice against the answer engine, and checks claim truth (all claims are false on their counterexample). Display adds `nodes/links` (pathways, food webs), `grid` (allele squares, trait matrices), `layers` (rock columns), `bodies` (sky models), plus the shared `bars`, `graph`, `arrows`, `ledger`, `givens` and `results`. In guided/fresh task states the renderers hide `results`, `secret` pathway stops, secret allele boxes and “after” bars, so the task cannot be read off the picture.

| Kind | Focuses (engine) |
| --- | --- |
| `life_process` | structure_function, plant_needs (single-need control), body_systems (signal pathway), photosynthesis and respiration (atom ledgers that balance exactly), feedback (set point ± band), life_cycle |
| `inheritance_lab` | punnett (complete dominance, 4-box square), variation (inherited vs acquired from offspring evidence), selection (survival percentages shift shares), gene_expression (template DNA → mRNA → amino acids, point mutation counterexample), ancestry (shared derived traits), artificial_selection |
| `food_web` | mutualism, sampling (prek2: busiest square; otherwise quadrat average × area), removal (first-order effects along eating arrows), adaptation, web (35: who eats; 68+: 10% energy rule), energy_flow, habitat_change, habitat |
| `rock_record` | weathering (prek2 fast/slow; otherwise rate × time), layers (superposition + cross-cutting), topo (contour interval; close lines = steep), plate_motion (cm/yr → km), rock_cycle, resource_formation |
| `sky_model` | moon_phase (Sun–Earth–Moon angle), seasons (tilt, not distance), brightness (inverse square; 912 states the ratio), day_night (rotation), orbit (T² = a³ in AU/years, independent of planet mass), scale |
| `earth_cycle` | reservoirs (water path or store budget), weather_vs_climate (weekly tally or week vs 30-year average), hazard (decade trend), energy_balance, carbon_ledger (signed flows), human_impact (runoff by land use) |

Rows carry their catalogue labels, which contextualize the construct, hints and key why, so copy reuse stays within three topic rows. Label review changed three mappings: `ngss.1-ls3-1` → `variation` (a Punnett square is above grade 1), `ngss.3-ls1-1` → new `life_cycle` focus, and `ngss.4-ess2-1` (“Weathering and erosion”) → S12 `rock_record` weathering, which moves S12 to 16 rows and S14 to 29. Other S09–S14 rows keep their focus even where the catalogue label is broader (for example `ngss.4-ess3-1` energy resources → energy_balance; `ngss.3-ls2-1` and `ngss.hs-ls2-8` groups → removal); a per-row S09–S14 label review like Batches 4–5 is still open for curriculum review. Package tests: `tests/domains/spark-field.test.ts` plus the existing coverage, copy-lint, copy-reuse and dump suites, which now include all 243 mapped rows.

### Verified universe accounting

The crosswalk carries each catalogue row’s `universeRefs` unchanged as `universeIds`, including empty arrays and repeated references across grade-specific catalogue rows. Verification uses `packages/skill-graphs/data/catalogue.generated.json`, `packages/skill-graphs/data/k12-universe/science.json`, and the package coverage test:

- 249 carried references resolve to **242 distinct science universe IDs**; all references exist in the science universe.
- The proposed science universe contains **257 entries**. **15 entries are not referenced by any science catalogue row**: 13 proposed AIVO PreK entries plus `u.science.ngss.hs-ets1-2` and `u.science.ngss.hs-ets1-3`.
- **3 catalogue skills have no `universeRefs`**: `ngss.hs-ets1-2`, `ngss.hs-ets1-3`, and `prek.science.observe`. Their crosswalk arrays remain empty; references are not invented from similar names.
- These are separate accounting gaps, not extra unresolved SPARK rows. Reconciliation belongs to **forge/curriculum review** and the catalogue/universe owners; the proposed universe is not a claim of approved curriculum completeness.

### Open scope, dependencies and owners

Open scope: curriculum/content QA, including the per-row S09–S14 label review; the nine unresolved engineering rows; universe reconciliation; visual review; and a server lesson per science objective before any SPARK journey counts as delivered.

Still open on the backend — **owner: Claude backend** (see `docs/learning-experience/teaching-runtime-v1.md`):

| Dependency | Status |
| --- | --- |
| Picture variants beyond Nova's four | Server vocabulary is `plain`, `train_cargo`, `orange`, `apple` and only Nova lessons offer a picture; SPARK ships a plain theme only. |
| Web in-process prepare parity | The web prepare computes no starting picture or `resumeOutcome`; only its event route matches learning-svc. |
| Reviewer queues for teaching content | No queue or approval status for generated teaching, the unresolved rows or content QA. |
| Invalidating stale evidence when content changes | Saved cursors and teaching-assistance counts are not invalidated when a segment's content or version changes. |

Delivered by the backend and now used by the studios: durable cursor (`teaching_cursor`), unscored assistance ledger events, and the evidence boundary (teaching events never score).

Shared-file requests, not implemented here:

- **Mobile test/config owner:** add `src/components/teaching/domains/**/*.test.tsx` to the default `testMatch` in `apps/mobile/jest.config.cjs`. Until then the native SPARK tests need the explicit command below.
- **Shared package owner:** an optional SPARK client barrel (`@aivo/lesson-shell/client`) would let app tests import generators without relative `packages/lesson-shell/src` paths. Production app code doesn't need it (studios type state structurally), and the entry-points guard skips test files.

**UI is not visually verified at 390px**, on web or native. Render/guided tests do not substitute for screenshots or device/browser layout review; visual sign-off remains with **frontend QA**.

### Final copy audit

S07/S08 claims are constrained by exported focus→allowed-claims tables and schema checks, with same-focus counterexamples and named (not numbered) scenarios. Steady-flux induction explicitly states no induced voltage or current while preserving the stationary magnet’s own field. Other-family zero-case review covered tied data, neutral buoyancy/charge, balanced forces/rest, zero energy/temperature change, equal-temperature mixing/conduction and zero reaction rates. Corrections also remove “four times, not twice” at zero kinetic energy, “not 0 J” for zero heating, transfer language for equal-temperature water, weaker-force language at unchanged magnet separation, ongoing-process language at zero reaction rates, and faster-language for tied completion times.

`spark-schema.ts` owns the data-only contract. State facts, task answers and claim truth are rechecked against the deterministic engine. Wrong options require example-specific feedback; correct options have none. Participation never creates score or mastery evidence.

S01 (`fair_test`) provides notebook observations/inferences, controlled two-setup comparisons, repeated trials, one-decimal means, ranges, conservative conclusions, claim evidence, and threshold-based design comparisons. Overlapping trial spread remains inconclusive. Authored data are simulated, never observations attributed to the learner. Physical scenarios are virtual. Questions focus uses a measurable-question task; age bands control narration and chrome. Choice positions hash the segment and task identifiers, and feedback explains each misconception separately.

S02 (`measurement_lab`) provides virtual rulers (including equal cubes and millimeters), cylinders, thermometers, balances, spring scales and stopwatches. Tick values, display precision, ruler offsets, means, ranges, median-absolute-deviation outliers and dimensional metric conversions are engine checked. Missing readings are not zero; unusual readings are flagged, not silently deleted. Tables, mean bars, conversion and tool-selection views share the same unscored stage flow. Both clients draw the supplied engine-derived ticks without importing a solver.

S03 (`particle_matter`) provides observable sorting for young learners, phase boundaries at standard pressure, fixed-size particle models, exact decimal closed-container mass totals, density and water buoyancy (including equality), atomic charge/mass numbers for elements 1–20, and reference-property matching. Heated counterexamples preserve particle count and size; diagrams are explicitly not to scale. Synthetic-material samples distinguish observed properties from manufacturing origin.

S04 (`reaction_ledger`) parses element subscripts and parenthesized groups, checks coefficient-weighted atom totals, separates retained and escaped mass, labels observations versus inferences, estimates net bond energy, compares controlled rate records, and tracks dynamic equilibrium. Nuclear ledgers include alpha, beta-minus and net proton-chain fusion with emitted-particle charge and mass numbers. Nuclear mass number is not exact rest mass; average bond energies are not exact laboratory enthalpies. Every reaction and activity is simulated, never a home procedure.

Misconception generation favors demonstrated counterexamples; copy lint requires at least 80% false claims per implemented kind and an explicit limit for any true boundary case. Factor labels carry authored noun phrases for use inside sentences.

`spark-topic-map.ts` includes all 252 science catalogue skills, canonical/universe identifiers, grades, subdomains and concrete specifications. Nine engineering practices remain unresolved for Forge/curriculum review. All 14 families generate; `PENDING_KINDS` is empty. Unresolved topics retain authored teaching unchanged.

Attachment selects the first eligible learn/teach step, preserves existing teaching, excludes adaptive/reteach IDs, and resolves canonical or universe IDs. The structured-science hook currently returns null because templates carry no supported structured science specification. Scored answer collisions select alternate scenarios; exhaustion returns the unchanged lesson.

Both studios follow model → guided → misconception → alternate-representation reteach → fresh → done. Only Done acknowledges the step. Both retain cursor state, provide static views and captions, display wrong-choice feedback, and offer a plain version when an interest theme exists. Native is manual-paced; web disables replay/play under reduced motion. Tables and stacked cards require neither dragging nor color discrimination.

Run `SPARK_DUMP=1 pnpm exec vitest run tests/domains` in `packages/lesson-shell` to write every topic's full script or explicit unresolved status to `~/spark-work/spark-scripts-dump.txt`. Native tests require `npx jest --config jest.config.cjs --testMatch '<rootDir>/src/components/teaching/domains/spark/**/*.test.tsx'` in `apps/mobile`.

The public TypeScript `TeachingSegment` union still names math models only. Studios use local structural display types and never import a solver. Runtime schema registration validates science segments. Native default test discovery is requested separately, without shared-file edits.

## Force and energy studios

S05 (`force_motion`) combines signed two-dimensional forces, mass and acceleration, balanced rest/coasting, cumulative distance–time slopes, signed one-dimensional sticking collisions, inverse-square gravity and magnet polarity/distance comparisons. Momentum uses reduced integer fractions internally and rounds the final velocity only for display. Force-arrow endpoints, heads and graph coordinates come from the engine. No-air falling comparisons use the same near-Earth gravitational field. Young learners compare harder/gentler pushes and side pushes without formal calculation vocabulary.

S06 (`energy_bar`) accounts for all eight named stores inside a stated boundary and transfers to the surroundings. It derives ½mv², mgh with 9.8 N/kg, useful/input efficiency, liquid-water Q=mcΔT with c=4.18 J/g°C, temperature rise, insulated mass-weighted mixing and hot-to-cold conduction. Bar geometry comes from the engine; every generated account reconciles exactly across the stated boundary. Heating/mixing exclude phase change and container heat capacity. Equal temperatures mean no **net** thermal transfer, not zero microscopic energy. Young learners compare sunlight, rubbing and faster motion with word-level copy.

All eight registered kinds generate demonstrated false misconception claims. Dump-wide copy lint limits each hint/construct/why to three distinct topic rows, counts repeated uses within one topic once, and rejects the banned generic language. Earlier-family copy uses catalogue teaching goals so a repeated scientific principle remains tied to a specific learning objective. Formula-display tokens are generated alongside parsed element counts; both renderers format numeric tokens as subscripts without importing chemistry solvers.

## Batch 4 S03/S04 skill-label review

All 27 rows were checked against their catalogue labels. “Changed” includes a corrected scenario without a focus change. Molecule and extended-structure rows now expose distinct counting views, not phase-change diagrams. New study families each have three records; the nuclear family also includes neutron-induced U-235 fission with both fragments and all emitted neutrons.

| Skill | Catalogue label | Focus | Review |
| --- | --- | --- | --- |
| `ngss.2-ps1-1` | Describe and classify materials by properties | `properties` | Retained: representation fits the named idea |
| `ngss.2-ps1-2` | Pick the right material for a job | `material_job` | Changed |
| `ngss.2-ps1-3` | Take small pieces and build something new | `conservation` | Retained: representation fits the named idea |
| `ngss.2-ps1-4` | Reversible vs. irreversible change | `reversible` | Changed |
| `ngss.5-ps1-1` | Particle model of matter | `particle_model` | Retained: representation fits the named idea |
| `ngss.5-ps1-2` | Weight doesn't vanish | `conservation` | Retained: representation fits the named idea |
| `ngss.5-ps1-3` | Identify the mystery material | `properties` | Retained: representation fits the named idea |
| `ngss.5-ps1-4` | Did mixing make something new? | `evidence` | Retained: representation fits the named idea |
| `ngss.hs-ess1-1` | Develop a model of the Sun's energy from fusion | `nuclear` | Changed |
| `ngss.hs-ess1-3` | Trace where elements in stars come from | `nuclear` | Retained: representation fits the named idea |
| `ngss.hs-ps1-1` | Use the periodic table to predict properties | `valence` | Changed |
| `ngss.hs-ps1-1.valence` | Use outer electrons to explain a table pattern | `valence` | Changed |
| `ngss.hs-ps1-2` | Use electron patterns to explain reaction products | `electron_products` | Changed |
| `ngss.hs-ps1-3` | Infer attraction from a bulk property | `attraction` | Changed |
| `ngss.hs-ps1-4` | Keep an energy ledger for bonds | `bond_energy` | Retained: representation fits the named idea |
| `ngss.hs-ps1-5` | Connect collision conditions to reaction rate | `rate` | Retained: representation fits the named idea |
| `ngss.hs-ps1-6` | Shift a reaction mixture toward more product | `equilibrium` | Retained: representation fits the named idea |
| `ngss.hs-ps1-7` | Use mathematical representations to show conservation of mass | `balance` | Retained: representation fits the named idea |
| `ngss.hs-ps1-8` | Model fission, fusion, and radioactive decay | `nuclear` | Changed |
| `ngss.hs-ps2-6` | Explain a material's design from its particles | `material_design` | Changed |
| `ngss.ms-ps1-1.g6` | Molecular models of substances | `molecule` | Changed |
| `ngss.ms-ps1-1.g6.extended` | Model extended structures | `extended_structure` | Changed |
| `ngss.ms-ps1-2.g6` | Reaction or not? Check the properties | `evidence` | Retained: representation fits the named idea |
| `ngss.ms-ps1-3.g6` | From nature to synthetic | `synthetic_materials` | Retained: representation fits the named idea |
| `ngss.ms-ps1-4.g6` | Particles, heat, and states of matter | `particle_model` | Retained: representation fits the named idea |
| `ngss.ms-ps1-5.g6` | Atoms in, atoms out | `balance` | Retained: representation fits the named idea |
| `ngss.ms-ps1-6.g6` | Design with chemistry's heat | `bond_energy` | Retained: representation fits the named idea |

## Wave and circuit studios

S07 (`wave_lab`) derives speed and period with exact rational display rounding, samples spatial waveforms and time-based speaker comparisons, separates frequency/pitch from amplitude/loudness, and models transmission, absorption, scattering and reflection. Reflection angles are measured from the normal. Digital receivers threshold each noisy level and count actual bit mismatches. Sound uses 343/1480/5960 m/s for air/water/steel, with no propagation in vacuum. Early-primary focuses use vibrating drum skins, source–object–eye paths, shadows and a shared flash code. High-school extensions distinguish interference and discrete photon evidence and compare absorbed photon energies at matched photon counts.

S08 (`circuit_bench`) derives series/parallel load resistance, closed paths, source and per-path currents, lit bulbs and VI power. An open branch does not disable other parallel paths. Ideal shorts have no finite ideal source current; the virtual simulator blocks them, with zero load-path currents rather than an invented resistance or current. Sources and induced voltages are limited to 12 V. Current/voltage/resistance remain distinct; a complete outward and return path is necessary. Electromagnet rankings compare exact turns-times-current with matched geometry; iron strengthens an otherwise matched energized coil, but unequal cores and unequal ampere-turns require more data rather than an arbitrary iron multiplier. Zero-current coils have equal zero modeled strength. Signed flux changes induce opposing currents and fields; steady flux does not sustain induced current. These are virtual records only, never building procedures.

Both clients render engine-supplied waveform samples, ray coordinates and circuit layouts, with current labels and equivalent accessible records. Guided circuit tasks hide computed currents and results. Chrome is translated in all 20 locale files. Physics scenarios have explicit sentence subjects; titles remain headings. Grade 3–5 force records omit numerical acceleration, and their energy copy avoids advanced equations. Copy lint covers tuple-like captions, lowercase title insertion, grade-band exclusions and single-sentence misconception explanations.

## Batch 5 S07/S08 skill-label review

All 20 rows were checked against the catalogue labels. “Changed” includes scenario-only changes. The field/induction and light-model extensions are necessary to fit the actual mapped skills instead of routing every row into a generic pole or material task.

| Skill | Catalogue label | Focus / scenario | Review |
| --- | --- | --- | --- |
| `ngss.1-ps4-1` | Vibrations make sound | `vibration` / vibrating model drum | Changed |
| `ngss.1-ps4-2` | Light is needed to see objects | `visibility` / lit block and eye | Changed |
| `ngss.1-ps4-3` | Light passes through, around, or off materials | `material` / transparent sheet | Retained |
| `ngss.1-ps4-4` | Communicate over a distance with light or sound | `communication` / shared flash code | Changed |
| `ngss.3-ps2-3` | Ask how magnets and static act at a distance | `magnetism` / facing poles across a gap | Retained |
| `ngss.3-ps2-4` | A problem magnets could solve | `magnetism` / magnetic door latch | Changed scenario |
| `ngss.4-ps4-1` | Model a wave | `wave` / amplitude and spatial pattern | Retained |
| `ngss.4-ps4-2` | How light lets us see | `visibility` / source–block–sheet–eye | Changed |
| `ngss.4-ps4-3` | Send a message in code | `digital` / optical receiver | Retained |
| `ngss.hs-ps2-5` | Make a field with a current and a current with a changing field | `induction` / changing flux and opposing current field | Changed |
| `ngss.hs-ps4-1` | Apply the wave equation to mechanical and electromagnetic waves | `wave` / wavelength and frequency | Retained |
| `ngss.hs-ps4-2` | Test what a digital signal preserves | `digital` / threshold recovery | Retained |
| `ngss.hs-ps4-3` | Choose a wave or photon model for a result | `spectrum` / interference and discrete events | Changed |
| `ngss.hs-ps4-4` | Check a claim about absorbed radiation | `radiation` / matched absorbed-photon counts | Changed |
| `ngss.hs-ps4-5` | Trace what a wave-based device sends and receives | `digital` / LED and optical detector | Changed |
| `ngss.ms-ps2-3.g6` | What strengthens electric and magnetic forces? | `electromagnet` / current, turns and core | Changed |
| `ngss.ms-ps2-5.g6` | Force fields are real | `field` / interaction across a gap | Changed |
| `ngss.ms-ps4-1.g6` | Wave math | `wave` / wavelength and frequency | Retained |
| `ngss.ms-ps4-2.g6` | Reflect, absorb, or pass through | `material` / transparent sheet | Retained |
| `ngss.ms-ps4-3.g6` | Why digital signals travel well | `digital` / threshold recovery | Retained |
