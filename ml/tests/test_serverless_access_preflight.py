"""Serverless control-plane reads never invoke or mutate a worker."""

import io
import json
import sys
from pathlib import Path
from unittest.mock import Mock
from urllib.error import HTTPError, URLError

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "infra/runpod/scripts"))
import serverless_access_preflight as preflight

VOLUME = {"id": "volume", "dataCenter": "US-KS-2", "size": 750}
SECRET = "synthetic-secret-never-log"


def inventory(endpoints, *, more=False, cursor=None):
    return {
        "endpoints": endpoints,
        "pagination": {"hasNextPage": more, "nextCursor": cursor},
    }


def test_inventory_is_not_cache_or_activation_evidence(monkeypatch):
    read = Mock(side_effect=[inventory([{"id": "endpoint", "env": {"TOKEN": SECRET}}]), VOLUME])
    monkeypatch.setattr(preflight, "_read", read)
    report = preflight.check_access(SECRET, "volume", "US-KS-2")
    assert report["status"] == "READ_ACCESS_VERIFIED"
    assert report["checks"] == {
        "endpoints.read": {"status": "ok", "count": 1},
        "snapshot-volume.read": {"status": "ok", "volumeId": "volume",
                                 "dataCenterId": "US-KS-2", "sizeGB": 750},
    }
    for field in ("resourceMutations", "qualificationMeasured", "writePermissionsVerified",
                  "cacheBytesVerified", "shutdownVerified"):
        assert report[field] is False
    assert SECRET not in json.dumps(report)
    assert [call.args for call in read.call_args_list] == [
        ("/serverless", SECRET), ("/network-volumes/volume", SECRET),
    ]


@pytest.mark.parametrize("endpoints", [
    None, {}, inventory([{}]), inventory(["bad"]), inventory([{"id": "../bad"}]),
    {"endpoints": [], "pagination": {}},
    inventory([], more=True, cursor=None),
])
def test_invalid_inventory_blocks(monkeypatch, endpoints):
    monkeypatch.setattr(preflight, "_read", Mock(side_effect=[endpoints, VOLUME]))
    assert preflight.check_access(SECRET, "volume", "US-KS-2")["status"] == "BLOCKED_REAL_ENV"


@pytest.mark.parametrize("volume", [
    None, {}, {**VOLUME, "id": "other"}, {**VOLUME, "dataCenter": "EU-RO-1"},
    {**VOLUME, "size": True}, {**VOLUME, "size": 0}, {**VOLUME, "size": "750"},
])
def test_invalid_volume_blocks(monkeypatch, volume):
    monkeypatch.setattr(preflight, "_read", Mock(side_effect=[inventory([]), volume]))
    assert preflight.check_access(SECRET, "volume", "US-KS-2")["status"] == "BLOCKED_REAL_ENV"


@pytest.mark.parametrize("key,volume,dc", [
    ("", "volume", "US-KS-2"), ("key\ninjection", "volume", "US-KS-2"),
    (SECRET, "../volume", "US-KS-2"), (SECRET, "volume", "unknown"),
])
def test_invalid_inputs_make_no_requests(monkeypatch, key, volume, dc):
    read = Mock()
    monkeypatch.setattr(preflight, "_read", read)
    assert preflight.check_access(key, volume, dc)["status"] == "BLOCKED_REAL_ENV"
    read.assert_not_called()


@pytest.mark.parametrize("error", [
    HTTPError("https://example.invalid", 403, SECRET, {}, io.BytesIO(SECRET.encode())),
    URLError(SECRET), TimeoutError(SECRET), ValueError(SECRET),
])
def test_errors_are_explicit_redacted_and_other_read_still_runs(monkeypatch, error):
    read = Mock(side_effect=[error, VOLUME])
    monkeypatch.setattr(preflight, "_read", read)
    report = preflight.check_access(SECRET, "volume", "US-KS-2")
    assert report["status"] == "BLOCKED_REAL_ENV"
    assert report["checks"]["snapshot-volume.read"]["status"] == "ok"
    assert report["issues"] == ["endpoints.read:unavailable"]
    assert SECRET not in json.dumps(report)


