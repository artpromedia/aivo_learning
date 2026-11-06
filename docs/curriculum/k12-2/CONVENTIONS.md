# K12-2 skill-authoring conventions (Wave 1)

These rules bind every K12-2 authoring slice. They exist so parallel
authors produce one coherent skill layer, and so the gates can verify
the result mechanically. The work orders are the per-subject manifests
in this directory (`manifest-<subject>.json`).

## What "covered" means (the coverage report's contract)

A universe entry's skill layer is complete when at least one catalogue
skill lists the entry id in `universeRefs`, and EVERY skill covering it
has: a `subDomain`, a non-empty label and summary, at least one
`evidenceStatements` entry, and either a non-empty `prerequisites` list
or `entryPoint: true`.

## Three kinds of work, decided by the manifest row

1. **`existingSkillIds` non-empty (exact code match)** — complete that
   skill in its existing seed file: add `universeRefs` (the entry id,
   plus any lettered sub-entries it honestly covers), 1–3
   `evidenceStatements`, and `entryPoint: true` where `prerequisites`
   is empty AND the skill is a deliberate progression start. Do NOT
   create a second skill for the same code.
2. **`parentStandardSkillIds` non-empty (lettered sub-standard)** —
   judgment call: if the parent skill's description honestly teaches
   the lettered part, add the lettered entry id to the parent's
   `universeRefs`; otherwise author a NEW skill for the letter.
3. **Neither (most entries)** — author a new skill in the subject's
   expansion graph (below).

## The expansion graphs

One new seed file per subject, spanning the subject's whole K–8 wave so
cross-grade prerequisites stay within one graph (`validateGraph`
rejects cross-graph references):

| subject        | file (packages/skill-graphs/src/seeds/)   | graph id                  | framework   |
|----------------|--------------------------------------------|---------------------------|-------------|
| math           | k12w1-math-k-8.ts                          | k12w1-math-k-8            | CCSS-Math   |
| reading        | k12w1-reading-k-8.ts                       | k12w1-reading-k-8         | CCSS-ELA    |
| writing        | k12w1-writing-k-8.ts                       | k12w1-writing-k-8         | CCSS-ELA    |
| science        | k12w1-science-k-8.ts                       | k12w1-science-k-8         | NGSS        |
| social-studies | k12w1-social-studies-k-8.ts                | k12w1-social-studies-k-8  | C3          |
| social (SEL)   | k12w1-sel-k-8.ts                           | k12w1-sel-k-8             | CASEL       |

Graph metadata: `version: "0.1.0"`, `status: "draft"`, `gradeBand: "K"`,
`source` names the universe file the graph seeds
(e.g. `"K12-2 Wave 1 — authored against data/k12-universe/math.json"`).
No attestations; review fields stay unsigned. Register each graph in
`src/index.ts` `SEED_GRAPHS`.

**Existing (attested) graphs keep their version.** Completion edits add
only annotation fields (`universeRefs`, `evidenceStatements`,
`subDomain`, `entryPoint`) and never change a skill's id, title,
description, frameworkRefs or prerequisites — the facts the standing
attestations reviewed. Anything that WOULD change those facts is not a
completion: author a new draft skill instead and record the conflict in
the SME sheet. This judgment call (annotations under a standing
attestation vs. demoting shipped graphs to draft) is surfaced in the PR
description for the human reviewer to overrule.

Grades are authored in ascending order within each file (K first), so
later chunks can reference earlier skills as prerequisites.

## Skill shape

- **id**: follow the subject's existing convention —
  `ccss-math.3.NF.A.3a`, `ccss-ela.3.RF.4b` (grade-first is fine too;
  ids are normalized), `ngss.3-LS1-1.g3`, C3 `c3.<grade>.<code>`-style,
  SEL `casel.g<N>.<competency>.<slug>`. For aivoScope entries use an
  Aivo-native id: `aivo.<subject>.<grade>.<slug>`. The id MUST NOT
  normalize to an id already in catalogue.generated.json — the gate
  script checks this.
