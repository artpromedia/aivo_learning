# K12-6 — Kindergarten skill lessons for every tutor (the PreK pattern applied to K)

Branch: `claude/new-session-twf6vb`. Follow-up to the owner-approved PreK program (K12-5): the user asked
"if we have PreK, why not follow the same pattern to build for K". Everything below was regenerated, never
hand-edited; the gates and tests that prove it are listed in §4. **The project owner stated on 2026-11-14 that they had reviewed and approved the generated
kindergarten content**; that statement is recorded as an owner attestation in every generated pack's header and release notes (§5, §6).

## 1. The gap, measured first

| Fact (before) | Value |
|---|---|
| K universe entries complete across every layer | **17 of 356** |
| K entries with no crediting instruction (`binding: none`) | 339 |
| Cause | the 22 hand-authored `*-k-fall-2026` / `*-k2-fall-2026` packs teach a few skills of the old framework graphs (`ccss-math-k`, `ncas-*-k2`, `shape-*`, …); 328 K skills on the reviewed `k12w1-*` / `k12w2-*` K-8 graphs (plus the remaining CCSS-K, NGSS-K2, CASEL-K2 and C3-K2 skills) had no pack that composes a planner loop |
| Items, skill, prerequisites, reviewed layers for K | already complete (v3 reviewed bank; reviewed graphs) — the gap was instruction only |

So, unlike PreK, K needed no new evidence bank: it needed **instruction loops** at every functioning level.

## 2. What was built (same shape as K12-5)

| Piece | Where |
|---|---|
| Authored lesson sources, one lesson per K skill (schema + validator rules in the README) | `scripts/curriculum/k-lessons/<subject>.mjs` (reading and social studies split into parts under `k-lessons/<subject>/`) |
| Generator → one `<subject>-k-lessons-fall-2026` pack per subject; `--validate-source`, `--validate-file`, `--check` (CI drift), `--coverage` | `scripts/curriculum/k12-6-k-lesson-packs.mjs`; root scripts `k12:k-lessons`, `k12:k-lessons:check`, `k12:k-lessons:validate`; CI step "K12-6 generated kindergarten skill-lesson packs fresh" |
| Shared K authoring helpers (`lesson()`, `kChoices`, `kRubric` = accuracy + independence, `kLevelAdaptations`, `sealKLessonPack`) | `packages/content-pack/src/seeds/k-shared.ts` |
| Generated packs (marked GENERATED; do not hand-edit) | `packages/content-pack/src/seeds/*-k-lessons-fall-2026.ts` (16) |
| Registration | `seeds/index.ts`; each tutor's `defaultContentPackRefs` right after its hand-authored K pack; graph refs added where a tutor lacked its K-8 graph (chrono `k12w1-social-studies-k-8`, echo `k12w2-speech-k-8`, forge `k12w2-engineering-k-8`, muse `k12w2-art-k-8`) |
| Contract test | `packages/content-pack/src/__tests__/k12-6-k-lesson-pack.test.ts` — labelled K, teaches only K skills of non-draft declared graphs, all seven phases per skill at all five levels, every scored step keyed, every summative rubric-scored, no speed scoring, owner review attestation (2026-11-14) and the later variant regeneration recorded |

Per skill the generator emits eight activities — instruction (narration, the authored teach script) →
guided practice (tap, keyed, with its one hint) → independent practice (multiple choice, keyed) → match
(keyed pairs) → formative check (multiple choice, keyed) → reteach (narration, the authored slower path) →
transfer (tap, keyed, new setting) → summative (multiple choice, keyed, accuracy + independence rubric) — each
with authored SUPPORTED / LOW_VERBAL / NON_VERBAL prompts and a PRE_SYMBOLIC facilitator script derived from
the lesson's real materials. Everything is read to the child; nothing requires reading; nothing is timed.

Kindergarten is scored (keys and rubrics), unlike the PreK observation ladder; the subject conventions the
briefs carried are kept: Echo never judges how speech sounds and always allows a pass; Lingua claims no
proficiency level (Spanish is the K target language, every word beside its English meaning); Vigor names a
seated or supported route for every movement; Harmony never grades a feeling as wrong; Muse never grades the
artwork.

### Validator rules that mirror the content-pack floor

