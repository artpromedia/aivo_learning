"""Python vocabulary parity with the FROZEN tutor-agent contract artifacts (Phase 8).

Python restates the tutor-agent vocabularies in two places — the ai-svc
turn loop (serving modes, action kinds) and the aivo_ml corpus gate
(tutor keys, dataset names, action kinds, levels, bands). This gate
reads the generated artifacts under packages/aivo-intelligence-contracts
and pins every restatement equal to the frozen reference, so a drift on
either side fails CI (the ADR 0042 twin-literal pattern, with the frozen
artifacts as the reference instead of a second literal block — same as
model-serving-svc/tests/test_contract_parity.py).

The aivo_ml corpus module lives in a separate package that is not
installed in this service's environment; it is deliberately stdlib-only,
so loading its file by path keeps this gate dependency-free.

Run with:  python3 -m pytest tests/test_tutor_agent_contract_parity.py -q   (from services/ai-svc)
"""
from __future__ import annotations

import asyncio
import importlib.util
import json
import re
import sys
import types
from pathlib import Path

from ai_svc.agent.actions import ACTION_KINDS
from ai_svc.agent.loop import AgentTurnRequest, run_turn
from ai_svc.agent.tiering import TokenEnvelope

REPO_ROOT = Path(__file__).resolve().parents[3]
CONTRACTS = REPO_ROOT / "packages" / "aivo-intelligence-contracts"
SCHEMAS = CONTRACTS / "schemas"
CONTRACT_SRC_TS = CONTRACTS / "src" / "tutor-agent.ts"
ML_CORPUS_FILE = REPO_ROOT / "ml" / "src" / "aivo_ml" / "corpus" / "tutor_agent.py"

#: The frozen serving-mode vocabulary (TUTOR_AGENT_SERVING_MODES in the
#: TS contracts). Restated here on purpose — the twin literal is what
#: turns silent contract drift into a test failure.
FROZEN_SERVING_MODES = (
    "aivo_self_hosted",
    "hosted_fallback",
    "deterministic_fallback",
    "unavailable",
)


def _definition(artifact: str) -> dict:
    doc = json.loads((SCHEMAS / artifact).read_text())
    return doc["definitions"][artifact.replace(".schema.json", "")]


def _load_ml_corpus():
    spec = importlib.util.spec_from_file_location(
        "_parity_aivo_ml_corpus_tutor_agent", ML_CORPUS_FILE
    )
    assert spec is not None and spec.loader is not None, f"missing {ML_CORPUS_FILE}"
    module = importlib.util.module_from_spec(spec)
    # The corpus module defines dataclasses, whose field resolution looks
    # the defining module up in sys.modules — register before exec.
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


# ── servingMode: frozen enum ↔ what loop.py actually emits ───────────────────


def test_turn_envelope_serving_mode_enum_is_frozen():
    envelope = _definition("TutorAgentTurnEnvelope.schema.json")
    assert tuple(envelope["properties"]["servingMode"]["enum"]) == FROZEN_SERVING_MODES


def test_loop_emits_exactly_the_contract_serving_modes(monkeypatch):
    """Exercise run_turn under the three gateway outcomes and pin the set
    of modes it can emit against the artifact enum — a string typo in the
    loop would otherwise ship receipts no consumer can validate."""

    def _req() -> AgentTurnRequest:
        return AgentTurnRequest(
            tutor_key="nova",
            persona_context="You are Nova.",
            observation={"beat": "check"},
            allowed_actions=["advance"],
            token_envelope=TokenEnvelope(limit=8000, used=0),
        )

    async def _emit(fake_generate) -> str:
        fake = types.ModuleType("ai_svc.services.llm_gateway")
        fake.generate_completion = fake_generate
        monkeypatch.setitem(sys.modules, "ai_svc.services.llm_gateway", fake)
        result = await run_turn(_req())
        return result.serving.mode

    async def hosted(**kwargs):
        return {"content": '{"action": {"kind": "advance"}}', "model": "hosted/x"}

    async def self_hosted(**kwargs):
        return {
            "content": '{"action": {"kind": "advance"}}',
            "model": "aivo-educore-8b",
            "self_hosted": True,
            "deployment_id": "dep-1",
            "artifact_digest": "sha256:" + "a" * 64,
        }

    async def broken(**kwargs):
        raise RuntimeError("gateway down")

    emitted = {
        asyncio.run(_emit(hosted)),
        asyncio.run(_emit(self_hosted)),
        asyncio.run(_emit(broken)),
    }
    assert emitted == {"aivo_self_hosted", "hosted_fallback", "deterministic_fallback"}
    enum = set(
        _definition("TutorAgentTurnEnvelope.schema.json")["properties"]["servingMode"]["enum"]
    )
    assert emitted < enum
    # "unavailable" is the caller's (tutor-svc's) word for ai-svc being
    # unreachable — this service can never truthfully claim it about a
    # turn it just served, so it must stay outside the loop's vocabulary.
    assert enum - emitted == {"unavailable"}


