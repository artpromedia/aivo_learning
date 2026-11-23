# Wave 2 Lesson Sources (K12-9: Grades 3–5 Full Coverage)

Authored per-shard lesson sources for the 978 unique skills covering all 999 remaining
Grade 3 (403), Grade 4 (300), and Grade 5 (296) objectives across all 16 subjects.

Compiled deterministically by `scripts/curriculum/k12-9-wave2-lesson-packs.mjs` into
46 exact-grade packs (`<slug>-g3-lessons-fall-2026`, `<slug>-g4-lessons-fall-2026`,
`<slug>-g5-lessons-fall-2026`) under `packages/content-pack/src/seeds/`.

## Commands

```bash
# Check authoring progress across all 27 shards
node scripts/curriculum/k12-9-wave2-lesson-packs.mjs --coverage

# Validate a single shard against all R11–R15 and bank-hygiene rules
node scripts/curriculum/k12-9-wave2-lesson-packs.mjs --validate-source <shard>

# Compile all authored shards into ContentPack seed modules
node scripts/curriculum/k12-9-wave2-lesson-packs.mjs

# Drift gate (CI)
node scripts/curriculum/k12-9-wave2-lesson-packs.mjs --check
```

## Redteam-Hardened Quality Invariants (R11–R15)

- **R11 (Independent Assessment)**: Zero answer-revealing labels, zero trailing ellipsis
  truncations, unique distractor sets per pack (including cross-shard packs such as
  `social-studies-g3a` + `social-studies-g3b`), balanced key rotation across `0/1/2`, and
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
