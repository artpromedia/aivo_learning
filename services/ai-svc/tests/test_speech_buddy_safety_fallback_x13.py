"""X13 (ai-svc side): a hard flag that did not reach comms-svc is handed to
comms-svc's durable queue, the local fallback is drained back, and a deployed
pod whose fallback directory is not writable refuses to boot.

Before X13 the flag went straight to ``.data/speech-buddy/safety-queue`` (read
only in a deployed pod, so the write failed silently) and nothing ever read
the directory back. Now:

  - comms-svc answered non-2xx or was unreachable: the flag is written into
    comms-svc's durable queue (``safety_hard_flag_queue``, whose resend job
    pages the moderator); only when that fails too does it land locally;
  - every ``flush_events`` drains the local directory: each file is re-posted
    to comms-svc, else handed to its queue, and removed only once one landed;
  - production/staging refuse to boot when the fallback directory cannot be
    created or written.

The hand-off is injected for the unit cases; the real insert is pinned
against Postgres at the end (skipped without a migrated DATABASE_URL).
"""

from __future__ import annotations

import asyncio
import json
import os
import pathlib
import uuid

import pytest

from ai_svc.speech_buddy.events import (
    EventEmitter,
    assert_safety_fallback_queue_writable,
    hand_off_to_comms_queue,
    safety_queue_file_name,
)
from ai_svc.speech_buddy.types import SafetyFlag


def _flag(cid: str) -> SafetyFlag:
    return SafetyFlag(
        category="self_harm",
        severity="hard",
        source="child_input",
        layer="regex",
        correlation_id=cid,
        raised_at="2026-11-15T00:00:00Z",
    )


class _Resp:
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code


class _Http:
    def __init__(self, statuses: list[int] | None = None, boom: bool = False) -> None:
        self.statuses = list(statuses or [])
        self.boom = boom
        self.posts: list[dict] = []

    async def post(self, url, json, headers, timeout):
        self.posts.append({"url": url, "json": json, "headers": headers})
        if self.boom:
            raise RuntimeError("synthetic comms-svc down")
        return _Resp(self.statuses.pop(0) if self.statuses else 503)


class _HandOff:
    def __init__(self, ok: bool) -> None:
        self.ok = ok
        self.entries: list[dict] = []

    def __call__(self, entry: dict) -> bool:
        self.entries.append(dict(entry))
        return self.ok


