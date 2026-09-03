"""Source decision ledger — consolidating discovery into a human-approved
acquisition plan (CC-23).

CC-13 … CC-22 discovered ~600 candidate sources and carded each one (CC-11
training-source cards: immutable retrieval evidence, verbatim licence
snapshot digest, tri-state rights facts, an automation SUGGESTION and no
decision). This package turns those cards into ONE ledger and ONE bounded,
source/version-specific acquisition plan that the CC-24 downloader will act
on only once humans have signed it:

  * :mod:`consolidate` — imports every card through the CC-11 validator and
    the idempotent offline registry, runs the automated checks (rights,
    privacy, third-party, trademark, quality, language, coverage,
    duplication, contamination, maintenance) and writes the ledger;
  * :mod:`dedup` — canonical identities: (authority, edition/version,
    source URL, evidence digest) duplicate groups, shared-asset groups, and
    the retry index that stops a HOLD / REJECTED source from coming back
    under another URL;
  * :mod:`conflict_resolution` — conflicting licence claims (matrix vs
    evidence, mission recommendation vs automation, siblings on one URL,
    wrapper vs item) are recorded with BOTH pieces of evidence and the
    NARROWER permission is chosen until an authorized reviewer decides;
  * :mod:`routing` — risk tiers and the reviewer ROLES (never people) each
    card must reach: legal/rights, curriculum, privacy, ML-data;
  * :mod:`signatures` — separation of duties and two-person approval on
    top of the CC-24 plan signature contract: a discovery agent, the
    importer, the consolidator or the plan signer can never approve, one
    person holds one role, an empty slot is never an approval;
  * :mod:`plan_builder` — the seven explicit decision options and their
    permitted model families / purposes, the bounded first-wave budgets
    (documents, bytes, rate, exclusions, stop conditions — every number with
    its estimation basis) and the CC-24 schema-valid plan draft;
  * :mod:`outreach` — authority outreach packets for blocked high-value
    sources asking precisely for the rights the program needs.

Nothing here decides anything or fetches anything. Every decision in the
ledger is ``PENDING_HUMAN_REVIEW`` until a signed human decision exists;
the plan is ``NOT_APPROVED`` until the roles routed for it have signed and
the issuer's signature and pinned digest exist. Stdlib-only.
"""

from __future__ import annotations

from aivo_ml.corpus.decision_ledger.consolidate import (
    LEDGER_VERSION,
    ConsolidationResult,
    consolidate,
    ledger_digest,
)
from aivo_ml.corpus.decision_ledger.dedup import (
    RetryIndex,
    canonical_host,
    canonical_url,
    dedup_key,
    retry_identity,
)
from aivo_ml.corpus.decision_ledger.plan_builder import (
    DECISION_OPTIONS,
    PLAN_ENVELOPE_VERSION,
    refused_uses,
)
from aivo_ml.corpus.decision_ledger.signatures import (
    ApprovalPolicyRefused,
    approval_policy_issues,
    is_discovery_identity,
    verify_signed_plan,
)

__all__ = [
    "DECISION_OPTIONS",
    "LEDGER_VERSION",
    "PLAN_ENVELOPE_VERSION",
    "ApprovalPolicyRefused",
    "ConsolidationResult",
    "RetryIndex",
    "approval_policy_issues",
    "canonical_host",
    "canonical_url",
    "consolidate",
    "dedup_key",
    "is_discovery_identity",
    "ledger_digest",
    "refused_uses",
    "retry_identity",
    "verify_signed_plan",
]
