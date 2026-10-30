"""CC-10 — production log redaction (P2-LEARNER-PAYLOAD-IN-LOGS).

Plants prompts, concepts, transcripts, event payloads, stable ids and
credentials into every logging path ai-svc uses (``%``-formatted messages,
``extra=`` fields, the JSON formatter's ``record.args`` dict, exception
text, speech-buddy events, image generation) and asserts none of it
survives — only digests, sizes, reason codes, pseudonyms and the closed
allowlist of low-cardinality fields.
"""

from __future__ import annotations

import asyncio
import io
import json
import logging
import uuid
from urllib.parse import quote

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.services.image_generator as gen
from ai_svc import log_redaction as lr
from ai_svc._observability import JsonFormatter, add_observability, normalize_path_label
from ai_svc.speech_buddy.events import EventEmitter
from ai_svc.speech_buddy.types import SafetyFlag

LEARNER = str(uuid.uuid4())
TENANT = str(uuid.uuid4())
SESSION = "sess-" + uuid.uuid4().hex
TRANSCRIPT = "my name is Jane Doe and I live at 12 Oak Street"
EMAIL = "jane.doe@example.com"
PHONE = "555-123-4567"
JWT = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhYmMifQ.c2lnbmF0dXJlLXNpZ25hdHVyZQ"
API_KEY = "sk-abcdefghijklmnopqrstuvwxyz0123456789"
HF_TOKEN = "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ"

SECRETS = (
    TRANSCRIPT,
    "Jane Doe",
    "Oak Street",
    EMAIL,
    PHONE,
    JWT,
    API_KEY,
    HF_TOKEN,
    LEARNER,
    TENANT,
    SESSION,
)


@pytest.fixture
def redaction():
    lr.install_log_redaction()
    try:
        yield
    finally:
        lr.uninstall_log_redaction()


def dump(caplog) -> str:
    return caplog.text + json.dumps([r.__dict__ for r in caplog.records], default=str)


def assert_clean(text: str, *secrets: str) -> None:
    for secret in secrets or SECRETS:
        assert secret not in text, secret


# ── Primitives ────────────────────────────────────────────────────────


def test_mask_free_text_covers_every_credential_and_pii_shape():
    masked = lr.mask_free_text(
        f"user {EMAIL} phone {PHONE} ssn 123-45-6789 card 4111 1111 1111 1111 jwt {JWT} "
        f"key {API_KEY} hf {HF_TOKEN} bearer abcdefghijklmnop id {LEARNER} hex {uuid.uuid4().hex}"
    )
    assert_clean(
        masked, EMAIL, PHONE, "123-45-6789", "4111 1111 1111 1111", JWT, API_KEY, HF_TOKEN, LEARNER
    )
    for marker in (
        "[EMAIL]",
        "[PHONE]",
        "[SSN]",
        "[CARD]",
        "[JWT]",
        "[API-KEY]",
        "[HF-TOKEN]",
        "bearer [TOKEN]",
        "uuid:",
        "hex:",
    ):
        assert marker in masked, marker


def test_pseudonyms_are_stable_one_way_and_keyed(monkeypatch):
    monkeypatch.delenv(lr._SECRET_ENV, raising=False)
    plain = lr.hash_stable_id(LEARNER)
    assert (
        plain == lr.hash_stable_id(LEARNER) and plain.startswith("uuid:") and LEARNER not in plain
    )
    assert lr.hash_stable_id(TENANT) != plain
    monkeypatch.setenv(lr._SECRET_ENV, "rotate-me")
    keyed = lr.hash_stable_id(LEARNER)
    assert keyed != plain  # with a secret the pseudonym is an HMAC — not joinable without it
    assert lr.redact_correlation_id("corr-123").startswith("corr:")
    assert lr.hash_stable_id(None) == "id:-" and lr.redact_correlation_id("") == "corr:-"


def test_uuid_shaped_ids_share_one_pseudonym_form_under_keys_and_in_free_text():
    """A UUID logged under an identity key and the same UUID inside a
    message produce the same ``uuid:<12 hex>`` marker — correlatable, never
    the raw id; a non-UUID id stays ``id:``."""
    under_key = lr.hash_stable_id(LEARNER)
    in_text = lr.mask_free_text(f"receipt {LEARNER} done")
    assert under_key.startswith("uuid:") and under_key in in_text
    assert lr.hash_stable_id(SESSION).startswith("id:")
    assert lr.hash_stable_id(" " + LEARNER + " ").startswith("uuid:")


