"""C09 — the in-pod chain: runtime-proxy → ingress → engine, as processes.

The k8s topology (dual-model-pools.yaml / inference-replicas.yaml): the
mTLS-capable ``runtime-proxy`` sidecar is the pod's declared ingress on
9090 and forwards ONLY ``/invoke`` and ``/healthz`` to the Aivo ingress on
``127.0.0.1:8080``, whose readiness it inherits. The raw vLLM routes are
refused by the proxy (404) and refused at start by ``config_issues`` in the
production posture. Real processes on loopback, no network beyond it.
"""

from __future__ import annotations

import importlib
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
for extra in (HERE, HERE.parents[1] / "infra" / "runtime-proxy"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))
import runtime_testkit as tk  # noqa: E402

AUTH = {tk.TOKEN_HEADER: tk.TOKEN}
SIGNER = {"AIVO_TRAINING_RECEIPT_KEY_V1": "chain-test-key"}


@pytest.fixture(scope="module")
def chain(tmp_path_factory):
    """FakeEngine + real ingress (live-verifying) + real proxy, all processes."""
    tmp = tmp_path_factory.mktemp("chain")
    run_dir = tmp / "run"
    run_dir.mkdir()
    (run_dir / "snapshot").mkdir()
    target = tk.release_target_document()
    target_path = tmp / "release-target.json"
    target_path.write_text(json.dumps(target))
    static_path = run_dir / "startup-static.json"
    static_path.write_text(json.dumps(tk.static_report_document(target, "replica-a")))
    engine_port, ingress_port, proxy_port = tk.free_port(), tk.free_port(), tk.free_port()
    engine = tk.spawn_fake_engine(engine_port, "aivo-tutor")
    ingress = tk.spawn_ingress(
        target_path,
        static_path,
        run_dir,
        port=ingress_port,
        engine_port=engine_port,
        replica="replica-a",
        env_extra=SIGNER,
    )
    draining = tmp / "draining"
    proxy = tk.spawn(
        [sys.executable, str(tk.PROXY)],
        tk.child_env(
            AIVO_UPSTREAM=f"http://127.0.0.1:{ingress_port}",
            AIVO_PROXY_PORT=str(proxy_port),
            AIVO_UPSTREAM_TOKEN=tk.TOKEN,
            AIVO_DRAINING_FILE=str(draining),
            AIVO_UPSTREAM_TIMEOUT_SECONDS="20",
        ),
    )
    assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{proxy_port}/live")[0] == 200, 20)
    yield {
        "proxy": f"http://127.0.0.1:{proxy_port}",
        "ingress": f"http://127.0.0.1:{ingress_port}",
        "draining": draining,
        "target": target,
    }
    for process in (proxy, ingress, engine):
        tk.stop(process)


def test_proxy_health_inherits_the_ingress_readiness(chain):
    proxy = chain["proxy"]
    assert tk.wait_until(lambda: tk.http(proxy + "/health")[0] == 200, 60), tk.http(
        chain["ingress"] + "/healthz", headers=AUTH
    )
    assert tk.http(proxy + "/live")[0] == 200


def test_gateway_paths_forward_and_raw_paths_are_refused(chain):
    proxy = chain["proxy"]
    assert tk.wait_until(lambda: tk.http(proxy + "/health")[0] == 200, 60)
    status, dto = tk.http(proxy + "/healthz", headers=AUTH)
    assert (
        status == 200 and dto["artifactDigest"] == tk.WEIGHTS and dto["readiness"]["ready"] is True
    )
    status, out = tk.http(
        proxy + "/invoke",
        "POST",
        {"prompt": "Explain fractions", "trafficDataClass": "synthetic"},
        headers={**AUTH, "x-aivo-request-id": "chain-1", "x-aivo-deadline-ms": "15000"},
    )
    assert status == 200 and out["artifactDigest"] == tk.WEIGHTS and out["modelId"] == "aivo-tutor"
    # the proxy injects the pod's own token only when the caller sent none
    status, out = tk.http(
        proxy + "/invoke", "POST", {"prompt": "x", "trafficDataClass": "synthetic"}
    )
    assert status == 200
    # a WRONG caller token is forwarded as-is and refused by the ingress
    assert tk.http(proxy + "/healthz", headers={tk.TOKEN_HEADER: "wrong"})[0] == 401
    for path in (
        "/v1/chat/completions",
        "/v1/completions",
        "/v1/models",
        "/version",
        "/ping",
        "/docs",
    ):
        assert tk.http(proxy + path, "POST", {"messages": []}, headers=AUTH)[0] == 404, path
        assert tk.http(proxy + path, headers=AUTH)[0] == 404, path


