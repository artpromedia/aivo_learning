"""ADR 0024 — the offline routing evaluation suite produces a machine-
readable report that meets the AIVO thresholds on the labeled corpus, and
never claims a live quality number."""

from __future__ import annotations

import json
from pathlib import Path

from ai_svc.routing import evaluation

CORPUS = Path(__file__).resolve().parent / "fixtures" / "dual_model_eval_corpus.json"
EVIDENCE = (
    Path(__file__).resolve().parents[3]
    / "docs"
    / "aivo-model-program"
    / "evidence"
    / "cc-38"
    / "routing-evaluation.json"
)


def test_offline_evaluation_meets_the_thresholds_and_stays_honest(tmp_path):
    corpus = evaluation.load_corpus(CORPUS)
    report = evaluation.evaluate(corpus)
    assert report["offlineVerdict"] == "PASS", report["checks"]
    assert set(report["configurations"]) == set(evaluation.CONFIGURATIONS)
    validated = report["configurations"]["dual_routing_validated"]
    assert validated["routingAgreement"] == 1.0
    assert validated["mandatoryAdvancedCoverage"] == 1.0
    # the band check is on the traffic-weighted share (a session is dominated
    # by conversational turns); the unweighted case share is reported beside it
    assert 0.70 <= validated["defaultShareWeighted"] <= 0.85
    assert 0.0 < validated["defaultShare"] < 1.0
    assert validated["validation"]["catchRate"] == 1.0
    assert validated["validation"]["falseBlockRate"] == 0.0
    assert validated["highImpactDowngrades"] == 0
    # the naive configurations are honestly worse on what they must be worse on
    assert report["configurations"]["tutor_only"]["mandatoryAdvancedCoverage"] == 0.0
    assert report["configurations"]["tutor_only"]["highImpactDowngrades"] > 0
    assert report["configurations"]["reasoner_only"]["defaultShare"] == 0.0
    assert (
        report["comparison"]["costProxyRelativeToTutorOnly"]["reasoner_only"]
        > report["comparison"]["costProxyRelativeToTutorOnly"]["dual_routing"]
        > 1.0
    )
    # live quality is never invented
    assert report["liveQualityMetrics"]["status"] == "BLOCKED_REAL_ENV"
    summary = report["corpusSummary"]
    assert len(summary["subjects"]) >= 14 - 1 and set(summary["modalities"]) == {
        "text",
        "image",
        "document",
    }
    assert set(summary["gradeBands"]) == {"k-2", "3-5", "6-8", "9-12"}
    # CLI writes the same report
    out = tmp_path / "report.json"
    assert evaluation.main(["--corpus", str(CORPUS), "--out", str(out)]) == 0
    written = json.loads(out.read_text())
    assert (
        written["offlineVerdict"] == "PASS" and written["suiteVersion"] == evaluation.SUITE_VERSION
    )


def test_committed_evidence_report_matches_the_suite():
    """The evidence report under docs/ is the suite's own output for the
    committed corpus — regenerate it with the CLI when either changes."""
    assert EVIDENCE.exists(), (
        "run: python -m ai_svc.routing.evaluation --corpus tests/fixtures/dual_model_eval_corpus.json --out docs/aivo-model-program/evidence/cc-38/routing-evaluation.json"
    )
    committed = json.loads(EVIDENCE.read_text())
    fresh = evaluation.evaluate(evaluation.load_corpus(CORPUS))
    assert committed == fresh
