"""RunPod deployment CLI (Prompt 03 WS1; CC-03 adds ``verify`` / ``sync``).

plan / create / inspect / update / drain / terminate / verify / sync over a
typed deployment config.

  * ``plan``   — pure dry run (validate + render); never touches the network.
  * ``verify`` — render + validate one template or ``--all`` of them, check
    the cross-deployment identity invariants and (optionally) diff the
    rendered digests against ``--expected-digests``; ``--write-digests``
    regenerates that record. Never touches the network.
  * ``sync``   — diff DESIRED (rendered) vs ACTUAL (control plane, by
    idempotency key). Without ``--execute`` it is a pure diff. With
    ``--execute`` it is REFUSED unless execute-mode validation is clean
    (pinned, non-placeholder digests; approved registry; snapshot object
    key; principal + secrets consistent) AND ``AIVO_RUNPOD_API_KEY`` is
    present; then it creates the Pod when absent and is a no-op when in
    sync. Run it twice: one Pod.
  * ``create`` enforces the cost ceiling and replica cap before any
    control-plane call and is idempotent by the config's idempotency key.

Without AIVO_RUNPOD_API_KEY every real operation reports blocked_real_env
(exit 2) with the exact operator command — never a silent skip, never
invented evidence. ``--fake`` drives the same lifecycle against the
in-memory control plane (CI and rehearsals). A template carrying a secret
VALUE, an unknown key or a malformed field is refused at load (exit 1).

Receipts are PRIVATE Pod evidence and never live in the repository tree:
they go to ``--receipts-dir`` or ``$AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts``
(either must be OUTSIDE the repository, else exit 4); a network-free
operation (plan, verify, sync without --execute, anything --fake) without
one uses a temporary directory; a real control-plane operation without one
is refused (exit 4). Output and receipts carry only the allowlist
projection of a Pod record — never its id, address or ports.

Usage:
  python3 infra/runpod/scripts/deploy.py plan      --config <deployment.json>
  python3 infra/runpod/scripts/deploy.py verify    --config <deployment.json> | --all
                                                    [--expected-digests FILE] [--write-digests FILE]
  python3 infra/runpod/scripts/deploy.py sync      --config <deployment.json> [--execute] [--fake]
  python3 infra/runpod/scripts/deploy.py supervisor run --state-dir <state-dir> --budget-ledger <ledger.json>
      (P09: RESIDENT, on a separate operator host/process; it must acknowledge a create first)
  python3 infra/runpod/scripts/deploy.py create    --config <deployment.json> [--fake]
                                                    --state-dir <state-dir> --budget-ledger <ledger.json>
  python3 infra/runpod/scripts/deploy.py inspect   --config <deployment.json> --pod-id <id> [--fake]
  python3 infra/runpod/scripts/deploy.py drain     --config <deployment.json> --pod-id <id> [--fake]
                                                    --balancer-urls <url,url> --state-dir <dir> [--cancel-after-wait] [--delete-after-stop]
  python3 infra/runpod/scripts/deploy.py terminate --config <deployment.json> --pod-id <id> [--fake]
  python3 infra/runpod/scripts/deploy.py watchdog  start|tick|resume|run --config <deployment.json> --state-dir <dir> [--pod-id <id>] [--fake]
  python3 infra/runpod/scripts/deploy.py budget    reserve|status|release --budget-ledger <ledger.json> [--config …] [--aggregate-cap-usd N]
  python3 infra/runpod/scripts/deploy.py inventory [--check] [--write FILE]
  python3 infra/runpod/scripts/deploy.py compile   --config <deployment.json> --environment <staging|production>
                                                    [--image-evidence F] [--snapshot-document F] [--registry-readback F]
                                                    [--storage-observations F] [--gpu-observation F] [--deployable] [--out-dir DIR]
  python3 infra/runpod/scripts/deploy.py check-target (--config <deployment.json> | --all) [--allow-unpinned] [--deployable]
      (C01: pure lanes over infra/runpod/scripts/release_target.py — no network, no receipts, templates never edited)
      [--receipts-dir <outside-the-repo>]   # or export AIVO_PRIVATE_EVIDENCE_DIR=<outside-the-repo>

C04/P09: ``create`` / ``sync --execute`` REQUIRE a budget ledger and the
durable operation store (``--state-dir``) owned by a LIVE resident supervisor
(price check → storage verification → durable intent + reservation →
supervisor acknowledgment → ONE POST → reconciliation of any ambiguous
outcome → positive post-create observation → quarantine/settle). A watchdog
lease is recorded but never admits a create. SIGTERM/SIGINT during a create
or a ``sync --execute`` record the cancellation durably and exit 130; the
supervisor then reconciles and stops whatever the POST may have created.
``--fake`` runs the same path against the
in-memory plane with an inline REHEARSAL supervisor (never a real owner).
``update`` always refuses (no supported in-place mutation); ``drain`` runs
the application drain state machine against every balancer replica and
STOPS the Pod (never resumes).
"""

