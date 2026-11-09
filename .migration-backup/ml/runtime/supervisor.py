"""Supervised inference startup — the ONE signed entrypoint (C08).

``python3 -m supervisor --release-target /etc/aivo/release-target.json``
is the canonical inference image's CMD (docker/Dockerfile.ali-inference)
and the process contract a RunPod Pod runs. It replaces the print-and-exit
default: every input comes from the ``aivo.release-target/1`` document the
C01 compiler renders (:mod:`ingress.ReleaseTarget`; the environment may
only supply the secret VALUES the document references by name), and the
equivalent explicit flags exist for tests and rehearsal.

Order, each step fail-closed before the next starts anything:

  1. **static preflight** — ``startup_validation --phase static`` in
     process (binding pins, container identity, snapshot/weights bytes,
     offline load, tokenizer, posture, bundle). Not static-ready → exit 3,
     nothing started. The report is written to ``<run-dir>/
     startup-static.json`` for the ingress.
  2. **verified, sealed cache** — the snapshot is re-verified from bytes
     (``aivo_runpod.cache_sync.verify_sealed_cache`` when present, else
     ``verify_cache_entry``, else the static report's own hash step) and
     must be read-only. Not sealed → exit 4.
  3. **vLLM on loopback** — the hardened argv from ``vllm_config``
     (validated; a violation refuses), bound to ``127.0.0.1:<port>``, as a
     supervised child. ``--vllm-cmd`` makes the launcher injectable (the
     tests run a FakeEngine; a real Pod runs the vLLM entrypoint).
  4. **startup deadline** — ``/health`` + ``/v1/models`` listing the served
     name within ``--startup-deadline-seconds``; otherwise the child is
     terminated and the supervisor exits 5.
  5. **the authenticated ingress** — ``python3 -m ingress --live-verify``
     as a second child on the declared port (``0.0.0.0:<ingressPort>``
     with the token from ``endpoint.authRef`` on RunPod; ``127.0.0.1:8080``
     behind the mTLS proxy on k8s).
  6. **live verification** — the ingress runs the live phase (real smoke /
     egress / public-access probes) through its own listener and flips
     readiness (``<run-dir>/ready``) only when the merged report is ready.
     The supervisor reports it; a failed live phase keeps readiness
     withheld with the detail in ``/healthz`` (the ingress retries).
  7. **supervise** — children polled; one exiting → the other is
     terminated, exit 7. SIGTERM/SIGINT → ``<run-dir>/draining`` is touched
     (admission stops, ``/healthz`` 503), in-flight work drains under a
     bound, children are stopped in order (ingress, then engine), exit 0.
     A fresh ``<run-dir>/supervisor.pid`` (live pid or recent mtime) refuses
     a repeated start (exit 6).

No Docker Compose, no privileges, no sidecars assumed: ``subprocess``,
``signal`` and ``threading`` only — what a RunPod container has.
"""

from __future__ import annotations

import argparse
import contextlib
import dataclasses
import json
import logging
import os
import shlex
import signal
import stat
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from runtime import ingress, smoke, startup_validation as sv, vllm_config
    from runtime.serverless_health import WorkerHealth
else:
    import ingress
    import smoke
    import startup_validation as sv
    import vllm_config
    from serverless_health import WorkerHealth

logger = logging.getLogger("aivo-runtime-supervisor")

EXIT_OK = 0
EXIT_USAGE = 2
EXIT_PREFLIGHT_FAILED = 3
EXIT_CACHE_NOT_SEALED = 4
EXIT_ENGINE_STARTUP = 5
EXIT_ALREADY_RUNNING = 6
EXIT_CHILD_DIED = 7

PID_FILE = "supervisor.pid"
RELEASE_TARGET_FILE = "release-target.json"
DEFAULT_ENGINE_COMMAND = "python3 -m vllm.entrypoints.openai.api_server"


class SupervisorRefused(Exception):
    def __init__(self, code: int, reason: str):
        super().__init__(reason)
        self.code = code
        self.reason = reason


# ── Injectable seams (module-level so a test driver can replace them) ────