@pytest.fixture(autouse=True)
def _queue_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(tmp_path / "queue"))
    monkeypatch.setenv("SPEECH_BUDDY_EVENT_OUTBOX_DIR", str(tmp_path / "outbox"))
    monkeypatch.delenv("NATS_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    return tmp_path / "queue"


def _raise(emitter: EventEmitter, cid: str) -> None:
    asyncio.run(
        emitter.safety_flag(
            flag=_flag(cid),
            session_id="s1",
            age_band="6-9",
            learner_id_hash="h" * 32,
            guardian_email="guardian@aivo-guardian-x13.org",
        )
    )


@pytest.mark.parametrize("http", [_Http([503]), _Http([401]), _Http(boom=True)])
def test_undelivered_flag_is_handed_to_comms_queue_not_the_pod(_queue_dir, http):
    hand_off = _HandOff(ok=True)
    emitter = EventEmitter(
        http_client=http, comms_url="http://comms", internal_key="k", safety_queue_handoff=hand_off
    )
    _raise(emitter, "x13-handoff")
    assert [e["correlationId"] for e in hand_off.entries] == ["x13-handoff"]
    entry = hand_off.entries[0]
    assert entry["category"] == "self_harm" and entry["severity"] == "hard"
    assert "@" not in json.dumps(entry), "no address leaves for the queue"
    assert not _queue_dir.exists() or list(_queue_dir.iterdir()) == []


def test_hand_off_failure_falls_back_to_the_local_directory(_queue_dir):
    hand_off = _HandOff(ok=False)
    emitter = EventEmitter(
        http_client=_Http([500]),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=hand_off,
    )
    _raise(emitter, "x13-local")
    assert len(hand_off.entries) == 1
    assert sorted(p.name for p in _queue_dir.iterdir()) == ["x13-local.json"]


def test_a_2xx_hands_nothing_off(_queue_dir):
    hand_off = _HandOff(ok=True)
    emitter = EventEmitter(
        http_client=_Http([202]),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=hand_off,
    )
    _raise(emitter, "x13-ok")
    assert hand_off.entries == []


def _seed(queue: pathlib.Path, cid: str) -> pathlib.Path:
    queue.mkdir(parents=True, exist_ok=True)
    f = queue / safety_queue_file_name(cid)
    f.write_text(
        json.dumps(
            {
                "category": "abuse_disclosure",
                "severity": "hard",
                "correlationId": cid,
                "ageBand": "6-9",
                "raisedAt": "2026-11-15T00:00:00Z",
                "learnerIdHash": "h",
            }
        )
    )
    return f


def test_drain_reposts_to_comms_and_removes_the_file(_queue_dir):
    f = _seed(_queue_dir, "x13-drain-http")
    http = _Http([202])
    hand_off = _HandOff(ok=False)
    emitter = EventEmitter(
        http_client=http, comms_url="http://comms", internal_key="k", safety_queue_handoff=hand_off
    )
    assert asyncio.run(emitter.drain_local_safety_queue()) == 1
    assert not f.exists()
    assert http.posts[0]["url"] == "http://comms/api/comms/internal/speech-buddy-safety"
    assert http.posts[0]["json"]["correlationId"] == "x13-drain-http"
    assert http.posts[0]["headers"]["x-internal-key"] == "k"
    assert hand_off.entries == []


def test_drain_falls_back_to_the_comms_queue_when_comms_refuses(_queue_dir):
    f = _seed(_queue_dir, "x13-drain-db")
    hand_off = _HandOff(ok=True)
    emitter = EventEmitter(
        http_client=_Http([503]),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=hand_off,
    )
    assert asyncio.run(emitter.drain_local_safety_queue()) == 1
    assert not f.exists()
    assert [e["correlationId"] for e in hand_off.entries] == ["x13-drain-db"]


def test_drain_keeps_the_file_while_nothing_can_take_it(_queue_dir):
    f = _seed(_queue_dir, "x13-drain-keep")
    emitter = EventEmitter(
        http_client=_Http(boom=True),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=_HandOff(ok=False),
    )
    assert asyncio.run(emitter.drain_local_safety_queue()) == 0
    assert f.exists(), "a flag nobody took is never deleted"


def test_every_event_flush_drains_the_local_queue(_queue_dir):
    f = _seed(_queue_dir, "x13-flush")
    emitter = EventEmitter(
        http_client=_Http([200]),
        comms_url="http://comms",
        internal_key="k",
        safety_queue_handoff=_HandOff(ok=False),
    )
    asyncio.run(emitter.flush_events())  # NATS unset: telemetry is a no-op, the safety drain is not
    assert not f.exists()


# ── boot refusal ──────────────────────────────────────────────────────


@pytest.mark.parametrize("env_name", ["NODE_ENV", "ENV"])
@pytest.mark.parametrize("deployed", ["production", "staging"])
def test_deployed_pod_with_unwritable_fallback_refuses_to_boot(tmp_path, env_name, deployed):
    blocker = tmp_path / "not-a-directory"
    blocker.write_text("x")
    env = {env_name: deployed, "SPEECH_BUDDY_SAFETY_QUEUE_DIR": str(blocker / "queue")}
    with pytest.raises(RuntimeError, match="safety fallback queue"):
        assert_safety_fallback_queue_writable(env)


def test_deployed_pod_read_only_directory_refuses_to_boot(tmp_path):
    if os.geteuid() == 0:
        pytest.skip("root ignores directory permissions; the ENOTDIR case covers the refusal")
    ro = tmp_path / "ro"
    ro.mkdir()
    ro.chmod(0o500)
    try:
        with pytest.raises(RuntimeError, match="not writable"):
            assert_safety_fallback_queue_writable(
                {"NODE_ENV": "production", "SPEECH_BUDDY_SAFETY_QUEUE_DIR": str(ro / "q")}
            )
    finally:
        ro.chmod(0o700)


def test_deployed_pod_with_writable_fallback_boots_and_leaves_no_probe(tmp_path):
    q = tmp_path / "speech-buddy" / "safety-queue"
    assert_safety_fallback_queue_writable(
        {"NODE_ENV": "production", "SPEECH_BUDDY_SAFETY_QUEUE_DIR": str(q)}
    )
    assert q.is_dir() and list(q.iterdir()) == []


def test_local_development_never_refuses(tmp_path):
    blocker = tmp_path / "not-a-directory"
    blocker.write_text("x")
    for env in ({"NODE_ENV": "development"}, {"NODE_ENV": "test"}, {}):
        assert_safety_fallback_queue_writable(
            {**env, "SPEECH_BUDDY_SAFETY_QUEUE_DIR": str(blocker / "q")}
        )


def test_main_runs_the_boot_check():
    src = (pathlib.Path(__file__).resolve().parents[1] / "src" / "ai_svc" / "main.py").read_text()
    assert "\nassert_safety_fallback_queue_writable()\n" in src


def test_helm_points_the_fallback_at_the_writable_tmp_volume():
    root = pathlib.Path(__file__).resolve().parents[3] / "infra" / "helm" / "aivo-service"
    for env in ("staging", "production"):
        values = (root / f"values-{env}-ai-svc.yaml").read_text()
        assert 'SPEECH_BUDDY_SAFETY_QUEUE_DIR: "/tmp/speech-buddy/safety-queue"' in values, env
        assert "mountPath: /tmp" in values, env


# ── the real hand-off, on Postgres ─────────────────────────────────────


def _migrated_db_url() -> str | None:
    url = os.environ.get("AIVO_X13_DATABASE_URL")
    return url or None


@pytest.mark.skipif(
    _migrated_db_url() is None,
    reason="needs AIVO_X13_DATABASE_URL (a packages/db-migrated database)",
)
def test_hand_off_writes_one_comms_queue_row():
    from sqlalchemy import create_engine, text

    url = _migrated_db_url()
    cid = f"x13-ai-{uuid.uuid4().hex[:8]}"
    entry = {
        "category": "self_harm",
        "severity": "hard",
        "correlationId": cid,
        "ageBand": "6-9",
        "raisedAt": "2026-11-15T00:00:00Z",
        "learnerIdHash": "h" * 32,
    }
    engine = create_engine(
        url.replace("postgres://", "postgresql+psycopg2://", 1).replace(
            "postgresql://", "postgresql+psycopg2://", 1
        )
    )
    try:
        assert hand_off_to_comms_queue(entry, database_url=url) is True
        assert hand_off_to_comms_queue(entry, database_url=url) is True, "a retry is still tracked"
        with engine.begin() as conn:
            rows = conn.execute(
                text(
                    "SELECT source, reason, sent_at, category FROM safety_hard_flag_queue WHERE correlation_id = :c"
                ),
                {"c": cid},
            ).all()
        assert len(rows) == 1, "one row per flag"
        assert rows[0].source == "ai-svc"
        assert rows[0].reason == "comms_unreachable"
        assert rows[0].sent_at is None, "unsent: comms-svc's resend job pages the moderator"
    finally:
        with engine.begin() as conn:
            conn.execute(
                text("DELETE FROM safety_hard_flag_queue WHERE correlation_id = :c"), {"c": cid}
            )
        engine.dispose()


def test_hand_off_without_a_database_reports_false():
    assert (
        hand_off_to_comms_queue({"correlationId": "x", "category": "self_harm"}, database_url="")
        is False
    )
