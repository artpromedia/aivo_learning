"""Watchdog + budget operator CLI (C04) — runs OUTSIDE the GPU workload.

  python3 infra/runpod/scripts/watchdog.py watchdog start  --config <t.json> --state-dir <dir> [--ttl-seconds 900]
  python3 infra/runpod/scripts/watchdog.py watchdog tick   --config <t.json> --state-dir <dir> --pod-id "$AIVO_POD_ID"
      [--activity-file <heartbeat.json>] [--balancer-urls <url,url>] [--budget-ledger <ledger.json>] [--fake]
  python3 infra/runpod/scripts/watchdog.py watchdog resume --config <t.json> --state-dir <dir> --pod-id "$AIVO_POD_ID"
  python3 infra/runpod/scripts/watchdog.py watchdog run    … --interval-seconds 60 [--max-ticks N]
  python3 infra/runpod/scripts/watchdog.py budget reserve  --config <t.json> --budget-ledger <ledger.json> [--aggregate-cap-usd N]
  python3 infra/runpod/scripts/watchdog.py budget status   --budget-ledger <ledger.json>
  python3 infra/runpod/scripts/watchdog.py budget release  --budget-ledger <ledger.json> --reservation-id <id>

The same functions back ``deploy.py watchdog …`` / ``deploy.py budget …``.
A lease started here is what ``deploy.py create --watchdog-lease`` requires;
``tick`` renews it, derives spend (provider-side, conservative interim,
storage), checks deadline / idle / spend / crash and, on a breach, drains
(never resumes), verifies cleanup and writes a receipt. State survives the
controller's own death (``resume``). Refuses to run ON a Pod. Exit: 0 within
limits / cleaned up · 1 refused or failed · 2 blocked_real_env · 3 pending.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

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
            "detail": "lease started; pass --watchdog-lease to create/sync --execute and keep "
            "ticking (deploy.py watchdog run …) — an expired lease refuses new creates",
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


# ── CLI ───────────────────────────────────────────────────────────────


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("group", choices=("watchdog", "budget"))
    parser.add_argument("action")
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
    else:
        code, doc = run_budget_command(args.action, args)
    print(json.dumps(doc, indent=2, sort_keys=True))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
