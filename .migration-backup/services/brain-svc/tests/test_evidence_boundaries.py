"""ADR 0009 boundaries in the clone pipeline.

* A parent-reported diagnosis must NEVER become an IEP disability category
  (audit defect #10) — it stays in reportedContext, unverified.
* Role-tagged informant assessments carried on the contract fold into
  accommodations only (never mastery), with therapist recommendations pinned
  non-removable.
* The clone request contract carries the approved profile-revision pin.
"""
from brain_svc.models.schemas import (
    BrainCloneRequest,
    InformantAssessmentData,
    ParentAssessmentData,
)
from brain_svc.services.clone_pipeline import (
    _build_iep_profile,
    _fold_informant_assessments,
)


def _parent(**kwargs) -> ParentAssessmentData:
    base = {
        "communicationMode": "verbal",
        "deviceInteraction": "independent",
        "responseMethod": "typing",
        "diagnoses": ["autism_spectrum", "adhd"],
        "responses": {},
    }
    base.update(kwargs)
    return ParentAssessmentData(**base)


class TestReportedDiagnosesNeverBecomeCategories:
    def test_disability_categories_stay_empty(self):
        profile = _build_iep_profile(_parent(), "STANDARD", ["extra_processing_time"])
        assert profile["disabilityCategories"] == []

    def test_diagnoses_land_in_reported_context_unverified(self):
        profile = _build_iep_profile(_parent(), "STANDARD", [])
        labels = {r["label"] for r in profile["reportedContext"]}
        assert labels == {"autism_spectrum", "adhd"}
        for r in profile["reportedContext"]:
            assert r["verificationStatus"] == "unverified_report"

    def test_caregiver_attribution_preserved(self):
        profile = _build_iep_profile(
            _parent(submitterRelationship="caregiver"), "STANDARD", []
        )
        for r in profile["reportedContext"]:
            assert r["reportedByRole"] == "caregiver"

    def test_no_intake_stays_empty(self):
        assert _build_iep_profile(None, "STANDARD", []) == {}


class TestInformantFolding:
    def test_therapist_accommodations_fold_non_removable(self):
        xai: dict = {}
        acc = _fold_informant_assessments(
            [
                InformantAssessmentData(
                    role="therapist",
                    discipline="occupational",
                    accommodations=["Sensory breaks"],
                )
            ],
            [],
            xai,
        )
        assert "Sensory breaks" in acc
        decision = xai["accommodation_decisions"][0]
        assert decision["removable"] is False
        assert decision["source"] == "informant:therapist"

    def test_teacher_accommodations_fold_removable(self):
        xai: dict = {}
        _fold_informant_assessments(
            [InformantAssessmentData(role="teacher", accommodations=["Extended time"])],
            [],
            xai,
        )
        assert xai["accommodation_decisions"][0]["removable"] is True

    def test_informants_never_touch_mastery(self):
        # The fold function has no mastery parameter at all — adult input is
        # structurally unable to alter mastery/theta. This asserts the shape.
        import inspect

        params = inspect.signature(_fold_informant_assessments).parameters
        assert "mastery" not in " ".join(params.keys())


class TestCloneRequestContract:
    def test_contract_carries_revision_pin_and_informants(self):
        req = BrainCloneRequest(
            learner_id="l1",
            learning_profile_revision_id="rev-1",
            learning_profile_version=7,
            bundle_snapshot_id="snap-1",
            informant_assessments=[
                InformantAssessmentData(role="teacher", strengths=["patterns"]),
                InformantAssessmentData(role="therapist", discipline="speech"),
            ],
        )
        assert req.learning_profile_revision_id == "rev-1"
        assert req.learning_profile_version == 7
        assert req.bundle_snapshot_id == "snap-1"
        assert [i.role for i in req.informant_assessments] == ["teacher", "therapist"]

    def test_parent_data_carries_relationship(self):
        data = ParentAssessmentData(submitterRelationship="caregiver")
        assert data.submitterRelationship == "caregiver"