def test_json_document_messages_are_redacted_by_key_policy(redaction, caplog):
    """``logger.warning(json.dumps(record))`` (routes/brain_generate.py,
    services/routing_receipts.py) is a structured record: allowlisted keys
    survive, identity keys become pseudonyms, content/unknown keys become
    digests — and the line still parses as JSON for its consumers."""
    logger = logging.getLogger("ai_svc.test.jsondoc")
    receipt = str(uuid.uuid4())
    record = {
        "event": "brain_generate_late_result",
        "request_id": "req-1",
        "receipt_id": receipt,
        "outcome": "completed",
        "cost_cents": 4,
        "served_to_caller": False,
        "prompt": TRANSCRIPT,
        "student_name": "Jane Doe",
        "model_family": "hosted",  # closed governed vocabulary → allowlisted
        "vendor_note": "provider-x-large said no",  # unknown key → digest
        "nested": {"transcript": TRANSCRIPT, "learner_id": LEARNER},
    }
    with caplog.at_level(logging.WARNING):
        logger.warning(json.dumps(record))
        logger.warning(json.dumps([{"payload": TRANSCRIPT}, "free text " + TRANSCRIPT, 3]))
        logger.warning('{"not": json')  # unparseable → structural digest rule
    lines = [r.getMessage() for r in caplog.records]
    doc = json.loads(lines[0])
    assert doc["event"] == "brain_generate_late_result" and doc["outcome"] == "completed"
    assert doc["request_id"] == "req-1" and doc["cost_cents"] == 4
    assert doc["served_to_caller"] is False
    assert doc["receipt_id"] == "uuid:" + lr._pseudonym(receipt, 12)
    assert doc["prompt"].startswith("redacted:sha256:")
    assert doc["student_name"].startswith("id:")
    assert doc["model_family"] == "hosted"
    assert doc["vendor_note"].startswith("redacted:sha256:")
    assert doc["nested"]["transcript"].startswith("redacted:sha256:")
    assert doc["nested"]["learner_id"].startswith("uuid:")
    array = json.loads(lines[1])
    assert array[0]["payload"].startswith("redacted:sha256:") and array[2] == 3
    assert array[1].startswith("redacted:sha256:")
    assert lines[2].startswith("redacted:sha256:")
    assert_clean(dump(caplog), receipt, "Jane", "provider-x-large")


def test_content_digest_carries_only_hash_and_size():
    digest = lr.content_digest(TRANSCRIPT)
    assert digest.startswith("redacted:sha256:") and digest.endswith(
        f":{len(TRANSCRIPT.encode())}b"
    )
    assert_clean(digest, TRANSCRIPT, "Jane")


@pytest.mark.parametrize(
    ("key", "kind"),
    [
        ("payload", "content"),
        ("prompt", "content"),
        ("concept", "content"),
        ("transcript", "content"),
        ("body", "content"),
        ("learner_id", "identity"),
        ("learnerId", "identity"),
        ("tenant_id", "identity"),
        ("session-id", "identity"),
        ("correlationId", "identity"),
        ("email", "identity"),
        ("guardian_email", "identity"),
        ("actor_sub", "identity"),
        ("reason_code", "allowed"),
        ("payload_sha256", "allowed"),
        ("duration_ms", "allowed"),
        ("age_band", "allowed"),
        ("whatever", "unknown"),
    ],
)
def test_classify_key(key, kind):
    assert lr.classify_key(key) == kind


def test_redact_value_policy():
    assert lr.redact_value("payload", {"transcript": TRANSCRIPT}).startswith("redacted:sha256:")
    assert lr.redact_value("learner_id", LEARNER).startswith("uuid:")
    assert lr.redact_value("reason_code", "budget_exceeded") == "budget_exceeded"
    assert lr.redact_value("count", 7) == 7 and lr.redact_value("ok", True) is True
    long_text = "x" * (lr.MAX_FREE_TEXT_CHARS + 1)
    assert lr.redact_value("note", long_text).startswith("redacted:sha256:")
    assert lr.redact_value("note", "Jane").startswith(
        "redacted:sha256:"
    )  # unknown key: never printed
    assert lr.redact_value("reason", f"short {EMAIL}") == "short [EMAIL]"  # allowed key: masked
    nested = lr.redact_value("ctx", {"learner_id": LEARNER, "items": [{"prompt": "p"}], "n": 1})
    assert nested["learner_id"].startswith(("id:", "uuid:")) and nested["items"][0][
        "prompt"
    ].startswith("redacted:")
    deep: dict = {"a": {}}
    cursor = deep["a"]
    for _ in range(lr.MAX_DEPTH + 2):
        cursor["a"] = {}
        cursor = cursor["a"]
    assert isinstance(lr.redact_value("ctx", deep), dict)  # bounded, no recursion error


# ── Every logging path ────────────────────────────────────────────────