from __future__ import annotations

import argparse
import json
import os
import signal
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.budget import BudgetLedger, BudgetRefused
from aivo_runpod.client import FakeRunPodClient, RunPodClient, RunPodSdkClient
from aivo_runpod.config import DeploymentConfig
from aivo_runpod.drain import (
    AdmissionController,
    DrainPolicy,
    FakeAdmission,
    HttpBalancerAdmission,
)
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.operations import (
    CLOSED_STATES,
    OperationPolicy,
    OperationStore,
    operation_has_key,
)
from aivo_runpod.supervisor import Supervisor, SupervisorConflict
from aivo_runpod.sync import (
    ConfigLoadError,
    load_config_file,
    rendered_digest_record,
    sync_deployment,
    verify_configs,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
PRIVATE_EVIDENCE_ENV = "AIVO_PRIVATE_EVIDENCE_DIR"
RECEIPTS_SUBDIR = "runpod-receipts"
DEPLOYMENTS_DIR = Path(__file__).resolve().parents[1] / "deployments"
SCRIPTS_DIR = Path(__file__).resolve().parent
EXIT_REFUSED_RECEIPTS_DIR = 4


def real_client() -> RunPodClient:
    """The ONE real transport (REST v2, C01). Without it the retired SDK
    adapter stands in: every mutation then reports the retirement."""
    try:
        from aivo_runpod.restv2 import RunPodRestV2Client  # provided by C01

        return RunPodRestV2Client()
    except ImportError:
        return RunPodSdkClient()


def admission_from_args(balancer_urls: str | None, fake: bool) -> AdmissionController | None:
    """Every balancer replica named in ``--balancer-urls`` must acknowledge;
    ``--fake`` uses two in-memory balancer replicas."""
    if balancer_urls:
        urls = [u.strip() for u in balancer_urls.split(",") if u.strip()]
        return HttpBalancerAdmission(urls) if urls else None
    if fake:
        return FakeAdmission(replicas=2)
    return None


def drain_policy_from_args(args: argparse.Namespace) -> DrainPolicy:
    return DrainPolicy(
        max_inflight_wait_seconds=float(args.max_inflight_wait_seconds),
        poll_seconds=float(args.poll_seconds),
        cancel_after_wait=bool(args.cancel_after_wait),
        delete_after_stop=bool(args.delete_after_stop),
    )


class _CancellationOnSigterm:
    """A dispatch job cancelled mid-create (CI cancel → SIGTERM) raises
    KeyboardInterrupt inside the executor, which records the cancellation
    in the durable operation before the process exits; the supervisor then
    reconciles and stops whatever the POST may have created. Signals are
    only installable from the main thread; elsewhere this is a no-op."""

    def __enter__(self) -> None:
        self._previous: Any = None
        try:
            self._previous = signal.signal(signal.SIGTERM, self._raise)
        except ValueError:  # not the main thread
            self._previous = None

    @staticmethod
    def _raise(signum: int, _frame: Any) -> None:
        raise KeyboardInterrupt(f"signal {signum}")

    def __exit__(self, *_exc: object) -> None:
        if self._previous is not None:
            signal.signal(signal.SIGTERM, self._previous)


def _load_script(name: str):  # a sibling operator script, loaded by path
    """Load a sibling script module by PATH so a same-named third-party
    package (``watchdog`` on PyPI) can never shadow it."""
    import importlib.util

    path = SCRIPTS_DIR / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"aivo_runpod_scripts_{name}", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _inside_repo(path: Path) -> bool:
    try:
        path.expanduser().resolve().relative_to(REPO_ROOT.resolve())
    except ValueError:
        return False
    return True


def resolve_receipts_dir(
    operation: str,
    explicit: str | None,
    execute: bool,
    fake: bool,
    environ: dict[str, str] | None = None,
) -> tuple[Path | None, str | None]:
    """``(directory, refusal)``. Never inside the repository tree."""
    env = os.environ if environ is None else environ
    private = (env.get(PRIVATE_EVIDENCE_ENV) or "").strip()
    candidate: Path | None = None
    if explicit:
        candidate = Path(explicit).expanduser()
    elif private:
        candidate = Path(private).expanduser() / RECEIPTS_SUBDIR
    if candidate is not None:
        if _inside_repo(candidate):
            return None, (
                "receipts-dir-inside-repository: lifecycle receipts are private Pod evidence; "
                f"point --receipts-dir / {PRIVATE_EVIDENCE_ENV} OUTSIDE the repository"
            )
        return candidate, None
    network_free = (
        operation in ("plan", "verify", "inventory", "compile", "check-target")
        or (operation == "sync" and not execute)
        or fake
    )
    if network_free:
        return Path(tempfile.mkdtemp(prefix="aivo-runpod-receipts-")), None
    return None, (
        f"receipts-dir-required: set {PRIVATE_EVIDENCE_ENV} (or --receipts-dir) to a directory "
        "OUTSIDE the repository before a real control-plane operation; receipts hold Pod evidence"
    )


OPERATIONS: tuple[str, ...] = (
    "plan",
    "create",
    "inspect",
    "update",
    "drain",
    "terminate",
    "verify",
    "sync",
    "watchdog",
    "budget",
    "supervisor",
    "inventory",
    "compile",
    "check-target",
)
RELEASE_TARGET_OPERATIONS: tuple[str, ...] = ("inventory", "compile", "check-target")
EXIT_BY_OUTCOME = {"ok": 0, "refused": 1, "failed": 1, "blocked_real_env": 2, "hold": 3}


def load_config(path: str) -> DeploymentConfig:
    """Strict loader (see :func:`aivo_runpod.sync.load_config_file`)."""
    return load_config_file(path)


def _base_sha() -> str:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — git resolved from PATH by design
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
        )
        return out.stdout.strip() if out.returncode == 0 else "unknown"
    except (OSError, subprocess.TimeoutExpired):
        return "unknown"


