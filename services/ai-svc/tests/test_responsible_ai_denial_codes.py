"""A responsible-AI denial names the rule that fired: violation codes and the
verdict's severity only, bounded and regex-validated. Message and evidence
(which can quote the lesson) never leave ai-svc, nor learner or tenant ids."""

from __future__ import annotations

import json
import logging

from ai_svc.services import responsible_ai_client as rai

LESSON_QUOTE = "Convert 3 feet to inches: Sam has 36 inches"


def _verdict(*codes, severity="critical", **extra):
    return {
        "allowed": False,
        "severity": severity,
        "recommendedAction": "escalate",
        "violations": [
            {"code": c, "message": f"{LESSON_QUOTE} ({c})", "evidence": LESSON_QUOTE} for c in codes
        ],
        **extra,
    }


def test_codes_are_surfaced_with_the_verdict_severity():
    out = rai.denial_violations(_verdict("age_inappropriate_content", "unsafe_medical_advice"))
    assert out == [
        {"code": "age_inappropriate_content", "severity": "critical"},
        {"code": "unsafe_medical_advice", "severity": "critical"},
    ]
    assert LESSON_QUOTE not in json.dumps(out)


def test_free_text_and_non_codes_are_dropped():
    verdict = _verdict("ok.code:1-x", "has spaces in it", "", "x" * 65, "line\nbreak", "émoji")
    verdict["violations"] += [{"code": 7}, {"message": "no code"}, "bare string", None]
    assert rai.denial_violations(verdict) == [{"code": "ok.code:1-x", "severity": "critical"}]


def test_unknown_severity_is_omitted_not_echoed():
    out = rai.denial_violations(_verdict("rule_a", severity="see the lesson text"))
    assert out == [{"code": "rule_a"}]
    assert rai.denial_severity({"severity": "see the lesson text"}) is None


def test_at_most_eight_violations():
    out = rai.denial_violations(_verdict(*(f"rule_{i}" for i in range(20))))
    assert len(out) == rai.MAX_DENIAL_VIOLATIONS == 8
    assert [v["code"] for v in out] == [f"rule_{i}" for i in range(8)]


def test_malformed_verdicts_yield_no_violations():
    for verdict in (None, {}, {"allowed": False}, {"violations": "nope"}, [], "x"):
        assert rai.denial_violations(verdict) == []


def test_log_denial_is_one_structured_content_free_warning(caplog):
    caplog.set_level(logging.WARNING, logger="ai-svc.responsible_ai")
    violations = rai.denial_violations(_verdict("rule_a", "bad text here"))
    rai.log_denial(
        context_type="lesson",
        violations=violations,
        severity="critical",
        subject="math",
        topic="ccss-math.4.MD.A.1",
    )
    rai.log_denial(
        context_type="lesson",
        violations=[],
        severity=None,
        subject="Grade 4 Math",
        topic=LESSON_QUOTE,
    )
    records = [r for r in caplog.records if r.name == "ai-svc.responsible_ai"]
    assert len(records) == 2 and all(r.levelno == logging.WARNING for r in records)
    first = json.loads(records[0].getMessage())
    assert first == {
        "event": "responsible_ai_denied",
        "context_type": "lesson",
        "severity": "critical",
        "subject_code": "math",
        "topic_code": "ccss-math.4.MD.A.1",
        "violation_codes": ["rule_a"],
        "violation_severities": ["critical"],
    }
    second = json.loads(records[1].getMessage())
    assert "subject_code" not in second and "topic_code" not in second
    assert LESSON_QUOTE not in caplog.text


def test_the_event_survives_log_redaction_intact():
    from ai_svc.log_redaction import redact_json_document

    event = json.dumps(
        {
            "event": "responsible_ai_denied",
            "context_type": "lesson",
            "severity": "critical",
            "subject_code": "math",
            "topic_code": "ccss-math.4.MD.A.1",
            "violation_codes": ["age_inappropriate_content"],
            "violation_severities": ["critical"],
        },
        sort_keys=True,
    )
    redacted = redact_json_document(event)
    assert redacted is not None and json.loads(redacted) == json.loads(event)
