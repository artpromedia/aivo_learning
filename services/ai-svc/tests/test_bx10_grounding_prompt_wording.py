"""BX10 — the baseline prompt never claims district approval the server
did not make.

``curriculum_client.load_curriculum_grounding`` keeps what curriculum-svc
says each subject's anchors ARE (``standardsProvenance[subject]``):
``state_standards`` (the state's own gate-cleared pack), ``ccss`` (evidenced
adoption) or ``ccss_proxy_for_<st>`` (Common Core taught as a stand-in for a
state that never adopted, withdrew or is unverified). The prompt block
(``baseline_generator._format_curriculum_grounding_block``) used to head
every grounded block "District-Aligned Curriculum Anchors" and tell the model
"The learner's district has approved the skill nodes below" — for ZIP 77002
(HOUSTON ISD, ``ccss_proxy_for_tx`` on every subject) a claim the server
contradicts. The district-approved wording now renders only when every
rendered subject is ``state_standards`` / ``ccss`` and a district resolved.
"""

from __future__ import annotations

from typing import Any

import httpx
import pytest

from ai_svc.services import curriculum_client
from ai_svc.services.baseline_generator import (
    _format_curriculum_grounding_block,
    build_baseline_generation_prompt,
    build_discovery_adventure_prompt,
)

APPROVAL_CLAIMS = ("district has approved", "district-approved", "district-aligned")
STAND_IN = "Common Core anchors (stand-in for the state's own standards)"

PARENT = {
    "communicationMode": "verbal",
    "deviceInteraction": "independent",
    "functioningLevel": "STANDARD",
    "attentionSpan": "typical",
    "diagnoses": [],
    "responses": {"pref-1": ["soccer"]},
}
CHAPTER = {
    "id": "nova_number_galaxy",
    "title": "Nova's Number Galaxy",
    "domain": "math",
    "sceneDescription": "A starfield of numbers.",
    "tutorKey": "nova",
}

MATH = [
    {
        "id": "ccss-math.3.OA.A.1",
        "label": "Interpret products",
        "summary": "Interpret 5 x 7 as 5 groups of 7.",
        "prerequisites": ["ccss-math.2.OA.C.4"],
    }
]
ELA = [
    {
        "id": "ccss-ela.3.RL.1",
        "label": "Ask and answer questions",
        "summary": "",
        "prerequisites": [],
    }
]
HOUSTON = {"id": "4823640", "name": "HOUSTON ISD", "state": "TX"}


def _grounding(
    provenance: dict[str, str | None],
    *,
    district: dict[str, Any] | None = HOUSTON,
    subjects: dict[str, list[dict]] | None = None,
    **extra: Any,
) -> dict[str, Any]:
    return {
        "district": district,
        "gradeBand": "3",
        "subjects": subjects if subjects is not None else {"math": MATH},
        "status": "grounded",
        "standardsProvenance": {
            subj: {"provenance": value, "stateCode": (district or {}).get("state")}
            for subj, value in provenance.items()
            if value is not None
        },
        **extra,
    }


def _claims(text: str) -> list[str]:
    low = text.lower()
    return [claim for claim in APPROVAL_CLAIMS if claim in low]


