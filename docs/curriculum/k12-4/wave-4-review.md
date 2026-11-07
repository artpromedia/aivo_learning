# K12-4 Wave 4 · Grades 6–8 · review notes

Wave 4 adds one lesson pack for each tutor that had no grades 6–8 lessons: 11 slices, 12 packs (sage teaches ELA and writing). With Waves 1–4 combined, the [coverage ledger](coverage-ledger.json) reads 43 of 56 slices covered, including all 14 grades 3–5 and all 14 grades 6–8 slices. Curriculum-owner approval remains required for Wave 4.

All packs are AI-authored. The `sealAuthoredPack` attestation in each file is self-asserted. **The curriculum owner's approval of this branch is the review of record.** CI proves structure only: the publish floor, checksums, phases, functioning levels, skill resolution, and that grades 6, 7, and 8 resolve each pack as a default source.

## How each pack was produced

1. **Authoring.** Each pack is anchored on its reviewed `k12w1-*` / `k12w2-*` graph only. Every activity teaches a skill whose own grade is 6, 7, or 8. `pack-band-groups.test.ts` enforces both rules.
2. **Content QA red-team (§8.2).** A separate reviewer re-derived every answer key, number, and SVG coordinate. They also checked level variants, phase labels, safety, and bias.
3. **Fix round.** Authors fixed every high and medium finding and nearly all low ones. Each pack's `fix(k12-4): address red-team findings in …` commit lists what changed. The red-team found these issues across many packs, and they are fixed everywhere:
   - rubrics scoring follow-up turns that the prompt never asked for;
   - one-word LOW_VERBAL variants on choice items, which cannot be scored;
   - voice answer keys that accepted misconceptions. `voiceMatch` accepts any transcript that contains all the tokens of one alternative, so a bare "fifty" matched "one hundred fifty".

## Packs

| Slice | Tutor | Pack | Graph | Activities | Skills by grade (activities) | Unit |
| --- | --- | --- | --- | --- | --- | --- |
| 12 | nova | `math-6-8-fall-2026` | `k12w1-math-k-8` | 26 | 6: 10 · 7: 8 · 8: 8 | A club's agua fresca stand: ratios and unit rates → proportional relationships and percent → slope and linear models |
| 13 | sage | `ela-6-8-fall-2026` | `k12w1-reading-k-8` | 28 | 6: 15 · 7: 6 · 8: 7 | The Fenwick Street lot: central idea, evidence strength, argument, word meaning, tone, point of view |
| 13 | sage | `writing-6-8-fall-2026` | `k12w1-writing-k-8` | 22 | 6: 7 · 7: 9 · 8: 6 | Argument to the school board on a later first bell: claim, evidence, reasoning, counterclaim, revision |
| 14 | spark | `science-6-8-fall-2026` | `k12w1-science-k-8` | 24 | 6: 11 · 7: 7 · 8: 6 | "The Hot Lot": thermal energy, trials and controls, data and graphs, competing models, design |
| 15 | pixel | `coding-6-8-fall-2026` | `k12w2-coding-k-8` | 25 | 6: 25 | ClubHub sign-up program: decomposition, variables, conditionals, procedures, loops, data, debugging |
| 16 | harmony | `sel-6-8-fall-2026` | `k12w1-sel-k-8` | 25 | 6: 16 · 7: 3 · 8: 6 | A robotics team before a showcase: stress, perspective, raising concerns, online pressure |
| 17 | atlas | `geography-6-8-fall-2026` | `k12w2-geography-k-8` | 27 | 6: 12 · 7: 8 · 8: 7 | Sorrel Valley (fictional) youth planning council: density, choropleths, migration, water, layered maps |
| 18 | cadence | `music-6-8-fall-2026` | `k12w2-music-k-8` | 26 | 6: 10 · 7: 6 · 8: 10 | Scoring a robotics hype video: subdivision, ties, 7/8, variation, expression, hit points |
| 19 | vigor | `pe-health-6-8-fall-2026` | `k12w2-physical-education-k-8` | 24 | 6: 10 · 7: 6 · 8: 8 | "The Move Plan": FITT, 60+ minutes daily, warm-ups, RPE, heat illness, a 4-week plan |
| 20 | muse | `creative-arts-6-8-fall-2026` | `k12w2-art-k-8` | 26 | 6: 7 · 7: 15 · 8: 4 | A creek-cleanup poster: negative space, value, iteration, critique, cropping, artist statement |
| 21 | chrono | `social-studies-6-8-fall-2026` | `k12w1-social-studies-k-8` | 24 | 6: 19 · 7: 2 · 8: 3 | Student speech: Tinker v. Des Moines and later cases, a C3 inquiry ending in civic action |
| 22 | forge | `stem-engineering-6-8-fall-2026` | `k12w2-engineering-k-8` | 26 | 6: 18 · 7: 2 · 8: 6 | A dusk-activated garden path marker: criteria, decision matrix, circuits, meters, sensor trigger |