def _verify(args: argparse.Namespace, lifecycle: DeploymentLifecycle) -> int:
    # rglob, not glob: the ADR 0024 pool templates live in
    # deployments/dual-model/ and the benchmark templates in
    # deployments/benchmarks/. A non-recursive glob left 7 of the 10
    # committed templates outside every identity, digest-pinning and
    # drift check — including the four this program deploys.
    paths = sorted(DEPLOYMENTS_DIR.rglob("*.json")) if args.all else [Path(args.config)]
    expected = None
    if args.expected_digests:
        expected = json.loads(Path(args.expected_digests).read_text(encoding="utf-8"))
    report = verify_configs(paths, lifecycle, expected, allow_unpinned=args.allow_unpinned)
    if args.write_digests:
        head = _base_sha()
        record = rendered_digest_record(paths, lifecycle, args.base_sha or head, head)
        target = Path(args.write_digests)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        report["digestsWrittenTo"] = str(target)
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0 if report["outcome"] == "ok" else 1


def _release_target_argv(args: argparse.Namespace) -> list[str]:
    """Translate the deploy.py flags into the release_target CLI's argv."""
    if args.operation == "inventory":
        argv = ["inventory"]
        if args.write:
            argv += ["--write", args.write]
        if args.check:
            argv.append("--check")
        return argv
    argv = ["compile", "--template", args.config] if args.operation == "compile" else ["check"]
    if args.operation == "check-target":
        argv += ["--all"] if args.all else ["--template", args.config]
        if args.allow_unpinned:
            argv.append("--allow-unpinned")
    argv += ["--environment", args.environment]
    for flag in (
        "image_evidence",
        "snapshot_document",
        "bundle_manifest",
        "registry_readback",
        "storage_observations",
        "gpu_observation",
        "source_sha",
    ):
        value = getattr(args, flag, None)
        if value:
            argv += ["--" + flag.replace("_", "-"), value]
    if args.deployable:
        argv.append("--deployable")
    if args.secrets_present:
        argv.append("--secrets-present")
    if args.operation == "compile" and args.out_dir:
        argv += ["--out-dir", args.out_dir]
    return argv


