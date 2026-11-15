"""X15 (ai-svc side): the last-resort Speech Buddy safety queue names its
file from the flag's correlation id. The id is server-generated today
(``uuid4().hex`` in the orchestrator), but it is also restored from stored
session state, so the name is derived defensively: a plain token keeps its
own name, anything else gets a SHA-256-derived name inside the queue
directory, and the flag is still written (never dropped for its id).
"""

import asyncio
import json

import pytest

from ai_svc.speech_buddy.events import EventEmitter, safety_queue_file_name
from ai_svc.speech_buddy.types import SafetyFlag


def _flag(correlation_id: str) -> SafetyFlag:
    return SafetyFlag(
        category="self_harm",
        severity="hard",
        source="child_input",
        layer="regex",
        correlation_id=correlation_id,
        raised_at="2026-11-15T00:00:00Z",
    )


@pytest.mark.parametrize(
    "hostile", ["../escape", "../../escape", "a/../../escape", "..", "x/y", "/abs/escape", "x" * 129]
)
def test_hostile_correlation_id_stays_in_the_queue_dir(tmp_path, monkeypatch, hostile):
    queue = tmp_path / "a" / "b" / "queue"
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(queue))
    emitter = EventEmitter(http_client=None, comms_url="http://x")
    asyncio.run(
        emitter.safety_flag(
            flag=_flag(hostile), session_id="s1", age_band="6-9", learner_id_hash="h"
        )
    )
    files = [p for p in tmp_path.rglob("*") if p.is_file()]
    assert len(files) == 1, files
    assert files[0].parent == queue
    assert files[0].name.startswith("cid-sha256-")
    assert json.loads(files[0].read_text())["correlationId"] == hostile


def test_plain_correlation_id_keeps_its_name():
    assert safety_queue_file_name("0123abcdef") == "0123abcdef.json"
    assert safety_queue_file_name("cor_x-1") == "cor_x-1.json"
    assert safety_queue_file_name("../a") != safety_queue_file_name("../b")
