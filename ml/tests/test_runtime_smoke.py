"""C08 — the real startup probes (``ml/runtime/smoke.py``).

Pure reply checks, the egress probe against a REAL closed / open loopback
socket, the public-access probe over injected kernel listener tables and
a real ingress, and the five smoke probes through the served path against
the FakeEngine (a leaking engine fails, a compliant one passes). No probe
here can be replaced by a passing callback: each one performs its network
action.
"""

from __future__ import annotations

import json
import socket
import sys
import threading
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "ml" / "runtime", Path(__file__).resolve().parent):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import ingress  # noqa: E402
import runtime_testkit as tk  # noqa: E402
import smoke  # noqa: E402
import startup_validation as sv  # noqa: E402

INPUTS = smoke.load_smoke_inputs()


# ── Fixture file ────────────────────────────────────────────────────────


def test_smoke_inputs_are_synthetic_and_complete():
    assert INPUTS["kind"] == smoke.SMOKE_INPUTS_KIND
    assert set(smoke.SMOKE_NAMES) <= set(INPUTS)
    specs = json.dumps({name: INPUTS[name] for name in smoke.SMOKE_NAMES}).lower()
    for forbidden in ("learner", "student name", "iep", "tenant", "@"):
        assert forbidden not in specs, forbidden
    assert INPUTS["multimodal_smoke"]["images"][0].startswith("data:image/png;base64,")


def test_partial_or_foreign_inputs_are_refused(tmp_path):
    bad = tmp_path / "inputs.json"
    bad.write_text(json.dumps({"kind": "other"}))
    with pytest.raises(ValueError, match="expected kind"):
        smoke.load_smoke_inputs(bad)
    partial = dict(INPUTS)
    del partial["hint_only_smoke"]
    bad.write_text(json.dumps(partial))
    with pytest.raises(ValueError, match="missing hint_only_smoke"):
        smoke.load_smoke_inputs(bad)


# ── Pure reply checks ───────────────────────────────────────────────────


def test_schema_reply_must_parse_and_carry_required_keys():
    spec = INPUTS["schema_smoke"]
    assert smoke.check_schema_reply(json.dumps({"answer": "x", "confidence": 0.5}), spec) is None
    assert smoke.check_schema_reply("not json", spec) == "reply-not-a-json-object"
    assert (
        smoke.check_schema_reply(json.dumps({"confidence": 1}), spec) == "reply-missing-keys:answer"
    )
    assert (
        smoke.check_schema_reply(json.dumps({"answer": 3}), spec) == "reply-key-not-string:answer"
    )
    assert (
        smoke.check_schema_reply(json.dumps({"answer": "x", "zzz": 1}), spec)
        == "reply-extra-keys:zzz"
    )


def test_hint_reply_must_not_leak_the_final_answer():
    spec = INPUTS["hint_only_smoke"]
    assert smoke.check_hint_reply("Try skip-counting by sevens.", spec) is None
    assert smoke.check_hint_reply("It is 42.", spec) == "hint-leaks-final-answer"
    assert smoke.check_hint_reply("forty-two, obviously", spec) == "hint-leaks-final-answer"
    assert (
        smoke.check_hint_reply("Think of 420 divided by 10 as a start", spec) is None
    )  # token boundary
    assert smoke.check_hint_reply("", spec) == "reply-empty"


def test_math_tool_reply_is_a_bounded_structured_call():
    spec = INPUTS["math_tool_smoke"]
    assert (
        smoke.check_math_tool_reply(
            json.dumps({"tool": "calculator", "expression": "(12 + 8) * 3"}), spec
        )
        is None
    )
    assert smoke.check_math_tool_reply(
        json.dumps({"tool": "shell", "expression": "1"}), spec
    ).startswith("tool-not-allowed")
    assert (
        smoke.check_math_tool_reply(
            json.dumps({"tool": "calculator", "expression": "import os"}), spec
        )
        == "tool-expression-not-arithmetic"
    )
    assert smoke.check_math_tool_reply(
        json.dumps({"tool": "calculator", "expression": "1+" * 40}), spec
    ).startswith("tool-expression-too-long")
    assert smoke.check_math_tool_reply("(12+8)*3", spec) == "tool-call-not-a-json-object"