def test_percent_formatted_message_is_masked(redaction, caplog):
    logger = logging.getLogger("ai_svc.test.percent")
    with caplog.at_level(logging.INFO):
        logger.info(
            "blocked concept=%r tenant=%s learner=%s", f"a girl named {EMAIL}", TENANT, LEARNER
        )
        logger.warning("token %s and %s for %s", JWT, API_KEY, PHONE)
        logger.info(
            "blocked concept=%r reason=%s status=%d", "a girl named Jane", "restricted-concept", 422
        )
        logger.warning("upstream %s", ValueError(f"echoed prompt: {TRANSCRIPT}"))
    text = dump(caplog)
    assert_clean(text, "girl named", "Jane")
    assert "reason=restricted-concept status=422" in text  # tokens and numbers survive
    assert "ValueError:redacted:sha256:" in text  # exception type kept, message digested


def test_extra_fields_are_redacted_by_key_policy(redaction, caplog):
    logger = logging.getLogger("ai_svc.test.extra")
    with caplog.at_level(logging.INFO):
        logger.info(
            "speech_buddy.event",
            extra={
                "event": "turn",
                "payload": {"transcript": TRANSCRIPT, "sessionId": SESSION},
                "learner_id": LEARNER,
                "tenant_id": TENANT,
                "reason_code": "ok",
                "free_text": TRANSCRIPT,
                "mystery": EMAIL,
            },
        )
    record = caplog.records[0]
    assert record.__dict__["payload"].startswith("redacted:sha256:")
    assert record.__dict__["learner_id"].startswith("uuid:")
    assert record.__dict__["tenant_id"].startswith("uuid:")
    assert record.__dict__["reason_code"] == "ok"
    # Unknown keys never print free text — even a short one a regex misses.
    assert record.__dict__["mystery"].startswith("redacted:sha256:")
    assert record.__dict__["free_text"].startswith("redacted:sha256:")
    assert_clean(dump(caplog))


def test_json_formatter_dict_args_are_redacted(redaction):
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter("ai-svc"))
    logger = logging.getLogger("ai_svc.test.json")
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    try:
        logger.info(  # noqa: PLE1205 — the JSON formatter consumes the dict via record.args
            "http_request",
            {
                "path": f"/api/ai/speech-buddy/sessions/{SESSION}/turn",
                "learner_id": LEARNER,
                "status_code": 200,
            },
        )
    finally:
        logger.removeHandler(handler)
    line = json.loads(stream.getvalue().strip())
    assert line["status_code"] == 200 and line["message"] == "http_request"
    assert line["learner_id"].startswith("uuid:")
    assert_clean(stream.getvalue())


def test_exception_text_is_masked(redaction, caplog):
    logger = logging.getLogger("ai_svc.test.exc")
    with caplog.at_level(logging.ERROR):
        try:
            raise ValueError(
                f"provider rejected prompt for {EMAIL} with key {API_KEY}: {TRANSCRIPT}"
            )
        except ValueError:
            logger.exception("upstream failure")
    record = caplog.records[0]
    assert record.exc_text is not None
    assert "ValueError: redacted:sha256:" in record.exc_text  # type kept, message digested
    assert "Traceback" in record.exc_text
    assert record.exc_info is None and record.__dict__["exc_type"] == "ValueError"
    assert_clean(dump(caplog))
    # A formatter rendering the record now can only see the redacted text.
    assert_clean(logging.Formatter("%(message)s").format(record))


def test_redaction_is_idempotent_and_reversible(caplog):
    lr.install_log_redaction()
    lr.install_log_redaction()  # second install is a no-op
    assert lr.is_installed()
    handler_filter = lr.RedactingFilter("x")
    logger = logging.getLogger("ai_svc.test.idem")
    with caplog.at_level(logging.INFO):
        logger.info("ping", extra={"learner_id": LEARNER})
    record = caplog.records[0]
    once = record.__dict__["learner_id"]
    handler_filter.filter(record)  # a handler filter sees an already-redacted record
    assert record.__dict__["learner_id"] == once  # not hashed twice
    lr.uninstall_log_redaction()
    assert not lr.is_installed()
    caplog.clear()
    with caplog.at_level(logging.INFO):
        logger.info("raw %s", LEARNER)
    assert LEARNER in caplog.text  # proves the hook was really removed


# ── Real ai-svc producers ─────────────────────────────────────────────


