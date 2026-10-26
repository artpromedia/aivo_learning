"""CC-12 consumer follow-up — ai-svc forwards the learner's EXPLICIT curriculum
evidence (``districtId`` / ``schoolId`` / ``language``) to curriculum-svc and
fails closed on an explicit unresolved verdict.

Pinned here:
  * non-US: the pins ride ``/jurisdictions/resolve`` AND ``/lookup`` as the
    query params curriculum-svc's routes accept (``districtId``, ``schoolId``,
    ``language``) — nothing is sent for a pin the caller does not know;
  * an explicit ``409`` ``status: "unresolved"`` body (e.g.
    ``language_selection_required`` for a multilingual national edition)
    degrades to EMPTY grounding — no US fallback, no guess;
  * US ZIP path: ``/districts/resolve`` gets the ZIP plus a pinned
    ``districtId`` (BX10: curriculum-svc honours it when it is one of the
    ZIP's candidate districts) and the pins ride ``/lookup`` (where an
    explicit ``districtId`` outranks the ZIP);
  * a ZIP that spans districts (``409``) with a pinned ``districtId`` falls
    back to ``/jurisdictions/resolve`` on the pins instead of grounding empty;
  * US without a ZIP but with a persisted ``districtId``: resolved through
    ``/jurisdictions/resolve`` instead of grounding empty;
  * a resolved authority with NO seeded district scope (``districtId: null``)
    is an honest empty result, not an error;
  * ``routes/generate.py`` threads the pins from the district-context payload
    into both callers and never invents them.

Run with:  pytest services/ai-svc/tests/test_curriculum_grounding_pins.py -v
"""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from fastapi import HTTPException

from ai_svc.routes import generate as generate_mod
from ai_svc.services import curriculum_client

EMPTY = {"district": None, "gradeBand": None, "subjects": {}, "status": "unavailable"}


