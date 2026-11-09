"""C10 — the explicit signing policy: current authority vs historical verification.

The old rule was implicit (``keyring_from_env`` signs with ``max(keys)``,
everything present verifies). These tests pin the explicit one: the
POLICY's active version signs, verify-only / retired versions only verify,
a rotated-out version cannot sign after its cutoff, prohibited keys are
refused in real execution, and diagnostics never carry a value.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

from aivo_ml.acquisition.receipts import SigningRequired, sign_document, verify_document_signature
from aivo_ml.receipts import (
    SigningKeyring,
    SigningUnavailable,
    TrainingInputs,
    TrainingReceipt,
    TrainingRun,
    keyring_from_env,
    sign_receipt,
    verify_receipt,
)
from aivo_ml.signing_policy import (
    DEFAULT_POLICY_PATH,
    SigningPolicy,
    SigningPolicyInvalid,
    SigningPolicyViolation,
    blocking_issues,
    policy_keyring,
    report_verdict,
    signing_identity_report,
    validate_policy_document,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
CLI = REPO_ROOT / "ml" / "scripts" / "check_signing_identity.py"
DIGEST = "sha256:" + "a" * 64

# Synthetic values: long enough to clear the policy minimum, and shaped so a
# leak into any output is unmistakable.
K1 = "v1-retired-" + "1" * 40
K2 = "v2-verify-only-" + "2" * 40
K3 = "v3-verify-only-" + "3" * 40
K4 = "v4-active-" + "4" * 40
K9 = "v9-unknown-" + "9" * 40
ALL_VALUES = (K1, K2, K3, K4, K9)


def _policy_doc(**overrides) -> dict:
    """A policy document with the repo's training-receipt shape (V4 active)."""
    doc = {
        "kind": "aivo.signing-policy/1",
        "policyVersion": 1,
        "keyrings": {
            "training-receipt": {
                "envPrefix": "AIVO_TRAINING_RECEIPT_KEY_V",
                "activeVersion": 4,
                "verifyOnlyVersions": [3, 2],
                "retiredVersions": [1],
                "rotatedAt": "2026-09-20",
                "principal": "aivo-receipt-signing",
                "exposure": ["training"],
                "history": [
                    {"version": 2, "activeFrom": "2026-09-06", "verifyOnlySince": "2026-09-18"},
                    {"version": 3, "activeFrom": "2026-09-18", "verifyOnlySince": "2026-09-20"},
                    {"version": 4, "activeFrom": "2026-09-20"},
                ],
            },
            "serving-receipt": {
                "envPrefix": "AIVO_SERVING_RECEIPT_KEY_V",
                "activeVersion": 1,
                "verifyOnlyVersions": [],
                "retiredVersions": [],
            },
        },
        "historicalVerification": {"allowRetiredForVerification": True},
        "realExecutionRefusals": ["test-key-pattern", "retired-active", "unknown-version"],
        "testKeyPatterns": ["^test-", "^ci-", "-not-a-secret$", "^synthetic-"],
        "minimumKeyLength": 32,
    }
    doc.update(overrides)
    return doc


@pytest.fixture
def policy() -> SigningPolicy:
    return SigningPolicy.from_dict(_policy_doc())


def _env(**versions: str) -> dict[str, str]:
    return {f"AIVO_TRAINING_RECEIPT_KEY_V{v[1:]}": value for v, value in versions.items()}


def _receipt() -> TrainingReceipt:
    return TrainingReceipt(
        model_id="aivo-educore",
        model_version="1.0.0",
        track="track-b",
        artifact_digest=DIGEST,
        inputs=TrainingInputs(
            corpus_manifest_digest=DIGEST,
            tokenizer_digest=DIGEST,
            config_digest=DIGEST,
            dedup_report_digest=DIGEST,
            contamination_report_digest=DIGEST,
            data_origin="real",
        ),
        run=TrainingRun(
            status="completed",
            started_at="2026-09-01T00:00:00Z",
            finished_at="2026-09-01T04:00:00Z",
            steps_completed=10,
            steps_planned=10,
        ),
    )


# ── The committed policy ─────────────────────────────────────────────