class TestStandInNeverClaimsApproval:
    def test_ccss_proxy_for_tx_never_renders_district_approval(self) -> None:
        out = _format_curriculum_grounding_block(
            {
                "district": HOUSTON,
                "gradeBand": "3",
                "subjects": {"math": MATH},
                "status": "grounded",
                "standardsProvenance": {
                    "math": {"provenance": "ccss_proxy_for_tx", "stateCode": "TX"}
                },
            }
        )
        assert _claims(out) == []
        assert f"### math — {STAND_IN}" in out
        assert "never describe them as the district's or the state's approved standards" in out
        # Still grounded: the anchors and the anchoring rules are unchanged.
        assert "## Curriculum Anchors (district HOUSTON ISD / state TX / grade band 3)" in out
        assert "ccss-math.3.OA.A.1" in out
        assert "builds on ccss-math.2.OA.C.4" in out
        assert "Do NOT invent standard codes" in out

    def test_one_stand_in_subject_withholds_approval_from_the_whole_block(self) -> None:
        out = _format_curriculum_grounding_block(
            _grounding(
                {"math": "ccss_proxy_for_tx", "ela": "ccss"}, subjects={"math": MATH, "ela": ELA}
            )
        )
        assert _claims(out) == []
        assert f"### math — {STAND_IN}" in out
        # The ccss subject says what the server said — and no more.
        assert "### ela — Common Core anchors (the state's adopted standards)" in out

    def test_missing_provenance_is_a_stand_in_not_approval(self) -> None:
        out = _format_curriculum_grounding_block(_grounding({"math": None}))
        assert _claims(out) == []
        assert f"### math — {STAND_IN}" in out

    def test_a_subject_missing_from_provenance_withholds_approval(self) -> None:
        out = _format_curriculum_grounding_block(
            _grounding({"math": "state_standards"}, subjects={"math": MATH, "ela": ELA})
        )
        assert _claims(out) == []
        assert "### math — the state's own standards" in out
        assert f"### ela — {STAND_IN}" in out

    def test_unknown_provenance_fails_closed(self) -> None:
        out = _format_curriculum_grounding_block(_grounding({"math": "certified-aligned"}))
        assert _claims(out) == []
        assert f"### math — {STAND_IN}" in out

    def test_state_standards_without_a_resolved_district_claims_no_approval(self) -> None:
        out = _format_curriculum_grounding_block(
            _grounding(
                {"math": "state_standards"}, district={"id": None, "name": None, "state": "ZZ"}
            )
        )
        assert _claims(out) == []
        assert "### math — the state's own standards" in out
        assert "stand-in" not in out

    def test_non_us_authority_is_never_called_common_core(self) -> None:
        """Outside the US curriculum-svc sends no provenance and the anchors
        are that country's framework: neither approval nor Common Core."""
        out = _format_curriculum_grounding_block(
            _grounding(
                {"math": None},
                district={"id": "ae-dubai", "name": "Dubai", "state": "Dubai"},
                resolution={
                    "status": "resolved",
                    "authority": {"authorityId": "ae-moe", "versionId": "ae-moe-2024"},
                },
            )
        )
        assert _claims(out) == []
        assert "### math — curriculum anchors" in out
        assert "Common Core" not in out


class TestApprovedStandardsKeepTheDistrictWording:
    def test_state_standards_grounding_still_renders_district_approval(self) -> None:
        out = _format_curriculum_grounding_block(
            _grounding(
                {"math": "state_standards"},
                district={"id": "us-zz-fixture-district", "name": "Fixture USD", "state": "ZZ"},
            )
        )
        assert "## District-Aligned Curriculum Anchors" in out
        assert "The learner's district has approved the skill nodes below for this grade." in out
        assert "### math — district-approved anchors" in out
        assert "stand-in" not in out

    def test_ccss_and_state_standards_together_render_district_approval(self) -> None:
        out = _format_curriculum_grounding_block(
            _grounding(
                {"math": "state_standards", "ela": "ccss"}, subjects={"math": MATH, "ela": ELA}
            )
        )
        assert "## District-Aligned Curriculum Anchors" in out
        assert "### math — district-approved anchors" in out
        assert "### ela — district-approved anchors" in out

    def test_approved_block_text_is_unchanged(self) -> None:
        """The approved wording is byte-for-byte the pre-BX10 block, so the
        prompt caches of approved learners are not invalidated."""
        out = _format_curriculum_grounding_block(_grounding({"math": "ccss"}))
        assert out == (
            "## District-Aligned Curriculum Anchors "
            "(district HOUSTON ISD / state TX / grade band 3)\n"
            "The learner's district has approved the skill nodes below for this grade.\n"
            "Anchor each generated question to ONE of these nodes when possible —\n"
            "include the skill id (e.g. `ccss-math.3.OA.A.1`) in the question's\n"
            "`standardRef` / `skillId` field and target the labelled skill in the\n"
            "question stem. Use the listed prerequisites to calibrate difficulty:\n"
            "items below grade level should target prerequisite skills; items at\n"
            "grade level should target the listed nodes; items above grade level\n"
            "should extend from them. Do NOT invent standard codes outside this list.\n"
            "\n"
            "### math — district-approved anchors\n"
            "  - **ccss-math.3.OA.A.1** — Interpret products: Interpret 5 x 7 as 5 groups "
            "of 7. — builds on ccss-math.2.OA.C.4"
        )

    def test_only_rendered_subjects_count(self) -> None:
        """A subject with no anchors is not rendered, so its provenance does
        not decide the block's wording."""
        out = _format_curriculum_grounding_block(
            _grounding(
                {"math": "state_standards", "ela": "ccss_proxy_for_tx"},
                subjects={"math": MATH, "ela": []},
            )
        )
        assert "### math — district-approved anchors" in out
        assert "### ela" not in out