def _patch_async_client(monkeypatch: pytest.MonkeyPatch, transport: httpx.MockTransport) -> None:
    real_init = httpx.AsyncClient.__init__

    def _wrapped(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        kwargs["transport"] = transport
        real_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", _wrapped)


def _resolved_body(district_id: str | None, *, language: str = "ar") -> dict[str, Any]:
    return {
        "status": "resolved",
        "country": "AE",
        "region": "Dubai",
        "districtId": district_id,
        "districtName": "Dubai (KHDA)" if district_id else None,
        "frameworkCode": "UAE-MOE",
        "frameworkName": "UAE Ministry of Education",
        "authority": {"authorityId": "ae-moe", "edition": "2024", "language": language},
        "coverage": {"state": "registered", "contentServed": False},
    }


def _unresolved_body(reason: str, **extra: Any) -> dict[str, Any]:
    return {
        "detail": {
            "status": "unresolved",
            "reason": reason,
            "selectionRequired": True,
            "candidates": [{"authorityId": "ae-moe"}],
            "message": "select a language",
            "graphVersion": "cag-test",
            **extra,
        }
    }


class _Recorder:
    """Records every request curriculum-svc would have seen."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, str]]] = []

    def record(self, request: httpx.Request) -> dict[str, str]:
        params = dict(request.url.params.items())
        self.calls.append((request.url.path, params))
        return params

    def paths(self) -> list[str]:
        return [p for p, _ in self.calls]

    def params_for(self, suffix: str) -> list[dict[str, str]]:
        return [p for path, p in self.calls if path.endswith(suffix)]


class TestPinsForwardedNonUs:
    @pytest.mark.asyncio
    async def test_pins_ride_resolve_and_lookup(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            params = rec.record(request)
            if request.url.path.endswith("/jurisdictions/resolve"):
                return httpx.Response(200, json=_resolved_body("ae-dubai"))
            if request.url.path.endswith("/lookup"):
                if params.get("subject") == "math":
                    return httpx.Response(
                        200,
                        json={
                            "district": {"id": "ae-dubai"},
                            "skills": [{"id": "uae-moe.math.g1.numbers", "label": "Numbers to 20"}],
                            "contentPacks": [],
                        },
                    )
                return httpx.Response(200, json={"skills": [], "contentPacks": []})
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            country="AE",
            region="Dubai",
            grade_level="Grade-1",
            district_id="ae-dubai",
            school_id="school-7",
            language="ar",
        )
        assert out["district"]["id"] == "ae-dubai"
        assert out["subjects"]["math"][0]["id"] == "uae-moe.math.g1.numbers"

        (resolve_params,) = rec.params_for("/jurisdictions/resolve")
        assert resolve_params["country"] == "AE"
        assert resolve_params["region"] == "Dubai"
        assert resolve_params["districtId"] == "ae-dubai"
        assert resolve_params["schoolId"] == "school-7"
        assert resolve_params["language"] == "ar"
        assert "zipCode" not in resolve_params

        lookups = rec.params_for("/lookup")
        assert lookups, "lookup must be called once the jurisdiction resolves"
        for lp in lookups:
            assert lp["country"] == "AE"
            assert lp["districtId"] == "ae-dubai"
            assert lp["schoolId"] == "school-7"
            assert lp["language"] == "ar"
            assert "zipCode" not in lp

    @pytest.mark.asyncio
    async def test_unknown_pins_are_not_sent(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            rec.record(request)
            if request.url.path.endswith("/jurisdictions/resolve"):
                return httpx.Response(200, json=_resolved_body("ng-lagos-state", language="en"))
            return httpx.Response(200, json={"skills": [], "contentPacks": []})

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        await curriculum_client.load_curriculum_grounding(
            country="NG",
            region="Lagos",
            grade_level="Primary-3",
            district_id="  ",
            language=None,
            learner_id="   ",
            class_id=None,
        )
        for _path, params in rec.calls:
            assert "districtId" not in params
            assert "schoolId" not in params
            assert "language" not in params
            assert "learnerId" not in params
            assert "classId" not in params


class TestOverlayPinsForwarded:
    """F12-3: learnerId / classId select curriculum OVERLAYS (GL-A4-6) and
    ride ``/lookup`` only — never the jurisdiction / district resolvers."""

    @pytest.mark.asyncio
    async def test_learner_and_class_pins_ride_lookup_only(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            params = rec.record(request)
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    200,
                    json={
                        "zipCode": "55101",
                        "district": {"id": "d1", "name": "D1", "state": "MN"},
                    },
                )
            if request.url.path.endswith("/lookup"):
                if params.get("subject") == "math":
                    return httpx.Response(
                        200, json={"skills": [{"id": "m.accel", "label": "Accelerated"}]}
                    )
                return httpx.Response(200, json={"skills": []})
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="55101",
            grade_level="K",
            learner_id="learner-1",
            class_id="class-1",
        )
        assert out["subjects"]["math"][0]["id"] == "m.accel"
        (district_params,) = rec.params_for("/districts/resolve")
        assert "learnerId" not in district_params
        assert "classId" not in district_params
        lookups = rec.params_for("/lookup")
        assert lookups
        for lp in lookups:
            assert lp["learnerId"] == "learner-1"
            assert lp["classId"] == "class-1"


class TestResolutionContract:
    """F12-3: the lookup's CC-12 resolution block and curriculumVersion are
    captured onto the grounding dict instead of being dropped."""

    @staticmethod
    def _lookup_body(resolution_status: str) -> dict[str, Any]:
        return {
            "district": {"id": "ae-dubai", "name": "Dubai (KHDA)", "state": "Dubai"},
            "skills": [{"id": "uae-moe.math.g1.numbers", "label": "Numbers to 20"}],
            "contentPacks": [],
            "curriculumVersion": "cag-2026.01",
            "resolution": {
                "status": resolution_status,
                "authority": {
                    "authorityId": "ae-moe",
                    "authorityVersionId": "ae-moe-2024",
                    "language": "ar",
                },
                "graphVersion": "cag-2026.01",
            },
        }

    @pytest.mark.asyncio
    async def test_resolution_and_version_are_captured(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("/jurisdictions/resolve"):
                return httpx.Response(200, json=_resolved_body("ae-dubai"))
            if request.url.path.endswith("/lookup"):
                if request.url.params.get("subject") == "math":
                    return httpx.Response(200, json=self._lookup_body("resolved"))
                return httpx.Response(200, json={"skills": [], "contentPacks": []})
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            country="AE", region="Dubai", grade_level="Grade-1", language="ar"
        )
        assert out["status"] == "grounded"
        assert out["curriculumVersion"] == "cag-2026.01"
        assert out["resolution"] == {
            "status": "resolved",
            "authority": {
                "authorityId": "ae-moe",
                "versionId": "ae-moe-2024",
                "language": "ar",
            },
            "graphVersion": "cag-2026.01",
            "standardsProvenance": None,
        }
        # Non-US: curriculum-svc sends no standards provenance, none is invented.
        assert out["standardsProvenance"] == {}

    @pytest.mark.asyncio
    async def test_standards_provenance_is_kept_per_grounded_subject(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """BX10: a never-adopted state's lookup says its anchors are Common
        Core taught as a stand-in (``ccss_proxy_for_tx``). The grounding keeps
        that per subject — the server answers it per subject — so the prompt
        builder can never present stand-in anchors as district-approved. Only
        the label and state code travel; the adult-only notice does not."""
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def _lookup(subject: str, provenance: str) -> dict[str, Any]:
            return {
                "skills": [{"id": f"ccss-{subject}.3.a.1", "label": "Anchor"}],
                "resolution": {
                    "status": "resolved",
                    "authority": {"authorityId": "us-ccss", "authorityVersionId": "us-ccss-2010"},
                    "graphVersion": "cag-2026.01",
                    "standardsProvenance": {
                        "framework": "us-ccss",
                        "provenance": provenance,
                        "stateCode": "TX",
                        "ccssRelationship": "adopted" if provenance == "ccss" else "never_adopted",
                        "adultNotice": "AIVO is teaching the Common Core State Standards here "
                        "as a stand-in: Texas sets its own standards ...",
                    },
                },
            }

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    200, json={"district": {"id": "4823640", "name": "HOUSTON ISD", "state": "TX"}}
                )
            if request.url.path.endswith("/lookup"):
                subject = request.url.params.get("subject")
                if subject == "math":
                    return httpx.Response(200, json=_lookup("math", "ccss_proxy_for_tx"))
                if subject == "ela":
                    return httpx.Response(200, json=_lookup("ela", "ccss"))
                return httpx.Response(200, json={"skills": [], "contentPacks": []})
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="77002", grade_level="3", subjects=("math", "ela", "science")
        )
        assert out["status"] == "grounded"
        assert out["standardsProvenance"] == {
            "math": {"provenance": "ccss_proxy_for_tx", "stateCode": "TX"},
            "ela": {"provenance": "ccss", "stateCode": "TX"},
        }
        assert out["resolution"]["standardsProvenance"] == {
            "provenance": "ccss_proxy_for_tx",
            "stateCode": "TX",
        }

    @pytest.mark.asyncio
    async def test_unresolved_lookup_resolution_is_unavailable_not_grounded(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """A 200 lookup served by district scope WITHOUT an exact authority
        pin (resolution.status == 'unresolved') may not claim grounding: the
        skills are dropped and the status is 'unavailable'."""
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("/jurisdictions/resolve"):
                return httpx.Response(200, json=_resolved_body("ae-dubai"))
            if request.url.path.endswith("/lookup"):
                body = self._lookup_body("unresolved")
                return httpx.Response(200, json=body)
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            country="AE", region="Dubai", grade_level="Grade-1"
        )
        assert out["subjects"] == {}
        assert out["status"] == "unavailable"
        assert out["resolution"]["status"] == "unresolved"


class TestGroundingStatusLabels:
    """F12-4: every return path carries grounded | general | unavailable."""

    @pytest.mark.asyncio
    async def test_resolved_with_no_matching_skills_is_general(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    200,
                    json={
                        "zipCode": "55101",
                        "district": {"id": "d1", "name": "D1", "state": "MN"},
                    },
                )
            return httpx.Response(200, json={"skills": [], "contentPacks": []})

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(zip_code="55101", grade_level="3")
        assert out["district"]["id"] == "d1"
        assert out["subjects"] == {}
        assert out["status"] == "general"

    @pytest.mark.asyncio
    async def test_resolved_with_unmappable_grade_is_general(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    200,
                    json={
                        "zipCode": "55101",
                        "district": {"id": "d1", "name": "D1", "state": "MN"},
                    },
                )
            raise AssertionError("no lookup may run without a grade band")

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="55101", grade_level="College"
        )
        assert out["district"]["id"] == "d1"
        assert out["status"] == "general"

    @pytest.mark.asyncio
    async def test_transport_error_is_unavailable(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ConnectError("svc down")

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(zip_code="55101", grade_level="K")
        assert out["status"] == "unavailable"
        assert out["subjects"] == {}


class TestUnresolvedFailsClosed:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "status,reason",
        [
            (409, "language_selection_required"),
            (409, "selection_required"),
            (404, "district_unknown"),
        ],
    )
    async def test_unresolved_verdict_degrades_to_empty(
        self, monkeypatch: pytest.MonkeyPatch, status: int, reason: str
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            rec.record(request)
            if request.url.path.endswith("/jurisdictions/resolve"):
                return httpx.Response(
                    status, json=_unresolved_body(reason, availableLanguages=["ar", "en"])
                )
            raise AssertionError("no content lookup may follow an unresolved verdict")

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            country="AE", region="Dubai", grade_level="Grade-1", district_id="ae-dubai"
        )
        assert out == EMPTY
        # curriculum-svc mounts its routers under /api/curriculum (BX10 follow-up).
        assert rec.paths() == ["/api/curriculum/jurisdictions/resolve"]
        # Never the US/ZIP path for a non-US learner.
        assert not any(p.endswith("/districts/resolve") for p in rec.paths())

    @pytest.mark.asyncio
    async def test_unresolved_body_reason_is_extracted_for_the_log(self) -> None:
        r = httpx.Response(409, json=_unresolved_body("language_selection_required"))
        assert curriculum_client._unresolved_reason(r) == "language_selection_required"
        assert curriculum_client._unresolved_reason(httpx.Response(409, text="nope")) is None
        assert curriculum_client._unresolved_reason(httpx.Response(409, json={"x": 1})) is None

    @pytest.mark.asyncio
    async def test_resolved_without_district_scope_is_honest_empty(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """Exact pins, no seeded district: curriculum-svc's /lookup answers
        ``district: null, skills: []`` — the grounding carries the resolution
        (district id None) and no invented anchors."""
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("/jurisdictions/resolve"):
                return httpx.Response(200, json=_resolved_body(None))
            if request.url.path.endswith("/lookup"):
                return httpx.Response(
                    200,
                    json={
                        "district": None,
                        "skills": [],
                        "contentPacks": [],
                        "resolution": {"status": "resolved"},
                    },
                )
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            country="SA", grade_level="Grade-1", language="ar"
        )
        assert out["district"] == {"id": None, "name": None, "state": "Dubai"}
        assert out["subjects"] == {}


class TestUsPath:
    @pytest.mark.asyncio
    async def test_zip_path_sends_pinned_district_to_resolve_and_pins_ride_lookup(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            params = rec.record(request)
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    200,
                    json={
                        "zipCode": "55101",
                        "district": {
                            "id": "mn-stpaul-public-schools",
                            "name": "SPPS",
                            "state": "MN",
                        },
                    },
                )
            if request.url.path.endswith("/lookup"):
                if params.get("subject") == "math":
                    return httpx.Response(
                        200,
                        json={"skills": [{"id": "ccss-math.K.CC.A.1", "label": "Count"}]},
                    )
                return httpx.Response(200, json={"skills": []})
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="55101",
            grade_level="K",
            country="US",
            district_id="mn-stpaul-public-schools",
            language="en",
        )
        assert out["district"]["id"] == "mn-stpaul-public-schools"
        assert "math" in out["subjects"]
        (district_params,) = rec.params_for("/districts/resolve")
        assert district_params == {"zipCode": "55101", "districtId": "mn-stpaul-public-schools"}
        for lp in rec.params_for("/lookup"):
            assert lp["zipCode"] == "55101"
            assert lp["districtId"] == "mn-stpaul-public-schools"
            assert lp["language"] == "en"
            assert "schoolId" not in lp
        assert not any(p.endswith("/jurisdictions/resolve") for p in rec.paths())

    @pytest.mark.asyncio
    async def test_split_zip_with_pinned_district_falls_back_to_the_pins(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """BX10: /districts/resolve answers 409 for a ZIP spanning districts.
        A learner with an explicit district still gets grounded on it."""
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            rec.record(request)
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    409,
                    json={"detail": {"reason": "postal_code_spans_districts", "candidates": []}},
                )
            if request.url.path.endswith("/jurisdictions/resolve"):
                body = _resolved_body("tx-houston-isd", language="en")
                body.update({"country": "US", "region": "TX", "districtName": "Houston ISD"})
                return httpx.Response(200, json=body)
            return httpx.Response(200, json={"skills": []})

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="77338", grade_level="4", country="US", district_id="tx-houston-isd"
        )
        assert out["district"] == {"id": "tx-houston-isd", "name": "Houston ISD", "state": "TX"}
        (resolve_params,) = rec.params_for("/jurisdictions/resolve")
        assert resolve_params == {"country": "US", "districtId": "tx-houston-isd"}

    @pytest.mark.asyncio
    async def test_split_zip_without_pins_grounds_empty(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            rec.record(request)
            if request.url.path.endswith("/districts/resolve"):
                return httpx.Response(
                    409, json={"detail": {"reason": "postal_code_spans_districts"}}
                )
            return httpx.Response(200, json={"skills": []})

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="77338", grade_level="4", country="US"
        )
        assert out["district"] is None
        assert not any(p.endswith("/jurisdictions/resolve") for p in rec.paths())

    @pytest.mark.asyncio
    async def test_district_id_without_zip_resolves_via_jurisdictions(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            rec.record(request)
            if request.url.path.endswith("/jurisdictions/resolve"):
                body = _resolved_body("tx-austin-isd", language="en")
                body.update({"country": "US", "region": "TX", "districtName": "Austin ISD"})
                return httpx.Response(200, json=body)
            return httpx.Response(200, json={"skills": []})

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(
            zip_code=None, grade_level="3", country="US", district_id="tx-austin-isd"
        )
        assert out["district"] == {"id": "tx-austin-isd", "name": "Austin ISD", "state": "TX"}
        (resolve_params,) = rec.params_for("/jurisdictions/resolve")
        assert resolve_params == {"country": "US", "districtId": "tx-austin-isd"}
        assert not any(p.endswith("/districts/resolve") for p in rec.paths())

    @pytest.mark.asyncio
    async def test_no_evidence_at_all_is_empty_without_a_call(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)

        def handler(request: httpx.Request) -> httpx.Response:
            raise AssertionError(f"unexpected call {request.url}")

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        out = await curriculum_client.load_curriculum_grounding(zip_code=None, grade_level="3")
        assert out == EMPTY


# ── routes/generate.py threads the pins from the district payload ──────────


class TestDistrictPins:
    def test_extracts_district_school_and_language(self) -> None:
        assert generate_mod._district_pins(
            {"districtId": " ae-dubai ", "schoolId": "school-7", "language": "ar"}
        ) == ("ae-dubai", "school-7", "ar")

    def test_curriculum_language_is_an_accepted_alias(self) -> None:
        assert generate_mod._district_pins({"curriculumLanguage": "en"}) == (None, None, "en")

    def test_absent_or_blank_is_none_never_invented(self) -> None:
        assert generate_mod._district_pins(None) == (None, None, None)
        assert generate_mod._district_pins({}) == (None, None, None)
        assert generate_mod._district_pins({"districtId": "", "schoolId": "  "}) == (
            None,
            None,
            None,
        )
        # assessment-svc's buildDistrictContext shape: districtId only.
        assert generate_mod._district_pins(
            {
                "districtId": "mn-stpaul-public-schools",
                "districtName": "SPPS",
                "region": "MN",
                "country": "US",
                "gradeLevel": "3",
            }
        ) == ("mn-stpaul-public-schools", None, None)

    def test_non_string_values_are_ignored(self) -> None:
        assert generate_mod._district_pins({"districtId": 12, "language": ["ar"]}) == (
            None,
            None,
            None,
        )


class _StopAfterGrounding(RuntimeError):
    """Raised by the fake LLM call so the route stops right after grounding.
    The routes wrap LLM failures in a 503 HTTPException, so either is the
    expected outcome — anything else means the request never reached the
    grounding call."""


_STOPPED = (_StopAfterGrounding, HTTPException)


def _capture_grounding(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    captured: dict[str, Any] = {}

    async def fake_grounding(**kwargs: Any) -> dict:
        captured.update(kwargs)
        return dict(EMPTY)

    async def stop(*_a: Any, **_k: Any) -> dict:
        raise _StopAfterGrounding("stop before any LLM call")

    monkeypatch.setattr(generate_mod, "load_curriculum_grounding", fake_grounding)
    # Both routes call the AIVO-only gateway (model policy), so that is the seam.
    monkeypatch.setattr(generate_mod, "generate_completion_self_hosted", stop)
    return captured


DISTRICT_CONTEXT = {
    "districtId": "ae-dubai",
    "districtName": "Dubai (KHDA)",
    "region": "Dubai",
    "country": "AE",
    "gradeLevel": "Grade-1",
    "curriculumFramework": "UAE-MOE",
    "curriculumAlignment": {},
}


class TestGenerateCallersThreadPins:
    @pytest.mark.asyncio
    async def test_generate_baseline_forwards_pins(self, monkeypatch: pytest.MonkeyPatch) -> None:
        captured = _capture_grounding(monkeypatch)
        req = generate_mod.BaselineRequest(
            parent_assessment={"functioningLevel": "STANDARD"},
            district={**DISTRICT_CONTEXT, "schoolId": "school-7", "language": "ar"},
            zip_code=None,
        )
        with pytest.raises(_STOPPED):
            await generate_mod.generate_baseline(req)
        assert captured["country"] == "AE"
        assert captured["region"] == "Dubai"
        assert captured["district_id"] == "ae-dubai"
        assert captured["school_id"] == "school-7"
        assert captured["language"] == "ar"
        assert captured["zip_code"] is None

    @pytest.mark.asyncio
    async def test_generate_baseline_passes_none_for_unknown_pins(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        captured = _capture_grounding(monkeypatch)
        req = generate_mod.BaselineRequest(
            parent_assessment={}, district=DISTRICT_CONTEXT, zip_code=None
        )
        with pytest.raises(_STOPPED):
            await generate_mod.generate_baseline(req)
        assert captured["district_id"] == "ae-dubai"
        assert captured["school_id"] is None
        assert captured["language"] is None

    @pytest.mark.asyncio
    async def test_generate_baseline_forwards_overlay_pins(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        captured = _capture_grounding(monkeypatch)
        req = generate_mod.BaselineRequest(
            parent_assessment={"learnerId": "lrn-9"},
            district={**DISTRICT_CONTEXT, "classId": "class-3"},
            zip_code=None,
        )
        with pytest.raises(_STOPPED):
            await generate_mod.generate_baseline(req)
        assert captured["learner_id"] == "lrn-9"
        assert captured["class_id"] == "class-3"

    @pytest.mark.asyncio
    async def test_generate_baseline_never_invents_overlay_pins(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        captured = _capture_grounding(monkeypatch)
        req = generate_mod.BaselineRequest(
            parent_assessment={}, district=DISTRICT_CONTEXT, zip_code=None
        )
        with pytest.raises(_STOPPED):
            await generate_mod.generate_baseline(req)
        assert captured["learner_id"] is None
        assert captured["class_id"] is None

    @pytest.mark.asyncio
    async def test_generate_discovery_chapter_forwards_pins(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        from ai_svc.services import baseline_generator

        captured = _capture_grounding(monkeypatch)
        # The discovery prompt builder wants a fully authored chapter; the
        # pins are threaded BEFORE it runs, so a stub keeps the test on point.
        monkeypatch.setattr(
            baseline_generator,
            "build_discovery_adventure_prompt",
            lambda *_a, **_k: ("system", "user"),
        )
        req = generate_mod.DiscoveryChapterRequest(
            parent_assessment={},
            chapter={"domain": "math", "title": "Numbers"},
            district={**DISTRICT_CONTEXT, "language": "ar"},
            zip_code=None,
        )
        with pytest.raises(_STOPPED):
            await generate_mod.generate_discovery_chapter(req)
        assert captured["district_id"] == "ae-dubai"
        assert captured["school_id"] is None
        assert captured["language"] == "ar"
        assert captured["subjects"] == ("math",)

    @pytest.mark.asyncio
    async def test_generate_discovery_chapter_forwards_overlay_pins(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        from ai_svc.services import baseline_generator

        captured = _capture_grounding(monkeypatch)
        monkeypatch.setattr(
            baseline_generator,
            "build_discovery_adventure_prompt",
            lambda *_a, **_k: ("system", "user"),
        )
        req = generate_mod.DiscoveryChapterRequest(
            parent_assessment={"learnerId": "lrn-9"},
            chapter={"domain": "math", "title": "Numbers"},
            district={**DISTRICT_CONTEXT, "classId": "class-3"},
            zip_code=None,
        )
        with pytest.raises(_STOPPED):
            await generate_mod.generate_discovery_chapter(req)
        assert captured["learner_id"] == "lrn-9"
        assert captured["class_id"] == "class-3"
