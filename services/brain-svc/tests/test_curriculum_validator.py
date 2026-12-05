"""Tests for the curriculum validator (ADR 0041) and its integration into
the curriculum engine.

Proves the core agentic-safety guarantee: brain-svc cannot emit a standard
code that is absent from the curriculum-svc catalogue. A hallucinated code
(``NG-FAKE.9.99``) is dropped; a real catalogue code passes.

Run with:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_curriculum_validator.py -v
"""

from __future__ import annotations

import json
from unittest.mock import MagicMock

import httpx
import pytest

from brain_svc.routes import curriculum as curriculum_routes
from brain_svc.services import curriculum_engine, curriculum_validator, next_grade
from tests._governed_fakes import make_learner_scope

# ── Pure validation ───────────────────────────────────────────────────


class TestValidateNodes:
    def test_drops_hallucinated_code_keeps_real(self):
        proposed = [
            {"code": "ng-nerdc.math.p3.number.addition", "description": "Add 3-digit numbers"},
            {"code": "NG-FAKE.9.99", "description": "A standard the model invented"},
        ]
        valid = {"ng-nerdc.math.p3.number.addition", "ng-nerdc.math.p3.number.fractions"}
        result = curriculum_validator.validate_nodes(proposed, valid)
        accepted_codes = [n["code"] for n in result.accepted]
        rejected_codes = [r["code"] for r in result.rejected]
        assert accepted_codes == ["ng-nerdc.math.p3.number.addition"]
        assert rejected_codes == ["NG-FAKE.9.99"]
        assert result.rejected[0]["reason"] == "not_in_catalogue"

    def test_no_fuzzy_matching(self):
        # A near-miss is still rejected — we never "round" to a real code.
        proposed = [{"code": "ng-nerdc.math.p3.number.addition "}]  # trailing space stripped
        valid = {"ng-nerdc.math.p3.number.addition"}
        assert len(curriculum_validator.validate_nodes(proposed, valid).accepted) == 1
        proposed2 = [{"code": "ng-nerdc.math.p3.number.add"}]  # truncated
        assert curriculum_validator.validate_nodes(proposed2, valid).accepted == []

    def test_missing_code_rejected(self):
        result = curriculum_validator.validate_nodes([{"description": "no code"}], {"x"})
        assert result.accepted == []
        assert result.rejected[0]["reason"] == "missing_code"

    def test_accepts_id_or_code_key(self):
        valid = {"real.1"}
        assert len(curriculum_validator.validate_nodes([{"id": "real.1"}], valid).accepted) == 1


# ── fetch_valid_codes (mocked transport) ──────────────────────────────


def _patch_async_client(monkeypatch, transport: httpx.MockTransport) -> None:
    real_init = httpx.AsyncClient.__init__

    def _wrapped(self, *args, **kwargs):
        kwargs["transport"] = transport
        real_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", _wrapped)


class TestFetchValidCodes:
    @pytest.mark.asyncio
    async def test_returns_skill_ids_on_200(self, monkeypatch):
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={"skills": [{"id": "ng-nerdc.math.p3.number.addition"}, {"id": "x.2"}]},
            )

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        codes = await curriculum_validator.fetch_valid_codes(subject="math", grade_band="Primary-3")
        assert codes == {"ng-nerdc.math.p3.number.addition", "x.2"}

    @pytest.mark.asyncio
    async def test_returns_none_on_non_200(self, monkeypatch):
        _patch_async_client(monkeypatch, httpx.MockTransport(lambda r: httpx.Response(404)))
        codes = await curriculum_validator.fetch_valid_codes(subject="math", grade_band="K")
        assert codes is None

    @pytest.mark.asyncio
    async def test_returns_none_on_transport_error(self, monkeypatch):
        def boom(request):
            raise httpx.ConnectError("svc down")

        _patch_async_client(monkeypatch, httpx.MockTransport(boom))
        assert await curriculum_validator.fetch_valid_codes(subject="math", grade_band="K") is None

    @pytest.mark.asyncio
    async def test_refuses_unscoped_lookup(self):
        # Without subject/gradeBand there is nothing to scope by.
        assert await curriculum_validator.fetch_valid_codes() is None

    @pytest.mark.asyncio
    async def test_unconfirmed_six_digit_postal_code_is_not_a_us_zip(self, monkeypatch):
        def unexpected_lookup(_):
            pytest.fail("unconfirmed postal code must not reach the catalogue as ZIP evidence")

        _patch_async_client(monkeypatch, httpx.MockTransport(unexpected_lookup))
        assert await curriculum_validator.fetch_valid_codes(
            subject="math", grade_band="3", postal_code="100001",
        ) is None