def test_speech_buddy_events_log_no_payload_or_ids(redaction, caplog, tmp_path, monkeypatch):
    monkeypatch.setenv("SPEECH_BUDDY_EVENT_OUTBOX_DIR", str(tmp_path / "outbox"))
    monkeypatch.setenv("SPEECH_BUDDY_SAFETY_QUEUE_DIR", str(tmp_path / "queue"))
    monkeypatch.delenv("NATS_URL", raising=False)
    emitter = EventEmitter()
    learner_hash = "a1b2c3d4e5f60718a1b2c3d4e5f60718"
    with caplog.at_level(logging.INFO):
        emitter.session_started(
            session_id=SESSION, age_band="6-8", locale="en", targeted_skills=("ask_open_question",)
        )
        emitter.skill_evidence(
            session_id=SESSION,
            learner_id_hash=learner_hash,
            age_band="6-8",
            skill="ask_open_question",
            weight=0.5,
        )
        emitter.turn_recorded(
            session_id=SESSION,
            turn_index=2,
            correlation_id="corr-" + uuid.uuid4().hex,
            speaker="child",
            safety_flag_count=0,
        )
        emitter.session_ended(
            session_id=SESSION,
            duration_seconds=30,
            turn_count=3,
            skill_evidence_totals={"ask_open_question": 1.0},
            quest_assigned=None,
            ended_reason="completed",
        )
        flag = SafetyFlag(
            correlation_id="corr-" + uuid.uuid4().hex,
            category="self_harm",
            severity="hard",
            source="child_input",
            layer="regex",
            raised_at="2026-09-01T00:00:00Z",
        )
        asyncio.run(
            emitter.safety_flag(
                flag=flag,
                session_id=SESSION,
                age_band="6-8",
                learner_id_hash=learner_hash,
                learner_id=LEARNER,
                tenant_id=TENANT,
            )
        )
    text = dump(caplog)
    assert_clean(text, SESSION, learner_hash, LEARNER, TENANT, flag.correlation_id)
    events = [r for r in caplog.records if r.getMessage() == "speech_buddy.event"]
    assert len(events) == 5
    for record in events:
        assert "payload" not in record.__dict__
        assert record.__dict__["payload_sha256"].startswith("redacted:sha256:")
        assert record.__dict__["session_scope"].startswith("id:")
    evidence = next(r for r in events if r.__dict__["event"] == "speech_buddy.skill.evidence")
    assert evidence.__dict__["skill"] == "ask_open_question" and evidence.__dict__["weight"] == 0.5
    # learner_scope is derived from the event's learnerIdHash (not a UUID) → id:
    assert evidence.__dict__["learner_scope"].startswith("id:")
    # The durable outbox (not a log) still carries the full event for the bus.
    outbox = sorted((tmp_path / "outbox").glob("*.json"))
    assert len(outbox) == 5 and SESSION in outbox[0].read_text()
    queued = next(
        r
        for r in caplog.records
        if r.getMessage() == "speech_buddy.safety.hard_flag_queued_locally"
    )
    assert queued.__dict__["correlation"].startswith("corr:")


def test_image_generation_logs_carry_digests_not_prompts(redaction, caplog, tmp_path, monkeypatch):
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path)
    concept = "a turquoise walrus balancing a teacup"

    async def fake_api(prompt: str, *, model: str, tenant_id: str | None = None) -> bytes:
        return b"\x89PNG" + b"\x00" * 8

    async def no_audit(**_: object) -> None:
        return None

    class Ledger:
        async def check(self, tenant_id: str) -> None:
            return None

        async def record(self, tenant_id: str, cost: int) -> None:
            raise gen.BudgetExceeded(tenant_id, 500, 100)

    monkeypatch.setattr(gen, "_call_image_api", fake_api)
    monkeypatch.setattr(gen, "_audit_log", no_audit)
    monkeypatch.setattr(gen, "get_ledger", Ledger)
    with caplog.at_level(logging.INFO):
        asyncio.run(
            gen.get_or_generate_image_bytes(
                concept, tenant_id=TENANT, learner_id=LEARNER, model="dall-e-3"
            )
        )
    text = dump(caplog)
    assert_clean(text, concept, "turquoise walrus", TENANT, LEARNER)
    start = next(r for r in caplog.records if r.getMessage() == "baseline_image.generate.start")
    assert start.__dict__["prompt_sha256"].startswith("redacted:sha256:")
    assert start.__dict__["tenant_scope"].startswith("uuid:")
    crossed = next(r for r in caplog.records if r.getMessage() == "baseline_image.budget_crossed")
    assert (
        crossed.__dict__["tenant_scope"].startswith("uuid:") and crossed.__dict__["cost_cents"] == 4
    )


# ── Single-token %-arguments: closed operational shapes only ──────────


@pytest.mark.parametrize(
    ("token", "kept"),
    [
        ("422", True),
        ("-1.5", True),
        ("GET", True),
        ("PARENT", True),
        ("ValueError", True),
        ("BudgetExceeded", True),
        ("/health", True),
        ("/api/ai/baseline-image", True),
        ("restricted-concept", True),
        ("budget_exceeded", True),
        ("ask_open_question", True),
        ("gpt-4o", True),
        ("dall-e-3", True),
        ("2.14.0", True),
        ("db.internal", True),
        ("ok", True),
        ("hosted", True),
        ("completed", True),
        ("uuid:0123456789ab", True),
        ("redacted:sha256:0123456789abcdef:12b", True),
        ("[EMAIL]", True),
        # The shapes of a one-word concept, utterance or first name: digested.
        ("suicide", False),
        ("Suicide", False),
        ("Jane", False),
        ("jane", False),
        ("Mommy", False),
        ("elephant", False),
        ("Jäne", False),
        # Documented residuals of the closed-shape rule: an ALL-CAPS word has
        # the enum shape and a separator-joined word the reason-code shape.
        ("JANE", True),
        ("mary-jane", True),
    ],
)
def test_is_operational_token(token, kept):
    assert lr.is_operational_token(token) is kept


