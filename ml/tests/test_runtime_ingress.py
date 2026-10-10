"""C08 — the authenticated bounded ingress in front of a loopback engine.

The REAL ``ml/runtime/ingress.py`` server against the FakeEngine
(``tests/fake_engine.py``, a stdlib stand-in for vLLM's OpenAI routes):
readiness is withheld until the static report proves the identity AND the
live phase passes through this very listener; a corrupted input, a wrong
architecture, a missing token or a failed probe keeps ``/healthz`` at 503;
token rotation, raw paths, deadlines and the bounded queue are exercised
over real HTTP on loopback. No GPU, no network beyond loopback.
"""

from __future__ import annotations

import json
import subprocess
import sys
import textwrap
import threading
import time
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "ml" / "runtime", Path(__file__).resolve().parent):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import ingress  # noqa: E402
import runtime_testkit as tk  # noqa: E402
import startup_validation as sv  # noqa: E402

SIGNER = {"AIVO_TRAINING_RECEIPT_KEY_V1": "ingress-test-key"}
AUTH = {tk.TOKEN_HEADER: tk.TOKEN}
SYNTHETIC = {"trafficDataClass": "synthetic"}


def _target(**overrides):
    return ingress.release_target_from_document(tk.release_target_document(**overrides))


def _static(target_doc, replica="replica-a", **kw):
    return sv.StartupReport.from_dict(tk.static_report_document(target_doc, replica, **kw))


@pytest.fixture(scope="module")
def engine():
    port = tk.free_port()
    process = tk.spawn_fake_engine(port, "aivo-tutor")
    assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
    yield port
    tk.stop(process)


def _server(engine_port, tmp_path, *, tokens=(tk.TOKEN,), target=None, **config):
    target = target or _target()
    server = ingress.IngressServer(
        target,
        ingress.IngressConfig(
            bind_host="127.0.0.1",
            bind_port=0,
            engine_url=f"http://127.0.0.1:{engine_port}",
            tokens=tokens,
            run_dir=str(tmp_path / "run"),
            **config,
        ),
        replica_name="replica-a",
    )
    server.start()
    return server


def _live(server, tmp_path, engine_port, **kw):
    (tmp_path / "snapshot").mkdir(exist_ok=True)
    return server.run_live_verification(
        snapshot_dir=str(tmp_path / "snapshot"),
        env=SIGNER,
        egress_hosts=(f"127.0.0.1:{tk.free_port()}",),
        **kw,
    )


def _url(server):
    return f"http://127.0.0.1:{server.port}"