PROD_BASE = "http://curriculum-svc:3000"  # infra/k8s/web/base/svc-urls-configmap.yaml


def _curriculum_svc(requests: list[httpx.Request], skill_ids: list[str]):
    """Answer like curriculum-svc: its routers live ONLY under /api/curriculum
    (curriculum_svc/main.py), so the bare root ``/lookup`` is a 404."""

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if request.url.path != "/api/curriculum/lookup":
            return httpx.Response(404, json={"detail": "Not Found"})
        return httpx.Response(200, json={"skills": [{"id": s} for s in skill_ids]})

    return httpx.MockTransport(handler)


class _Rows:
    def __init__(self, rows):
        self._rows = list(rows)

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)


class _LearnerOnlyDB:
    """The house SQL-substring fake: the learner row, nothing else (no
    calendar, no assignments, no pacing plan) — unknown SQL returns []."""

    def __init__(self, learner):
        self.learner = learner

    def execute(self, stmt, params=None):
        if "FROM learners WHERE id" in str(stmt):
            return _Rows([self.learner])
        return _Rows([])


@pytest.mark.asyncio
@pytest.mark.parametrize("alignment_district", [None, "district-pinned-in-alignment"])
async def test_pull_standards_uses_stored_location_and_instruction_language(
    monkeypatch, alignment_district
):
    learner_id = "learner-location-test"
    valid_code = "ng-nerdc.math.p3.number.addition"
    alignment = {"standards": "NERDC"}
    if alignment_district:
        alignment["districtId"] = alignment_district
    row = {
        "curriculum_framework": "NERDC",
        "curriculum_alignment": alignment,
        "grade_level": "Primary-3",
        "country": "NG",
        "region": "Lagos",
        "district_id": "ng-lagos-state",
        "zip_code": "100001",
        "instruction_language": "en-NG",
    }
    db = MagicMock()
    prompts: list[str] = []

    def execute(stmt, params):
        sql = str(stmt)
        if "FROM learners WHERE id" in sql:
            assert params == {"lid": learner_id}
            for column in ("country", "region", "district_id", "zip_code"):
                assert column in sql
            assert "preferred_instruction_language" in sql
            assert "AS instruction_language" in sql
            return _Rows([row])
        return _Rows([])

    async def completion(**kwargs):
        prompts.append(kwargs["user_prompt"])
        return {
            "content": json.dumps({"standards": [{"code": valid_code}, {"code": "invented.1"}]})
        }

    db.execute.side_effect = execute
    monkeypatch.setattr(curriculum_routes, "verify_learner_access", lambda *_: None)
    monkeypatch.setattr(
        curriculum_routes,
        "_curriculum_scope",
        lambda *_: make_learner_scope(purpose="curriculum_scaffold"),
    )
    monkeypatch.setattr(curriculum_engine, "generate_completion", completion)
    seen: list[httpx.Request] = []
    _patch_async_client(monkeypatch, _curriculum_svc(seen, [valid_code]))

    pulled = await curriculum_routes.pull_curriculum_standards(
        learner_id, curriculum_routes.CurriculumPullRequest(subject="Math"), db=db, auth=MagicMock()
    )

    assert len(seen) == 1
    assert dict(seen[0].url.params) == {
        "subject": "math",
        "gradeBand": "Primary-3",
        "country": "NG",
        "region": "Lagos",
        "postalCode": "100001",
        "districtId": alignment_district or "ng-lagos-state",
        "language": "en-NG",
    }
    assert pulled["standards"]["standards"] == [{"code": valid_code}]
    db.commit.assert_called_once_with()
    assert len(prompts) == 1
    for location in (
        "Country: NG",
        "Lagos",
        "en-NG",
        "100001",
        "ng-lagos-state",
        alignment_district,
    ):
        if location:
            assert location not in prompts[0]


