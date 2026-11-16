# K12-7 v3 assessment-bank review handoff

The v3 authoring bank (`packages/item-bank/data/assessment-bank-v3/`, 18,810 items) has an owner
attestation; its review status is `reviewed`. `docs/curriculum/k12-3/README.md` states what that
does not grant: "Import, calibration and runtime delivery require separate decisions; neither
attestation grants them."

The review handoff is where the **import** decision is recorded: per item, bound to the item's
exact content, with the review records that back it. The importer reads nothing else. This
document is the contract.

State on 2026-11-16 (handoff release `k12-7-2026-11-16`): **0 of 18,810 items are accepted for
import, so an import run writes no bank version.** Section 9 gives the counts and who owns each
gap.

| | |
|---|---|
| Handoff files | `packages/item-bank/data/assessment-bank-v3-review/` |
| Rules (one implementation, both sides) | `packages/db/scripts/lib/assessment-bank-v3-handoff.mjs` |
| Generator, drift check, report | `scripts/curriculum/k12-7-v3-review-handoff.mjs` |
| Importer path | `packages/db/scripts/import-assessment-bank.ts --v3-handoff` |
| Workflow | `.github/workflows/import-assessment-bank.yml` (`bank: v3-handoff`) |
| Tests | `packages/db/scripts/__tests__/assessment-bank-v3-handoff.test.mjs`, `…/assessment-bank-v3-handoff.db.test.mjs`, `scripts/curriculum/__tests__/k12-7-v3-review-handoff.test.mjs` |

## 1. The rule

1. Every bank item has exactly one handoff entry, keyed by `itemKey` and bound to `contentSha256`.
2. An entry is imported only when its `importDecision` is `accepted`.
3. `accepted` is valid only for the exact `contentSha256` the entry names, **and** only with at
   least one `subject_specialist` and one `assessment_reviewer` review record whose decision is
   `accepted`, from two different reviewer ids.
4. An item whose content changed is a new revision. The generator returns it to `candidate` with
   no review records and moves the earlier hash and its decision into `history`. An approval is
   never carried across a hash change.
5. A content hash that was `rejected`, or sent back as `revised`, is never accepted again — not by
   new review records, and not by any bank-level or pool-level label. Only changed content, which
   has a different hash, can be reviewed again.
6. No label above the item accepts anything. The bank's `reviewed` status and attestation are
   copied into the handoff verbatim and are not an input to any decision. Every count, pool and
   `qualifiedForImport` flag is derived from the entries and re-derived by the validator; a
   hand-edited one is refused.

A review record names a person. The reviewer id goes through the repository's one attestation rule
(`scripts/curriculum/attestation-rule.mjs`): an AI or system identity is refused, and so is an
`owner-attested:<date>` value — an owner attestation is not an item-level review.

## 2. Files

`handoff.json` is the index. Each subject has one `<subject>.json` shard with one entry per line,
so a decision changes one line of one file. The directory is a closed layout: an unlisted, missing
or altered file is refused. Every tracked file is under the release gate's 5 MiB ceiling
(`scripts/ci/check-no-large-weights.mjs`); the largest today is `math.json` at 2,090,673 bytes, and
the generator refuses to write a file over the ceiling.

Schema id: `aivo.assessment-bank-v3.review-handoff/1`.

### `handoff.json`

| Field | Meaning |
|---|---|
| `schema`, `bankId` | the schema id; `assessment-bank-v3` |
| `release.id` | the handoff release, e.g. `k12-7-2026-11-16`. Letters, digits and hyphens; it is embedded in the imported bank version |
| `release.integrationBaseSha` | the integration base commit the release was cut for (`d4c36e9e94054ec3c614f195da79e800829a0281`) |
| `bank.contentSha256`, `bank.items` | the bank content digest the handoff was generated against (`bankContentDigest`), and the item count |
| `bank.review` | the bank's review record, copied verbatim: `status`, `reviewer`, `attestation` |
| `shards[]` | `{ subject, file, sha256, items, byDecision, byBlocker }`; `sha256` is over the shard file's text with LF line endings |
| `totals` | `items`, `byDecision`, `byResponseKind`, `byCalibrationStatus`, `byBlocker`, `acceptedForImport` |
| `pools[]` | one per subject × grade group (`k-2`, `3-5`, `6-8`, `9-12`): `scope`, `items`, `byDecision`, `qualifiedForImport`, `remainingCandidates` |
| `retired[]` | the record of an entry whose item left the bank, kept so a rejected hash stays rejected if the item returns |

