"""C08 — the supervised inference entrypoint (``ml/runtime/supervisor.py``).

The REAL supervisor CLI as a process (through ``tests/supervisor_driver.py``,
which replaces only the GPU-host seams: static preflight and the sealed-
cache verifier), launching the FakeEngine as the engine child and the real
ingress as the second child, live-verifying through the real listener:

  * success — both children up, readiness flips, ``/healthz`` 200 with the
    verified identity; SIGTERM drains in-flight work and exits 0 with no
    orphan;
  * engine startup timeout — exit 5, the engine child is gone;
  * child death — the engine exits after readiness; the supervisor stops
    the ingress and exits 7; no orphan pid;
  * SIGTERM while a request is in flight — the request completes (drained,
    not killed), then exit 0;
  * repeated start — a fresh pid file refuses a second supervisor (exit 6);
  * static preflight / cache-seal failures — exit 3 / 4 before ANY child
    starts.
"""

from __future__ import annotations

import contextlib
import json
import os
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import runtime_testkit as tk  # noqa: E402

DRIVER = HERE / "supervisor_driver.py"
FAKE = HERE / "fake_engine.py"
SIGNER = {"AIVO_TRAINING_RECEIPT_KEY_V1": "supervisor-test-key"}


class Run:
    """One supervisor process with its log captured as JSON lines."""

    def __init__(
        self,
        tmp_path: Path,
        mode: str = "ok",
        engine_flags: str = "",
        extra: list[str] | None = None,
        token: str | None = tk.TOKEN,
        target_overrides: dict | None = None,
    ):
        self.run_dir = tmp_path / "run"
        self.run_dir.mkdir(parents=True, exist_ok=True)
        (tmp_path / "snapshot").mkdir(exist_ok=True)
        self.target = tk.release_target_document(**(target_overrides or {}))
        self.target_path = tmp_path / "release-target.json"
        self.target_path.write_text(json.dumps(self.target))
        self.engine_port = tk.free_port()
        self.ingress_port = tk.free_port()
        self.log_path = tmp_path / "supervisor.log"
        self.log = self.log_path.open("wb")
        argv = [
            sys.executable,
            str(DRIVER),
            mode,
            "--",
            "--release-target",
            str(self.target_path),
            "--vllm-cmd",
            f"{sys.executable} {FAKE} {engine_flags}".strip(),
            "--vllm-port",
            str(self.engine_port),
            "--ingress-bind",
            f"127.0.0.1:{self.ingress_port}",
            "--replica",
            "replica-a",
            "--run-dir",
            str(self.run_dir),
            "--snapshot-dir",
            str(tmp_path / "snapshot"),
            "--snapshot-document",
            str(tmp_path / "snapshot.approved.json"),
            "--startup-deadline-seconds",
            "20",
            "--startup-poll-seconds",
            "0.2",
            "--ready-deadline-seconds",
            "30",
            "--live-retry-seconds",
            "1",
            "--drain-seconds",
            "15",
            "--child-stop-seconds",
            "5",
            "--egress-probe-hosts",
            f"127.0.0.1:{tk.free_port()}",
            *(extra or []),
        ]
        env = tk.child_env(**SIGNER, **({"AIVO_RUNTIME_INGRESS_TOKEN": token} if token else {}))
        self.process = subprocess.Popen(
            argv, env=env, stdin=subprocess.DEVNULL, stdout=self.log, stderr=subprocess.STDOUT
        )

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.ingress_port}"

    def events(self) -> list[dict]:
        self.log.flush()
        out = []
        for raw in self.log_path.read_text(errors="replace").splitlines():
            line = raw.strip()
            if line.startswith("{"):
                try:
                    out.append(json.loads(line))
                except ValueError:
                    continue
        return out

    def child_pids(self) -> dict[str, int]:
        pids = {}
        for event in self.events():
            if event.get("event") == "engine-started":
                pids["engine"] = int(event["pid"])
            if event.get("event") == "ingress-started":
                pids["ingress"] = int(event["pid"])
        return pids

    def healthz(self):
        return tk.http(self.url + "/healthz", headers={tk.TOKEN_HEADER: tk.TOKEN})

    def wait_ready(self, timeout: float = 60.0) -> bool:
        return tk.wait_until(lambda: self.healthz()[0] == 200, timeout)

    def wait_exit(self, timeout: float = 60.0) -> int:
        try:
            return self.process.wait(timeout=timeout)
        except subprocess.TimeoutExpired as exc:
            with contextlib.suppress(ProcessLookupError):
                self.process.send_signal(signal.SIGUSR1)
            deadline = time.monotonic() + 2.0
            while time.monotonic() < deadline:
                self.log.flush()
                lines = self.log_path.read_text(errors="replace").splitlines()
                if any("Current thread" in line for line in lines):
                    break
                if self.process.poll() is not None:
                    break
                time.sleep(0.05)
            if self.process.poll() is None:
                self.process.kill()
            self.process.wait(timeout=5)
            self.log.flush()
            tail = "\n".join(self.log_path.read_text(errors="replace").splitlines()[-80:])
            raise AssertionError(
                f"supervisor did not exit within {timeout}s; supervisor.log tail:\n{tail}"
            ) from exc

    def close(self) -> None:
        if self.process.poll() is None:
            self.process.kill()
            self.process.wait(timeout=10)
        for pid in self.child_pids().values():
            if tk.pid_alive(pid):
                with contextlib.suppress(OSError):
                    os.kill(pid, signal.SIGKILL)
        self.log.close()