def static_preflight(inputs: sv.StartupInputs, env: dict[str, str]) -> sv.StartupReport:
    """Step 1: the static phase of the startup gate, in process."""
    return sv.validate_startup(inputs, env=env, phase="static")


SEAL_DIGEST_KEYS: tuple[str, ...] = ("sealDigest", "sealedManifestDigest", "cacheSealDigest")


def seal_digest_from_target(target: ingress.ReleaseTarget) -> str:
    """The C03 cache-seal pin, when the release target's storage bindings
    carry one (``storageBindings[].sealDigest``); empty otherwise."""
    for binding in target.storage_bindings:
        for key in SEAL_DIGEST_KEYS:
            value = binding.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    return ""


def verify_sealed_cache(
    snapshot_dir: str,
    expected_weights_digest: str,
    static_report: sv.StartupReport,
    *,
    seal_digest: str = "",
) -> tuple[str, str]:
    """Step 2: ``("ok"|"failed"|"blocked_real_env", detail)``. The bytes are
    re-verified by the shared verifier (``verify_cache_entry`` against the
    weights pin; the C03 seal manifest as well when a seal pin is known)
    and the directory must be sealed (no write bits, or a write refused by
    the mount)."""
    outcome, detail = _verify_cache_bytes(snapshot_dir, expected_weights_digest, static_report)
    if outcome != "ok":
        return outcome, detail
    if seal_digest:
        outcome, seal_detail = _verify_seal_manifest(snapshot_dir, seal_digest)
        if outcome != "ok":
            return outcome, seal_detail
        detail = f"{detail}; {seal_detail}"
    sealed, why = _is_sealed(Path(snapshot_dir))
    if not sealed:
        return "failed", f"cache-not-sealed:{why}"
    return "ok", f"{detail}; sealed:{why}"


def _cache_sync_module() -> Any:
    try:
        from aivo_runpod import cache_sync
    except ImportError:
        return None
    return cache_sync


def _verify_cache_bytes(
    snapshot_dir: str, expected: str, static_report: sv.StartupReport
) -> tuple[str, str]:
    cache_sync = _cache_sync_module()
    verifier: Callable[..., Any] | None = (
        getattr(cache_sync, "verify_cache_entry", None) if cache_sync is not None else None
    )
    if verifier is not None:
        try:
            result = verifier(Path(snapshot_dir), expected)
        except ImportError as exc:
            return "blocked_real_env", f"cache-verifier-unavailable:{type(exc).__name__}"
        return _cache_result(result, "verify_cache_entry")
    step = static_report.step("model_snapshot_hashes")
    if step is not None and step.result == "pass":
        return "ok", "static report model_snapshot_hashes"
    return "failed", "no cache verifier and the static hash step did not pass"


def _verify_seal_manifest(snapshot_dir: str, seal_digest: str) -> tuple[str, str]:
    cache_sync = _cache_sync_module()
    verifier: Callable[..., Any] | None = (
        getattr(cache_sync, "verify_sealed_cache", None) if cache_sync is not None else None
    )
    if verifier is None:
        return (
            "failed",
            "seal-verifier-unavailable: a seal pin was given but "
            "aivo_runpod.cache_sync.verify_sealed_cache is not importable",
        )
    return _cache_result(verifier(Path(snapshot_dir), seal_digest), "verify_sealed_cache")


def _cache_result(result: Any, verifier: str) -> tuple[str, str]:
    if isinstance(result, dict):
        outcome = str(result.get("outcome", "failed"))
        if outcome == "ok":
            return "ok", f"{verifier}: weights digest verified from bytes"
        issues = result.get("issues") or []
        return ("blocked_real_env" if outcome == "blocked_real_env" else "failed"), (
            f"{verifier}: " + "; ".join(str(i) for i in issues[:4])
        )
    return "failed", f"{verifier}: unexpected result shape"


def _is_sealed(directory: Path) -> tuple[bool, str]:
    try:
        mode = stat.S_IMODE(directory.stat().st_mode)
    except OSError as exc:
        return False, f"stat:{type(exc).__name__}"
    if mode & 0o222 == 0:
        return True, "no-write-bits"
    probe = directory / ".aivo-seal-probe"
    try:
        with probe.open("xb"):
            pass
    except PermissionError:
        return True, "write-refused"
    except OSError as exc:
        if getattr(exc, "errno", None) in (30,):  # EROFS
            return True, "read-only-mount"
        return True, f"write-refused:{type(exc).__name__}"
    with contextlib.suppress(OSError):
        probe.unlink()
    return False, "directory-writable"