GRADE4_SKILLS = [
    {
        "id": "ccss.math.4.nf.a.1",
        "label": "Equivalent fractions",
        "gradeBand": "4",
        "source": "CCSS.Math.Content.4.NF.A.1",
    },
    {
        "id": "ccss.math.4.nf.a.2",
        "label": "Compare fractions",
        "gradeBand": "4",
        "source": "CCSS.Math.Content.4.NF.A.2",
    },
]


async def _zip_77002(subject, grade_band, **_kw):
    return {
        "status": "resolved",
        "district": {
            "id": "tx-houston-isd",
            "leaid": "4823640",
            "name": "HOUSTON ISD",
            "state": "TX",
        },
        "standardsProvenance": {
            "framework": "us-ccss",
            "provenance": "ccss_proxy_for_tx",
            "stateCode": "TX",
            "stateStandardsIngested": False,
        },
        "skills": GRADE4_SKILLS,
        "units": next_grade.units_from_skills(GRADE4_SKILLS, "math", "4"),
        "candidates": [],
    }


async def _no_units(*_a, **_k):
    return []


class TestLookupPath:
    """Production 404 regression: the validator used ``{base}/lookup`` while
    curriculum-svc serves ``{base}/api/curriculum/lookup`` and production's
    base is the service ROOT, so every validation 404'd and the standards
    were dropped (``catalogue_unavailable_standards_dropped``)."""

    @pytest.mark.asyncio
    async def test_validator_requests_exactly_the_api_curriculum_lookup(self, monkeypatch):
        monkeypatch.setenv("CURRICULUM_SVC_URL", PROD_BASE)
        seen: list[httpx.Request] = []
        _patch_async_client(monkeypatch, _curriculum_svc(seen, ["ccss.math.4.nf.a.1"]))
        codes = await curriculum_validator.fetch_valid_codes(
            subject="math", grade_band="4", district_id="4823640"
        )
        assert codes == {"ccss.math.4.nf.a.1"}
        assert len(seen) == 1
        assert str(seen[0].url.copy_with(query=None)) == f"{PROD_BASE}/api/curriculum/lookup"
        assert dict(seen[0].url.params) == {
            "subject": "math",
            "gradeBand": "4",
            "districtId": "4823640",
        }

    @pytest.mark.asyncio
    async def test_validator_wrapper_forwards_requested_instruction_language(self, monkeypatch):
        code = "gb-wales.math.y4.number.addition"
        seen: list[httpx.Request] = []
        _patch_async_client(monkeypatch, _curriculum_svc(seen, [code]))

        result = await curriculum_validator.validate_against_catalogue(
            [{"id": code}],
            subject="math",
            grade_band="4",
            country="GB",
            region="Wales",
            postal_code="CF10 1EP",
            district_id="gb-wales",
            language="cy-GB",
        )

        assert result.accepted == [{"id": code}]
        assert len(seen) == 1
        assert dict(seen[0].url.params) == {
            "subject": "math",
            "gradeBand": "4",
            "country": "GB",
            "region": "Wales",
            "postalCode": "CF10 1EP",
            "districtId": "gb-wales",
            "language": "cy-GB",
        }

    @pytest.mark.asyncio
    async def test_validator_prefers_confirmed_country_to_stale_us_district(self, monkeypatch):
        seen: list[httpx.Request] = []
        _patch_async_client(monkeypatch, _curriculum_svc(seen, []))

        await curriculum_validator.fetch_valid_codes(
            subject="math", grade_band="3", country="NG", region="Lagos",
            postal_code="100001", district_id="4823640", language="en",
        )

        assert len(seen) == 1
        assert dict(seen[0].url.params) == {
            "subject": "math", "gradeBand": "3", "country": "NG", "region": "Lagos",
            "postalCode": "100001", "language": "en",
        }

    @pytest.mark.asyncio
    async def test_the_base_is_read_at_call_time_never_cached_at_import(self, monkeypatch):
        seen: list[httpx.Request] = []
        _patch_async_client(monkeypatch, _curriculum_svc(seen, ["x.1"]))
        monkeypatch.setenv("CURRICULUM_SVC_URL", "http://curriculum-a:3000/")
        await curriculum_validator.fetch_valid_codes(subject="math", grade_band="4")
        monkeypatch.setenv("CURRICULUM_SVC_URL", "http://curriculum-b:3000")
        await curriculum_validator.fetch_valid_codes(subject="math", grade_band="4")
        monkeypatch.delenv("CURRICULUM_SVC_URL")
        assert next_grade.curriculum_lookup_url() == "http://localhost:3013/api/curriculum/lookup"
        assert [str(r.url.copy_with(query=None)) for r in seen] == [
            "http://curriculum-a:3000/api/curriculum/lookup",
            "http://curriculum-b:3000/api/curriculum/lookup",
        ]

    @pytest.mark.asyncio
    async def test_a_200_keeps_the_standards_with_no_degradation_reason(self, monkeypatch):
        # The resolver's DEFAULT validator (validate_codes=None) end to end:
        # the ZIP tier serves grade-4 catalogue units, the real
        # validate_against_catalogue asks curriculum-svc, the 200 keeps them.
        from brain_svc.services.curriculum_resolver import resolve_curriculum_context

        monkeypatch.setenv("CURRICULUM_SVC_URL", PROD_BASE)
        seen: list[httpx.Request] = []
        _patch_async_client(
            monkeypatch, _curriculum_svc(seen, ["ccss.math.4.nf.a.1", "ccss.math.4.nf.a.2"])
        )
        learner = {
            "tenant_id": "33333333-3333-3333-3333-333333333333",
            "grade_level": "4",
            "upcoming_grade": None,
            "academic_year": "2026-2027",
            "curriculum_framework": None,
            "curriculum_alignment": {},
            "schooling_mode": "homeschool",
            "subject_source_policies": {},
            "summer_bridge_preference": None,
            "jurisdiction": None,
            "district_id": None,
            "district_name": None,
            "school_id": None,
            "zip_code": "77002",
            "country": "US",
            "region": "TX",
            "affiliation_status": None,
        }
        ctx = await resolve_curriculum_context(
            _LearnerOnlyDB(learner),
            "L1",
            "math",
            on_date="2026-10-07",
            fetch_units=_no_units,
            fetch_jurisdiction=_zip_77002,
        )
        assert ctx["curriculumSourceTier"] == "zip_jurisdiction"
        assert ctx["standards"] == ["CCSS.Math.Content.4.NF.A.1", "CCSS.Math.Content.4.NF.A.2"]
        assert ctx["degradationReason"] is None
        assert ctx["provenance"]["degradationReason"] is None
        assert [str(r.url.copy_with(query=None)) for r in seen] == [
            f"{PROD_BASE}/api/curriculum/lookup"
        ]
        assert seen[0].url.params["gradeBand"] == "4"

    @pytest.mark.asyncio
    @pytest.mark.parametrize("code", ["4.NBT.B.5", "CCSS.Math.Content.4.NBT.B.5"])
    async def test_a_published_versions_codes_are_kept_on_a_school_day(self, monkeypatch, code):
        # The main in-school path: a published school curriculum whose
        # objective code is publish-validated (validation_status = valid) and
        # stored in the teacher's notation. The lookup answers catalogue
        # skill ids ("ccss.math.4.nbt.b.5"), so re-checking the stored code
        # against it dropped every one silently (resolved, no standards, no
        # reason). Publish-validated codes are kept as stored, not re-checked.
        from brain_svc.services.curriculum_resolver import resolve_curriculum_context
        from tests.test_curriculum_assignment_tiers import (
            FakeDB,
            _assignment,
            _learner,
            _plan,
            _week,
        )

        monkeypatch.setenv("CURRICULUM_SVC_URL", PROD_BASE)
        seen: list[httpx.Request] = []
        _patch_async_client(monkeypatch, _curriculum_svc(seen, ["ccss.math.4.nbt.b.5"]))
        units = [
            {
                "id": "unit-1",
                "term_number": 1,
                "order_index": 0,
                "title": "Multi-Digit Multiplication",
                "duration_weeks": 3,
                "topics": ["area models"],
                "vocabulary": ["product"],
                "pacing_start": "2025-09-22",
                "pacing_end": "2025-10-12",
            }
        ]
        objectives = [
            {
                "id": "obj-1",
                "unit_id": "unit-1",
                "order_index": 0,
                "objective_text": "Multiply a four-digit number by a one-digit number",
                "requirement": "required",
                "standard_codes": [code],
            }
        ]
        db = FakeDB(
            learner=_learner(),
            plan=_plan(),
            current_week=_week(unit_title="Multi-Digit Multiplication"),
            assignments=[_assignment()],
            version_units=units,
            unit_objectives=objectives,
        )
        ctx = await resolve_curriculum_context(
            db, "L1", "math", on_date="2025-10-01", fetch_units=_no_units
        )
        assert ctx["sourceStatus"] == "published" and ctx["curriculumVersionId"] == "ver-1"
        assert [o["standardCodes"] for o in ctx["objectiveDetails"]] == [[code]]
        assert ctx["standards"] == [code]
        assert ctx["degradationReason"] is None
        assert ctx["resolutionState"] == "resolved"
        # Nothing left to check: the stored verdict is the catalogue's.
        assert seen == []

    @pytest.mark.asyncio
    async def test_the_old_bare_path_answer_is_what_dropped_the_standards(self, monkeypatch):
        # What every production validation got before the fix: a 404 → the
        # catalogue counts as unavailable → nothing unvalidated is emitted.
        _patch_async_client(monkeypatch, httpx.MockTransport(lambda r: httpx.Response(404)))
        result = await curriculum_validator.validate_against_catalogue(
            [{"code": "ccss.math.4.nf.a.1"}], subject="math", grade_band="4"
        )
        assert result.catalogue_available is False and result.accepted == []


