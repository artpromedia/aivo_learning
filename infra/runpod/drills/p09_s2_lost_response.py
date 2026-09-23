"""P09 drill S2 — a LOST create response, injected on ``createPod`` only.

The first drill package built ``RunPodRestV2Client(timeout=0.5)``. That
client-wide timeout also bounds the pre-create price and storage reads, the
list-before-POST lookup and every reconciliation read, so the run could end
``blocked_real_env`` or record a never-sent POST as ambiguous — neither is a
lost create RESPONSE. This script loses exactly one thing: the answer to a
``POST /pods`` the provider RECEIVED and ANSWERED. Every other call keeps the
pinned contract's own timeouts and retries.

:class:`ResponseDroppingClient` records whether the POST really left
(``posted``) and whether a provider answer was then dropped
(``lostResponseInjected``). A create served by the transport's
list-before-POST lookup (a live Pod already carrying the S2 tag) posts
nothing and injects nothing: S2 was not exercised and the drill says so.

Operator-only, under the drill's explicit budget authority (see
``p09-funded-operations-drill.json``); a resident supervisor must own
``--state-dir``. Exit 0 when the loss was injected and the executor
reconciled (ok / hold), 2 when nothing was POSTed (S2 not exercised: retry
once, else abort), 1 on a refusal or anything else.

  python3 infra/runpod/drills/p09_s2_lost_response.py --config "$T_S2" \\
      --state-dir "$STATE" --budget-ledger "$LEDGER" --budget-authority <approving record>
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.budget import BudgetLedger
from aivo_runpod.client import RunPodResponseLost
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.operations import OperationPolicy, OperationStore
from aivo_runpod.restv2 import RunPodRestV2Client
from aivo_runpod.sync import ConfigLoadError, load_config_file

REPO_ROOT = Path(__file__).resolve().parents[3]
SCENARIO = "S2-lost-response"
EXIT_EXERCISED, EXIT_REFUSED, EXIT_NOT_EXERCISED = 0, 1, 2


class ResponseDroppingClient(RunPodRestV2Client):
    """The pinned REST v2 transport, unchanged — except that the answer to
    a ``createPod`` request the provider received is discarded and the
    caller sees :class:`RunPodResponseLost` (a POST that left, with its
    response lost in transit). Nothing else is ever dropped or shortened."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self.posted = False
        self.lost_response_injected = False
        self._in_create = False

    def _request(self, op_name: str, **kwargs: Any) -> tuple[int, dict[str, str], Any]:
        answer = super()._request(op_name, **kwargs)
        if op_name == "createPod" and self._in_create:
            # the provider RECEIVED the POST and answered it
            self.posted = True
        return answer

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        self._in_create = True
        try:
            pod = super().create_pod(spec, idempotency_key)
        finally:
            self._in_create = False
        if not self.posted:
            # the list-before-POST lookup found a live Pod with this tag: no
            # POST left, so there is no response to lose — S2 is not exercised
            return pod
        self.lost_response_injected = True
        raise RunPodResponseLost(
            "drill S2: the provider answered the create POST and the answer was deliberately "
            "dropped (potentially applied: reconcile by name + tag)"
        )


def _inside_repo(path: Path) -> bool:
    try:
        path.expanduser().resolve().relative_to(REPO_ROOT.resolve())
    except ValueError:
        return False
    return True


def _refused(detail: str) -> tuple[int, dict[str, Any]]:
    return EXIT_REFUSED, {"scenario": SCENARIO, "outcome": "refused", "detail": detail}


def run(
    args: argparse.Namespace,
    *,
    client: ResponseDroppingClient | None = None,
    lifecycle_kwargs: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    """The drill run (``client`` / ``lifecycle_kwargs`` are test seams: a
    loopback provider and a fake clock)."""
    if os.environ.get("RUNPOD_POD_ID"):
        return _refused("operator-only-command: never run the drill on a Pod")
    if not str(args.budget_authority or "").strip():
        return _refused(
            "budget-authority-required: the drill spends real money; name the approving budget "
            "authority record (p09-funded-operations-drill.json budgetAuthority)"
        )
    private = (os.environ.get("AIVO_PRIVATE_EVIDENCE_DIR") or "").strip()
    if not args.receipts_dir and not private:
        return _refused("receipts-dir-required: set AIVO_PRIVATE_EVIDENCE_DIR or --receipts-dir")
    receipts = Path(args.receipts_dir) if args.receipts_dir else Path(private) / "runpod-receipts"
    for label, path in (
        ("state-dir", Path(args.state_dir)),
        ("budget-ledger", Path(args.budget_ledger)),
        ("receipts-dir", receipts),
    ):
        if _inside_repo(path):
            return _refused(f"{label}-inside-repository: drill evidence is private")
    try:
        config = load_config_file(args.config)
    except ConfigLoadError as exc:
        return _refused(str(exc))
    client = client if client is not None else ResponseDroppingClient()
    lifecycle = DeploymentLifecycle(
        client,
        receipts,
        budget_ledger=BudgetLedger(Path(args.budget_ledger)),
        operations=OperationStore(Path(args.state_dir)),
        lane="real",
        **(lifecycle_kwargs or {"operation_policy": OperationPolicy.from_contract()}),
    )
    result = lifecycle.create(config)
    operation = (result.receipt or {}).get("fundedOperation") or {}
    attempts = operation.get("attempts") or []
    doc: dict[str, Any] = {
        "scenario": SCENARIO,
        "budgetAuthority": str(args.budget_authority)[:200],
        "outcome": result.outcome,
        "detail": result.detail[:400],
        "posted": client.posted,
        "lostResponseInjected": client.lost_response_injected,
        "firstAttempt": attempts[0] if attempts else None,
        "fundedOperation": operation or None,
    }
    if not client.posted:
        doc["exercised"] = False
        doc["verdict"] = (
            "NOT-EXERCISED: no create POST left (blocked before the POST, refused, or a live Pod "
            "already carried the S2 tag). Retry once with a fresh idempotency key; abort the "
            "drill if it happens again"
        )
        return EXIT_NOT_EXERCISED, doc
    doc["exercised"] = True
    doc["verdict"] = (
        "EXERCISED: the POST left and its answer was dropped; the executor must record "
        "attempts[0].outcome ambiguous and reconcile by name + tag (ok/adopted, or hold with the "
        "supervisor adopting it) — never a second POST"
    )
    return (EXIT_EXERCISED if result.outcome in ("ok", "hold") else EXIT_REFUSED), doc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True, help="the pinned S2 drill template")
    parser.add_argument("--state-dir", required=True, help="the resident supervisor's store")
    parser.add_argument("--budget-ledger", required=True, help="the drill's capped ledger")
    parser.add_argument("--receipts-dir", help="default $AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts")
    parser.add_argument(
        "--budget-authority",
        help="the approving budget-authority record (required; the drill spends real money)",
    )
    args = parser.parse_args(argv)
    code, doc = run(args)
    print(json.dumps(doc, indent=2, sort_keys=True))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
