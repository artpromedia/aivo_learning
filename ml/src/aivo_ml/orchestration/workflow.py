"""The resumable driver (C12): plan → prerequisites → dependencies →
pending-effect reconciliation → step → durable record.

Every invocation is one step over ONE durable workflow (a state dir
outside the repository, bound to one plan digest and one lane). The
driver never repeats a committed side effect and never lets a step run
with a pending one it cannot reconcile; a changed plan is a new workflow.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.orchestration import REPO_ROOT, OrchestrationError
from aivo_ml.orchestration.plan import OperatorPlan, PlanInvalid, git_head_sha, load_plan
from aivo_ml.orchestration.readiness import (
    BLOCKED_REASONS,
    READINESS_KEYS,
    code,
    compute_readiness,
    overall_next_action,
    vocabulary,
)
from aivo_ml.orchestration.state import StateRefused, StateStore, StepRecord, WorkflowState
from aivo_ml.orchestration.steps import (
    _SATISFYING,
    DEPENDENCIES,
    PAID_STEPS,
    STEP_FUNCTIONS,
    STEPS,
    StepContext,
    StepOutcome,
)

EXIT_BY_OUTCOME: dict[str, int] = {
    "PASS": 0,
    "NOT_APPLICABLE": 0,
    "FAIL": 1,
    "BLOCKED_REAL_ENV": 2,
    "HOLD": 3,
}


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _plan_file_digest(path: Path) -> str:
    import hashlib

    try:
        return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
    except OSError:
        return "sha256:" + "0" * 64


@dataclass
class Workflow:
    plan_path: Path
    state_dir: Path
    lane: str = "real"
    env: Mapping[str, str] | None = None
    repo_root: Path = REPO_ROOT
    now: datetime | None = None
    head_sha: str | None = None
    context_overrides: dict[str, Any] | None = None

    def __post_init__(self) -> None:
        if self.lane not in ("real", "rehearsal"):
            raise OrchestrationError(f"lane-unknown:{self.lane}")
        self.plan_path = Path(self.plan_path)
        self.store = StateStore(self.state_dir, repo_root=self.repo_root)
        self._env: Mapping[str, str] = self.env if self.env is not None else os.environ
        self._plan: OperatorPlan | None = None
        self._plan_issues: list[str] = []
        try:
            self._plan = load_plan(self.plan_path, repo_root=self.repo_root)
        except PlanInvalid as exc:
            self._plan_issues = list(exc.issues)
        if self.head_sha is None:
            self.head_sha = git_head_sha(self.repo_root)

    # ── state ─────────────────────────────────────────────────────

    @property
    def plan(self) -> OperatorPlan | None:
        return self._plan

    @property
    def plan_digest(self) -> str:
        return self._plan.digest if self._plan is not None else _plan_file_digest(self.plan_path)

    def open_state(self) -> WorkflowState:
        return self.store.open(
            lane=self.lane, plan_digest=self.plan_digest, plan_path=str(self.plan_path)
        )

    def context(self, state: WorkflowState) -> StepContext:
        assert self._plan is not None
        ctx = StepContext(
            plan=self._plan,
            lane=self.lane,
            state=state,
            store=self.store,
            env=self._env,
            repo_root=self.repo_root,
            now=self.now,
            head_sha=self.head_sha,
        )
        for key, value in (self.context_overrides or {}).items():
            setattr(ctx, key, value)
        return ctx

    # ── running one step ───────────────────────────────────────────

    def run(self, step: str) -> StepRecord:
        if step not in STEPS:
            raise OrchestrationError(f"step-unknown:{step}: one of {', '.join(STEPS)}")
        started = _now()
        state = self.open_state()
        record = StepRecord(
            step=step, outcome="HOLD", lane=self.lane, started_at=started, expected=None
        )
        previous = state.steps.get(step)
        if previous is not None:
            record.attempts = previous.attempts + 1

        outcome = self._guard(step, state)
        if outcome is None:
            ctx = self.context(state)
            try:
                outcome = STEP_FUNCTIONS[step](ctx)
            except StateRefused as exc:
                outcome = StepOutcome.fail(
                    [f"state-refused:{str(exc).split(':', 1)[0]}"], str(exc)[:400]
                )
            except OrchestrationError as exc:
                outcome = StepOutcome.fail([str(exc).split(":", 1)[0]], str(exc)[:400])
            except Exception as exc:
                outcome = StepOutcome.fail(
                    [f"step-exception:{type(exc).__name__}"],
                    f"{type(exc).__name__}: {str(exc)[:300]}",
                )
        record.outcome = outcome.outcome
        record.issues = list(outcome.issues)
        record.evidence = list(outcome.evidence)
        record.next_command = outcome.next_command
        record.ids = dict(outcome.ids)
        record.detail = outcome.detail
        record.finished_at = _now()
        with self.store.transaction(state):
            state.steps[step] = record
            for key, value in outcome.ids.items():
                state.ids[key] = value
            for ref in outcome.evidence:
                state.evidence[f"{step}:{ref.get('kind')}"] = dict(ref)
            state.record_history(
                "step", step=step, outcome=record.outcome, issues=record.issues[:5]
            )
        return record

    def _guard(self, step: str, state: WorkflowState) -> StepOutcome | None:
        """Refusals BEFORE a step function runs: an invalid plan, unmet
        dependencies, a pending side effect no readback can adopt."""
        if self._plan is None:
            issues = [
                code("plan-invalid", self._plan_issues[0] if self._plan_issues else "unreadable")
            ]
            return StepOutcome.fail(
                issues + self._plan_issues[:20],
                "the plan document does not validate",
                "fix the plan document, then re-run",
            )
        if step in PAID_STEPS and (
            state.steps.get("plan") is None or state.steps["plan"].outcome != "PASS"
        ):
            return StepOutcome.hold(
                [code("plan-missing", "plan-step-not-passed")],
                self._cli("plan"),
                "a validated concrete plan is required before any provider / gateway step",
            )
        pending = [
            e
            for e in state.pending_side_effects()
            if e.step != step and e.kind in ("provision", "registration", "rollout")
        ]
        if pending and step not in ("cancel", "cleanup", "rollback", "drain"):
            first = pending[0]
            return StepOutcome.hold(
                [code("step-not-run", f"reconcile:{first.step}")],
                self._cli(first.step),
                f"a {first.kind} effect of step {first.step} is pending (lost response?) — re-run that step so it is reconciled by readback before anything else runs",
            )
        for dependency in DEPENDENCIES[step][self.lane]:
            done = state.steps.get(dependency)
            if (
                dependency == "train"
                and (state.steps.get("resume") or StepRecord("resume", "HOLD")).outcome == "PASS"
            ):
                continue  # a resumed run completed the training
            if done is None:
                return StepOutcome.hold(
                    [code("step-not-run", dependency)],
                    self._cli(dependency),
                    f"{step} needs {dependency} first",
                )
            if done.outcome not in _SATISFYING:
                blocked = done.issues[0] if done.issues else code("step-failed", dependency)
                return StepOutcome(
                    "HOLD" if done.outcome != "BLOCKED_REAL_ENV" else "BLOCKED_REAL_ENV",
                    [
                        blocked
                        if blocked.split(":", 1)[0] in _VOCAB
                        else code("step-failed", dependency)
                    ],
                    [],
                    done.next_command or self._cli(dependency),
                    {},
                    f"{dependency} is {done.outcome}: {done.detail}"[:400],
                )
        return None

    def _cli(self, step: str) -> str:
        fake = " --fake" if self.lane == "rehearsal" else ""
        return f"python ml/scripts/model_program_ops.py {step} --plan {self.plan_path} --state-dir {self.state_dir}{fake}"

    # ── status ─────────────────────────────────────────────────────

    def status(self) -> dict[str, Any]:
        state = self.store.load()
        moment = self.now or datetime.now(UTC)
        if state is None:
            return {
                "kind": "aivo.workflow-status/1",
                "lane": self.lane,
                "planPath": str(self.plan_path),
                "planDigest": self.plan_digest,
                "planValid": self._plan is not None,
                "planIssues": self._plan_issues,
                "workflowId": None,
                "steps": {},
                "readiness": {},
                "next": {
                    "readiness": "sourceComplete",
                    "status": "HOLD",
                    "blockedReason": code("plan-missing", "no-workflow-state"),
                    "nextAction": code("supply-plan"),
                    "nextCommand": self._cli("plan"),
                    "detail": "no workflow state in this directory",
                },
                "generatedAt": moment.strftime("%Y-%m-%dT%H:%M:%SZ"),
            }
        results = compute_readiness(
            state, now=moment, run_commands={s: self._cli(s) for s in STEPS}
        )
        readiness = {key: results[key].to_dict(moment) for key in READINESS_KEYS}
        return {
            "kind": "aivo.workflow-status/1",
            "lane": state.lane,
            "workflowId": state.workflow_id,
            "planPath": state.plan_path,
            "planDigest": state.plan_digest,
            "planValid": self._plan is not None,
            "planIssues": self._plan_issues,
            "steps": {name: rec.to_dict() for name, rec in state.steps.items()},
            "ids": dict(state.ids),
            "pendingSideEffects": [e.to_dict() for e in state.pending_side_effects()],
            "readiness": readiness,
            "next": overall_next_action(results),
            "vocabulary": vocabulary(),
            "generatedAt": moment.strftime("%Y-%m-%dT%H:%M:%SZ"),
        }


_VOCAB = frozenset(BLOCKED_REASONS)

__all__ = ["EXIT_BY_OUTCOME", "Workflow"]
