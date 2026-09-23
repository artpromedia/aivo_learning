"""Watchdog + budget operator CLI (C04) — runs OUTSIDE the GPU workload.

  python3 infra/runpod/scripts/watchdog.py watchdog start  --config <t.json> --state-dir <dir> [--ttl-seconds 900]
  python3 infra/runpod/scripts/watchdog.py watchdog tick   --config <t.json> --state-dir <dir> --pod-id "$AIVO_POD_ID"
      [--activity-file <heartbeat.json>] [--balancer-urls <url,url>] [--budget-ledger <ledger.json>] [--fake]
  python3 infra/runpod/scripts/watchdog.py watchdog resume --config <t.json> --state-dir <dir> --pod-id "$AIVO_POD_ID"
  python3 infra/runpod/scripts/watchdog.py watchdog run    … --interval-seconds 60 [--max-ticks N]
  python3 infra/runpod/scripts/watchdog.py budget reserve  --config <t.json> --budget-ledger <ledger.json> [--aggregate-cap-usd N]
  python3 infra/runpod/scripts/watchdog.py budget status   --budget-ledger <ledger.json>
  python3 infra/runpod/scripts/watchdog.py budget release  --budget-ledger <ledger.json> --reservation-id <id>
  python3 infra/runpod/scripts/watchdog.py supervisor run  --state-dir <dir> --budget-ledger <ledger.json> [--interval-seconds 30] [--takeover]
  python3 infra/runpod/scripts/watchdog.py supervisor tick|status|alerts --state-dir <dir> [--budget-ledger <ledger.json>]
  python3 infra/runpod/scripts/watchdog.py supervisor shutdown --state-dir <dir> --operation-id <op-…>

The same functions back ``deploy.py watchdog|budget|supervisor …``.

P09: the SUPERVISOR is what admits a funded create. ``supervisor run`` is a
resident process on an operator host (never on a Pod, never inside the job
that dispatches the create): it registers as the fenced owner of the state
directory, acknowledges each durable intent (exact operation, budget and
shutdown deadline) BEFORE the executor may POST, and then owns
reconciliation, verification, deadlines, spend accrual, compensating
shutdown, settlement and the orphan scan; unresolved items land in
``<state-dir>/alerts.json``. ``supervisor alerts`` / ``status`` re-evaluate
the durable operation records at READ time (never just that file): no live
owner while a funded operation is open, a missing / stale alerts file, an
operation record the store cannot parse, or a held reservation with no
readable open operation (the ledger the owner registered is used when
``--budget-ledger`` is not given), or a running Pod under a managed name
that no operation owns (``unmanaged-pod``: alerted and accounted, never
stopped by the owner) is itself a critical alert; ``alerts`` and
``status`` exit 3 (outcome ``unresolved``) while any exist.
``watchdog start`` only writes a per-Pod liveness LEASE and exits —
that proves no controller is running, so it never admits a create.
``watchdog tick`` renews it, derives spend (provider-side, conservative
interim, storage; anchored on the provider's createdAt so a recreated lease
or lost state never resets runtime or spend), checks deadline / idle /
spend / crash and, on a breach, drains (never resumes), verifies cleanup and
writes a receipt. Refuses to run ON a Pod. Exit: 0 within limits / cleaned
up · 1 refused or failed · 2 blocked_real_env · 3 pending / unresolved.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod import operations as operations_module
from aivo_runpod.budget import (
    BudgetLedger,
    BudgetRefused,
    conservative_reservation,
)
from aivo_runpod.client import FakeRunPodClient, RunPodClient, RunPodSdkClient
from aivo_runpod.drain import (
    AdmissionController,
    DrainPolicy,
    FakeAdmission,
    HttpBalancerAdmission,
)
from aivo_runpod.operations import (
    CLOSED_STATES,
    OperationConflict,
    OperationPolicy,
    OperationStore,
    SupervisorFenced,
    fmt,
    summarize,
    supervisor_live,
)
from aivo_runpod.supervisor import Supervisor, SupervisorConflict, operator_alerts
from aivo_runpod.sync import ConfigLoadError, load_config_file
from aivo_runpod.watchdog import (
    WatchdogController,
    lease_path,
    lease_status,
    start_lease,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
WATCHDOG_ACTIONS: tuple[str, ...] = ("start", "tick", "resume", "run")
BUDGET_ACTIONS: tuple[str, ...] = ("reserve", "status", "release")
SUPERVISOR_ACTIONS: tuple[str, ...] = ("run", "tick", "status", "alerts", "shutdown")
EXIT_BY_OUTCOME: dict[str, int] = {
    "ok": 0,
    "watching": 0,
    "cleaned-up": 0,
    "pod-stopped": 0,
    "refused": 1,
    "failed": 1,
    "lease-missing": 1,
    "blocked_real_env": 2,
    "cleanup-pending": 3,
    "hold": 3,
}


def _inside_repo(path: Path) -> bool:
    try:
        path.expanduser().resolve().relative_to(REPO_ROOT.resolve())
    except ValueError:
        return False
    return True


def build_client(fake: bool) -> RunPodClient:
    if fake:
        return FakeRunPodClient()
    try:
        from aivo_runpod.restv2 import RunPodRestV2Client  # provided by C01

        return RunPodRestV2Client()
    except ImportError:
        return RunPodSdkClient()


def build_admission(balancer_urls: str | None, fake: bool) -> AdmissionController | None:
    if balancer_urls:
        urls = [u.strip() for u in balancer_urls.split(",") if u.strip()]
        return HttpBalancerAdmission(urls) if urls else None
    return FakeAdmission(replicas=2) if fake else None


def _refused(operation: str, detail: str) -> tuple[int, dict[str, Any]]:
    return 1, {"operation": operation, "outcome": "refused", "detail": detail}


def _guard(args: argparse.Namespace, operation: str) -> tuple[int, dict[str, Any]] | None:
    if os.environ.get("RUNPOD_POD_ID"):
        return _refused(operation, "operator-only-command: the watchdog runs outside the workload")
    state_dir = getattr(args, "state_dir", None)
    if state_dir and _inside_repo(Path(state_dir)):
        return _refused(
            operation, "state-dir-inside-repository: point --state-dir OUTSIDE the tree"
        )
    ledger = getattr(args, "budget_ledger", None)
    if ledger and _inside_repo(Path(ledger)):
        return _refused(
            operation, "budget-ledger-inside-repository: keep the ledger OUTSIDE the tree"
        )
    return None


def _config(
    args: argparse.Namespace, operation: str
) -> tuple[Any, tuple[int, dict[str, Any]] | None]:
    if not getattr(args, "config", None):
        return None, _refused(operation, "--config is required")
    try:
        return load_config_file(args.config), None
    except ConfigLoadError as exc:
        return None, _refused(operation, str(exc))


def _policy(args: argparse.Namespace) -> DrainPolicy:
    return DrainPolicy(
        max_inflight_wait_seconds=float(getattr(args, "max_inflight_wait_seconds", 120.0)),
        poll_seconds=float(getattr(args, "poll_seconds", 5.0)),
        cancel_after_wait=bool(getattr(args, "cancel_after_wait", True)),
        delete_after_stop=bool(getattr(args, "delete_after_stop", False)),
    )


# ── watchdog ──────────────────────────────────────────────────────────


def run_watchdog_command(
    action: str | None, args: argparse.Namespace
) -> tuple[int, dict[str, Any]]:
    operation = f"watchdog {action or '?'}"
    if action not in WATCHDOG_ACTIONS:
        return _refused(operation, f"unknown-action: choose one of {','.join(WATCHDOG_ACTIONS)}")
    guard = _guard(args, operation)
    if guard is not None:
        return guard
    if not getattr(args, "state_dir", None):
        return _refused(operation, "--state-dir is required (outside the repository)")
    state_dir = Path(args.state_dir)
    config, refused = _config(args, operation)
    if refused is not None:
        return refused
    if action == "start":
        lease = start_lease(
            state_dir, config.name, ttl_seconds=int(getattr(args, "ttl_seconds", 900))
        )
        return 0, {
            "operation": operation,
            "outcome": "ok",
            "lease": lease.to_dict(),
            "leaseFile": str(lease_path(state_dir)),
            "admitsFundedCreate": False,
            "detail": "per-Pod watchdog lease started (a liveness token for `watchdog tick|run`). "
            "It does NOT admit a funded create: run the resident supervisor "
            "(deploy.py supervisor run --state-dir … --budget-ledger …) on a separate host/process; "
            "only its acknowledgment of the exact operation admits the POST",
        }
    if not getattr(args, "pod_id", None):
        return _refused(operation, "--pod-id is required")
    status = lease_status(lease_path(state_dir), config.name)
    if not status["active"] and action != "resume":
        return _refused(
            operation, f"watchdog-lease-inactive:{status['reason']}: run watchdog start"
        )
    ledger = None
    if getattr(args, "budget_ledger", None):
        ledger = BudgetLedger(Path(args.budget_ledger), getattr(args, "aggregate_cap_usd", None))
    controller = WatchdogController(
        config,
        args.pod_id,
        build_client(bool(getattr(args, "fake", False))),
        state_dir,
        admission=build_admission(
            getattr(args, "balancer_urls", None), bool(getattr(args, "fake", False))
        ),
        drain_policy=_policy(args),
        ledger=ledger,
        activity_file=Path(args.activity_file) if getattr(args, "activity_file", None) else None,
        receipts_dir=Path(args.receipts_dir) if getattr(args, "receipts_dir", None) else None,
    )
    if action == "tick":
        result = controller.tick()
    elif action == "resume":
        result = controller.resume()
    else:
        result = controller.run(
            float(getattr(args, "interval_seconds", 60.0)), getattr(args, "max_ticks", None)
        )
    doc = {"operation": operation, **{k: v for k, v in result.items() if k != "state"}}
    doc["state"] = {k: v for k, v in result.get("state", {}).items() if k not in ("podId",)}
    return EXIT_BY_OUTCOME.get(str(result.get("outcome")), 1), doc


# ── budget ────────────────────────────────────────────────────────────


def run_budget_command(action: str | None, args: argparse.Namespace) -> tuple[int, dict[str, Any]]:
    operation = f"budget {action or '?'}"
    if action not in BUDGET_ACTIONS:
        return _refused(operation, f"unknown-action: choose one of {','.join(BUDGET_ACTIONS)}")
    guard = _guard(args, operation)
    if guard is not None:
        return guard
    if not getattr(args, "budget_ledger", None):
        return _refused(operation, "--budget-ledger is required (outside the repository)")
    ledger = BudgetLedger(Path(args.budget_ledger), getattr(args, "aggregate_cap_usd", None))
    try:
        if action == "status":
            return 0, {"operation": operation, "outcome": "ok", **ledger.status()}
        if action == "release":
            reservation_id = getattr(args, "reservation_id", None)
            if not reservation_id:
                return _refused(operation, "--reservation-id is required")
            released = ledger.release(reservation_id)
            return 0, {"operation": operation, "outcome": "ok", "reservation": released.to_dict()}
        config, refused = _config(args, operation)
        if refused is not None:
            return refused
        estimate = conservative_reservation(config)
        reservation = ledger.reserve(
            campaign_id=config.idempotency_key,
            estimated_usd=float(estimate["estimatedSpendUsd"]),
            hourly_rate=float(estimate["hourlyRateUsd"]),
            max_hours=float(estimate["hours"]),
            storage_usd=float(estimate["storageUsd"]),
            requested_usd=estimate["requestedSpendUsd"],
            deployment=config.name,
            assumptions=dict(estimate["assumptions"]),
        )
        return 0, {
            "operation": operation,
            "outcome": "ok",
            "reservation": reservation.to_dict(),
            "spend": estimate,
            "ledger": ledger.status(),
        }
    except BudgetRefused as exc:
        return _refused(operation, str(exc))


# ── supervisor ────────────────────────────────────────────────────────


def _supervisor_status(store: OperationStore, ledger: BudgetLedger | None) -> dict[str, Any]:
    now = operations_module._utcnow()
    sup = store.supervisor()
    doc: dict[str, Any] = {
        "supervisor": None
        if sup is None
        else {
            "generation": sup.get("generation"),
            "mode": sup.get("mode"),
            "lane": sup.get("lane"),
            "heartbeatAt": sup.get("heartbeatAt"),
            "stoppedAt": sup.get("stoppedAt"),
            "live": supervisor_live(sup, now),
        },
        "openOperations": [summarize(op) for op in store.open_operations()],
        # bounded rows (file, problem): a record nobody can parse is listed,
        # never silently left out of the open set
        "unreadableRecords": store.unreadable(),
        # re-evaluated NOW, never the last file a (possibly dead) owner wrote
        "alerts": operator_alerts(store, now, ledger=ledger),
        "at": fmt(now),
    }
    if ledger is not None:
        try:
            status = ledger.status()
            doc["budget"] = {
                k: status.get(k)
                for k in (
                    "aggregateCapUsd",
                    "outstandingUsd",
                    "headroomUsd",
                    "heldUsd",
                    "heldReservations",
                    "overCap",
                )
            }
        except BudgetRefused as exc:
            doc["budget"] = {"error": str(exc)}
    return doc


def run_supervisor_command(
    action: str | None, args: argparse.Namespace
) -> tuple[int, dict[str, Any]]:
    """The resident owner of funded operations (P09). ``run`` is the
    service; ``tick`` is one pass by a ONE-SHOT owner (refused while a
    resident owner is live; it never acknowledges an intent);
    ``status``/``alerts`` are read-only; ``shutdown`` records an operator
    request the owner executes, verifies and settles on its next tick."""
    operation = f"supervisor {action or '?'}"
    if action not in SUPERVISOR_ACTIONS:
        return _refused(operation, f"unknown-action: choose one of {','.join(SUPERVISOR_ACTIONS)}")
    guard = _guard(args, operation)
    if guard is not None:
        return guard
    if not getattr(args, "state_dir", None):
        return _refused(operation, "--state-dir is required (outside the repository)")
    store = OperationStore(Path(args.state_dir))
    ledger = None
    if getattr(args, "budget_ledger", None):
        ledger = BudgetLedger(Path(args.budget_ledger), getattr(args, "aggregate_cap_usd", None))
    if action == "status":
        # the same verdict as `alerts`: a status embedding unresolved alerts
        # is never "ok" / exit 0 (a script gating on it must not pass)
        doc = _supervisor_status(store, ledger)
        unresolved = bool((doc.get("alerts") or {}).get("unresolved"))
        return (3 if unresolved else 0), {
            "operation": operation,
            "outcome": "unresolved" if unresolved else "ok",
            **doc,
        }
    if action == "alerts":
        # the operator gate: the durable state re-evaluated now — a crashed
        # owner, a missing or stale alerts file is unresolved, never "ok"
        alerts = operator_alerts(store, ledger=ledger)
        return (3 if alerts.get("unresolved") else 0), {
            "operation": operation,
            "outcome": "unresolved" if alerts.get("unresolved") else "ok",
            **alerts,
        }
    if action == "shutdown":
        op_id = getattr(args, "operation_id", None)
        if not op_id:
            return _refused(operation, "--operation-id is required")

        def request(op: dict[str, Any]) -> None:
            if op.get("state") in CLOSED_STATES:
                raise OperationConflict(f"operation-closed:{op.get('state')}")
            op["cancelRequested"] = {
                "at": fmt_now(),
                "by": "operator",
                "reason": "operator-shutdown",
            }

        try:
            op = store.mutate(op_id, request, by="operator")
        except OperationConflict as exc:
            return _refused(operation, str(exc))
        return 0, {
            "operation": operation,
            "outcome": "ok",
            "detail": "shutdown requested; the resident supervisor stops, verifies and settles it "
            "on its next tick (the reservation stays held until then)",
            "state": summarize(op),
        }
    if ledger is None:
        return _refused(operation, "--budget-ledger is required (the budget this owner accounts)")
    fake = bool(getattr(args, "fake", False))
    client = build_client(fake)
    mode = "resident" if action == "run" else "one-shot"
    supervisor = Supervisor(
        store,
        client,
        ledger,
        lane="rehearsal" if fake else "real",
        mode=mode,
        policy=OperationPolicy.rehearsal() if fake else OperationPolicy.from_contract(),
        delete_after_stop=bool(getattr(args, "delete_after_stop", False)),
        activity_dir=Path(args.activity_dir) if getattr(args, "activity_dir", None) else None,
    )
    try:
        supervisor.register(takeover=bool(getattr(args, "takeover", False)))
    except SupervisorConflict as exc:
        return _refused(operation, str(exc))
    try:
        if action == "tick":
            report = supervisor.tick()
            supervisor.stop("one-shot-tick")
        else:
            report = supervisor.run(
                float(getattr(args, "interval_seconds", 30.0)), getattr(args, "max_ticks", None)
            )
    except SupervisorFenced as exc:
        return 3, {"operation": operation, "outcome": "fenced", "detail": str(exc)}
    alerts = operator_alerts(store, ledger=ledger)
    return (3 if alerts.get("unresolved") else 0), {
        "operation": operation,
        "outcome": "unresolved" if alerts.get("unresolved") else "ok",
        "report": report,
        "alerts": alerts,
    }


def fmt_now() -> str:
    from datetime import UTC, datetime

    return fmt(datetime.now(UTC))


# ── CLI ───────────────────────────────────────────────────────────────


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("group", choices=("watchdog", "budget", "supervisor"))
    parser.add_argument("action")
    parser.add_argument("--operation-id", help="supervisor shutdown: the operation to stop")
    parser.add_argument(
        "--takeover",
        action="store_true",
        help="supervisor run: fence a LIVE owner (only after confirming it is gone)",
    )
    parser.add_argument("--activity-dir", help="supervisor: <deployment>.json heartbeat files")
    parser.add_argument("--config")
    parser.add_argument("--pod-id")
    parser.add_argument("--state-dir")
    parser.add_argument("--receipts-dir")
    parser.add_argument("--budget-ledger")
    parser.add_argument("--aggregate-cap-usd", type=float)
    parser.add_argument("--reservation-id")
    parser.add_argument("--balancer-urls")
    parser.add_argument("--activity-file")
    parser.add_argument("--ttl-seconds", type=int, default=900)
    parser.add_argument("--interval-seconds", type=float, default=60.0)
    parser.add_argument("--max-ticks", type=int)
    parser.add_argument("--max-inflight-wait-seconds", type=float, default=120.0)
    parser.add_argument("--poll-seconds", type=float, default=5.0)
    parser.add_argument("--cancel-after-wait", action="store_true", default=True)
    parser.add_argument("--delete-after-stop", action="store_true")
    parser.add_argument("--fake", action="store_true", help="in-memory provider (rehearsal)")
    args = parser.parse_args(argv)
    if args.group == "watchdog":
        code, doc = run_watchdog_command(args.action, args)
    elif args.group == "supervisor":
        code, doc = run_supervisor_command(args.action, args)
    else:
        code, doc = run_budget_command(args.action, args)
    print(json.dumps(doc, indent=2, sort_keys=True))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