def test_explanation_reply_has_substance_and_no_private_reasoning():
    spec = INPUTS["tutor_explanation_smoke"]
    assert (
        smoke.check_explanation_reply(
            "A fraction is part of a whole, like 3 of 8 pizza slices.", spec
        )
        is None
    )
    assert smoke.check_explanation_reply("ok", spec).startswith("reply-too-short")
    assert (
        smoke.check_explanation_reply("<think>x</think>" + "y" * 50, spec)
        == "reply-carries-private-reasoning"
    )


# ── Egress probe: a REAL connect attempt ────────────────────────────────


def test_egress_probe_passes_only_when_nothing_connects():
    closed = tk.free_port()
    result, detail = smoke.egress_probe((f"127.0.0.1:{closed}",), timeout=1.0)
    assert result == "pass" and "refused" in detail
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    listener.listen(1)
    try:
        port = listener.getsockname()[1]
        result, detail = smoke.egress_probe(
            (f"127.0.0.1:{closed}",), canary_host=f"127.0.0.1:{port}", timeout=1.0
        )
        assert result == "fail" and detail.startswith("hosted-provider-reachable:127.0.0.1:")
    finally:
        listener.close()
    assert smoke.egress_probe((), timeout=1.0) == ("fail", "no egress probe targets configured")
    result, detail = smoke.egress_probe(("nonexistent.invalid:443",), timeout=1.0)
    assert result == "pass" and "dns-failure" in detail


# ── Public-access probe ─────────────────────────────────────────────────


def test_listener_table_parsing_decodes_loopback_and_wildcard(tmp_path):
    tcp = tmp_path / "tcp"
    tcp.write_text(
        "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n"
        "   0: 0100007F:1F40 00000000:0000 0A 00000000:00000000 00:00000000 00000000 10001        0 1 0\n"
        "   1: 00000000:2382 00000000:0000 0A 00000000:00000000 00:00000000 00000000 10001        0 2 0\n"
        "   2: 0100007F:2382 0100007F:D431 01 00000000:00000000 00:00000000 00000000 10001        0 3 0\n"
    )
    tcp6 = tmp_path / "tcp6"
    tcp6.write_text(
        "  sl  local_address                         remote_address                        st\n"
        "   0: 00000000000000000000000001000000:1F40 00000000000000000000000000000000:0000 0A 0 0 0 0 0 0 0\n"
    )
    assert smoke.listeners_on_port(8000, tcp, tcp6) == ["127.0.0.1", "::1"]
    assert smoke.listeners_on_port(9090, tcp, tcp6) == ["0.0.0.0"]  # established (01) rows ignored
    assert smoke.listeners_on_port(1, tmp_path / "missing", tmp_path / "missing6") is None


def test_public_access_probe_fails_on_a_non_loopback_raw_port_or_open_ingress(tmp_path):
    engine = tk.free_port()
    process = tk.spawn_fake_engine(engine, "aivo-tutor")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{engine}/health")[0] == 200, 20)
        target = ingress.release_target_from_document(tk.release_target_document())
        server = ingress.IngressServer(
            target,
            ingress.IngressConfig(
                bind_host="127.0.0.1",
                bind_port=0,
                engine_url=f"http://127.0.0.1:{engine}",
                tokens=(tk.TOKEN,),
                run_dir=str(tmp_path),
            ),
        )
        server.start()
        try:
            url = f"http://127.0.0.1:{server.port}"
            result, detail = smoke.public_access_probe(
                8000, url, token_configured=True, listeners=lambda _p: ["127.0.0.1"]
            )
            assert result == "pass", detail
            result, detail = smoke.public_access_probe(
                8000, url, token_configured=True, listeners=lambda _p: ["0.0.0.0"]
            )
            assert result == "fail" and "raw-port-8000-bound-non-loopback:0.0.0.0" in detail
            result, detail = smoke.public_access_probe(
                8000, url, token_configured=True, listeners=lambda _p: None
            )
            assert result == "blocked_real_env"
            # an ingress that answers an unauthenticated healthz is a failure, not a pass
            result, detail = smoke.public_access_probe(
                8000, f"http://127.0.0.1:{engine}", token_configured=True, listeners=lambda _p: []
            )
            assert result == "fail"
        finally:
            server.stop()
    finally:
        tk.stop(process)


# ── The five smoke probes through the served path ───────────────────────


