"""X13 (ai-svc side): the boot check that ai-svc's database role may INSERT
into comms-svc's durable hard-flag queue (``safety_hard_flag_queue``).

ai-svc writes a hard flag that did not reach comms-svc into that table with
its own role. Nothing checked the grant, so a role without INSERT failed only
on the first real flag, which then fell back to a pod-local copy. Now, in
production and staging:

  - a role that lacks INSERT on the table refuses to boot;
  - a check that cannot decide (no DATABASE_URL, no table, an unreachable
    database) logs ``speech_buddy.safety.comms_queue_privilege_unverified``
    at error and boots;
  - no message carries the connection string;
  - development and test never run the check.

The probe is injected for the unit cases; the real probe runs against
Postgres at the end (skipped without AIVO_X13_DATABASE_URL, a
packages/db-migrated database).
"""

from __future__ import annotations

import logging
import os
import pathlib
import uuid

import pytest

from ai_svc.speech_buddy.events import (
    assert_safety_queue_insert_privilege,
    safety_queue_insert_privilege,
)

SECRET_URL = "postgresql://ai_role:pw-x13-do-not-print@db.internal:5432/aivo"
DEPLOYED = ({"NODE_ENV": "production"}, {"NODE_ENV": "staging"}, {"ENV": "production"})


class _Probe:
    def __init__(self, verdict: str | None) -> None:
        self.verdict = verdict
        self.urls: list[str] = []

    def __call__(self, url: str) -> str | None:
        self.urls.append(url)
        return self.verdict


@pytest.mark.parametrize("env", DEPLOYED)
def test_a_role_without_insert_refuses_to_boot_without_printing_the_url(env):
    probe = _Probe("denied")
    with pytest.raises(RuntimeError) as err:
        assert_safety_queue_insert_privilege({**env, "DATABASE_URL": SECRET_URL}, check=probe)
    assert probe.urls == [SECRET_URL]
    message = str(err.value)
    assert "safety_hard_flag_queue" in message and "INSERT" in message
    assert "pw-x13-do-not-print" not in message and "db.internal" not in message


@pytest.mark.parametrize("env", DEPLOYED)
def test_a_role_with_insert_boots_quietly(env, caplog):
    with caplog.at_level(logging.ERROR, logger="ai-svc.speech_buddy.events"):
        assert_safety_queue_insert_privilege(
            {**env, "DATABASE_URL": SECRET_URL}, check=_Probe("allowed")
        )
    assert [r for r in caplog.records if "privilege" in r.getMessage()] == []


@pytest.mark.parametrize(
    ("verdict", "reason"), [("table_missing", "table_missing"), (None, "check_failed")]
)
def test_an_undecided_check_logs_an_error_and_boots(verdict, reason, caplog):
    with caplog.at_level(logging.ERROR, logger="ai-svc.speech_buddy.events"):
        assert_safety_queue_insert_privilege(
            {"NODE_ENV": "production", "DATABASE_URL": SECRET_URL}, check=_Probe(verdict)
        )
    records = [
        r
        for r in caplog.records
        if r.getMessage() == "speech_buddy.safety.comms_queue_privilege_unverified"
    ]
    assert len(records) == 1
    assert records[0].levelno == logging.ERROR
    assert records[0].reason == reason
    assert all("pw-x13-do-not-print" not in r.getMessage() for r in caplog.records)


def test_no_database_url_logs_an_error_and_boots(caplog):
    probe = _Probe("allowed")
    with caplog.at_level(logging.ERROR, logger="ai-svc.speech_buddy.events"):
        assert_safety_queue_insert_privilege({"NODE_ENV": "production"}, check=probe)
    assert probe.urls == [], "nothing to probe"
    records = [
        r
        for r in caplog.records
        if r.getMessage() == "speech_buddy.safety.comms_queue_privilege_unverified"
    ]
    assert [r.reason for r in records] == ["database_url_unset"]


@pytest.mark.parametrize("env", ({"NODE_ENV": "development"}, {"NODE_ENV": "test"}, {}))
def test_local_development_never_checks(env):
    probe = _Probe("denied")
    assert_safety_queue_insert_privilege({**env, "DATABASE_URL": SECRET_URL}, check=probe)
    assert probe.urls == []


def test_an_unreachable_database_is_undecided_and_never_logs_the_url(caplog):
    # Port 9 on loopback: connection refused at once.
    url = "postgresql://ai_role:pw-x13-do-not-print@127.0.0.1:9/aivo"
    with caplog.at_level(logging.ERROR, logger="ai-svc.speech_buddy.events"):
        assert safety_queue_insert_privilege(url) is None
    for record in caplog.records:
        assert "pw-x13-do-not-print" not in record.getMessage()
        assert "pw-x13-do-not-print" not in str(getattr(record, "error_type", ""))


def test_main_runs_the_boot_check():
    src = (pathlib.Path(__file__).resolve().parents[1] / "src" / "ai_svc" / "main.py").read_text()
    assert "\nassert_safety_queue_insert_privilege()\n" in src


# ── the real probe, on Postgres ────────────────────────────────────────


def _migrated_db_url() -> str | None:
    return os.environ.get("AIVO_X13_DATABASE_URL") or None


needs_db = pytest.mark.skipif(
    _migrated_db_url() is None,
    reason="needs AIVO_X13_DATABASE_URL (a packages/db-migrated database)",
)


def _sa(url: str) -> str:
    return url.replace("postgres://", "postgresql+psycopg2://", 1).replace(
        "postgresql://", "postgresql+psycopg2://", 1
    )


@needs_db
def test_the_migrated_role_may_insert():
    assert safety_queue_insert_privilege(_migrated_db_url()) == "allowed"


@needs_db
def test_a_search_path_without_the_table_is_table_missing():
    from sqlalchemy import create_engine, text

    url = _migrated_db_url()
    schema = f"x13_empty_{uuid.uuid4().hex[:8]}"
    engine = create_engine(_sa(url))
    try:
        with engine.begin() as conn:
            conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        sep = "&" if "?" in url else "?"
        assert (
            safety_queue_insert_privilege(f"{url}{sep}options=-csearch_path%3D{schema}")
            == "table_missing"
        )
    finally:
        with engine.begin() as conn:
            conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}"'))
        engine.dispose()


@needs_db
def test_a_role_without_the_grant_is_denied():
    from sqlalchemy import create_engine, text
    from sqlalchemy.engine import make_url

    url = _migrated_db_url()
    role = f"x13_noinsert_{uuid.uuid4().hex[:8]}"
    password = uuid.uuid4().hex
    engine = create_engine(_sa(url))
    try:
        try:
            with engine.begin() as conn:
                conn.execute(text(f"CREATE ROLE {role} LOGIN PASSWORD '{password}'"))
        except Exception as err:
            pytest.skip(f"the test database user cannot create roles ({type(err).__name__})")
        role_url = make_url(_sa(url)).set(username=role, password=password)
        verdict = safety_queue_insert_privilege(role_url.render_as_string(hide_password=False))
        assert verdict == "denied"
    finally:
        with engine.begin() as conn:
            conn.execute(text(f"DROP ROLE IF EXISTS {role}"))
        engine.dispose()