# ── action kinds: artifacts ↔ ai_svc.agent.actions ───────────────────────────


def test_action_kind_enums_match_the_python_action_set():
    candidate = _definition("TutorAgentActionCandidate.schema.json")
    assert tuple(candidate["properties"]["kind"]["enum"]) == ACTION_KINDS

    decision = _definition("TutorAgentDecision.schema.json")
    candidates_kind = decision["properties"]["candidates"]["items"]["properties"]["kind"]
    assert tuple(candidates_kind["enum"]) == ACTION_KINDS

    profile = _definition("TutorAgentProfile.schema.json")
    policy_kind = profile["properties"]["actionPolicy"]["additionalProperties"]["items"]
    assert tuple(policy_kind["enum"]) == ACTION_KINDS


# ── aivo_ml corpus twins: tutor keys, dataset names, vocabularies ────────────


def test_ml_corpus_tutor_keys_match_frozen_contract():
    corpus = _load_ml_corpus()
    profile = _definition("TutorAgentProfile.schema.json")
    assert tuple(profile["properties"]["tutorKey"]["enum"]) == corpus.TUTOR_KEYS
    # The turn envelope routes by the same keys; both artifacts must agree.
    envelope = _definition("TutorAgentTurnEnvelope.schema.json")
    assert tuple(envelope["properties"]["tutorKey"]["enum"]) == corpus.TUTOR_KEYS


def test_ml_corpus_action_kinds_match_frozen_contract():
    corpus = _load_ml_corpus()
    candidate = _definition("TutorAgentActionCandidate.schema.json")
    assert tuple(candidate["properties"]["kind"]["enum"]) == corpus.TUTOR_AGENT_ACTION_KINDS
    # ...and therefore the loop's closed action set (pinned to the same
    # artifact above) — training vocabulary and runtime vocabulary must
    # be one list, or the trained policy proposes illegal moves.
    assert corpus.TUTOR_AGENT_ACTION_KINDS == ACTION_KINDS


def _dist_dataset_names() -> tuple[str, ...]:
    """Dataset names have no JSON Schema artifact (they are a registry, not
    a record shape); the COMMITTED contract source is the frozen reference.
    The source, not dist: python-validate CI never builds the TS packages,
    and a parity gate that needs a build step silently stops gating there."""
    source = CONTRACT_SRC_TS.read_text()
    match = re.search(r"TUTOR_AGENT_DATASET_NAMES = \[(.*?)\]", source, re.DOTALL)
    assert match, "TUTOR_AGENT_DATASET_NAMES literal missing from contract source"
    names = tuple(re.findall(r'"([^"]+)"', match.group(1)))
    assert names, "TUTOR_AGENT_DATASET_NAMES literal is empty in contract source"
    return names


def test_ml_corpus_dataset_names_match_frozen_contract():
    corpus = _load_ml_corpus()
    dist_names = _dist_dataset_names()
    profile = _definition("TutorAgentProfile.schema.json")
    tutor_keys = tuple(profile["properties"]["tutorKey"]["enum"])
    # The registry rule (tutorAgentDatasetName: "<key>-agent") must hold
    # for every frozen tutor key, with exactly one extra name — the
    # shared mixture — closing the list.
    assert dist_names[:-1] == tuple(f"{key}-agent" for key in tutor_keys)
    assert len(dist_names) == len(tutor_keys) + 1
    assert dist_names == corpus.TUTOR_AGENT_DATASET_NAMES
    assert dist_names[-1] == corpus.SHARED_MIXTURE_NAME


def test_ml_corpus_example_vocabularies_match_frozen_contract():
    corpus = _load_ml_corpus()
    example = _definition("TutorAgentTrainingExample.schema.json")
    props = example["properties"]
    assert tuple(props["functioningLevel"]["enum"]) == corpus.TUTOR_AGENT_FUNCTIONING_LEVELS
    assert tuple(props["gradeBand"]["enum"]) == corpus.TUTOR_AGENT_GRADE_BANDS
    assert tuple(
        props["provenance"]["properties"]["source"]["enum"]
    ) == corpus.TUTOR_AGENT_EXAMPLE_SOURCES
    assert tuple(props["reviewerState"]["enum"]) == corpus.TUTOR_AGENT_REVIEW_STATES