class TestValidateAgainstCatalogue:
    @pytest.mark.asyncio
    async def test_unavailable_catalogue_emits_nothing(self, monkeypatch):
        async def _none(**kwargs):
            return None

        monkeypatch.setattr(curriculum_validator, "fetch_valid_codes", _none)
        result = await curriculum_validator.validate_against_catalogue(
            [{"code": "anything"}], subject="math", grade_band="K"
        )
        assert result.catalogue_available is False
        assert result.accepted == []


# ── Engine integration (real litellm import; LLM call mocked) ──────────


class TestEngineRejectsHallucinatedCodes:
    @pytest.mark.asyncio
    async def test_extract_drops_codes_absent_from_catalogue(self, monkeypatch):
        async def fake_completion(**kwargs):
            return {
                "content": json.dumps(
                    {
                        "standards": [
                            {"code": "ng-nerdc.math.p3.number.addition", "description": "Add"},
                            {"code": "NG-FAKE.9.99", "description": "Invented"},
                        ]
                    }
                )
            }

        async def fake_valid_codes(**kwargs):
            return {"ng-nerdc.math.p3.number.addition"}

        # Mock the LLM call boundary and the catalogue fetch — NOT litellm.
        monkeypatch.setattr(curriculum_engine, "generate_completion", fake_completion)
        monkeypatch.setattr(curriculum_engine, "fetch_valid_codes", fake_valid_codes)

        out = await curriculum_engine.extract_curriculum_standards(
            framework="NG-NERDC",
            standards_code="NG-NERDC",
            subject="math",
            grade_level="Primary-3",
            country="NG",
            region="Lagos",
        )
        codes = [s["code"] for s in out["standards"]]
        assert codes == ["ng-nerdc.math.p3.number.addition"]
        assert out["validation"]["catalogue_available"] is True
        assert [r["code"] for r in out["validation"]["rejected"]] == ["NG-FAKE.9.99"]

    @pytest.mark.asyncio
    async def test_extract_emits_nothing_when_catalogue_unavailable(self, monkeypatch):
        async def fake_completion(**kwargs):
            return {"content": json.dumps({"standards": [{"code": "ccss.math.k.cc.a.1"}]})}

        async def no_codes(**kwargs):
            return None

        monkeypatch.setattr(curriculum_engine, "generate_completion", fake_completion)
        monkeypatch.setattr(curriculum_engine, "fetch_valid_codes", no_codes)

        out = await curriculum_engine.extract_curriculum_standards(
            framework="US-CCSS", standards_code="CCSS", subject="math", grade_level="K"
        )
        assert out["standards"] == []
        assert out["validation"]["catalogue_available"] is False