def _delegate_release_target(args: argparse.Namespace) -> int:
    """C01 lanes: pure (no control plane, no receipts); the templates are never edited."""
    scripts_dir = str(Path(__file__).resolve().parent)
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    import release_target as release_target_cli

    return release_target_cli.main(_release_target_argv(args))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("operation", choices=OPERATIONS)
    parser.add_argument(
        "action",
        nargs="?",
        help="watchdog: start|tick|resume|run; budget: reserve|status|release; "
        "supervisor: run|tick|status|alerts|shutdown",
    )
    parser.add_argument("--operation-id", help="supervisor shutdown: the operation to stop")
    parser.add_argument(
        "--takeover",
        action="store_true",
        help="supervisor run: fence a LIVE owner (only after confirming it is gone)",
    )
    parser.add_argument("--activity-dir", help="supervisor: <deployment>.json heartbeat files")
    parser.add_argument("--config", help="deployment template JSON")
    parser.add_argument(
        "--watchdog-lease",
        help="create / sync --execute: a per-Pod watchdog lease, RECORDED in the receipt "
        "(P09: a lease never admits a create — the resident supervisor's ack does)",
    )
    parser.add_argument(
        "--budget-ledger", help="create / sync --execute / budget: the durable budget ledger JSON"
    )
    parser.add_argument(
        "--aggregate-cap-usd",
        type=float,
        help="budget: aggregate cap when the ledger is created (never changes an existing one)",
    )
    parser.add_argument(
        "--balancer-urls", help="drain / watchdog: comma-separated balancer replica base URLs"
    )
    parser.add_argument(
        "--state-dir",
        help="create / sync --execute / terminate / supervisor: the durable operation store a "
        "resident supervisor owns; drain / watchdog: durable state (outside the repository)",
    )
    parser.add_argument("--max-inflight-wait-seconds", type=float, default=300.0)
    parser.add_argument("--poll-seconds", type=float, default=5.0)
    parser.add_argument(
        "--cancel-after-wait",
        action="store_true",
        help="drain: stop even when in-flight work remains after the bounded wait",
    )
    parser.add_argument(
        "--delete-after-stop", action="store_true", help="drain: delete the stopped Pod by id"
    )
    parser.add_argument("--activity-file", help="watchdog: last-heartbeat file for idle detection")
    parser.add_argument("--ttl-seconds", type=int, default=900, help="watchdog start: lease TTL")
    parser.add_argument("--interval-seconds", type=float, default=60.0, help="watchdog run")
    parser.add_argument("--max-ticks", type=int, help="watchdog run: stop after N ticks")
    parser.add_argument("--reservation-id", help="budget release")
    parser.add_argument(
        "--expected-volume-owner",
        help="create: the account/owner id every bound network volume must report "
        "(storage-volume-wrong-owner refuses a volume owned by anyone else)",
    )
    parser.add_argument(
        "--all", action="store_true", help="verify every infra/runpod/deployments/**/*.json"
    )
    parser.add_argument(
        "--expected-digests", help="verify: rendered-config-digests.json to diff against"
    )
    parser.add_argument(
        "--write-digests", help="verify: regenerate the rendered-config-digests record here"
    )
    parser.add_argument(
        "--base-sha",
        help="verify --write-digests: the AUDITED base SHA the record is evidence for "
        "(git HEAD is recorded separately as runHeadSha; defaults to HEAD)",
    )
    parser.add_argument(
        "--allow-unpinned",
        action="store_true",
        help="verify: the CI template gate; null digests alone do not refuse, anything else does",
    )
    parser.add_argument("--pod-id")
    parser.add_argument("--changes", help="JSON object of changes (update only)")
    parser.add_argument(
        "--fake", action="store_true", help="in-memory control plane (CI/rehearsal)"
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="sync: apply (create when absent); refused unless pinned + credentialed",
    )
    parser.add_argument(
        "--receipts-dir",
        help="where signed lifecycle receipts go (OUTSIDE the repository; default "
        f"${PRIVATE_EVIDENCE_ENV}/{RECEIPTS_SUBDIR}; a temp dir for network-free operations)",
    )
    # C01 release-target lane (inventory / compile / check-target)
    parser.add_argument("--environment", choices=("staging", "production"), default="production")
    parser.add_argument(
        "--image-evidence",
        help="compile/check-target: aivo.image-evidence/1 or supply-chain-record.json",
    )
    parser.add_argument(
        "--snapshot-document",
        help="compile/check-target: ml/approvals/<candidate>/00-snapshot.json",
    )
    parser.add_argument("--bundle-manifest")
    parser.add_argument(
        "--registry-readback",
        help="compile/check-target: GET /api/model-serving/deployments readback",
    )
    parser.add_argument(
        "--storage-observations",
        help="compile/check-target: release_target.py observe --volumes output",
    )
    parser.add_argument(
        "--gpu-observation",
        help="compile/check-target: release_target.py observe --gpu-profile output",
    )
    parser.add_argument(
        "--source-sha", help="compile/check-target: 40-hex commit (default: git HEAD)"
    )
    parser.add_argument("--out-dir", help="compile: write the target + renderings here")
    parser.add_argument(
        "--deployable",
        action="store_true",
        help="compile/check-target: refuse any unresolved field",
    )
    parser.add_argument(
        "--secrets-present",
        action="store_true",
        help="report referenced secret NAMES present/missing",
    )
    parser.add_argument("--write", help="inventory: also write the inventory JSON here")
    parser.add_argument(
        "--check",
        action="store_true",
        help="inventory: exit 1 when an unresolved field has no owner",
    )
    args = parser.parse_args(argv)

    if args.operation in RELEASE_TARGET_OPERATIONS:
        needs_config = args.operation == "compile" or (
            args.operation == "check-target" and not args.all
        )
        if needs_config and not args.config:
            parser.error("--config is required (or `check-target --all`)")
        return _delegate_release_target(args)

    if args.operation in ("watchdog", "budget", "supervisor"):
        # Operator-side controllers (outside the GPU workload); delegated to
        # scripts/watchdog.py so the same code runs standalone.
        module = _load_script("watchdog")
        if args.operation == "watchdog":
            code, doc = module.run_watchdog_command(args.action, args)
        elif args.operation == "supervisor":
            code, doc = module.run_supervisor_command(args.action, args)
        else:
            code, doc = module.run_budget_command(args.action, args)
        print(json.dumps(doc, indent=2, sort_keys=True))
        return code

    if not args.config and not (args.operation == "verify" and args.all):
        parser.error("--config is required (or `verify --all`)")

    receipts_dir, refusal = resolve_receipts_dir(
        args.operation, args.receipts_dir, args.execute, args.fake
    )
    if receipts_dir is None:
        print(
            json.dumps(
                {"operation": args.operation, "outcome": "refused", "detail": refusal}, indent=2
            )
        )
        return EXIT_REFUSED_RECEIPTS_DIR

    client: RunPodClient = FakeRunPodClient() if args.fake else real_client()
    ledger: BudgetLedger | None = None
    if args.budget_ledger:
        ledger = BudgetLedger(Path(args.budget_ledger), args.aggregate_cap_usd)
    state_dir = Path(args.state_dir) if args.state_dir else receipts_dir / "state"
    if _inside_repo(state_dir):
        print(
            json.dumps(
                {
                    "operation": args.operation,
                    "outcome": "refused",
                    "detail": "state-dir-inside-repository: drain/watchdog state is private "
                    "Pod evidence; point --state-dir OUTSIDE the repository",
                },
                indent=2,
            )
        )
        return EXIT_REFUSED_RECEIPTS_DIR
    # P09: a funded create runs against the durable operation store an
    # INDEPENDENT resident supervisor owns. Only the rehearsal lane (--fake,
    # the in-memory plane) may run its supervisor inline in this process.
    operations = (
        OperationStore(Path(args.state_dir))
        if args.state_dir and args.operation in ("create", "sync", "terminate")
        else None
    )
    on_wait = None
    inline: Supervisor | None = None
    if operations is not None and args.fake and ledger is not None:
        inline = Supervisor(
            operations,
            client,
            ledger,
            lane="rehearsal",
            mode="inline-rehearsal",
            policy=OperationPolicy.rehearsal(),
        )
        try:
            inline.register()
        except SupervisorConflict as exc:
            print(
                json.dumps({"operation": args.operation, "outcome": "refused", "detail": str(exc)})
            )
            return EXIT_BY_OUTCOME["refused"]
        on_wait = inline.tick
    lifecycle = DeploymentLifecycle(
        client,
        receipts_dir,
        watchdog_lease=args.watchdog_lease,
        budget_ledger=ledger,
        admission=admission_from_args(args.balancer_urls, args.fake),
        drain_policy=drain_policy_from_args(args),
        state_dir=state_dir,
        expected_volume_owner=args.expected_volume_owner,
        operations=operations,
        lane="rehearsal" if args.fake else "real",
        operation_policy=OperationPolicy.rehearsal()
        if args.fake
        else OperationPolicy.from_contract(),
        on_wait=on_wait,
    )

    try:
        return _dispatch(args, parser, client, lifecycle, receipts_dir)
    finally:
        # the inline REHEARSAL owner leaves the state directory on every
        # exit path (a refused load, a cancelled sync, …) — never a stale
        # live heartbeat that makes the next rehearsal run conflict
        if inline is not None:
            inline.stop(f"rehearsal-{args.operation}-complete")


