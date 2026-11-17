# K12-7 placement bank selection: how the serving version is chosen, what a session pins, and the design that was not built

Code: `services/assessment-svc/src/services/assessment-bank-db.ts`, `bank-version-reach.ts`,
`bank-item-eligibility.ts`, `baseline-bank-provider.ts`. Tests:
`services/assessment-svc/test/bank-version-pinning.test.ts` (the `K12-7` cases, in memory and on
Postgres) and `test/k12-7-placement-trust.test.ts` (the real routes on an isolated database).

## 1. What was true before

- The serving bank is one version of the bank id `baseline-core`. The default for a new baseline
  was the semver-highest version that is frozen and review-approved.
- A bank version is a whole bank. Nothing in `assessment_bank_versions` says a version covers some
  subjects only, replaces part of another version, or shares a scale with one.
- So a newer approved version that held a qualified pool for one subject replaced everything.
  Run against the unchanged sources of `d4c36e9e` with the real v2 bank as the default and a newer
  approved version holding a math pool only:

  | | before K12-7 |
  |---|---|
  | default after the publish | the math-only version |
  | new start, production/staging, legacy selection | `bank_insufficient` at every grade (one subject; two are required) |
  | new start, production/staging, discovery-v1 | `bank_insufficient` at every grade (no reading floor) |
  | new start, dev/test | served, with math only: reading, writing, science, social studies and SEL gone |
  | a legacy run already in flight | its rebuild hit the same gate and threw `bank_insufficient`; `/respond` did not handle a failed rebuild (observed as HTTP 500 for a run whose only version was withdrawn from review) |

- Only Discovery sessions wrote the version they started on into `bankParams`. A legacy session
  rebuilt from "the latest servable version", so even a newer version that kept every pool ended
  every in-flight legacy run (`bank_snapshot_mismatch`; `/start` then abandoned the run and opened
  a new one).

## 2. What is implemented

### 2.1 A coverage-monotonic default (`coverage-monotonic/1`)

`selectServingBankVersion` walks the frozen, review-approved versions of the bank oldest first. A
newer version becomes the default only when it keeps every **reach scope** the current default
validly serves; otherwise it is **held** with the typed reason `narrower_than_serving_default` and
the older default keeps serving. A later version is compared with the default that is serving,
never with a held one.

A reach scope (`bank-version-reach.ts`) is one thing a new baseline can validly be served from a
version alone, per grade (K–12, and a learner with no grade):

| scope | valid when |
|---|---|
| `legacy/start@G` | both legacy checks `/start` enforces pass |
| `legacy/pool/<subject>@G` | an academic subject has at least 4 servable items inside the selection's window (enough for a subject estimate) |
| `discovery-v1/start@G` | the coverage blueprint's start floors pass |
| `discovery-v1/section/<key>@G` | a blueprint section with learner tasks is `available` |

Both selections are always judged, because which one a new start runs is a runtime flag. A pool
below its floor is not a scope: the rule protects pools that can yield a measurement.

What the rule never does:

- **It never mixes versions.** Every snapshot is drawn from exactly one frozen, approved version.
- **It never promotes unapproved or unfrozen material.** Only approved, frozen versions are
  candidates; a pending version's items are not even read to decide. Reach is an extra condition
  on top of review, never a substitute for it.
- **It never touches a pinned load.** A session's pinned version is loaded exactly, held or not.

A held version is reported at load (a warning naming the version, the reason and the scopes it
would give up) and by `pnpm assessment:bank:inventory` (`selection.excludedVersions`, and a gap
line).

An operator can accept a deliberate narrowing — retiring a subject, for instance — only by naming
**both** the exact version **and** a non-empty approval reference:

```text
AIVO_BASELINE_BANK_ACCEPT_NARROWER="baseline-core@<version>;approval=<ref>"
```

Unset everywhere. Any entry that omits `;approval=<ref>`, leaves `<ref>` blank, or is syntactically
malformed is **refused** (`missing_approval_reference` / `malformed_entry`), keeps the broader
serving default in place, logs a warning, and emits a hash-chained `BASELINE_NARROWER_BANK_REFUSED`
row into `audit_events` (`assessment-bank-db.ts`). A valid entry that promotes a narrower version
emits `BASELINE_NARROWER_BANK_ACCEPTED` into `audit_events` recording `bankId`, `acceptedVersion`,
`replacedVersion`, `approvalRef`, `lostScopeCount`, and `lostScopes`. **Who may grant an approval
reference remains an owner governance decision** (the assessment code verifies presence and
records the reference verbatim; it does not prescribe sign-off authority).

With the committed banks nothing changes: v2 keeps everything v1 validly serves, so v2 is the
default as before.

### 2.2 Every session replays from the version it pinned

- `/start` now writes `bankParams.bankVersion` for every session served from the DB bank, not only
  Discovery ones.
