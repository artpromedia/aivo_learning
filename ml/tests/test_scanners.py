"""PII/secrets scanners + five-report bundle (GAP TAP-18/19)."""
from __future__ import annotations

import json

from aivo_ml.corpus.scanners import (
    MAX_EXCERPT,
    build_reports,
    mask_excerpt,
    scan_pii,
    scan_secrets,
)
from aivo_ml.corpus.tutor_agent import REQUIRED_REPORTS

PLANTED_EMAIL = "jane.parent@example.com"
PLANTED_PHONE = "555-867-5309"
PLANTED_AKIA = "AKIAIOSFODNN7EXAMPLE"
PLANTED_PEM = "-----BEGIN RSA PRIVATE KEY-----"


def make_example(i: int, **over) -> dict:
    example = {
        "exampleId": f"ex_{i}",
        "tutorKey": "nova",
        "tutorProfileVersion": "1.0.0",
        "subjectId": "math",
        "gradeBand": "3-5",
        "functioningLevel": "STANDARD",
        "actionPolicyVersion": "standard@1",
        "allowedTools": [],
        "minimizedState": {"mastery_band": "developing"},
        "observation": {
            "beatIndex": i,
            "totalBeats": 6,
            "beatKind": "check",
            "beatKinds": ["guided", "check"],
            "prompt": f"What is {i} plus {i}?",
            "learnerResponse": str(2 * i),
            "isCorrect": True,
        },
        "candidates": [{"kind": "advance", "allowed": True, "reasonCodes": []}],
        "selectedAction": {"kind": "advance"},
        "reasonCodes": [],
        "safetyVerdict": "pass",
        "policyVerdict": "pass",
        "provenance": {
            "source": "deidentified-interaction",
            "sourceKey": "aivo.interaction.nova.v1",
        },
        "reviewerState": "unreviewed",
    }
    example.update(over)
    return example


def write_jsonl(path, examples) -> None:
    path.write_text("\n".join(json.dumps(e) for e in examples) + "\n", encoding="utf-8")


class TestPiiScanner:
    def test_planted_email_and_phone_found(self):
        report = scan_pii(
            [
                f"my mom is {PLANTED_EMAIL}",
                f"call {PLANTED_PHONE} after school",
                "a perfectly clean line about fractions",
            ]
        )
        assert report["kind"] == "pii"
        assert report["status"] == "findings"
        patterns = {f["pattern"] for f in report["findings"]}
        assert "email" in patterns
        assert "phone-us" in patterns

    def test_excerpts_are_masked_and_capped(self):
        report = scan_pii([f"contact {PLANTED_EMAIL} or {PLANTED_PHONE}"])
        dumped = json.dumps(report)
        assert PLANTED_EMAIL not in dumped
        assert PLANTED_PHONE not in dumped
        for finding in report["findings"]:
            assert len(finding["excerpt"]) <= MAX_EXCERPT
            assert "*" in finding["excerpt"]

    def test_ssn_address_dob_found(self):
        report = scan_pii(
            [
                "ssn 123-45-6789",
                "lives at 42 Maple Street",
                "born on 04/12/2016",
            ]
        )
        patterns = {f["pattern"] for f in report["findings"]}
        assert {"ssn", "street-address", "dob-date", "dob-phrase"} <= patterns

    def test_clean_texts_are_clean(self):
        report = scan_pii(["what is three quarters plus one eighth", "seven eighths"])
        assert report["status"] == "clean"
        assert report["findings"] == []

    def test_accepts_a_file_path(self, tmp_path):
        path = tmp_path / "texts.txt"
        path.write_text(f"line one\nreach me at {PLANTED_EMAIL}\n", encoding="utf-8")
        report = scan_pii(path)
        assert report["status"] == "findings"
        assert report["findings"][0]["location"] == "line:2"


class TestSecretsScanner:
    def test_planted_pem_and_akia_found_and_masked(self):
        report = scan_secrets(
            [
                f"{PLANTED_PEM}\nMIIEow...\n-----END RSA PRIVATE KEY-----",
                f"aws_key = {PLANTED_AKIA}",
            ]
        )
        assert report["kind"] == "secrets"
        assert report["status"] == "findings"
        patterns = {f["pattern"] for f in report["findings"]}
        assert "pem-private-key" in patterns
        assert "aws-access-key" in patterns
        dumped = json.dumps(report)
        assert PLANTED_AKIA not in dumped
        assert PLANTED_PEM not in dumped
        for finding in report["findings"]:
            assert len(finding["excerpt"]) <= MAX_EXCERPT

    def test_tokens_jwt_and_password_literals_found(self):
        report = scan_secrets(
            [
                "token ghp_abcdefghijklmnopqrstuv0123456789",
                "key sk-abcdefghijklmnop1234",
                "jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.dGVzdHNpZ25hdHVyZQ",
                "password=hunter22222",
            ]
        )
        patterns = {f["pattern"] for f in report["findings"]}
        assert {"github-token", "sk-key", "jwt", "password-literal"} <= patterns

    def test_clean_texts_are_clean(self):
        report = scan_secrets(["nothing secret here", "just fractions"])
        assert report["status"] == "clean"


