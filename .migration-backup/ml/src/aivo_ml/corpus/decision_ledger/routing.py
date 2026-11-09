"""Reviewer routing by risk (CC-23).

Cards are routed to reviewer ROLES — never to people. The roles are exactly
the plan-approval roles the CC-24 downloader recognises
(:data:`aivo_ml.acquisition.plan_verification.PLAN_APPROVAL_ROLES`):

  * ``legal-compliance`` — legal / rights review (every card);
  * ``platform-admin`` — the second rights-reviewer seat a TRAINING grant
    needs (CC-11 two-person rule: ``RIGHTS_REVIEWER_ROLES``);
  * ``curriculum`` — grade-band / domain placement, official frameworks,
    neurodiversity-safe pedagogy;
  * ``privacy`` — child or personal data, learner-interaction data;
  * ``ml-data`` — contamination, duplication, quality, budgets.

A discovery agent identity can never sit in any of these seats;
:func:`is_discovery_identity` is the shared rule ``signatures.py`` enforces.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from aivo_ml.acquisition.plan_verification import PLAN_APPROVAL_ROLES
from aivo_ml.corpus.source_cards import RIGHTS_REVIEWER_ROLES, TRAINING_GRANT_REQUIRED_APPROVALS

LEGAL_ROLE = "legal-compliance"
ADMIN_ROLE = "platform-admin"
CURRICULUM_ROLE = "curriculum"
PRIVACY_ROLE = "privacy"
ML_DATA_ROLE = "ml-data"

REVIEWER_ROLES: tuple[str, ...] = PLAN_APPROVAL_ROLES
RISK_TIERS: tuple[str, ...] = ("low", "medium", "high", "critical")

#: Authority kinds whose material needs a curriculum reviewer's placement.
OFFICIAL_AUTHORITY_KINDS: frozenset[str] = frozenset(
    {
        "national_ministry",
        "state_education_agency",
        "standards_consortium",
        "curriculum_agency",
        "examination_board",
        "district_authority",
    }
)
#: Authority kinds whose content may carry contributor personal data.
PERSONAL_DATA_PRONE_KINDS: frozenset[str] = frozenset({"community_platform", "individual_author"})

#: Identity shapes that are TOOLS, not reviewers. ``cc13-discovery-extractor/1``,
#: ``CC-13``, ``cli:source_cards``, ``cc-23-consolidation``, ``*-agent``,
#: ``*-bot``, anything carrying ``automation`` / ``extractor`` / ``discovery``.
_DISCOVERY_IDENTITY_RES: tuple[re.Pattern[str], ...] = (
    re.compile(r"^cc-?\d{2}(\b|[-_/:.]|$)", re.IGNORECASE),
    re.compile(
        r"(^|[-_/:. ])(agent|bot|automation|extractor|discovery|consolidat\w*)($|[-_/:. ])",
        re.IGNORECASE,
    ),
    re.compile(r"^cli:", re.IGNORECASE),
    re.compile(r"/\d+(\.\d+){0,2}$"),  # tool/version form
)


def is_discovery_identity(identity: str, known: Iterable[str] = ()) -> bool:
    """True when ``identity`` is a discovery / import / consolidation tool
    identity — by shape, or because the ledger recorded it as one."""
    ident = str(identity or "").strip()
    if not ident:
        return True
    folded = ident.casefold()
    for name in known:
        if str(name or "").strip().casefold() == folded:
            return True
    return any(rx.search(ident) for rx in _DISCOVERY_IDENTITY_RES)


@dataclass(frozen=True)
class RoutingDecision:
    risk_tier: str
    required_roles: tuple[str, ...]
    approvals_required: int
    rationale: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "riskTier": self.risk_tier,
            "requiredRoles": list(self.required_roles),
            "distinctRightsReviewersRequired": self.approvals_required,
            "rationale": list(self.rationale),
        }


def route(
    card: Mapping[str, Any],
    proposed_option: str,
    issue_codes: Iterable[str],
    contamination_hit: bool = False,
    conflict_count: int = 0,
    effective: Mapping[str, Any] | None = None,
) -> RoutingDecision:
    """Reviewer roles and risk tier for one card given its PROPOSED option
    (``plan_builder.DECISION_OPTIONS`` key), its CC-11 issue codes, whether
    the contamination screen hit it and how many licence conflicts it carries.
    """
    codes = set(issue_codes)
    eff = dict(effective or {})
    roles: list[str] = [LEGAL_ROLE]
    why: list[str] = ["rights: every source needs legal/rights review"]
    training_like = proposed_option in (
        "generative_training",
        "embedding_pairs",
        "kt_policy_research",
    )
    approvals = 1
    if training_like:
        roles.append(ADMIN_ROLE)
        roles.append(ML_DATA_ROLE)
        approvals = TRAINING_GRANT_REQUIRED_APPROVALS
        why.append(
            f"training acquisition: {TRAINING_GRANT_REQUIRED_APPROVALS} distinct rights reviewers "
            f"({', '.join(RIGHTS_REVIEWER_ROLES)}) + ML-data review"
        )
    kind = str((card.get("authority") or {}).get("kind", ""))
    privacy = card.get("privacy") or {}
    child = str(eff.get("childData") or privacy.get("childData") or "none")
    personal = str(eff.get("personalData") or privacy.get("personalData") or "none")
    if child != "none" or personal != "none" or proposed_option == "kt_policy_research":
        roles.append(PRIVACY_ROLE)
        why.append(f"privacy: childData={child}, personalData={personal}, option={proposed_option}")
    if kind in PERSONAL_DATA_PRONE_KINDS and PRIVACY_ROLE not in roles:
        roles.append(PRIVACY_ROLE)
        why.append(f"privacy: authority kind {kind} may carry contributor personal data")
    if kind in OFFICIAL_AUTHORITY_KINDS or proposed_option in (
        "reference_rag",
        "generative_training",
        "embedding_pairs",
    ):
        roles.append(CURRICULUM_ROLE)
        why.append(
            "curriculum: grade-band / domain placement and framework alignment"
            if kind not in OFFICIAL_AUTHORITY_KINDS
            else f"curriculum: official authority material ({kind})"
        )
    if contamination_hit or proposed_option == "evaluation_only":
        if ML_DATA_ROLE not in roles:
            roles.append(ML_DATA_ROLE)
        why.append("ml-data: evaluation-registry / contamination screen")
    if conflict_count:
        why.append(f"legal: {conflict_count} conflicting licence claim(s) recorded")

    hard = {
        c
        for c in codes
        if c.startswith(
            (
                "licence.model_training_prohibited",
                "licence.noncommercial",
                "licence.no_derivatives",
                "robots.disallows",
                "privacy.personal_data_present",
                "terms.expired",
            )
        )
    }
    if proposed_option == "rejection" or hard:
        tier = "critical"
    elif (
        proposed_option == "hold"
        or any(
            c.endswith("_unclear")
            or c
            in (
                "licence.ambiguous",
                "licence.rights_not_established",
                "licence.identifier_unresolved",
                "third_party.unresolved",
            )
            for c in codes
        )
        or conflict_count
    ):
        tier = "high"
    elif training_like or contamination_hit or child != "none" or personal != "none":
        tier = "medium"
    else:
        tier = "low"
    return RoutingDecision(tier, tuple(dict.fromkeys(roles)), approvals, tuple(why))


def union_required_roles(decisions: Iterable[RoutingDecision]) -> tuple[str, ...]:
    """Every role at least one routed card requires — the roles a PLAN must
    carry signatures from."""
    out: list[str] = []
    for d in decisions:
        for role in d.required_roles:
            if role not in out:
                out.append(role)
    return tuple(sorted(out, key=REVIEWER_ROLES.index))
