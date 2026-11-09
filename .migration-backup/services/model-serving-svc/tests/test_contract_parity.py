"""Twin-literal parity with the FROZEN contract artifacts.

The Python enforcement in contracts.py restates the model-plane
vocabularies; this gate reads the generated JSON Schema artifacts under
packages/aivo-intelligence-contracts/schemas/ and pins the two sides equal —
a drift on either side fails CI (the ADR 0042 twin-literal pattern, with
the frozen artifacts as the reference instead of a second literal block).
"""
import json
from pathlib import Path

from model_serving_svc.contracts import (
    AIVO_MODEL_FAMILY,
    DEPLOYMENT_STAGES,
    EVALUATION_DATA_ORIGINS,
)

SCHEMAS = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
)


def _definition(artifact: str) -> dict:
    doc = json.loads((SCHEMAS / artifact).read_text())
    return doc["definitions"][artifact.replace(".schema.json", "")]


def test_model_family_matches_frozen_contract():
    binding = _definition("ModelDeploymentBinding.schema.json")
    assert tuple(binding["properties"]["modelId"]["enum"]) == AIVO_MODEL_FAMILY


def test_stages_match_frozen_contract():
    binding = _definition("ModelDeploymentBinding.schema.json")
    assert tuple(binding["properties"]["stage"]["enum"]) == DEPLOYMENT_STAGES


def test_data_origins_match_frozen_contract():
    scorecard = _definition("ModelScorecardRef.schema.json")
    assert tuple(scorecard["properties"]["dataOrigin"]["enum"]) == EVALUATION_DATA_ORIGINS