A pool's `qualifiedForImport` is true only when the pool holds at least one `accepted` entry and
every accepted entry is free of blockers. It is a summary of the entries, never an input.

### An entry

| Field | Source | Meaning |
|---|---|---|
| `itemKey` | bank | the item's slot key |
| `contentSha256` | derived | the content hash (section 3) |
| `skillId`, `gradeBand`, `difficulty`, `evidenceStatement` | bank | copied from the item |
| `graphSkill` | derived | `{ id, graphId, graphStatus }` resolved from the seed graphs in `packages/skill-graphs`, or `null`. A match is never guessed |
| `graphSkillReason` | derived | why `graphSkill` is `null`; otherwise `null` |
| `responseKind` | derived | `constructed` or `multiple_choice` |
| `calibrationStatus` | derived | `provisionally_calibrated`, `field_calibrated`, or `uncalibrated` (from inline IRT or verified `packages/item-bank/data/assessment-bank-v3-calibration/` artifact) |
| `contentReview` | bank | the item's existing review record, e.g. `{ "status": "reviewed", "reviewer": "owner-attested:2026-11-06" }` |
| `importDecision` | **people** | `candidate`, `accepted`, `revised` or `rejected` |
| `reviews` | **people** | `{ role, reviewerId, reviewedAt, decision, notes? }` records; `role` is `subject_specialist` or `assessment_reviewer`, `decision` is `accepted`, `revised` or `rejected` |
| `supersedes` | generator | the content hash this revision replaced, or `null` |
| `supersededBy` | generator | always `null` on an entry: it describes the live content. Each `history` record names the hash that replaced it |
| `history` | generator | earlier revisions, oldest first: `{ contentSha256, importDecision, reviews, supersededBy }` |
| `importBlockers` | derived | every reason the item cannot be imported today (section 5), sorted |

`graphStatus` is the seed graph's `status`, or `legacy` for a graph that carries none. Only `draft`
blocks an import, as in the serving rule (`isServableGraph`).

## 3. Content hash

`contentSha256` is `bankContentDigest([item])` from `scripts/curriculum/k12-3-validate-bank.mjs`:
the bank's own digest function applied to that one item. That is the sha256 of the item without
its review record (`reviewer`), keys sorted at every depth, serialised as a one-element JSON array.

- Key order, shard layout and a re-stamped `reviewer` do not change it.
- Any change to the prompt, the response, the choices, the answer key or any other field does —
  including IRT parameters, once an item carries them. New parameters are new content and need a
  new review.

## 4. Decision states

| `importDecision` | Requires | Imported |
|---|---|---|
| `candidate` | no review record that says `rejected` or `revised`. Partial review (one role accepted) is still `candidate` | no |
| `accepted` | rule 3, no open blocker, and the hash never rejected or revised | yes |
| `revised` | at least one review record whose decision is `revised` | no |
| `rejected` | at least one review record whose decision is `rejected` | no |

A decision label without the record that backs it is refused in both directions: `rejected` with
no rejecting record, and `candidate` while a rejecting record is on file.

What happens to a `revised` item: the authors change the item in the bank; the next generator run
sees a new hash, files the `revised` revision in `history` and writes a fresh `candidate` whose
`supersedes` names it.

## 5. Blockers

`importBlockers` is computed from the item, its review records and the seed graphs. The vocabulary
is closed.