def test_draining_withdraws_the_proxy_and_the_forward(chain):
    proxy = chain["proxy"]
    assert tk.wait_until(lambda: tk.http(proxy + "/health")[0] == 200, 60)
    chain["draining"].touch()
    try:
        assert tk.http(proxy + "/health")[0] == 503
        status, out = tk.http(proxy + "/invoke", "POST", {"prompt": "x"}, headers=AUTH)
        assert status == 503 and out["error"] == "draining"
        assert tk.http(proxy + "/live")[0] == 200
    finally:
        chain["draining"].unlink()
    assert tk.wait_until(lambda: tk.http(proxy + "/health")[0] == 200, 20)


def _proxy_module(monkeypatch, **env: str):
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    sys.modules.pop("proxy", None)
    return importlib.import_module("proxy")


def test_proxy_defaults_are_the_ingress_contract(monkeypatch):
    monkeypatch.delenv("AIVO_UPSTREAM", raising=False)
    monkeypatch.delenv("AIVO_ALLOWED_PATHS", raising=False)
    mod = _proxy_module(monkeypatch)
    assert mod.UPSTREAM == "http://127.0.0.1:8080"
    assert mod.ALLOWED_PATHS == ("/invoke", "/healthz")
    assert mod.UPSTREAM_HEALTH_PATH == "/healthz"
    assert set(mod._FORWARD_HEADERS) >= {
        "x-aivo-runtime-token",
        "x-aivo-request-id",
        "x-aivo-deadline-ms",
    }
    assert mod.config_issues({}) == []
    sys.modules.pop("proxy", None)


def test_raw_paths_are_refused_at_start_unless_lab_opt_in(monkeypatch):
    mod = _proxy_module(monkeypatch)
    raw = {
        "AIVO_UPSTREAM": "http://127.0.0.1:8000",
        "AIVO_ALLOWED_PATHS": "/v1/chat/completions,/v1/completions",
    }
    issues = mod.config_issues(raw)
    assert any(i.startswith("raw-runtime-path-allowed:/v1/chat/completions") for i in issues)
    # the opt-in is refused in the production posture (the default)
    issues = mod.config_issues({**raw, "AIVO_PROXY_ALLOW_RAW_PATHS": "1"})
    assert any(i.startswith("raw-runtime-path-opt-in-refused-in-production") for i in issues)
    issues = mod.config_issues(
        {**raw, "AIVO_PROXY_ALLOW_RAW_PATHS": "1", "AIVO_PROXY_POSTURE": "production"}
    )
    assert any(i.startswith("raw-runtime-path-opt-in-refused-in-production") for i in issues)
    # a lab posture may opt in explicitly
    assert (
        mod.config_issues({**raw, "AIVO_PROXY_ALLOW_RAW_PATHS": "1", "AIVO_PROXY_POSTURE": "lab"})
        == []
    )
    assert mod.config_issues({"AIVO_ALLOWED_PATHS": "/invoke,/healthz"}) == []
    sys.modules.pop("proxy", None)


def test_proxy_self_check_refuses_the_pre_c09_raw_contract():
    import subprocess

    result = subprocess.run(
        [sys.executable, str(tk.PROXY), "--self-check"],
        env=tk.child_env(
            AIVO_UPSTREAM="http://127.0.0.1:8000",
            AIVO_ALLOWED_PATHS="/v1/chat/completions,/v1/completions",
        ),
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 2
    assert "raw-runtime-path-allowed" in result.stdout
    result = subprocess.run(
        [sys.executable, str(tk.PROXY), "--self-check"],
        env=tk.child_env(),
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 0 and json.loads(result.stdout)["selfCheck"] == "ok"
