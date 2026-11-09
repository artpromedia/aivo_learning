"""F02 — the startup gate refuses placeholder binding pins BY POLICY.

Before this step the fail-closed posture of the four ADR 0024 pool pods was
an accident (the kubelet cannot pull an all-zero sidecar digest), and the
educore replicas' step 1 self-validated because env and ``--image-digest``
come from the SAME ConfigMap key. Now a PLACEHOLDER deployment_id or an
all-zero expected digest withholds readiness on the BINDING itself, and the
placeholder can never flow into a signed deployment receipt as a passing
run. Same injected-fakes harness as test_startup_weight_tamper.py — no GPU,
no network; the only reason readiness is withheld in the planted cases is
the placeholder pin (asserted step by step, not just report.ready).
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "ml" / "runtime", REPO_ROOT / "infra" / "runpod"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import startup_validation  # noqa: E402

DIGEST_B = "sha256:" + "b" * 64
DIGEST_C = "sha256:" + "c" * 64
ALL_ZERO = "sha256:" + "0" * 64
INJECTED = {
    "smoke_runner": lambda name: ("pass", f"{name} ok"),
    "egress_probe": lambda: ("pass", "hosted providers unreachable"),
    "public_access_probe": lambda: ("pass", "public port refused"),
    "receipt_signer": lambda payload: {**payload, "signature": {"alg": "test"}},
}


def _inputs(**overrides) -> startup_validation.StartupInputs:
    kwargs = {
        "deployment_id": "dep-aivo-tutor-2026-09-20-shadow-01",
        "replica_name": "aivo-ali-inference-tutor-a",
        "snapshot_dir": "/nonexistent/models/current",
        "expected_weights_digest": DIGEST_C,
        "expected_image_digest": DIGEST_B,
        "served_model_name": "aivo-tutor",
        "expected_manifest_digest": DIGEST_B,
    }
    kwargs.update(overrides)
    return startup_validation.StartupInputs(**kwargs)


def _run(**overrides) -> startup_validation.StartupReport:
    return startup_validation.validate_startup(
        _inputs(**overrides),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B},
        **INJECTED,
    )


def _step(report, name):
    return next(s for s in report.steps if s.name == name)


def test_placeholder_digest_constant_mirrors_the_runpod_plane():
    from aivo_runpod.config import PLACEHOLDER_DIGEST

    assert startup_validation.PLACEHOLDER_DIGEST == PLACEHOLDER_DIGEST == ALL_ZERO


def test_binding_pins_step_is_first_and_counted():
    assert startup_validation.STEP_NAMES[0] == "binding_pins_resolved"
    report = _run()
    assert [s.name for s in report.steps] == list(startup_validation.STEP_NAMES)


def test_placeholder_deployment_id_withholds_readiness():
    report = _run(deployment_id="dep-aivo-tutor-PLACEHOLDER-shadow")
    step = _step(report, "binding_pins_resolved")
    assert step.result == "fail"
    assert "deployment-id-placeholder:dep-aivo-tutor-PLACEHOLDER-shadow" in step.detail
    assert not report.ready
    assert any(b.startswith("binding_pins_resolved:fail:") for b in report.blockers())


def test_placeholder_deployment_id_is_refused_case_insensitively():
    step = _step(_run(deployment_id="dep-aivo-educore-placeholder-shadow"), "binding_pins_resolved")
    assert step.result == "fail"


@pytest.mark.parametrize(
    ("override", "marker"),
    [
        ({"expected_image_digest": ALL_ZERO}, "image-digest-placeholder"),
        ({"expected_weights_digest": ALL_ZERO}, "weights-digest-placeholder"),
        ({"expected_manifest_digest": ALL_ZERO}, "manifest-digest-placeholder"),
    ],
)
def test_all_zero_expected_digest_withholds_readiness(override, marker):
    report = _run(**override)
    step = _step(report, "binding_pins_resolved")
    assert step.result == "fail"
    assert marker in step.detail
    assert not report.ready


def test_all_zero_digest_fails_even_when_env_self_validates():
    # The educore wiring: env AIVO_RUNTIME_IMAGE_DIGEST and --image-digest
    # come from the SAME ConfigMap key, so step 1 "passes" on a placeholder.
    # Step 0 refuses the binding regardless.
    report = startup_validation.validate_startup(
        _inputs(expected_image_digest=ALL_ZERO),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": ALL_ZERO},
        **INJECTED,
    )
    assert _step(report, "container_identity").result == "pass"  # the self-validation gap
    assert _step(report, "binding_pins_resolved").result == "fail"  # the policy backstop
    assert not report.ready


def test_real_shaped_pins_pass_the_binding_step():
    # Control: real-shaped pins pass step 0; readiness then turns on the
    # REAL verifications (the missing snapshot dir keeps this report not
    # ready here, honestly, for that reason and not for the binding).
    report = _run()
    assert _step(report, "binding_pins_resolved").result == "pass"
    assert all(not b.startswith("binding_pins_resolved") for b in report.blockers())


def test_placeholder_failure_is_recorded_in_the_receipt_steps():
    # The receipt is still emitted (attributable evidence of the refusal),
    # and its step list carries the explicit binding failure.
    report = _run(deployment_id="dep-aivo-reasoner-PLACEHOLDER-shadow")
    assert report.receipt is not None
    steps = {s["step"]: s["result"] for s in report.receipt["steps"]}
    assert steps["binding_pins_resolved"] == "fail"
    assert not report.ready
