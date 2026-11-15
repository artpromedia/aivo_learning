"""X14 (caller side): ai-svc treats only a 2xx from comms-svc's
speech-buddy-safety route as "delivered or durably queued there". It used to
queue a hard flag locally only on a 5xx, so a 401 (internal key mismatch),
400, 404 or 429 silently dropped a child-safety alert. Every non-2xx now
lands in the local safety queue; a 2xx does not.
"""

import asyncio

import pytest

from ai_svc.speech_buddy.events import EventEmitter
from ai_svc.speech_buddy.types import SafetyFlag


def _dispatch(tmp_path, monkeypatch, status_code: int) -> list:
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(tmp_path))

    class Resp:
        def __init__(self) -> None:
            self.status_code = status_code

    class Http:
        async def post(self, url, json, headers, timeout):
            return Resp()

    emitter = EventEmitter(http_client=Http(), comms_url="http://comms", internal_key="k")
    flag = SafetyFlag(
        category="abuse_disclosure",
        severity="hard",
        source="child_input",
        layer="regex",
        correlation_id=f"x14-{status_code}",
        raised_at="2026-11-15T00:00:00Z",
    )
    asyncio.run(
        emitter.safety_flag(flag=flag, session_id="s1", age_band="6-9", learner_id_hash="h")
    )
    return sorted(p.name for p in tmp_path.iterdir())


@pytest.mark.parametrize("status_code", [301, 400, 401, 403, 404, 409, 413, 422, 429, 500, 502, 503])
def test_non_2xx_queues_the_hard_flag_locally(tmp_path, monkeypatch, status_code):
    assert _dispatch(tmp_path, monkeypatch, status_code) == [f"x14-{status_code}.json"]


@pytest.mark.parametrize("status_code", [200, 202])
def test_2xx_does_not_queue(tmp_path, monkeypatch, status_code):
    assert _dispatch(tmp_path, monkeypatch, status_code) == []
