"""CC-23 — reviewer routing by risk (roles, never people) and the discovery
identity rule that keeps tools out of every seat."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from aivo_ml.acquisition.plan_verification import PLAN_APPROVAL_ROLES
from aivo_ml.corpus.decision_ledger.routing import (
    ADMIN_ROLE,
    CURRICULUM_ROLE,
    LEGAL_ROLE,
    ML_DATA_ROLE,
    PRIVACY_ROLE,
    REVIEWER_ROLES,
    is_discovery_identity,
    route,
    union_required_roles,
)
from aivo_ml.corpus.source_cards import card_issues, effective_rights

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "source-cards"
NOW = "2026-09-01T00:00:00Z"


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    "identity",
    [
        "CC-13",
        "cc-14",
        "cc13-discovery-extractor/1",
        "cc22-benchmark-card-extractor/1",
        "cli:source_cards",
        "cli:consolidate_source_decisions",
        "cc-23-consolidate-source-decisions/1.0.0",
        "source-card-extractor/1",
        "ingest-bot",
        "acquisition agent",
        "automation",
        "",
        "   ",
    ],
)
def test_discovery_and_tool_identities_are_recognised_by_shape(identity):
    assert is_discovery_identity(identity)


@pytest.mark.parametrize(
    "identity", ["u-legal-a", "reviewer-7f3a", "j.doe.legal", "platform-admin-2"]
)
def test_human_reviewer_ids_are_not_discovery_identities(identity):
    assert not is_discovery_identity(identity)


def test_identities_the_ledger_recorded_as_tools_are_forbidden_whatever_their_shape():
    assert not is_discovery_identity("someone")
    assert is_discovery_identity("someone", known=["Someone"])


def test_roles_are_exactly_the_cc24_plan_approval_roles():
    assert REVIEWER_ROLES == PLAN_APPROVAL_ROLES
    assert {LEGAL_ROLE, ADMIN_ROLE, CURRICULUM_ROLE, PRIVACY_ROLE, ML_DATA_ROLE} == set(
        PLAN_APPROVAL_ROLES
    )


def _route(name: str, option: str, **kw):
    card = fixture(name)
    return route(
        card, option, card_issues(card, NOW), effective=effective_rights(card, [], NOW), **kw
    )


def test_training_acquisition_routes_to_two_rights_seats_plus_ml_data_and_curriculum():
    r = _route("gb-nc-2014-collection", "generative_training")
    assert r.required_roles[:3] == (LEGAL_ROLE, ADMIN_ROLE, ML_DATA_ROLE)
    assert CURRICULUM_ROLE in r.required_roles and PRIVACY_ROLE not in r.required_roles
    assert r.approvals_required == 2 and r.risk_tier == "medium"
    doc = r.to_dict()
    assert doc["distinctRightsReviewersRequired"] == 2 and doc["rationale"]


def test_hold_and_rejected_sources_route_to_legal_with_the_risk_tier_that_matches():
    hold = _route("ccss-terms-ambiguous", "hold")
    assert hold.required_roles[0] == LEGAL_ROLE and hold.risk_tier == "high"
    assert hold.approvals_required == 1 and ADMIN_ROLE not in hold.required_roles
    rejected = _route("robots-disallows", "rejection")
    assert rejected.risk_tier == "critical"
    nd = _route("im-nd-edition", "rejection")
    assert nd.risk_tier == "critical" and LEGAL_ROLE in nd.required_roles


def test_child_or_personal_data_and_kt_purposes_route_to_privacy():
    kt = _route("kt-research-dataset", "kt_policy_research")
    assert PRIVACY_ROLE in kt.required_roles and kt.approvals_required == 2
    hold_kt = _route("kt-research-dataset", "hold")
    assert PRIVACY_ROLE in hold_kt.required_roles  # child data possible on the card
    community = _route("robots-disallows", "hold")  # community_platform kind
    assert PRIVACY_ROLE in community.required_roles


def test_contamination_hits_and_evaluation_only_route_to_ml_data():
    r = _route("gb-nc-2014-collection", "evaluation_only", contamination_hit=True)
    assert ML_DATA_ROLE in r.required_roles
    assert any("contamination" in why for why in r.rationale)


def test_union_of_required_roles_is_ordered_by_the_closed_role_list():
    a = _route("gb-nc-2014-collection", "generative_training")
    b = _route("kt-research-dataset", "hold")
    assert union_required_roles([b, a]) == tuple(
        role
        for role in PLAN_APPROVAL_ROLES
        if role in set(a.required_roles) | set(b.required_roles)
    )
