"""CC-09 — binding-invariant parity on the Python enforcement layer.

The golden corpus packages/aivo-intelligence-contracts/schemas/golden/
binding-invariants.json is the ONE list of accept/reject cases every layer
must agree on. Here:

  * python  = contracts.validate_binding (registration-time contract) PLUS
              config_validator.validate_production_config's
              PER-LEARNER-ADAPTER check (production preflight) — together the
              Python enforcement of the family-level binding contract;
  * json    = the FROZEN artifact schemas/ModelDeploymentBinding.schema.json
              validated with the independent `jsonschema` Draft 7 validator
              (the TS suite validates the same artifact with its own
              validator — two implementations, one verdict per case).

Twin-literal parity (ADR 0042): the gateway-route pattern and the traffic
stages restated in contracts.py are pinned equal to the frozen artifact.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import pytest

try:
    import jsonschema
except (
    ImportError
) as exc:  # pragma: no cover - a missing dependency is a hard failure, never a skip
    raise ImportError(
        "CC-09 parity test needs the independent JSON Schema validator: add "
        "`jsonschema>=4.20` to services/model-serving-svc/requirements-dev.txt "
        "(CI installs exactly requirements.txt + requirements-dev.txt)"
    ) from exc

from model_serving_svc.config_validator import validate_production_config
from model_serving_svc.contracts import (
    GATEWAY_ROUTE_MAX_LENGTH,
    GATEWAY_ROUTE_PATTERN,
    TRAFFIC_STAGES,
    validate_binding,
)

CONTRACTS = Path(__file__).resolve().parents[3] / "packages" / "aivo-intelligence-contracts"
CORPUS = json.loads((CONTRACTS / "schemas" / "golden" / "binding-invariants.json").read_text())
ARTIFACT = json.loads((CONTRACTS / "schemas" / "ModelDeploymentBinding.schema.json").read_text())


def _set_path(target: dict[str, Any], dotted: str, value: Any) -> None:
    parts = dotted.split(".")
    cur = target
    for p in parts[:-1]:
        if not isinstance(cur.get(p), dict):
            cur[p] = {}
        cur = cur[p]
    cur[parts[-1]] = value


def _unset_path(target: dict[str, Any], dotted: str) -> None:
    parts = dotted.split(".")
    cur = target
    for p in parts[:-1]:
        cur = cur[p]
    cur.pop(parts[-1], None)


def build_binding(case: dict[str, Any]) -> dict[str, Any]:
    binding = copy.deepcopy(CORPUS["base"])
    for key, value in case["set"].items():
        _set_path(binding, key, value)
    for key in case["unset"]:
        _unset_path(binding, key)
    return binding


def python_verdict(binding: dict[str, Any]) -> tuple[bool, set[str]]:
    issues = set(validate_binding(copy.deepcopy(binding)))
    codes = {v.code for v in validate_production_config({}, [copy.deepcopy(binding)])}
    return (not issues and not codes), issues | codes


_JSON_VALIDATOR = jsonschema.Draft7Validator(ARTIFACT)


def json_verdict(binding: dict[str, Any]) -> bool:
    return _JSON_VALIDATOR.is_valid(binding)


PY_CASES = [c for c in CORPUS["cases"] if "python" in c["layers"]]
JSON_CASES = [c for c in CORPUS["cases"] if "json" in c["layers"]]


# ── twin-literal parity with the frozen artifact ─────────────────────────


def test_artifact_is_a_valid_draft7_schema():
    jsonschema.Draft7Validator.check_schema(ARTIFACT)


def test_gateway_route_pattern_matches_frozen_contract():
    props = ARTIFACT["definitions"]["ModelDeploymentBinding"]["properties"]
    assert props["gatewayRoute"]["pattern"] == GATEWAY_ROUTE_PATTERN
    assert props["gatewayRoute"]["maxLength"] == GATEWAY_ROUTE_MAX_LENGTH


def test_traffic_stages_match_frozen_contract():
    all_of = ARTIFACT["definitions"]["ModelDeploymentBinding"]["allOf"]
    assert tuple(all_of[0]["if"]["properties"]["stage"]["enum"]) == TRAFFIC_STAGES
    assert all_of[0]["then"]["required"] == ["rollbackDeploymentId"]
    assert (
        all_of[0]["then"]["properties"]["scorecard"]["properties"]["dataOrigin"]["const"] == "real"
    )


def test_corpus_base_and_seed_rows_are_valid_on_both_layers():
    assert python_verdict(CORPUS["base"])[0]
    assert json_verdict(CORPUS["base"])
    for row in CORPUS["dbSeed"]["rows"]:
        wire = {k: v for k, v in row.items() if k != "db"}
        assert python_verdict(wire)[0], row["deploymentId"]
        assert json_verdict(wire), row["deploymentId"]


# ── the corpus, case by case ─────────────────────────────────────────────


@pytest.mark.parametrize("case", PY_CASES, ids=[c["id"] for c in PY_CASES])
def test_python_layer_agrees_with_golden_case(case):
    accepted, codes = python_verdict(build_binding(case))
    assert accepted == (case["expect"] == "accept"), sorted(codes)
    for expected in (case.get("violations") or {}).get("python", []):
        assert expected in codes, f"{case['id']}: expected {expected} in {sorted(codes)}"


@pytest.mark.parametrize("case", JSON_CASES, ids=[c["id"] for c in JSON_CASES])
def test_json_schema_layer_agrees_with_golden_case(case):
    assert json_verdict(build_binding(case)) == (case["expect"] == "accept")


def test_every_layer_exclusion_is_explicit():
    for case in CORPUS["cases"]:
        for layer in CORPUS["layers"]:
            covered = layer in case["layers"]
            noted = len((case.get("layerNotes") or {}).get(layer, "")) > 10
            assert covered != noted, f"{case['id']}: layer {layer} must be covered XOR noted"


def test_planted_defect_allof_is_load_bearing_for_the_json_layer():
    """Without the generated allOf block, the raw artifact would accept a
    synthetic-justified, rollback-less production binding — the exact gap of
    P1-JSONSCHEMA-REFINEMENTS-DROPPED. Proves the block does the work."""
    stripped = copy.deepcopy(ARTIFACT)
    del stripped["definitions"]["ModelDeploymentBinding"]["allOf"]
    weak = jsonschema.Draft7Validator(stripped)
    synthetic = build_binding(
        next(c for c in CORPUS["cases"] if c["id"] == "reject-production-synthetic-scorecard")
    )
    no_rollback = build_binding(
        next(c for c in CORPUS["cases"] if c["id"] == "reject-production-no-rollback-target")
    )
    assert weak.is_valid(synthetic) and not json_verdict(synthetic)
    assert weak.is_valid(no_rollback) and not json_verdict(no_rollback)


@pytest.mark.parametrize(
    "route",
    [
        "http://10.0.0.5:8000",
        "https://api.openai.com/v1/chat/completions",
        "vllm-educore.aivo.svc.cluster.local:8000",
        "brain-svc:/v1/aivo-educore/invoke",
        "model-serving-svc:/v2/aivo-educore/invoke",
        "model-serving-svc:/v1/../internal/deployments",
        "model-serving-svc:/v1/aivo-educore/invoke?x=1",
        "model-serving-svc:/v1/" + "a" * 200,
    ],
)
def test_gateway_route_shape_rejected(route):
    binding = copy.deepcopy(CORPUS["base"])
    binding["gatewayRoute"] = route
    assert "gateway-route-shape" in validate_binding(binding)


@pytest.mark.parametrize(
    "route",
    ["model-serving-svc:/v1/aivo-educore/invoke", "model-serving-svc:/v1/kt/estimate"],
)
def test_gateway_route_shape_accepted(route):
    binding = copy.deepcopy(CORPUS["base"])
    binding["gatewayRoute"] = route
    assert "gateway-route-shape" not in validate_binding(binding)
