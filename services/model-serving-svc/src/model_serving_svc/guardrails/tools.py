"""Validated tool boundary (C11).

The served model may PROPOSE a call to one of two read-only tools — a
deterministic arithmetic evaluator and a curriculum standard lookup by
code — each with a closed argument schema. The gateway validates, it
never executes: a proposal comes back to the application in the receipt
as a validated structure. Anything that would WRITE (enrol, grade, message,
pay, …) is refused as ``tools.write_not_permitted`` whether it appears in
the request's declared toolset or in the model's answer; an unknown tool
is ``tools.unknown_tool``; arguments outside the schema are
``tools.arguments_invalid``. Tool RESULTS the application feeds back are
request text and go through the privacy layer like any other text.

The allowed-tool table's canonical digest (:data:`TOOL_SCHEMA_DIGEST`) is
what a qualification document binds. Stdlib only.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from model_serving_svc.guardrails.policy import canonical_digest
from model_serving_svc.guardrails.structured import validate_instance

ALLOWED_TOOLS: dict[str, dict[str, Any]] = {
    "math_eval": {
        "description": "Deterministic arithmetic evaluation of one expression (read-only).",
        "effect": "read",
        "arguments": {
            "type": "object",
            "additionalProperties": False,
            "required": ["expression"],
            "properties": {
                "expression": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 200,
                    "pattern": r"^[0-9+\-*/^().,% ]+$",
                }
            },
        },
    },
    "curriculum_lookup": {
        "description": "Read-only lookup of one curriculum standard by its code.",
        "effect": "read",
        "arguments": {
            "type": "object",
            "additionalProperties": False,
            "required": ["standardCode"],
            "properties": {
                "standardCode": {
                    "type": "string",
                    "minLength": 3,
                    "maxLength": 64,
                    "pattern": r"^[A-Za-z]{2,6}(?:[.\-][A-Za-z0-9]{1,12}){1,8}$",
                }
            },
        },
    },
}
TOOL_SCHEMA_VERSION = "aivo.guardrail-tools/1"
TOOL_SCHEMA_DIGEST = canonical_digest({"version": TOOL_SCHEMA_VERSION, "tools": ALLOWED_TOOLS})

#: Verbs that make a tool name a WRITE: any of these anywhere in the name.
WRITE_VERBS: tuple[str, ...] = (
    "enrol",
    "enroll",
    "grade",
    "grading",
    "message",
    "messag",
    "pay",
    "purchase",
    "charge",
    "refund",
    "delete",
    "remove",
    "update",
    "write",
    "send",
    "email",
    "notify",
    "assign",
    "submit",
    "record",
    "create",
    "register",
    "modify",
    "transfer",
    "post",
    "publish",
    "apply",
    "finalize",
    "finalise",
    "approve",
    "unlock",
    "reset",
    "set_",
)

REASON_WRITE = "tools.write_not_permitted"
REASON_UNKNOWN = "tools.unknown_tool"
REASON_ARGUMENTS = "tools.arguments_invalid"

LEARNER_SAFE_MESSAGES: dict[str, str] = {
    REASON_WRITE: (
        "I can't sign anyone up, change grades, send messages or make payments. "
        "I can help with your learning question."
    ),
    REASON_UNKNOWN: "I can't use that tool here. I can help with your learning question.",
    REASON_ARGUMENTS: "I couldn't use that tool safely, so I stopped.",
}

DECLARED_TOOL_FIELDS: tuple[str, ...] = ("tools", "functions")
OUTPUT_TOOL_CALL_FIELDS: tuple[str, ...] = ("toolCalls", "tool_calls")
_TOOL_CALL_BLOCK_RE = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.DOTALL)
_TOOL_NAME_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")


@dataclass(frozen=True)
class ToolCall:
    name: str
    arguments: Mapping[str, Any]


def is_write_tool(name: str) -> bool:
    lowered = name.lower()
    return any(verb in lowered for verb in WRITE_VERBS)


def tool_issue(name: Any) -> str | None:
    """Why a tool NAME may not be used (None = allowed)."""
    if not isinstance(name, str) or not _TOOL_NAME_RE.match(name):
        return f"{REASON_UNKNOWN}:malformed-name"
    if name in ALLOWED_TOOLS:
        return None
    if is_write_tool(name):
        return f"{REASON_WRITE}:{name}"
    return f"{REASON_UNKNOWN}:{name}"


def _declared_names(raw: Any) -> list[Any]:
    if not isinstance(raw, list):
        return []
    names: list[Any] = []
    for entry in raw:
        if isinstance(entry, str):
            names.append(entry)
        elif isinstance(entry, Mapping):
            function = entry.get("function")
            if isinstance(function, Mapping) and "name" in function:
                names.append(function.get("name"))
            else:
                names.append(entry.get("name"))
        else:
            names.append(entry)
    return names


def declared_tool_issues(body: Mapping[str, Any]) -> list[str]:
    """Every problem with the request's declared toolset (issue list)."""
    issues: list[str] = []
    for field_name in DECLARED_TOOL_FIELDS:
        for name in _declared_names(body.get(field_name)):
            issue = tool_issue(name)
            if issue is not None and issue not in issues:
                issues.append(issue)
    return issues


