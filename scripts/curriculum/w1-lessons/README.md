# Wave 1 Lesson Sources (K12-9: Kindergarten Gap Closure + Grades 1–2)

Authored per-shard lesson sources for the 532 unique skills covering all 534 remaining
Kindergarten (3), Grade 1 (266), and Grade 2 (265) objectives across 15 subjects.

Compiled deterministically by `scripts/curriculum/k12-9-wave1-lesson-packs.mjs` into
33 exact-grade packs (`<slug>-k-gap-fall-2026`, `<slug>-g1-lessons-fall-2026`,
`<slug>-g2-lessons-fall-2026`) under `packages/content-pack/src/seeds/`.

## Commands

```bash
# Check authoring progress across all 17 shards
node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --coverage

# Validate a single shard against all R11–R15 and bank-hygiene rules
node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --validate-source <shard>

# Compile all authored shards into ContentPack seed modules
node scripts/curriculum/k12-9-wave1-lesson-packs.mjs

# Drift gate (CI)
node scripts/curriculum/k12-9-wave1-lesson-packs.mjs --check
```

## Redteam-Hardened Quality Invariants (R11–R15)

- **R11 (Independent Assessment)**: Zero answer-revealing labels, zero trailing ellipsis
  truncations, unique distractor sets per pack, balanced key rotation across `0/1/2`, and
  independent tasks never printing >=3-word answers verbatim.
- **R12 (Construct Honesty)**: Performance/writing/speaking/motor/SLP/SEL packs carry an
  explicit `evidenceClaim: { demand: "recognition", note }` on scored digital checks.
- **R13 (Stimulus Preservation)**: Every functioning-level variant retains the full base
  prompt, and shared passages/scenarios live independently on `activity.stimulus`.
- **R14 (AAC & Switch Access)**: All `NON_VERBAL` variants accept `selection`, `pointing`,
  `aac_symbol`, `eye_gaze`, and `switch_scan` (plus `manipulation` on `match`/`drag_drop`).
- **R15 (Speech Hygiene)**: Speech sorting activities use interactive `drag_drop` bins,
  optional `targetPhonemes`, and never judge how a child's speech sounds.
- **R9 (Honest Review Provenance)**: The human review of record is the owner attestation
  `owner-attested:2026-11-20`: the project owner stated that human educator and accessibility
  reviews are complete. It is carried in every pack's release notes
  (`K12_9_REVIEW_OF_RECORD`); no individual reviewer is named and no reviewer record is
  stored in this repository.