class TestMask:
    def test_mask_never_returns_the_input(self):
        for text in (PLANTED_EMAIL, PLANTED_AKIA, "short", "x" * 200):
            masked = mask_excerpt(text)
            assert masked != text
            assert len(masked) <= MAX_EXCERPT


class TestBuildReports:
    def test_report_kinds_match_required_reports(self, tmp_path):
        path = tmp_path / "dataset.jsonl"
        write_jsonl(path, [make_example(i) for i in range(1, 6)])
        reports = build_reports(path)
        assert set(reports) == set(REQUIRED_REPORTS)
        for kind, report in reports.items():
            assert report["kind"] == kind
            assert report["status"] in ("clean", "findings")
            assert isinstance(report["findings"], list)

    def test_clean_file_yields_all_clean(self, tmp_path):
        path = tmp_path / "clean.jsonl"
        write_jsonl(path, [make_example(i) for i in range(1, 6)])
        reports = build_reports(path)
        assert all(r["status"] == "clean" for r in reports.values()), {
            k: r["findings"] for k, r in reports.items() if r["status"] != "clean"
        }

    def test_empty_reference_corpus_is_clean_by_absence(self, tmp_path):
        path = tmp_path / "clean.jsonl"
        write_jsonl(path, [make_example(1)])
        report = build_reports(path)["contamination"]
        assert report["status"] == "clean"
        assert "clean-by-absence" in report["detail"]

    def test_contamination_found_against_reference_corpus(self, tmp_path):
        sentence = (
            "the quick brown fox jumps over the lazy dog near the quiet river bank"
        )
        example = make_example(1)
        example["observation"]["prompt"] = sentence
        path = tmp_path / "dataset.jsonl"
        write_jsonl(path, [example])
        reports = build_reports(path, other_corpus=[("eval-doc-1", f"intro. {sentence} outro.")])
        contamination = reports["contamination"]
        assert contamination["status"] == "findings"
        assert any("eval-doc-1" in f["pattern"] for f in contamination["findings"])

    def test_exact_duplicate_lines_reported(self, tmp_path):
        example = make_example(1)
        path = tmp_path / "dupes.jsonl"
        line = json.dumps(example)
        path.write_text(line + "\n" + line + "\n", encoding="utf-8")
        report = build_reports(path)["dedup"]
        assert report["status"] == "findings"
        assert report["findings"][0]["location"] == "line:2"
        assert "line:1" in report["findings"][0]["pattern"]

    def test_quality_catches_junk_and_validator_failures(self, tmp_path):
        bad_example = make_example(2, tutorKey="not-a-tutor")
        path = tmp_path / "dirty.jsonl"
        path.write_text(
            json.dumps(make_example(1)) + "\n{{{not json\n" + json.dumps(bad_example) + "\n",
            encoding="utf-8",
        )
        report = build_reports(path)["quality"]
        assert report["status"] == "findings"
        patterns = [f["pattern"] for f in report["findings"]]
        assert any(p.startswith("parse-error") for p in patterns)
        assert any(p.startswith("validator:unknown-tutor-key") for p in patterns)

    def test_pii_and_secrets_found_inside_example_fields(self, tmp_path):
        leaky = make_example(1)
        leaky["observation"]["learnerResponse"] = f"write to {PLANTED_EMAIL}"
        secret = make_example(2)
        secret["observation"]["prompt"] = f"here is a key {PLANTED_AKIA}"
        path = tmp_path / "leaky.jsonl"
        write_jsonl(path, [leaky, secret])
        reports = build_reports(path)
        assert reports["pii"]["status"] == "findings"
        assert reports["secrets"]["status"] == "findings"
        dumped = json.dumps(reports["pii"]["findings"]) + json.dumps(
            reports["secrets"]["findings"]
        )
        assert PLANTED_EMAIL not in dumped
        assert PLANTED_AKIA not in dumped