@pytest.fixture()
def runner(tmp_path):
    runs: list[Run] = []

    def start(**kw) -> Run:
        run = Run(tmp_path, **kw)
        runs.append(run)
        return run

    yield start
    for run in runs:
        run.close()


def _no_orphans(run: Run) -> None:
    pids = run.child_pids()
    assert pids, run.events()
    for name, pid in pids.items():
        gone = tk.wait_until(lambda pid=pid: not tk.pid_alive(pid), 10)
        assert gone, f"{name} pid {pid} still alive"


def test_success_ready_then_sigterm_drains_and_exits_zero(runner):
    run = runner()
    assert run.wait_ready(), run.events()
    status, dto = run.healthz()
    assert (
        status == 200 and dto["artifactDigest"] == tk.WEIGHTS and dto["readiness"]["ready"] is True
    )
    assert dto["deploymentId"] == run.target["deploymentId"] and dto["stage"] == "shadow"
    assert (run.run_dir / "ready").exists() and (run.run_dir / "supervisor.pid").exists()
    static = json.loads((run.run_dir / "startup-static.json").read_text())
    assert static["phase"] == "static" and static["staticReady"] is True
    live = json.loads((run.run_dir / "startup-report.json").read_text())
    assert live["phase"] == "live" and live["ready"] is True
    assert {"engine", "ingress"} == set(run.child_pids())
    # a served request through the whole chain
    status, out = tk.http(
        run.url + "/invoke",
        "POST",
        {"prompt": "Explain fractions", "trafficDataClass": "synthetic"},
        headers={tk.TOKEN_HEADER: tk.TOKEN},
    )
    assert status == 200 and out["artifactDigest"] == tk.WEIGHTS
    assert tk.wait_until(lambda: any(event.get("event") == "ready" for event in run.events()), 5), (
        run.events()
    )

    run.process.send_signal(signal.SIGTERM)
    assert run.wait_exit(40) == 0
    _no_orphans(run)
    assert not (run.run_dir / "supervisor.pid").exists() and not (run.run_dir / "ready").exists()
    events = [e["event"] for e in run.events()]
    assert "signal" in events and events.count("child-stopped") == 2


def test_engine_startup_timeout_exits_5_and_kills_the_engine(runner):
    run = runner(engine_flags="--never-healthy", extra=["--startup-deadline-seconds", "3"])
    assert run.wait_exit(40) == 5
    assert any(e.get("reason") == "engine-startup-deadline" for e in run.events()), run.events()
    _no_orphans(run)
    assert "ingress" not in run.child_pids()  # nothing after the engine ever started


