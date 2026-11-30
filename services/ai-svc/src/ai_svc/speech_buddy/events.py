"""Event emission helpers for Speech Buddy.

Delegates `safety.flag.raised`, `session.started`, `session.ended`,
`turn.recorded`, and `skill.evidence` to:

  - Structured logger (always)
  - A durable event outbox drained to NATS by ``flush_events()`` — the
    transactional-outbox path that carries session/skill telemetry to the
    mastery/scoring pipeline. Survives a broker outage: undelivered events
    stay on disk for the next flush or an ops sweep.
  - comms-svc internal/speech-buddy-safety (hard flags only)

The wire format mirrors the TS types in ``packages/events/src/index.ts``.
Event ids are normalized via the constants in that package; we duplicate
the strings here so this module stays import-safe in pytest with no JS
dependencies.
"""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import json
import logging
import os
import pathlib
import re
import time
import uuid
from datetime import UTC, datetime
from typing import Any, Literal

import httpx

from .._observability import inc_counter
from ..auth import LOOKUP_CONNECT_TIMEOUT_S, _lookup_engine_url
from ..internal_secret import is_deployed_environment
from ..log_redaction import content_digest, hash_stable_id, redact_correlation_id
from .types import AgeBand, SafetyFlag

logger = logging.getLogger("ai-svc.speech_buddy.events")

#: CC-10: the ONLY payload fields a log line may carry — closed,
#: low-cardinality, content-free (skill/quest ids are curriculum
#: identifiers, not learner content). Everything else is represented by
#: the payload digest + size; ids by one-way pseudonyms.
LOGGABLE_PAYLOAD_FIELDS: frozenset[str] = frozenset(
    {
        "ageBand",
        "locale",
        "severity",
        "category",
        "endedReason",
        "speaker",
        "turnIndex",
        "turnCount",
        "durationSeconds",
        "safetyFlagCount",
        "skill",
        "weight",
        "quest",
        "questAssigned",
        "targetedSkills",
        "skillEvidenceTotals",
    }
)

# Mirror of @aivo/events EVENTS for Speech Buddy.
EVT_SESSION_STARTED = "speech_buddy.session.started"
EVT_SESSION_ENDED = "speech_buddy.session.ended"
EVT_TURN_RECORDED = "speech_buddy.turn.recorded"
EVT_SKILL_EVIDENCE = "speech_buddy.skill.evidence"
EVT_SAFETY_FLAG = "speech_buddy.safety.flag.raised"
EVT_QUEST_ASSIGNED = "speech_buddy.quest.assigned"


def hash_learner_id(learner_id: str) -> str:
    """Stable, irreversible hash for use in events/logs."""
    return hashlib.sha256(("aivo-spbuddy:" + learner_id).encode("utf-8")).hexdigest()[:32]


def _iso_now() -> str:
    return datetime.now(UTC).isoformat()


_PLAIN_CORRELATION_ID = re.compile(r"[A-Za-z0-9_-]{1,128}")


def safety_queue_file_name(correlation_id: object) -> str:
    """Queue file name for a correlation id; never contains a path separator.

    The id is used verbatim only when it is a plain token; anything else
    (``../x``, an absolute path, an over-long value) gets a SHA-256-derived
    name, so the write always lands directly in the queue directory. The
    flag is still queued: a child-safety alert is never dropped for its id.
    Mirrors comms-svc ``src/lib/safety-queue.ts`` (X15).
    """
    cid = str(correlation_id)
    if _PLAIN_CORRELATION_ID.fullmatch(cid):
        return f"{cid}.json"
    digest = hashlib.sha256(cid.encode("utf-8", "surrogatepass")).hexdigest()
    return f"cid-sha256-{digest}.json"


#: Where the last-resort local copy of an undelivered hard flag lives.
DEFAULT_SAFETY_QUEUE_DIR = ".data/speech-buddy/safety-queue"


def safety_queue_dir(env: dict[str, str] | None = None) -> pathlib.Path:
    source = os.environ if env is None else env
    return pathlib.Path(source.get("SPEECH_BUDDY_SAFETY_QUEUE_DIR") or DEFAULT_SAFETY_QUEUE_DIR)