@pytest.mark.parametrize("body,status,valid", [
    (b"[]", 200, True), (b"not-json", 200, False), (b"[]", 202, False),
    (b"x" * (preflight.MAX_RESPONSE_BYTES + 1), 200, False),
])
def test_transport_is_bounded_pinned_and_get_only(monkeypatch, body, status, valid):
    response = Mock(status=status)
    response.read.return_value = body
    opener = Mock()
    opener.open.return_value.__enter__ = Mock(return_value=response)
    opener.open.return_value.__exit__ = Mock(return_value=False)
    build = Mock(return_value=opener)
    monkeypatch.setattr(preflight, "build_opener", build)
    monkeypatch.setenv("AIVO_RUNPOD_REST_BASE", "https://untrusted.invalid")
    if valid:
        assert preflight._read("/serverless", SECRET) == []
    else:
        with pytest.raises(ValueError):
            preflight._read("/serverless", SECRET)
    request = opener.open.call_args.args[0]
    assert request.full_url == "https://api.runpod.io/v2/serverless"
    assert request.method == "GET" and request.data is None
    assert request.get_header("User-agent") == "aivo-runpod-serverless-preflight/1"
    assert request.get_header("Authorization") == f"Bearer {SECRET}"
    assert request.get_header("Accept") == "application/json"
    assert opener.open.call_args.kwargs == {"timeout": 20}
    handler = build.call_args.args[0]
    assert handler.redirect_request(None, None, 302, "", {}, "https://untrusted.invalid") is None


@pytest.mark.parametrize("available", [True, False])
def test_cli_persists_both_outcomes_without_secrets(monkeypatch, tmp_path, capsys, available):
    monkeypatch.setenv(preflight.KEY_ENV, SECRET if available else "")
    monkeypatch.setattr(preflight, "_read", Mock(side_effect=[inventory([]), VOLUME]))
    out = tmp_path / "report.json"
    assert preflight.main(["--volume-id", "volume", "--data-center", "US-KS-2",
                           "--out", str(out)]) == (0 if available else 2)
    assert json.loads(out.read_text())["status"] == (
        "READ_ACCESS_VERIFIED" if available else "BLOCKED_REAL_ENV"
    )
    assert SECRET not in capsys.readouterr().out


def test_paginated_inventory_is_complete_and_read_only(monkeypatch):
    read = Mock(
        side_effect=[
            inventory([{"id": "endpoint", "env": {"TOKEN": SECRET}}], more=True, cursor="page+2"),
            inventory([{"id": "endpoint-2"}]),
            VOLUME,
        ]
    )
    monkeypatch.setattr(preflight, "_read", read)

    report = preflight.check_access(SECRET, "volume", "US-KS-2")

    assert report["status"] == "READ_ACCESS_VERIFIED"
    assert report["checks"]["endpoints.read"]["count"] == 2
    assert SECRET not in json.dumps(report)
    assert [call.args for call in read.call_args_list] == [
        ("/serverless", SECRET), ("/serverless?cursor=page%2B2", SECRET),
        ("/network-volumes/volume", SECRET),
    ]


def test_repeated_inventory_cursor_blocks_without_looping(monkeypatch):
    page = inventory([], more=True, cursor="same")
    read = Mock(side_effect=[page, page, VOLUME])
    monkeypatch.setattr(preflight, "_read", read)

    report = preflight.check_access(SECRET, "volume", "US-KS-2")

    assert report["status"] == "BLOCKED_REAL_ENV"
    assert report["checks"]["endpoints.read"]["reason"] == "invalid-endpoint-pagination"
    assert report["checks"]["snapshot-volume.read"]["status"] == "ok"
    assert read.call_count == 3