class TestEveryPromptThatCarriesTheBlock:
    @pytest.mark.parametrize("builder", ["baseline", "discovery"])
    def test_stand_in_grounding_reaches_no_prompt_as_approval(self, builder: str) -> None:
        grounding = _grounding({"math": "ccss_proxy_for_tx"})
        if builder == "baseline":
            system, user = build_baseline_generation_prompt(PARENT, curriculum_grounding=grounding)
        else:
            system, user = build_discovery_adventure_prompt(
                PARENT, CHAPTER, curriculum_grounding=grounding
            )
        assert "ccss-math.3.OA.A.1" in system
        assert f"### math — {STAND_IN}" in system
        assert _claims(system) == []
        assert _claims(user) == []

    @pytest.mark.parametrize("builder", ["baseline", "discovery"])
    def test_state_standards_grounding_reaches_every_prompt_as_approval(self, builder: str) -> None:
        grounding = _grounding({"math": "state_standards"})
        if builder == "baseline":
            system, _ = build_baseline_generation_prompt(PARENT, curriculum_grounding=grounding)
        else:
            system, _ = build_discovery_adventure_prompt(
                PARENT, CHAPTER, curriculum_grounding=grounding
            )
        assert "The learner's district has approved the skill nodes below" in system


def _patch_async_client(monkeypatch: pytest.MonkeyPatch, transport: httpx.MockTransport) -> None:
    real_init = httpx.AsyncClient.__init__

    def _wrapped(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        kwargs["transport"] = transport
        real_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", _wrapped)


@pytest.mark.asyncio
async def test_houston_lookup_end_to_end_claims_no_approval(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The real client output for ZIP 77002 (HOUSTON ISD, ccss_proxy_for_tx
    on every subject) through the real formatter: grounded, never approved."""
    monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/districts/resolve"):
            return httpx.Response(200, json={"district": HOUSTON})
        if request.url.path.endswith("/lookup"):
            subject = request.url.params.get("subject")
            if subject not in ("math", "ela"):
                return httpx.Response(200, json={"skills": [], "contentPacks": []})
            return httpx.Response(
                200,
                json={
                    "skills": MATH if subject == "math" else ELA,
                    "resolution": {
                        "status": "resolved",
                        "authority": {
                            "authorityId": "us-ccss",
                            "authorityVersionId": "us-ccss-2010",
                        },
                        "graphVersion": "cag-2026.01",
                        "standardsProvenance": {
                            "framework": "us-ccss",
                            "provenance": "ccss_proxy_for_tx",
                            "stateCode": "TX",
                        },
                    },
                },
            )
        return httpx.Response(404)

    _patch_async_client(monkeypatch, httpx.MockTransport(handler))
    grounding = await curriculum_client.load_curriculum_grounding(
        zip_code="77002", grade_level="3", subjects=("math", "ela", "science")
    )
    assert grounding["status"] == "grounded"
    out = _format_curriculum_grounding_block(grounding)
    assert _claims(out) == []
    assert f"### math — {STAND_IN}" in out
    assert f"### ela — {STAND_IN}" in out