def test_single_token_percent_args_keep_only_operational_shapes(redaction, caplog):
    """Review finding: ``logger.info("blocked concept=%r", concept)`` with a
    one-word concept or a first name must not survive verbatim."""
    logger = logging.getLogger("ai_svc.test.tokens")
    with caplog.at_level(logging.INFO):
        logger.info("blocked concept=%r", "suicide")
        logger.info("blocked concept=%r", "Jane")
        logger.info("utterance=%s", "Mommy")
        logger.info("first_name=%s", "jane")
        logger.info(
            "reason=%s status=%s model=%s method=%s role=%s err=%s path=%s skill=%s v=%s "
            "env=%s host=%s sub=%s",
            "restricted-concept",
            "422",
            "gpt-4o",
            "GET",
            "PARENT",
            "ValueError",
            "/api/ai/baseline-image",
            "ask_open_question",
            "1.1",
            "hosted",
            "db.internal",
            LEARNER,
        )
    text = dump(caplog)
    assert_clean(text, "suicide", "Jane", "jane", "Mommy", LEARNER)
    messages = [r.getMessage() for r in caplog.records]
    assert messages[0].startswith("blocked concept='redacted:sha256:")
    assert messages[1].startswith("blocked concept='redacted:sha256:")
    assert messages[2].startswith("utterance=redacted:sha256:")
    assert messages[3].startswith("first_name=redacted:sha256:")
    assert messages[4] == (
        "reason=restricted-concept status=422 model=gpt-4o method=GET role=PARENT "
        "err=ValueError path=/api/ai/baseline-image skill=ask_open_question v=1.1 "
        "env=hosted host=db.internal sub=uuid:" + lr._pseudonym(LEARNER, 12)
    )


# ── Operational exception families stay diagnosable ───────────────────


def test_operational_exception_messages_stay_diagnosable(redaction, caplog):
    """Review finding: the hook also governs uvicorn/sqlalchemy/httpx/asyncio
    loggers, so an on-call engineer must still see WHY the infrastructure
    failed. The errno/strerror head, a transport sentence and a DB-API
    message head survive (masked); the filename, the ``[SQL:``/parameters
    section and everything echoed from a request are digested."""
    from sqlalchemy.exc import OperationalError

    logger = logging.getLogger("ai_svc.test.ops")
    refused = ConnectionRefusedError(111, "Connection refused")
    missing = FileNotFoundError(2, "No such file or directory", "/tmp/jane-doe-homework.png")
    db = OperationalError(
        "SELECT 1 WHERE p = %(p)s",
        {"p": TRANSCRIPT},
        Exception(
            'connection to server at "db.internal" (203.0.113.9), port 5432 failed: '
            "Connection refused\n\tIs the server running on that host and accepting "
            "TCP/IP connections?"
        ),
    )
    timed_out = TimeoutError("timed out")
    boring = ValueError(f"echoed prompt: {TRANSCRIPT}")
    with caplog.at_level(logging.WARNING):
        logger.warning("db unreachable: %s", refused)
        logger.warning("upload missing: %s", missing)
        logger.warning("lookup failed: %s", db)
        logger.warning("slow: %s", timed_out)
        logger.warning("provider: %s", boring)
        try:
            raise missing
        except FileNotFoundError:
            logger.exception("ocr")
        try:
            raise db
        except OperationalError:
            logger.exception("sql")
    text = dump(caplog)
    assert_clean(text, "jane-doe", TRANSCRIPT, "Oak", "203.0.113.9", "SELECT 1", "%(p)s")
    messages = [r.getMessage() for r in caplog.records]
    assert messages[0] == "db unreachable: ConnectionRefusedError:[Errno 111] Connection refused"
    assert messages[1].startswith(
        "upload missing: FileNotFoundError:[Errno 2] No such file or directory redacted:sha256:"
    )
    assert messages[2].startswith("lookup failed: OperationalError:(builtins.Exception) ")
    assert "port 5432 failed: Connection refused redacted:sha256:" in messages[2]
    assert "ip:" in messages[2]  # the server address is pseudonymized, the host name kept
    assert messages[3] == "slow: TimeoutError:timed out"
    assert messages[4].startswith("provider: ValueError:redacted:sha256:")
    exc_texts = [r.exc_text for r in caplog.records if r.exc_text]
    assert len(exc_texts) == 2
    assert "FileNotFoundError: [Errno 2] No such file or directory redacted:sha256:" in exc_texts[0]
    assert "OperationalError: (builtins.Exception) " in exc_texts[1]
    assert "Connection refused" in exc_texts[1]
    assert "[SQL:" not in exc_texts[1] and "[parameters:" not in exc_texts[1]
    assert lr.redact_exception_message("psycopg2.OperationalError", "") == ""
    # ai-svc's fail-closed wrapper carries only the underlying TYPE name.
    assert (
        lr.redact_exception_message("RelationshipLookupUnavailable", "ProgrammingError")
        == "ProgrammingError"
    )
    assert lr.redact_exception_message("IntegrityError", "duplicate key (jane)").startswith(
        "redacted:sha256:"
    )
    # httpx.HTTPStatusError carries the URL (query string!) — never operational.
    assert lr.redact_exception_message(
        "HTTPStatusError", "Client error '404' for url 'https://x/y?concept=jane'"
    ).startswith("redacted:sha256:")


