"""SEC-3: scrubbed Sentry (``model_serving_svc._sentry``, vendored from
packages/observability/src/sentry_fastapi.py). Off unless SENTRY_DSN is set;
when on, a learner name, chat text, IEP text, emails, cookies and auth
headers never leave the process."""

from __future__ import annotations

import json

import pytest

from model_serving_svc import _sentry

DSN = "https://publickey@o1.ingest.example.io/42"


@pytest.fixture(autouse=True)
def _reset():
    _sentry._ACTIVE.clear()
    yield
    _sentry._ACTIVE.clear()


class FakeSdk:
    def __init__(self) -> None:
        self.init_kwargs: dict | None = None
        self.tags: dict[str, str] = {}

    def init(self, **kwargs):
        self.init_kwargs = kwargs

    def set_tag(self, key, value):
        self.tags[key] = value


def test_off_without_a_dsn():
    sdk = FakeSdk()
    for env in ({}, {"SENTRY_DSN": ""}, {"SENTRY_DSN": "  "}, {"SENTRY_DSN": "not-a-dsn"}):
        assert _sentry.sentry_options("model-serving-svc", env) is None
        assert _sentry.init_sentry("model-serving-svc", env, sdk) is False
    assert sdk.init_kwargs is None


def test_init_wires_the_scrubber_and_no_default_pii():
    sdk = FakeSdk()
    env = {"SENTRY_DSN": DSN, "AIVO_DEPLOY_ENV": "staging", "GIT_SHA": "abc123"}
    assert _sentry.init_sentry("model-serving-svc", env, sdk) is True
    kw = sdk.init_kwargs
    assert kw is not None
    assert kw["dsn"] == DSN
    assert kw["before_send"] is _sentry.scrub_event
    assert kw["before_send_transaction"] is _sentry.scrub_event
    assert kw["before_breadcrumb"] is _sentry.scrub_breadcrumb
    assert kw["send_default_pii"] is False
    assert kw["max_request_body_size"] == "never"
    assert kw["include_local_variables"] is False
    assert "traces_sample_rate" not in kw
    assert kw["environment"] == "staging"
    assert kw["release"] == "abc123"
    (logging_integration,) = kw["integrations"]
    assert type(logging_integration).__name__ == "LoggingIntegration"
    assert sdk.tags == {"service": "model-serving-svc"}
    # once per process
    assert _sentry.init_sentry("model-serving-svc", env, FakeSdk()) is True


def test_sample_event_is_scrubbed():
    learner = "Skylar Rivera"
    chat = "my teacher said I read too slow and I feel sad"
    iep = "Present levels: decoding below grade; accommodation extended time"
    event = {
        "message": "Invite failed for guardian maya.rivera@example.com",
        "logentry": {"message": "retry for %s", "params": ["maya.rivera@example.com"]},
        "exception": {
            "values": [
                {
                    "type": "ValueError",
                    "value": "could not notify sky.r@school.example.org",
                    "stacktrace": {"frames": [{"filename": "tutor.py", "lineno": 4, "vars": {"first_name": "Skylar", "turn": chat}}]},
                }
            ]
        },
        "request": {
            "method": "POST",
            "url": "https://app.aivolearning.com/api/ai/tutor?learner_id=lrn_1&email=x%40example.com",
            "query_string": "learner_id=lrn_1",
            "cookies": {"aivo_session": "sealed-cookie-value"},
            "data": {"message": chat},
            "env": {"REMOTE_ADDR": "203.0.113.9"},
            "headers": {
                "Authorization": "Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1XzEifQ.c2lnbmF0dXJl",
                "Cookie": "aivo_session=sealed-cookie-value",
                "X-Forwarded-For": "203.0.113.9",
                "Accept": "application/json",
            },
        },
        "user": {"id": "u_parent_1", "email": "maya.rivera@example.com", "username": learner},
        "extra": {"learner_name": learner, "chat_message": chat, "iep": {"present_levels": iep}, "note": "mail maya.rivera@example.com", "attempt": 2},
        "contexts": {
            "tutor": {"reply": chat, "transcript": chat, "turn_index": 3},
            "profile": {"firstName": "Skylar", "lastName": "Rivera", "student_name": learner, "grade": 4},
            "relay": {"detail": "forwarded by maya.rivera@example.com"},
            "runtime": {"name": "CPython", "version": "3.12"},
        },
        "tags": {"surface": "tutor", "reporter": "maya.rivera@example.com"},
        "breadcrumbs": {
            "values": [
                {"type": "log", "category": "ai_svc", "message": f"turn: {chat}"},
                {"type": "http", "category": "httplib", "data": {"url": "https://x.example/api?learner_id=1&token=abc", "method": "GET"}},
            ]
        },
    }
    scrubbed = _sentry.scrub_event(event)
    wire = json.dumps(scrubbed)
    for leak in (
        "Skylar", "Rivera", chat, "too slow", iep, "decoding", "@example.com", "@school.example.org",
        "maya.rivera", "sealed-cookie-value", "eyJhbGci", "203.0.113.9", "learner_id=lrn_1", "token=abc",
    ):
        assert leak not in wire, leak

    assert scrubbed["message"] == "Invite failed for guardian [email]"
    assert scrubbed["exception"]["values"][0]["value"] == "could not notify [email]"
    assert scrubbed["exception"]["values"][0]["stacktrace"]["frames"][0] == {"filename": "tutor.py", "lineno": 4}
    assert scrubbed["request"]["url"] == "https://app.aivolearning.com/api/ai/tutor"
    assert scrubbed["request"]["headers"]["Authorization"] == "[scrubbed]"
    assert scrubbed["request"]["headers"]["Accept"] == "application/json"
    for dropped in ("cookies", "data", "query_string", "env"):
        assert dropped not in scrubbed["request"]
    assert scrubbed["user"]["id"].startswith("anon_")
    assert scrubbed["extra"]["attempt"] == 2
    assert scrubbed["contexts"]["tutor"] == {"reply": "[scrubbed]", "transcript": "[scrubbed]", "turn_index": 3}
    assert scrubbed["contexts"]["runtime"] == {"name": "CPython", "version": "3.12"}
    assert scrubbed["tags"] == {"surface": "tutor", "reporter": "[email]"}
    assert [c["type"] for c in scrubbed["breadcrumbs"]["values"]] == ["http"]
    assert scrubbed["breadcrumbs"]["values"][0]["data"] == {"url": "https://x.example/api", "method": "GET"}
    # the input is not mutated
    assert event["extra"]["learner_name"] == learner


def test_breadcrumb_hook():
    assert _sentry.scrub_breadcrumb({"type": "log", "message": "hello Skylar"}) is None
    assert _sentry.scrub_breadcrumb({"category": "auth", "message": "signed in kid@example.com", "data": {"studentName": "Sky"}}) == {
        "category": "auth",
        "message": "signed in [email]",
        "data": {"studentName": "[scrubbed]"},
    }