- **title**: short, tutor-narration friendly ("Compare two fractions
  with the same denominator").
- **description**: ONE learner-facing "I can …" sentence, Aivo-written,
  at the learner's reading level. NEVER copy or closely paraphrase the
  standard's text — describe what the learner does. The universe
  descriptor is itself Aivo-written and may inform the wording, but do
  not copy it verbatim either (the near-duplicate gate compares
  descriptor text).
- **subject / gradeBand**: the entry's subject and grade.
- **frameworkRefs**: exactly the entry's `source.code` in the entry's
  framework (map `CCSS-M` → `CCSS-Math`); empty array for aivoScope
  entries (the skill still ships; no code is ever invented).
- **prerequisites**: within-graph ids only. Every skill except a
  deliberate entry point has ≥1 prerequisite; progression runs across
  grades (grade-4 fractions lists grade-3 fractions). Entry points
  (typically K skills opening a strand) set `entryPoint: true`.
- **subDomain**: the entry's `subDomain`, verbatim.
- **universeRefs**: every entry id the skill covers, sorted. A skill
  may cover several closely related entries (the lettered parts of one
  standard) only when one lesson can honestly teach them together.
- **evidenceStatements**: 1–3 statements specific enough to write
  assessment items against: what the learner does, with what, to what
  standard. "Shows understanding of fractions" is NOT specific enough;
  "Given a fraction model split into b equal parts, names the unit
  fraction 1/b and builds a/b by counting a parts" is.

## Lessons the pilot locked in (follow these; do not re-litigate)

- **`entryPoint` is graph-scoped.** `validateGraph` rejects cross-graph
  prerequisites, so a skill whose true prerequisite lives in another
  (attested) graph carries `entryPoint: true` as a graph-local marker —
  with a code comment saying so and a `graph_local_entry_point` note in
  the SME sheet, never silently.
- **Evidence stays within the attested description's scope.** When a
  universe entry is broader than the existing skill's description,
  complete the skill for what it honestly teaches, author a NEW draft
  skill for the remainder (both list the entry in `universeRefs`), and
  record a `scope_conflict` flag in the SME sheet. Variant ids append a
  short suffix to the code id (e.g. `ccss-math.1.NBT.C.4.regrouping`) —
  never an invented sub-letter.
- **Manifest ids are normalized** (`ccss.math.k.cc.a.1`); seed files use
  original spellings (`ccss-math.K.CC.A.1`). Join by normalizing, not by
  string equality.
- **Self-police descriptor copying.** The quality gate compares universe
  descriptors to each other only; nothing mechanical compares a skill's
  description to the entry's descriptor. Rewording is on the author:
  structure and verbs must differ, not just a word swap.
- **Fluency standards** are evidenced "from memory or an efficient
  strategy, at the learner's own pace" — no timed pressure — and get an
  SME flag confirming the framing.

## Neurodiversity and honesty rules (from the shared brief)

- K and grade-1 skills: low-verbal and AAC-compatible descriptions
  (point, match, show, build — not only "say" or "write").
- No timed pressure in evidence statements.
- Social-studies and science claims must be checkable; flag uncertain
  content in the SME sheet rather than asserting it.
- Everything is DRAFT. Never mark anything reviewed or approved. Never
  invent a framework code: unverifiable code → empty frameworkRefs and
  flag the skill in the SME sheet as `framework_ref_unverified`.
- No filler: near-duplicate titles/descriptions across grades fail the
  quality gate. Each grade's skill says what is NEW at that grade.

## Per-slice definition of done

1. `pnpm --filter @aivo/skill-graphs build` passes (type-checks the new
   seeds) and `pnpm --filter @aivo/skill-graphs test` passes
   (`validateGraph` on every seed: ids unique, prereqs exist in-graph,
   no cycles).
2. `node packages/skill-graphs/scripts/export-catalogue.mjs` then
   `--check` passes; no `duplicate seed skill id` warnings introduced.
3. `node scripts/curriculum/k12-coverage-report.mjs` shows every entry
   in the slice's scope with `layers.skill.complete: true`.
4. `node scripts/curriculum/k12-quality-check.mjs` passes.
5. The subject's SME review sheet
   (`docs/curriculum/k12-2/sme-review-<subject>.md`) lists each new or
   completed skill: universe entries, code, grade, sub-domain,
   prerequisites, evidence statements, flags.

The consumer cascade (grounding sources, curriculum-svc snapshot and
golden cases, ml probe packs, LTI catalog) is regenerated by the
integrating session after merge, not by each slice.
