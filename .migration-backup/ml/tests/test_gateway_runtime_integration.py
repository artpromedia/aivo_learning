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


# ── The Hetzner → RunPod bridge probes (ml/runtime/bridge.py) ────────────


def test_bridge_helpers_refuse_path_secrets_and_plain_http_off_cluster():
    sys.path.insert(0, str(HERE.parents[0] / "runtime"))
    import bridge

    assert bridge.runpod_proxy_url("abc123") == "https://abc123-9090.proxy.runpod.net"
    with pytest.raises(ValueError, match="alphanumeric"):
        bridge.runpod_proxy_url("abc/../etc")
    assert bridge.endpoint_issues("https://abc-9090.proxy.runpod.net") == []
    assert bridge.endpoint_issues("http://a.aivo-model-serving.svc.cluster.local:9090") == []
    assert any(
        i.startswith("path-secret-refused")
        for i in bridge.endpoint_issues("https://x.proxy.runpod.net/t/secret")
    )
    assert any(
        i.startswith("https-required-off-cluster")
        for i in bridge.endpoint_issues("http://x.proxy.runpod.net")
    )
    assert any(
        i == "userinfo-refused" for i in bridge.endpoint_issues("https://u:p@x.proxy.runpod.net")
    )


def test_cluster_side_bridge_verification_against_the_real_ingress(chain):
    sys.path.insert(0, str(HERE.parents[0] / "runtime"))
    import bridge

    assert tk.wait_until(lambda: tk.http(chain["proxy"] + "/health")[0] == 200, 60)
    target = bridge.BridgeTarget(
        url=chain["ingress"],
        expected_artifact_digest=tk.WEIGHTS,
        expected_model_id="aivo-tutor",
        expected_model_version="1.0.0+test",
        expected_stage="shadow",
        token=tk.TOKEN,
    )
    record = bridge.verify_bridge(target)
    by_name = {c["check"]: c for c in record["checks"]}
    assert record["kind"] == "aivo.bridge-verification/1" and record["side"] == "cluster-side"
    assert record["status"] == "pass", record
    for name in (
        "dns-resolves",
        "tcp-connects",
        "ping-200",
        "healthz-without-token-refused",
        "healthz-with-token-200",
        "identity-matches",
        "raw-path-refused",
    ):
        assert by_name[name]["status"] == "pass", by_name[name]
    assert "tls-verifies" not in by_name  # plain http on loopback: nothing to verify
    assert tk.TOKEN not in json.dumps(record)  # names and statuses only

    wrong = bridge.verify_bridge(
        bridge.BridgeTarget(
            url=chain["ingress"], expected_artifact_digest="sha256:" + "9" * 64, token=tk.TOKEN
        )
    )
    assert wrong["status"] == "fail"
    assert {c["check"]: c["detail"] for c in wrong["checks"]}[
        "identity-matches"
    ] == "artifactDigest-mismatch"

    no_token = bridge.verify_bridge(
        bridge.BridgeTarget(url=chain["ingress"], expected_artifact_digest=tk.WEIGHTS)
    )
    assert (
        no_token["status"] == "fail"
    )  # the token-less healthz is refused, so the identity check cannot pass
    checks = {c["check"]: c for c in no_token["checks"]}
    assert checks["credential-present"]["status"] == "blocked_real_env"

    unreachable = bridge.verify_bridge(
        bridge.BridgeTarget(
            url=f"http://127.0.0.1:{tk.free_port()}", expected_artifact_digest=tk.WEIGHTS, token="t"
        )
    )
    assert unreachable["status"] == "blocked_real_env"
    assert {c["check"]: c["status"] for c in unreachable["checks"]}[
        "tcp-connects"
    ] == "blocked_real_env"


def test_pod_side_binding_record_uses_the_kernel_listener_tables(monkeypatch):
    sys.path.insert(0, str(HERE.parents[0] / "runtime"))
    import bridge
    import smoke

    tables = {9090: ["0.0.0.0"], 8000: ["127.0.0.1"]}
    monkeypatch.setattr(smoke, "listeners_on_port", lambda port, *a, **k: tables.get(port, []))
    record = bridge.pod_side_binding(9090, 8000)
    assert record["status"] == "pass" and record["side"] == "pod-side"
    tables[8000] = ["0.0.0.0"]
    assert bridge.pod_side_binding(9090, 8000)["status"] == "fail"
    tables[9090] = ["127.0.0.1"]
    assert bridge.pod_side_binding(9090, 8000, expect_public_ingress=True)["status"] == "fail"
    tables[8000] = ["127.0.0.1"]
    assert (
        bridge.pod_side_binding(8080, 8000, expect_public_ingress=False)["status"] == "fail"
    )  # nothing on 8080
    monkeypatch.setattr(smoke, "listeners_on_port", lambda *a, **k: None)
    assert bridge.pod_side_binding(9090, 8000)["status"] == "blocked_real_env"


def test_verify_bridge_cli_exit_codes(chain, tmp_path):
    import subprocess

    script = HERE.parents[1] / "infra" / "runpod" / "scripts" / "verify_bridge.py"
    env = tk.child_env(AIVO_BALANCER_UPSTREAM_TOKEN=tk.TOKEN)
    assert tk.wait_until(lambda: tk.http(chain["proxy"] + "/health")[0] == 200, 60)
    result = subprocess.run(
        [
            sys.executable,
            str(script),
            "--url",
            chain["ingress"],
            "--expected-artifact-digest",
            tk.WEIGHTS,
            "--expected-model-id",
            "aivo-tutor",
            "--out",
            str(tmp_path / "record.json"),
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    record = json.loads((tmp_path / "record.json").read_text())
    assert record["status"] == "pass" and record["tokenEnv"] == "AIVO_BALANCER_UPSTREAM_TOKEN"
    assert tk.TOKEN not in (tmp_path / "record.json").read_text()
    result = subprocess.run(
        [
            sys.executable,
            str(script),
            "--url",
            f"http://127.0.0.1:{tk.free_port()}",
            "--expected-artifact-digest",
            tk.WEIGHTS,
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert result.returncode == 2
    result = subprocess.run(
        [sys.executable, str(script), "--pod-side", "--ingress-port", "1", "--raw-port", "2"],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert result.returncode in (1, 2) and '"side": "pod-side"' in result.stdout
