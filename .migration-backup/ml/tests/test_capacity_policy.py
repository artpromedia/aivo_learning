"""SG-0 capacity policy: qualification, pilot exception and production stay
three separate regimes, signed ceilings outrank every field, and the
default/dry-run path can never mutate a provider."""

import copy
import json
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "ml" / "runtime"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import pool_profiles  # noqa: E402
from aivo_runpod import capacity_policy, serverless_control  # noqa: E402

from aivo_ml.acquisition.receipts import payload_digest  # noqa: E402

POLICY_PATH = REPO_ROOT / "infra" / "runpod" / "capacity" / "capacity-policy.v1.json"
FACTS_PATH = REPO_ROOT / "infra" / "runpod" / "capacity" / "current-facts.json"
WORKSHEET_INPUT = REPO_ROOT / "infra" / "runpod" / "capacity" / "cost-worksheet-input.example.json"
CEILING_SOURCE = (
    REPO_ROOT
    / "services"
    / "model-serving-svc"
    / "src"
    / "model_serving_svc"
    / "serving_ceiling.py"
)
NOW = datetime(2026, 10, 30, 12, 0, tzinfo=UTC)


def committed_policy() -> dict:
    return json.loads(POLICY_PATH.read_text(encoding="utf-8"))


# ── Twins: this layer encodes exactly what the gateway enforces ───────────


def test_every_ceiling_twin_is_pinned_to_its_signed_verdict_record():
    for twin in capacity_policy.CEILING_TWINS:
        assert twin.allowed_data_classes == ("synthetic",), twin.model_id
        assert twin.max_stage == "shadow", twin.model_id
        for rel_path, pinned_digest in twin.verdict_pins:
            record_path = REPO_ROOT / rel_path
            assert record_path.exists(), rel_path
            record = json.loads(record_path.read_text(encoding="utf-8"))
            signature = record.pop("signature")
            assert signature["payloadSha256"] == pinned_digest, rel_path
            assert payload_digest(record) == pinned_digest, rel_path


def test_ceiling_twins_never_drift_from_the_gateway_module():
    source = CEILING_SOURCE.read_text(encoding="utf-8").replace('"\n                "', "")
    for twin in capacity_policy.CEILING_TWINS:
        assert f'model_id="{twin.model_id}"' in source
        assert f'name="{twin.name}"' in source
        for rel_path, pinned_digest in twin.verdict_pins:
            assert rel_path in source, rel_path
            assert pinned_digest in source, pinned_digest


def test_posture_and_provider_twins_match_their_authorities():
    assert capacity_policy.PRODUCTION_MIN_REPLICAS == pool_profiles.MIN_REPLICAS
    assert capacity_policy.PRODUCTION_MIN_FAILURE_DOMAINS == pool_profiles.MIN_FAILURE_DOMAINS
    assert set(capacity_policy.MODELS) == serverless_control.MODELS
    assert set(capacity_policy.GPU_TYPES) == serverless_control.GPU_TYPES
    assert set(capacity_policy.GPU_PROFILE_TO_TYPE) == set(pool_profiles.POOL_GPU_CLASS)


# ── The committed document ────────────────────────────────────────────────


def test_committed_policy_validates_clean():
    doc = capacity_policy.load_policy(POLICY_PATH)
    assert doc["policyVersion"] == 1


def test_committed_pilot_exception_ships_inert():
    doc = committed_policy()
    node = doc["classes"]["pilot_exception"]
    assert node["active"] is False
    assert node["approval"] is None
    blockers = capacity_policy.pilot_exception_activation_issues(doc, now=NOW, root=REPO_ROOT)
    assert "blocker:pilot-exception-inactive" in blockers
    assert "blocker:pilot-exception-approval-missing" in blockers
    assert "blocker:pilot-exception-expiry-missing" in blockers
    assert "blocker:pilot-exception-scope-unset" in blockers