def _cancelled(
    operation: str, lifecycle: DeploymentLifecycle, config: DeploymentConfig
) -> dict[str, Any]:
    """What a cancelled dispatch reports — read back from the durable
    store, never assumed: a signal can land before any operation exists,
    or while its cancellation could not be written."""
    store = lifecycle.operations
    ops = (
        [op for op in store.all() if operation_has_key(op, config.idempotency_key)]
        if store is not None
        else []
    )
    latest = max(ops, key=lambda o: int(o.get("generation") or 0), default=None)
    doc: dict[str, Any] = {"operation": operation, "outcome": "hold"}
    if latest is None:
        doc["detail"] = (
            "dispatch-cancelled before a funded operation was recorded for this key: nothing was "
            "sent by this dispatch and nothing is reserved"
        )
        return doc
    state = str(latest.get("state"))
    doc["fundedOperation"] = {
        "operationId": latest.get("operationId"),
        "state": state,
        "cancelRequested": bool(latest.get("cancelRequested")),
    }
    if state in CLOSED_STATES:
        doc["detail"] = (
            f"dispatch-cancelled: operation {latest.get('operationId')} is {state} "
            f"({(latest.get('closure') or {}).get('reason')})"
        )
    elif latest.get("cancelRequested"):
        doc["detail"] = (
            "dispatch-cancelled: the cancellation is recorded in the durable operation; the "
            "resident supervisor reconciles and stops anything the create may have allocated "
            "(its budget stays held until verified)"
        )
    else:
        doc["detail"] = (
            f"dispatch-cancelled but the cancellation could NOT be recorded on open operation "
            f"{latest.get('operationId')} ({state}): the resident supervisor still owns it — "
            "check `deploy.py supervisor alerts`; never re-run the create by hand"
        )
    return doc