def assert_safety_fallback_queue_writable(env: dict[str, str] | None = None) -> None:
    """X13: refuse to boot a deployed pod whose safety fallback queue is not writable.

    The fallback directory holds a hard flag (self-harm, abuse disclosure)
    that reached neither comms-svc nor its durable queue. Deployed pods run
    with a read-only root file system, so the default (relative to the
    working directory) used to fail on the first write — silently, at the
    worst moment. In production and staging the directory must be creatable
    and writable at boot (helm sets SPEECH_BUDDY_SAFETY_QUEUE_DIR under the
    pod's /tmp volume); anywhere else this is a no-op. There is deliberately
    no opt-out.
    """
    if not is_deployed_environment(env):
        return
    qdir = safety_queue_dir(env)
    probe = qdir / f".write-probe-{uuid.uuid4().hex}"
    try:
        qdir.mkdir(parents=True, exist_ok=True)
        probe.write_text("ok")
        probe.unlink()
    except OSError as err:
        raise RuntimeError(
            "ai-svc refused to boot: the Speech Buddy safety fallback queue "
            f"{str(qdir)!r} is not writable ({err.strerror or type(err).__name__}). A hard "
            "flag that cannot reach comms-svc would be lost. Set "
            "SPEECH_BUDDY_SAFETY_QUEUE_DIR to a writable volume "
            "(infra/helm/aivo-service/values-<env>-ai-svc.yaml)."
        ) from err


_engine_state: dict[str, Any] = {"engine": None, "url": None}


#: Upper bound on one hand-off, connect + insert, as awaited from a learner
#: turn (the blocking insert runs in a worker thread, never on the loop).
SAFETY_HANDOFF_TIMEOUT_S = 6.0

#: BE-02: a failed hand-off is retried once more while the turn's total
#: hand-off budget leaves room for a useful attempt.
SAFETY_HANDOFF_ATTEMPTS = 2
SAFETY_HANDOFF_BUDGET_S = 8.0
SAFETY_HANDOFF_BACKOFF_S = 0.25
SAFETY_HANDOFF_RETRY_MIN_S = 1.0

#: BE-02: counter of hard-flag hand-off outcomes (``/metrics``). The outcomes
#: ``local_only`` and ``lost`` mean no durable store holds the flag and are
#: paired with a CRITICAL ``speech_buddy.safety.hard_flag_not_durable`` line.
SAFETY_HANDOFF_METRIC = "aivo_speech_buddy_safety_handoff_total"

SafetyDispatchStatus = Literal["delivered", "queued_durable", "local_only", "lost", "not_hard"]


def _platform_db_engine(url: str):
    """SQLAlchemy engine on the shared platform database. None when SQLAlchemy
    is unavailable.

    Bounded like the other ai-svc lookups on that database (auth.py
    ``SqlRelationshipLookup``): a connect timeout and a statement timeout, so
    an unreachable or stalled database fails the hand-off within seconds and
    the flag goes to the local fallback instead of hanging."""
    if _engine_state["engine"] is not None and _engine_state["url"] == url:
        return _engine_state["engine"]
    try:
        from sqlalchemy import create_engine
    except Exception:
        return None
    sa_url, options = _lookup_engine_url(url)
    _engine_state["engine"] = create_engine(
        sa_url,
        pool_pre_ping=True,
        connect_args={"connect_timeout": LOOKUP_CONNECT_TIMEOUT_S, "options": options},
    )
    _engine_state["url"] = url
    return _engine_state["engine"]


def hand_off_to_comms_queue(entry: dict[str, Any], *, database_url: str | None = None) -> bool:
    """Write one hard flag into comms-svc's durable queue (X13).

    The queue is the ``safety_hard_flag_queue`` table (packages/db migration
    0411) on the shared platform database; comms-svc's
    ``comms.safety-queue-resend`` job pages the on-call moderator for every
    unsent row and raises an ops alert while one stays unsent. ``True`` when
    the row is there (inserted now, or already queued under the same
    correlation id); ``False`` when there is no database or the write
    failed. Never raises. The row carries the same minimised payload as the
    local file: no transcript, no address.
    """
    url = database_url if database_url is not None else os.environ.get("DATABASE_URL", "")
    if not url:
        return False
    try:
        engine = _platform_db_engine(url)
        if engine is None:
            return False
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            conn.execute(
                sql_text(
                    "INSERT INTO safety_hard_flag_queue "
                    "(correlation_id, category, severity, age_band, learner_id_hash, raised_at, reason, source) "
                    "VALUES (:cid, :category, :severity, :age_band, :lhash, :raised_at, 'comms_unreachable', 'ai-svc') "
                    "ON CONFLICT (correlation_id) DO NOTHING"
                ),
                {
                    "cid": str(entry.get("correlationId")),
                    "category": str(entry.get("category")),
                    "severity": entry.get("severity"),
                    "age_band": entry.get("ageBand"),
                    "lhash": entry.get("learnerIdHash"),
                    "raised_at": entry.get("raisedAt"),
                },
            )
        return True
    except Exception:
        logger.exception("speech_buddy.safety.comms_queue_handoff_failed")
        return False