def test_committed_production_class_is_blocked_with_named_reasons():
    blockers = capacity_policy.production_activation_issues(committed_policy())
    assert "blocker:warm-budget-not-approved" in blockers
    for pool in ("default-tutoring", "advanced-reasoning"):
        assert f"blocker:{pool}:no-approved-data-center" in blockers
        assert f"blocker:{pool}:release-target-missing" in blockers
    ceiling_lines = [b for b in blockers if b.startswith("ceiling:")]
    assert any("internal_eval" in b and "aivo-tutor" in b for b in ceiling_lines)
    assert any("adaptation_only" in b and "aivo-reasoner" in b for b in ceiling_lines)
    assert all("lift:" in b for b in ceiling_lines)


# ── Synthetic-only qualification is preserved, never repurposed ──────────


def test_loosened_qualification_profile_refuses_the_policy(tmp_path):
    root = tmp_path / "repo"
    profile_dir = root / "infra" / "runpod" / "serverless"
    profile_dir.mkdir(parents=True)
    profile = json.loads(
        (REPO_ROOT / "infra/runpod/serverless/tutor-qualification.json").read_text()
    )
    profile["applyEnabled"] = True
    profile["workersMax"] = 4
    profile["trafficDataClass"] = "real_learner"
    (profile_dir / "tutor-qualification.json").write_text(json.dumps(profile))
    doc = committed_policy()
    doc["classes"]["qualification"]["profiles"] = [
        "infra/runpod/serverless/tutor-qualification.json"
    ]
    issues = capacity_policy.policy_issues(doc, root=root)
    for field in ("applyEnabled", "workersMax", "trafficDataClass"):
        assert any("profile-not-preserved" in i and i.endswith(field) for i in issues), field


def test_qualification_profile_path_outside_serverless_is_refused():
    doc = committed_policy()
    doc["classes"]["qualification"]["profiles"] = ["infra/runpod/fleet.json"]
    issues = capacity_policy.policy_issues(doc, root=REPO_ROOT)
    assert any("profile-path-outside-serverless" in i for i in issues)


def test_qualification_envelope_cannot_grow_past_the_signed_100usd_four_hours():
    doc = committed_policy()
    doc["classes"]["qualification"]["spendEnvelope"]["maxUsd"] = 500
    issues = capacity_policy.policy_issues(doc, root=REPO_ROOT)
    assert any("exceeds-approved-100usd-four-hour-envelope" in i for i in issues)


@pytest.mark.parametrize(
    ("policy_class", "environment", "fragment"),
    [
        ("qualification", "production", "qualification-policy-cannot-serve-environment"),
        ("qualification", "staging", "qualification-policy-cannot-serve-environment"),
        ("production", "qualification", "production-policy-cannot-run-as-qualification"),
        ("pilot_exception", "production", "pilot-exception-cannot-weaken-production"),
    ],
)
def test_policy_classes_cannot_cross_apply(policy_class, environment, fragment):
    issues = capacity_policy.apply_issues(policy_class, environment)
    assert any(fragment in i for i in issues)
    with pytest.raises(capacity_policy.PolicyRefused):
        capacity_policy.dry_run_plan(
            committed_policy(), policy_class, environment, now=NOW, root=REPO_ROOT
        )


# ── Production minimums ───────────────────────────────────────────────────


def test_production_below_two_replicas_or_two_domains_is_refused():
    doc = committed_policy()
    doc["classes"]["production"]["pools"][0]["baselineReplicas"] = 1
    doc["classes"]["production"]["pools"][1]["failureDomains"] = 1
    issues = capacity_policy.policy_issues(doc, root=REPO_ROOT)
    assert any("replicas-below-minimum:1<2" in i for i in issues)
    assert any("failure-domains-below-minimum:1<2" in i for i in issues)


