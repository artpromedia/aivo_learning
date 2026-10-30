"""SG-4 — missing, failed or skipped evidence can never become launch-ready,
evidence is bound to the system it measured, the signed ceilings outrank a
green bundle, and the preserved k6 ladder carries the new scenarios."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT / "infra" / "runpod") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "infra" / "runpod"))

from aivo_runpod import capacity_evidence as ev  # noqa: E402
from aivo_runpod.capacity_policy import payload_digest  # noqa: E402

K6 = REPO_ROOT / "e2e" / "load" / "k6-model-concurrency.js"


def signed_permission(tmp_path: Path) -> tuple[Path, dict]:
    root = tmp_path / "repo"
    target = root / "ml" / "approvals" / "serving"
    target.mkdir(parents=True)
    record = {"kind": "aivo.serving-permission/1", "modelId": "aivo-tutor", "stage": "pilot"}
    digest = payload_digest(record)
    record["signature"] = {"alg": "hmac-sha256", "payloadSha256": digest}
    (target / "permission.json").write_text(json.dumps(record))
    return root, {"path": "ml/approvals/serving/permission.json", "payloadSha256": digest}


def bundle(tmp_path: Path, **overrides):
    root, permission = signed_permission(tmp_path)
    doc = {
        "kind": ev.EVIDENCE_KIND,
        "trafficDataClass": "synthetic",
        "binding": {
            "sourceCommit": "5eca5a19394621b1dbf21f4d1b43c3e88506fb0a",
            "imageDigest": "sha256:" + "c" * 64,
            "modelId": "aivo-tutor",
            "modelRevision": "9d1823d2dee688a6b25e77009dc727688c44936e",
            "policyVersion": 1,
            "gpuType": "NVIDIA A100 80GB PCIe",
            "transportTopology": "mixed:2-pod+1-serverless",
            "dataCenter": "US-KS-2",
            "requestMix": "short:0.85,long:0.15",
        },
        "scenarios": {
            name: {
                "passed": True,
                "observedAtUtc": "2026-10-30T12:00:00Z",
                "metrics": {"generation_ok": 0.99, "p95_ms": 7200},
            }
            for name in ev.REQUIRED_SCENARIOS
        },
        "deploymentPlan": {
            "releaseTargetResolved": True,
            "rollbackDeploymentId": "dep_rollback_01",
            "ownedResourceIds": ["pod-a", "pod-b", "ep-overflow"],
            "maxExposureUsd": 2500,
            "alertsConfigured": True,
            "shutdownVerified": True,
            "operatorResponsible": "platform-oncall",
        },
        "signedServingPermission": permission,
    }
    doc.update(overrides)
    return root, doc


def test_a_complete_green_bundle_is_still_held_by_the_signed_ceilings(tmp_path):
    root, doc = bundle(tmp_path)
    issues = ev.launch_issues(doc, root=root)
    # Everything evidence-side is satisfied; ONLY the signed ceiling remains.
    assert issues, "the tutor ceiling must still block learner traffic"
    assert all(issue.startswith("ceiling:internal_eval:") for issue in issues), issues
    assert "lift:" in issues[0]
    assert ev.launch_ready(doc, root=root) is False


def test_an_uncapped_model_with_full_evidence_is_launch_ready(tmp_path):
    root, doc = bundle(tmp_path)
    doc["binding"]["modelId"] = "aivo-future-model"  # no signed ceiling entry
    assert ev.launch_issues(doc, root=root) == []
    assert ev.launch_ready(doc, root=root) is True


@pytest.mark.parametrize("scenario", ["cold", "n_minus_one", "ladder-200", "rolling_release"])
def test_missing_failed_and_skipped_evidence_are_named_blockers(tmp_path, scenario):
    root, doc = bundle(tmp_path)
    del doc["scenarios"][scenario]
    assert f"blocker:evidence-missing:{scenario}" in ev.launch_issues(doc, root=root)
    root, doc = bundle(tmp_path.joinpath("failed"))
    doc["scenarios"][scenario]["passed"] = False
    assert f"blocker:evidence-failed:{scenario}" in ev.launch_issues(doc, root=root)
    root, doc = bundle(tmp_path.joinpath("skipped"))
    doc["scenarios"][scenario]["passed"] = None
    assert f"blocker:evidence-skipped:{scenario}" in ev.launch_issues(doc, root=root)


def test_a_pass_without_metrics_is_an_assertion_not_evidence(tmp_path):
    root, doc = bundle(tmp_path)
    del doc["scenarios"]["prewarmed"]["metrics"]
    assert "evidence:scenario-without-metrics:prewarmed" in ev.launch_issues(doc, root=root)


def test_different_hardware_or_topology_requires_requalification(tmp_path):
    root, doc = bundle(tmp_path)
    current = {
        "gpuType": "NVIDIA A100-SXM4-80GB",  # evidence was taken on PCIe
        "dataCenter": "US-KS-2",
    }
    issues = ev.launch_issues(doc, current_binding=current, root=root)
    assert any(i.startswith("blocker:requalification-required:gpuType:") for i in issues)
    assert not any("requalification-required:dataCenter" in i for i in issues)


def test_real_or_mirrored_prompts_never_enter_qualification(tmp_path):
    root, doc = bundle(tmp_path, trafficDataClass="mirrored_learner")
    issues = ev.launch_issues(doc, root=root)
    assert "evidence:real-or-mirrored-prompts-forbidden-in-qualification" in issues


def test_deployment_plan_and_signed_permission_are_required(tmp_path):
    root, doc = bundle(tmp_path)
    doc["deploymentPlan"]["shutdownVerified"] = False
    doc["signedServingPermission"] = None
    issues = ev.launch_issues(doc, root=root)
    assert "blocker:deployment-plan-field:shutdownVerified" in issues
    assert "blocker:signed-serving-permission-missing" in issues
    root, doc = bundle(tmp_path.joinpath("tampered"))
    doc["signedServingPermission"]["payloadSha256"] = "sha256:" + "0" * 64
    issues = ev.launch_issues(doc, root=root)
    assert "blocker:signed-serving-permission-digest-mismatch" in issues


def test_malformed_bundles_are_simply_not_ready():
    assert ev.launch_ready({"kind": "something-else"}) is False
    assert ev.launch_ready(None) is False


# ── The k6 ladder: preserved and extended ────────────────────────────────


def test_k6_ladder_is_preserved_and_carries_the_sg4_scenarios():
    source = K6.read_text(encoding="utf-8")
    assert "[25, 50, 100, 200]" in source  # the original ladder, untouched
    assert "target: 300" in source  # the opt-in overflow probe
    assert '"generation_ok{phase:ladder}": ["rate>0.98"]' in source
    assert '"generation_latency{phase:ladder}": ["p(95)<15000"]' in source
    for scenario in ("cold:", "prewarmed:", "n_minus_one:", "rolling_release:"):
        assert scenario in source, scenario
    # Every load request declares itself synthetic (the ceilings refuse
    # undeclared traffic), prompts vary, and part of the mix is long-context.
    assert 'trafficDataClass: "synthetic"' in source
    assert "MIX_LONG" in source
    # The degraded (N-1) target counts honest typed sheds, never fabricates.
    assert "served_or_honestly_shed" in source
    assert "runtime-busy:" in source and "runtime-no-capacity:" in source
    assert "DEGRADED_TARGET" in source