| Blocker | Meaning | Owner |
|---|---|---|
| `no_subject_specialist_review` | no `subject_specialist` record accepts this exact hash | curriculum subject specialists |
| `no_assessment_reviewer_adjudication` | no `assessment_reviewer` record accepts this exact hash | assessment owner |
| `reviews_not_independent` | the accepting records of the two roles come from one reviewer id | curriculum subject specialists and assessment owner |
| `content_rejected_or_revised` | a record rejected this hash or sent it back, now or in an earlier revision | curriculum authors (new content is the only way forward) |
| `no_irt_parameters` | the item states no finite IRT `a` / `b`, or no `calibrationMethod` saying how they were obtained. `irt_a`, `irt_b` and `calibration_method` are NOT NULL; the importer never invents them | assessment owner (IRT or provisional calibration) |
| `constructed_response_not_storable` | the item has no answer choices or key. The bank tables hold multiple-choice items only (`choices` / `answer_key` NOT NULL) | assessment owner (constructed-response scoring and storage) |
| `subject_not_importable` | the bank tables refuse the subject as authored: no bank-table spelling, or the subject's own rule is unmet. A Speech item must declare `measure: "communication_measure"` and a `speech.` skill id | assessment owner |
| `graph_skill_unresolved` | the `skillId` is not a skill of any seed graph (or two graphs define it) | curriculum owner |
| `graph_skill_draft` | the skill's seed graph is `draft` | curriculum owner |
| `import_guard_refused` | the import guard refuses the derived item for a reason not named above | assessment owner |

Subjects are stored under the bank tables' spelling (`social-studies` → `social_studies`, `social`
→ `sel`, `art` → `creative_arts`, `engineering` → `stem_engineering`, `life` → `life_skills`, and
so on): `BANK_TABLE_SUBJECTS`, twin-tested against the contracts' `canonicalizeSubject`. The
contracts do not list the bank-table spelling `physical_education`; the test pins it as the
canonical id in snake_case.

Two facts about the bank as it is authored, which calibration and the blockers report:

- **The v3 item schema has no inline field for IRT parameters.** `k12-3-validate-bank.mjs` refuses
  an unexpected item field. Instead, `packages/item-bank/data/assessment-bank-v3-calibration/`
  supplies deterministic `authored_provisional` parameters (`calibrationSampleSize: 0`, see
  `docs/assessment/k12-7-v3-calibration.md`) bound to each item's `contentSha256`. Any item content
  change or calibration parameter tampering fails validation. Because `authored_provisional` has
  `calibrationSampleSize: 0`, serving still treats items conservatively under `policy_band` without
  inventing field statistics.
- **No v3 Speech item declares the communication measure.** All 684 use `aivo.speech.*` or
  `ccss.ela.*` skill ids and no `measure`. The guard never relabels an item as Speech.

## 6. Curriculum side: generate, check, report

```sh
node scripts/curriculum/k12-7-v3-review-handoff.mjs             # regenerate
node scripts/curriculum/k12-7-v3-review-handoff.mjs --check     # exit 1 on drift or a broken rule
node scripts/curriculum/k12-7-v3-review-handoff.mjs --report    # counts; --json for the report object
node scripts/curriculum/k12-7-v3-review-handoff.mjs --apply decisions.json
node scripts/curriculum/k12-7-v3-review-handoff.mjs --release <id> [--base-sha <sha>]
```

It needs the built `@aivo/skill-graphs` (`packages/skill-graphs/dist`), like the sibling curriculum
scripts.

Regenerating recomputes every derived field and carries `importDecision`, `reviews`, `supersedes`
and `history` forward **only** for an entry whose content hash is unchanged. It refuses to write a
handoff that breaks a rule, and refuses to run over a shard it cannot read rather than drop the
review records in it.

Recording decisions, either way:

- `--apply` takes the reviewers' decisions file. Each decision names the item **and the content
  hash that was reviewed**; a decision for other content is refused, and the run is all or nothing.

  ```json
  {
    "schema": "aivo.assessment-bank-v3.review-decisions/1",
    "decisions": [
      {
        "itemKey": "k12.v3.<skillId>.e<index>.<difficulty>",
        "contentSha256": "<the entry's contentSha256>",
        "importDecision": "accepted",
        "reviews": [
          { "role": "subject_specialist", "reviewerId": "<id>", "reviewedAt": "YYYY-MM-DD", "decision": "accepted" },
          { "role": "assessment_reviewer", "reviewerId": "<another id>", "reviewedAt": "YYYY-MM-DD", "decision": "accepted" }
        ]
      }
    ]
  }
  ```

  Records accumulate: the specialist's file can be applied first and the adjudicator's later.
  `importDecision` may be left out while only one role has reviewed.

- Or edit `importDecision` / `reviews` of the entry in its shard and regenerate.

`--check` runs the same validation the importer runs, plus byte-for-byte drift against a
regeneration. Section 10 says where it runs in CI.

## 7. Runtime side: the importer

From `packages/db`:

```sh
tsx scripts/import-assessment-bank.ts \
  --v3-handoff ../item-bank/data/assessment-bank-v3-review \
  --bank ../item-bank/data/assessment-bank-v3 \
  [--calibration ../item-bank/data/assessment-bank-v3-calibration] \
  [--validate-only] [--report <file.json>] [--withdraw-review]
```

The single-file mode (`tsx scripts/import-assessment-bank.ts <bank.json>`, `pnpm
assessment:bank:import`, `:import:v2`) is unchanged.

1. **Validate.** `validateHandoff` reads the handoff, the bank (through
   `scripts/curriculum/item-bank-v3.mjs`), the calibration artifact (when passed via `--calibration`
   or present at `<bankDir>-calibration`), and the seed graphs (from the `@aivo/skill-graphs`
   sources) and checks: the calibration artifact's bank digest, shard digests, and per-item
   `contentSha256` match the live bank; the handoff's bank digest equals the bank's current digest;
   every shard digest matches; every bank item has exactly one entry and the reverse; every derived
   field (`calibrationStatus`, counts, blockers, pools) equals a recomputation; every decision
   satisfies the rule. For an `accepted` entry it also checks that the hash equals the live item's,
   that the graph skill resolves to a non-draft seed-graph skill, that the derived item passes the
   import guard (`unimportableItemProblems`) and that it fits the columns. Every offending item is
   named; the printed list is capped at 40, the report file holds all of them. Nothing is written.
2. **Derive.** The importable bank holds only the accepted items: bank id `assessment-bank-v3`,
   version `v3.0.0-<release id>`, each item `review.status: "approved"` from its validated records,
   `graphSkillId` from the handoff, and parameters from the verified calibration artifact (or the
   item itself if stated inline).
3. **Import** through the same path as v1 and v2: the same guard, content hash, review-state
   computation and freeze.

Zero accepted items is a successful no-op: the report is printed, the line
`nothing accepted for import: 0 of N item(s) are accepted …` is printed, no bank version is
written, no database connection is made, and the exit code is 0. `--validate-only` stops after
step 2 and needs no `DATABASE_URL`.

The same `validateHandoff` runs in the generator's `--check`, in a direct CLI import and in the
workflow, so an invalid revision is refused identically on every path.

### What an import does and does not change

- It writes under bank id `assessment-bank-v3`. `baseline-core` v1 and v2 are not touched; the
  database test compares their version rows and item rows before and after.
- **It does not change what learners are served.** The serving path reads bank id `baseline-core`
  only (`docs/assessment/k12-7-placement-bank-selection.md`). Serving from `assessment-bank-v3` is
  the runtime-delivery decision, and it is not made here.

## 8. Immutability, idempotency and revocation

- A frozen version is immutable. An identical re-import is a no-op.
- A handoff that derives different content under a release id that is already frozen is refused
  ("frozen with a different content hash; publish a new version"). Accepting one more item needs a
  new release id: `--release <id>`.
- Version order between releases is the semver prerelease order of the release id, which is
  lexical. Choose ids that sort in release order.