def test_signal_safe_stop_set_from_a_signal_handler_never_deadlocks():
    trials = 1000
    runtime_dir = REPO_ROOT / "ml" / "runtime"
    script = textwrap.dedent(
        f"""
        import faulthandler
        import os
        import random
        import signal
        import sys
        import threading
        import time

        sys.path.insert(0, {str(runtime_dir)!r})
        from ingress import SignalSafeStop

        for _ in range({trials}):
            stop = SignalSafeStop()
            signal.signal(signal.SIGTERM, lambda _signum, _frame: stop.set())
            faulthandler.dump_traceback_later(5, exit=True)

            def send_sigterm():
                time.sleep(random.uniform(0.001, 0.02))
                os.kill(os.getpid(), signal.SIGTERM)

            threading.Thread(target=send_sigterm, daemon=True).start()
            while not stop.is_set():
                stop.wait(0)
            faulthandler.cancel_dump_traceback_later()
        """
    )
    result = subprocess.run(
        [sys.executable, "-c", script],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 0, result.stderr


def test_signal_safe_stop_wait_returns_on_set_and_times_out():
    stop = ingress.SignalSafeStop()
    started = time.monotonic()
    assert stop.wait(0.2) is False
    assert time.monotonic() - started >= 0.2

    def set_later():
        time.sleep(0.1)
        stop.set()

    setter = threading.Thread(target=set_later)
    setter.start()
    started = time.monotonic()
    assert stop.wait(5) is True
    assert time.monotonic() - started < 1
    setter.join(timeout=1)
    assert not setter.is_alive()


# ── Readiness is derived, never asserted ────────────────────────────────


def test_not_ready_until_static_identity_and_live_probes_pass(engine, tmp_path):
    server = _server(engine, tmp_path)
    try:
        # liveness is open; qualified readiness is not
        assert tk.http(_url(server) + "/ping")[0] == 200
        status, dto = tk.http(_url(server) + "/healthz", headers=AUTH)
        assert status == 503 and dto["readiness"] == {
            "static": False,
            "live": False,
            "ready": False,
        }
        assert (
            dto["artifactDigest"] is None and dto["bundleDigest"] is None
        )  # never echoed from env
        assert dto["loadedRuntime"]["servedModelName"] == "aivo-tutor"  # process state: /v1/models
        status, out = tk.http(_url(server) + "/invoke", "POST", {"prompt": "x"}, headers=AUTH)
        assert status == 503 and out["error"] == "not-ready"

        assert server.apply_static_report(_static(tk.release_target_document())) == []
        status, dto = tk.http(_url(server) + "/healthz", headers=AUTH)
        assert (
            status == 503
            and dto["readiness"]["static"] is True
            and dto["readiness"]["ready"] is False
        )
        assert dto["artifactDigest"] == tk.WEIGHTS  # the VERIFIED digest, from the report

        report = _live(server, tmp_path, engine)
        assert report.ready, report.blockers()
        status, dto = tk.http(_url(server) + "/healthz", headers=AUTH)
        assert status == 200 and dto["status"] == "ok" and dto["readiness"]["ready"] is True
        assert {c["step"] for c in dto["checks"]} == set(sv.STEP_NAMES)
        assert all(c["result"] in ("pass", "not_applicable") for c in dto["checks"])
        assert dto["limits"] == {"maxOutputTokens": 512, "maxPromptChars": 12288, "maxImages": 4}
        assert dto["modalities"] == ["text", "image"]
        assert (tmp_path / "run" / "ready").exists()
    finally:
        server.stop()


def test_invoke_returns_the_gateway_shape_with_verified_identity(engine, tmp_path):
    server = _server(engine, tmp_path)
    try:
        server.apply_static_report(_static(tk.release_target_document()))
        assert _live(server, tmp_path, engine).ready
        body = {
            "messages": [{"role": "user", "content": "Explain fractions with a pizza."}],
            **SYNTHETIC,
        }
        status, out = tk.http(
            _url(server) + "/invoke", "POST", body, headers={**AUTH, "x-aivo-request-id": "req-1"}
        )
        assert status == 200, out
        assert set(out) >= {
            "text",
            "modelId",
            "modelVersion",
            "artifactDigest",
            "bundleDigest",
            "deploymentId",
            "stage",
            "finishReason",
            "reasoningRedacted",
            "thinkingMode",
            "usage",
            "attribution",
        }
        assert out["artifactDigest"] == tk.WEIGHTS and out["bundleDigest"] is None
        assert out["modelId"] == "aivo-tutor" and out["stage"] == "shadow"
        assert out["thinkingMode"] == "non_thinking" and out["usage"]["outputTokens"] > 0
        assert "<think>" not in json.dumps(out)
        # a disallowed thinking ask on this pool is refused, not downgraded
        status, out = tk.http(
            _url(server) + "/invoke",
            "POST",
            {"prompt": "x", "runtimeOptions": {"thinking": "deep"}},
            headers=AUTH,
        )
        assert status == 422 and any("thinking-mode-unknown" in r for r in out["reasons"])
    finally:
        server.stop()


@pytest.mark.parametrize(
    ("failing", "step"),
    [
        (
            {"model_snapshot_hashes": "weights digest mismatch"},
            "model_snapshot_hashes",
        ),  # corrupted input
        ({"offline_load": "architecture not supported"}, "offline_load"),  # wrong architecture
        ({"safetensors": "tensor header out of bounds"}, "safetensors"),
    ],
)
def test_static_failures_withhold_readiness_and_identity(engine, tmp_path, failing, step):
    server = _server(engine, tmp_path)
    try:
        server.apply_static_report(_static(tk.release_target_document(), failing=failing))
        report = _live(server, tmp_path, engine)
        assert not report.ready and any(b.startswith(step + ":fail") for b in report.blockers())
        status, dto = tk.http(_url(server) + "/healthz", headers=AUTH)
        assert status == 503 and dto["readiness"]["ready"] is False
        if step == "model_snapshot_hashes":
            assert dto["artifactDigest"] is None  # an unverified snapshot names no artifact
        status, out = tk.http(_url(server) + "/invoke", "POST", {"prompt": "x"}, headers=AUTH)
        assert status == 503 and step in out["blockers"]
    finally:
        server.stop()


def test_static_report_for_another_binding_is_refused(engine, tmp_path):
    server = _server(engine, tmp_path)
    try:
        other = tk.release_target_document(digests={"weights": "sha256:" + "9" * 64})
        problems = server.apply_static_report(_static(other))
        assert "static-report-identity-mismatch:weightsDigest" in problems
        status, dto = tk.http(_url(server) + "/healthz", headers=AUTH)
        assert status == 503 and dto["artifactDigest"] is None
        assert any(
            c["step"] == "static_report_binding" and c["result"] == "fail" for c in dto["checks"]
        )
    finally:
        server.stop()


def test_a_failed_smoke_probe_keeps_readiness_false(tmp_path):
    port = tk.free_port()
    leaky = tk.spawn_fake_engine(port, "aivo-tutor", "--misbehave", "hint-leak")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server = _server(port, tmp_path)
        try:
            server.apply_static_report(_static(tk.release_target_document()))
            report = _live(server, tmp_path, port)
            hint = report.step("hint_only_smoke")
            assert (
                hint is not None
                and hint.result == "fail"
                and "hint-leaks-final-answer" in hint.detail
            )
            assert not report.ready
            assert tk.http(_url(server) + "/healthz", headers=AUTH)[0] == 503
        finally:
            server.stop()
    finally:
        tk.stop(leaky)


def test_engine_serving_the_wrong_model_is_never_ready(tmp_path):
    port = tk.free_port()
    wrong = tk.spawn_fake_engine(port, "aivo-tutor", "--misbehave", "wrong-model")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server = _server(port, tmp_path)
        try:
            server.apply_static_report(_static(tk.release_target_document()))
            report = _live(server, tmp_path, port)
            assert not report.ready  # every smoke fails: the engine 404s the served name
            status, dto = tk.http(_url(server) + "/healthz", headers=AUTH)
            assert status == 503 and dto["loadedRuntime"]["servedModelName"] is None
        finally:
            server.stop()
    finally:
        tk.stop(wrong)


# ── Auth: token, rotation, raw paths ────────────────────────────────────


def test_missing_or_wrong_token_is_refused_and_rotation_overlaps(engine, tmp_path):
    server = _server(engine, tmp_path, tokens=("current-token-value", "next-token-value"))
    try:
        assert tk.http(_url(server) + "/healthz")[0] == 401
        assert tk.http(_url(server) + "/healthz", headers={tk.TOKEN_HEADER: "wrong"})[0] == 401
        assert tk.http(_url(server) + "/invoke", "POST", {"prompt": "x"})[0] == 401
        for token in ("current-token-value", "next-token-value"):
            status, dto = tk.http(_url(server) + "/healthz", headers={tk.TOKEN_HEADER: token})
            assert status == 503 and dto["modelId"] == "aivo-tutor"  # authorized, not ready
        assert tk.http(_url(server) + "/ping")[0] == 200  # liveness stays open
    finally:
        server.stop()


def test_raw_engine_paths_are_never_exposed(engine, tmp_path):
    server = _server(engine, tmp_path)
    try:
        for path in (
            "/v1/models",
            "/v1/chat/completions",
            "/health",
            "/version",
            "/metrics",
            "/docs",
        ):
            assert tk.http(_url(server) + path, headers=AUTH)[0] == 404, path
            assert tk.http(_url(server) + path, "POST", {}, headers=AUTH)[0] == 404, path
    finally:
        server.stop()


def test_unauthenticated_start_is_refused_unless_loopback_opt_in(engine):
    with pytest.raises(ingress.ReleaseTargetError, match="ingress-auth-required"):
        ingress.IngressServer(
            _target(),
            ingress.IngressConfig(
                bind_host="127.0.0.1",
                bind_port=0,
                tokens=(),
                engine_url=f"http://127.0.0.1:{engine}",
            ),
        )
    issues = ingress.IngressConfig(
        bind_host="0.0.0.0", bind_port=9090, tokens=(), allow_unauthenticated_loopback=True
    ).issues()
    assert any(i.startswith("unauthenticated-bind-not-loopback") for i in issues)
    assert (
        ingress.IngressConfig(
            bind_host="127.0.0.1", bind_port=8080, tokens=(), allow_unauthenticated_loopback=True
        ).issues()
        == []
    )
    assert any(
        i.startswith("tls-partial-config")
        for i in ingress.IngressConfig(tokens=("t",), tls_cert_file="/c").issues()
    )
    assert any(
        i.startswith("engine-not-loopback")
        for i in ingress.IngressConfig(tokens=("t",), engine_url="http://vllm:8000").issues()
    )


def test_unresolved_secret_reference_is_refused_not_used_as_a_token():
    with pytest.raises(ingress.ReleaseTargetError, match="ingress-auth-unresolved-secret-ref"):
        ingress.resolve_tokens(
            {"AIVO_RUNTIME_INGRESS_TOKEN": "{{ RUNPOD_SECRET_ingress }}"},
            "AIVO_RUNTIME_INGRESS_TOKEN",
        )
    assert ingress.resolve_tokens({"T": "a, b"}, "T") == ("a", "b")
    assert ingress.resolve_tokens({}, "T") == ()


# ── Bounds: deadline, queue, body ───────────────────────────────────────


def test_deadline_header_bounds_the_engine_call(tmp_path):
    port = tk.free_port()
    slow = tk.spawn_fake_engine(port, "aivo-tutor", "--delay", "2")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server = _server(
            port, tmp_path, max_concurrency=1, max_queue_depth=1, max_queue_wait_seconds=0.2
        )
        try:
            server.apply_static_report(_static(tk.release_target_document()))
            with server.state.lock:
                server.state.ready = (
                    True  # readiness bookkeeping is covered above; this pins the bounds
                )
            started = time.monotonic()
            status, out = tk.http(
                _url(server) + "/invoke",
                "POST",
                {"prompt": "x"},
                headers={**AUTH, "x-aivo-deadline-ms": "300"},
            )
            assert status == 504 and out["error"] == "deadline-exceeded"
            assert time.monotonic() - started < 2.0
            # bounded queue: one in flight + one queued; the third is refused honestly
            results = []
            threads = [
                threading.Thread(
                    target=lambda: results.append(
                        tk.http(_url(server) + "/invoke", "POST", {"prompt": "x"}, headers=AUTH)[0]
                    )
                )
                for _ in range(2)
            ]
            for t in threads:
                t.start()
            time.sleep(0.3)
            status, out = tk.http(_url(server) + "/invoke", "POST", {"prompt": "x"}, headers=AUTH)
            assert status == 503 and out["error"] in ("queue-full", "queue-wait")
            for t in threads:
                t.join(timeout=30)
            assert all(code in (200, 503) for code in results)
        finally:
            server.stop()
    finally:
        tk.stop(slow)


def test_body_size_backstop_and_invalid_json(engine, tmp_path):
    server = _server(engine, tmp_path, max_body_bytes=256)
    try:
        with server.state.lock:
            server.state.ready = True
        status, out = tk.http(_url(server) + "/invoke", "POST", {"prompt": "x" * 400}, headers=AUTH)
        assert status == 413 and out["error"] == "body-size"
        import urllib.request

        request = urllib.request.Request(
            _url(server) + "/invoke",
            data=b"{not json",
            method="POST",
            headers={**AUTH, "content-type": "application/json"},
        )
        try:
            urllib.request.urlopen(request, timeout=5)
        except urllib.error.HTTPError as error:
            assert error.code == 400
    finally:
        server.stop()


# ── The release-target contract ─────────────────────────────────────────


def test_release_target_refuses_unknown_missing_and_placeholder_fields():
    with pytest.raises(ingress.ReleaseTargetError, match="unknown-fields:extra"):
        ingress.release_target_from_document({**tk.release_target_document(), "extra": 1})
    doc = tk.release_target_document()
    del doc["endpoint"]
    with pytest.raises(ingress.ReleaseTargetError, match="missing-fields:endpoint"):
        ingress.release_target_from_document(doc)
    with pytest.raises(ingress.ReleaseTargetError, match=r"digests\.weights:placeholder"):
        ingress.release_target_from_document(
            tk.release_target_document(digests={"weights": "sha256:" + "0" * 64})
        )
    with pytest.raises(ingress.ReleaseTargetError, match="deploymentId:placeholder"):
        ingress.release_target_from_document(
            tk.release_target_document(deploymentId="dep-aivo-tutor-PLACEHOLDER-shadow")
        )
    with pytest.raises(
        ingress.ReleaseTargetError, match=r"endpoint\.authRef:unresolved-placeholder"
    ):
        ingress.release_target_from_document(
            tk.release_target_document(endpoint={"authRef": "<set-me:token>"})
        )
    with pytest.raises(ingress.ReleaseTargetError, match=r"bounds\.AIVO_MAX_OUTPUT_TOKENS:missing"):
        doc = tk.release_target_document()
        del doc["bounds"]["AIVO_MAX_OUTPUT_TOKENS"]
        ingress.release_target_from_document(doc)
    with pytest.raises(ingress.ReleaseTargetError, match="stage:unknown"):
        ingress.release_target_from_document(tk.release_target_document(stage="prod"))


def test_explicit_flags_are_equivalent_to_the_document():
    doc = tk.release_target_document()
    argv = [
        "--image-repository",
        doc["image"]["repository"],
        "--image-digest",
        doc["image"]["digest"],
        "--model-id",
        doc["modelId"],
        "--model-version",
        doc["modelVersion"],
        "--weights-digest",
        doc["digests"]["weights"],
        "--tokenizer-digest",
        doc["digests"]["tokenizer"],
        "--manifest-digest",
        doc["digests"]["manifest"],
        "--snapshot-path",
        doc["snapshotPath"],
        "--stage",
        doc["stage"],
        "--pool",
        doc["pool"],
        "--gpu-profile",
        doc["gpu"]["profile"],
        "--data-center-id",
        doc["gpu"]["dataCenterId"],
        "--ingress-port",
        "9090",
        "--auth-ref",
        doc["endpoint"]["authRef"],
        "--source-sha",
        doc["sourceSha"],
        "--deployment-id",
        doc["deploymentId"],
        "--storage-binding",
        json.dumps(doc["storageBindings"][0]),
    ]
    for key, value in doc["bounds"].items():
        argv += ["--bound", f"{key}={value}"]
    parser = ingress.build_parser()
    from_flags = ingress.release_target_from_args(parser.parse_args(argv))
    assert from_flags == ingress.release_target_from_document(doc)
    assert from_flags.to_document() == doc
    with pytest.raises(
        ingress.ReleaseTargetError, match="release-target-and-explicit-flags-both-given"
    ):
        ingress.release_target_from_args(
            parser.parse_args(["--release-target", "/x.json", "--model-id", "m"])
        )
    with pytest.raises(ingress.ReleaseTargetError, match="release-target-missing"):
        ingress.release_target_from_args(parser.parse_args([]))
