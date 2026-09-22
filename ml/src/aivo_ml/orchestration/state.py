"""Durable workflow state store (C12).

One JSON document per workflow under ``--state-dir`` (which must be OUTSIDE
the repository: state carries provider ids, claims and receipt references
that are private operator evidence). Writes are atomic (temp file +
``os.replace``) and serialised across processes with an ``fcntl`` lock, so
a controller that dies between two writes leaves either the old or the new
document — never a torn one.

The store holds NAMES and STATUS only where secrets are concerned: a
document with a credential-shaped value, or a secret-named key carrying
anything but a presence marker, is refused before it reaches disk
(:func:`secret_shaped_issues`).

Boundary protocol (requirement 1): a side effect is recorded as ``pending``
under its idempotency key BEFORE the call and ``committed`` (with the ids
the provider answered) AFTER it. A restart therefore sees exactly one of
three states per key — never started, pending (the response may have been
lost: reconcile through the module's own idempotency mechanism before any
retry) or committed (reuse the recorded ids; never repeat the effect).
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import os
import re
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.orchestration import REPO_ROOT

STATE_KIND = "aivo.workflow-state/1"
STATE_FILENAME = "workflow-state.json"
LOCK_FILENAME = "workflow-state.lock"
LANES: tuple[str, ...] = ("real", "rehearsal")
SIDE_EFFECT_KINDS: tuple[str, ...] = (
    "lease",
    "budget-reservation",
    "provision",
    "campaign",
    "claim",
    "checkpoint",
    "upload",
    "registration",
    "rollout",
    "rollback",
    "kill-switch",
    "drain",
    "terminate",
)
SIDE_EFFECT_STATUSES: tuple[str, ...] = ("pending", "committed", "failed")

_SECRET_NAMED_KEY_RE = re.compile(
    r"(_KEY|_SECRET|_TOKEN|PASSWORD|PASSWD|CREDENTIAL|APIKEY|API_KEY)(_V\d+)?$", re.I
)
_SECRET_REF_RE = re.compile(r"^\{\{\s*RUNPOD_SECRET_[A-Z0-9_]+\s*\}\}$")
_CREDENTIAL_RE = re.compile(
    r"(AKIA[0-9A-Z]{16}"
    r"|gh[pousr]_[A-Za-z0-9]{30,}"
    r"|eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----"
    r"|aw1\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})"
)
#: Values a secret-NAMED key may carry: presence markers, names, references.
_PRESENCE_VALUES = frozenset(
    {"present", "absent", "missing", "unreadable", "empty", "set", "unset", "", "name-only"}
)


class StateRefused(ValueError):
    """The store refused a request (state dir inside the repo, secret value, …)."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def canonical_digest(payload: Any) -> str:
    text = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def fingerprint(value: str | None) -> str | None:
    """A stable, non-reversible handle for an id that must not appear in
    shared evidence (pod ids, lease ids); ``None`` stays ``None``."""
    if not value:
        return None
    return "fp:" + hashlib.sha256(value.encode("utf-8")).hexdigest()[:16]


def secret_shaped_issues(doc: Any, path: str = "$") -> list[str]:
    """Every place a document carries what looks like a secret VALUE.

    * a secret-named key (``*_KEY``, ``*_TOKEN``, ``PASSWORD`` …) whose value is
      a non-empty string other than a presence marker, an environment-variable
      NAME or a ``{{ RUNPOD_SECRET_… }}`` reference;
    * any string value matching a well-known credential shape.
    """
    issues: list[str] = []
    if isinstance(doc, dict):
        for key, value in doc.items():
            here = f"{path}.{key}"
            if (
                isinstance(value, str)
                and _SECRET_NAMED_KEY_RE.search(str(key))
                and not _value_is_name_only(value)
            ):
                issues.append(f"secret-value-in-state:{here}")
                continue
            issues.extend(secret_shaped_issues(value, here))
    elif isinstance(doc, list):
        for index, item in enumerate(doc):
            issues.extend(secret_shaped_issues(item, f"{path}[{index}]"))
    elif isinstance(doc, str) and _CREDENTIAL_RE.search(doc):
        issues.append(f"credential-shaped-value:{path}")
    return issues


