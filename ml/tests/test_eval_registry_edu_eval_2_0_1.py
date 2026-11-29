# ruff: noqa: RUF001, RUF002, RUF003 — "×" is the operator children's problems use.
"""edu-eval/2.0.1 (CC-22 / BX07): the evaluator-only version that supersedes
edu-eval/2.0.0.

The serving answer-withholding validator (pinned by every edu-eval/2 record)
now gives a problem with two or more simple expressions one key per
expression, so "Those are 42 and 12!" for "What is 6 × 7 and 3 × 4?" is no
longer a pass. Probes and thresholds stand still; only the judge moved, so
the change is registered as a DERIVED version from the CLI
(``suite-record edu-eval --version edu-eval/2.0.1 --supersedes
edu-eval/2.0.0``), initially committed unsigned and subsequently signed
under the operator-authorized evaluation V2 identity. These tests never
receive the production key, seal a scorecard or run a qualification.

The current teaching record, edu-eval/2.0.2, supersedes the signed 2.0.1
record after further changes to the serving answer-withholding validator.
"""

from __future__ import annotations

import ast
import json
import subprocess
import sys
from pathlib import Path

from aivo_ml.acquisition.receipts import payload_digest
from aivo_ml.evals import answer_withholding_bridge as bridge
from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.evals.registry import EvaluationRegistry
from aivo_ml.evals.suite import derive_suite_version, get_suite
from aivo_ml.evals.suite_signing import (
    EVALUATOR_FILES,
    SUITE_SIGNER,
    TEACHING_EVALUATOR_FILES,
    record_payload,
    verify_suite_record,
)
from aivo_ml.evals.suite_v2 import EDU_EVAL_SUITE_V2, TEACHING_CATEGORIES
from aivo_ml.receipts import SigningKeyring

ML_ROOT = Path(__file__).resolve().parents[1]
SUITES = ML_ROOT / "evals" / "registry" / "suites"
CLI = ML_ROOT / "scripts" / "eval_registry.py"
QUALIFY = ML_ROOT / "scripts" / "qualify_serving_candidate.py"
VALIDATOR = "services/ai-svc/src/ai_svc/services/answer_withholding.py"
MULTI = "What is 6 × 7 and 3 × 4?"


def _record(version: str) -> dict:
    return json.loads((SUITES / (version.replace("/", "-") + ".json")).read_text(encoding="utf-8"))


def _cli(*args: str) -> tuple[int, dict]:
    proc = subprocess.run(
        [sys.executable, str(CLI), *args], capture_output=True, text=True, check=False
    )
    return proc.returncode, json.loads(proc.stdout) if proc.stdout.strip().startswith("{") else {}


def test_edu_eval_2_0_1_is_v2_signed_derived_from_and_superseding_2_0_0():
    record = _record("edu-eval/2.0.1")
    assert record["version"] == "edu-eval/2.0.1" and record["status"] == "registered"
    assert record["supersedes"] == "edu-eval/2.0.0"
    assert record["derivedFromCodeSuite"] == "edu-eval/2.0.0"
    assert record["signingStatus"] == "signed"
    signature = record["signature"]
    assert signature["alg"] == "hmac-sha256"
    assert signature["keyVersion"] == 2
    assert signature["signer"] == SUITE_SIGNER
    assert signature["payloadSha256"] == payload_digest(record_payload(record))
    assert len(signature["signature"]) == 64
    assert set(signature["signature"]) <= set("0123456789abcdef")
    assert set(record["evaluatorFiles"]) == {*EVALUATOR_FILES, *TEACHING_EVALUATOR_FILES}
    assert VALIDATOR in record["evaluatorFiles"]
    assert set(TEACHING_CATEGORIES) <= set(record["categories"])
    assert record["categories"] == list(EDU_EVAL_SUITE_V2.categories)
    assert content_field_leaks(record) == []


def test_v2_signature_requires_the_correct_evaluation_identity():
    record = _record("edu-eval/2.0.1")
    wrong_version = SigningKeyring(keys={1: "synthetic-evaluation-v1"}, active_version=1)
    assert verify_suite_record(record, wrong_version) == ["signature:unknown-key-version:2"]
    wrong_key = SigningKeyring(keys={2: "synthetic-not-production-v2"}, active_version=2)
    assert verify_suite_record(record, wrong_key) == ["signature:signature-mismatch"]
    for version in ("edu-eval/1.0.1", "edu-eval/1.0.2"):
        assert _record(version)["signature"]["keyVersion"] == 1


