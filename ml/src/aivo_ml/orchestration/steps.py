"""The workflow steps (C12) — one function per operator step over the
repaired modules, each returning a typed :class:`StepOutcome`.

Every side effect (lease, provision, checkpoint, upload, registration,
rollout, rollback, kill switch, drain, terminate) goes through the state
store's boundary protocol (``begin_side_effect`` → effect → ``commit`` /
``fail``) under an idempotency key, so a crash or a lost response between
the two writes is visible on the next run as a *pending* effect that is
reconciled by READBACK before anything is retried — never by repeating it.

Two lanes share every step function:

* ``real`` — the provider is the REST v2 control plane behind
  ``infra/runpod/scripts/deploy.py`` (:class:`DeploymentLifecycle` with
  the budget ledger and watchdog lease), the gateway is model-serving-svc
  over HTTPS with per-scope token FILES (re-read per call, never logged),
  training runs on the Pod under the campaign service's lease
  (``aivo_ml.campaign`` / C07) and is observed here by readback;
* ``rehearsal`` — the in-memory control plane (:class:`FakeRunPodClient`,
  persisted between CLI invocations under the state dir), an in-memory
  gateway and a step-simulating trainer. Every artifact the rehearsal lane
  writes carries ``lane: rehearsal`` and the readiness ladder never trusts
  it (``evidence-rehearsal-only``): it exercises the driver, it is never a
  qualification receipt.

Stdlib + ``aivo_ml`` / ``aivo_runpod`` only; nothing here prints or stores
a secret VALUE (the state store refuses one).
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.orchestration import (
    ML_ROOT,
    REPO_ROOT,
    RUNPOD_SCRIPTS_DIR,
    ensure_runpod_importable,
)
from aivo_ml.orchestration.plan import OperatorPlan, cross_check_plan
from aivo_ml.orchestration.prerequisites import (
    BALANCER_ADMIN_TOKEN_ENV,
    EVAL_GATEWAY_TOKEN_ENV,
    EVAL_GATEWAY_URL_ENV,
    POD_ID_ENVS,
    PRIVATE_EVIDENCE_ENV,
    RUNPOD_KEY_ENV,
    PrerequisiteReport,
    private_evidence_dir,
    resolve_step_prerequisites,
)
from aivo_ml.orchestration.readiness import (
    READINESS_KEYS,
    code,
    compute_readiness,
    from_c13,
    traffic_refusals,
)
from aivo_ml.orchestration.state import (
    StateRefused,
    StateStore,
    WorkflowState,
    canonical_digest,
)

STEPS: tuple[str, ...] = (
    "plan",
    "preflight",
    "materialize",
    "qualify",
    "train",
    "resume",
    "cancel",
    "evaluate",
    "export",
    "register",
    "deploy-evaluation",
    "promote",
    "rollback",
    "drain",
    "cleanup",
)
#: Steps that touch the provider or the gateway — a validated plan is
#: REQUIRED and the real lane needs its credentials (names only here).
PAID_STEPS: frozenset[str] = frozenset(
    {
        "qualify",
        "train",
        "resume",
        "cancel",
        "evaluate",
        "export",
        "register",
        "deploy-evaluation",
        "promote",
        "rollback",
        "drain",
        "cleanup",
    }
)
#: Steps a step needs to have PASSED first (per lane).
DEPENDENCIES: dict[str, dict[str, tuple[str, ...]]] = {
    "plan": {"real": (), "rehearsal": ()},
    "preflight": {"real": ("plan",), "rehearsal": ("plan",)},
    "materialize": {"real": ("preflight",), "rehearsal": ("plan",)},
    "qualify": {"real": ("preflight",), "rehearsal": ("plan",)},
    "train": {"real": ("materialize", "qualify"), "rehearsal": ("materialize",)},
    "resume": {"real": (), "rehearsal": ()},  # its own precondition: a recorded checkpoint
    "cancel": {"real": (), "rehearsal": ()},
    "export": {"real": ("train",), "rehearsal": ("train",)},
    "deploy-evaluation": {"real": ("preflight",), "rehearsal": ("plan",)},
    "evaluate": {"real": ("deploy-evaluation",), "rehearsal": ("deploy-evaluation",)},
    "register": {"real": ("evaluate",), "rehearsal": ("evaluate",)},
    "promote": {"real": ("register",), "rehearsal": ("register",)},
    "rollback": {"real": (), "rehearsal": ()},
    "drain": {"real": (), "rehearsal": ()},
    "cleanup": {"real": (), "rehearsal": ()},
}
#: A dependency satisfied by these outcomes (PASS, or explicitly not applicable).
_SATISFYING: frozenset[str] = frozenset({"PASS", "NOT_APPLICABLE"})

EVIDENCE_DIRNAME = "evidence"
REHEARSAL_PLANE_FILENAME = "rehearsal-plane.json"
REHEARSAL_GATEWAY_FILENAME = "rehearsal-gateway.json"
REHEARSAL_STORE_DIRNAME = "rehearsal-store"
BUDGET_LEDGER_FILENAME = "budget-ledger.json"
RECEIPTS_DIRNAME = "runpod-receipts"
#: P09: the durable funded-operation store the resident supervisor owns.
OPERATIONS_DIRNAME = "operations"
REHEARSAL_NOTICE = (
    "REHEARSAL LANE: produced against in-memory fakes; exercises the driver only and "
    "is NEVER a real Pod, GPU, training or serving qualification receipt"
)
CAMPAIGN_ACTIVE_STATES: frozenset[str] = frozenset({"queued", "running", "checkpointed"})
CAMPAIGN_DONE_STATES: frozenset[str] = frozenset(
    {"completed", "evaluating", "qualified", "rejected", "deployed", "superseded"}
)
TRAFFIC_STAGES: tuple[str, ...] = ("canary", "production")
EVALUATION_STAGES: tuple[str, ...] = ("offline", "shadow")
CONSOLE_CAMPAIGNS = "/platform/intel/campaigns"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


def _as_dict(value: Any) -> dict[str, Any]:
    return dict(value) if isinstance(value, Mapping) else {}


def _load_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


# ── outcomes ───────────────────────────────────────────────────────────


@dataclass
class StepOutcome:
    outcome: str
    issues: list[str] = field(default_factory=list)
    evidence: list[dict[str, Any]] = field(default_factory=list)
    next_command: str | None = None
    ids: dict[str, Any] = field(default_factory=dict)
    detail: str = ""

    @classmethod
    def blocked(
        cls, issues: Sequence[str], next_command: str | None, detail: str = ""
    ) -> StepOutcome:
        return cls("BLOCKED_REAL_ENV", list(issues), [], next_command, {}, detail)

    @classmethod
    def fail(
        cls, issues: Sequence[str], detail: str = "", next_command: str | None = None
    ) -> StepOutcome:
        return cls("FAIL", list(issues), [], next_command, {}, detail)

    @classmethod
    def hold(cls, issues: Sequence[str], next_command: str | None, detail: str = "") -> StepOutcome:
        return cls("HOLD", list(issues), [], next_command, {}, detail)


# ── context ────────────────────────────────────────────────────────────


RunnerFn = Callable[[list[str], Mapping[str, str], Path], tuple[int, str, str]]


def subprocess_runner(argv: list[str], env: Mapping[str, str], cwd: Path) -> tuple[int, str, str]:
    """Run an operator script; stdout/stderr are captured, never a secret
    (the scripts print names and status only, and argv carries no value)."""
    proc = subprocess.run(  # noqa: S603 — argv is built from repository paths and plan fields
        argv, cwd=str(cwd), env=dict(env), capture_output=True, text=True, check=False
    )
    return proc.returncode, proc.stdout, proc.stderr


@dataclass
class StepContext:
    plan: OperatorPlan
    lane: str
    state: WorkflowState
    store: StateStore
    env: Mapping[str, str]
    repo_root: Path = REPO_ROOT
    now: datetime | None = None
    head_sha: str | None = None
    runner: RunnerFn = subprocess_runner
    provider: ProviderPlane | None = None
    gateway: GatewayLike | None = None
    trainer: RehearsalTrainer | None = None
    sleep: Callable[[float], None] = time.sleep
    #: real lane: seconds between the bounded canary checks
    canary_checks: int = 3
    canary_interval_seconds: float = 5.0

    @property
    def rehearsal(self) -> bool:
        return self.lane == "rehearsal"

    @property
    def state_dir(self) -> Path:
        return self.store.state_dir

    @property
    def evidence_dir(self) -> Path:
        path = self.state_dir / EVIDENCE_DIRNAME
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def private_dir(self) -> Path:
        """Where PRIVATE Pod evidence goes (receipts, materializations):
        the plan's / env's private evidence dir, else the state dir."""
        private = private_evidence_dir(self.plan, self.env)
        return private if private is not None else self.state_dir

    def cli(self, step: str) -> str:
        fake = " --fake" if self.rehearsal else ""
        return (
            f"python ml/scripts/model_program_ops.py {step} --plan {self.plan.path} "
            f"--state-dir {self.state_dir}{fake}"
        )

    def write_evidence(
        self,
        name: str,
        kind: str,
        document: Mapping[str, Any],
        *,
        producer: str,
        observed_at: str | None = None,
        outcome: str | None = None,
    ) -> dict[str, Any]:
        """Write ``document`` under the evidence dir and return its ref (with
        digest + instant). Rehearsal artifacts are marked so they can never be
        read as real receipts."""
        doc = dict(document)
        doc.setdefault("kind", kind)
        doc["lane"] = self.lane
        if self.rehearsal:
            doc["rehearsalNotice"] = REHEARSAL_NOTICE
        path = self.evidence_dir / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        return {
            "ref": str(path),
            "kind": kind,
            "digest": _sha256_file(path),
            "observedAt": observed_at or _now(),
            "lane": self.lane,
            "producer": producer,
            "outcome": outcome,
        }

    def evidence_ref(
        self, path: Path, kind: str, *, producer: str, outcome: str | None = None
    ) -> dict[str, Any]:
        return {
            "ref": str(path),
            "kind": kind,
            "digest": _sha256_file(path) if path.is_file() else None,
            "observedAt": _now(),
            "lane": self.lane,
            "producer": producer,
            "outcome": outcome,
        }


# ── provider plane (RunPod control plane through the C01-C04 lifecycle) ─


class ProviderPlane:
    """The deployment lifecycle over ONE client: the real REST v2 transport
    or the persisted in-memory rehearsal plane."""

    def __init__(self, ctx: StepContext) -> None:
        ensure_runpod_importable()
        from aivo_runpod.budget import BudgetLedger
        from aivo_runpod.lifecycle import DeploymentLifecycle
        from aivo_runpod.operations import OperationPolicy, OperationStore

        self.ctx = ctx
        self.fake = ctx.rehearsal
        self.plane_path = ctx.state_dir / REHEARSAL_PLANE_FILENAME
        self.receipts_dir = ctx.private_dir / RECEIPTS_DIRNAME
        self.receipts_dir.mkdir(parents=True, exist_ok=True)
        self.ledger_path = ctx.state_dir / BUDGET_LEDGER_FILENAME
        cap = ctx.plan.budget.get("aggregateCapUsd")
        self.ledger = BudgetLedger(self.ledger_path, float(cap) if cap is not None else None)
        self.client = self._client()
        self.lease_path: Path | None = None
        # P09: funded creates run against the durable operation store. The
        # REAL lane needs an independent resident supervisor on it
        # (``deploy.py supervisor run --state-dir <state>/operations
        # --budget-ledger <state>/<ledger>``); only the rehearsal lane runs
        # an inline rehearsal supervisor over the in-memory plane.
        self.operations_dir = ctx.state_dir / OPERATIONS_DIRNAME
        self.operations = OperationStore(self.operations_dir)
        self.supervisor: Any = None
        on_wait = None
        if self.fake:
            from aivo_runpod.supervisor import Supervisor

            self.supervisor = Supervisor(
                self.operations,
                self.client,
                self.ledger,
                lane="rehearsal",
                mode="inline-rehearsal",
                policy=OperationPolicy.rehearsal(),
            )
            self.supervisor.register(takeover=True)
            on_wait = self.supervisor.tick
        self.lifecycle = DeploymentLifecycle(
            self.client,
            self.receipts_dir,
            watchdog_lease=None,
            budget_ledger=self.ledger,
            admission=self._admission(),
            state_dir=ctx.state_dir / "drain",
            expected_volume_owner=ctx.plan.doc.get("expectedVolumeOwner") or None,
            operations=self.operations,
            lane="rehearsal" if self.fake else "real",
            operation_policy=OperationPolicy.rehearsal()
            if self.fake
            else OperationPolicy.from_contract(),
            on_wait=on_wait,
        )

    def supervisor_command(self) -> str:
        return (
            "python3 infra/runpod/scripts/deploy.py supervisor run "
            f"--state-dir {self.operations_dir} --budget-ledger {self.ledger_path}   "
            "# resident, on a separate operator host/process"
        )

    def unresolved(self) -> list[dict[str, Any]]:
        """Open funded operations that are NOT simply running under
        supervision (a pending shutdown, an unknown outcome, a quarantine),
        and every operation record the store cannot parse (it may be a
        funded Pod nobody enforces — never a silent PASS)."""
        from aivo_runpod.operations import CLOSED_STATES

        records, unreadable = self.operations.scan()
        return [
            *(
                {"operationId": op.get("operationId"), "state": op.get("state")}
                for op in records
                if op.get("state") not in CLOSED_STATES
                and op.get("state") not in ("running", "intent-recorded", "acknowledged")
            ),
            *(
                {"operationId": row["operationId"], "state": "record-unreadable"}
                for row in unreadable
            ),
        ]

    def _client(self) -> Any:
        if self.fake:
            from aivo_runpod.client import FakeRunPodClient

            client = FakeRunPodClient()
            raw = _load_json(self.plane_path)
            if isinstance(raw, dict):
                client.pods = dict(raw.get("pods") or {})
                client._by_key = dict(raw.get("byKey") or {})
                client.volumes = dict(raw.get("volumes") or {})
                client._counter = int(raw.get("counter") or 0)
            return client
        scripts = str(RUNPOD_SCRIPTS_DIR)
        if scripts not in sys.path:
            sys.path.insert(0, scripts)
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "aivo_runpod_scripts_deploy", RUNPOD_SCRIPTS_DIR / "deploy.py"
        )
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.real_client()

    def _admission(self) -> Any:
        from aivo_runpod.drain import FakeAdmission, HttpBalancerAdmission

        urls = self.ctx.plan.balancer_urls
        if urls and not self.fake:
            return HttpBalancerAdmission(urls)
        if self.fake:
            return FakeAdmission(replicas=2)
        return None

    def persist(self) -> None:
        if not self.fake:
            return
        doc = {
            "kind": "aivo.rehearsal-plane/1",
            "rehearsalNotice": REHEARSAL_NOTICE,
            "pods": self.client.pods,
            "byKey": self.client._by_key,
            "volumes": self.client.volumes,
            "counter": self.client._counter,
        }
        self.plane_path.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")

    def load_config(self, template: Path) -> Any:
        """The committed template. The rehearsal lane pins every UNPINNED
        network-volume binding to an obviously synthetic ``rehearsal-vol-*``
        id so the in-memory plane can hold it; the real lane never fills a
        provider id (an unpinned template is refused by the lifecycle)."""
        import dataclasses

        from aivo_runpod.sync import load_config_file

        config = load_config_file(template)
        if self.fake:
            bindings = tuple(
                dataclasses.replace(b, resource_id=f"rehearsal-vol-{b.purpose}")
                if b.is_network_volume and not b.pinned
                else b
                for b in config.storage_bindings
            )
            if bindings != tuple(config.storage_bindings):
                config = dataclasses.replace(config, storage_bindings=bindings)
            self.client.seed_rehearsal(config)
        return config

    def start_lease(self, deployment: str, ttl_seconds: int = 900) -> dict[str, Any]:
        """ONE lease per deployment under the state dir (``leases/<name>/``);
        an expired or foreign lease is replaced, an active one is reused."""
        from aivo_runpod.watchdog import lease_path, read_lease, start_lease

        lease_dir = self.ctx.state_dir / "leases" / deployment
        lease_dir.mkdir(parents=True, exist_ok=True)
        self.lease_path = lease_path(lease_dir)
        existing = read_lease(self.lease_path)
        now = datetime.now(UTC)
        expired = True
        if existing is not None and existing.deployment == deployment:
            with contextlib.suppress(ValueError):
                expires = datetime.fromisoformat(str(existing.expires_at).replace("Z", "+00:00"))
                expired = expires <= now
        lease = (
            existing
            if existing is not None and not expired
            else start_lease(lease_dir, deployment, ttl_seconds)
        )
        self.lifecycle.watchdog_lease = self.lease_path
        return lease.to_dict()

    def adoptable_pod_id_for(self, config: Any) -> str | None:
        """The Pod a RESUMED provision may adopt (P09): only the Pod of THIS
        idempotency key's funded operation, under THIS configuration, in
        state ``running`` — bound, positively observed (identity, storage /
        data center, price) and owned by the supervisor. A same-named Pod on
        the provider is never adopted by name alone: one whose operation is
        still unverified, quarantined or shutting down, or that no operation
        accounts for, returns ``None`` so the provision re-enters the funded
        executor, which RESUMES the open operation (reconcile / observe /
        stop) and never reports it as a usable training Pod."""
        op = self.operations.open_for_key(str(config.idempotency_key))
        if op is None or op.get("state") != "running":
            return None
        if op.get("configDigest") != config.digest():
            return None
        pod_id = str((op.get("pod") or {}).get("id") or "")
        return pod_id or None

    def pod_id_for(self, config: Any) -> str | None:
        """A live same-named Pod on the plane, by name — a READ for the drain
        step only (draining a replica through admission spends nothing and
        commits nothing). Never used to adopt a provisioned Pod: see
        :meth:`adoptable_pod_id_for`."""
        try:
            pods = self.client.list_pods(config.name)
        except Exception:
            return None
        for pod in pods or []:
            if str(pod.get("name") or "") == config.name and str(
                pod.get("desiredStatus") or ""
            ) not in ("TERMINATED",):
                return str(pod.get("id") or "") or None
        return None


# ── gateway (model-serving-svc) ───────────────────────────────────────


class GatewayError(RuntimeError):
    def __init__(self, status: int, body: str):
        super().__init__(f"gateway refused ({status}): {body[:300]}")
        self.status = status
        self.body = body


class GatewayLike:
    """What the steps need from the registry / rollout gateway."""

    def deployments(self, model_id: str) -> list[dict[str, Any]]:
        raise NotImplementedError

    def register(self, payload: Mapping[str, Any], *, scope: str) -> dict[str, Any]:
        raise NotImplementedError

    def rollback(self, deployment_id: str) -> dict[str, Any]:
        raise NotImplementedError

    def kill_switch(self, model_id: str, *, engaged: bool, reason: str) -> dict[str, Any]:
        raise NotImplementedError

    def campaign(self, campaign_id: str) -> dict[str, Any] | None:
        raise NotImplementedError

    def readiness(self) -> dict[str, Any] | None:
        raise NotImplementedError


class RehearsalGateway(GatewayLike):
    """An in-memory registry persisted under the state dir."""

    def __init__(self, path: Path):
        self.path = path
        raw = _load_json(path)
        self.doc: dict[str, Any] = (
            raw if isinstance(raw, dict) else {"deployments": [], "killSwitch": {}, "campaigns": {}}
        )

    def _save(self) -> None:
        self.doc["kind"] = "aivo.rehearsal-gateway/1"
        self.doc["rehearsalNotice"] = REHEARSAL_NOTICE
        self.path.write_text(json.dumps(self.doc, indent=2, sort_keys=True) + "\n")

    def deployments(self, model_id: str) -> list[dict[str, Any]]:
        return [dict(d) for d in self.doc["deployments"] if d.get("modelId") == model_id]

    def register(self, payload: Mapping[str, Any], *, scope: str) -> dict[str, Any]:
        wanted = "promote" if payload.get("stage") in TRAFFIC_STAGES else "binding.register"
        if scope != wanted:
            raise GatewayError(403, json.dumps({"reason": f"scope-required:{wanted}"}))
        if payload.get("stage") in TRAFFIC_STAGES and not payload.get("rollbackDeploymentId"):
            raise GatewayError(422, json.dumps({"issues": ["rollback-target-required"]}))
        deployment_id = str(
            payload.get("deploymentId")
            or "reh_"
            + canonical_digest({k: payload[k] for k in ("modelId", "stage", "artifactDigest")})[
                7:19
            ]
        )
        for existing in self.doc["deployments"]:
            if existing["deploymentId"] == deployment_id:
                return {**existing, "idempotent": True}
        for existing in self.doc["deployments"]:
            if existing.get("modelId") == payload.get("modelId") and existing.get(
                "stage"
            ) == payload.get("stage"):
                existing["active"] = False
        record = {
            "deploymentId": deployment_id,
            "modelId": payload.get("modelId"),
            "modelVersion": payload.get("modelVersion"),
            "artifactDigest": payload.get("artifactDigest"),
            "stage": payload.get("stage"),
            "identityKind": payload.get("identityKind", "aivo_derivative"),
            "gatewayRoute": payload.get("gatewayRoute"),
            "rollbackDeploymentId": payload.get("rollbackDeploymentId"),
            "active": True,
            "activatedAt": _now(),
            "ready": True,
        }
        self.doc["deployments"].append(record)
        self._save()
        return dict(record)

    def rollback(self, deployment_id: str) -> dict[str, Any]:
        for existing in self.doc["deployments"]:
            if existing["deploymentId"] == deployment_id:
                target = existing.get("rollbackDeploymentId")
                if not target:
                    raise GatewayError(422, json.dumps({"issues": ["no-rollback-target"]}))
                existing["active"] = False
                for candidate in self.doc["deployments"]:
                    if candidate["deploymentId"] == target:
                        candidate["active"] = True
                self._save()
                return {"rolledBack": deployment_id, "activated": target}
        raise GatewayError(404, json.dumps({"issues": ["deployment-unknown"]}))

    def kill_switch(self, model_id: str, *, engaged: bool, reason: str) -> dict[str, Any]:
        self.doc["killSwitch"][model_id] = {"engaged": engaged, "reason": reason, "at": _now()}
        self._save()
        return dict(self.doc["killSwitch"][model_id])

    def campaign(self, campaign_id: str) -> dict[str, Any] | None:
        raw = self.doc["campaigns"].get(campaign_id)
        return dict(raw) if isinstance(raw, dict) else None

    def readiness(self) -> dict[str, Any] | None:
        return {"ready": True, "lane": "rehearsal"}


class HttpGateway(GatewayLike):
    """model-serving-svc over HTTP(S). Tokens come from the per-scope token
    FILES the plan names (re-read per call); the value never reaches a
    log, an argv or the state."""

    def __init__(self, base_url: str, token_files: Mapping[str, str], timeout: float = 30.0):
        self.base_url = base_url.rstrip("/")
        self.token_files = dict(token_files)
        self.timeout = timeout

    def _token(self, scope: str) -> str:
        path = self.token_files.get(scope)
        if not path:
            raise GatewayError(0, json.dumps({"reason": f"token-file-not-configured:{scope}"}))
        try:
            value = Path(path).read_text(encoding="utf-8").strip()
        except OSError as exc:
            raise GatewayError(0, json.dumps({"reason": f"token-file-unreadable:{scope}"})) from exc
        if not value:
            raise GatewayError(0, json.dumps({"reason": f"token-file-empty:{scope}"}))
        return value

    def _call(self, method: str, path: str, *, scope: str, body: Any = None) -> Any:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        request = urllib.request.Request(  # noqa: S310 — https gateway from the plan
            self.base_url + path,
            data=data,
            method=method,
            headers={
                "Authorization": f"Bearer {self._token(scope)}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:  # noqa: S310
                raw = response.read().decode("utf-8")
        except urllib.error.HTTPError as exc:
            raise GatewayError(exc.code, exc.read().decode("utf-8", "replace")) from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise GatewayError(0, f"transport:{type(exc).__name__}") from exc
        return json.loads(raw) if raw else {}

    def deployments(self, model_id: str) -> list[dict[str, Any]]:
        query = urllib.parse.urlencode({"modelId": model_id})
        out = self._call("GET", f"/deployments?{query}", scope="read")
        rows = out.get("deployments") if isinstance(out, dict) else out
        return [dict(r) for r in rows or [] if isinstance(r, dict)]

    def register(self, payload: Mapping[str, Any], *, scope: str) -> dict[str, Any]:
        return _as_dict(
            self._call("POST", "/internal/deployments", scope=scope, body=dict(payload))
        )

    def rollback(self, deployment_id: str) -> dict[str, Any]:
        return _as_dict(
            self._call(
                "POST", f"/internal/deployments/{deployment_id}/rollback", scope="rollback", body={}
            )
        )

    def kill_switch(self, model_id: str, *, engaged: bool, reason: str) -> dict[str, Any]:
        return _as_dict(
            self._call(
                "POST",
                "/internal/kill-switch",
                scope="kill-switch",
                body={"modelId": model_id, "engaged": engaged, "reason": reason},
            )
        )

    def campaign(self, campaign_id: str) -> dict[str, Any] | None:
        """The C13 ``campaign-detail/1`` DTO (blocked reason + next actions
        included); the raw campaign route when the status surface is absent."""
        for path in (
            f"/model-program/status/campaigns/{campaign_id}",
            f"/model-program/campaigns/{campaign_id}",
        ):
            try:
                out = self._call("GET", path, scope="read")
            except GatewayError as exc:
                if exc.status == 404:
                    continue
                raise
            doc = _as_dict(
                out.get("campaign") if isinstance(out, dict) and "campaign" in out else out
            )
            if doc:
                return doc
        return None

    def readiness(self) -> dict[str, Any] | None:
        try:
            return _as_dict(self._call("GET", "/readiness", scope="read"))
        except GatewayError:
            return None


def open_gateway(ctx: StepContext) -> GatewayLike:
    if ctx.gateway is not None:
        return ctx.gateway
    if ctx.rehearsal:
        ctx.gateway = RehearsalGateway(ctx.state_dir / REHEARSAL_GATEWAY_FILENAME)
        return ctx.gateway
    gateway = ctx.plan.gateway
    url_env = str(gateway.get("urlEnv") or "AIVO_MODEL_PROGRAM_URL")
    base = (ctx.env.get(url_env) or "").strip()
    files = {
        scope: (ctx.env.get(str(env_name)) or "").strip()
        for scope, env_name in dict(gateway.get("tokenFileEnv") or {}).items()
    }
    ctx.gateway = HttpGateway(base, {k: v for k, v in files.items() if v})
    return ctx.gateway


def open_provider(ctx: StepContext) -> ProviderPlane:
    if ctx.provider is None:
        ctx.provider = ProviderPlane(ctx)
    return ctx.provider


# ── boundary helper ───────────────────────────────────────────────────


def side_effect(
    ctx: StepContext,
    *,
    key: str,
    kind: str,
    step: str,
    request: Any,
    perform: Callable[[], dict[str, Any]],
    reconcile: Callable[[], dict[str, Any] | None] | None = None,
) -> tuple[dict[str, Any], str]:
    """Run ``perform`` exactly once for ``key``. Returns ``(result, disposition)``
    where disposition is ``new`` / ``committed`` (reused) / ``reconciled``
    (a pending effect was found by readback and adopted, never repeated).
    A pending effect that readback cannot find is retried (the effect
    itself is idempotent by key at the provider / gateway)."""
    record, disposition = ctx.store.begin_side_effect(
        ctx.state, key=key, kind=kind, step=step, request=request
    )
    if disposition == "committed":
        return dict(record.result), "committed"
    if disposition == "pending" and reconcile is not None:
        found = reconcile()
        if found is not None:
            ctx.store.commit_side_effect(ctx.state, key, found, "reconciled-by-readback")
            return dict(found), "reconciled"
    try:
        result = perform()
    except Exception as exc:
        ctx.store.fail_side_effect(ctx.state, key, f"{type(exc).__name__}: {str(exc)[:200]}")
        raise
    ctx.store.commit_side_effect(ctx.state, key, result)
    return dict(result), "new"


# ── the rehearsal trainer ─────────────────────────────────────────────


class RehearsalTrainer:
    """Simulates the campaign runner: one checkpoint per step persisted to
    a local write-once store with readback, interrupted at the plan's
    ``rehearsal.interruptAtStep`` on the first run, resumed from the
    recorded remote checkpoint afterwards. No model, no gradients — a
    driver exercise, marked as such on every artifact."""

    def __init__(self, ctx: StepContext):
        ensure_runpod_importable()
        from aivo_runpod.storage import LocalDirArtifactStore

        self.ctx = ctx
        self.store = LocalDirArtifactStore(root=ctx.state_dir / REHEARSAL_STORE_DIRNAME)
        rehearsal = _as_dict(ctx.plan.doc.get("rehearsal"))
        self.total = int(rehearsal.get("totalSteps") or 4)
        self.interrupt_at = rehearsal.get("interruptAtStep")
        self.run_id = str(ctx.plan.training.get("runId") or "bounded-01")
        self.campaign = str(ctx.plan.training.get("campaignId") or "rehearsal-campaign")

    def _checkpoint(self, step: int) -> dict[str, Any]:
        scratch = self.ctx.state_dir / "rehearsal-scratch"
        scratch.mkdir(parents=True, exist_ok=True)
        path = scratch / f"step-{step:06d}.pt"
        path.write_bytes(f"rehearsal-checkpoint:{self.campaign}:{self.run_id}:{step}\n".encode())
        digest = _sha256_file(path)
        manifest = scratch / f"step-{step:06d}.pt.manifest.json"
        manifest.write_text(
            json.dumps(
                {
                    "kind": "adapter-run-checkpoint/1",
                    "step": step,
                    "sha256": digest,
                    "lane": "rehearsal",
                }
            )
        )
        manifest_digest = _sha256_file(manifest)
        prefix = f"checkpoints/{self.campaign}/{self.run_id}/step-{step}"
        key = f"{prefix}/{digest[7:]}/{path.name}"
        manifest_key = f"{prefix}/{manifest_digest[7:]}/{manifest.name}"
        self.store.put(key, path)
        self.store.put(manifest_key, manifest)
        readback = scratch / "readback.pt"
        self.store.get(key, readback)
        if _sha256_file(readback) != digest:
            raise RuntimeError("rehearsal-readback-mismatch")
        readback.unlink()
        return {
            "step": step,
            "sha256": digest,
            "remoteKey": key,
            "manifestKey": manifest_key,
            "verifiedAt": _now(),
        }

    def run(self, *, from_step: int, allow_interrupt: bool) -> dict[str, Any]:
        """Steps ``from_step+1 .. total``; returns ``{"status", "checkpoint", "steps"}``."""
        last: dict[str, Any] | None = None
        for step in range(from_step + 1, self.total + 1):
            key = f"checkpoint:{self.campaign}:{self.run_id}:{step}"

            def perform(step: int = step) -> dict[str, Any]:
                return self._checkpoint(step)

            last, _ = side_effect(
                self.ctx,
                key=key,
                kind="checkpoint",
                step="train",
                request={"step": step, "runId": self.run_id},
                perform=perform,
            )
            if allow_interrupt and self.interrupt_at is not None and step == int(self.interrupt_at):
                return {"status": "interrupted", "checkpoint": last, "steps": step}
        return {"status": "completed", "checkpoint": last, "steps": self.total}


# ── steps ─────────────────────────────────────────────────────────────


def _issues_from_prereqs(report: PrerequisiteReport) -> StepOutcome | None:
    if report.ok:
        return None
    return StepOutcome.blocked(
        report.issues(),
        report.next_command(),
        "missing inputs (names only): " + ", ".join(p.name for p in report.missing()),
    )


def _script(ctx: StepContext, argv: list[str], *, cwd: Path | None = None) -> tuple[int, str, str]:
    env = dict(ctx.env)
    env.setdefault("PYTHONPATH", str(ML_ROOT / "src"))
    return ctx.runner([sys.executable, *argv], env, cwd or ctx.repo_root)


def _json_from_stdout(stdout: str) -> dict[str, Any]:
    text = stdout.strip()
    if not text:
        return {}
    for candidate in (text, text[text.find("{") :] if "{" in text else ""):
        with contextlib.suppress(ValueError):
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
    return {}


def step_plan(ctx: StepContext) -> StepOutcome:
    issues = cross_check_plan(ctx.plan, head_sha=ctx.head_sha)
    validation = {
        "planId": ctx.plan.plan_id,
        "planDigest": ctx.plan.digest,
        "planPath": str(ctx.plan.path),
        "environment": ctx.plan.environment,
        "issues": issues,
        "headSha": ctx.head_sha,
        "validatedAt": _now(),
    }
    evidence = [
        ctx.write_evidence(
            "plan-validation.json",
            "aivo.plan-validation/1",
            validation,
            producer="model_program_ops plan",
            outcome="refused" if issues else "ok",
        )
    ]
    if issues:
        return StepOutcome(
            "FAIL", issues, evidence, None, {}, "the plan disagrees with the committed artifacts"
        )
    # the C01 compiler: check every executable field of the named templates
    argv = [
        str(RUNPOD_SCRIPTS_DIR / "deploy.py"),
        "check-target",
        "--config",
        str(ctx.plan.template_path),
        "--environment",
        ctx.plan.environment,
        "--allow-unpinned",
    ]
    rc, stdout, stderr = _script(ctx, argv)
    target_dir = ctx.evidence_dir / "release-target"
    rc2, stdout2, _stderr2 = _script(
        ctx,
        [
            str(RUNPOD_SCRIPTS_DIR / "deploy.py"),
            "compile",
            "--config",
            str(ctx.plan.template_path),
            "--environment",
            ctx.plan.environment,
            "--out-dir",
            str(target_dir),
        ],
    )
    compiled = _json_from_stdout(stdout2)
    evidence.append(
        ctx.write_evidence(
            "release-target/summary.json",
            "aivo.release-target/1",
            {"checkTarget": _json_from_stdout(stdout), "compile": compiled, "exitCodes": [rc, rc2]},
            producer="infra/runpod/scripts/deploy.py compile",
            outcome="ok" if rc == 0 else "refused",
        )
    )
    if rc != 0:
        return StepOutcome(
            "FAIL",
            [f"release-target-refused:{ctx.plan.template_path.name}"],
            evidence,
            None,
            {"planDigest": ctx.plan.digest},
            (stderr or stdout)[-600:],
        )
    unresolved = (
        compiled.get("unresolved") or _as_dict(compiled.get("summary")).get("unresolved") or []
    )
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("preflight"),
        {"planDigest": ctx.plan.digest, "planId": ctx.plan.plan_id},
        f"plan validated; {len(unresolved) if isinstance(unresolved, list) else unresolved} "
        "executable field(s) still unresolved by design until the real readbacks exist",
    )


def step_preflight(ctx: StepContext) -> StepOutcome:
    reports = {
        step: resolve_step_prerequisites(
            step, ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
        )
        for step in STEPS
    }
    gates: list[dict[str, Any]] = []
    node = shutil.which("node")
    for gate in ("check-runpod-release-target.mjs", "check-image-evidence-policy.mjs"):
        script = ctx.repo_root / "scripts" / "ci" / gate
        if node is None or not script.is_file():
            gates.append({"gate": gate, "status": "skipped", "reason": "node-or-script-missing"})
            continue
        rc, stdout, stderr = ctx.runner([node, str(script)], dict(ctx.env), ctx.repo_root)
        gates.append(
            {
                "gate": gate,
                "status": "PASS" if rc == 0 else "FAIL",
                "tail": (stdout or stderr)[-400:],
            }
        )
    document = {
        "planId": ctx.plan.plan_id,
        "steps": {name: report.to_dict() for name, report in reports.items()},
        "gates": gates,
        "generatedAt": _now(),
    }
    own = reports["preflight"]
    evidence = [
        ctx.write_evidence(
            "preflight-report.json",
            "aivo.preflight-report/1",
            document,
            producer="model_program_ops preflight",
            outcome="ok" if own.ok else "blocked",
        )
    ]
    failed_gates = [g["gate"] for g in gates if g["status"] == "FAIL"]
    if failed_gates:
        return StepOutcome(
            "FAIL", [f"ci-gate-failed:{g}" for g in failed_gates], evidence, None, {}, ""
        )
    blocked = _issues_from_prereqs(own)
    if blocked is not None:
        blocked.evidence = evidence
        return blocked
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("materialize"),
        {},
        "every named input for preflight is present",
    )


def _release_receipt(ctx: StepContext) -> tuple[Path | None, dict[str, Any]]:
    release_dir = ctx.plan.repo_path("training", "releaseDir")
    if release_dir is None:
        return None, {}
    receipt = _load_json(release_dir / "release-receipt.json")
    return release_dir, receipt if isinstance(receipt, dict) else {}


def step_materialize(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites(
            "materialize", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
        )
    )
    if blocked is not None:
        return blocked
    from aivo_ml.receipts import keyring_from_env
    from aivo_ml.training.materialize import (
        ArtifactStoreSource,
        MaterializationRequest,
        RepositoryPackageSource,
        materialize,
    )

    release_dir, receipt = _release_receipt(ctx)
    if release_dir is None or not receipt:
        return StepOutcome.fail(
            ["release-receipt-missing"],
            "the plan's training.releaseDir has no release-receipt.json",
        )
    training = ctx.plan.training
    dest = (
        ctx.private_dir
        / "materialized"
        / str(training.get("releaseId") or "release").replace("/", "_")
    )
    source: Any
    if training.get("releaseSource") == "artifact-store" and not ctx.rehearsal:
        ensure_runpod_importable()
        from aivo_runpod.storage import S3ArtifactStore

        source = ArtifactStoreSource(
            S3ArtifactStore(
                bucket=str(training.get("releaseStoreBucket") or ""),
                endpoint_url=training.get("releaseStoreEndpoint") or None,
            )
        )
    else:
        source = RepositoryPackageSource(release_dir)
    revocation = ctx.plan.repo_path("training", "revocationList")
    keyring = keyring_from_env() if not ctx.rehearsal else None
    dataset_receipt = _as_dict(_load_json(release_dir / "bundle" / "datasetReceipt.json"))
    request = MaterializationRequest(
        release_id=str(training.get("releaseId") or receipt.get("releaseId") or ""),
        release_dir=release_dir,
        expected_release_manifest_digest=str(receipt.get("releaseManifestDigest") or ""),
        expected_dataset_manifest_digest=str(
            receipt.get("datasetManifestDigest")
            or dataset_receipt.get("datasetManifestDigest")
            or ""
        ),
        source=source,
        dest_dir=dest,
        keyring=keyring,
        revocation_list_path=revocation
        if revocation is not None and revocation.is_file()
        else None,
    )
    result = materialize(request)
    record = result.to_dict()
    outcome = "ok" if result.ok else str(result.outcome)
    evidence = [
        ctx.write_evidence(
            "materialization.json",
            "aivo.materialization/1",
            {"result": record, "destDir": str(dest), "source": source.describe()},
            producer="aivo_ml.training.materialize",
            outcome=outcome,
        )
    ]
    if result.ok:
        return StepOutcome(
            "PASS",
            [],
            evidence,
            ctx.cli("qualify" if not ctx.rehearsal else "train"),
            {
                "materializationDigest": result.inputs.digest if result.inputs else None,
                "materializeDir": str(dest),
            },
            "sealed materialization verified" + (" (reused)" if result.reused else ""),
        )
    issues = [str(i) for i in result.issues]
    keyless = [i for i in issues if "no-keyring" in i or "no keyring" in i]
    if ctx.rehearsal and keyless and len(keyless) == len(issues):
        # the rehearsal lane has no signing key by design: the package's
        # bytes were hashed for real, its signatures were NOT verified
        digests = _load_json(release_dir / "artifact-digests.json")
        doc = {
            "releaseId": request.release_id,
            "releaseDir": str(release_dir),
            "signaturesVerified": False,
            "unverified": keyless,
            "artifactDigests": digests if isinstance(digests, dict | list) else None,
        }
        evidence.append(
            ctx.write_evidence(
                "materialization-rehearsal.json",
                "aivo.materialization/1",
                doc,
                producer="model_program_ops materialize --fake",
                outcome="unsigned",
            )
        )
        return StepOutcome(
            "PASS",
            [],
            evidence,
            ctx.cli("train"),
            {"materializationDigest": None, "materializeDir": str(release_dir)},
            "rehearsal: repository package hashed, signatures unverified (no keyring in this lane)",
        )
    if result.outcome == "blocked_real_env" or keyless:
        from aivo_ml.orchestration.prerequisites import active_signing_key_env

        return StepOutcome(
            "BLOCKED_REAL_ENV",
            [code("secret-absent", active_signing_key_env()), *issues] if keyless else issues,
            evidence,
            f"export {active_signing_key_env()}=<from the secret manager> && {ctx.cli('materialize')}",
            {},
            "; ".join(issues)[:600],
        )
    return StepOutcome("FAIL", issues, evidence, None, {}, "; ".join(issues)[:600])


def step_qualify(ctx: StepContext) -> StepOutcome:
    report = resolve_step_prerequisites(
        "qualify", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
    )
    out_path = ctx.evidence_dir / "pod-probe.json"
    if ctx.rehearsal:
        rc, stdout, stderr = _script(
            ctx,
            [
                str(RUNPOD_SCRIPTS_DIR / "qualify_pod.py"),
                "--out",
                str(out_path),
                "--host-role",
                "local-rehearsal",
            ],
        )
        summary = _json_from_stdout(stdout)
        evidence = [
            ctx.write_evidence(
                "pod-probe-summary.json",
                "aivo.pod-probe/1",
                {"summary": summary, "exitCode": rc, "probe": str(out_path)},
                producer="infra/runpod/scripts/qualify_pod.py --host-role local-rehearsal",
                outcome="rehearsal",
            )
        ]
        return StepOutcome(
            "NOT_APPLICABLE",
            [],
            evidence,
            ctx.cli("train"),
            {},
            f"rehearsal: the probe reported {summary.get('status') or rc} on a non-Pod host as expected; "
            "a real qualification runs ON the Pod",
        )
    on_pod = any((ctx.env.get(name) or "").strip() for name in POD_ID_ENVS)
    blocked = _issues_from_prereqs(report)
    if blocked is not None or not on_pod:
        issues = (
            report.issues()
            if blocked is not None
            else [code("prerequisite-missing", "host-role:pod")]
        )
        return StepOutcome(
            "BLOCKED_REAL_ENV",
            issues,
            [],
            "ON the qualified Pod: bash infra/runpod/scripts/run_pod_qualification.sh "
            f"&& {ctx.cli('qualify')}",
            {},
            "Pod / GPU / storage / security / capacity qualification runs only on the Pod",
        )
    script = ctx.repo_root / "infra" / "runpod" / "scripts" / "run_pod_qualification.sh"
    rc, stdout, stderr = ctx.runner(["bash", str(script)], dict(ctx.env), ctx.repo_root)
    summary_path = ctx.private_dir / "qualification-summary.json"
    summary = _load_json(summary_path) if summary_path.is_file() else _json_from_stdout(stdout)
    status = str(_as_dict(summary).get("status") or ("PASS" if rc == 0 else "FAIL"))
    evidence = [
        ctx.write_evidence(
            "pod-qualification.json",
            "aivo.pod-qualification/1",
            {"summary": summary, "exitCode": rc, "tail": (stdout or stderr)[-800:]},
            producer="infra/runpod/scripts/run_pod_qualification.sh",
            outcome=status.lower(),
        )
    ]
    if rc == 0 and status == "PASS":
        return StepOutcome(
            "PASS", [], evidence, ctx.cli("train"), {"podQualification": str(summary_path)}, ""
        )
    if rc == 2 or status == "BLOCKED_REAL_ENV":
        return StepOutcome(
            "BLOCKED_REAL_ENV",
            [code("real-environment-unavailable", "qualify")],
            evidence,
            ctx.cli("qualify"),
            {},
            (stdout or stderr)[-400:],
        )
    return StepOutcome(
        "FAIL", [f"pod-qualification:{status}"], evidence, None, {}, (stdout or stderr)[-400:]
    )


def _runner_command(ctx: StepContext) -> str:
    return (
        "ON the Pod: cd /workspace/repo/ml && python3 -m aivo_ml.campaign --job-kinds qlora-adaptation "
        "--once --inputs-root /workspace/repo --work-dir /workspace --corpus-root /workspace/corpora"
    )


def _provision(ctx: StepContext, step: str) -> tuple[dict[str, Any], str, Any]:
    provider = open_provider(ctx)
    config = provider.load_config(ctx.plan.template_path)
    lease = provider.start_lease(config.name)
    ctx.state.ids["watchdogLeaseId"] = lease.get("leaseId")

    def perform() -> dict[str, Any]:
        result = provider.lifecycle.create(config)
        provider.persist()
        if result.outcome != "ok":
            raise RuntimeError(f"{result.outcome}:{result.detail[:200]}")
        pod = result.pod or {}
        return {
            "podId": str(pod.get("id") or ""),
            "outcome": result.outcome,
            "detail": result.detail,
        }

    def reconcile() -> dict[str, Any] | None:
        # P09: adopt ONLY the verified, supervised Pod of this key's running
        # funded operation; anything else (unverified, quarantined, shutting
        # down, untracked) goes back through the executor, which resumes the
        # durable operation instead of committing a Pod it has not verified
        pod_id = provider.adoptable_pod_id_for(config)
        return (
            {
                "podId": pod_id,
                "outcome": "ok",
                "detail": "adopted by readback of the running funded operation",
            }
            if pod_id
            else None
        )

    result, disposition = side_effect(
        ctx,
        key=f"provision:{config.idempotency_key}",
        kind="provision",
        step=step,
        request={"idempotencyKey": config.idempotency_key, "template": str(ctx.plan.template_path)},
        perform=perform,
        reconcile=reconcile,
    )
    return result, disposition, config


def step_train(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites("train", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state)
    )
    if blocked is not None:
        return blocked
    campaign_id = str(ctx.plan.training.get("campaignId") or "")
    gateway = open_gateway(ctx)
    campaign: dict[str, Any] | None
    if ctx.rehearsal:
        campaign = gateway.campaign(campaign_id) or {
            "id": campaign_id,
            "status": "queued",
            "job_kind": "qlora-adaptation",
        }
    else:
        try:
            campaign = gateway.campaign(campaign_id)
        except GatewayError as exc:
            return StepOutcome.blocked(
                [code("real-environment-unavailable", f"gateway:{exc.status}")],
                ctx.cli("preflight"),
                str(exc),
            )
        if campaign is None or str(campaign.get("status") or "") not in (
            CAMPAIGN_ACTIVE_STATES | CAMPAIGN_DONE_STATES
        ):
            return StepOutcome.hold(
                [code("human-decision-required", "campaign-approval")],
                f"console: {CONSOLE_CAMPAIGNS} — create + approve campaign {campaign_id!r} (two-person rule), then {ctx.cli('train')}",
                f"campaign {campaign_id!r} is {campaign.get('status') if campaign else 'absent'} in the registry",
            )
    try:
        provisioned, disposition, _config = _provision(ctx, "train")
    except Exception as exc:
        text = str(exc)
        if text.startswith("blocked_real_env"):
            return StepOutcome.blocked(
                [code("real-environment-unavailable", "provision")], ctx.cli("train"), text[:400]
            )
        if "supervisor-ack-required" in text or "supervisor-not-independent" in text:
            # P09: no resident supervisor owns the operation store — nothing was sent
            return StepOutcome.blocked(
                [code("prerequisite-missing", "resident-supervisor")],
                open_provider(ctx).supervisor_command() + f" ; then {ctx.cli('train')}",
                text[:400],
            )
        if text.startswith("hold"):
            return StepOutcome.hold(
                [code("human-decision-required", "funded-operation-unresolved")],
                "python3 infra/runpod/scripts/deploy.py supervisor alerts --state-dir "
                f"{open_provider(ctx).operations_dir}",
                text[:400],
            )
        return StepOutcome.fail([f"provision-{text.split(':', 1)[0]}"], text[:400])
    ids: dict[str, Any] = {"trainingPodId": provisioned.get("podId"), "campaignId": campaign_id}
    if ctx.rehearsal:
        trainer = ctx.trainer or RehearsalTrainer(ctx)
        outcome = trainer.run(from_step=0, allow_interrupt=True)
        ids["checkpointRef"] = outcome["checkpoint"]
        if outcome["status"] == "interrupted":
            evidence = [
                ctx.write_evidence(
                    "training-interrupted.json",
                    "aivo.checkpoint-readback/1",
                    {"checkpoint": outcome["checkpoint"], "stepsDone": outcome["steps"]},
                    producer="rehearsal trainer",
                    outcome="interrupted",
                )
            ]
            return StepOutcome(
                "HOLD",
                [code("training-interrupted", f"step-{outcome['steps']}")],
                evidence,
                ctx.cli("resume"),
                ids,
                f"rehearsal: interrupted at step {outcome['steps']} (plan.rehearsal.interruptAtStep); "
                "the last verified remote checkpoint is the resume identity",
            )
        return _rehearsal_receipt(ctx, ids, outcome)
    # real lane: the Pod runs the campaign runner under the service lease;
    # this step provisions and OBSERVES — training is proved by readback.
    return _observe_campaign(ctx, campaign, ids, provisioned_now=disposition == "new")


def _release_training_pod(ctx: StepContext, step: str) -> dict[str, Any]:
    """A proved completion means the training Pod's job is done: terminate it
    (network volumes persist) THROUGH its funded operation — stop + delete,
    read back, and only a VERIFIED stop settles its reservation at the
    accounted spend, freeing the rest of the estimate for serving (P09: a
    terminate attempt alone never frees budget). Idempotent by Pod id; a
    missing Pod is recorded, never an error."""
    pod_id = str(ctx.state.ids.get("trainingPodId") or "")
    if not pod_id:
        return {"podId": None, "outcome": "no-pod"}
    provider = open_provider(ctx)
    config = provider.load_config(ctx.plan.template_path)

    def perform() -> dict[str, Any]:
        result = provider.lifecycle.terminate(config, pod_id)
        provider.persist()
        if result.outcome != "ok":
            # not committed: an unverified shutdown is retried, and its
            # budget stays held until the supervisor verifies the stop
            raise RuntimeError(f"terminate-{result.outcome}:{result.detail[:160]}")
        operation = (result.receipt or {}).get("fundedOperation") or {}
        return {
            "podId": pod_id,
            "outcome": result.outcome,
            "operationState": operation.get("state"),
            "settledUsd": (operation.get("spend") or {}).get("finalUsd"),
        }

    try:
        result, _ = side_effect(
            ctx,
            key=f"terminate:{pod_id}",
            kind="terminate",
            step=step,
            request={"podId": pod_id, "reason": "training-proved"},
            perform=perform,
        )
    except Exception as exc:
        return {"podId": pod_id, "outcome": "failed", "detail": str(exc)[:200]}
    return result


def _rehearsal_receipt(
    ctx: StepContext, ids: dict[str, Any], outcome: Mapping[str, Any]
) -> StepOutcome:
    receipt = {
        "receiptKind": "adapter-training-receipt",
        "status": "completed",
        "campaignId": ids.get("campaignId"),
        "steps": outcome.get("steps"),
        "lastCheckpoint": outcome.get("checkpoint"),
        "signature": None,
        "signingStatus": "unsigned-rehearsal",
    }
    evidence = [
        ctx.write_evidence(
            "training-receipt-rehearsal.json",
            "adapter-training-receipt",
            receipt,
            producer="rehearsal trainer",
            outcome="unsigned",
        )
    ]
    ids["trainingReceiptRef"] = evidence[0]["ref"]
    ids["trainingPodRelease"] = _release_training_pod(ctx, "train")
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("export"),
        ids,
        "rehearsal: every simulated step persisted with readback; receipt UNSIGNED by design",
    )


def _observe_campaign(
    ctx: StepContext, campaign: Mapping[str, Any], ids: dict[str, Any], *, provisioned_now: bool
) -> StepOutcome:
    status = str(campaign.get("status") or "")
    progress = _as_dict(campaign.get("progress"))
    checkpoint = _as_dict(progress.get("checkpoint")) or _as_dict(campaign.get("checkpoint"))
    if checkpoint:
        ids["checkpointRef"] = checkpoint
    # the console's blocked reason (C13 DTO) in the CLI's vocabulary — same fact, same code
    console_reason = from_c13(
        campaign.get("blockedReason") if isinstance(campaign.get("blockedReason"), str) else None
    )
    if console_reason:
        ids["consoleBlockedReason"] = console_reason
    evidence = [
        ctx.write_evidence(
            "campaign-readback.json",
            "aivo.campaign-readback/1",
            {
                "campaignId": ids.get("campaignId"),
                "status": status,
                "progress": progress,
                "checkpoint": checkpoint,
            },
            producer="model-serving-svc GET /model-program/campaigns/{id}",
            outcome=status or "unknown",
        )
    ]
    if status in CAMPAIGN_DONE_STATES:
        receipt_digest = campaign.get("receipt_digest") or campaign.get("receiptDigest")
        candidate = _as_dict(campaign.get("candidate"))
        signed = bool(_as_dict(campaign.get("receipt")).get("signature")) or bool(receipt_digest)
        evidence.append(
            ctx.write_evidence(
                "training-receipt-readback.json",
                "adapter-training-receipt",
                {
                    "receiptDigest": receipt_digest,
                    "candidateBundleDigest": candidate.get("bundleDigest"),
                    "status": status,
                },
                producer="model-serving-svc campaign completion (verified server-side)",
                outcome="signed" if signed else "unsigned",
            )
        )
        ids["trainingReceiptRef"] = receipt_digest
        ids["candidateBundleDigest"] = candidate.get("bundleDigest")
        ids["trainingPodRelease"] = _release_training_pod(ctx, "train")
        return StepOutcome(
            "PASS",
            [],
            evidence,
            ctx.cli("export"),
            ids,
            f"campaign {status}: completion verified by the service",
        )
    if status == "checkpointed" or progress.get("phase") == "interrupted":
        return StepOutcome(
            "HOLD",
            [code("training-interrupted", str(checkpoint.get("step") or "unknown"))],
            evidence,
            ctx.cli("resume"),
            ids,
            "the runner suspended on a remote checkpoint; resume recreates the Pod (idempotent) and re-claims",
        )
    return StepOutcome(
        "HOLD",
        [code("step-not-run", "runner")]
        if provisioned_now
        else [code("human-decision-required", "runner-start")],
        evidence,
        _runner_command(ctx) + f"   # then: {ctx.cli('train')}",
        ids,
        f"Pod provisioned (campaign {status or 'queued'}); the campaign runner executes ON the Pod and this step "
        "observes completion by readback",
    )


def step_resume(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites("resume", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state)
    )
    if blocked is not None:
        return blocked
    train = ctx.state.steps.get("train")
    if train is not None and train.outcome == "PASS":
        return StepOutcome(
            "NOT_APPLICABLE",
            [],
            [],
            ctx.cli("export"),
            {},
            "training already proved; nothing to resume",
        )
    reference = _as_dict(ctx.state.ids.get("checkpointRef"))
    if not reference:
        return StepOutcome.hold(
            [code("step-not-run", "train")],
            ctx.cli("train"),
            "no recorded checkpoint to resume from",
        )
    if ctx.rehearsal:
        trainer = ctx.trainer or RehearsalTrainer(ctx)
        # resume from the REMOTE bytes: read the recorded checkpoint back first
        readback = ctx.state_dir / "rehearsal-scratch" / "resume-readback.pt"
        readback.parent.mkdir(parents=True, exist_ok=True)
        trainer.store.get(str(reference["remoteKey"]), readback)
        if _sha256_file(readback) != reference.get("sha256"):
            return StepOutcome.fail(
                ["resume-checkpoint-digest-mismatch"],
                "remote bytes are not the recorded checkpoint",
            )
        evidence = [
            ctx.write_evidence(
                "checkpoint-readback.json",
                "aivo.checkpoint-readback/1",
                {"checkpoint": reference, "readbackDigest": _sha256_file(readback)},
                producer="rehearsal trainer (LocalDirArtifactStore readback)",
                outcome="verified",
            )
        ]
        readback.unlink()
        outcome = trainer.run(from_step=int(reference.get("step") or 0), allow_interrupt=False)
        ids = {
            "checkpointRef": outcome["checkpoint"],
            "campaignId": ctx.state.ids.get("campaignId"),
        }
        result = _rehearsal_receipt(ctx, ids, outcome)
        result.evidence = evidence + result.evidence
        result.detail = "rehearsal: resumed from the remote checkpoint; " + result.detail
        return result
    gateway = open_gateway(ctx)
    campaign_id = str(ctx.state.ids.get("campaignId") or ctx.plan.training.get("campaignId") or "")
    try:
        campaign = gateway.campaign(campaign_id) or {}
    except GatewayError as exc:
        return StepOutcome.blocked(
            [code("real-environment-unavailable", f"gateway:{exc.status}")],
            ctx.cli("resume"),
            str(exc),
        )
    try:
        provisioned, _disposition, _config = _provision(ctx, "resume")
    except Exception as exc:
        return StepOutcome.fail([f"provision-{str(exc).split(':', 1)[0]}"], str(exc)[:400])
    ids = {"trainingPodId": provisioned.get("podId"), "campaignId": campaign_id}
    result = _observe_campaign(ctx, campaign, ids, provisioned_now=True)
    result.evidence.insert(
        0,
        ctx.write_evidence(
            "checkpoint-readback.json",
            "aivo.checkpoint-readback/1",
            {
                "checkpoint": reference,
                "note": "the runner verifies the remote bytes on re-claim (C07)",
            },
            producer="model-serving-svc campaign progress",
            outcome="recorded",
        ),
    )
    return result


def step_cancel(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites("cancel", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state)
    )
    if blocked is not None:
        return blocked
    pod_id = str(ctx.state.ids.get("trainingPodId") or "")
    if not pod_id:
        return StepOutcome(
            "NOT_APPLICABLE", [], [], ctx.cli("train"), {}, "no training Pod recorded"
        )
    provider = open_provider(ctx)

    def perform() -> dict[str, Any]:
        pod = provider.client.stop_pod(pod_id)  # SIGTERM → the runner suspends on its checkpoint
        provider.persist()
        return {"podId": pod_id, "status": str(pod.get("desiredStatus") or pod.get("status") or "")}

    try:
        result, _disp = side_effect(
            ctx,
            key=f"cancel:{pod_id}",
            kind="drain",
            step="cancel",
            request={"podId": pod_id},
            perform=perform,
        )
    except Exception as exc:
        return StepOutcome.fail([f"cancel-failed:{type(exc).__name__}"], str(exc)[:300])
    evidence = [
        ctx.write_evidence(
            "cancel.json",
            "aivo.cancel-record/1",
            result,
            producer="provider stop_pod",
            outcome="stopped",
        )
    ]
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("resume"),
        {"trainingCancelled": True},
        "runner signalled; the campaign suspends on its last verified checkpoint",
    )


def step_export(ctx: StepContext) -> StepOutcome:
    if ctx.plan.serving.get("identityKind") == "approved_stock":
        return StepOutcome(
            "NOT_APPLICABLE",
            [],
            [],
            ctx.cli("deploy-evaluation"),
            {},
            "approved stock candidate: nothing to export",
        )
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites("export", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state)
    )
    if blocked is not None:
        return blocked
    if ctx.rehearsal:
        candidate = {
            "kind": "aivo.candidate-bundle/1",
            "bundleDigest": "sha256:"
            + hashlib.sha256(f"rehearsal:{ctx.state.workflow_id}".encode()).hexdigest(),
            "eligible": False,
            "evaluation": {"status": "not_run", "blockers": ["rehearsal-lane"]},
        }
        evidence = [
            ctx.write_evidence(
                "candidate-rehearsal.json",
                "aivo.candidate-bundle/1",
                candidate,
                producer="rehearsal",
                outcome="ineligible",
            )
        ]
        return StepOutcome(
            "PASS",
            [],
            evidence,
            ctx.cli("deploy-evaluation"),
            {"candidateBundleDigest": candidate["bundleDigest"]},
            "rehearsal candidate document (ineligible by construction)",
        )
    gateway = open_gateway(ctx)
    campaign_id = str(ctx.state.ids.get("campaignId") or ctx.plan.training.get("campaignId") or "")
    try:
        campaign = gateway.campaign(campaign_id) or {}
    except GatewayError as exc:
        return StepOutcome.blocked(
            [code("real-environment-unavailable", f"gateway:{exc.status}")],
            ctx.cli("export"),
            str(exc),
        )
    candidate = _as_dict(campaign.get("candidate"))
    if not candidate:
        return StepOutcome.hold(
            [code("candidate-not-exported")],
            ctx.cli("train"),
            "the campaign has no exported candidate yet",
        )
    evidence = [
        ctx.write_evidence(
            "candidate-readback.json",
            "aivo.candidate-bundle/1",
            candidate,
            producer="model-serving-svc campaign completion",
            outcome="eligible" if candidate.get("eligible") else "ineligible",
        )
    ]
    if not candidate.get("eligible"):
        return StepOutcome(
            "FAIL",
            [code("candidate-not-exported", "ineligible")],
            evidence,
            None,
            {"candidateBundleDigest": candidate.get("bundleDigest")},
            "the exported candidate is not eligible (evaluation failed or unverified); a retry cannot make it ready",
        )
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("deploy-evaluation"),
        {
            "candidateBundleDigest": candidate.get("bundleDigest"),
            "candidateRemoteKeys": candidate.get("remoteKeys"),
        },
        "eligible candidate read back",
    )


def _binding_payload(ctx: StepContext, stage: str) -> tuple[dict[str, Any] | None, list[str]]:
    serving = ctx.plan.serving
    if serving.get("identityKind") == "approved_stock":
        path = ctx.plan.repo_path("serving", "offlineBindingDocument")
        doc = _load_json(path) if path is not None else None
        if not isinstance(doc, dict):
            return None, ["binding-document-missing"]
        payload = {k: v for k, v in doc.items() if not k.startswith("$")}
        if stage != payload.get("stage"):
            payload["stage"] = stage
            payload["deploymentId"] = f"{payload.get('deploymentId')}-{stage}"
        return payload, []
    digest = ctx.state.ids.get("candidateBundleDigest")
    if not digest:
        return None, [code("candidate-not-exported")]
    snapshot = _load_json(ctx.plan.snapshot_document_path)
    return {
        "identityKind": "aivo_derivative",
        "modelId": ctx.plan.model_id,
        "modelVersion": str(ctx.plan.training.get("runId") or "candidate"),
        "artifactDigest": digest,
        "stage": stage,
        "gatewayRoute": serving.get("gatewayRoute"),
        "baseSnapshot": _as_dict(snapshot).get("immutableRevision"),
    }, []


def _register(
    ctx: StepContext, step: str, stage: str, *, scope: str, extra: Mapping[str, Any] | None = None
) -> StepOutcome:
    payload, issues = _binding_payload(ctx, stage)
    if payload is None:
        return StepOutcome.hold(issues, ctx.cli("export"), "no registrable identity")
    payload = {**payload, **(extra or {})}
    gateway = open_gateway(ctx)
    key = f"registration:{payload['modelId']}:{stage}:{payload.get('artifactDigest')}"

    def readback() -> dict[str, Any] | None:
        for row in gateway.deployments(str(payload["modelId"])):
            if (
                row.get("stage") == stage
                and row.get("artifactDigest") == payload.get("artifactDigest")
                and row.get("active", True)
            ):
                return dict(row)
        return None

    def perform() -> dict[str, Any]:
        existing = readback()
        if existing is not None:
            return {**existing, "idempotent": True}
        out = gateway.register(payload, scope=scope)
        found = readback()
        if found is None:
            raise RuntimeError(
                "registration-not-read-back: the gateway answered but the readback does not show it"
            )
        return {**found, "response": {k: out.get(k) for k in ("deploymentId", "stage") if k in out}}

    try:
        result, disposition = side_effect(
            ctx,
            key=key,
            kind="registration" if stage not in TRAFFIC_STAGES else "rollout",
            step=step,
            request=payload,
            perform=perform,
            reconcile=readback,
        )
    except GatewayError as exc:
        if exc.status == 0:
            return StepOutcome.blocked(
                [code("real-environment-unavailable", "gateway")], ctx.cli("preflight"), str(exc)
            )
        if exc.status in (401, 403):
            return StepOutcome.blocked(
                [code("prerequisite-missing", f"gateway-scope:{scope}")],
                ctx.cli("preflight"),
                str(exc),
            )
        return StepOutcome.fail([f"registration-refused:{exc.status}"], exc.body[:400])
    except Exception as exc:
        return StepOutcome.fail([f"registration-{type(exc).__name__}"], str(exc)[:300])
    deployment_id = str(result.get("deploymentId") or "")
    evidence = [
        ctx.write_evidence(
            f"registry-readback-{stage}.json",
            "aivo.registry-readback/1"
            if stage not in TRAFFIC_STAGES
            else "aivo.traffic-authorization/1",
            {
                "deployment": result,
                "disposition": disposition,
                "requested": {k: payload[k] for k in ("modelId", "stage", "artifactDigest")},
            },
            producer="model-serving-svc GET /deployments (after POST /internal/deployments)",
            outcome="active" if result.get("active", True) else "inactive",
        )
    ]
    return StepOutcome(
        "PASS",
        [],
        evidence,
        None,
        {f"{stage}DeploymentId": deployment_id},
        f"{stage} binding {deployment_id} read back ({disposition})",
    )


def step_deploy_evaluation(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites(
            "deploy-evaluation", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
        )
    )
    if blocked is not None:
        return blocked
    stage = str(ctx.plan.serving.get("evaluationStage") or "offline")
    if stage not in EVALUATION_STAGES:
        return StepOutcome.fail(
            [f"evaluation-stage-not-evaluation:{stage}"],
            "permitted evaluation ids bootstrap ONLY the evaluation scope",
        )
    result = _register(ctx, "deploy-evaluation", stage, scope="binding.register")
    if result.outcome == "PASS":
        result.ids["evaluationDeploymentId"] = result.ids.get(f"{stage}DeploymentId")
        result.next_command = ctx.cli("evaluate")
        result.detail += "; learner prompts stay refused (the ceiling is unchanged)"
    return result


def step_evaluate(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites(
            "evaluate", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
        )
    )
    if blocked is not None:
        return blocked
    out_dir = ctx.evidence_dir / "serving-qualification"
    if ctx.rehearsal:
        record = {
            "modelId": ctx.plan.model_id,
            "outcome": "REHEARSAL",
            "qualificationBlockers": ["rehearsal-lane: no gateway, no GPU, nothing measured"],
            "evaluationDeploymentId": ctx.state.ids.get("evaluationDeploymentId"),
        }
        evidence = [
            ctx.write_evidence(
                "serving-qualification/run-summary.json",
                "aivo.serving-qualification/1",
                record,
                producer="rehearsal",
                outcome="rehearsal",
            )
        ]
        return StepOutcome(
            "PASS",
            [],
            evidence,
            ctx.cli("register"),
            {"servingQualificationRef": evidence[0]["ref"]},
            "rehearsal: qualification NOT measured",
        )
    argv = [
        str(ML_ROOT / "scripts" / "qualify_serving_candidate.py"),
        "--model-id",
        ctx.plan.model_id,
        # REQUIRED by the qualifier (P10: without it argparse exited 2 and this
        # step misreported a driver defect as BLOCKED_REAL_ENV). Synthetic is the
        # only origin the signed serving ceilings permit; real or mirrored
        # learner prompts never enter a serving qualification.
        "--data-origin",
        "synthetic",
        "--snapshot-doc",
        str(ctx.plan.snapshot_document_path),
        "--out-dir",
        str(out_dir),
    ]
    suite = ctx.plan.repo_path("serving", "suiteRecord")
    if suite is not None:
        argv += ["--suite-record", str(suite)]
    rc, stdout, stderr = _script(ctx, argv, cwd=ML_ROOT)
    summary = _load_json(out_dir / "run-summary.json") or _json_from_stdout(stdout)
    summary = summary if isinstance(summary, dict) else {}
    document = Path(str(summary.get("document") or ""))
    evidence = []
    if document.is_file():
        evidence.append(
            ctx.evidence_ref(
                document,
                "aivo.serving-qualification/1",
                producer="ml/scripts/qualify_serving_candidate.py",
                outcome=str(summary.get("outcome") or "").lower() or None,
            )
        )
    evidence.append(
        ctx.write_evidence(
            "serving-qualification/step-summary.json",
            "aivo.serving-qualification-summary/1",
            {"summary": summary, "exitCode": rc, "tail": (stdout or stderr)[-600:]},
            producer="model_program_ops evaluate",
            outcome=str(summary.get("outcome") or rc),
        )
    )
    outcome = str(summary.get("outcome") or "")
    if rc == 0 and outcome == "PASS":
        return StepOutcome(
            "PASS",
            [],
            evidence,
            ctx.cli("register"),
            {"servingQualificationRef": str(document)},
            "measured serving qualification PASS (a new signed verdict set is still a human step)",
        )
    if rc == 2 or outcome == "BLOCKED_REAL_ENV":
        return StepOutcome(
            "BLOCKED_REAL_ENV",
            [code("real-environment-unavailable", "evaluate")],
            evidence,
            ctx.cli("evaluate"),
            {},
            (stdout or stderr)[-400:],
        )
    blockers = [str(b) for b in summary.get("qualificationBlockers") or []]
    return StepOutcome(
        "FAIL",
        [code("serving-not-qualified", outcome or f"exit-{rc}"), *blockers[:10]],
        evidence,
        None,
        {"servingQualificationRef": str(document) if document.is_file() else None},
        "the ceiling stands",
    )


def _compile_manifests(
    ctx: StepContext, readback_path: Path, *, deployable: bool
) -> tuple[dict[str, Any], int]:
    targets = ctx.plan.serving_templates or [ctx.plan.template_path]
    outputs = []
    worst = 0
    for template in targets:
        out_dir = ctx.evidence_dir / "release-target" / template.stem
        argv = [
            str(RUNPOD_SCRIPTS_DIR / "deploy.py"),
            "compile",
            "--config",
            str(template),
            "--environment",
            ctx.plan.environment,
            "--registry-readback",
            str(readback_path),
            "--out-dir",
            str(out_dir),
        ]
        if deployable:
            argv.append("--deployable")
        rc, stdout, stderr = _script(ctx, argv)
        worst = max(worst, rc)
        outputs.append(
            {
                "template": str(template),
                "exitCode": rc,
                "result": _json_from_stdout(stdout),
                "tail": stderr[-300:],
            }
        )
    evidence = ctx.write_evidence(
        "release-target/compiled-manifests.json",
        "aivo.release-target/1",
        {"deployable": deployable, "targets": outputs},
        producer="infra/runpod/scripts/deploy.py compile --registry-readback",
        outcome="ok" if worst == 0 else "unresolved",
    )
    return evidence, worst


def step_register(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites(
            "register", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
        )
    )
    if blocked is not None:
        return blocked
    evaluate = ctx.state.steps.get("evaluate")
    if evaluate is None or evaluate.outcome != "PASS":
        return StepOutcome.hold(
            [code("serving-not-qualified")], ctx.cli("evaluate"), "register needs a qualified stage"
        )
    stage = str(ctx.plan.serving.get("evaluationStage") or "offline")
    result = _register(ctx, "register", stage, scope="binding.register")
    if result.outcome != "PASS":
        return result
    readback_path = Path(result.evidence[0]["ref"])
    compiled, rc = _compile_manifests(ctx, readback_path, deployable=not ctx.rehearsal)
    result.evidence.append(compiled)
    result.ids["registeredDeploymentId"] = result.ids.get(f"{stage}DeploymentId")
    result.next_command = ctx.cli("promote")
    if rc != 0 and not ctx.rehearsal:
        result.outcome = "HOLD"
        result.issues = [code("registry-identity-drift", "compile-unresolved")]
        result.detail = "manifests do not render deployable against the registry readback; see release-target evidence"
        result.next_command = ctx.cli("register")
    return result


def _rollback_recorded(ctx: StepContext) -> tuple[bool, str]:
    rollback = _as_dict(ctx.plan.serving.get("rollback"))
    if rollback.get("deploymentId"):
        return True, f"deployment:{rollback['deploymentId']}"
    if rollback.get("failClosedPath") == "kill-switch":
        return True, "fail-closed:kill-switch"
    return False, ""


def _recover(
    ctx: StepContext, step: str, current_id: str, reason: str
) -> tuple[dict[str, Any], str]:
    """Verified recovery: the qualified rollback target, else the recorded
    fail-closed path (kill switch) — never an unqualified old model or a
    hosted provider."""
    gateway = open_gateway(ctx)
    rollback = _as_dict(ctx.plan.serving.get("rollback"))
    target = str(rollback.get("deploymentId") or "")
    if target:
        rows = {str(r.get("deploymentId")): r for r in gateway.deployments(ctx.plan.model_id)}
        row = rows.get(target)
        if row is None or row.get("stage") not in TRAFFIC_STAGES:
            target = ""  # not a qualified traffic deployment: fail closed instead
    if target:
        result, _ = side_effect(
            ctx,
            key=f"rollback:{current_id}:{target}",
            kind="rollback",
            step=step,
            request={"from": current_id, "to": target},
            perform=lambda: gateway.rollback(current_id),
        )
        return {"path": "rollback-target", "target": target, "result": result}, "rolled-back"
    result, _ = side_effect(
        ctx,
        key=f"kill-switch:{ctx.plan.model_id}:{current_id}",
        kind="kill-switch",
        step=step,
        request={"modelId": ctx.plan.model_id, "reason": reason},
        perform=lambda: gateway.kill_switch(ctx.plan.model_id, engaged=True, reason=reason),
    )
    return {"path": "fail-closed:kill-switch", "target": None, "result": result}, "fail-closed"


def _canary(ctx: StepContext, deployment_id: str) -> tuple[bool, dict[str, Any]]:
    gateway = open_gateway(ctx)
    checks: list[dict[str, Any]] = []
    if ctx.rehearsal:
        breach = bool(_as_dict(ctx.plan.doc.get("rehearsal")).get("canaryBreach"))
        checks.append(
            {"n": 1, "ready": not breach, "detail": "rehearsal.canaryBreach" if breach else "ok"}
        )
        return not breach, {"checks": checks, "bounded": True}
    for n in range(1, max(1, ctx.canary_checks) + 1):
        readiness = gateway.readiness() or {}
        rows = {str(r.get("deploymentId")): r for r in gateway.deployments(ctx.plan.model_id)}
        row = rows.get(deployment_id) or {}
        ready = bool(row.get("active", False)) and (readiness.get("ready", True) is not False)
        checks.append(
            {
                "n": n,
                "ready": ready,
                "gatewayReady": bool(readiness.get("ready", True)),
                "active": bool(row.get("active", False)),
            }
        )
        if not ready:
            return False, {"checks": checks, "bounded": True}
        if n < ctx.canary_checks:
            ctx.sleep(ctx.canary_interval_seconds)
    return True, {"checks": checks, "bounded": True}


def step_promote(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites("promote", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state)
    )
    if blocked is not None:
        return blocked
    recorded, rollback_ref = _rollback_recorded(ctx)
    results = compute_readiness(ctx.state, now=ctx.now, run_commands={s: ctx.cli(s) for s in STEPS})
    refusals = traffic_refusals(results, rollback_recorded=recorded)
    if ctx.rehearsal:
        # the rehearsal ladder is HOLD by design; the traffic REFUSALS are what is exercised
        refusals = [r for r in refusals if not r.startswith("evidence-rehearsal-only")]
    if refusals:
        return StepOutcome.hold(
            refusals,
            ctx.cli("evaluate"),
            "traffic needs a qualified stage, a read-back registry identity and a recorded recovery path",
        )
    stage = str(ctx.plan.serving.get("trafficStage") or "canary")
    if stage not in TRAFFIC_STAGES:
        return StepOutcome.fail([f"traffic-stage-unknown:{stage}"])
    extra = {
        "rollbackDeploymentId": _as_dict(ctx.plan.serving.get("rollback")).get("deploymentId")
        or ctx.state.ids.get("registeredDeploymentId")
    }
    result = _register(ctx, "promote", stage, scope="promote", extra=extra)
    if result.outcome != "PASS":
        return result
    deployment_id = str(result.ids.get(f"{stage}DeploymentId") or "")
    ok, canary = _canary(ctx, deployment_id)
    result.evidence.append(
        ctx.write_evidence(
            "canary-proof.json",
            "aivo.canary-proof/1",
            {"deploymentId": deployment_id, "passed": ok, **canary},
            producer="bounded canary checks",
            outcome="passed" if ok else "halted",
        )
    )
    if not ok:
        recovery, path = _recover(ctx, "promote", deployment_id, "canary-halted")
        result.evidence.append(
            ctx.write_evidence(
                "rollback-proof.json",
                "aivo.rollback-proof/1",
                recovery,
                producer="verified recovery",
                outcome=path,
            )
        )
        result.outcome = "FAIL"
        result.issues = [code("canary-halted", deployment_id)]
        result.detail = f"canary halted; admission stopped through {recovery['path']}"
        result.next_command = ctx.cli("rollback")
        result.ids["recovery"] = recovery["path"]
        return result
    balancer_ok = bool(ctx.plan.balancer_urls) or ctx.rehearsal
    result.ids["trafficDeploymentId"] = deployment_id
    result.ids["rollbackRef"] = rollback_ref
    result.next_command = ctx.cli("drain")
    if not balancer_ok:
        result.outcome = "HOLD"
        result.issues = [code("prerequisite-missing", "balancerUrls")]
        result.detail = (
            "traffic binding read back and canary passed; capacity + two-replica failover need plan.balancerUrls and "
            + BALANCER_ADMIN_TOKEN_ENV
        )
        result.next_command = (
            "python ml/scripts/capacity_probe.py --model-id " + ctx.plan.model_id + "  # then: "
            "python infra/runpod/scripts/verify_bridge.py --expected-model-id "
            + ctx.plan.model_id
            + " && "
            + ctx.cli("drain")
        )
    return result


def step_rollback(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites(
            "rollback", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state
        )
    )
    if blocked is not None:
        return blocked
    current = str(
        ctx.state.ids.get("trafficDeploymentId") or ctx.state.ids.get("canaryDeploymentId") or ""
    )
    if not current:
        return StepOutcome(
            "NOT_APPLICABLE",
            [],
            [],
            ctx.cli("promote"),
            {},
            "no traffic deployment of this workflow to roll back",
        )
    try:
        recovery, path = _recover(ctx, "rollback", current, "operator-rollback")
    except GatewayError as exc:
        return StepOutcome.fail([f"rollback-refused:{exc.status}"], exc.body[:300])
    evidence = [
        ctx.write_evidence(
            "rollback-proof.json",
            "aivo.rollback-proof/1",
            recovery,
            producer="verified recovery",
            outcome=path,
        )
    ]
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("drain"),
        {"recovery": recovery["path"], "trafficDeploymentId": None},
        f"{path}: {recovery['path']}",
    )


def step_drain(ctx: StepContext) -> StepOutcome:
    blocked = _issues_from_prereqs(
        resolve_step_prerequisites("drain", ctx.plan, lane=ctx.lane, env=ctx.env, state=ctx.state)
    )
    if blocked is not None:
        return blocked
    provider = open_provider(ctx)
    if not ctx.rehearsal and not ctx.plan.balancer_urls:
        return StepOutcome.blocked(
            [code("prerequisite-missing", "balancerUrls")],
            "add plan.balancerUrls (both replicas) and export "
            + BALANCER_ADMIN_TOKEN_ENV
            + " then "
            + ctx.cli("drain"),
            "an application drain needs every balancer replica",
        )
    templates = ctx.plan.serving_templates or [ctx.plan.template_path]
    drained = []
    for template in templates:
        config = provider.load_config(template)
        pod_id = provider.pod_id_for(config)
        if pod_id is None and ctx.rehearsal:
            provider.start_lease(config.name)
            created = provider.lifecycle.create(config)
            provider.persist()
            pod_id = str((created.pod or {}).get("id") or "") or None
            if pod_id is None:
                drained.append(
                    {"template": template.name, "outcome": "failed", "detail": created.detail[:200]}
                )
                continue
        if pod_id is None:
            drained.append({"template": template.name, "outcome": "no-pod"})
            continue

        def perform(config=config, pod_id=pod_id) -> dict[str, Any]:
            result = provider.lifecycle.drain(config, pod_id)
            provider.persist()
            return {"outcome": result.outcome, "detail": result.detail[:200], "podId": pod_id}

        result, _ = side_effect(
            ctx,
            key=f"drain:{pod_id}",
            kind="drain",
            step="drain",
            request={"podId": pod_id},
            perform=perform,
        )
        drained.append({"template": template.name, **result})
        break  # ONE replica at a time: the other keeps serving (two-replica failover)
    evidence = [
        ctx.write_evidence(
            "failover-proof.json",
            "aivo.failover-proof/1",
            {"drained": drained, "replicas": len(templates)},
            producer="aivo_runpod.lifecycle.drain (admission on every balancer replica)",
            outcome="ok" if all(d.get("outcome") in ("ok", "no-pod") for d in drained) else "hold",
        )
    ]
    bad = [d for d in drained if d.get("outcome") not in ("ok", "no-pod")]
    if bad:
        return StepOutcome(
            "HOLD",
            [f"drain-{bad[0].get('outcome')}"],
            evidence,
            ctx.cli("drain"),
            {},
            bad[0].get("detail", ""),
        )
    if not any(d.get("outcome") == "ok" for d in drained):
        return StepOutcome(
            "NOT_APPLICABLE",
            [],
            evidence,
            ctx.cli("cleanup"),
            {},
            "no serving Pod of this workflow exists to drain",
        )
    return StepOutcome(
        "PASS",
        [],
        evidence,
        ctx.cli("cleanup"),
        {"drainedPodIds": [d.get("podId") for d in drained if d.get("podId")]},
        "one replica drained through admission while the other served",
    )


def step_cleanup(ctx: StepContext) -> StepOutcome:
    """Terminate the training Pod through its funded operation, let the
    owner settle every verifiably stopped operation, and free ONLY the
    reservations the ledger itself will release (never one with a Pod, a
    hold or an unverified outcome behind it). A serving Pod that is still
    running stays reserved under supervision; an unresolved shutdown or an
    unknown create outcome makes this step HOLD, never PASS."""
    provider = open_provider(ctx)
    terminated = []
    for key in ("trainingPodId",):
        pod_id = str(ctx.state.ids.get(key) or "")
        if not pod_id:
            continue
        template = ctx.plan.template_path
        config = provider.load_config(template)

        def perform(config=config, pod_id=pod_id) -> dict[str, Any]:
            result = provider.lifecycle.terminate(config, pod_id)
            provider.persist()
            if result.outcome != "ok":
                raise RuntimeError(f"terminate-{result.outcome}:{result.detail[:160]}")
            return {"outcome": result.outcome, "podId": pod_id}

        try:
            result, _ = side_effect(
                ctx,
                key=f"terminate:{pod_id}",
                kind="terminate",
                step="cleanup",
                request={"podId": pod_id},
                perform=perform,
            )
            terminated.append(result)
        except Exception as exc:
            terminated.append({"podId": pod_id, "outcome": "failed", "detail": str(exc)[:200]})
    if provider.supervisor is not None:
        # rehearsal: the inline owner settles what the drain stopped
        with contextlib.suppress(Exception):
            provider.supervisor.tick()
            provider.persist()
    released = []
    held = []
    with contextlib.suppress(Exception):
        status = provider.ledger.status()
        for reservation in status.get("reservations") or []:
            if reservation.get("status") != "reserved":
                continue
            try:
                provider.ledger.release(str(reservation.get("reservationId")))
                released.append(reservation.get("reservationId"))
            except Exception:
                # the ledger REFUSED: a Pod may exist behind it — keep it held
                held.append(
                    {
                        "reservationId": reservation.get("reservationId"),
                        "operationId": reservation.get("operationId"),
                        "holdReason": reservation.get("holdReason"),
                        "podAttached": bool(reservation.get("podId")),
                    }
                )
    unresolved = provider.unresolved()
    evidence = [
        ctx.write_evidence(
            "cleanup.json",
            "aivo.cleanup-record/1",
            {
                "releasedReservations": released,
                "heldReservations": held,
                "unresolvedOperations": unresolved,
                "terminated": terminated,
                "evidenceKept": str(ctx.evidence_dir),
            },
            producer="model_program_ops cleanup",
            outcome="ok" if not unresolved else "hold",
        )
    ]
    if unresolved:
        return StepOutcome(
            "HOLD",
            [
                code("human-decision-required", f"funded-operation-unresolved:{u['state']}")
                for u in unresolved
            ],
            evidence,
            provider.supervisor_command(),
            {},
            "a funded operation still has an unverified outcome or shutdown; its budget stays "
            "held until the resident supervisor verifies and settles it",
        )
    return StepOutcome(
        "PASS",
        [],
        evidence,
        None,
        {"cleanedUp": True},
        "Pods terminated through their operations (verified + settled), releasable "
        "reservations released, supervised ones kept, evidence kept",
    )


STEP_FUNCTIONS: dict[str, Callable[[StepContext], StepOutcome]] = {
    "plan": step_plan,
    "preflight": step_preflight,
    "materialize": step_materialize,
    "qualify": step_qualify,
    "train": step_train,
    "resume": step_resume,
    "cancel": step_cancel,
    "evaluate": step_evaluate,
    "export": step_export,
    "register": step_register,
    "deploy-evaluation": step_deploy_evaluation,
    "promote": step_promote,
    "rollback": step_rollback,
    "drain": step_drain,
    "cleanup": step_cleanup,
}

__all__ = [
    "DEPENDENCIES",
    "PAID_STEPS",
    "STEPS",
    "STEP_FUNCTIONS",
    "GatewayError",
    "GatewayLike",
    "HttpGateway",
    "ProviderPlane",
    "RehearsalGateway",
    "RehearsalTrainer",
    "StepContext",
    "StepOutcome",
    "open_gateway",
    "open_provider",
    "side_effect",
    "subprocess_runner",
]
_ = (
    StateRefused,
    READINESS_KEYS,
    EVAL_GATEWAY_URL_ENV,
    EVAL_GATEWAY_TOKEN_ENV,
    RUNPOD_KEY_ENV,
    PRIVATE_EVIDENCE_ENV,
    os,
)
