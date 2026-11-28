from unittest.mock import MagicMock

import pytest

from ai_svc.services import third_party_ai_permission as permissions


@pytest.mark.parametrize(
    "scopes,expected",
    [
        (["ai_tutoring,data_processing"], False),
        (["ai_tutoring, third_party_ai "], True),
        (["not_third_party_ai"], False),
        ([None], False),
        ([], False),
    ],
)
def test_lookup_requires_exact_scope_and_tenant_learner_active_row(monkeypatch, scopes, expected):
    engine = MagicMock()
    conn = engine.connect.return_value.__enter__.return_value
    conn.execute.return_value = [(scope,) for scope in scopes]
    monkeypatch.setattr(permissions, "_engine", lambda database_url: engine)
    assert permissions._has_scope("db", "tenant-1", "learner-1") is expected
    sql, params = conn.execute.call_args.args
    assert params == {"tid": "tenant-1", "lid": "learner-1"}
    assert "tenant_id = :tid" in str(sql) and "learner_id = :lid" in str(sql)
    assert "status = 'active'" in str(sql) and "revoked_at IS NULL" in str(sql)


@pytest.mark.asyncio
async def test_missing_store_or_failed_read_denies_without_logging_content(monkeypatch, caplog):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert not await permissions.has_third_party_ai_permission("t", "l")
    monkeypatch.setenv("DATABASE_URL", "postgresql://unused")

    def failed(*args):
        raise RuntimeError("private database credentials")

    monkeypatch.setattr(permissions, "_has_scope", failed)
    assert not await permissions.has_third_party_ai_permission("t", "l")
    assert "private database credentials" not in caplog.text


@pytest.mark.asyncio
async def test_permission_is_rechecked_after_revocation(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://unused")
    granted = [True]
    monkeypatch.setattr(permissions, "_has_scope", lambda *args: granted[0])
    assert await permissions.has_third_party_ai_permission("t", "l")
    granted[0] = False
    assert not await permissions.has_third_party_ai_permission("t", "l")


@pytest.mark.parametrize(
    "name,expected",
    [
        ("", "postgresql://u:p@db:5432/aivo_staging?sslmode=require"),
        ("aivo_web_staging", "postgresql://u:p@db:5432/aivo_web_staging?sslmode=require"),
        ("aivo_web;drop", ""),
    ],
)
def test_consent_is_read_from_the_web_consent_database(monkeypatch, name, expected):
    """Guardian grants are written to the web DB; ai-svc's own DB has a different
    ``consents`` table, so reading it would deny every learner."""
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@db:5432/aivo_staging?sslmode=require")
    monkeypatch.setenv("AIVO_CONSENT_DATABASE_NAME", name)
    assert permissions._consent_database_url() == expected