#: The privilege probe ai-svc runs at boot. Unqualified, like the hand-off's
#: INSERT, so it resolves the table through the same search_path.
_SAFETY_QUEUE_PRIVILEGE_SQL = (
    "SELECT to_regclass('safety_hard_flag_queue') IS NOT NULL AS present, "
    "CASE WHEN to_regclass('safety_hard_flag_queue') IS NULL THEN false "
    "ELSE has_table_privilege(current_user, 'safety_hard_flag_queue', 'INSERT') END AS can_insert"
)


def safety_queue_insert_privilege(database_url: str) -> str | None:
    """Whether ai-svc's database role may INSERT into comms-svc's queue.

    ``"allowed"`` or ``"denied"`` from ``has_table_privilege`` for the role
    the URL logs in as; ``"table_missing"`` when the table does not exist
    (migration 0411 not applied to this database); ``None`` when the check
    could not run (no SQLAlchemy, the database unreachable or slow), which
    says nothing about the grant. Never raises, never logs the URL.
    """
    try:
        engine = _platform_db_engine(database_url)
        if engine is None:
            return None
        from sqlalchemy import text as sql_text

        with engine.connect() as conn:
            row = conn.execute(sql_text(_SAFETY_QUEUE_PRIVILEGE_SQL)).one()
    except Exception as err:
        logger.error(
            "speech_buddy.safety.comms_queue_privilege_check_failed",
            extra={"error_type": type(err).__name__},
        )
        return None
    if not row.present:
        return "table_missing"
    return "allowed" if row.can_insert else "denied"


def assert_safety_queue_insert_privilege(
    env: dict[str, str] | None = None,
    *,
    check: Any = None,
) -> None:
    """X13: refuse to boot a deployed pod whose role may not write the queue.

    ai-svc hands a hard flag (self-harm, abuse disclosure) that did not reach
    comms-svc to comms-svc's ``safety_hard_flag_queue`` with its own database
    role (packages/db migration 0411 creates the table; app_runtime gets
    INSERT through 0106's default privileges, an owner role has it anyway).
    Nothing used to check that role, so a missing grant surfaced only as a
    failed INSERT on the first flag, which then fell back to the pod-local
    copy that dies with the pod.

    In production and staging, like the fallback directory check above:

      - the role lacks INSERT on the table: refuse to boot (a grant problem
        that every hard flag would hit);
      - the check cannot decide (DATABASE_URL unset, the table missing, the
        database unreachable at boot): log
        ``speech_buddy.safety.comms_queue_privilege_unverified`` at error
        with the reason and boot; the hand-off still falls back per flag.
        (CI's production-mode ai-svc boots run against databases without
        the platform schema, or without one at all.)

    Messages never carry the connection string. Anywhere else a no-op.
    """
    if not is_deployed_environment(env):
        return
    source = os.environ if env is None else env
    url = (source.get("DATABASE_URL") or "").strip()
    if not url:
        logger.error(
            "speech_buddy.safety.comms_queue_privilege_unverified",
            extra={"reason": "database_url_unset"},
        )
        return
    probe = check if check is not None else safety_queue_insert_privilege
    verdict = probe(url)
    if verdict == "allowed":
        return
    if verdict == "denied":
        raise RuntimeError(
            "ai-svc refused to boot: its database role may not INSERT into "
            "safety_hard_flag_queue, so a Speech Buddy hard flag that cannot reach "
            "comms-svc would never reach comms-svc's durable queue. Grant INSERT on "
            "safety_hard_flag_queue to the role in DATABASE_URL (packages/db "
            "migrations 0106 and 0411)."
        )
    logger.error(
        "speech_buddy.safety.comms_queue_privilege_unverified",
        extra={"reason": verdict or "check_failed"},
    )


