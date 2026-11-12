#!/usr/bin/env python3
"""Prepare, supervise, or inspect a shutdown-only Serverless campaign."""

from __future__ import annotations

import argparse
import json
import os
import signal
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.budget import BudgetLedger
from aivo_runpod.serverless_control import (
    POLL_SECONDS,
    Controller,
    ControlRefused,
    ProviderUnavailable,
    ServerlessClient,
    poll_seconds,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["prepare", "run", "status"])
    parser.add_argument("--plan", type=Path, required=True)
    parser.add_argument("--state-dir", type=Path, required=True)
    parser.add_argument("--budget-ledger", type=Path, required=True)
    parser.add_argument("--execute-shutdown", action="store_true")
    args = parser.parse_args(argv)
    stopping = False

    def shutdown(_signum, _frame):
        nonlocal stopping
        stopping = True

    try:
        if args.command == "run" and not args.execute_shutdown:
            raise ControlRefused("run-requires-explicit-shutdown-authority")
        credential_directory = os.environ.get("CREDENTIALS_DIRECTORY")
        if credential_directory:
            os.environ["AIVO_RUNPOD_API_KEY"] = (
                (Path(credential_directory) / "runpod-api-key").read_text().strip()
            )
        plan = json.loads(args.plan.read_text())
        ledger = BudgetLedger(
            args.budget_ledger,
            aggregate_cap_usd=100 if args.command == "prepare" else None,
        )
        controller = Controller(plan, args.state_dir, ledger, ServerlessClient())
        if args.command == "prepare":
            print(json.dumps(controller.prepare(), sort_keys=True))
            return 3
        if args.command == "status":
            report = controller.status()
            print(json.dumps(report, sort_keys=True))
            return 0 if report["status"] in {"SUPERVISING", "STOPPED_VERIFIED_BILLING_HELD"} else 3
        signal.signal(signal.SIGTERM, shutdown)
        signal.signal(signal.SIGINT, shutdown)
        with controller.lock():
            while True:
                report = controller.tick(stop=stopping)
                print(json.dumps(report, sort_keys=True), flush=True)
                if stopping and report["status"] == "STOPPED_VERIFIED_BILLING_HELD":
                    return 0
                time.sleep(POLL_SECONDS if stopping else poll_seconds(report))
    except (OSError, ValueError, ProviderUnavailable) as exc:
        detail = (
            str(exc)
            if isinstance(exc, (ControlRefused, ProviderUnavailable))
            else type(exc).__name__
        )
        print(json.dumps({"status": "REFUSED", "issue": detail, "activationAuthorized": False}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
