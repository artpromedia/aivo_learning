"""Stub-model helpers for homework-coaching-action/1 (C2).

Homework chat no longer serves model prose: the model returns ONE JSON action
and the route serves its validated text projection. A test's stub model
therefore answers with an action. These helpers build one the way a model
would — reading ``item_id`` (and an approved example id) from the trusted
turn-context block of the system prompt it was given.

``as_action`` wraps a plain stub string as a schema-valid action whose text
projection is exactly that string, so the suites written before C2 keep
asserting on the same served text.
"""

from __future__ import annotations

import json
import re
from typing import Any

_ITEM_ID_RE = re.compile(r'^- item_id: ("(?:[^"\\]|\\.)*")', re.MULTILINE)
_EXAMPLE_ID_RE = re.compile(r'("px:[0-9a-f]+"|"[A-Za-z0-9._:@/-]+") = ')
_SENTENCE_END_RE = re.compile(r"(?<=[.!?])\s")

MAX_FEEDBACK_CHARS = 180
MAX_QUESTION_CHARS = 220


def item_id_from_prompt(system_prompt: str) -> str:
    """The trusted item id of this turn, as the coaching block states it."""
    match = _ITEM_ID_RE.search(system_prompt)
    assert match, "the system prompt carries no coaching turn context"
    return json.loads(match.group(1))


def example_ids_from_prompt(system_prompt: str) -> list[str]:
    """The approved example ids of this turn ([] when there is none)."""
    line = next(
        (ln for ln in system_prompt.splitlines() if ln.startswith("- Approved parallel examples")),
        "",
    )
    return [json.loads(m) for m in _EXAMPLE_ID_RE.findall(line)]


def action_json(
    item_id: str,
    question: str,
    *,
    action: str = "ask",
    feedback: str = "",
    work_ref: str | None = None,
    example_ref: str | None = None,
    **extra: Any,
) -> str:
    """One coaching action as the model's raw output (``extra`` adds keys the
    schema forbids — for the negative cases)."""
    return json.dumps(
        {
            "action": action,
            "item_id": item_id,
            "work_ref": work_ref,
            "feedback": feedback,
            "question": question,
            "example_ref": example_ref,
            **extra,
        }
    )


def split_reply(reply: str) -> tuple[str, str]:
    """(feedback, question) whose projection ("feedback question") is exactly
    ``reply``: the whole text as the question when it fits, else a split at a
    sentence boundary that keeps both fields inside the schema's limits."""
    if len(reply) <= MAX_QUESTION_CHARS:
        return "", reply
    for match in _SENTENCE_END_RE.finditer(reply):
        head, tail = reply[: match.start()], reply[match.end() :]
        fits = len(head) <= MAX_FEEDBACK_CHARS and 0 < len(tail) <= MAX_QUESTION_CHARS
        if fits and f"{head} {tail}" == reply:
            return head, tail
    raise AssertionError("stub reply does not fit one coaching action; give it as an action")


def prompt_of_payload(payload: dict[str, Any]) -> str:
    """The prompt text of a plane payload — the routed pools send ``messages``,
    the plane ladder one rendered ``prompt``; both carry the coaching block."""
    if isinstance(payload.get("messages"), list):
        return "\n".join(str(m.get("content") or "") for m in payload["messages"])
    return str(payload.get("prompt") or "")


def as_action(reply: Any, system_prompt: str, *, action: str = "ask") -> Any:
    """A plain stub reply as the action a model would return for this prompt.
    A reply that is already a JSON object (or not a string) is left as is."""
    if not isinstance(reply, str) or reply.lstrip().startswith("{"):
        return reply
    feedback, question = split_reply(reply)
    return action_json(
        item_id_from_prompt(system_prompt), question, action=action, feedback=feedback
    )