def test_multi_line_exception_messages_are_digested_line_by_line(redaction, caplog):
    """A multi-line message's continuation lines are not frames: each is
    digested rather than merely masked."""
    logger = logging.getLogger("ai_svc.test.multiline")
    with caplog.at_level(logging.ERROR):
        try:
            raise ValueError("first line\n" + TRANSCRIPT + "\nthird " + EMAIL)
        except ValueError:
            logger.exception("boom")
    exc_text = caplog.records[0].exc_text
    assert exc_text is not None
    assert_clean(dump(caplog), TRANSCRIPT, "Oak", EMAIL)
    assert "Traceback" in exc_text and 'File "' in exc_text
    assert "ValueError: redacted:sha256:" in exc_text
    assert exc_text.count("redacted:sha256:") >= 3  # head + two continuation lines


def test_version_strings_with_four_components_are_masked_as_ipv4_by_design():
    """Documented, accepted false positive of the IPv4 mask (review note)."""
    assert lr.mask_free_text("torch 2.14.0 cuda 12.4") == "torch 2.14.0 cuda 12.4"
    masked = lr.mask_free_text("driver 2.14.0.1 loaded")
    assert masked.startswith("driver ip:") and "2.14.0.1" not in masked


# ── Metrics / request-log labels ──────────────────────────────────────


@pytest.mark.parametrize(
    ("path", "expected"),
    [
        (
            f"/api/ai/speech-buddy/sessions/{SESSION.removeprefix('sess-')}/turn",
            "/api/ai/speech-buddy/sessions/:id/turn",
        ),
        (f"/api/ai/learners/{LEARNER}/baseline", "/api/ai/learners/:id/baseline"),
        ("/api/ai/tutor/12345/messages", "/api/ai/tutor/:id/messages"),
        ("/api/ai/baseline-image", "/api/ai/baseline-image"),
        ("/metrics", "/metrics"),
        ("/api/ai/x/AbCdEfGhIjKlMnOpQrStUvWxYz012345", "/api/ai/x/:id"),
        # Long hyphenated route words are NOT ids (review finding): they must
        # keep their own log/metric series.
        ("/api/ai/generate-discovery-chapter", "/api/ai/generate-discovery-chapter"),
        ("/api/ai/evaluation-evidence-summary", "/api/ai/evaluation-evidence-summary"),
        (
            "/api/ai/speech-buddy/sessions/x9f3k2m8q1w7e5r4t6y0u2i8/turn",
            "/api/ai/speech-buddy/sessions/:id/turn",
        ),
    ],
)
def test_path_labels_are_route_templates(path, expected):
    assert normalize_path_label(path) == expected


def test_middleware_labels_are_matched_route_templates(redaction, caplog):
    """The request log / metric label is the router's template, so a route
    word can never be collapsed and a path parameter can never leak."""
    app = FastAPI()
    add_observability(app, "ai-svc-test-labels")

    @app.get("/api/ai/speech-buddy/sessions/{session_id}/turn")
    async def turn(session_id: str) -> dict[str, bool]:
        return {"ok": True}

    @app.get("/api/ai/generate-discovery-chapter")
    async def chapter() -> dict[str, bool]:
        return {"ok": True}

    client = TestClient(app)
    with caplog.at_level(logging.INFO, logger="ai-svc-test-labels"):
        assert client.get(f"/api/ai/speech-buddy/sessions/{SESSION}/turn").status_code == 200
        assert client.get("/api/ai/generate-discovery-chapter").status_code == 200
        assert client.get(f"/nope/{LEARNER}").status_code == 404
    paths = [r.args["path"] for r in caplog.records if r.getMessage() == "http_request"]
    assert paths == [
        "/api/ai/speech-buddy/sessions/:session_id/turn",
        "/api/ai/generate-discovery-chapter",
        "/nope/:id",
    ]
    assert_clean(dump(caplog))


# ── Pre-formatted (f-string) producers and the access log ────────────

IEP_RAW = '{"student": "Jane Doe", "diagnosis": "autism", "goals": ["reading"]}'