def test_production_cannot_be_looser_than_the_registry_or_leave_its_gpu_class():
    doc = committed_policy()
    doc["classes"]["production"]["pools"][0]["gpuTypes"] = ["NVIDIA RTX 6000 Ada Generation"]
    issues = capacity_policy.policy_issues(doc, root=REPO_ROOT)
    assert any("gpu-type-not-approved" in i for i in issues)
    doc = committed_policy()
    doc["classes"]["production"]["pools"][0]["modelId"] = "aivo-reasoner"
    issues = capacity_policy.policy_issues(doc, root=REPO_ROOT)
    assert any("pool-model-mismatch" in i for i in issues)


def test_pilot_exception_can_never_scope_to_production():
    doc = committed_policy()
    doc["classes"]["pilot_exception"]["scope"]["environment"] = "production"
    issues = capacity_policy.policy_issues(doc, root=REPO_ROOT)
    assert "pilot_exception:production-environment-forbidden" in issues


# ── Pilot exception activation: signed approval or nothing ───────────────


def pilot_doc(tmp_path, *, digest_override=None, edit_record=False):
    root = tmp_path / "repo"
    approvals = root / "ml" / "approvals" / "exceptions"
    approvals.mkdir(parents=True)
    record = {"kind": "aivo.capacity-exception-approval/1", "scope": "pilot"}
    digest = payload_digest(record)
    record["signature"] = {"alg": "hmac-sha256", "payloadSha256": digest}
    if edit_record:
        record["scope"] = "edited-after-signing"
    (approvals / "pilot.json").write_text(json.dumps(record))
    doc = committed_policy()
    node = doc["classes"]["pilot_exception"]
    node["active"] = True
    node["expiresAtUtc"] = "2026-12-01T00:00:00Z"
    node["scope"] = {"environment": "pilot", "pools": ["default-tutoring"], "tenants": ["t1"]}
    node["approval"] = {
        "path": "ml/approvals/exceptions/pilot.json",
        "payloadSha256": digest_override or digest,
    }
    return doc, root


def test_pilot_exception_with_a_matching_signed_approval_activates(tmp_path):
    doc, root = pilot_doc(tmp_path)
    assert capacity_policy.pilot_exception_activation_issues(doc, now=NOW, root=root) == []


def test_pilot_exception_refuses_wrong_digest_edited_record_and_expiry(tmp_path):
    doc, root = pilot_doc(tmp_path, digest_override="sha256:" + "0" * 64)
    blockers = capacity_policy.pilot_exception_activation_issues(doc, now=NOW, root=root)
    assert "blocker:pilot-exception-approval-digest-mismatch" in blockers

    doc, root = pilot_doc(tmp_path.joinpath("edited"), edit_record=True)
    blockers = capacity_policy.pilot_exception_activation_issues(doc, now=NOW, root=root)
    assert "blocker:pilot-exception-approval-digest-mismatch" in blockers

    doc, root = pilot_doc(tmp_path.joinpath("expired"))
    blockers = capacity_policy.pilot_exception_activation_issues(
        doc, now=datetime(2027, 1, 1, tzinfo=UTC), root=root
    )
    assert any(b.startswith("blocker:pilot-exception-expired") for b in blockers)


# ── Dry run: the default path mutates nothing ────────────────────────────


def test_dry_run_plan_is_mutation_free_and_carries_the_blockers():
    plan = capacity_policy.dry_run_plan(
        committed_policy(), "production", "production", now=NOW, root=REPO_ROOT
    )
    assert plan["dryRun"] is True
    assert plan["providerMutations"] == []
    assert plan["activatable"] is False
    assert plan["activationBlockers"]


def test_resolved_release_targets_clear_only_their_own_blockers():
    targets = {
        "default-tutoring": {"resolved": True},
        "advanced-reasoning": {"resolved": False},
    }
    blockers = capacity_policy.production_activation_issues(
        committed_policy(), release_targets=targets
    )
    assert "blocker:default-tutoring:release-target-missing" not in blockers
    assert "blocker:advanced-reasoning:release-target-unresolved" in blockers
    # The ceilings stay regardless of infrastructure readiness.
    assert any(b.startswith("ceiling:") for b in blockers)