The source validator rejects what the registry floor and `validateContentPack` would reject later, so authors
see it at authoring time: placeholders; speed wording; length minimums; 2–4 distinct choices with exactly one
key; 3–4 match pairs with distinct lefts and at least two distinct rights; no two tasks in a subject sharing an
identical distractor set (`template_distractors`); independent tasks not printing a sentence-length answer
(`answer_supplied_in_prompt`); no two activities sharing a prompt; the rubric's "not yet" never saying
"wrong" or "fails"; every skill a K skill of the subject in the catalogue.

## 3. Results

| Pack | Skills | Activities | Graphs |
|---|---:|---:|---|
| math-k-lessons-fall-2026 | 23 | 184 | ccss-math-k, k12w1-math-k-8 |
| ela-k-lessons-fall-2026 | 43 | 344 | ccss-ela-k, k12w1-reading-k-8 |
| writing-k-lessons-fall-2026 | 21 | 168 | k12w1-writing-k-8 |
| science-k-lessons-fall-2026 | 15 | 120 | k12w1-science-k-8, ngss-k2-physical-science |
| social-studies-k-lessons-fall-2026 | 76 | 608 | c3-social-studies-k2, k12w1-social-studies-k-8 |
| sel-k-lessons-fall-2026 | 10 | 80 | casel-sel-k2, k12w1-sel-k-8 |
| coding-k-lessons-fall-2026 | 10 | 80 | k12w2-coding-k-8 |
| speech-k-lessons-fall-2026 | 20 | 160 | k12w2-speech-k-8 |
| geography-k-lessons-fall-2026 | 18 | 144 | k12w2-geography-k-8 |
| music-k-lessons-fall-2026 | 16 | 128 | k12w2-music-k-8 |
| pe-health-k-lessons-fall-2026 | 16 | 128 | k12w2-physical-education-k-8 |
| world-languages-k-lessons-fall-2026 | 10 | 80 | k12w2-world-languages-k-8 |
| stem-engineering-k-lessons-fall-2026 | 3 | 24 | k12w2-engineering-k-8 |
| executive-function-k-lessons-fall-2026 | 14 | 112 | k12w2-executive-function-k-8 |
| life-skills-k-lessons-fall-2026 | 19 | 152 | k12w2-life-k-8 |
| creative-arts-k-lessons-fall-2026 | 14 | 112 | k12w2-art-k-8 |
| **total** | **328** | **2,624** | |

| Ledger (regenerated) | Before | After |
|---|---|---|
| K universe entries complete (every layer) | 17 / 356 | **346 / 356** — every subject 100% except coding 13/18 and social studies 75/80 (see §5) |
| Universe coverage, all grades (layered schema v2) | 337 / 4,452 | **663 / 4,452**; scoring = renderer = runtime = instruction |
| K12-5 objective depth | 323 complete / 168 partial / 3,937 mapping-only | **649 complete** / 142 partial / 3,637 mapping-only / 0 gaps |
| Runtime band matrix | K `A/E` for all 14 tutors (unchanged) | unchanged; the exact-K pack set now includes each tutor's lessons pack |

The real planner (`composeLearningPlan`) binds every one of the 328 skills at STANDARD and at every other
declared level of its tutor; the coverage report's instruction layer reads `pack_bound` from the depth
ledger's `boundPackLoops`, never from the pack's existence.

## 4. Evidence

| Check | Result |
|---|---|
| `pnpm k12:k-lessons:validate` (all 16 subjects) / `pnpm k12:k-lessons:check` | 328 lessons valid; packs fresh |
| `@aivo/content-pack` build + vitest | 29 files, **1,172 tests** pass (registry floor: every generated pack clears `validateAuthoredPackFloor`) |
| tutor-svc `tsc --noEmit`; `k12-4-coverage`, `k12-5-prek-binding`, `b02-coverage-matrix`, `pack-band-groups`, `draft-supplements`, `draft-supplement-routes`, `tutor-plan-level-binding`, `tutor-session-route`, `agent-learning-plan`, `agent-session-route`, `prek-probe-observations`, `replan-route`, `tutor-session-phase5` | clean; **331 / 331** |
| `k12:universe:check`, `k12:prek-sheet:check`, `k12:prek-bank:check`, `k12:prek-packs:check`, `k12:k-lessons:check`, `k12:depth:check`, `k12:coverage:check` (ratchet), `k12:crosswalk:check`, `k12:validate`, `k12:quality`, `k12:test`, `curriculum:coverage`, `curriculum:state-claims`, band matrix `--check` | all exit 0 |