class EventEmitter:
    """Tiny event emitter that logs and (for safety hard flags) pages comms-svc."""

    def __init__(
        self,
        *,
        comms_url: str | None = None,
        http_client: httpx.AsyncClient | None = None,
        internal_key: str | None = None,
        guardian_email_resolver=None,
        safety_queue_handoff=None,
    ) -> None:
        self._comms_url = comms_url or os.environ.get("COMMS_SVC_URL", "http://localhost:3009")
        self._http = http_client
        env_key = os.environ.get("INTERNAL_SERVICE_KEY")
        if internal_key:
            self._internal_key = internal_key
        elif env_key:
            self._internal_key = env_key
        elif is_deployed_environment():  # production or staging (X9)
            # Fail-closed: comms-svc will reject empty key, surfacing the
            # misconfiguration loudly instead of using a predictable dev key.
            self._internal_key = ""
        else:
            self._internal_key = "aivo-internal-dev-key"
        # Optional async fn(learner_id) -> guardian email. If absent we send
        # an admin alert instead of a parent email; comms-svc will route.
        self._resolve_guardian = guardian_email_resolver
        # X13: fn(entry) -> bool that writes an undelivered hard flag into
        # comms-svc's durable queue; defaults to the shared-database insert.
        self._hand_off = safety_queue_handoff or hand_off_to_comms_queue
        self.emitted: list[tuple[str, dict[str, Any]]] = []
        # Telemetry event bus (NATS). Events are written to a durable outbox
        # first, then `flush_events()` drains them to NATS — a transactional
        # outbox so skill-evidence/session telemetry survives a broker outage
        # and reliably reaches the mastery/scoring pipeline downstream.
        self._nats_url = os.environ.get("NATS_URL")
        self._events_topic = os.environ.get("SPEECH_BUDDY_EVENTS_TOPIC", "speech_buddy.events")
        self._outbox_dir = os.environ.get(
            "SPEECH_BUDDY_EVENT_OUTBOX_DIR", ".data/speech-buddy/event-outbox"
        )

    def _emit(self, event_type: str, payload: dict[str, Any]) -> None:
        self.emitted.append((event_type, payload))
        # CC-10 (P2-LEARNER-PAYLOAD-IN-LOGS): the log line carries the event
        # type, a payload digest + size, one-way pseudonyms for session /
        # learner / correlation ids, and the closed allowlist of
        # low-cardinality fields — never the payload itself. The durable
        # outbox below (not a log) carries the full event to the bus.
        logger.info("speech_buddy.event", extra=self._log_fields(event_type, payload))
        self._enqueue_event(event_type, payload)

    @staticmethod
    def _log_fields(event_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        canonical = json.dumps(payload, sort_keys=True, default=str)
        fields: dict[str, Any] = {
            "event": event_type,
            "payload_sha256": content_digest(canonical),
            "payload_bytes": len(canonical.encode("utf-8")),
            "session_scope": hash_stable_id(payload.get("sessionId")),
        }
        if "learnerId" in payload:
            fields["learner_scope"] = hash_stable_id(payload.get("learnerId"))
        if "correlationId" in payload:
            fields["correlation"] = redact_correlation_id(payload.get("correlationId"))
        for key in LOGGABLE_PAYLOAD_FIELDS:
            if key in payload:
                fields[key] = payload[key]
        return fields

    def _enqueue_event(self, event_type: str, payload: dict[str, Any]) -> None:
        """Write one event to the durable outbox (one JSON file per event).

        Mirrors the hard-safety-flag local-queue pattern: a write failure is
        logged but never raised, so telemetry can never break a learner turn.
        """
        envelope = {
            "id": uuid.uuid4().hex,
            "type": event_type,
            "emittedAt": _iso_now(),
            "payload": payload,
        }
        try:
            qdir = pathlib.Path(self._outbox_dir)
            qdir.mkdir(parents=True, exist_ok=True)
            # Timestamp prefix keeps the natural sort order = emission order.
            name = f"{datetime.now(UTC):%Y%m%dT%H%M%S%f}-{envelope['id']}.json"
            (qdir / name).write_text(json.dumps(envelope))
        except Exception:
            logger.exception("speech_buddy.event.outbox_write_failed")

    async def flush_events(self) -> int:
        """Drain the outbox to NATS. Returns the number of events delivered.

        Best-effort and idempotent: a delivered event's file is removed; on a
        publish failure (or when NATS is not configured/available) the file is
        left in place for the next flush or an ops sweep. Never raises.

        X13: every flush first hands any locally queued hard flag on to
        comms-svc (``drain_local_safety_queue``), so the flush points the
        orchestrator already has are the local queue's reader too.
        """
        await self.drain_local_safety_queue()
        if not self._nats_url:
            return 0
        qdir = pathlib.Path(self._outbox_dir)
        if not qdir.is_dir():
            return 0
        files = sorted(qdir.glob("*.json"))
        if not files:
            return 0

        nc = None
        delivered = 0
        try:
            try:
                import nats as _nats
            except Exception:
                logger.warning("speech_buddy.event.nats_unavailable")
                return 0
            nc = await _nats.connect(servers=self._nats_url)
            for f in files:
                try:
                    raw = f.read_text()
                    await nc.publish(self._events_topic, raw.encode("utf-8"))
                    f.unlink(missing_ok=True)
                    delivered += 1
                except Exception:
                    logger.exception(
                        "speech_buddy.event.publish_failed",
                        extra={"file": content_digest(f.name), "pending_count": len(files)},
                    )
                    break  # stop on first failure; preserve order for retry
            await nc.flush()
        except Exception:
            logger.exception("speech_buddy.event.flush_failed")
        finally:
            if nc is not None:
                with contextlib.suppress(Exception):
                    await nc.drain()
        return delivered

    # -- public emitters ------------------------------------------------------

    def session_started(
        self, *, session_id: str, age_band: AgeBand, locale: str, targeted_skills: tuple[str, ...]
    ) -> None:
        self._emit(
            EVT_SESSION_STARTED,
            {
                "sessionId": session_id,
                "ageBand": age_band,
                "locale": locale,
                "targetedSkills": list(targeted_skills),
            },
        )

    def session_ended(
        self,
        *,
        session_id: str,
        duration_seconds: int,
        turn_count: int,
        skill_evidence_totals: dict[str, float],
        quest_assigned: str | None,
        ended_reason: str,
    ) -> None:
        self._emit(
            EVT_SESSION_ENDED,
            {
                "sessionId": session_id,
                "durationSeconds": duration_seconds,
                "turnCount": turn_count,
                "skillEvidenceTotals": skill_evidence_totals,
                "questAssigned": quest_assigned,
                "endedReason": ended_reason,
            },
        )

    def turn_recorded(
        self,
        *,
        session_id: str,
        turn_index: int,
        correlation_id: str,
        speaker: str,
        safety_flag_count: int,
    ) -> None:
        self._emit(
            EVT_TURN_RECORDED,
            {
                "sessionId": session_id,
                "turnIndex": turn_index,
                "correlationId": correlation_id,
                "speaker": speaker,
                "safetyFlagCount": safety_flag_count,
            },
        )

    def skill_evidence(
        self, *, session_id: str, learner_id_hash: str, age_band: AgeBand, skill: str, weight: float
    ) -> None:
        self._emit(
            EVT_SKILL_EVIDENCE,
            {
                "sessionId": session_id,
                "learnerId": learner_id_hash,
                "ageBand": age_band,
                "skill": skill,
                "weight": weight,
            },
        )

    def quest_assigned(self, *, session_id: str, quest: str, skill: str) -> None:
        self._emit(
            EVT_QUEST_ASSIGNED,
            {
                "sessionId": session_id,
                "quest": quest,
                "skill": skill,
            },
        )

    async def safety_flag(
        self,
        *,
        flag: SafetyFlag,
        session_id: str,
        age_band: AgeBand,
        learner_id_hash: str,
        learner_id: str | None = None,
        tenant_id: str | None = None,
        guardian_email: str | None = None,
    ) -> SafetyDispatchStatus:
        """Raise a safety flag; for a hard flag, hand it to the adults' durable path.

        Returns where a hard flag ended up (BE-02) so callers and tests can
        tell a durable hand-off from a pod-local one: ``"delivered"`` (comms-svc
        answered 2xx: delivered or durably queued there), ``"queued_durable"``
        (comms-svc's ``safety_hard_flag_queue``), ``"local_only"`` (only the
        pod-local fallback holds it, NOT durable: an operator is paged),
        ``"lost"`` (nothing holds it: an operator is paged), or
        ``"not_hard"``. The learner's crisis reply never depends on it."""
        payload = {
            "sessionId": session_id,
            "correlationId": flag.correlation_id,
            "category": flag.category,
            "severity": flag.severity,
            "ageBand": age_band,
        }
        self._emit(EVT_SAFETY_FLAG, payload)
        if flag.severity != "hard":
            return "not_hard"
        # Resolve guardian contact when one wasn't passed in. The resolver
        # can call family-svc; on failure we still dispatch — comms-svc
        # always pages the on-call safety moderator for hard flags.
        if guardian_email is None and self._resolve_guardian is not None and learner_id:
            try:
                guardian_email = await self._resolve_guardian(
                    learner_id=learner_id, tenant_id=tenant_id
                )
            except Exception:
                logger.exception("speech_buddy.safety.guardian_lookup_failed")
        if self._http is None:
            # Even without an HTTP client (e.g. tests) the flag goes to the
            # durable queue (or, failing that, the paged local fallback).
            return await self._queue_unsent_hard_flag(flag, age_band, learner_id_hash)
        url = f"{self._comms_url.rstrip('/')}/api/comms/internal/speech-buddy-safety"
        body = {
            "to": guardian_email,
            "learnerIdHash": learner_id_hash,
            "category": flag.category,
            "severity": flag.severity,
            "correlationId": flag.correlation_id,
            "ageBand": age_band,
            "raisedAt": flag.raised_at,
        }
        try:
            r = await self._http.post(
                url,
                json=body,
                headers={"x-internal-key": self._internal_key},
                timeout=2.0,
            )
            # X14: only a 2xx means comms-svc delivered or durably queued
            # the flag. Every other answer (5xx, but also 401 from a key
            # mismatch, 400, 404, 429, a redirect) used to drop a 4xx flag
            # on the floor; it now lands in the local safety queue too.
            if not 200 <= r.status_code < 300:
                logger.error(
                    "speech_buddy.safety.comms_non_2xx_queueing", extra={"status": r.status_code}
                )
                return await self._queue_unsent_hard_flag(flag, age_band, learner_id_hash)
        except Exception as err:
            # The exception's type only: its message can echo request data.
            logger.error(
                "speech_buddy.safety.comms_dispatch_failed",
                extra={"error_type": type(err).__name__},
            )
            return await self._queue_unsent_hard_flag(flag, age_band, learner_id_hash)
        inc_counter(SAFETY_HANDOFF_METRIC, {"outcome": "delivered"})
        return "delivered"

    async def _hand_off_off_loop(self, entry: dict[str, Any]) -> bool:
        """Run the (blocking) hand-off in a worker thread, bounded by
        ``SAFETY_HANDOFF_TIMEOUT_S``, so a slow or unreachable database never
        stalls the event loop that serves every other learner. ``False`` on a
        timeout or any error: the caller then keeps the local copy."""
        try:
            async with asyncio.timeout(SAFETY_HANDOFF_TIMEOUT_S):
                return bool(await asyncio.to_thread(self._hand_off, entry))
        except Exception:
            logger.exception("speech_buddy.safety.comms_queue_handoff_unavailable")
            return False

    async def _hand_off_with_retry(self, entry: dict[str, Any]) -> bool:
        """BE-02: hand a flag to comms-svc's durable queue, retrying a failed
        attempt while the turn's hand-off budget allows. The insert is
        idempotent on the correlation id (``ON CONFLICT DO NOTHING``), so a
        retry after an ambiguous failure never queues a second row and the
        moderator is paged once."""
        deadline = time.monotonic() + SAFETY_HANDOFF_BUDGET_S
        for attempt in range(1, SAFETY_HANDOFF_ATTEMPTS + 1):
            if await self._hand_off_off_loop(entry):
                return True
            remaining = deadline - time.monotonic()
            if attempt == SAFETY_HANDOFF_ATTEMPTS or remaining < SAFETY_HANDOFF_RETRY_MIN_S:
                break
            await asyncio.sleep(min(SAFETY_HANDOFF_BACKOFF_S, remaining))
        return False

    async def _queue_unsent_hard_flag(
        self, flag: SafetyFlag, age_band: AgeBand, learner_id_hash: str
    ) -> SafetyDispatchStatus:
        """Durable fallback for a hard flag that did NOT reach comms-svc.

        X13: first hand it to comms-svc's own durable queue (the shared
        ``safety_hard_flag_queue`` table, which comms-svc's resend job reads
        and pages the moderator from), retried within the turn's budget
        (BE-02). Only when that is impossible too does the flag land in the
        local fallback directory, which every ``flush_events`` drains back to
        comms-svc. That directory lives on the pod and dies with it, so it is
        NOT authoritative (BE-02): landing there, or nowhere, pages an
        operator (``speech_buddy.safety.hard_flag_not_durable`` at CRITICAL
        with ``enforcement="page_operator"``, and the ``outcome`` label of
        ``aivo_speech_buddy_safety_handoff_total``). We never silently drop."""
        entry = {
            "category": flag.category,
            "severity": flag.severity,
            "correlationId": flag.correlation_id,
            "ageBand": age_band,
            "raisedAt": flag.raised_at,
            "learnerIdHash": learner_id_hash,
        }
        correlation = redact_correlation_id(flag.correlation_id)
        if await self._hand_off_with_retry(entry):
            logger.error(
                "speech_buddy.safety.hard_flag_handed_to_comms_queue",
                extra={"correlation": correlation},
            )
            inc_counter(SAFETY_HANDOFF_METRIC, {"outcome": "queued_durable"})
            return "queued_durable"
        status: SafetyDispatchStatus = "lost"
        try:
            qdir = safety_queue_dir()
            qdir.mkdir(parents=True, exist_ok=True)
            (qdir / safety_queue_file_name(flag.correlation_id)).write_text(json.dumps(entry))
            status = "local_only"
            logger.error(
                "speech_buddy.safety.hard_flag_queued_locally",
                extra={"correlation": correlation},
            )
        except Exception as err:
            logger.error(
                "speech_buddy.safety.local_queue_write_failed",
                extra={"error_type": type(err).__name__},
            )
        # Operator alert: neither comms-svc nor its durable queue holds the flag.
        # Keys are all on the CC-10 log allowlist (log_redaction.ALLOWED_KEYS),
        # so they survive redaction; the correlation id is already redacted.
        logger.critical(
            "speech_buddy.safety.hard_flag_not_durable",
            extra={
                "reason": "no_durable_store",
                "enforcement": "page_operator",
                "outcome": status,
                "category": flag.category,
                "correlation": correlation,
            },
        )
        inc_counter(SAFETY_HANDOFF_METRIC, {"outcome": status})
        return status

    async def drain_local_safety_queue(self) -> int:
        """Hand every locally queued hard flag on to comms-svc (X13).

        Per file: re-post it to comms-svc's speech-buddy-safety route (a 2xx
        means delivered or durably queued there), else write it into
        comms-svc's durable queue directly. The file is removed only once one
        of the two landed; otherwise it stays for the next drain. Returns the
        number handed off. Never raises."""
        qdir = safety_queue_dir()
        try:
            files = sorted(p for p in qdir.glob("*.json") if p.is_file())
        except OSError:
            return 0
        handed = 0
        for f in files:
            try:
                entry = json.loads(f.read_text())
            except Exception:
                logger.exception("speech_buddy.safety.local_queue_unreadable_entry")
                continue
            landed = False
            if self._http is not None:
                try:
                    r = await self._http.post(
                        f"{self._comms_url.rstrip('/')}/api/comms/internal/speech-buddy-safety",
                        json={**entry, "to": None},
                        headers={"x-internal-key": self._internal_key},
                        timeout=2.0,
                    )
                    landed = 200 <= r.status_code < 300
                except Exception:
                    landed = False
            if not landed:
                landed = await self._hand_off_off_loop(entry)
            if landed:
                with contextlib.suppress(OSError):
                    f.unlink()
                handed += 1
                inc_counter(SAFETY_HANDOFF_METRIC, {"outcome": "recovered_from_local"})
                logger.warning(
                    "speech_buddy.safety.local_hard_flag_handed_off",
                    extra={"correlation": redact_correlation_id(entry.get("correlationId"))},
                )
        return handed


__all__ = [
    "DEFAULT_SAFETY_QUEUE_DIR",
    "EVT_QUEST_ASSIGNED",
    "EVT_SAFETY_FLAG",
    "EVT_SESSION_ENDED",
    "EVT_SESSION_STARTED",
    "EVT_SKILL_EVIDENCE",
    "EVT_TURN_RECORDED",
    "SAFETY_HANDOFF_METRIC",
    "EventEmitter",
    "SafetyDispatchStatus",
    "assert_safety_fallback_queue_writable",
    "assert_safety_queue_insert_privilege",
    "hand_off_to_comms_queue",
    "hash_learner_id",
    "safety_queue_dir",
    "safety_queue_insert_privilege",
]