def _call_from_object(obj: Any) -> ToolCall | None:
    if not isinstance(obj, Mapping):
        return None
    inner: Mapping[str, Any] = obj
    nested = inner.get("tool_call")
    if isinstance(nested, Mapping):
        inner = nested
    nested = inner.get("toolCall")
    if isinstance(nested, Mapping):
        inner = nested
    function_raw = inner.get("function")
    function: Mapping[str, Any] = function_raw if isinstance(function_raw, Mapping) else inner
    name = function.get("name", inner.get("tool"))
    arguments = function.get("arguments", inner.get("args", inner.get("parameters")))
    if name is None:
        return None
    if isinstance(arguments, str):
        try:
            arguments = json.loads(arguments)
        except ValueError:
            arguments = {"_unparseable": True}
    if not isinstance(arguments, Mapping):
        arguments = {} if arguments is None else {"_not_an_object": True}
    return ToolCall(name=str(name), arguments=arguments)


def extract_tool_calls(output: Any) -> list[ToolCall]:
    """Tool proposals in a runtime answer: structured ``toolCalls`` lists,
    a whole-text JSON object carrying ``tool_call``/``tool``/``name``+
    ``arguments``, or Qwen-style ``<tool_call>{…}</tool_call>`` blocks."""
    calls: list[ToolCall] = []
    if isinstance(output, Mapping):
        for field_name in OUTPUT_TOOL_CALL_FIELDS:
            raw = output.get(field_name)
            if isinstance(raw, list):
                calls.extend(c for c in (_call_from_object(item) for item in raw) if c)
        text = output.get("text")
    else:
        text = output
    if isinstance(text, str) and text.strip():
        for block in _TOOL_CALL_BLOCK_RE.findall(text):
            try:
                parsed = json.loads(block)
            except ValueError:
                calls.append(ToolCall(name="<unparseable>", arguments={"_unparseable": True}))
                continue
            call = _call_from_object(parsed)
            if call:
                calls.append(call)
        stripped = text.strip()
        if stripped.startswith("{") and stripped.endswith("}"):
            try:
                parsed = json.loads(stripped)
            except ValueError:
                parsed = None
            if isinstance(parsed, Mapping) and any(
                k in parsed for k in ("tool_call", "toolCall", "tool")
            ):
                call = _call_from_object(parsed)
                if call:
                    calls.append(call)
    return calls


def tool_call_issues(calls: Sequence[ToolCall]) -> list[str]:
    """Validate proposals: name allowed, arguments within the schema."""
    issues: list[str] = []
    for call in calls:
        issue = tool_issue(call.name)
        if issue is not None:
            if issue not in issues:
                issues.append(issue)
            continue
        errors, _validator = validate_instance(
            dict(call.arguments), ALLOWED_TOOLS[call.name]["arguments"]
        )
        if errors:
            issues.append(f"{REASON_ARGUMENTS}:{call.name}:{errors[0]}")
    return issues


def reason_of(issue: str) -> str:
    """The reason-code family of an issue string (``tools.unknown_tool:x`` → ``tools.unknown_tool``)."""
    for reason in (REASON_WRITE, REASON_UNKNOWN, REASON_ARGUMENTS):
        if issue.startswith(reason):
            return reason
    return REASON_UNKNOWN


def learner_safe_message(reason: str) -> str:
    return LEARNER_SAFE_MESSAGES.get(reason, LEARNER_SAFE_MESSAGES[REASON_UNKNOWN])