@pytest.mark.parametrize(
    "model_id,pool", [("aivo-tutor", "default-tutoring"), ("aivo-reasoner", "advanced-reasoning")]
)
def test_serverless_health_waits_for_verified_runtime_and_stops_with_supervisor(
    runner, model_id, pool
):
    port = tk.free_port()
    run = runner(
        engine_flags="--health-after 2",
        extra=["--serverless-health-port", str(port)],
        target_overrides={"modelId": model_id, "pool": pool, "bounds": {"AIVO_POOL": pool}},
    )
    health_url = f"http://127.0.0.1:{port}"
    assert tk.wait_until(lambda: tk.http(health_url + "/ping")[0] == 204, 10), run.events()
    assert tk.http(health_url + "/invoke")[0] == 404
    assert tk.http(health_url + "/healthz")[0] == 404
    assert run.wait_ready(), run.events()
    assert tk.http(health_url + "/ping")[0] == 200
    assert tk.http(run.url + "/healthz")[0] == 401
    (run.run_dir / "draining").touch()
    assert tk.http(health_url + "/ping")[0] == 503
    run.process.send_signal(signal.SIGTERM)
    assert run.wait_exit(40) == 0
    _no_orphans(run)
    assert tk.http(health_url + "/ping")[0] == 0


@pytest.mark.parametrize(
    "overrides,issue",
    [
        ({"modelId": "aivo-reasoner"}, "dual-model-shadow-only"),
        ({"pool": "advanced-reasoning"}, "dual-model-shadow-only"),
        ({"modelId": "aivo-educore"}, "dual-model-shadow-only"),
        ({"stage": "production"}, "dual-model-shadow-only"),
        (
            {"modelId": "aivo-reasoner", "pool": "advanced-reasoning"},
            "runtime-pool-mismatch",
        ),
    ],
)
def test_serverless_health_refuses_mismatched_binding_before_starting(runner, overrides, issue):
    run = runner(
        extra=["--serverless-health-port", str(tk.free_port())],
        target_overrides=overrides,
    )
    assert run.wait_exit(10) == 2
    assert run.child_pids() == {}
    assert any(
        f"serverless-qualification:{issue}" in event.get("issues", []) for event in run.events()
    )


@pytest.mark.parametrize("port", ["8000", "0", "65536"])
def test_serverless_health_refuses_invalid_or_raw_engine_port(runner, port):
    run = runner(extra=["--vllm-port", "8000", "--serverless-health-port", port])
    assert run.wait_exit(10) == 2
    assert run.child_pids() == {}


def test_engine_death_after_ready_stops_the_ingress_and_exits_7(runner):
    run = runner(engine_flags="--exit-after 6")
    assert run.wait_ready(), run.events()
    assert run.wait_exit(60) == 7
    assert any(
        e.get("event") == "child-exited" and e.get("child") == "engine" for e in run.events()
    )
    _no_orphans(run)
    assert tk.http(run.url + "/ping")[0] == 0  # the ingress is gone too


def test_sigterm_with_a_request_in_flight_completes_it_before_exit(runner):
    run = runner(engine_flags="--delay 2")
    assert run.wait_ready(90), run.events()
    result: list[tuple[int, object]] = []

    def call() -> None:
        result.append(
            tk.http(
                run.url + "/invoke",
                "POST",
                {"prompt": "slow", "trafficDataClass": "synthetic"},
                headers={tk.TOKEN_HEADER: tk.TOKEN},
                timeout=30,
            )
        )

    thread = threading.Thread(target=call)
    thread.start()
    time.sleep(0.5)
    run.process.send_signal(signal.SIGTERM)
    thread.join(timeout=40)
    assert result and result[0][0] == 200, result  # drained, not killed
    assert run.wait_exit(40) == 0
    _no_orphans(run)
    # after the signal the ingress withdrew admission (the draining file) before stopping
    assert any(e.get("event") == "signal" for e in run.events())


