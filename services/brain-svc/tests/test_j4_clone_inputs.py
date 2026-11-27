"""J4: the clone worker and route build the Virtual Brain from real evidence."""
from unittest.mock import MagicMock

from brain_svc.models.schemas import BrainCloneRequest
from brain_svc.services.clone_inputs import hydrate_clone_request
from brain_svc.services.clone_pipeline import _fold_evidence_supports, derive_functioning_level


class _R:
    def __init__(self, first=None, rows=None):
        self._first = first
        self._rows = rows or []

    def mappings(self):
        m = MagicMock()
        m.first.return_value = self._first
        m.all.return_value = self._rows
        return m


def _db(handlers):
    db = MagicMock()

    def execute(query, params=None):
        sql = " ".join(str(query).split())
        for substring, result in handlers:
            if substring in sql:
                return result
        return _R()

    db.execute.side_effect = execute
    return db


NON_VERBAL_LEARNER = [
    ("FROM learners WHERE id", _R({"tenant_id": "t_1", "functioning_level": "NON_VERBAL"})),
    ("FROM parent_assessments", _R({
        "id": "pa_1", "communication_mode": "aac", "device_interaction": "assisted",
        "response_method": "switch", "attention_span": "short", "diagnoses": '["autism"]', "responses": "{}",
    })),
    ("FROM learner_profiles", _R({"theta_placement": -1.2, "subject_thetas": '{"math": -1.4}', "baseline_completed_at": "2026-11-20"})),
    ("FROM teacher_assessments", _R(rows=[{
        "id": "ta_1", "submitted_by": "u_t", "teacher_role": "Special Ed Teacher",
        "strengths": '["matching"]', "challenges": "[]", "accommodations": '["visual schedule"]', "observations": "Calm with routine.",
    }])),
    ("FROM iep_profiles", _R({"id": "iep_1", "accommodations": '["AAC device", "extended time"]', "recommended_functioning_level": "NON_VERBAL"})),
]


def test_worker_request_is_hydrated_with_every_evidence_source():
    request = BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1")
    loaded = hydrate_clone_request(_db(NON_VERBAL_LEARNER), request)
    assert set(loaded) == {"learner_functioning_level", "parent_assessment", "baseline", "teacher_assessments", "iep_profile"}
    assert request.functioning_level == "NON_VERBAL"
    assert request.parent_assessment_data.communicationMode == "aac"
    assert request.baseline_placement["subjectThetas"] == {"math": -1.4}
    assert request.informant_assessments[0].role == "teacher"
    assert request.informant_assessments[0].accommodations == ["visual schedule"]
    assert request.iep_accommodations == ["AAC device", "extended time"]
    assert request.iep_profile_id == "iep_1"


def test_non_verbal_learner_with_iep_gets_a_non_verbal_brain_with_those_supports():
    request = BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1")
    hydrate_clone_request(_db(NON_VERBAL_LEARNER), request)
    level, source = derive_functioning_level(request.parent_assessment_data, request.functioning_level)
    assert (level, source) == ("NON_VERBAL", "explicit")
    xai: dict = {"rai_compliance": {"data_sources": []}}
    accommodations = _fold_evidence_supports(request, [], xai)
    assert {"AAC device", "extended time"} <= set(accommodations)
    assert "Finalised IEP accommodations" in xai["rai_compliance"]["data_sources"]
    assert xai["baseline_placement"]["theta"] == -1.2


def test_iep_recommended_level_backs_a_standard_learner_row():
    handlers = [("FROM learners WHERE id", _R({"tenant_id": "t_1", "functioning_level": "STANDARD"})), *NON_VERBAL_LEARNER[4:]]
    request = BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1")
    hydrate_clone_request(_db(handlers), request)
    assert request.functioning_level == "NON_VERBAL"


def test_caller_supplied_inputs_are_kept():
    request = BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1", iep_accommodations=["read aloud"])
    hydrate_clone_request(_db(NON_VERBAL_LEARNER), request)
    assert request.iep_accommodations == ["read aloud"]


def test_no_evidence_loads_nothing():
    request = BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1")
    assert hydrate_clone_request(_db([]), request) == []
    assert request.functioning_level == "STANDARD"


def test_parent_adjustment_note_is_folded_into_the_rebuild():
    request = BrainCloneRequest(learner_id="lrn_1", parent_adjustment_note="She reads better with larger text.")
    xai = {"rai_compliance": {"data_sources": []}}
    _fold_evidence_supports(request, [], xai)
    assert xai["parent_adjustment"] == {"note": "She reads better with larger text."}
    assert "Parent adjustment note" in xai["rai_compliance"]["data_sources"]


def test_the_brain_carries_parent_reported_interests_and_interest_signals():
    from brain_svc.services.clone_pipeline import _build_interests

    handlers = [
        *NON_VERBAL_LEARNER[:1],
        ("FROM parent_assessments", _R({
            "id": "pa_2", "communication_mode": "verbal", "device_interaction": "independent",
            "response_method": "touch", "attention_span": "typical", "diagnoses": "[]",
            "responses": '{"interests.interests": {"v": ["Soccer", "Dinosaurs"]}}',
        })),
        ("FROM learner_interest_signals", _R(rows=[{"slug": "soccer"}, {"slug": "minecraft"}])),
    ]
    request = BrainCloneRequest(learner_id="lrn_2", tenant_id="t_1")
    loaded = hydrate_clone_request(_db(handlers), request)
    assert "interest_signals" in loaded
    assert request.interest_signals == ["soccer", "minecraft"]
    assert _build_interests(request.parent_assessment_data, request.interest_signals) == [
        {"label": "Soccer", "source": "parent_assessment"},
        {"label": "Dinosaurs", "source": "parent_assessment"},
        {"label": "minecraft", "source": "interest_signal"},
    ]
    assert _build_interests(None, []) == []
