# Acquisition Approval Runbook — from discovery to a signed, bounded plan (CC-23)

This runbook is the human half of corpus acquisition. The machine half is
`ml/scripts/consolidate_source_decisions.py` (package
`aivo_ml.corpus.decision_ledger`) on the way in and the CC-24 downloader
(`aivo_ml.acquisition.corpus_downloader.acquire_corpus`) on the way out. Nothing
in between can grant itself a right: the consolidator PROPOSES, humans DECIDE and
SIGN, the downloader VERIFIES and REFUSES.

Status vocabulary is the program's: `PASS`, `FAIL`, `HOLD`, `BLOCKED_REAL_ENV`,
`NOT_APPLICABLE`. A plan is `NOT_APPROVED` until the last step below completes.

## 0. What the consolidator does (and does not do)

```
python ml/scripts/consolidate_source_decisions.py --json --now <RFC3339> consolidate \
    --cards docs/aivo-model-program/evidence/cc-13/source-cards ... \
    --cards docs/aivo-model-program/evidence/cc-22/benchmark-cards \
    --out docs/aivo-model-program/evidence/cc-23 \
    --matrix <prompt-pack>/TRAINING_DATA_SOURCE_MATRIX.csv --base-sha <sha> --plan-id <id> \
    ( --previous-ledger docs/aivo-model-program/evidence/cc-23/source-decision-ledger.json | --first-ledger )
```

The chain flag is mandatory (§5): without one the CLI exits 2 and writes nothing.

1. Every card goes through the CC-11 validator (`SourceCardLedger.import_card`: the
   TypeScript-generated schema artifact + cross-field rules + idempotent
   `(sourceId, version, evidenceDigest)` registry). An invalid card is recorded
   under `rejectedCards` with its issues — never dropped.
2. Duplicates by `(authority, edition/version, canonical source URL, evidence
   digest)`, shared-asset groups (one download serves several cards) and the
   **retry index**: every source the run — or the previous ledger passed with
   `--previous-ledger` — holds or rejects, by HARD fingerprints (evidence digest,
   content digest at the canonical host, canonical asset URL) and SOFT
   fingerprints (`authority | edition/version`, `authority | title`,
   `source host | title`). Every accepted card is checked against it (hierarchy
   relatives excluded: a card's ancestors, descendants and the other children of
   its parent are governed by the chain, not by this rule). A match is recorded
   on the row (`retryOf`) and as a `retry-of-held-source` conflict; a HARD match,
   an `authority | title` match or a `host | title` match CAPS the proposal at
   the held twin's classification (re-fetched bytes never make a held work
   "fresh"); an `authority | edition` match alone is too weak to cap (distinct
   works of one authority share a snapshot date) but keeps the card out of the
   first wave until a reviewer confirms whether it is the held work. Held cards
   linked to other held cards are not recorded — nothing to protect.
3. Ten checks per card with real outputs: rights, privacy, third-party, trademark,
   quality, language, coverage, duplication, contamination (CC-22 evaluation
   registry identity screen; the content screen is `BLOCKED_REAL_ENV` until bytes
   and a keyed fingerprint index exist), maintenance.
4. Conflicting licence claims (`matrix-vs-evidence`, `mission-vs-automation`,
   `sibling-claims`, `wrapper-vs-item`) with BOTH pieces of evidence; the narrower
   permission governs the proposal until an authorized reviewer decides.
5. Reviewer routing to ROLES by risk: `legal-compliance` (every card),
   `platform-admin` (second rights seat for training), `curriculum`, `privacy`,
   `ml-data`.
6. One PROPOSED decision per `(source, version)` from the seven explicit options —
   `reference_rag`, `generative_training`, `embedding_pairs`, `kt_policy_research`,
   `evaluation_only`, `hold`, `rejection` — each naming its card classification,
   plan purpose and permitted model families. `decisionStatus` is
   `PENDING_HUMAN_REVIEW`; `effectivePermittedUses` is empty.
7. The bounded first wave (`approved-acquisition-plan.json`, an envelope with
   `status: NOT_APPROVED` around a CC-24 schema-valid plan draft), empty signature
   slots, `coverage-budget.csv` (every number with its estimation basis) and
   authority outreach packets.

It never fetches anything, never signs anything, never records a decision.

## 1. Record card decisions (two-person, signed) — BLOCKED_REAL_ENV here

