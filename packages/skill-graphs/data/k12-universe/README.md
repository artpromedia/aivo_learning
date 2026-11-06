# K-12 curriculum universe (phase K12-0)

The universe is the full, numbered list of everything a learner should be
taught, per subject, sub-domain and grade, PreK to 12 (plus the existing
ADULT transition band for life skills). Every later seeding phase measures
"complete" against these files: a universe entry is complete only when a
graph skill references it, every evidence statement has items at three
difficulty levels, an authored lesson binds the skill, and the quality
checks pass (`docs/curriculum/k12-coverage-report.md`).

## Files

- `<subject>.json` × 16 — the composed universe per subject. **Generated**
  by `scripts/curriculum/build-k12-universe.mjs`; never hand-edit (CI runs
  the build in `--check` mode).
- `sources/subdomains.json` — the curated sub-domain vocabulary: the cell
  dimensions. Seeded from `docs/subject-screens/coverage-matrix.csv` with
  every CSV row kept, merged or excluded for a recorded reason.
- `sources/aivo/<subject>.json` — hand-authored Aivo-scope progressions
  (source `{"aivoScope": true}`) and the subject's gap reasons.
- `sources/frameworks/<framework>.json` — officially retrieved code lists
  (NGSS, CSTA, NCAS, SHAPE, NHES, NCGE, ACTFL, C3, STEL, high-school
  CCSS), each recording `sourceUrl` and `retrievedAt`. A list that could
  not be retrieved is **absent**, its cells carry explicit gap reasons,
  and the subject is not finished — the build never reconstructs a code
  list from memory.
- `sources/descriptors/*.json` — Aivo-written one-line descriptors for
  CCSS-coded entries (codes are stored as references; the wording is
  Aivo's own, which is what keeps seeded text Aivo-owned under decision
  D-25).

## Rules

- Entry ids are stable and never reused.
- `status` is `proposed` until the owner approves a subject's universe;
  after approval the file is frozen — adding entries is fine, removing one
  needs an approved exclusion (`k12-exclusions.approved.json`, owner-only).
- Every in-span cell with zero entries carries a one-line reason; the
  validator (`scripts/curriculum/k12-universe-validate.mjs`) fails
  otherwise.
- Exclusions: anyone may propose in `k12-exclusions.proposed.json`; only
  the owner writes `k12-exclusions.approved.json`.