def _value_is_name_only(value: str) -> bool:
    text = value.strip()
    if text.lower() in _PRESENCE_VALUES:
        return True
    if _SECRET_REF_RE.match(text):
        return True
    # an environment-variable NAME (what a diagnostic legitimately records)
    return bool(re.fullmatch(r"[A-Z][A-Z0-9_]{2,}", text))


def inside_repository(path: Path, repo_root: Path = REPO_ROOT) -> bool:
    try:
        path.expanduser().resolve().relative_to(repo_root.resolve())
    except ValueError:
        return False
    return True


# ── records ───────────────────────────────────────────────────────────


@dataclass
class SideEffect:
    key: str
    kind: str
    step: str
    status: str
    request_digest: str
    began_at: str
    finished_at: str | None = None
    attempts: int = 1
    result: dict[str, Any] = field(default_factory=dict)
    detail: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "key": self.key,
            "kind": self.kind,
            "step": self.step,
            "status": self.status,
            "requestDigest": self.request_digest,
            "beganAt": self.began_at,
            "finishedAt": self.finished_at,
            "attempts": self.attempts,
            "result": dict(self.result),
            "detail": self.detail,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> SideEffect:
        return cls(
            key=str(raw.get("key") or ""),
            kind=str(raw.get("kind") or ""),
            step=str(raw.get("step") or ""),
            status=str(raw.get("status") or "pending"),
            request_digest=str(raw.get("requestDigest") or ""),
            began_at=str(raw.get("beganAt") or ""),
            finished_at=raw.get("finishedAt"),
            attempts=int(raw.get("attempts") or 1),
            result=dict(raw.get("result") or {}),
            detail=str(raw.get("detail") or ""),
        )


@dataclass
class StepRecord:
    step: str
    outcome: str
    issues: list[str] = field(default_factory=list)
    evidence: list[dict[str, Any]] = field(default_factory=list)
    next_command: str | None = None
    lane: str = "real"
    ids: dict[str, Any] = field(default_factory=dict)
    detail: str = ""
    started_at: str = ""
    finished_at: str = ""
    attempts: int = 1
    expected: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "step": self.step,
            "outcome": self.outcome,
            "issues": list(self.issues),
            "evidence": [dict(e) for e in self.evidence],
            "nextCommand": self.next_command,
            "lane": self.lane,
            "ids": dict(self.ids),
            "detail": self.detail,
            "startedAt": self.started_at,
            "finishedAt": self.finished_at,
            "attempts": self.attempts,
            "expected": self.expected,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> StepRecord:
        return cls(
            step=str(raw.get("step") or ""),
            outcome=str(raw.get("outcome") or "HOLD"),
            issues=[str(i) for i in raw.get("issues") or []],
            evidence=[dict(e) for e in raw.get("evidence") or [] if isinstance(e, dict)],
            next_command=raw.get("nextCommand"),
            lane=str(raw.get("lane") or "real"),
            ids=dict(raw.get("ids") or {}),
            detail=str(raw.get("detail") or ""),
            started_at=str(raw.get("startedAt") or ""),
            finished_at=str(raw.get("finishedAt") or ""),
            attempts=int(raw.get("attempts") or 1),
            expected=raw.get("expected"),
        )


