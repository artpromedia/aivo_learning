"""CC-07 — brain-svc's governed client must not drift from ai-svc's contract.

History (GL-A8-2): this file pinned brain-svc's twin ``MODEL_PRIORITY``
literal equal to ai-svc's, because both services ran the same hosted
cascade. brain-svc no longer runs ANY cascade — the assertion's subject is
gone, and its replacement is stronger: brain-svc must carry no model chain
at all. The twin-literal drift gate now covers the ONE contract brain-svc
depends on, ai-svc ``routes/brain_generate.py`` (``aivo.brain-generate.v1``)
and ``services/routing_receipts.py``, parsed with ``ast`` exactly as before.

The surface membership test is the one honest gap: ai-svc's closed
``SURFACES`` vocabulary (owned by CC-06) does not yet admit ``brain-svc``;
the exact two-token extension is in CC-07's orchestratorActions. Until it
lands the test is a STRICT xfail — visible in every run, and it FAILS (XPASS)
the moment the contract is extended so the marker cannot linger.
"""

from __future__ import annotations

import ast
from pathlib import Path

from brain_svc.services import ai_svc_client, llm_gateway

AI_SVC_SRC = Path(__file__).resolve().parents[2] / "ai-svc" / "src" / "ai_svc"
BRAIN_GENERATE = AI_SVC_SRC / "routes" / "brain_generate.py"
ROUTING_RECEIPTS = AI_SVC_SRC / "services" / "routing_receipts.py"
AI_SVC_GATEWAY = AI_SVC_SRC / "services" / "llm_gateway.py"
AI_SVC_AUTH = AI_SVC_SRC / "auth.py"
AI_SVC_INTERNAL_SECRET = AI_SVC_SRC / "internal_secret.py"


def _literal(path: Path, name: str):
    tree = ast.parse(path.read_text())
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == name:
                    return ast.literal_eval(node.value)
    raise AssertionError(f"{name} not found in {path}")


def _literal_field_choices(path: Path, class_name: str, field: str) -> tuple[str, ...]:
    """The ``Literal[...]`` members of ``class_name.field`` in the ai-svc source."""
    tree = ast.parse(path.read_text())
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef) and node.name == class_name:
            for stmt in node.body:
                if (
                    isinstance(stmt, ast.AnnAssign)
                    and isinstance(stmt.target, ast.Name)
                    and stmt.target.id == field
                    and isinstance(stmt.annotation, ast.Subscript)
                ):
                    inner = stmt.annotation.slice
                    elts = inner.elts if isinstance(inner, ast.Tuple) else [inner]
                    return tuple(ast.literal_eval(e) for e in elts)
    raise AssertionError(f"{class_name}.{field} Literal not found in {path}")


def test_schema_version_and_route_path_match_ai_svc():
    assert _literal(BRAIN_GENERATE, "SCHEMA_VERSION") == ai_svc_client.SCHEMA_VERSION
    source = BRAIN_GENERATE.read_text()
    assert 'prefix="/api/ai/brain"' in source and '@router.post("/generate"' in source
    assert ai_svc_client.GENERATE_PATH == "/api/ai/brain/generate"


def test_wire_purpose_is_in_ai_svc_closed_vocabulary():
    purposes = _literal(BRAIN_GENERATE, "PURPOSES")
    assert ai_svc_client.WIRE_PURPOSE in purposes
    assert ai_svc_client.WIRE_PURPOSE in _literal_field_choices(
        BRAIN_GENERATE, "BrainGenerateRequest", "purpose"
    )


def test_brain_svc_surface_is_admitted_by_ai_svc():
    assert ai_svc_client.SURFACE in _literal(BRAIN_GENERATE, "SURFACES")
    assert ai_svc_client.SURFACE in _literal_field_choices(
        BRAIN_GENERATE, "BrainGenerateRequest", "surface"
    )


def test_size_timeout_and_token_caps_match_ai_svc():
    for name in (
        "DEFAULT_TIMEOUT_MS",
        "MIN_TIMEOUT_MS",
        "MAX_TIMEOUT_MS",
        "MAX_TOKENS_CEILING",
        "MAX_SYSTEM_CHARS",
        "MAX_CONTEXT_CHARS",
        "MAX_PROMPT_CHARS",
    ):
        assert _literal(BRAIN_GENERATE, name) == getattr(ai_svc_client, name), name


def test_fallback_classes_and_family_prefix_match_ai_svc_receipts():
    assert tuple(_literal(ROUTING_RECEIPTS, "FALLBACK_CLASSES")) == ai_svc_client.FALLBACK_CLASSES
    assert _literal(ROUTING_RECEIPTS, "AIVO_FAMILY_PREFIX") == ai_svc_client.AIVO_FAMILY_PREFIX
    assert _literal(ROUTING_RECEIPTS, "HOSTED_FAMILY") == ai_svc_client.HOSTED_FAMILY


def test_internal_auth_header_and_dev_token_match_ai_svc():
    """ai-svc's brain route authenticates through the ONE shared internal-auth
    dependency (``ai_svc.auth.require_internal_service``); the header names and
    the dev token brain-svc sends must match that implementation."""
    route_source = BRAIN_GENERATE.read_text()
    auth_source = AI_SVC_AUTH.read_text()
    assert "require_internal_service" in route_source
    assert 'alias="X-Internal-Auth"' in auth_source
    assert 'alias="X-Tenant-Id"' in route_source and 'alias="X-Request-Id"' in route_source
    # ai-svc resolves INTERNAL_AI_TOKEN through ai_svc.internal_secret (X9:
    # the dev default applies in local development only); that module holds
    # the dev token brain-svc must match.
    assert 'internal_sender_secret("INTERNAL_AI_TOKEN")' in auth_source
    assert f'"INTERNAL_AI_TOKEN": "{ai_svc_client.DEV_INTERNAL_AI_TOKEN}"' in AI_SVC_INTERNAL_SECRET.read_text()


def test_brain_svc_carries_no_model_chain_while_ai_svc_still_does():
    """The old parity subject: ai-svc keeps its cascade; brain-svc must not."""
    assert isinstance(_literal(AI_SVC_GATEWAY, "MODEL_PRIORITY"), list)
    brain_gateway_source = Path(llm_gateway.__file__).read_text()
    assert "MODEL_PRIORITY" not in brain_gateway_source
    assert "litellm" not in brain_gateway_source
    assert not hasattr(llm_gateway, "MODEL_PRIORITY")
    client_source = Path(ai_svc_client.__file__).read_text()
    assert "litellm" not in client_source
    assert "acompletion" not in client_source
