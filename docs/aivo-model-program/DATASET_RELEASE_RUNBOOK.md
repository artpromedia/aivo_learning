# Dataset Release Runbook — Rights & Privacy Gates

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- **Code:** `ml/src/aivo_ml/corpus/rights.py` + `release_gates.py` (EXTENDS the
  existing corpus system — manifest.py remains the corpus of record; dedup.py
  and contamination.py do the similarity work).
- **Status:** gates implemented and proven on synthetic fixtures (27 tests).
  No real dataset has been released — no rights-cleared production corpus
  exists (`BLOCKED_REAL_ENV`/`HOLD` per the truth file).

## 1. The rights record (per source, mandatory)

Every corpus source must have a `SourceRights` row: source id · owner ·
origin · license or contractual grant · commercial-training permission ·
child-data status · consent/authorization basis · permitted purposes ·
retention rule · deletion rule · jurisdiction · reviewer · review date ·
source hash · included document hashes · excluded document hashes ·
revocation status — plus the structural flags the gates read
(pseudonymized-only, raw photographs, raw voice recordings, behavioral-history
granularity, copyrighted-textbook review state, unresolved deletion requests).

## 2. Fail-closed release gates

`release_dataset()` refuses (with the failure bundle preserved) on ANY of:

- missing rights record; rights-record shape defects;
- commercial-training permission not `granted` (`unclear` blocks);
- prohibited/revoked source (tombstones stay in the manifest as evidence);
- `model_training` absent from permitted purposes;
- child data without verified-parental-consent or school-authorization;
- **pseudonymized-only records — a pseudonymous learner ID alone is NOT
  de-identification**;
- direct identifiers (emails, phone numbers, SSNs, street addresses, DOBs);
- indirect learner identifiers (learner names/honorifics, learner PINs,
  student and district IDs, IEP document identifiers, diagnosis language,
  parent/care-team communications);
- exact behavioral histories; raw photograph / voice-recording references;
- unreviewed copyrighted textbook content;
- evaluation contamination / test-answer leakage (n-gram overlap against the
  held-out suite);
- unresolved deletion requests;
- unsigned release (no keyring) unless explicitly allowed for dev.

## 3. The eight release artifacts

Every run (released OR refused) produces: de-identification report (masked
excerpts only) · rights ledger · exclusion manifest · deduplication report ·
contamination report · memorization-risk report (labeled heuristic) · dataset
manifest · dataset receipt (signed; outcome `released` or `refused`).

## 4. Rules of the road

- All tests use SYNTHETIC fixtures; no real learner content may enter tests
  or committed artifacts (enforced by review + the identifier gates themselves).
- The QLoRA entry point refuses any dataset whose receipt is not a SIGNED
  `released` receipt with a matching manifest digest (`qlora.py`).
- The de-identification report masks every excerpt (`mask_excerpt`) — the
  report of a leak must not itself re-leak.