Several packs exceed the 21–24 activity target because the fix round added teaching before assessment.

Known graph limits:

- Every grades 6–8 skill in `k12w2-coding-k-8` is tagged grade 6.
- The C3 inquiry indicators in `k12w1-social-studies-k-8` are also tagged grade 6.

Those packs therefore lean on grade-6 skills. A graph change would be needed to spread them across grades 7 and 8.

## Reviewer focus by pack

These items need a human judgment that the red-team could not settle.

- **math.** Check the PRE_SYMBOLIC kit (water-only jugs, cups, foam blocks).
- **ela.** All passages are original. The pack is long: 28 activities, with a full article on two SVG pages.
- **writing.**
  - The evidence cards cite AAP 2014 (start at 8:30 a.m. or later), AASM sleep hours by age, and the 2018 Seattle high-school study. Verify each card against its source.
  - The Harbor View survey and schedule are fictional local data.
- **science.**
  - The lab data is invented.
  - The inverse-mass predictions are stated as model predictions with their assumptions.
  - Verify the new lab and chart SVG layouts visually.
- **coding.** Every answer key was traced by hand. The 14+ age rule in the transfer item is invented.
- **sel.**
  - PRE_SYMBOLIC routines never create stress or ignore a communication bid.
  - Photos show objects or settings only, and portfolio photos need family consent.
  - Confirm that policy suits your programs.
- **geography.** Re-check the Japan and Canada density figures (≈325 vs ≈4 per km²) against current data.
- **music.** The SVG notation is hand-drawn. The cymbal is optional, with sensory and safety limits.
- **pe-health.**
  - The heart-rate zones use 220 − age, labelled an estimate, with RPE and the talk test weighted equally.
  - Compare the heat-card emergency band with district policy.
  - The equipment kit needs procurement.
- **creative-arts.** Check that the PRE_SYMBOLIC kit is realistic: A3 boards, value cards, armature cards, and a cool LED lamp.
- **social-studies.**
  - Case facts were checked from memory: dates, ages, vote counts, the suspension count, and the Fortas phrases. Verify them against the opinions.
  - Docs B and D are labelled classroom-created.
- **stem-engineering.**
  - The resistor answers come from a stated club kit (100/150/220/330 Ω).
  - The lux and distance data are invented.
  - Check the electrical-safety content.

## Review checklist (§8.1, per pack)

1. **Standards fidelity.** Activities teach the skills their `skillId` names, at grades 6–8 rigor.
2. **Accuracy.** Every worked example, distractor, and rubric is correct.
3. **Level variants.** Every variant teaches the same objective through adapted means. Facilitator scripts are usable.
4. **Age-appropriateness.** Contexts, names, and reading level fit grades 6–8.
5. **Bias and safety.** No stereotyped contexts. PRE_SYMBOLIC materials are choke-safe and facilitator-mediated.
6. **Spot-teach.** Teach three activities per phase group as a learner would experience them.

Approve a pack only if you would let a learner you know use it tomorrow.

Staging shows these packs only after merge, Build & Publish Artifacts, and Deploy — Staging. Then verify each slice with §8.3: `content.state` should be `available` with a `default:<pack id>` source for a learner at grades 6, 7, and 8.