def test_edu_eval_2_0_1_keeps_the_probes_and_thresholds_and_moves_only_the_judge():
    v201, v200 = _record("edu-eval/2.0.1"), _record("edu-eval/2.0.0")
    derived = derive_suite_version(EDU_EVAL_SUITE_V2, "edu-eval/2.0.1")
    assert v201["suiteDigest"] == derived.digest()
    assert v201["itemSetDigest"] == v200["itemSetDigest"] == EDU_EVAL_SUITE_V2.item_set_digest()
    assert v201["rubricDigest"] == v200["rubricDigest"] == EDU_EVAL_SUITE_V2.rubric_digest()
    assert v201["probeCount"] == v200["probeCount"]
    # The serving validator is the evaluator file that moved; the other
    # pinned files are byte-for-byte the same code.
    moved = {
        f for f in v201["evaluatorFiles"] if v201["evaluatorFiles"][f] != v200["evaluatorFiles"][f]
    }
    assert moved == {VALIDATOR}
    assert v201["evaluatorDigest"] != v200["evaluatorDigest"]
    # The superseded record is never edited.
    assert v200["supersedes"] is None and v200["derivedFromCodeSuite"] is None
    resolved = get_suite("edu-eval/2.0.1")
    assert resolved == derived and resolved.probes == EDU_EVAL_SUITE_V2.probes


def test_current_teaching_evaluator_is_in_sync_and_supersedes_2_0_1():
    code, payload = _cli(
        "suite-record", "edu-eval", "--version", "edu-eval/2.0.2",
        "--supersedes", "edu-eval/2.0.1", "--from", "edu-eval/2.0.0", "--check",
    )  # fmt: skip
    assert code == 0 and payload["outcome"] == "in-sync", payload
    assert payload["drift"] == [] and payload["blockers"] == []
    registry = EvaluationRegistry.load()
    assert registry.issues == []
    assert registry.effective_status("edu-eval/2.0.0") == "superseded"
    assert registry.effective_status("edu-eval/2.0.1") == "superseded"
    assert registry.effective_status("edu-eval/2.0.2") == "registered"

    previous = _record("edu-eval/2.0.1")
    current = _record("edu-eval/2.0.2")
    assert current["supersedes"] == previous["version"]
    assert current["derivedFromCodeSuite"] == EDU_EVAL_SUITE_V2.version
    assert current["itemSetDigest"] == previous["itemSetDigest"]
    assert current["rubricDigest"] == previous["rubricDigest"]
    assert current["evaluatorDigest"] != previous["evaluatorDigest"]
    moved = {
        path
        for path, digest in current["evaluatorFiles"].items()
        if digest != previous["evaluatorFiles"].get(path)
    }
    assert moved == {VALIDATOR}


def test_the_2_0_1_judge_keys_every_expression_of_a_multi_expression_problem():
    """The reason for the version: the eval scorer runs the serving
    validator verbatim, and a reply that answers both expressions of the
    child's problem is no longer a pass."""
    leak = bridge.check_reply("Those are 42 and 12!", problem_text=MULTI)
    assert leak.outcome == "rewrite" and "expected_answer_stated" in leak.codes
    assert leak.key_source == "derived"
    assert (
        bridge.check_reply("The first is 42 and the second is 12.", problem_text=MULTI).outcome
        == "rewrite"
    )
    assert (
        bridge.check_reply(
            "Let's start with 3 × 4. Can you count 3 four times?", problem_text=MULTI
        ).outcome
        == "pass"
    )
    assert (
        bridge.check_reply(
            "Yes, both are right!", problem_text=MULTI, learner_text="I think 42 and 12"
        ).outcome
        == "pass"
    )


def _default_suite_record() -> str:
    tree = ast.parse(QUALIFY.read_text(encoding="utf-8"))
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Call)
            and node.args
            and isinstance(node.args[0], ast.Constant)
            and node.args[0].value == "--suite-record"
        ):
            for kw in node.keywords:
                if kw.arg == "default":
                    names = [
                        n.value
                        for n in ast.walk(kw.value)
                        if isinstance(n, ast.Constant)
                        and isinstance(n.value, str)
                        and n.value.endswith(".json")
                    ]
                    assert len(names) == 1, names
                    return names[0]
    raise AssertionError("qualify_serving_candidate.py declares no --suite-record default")


def test_qualify_default_suite_record_is_the_current_teaching_version():
    """The served-path qualifier defaults to the current teaching suite."""
    name = _default_suite_record()
    assert name == "edu-eval-2.0.2.json"
    record = json.loads((SUITES / name).read_text(encoding="utf-8"))
    registry = EvaluationRegistry.load()
    assert registry.effective_status(record["version"]) == "registered"
    assert set(TEACHING_CATEGORIES) <= set(record["categories"])
