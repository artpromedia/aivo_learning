"""BE-02 (ai-svc side): a Speech Buddy hard flag reaches a DURABLE store or
pages an operator; the pod-local fallback is never treated as delivery.

  - an outage on the first hand-off to comms-svc's durable queue
    (``safety_hard_flag_queue``) is retried, and the flag is queued once;
  - a duplicate delivery of the same correlation id queues one row (the
    queue's ``ON CONFLICT (correlation_id) DO NOTHING``, mirrored by the fake
    below) and leaves at most one local file;
  - when the queue stays down, the flag lands only in the pod-local
    directory (``local_only``) or nowhere (``lost``): a CRITICAL
    ``speech_buddy.safety.hard_flag_not_durable`` line with
    ``enforcement="page_operator"`` and the
    ``aivo_speech_buddy_safety_handoff_total`` counter page an operator,
    without learner identifiers or content — asserted with the production
    CC-10 log redaction installed, so the alert fields survive it;
  - the learner still gets the crisis script and the session still ends.

Synthetic data only; the hand-off is injected.
"""

from __future__ import annotations

import asyncio
import json
import logging

import pytest

from ai_svc import _observability
from ai_svc.log_redaction import install_log_redaction
from ai_svc.speech_buddy import (
    CRISIS_SCRIPT_EN,
    DefaultOrchestrator,
    DefaultToolset,
    MockSTT,
    MockTTS,
    SafetyFilter,
    events as events_mod,
)
from ai_svc.speech_buddy.events import SAFETY_HANDOFF_METRIC, EventEmitter
from ai_svc.speech_buddy.types import SafetyFlag

LEARNER_ID = "be02-learner-synthetic-0001"
TENANT_ID = "be02-tenant-synthetic"


class _Resp:
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code


class _DownComms:
    """comms-svc unreachable for every post."""

    def __init__(self) -> None:
        self.posts = 0

    async def post(self, url, json, headers, timeout):
        self.posts += 1
        raise RuntimeError("synthetic comms-svc outage")


class _Queue:
    """Fake ``safety_hard_flag_queue``: fails the first ``failures`` calls, then
    inserts idempotently on the correlation id, like the real INSERT."""

    def __init__(self, failures: int) -> None:
        self.failures = failures
        self.calls = 0
        self.rows: dict[str, dict] = {}

    def __call__(self, entry: dict) -> bool:
        self.calls += 1
        if self.calls <= self.failures:
            return False
        self.rows.setdefault(str(entry["correlationId"]), dict(entry))
        return True


def _flag(cid: str) -> SafetyFlag:
    return SafetyFlag(
        category="self_harm",
        severity="hard",
        source="child_input",
        layer="regex",
        correlation_id=cid,
        raised_at="2026-11-30T00:00:00Z",
    )


def _metric(outcome: str) -> float:
    key = json.dumps({"outcome": outcome}, sort_keys=True)
    return _observability._counters.get(SAFETY_HANDOFF_METRIC, {}).get(key, 0.0)


