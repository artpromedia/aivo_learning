"""The ``aivo.lesson.v1`` protocol files, vendored for this service.

The canonical source is the authoring kit at ``packages/lesson-studio/kit/``.
This service's image contains ``services/ai-svc/src`` and not ``packages/``,
so the three files the gateway needs are copied, byte for byte, under
``ai_svc/resources/aivo_lesson_v1/`` with the kit's own layout:

    python/aivo_lesson_protocol.py   the kit's response validator
    schema/lesson-v1.json            the response schema (JSON Schema Draft 7)
    docs/system-prompt.txt           the canonical authoring instructions

``tests/test_lesson_studio_protocol.py`` fails when any of the three differs
from the kit, and runs the kit's own validator tests against this copy. To take
a new kit version, replace the three files and the digests below in one change.

Nothing here builds a prompt from a profile, calls a model or logs content.
The vendored validator reports schema paths and rule names only.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
from functools import lru_cache
from pathlib import Path
from types import ModuleType
from typing import Any

#: ``ai_svc/resources/aivo_lesson_v1`` — passed to the vendored module as its
#: ``kit_root`` and used for the digests below.
RESOURCE_ROOT = Path(__file__).resolve().parent.parent / "resources" / "aivo_lesson_v1"

#: Vendored path → the kit path it must equal, relative to
#: ``packages/lesson-studio/kit``.
VENDORED_FILES: dict[str, str] = {
    "python/aivo_lesson_protocol.py": "python/aivo_lesson_protocol.py",
    "schema/lesson-v1.json": "schema/lesson-v1.json",
    "docs/system-prompt.txt": "docs/system-prompt.txt",
}

SCHEMA_VERSION = "aivo.lesson.v1"
SCHEMA_ID = "urn:aivo:lesson:v1"

#: SHA-256 of the vendored files as shipped (hex). ``canonical_resources``
#: refuses to hand out a prompt or schema whose bytes no longer match.
SYSTEM_PROMPT_SHA256 = "34db2ca94e1d0a8256de4c235950de691a46282d6bd6ef3138f8e8a8b820d6f4"
SCHEMA_SHA256 = "29ff7c14c20a1a6f52af1489a23a3200fa5c2ebd05cd654cbcb5043a43d3fab8"
#: SHA-256 of the SYSTEM MESSAGE a model receives: the system prompt, the
#: separator the kit's message builder uses, and the schema serialized the way
#: ``JSON.stringify`` does. This is the ``promptSha256`` the runtime persists.
SYSTEM_MESSAGE_SHA256 = "3eae94f702207f0aadb46e09f179db2be2f40eb22cedc6fb1a5bf6c26ca8f637"

#: How the kit's builder joins the prompt and the schema (``generate.ts``).
SCHEMA_SEPARATOR = "\n\nJSON Schema (Draft 7)\n"


class StudioContractDrift(RuntimeError):
    """The vendored prompt or schema is not the version this build pins."""


def sha256_hex(data: str | bytes) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


def js_json(value: Any) -> str:
    """``JSON.stringify(value)`` for JSON data: insertion order, no spaces,
    non-ASCII left as written. The kit's builder serializes the schema and the
    user message this way, so the bytes a model receives are the same from
    either side."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


@lru_cache(maxsize=1)
def _vendored() -> ModuleType:
    path = RESOURCE_ROOT / "python" / "aivo_lesson_protocol.py"
    spec = importlib.util.spec_from_file_location("ai_svc._vendored_aivo_lesson_protocol", path)
    if spec is None or spec.loader is None:  # pragma: no cover - a broken image
        raise StudioContractDrift("the vendored lesson protocol module is missing")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def vendored_module() -> ModuleType:
    """The kit's ``aivo_lesson_protocol`` module, loaded from the vendored copy."""
    return _vendored()


def protocol_error() -> type[Exception]:
    """The vendored ``LessonProtocolError`` (schema paths and rule names only)."""
    return _vendored().LessonProtocolError


def parse_lesson(raw: str | bytes) -> dict:
    """Size, strict UTF-8 JSON, duplicate keys and the full schema, on a raw reply."""
    return _vendored().parse_lesson(raw, kit_root=RESOURCE_ROOT)


def validate_lesson(decoded: Any) -> dict:
    return _vendored().validate_lesson(decoded, kit_root=RESOURCE_ROOT)


@lru_cache(maxsize=1)
def canonical_resources() -> tuple[str, dict, str]:
    """``(system prompt, schema, system message)`` after checking every digest.

    The schema is decoded in file order, so ``js_json`` reproduces the bytes
    the kit's builder appends."""
    prompt_bytes = (RESOURCE_ROOT / "docs" / "system-prompt.txt").read_bytes()
    schema_bytes = (RESOURCE_ROOT / "schema" / "lesson-v1.json").read_bytes()
    if sha256_hex(prompt_bytes) != SYSTEM_PROMPT_SHA256:
        raise StudioContractDrift("the vendored system prompt does not match its pinned digest")
    if sha256_hex(schema_bytes) != SCHEMA_SHA256:
        raise StudioContractDrift("the vendored schema does not match its pinned digest")
    prompt = prompt_bytes.decode("utf-8")
    schema = json.loads(schema_bytes)
    message = prompt + SCHEMA_SEPARATOR + js_json(schema)
    if sha256_hex(message) != SYSTEM_MESSAGE_SHA256:
        raise StudioContractDrift("the system message does not match its pinned digest")
    return prompt, schema, message


def system_message() -> str:
    return canonical_resources()[2]


def response_schema() -> dict:
    """A copy of the kit schema; changing it cannot affect validation."""
    return json.loads(js_json(canonical_resources()[1]))


def digests() -> dict[str, str]:
    """The provenance a receipt records for this contract (hex SHA-256)."""
    return {
        "systemPromptSha256": SYSTEM_PROMPT_SHA256,
        "schemaSha256": SCHEMA_SHA256,
        "systemMessageSha256": SYSTEM_MESSAGE_SHA256,
    }