def test_the_committed_policy_loads_and_carries_no_key_material():
    policy = SigningPolicy.load(DEFAULT_POLICY_PATH)
    assert policy.kind == "aivo.signing-policy/1"
    training = policy.keyrings["training-receipt"]
    # The repo's recorded rotations: V1 exposed → V2 (2026-09-06); V3 (2026-09-18)
    # leaked into the repository → V4 (2026-09-20, MODEL_PROGRAM_TRUTH.json,
    # REDTEAM_REMEDIATION_LEDGER.md, verdicts re-signed keyVersion 4).
    assert training.active_version == 4
    assert training.verify_only_versions == frozenset({2, 3})
    assert training.retired_versions == frozenset({1})
    assert training.verify_only_since[3] == "2026-09-20"
    # No serving-key rotation is recorded anywhere in the repository.
    assert policy.keyrings["serving-receipt"].active_version == 1
    raw = json.loads(DEFAULT_POLICY_PATH.read_text(encoding="utf-8"))
    assert validate_policy_document(raw) == []
    assert raw["verifierOnlyDesign"]["status"] == "not-implemented"


def test_a_policy_carrying_key_material_is_refused():
    leaky = _policy_doc()
    leaky["keyrings"]["training-receipt"]["AIVO_TRAINING_RECEIPT_KEY_V4"] = K4
    assert any(
        i.startswith("policy-contains-key-material") for i in validate_policy_document(leaky)
    )
    hexed = _policy_doc(note="a" * 64)
    assert any(i.startswith("policy-contains-hex-secret") for i in validate_policy_document(hexed))
    with pytest.raises(SigningPolicyInvalid):
        SigningPolicy.from_dict(leaky)


def test_an_inconsistent_policy_is_refused():
    doc = _policy_doc()
    doc["keyrings"]["training-receipt"]["retiredVersions"] = [4]
    issues = validate_policy_document(doc)
    assert "keyring-active-version-not-current:training-receipt:4" in issues
    doc = _policy_doc(kind="something-else")
    assert any(i.startswith("policy-kind") for i in validate_policy_document(doc))


# ── policy_keyring: current-only / legacy-only / mismatched / rotation ─


def test_current_only_env_signs_with_the_policy_active_version(policy):
    ring = policy_keyring(_env(V4=K4), "training-receipt", policy, "real")
    assert ring is not None
    assert ring.active_version == 4
    assert ring.signing_refusals() == []
    signed = sign_receipt(_receipt(), "ml-platform", ring, signed_at="2026-09-21T00:00:00Z")
    assert signed.signature.key_version == 4
    assert verify_receipt(signed, ring) == []


def test_legacy_only_env_is_refused_in_real_execution(policy):
    with pytest.raises(
        SigningPolicyViolation, match="active-key-absent:AIVO_TRAINING_RECEIPT_KEY_V4"
    ):
        policy_keyring(_env(V1=K1, V2=K2, V3=K3), "training-receipt", policy, "real")
    # never a silent fallback to the highest legacy version
    assert policy_keyring(_env(V1=K1, V2=K2, V3=K3), "training-receipt", policy, "test") is None


def test_mismatched_version_is_never_max_of_keys(policy):
    # V9 present beside V4: legacy keyring_from_env would sign with 9; the
    # policy refuses an unknown version in real execution outright.
    with pytest.raises(
        SigningPolicyViolation, match="unknown-key-version-present:AIVO_TRAINING_RECEIPT_KEY_V9"
    ):
        policy_keyring(_env(V4=K4, V9=K9), "training-receipt", policy, "real")
    ring = policy_keyring(_env(V4=K4, V9=K9), "training-receipt", policy, "test")
    assert ring is not None and ring.active_version == 4 and 9 not in ring.keys
    assert keyring_from_env(_env(V4=K4, V9=K9)).active_version == 9  # the legacy rule, unchanged


def test_rotation_verify_only_version_verifies_but_never_signs(policy):
    old_ring = SigningKeyring(keys={3: K3}, active_version=3)
    old = sign_receipt(_receipt(), "ml-platform", old_ring, signed_at="2026-09-19T12:00:00Z")
    ring = policy_keyring(_env(V4=K4, V3=K3, V2=K2), "training-receipt", policy, "real")
    assert ring is not None
    assert verify_receipt(old, ring) == []  # historical record stays verifiable
    verify_only = SigningKeyring(
        keys={3: K3, 4: K4}, active_version=3, verify_only_versions=frozenset({3})
    )
    with pytest.raises(SigningUnavailable, match="active-version-verify-only:3"):
        sign_receipt(_receipt(), "ml-platform", verify_only, signed_at="2026-09-21T00:00:00Z")
    with pytest.raises(SigningRequired, match="active-version-verify-only:3"):
        sign_document({"a": 1}, "ml-platform", verify_only)


