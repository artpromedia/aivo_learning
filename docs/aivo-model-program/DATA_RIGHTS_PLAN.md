# AIVO Model Program — Data Rights Plan

- **Audited base:** `2d6779f1a07f58be52f8748c617fc2eede5392ad`
- Binds the training-dataset governance domain (Phase 2, migration `0214`)
  to the rights model established by `@aivo/curriculum-source-contract`.
  Everything here fails closed: absence of evidence is a blocker, never a
  default grant.

## 1. Principles

1. **Synchronized curriculum is not training data.** The sync pipeline
   carries `modelTrainingUseAllowed` and consumes it for NOTHING. Training
   eligibility is a separate, positive, evidenced decision.
2. **The training right is narrower than every other right.** Instructional
   use, redistribution, even commercial use do not imply it
   (`trainingUseBlockers` is a distinct gate and stays that way).
3. **A human approves every dataset version.** Automation assembles,
   measures, and reports; it never approves. Approval is a dated, attributed
   row naming the approver and what they saw (manifest digest + reports).
4. **Revocation must be executable.** Every document in every shard is
   traceable to a source row; revoking a source tombstones it and excludes
   it from all future manifests; affected past manifests are flagged, and
   models trained on them carry the flag into promotion decisions.
5. **Immutability.** Manifests, shards, and reports are content-addressed
   (`sha256:<hex>`); a manifest version is frozen at approval; corrections
   are new versions, never edits.

## 2. Source classes and their eligibility requirements

Every training source belongs to exactly one class. The Phase 2 schema
records the class, the license snapshot, and the evidence columns listed
here; the manifest builder refuses (issue list, not exception-first) any
source missing one.

### 2.1 Synchronized curriculum authority content

Eligible only when ALL hold, snapshotted at grant time and re-checked at
manifest build:

- `modelTrainingUseAllowed === true` on the source descriptor license,
- source verification state `verified` (dated human decision, live from
  `curriculum_sources`, not the descriptor mirror),
- license window effective at build time (`licenseEffectiveFrom/Until`),
- a recorded commercial agreement (`agreementReference`) covering training,
- an authorized human's approval admitting the source into a named dataset
  manifest version.

**Launch reality: zero sources qualify** (CCSS CC-BY-3.0-US and GB OGL-UK-3.0
did not negotiate training use; NG/AE are `rights-not-established`). The
machinery must exist and be tested with fixtures; production manifests
cannot include this class until an agreement exists.

### 2.2 Repository-owned content

Content authored inside this repository (docs, curriculum-agnostic
instructional templates, synthetic-item seeds authored by the team). Rights
holder is AIVO. Eligible with: an owner attestation row (human, dated) and
provenance pointing at the repo path + commit SHA. This class powers the
reproducible E2E (Phase 11).

### 2.3 Open-license corpora

External corpora under `TRAINING_LICENSE_ALLOWLIST` identifiers (CC0,
CC-BY-4.0, CC-BY-SA-4.0, Apache-2.0, MIT, BSD-3-Clause, public-domain).
Eligible with: license snapshot (identifier, URL, retrieval date, text
hash), attribution manifest where the license demands it, and share-alike
tracking for CC-BY-SA (marks the manifest, propagates to the model card).
Unknown identifiers fail closed exactly as in the corpus manifest today.

### 2.4 Commercially licensed corpora

`commercial-grant` identifier: requires the agreement reference, the grant's
scope (which family members, which uses), and expiry. Expiry past due =
source blocked for NEW manifests (existing trained models are not
retroactively unlicensed unless the agreement says so — record the clause).

### 2.5 Learner interaction data (only for `aivo-kt` / `aivo-policy`)

Never eligible for generative text training (`aivo-educore`,
`aivo-embed` pairs from learner text are forbidden). For the two
interaction-model members:

- de-identified event sequences only (opaque learner/tenant surrogates,
  rotation per dataset version; no free-text fields),
- no sensitive-attribute features (the feature contract enumerates allowed
  fields; anything else is rejected at extraction),
- tenant opt-out honored at extraction time; tenant isolation preserved in
  splits (a tenant's data never spans train/eval),
- retention: extraction windows only, never full history; extraction date +
  window recorded on the manifest,
- leakage-safe temporal splits (train strictly precedes eval in time).

### 2.6 Synthetic data

Generated content (e.g. instruction-tuning items produced by hosted models
or earlier AIVO models). Every ITEM (not just source) records:

- generating model id + version,
- generation prompt version (prompt registry key),
- source curriculum version pin(s) the item was grounded in, if any,
- reviewer state (`unreviewed` / `approved` / `rejected` — only `approved`
  items enter manifests marked reviewed; unreviewed synthetic data forces
  `data_origin = synthetic` and is barred from staging+ by the existing
  `evaluate_promotion` rule),
- license basis of the generation inputs,
- safety verdict (moderation pass id + outcome).

Terms-of-use note: synthetic data produced by a hosted provider is usable
only within that provider's terms; record the provider-terms basis on the
source row. Distillation FROM a hosted teacher is a per-provider legal
decision recorded the same way before any campaign may reference it.

## 3. PII policy

Every manifest version carries a PII scan report (detector version +
findings). Class 2.5 must scan clean by construction (no free text). For
2.2/2.3/2.4/2.6, detected PII is redacted-or-dropped at shard build; the
report records counts. A manifest with unresolved PII findings cannot be
approved (schema-enforced: approval references the report digest and the
report must be `clean` or `resolved`).

## 4. Revocation and tombstones

- `training_source_revocations`: dated, attributed, reasoned; tombstones the
  source row.
- Future manifests: builder excludes tombstoned sources unconditionally.
- Past manifests: marked `contains_revoked_source`; the flag propagates to
  receipts referencing them, and `evaluate_promotion` treats it as a
  traffic-stage blocker for NEW promotions (running deployments are an
  operator decision with the flag surfaced, not an automatic kill).

## 5. What automation may never do

- Mint a training-use grant, verification, or approval.
- Widen a license snapshot (snapshots are copies, re-checked, never edited).
- Move a source between classes.
- Include a source in a manifest because it is "probably fine" — every
  eligibility check returns an issue list and empty-list-or-blocked.