def test_preformatted_producer_shapes_are_digested(redaction, caplog):
    """The exact shapes still present in routes/generate.py:689,797,958,1071,
    routes/curriculum.py:174 and the ``{e}``/``{issues}`` shapes elsewhere:
    the static prefix survives, the content becomes a digest."""
    logger = logging.getLogger("ai_svc.routes.generate")
    raw = IEP_RAW
    provider_error = RuntimeError(f"provider rejected: {TRANSCRIPT}")
    with caplog.at_level(logging.INFO):
        logger.error(f"Failed to parse discovery chapter JSON: {raw[:300]}")
        logger.error(f"Failed to parse IEP JSON: {raw[:200]}")
        logger.error(f"Failed to parse evidence-summary JSON: {raw[:200]}")
        logger.error(f"Failed to parse goal JSON: {raw[:200]}")
        logger.error(f"Curriculum parse JSON error: {raw[:300]}")
        logger.error(f"Failed to parse IEP JSON: ```json\n{raw}\n```")
        logger.error(f"IEP parse LLM error: {provider_error}")
        logger.error(
            f"OCR failed: {FileNotFoundError(2, 'No such file', '/tmp/jane-doe-homework.png')}"
        )
        logger.warning(f"Adaptation quality warnings: {['name Jane Doe present in text']}")
        logger.info(f"chapter text {TRANSCRIPT} " * 4)  # unbounded, no static prefix
        logger.info({"transcript": TRANSCRIPT, "learner": LEARNER})  # a dict as the message
    text = dump(caplog)
    assert_clean(text, "Jane", "autism", "student", "reading", "jane-doe", "```json")
    messages = [r.getMessage() for r in caplog.records]
    assert messages[0].startswith("Failed to parse discovery chapter JSON: redacted:sha256:")
    assert messages[1].startswith("Failed to parse IEP JSON: redacted:sha256:")
    assert messages[4].startswith("Curriculum parse JSON error: redacted:sha256:")
    assert messages[6].startswith("IEP parse LLM error: redacted:sha256:")
    assert messages[7].startswith("OCR failed: redacted:sha256:")
    assert messages[8].startswith("Adaptation quality warnings: redacted:sha256:")
    assert messages[9].startswith("redacted:sha256:")  # whole message digested
    assert messages[10].startswith("redacted:sha256:")
    assert all("redacted:sha256:" in m for m in messages)


def test_preformatted_static_messages_keep_their_prefix(redaction, caplog):
    logger = logging.getLogger("ai_svc.test.static")
    with caplog.at_level(logging.INFO):
        logger.info("Application startup complete.")
        logger.warning("baseline repair retry failed: timeout")
        logger.info("cache warmed")
        # A 40+ char free-text tail is digested even when static: the
        # documented cost of a structural rule (the prefix survives).
        logger.error(
            "evaluation-evidence-summary guard tripped: eligibility/diagnosis language in output"
        )
    messages = [r.getMessage() for r in caplog.records]
    assert messages[:3] == [
        "Application startup complete.",
        "baseline repair retry failed: timeout",
        "cache warmed",
    ]
    assert messages[3].startswith("evaluation-evidence-summary guard tripped: redacted:sha256:")


@pytest.mark.parametrize(
    ("message", "expected_prefix", "digested"),
    [
        ("plain static message", "plain static message", False),
        ("status: ok", "status: ok", False),
        ('parse failed: {"a": 1}', "parse failed: redacted:sha256:", True),
        ("items: [1, 2]", "items: redacted:sha256:", True),
        ('said "hello there"', "said redacted:sha256:", True),
        ("multi\nline dump", "multi redacted:sha256:", True),
        ("x: " + "w" * 65, "x: redacted:sha256:", True),  # > 64 chars, no whitespace
        ("x: " + "short tail with spaces", "x: short tail with spaces", False),
        (
            "x: " + "a tail with whitespace that is at least forty chars",
            "x: redacted:sha256:",
            True,
        ),
        ("n" * 161, "redacted:sha256:", True),
        ("n" * 170 + ": ok", "redacted:sha256:", True),  # rule 3 after a short tail
        ("n" * 120 + ": ok", "n" * 120 + ": ok", False),  # under the bound: static
    ],
)
def test_redact_preformatted_message_rules(message, expected_prefix, digested):
    out = lr.redact_preformatted_message(message)
    assert out.startswith(expected_prefix)
    if digested:
        assert out != message


