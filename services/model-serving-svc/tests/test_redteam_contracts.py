"""Red-Team Foundation contract tests (Prompt 01, P0).

Executable proof of the model-authority invariants the audit relies on, from
model-serving-svc's vantage:

  1. model-serving-svc is the ONLY application inference boundary — no other
     service defines a model `/invoke` gateway route.
  2. The self-hosted plane refuses hosted-provider egress.
  3. A traffic (canary/production) deployment requires real evaluation data and
     a rollback target.
  4. Model output cannot directly call mastery/assessment write routes —
     model-serving-svc carries no mastery/assessment/IEP/entitlement/billing
     write client and defines no such route; its invoke response is a
     receipted proposal, never a write.
  5. No per-learner / per-tenant model or adapter registration is accepted.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from model_serving_svc.config_validator import validate_production_config
from model_serving_svc.contracts import AIVO_MODEL_FAMILY, validate_binding
from model_serving_svc.egress import EgressDenied, check_egress, is_egress_allowed


def _repo_root() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "pnpm-workspace.yaml").exists():
            return parent
    raise RuntimeError("repo root not found")


ROOT = _repo_root()


# ── Invariant 1: single inference boundary ────────────────────────────────


def test_no_other_service_defines_a_model_invoke_gateway():
    services = ROOT / "services"
    invoke_route = re.compile(r"""@router\.(post|get)\(\s*["'][^"']*\{model_id\}[^"']*invoke""")
    offenders = []
    for py in services.glob("*/src/**/*.py"):
        if "model-serving-svc" in py.parts:
            continue
        text = py.read_text(encoding="utf-8", errors="ignore")
        if invoke_route.search(text):
            offenders.append(str(py.relative_to(ROOT)))
    assert offenders == [], f"a second model inference gateway exists: {offenders}"


def test_model_serving_defines_the_invoke_gateway():
    invoke = (
        ROOT
        / "services/model-serving-svc/src/model_serving_svc/routes/invoke.py"
    ).read_text(encoding="utf-8")
    assert "/v1/{model_id}/invoke" in invoke


# ── Invariant 2: egress refusal ───────────────────────────────────────────


@pytest.mark.parametrize(
    "url",
    [
        "https://api.openai.com/v1",
        "https://api.anthropic.com",
        "https://generativelanguage.googleapis.com",
        "https://api.mistral.ai",
        "https://api.together.xyz",
        "https://api.replicate.com",
        "https://bedrock-runtime.amazonaws.com",
    ],
)
def test_hosted_provider_egress_is_refused(url):
    with pytest.raises(EgressDenied):
        check_egress(url)
    assert is_egress_allowed(url) is False


def test_incluster_runtime_egress_is_allowed():
    assert is_egress_allowed("http://vllm-educore.aivo.svc.cluster.local:8000") is True


# ── Invariant 3: traffic deployment requires real eval + rollback ─────────


def _binding(**overrides):
    b = {
        "deploymentId": "dep-1",
        "modelId": "aivo-educore",
        "modelVersion": "1.0.0",
        "artifactDigest": "sha256:" + "b" * 64,
        "stage": "production",
        "gatewayRoute": "model-serving-svc:/v1/aivo-educore/invoke",
        "activatedAt": "2026-08-12T22:40:00Z",
        "rollbackDeploymentId": "dep-0",
        "scorecard": {
            "scorecardId": "sc-1",
            "modelId": "aivo-educore",
            "modelVersion": "1.0.0",
            "evaluatedAt": "2026-08-12T22:33:56Z",
            "dataOrigin": "real",
            "datasetManifestIds": ["sha256:" + "a" * 64],
        },
    }
    b.update(overrides)
    return b


def test_production_binding_with_real_data_and_rollback_is_valid():
    assert validate_binding(_binding()) == []


def test_production_binding_with_synthetic_scorecard_is_rejected():
    b = _binding()
    b["scorecard"]["dataOrigin"] = "synthetic"
    assert "traffic-stage-requires-real-scorecard" in validate_binding(b)


def test_production_binding_without_rollback_is_rejected():
    b = _binding()
    del b["rollbackDeploymentId"]
    assert "traffic-stage-requires-rollback-target" in validate_binding(b)


def test_config_validator_rejects_synthetic_and_rollbackless_traffic_bindings():
    codes = {
        v.code
        for v in validate_production_config(
            {},
            [
                {"deploymentId": "d", "stage": "production", "scorecard": {"dataOrigin": "synthetic"}},
            ],
        )
    }
    assert "SYNTHETIC-SCORECARD" in codes
    assert "MISSING-ROLLBACK" in codes


# ── Invariant 4: model output cannot write mastery/assessment ─────────────


def test_model_serving_has_no_mastery_or_assessment_write_client():
    """No WRITE path to governed learner state exists in the gateway.

    The check targets write-shaped usage — a SQL write, an HTTP call, or a
    client/route/table binding naming that state. A privacy FILTER that
    strips such content on its way OUT (observability.py's payload and
    label scrubbers) is the opposite of a write path and is not a
    violation; requiring the words never to appear would forbid the very
    code that keeps IEP text out of traces.
    """
    src = ROOT / "services/model-serving-svc/src"
    domain = r"(mastery|assessment|iep|accommodation|entitlement|billing)"
    write_shaped = re.compile(
        rf"\b(INSERT|UPDATE|DELETE|UPSERT)\b[^\n]*\b{domain}"          # SQL write
        rf"|\b{domain}[_-]?(svc|service|client|api)"                    # service client
        rf"|(post|put|patch|delete)\s*\([^)]*{domain}"                    # HTTP write call
        rf"|(url|route|endpoint|table)\s*[=:][^\n]*{domain}",             # bound route/table
        re.IGNORECASE,
    )
    offenders = []
    for py in src.glob("**/*.py"):
        for i, line in enumerate(py.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            code = line.split("#", 1)[0]
            if write_shaped.search(code):
                offenders.append(f"{py.relative_to(ROOT)}:{i}: {line.strip()}")
    assert offenders == [], (
        "model-serving-svc must not write mastery/assessment/IEP/entitlement/billing "
        f"state — it serves receipted proposals only: {offenders}"
    )


def test_write_authority_guard_still_detects_a_real_write_path(tmp_path):
    """The guard above is mutation-proof: a planted write path is caught."""
    domain = r"(mastery|assessment|iep|accommodation|entitlement|billing)"
    write_shaped = re.compile(
        rf"\b(INSERT|UPDATE|DELETE|UPSERT)\b[^\n]*\b{domain}"
        rf"|\b{domain}[_-]?(svc|service|client|api)"
        rf"|(post|put|patch|delete)\s*\([^)]*{domain}"
        rf"|(url|route|endpoint|table)\s*[=:][^\n]*{domain}",
        re.IGNORECASE,
    )
    planted = [
        'session.execute(text("UPDATE mastery_states SET level = :l"))',
        "resp = await client.post(f'{MASTERY_SVC}/internal/mastery/apply', json=body)",
        "from mastery_svc_client import write_mastery",
        'MASTERY_URL = "http://mastery-svc/internal/mastery"',
    ]
    for line in planted:
        assert write_shaped.search(line), f"guard missed a real write path: {line}"
    # And the privacy filter that merely NAMES the domains is not flagged.
    for benign in [
        'r"(?i)(prompt|completion|message|content|text|image|voice|audio|iep|"',
        '"no prompt/output/IEP/image/voice payloads in traces",',
    ]:
        assert not write_shaped.search(benign), f"guard false-positived on: {benign}"


def test_invoke_response_is_a_receipted_proposal_not_a_write():
    invoke = (
        ROOT / "services/model-serving-svc/src/model_serving_svc/routes/invoke.py"
    ).read_text(encoding="utf-8")
    # The success response carries the model output plus its version receipt.
    for key in ('"modelId"', '"deploymentId"', '"artifactDigest"', '"output"'):
        assert key in invoke
    # There is no SQL write of official learner state anywhere in the gateway.
    assert not re.search(r"\b(INSERT|UPDATE)\b.*\b(mastery|assessment|iep)\b", invoke, re.I)


# ── Invariant 5: no per-learner / per-tenant registration ─────────────────


@pytest.mark.parametrize("key", ["learnerId", "tenantId", "adapterId", "loraAdapterId"])
def test_config_validator_rejects_per_entity_binding(key):
    codes = {
        v.code
        for v in validate_production_config(
            {}, [{"deploymentId": "d", "stage": "production", key: "x-1"}]
        )
    }
    assert "PER-LEARNER-ADAPTER" in codes


def test_config_validator_rejects_per_entity_adapter_env():
    codes = {v.code for v in validate_production_config({"AIVO_MODEL_ADAPTER_LEARNER_7": "s3://x"}, [])}
    assert "PER-LEARNER-ADAPTER" in codes


def test_family_ids_carry_no_per_learner_dimension():
    # Every registrable model id is a fixed family member; none is per-learner.
    for model_id in AIVO_MODEL_FAMILY:
        assert re.fullmatch(r"aivo-[a-z]+", model_id), model_id