Every plan entry needs a signed decision on its card AND on every ancestor before
the downloader's `entry_card_blockers` passes. Decisions are recorded exactly as
`TRAINING_SOURCE_CARD.md` §4/§7 describes — never by the consolidator:

- governed path: `POST /internal/model-program/source-cards/{id}/decide` through
  the platform-admin console (`/platform/intel/licenses`), bound to the session's
  real role (`PLATFORM_ADMIN` → `platform-admin`, `SECURITY` → `legal-compliance`);
- offline path (the reviewer's own shell, `AIVO_TRAINING_RECEIPT_KEY_V<N>` exported):
  `SourceCardLedger.load(<registry>).decide(sourceId, version, <reviewer id>, <role>,
  <rationale>, <now>, <classification>, keyring=keyring_from_env())` then
  `.save(<registry>)`.

A `TRAINING_CANDIDATE` grant needs two distinct reviewers in
`RIGHTS_REVIEWER_ROLES`; the discoverer and the importer are refused; a grant is
refused while the evidence carries a hard blocker or an `unclear` fact — the
ledger row's `checks.rights.grantBlockersToday` lists exactly what a reviewer
would be told today. Ambiguity is resolved only by a NEW evidence revision (a
re-issued card), never by an override.

Use the ledger to work the queue: `rows[*].routing.requiredRoles`, `riskTier`,
`proposedDecision` (with `narrowedFrom`, `grantCeiling`), `conflicts`, `retryOf`
(the held twin(s) a card is linked to, with the fingerprint kinds and whether the
link capped the proposal), `previouslyHeldAs`, `outreachPacket`. Sources under
`hold` / `rejection` must not be re-carded under another URL — `check-retry`
refuses that BEFORE a card is imported:

```
python ml/scripts/consolidate_source_decisions.py --json check-retry \
    --ledger   docs/aivo-model-program/evidence/cc-23/source-decision-ledger.json \
    [--registry docs/aivo-model-program/evidence/cc-23/source-card-registry.json] \
    --card <new-card.json | dir>
```

Exit 1 with `retry-of-held-source:<evidence|content|asset>:<held sourceId@version>:…`
(same bytes / same asset location), `possible-retry-of-held-source:<authority-version|
authority-title|host-title>:…` (same work, re-fetched bytes) or
`held-source-url-changed:…` (same source id + version at another URL). A card that
declares the held source as its parent (a new child of a held collection) is
governed by the chain and is not flagged. The only way forward for a flagged card
is a NEW evidence revision reviewed by humans with the link on record — never a
fresh source id.

**Stated residual (what `check-retry` cannot see).** Every fingerprint is
structural and exact after normalisation (case, whitespace, punctuation, `www.`,
default ports, query order). A held work re-carded with a DIFFERENT authority
spelling (`ACTFL` for `American Council on the Teaching of Foreign Languages`)
AND a paraphrased title AND a new version label at another host, with re-fetched
bytes, matches nothing — `not-a-retry`, exit 0; so does a paraphrased title with a
new version label on the same authority. Both cases are recorded as limitation
evidence (`evidence/cc-23/cli/check-retry-limitation-*.json`) and asserted by
`test_stated_residual_a_respelled_authority_with_a_paraphrased_title_is_not_linkable`.
They are caught only by the human reviewer working the ledger — `retryOf`, the
`retryIndex.heldSources` list and the outreach packets name every held work, and
`legal-compliance` reviews every card — and by the content-level duplication /
contamination screen over acquired bytes, which is `BLOCKED_REAL_ENV` until bytes
and a keyed fingerprint index exist. Do not read "cannot be silently retried under
another URL" as "cannot be re-carded under another name": the first is enforced by
the CLI, the second by people.

## 2. Approve the plan (one signature per seat) — BLOCKED_REAL_ENV here

Each routed role signs ONE approval in their own shell:

```
export AIVO_TRAINING_RECEIPT_KEY_V1=...        # the PROGRAM signing key (shared), never in Git
python ml/scripts/consolidate_source_decisions.py approve \
    --plan docs/aivo-model-program/evidence/cc-23/approved-acquisition-plan.json \
    [--ledger docs/aivo-model-program/evidence/cc-23/source-decision-ledger.json] \
    --approver <opaque reviewer id> --role <legal-compliance|platform-admin|curriculum|privacy|ml-data> \
    --rationale "<what was reviewed>" \
    --out docs/aivo-model-program/evidence/cc-23/review-signatures/signed/<planId>.<role>.<reviewer>.json
```

The command prints what will be signed, asks for confirmation (`--yes` for
non-interactive use), and refuses: an identity the ledger records as a tool
(`CC-13`, `cc13-discovery-extractor/1`, `cli:*`, the consolidator, the plan
issuer), an unknown role, an empty rationale, an e-mail as an id, an already
signed output file, and — fail closed — the absence of a signing key
(`BLOCKED_REAL_ENV`, exit 2, nothing written). The signature is CC-24's
`make_plan_approval` over `(planId, entriesDigest)`: editing an entry afterwards
invalidates every approval.

**Ledger binding (enforced by `approve`, `finalize` and `verify`).** `--ledger`
defaults to `source-decision-ledger.json` next to the plan. The ledger's digest
must equal `plan.sourceDecisionLedgerDigest` — a value INSIDE the signed plan
payload, so it can neither be dropped nor swapped after signing — and the routed
seats are the UNION of the envelope's `requiredApprovalRoles` and the ledger's
`reviewerRoles.requiredForThisPlan`. No ledger reachable → exit 2, nothing
written; another ledger (even a more permissive one) → `ledger:digest-mismatch`,
exit 1, nothing written; an empty seat set → `policy:required-roles-empty`. The
policy never falls back to "no roles required".

**What a signature proves — read this before relying on it.** The keyring
(`AIVO_TRAINING_RECEIPT_KEY_V<N>`) is a SHARED program secret: there is no
per-reviewer key. A signed approval proves that a holder of the program key
vouched for `(planId, entriesDigest)` under the SELF-DECLARED `--approver` id and
`--role`; it does not cryptographically bind a person to that id — anyone with the
key could emit an approval for any id. Two-person approval and separation of
duties are therefore policy over declared identities, enforced at `finalize` and
`verify`, not a cryptographic proof of two distinct people. Person-binding must
come from key custody (who is allowed to hold the key, where it is exported) and
from the governed console path, where the approver id is the session's real
account and the role its real RBAC role. A per-reviewer key (or a console-issued
approval token) is the only way to turn this into a cryptographic guarantee; until
then, treat `approvals[*].approver` as an attestation, not an identity proof.

Separation of duties, enforced at `finalize` and at every `verify`:
one person holds one seat; a plan with any training-like entry needs two
DISTINCT approvers in `legal-compliance` / `platform-admin`; every role in
the bound seat set must have signed; an empty slot is never an approval; the
issuer/signer cannot approve; the seat set can never be empty.

## 3. Finalize: attach approvals, sign as issuer, emit the pinned digest

```
python ml/scripts/consolidate_source_decisions.py --json finalize \
    --plan docs/aivo-model-program/evidence/cc-23/approved-acquisition-plan.json \
    --ledger docs/aivo-model-program/evidence/cc-23/source-decision-ledger.json \
    --approvals docs/aivo-model-program/evidence/cc-23/review-signatures/signed \
    --signer <issuer id — a different person from every approver> \
    --out docs/aivo-model-program/evidence/cc-23/approved-acquisition-plan.json
```

`finalize` binds the plan to its ledger (§2: default sibling file or `--ledger`;
digest must match; seats = union; refused otherwise, nothing written), verifies
every approval (HMAC, entries digest, plan id), applies the policy, signs the plan
with the program key as the issuer (`sign_plan` — refuses to re-sign), re-runs the
full CC-24 verification on the result, and rewrites the envelope with
`status: APPROVED` and `pinnedDigest: sha256:<canonical payload>`. Record the
pinned digest in `verification.md` / the operator hand-off: the downloader must be
handed it out of band and refuses a plan without it (`plan-digest-not-pinned`).
The report carries `ledgerBound`, `ledgerDigest` and `requiredRoles` so the
hand-off states which ledger the seats came from.

Verify at any time (exit 0 = the downloader may act on it):

```
python ml/scripts/consolidate_source_decisions.py --json verify \
    --plan <envelope or plan> --expected-digest <pinned digest> [--ledger <ledger>]
```

`--expected-digest` is the digest you were HANDED (the `finalize` output recorded
in the operator hand-off), never one read from the file under test: `verify`
ignores the envelope's own `pinnedDigest` for the expectation and reports
`pin:expected-digest-not-supplied` (REFUSED) when the flag is missing — a
re-signed file that rewrites its own `pinnedDigest` would otherwise verify against
itself. The report shows `pinSource`, the envelope's pin and whether it matches.
The ledger binding is part of the verdict: a plan copied away from its ledger
(`ledger:missing:<path>`), verified against another ledger
(`ledger:digest-mismatch`) or whose payload names another ledger digest (which also
breaks the signature) is REFUSED even with the right pin — the right pin never
rescues a plan whose seats cannot be established.

## 4. Run the downloader (CC-24)

`acquire_corpus(plan, expected_plan_digest, ledger, zone, run_dir, keyring=…)`
verifies the signed plan first, then — per entry, at run time — the live card gate
(`entry_card_blockers`: card current, same card digest and terms digests, no
revocation, `raw_zone_download_blockers`, classification admitted for the entry's
purpose, chain-aware training gate with descendants excluded by id). Every fetch
is bounded by the entry's budgets, rate limit, archive bounds and stop conditions;
a checksum or terms mismatch stops the entry. HOLD / REJECTED / undecided /
revoked cards are never fetched — whatever the plan says.

## 5. Re-consolidation and retries

Re-running `consolidate` with the same inputs and `--now` reproduces the same
ledger digest. New discovery output (new cards, new evidence revisions) changes the
ledger digest and therefore the plan payload — a signed plan for the old ledger
stays valid only for the entries it lists; a re-issued card is a new card digest
and the downloader refuses the old entry (`source-card-digest-mismatch`) until a
new plan is approved.

The CLI enforces the chain — this is not operator discipline:

- `consolidate` refuses to run (exit 2, nothing written) unless exactly one of
  `--previous-ledger <ledger>` or `--first-ledger` is given.
- `--previous-ledger <ledger>` seeds the retry index with every source that ledger
  held or rejected, so a source held THEN cannot come back NOW as a fresh
  candidate — under another source id, a mirror URL, a host alias, a new path or
  re-fetched bytes. The link is recorded on the new row (`retryOf`,
  `origin: previous-ledger`), the held twin's classification caps the proposal,
  the row is never a first-wave entry, and the ledger records which previous
  ledger it was seeded with (`inputs.chainMode: previous-ledger`,
  `inputs.previousLedger` with path, file sha256 and ledger digest). If
  `<out>/source-decision-ledger.json` already exists and is NOT the ledger passed
  as `--previous-ledger`, the run is refused (exit 2): the ledger about to be
  overwritten would drop out of the chain.
- `--first-ledger` starts a NEW chain (`inputs.chainMode: first-ledger`,
  `inputs.previousLedger: null`) and is refused (exit 2) when
  `<out>/source-decision-ledger.json` already exists — an existing ledger can
  never be silently replaced by one that forgot its holds. Reproducing the
  committed first ledger therefore goes into an EMPTY directory (the same `--now`
  reproduces every digest), or the operator moves the existing file away
  deliberately.
- A card re-issued under the SAME source id + version (the legitimate path — a new
  evidence revision) is re-checked from scratch and carries `previouslyHeldAs`; if
  it also moved to another URL it is flagged (`held-source-url-changed`) and
  capped.

The committed bundle is the first ledger of the chain (`--first-ledger`,
`inputs.previousLedger: null`); every later run passes it as
`--previous-ledger docs/aivo-model-program/evidence/cc-23/source-decision-ledger.json`.

## 6. Environment truth (2026-09-02)

| step | status | operator action |
|---|---|---|
| Consolidation over CC-13 … CC-22 cards | PASS (offline, deterministic; `--first-ledger`) | none — evidence under `evidence/cc-23/`; every later run passes `--previous-ledger` (§5, enforced by the CLI) |
| Card decisions | BLOCKED_REAL_ENV | §1 with the program key in the reviewers' shells / the governed console path |
| Plan approvals | BLOCKED_REAL_ENV | §2, one command per seat (ledger-bound; shared program key — see "What a signature proves") |
| Finalize / pinned digest | BLOCKED_REAL_ENV | §3 by the issuer (ledger-bound) |
| Acquisition | BLOCKED_REAL_ENV | §4 with the authoritative object store credentials |
| Authority grants for HOLD sources | HOLD | send `authority-outreach/*.md`; a written grant is a new evidence revision |