@dataclass
class WorkflowState:
    workflow_id: str
    lane: str
    plan_digest: str
    plan_path: str
    created_at: str
    updated_at: str
    steps: dict[str, StepRecord] = field(default_factory=dict)
    side_effects: dict[str, SideEffect] = field(default_factory=dict)
    ids: dict[str, Any] = field(default_factory=dict)
    evidence: dict[str, dict[str, Any]] = field(default_factory=dict)
    history: list[dict[str, Any]] = field(default_factory=list)
    version: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": STATE_KIND,
            "workflowId": self.workflow_id,
            "lane": self.lane,
            "planDigest": self.plan_digest,
            "planPath": self.plan_path,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
            "version": self.version,
            "steps": {name: rec.to_dict() for name, rec in self.steps.items()},
            "sideEffects": {key: eff.to_dict() for key, eff in self.side_effects.items()},
            "ids": dict(self.ids),
            "evidence": {k: dict(v) for k, v in self.evidence.items()},
            "history": list(self.history),
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> WorkflowState:
        if raw.get("kind") != STATE_KIND:
            raise StateRefused(f"state-kind-mismatch:{raw.get('kind')!r}")
        lane = str(raw.get("lane") or "")
        if lane not in LANES:
            raise StateRefused(f"state-lane-unknown:{lane!r}")
        return cls(
            workflow_id=str(raw.get("workflowId") or ""),
            lane=lane,
            plan_digest=str(raw.get("planDigest") or ""),
            plan_path=str(raw.get("planPath") or ""),
            created_at=str(raw.get("createdAt") or ""),
            updated_at=str(raw.get("updatedAt") or ""),
            steps={
                str(k): StepRecord.from_dict(v)
                for k, v in (raw.get("steps") or {}).items()
                if isinstance(v, dict)
            },
            side_effects={
                str(k): SideEffect.from_dict(v)
                for k, v in (raw.get("sideEffects") or {}).items()
                if isinstance(v, dict)
            },
            ids=dict(raw.get("ids") or {}),
            evidence={
                str(k): dict(v)
                for k, v in (raw.get("evidence") or {}).items()
                if isinstance(v, dict)
            },
            history=[dict(h) for h in raw.get("history") or [] if isinstance(h, dict)],
            version=int(raw.get("version") or 0),
        )

    # ── side effects ──────────────────────────────────────────────

    def side_effect(self, key: str) -> SideEffect | None:
        return self.side_effects.get(key)

    def pending_side_effects(self) -> list[SideEffect]:
        return [e for e in self.side_effects.values() if e.status == "pending"]

    def record_history(self, event: str, **details: Any) -> None:
        self.history.append({"at": _now(), "event": event, **details})


# ── the store ──────────────────────────────────────────────────────────


