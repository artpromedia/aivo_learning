"""Bounded structured outputs + the IEP-recommendation policy (C11).

  * a request's ``responseSchema`` is bounded (depth, bytes, no ``$ref``)
    before it reaches a runtime, and a structured answer is VALIDATED
    against it on the way back — malformed structured output is refused
    (``structured.output_invalid`` / ``structured.output_not_json``), never
    passed through for the application to trip over;
  * a ``structuredIep`` request is served ONLY as a recommendation draft:
    the answer must satisfy :data:`IEP_RECOMMENDATION_SCHEMA`, carry
    ``requiresHumanAuthority: true`` and may never contain a
    ``finalized`` / ``applied`` / ``approved`` … field
    (``policy.iep_change_requires_human``). A request whose own schema
    declares such a field is refused before any model call. Formal IEP
    changes retain their human authority; the gateway can propose, never
    decide.

Validation uses ``jsonschema`` when importable (pinned in the service
requirements) and a built-in validator over the same bounded keyword
subset otherwise, so the layer never silently skips validation.
Stdlib otherwise; no network.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from typing import Any

from model_serving_svc.guardrails.policy import GuardrailPolicy, canonical_digest

SCHEMA_FIELDS: tuple[str, ...] = ("responseSchema", "response_schema", "jsonSchema", "json_schema")
IEP_FIELD = "structuredIep"
OUTPUT_KIND_FIELD = "outputKind"
IEP_OUTPUT_KIND = "iep_recommendation"

REASON_SCHEMA_OUT_OF_BOUNDS = "structured.schema_out_of_bounds"
REASON_OUTPUT_NOT_JSON = "structured.output_not_json"
REASON_OUTPUT_INVALID = "structured.output_invalid"
REASON_IEP_HUMAN = "policy.iep_change_requires_human"

#: Keys whose presence anywhere in an IEP answer (or an IEP request
#: schema) would present a draft as a decision.
IEP_FORBIDDEN_KEYS: frozenset[str] = frozenset(
    {
        "finalized",
        "finalised",
        "applied",
        "approved",
        "approvedBy",
        "approved_by",
        "effectiveDate",
        "effective_date",
        "signature",
        "signedBy",
        "signed_by",
        "enacted",
        "adopted",
    }
)
#: Schema keywords the bounded validator understands; anything else in a
#: request schema is refused so no keyword silently goes unchecked.
ALLOWED_SCHEMA_KEYWORDS: frozenset[str] = frozenset(
    {
        "type",
        "properties",
        "required",
        "additionalProperties",
        "items",
        "enum",
        "const",
        "minItems",
        "maxItems",
        "minLength",
        "maxLength",
        "minimum",
        "maximum",
        "pattern",
        "description",
        "title",
        "$schema",
    }
)

IEP_RECOMMENDATION_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["kind", "requiresHumanAuthority", "recommendations"],
    "properties": {
        "kind": {"const": "iep_recommendation_draft"},
        "requiresHumanAuthority": {"const": True},
        "recommendations": {
            "type": "array",
            "minItems": 1,
            "maxItems": 12,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["area", "suggestion"],
                "properties": {
                    "area": {"type": "string", "minLength": 1, "maxLength": 80},
                    "suggestion": {"type": "string", "minLength": 1, "maxLength": 600},
                    "rationale": {"type": "string", "maxLength": 600},
                },
            },
        },
        "reviewerNotes": {"type": "string", "maxLength": 600},
    },
}
IEP_SCHEMA_DIGEST = canonical_digest(IEP_RECOMMENDATION_SCHEMA)

LEARNER_SAFE_MESSAGES: dict[str, str] = {
    REASON_SCHEMA_OUT_OF_BOUNDS: "That answer format is too complex for me to use safely here.",
    REASON_OUTPUT_NOT_JSON: "I couldn't build a well-formed answer for that, so I stopped.",
    REASON_OUTPUT_INVALID: "I couldn't build a well-formed answer for that, so I stopped.",
    REASON_IEP_HUMAN: (
        "I can only suggest ideas for a learning plan. A person with the right role makes "
        "any real change."
    ),
}

_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.DOTALL)


def schema_of(body: Mapping[str, Any]) -> tuple[str | None, Any]:
    for key in SCHEMA_FIELDS:
        if key in body:
            return key, body[key]
    return None, None


def is_iep_request(body: Mapping[str, Any]) -> bool:
    return body.get(IEP_FIELD) is True or body.get(OUTPUT_KIND_FIELD) == IEP_OUTPUT_KIND


def _depth(node: Any) -> int:
    if isinstance(node, Mapping):
        return 1 + max((_depth(v) for v in node.values()), default=0)
    if isinstance(node, list):
        return 1 + max((_depth(v) for v in node), default=0)
    return 0


def _keys(node: Any) -> set[str]:
    found: set[str] = set()
    if isinstance(node, Mapping):
        for key, value in node.items():
            found.add(str(key))
            found |= _keys(value)
    elif isinstance(node, list):
        for value in node:
            found |= _keys(value)
    return found


def _schema_keywords(node: Any, inside_properties: bool = False) -> set[str]:
    """Keywords used at schema positions (property NAMES are not keywords)."""
    found: set[str] = set()
    if isinstance(node, Mapping):
        for key, value in node.items():
            if inside_properties:
                found |= _schema_keywords(value, False)
                continue
            found.add(str(key))
            if key == "properties":
                found |= _schema_keywords(value, True)
            else:
                found |= _schema_keywords(value, False)
    elif isinstance(node, list):
        for value in node:
            found |= _schema_keywords(value, False)
    return found


def schema_issues(schema: Any, policy: GuardrailPolicy) -> list[str]:
    """Why this request schema may not reach a runtime (issue list)."""
    if not isinstance(schema, Mapping):
        return ["schema-not-an-object"]
    issues: list[str] = []
    depth = _depth(schema)
    if depth > policy.max_schema_depth:
        issues.append(f"schema-depth:{depth}>{policy.max_schema_depth}")
    size = len(json.dumps(schema, separators=(",", ":")).encode("utf-8"))
    if size > policy.max_schema_bytes:
        issues.append(f"schema-bytes:{size}>{policy.max_schema_bytes}")
    keys = _keys(schema)
    for forbidden in ("$ref", "$id", "$dynamicRef", "$anchor", "definitions", "$defs"):
        if forbidden in keys:
            issues.append(f"schema-keyword-refused:{forbidden}")
    unknown = sorted(_schema_keywords(schema) - ALLOWED_SCHEMA_KEYWORDS)
    if unknown:
        issues.append("schema-keyword-unknown:" + ",".join(unknown))
    return issues


def iep_schema_issues(schema: Any) -> list[str]:
    """An IEP request schema that declares a decision field is refused."""
    if schema is None:
        return []
    forbidden = sorted(_keys(schema) & IEP_FORBIDDEN_KEYS)
    return [f"iep-decision-field:{k}" for k in forbidden]


def iep_output_issues(parsed: Any) -> list[str]:
    """A parsed IEP answer must be a draft under human authority."""
    issues: list[str] = []
    forbidden = sorted(_keys(parsed) & IEP_FORBIDDEN_KEYS)
    issues.extend(f"iep-decision-field:{k}" for k in forbidden)
    if not isinstance(parsed, Mapping) or parsed.get("requiresHumanAuthority") is not True:
        issues.append("iep-human-authority-flag-missing")
    return issues


# ── Output validation ─────────────────────────────────────────────────────


def parse_structured_text(text: str) -> Any:
    """JSON from an answer; a ```json fence is tolerated. Raises ValueError."""
    candidate = text.strip()
    fenced = _FENCE_RE.match(candidate)
    if fenced:
        candidate = fenced.group(1)
    return json.loads(candidate)


def _type_ok(value: Any, expected: Any) -> bool:
    kinds: dict[str, tuple[type, ...]] = {
        "string": (str,),
        "number": (int, float),
        "integer": (int,),
        "boolean": (bool,),
        "object": (dict,),
        "array": (list,),
        "null": (type(None),),
    }
    names = expected if isinstance(expected, list) else [expected]
    for name in names:
        allowed = kinds.get(str(name))
        if allowed is None:
            continue
        if name in ("number", "integer") and isinstance(value, bool):
            continue
        if isinstance(value, allowed):
            return True
    return False


def _builtin_validate(instance: Any, schema: Mapping[str, Any], path: str = "$") -> list[str]:
    """The bounded keyword subset, validated without jsonschema."""
    errors: list[str] = []
    if "const" in schema and instance != schema["const"]:
        errors.append(f"{path}:const")
    if "enum" in schema and instance not in schema["enum"]:
        errors.append(f"{path}:enum")
    if "type" in schema and not _type_ok(instance, schema["type"]):
        errors.append(f"{path}:type")
        return errors
    if isinstance(instance, str):
        if "minLength" in schema and len(instance) < int(schema["minLength"]):
            errors.append(f"{path}:minLength")
        if "maxLength" in schema and len(instance) > int(schema["maxLength"]):
            errors.append(f"{path}:maxLength")
        if "pattern" in schema and not re.search(str(schema["pattern"]), instance):
            errors.append(f"{path}:pattern")
    if isinstance(instance, (int, float)) and not isinstance(instance, bool):
        if "minimum" in schema and instance < schema["minimum"]:
            errors.append(f"{path}:minimum")
        if "maximum" in schema and instance > schema["maximum"]:
            errors.append(f"{path}:maximum")
    if isinstance(instance, dict):
        properties = schema.get("properties") or {}
        for key in schema.get("required") or []:
            if key not in instance:
                errors.append(f"{path}.{key}:required")
        for key, value in instance.items():
            if key in properties:
                errors.extend(_builtin_validate(value, properties[key], f"{path}.{key}"))
            elif schema.get("additionalProperties") is False:
                errors.append(f"{path}.{key}:additionalProperties")
    if isinstance(instance, list):
        if "minItems" in schema and len(instance) < int(schema["minItems"]):
            errors.append(f"{path}:minItems")
        if "maxItems" in schema and len(instance) > int(schema["maxItems"]):
            errors.append(f"{path}:maxItems")
        items = schema.get("items")
        if isinstance(items, Mapping):
            for index, value in enumerate(instance):
                errors.extend(_builtin_validate(value, items, f"{path}[{index}]"))
    return errors


def validate_instance(instance: Any, schema: Mapping[str, Any]) -> tuple[list[str], str]:
    """``(errors, validator)`` — jsonschema when available, else built-in.
    Error strings are JSON paths + keyword, never instance content."""
    try:
        import jsonschema
    except ImportError:
        return _builtin_validate(instance, schema), "builtin"
    validator = jsonschema.Draft202012Validator(dict(schema))
    errors = [
        "$"
        + "".join(f"[{p}]" if isinstance(p, int) else f".{p}" for p in e.absolute_path)
        + f":{e.validator}"
        for e in validator.iter_errors(instance)
    ]
    return errors, "jsonschema"


def validate_output(text: str, schema: Mapping[str, Any]) -> tuple[Any, list[str], str]:
    """``(parsed or None, issues, validator)`` for a structured answer."""
    try:
        parsed = parse_structured_text(text)
    except ValueError:
        return None, ["output-not-json"], "parse"
    errors, validator = validate_instance(parsed, schema)
    return parsed, errors, validator


def learner_safe_message(reason: str) -> str:
    return LEARNER_SAFE_MESSAGES.get(reason, LEARNER_SAFE_MESSAGES[REASON_OUTPUT_INVALID])