- A session started before that (legacy, no version in `bankParams`) rebuilds from the version in
  its own `bankRef` (`sessionSnapshotParams`). It always had that; the rebuild ignored it.
- Proof: a run pinned in the pre-K12-7 state shape, on the real v2 content, replays the identical
  pool hash (the golden hash `discovery-selection.test.ts` pinned before any of this) after a newer
  version becomes the default, answers to its last item and finalizes on the version it started on.

### 2.3 What is stored about the source, and where

No migration was written. Everything below is an existing column.

| what | where | written |
|---|---|---|
| bank id, bank version, pool hash of the run | `adaptive_baseline_sessions.state` (jsonb) → `bankRef.{bankId, bankVersion, itemPoolSnapshotHash}` | at start (unchanged) |
| the pinned version the rebuild uses | same column → `bankParams.bankVersion` | at start; **new for legacy sessions** |
| the bank version each subject's pool came from | same column → `bankParams.subjectBankVersions` (raw bank subject → version) | at start; **new**. Carried on every state rewrite with the rest of `bankParams` |
| per served item: bank id, version ordinal, item key, calibration version | `baseline_generated_items.{bank_id, bank_version, blueprint_item_key, calibration_version}` | per serving (unchanged) |
| per subject estimate: bank id, version, content hash | `learner_profiles.subject_estimates[<subject>].lineage.{bankId, bankVersion, bankContentHash}` | at finalize (unchanged) |
| per revision: bank id, version, content hash, pool hash | `learner_adaptive_profiles.measurement_lineage`, and `calibration_version` (`<bankId>@<version>`) | at finalize (unchanged) |

`bankParams.subjectBankVersions` names one and the same version for every subject, because a
snapshot comes from one version. It is recorded per subject so the source of each subject's pool
is stated rather than implied, and so a rebuild can refuse a record it cannot honour: a map naming
another version than the pinned one is a typed `bank_version_unavailable`, never a single-version
substitute.

## 3. The design that was not built: per-subject composition

The fuller answer to "publish a qualified pool for one subject" is to serve that subject from the
new version and every other subject from the version that still holds its pool. It was not built.
The session could hold the per-subject map without a migration (it does, §2.3); the rest of the
measurement path cannot hold or justify a mixed snapshot:

1. **Nothing states that two versions share a scale.** The combined placement θ pools every
   academic section's items into one estimate. `assessment_bank_versions` has no scale or linking
   identifier, so a snapshot mixing versions would compute one θ across parameters nothing says are
   comparable. That is a psychometric decision, not a selection one.
2. **Nothing states that a version is partial.** Without a declared scope a narrow version cannot
   be told apart from a deliberate replacement that retires a subject. The reach rule holds both and
   asks an operator; composition would have to guess.
3. **The lineage downstream is single-version.** A scale artifact applies to one
   `bankId@bankVersion` and one content hash; the delivery-policy/2 grade ladder is keyed by one
   bank version; `learner_adaptive_profiles.calibration_version` is one string;
   `baseline_generated_items.bank_version` is one integer ordinal per row.
4. **A reviewed version is reviewed as a set.** The sign-off on a version row covers that item set;
   no reviewer has approved the combination.

What the fuller design needs — described, not written:

- on `assessment_bank_versions`: a declared scope (the subjects, or subject × grade cells, the
  version supplies; null = a whole bank), the version it overlays, and a scale identifier that two
  versions share only when a linking study says so;
- a check at import that an overlay's declared scope is what it actually holds;
- per-subject bank facts on the measurement path (the per-subject record already has the fields),
  a per-subject ladder and artifact context, and a per-subject or structured
  `calibration_version` on the revision;
- the combined θ either restricted to subjects on one scale or dropped in favour of per-subject
  estimates only.

Until then the operational rule is: **a new version of `baseline-core` must be cumulative** — it
carries every pool the serving version has, plus what is new. The reach rule enforces that at
serving time; it does not replace a check at import.

## 4. What this does not cover

- The reach rule decides between versions of **one bank id**. The serving path reads
  `baseline-core` only: a version imported under another bank id is not served, held or weighed.
- `adultCapabilityReport` counts adult items across every approved, frozen version of every bank
  id, while a start is served from the `baseline-core` default only. Today no adult item exists in
  any committed bank, so the two cannot disagree; they could once one does.
- The reach of each frozen version (`reachCache`) is computed once per `(bankId@version, gradeWindow)`,
  and the unpinned default lookup (`latestCache` in `loadFrozenBank`) uses a bounded TTL refresh
  (60 s default, overrideable via `AIVO_BASELINE_BANK_CACHE_TTL_MS`): a newly approved cumulative
  version is picked up by new `/start` requests after the TTL without restarting the process, while
  in-flight sessions keep their pinned `bankId@version`.