Also in this stream (pilot commit `e02d748c`): `ela-2-fall-2026` gained reteach + transfer activities for
`ccss-ela.2.RF.4` so the planner composes the grade-2 fluency loop (`u.reading.ccss.rf-2-4` and `rf-2-4b` are
complete), and `k12-coverage-report.mjs` now lets only the entry's own tutor's templates credit it — the
display-code suffix heuristic had bound Muse's "Expression" arts lesson to the reading skill
`ccss.ela.2.rf.4.expression` and failed its scoring layer.

## 5. Still open (stated, not weakened)

| Gate | State | Next step / owner |
|---|---|---|
| Human read-through of the generated K content | **owner-attested 2026-11-14** — the project owner stated to the release lead that they had reviewed the generated kindergarten content and approved it; the statement is recorded as `owner-attested:2026-11-14` in every pack header and release note. The level-variant prompts were regenerated after that statement (§6) and were not seen by the owner in their regenerated form; each variant now restates the whole base prompt that the review covered. The seal's `reviewerName` is unchanged | early-childhood reviewer: an independent read of the regenerated variants remains worthwhile; a regeneration after a lesson-source edit needs its own read-through |
| 10 K entries still incomplete | their only covering skills are grade-1/2 "depth" skills (`csta.depth.1.*`, `csta.depth.2.*`, `c3.depth.1.*`, `c3.depth.2.*`): `u.coding.csta.1a-ap-11/12/13/15`, `u.coding.csta.1a-ni-04`, `u.social-studies.c3.d2-civ-1-k-2`, `c3.d2-eco-1-k-2`, `c3.d2-geo-1-k-2`, `c3.d2-his-1-k-2`, `c3.d2-his-2-k-2`. Teaching a grade-1 skill inside a K pack would relabel content, so they were left alone | curriculum owner: map these K universe entries to K skills (or add K skills to the C3/CSTA K-2 graphs under their own review) |
| K lessons are a second pack behind the hand-authored K pack | the hand-authored `*-k-fall-2026` pack still leads each tutor's K defaults; the planner falls through to the lessons pack per objective. Nothing was removed | none required; a later consolidation is a curriculum decision |
| Real learner journeys | none executed here (no running services or devices); required before any serving claim | QA + runtime owners |

## 6. Integration on `int/stacks` (2026-11-14)

- **Level-variant prompts regenerated.** The generator built every SUPPORTED / LOW_VERBAL / NON_VERBAL /
  PRE_SYMBOLIC prompt from the first sentence of the base prompt, so 1,509 of the 1,968 keyed activities
  had a variant without its question and all 656 narration variants cut the script to one sentence (the
  lesson shell serves the variant in place of the base prompt). Every variant now restates the whole source
  prompt; generation and two tests fail if a variant loses it. 2,269 activities (9,076 variant strings)
  changed, plus a "?." punctuation fix in 203 guided prompts; ids, keys, rubrics and counts (16 packs,
  328 skills, 2,624 activities) are unchanged. Delta, per-pack counts and samples:
  [k-lessons-k12-6-variant-delta.md](./k-lessons-k12-6-variant-delta.md). These strings differ from anything
  read before the fix, so a later read-through should include them.
- **Owner attestation recorded (2026-11-14).** The project owner told the release lead that they had
  reviewed the generated kindergarten content and approved it, and directed that it land as reviewed and
  learner-available together with the variant fix above. The generator now writes that statement into every
  pack header and release note (`owner-attested:2026-11-14`), and the contract test asserts it. The record
  says what was stated and by whom; it does not claim that the owner read the regenerated variant strings,
  which were produced after the statement.
- **Ledgers regenerated.** With the attestation recorded, the coverage report and the K12-5 objective-depth
  ledger were regenerated on main: depth ledger complete 318 → 649; coverage report 334 → 664 complete
  entries. `k12:coverage:check` and `k12:depth:check` pass.