**Revocation** — an accepted item is later rejected. Frozen content is never edited, so there are
two steps:

1. Take the old version out of serving. From the commit of the handoff release that produced it,
   run the importer with `--withdraw-review` (in an environment: the workflow with
   `withdraw_review: true`, dispatched from that ref). It derives the identical content with the
   review claim removed. The import content hash does not cover review fields, so the existing
   frozen-identical path takes the version's `review_state` from `approved` to `pending_review`;
   production and staging serve only `approved` versions. It never inserts: a version that is not
   frozen in the database, or whose hash differs, is refused.
2. Record the rejection in the handoff — the entry becomes `rejected`, and that hash can never be
   accepted again — cut a new release id and import it. The new version does not hold the item.

Re-running the normal import of the old release would put its claim back, because the claim is
recomputed from the handoff given. After step 2 the old release id no longer exists on main, and
the same rejection under the old id is refused as different content for a frozen version.

## 9. Current counts

From `node scripts/curriculum/k12-7-v3-review-handoff.mjs --report` on 2026-11-16, release
`k12-7-2026-11-16`, bank content sha256
`8d764a98d813b539d01d2a7f4b37f5e09ff03b516db91b76693e41d5a6f97861`.

| | Items |
|---|---:|
| Total | 18,810 |
| `candidate` | 18,810 |
| `accepted` | 0 |
| `revised` | 0 |
| `rejected` | 0 |
| Constructed response | 18,609 |
| Multiple choice | 201 |
| `provisionally_calibrated` | 18,810 |
| `field_calibrated` | 0 |
| `uncalibrated` | 0 |
| Pools (subject × grade group) | 64 |
| Pools qualified for import | 0 |

**No item is accepted, so nothing is importable.** Every item still awaits both independent human reviews:

| Blocker | Items | Owner |
|---|---:|---|
| `no_subject_specialist_review` | 18,810 | curriculum subject specialists |
| `no_assessment_reviewer_adjudication` | 18,810 | assessment owner |
| `no_irt_parameters` | 0 | assessment owner |
| `constructed_response_not_storable` | 18,609 | assessment owner |
| `subject_not_importable` | 684 (all Speech) | assessment owner |
| `graph_skill_unresolved` | 0 | curriculum owner |
| `graph_skill_draft` | 0 | curriculum owner |
| `content_rejected_or_revised` | 0 | curriculum authors |
| `reviews_not_independent` | 0 | curriculum subject specialists and assessment owner |
| `import_guard_refused` | 0 | assessment owner |

Every `skillId` resolves to a seed-graph skill: 17,691 items in graphs with status `reviewed` and
1,119 in graphs with no status (`legacy`).

The 201 multiple-choice items are the only ones the bank tables could hold today. All 18,810 items
carry `authored_provisional` parameters (`calibrationSampleSize: 0`) in
`packages/item-bank/data/assessment-bank-v3-calibration/`; 198 multiple-choice items are blocked by
human review alone, and the other 3 are Speech.

| Subject | k-2 | 3-5 | 6-8 | 9-12 | Items | Multiple choice | Constructed |
|---|---:|---:|---:|---:|---:|---:|---:|
| art | 141 | 162 | 171 | 213 | 687 | 0 | 687 |
| coding | 117 | 138 | 144 | 348 | 747 | 0 | 747 |
| engineering | 63 | 111 | 102 | 84 | 360 | 0 | 360 |
| executive-function | 126 | 126 | 126 | 168 | 546 | 0 | 546 |
| geography | 162 | 162 | 162 | 216 | 702 | 0 | 702 |
| life | 183 | 189 | 189 | 276 | 837 | 0 | 837 |
| math | 459 | 600 | 669 | 1,275 | 3,003 | 75 | 2,928 |
| music | 153 | 189 | 156 | 168 | 666 | 1 | 665 |
| physical-education | 141 | 147 | 141 | 168 | 597 | 3 | 594 |
| reading | 792 | 606 | 531 | 645 | 2,574 | 12 | 2,562 |
| science | 279 | 348 | 432 | 228 | 1,287 | 0 | 1,287 |
| social | 264 | 270 | 270 | 180 | 984 | 34 | 950 |
| social-studies | 660 | 726 | 714 | 414 | 2,514 | 73 | 2,441 |
| speech | 186 | 177 | 168 | 153 | 684 | 3 | 681 |
| world-languages | 126 | 144 | 144 | 192 | 606 | 0 | 606 |
| writing | 489 | 816 | 696 | 15 | 2,016 | 0 | 2,016 |
| Total | 4,341 | 4,911 | 4,815 | 4,743 | 18,810 | 201 | 18,609 |