def test_repeated_start_is_refused_while_the_pid_file_is_fresh(runner, tmp_path):
    run_dir = tmp_path / "run"
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "supervisor.pid").write_text(
        json.dumps({"pid": os.getpid(), "startedAt": time.time()})
    )
    run = runner()
    assert run.wait_exit(30) == 6
    assert any("supervisor-already-running" in str(e.get("reason", "")) for e in run.events())
    assert run.child_pids() == {}


def test_static_preflight_failure_exits_3_before_anything_starts(runner):
    run = runner(mode="static-fail")
    assert run.wait_exit(30) == 3
    assert run.child_pids() == {}
    assert (
        tk.http(run.url + "/ping")[0] == 0
        and tk.http(f"http://127.0.0.1:{run.engine_port}/health")[0] == 0
    )
    static = json.loads((run.run_dir / "startup-static.json").read_text())
    assert static["staticReady"] is False
    assert not (run.run_dir / "supervisor.pid").exists()


def test_unsealed_cache_exits_4_before_the_engine_starts(runner):
    run = runner(mode="cache-fail")
    assert run.wait_exit(30) == 4
    assert run.child_pids() == {}
    assert any(
        e.get("event") == "cache-seal" and e.get("outcome") == "failed" for e in run.events()
    )


def test_missing_ingress_token_refuses_before_anything_starts(runner):
    run = runner(token=None)
    assert run.wait_exit(30) == 2
    assert any("ingress-auth-required" in json.dumps(e) for e in run.events())
    assert run.child_pids() == {}


def test_release_target_document_is_the_only_input(tmp_path):
    """No document, no start — and a document with an unknown field is
    refused before any process exists."""
    env = tk.child_env(**SIGNER, AIVO_RUNTIME_INGRESS_TOKEN=tk.TOKEN)
    result = subprocess.run(
        [sys.executable, "-m", "supervisor", "--run-dir", str(tmp_path)],
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 2 and "release-target-missing" in result.stderr
    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps({**tk.release_target_document(), "surprise": True}))
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "supervisor",
            "--release-target",
            str(bad),
            "--run-dir",
            str(tmp_path),
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 2 and "unknown-fields:surprise" in result.stderr


def test_sealed_cache_verifier_requires_read_only_bytes(tmp_path):
    for extra in (HERE.parents[0] / "runtime", HERE.parents[1] / "infra" / "runpod"):
        if str(extra) not in sys.path:
            sys.path.insert(0, str(extra))
    import ingress
    import startup_validation as sv
    import supervisor

    snapshot = tmp_path / "snap"
    snapshot.mkdir()
    report = sv.StartupReport.from_dict(
        tk.static_report_document(tk.release_target_document(), "r")
    )
    # the shared byte verifier refuses an unmanifested directory regardless of mode
    outcome, detail = supervisor.verify_sealed_cache(str(snapshot), tk.WEIGHTS, report)
    assert outcome == "failed" and "verify_cache_entry" in detail
    # a seal pin is honoured only through the C03 seal verifier (never assumed)
    outcome, detail = supervisor.verify_sealed_cache(
        str(snapshot), tk.WEIGHTS, report, seal_digest="sha256:" + "1" * 64
    )
    assert outcome == "failed"
    target = ingress.release_target_from_document(
        tk.release_target_document(
            storageBindings=[{"role": "model-cache", "sealDigest": "sha256:" + "2" * 64}]
        )
    )
    assert supervisor.seal_digest_from_target(target) == "sha256:" + "2" * 64
    # the seal check alone: writable → not sealed; frozen (0o555) → sealed
    assert supervisor._is_sealed(snapshot) == (False, "directory-writable")
    snapshot.chmod(0o555)
    try:
        assert supervisor._is_sealed(snapshot) == (True, "no-write-bits")
    finally:
        snapshot.chmod(0o755)