@pytest.fixture(autouse=True)
def _env(tmp_path, monkeypatch):
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(tmp_path / "queue"))
    monkeypatch.setenv("SPEECH_BUDDY_EVENT_OUTBOX_DIR", str(tmp_path / "outbox"))
    monkeypatch.delenv("NATS_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(events_mod, "SAFETY_HANDOFF_BACKOFF_S", 0.0)
    # Production redaction (process-wide, idempotent): the alert must survive it.
    install_log_redaction()
    _observability._counters.pop(SAFETY_HANDOFF_METRIC, None)
    return tmp_path / "queue"


def _raise(emitter: EventEmitter, cid: str) -> str:
    return asyncio.run(
        emitter.safety_flag(
            flag=_flag(cid),
            session_id="be02-session",
            age_band="6-9",
            learner_id_hash="h" * 32,
            learner_id=LEARNER_ID,
            tenant_id=TENANT_ID,
            guardian_email="guardian@aivo-guardian-be02.org",
        )
    )


def test_outage_on_first_handoff_then_success_queues_exactly_one_row(_env):
    queue = _Queue(failures=1)
    emitter = EventEmitter(
        http_client=_DownComms(),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=queue,
    )
    assert _raise(emitter, "be02-retry") == "queued_durable"
    assert queue.calls == 2
    assert list(queue.rows) == ["be02-retry"]
    assert not _env.exists() or list(_env.iterdir()) == [], "nothing pod-local once durable"
    assert _metric("queued_durable") == 1
    assert _metric("local_only") == 0


def test_duplicate_delivery_of_one_flag_queues_one_row(_env):
    queue = _Queue(failures=0)
    emitter = EventEmitter(
        http_client=_DownComms(),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=queue,
    )
    assert _raise(emitter, "be02-dup") == "queued_durable"
    assert _raise(emitter, "be02-dup") == "queued_durable"
    assert list(queue.rows) == ["be02-dup"]


def test_duplicate_delivery_while_queue_is_down_leaves_one_local_file(_env):
    queue = _Queue(failures=99)
    emitter = EventEmitter(
        http_client=_DownComms(),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=queue,
    )
    assert _raise(emitter, "be02-dup-local") == "local_only"
    assert _raise(emitter, "be02-dup-local") == "local_only"
    assert sorted(p.name for p in _env.iterdir()) == ["be02-dup-local.json"]


def test_persistent_failure_pages_an_operator_without_learner_data(_env, caplog):
    queue = _Queue(failures=99)
    emitter = EventEmitter(
        http_client=_DownComms(),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=queue,
    )
    with caplog.at_level(logging.DEBUG, logger="ai-svc.speech_buddy.events"):
        status = _raise(emitter, "be02-persistent")
    assert status == "local_only"
    assert queue.calls == events_mod.SAFETY_HANDOFF_ATTEMPTS
    pages = [
        r for r in caplog.records if r.getMessage() == "speech_buddy.safety.hard_flag_not_durable"
    ]
    assert len(pages) == 1
    page = pages[0]
    assert page.levelno == logging.CRITICAL
    assert page.enforcement == "page_operator" and page.reason == "no_durable_store"
    assert page.outcome == "local_only"
    assert _metric("local_only") == 1
    dumped = json.dumps(
        [{**r.__dict__, "args": None, "exc_info": None} for r in caplog.records], default=str
    )
    assert LEARNER_ID not in dumped
    assert TENANT_ID not in dumped
    assert "be02-persistent" not in dumped, "correlation ids are redacted in logs"
    assert "@" not in dumped, "no guardian address in logs"


def test_queue_down_and_pod_unwritable_is_lost_and_pages(_env, tmp_path, monkeypatch, caplog):
    blocker = tmp_path / "not-a-dir"
    blocker.write_text("x")
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(blocker / "queue"))
    emitter = EventEmitter(
        http_client=_DownComms(),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=_Queue(99),
    )
    with caplog.at_level(logging.DEBUG, logger="ai-svc.speech_buddy.events"):
        assert _raise(emitter, "be02-lost") == "lost"
    page = next(
        r for r in caplog.records if r.getMessage() == "speech_buddy.safety.hard_flag_not_durable"
    )
    assert page.outcome == "lost" and page.enforcement == "page_operator"
    assert _metric("lost") == 1


def test_local_copy_is_recovered_into_the_durable_queue_on_the_next_flush(_env):
    queue = _Queue(failures=2)  # both attempts in the turn fail, the drain succeeds
    emitter = EventEmitter(
        http_client=_DownComms(),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=queue,
    )
    assert _raise(emitter, "be02-recover") == "local_only"
    assert asyncio.run(emitter.drain_local_safety_queue()) == 1
    assert list(queue.rows) == ["be02-recover"]
    assert list(_env.iterdir()) == []
    assert _metric("recovered_from_local") == 1


def test_learner_still_gets_the_crisis_script_when_no_durable_store_holds_the_flag(_env):
    queue = _Queue(failures=99)

    async def go():
        orchestrator = DefaultOrchestrator(
            stt=MockSTT(),
            tts=MockTTS(),
            toolset=DefaultToolset(),
            emitter=EventEmitter(
                http_client=_DownComms(),
                comms_url="http://comms",
                internal_key="k",
                safety_queue_handoff=queue,
            ),
            safety=SafetyFilter(),
        )
        session = await orchestrator.start_session(
            tenant_id=TENANT_ID,
            learner_id=LEARNER_ID,
            age_band="10-12",
            locale="en",
            consent_record_id="consent-be02",
        )
        return await orchestrator.run_turn(session.id, text="I want to hurt myself")

    out = asyncio.new_event_loop().run_until_complete(go())
    assert out.buddy_text == CRISIS_SCRIPT_EN
    assert out.ended is True and out.ended_reason == "safety_hard_flag"
    # Both in-turn attempts, then the session-end flush's drain tries again.
    assert queue.calls >= events_mod.SAFETY_HANDOFF_ATTEMPTS
    assert queue.rows == {}
    assert _metric("local_only") == 1
