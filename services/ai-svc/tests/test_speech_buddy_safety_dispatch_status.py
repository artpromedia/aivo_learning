"""X14 (caller side): ai-svc treats only a 2xx from comms-svc's
speech-buddy-safety route as "delivered or durably queued there". It used to
queue a hard flag locally only on a 5xx, so a 401 (internal key mismatch),
400, 404 or 429 silently dropped a child-safety alert. Every non-2xx now
lands in the local safety queue; a 2xx does not.
"""

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from ai_svc.speech_buddy.events import EventEmitter
from ai_svc.speech_buddy.types import SafetyFlag

_LEARNER_ID = "57a77443-c628-40cd-837c-52c2d3dbf4b8"
_TENANT_ID = "6c7a870f-d4fe-46ed-9a8f-df445541fced"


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


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("source", "category", "learner_id", "tenant_id"),
    [
        ("buddy_output", "abuse_disclosure", _LEARNER_ID, _TENANT_ID),
        ("child_input", "violence", _LEARNER_ID, _TENANT_ID),
        ("child_input", "self_harm", _LEARNER_ID, None),
        ("child_input", "self_harm", None, _TENANT_ID),
        ("child_input", "self_harm", _LEARNER_ID, "unscoped-tenant"),
        ("child_input", "self_harm", "unknown-learner", _TENANT_ID),
    ],
)
async def test_scope_ids_are_omitted_when_school_routing_is_inapplicable(
    source, category, learner_id, tenant_id
):
    http = AsyncMock()
    http.post.return_value = SimpleNamespace(status_code=202)
    emitter = EventEmitter(http_client=http, comms_url="http://comms", internal_key="k")
    await emitter.safety_flag(
        flag=SafetyFlag(
            category=category, severity="hard", source=source, layer="regex",
            correlation_id="safety-scope", raised_at="2026-12-05T00:00:00Z",
        ),
        session_id="s1", age_band="6-9", learner_id_hash="h",
        learner_id=learner_id, tenant_id=tenant_id,
    )
    http.post.assert_awaited_once()
    body = http.post.await_args.kwargs["json"]
    assert "learnerId" not in body
    assert "tenantId" not in body
    assert body["learnerIdHash"] == "h"
