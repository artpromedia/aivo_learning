"""EP-17: educational-quality reports and their structural rights independence."""
from __future__ import annotations

import copy
import inspect
import json

import pytest

from aivo_ml.corpus import edu_quality
from aivo_ml.corpus.edu_quality import (
    EduQualityDocumentDecision,
    EduQualityReport,
    RightsIndependenceError,
    apply_quality_report,
    rights_independence_note,
)


def make_report() -> EduQualityReport:
    return EduQualityReport(
        classifier_id="fineweb-edu-classifier",
        classifier_revision="r2",
        classifier_digest="sha256:" + "ab" * 32,
        threshold_version="edu-threshold-v1",
        language="en",
        generated_at="2026-08-15T00:00:00+00:00",
        per_document=[
            EduQualityDocumentDecision("doc-b", 3.7, "include"),
            EduQualityDocumentDecision("doc-a", 0.4, "exclude", "score below threshold"),
        ],
    )


def make_manifest_doc() -> dict:
    """A corpus-manifest-shaped document with real rights fields."""
    return {
        "corpus_id": "demo-corpus",
        "sources": [
            {
                "id": "src-1",
                "license": "cc-by-4.0",
                "license_url": "https://example.org/license",
                "license_ref": None,
                "revoked_at": None,
                "chars": 1000,
            },
            {
                "id": "src-2",
                "license": "commercial-grant",
                "license_ref": "agreement-77",
                "revoked_at": None,
                "chars": 2000,
            },
        ],
        "notes": "demo",
    }


class TestReportDocument:
    def test_valid_report_is_clean(self):
        assert make_report().validate() == []

    def test_digest_is_deterministic_and_content_addressed(self):
        first, second = make_report(), make_report()
        assert first.digest() == second.digest()
        assert first.digest().startswith("sha256:")
        second.per_document[0].decision = "exclude"
        second.per_document[0].reason = "flipped"
        assert first.digest() != second.digest()

    def test_camel_case_document_shape(self):
        doc = make_report().to_dict()
        assert set(doc) == {
            "classifierId", "classifierRevision", "classifierDigest",
            "thresholdVersion", "language", "generatedAt", "perDocument",
        }
        assert [d["docId"] for d in doc["perDocument"]] == ["doc-a", "doc-b"]

    def test_validate_catches_everything_at_once(self):
        report = make_report()
        report.classifier_digest = "not-a-digest"
        report.threshold_version = " "
        report.per_document.append(EduQualityDocumentDecision("doc-a", 1.0, "keep"))
        report.per_document.append(
            EduQualityDocumentDecision("doc-c", float("nan"), "exclude", "")
        )
        issues = report.validate()
        assert any(i.startswith("classifier-digest-not-content-addressed") for i in issues)
        assert "missing-threshold-version" in issues
        assert "duplicate-doc-id:doc-a" in issues
        assert "unknown-decision:doc-a:'keep'" in issues
        assert "non-finite-score:doc-c" in issues
        assert "exclusion-without-reason:doc-c" in issues


class TestRightsIndependence:
    def test_apply_annotates_and_rights_fields_stay_byte_identical(self):
        manifest = make_manifest_doc()
        before = copy.deepcopy(manifest)
        report = make_report()
        annotated = apply_quality_report(manifest, report)
        # The input document was not mutated at all.
        assert manifest == before
        # Every rights field is BYTE-identical before and after.
        rights_before = json.dumps(before["sources"], sort_keys=True).encode()
        rights_after = json.dumps(annotated["sources"], sort_keys=True).encode()
        assert rights_before == rights_after
        # The annotation is attached, and only annotates.
        annotation = annotated["eduQuality"]
        assert annotation["reportDigest"] == report.digest()
        assert annotation["decisions"] == {"doc-a": "exclude", "doc-b": "include"}
        assert set(annotated) == set(before) | {"eduQuality"}

    def test_apply_raises_on_rights_shaped_annotation_key(self):
        for key in ("license", "licenseState", "training_rights", "grantNote",
                    "copyrightCleared"):
            with pytest.raises(RightsIndependenceError):
                apply_quality_report(make_manifest_doc(), make_report(),
                                     annotation_key=key)

    def test_apply_refuses_an_invalid_report(self):
        report = make_report()
        report.per_document[0].decision = "approve-rights"  # not a thing
        with pytest.raises(ValueError, match="invalid quality report"):
            apply_quality_report(make_manifest_doc(), report)

    def test_module_imports_no_rights_machinery(self):
        """Structural independence: the module never imports the corpus
        license/rights modules — it cannot see rights, so it cannot
        launder them."""
        source = inspect.getsource(edu_quality)
        assert "from .manifest" not in source
        assert "from aivo_ml.corpus.manifest" not in source
        assert "TRAINING_LICENSE_ALLOWLIST" not in source

    def test_note_says_quality_never_approves_rights(self):
        note = rights_independence_note()
        for word in ("copyright", "license", "privacy", "training rights"):
            assert word in note
        assert "never approve" in note