Each of the 64 pools has `qualifiedForImport: false` and `remainingCandidates` equal to its item
count.

## 10. Workflow, tests and what is not wired

### `.github/workflows/import-assessment-bank.yml`

`bank` is a choice input: `v1-v2` (the default; unchanged) or `v3-handoff`.

For `v3-handoff` the job `v3-handoff-staged` runs first, with no environment, no cluster
credentials and no secrets, against a disposable Postgres service container:

1. the curriculum-side `--check` and the rule self-tests;
2. the importer's `--validate-only`, writing `validation-report.json`;
3. migrate, import v1 and v2;
4. the staged v3 import — the same command the environment job runs;
5. count verification against the report: either no `assessment-bank-v3` version exists and the
   database is unchanged, or exactly one exists, frozen and `approved`, with the reported item
   count and content hash, and the other banks' rows are unchanged;
6. a re-run, which must report a no-op and leave the database identical;
7. with `withdraw_review`, a rehearsal of the withdrawal.

The report and the staged evidence are uploaded as the artifact `v3-handoff-validation-report`,
on failure too. The environment job `import` depends on the staged job and runs only when it
succeeded; `environment: production` still binds the production GitHub Environment.

With today's handoff, a `v3-handoff` run is a rehearsed no-op in both jobs.

### Tests and CI

| Suite | Tests | Needs |
|---|---:|---|
| `packages/db/scripts/__tests__/assessment-bank-v3-handoff.test.mjs` — the rules, and the real CLI with no database | 23 | built `@aivo/skill-graphs` and `@aivo/aivo-intelligence-contracts`, `tsx` |
| `scripts/curriculum/__tests__/k12-7-v3-review-handoff.test.mjs` — the generator, `--check`, `--report`, `--apply` | 10 | built `@aivo/skill-graphs` |
| `packages/db/scripts/__tests__/assessment-bank-v3-handoff.db.test.mjs` — what reaches the database | 4 | a migrated database in `DATABASE_URL` or `AIVO_TEST_DATABASE_URL`; without one it skips and says so |

Where they run:

- `ci.yml`, job `k12-curriculum-gates`: the step "K12-7 v3 review handoff fresh; importer
  validation of the real handoff" runs the root scripts `k12:v3-handoff:check` (the generator's
  `--check`) and `assessment:bank:validate:v3` (the importer's `--validate-only` on the tracked
  handoff), and the self-test step runs the first two suites.
- `migrations.yml`, job `migration-cycle`: `node --test "packages/db/scripts/__tests__/*.test.mjs"`
  runs the first suite, and the database suite **skipped** — that step has no `DATABASE_URL`.
- This workflow's `v3-handoff-staged` job runs the first two suites before it touches a database.

### Not verified, not wired

- **No CI job runs the database suite with a database.** It was run locally against PostgreSQL 16.
- **The staged workflow job has not run on GitHub.** Its validation, import, verification and
  re-run steps were run locally against PostgreSQL 16 with the tracked handoff and with a synthetic
  accepted fixture. The workflow file passes `actionlint` 1.7.12 and `zizmor` 1.30.0 (offline,
  regular persona) locally.
- **`.gitattributes` does not pin the handoff's line endings.** The validator reads CRLF as LF, so
  a converted checkout still validates; a pin (`text eol=lf`) would keep the bytes themselves equal.
