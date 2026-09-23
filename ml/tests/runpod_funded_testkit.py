"""Shared harness for funded-create tests (P09).

A funded create is admitted only by a LIVE resident supervisor that has
acknowledged the exact operation. In a test the supervisor is an object in
the same process, so the harness gives it and the executor DIFFERENT
synthetic identities (the real-lane independence check stays active) and
lets the supervisor tick whenever the executor waits — exactly what a
separate resident process does in production. A fake clock advances on
every sleep, so visibility / observation / admission windows are exercised
without wall-clock waits.
"""

from __future__ import annotations

import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
if str(INFRA) not in sys.path:
    sys.path.insert(0, str(INFRA))

from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.operations import OperationPolicy, OperationStore  # noqa: E402
from aivo_runpod.supervisor import Supervisor  # noqa: E402

SUPERVISOR_IDENTITY = {"host": "operator-supervisor-host", "pid": 101}
DISPATCH_IDENTITY = {"host": "dispatch-runner", "pid": 202}


class FakeClock:
    """``clock()`` → now; ``sleep(s)`` advances it and runs the hooks (the
    other processes doing their work while this one waits)."""

    def __init__(self, start: datetime | None = None) -> None:
        self.now = start or datetime.now(UTC).replace(microsecond=0)
        self.hooks: list[Any] = []
        self.slept: list[float] = []

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta: float) -> None:
        self.now = self.now + timedelta(**delta)

    def sleep(self, seconds: float) -> None:
        self.slept.append(seconds)
        self.now = self.now + timedelta(seconds=max(seconds, 0.0))
        for hook in list(self.hooks):
            hook()


def clock_sleep(clock: Any) -> Any:
    """A sleep function for any test clock with ``advance`` or ``sleep``."""
    if hasattr(clock, "sleep"):
        return clock.sleep
    return lambda seconds: clock.advance(seconds=seconds)


class Owner:
    """The pieces a caller that drives the executor directly needs: the
    store, the ledger, a registered resident supervisor, the clock and the
    wait hook that lets the supervisor tick while the executor waits."""

    def __init__(
        self,
        tmp_path: Path,
        client: Any,
        *,
        cap: float = 500.0,
        clock: Any = None,
        policy: OperationPolicy | None = None,
    ) -> None:
        self.clock = clock or FakeClock()
        if getattr(client, "clock", "absent") is None:
            client.clock = self.clock
        self.ledger = BudgetLedger(tmp_path / "ledger.json", cap)
        self.store = OperationStore(tmp_path / "ops")
        self.policy = policy or OperationPolicy()
        self.supervisor = Supervisor(
            self.store,
            client,
            self.ledger,
            lane="real",
            policy=self.policy,
            clock=self.clock,
            identity=SUPERVISOR_IDENTITY,
        )
        self.supervisor.register(takeover=True)
        self.sleep = clock_sleep(self.clock)

    def on_wait(self) -> None:
        if self.supervisor.generation is not None:
            self.supervisor.tick()


def funded(
    tmp_path: Path,
    client: Any,
    *,
    ledger: BudgetLedger | None = None,
    cap: float = 500.0,
    clock: Any = None,
    policy: OperationPolicy | None = None,
    state_dir: Path | None = None,
    register: bool = True,
    receipts_dir: Path | None = None,
    **lifecycle_kwargs: Any,
) -> tuple[DeploymentLifecycle, Supervisor]:
    """``(lifecycle, supervisor)`` wired as production wires them."""
    clock = clock or FakeClock()
    if getattr(client, "clock", "absent") is None:
        client.clock = clock  # the provider stamps createdAt on the same timeline
    ledger = ledger if ledger is not None else BudgetLedger(tmp_path / "ledger.json", cap)
    store = OperationStore(state_dir or tmp_path / "ops")
    policy = policy or OperationPolicy()
    supervisor = Supervisor(
        store, client, ledger, lane="real", policy=policy, clock=clock, identity=SUPERVISOR_IDENTITY
    )
    if register:
        # a helper called twice on one state dir models a supervisor restart
        supervisor.register(takeover=True)
    sleep = clock_sleep(clock)

    def on_wait() -> None:
        # the resident supervisor ticks on its own schedule; a test lets it
        # tick whenever the executor waits (never when fenced/unregistered)
        if supervisor.generation is not None:
            supervisor.tick()

    lifecycle = DeploymentLifecycle(
        client,
        receipts_dir or tmp_path / "receipts",
        budget_ledger=ledger,
        operations=store,
        lane="real",
        operation_policy=policy,
        clock=clock,
        sleep=sleep,
        on_wait=on_wait,
        executor_identity=DISPATCH_IDENTITY,
        **lifecycle_kwargs,
    )
    return lifecycle, supervisor
