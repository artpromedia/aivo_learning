# synthetic-e2e — approve → finalize → verify with a SYNTHETIC key on a FIXTURE plan

Nothing here is real: the plan was built from two synthetic CC-11 fixture cards
(`ml/tests/fixtures/source-cards/gb-nc-2014-{collection,maths-ks1}.json`) in a
scratch directory (`consolidate --first-ledger`), the four routed seats were
signed by synthetic reviewer ids (`u-reviewer-1..4`) with the throw-away key
`synthetic-test-key-never-a-real-secret` and the issuer `u-issuer-z`, and none
of the signed files is committed. Only the CLI reports are kept, to prove the
verifier's behaviour (exit codes in `../exit-codes.txt`, lines 28–44):

Ledger binding (review-fix round 2 — `approve`, `finalize` and `verify` bind the
plan to the ledger it was drafted from; the policy never falls back to
"no roles required"):

- `finalize-two-seats-no-ledger-flag-refused.txt` — the review's reproduction:
  two seats signed (`legal-compliance`, `platform-admin`), `finalize` run WITHOUT
  `--ledger`. The sibling `source-decision-ledger.json` binds by default and every
  routed role is still required: `routed-role-unsigned:curriculum; …:ml-data`,
  exit 1, no file written (previously exit 0 with `requiredRoles: []`);
- `finalize-no-ledger-reachable-refused.txt` — the envelope copied to a directory
  without a ledger: exit 2, nothing written;
- `finalize-other-ledger-refused.txt` — `--ledger` pointing at the committed
  588-card ledger (not this plan's): `ledger:digest-mismatch`, exit 1, nothing
  written;
- `finalize-synthetic-key.json` — all four seats signed: the pinned digest
  `finalize` prints (hand-off value), `ledgerBound: true`, `requiredRoles` from
  the bound ledger;
- `verify-finalized-no-ledger-refused.json` — the right pin, the finalized
  envelope copied away from its ledger: `ledger:missing:…`, REFUSED;
- `verify-finalized-other-ledger-refused.json` — the right pin, `--ledger` = the
  committed 588-card ledger: `ledger:digest-mismatch`, REFUSED;
- `verify-swapped-ledger-digest-refused.json` — `plan.sourceDecisionLedgerDigest`
  rewritten inside the payload: the binding breaks AND the signature and pin
  break (`ledger:digest-mismatch`, `cc24:plan-digest-mismatch`,
  `cc24:plan-signature:payload-digest-mismatch`), REFUSED.

Out-of-band pin (review-fix round 1):

- `verify-finalized-no-pin-refused.json` — the finalized envelope WITHOUT `--expected-digest`
  is REFUSED (`pin:expected-digest-not-supplied`, `cc24:plan-digest-not-pinned`): the
  envelope's own `pinnedDigest` is never the expectation;
- `verify-finalized-wrong-pin-refused.json` — a wrong out-of-band digest is REFUSED;
- `verify-finalized-out-of-band-pin-verified.json` — the printed digest passed out of band
  VERIFIES (exit 0; `ledgerBound: true`, ledger found by default next to the plan);
- `verify-tampered-resigned-pin-refused.json` — an entry edited after signing with the
  envelope's `pinnedDigest` rewritten still fails the out-of-band pin and the signature;
- `verify-finalized-no-keyring-refused.json` — the right pin without a key is
  `unverifiable` (fails closed).

What the signatures here prove — and do not: the keyring is a SHARED program key,
so a signed approval proves that a key holder vouched for `(planId, entriesDigest)`
under a self-declared approver id; two distinct approver ids are a policy fact,
not a cryptographic proof of two people (`ACQUISITION_APPROVAL_RUNBOOK.md` §2).

The committed plan `../../approved-acquisition-plan.json` is untouched by this demo:
`status: NOT_APPROVED`, `pinnedDigest: null`, `review-signatures/signed/` empty.