def test_rotation_a_signature_dated_after_the_cutoff_is_refused(policy):
    ring = policy_keyring(_env(V4=K4, V3=K3, V2=K2), "training-receipt", policy, "real")
    late_ring = SigningKeyring(keys={3: K3}, active_version=3)
    late = sign_receipt(_receipt(), "ml-platform", late_ring, signed_at="2026-09-21T00:00:00Z")
    assert "verify-only-key-signed-after-cutoff:3" in verify_receipt(late, ring)
    block = sign_document({"a": 1}, "tool", late_ring, signed_at="2026-09-21T00:00:00Z")
    assert "verify-only-key-signed-after-cutoff:3" in verify_document_signature(
        {"a": 1}, block, ring
    )
    on_time = sign_document({"a": 1}, "tool", late_ring, signed_at="2026-09-19T00:00:00Z")
    assert verify_document_signature({"a": 1}, on_time, ring) == []


def test_rotation_retired_version_verifies_only_under_explicit_historical_policy():
    doc = _policy_doc()
    allow = SigningPolicy.from_dict(doc)
    doc["historicalVerification"] = {"allowRetiredForVerification": False}
    deny = SigningPolicy.from_dict(doc)
    v1_ring = SigningKeyring(keys={1: K1}, active_version=1)
    historical = sign_receipt(_receipt(), "ml-platform", v1_ring, signed_at="2026-09-01T00:00:00Z")
    allowed = policy_keyring(_env(V4=K4, V1=K1), "training-receipt", allow, "real")
    denied = policy_keyring(_env(V4=K4, V1=K1), "training-receipt", deny, "real")
    assert verify_receipt(historical, allowed) == []
    assert "unknown-key-version:1" in verify_receipt(historical, denied)
    retired = SigningKeyring(keys={1: K1, 4: K4}, active_version=1, retired_versions=frozenset({1}))
    with pytest.raises(SigningUnavailable, match="active-version-retired:1"):
        sign_receipt(_receipt(), "ml-platform", retired, signed_at="2026-09-21T00:00:00Z")


def test_keyring_from_env_with_a_policy_delegates_to_it(policy):
    ring = keyring_from_env(_env(V4=K4, V3=K3), policy=policy, execution_context="real")
    assert ring.active_version == 4 and ring.verify_only_versions == frozenset({2, 3})
    with pytest.raises(SigningPolicyViolation):
        keyring_from_env(_env(V3=K3), policy=policy)


# ── Prohibited keys in real execution ────────────────────────────────


@pytest.mark.parametrize(
    "value",
    [
        "test-key-that-is-long-enough-to-pass-the-length-floor",
        "ci-smoke-signing-key-not-a-secret-xxxxxxxxxxxx",
        "synthetic-" + "s" * 40,
    ],
)
def test_a_test_pattern_key_is_refused_in_real_and_ci_but_named_only(policy, value):
    for context in ("real", "ci"):
        with pytest.raises(SigningPolicyViolation) as excinfo:
            policy_keyring(_env(V4=value), "training-receipt", policy, context)
        message = str(excinfo.value)
        assert message == "test-key-in-real-execution:AIVO_TRAINING_RECEIPT_KEY_V4"
        assert value not in message
    ring = policy_keyring(_env(V4=value), "training-receipt", policy, "test")
    assert ring is not None and ring.active_version == 4


def test_a_short_key_is_refused_in_real_execution(policy):
    with pytest.raises(
        SigningPolicyViolation, match="short-key-in-real-execution:AIVO_TRAINING_RECEIPT_KEY_V4"
    ):
        policy_keyring(_env(V4="short"), "training-receipt", policy, "real")


def test_a_verify_only_key_with_a_test_value_is_also_refused(policy):
    with pytest.raises(
        SigningPolicyViolation, match="test-key-in-real-execution:AIVO_TRAINING_RECEIPT_KEY_V3"
    ):
        policy_keyring(_env(V4=K4, V3="test-" + "t" * 40), "training-receipt", policy, "real")


def test_unknown_keyring_and_context_are_refused(policy):
    with pytest.raises(ValueError, match="unknown-keyring"):
        policy_keyring(_env(V4=K4), "nope", policy, "real")
    with pytest.raises(ValueError, match="unknown-execution-context"):
        policy_keyring(_env(V4=K4), "training-receipt", policy, "prod")


# ── Diagnostics: names and statuses only ─────────────────────────────


def _assert_no_values(text: str) -> None:
    """No synthetic key value (or a recognisable prefix of one) may appear."""
    for value in ALL_VALUES:
        assert value not in text
        assert value[:12] not in text