class StateStore:
    """Load / save the workflow document under a cross-process lock."""

    def __init__(self, state_dir: str | Path, *, repo_root: Path = REPO_ROOT) -> None:
        directory = Path(state_dir).expanduser()
        if inside_repository(directory, repo_root):
            raise StateRefused(
                "state-dir-inside-repository: workflow state is private operator evidence; "
                "point --state-dir OUTSIDE the repository"
            )
        self.state_dir = directory
        self.path = directory / STATE_FILENAME
        self.lock_path = directory / LOCK_FILENAME

    # ── locking ───────────────────────────────────────────────────

    @contextlib.contextmanager
    def lock(self) -> Iterator[None]:
        self.state_dir.mkdir(parents=True, exist_ok=True)
        with self.lock_path.open("a+", encoding="utf-8") as handle:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)

    # ── io ────────────────────────────────────────────────────────

    def exists(self) -> bool:
        return self.path.is_file()

    def load(self) -> WorkflowState | None:
        if not self.path.is_file():
            return None
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise StateRefused(f"state-unreadable:{type(exc).__name__}") from exc
        if not isinstance(raw, dict):
            raise StateRefused("state-not-an-object")
        return WorkflowState.from_dict(raw)

    def save(self, state: WorkflowState) -> None:
        state.updated_at = _now()
        state.version += 1
        doc = state.to_dict()
        issues = secret_shaped_issues(doc)
        if issues:
            raise StateRefused("; ".join(issues))
        self.state_dir.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(self.path.name + f".{uuid.uuid4().hex}.tmp")
        tmp.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        os.replace(tmp, self.path)

    def initialise(self, *, lane: str, plan_digest: str, plan_path: str) -> WorkflowState:
        if lane not in LANES:
            raise StateRefused(f"lane-unknown:{lane!r}")
        moment = _now()
        state = WorkflowState(
            workflow_id=uuid.uuid4().hex,
            lane=lane,
            plan_digest=plan_digest,
            plan_path=plan_path,
            created_at=moment,
            updated_at=moment,
        )
        state.record_history("initialised", lane=lane, planDigest=plan_digest)
        self.save(state)
        return state

    def open(self, *, lane: str, plan_digest: str, plan_path: str) -> WorkflowState:
        """The existing workflow for this plan, or a fresh one. A state file
        written for another lane or another plan is refused, never merged."""
        state = self.load()
        if state is None:
            return self.initialise(lane=lane, plan_digest=plan_digest, plan_path=plan_path)
        if state.lane != lane:
            raise StateRefused(
                f"state-lane-mismatch:{state.lane}!={lane}: this state dir belongs to the "
                f"{state.lane} lane; use a separate --state-dir per lane"
            )
        if state.plan_digest != plan_digest:
            raise StateRefused(
                "state-plan-mismatch: the plan changed since this workflow started "
                f"({state.plan_digest[:23]}… != {plan_digest[:23]}…); a changed plan is a new "
                "workflow — use a fresh --state-dir or restore the original plan"
            )
        return state

    @contextlib.contextmanager
    def transaction(self, state: WorkflowState) -> Iterator[WorkflowState]:
        """Mutate ``state`` under the lock and persist it on exit."""
        with self.lock():
            yield state
            self.save(state)

    # ── boundary protocol ─────────────────────────────────────────

    def begin_side_effect(
        self,
        state: WorkflowState,
        *,
        key: str,
        kind: str,
        step: str,
        request: Any,
    ) -> tuple[SideEffect, str]:
        """Persist the intent BEFORE the effect. Returns ``(record, disposition)``
        where disposition is ``new`` (perform it), ``committed`` (reuse
        ``record.result``; never repeat) or ``pending`` (a previous attempt
        may have lost its response: reconcile before any retry)."""
        if kind not in SIDE_EFFECT_KINDS:
            raise StateRefused(f"side-effect-kind-unknown:{kind}")
        with self.lock():
            existing = state.side_effects.get(key)
            if existing is not None and existing.status == "committed":
                return existing, "committed"
            digest = canonical_digest(request)
            if existing is not None and existing.status == "pending":
                if existing.request_digest != digest:
                    raise StateRefused(
                        f"side-effect-request-drift:{key}: a pending effect is being retried "
                        "with a different request; reconcile the original first"
                    )
                existing.attempts += 1
                state.record_history("side-effect-retry", key=key, attempts=existing.attempts)
                self.save(state)
                return existing, "pending"
            record = SideEffect(
                key=key,
                kind=kind,
                step=step,
                status="pending",
                request_digest=digest,
                began_at=_now(),
            )
            state.side_effects[key] = record
            state.record_history("side-effect-begin", key=key, kind=kind, step=step)
            self.save(state)
            return record, "new"

    def commit_side_effect(
        self, state: WorkflowState, key: str, result: dict[str, Any], detail: str = ""
    ) -> SideEffect:
        with self.lock():
            record = state.side_effects.get(key)
            if record is None:
                raise StateRefused(f"side-effect-unknown:{key}")
            record.status = "committed"
            record.finished_at = _now()
            record.result = dict(result)
            record.detail = detail
            state.record_history("side-effect-commit", key=key, kind=record.kind)
            self.save(state)
            return record

    def fail_side_effect(self, state: WorkflowState, key: str, detail: str) -> SideEffect:
        with self.lock():
            record = state.side_effects.get(key)
            if record is None:
                raise StateRefused(f"side-effect-unknown:{key}")
            record.status = "failed"
            record.finished_at = _now()
            record.detail = detail
            state.record_history("side-effect-failed", key=key, kind=record.kind, detail=detail)
            self.save(state)
            return record


__all__ = [
    "LANES",
    "SIDE_EFFECT_KINDS",
    "SIDE_EFFECT_STATUSES",
    "STATE_FILENAME",
    "STATE_KIND",
    "SideEffect",
    "StateRefused",
    "StateStore",
    "StepRecord",
    "WorkflowState",
    "canonical_digest",
    "fingerprint",
    "inside_repository",
    "secret_shaped_issues",
]