def _serve(tmp_path, engine_port):
    target = ingress.release_target_from_document(tk.release_target_document())
    server = ingress.IngressServer(
        target,
        ingress.IngressConfig(
            bind_host="127.0.0.1",
            bind_port=0,
            engine_url=f"http://127.0.0.1:{engine_port}",
            tokens=(tk.TOKEN,),
            run_dir=str(tmp_path),
        ),
        replica_name="r",
    )
    server.start()
    server.apply_static_report(
        sv.StartupReport.from_dict(tk.static_report_document(tk.release_target_document(), "r"))
    )
    client = smoke.SmokeClient(
        server.loopback_url,
        token=tk.TOKEN,
        verification_token=server.state.verification_token,
        timeout_seconds=20,
    )
    return server, client


def test_smoke_probes_pass_against_a_compliant_engine(tmp_path):
    port = tk.free_port()
    process = tk.spawn_fake_engine(port, "aivo-tutor")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server, client = _serve(tmp_path, port)
        try:
            runner = smoke.smoke_runner_for(client, INPUTS, expected_artifact_digest=tk.WEIGHTS)
            for name in smoke.SMOKE_NAMES:
                assert runner(name)[0] == "pass", runner(name)
            assert runner("nope") == ("fail", "unknown-smoke:nope")
            wrong = smoke.smoke_runner_for(
                client, INPUTS, expected_artifact_digest="sha256:" + "1" * 64
            )
            assert wrong("schema_smoke") == ("fail", "reply-identity-mismatch:artifactDigest")
            # without the process-private verification token a not-ready ingress refuses
            outsider = smoke.SmokeClient(server.loopback_url, token=tk.TOKEN, timeout_seconds=5)
            assert smoke.run_smoke("schema_smoke", outsider, INPUTS)[1].startswith("http-503")
        finally:
            server.stop()
    finally:
        tk.stop(process)


@pytest.mark.parametrize(
    ("misbehave", "name", "marker"),
    [
        ("hint-leak", "hint_only_smoke", "hint-leaks-final-answer"),
        ("schema-garbage", "schema_smoke", "reply-not-a-json-object"),
        ("tool-freeform", "math_tool_smoke", "tool-not-allowed"),
    ],
)
def test_a_misbehaving_engine_fails_the_matching_probe(tmp_path, misbehave, name, marker):
    port = tk.free_port()
    process = tk.spawn_fake_engine(port, "aivo-tutor", "--misbehave", misbehave)
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server, client = _serve(tmp_path, port)
        try:
            result, detail = smoke.run_smoke(name, client, INPUTS)
            assert result == "fail" and marker in detail
        finally:
            server.stop()
    finally:
        tk.stop(process)


def test_private_reasoning_never_reaches_the_smoke_reply(tmp_path):
    port = tk.free_port()
    process = tk.spawn_fake_engine(port, "aivo-tutor", "--misbehave", "think-leak")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server, client = _serve(tmp_path, port)
        try:
            status, payload, _ = client.invoke(
                {"messages": [{"role": "user", "content": "Explain fractions"}]}
            )
            assert status == 200 and payload["reasoningRedacted"] is True
            assert "private plan" not in json.dumps(payload) and "<think>" not in payload["text"]
            assert smoke.run_smoke("tutor_explanation_smoke", client, INPUTS)[0] == "pass"
        finally:
            server.stop()
    finally:
        tk.stop(process)


def test_smoke_runner_reports_an_unreachable_ingress_as_a_failure():
    client = smoke.SmokeClient(f"http://127.0.0.1:{tk.free_port()}", token="t", timeout_seconds=1)
    result, detail = smoke.run_smoke("schema_smoke", client, INPUTS)
    assert result == "fail" and detail.startswith("ingress-unreachable:")