def test_identity_report_names_status_without_values(policy):
    env = _env(V4=K4, V3=K3, V1=K1, V9=K9)
    env["AIVO_SERVING_RECEIPT_KEY_V1"] = "serving-" + "s" * 40
    report = signing_identity_report(env, policy)
    training = report["training-receipt"]
    assert training["status"] == "unknown-version"
    assert training["present"] == [1, 3, 4, 9]
    assert training["missing"] == [2]
    assert training["verifyOnlyPresent"] == [3]
    assert training["retiredPresent"] == [1]
    assert training["unknownPresent"] == ["AIVO_TRAINING_RECEIPT_KEY_V9"]
    assert report["serving-receipt"]["status"] == "ok"
    rendered = json.dumps(report)
    _assert_no_values(rendered)
    # no field reports a value's length either
    assert not any("len" in key.lower() for key in training)


def test_identity_report_statuses_and_verdicts(policy):
    assert signing_identity_report({}, policy)["training-receipt"]["status"] == "empty"
    legacy = signing_identity_report(_env(V1=K1, V2=K2), policy)["training-receipt"]
    assert legacy["status"] == "retired-only"
    assert legacy["operatorCommand"].startswith("gh secret set AIVO_TRAINING_RECEIPT_KEY_V4")
    ok = signing_identity_report(_env(V4=K4), policy, ["training-receipt"])
    assert ok["training-receipt"]["status"] == "ok" and report_verdict(ok) == "PASS"
    absent = signing_identity_report(_env(V3=K3), policy, ["training-receipt"])
    assert report_verdict(absent) == "BLOCKED_REAL_ENV"
    testkey = signing_identity_report(_env(V4="test-" + "t" * 40), policy, ["training-receipt"])
    assert testkey["training-receipt"]["status"] == "test-key"
    assert report_verdict(testkey) == "FAIL"
    assert blocking_issues(testkey) == [
        "training-receipt:test-key-in-real-execution:AIVO_TRAINING_RECEIPT_KEY_V4"
    ]


# ── The CLI the workflows run ────────────────────────────────────────


def _run_cli(env: dict[str, str], *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            sys.executable,
            str(CLI),
            "--policy",
            str(DEFAULT_POLICY_PATH),
            "--keyring",
            "training-receipt",
            *args,
        ],
        capture_output=True,
        text=True,
        env={"PATH": "/usr/bin:/bin", **env},
        check=False,
        timeout=60,
    )


def test_cli_passes_with_only_the_active_secret_and_no_v1(tmp_path):
    out = tmp_path / "report.json"
    summary = tmp_path / "summary.md"
    result = _run_cli(_env(V4=K4), "--context", "ci", "--out", str(out), "--summary", str(summary))
    assert result.returncode == 0, result.stdout + result.stderr
    assert "signing-identity: PASS" in result.stdout
    for text in (result.stdout, result.stderr, out.read_text(), summary.read_text()):
        _assert_no_values(text)
    report = json.loads(out.read_text())
    assert report["keyrings"]["training-receipt"]["present"] == [4]
    assert report["keyrings"]["training-receipt"]["missing"] == [1, 2, 3]


def test_cli_blocks_with_the_exact_operator_command_when_the_active_secret_is_absent(tmp_path):
    summary = tmp_path / "summary.md"
    result = _run_cli(_env(V1=K1, V3=K3), "--context", "ci", "--summary", str(summary))
    assert result.returncode == 2
    assert "signing-identity: BLOCKED_REAL_ENV" in result.stdout
    assert "gh secret set AIVO_TRAINING_RECEIPT_KEY_V4" in summary.read_text()
    _assert_no_values(result.stdout + result.stderr + summary.read_text())


def test_cli_fails_on_a_prohibited_key_and_never_prints_it():
    value = "ci-runtime-signing-key-not-a-secret-padding-padding"
    result = _run_cli(_env(V4=value), "--context", "ci")
    assert result.returncode == 1
    assert "test-key-in-real-execution:AIVO_TRAINING_RECEIPT_KEY_V4" in result.stdout
    assert value not in result.stdout + result.stderr
    # the same environment is legitimate in a test lane — named, not failed
    assert _run_cli(_env(V4=value), "--context", "test").returncode == 0


def test_cli_refuses_an_invalid_policy(tmp_path):
    bad = tmp_path / "policy.json"
    bad.write_text(json.dumps(_policy_doc(kind="nope")), encoding="utf-8")
    result = subprocess.run(
        [sys.executable, str(CLI), "--policy", str(bad), "--context", "ci"],
        capture_output=True,
        text=True,
        env={"PATH": "/usr/bin:/bin", **_env(V4=K4)},
        check=False,
        timeout=60,
    )
    assert result.returncode == 4
    assert "policy-kind" in result.stderr
