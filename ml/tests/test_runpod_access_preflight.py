"""The provider access probe never mutates resources or exposes raw records."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import Mock

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "infra/runpod/scripts"))

import access_preflight as preflight  # noqa: E402
import video_acquire_session as video_session  # noqa: E402
from aivo_runpod.client import RunPodUnavailable  # noqa: E402
from aivo_runpod.restv2 import RunPodRestV2Client  # noqa: E402


def client():
    mock = Mock(spec=RunPodRestV2Client)
    mock.list_pods.return_value = [{"id": "pod", "env": {"SECRET": "must-not-appear"}}]
    mock.get_network_volume.return_value = {"id": "volume", "unexpected": "must-not-appear"}
    return mock


def test_read_access_is_not_write_permission_or_qualification():
    provider = client()
    result = preflight.check_access(provider, "volume")
    assert result["status"] == "READ_ACCESS_VERIFIED"
    assert result["resourceMutations"] is False
    assert result["qualificationMeasured"] is False
    assert result["writePermissionsVerified"] is False
    assert result["checks"] == {
        "pods.read": {"status": "ok", "count": 1},
        "snapshot-volume.read": {"status": "ok", "volumeId": "volume"},
    }
    assert "must-not-appear" not in json.dumps(result)
    assert [call[0] for call in provider.method_calls] == ["list_pods", "get_network_volume"]


@pytest.mark.parametrize("method", ["list_pods", "get_network_volume"])
def test_failure_is_explicit_and_never_echoes_provider_exception(method):
    provider = client()
    getattr(provider, method).side_effect = RunPodUnavailable("must-not-appear")
    result = preflight.check_access(provider, "volume")
    assert result["status"] == "BLOCKED_REAL_ENV" and result["issues"]
    assert "must-not-appear" not in json.dumps(result)


@pytest.mark.parametrize("volume", [None, {}, {"id": "another-volume"}])
def test_missing_or_mismatched_volume_is_not_success(volume):
    provider = client()
    provider.get_network_volume.return_value = volume
    assert preflight.check_access(provider, "volume")["status"] == "BLOCKED_REAL_ENV"


def test_invalid_volume_id_makes_no_provider_calls():
    provider = client()
    assert preflight.check_access(provider, "../secret")["issues"] == ["invalid-volume-id"]
    assert not provider.method_calls


@pytest.mark.parametrize("pods", [None, {}, [{}], ["unexpected"]])
def test_malformed_pod_list_is_not_success(pods):
    provider = client()
    provider.list_pods.return_value = pods
    assert preflight.check_access(provider, "volume")["status"] == "BLOCKED_REAL_ENV"


@pytest.mark.parametrize("available", [True, False])
def test_cli_pins_provider_and_writes_success_or_failure_report(
    available, monkeypatch, tmp_path, capsys
):
    provider = client()
    if not available:
        provider.list_pods.side_effect = RunPodUnavailable("must-not-appear")
    constructor = Mock(return_value=provider)
    monkeypatch.setattr(preflight, "RunPodRestV2Client", constructor)
    monkeypatch.setenv(preflight.KEY_ENV, "synthetic-key-not-for-use")
    monkeypatch.setenv("AIVO_RUNPOD_REST_BASE", "https://untrusted.invalid")
    out = tmp_path / "access.json"
    assert preflight.main(["--volume-id", "volume", "--out", str(out)]) == (0 if available else 2)
    constructor.assert_called_once_with(
        base_url="https://api.runpod.io/v2",
        environ={preflight.KEY_ENV: "synthetic-key-not-for-use"},
        timeout=20,
    )
    assert json.loads(out.read_text())["status"] == (
        "READ_ACCESS_VERIFIED" if available else "BLOCKED_REAL_ENV"
    )
    assert "synthetic-key-not-for-use" not in capsys.readouterr().out


def test_manual_workflow_exposes_only_the_runpod_key():
    workflow = yaml.load(
        (ROOT / ".github/workflows/model-runtime-qualification.yml").read_text(),
        Loader=yaml.BaseLoader,
    )
    assert workflow["on"]["workflow_dispatch"]["inputs"]["runpod_access_preflight"]["default"] == "false"
    job = workflow["jobs"]["runpod-access-preflight"]
    assert job["if"] == "github.event_name == 'workflow_dispatch' && inputs.runpod_access_preflight"
    assert job["permissions"] == {"contents": "read"}
    assert "env" not in job and "environment" not in job
    step = next(step for step in job["steps"] if "env" in step)
    assert step["env"] == {"AIVO_RUNPOD_API_KEY": "${{ secrets.AIVO_RUNPOD_API_KEY }}"}
    assert "access_preflight.py" in step["run"] and "--volume-id zwm555gmyp" in step["run"]
    assert job["steps"][-1]["if"] == "always()"
    serverless = next(step for step in job["steps"] if "serverless_access_preflight.py" in step.get("run", ""))
    assert serverless["env"] == {"AIVO_RUNPOD_API_KEY": "${{ secrets.AIVO_RUNPOD_API_KEY }}"}
    assert serverless["if"] == "${{ !cancelled() }}"
    assert "--data-center US-KS-2" in serverless["run"]
    assert job["steps"][-1]["with"]["path"] == "${{ runner.temp }}/runpod-access-preflight*.json"


def test_video_acquisition_prompts_without_persisting_or_forwarding_control_key(monkeypatch, capsys):
    policy = video_session.SigningPolicy.load()
    key_name = policy.keyrings["training-receipt"].active_env
    monkeypatch.delenv("HF_TOKEN", raising=False)
    monkeypatch.delenv(key_name, raising=False)
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "control-key-must-not-reach-acquisition")
    values = iter(("private-hf-token", "a" * 64))
    monkeypatch.setattr(video_session.getpass, "getpass", lambda _prompt: next(values))
    launched = Mock(return_value=7)
    monkeypatch.setattr(video_session.subprocess, "call", launched)
    assert video_session.main(["--", "--candidate", "candidate.json"]) == 7
    env = launched.call_args.kwargs["env"]
    assert env["HF_TOKEN"] == "private-hf-token" and env[key_name] == "a" * 64
    assert "AIVO_RUNPOD_API_KEY" not in env
    assert "HF_TOKEN" not in video_session.os.environ
    assert key_name not in video_session.os.environ
    assert "private-hf-token" not in capsys.readouterr().out


def test_video_acquisition_refuses_echoing_prompt_fallback(monkeypatch, capsys):
    import warnings

    monkeypatch.delenv("HF_TOKEN", raising=False)
    def no_terminal(_prompt):
        warnings.warn("credential-must-not-appear", video_session.getpass.GetPassWarning, stacklevel=2)
    monkeypatch.setattr(video_session.getpass, "getpass", no_terminal)
    launched = Mock()
    monkeypatch.setattr(video_session.subprocess, "call", launched)
    assert video_session.main(["--", "--candidate", "candidate.json"]) == 2
    launched.assert_not_called()
    assert "credential-must-not-appear" not in capsys.readouterr().err