def _dispatch(
    args: argparse.Namespace,
    parser: argparse.ArgumentParser,
    client: RunPodClient,
    lifecycle: DeploymentLifecycle,
    receipts_dir: Path,
) -> int:
    if args.operation == "verify":
        return _verify(args, lifecycle)

    try:
        config = load_config(args.config)
    except ConfigLoadError as exc:
        print(
            json.dumps(
                {"operation": args.operation, "outcome": "refused", "detail": str(exc)}, indent=2
            )
        )
        return 1

    if args.fake and isinstance(client, FakeRunPodClient):
        client.seed_rehearsal(config)  # the in-memory plane owns the declared resources

    if args.operation == "sync":
        # ``sync --execute`` reaches the SAME funded executor as ``create``
        # (sync_deployment → lifecycle.create): a CI cancel (SIGTERM) or a
        # Ctrl-C mid-dispatch is recorded in the durable operation and exits
        # 130 exactly like ``create`` — never a silent process death that
        # leaves the owner waiting out the executor TTL
        try:
            with _CancellationOnSigterm():
                result_doc = sync_deployment(config, client, lifecycle, execute=args.execute)
        except BudgetRefused as exc:
            result_doc = {"operation": "sync", "outcome": "refused", "detail": str(exc)}
        except KeyboardInterrupt:
            print(json.dumps(_cancelled("sync", lifecycle, config)))
            return 130
        result_doc["receiptsDir"] = str(receipts_dir)
        print(json.dumps(result_doc, indent=2, sort_keys=True))
        return EXIT_BY_OUTCOME[result_doc["outcome"]]

    if args.operation == "plan":
        result = lifecycle.plan(config)
    elif args.operation == "create":
        try:
            with _CancellationOnSigterm():
                result = lifecycle.create(config)
        except BudgetRefused as exc:
            print(json.dumps({"operation": "create", "outcome": "refused", "detail": str(exc)}))
            return EXIT_BY_OUTCOME["refused"]
        except KeyboardInterrupt:
            print(json.dumps(_cancelled("create", lifecycle, config)))
            return 130
    elif args.operation == "update":
        if not args.pod_id or not args.changes:
            parser.error("update requires --pod-id and --changes")
        # Always refused: no supported in-place mutation exists (C04).
        result = lifecycle.update(config, args.pod_id, json.loads(args.changes))
    elif args.operation == "drain":
        if not args.pod_id:
            parser.error("drain requires --pod-id")
        result = lifecycle.drain(config, args.pod_id)
    else:
        if not args.pod_id:
            parser.error(f"{args.operation} requires --pod-id")
        result = getattr(lifecycle, args.operation)(config, args.pod_id)

    print(
        json.dumps({**result.to_dict(), "receiptsDir": str(receipts_dir)}, indent=2, sort_keys=True)
    )
    return EXIT_BY_OUTCOME[result.outcome]


if __name__ == "__main__":
    raise SystemExit(main())