# ── Children ─────────────────────────────────────────────────────────────


class Child:
    def __init__(self, name: str, argv: list[str], env: dict[str, str]) -> None:
        self.name = name
        self.argv = argv
        self.process = subprocess.Popen(  # noqa: S603 — argv is composed here from validated config, never a shell
            argv, env=env, stdin=subprocess.DEVNULL
        )

    @property
    def pid(self) -> int:
        return self.process.pid

    def alive(self) -> bool:
        return self.process.poll() is None

    def stop(self, grace_seconds: float) -> int | None:
        """SIGTERM, wait, SIGKILL. Returns the exit code."""
        if self.process.poll() is not None:
            return self.process.returncode
        try:
            self.process.terminate()
        except OSError:
            return self.process.poll()
        try:
            return self.process.wait(timeout=grace_seconds)
        except subprocess.TimeoutExpired:
            with contextlib.suppress(OSError):
                self.process.kill()
            try:
                return self.process.wait(timeout=5.0)
            except subprocess.TimeoutExpired:
                return None


# ── The supervisor ───────────────────────────────────────────────────────


class Supervisor:
    def __init__(
        self, target: ingress.ReleaseTarget, args: argparse.Namespace, env: dict[str, str]
    ):
        self.target = target
        self.args = args
        self.env = env
        self.run_dir = Path(args.run_dir)
        self.replica = args.replica or env.get("AIVO_REPLICA_NAME", "") or os.uname().nodename
        self.children: list[Child] = []
        self._stop = ingress.SignalSafeStop()
        self._signal: int | None = None
        self.worker_health: WorkerHealth | None = None

    def worker_health_status(self) -> int:
        if self._stop.is_set() or self._path(ingress.DRAINING_FILE).exists():
            return 503
        if any(not child.alive() for child in self.children):
            return 503
        if len(self.children) != 2 or not self._path(ingress.READY_FILE).exists():
            return 204
        status, dto, _detail = self.ingress_client().request("GET", "/healthz")
        readiness = dto.get("readiness") if isinstance(dto, dict) else None
        return (
            200
            if status == 200
            and isinstance(dto, dict)
            and isinstance(readiness, dict)
            and readiness.get("ready") is True
            and dto.get("artifactDigest") == self.target.weights_digest
            else 503
        )

    # ── files ─────────────────────────────────────────────────────────

    def _path(self, name: str) -> Path:
        return self.run_dir / name

    def _write_json(self, name: str, document: dict[str, Any]) -> Path:
        path = self._path(name)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        return path

    # ── step 0: single instance ───────────────────────────────────────

    def acquire_lock(self) -> None:
        pid_file = self._path(PID_FILE)
        if pid_file.exists():
            try:
                recorded = json.loads(pid_file.read_text(encoding="utf-8"))
                pid = int(recorded.get("pid", 0))
            except (OSError, ValueError):
                pid = 0
            alive = False
            if pid > 0 and pid != os.getpid():
                try:
                    os.kill(pid, 0)
                    alive = True
                except ProcessLookupError:
                    alive = False
                except PermissionError:
                    alive = True
            fresh = time.time() - pid_file.stat().st_mtime < self.args.lock_fresh_seconds
            if alive or fresh:
                raise SupervisorRefused(
                    EXIT_ALREADY_RUNNING,
                    f"supervisor-already-running:pid-file-fresh:{'alive' if alive else 'recent'}",
                )
        self._write_json(
            PID_FILE,
            {
                "pid": os.getpid(),
                "startedAt": time.time(),
                "deploymentId": self.target.deployment_id,
            },
        )

    def release_lock(self) -> None:
        for name in (PID_FILE, ingress.READY_FILE, ingress.DRAINING_FILE):
            with contextlib.suppress(OSError):
                self._path(name).unlink()

    # ── step 1: static preflight ──────────────────────────────────────

    def preflight(self) -> sv.StartupReport:
        inputs = self.target.startup_inputs(
            replica_name=self.replica,
            snapshot_dir=self.args.snapshot_dir,
            snapshot_document_path=self.args.snapshot_document,
            bundle_dir=self.args.bundle_dir,
            revocation_list_path=self.args.revocation_list,
        )
        report = static_preflight(inputs, self.env)
        self._write_json(ingress.STATIC_REPORT_FILE, report.to_dict())
        logger.info(
            json.dumps(
                {
                    "event": "static-preflight",
                    "staticReady": report.static_ready,
                    "blockers": [
                        b.split(":", 2)[0] + ":" + b.split(":", 2)[1]
                        for b in report.blockers()
                        if b.split(":", 1)[0] in sv.STATIC_STEPS
                    ],
                }
            )
        )
        if not report.static_ready:
            raise SupervisorRefused(EXIT_PREFLIGHT_FAILED, "static-preflight-not-ready")
        return report

    # ── step 2: sealed cache ──────────────────────────────────────────

    def seal(self, static_report: sv.StartupReport) -> None:
        outcome, detail = verify_sealed_cache(
            self.args.snapshot_dir,
            self.target.weights_digest,
            static_report,
            seal_digest=self.args.seal_digest or seal_digest_from_target(self.target),
        )
        logger.info(json.dumps({"event": "cache-seal", "outcome": outcome, "detail": detail}))
        if outcome != "ok":
            raise SupervisorRefused(EXIT_CACHE_NOT_SEALED, f"cache-not-verified:{outcome}")

    # ── step 3: the engine ────────────────────────────────────────────

    def engine_config(self) -> vllm_config.VllmRuntimeConfig:
        config = self.target.vllm_runtime_config(self.args.snapshot_dir, port=self.args.vllm_port)
        if self.args.dtype:
            config = dataclasses.replace(config, dtype=self.args.dtype)
        issues = vllm_config.validate_runtime_config(config, self.env)
        if issues:
            raise SupervisorRefused(EXIT_USAGE, "vllm-config-refused:" + ";".join(issues[:5]))
        return config

    def start_engine(self, config: vllm_config.VllmRuntimeConfig) -> Child:
        launcher = shlex.split(self.args.vllm_cmd or DEFAULT_ENGINE_COMMAND)
        argv = [*launcher, *config.to_args()]
        env = {**self.env, **config.to_env(), "AIVO_RUNTIME_IMAGE_DIGEST": self.target.image_digest}
        child = Child("engine", argv, env)
        self.children.append(child)
        logger.info(json.dumps({"event": "engine-started", "pid": child.pid, "port": config.port}))
        return child

    def wait_engine(self, child: Child) -> None:
        client = smoke.SmokeClient(self.engine_url, timeout_seconds=5.0)
        deadline = time.monotonic() + self.args.startup_deadline_seconds
        while not self._stop.is_set():
            if not child.alive():
                raise SupervisorRefused(
                    EXIT_ENGINE_STARTUP, f"engine-exited-before-healthy:{child.process.returncode}"
                )
            status, _payload, _detail = client.request("GET", "/health", with_token=False)
            if 200 <= status < 300:
                status, models, _detail = client.request("GET", "/v1/models", with_token=False)
                listed = (models or {}).get("data") if isinstance(models, dict) else None
                if status == 200 and any(
                    isinstance(m, dict) and m.get("id") == self.target.model_id
                    for m in listed or []
                ):
                    logger.info(
                        json.dumps(
                            {"event": "engine-healthy", "servedModelName": self.target.model_id}
                        )
                    )
                    return
            if time.monotonic() >= deadline:
                raise SupervisorRefused(EXIT_ENGINE_STARTUP, "engine-startup-deadline")
            self._stop.wait(min(2.0, max(0.1, self.args.startup_poll_seconds)))
        raise SupervisorRefused(EXIT_OK, "stopped-during-engine-startup")

    @property
    def engine_url(self) -> str:
        return f"http://127.0.0.1:{self.args.vllm_port}"

    # ── step 5: the ingress ───────────────────────────────────────────

    def start_ingress(self, static_path: Path, dtype: str) -> Child:
        target_path = self._write_json(RELEASE_TARGET_FILE, self.target.to_document())
        argv = [
            sys.executable,
            "-m",
            "ingress",
            "--release-target",
            str(target_path),
            "--bind",
            self.args.ingress_bind or f"0.0.0.0:{self.target.ingress_port}",
            "--engine-url",
            self.engine_url,
            "--replica",
            self.replica,
            "--run-dir",
            str(self.run_dir),
            "--snapshot-dir",
            self.args.snapshot_dir,
            "--snapshot-document",
            self.args.snapshot_document,
            "--bundle-dir",
            self.args.bundle_dir,
            "--revocation-list",
            self.args.revocation_list,
            "--live-verify",
            "--static-report",
            str(static_path),
            "--engine-wait-seconds",
            str(self.args.startup_deadline_seconds),
            "--live-retry-seconds",
            str(self.args.live_retry_seconds),
            "--egress-probe-hosts",
            self.args.egress_probe_hosts,
            "--canary-host",
            self.args.canary_host,
            "--smoke-inputs",
            self.args.smoke_inputs,
            "--smoke-timeout-seconds",
            str(self.args.smoke_timeout_seconds),
            "--launched-dtype",
            dtype,
        ]
        if self.args.auth_env:
            argv += ["--auth-env", self.args.auth_env]
        if self.args.allow_unauthenticated_loopback:
            argv.append("--allow-unauthenticated-loopback")
        for flag in ("--tls-cert-file", "--tls-key-file", "--tls-client-ca-file"):
            value = getattr(self.args, flag.lstrip("-").replace("-", "_"))
            if value:
                argv += [flag, value]
        env = dict(self.env)
        here = str(Path(__file__).resolve().parent)
        env["PYTHONPATH"] = here + (os.pathsep + env["PYTHONPATH"] if env.get("PYTHONPATH") else "")
        child = Child("ingress", argv, env)
        self.children.append(child)
        logger.info(json.dumps({"event": "ingress-started", "pid": child.pid}))
        return child

    def ingress_client(self) -> smoke.SmokeClient:
        bind = self.args.ingress_bind or f"0.0.0.0:{self.target.ingress_port}"
        host, _sep, port = bind.rpartition(":")
        host = "127.0.0.1" if host in ("", "0.0.0.0", "127.0.0.1") else host
        scheme = "https" if self.args.tls_cert_file else "http"
        tokens = ingress.resolve_tokens(self.env, self.args.auth_env or self.target.auth_ref)
        return smoke.SmokeClient(
            f"{scheme}://{host}:{port}",
            token=tokens[0] if tokens else "",
            timeout_seconds=5.0,
            ca_file=self.args.tls_cert_file or None,
        )

    def wait_ingress_live(self, child: Child) -> None:
        client = self.ingress_client()
        deadline = time.monotonic() + 60.0
        while not self._stop.is_set():
            if not child.alive():
                raise SupervisorRefused(
                    EXIT_CHILD_DIED, f"ingress-exited:{child.process.returncode}"
                )
            status, _payload, _detail = client.request("GET", "/ping", with_token=False)
            if status == 200:
                return
            if time.monotonic() >= deadline:
                raise SupervisorRefused(EXIT_CHILD_DIED, "ingress-never-answered-ping")
            self._stop.wait(0.2)

    # ── step 7: supervise ─────────────────────────────────────────────

    def _on_signal(self, signum: int, _frame: Any) -> None:
        self._signal = signum
        self._stop.set()

    def supervise(self) -> int:
        ready_logged = False
        ready_deadline = time.monotonic() + self.args.ready_deadline_seconds
        while not self._stop.is_set():
            for child in self.children:
                if not child.alive():
                    logger.error(
                        json.dumps(
                            {
                                "event": "child-exited",
                                "child": child.name,
                                "code": child.process.returncode,
                            }
                        )
                    )
                    self.shutdown(drain=False)
                    return EXIT_CHILD_DIED
            if not ready_logged:
                if self._path(ingress.READY_FILE).exists():
                    ready_logged = True
                    logger.info(
                        json.dumps({"event": "ready", "deploymentId": self.target.deployment_id})
                    )
                elif time.monotonic() >= ready_deadline:
                    ready_logged = True
                    logger.error(
                        json.dumps(
                            {
                                "event": "not-ready-after-deadline",
                                "seconds": self.args.ready_deadline_seconds,
                                "hint": "GET /healthz (with the token) carries the failing checks; the ingress keeps retrying",
                            }
                        )
                    )
            self._stop.wait(0.5)
        logger.info(json.dumps({"event": "signal", "signal": self._signal}))
        self.shutdown(drain=True)
        return EXIT_OK

    def shutdown(self, *, drain: bool) -> None:
        """Withdraw admission, drain in-flight work under a bound, stop the
        children in order (ingress first, then the engine), never leave one
        behind."""
        try:
            self.run_dir.mkdir(parents=True, exist_ok=True)
            self._path(ingress.DRAINING_FILE).touch()
        except OSError:
            pass
        if drain:
            self._drain()
        for child in [c for c in self.children if c.name == "ingress"] + [
            c for c in self.children if c.name != "ingress"
        ]:
            code = child.stop(self.args.child_stop_seconds)
            logger.info(json.dumps({"event": "child-stopped", "child": child.name, "code": code}))
        self.release_lock()

    def _drain(self) -> None:
        deadline = time.monotonic() + self.args.drain_seconds
        try:
            client = self.ingress_client()
        except ingress.ReleaseTargetError:
            return
        while time.monotonic() < deadline:
            status, payload, _detail = client.request("GET", "/healthz")
            inflight = payload.get("inflight") if isinstance(payload, dict) else None
            if status == 0 or not isinstance(inflight, int) or inflight <= 0:
                return
            time.sleep(0.2)
        logger.info(json.dumps({"event": "drain-deadline", "seconds": self.args.drain_seconds}))

    # ── run ───────────────────────────────────────────────────────────

    def run(self) -> int:
        signal.signal(signal.SIGTERM, self._on_signal)
        signal.signal(signal.SIGINT, self._on_signal)
        try:
            self.acquire_lock()
        except SupervisorRefused as exc:
            logger.error(json.dumps({"event": "refusing-to-start", "reason": exc.reason}))
            return exc.code
        try:
            if self.args.serverless_health_port is not None:
                # A persisted ready marker cannot attest a new worker.
                for name in (ingress.READY_FILE, ingress.DRAINING_FILE):
                    self._path(name).unlink(missing_ok=True)
                try:
                    self.worker_health = WorkerHealth(
                        self.args.serverless_health_port, self.worker_health_status
                    )
                except OSError as exc:
                    raise SupervisorRefused(
                        EXIT_USAGE, f"serverless-health-bind:{type(exc).__name__}"
                    ) from exc
                self.worker_health.start()
            static_report = self.preflight()
            self.seal(static_report)
            config = self.engine_config()
            engine = self.start_engine(config)
            self.wait_engine(engine)
            ingress_child = self.start_ingress(self._path(ingress.STATIC_REPORT_FILE), config.dtype)
            self.wait_ingress_live(ingress_child)
            return self.supervise()
        except SupervisorRefused as exc:
            logger.error(
                json.dumps({"event": "refusing-to-start", "reason": exc.reason, "exit": exc.code})
            )
            self.shutdown(drain=False)
            return exc.code
        finally:
            if self.worker_health is not None:
                self.worker_health.close()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ingress.add_release_target_arguments(parser)
    parser.add_argument(
        "--vllm-cmd",
        default="",
        help=f"engine launcher (default: {DEFAULT_ENGINE_COMMAND!r}); the hardened argv is appended",
    )
    parser.add_argument("--vllm-port", type=int, default=8000, help="loopback engine port")
    parser.add_argument(
        "--serverless-health-port",
        type=int,
        default=None,
        help="opt-in tutor qualification: separate RunPod /ping (204 initializing, 200 verified)",
    )
    parser.add_argument("--dtype", default="", help="override the engine dtype (default bfloat16)")
    parser.add_argument(
        "--ingress-bind",
        default="",
        help="HOST:PORT for the ingress (default 0.0.0.0:<endpoint.ingressPort>)",
    )
    parser.add_argument("--replica", default="")
    parser.add_argument("--run-dir", default=ingress.DEFAULT_RUN_DIR)
    parser.add_argument("--snapshot-dir", default="/models/current")
    parser.add_argument("--snapshot-document", default="/etc/aivo/snapshot.approved.json")
    parser.add_argument("--bundle-dir", default="")
    parser.add_argument("--revocation-list", default="")
    parser.add_argument(
        "--seal-digest",
        default="",
        help="C03 cache-seal pin (default: storageBindings[].sealDigest in the release target)",
    )
    parser.add_argument(
        "--auth-env",
        default="",
        help="NAME of the env var holding the ingress token(s); default endpoint.authRef",
    )
    parser.add_argument("--allow-unauthenticated-loopback", action="store_true")
    parser.add_argument("--tls-cert-file", default="")
    parser.add_argument("--tls-key-file", default="")
    parser.add_argument("--tls-client-ca-file", default="")
    parser.add_argument("--startup-deadline-seconds", type=float, default=900.0)
    parser.add_argument("--startup-poll-seconds", type=float, default=2.0)
    parser.add_argument("--ready-deadline-seconds", type=float, default=600.0)
    parser.add_argument("--live-retry-seconds", type=float, default=60.0)
    parser.add_argument("--drain-seconds", type=float, default=30.0)
    parser.add_argument("--child-stop-seconds", type=float, default=15.0)
    parser.add_argument("--lock-fresh-seconds", type=float, default=120.0)
    parser.add_argument("--egress-probe-hosts", default=",".join(smoke.DEFAULT_EGRESS_PROBE_HOSTS))
    parser.add_argument("--canary-host", default="")
    parser.add_argument("--smoke-inputs", default="")
    parser.add_argument("--smoke-timeout-seconds", type=float, default=60.0)
    return parser


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = build_parser().parse_args(argv)
    env = dict(os.environ)
    try:
        target = ingress.release_target_from_args(args)
        # The ingress refuses these too; refusing HERE means nothing starts.
        tokens = ingress.resolve_tokens(env, args.auth_env or target.auth_ref)
        bind = args.ingress_bind or f"0.0.0.0:{target.ingress_port}"
        host = bind.rpartition(":")[0] or "0.0.0.0"
        if args.serverless_health_port is not None:
            port = args.serverless_health_port
            if not 1024 <= port <= 65535 or port in (int(bind.rpartition(":")[2]), args.vllm_port):
                raise ingress.ReleaseTargetError(["serverless-health-port:invalid-or-conflicting"])
            if (target.model_id, target.pool) not in (
                ("aivo-tutor", "default-tutoring"),
                ("aivo-reasoner", "advanced-reasoning"),
            ) or target.stage != "shadow":
                raise ingress.ReleaseTargetError(
                    ["serverless-qualification:dual-model-shadow-only"]
                )
            if target.bounds.get("AIVO_POOL") != target.pool:
                raise ingress.ReleaseTargetError(["serverless-qualification:runtime-pool-mismatch"])
            if env.get("PORT", str(target.ingress_port)) != str(target.ingress_port):
                raise ingress.ReleaseTargetError(["serverless-PORT:release-target-mismatch"])
            if env.get("PORT_HEALTH", str(port)) != str(port):
                raise ingress.ReleaseTargetError(["serverless-PORT_HEALTH:listener-mismatch"])
            if env.get("HEALTH_CHECK_PATH", "/ping") != "/ping":
                raise ingress.ReleaseTargetError(["serverless-health-path:must-be-ping"])
            if args.allow_unauthenticated_loopback or not tokens:
                raise ingress.ReleaseTargetError(["serverless-ingress-token:required"])
        if (
            not tokens
            and not args.tls_client_ca_file
            and not (args.allow_unauthenticated_loopback and host in ingress.LOOPBACK_HOSTS)
        ):
            raise ingress.ReleaseTargetError(
                [f"ingress-auth-required: {args.auth_env or target.auth_ref} resolves no token"]
            )
    except ingress.ReleaseTargetError as exc:
        logger.error(json.dumps({"event": "refusing-to-start", "issues": exc.issues}))
        return EXIT_USAGE
    return Supervisor(target, args, env).run()


if __name__ == "__main__":
    sys.exit(main())