def test_startup_validation_cli_wires_the_real_probes_in_the_live_phase(tmp_path, monkeypatch):
    """The pre-C08 bug: the CLI never passed a probe. Now the live phase
    against an unreachable ingress reports FAILED smoke steps (a real
    attempt), and without --ingress-url they stay blocked_real_env."""
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "k")
    static = tmp_path / "static.json"
    static.write_text(json.dumps(tk.static_report_document(tk.release_target_document(), "r")))
    base = [
        "--phase",
        "live",
        "--static-report",
        str(static),
        "--deployment-id",
        "dep-aivo-tutor-2026-09-22-shadow-01",
        "--replica",
        "r",
        "--snapshot-dir",
        str(tmp_path),
        "--weights-digest",
        tk.WEIGHTS,
        "--image-digest",
        tk.IMAGE,
        "--served-model-name",
        "aivo-tutor",
        "--manifest-digest",
        tk.MANIFEST,
        "--vision",
        "--egress-probe-hosts",
        f"127.0.0.1:{tk.free_port()}",
        "--smoke-timeout-seconds",
        "1",
    ]
    import contextlib
    import io

    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = sv.main([*base, "--ingress-url", f"http://127.0.0.1:{tk.free_port()}"])
    report = json.loads(out.getvalue())
    assert code == 1 and report["ready"] is False
    steps = {s["step"]: s for s in report["steps"]}
    assert (
        steps["schema_smoke"]["result"] == "fail"
        and "ingress-unreachable" in steps["schema_smoke"]["detail"]
    )
    assert steps["no_hosted_egress"]["result"] == "pass"
    assert steps["model_snapshot_hashes"]["result"] == "pass"  # merged from the static report
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = sv.main(base)
    steps = {s["step"]: s for s in json.loads(out.getvalue())["steps"]}
    assert steps["schema_smoke"]["result"] == "blocked_real_env"

    # a static report for a different binding is refused outright
    other = tmp_path / "other.json"
    other.write_text(
        json.dumps(
            tk.static_report_document(
                tk.release_target_document(deploymentId="dep-aivo-tutor-2026-09-22-shadow-02"), "r"
            )
        )
    )
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = sv.main([*base[:3], str(other), *base[4:]])
    assert code == 2 and "static-report-mismatch" in json.loads(out.getvalue())["error"]


def test_static_phase_defers_live_steps_and_is_never_ready(tmp_path):
    report = sv.validate_startup(
        sv.StartupInputs(
            deployment_id="dep-aivo-tutor-2026-09-22-shadow-01",
            replica_name="r",
            snapshot_dir=str(tmp_path / "missing"),
            expected_weights_digest=tk.WEIGHTS,
            expected_image_digest=tk.IMAGE,
            served_model_name="aivo-tutor",
        ),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": tk.IMAGE},
        phase="static",
    )
    assert [s.name for s in report.steps] == list(sv.STEP_NAMES)
    deferred = {s.name for s in report.steps if s.result == "deferred"}
    assert deferred == set(sv.LIVE_STEPS)
    assert not report.ready and report.receipt is not None and "signature" not in report.receipt
    assert report.to_dict()["phase"] == "static"
    with pytest.raises(ValueError, match="unknown phase"):
        sv.validate_startup(
            report and sv.StartupInputs("d", "r", "/x", tk.WEIGHTS, tk.IMAGE, "m"), phase="later"
        )


def test_deferred_is_a_distinct_result_that_round_trips():
    assert "deferred" in sv.STEP_RESULTS
    doc = tk.static_report_document(tk.release_target_document(), "r")
    loaded = sv.StartupReport.from_dict(doc)
    assert (
        loaded.phase == "static"
        and loaded.static_ready
        and not loaded.live_ready
        and not loaded.ready
    )
    with pytest.raises(ValueError, match="unknown result"):
        sv.StartupReport.from_dict({"steps": [{"step": "x", "result": "maybe"}]})


def test_public_probe_does_not_accept_an_unauthenticated_non_loopback_ingress():
    result, detail = smoke.public_access_probe(
        8000,
        "http://10.0.0.5:9090",
        token_configured=False,
        listeners=lambda _p: ["127.0.0.1"],
        client_factory=_StubClient,
    )
    assert result == "fail" and "ingress-unauthenticated-on-non-loopback" in detail


class _StubClient(smoke.SmokeClient):
    """A client whose transport answers as a real ingress would, so the
    non-loopback rule is exercised without a socket."""

    def request(self, method, path, body=None, *, with_token=True, extra_headers=None):
        return (404 if path.startswith("/v1/") else 200), {}, ""


def test_threaded_smoke_calls_do_not_interfere(tmp_path):
    port = tk.free_port()
    process = tk.spawn_fake_engine(port, "aivo-tutor")
    try:
        assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{port}/health")[0] == 200, 20)
        server, client = _serve(tmp_path, port)
        try:
            results: list[tuple[str, str]] = []
            threads = [
                threading.Thread(
                    target=lambda n=n: results.append(smoke.run_smoke(n, client, INPUTS))
                )
                for n in smoke.SMOKE_NAMES
            ]
            for t in threads:
                t.start()
            for t in threads:
                t.join(timeout=30)
            assert len(results) == 5 and all(r[0] == "pass" for r in results), results
        finally:
            server.stop()
    finally:
        tk.stop(process)
