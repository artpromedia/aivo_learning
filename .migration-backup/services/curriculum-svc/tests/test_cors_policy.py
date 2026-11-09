"""CORS origin policy — mirrors packages/security/src/cors-origins.ts.

Production/staging must refuse to boot on wildcard / localhost / non-TLS /
path-bearing CORS_ORIGINS entries, fail closed (deny-all) when unset, and
keep the permissive dev defaults outside production-like environments.
"""
import pytest

from curriculum_svc.main import _parse_cors_origins


@pytest.fixture()
def prod_env(monkeypatch):
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("CORS_ORIGINS", raising=False)


def test_production_rejects_localhost_origin(prod_env, monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:3000")
    with pytest.raises(RuntimeError, match="localhost"):
        _parse_cors_origins()


@pytest.mark.parametrize(
    "value",
    [
        "*",
        "https://*.aivolearning.com",
        "http://127.0.0.1:5000",
        "https://0.0.0.0:8080",
        "https://app.local",
        "http://app.aivolearning.com",  # non-TLS
        "https://app.aivolearning.com/dashboard",  # path-bearing
    ],
)
def test_production_rejects_unsafe_entries(prod_env, monkeypatch, value):
    monkeypatch.setenv("CORS_ORIGINS", value)
    with pytest.raises(RuntimeError):
        _parse_cors_origins()


def test_staging_rejects_localhost_origin(monkeypatch):
    monkeypatch.setenv("NODE_ENV", "staging")
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:3000")
    with pytest.raises(RuntimeError):
        _parse_cors_origins()


def test_production_unset_denies_all(prod_env):
    assert _parse_cors_origins() == []


def test_production_accepts_explicit_https_origins(prod_env, monkeypatch):
    monkeypatch.setenv(
        "CORS_ORIGINS", "https://app.aivolearning.com, https://admin.aivolearning.com/"
    )
    assert _parse_cors_origins() == [
        "https://app.aivolearning.com",
        "https://admin.aivolearning.com",
    ]


def test_dev_keeps_local_defaults(monkeypatch):
    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    assert "http://localhost:3000" in _parse_cors_origins()


def test_dev_respects_configured_values_verbatim(monkeypatch):
    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:9999")
    assert _parse_cors_origins() == ["http://localhost:9999"]