def test_capacity_policy_module_imports_no_network_client():
    import inspect

    source = inspect.getsource(capacity_policy)
    for forbidden in ("urllib", "http.client", "requests", "socket"):
        assert f"import {forbidden}" not in source, forbidden


# ── Cost worksheet ────────────────────────────────────────────────────────


def worksheet_input() -> dict:
    return json.loads(WORKSHEET_INPUT.read_text(encoding="utf-8"))


def test_example_worksheet_math_and_estimate_marking():
    result = capacity_policy.cost_worksheet(worksheet_input())
    warm = next(i for i in result["lineItems"] if i["kind"] == "warm")
    assert warm["usd"] == pytest.approx(2 * 1.39 * 730)
    overflow = next(i for i in result["lineItems"] if i["kind"] == "overflow")
    assert overflow["usd"] == pytest.approx(40 * 2.72 * 1.15)
    assert result["monthlyTotalUsd"] == pytest.approx(warm["usd"] + overflow["usd"] + 21.0)
    assert result["totalIsEstimate"] is True
    assert result["allInputsVerified"] is False
    envelope = result["evaluationEnvelope"]
    assert envelope["separateFromWarmBudget"] is True
    assert envelope["providerCapGuaranteed"] is False
    assert envelope["maxUsd"] == 100.0


def test_worksheet_verified_inputs_clear_the_estimate_flag():
    inputs = worksheet_input()
    for quote in inputs["quotes"]:
        quote["verification"] = "verified"
        quote["observedAtUtc"] = "2026-10-30T00:00:00Z"
    for item in inputs["storage"]:
        item["verification"] = "verified"
    result = capacity_policy.cost_worksheet(inputs)
    assert result["allInputsVerified"] is True
    assert result["totalIsEstimate"] is False


@pytest.mark.parametrize(
    ("mutate", "fragment"),
    [
        (lambda d: d["warm"][0].update(quoteLabel="missing"), "quote-unknown"),
        (lambda d: d["quotes"][0].update(usdPerHour=-1), "invalid-number"),
        (lambda d: d["quotes"][0].update(verification="hoped"), "verification"),
        (lambda d: d.update(billingHours=9000), "billingHours-out-of-range"),
        (lambda d: d["warm"][0].update(dutyCycleFraction=1.5), "duty-above-1"),
        (lambda d: d.update(kind="aivo.other/1"), "worksheet:kind"),
    ],
)
def test_worksheet_refuses_bad_inputs(mutate, fragment):
    inputs = copy.deepcopy(worksheet_input())
    mutate(inputs)
    with pytest.raises(capacity_policy.PolicyRefused) as refused:
        capacity_policy.cost_worksheet(inputs)
    assert any(fragment in i for i in refused.value.issues)


# ── Committed current-facts snapshot ─────────────────────────────────────


def test_current_facts_snapshot_matches_its_sources():
    check = subprocess.run(
        [sys.executable, str(REPO_ROOT / "infra/runpod/scripts/capacity_facts.py"), "--check"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert check.returncode == 0, check.stdout + check.stderr


def test_current_facts_snapshot_reports_the_holds_not_readiness():
    facts = json.loads(FACTS_PATH.read_text(encoding="utf-8"))
    for model_id in capacity_policy.MODELS:
        model = facts["models"][model_id]
        assert model["approvedDeploymentEnvironments"] == []
        assert model["signedCeiling"]["allowed_data_classes"] == ["synthetic"]
        profile = facts["qualificationProfiles"][model_id]
        assert profile["applyEnabled"] is False
        assert profile["workersMin"] == 0
        assert profile["workersMax"] == 1
        assert profile["trafficDataClass"] == "synthetic"
    assert facts["productionActivationBlockers"]
    assert facts["pilotExceptionActivationBlockers"]