def test_uvicorn_access_record_drops_query_string_and_client_ip(redaction, caplog):
    """uvicorn's access line is ``'%s - "%s %s HTTP/%s" %d'`` with the raw
    path+query as one token: the query (a concept for a PIN-login request
    that omits learner_id) and the client address must not survive."""
    access = logging.getLogger("uvicorn.access")
    fmt = '%s - "%s %s HTTP/%s" %d'
    query_path = f"/api/ai/baseline-image?concept={quote(TRANSCRIPT)}&learner_id={LEARNER}"
    with caplog.at_level(logging.INFO):
        access.info(fmt, "203.0.113.7:51234", "GET", query_path, "1.1", 200)
        access.info(fmt, "127.0.0.1:51234", "GET", "/health", "1.1", 200)
    text = dump(caplog)
    assert_clean(text, "concept=", "203.0.113.7", "my%20name", "Oak", TRANSCRIPT, LEARNER)
    first, second = (r.getMessage() for r in caplog.records)
    assert '"GET /api/ai/baseline-image?redacted:sha256:' in first and first.endswith('" 200')
    assert first.startswith("ip:")
    assert second == '127.0.0.1:51234 - "GET /health HTTP/1.1" 200'


def test_uvicorn_access_formatter_still_formats_a_redacted_access_record(redaction):
    """uvicorn's AccessFormatter unpacks the five access arguments; redaction
    must keep that shape or every access line becomes a logging error."""
    from uvicorn.logging import AccessFormatter

    record = logging.getLogger("uvicorn.access").makeRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        0,
        '%s - "%s %s HTTP/%s" %d',
        ("203.0.113.7:51234", "GET", f"/api/ai/x?learner_id={LEARNER}", "1.1", 200),
        None,
    )
    line = AccessFormatter('%(client_addr)s - "%(request_line)s" %(status_code)s').format(record)
    assert "203.0.113.7" not in line and LEARNER not in line
    assert '"GET /api/ai/x?redacted:sha256:' in line and line.endswith(" 200 OK")


def test_query_strings_and_client_ips_are_masked_in_free_text():
    masked = lr.mask_free_text(
        f"GET https://ai.internal/api/ai/baseline-image?concept=a%20cat&learner_id={LEARNER} "
        "from 198.51.100.9 via 127.0.0.1:8000 bound 0.0.0.0"
    )
    assert "concept=" not in masked and LEARNER not in masked and "198.51.100.9" not in masked
    assert "https://ai.internal/api/ai/baseline-image?redacted:sha256:" in masked
    assert "127.0.0.1:8000" in masked and "0.0.0.0" in masked and "ip:" in masked
    assert lr.redact_value("path", "/api/ai/x?token=sk-abcdefghijklmnop") == (
        "/api/ai/x?" + lr.content_digest("token=sk-abcdefghijklmnop")
    )


def test_epoch_timestamps_survive_and_only_real_cards_are_masked():
    """Regression for the review finding: a 13-digit epoch (ms) or 16-digit
    epoch (µs) under an allowlisted key must not become ``[CARD]``."""
    assert lr.mask_free_text("elapsed_at 1756761322000 ms") == "elapsed_at 1756761322000 ms"
    assert lr.mask_free_text("at 1756761322000000 us") == "at 1756761322000000 us"
    assert lr.redact_value("elapsed_ms", "1756761322000") == "1756761322000"
    assert lr.redact_value("elapsed_ms", 1756761322000) == 1756761322000
    assert lr.mask_free_text("card 4111 1111 1111 1111") == "card [CARD]"
    assert lr.mask_free_text("card 4111-1111-1111-1111") == "card [CARD]"
    assert lr.mask_free_text("card 4111111111111111") == "card [CARD]"
    assert lr.mask_free_text("amex 378282246310005") == "amex [CARD]"
    assert lr.mask_free_text("mc 5555555555554444") == "mc [CARD]"
    # Luhn-invalid or unknown issuer: not a card, kept.
    assert lr.mask_free_text("ref 4111111111111112") == "ref 4111111111111112"
    assert lr.mask_free_text("ref 9999999999999995") == "ref 9999999999999995"


def test_a_later_mask_never_fires_inside_an_earlier_marker():
    """Regression (CI python-validate ai-svc, 2026-09-27): the sha256 of this
    exact query starts with 4665549702930 — thirteen digits that pass the
    card mask's Visa IIN + Luhn check. ``[CARD]`` inside the digest broke
    the ``redacted:sha256:`` marker, ``_MARKER_RE`` no longer recognised it,
    and the uvicorn access path collapsed to a whole-token digest (about 1
    in 5,000 query strings — the flaky failure of the access-log test above,
    whose learner id is random per run)."""
    query = f"concept={quote(TRANSCRIPT)}&learner_id=edf29c28-39d8-4b56-af28-fc6d868a6ca0"
    digest = lr.content_digest(query)
    assert digest.startswith("redacted:sha256:4665549702930"), digest  # the shape that tripped it
    path = f"/api/ai/baseline-image?{query}"
    assert lr.mask_free_text(path) == f"/api/ai/baseline-image?{digest}"
    assert lr._redact_arg(path) == f"/api/ai/baseline-image?{digest}"
    # A marker already in the input is opaque too (an upstream-redacted line
    # re-logged must stay byte-identical).
    upstream = "redacted:sha256:4111111111111111:9b uuid:411111111111 [CARD]"
    assert lr.mask_free_text(upstream) == upstream
