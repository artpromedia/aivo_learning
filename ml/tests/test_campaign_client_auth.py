"""CC-05 — the training runner presents a projected workload assertion to
model-serving-svc (`campaign.run` scope) and never logs a credential."""

from __future__ import annotations

import io
import json
import logging
import sys
import urllib.request
from pathlib import Path

import pytest

from aivo_ml.campaign import CampaignClient, WorkloadTokenUnavailable, main

# ``main()`` builds its artifact store from ``aivo_runpod.storage`` (lazily, at
# the call), the way the runner image ships it; the ml suite reaches that
# package the same way the upload suites do — by path, never by install.
REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
if str(INFRA) not in sys.path:
    sys.path.insert(0, str(INFRA))

TOKEN = "eyJhbGciOiJSUzI1NiJ9.eyJhdWQiOlsibW9kZWwtc2VydmluZzpjYW1wYWlnbi5ydW4iXX0.c2ln"


class _Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _capture_urlopen(monkeypatch):
    seen: list[urllib.request.Request] = []

    def fake_urlopen(request, timeout=None):
        seen.append(request)
        return _Response(json.dumps({"claimed": False}).encode("utf-8"))

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    return seen


def test_projected_token_is_sent_as_bearer_and_reread_per_call(monkeypatch, tmp_path):
    path = tmp_path / "token"
    path.write_text(TOKEN + "\n", encoding="utf-8")
    seen = _capture_urlopen(monkeypatch)
    client = CampaignClient(
        base_url="http://svc/api/model-serving",
        runner_token="legacy-runner-secret",
        runner_id="runner-1",
        workload_token_file=str(path),
    )
    assert client.claim() is None
    assert seen[0].get_header("Authorization") == f"Bearer {TOKEN}"
    assert seen[0].get_header("X-runner-token") is None  # static secret not sent alongside
    path.write_text(TOKEN + "rotated", encoding="utf-8")  # kubelet rotated the file
    client.heartbeat("camp-1")
    assert seen[1].get_header("Authorization") == f"Bearer {TOKEN}rotated"


def test_without_a_token_file_the_legacy_runner_token_is_used(monkeypatch):
    seen = _capture_urlopen(monkeypatch)
    client = CampaignClient(
        base_url="http://svc", runner_token="legacy-runner-secret", runner_id="r"
    )
    client.claim()
    assert seen[0].get_header("X-runner-token") == "legacy-runner-secret"
    assert seen[0].get_header("Authorization") is None


def test_configured_but_unreadable_token_file_fails_closed(monkeypatch, tmp_path):
    seen = _capture_urlopen(monkeypatch)
    client = CampaignClient(
        base_url="http://svc",
        runner_token="legacy-runner-secret",
        runner_id="r",
        workload_token_file=str(tmp_path / "absent"),
    )
    with pytest.raises(WorkloadTokenUnavailable):
        client.claim()
    assert seen == []  # no request, and no static fallback


def test_main_accepts_a_token_file_in_place_of_the_runner_token(monkeypatch, tmp_path, caplog):
    path = tmp_path / "token"
    path.write_text(TOKEN, encoding="utf-8")
    monkeypatch.delenv("AIVO_TRAINING_RUNNER_TOKEN", raising=False)
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(path))
    monkeypatch.setenv("AIVO_MODEL_PROGRAM_URL", "http://svc/api/model-serving")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_ID", "runner-main")
    # The runner refuses to start without its object-store bucket (the
    # pretrain-models upload is part of every completion); the store itself
    # is lazy — an idle queue never opens a connection, so no S3 is needed.
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_BUCKET", "aivo-training-test")
    seen = _capture_urlopen(monkeypatch)
    with caplog.at_level(logging.INFO):
        rc = main(["--once", f"--corpus-root={tmp_path}", f"--work-dir={tmp_path}"])
    assert rc == 0  # idle queue
    assert seen[0].get_header("Authorization") == f"Bearer {TOKEN}"
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert '"mode": "workload-identity"' in text
    assert TOKEN not in text


def test_main_requires_an_object_store_bucket(monkeypatch, tmp_path, capsys):
    path = tmp_path / "token"
    path.write_text(TOKEN, encoding="utf-8")
    monkeypatch.delenv("AIVO_TRAINING_RUNNER_TOKEN", raising=False)
    monkeypatch.delenv("AIVO_TRAINING_OBJECT_STORE_BUCKET", raising=False)
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(path))
    monkeypatch.setenv("AIVO_MODEL_PROGRAM_URL", "http://svc/api/model-serving")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_ID", "runner-main")
    seen = _capture_urlopen(monkeypatch)
    with pytest.raises(SystemExit) as exc:
        main(["--once", f"--corpus-root={tmp_path}", f"--work-dir={tmp_path}"])
    assert exc.value.code == 2
    assert "AIVO_TRAINING_OBJECT_STORE_BUCKET" in capsys.readouterr().err
    assert seen == []  # refused before any claim — nothing was started


def test_main_requires_some_credential(monkeypatch, tmp_path):
    monkeypatch.delenv("AIVO_TRAINING_RUNNER_TOKEN", raising=False)
    monkeypatch.delenv("AIVO_WORKLOAD_TOKEN_FILE", raising=False)
    monkeypatch.setenv("AIVO_MODEL_PROGRAM_URL", "http://svc")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_ID", "r")
    with pytest.raises(SystemExit):
        main(["--once", f"--corpus-root={tmp_path}", f"--work-dir={tmp_path}"])
