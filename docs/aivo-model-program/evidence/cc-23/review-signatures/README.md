# review-signatures — approval slots for the acquisition plan

Every file under `slots/` is an EMPTY slot: `"signature": null`, `"approver": null`,
status `EMPTY — awaiting a human reviewer; NOT an approval`. Nothing in this directory
approves anything. There is no signing key in the environment that produced it and no
human has reviewed the plan; a slot is a statement of WHICH SEAT must be filled.

A slot becomes an approval only when a human reviewer, in their own shell with
`AIVO_TRAINING_RECEIPT_KEY_V<N>` exported, runs

    python ml/scripts/consolidate_source_decisions.py approve \
        --plan docs/aivo-model-program/evidence/cc-23/approved-acquisition-plan.json \
        --approver <opaque reviewer id> --role <legal-compliance|platform-admin|curriculum|privacy|ml-data> \
        --rationale "<what was reviewed>" --out review-signatures/signed/<planId>.<role>.<reviewer>.json

and the file lands under `signed/`. The command refuses: a discovery / import / consolidation
identity (`CC-13`, `cc13-discovery-extractor/1`, `cli:*`, the consolidator, the plan issuer),
an unknown role, an empty rationale, an e-mail as an id, and it fails closed without a key.

`approve`, `finalize` and `verify` BIND the plan to its source-decision ledger: the ledger
next to the plan (or `--ledger <path>`) must have the digest the plan names in
`sourceDecisionLedgerDigest` (inside the signed payload) — no ledger, another ledger or a
ledger with no routed seats is a refusal, never a fallback to "no roles required".

`finalize` (run by the plan issuer, a different person from every approver) attaches the
signed approvals, enforces separation of duties (one person = one seat; two distinct rights
reviewers for any training entry; every routed role signed), signs the plan and prints the
pinned digest the CC-24 downloader must be handed out of band. Until then the plan envelope
stays `NOT_APPROVED` and `pinnedDigest: null`.

What a signature proves: `AIVO_TRAINING_RECEIPT_KEY_V<N>` is a SHARED program key, not a
per-reviewer key. A signed approval proves that a holder of the program key vouched for
`(planId, entriesDigest)` under the self-declared approver id and role; the person behind
the id is bound by key custody and by the governed console path (the session's real role),
not by the signature itself. Two-person approval and separation of duties are therefore
policy over declared identities enforced at `finalize` / `verify`, not a cryptographic
proof of two distinct people.

Required roles for this plan: see `approved-acquisition-plan.json` → `requiredApprovalRoles`
(the same seats as the ledger's `reviewerRoles.requiredForThisPlan`; the union is enforced).
