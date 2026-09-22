"""Per-step prerequisite resolution → exact missing NAMES + next command (C12).

Every step has a closed list of the inputs it needs: environment-variable
NAMES (presence only), files the plan names, gateway endpoints, approval
documents and evidence produced by earlier steps. The resolver reports each
one as present or missing with its PRODUCER (who creates it) and the exact
next command, so a blocked step is never a generic BLOCKED_REAL_ENV.

Names are read from the plan (gateway env names, paths) or from the
program's own policy documents (the active signing-key version comes from
``ml/approvals/signing-policy.json``). Values are never read into any
report: an environment variable is ``present`` or ``absent``; a token FILE
is ``present``, ``empty`` or ``absent``.
"""

from __future__ import annotations

import os
import shutil
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.orchestration import REPO_ROOT
from aivo_ml.orchestration.plan import OperatorPlan
from aivo_ml.orchestration.state import WorkflowState, inside_repository

PRIVATE_EVIDENCE_ENV = "AIVO_PRIVATE_EVIDENCE_DIR"
RUNPOD_KEY_ENV = "AIVO_RUNPOD_API_KEY"
EVAL_GATEWAY_URL_ENV = "AIVO_EVAL_GATEWAY_URL"
EVAL_GATEWAY_TOKEN_ENV = "AIVO_EVAL_GATEWAY_TOKEN"  # noqa: S105 — an env NAME
BALANCER_ADMIN_TOKEN_ENV = "AIVO_BALANCER_ADMIN_TOKEN"  # noqa: S105 — an env NAME
POD_ID_ENVS: tuple[str, ...] = ("RUNPOD_POD_ID", "AIVO_POD_ID")
KINDS: tuple[str, ...] = ("env", "file", "dir", "tool", "gateway", "approval", "evidence", "host")

#: Who produces each named input and the exact command that supplies it.
PRODUCERS: dict[str, tuple[str, str]] = {
    RUNPOD_KEY_ENV: (
        "account owner (restricted control-plane credential, deployment-control principal)",
        f"export {RUNPOD_KEY_ENV}=<from the secret manager>   # or: gh secret set {RUNPOD_KEY_ENV}",
    ),
    PRIVATE_EVIDENCE_ENV: (
        "operator host",
        f"export {PRIVATE_EVIDENCE_ENV}=<directory OUTSIDE the repository>",
    ),
    "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY": (
        "C03 storage owner (aivo-model-training-rw principal)",
        "gh secret set AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY   # never in argv",
    ),
    "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY": (
        "C03 storage owner (aivo-model-training-rw principal)",
        "gh secret set AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
    ),
    "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY": (
        "C03 storage owner (aivo-model-inference-ro principal)",
        "gh secret set AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
    ),
    "AIVO_MODEL_OBJECT_STORE_SECRET_KEY": (
        "C03 storage owner (aivo-model-inference-ro principal)",
        "gh secret set AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
    ),
    EVAL_GATEWAY_URL_ENV: (
        "platform operator (gateway fronting the pinned image on an authorised GPU Pod)",
        f"export {EVAL_GATEWAY_URL_ENV}=https://<gateway host>",
    ),
    EVAL_GATEWAY_TOKEN_ENV: (
        "identity broker (internal-eval workload token, invoke scope, synthetic-only subject)",
        f"export {EVAL_GATEWAY_TOKEN_ENV}=<minted token; never in argv>",
    ),
    BALANCER_ADMIN_TOKEN_ENV: (
        "platform ops (Vault secret/aivo-prod/model-plane; both balancer replicas)",
        f"export {BALANCER_ADMIN_TOKEN_ENV}=<from Vault>",
    ),
    "node": ("toolchain", "install node 22 (.nvmrc) — the C01/C10 gates are node scripts"),
    "torch": (
        "the qualified training Pod (ml/requirements-adaptation.txt)",
        "run this step ON the Pod: pip install -r ml/requirements-adaptation.txt",
    ),
}
SIGNING_POLICY_PATH = REPO_ROOT / "ml" / "approvals" / "signing-policy.json"


@dataclass
class Prerequisite:
    name: str
    kind: str
    present: bool
    producer: str
    next_command: str | None = None
    detail: str = ""
    status: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "kind": self.kind,
            "present": self.present,
            "status": self.status or ("present" if self.present else "absent"),
            "producer": self.producer,
            "nextCommand": self.next_command,
            "detail": self.detail,
        }


@dataclass
class PrerequisiteReport:
    step: str
    lane: str
    items: list[Prerequisite] = field(default_factory=list)

    def missing(self) -> list[Prerequisite]:
        return [p for p in self.items if not p.present]

    def present(self) -> list[Prerequisite]:
        return [p for p in self.items if p.present]

    @property
    def ok(self) -> bool:
        return not self.missing()

    def issues(self) -> list[str]:
        out: list[str] = []
        for item in self.missing():
            if item.kind == "env":
                out.append(
                    f"secret-absent:{item.name}"
                    if _secret_named(item.name)
                    else f"prerequisite-missing:{item.name}"
                )
            elif item.kind in ("approval", "evidence"):
                out.append(f"evidence-missing:{item.name}")
            else:
                out.append(f"prerequisite-missing:{item.name}")
        return out

    def next_command(self) -> str | None:
        for item in self.missing():
            if item.next_command:
                return item.next_command
        return None

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "aivo.prerequisite-report/1",
            "step": self.step,
            "lane": self.lane,
            "ok": self.ok,
            "missing": [p.to_dict() for p in self.missing()],
            "present": [p.to_dict() for p in self.present()],
            "issues": self.issues(),
            "nextCommand": self.next_command(),
            "note": "names and presence only; no value was read into this report",
        }


def _secret_named(name: str) -> bool:
    return name.endswith(("_KEY", "_SECRET", "_TOKEN")) or "_KEY_V" in name


def _env_item(
    env: Mapping[str, str], name: str, *, producer: str | None = None, command: str | None = None
) -> Prerequisite:
    default_producer, default_command = PRODUCERS.get(name, ("operator", f"export {name}=<value>"))
    present = bool((env.get(name) or "").strip())
    return Prerequisite(
        name=name,
        kind="env",
        present=present,
        producer=producer or default_producer,
        next_command=None if present else (command or default_command),
    )


def _token_file_item(env: Mapping[str, str], env_name: str, scope: str) -> Prerequisite:
    path = (env.get(env_name) or "").strip()
    status = "absent"
    present = False
    if path:
        target = Path(path)
        if target.is_file():
            try:
                present = bool(target.read_text(encoding="utf-8").strip())
            except OSError:
                present = False
            status = "present" if present else "empty"
        else:
            status = "file-missing"
    return Prerequisite(
        name=env_name,
        kind="file",
        present=present,
        status=status,
        producer=f"identity broker / kubelet projection: a model-serving:{scope} workload token file",
        next_command=None
        if present
        else f"export {env_name}=/var/run/secrets/aivo/model-serving-{scope.replace('.', '-')}/token",
        detail=f"scope {scope}; the token VALUE is never read by the orchestrator",
    )


def _file_item(
    name: str, path: Path | None, *, producer: str, command: str, kind: str = "file"
) -> Prerequisite:
    present = path is not None and (path.is_file() if kind == "file" else path.is_dir())
    return Prerequisite(
        name=name,
        kind=kind,
        present=bool(present),
        producer=producer,
        next_command=None if present else command,
        detail=str(path) if path is not None else "not named in the plan",
    )


def _tool_item(name: str) -> Prerequisite:
    if name == "torch":
        try:
            import importlib.util

            present = importlib.util.find_spec("torch") is not None
        except (ImportError, ValueError):
            present = False
    else:
        present = shutil.which(name) is not None
    producer, command = PRODUCERS.get(name, ("toolchain", f"install {name}"))
    return Prerequisite(
        name=name,
        kind="tool",
        present=present,
        producer=producer,
        next_command=None if present else command,
    )


def active_signing_key_env(policy_path: Path = SIGNING_POLICY_PATH) -> str:
    """``AIVO_TRAINING_RECEIPT_KEY_V<active>`` from the versioned policy."""
    try:
        from aivo_ml.signing_policy import SigningPolicy

        policy = SigningPolicy.load(policy_path)
        ring = policy.keyrings["training-receipt"]
        return f"{ring.env_prefix}{ring.active_version}"
    except Exception:
        return "AIVO_TRAINING_RECEIPT_KEY_V<active per ml/approvals/signing-policy.json>"


def private_evidence_dir(plan: OperatorPlan, env: Mapping[str, str]) -> Path | None:
    value = plan.doc.get("privateEvidenceDir") or env.get(PRIVATE_EVIDENCE_ENV) or ""
    path = Path(str(value)).expanduser() if value else None
    if path is not None and inside_repository(path, plan.repo_root):
        return None
    return path


def _gateway_items(
    plan: OperatorPlan, env: Mapping[str, str], scopes: tuple[str, ...]
) -> list[Prerequisite]:
    gateway = plan.gateway
    url_env = str(gateway.get("urlEnv") or "AIVO_MODEL_PROGRAM_URL")
    items = [
        _env_item(
            env,
            url_env,
            producer="platform ops (model-serving-svc base URL incl. /api/model-serving)",
            command=f"export {url_env}=https://<gateway host>/api/model-serving",
        )
    ]
    token_envs = dict(gateway.get("tokenFileEnv") or {})
    for scope in scopes:
        name = str(
            token_envs.get(scope)
            or f"AIVO_MODEL_SERVING_{scope.upper().replace('.', '_').replace('-', '_')}_TOKEN_FILE"
        )
        items.append(_token_file_item(env, name, scope))
    return items


def _storage_items(plan: OperatorPlan, templates: list[Path]) -> list[Prerequisite]:
    """Every network-volume binding of the named templates must be pinned."""
    from aivo_ml.orchestration import ensure_runpod_importable

    ensure_runpod_importable()
    from aivo_runpod.sync import ConfigLoadError, load_config_file

    items: list[Prerequisite] = []
    for template in templates:
        try:
            config = load_config_file(template)
        except (ConfigLoadError, OSError):
            continue
        for binding in config.storage_bindings:
            if not binding.is_network_volume:
                continue
            name = f"storage.{config.name}.{binding.purpose}.resourceId"
            rel = (
                template.relative_to(plan.repo_root).as_posix()
                if template.is_absolute()
                else str(template)
            )
            items.append(
                Prerequisite(
                    name=name,
                    kind="evidence",
                    present=bool(binding.pinned),
                    producer="operator RunPod volume creation (C03 storage lane) + readback",
                    next_command=None
                    if binding.pinned
                    else (
                        f"create the runpod-network-volume in {binding.data_center_id} "
                        f"({binding.capacity_gb} GB), pin its id into {rel} storageBindings[{binding.purpose}].resourceId, then "
                        "python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned --write-digests "
                        "docs/aivo-model-program/evidence/cc-03/rendered-config-digests.json && "
                        "python3 infra/runpod/scripts/release_target.py observe --volumes --out volumes.json"
                    ),
                )
            )
    return items


def _training_document_items(plan: OperatorPlan, env: Mapping[str, str]) -> list[Prerequisite]:
    training = plan.training
    items: list[Prerequisite] = []
    private = private_evidence_dir(plan, env)
    materialize_dir = (private / "materialized" / plan.plan_id) if private else None
    descriptor = (materialize_dir / "materialization-descriptor.json") if materialize_dir else None
    items.append(
        _file_item(
            "materialization-descriptor.json",
            descriptor,
            producer="materialize step (C05 sealed inputs under the private evidence dir)",
            command="python ml/scripts/model_program_ops.py materialize --plan <plan.json> --state-dir <dir>",
        )
    )
    items.append(
        _file_item(
            "training.campaignRequest",
            plan.repo_path("training", "campaignRequest"),
            producer="train_qlora.py --campaign-request-out on the qualified Pod (C06)",
            command="python ml/scripts/model_program_ops.py train --plan <plan.json> --state-dir <dir>   # emits the exact on-Pod command",
        )
    )
    authority = plan.repo_path("training", "releaseAuthorityDoc")
    item = _file_item(
        "training.releaseAuthorityDoc",
        authority,
        producer="release authority principal (nnamdi@aivolearning.com) signs over configDigest + campaignRequestDigest",
        command=f"bind the campaign request (aivo_ml.training.campaign_request.bind_to_release_authority) into {training.get('releaseAuthorityDoc')} and have the release authority sign it (ml/scripts/sign_approval.py); the DRAFT stays unsigned",
        kind="approval",
    )
    if item.present and authority is not None:
        import json

        try:
            doc = json.loads(authority.read_text(encoding="utf-8"))
            signed = (
                isinstance(doc, dict)
                and bool(doc.get("signature"))
                and bool(doc.get("campaignRequestDigest"))
            )
        except (OSError, ValueError):
            signed = False
        if not signed:
            item.present = False
            item.status = "unsigned-or-unbound"
            item.next_command = (
                item.next_command or "sign the release authority over the campaign request digest"
            )
    items.append(item)
    items.append(
        _file_item(
            "training.podQualification",
            plan.repo_path("training", "podQualification"),
            producer="CC-02 Pod qualification on the real Pod (infra/runpod/scripts/run_pod_qualification.sh; decision PASS, hostRole pod)",
            command="bash infra/runpod/scripts/run_pod_qualification.sh --out <evidence dir> --snapshot-config /models/current --checkpoint-dir /workspace/checkpoints --image-ref <repo>@sha256:<digest>   # on the Pod",
            kind="approval",
        )
    )
    items.append(
        _file_item(
            "training.podProfile",
            plan.repo_path("training", "podProfile"),
            producer="qualify_pod.py on the real Pod (environment-probe.redacted.json)",
            command="python3 infra/runpod/scripts/qualify_pod.py --out <evidence dir>/environment-probe.redacted.json --host-role pod   # on the Pod",
            kind="evidence",
        )
    )
    recipe = plan.repo_path("training", "recipeFile")
    items.append(
        _file_item(
            "training.recipeFile",
            recipe,
            producer="ml/configs/recipes registry (C06 closed recipe)",
            command="name a committed recipe in the plan (ml/configs/recipes/*.json)",
        )
    )
    items.append(
        _file_item(
            "training.compatibilityReceipt",
            plan.repo_path("training", "compatibilityReceipt"),
            producer="ml/scripts/probe_adaptation_compatibility.py on the qualified Pod (the ONLY producer of aivo.adaptation-compatibility-receipt/1)",
            command="python ml/scripts/probe_adaptation_compatibility.py --recipe-file <recipe> --snapshot /models/current --snapshot-doc <00-snapshot.json> --out ml/approvals/adaptation-compatibility/<recipe>.json   # on the Pod",
            kind="approval",
        )
    )
    return items


def _release_package_items(plan: OperatorPlan) -> list[Prerequisite]:
    release_dir = plan.repo_path("training", "releaseDir")
    return [
        _file_item(
            "training.releaseDir",
            release_dir,
            producer="the committed dataset release package (ml/distill/releases)",
            command="commit / restore the release package named by training.releaseDir",
            kind="dir",
        ),
        _file_item(
            "release-receipt.json",
            (release_dir / "release-receipt.json") if release_dir else None,
            producer="dataset release owner (signed aivo.release-receipt/1)",
            command="ml/scripts/release_dataset.py — the release receipt is written by the release lane",
            kind="approval",
        ),
    ]


def _pod_host_item(env: Mapping[str, str]) -> Prerequisite:
    present = any((env.get(name) or "").strip() for name in POD_ID_ENVS)
    return Prerequisite(
        name="host-role:pod",
        kind="host",
        present=present,
        status="pod" if present else "local",
        producer="the qualified training Pod (RUNPOD_POD_ID / AIVO_POD_ID are set by RunPod)",
        next_command=None
        if present
        else "run this step ON the Pod (the orchestrator emits the exact command)",
    )


def _state_id_item(state: WorkflowState | None, key: str, producer_step: str) -> Prerequisite:
    value = (state.ids.get(key) if state is not None else None) or None
    return Prerequisite(
        name=f"state.ids.{key}",
        kind="evidence",
        present=bool(value),
        producer=f"{producer_step} step (recorded in the workflow state)",
        next_command=None
        if value
        else f"python ml/scripts/model_program_ops.py {producer_step} --plan <plan.json> --state-dir <dir>",
    )


# ── per-step tables ────────────────────────────────────────────────────


def resolve_step_prerequisites(
    step: str,
    plan: OperatorPlan,
    *,
    lane: str,
    env: Mapping[str, str] | None = None,
    state: WorkflowState | None = None,
) -> PrerequisiteReport:
    """The prerequisite report for ``step`` in ``lane``.

    The rehearsal lane substitutes the in-memory control plane, gateway and
    trainer, so real credentials are NOT prerequisites there; document
    prerequisites that the plan names (template, snapshot, evidence) still
    are, because the rehearsal exercises the same loaders.
    """
    source: Mapping[str, str] = env if env is not None else os.environ
    report = PrerequisiteReport(step=step, lane=lane)
    real = lane == "real"
    add = report.items.append

    def add_env(name: str) -> None:
        if real:
            add(_env_item(source, name))

    common_docs = [
        _file_item(
            "template",
            plan.template_path,
            producer="infra/runpod/deployments (committed)",
            command="name a committed template in the plan",
        ),
        _file_item(
            "snapshotDocument",
            plan.snapshot_document_path,
            producer="ml/approvals/<candidate>/00-snapshot.json (signed)",
            command="name the signed snapshot document in the plan",
        ),
        _file_item(
            "imageEvidence",
            plan.image_evidence_path,
            producer="signed image lane artifact image-evidence-<lane> (C10) or supply-chain-record.json",
            command="download the image-evidence artifact of the signed build and name it in the plan",
        ),
    ]

    if step == "plan":
        report.items.extend(common_docs)
        add(_tool_item("node"))
    elif step == "preflight":
        report.items.extend(common_docs)
        add(_tool_item("node"))
        for name in (
            RUNPOD_KEY_ENV,
            PRIVATE_EVIDENCE_ENV,
            "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
            "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
            "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
            "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
            active_signing_key_env(),
            EVAL_GATEWAY_URL_ENV,
            EVAL_GATEWAY_TOKEN_ENV,
            BALANCER_ADMIN_TOKEN_ENV,
        ):
            add_env(name)
        if real:
            report.items.extend(
                _gateway_items(
                    plan, source, ("read", "binding.register", "promote", "rollback", "kill-switch")
                )
            )
            report.items.extend(_storage_items(plan, [plan.template_path, *plan.serving_templates]))
            report.items.extend(_release_package_items(plan))
            report.items.extend(_training_document_items(plan, source))
    elif step == "materialize":
        report.items.extend(_release_package_items(plan))
        if real:
            add_env(PRIVATE_EVIDENCE_ENV)
            add_env(active_signing_key_env())
            if plan.training.get("releaseSource") == "artifact-store":
                add_env("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY")
                add_env("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY")
    elif step == "qualify":
        report.items.extend(common_docs)
        if real:
            add(_pod_host_item(source))
            add_env(RUNPOD_KEY_ENV)
            add_env(PRIVATE_EVIDENCE_ENV)
            add(_tool_item("torch"))
    elif step in ("train", "resume"):
        report.items.extend(common_docs)
        if real:
            add_env(RUNPOD_KEY_ENV)
            add_env(PRIVATE_EVIDENCE_ENV)
            add_env(active_signing_key_env())
            report.items.extend(_storage_items(plan, [plan.template_path]))
            report.items.extend(_training_document_items(plan, source))
            if step == "resume":
                add(_state_id_item(state, "checkpointRef", "train"))
    elif step == "cancel":
        if real:
            add_env(RUNPOD_KEY_ENV)
            add(_state_id_item(state, "trainingPodId", "train"))
    elif step == "evaluate":
        add(
            _file_item(
                "serving.suiteRecord",
                plan.repo_path("serving", "suiteRecord"),
                producer="ml/evals/registry (signed suite record)",
                command="name a registered suite record in the plan",
            )
        )
        add(
            _file_item(
                "snapshotDocument",
                plan.snapshot_document_path,
                producer="ml/approvals/<candidate>/00-snapshot.json (signed)",
                command="name the signed snapshot document in the plan",
            )
        )
        if real:
            add_env(EVAL_GATEWAY_URL_ENV)
            add_env(EVAL_GATEWAY_TOKEN_ENV)
            add_env(PRIVATE_EVIDENCE_ENV)
            add_env(active_signing_key_env())
            if plan.serving.get("identityKind") == "aivo_derivative":
                add(_state_id_item(state, "candidateBundleDigest", "export"))
    elif step == "export":
        if real:
            add_env(PRIVATE_EVIDENCE_ENV)
            add_env(active_signing_key_env())
            add_env("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY")
            add_env("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY")
            add(_state_id_item(state, "trainingReceiptRef", "train"))
    elif step == "register":
        if plan.serving.get("identityKind") == "approved_stock":
            add(
                _file_item(
                    "serving.offlineBindingDocument",
                    plan.repo_path("serving", "offlineBindingDocument"),
                    producer="ml/approvals/<candidate>/bindings/offline.json (committed ledger facts)",
                    command="name the offline binding document in the plan",
                    kind="approval",
                )
            )
        else:
            add(_state_id_item(state, "candidateBundleDigest", "export"))
        if real:
            report.items.extend(_gateway_items(plan, source, ("read", "binding.register")))
    elif step == "deploy-evaluation":
        for template in plan.serving_templates:
            add(
                _file_item(
                    f"servingTemplate:{template.name}",
                    template,
                    producer="infra/runpod/deployments/dual-model (committed)",
                    command="name both replica templates in servingTemplates",
                )
            )
        if real:
            report.items.extend(_gateway_items(plan, source, ("read", "binding.register")))
            add_env(RUNPOD_KEY_ENV)
            add_env(PRIVATE_EVIDENCE_ENV)
            add_env(BALANCER_ADMIN_TOKEN_ENV)
            report.items.extend(_storage_items(plan, plan.serving_templates))
            add(_state_id_item(state, "evaluationDeploymentId", "register"))
    elif step == "promote":
        if real:
            report.items.extend(
                _gateway_items(plan, source, ("read", "promote", "rollback", "kill-switch"))
            )
            add_env(BALANCER_ADMIN_TOKEN_ENV)
            add(_state_id_item(state, "evaluationDeploymentId", "deploy-evaluation"))
            add(
                Prerequisite(
                    name="serving-qualification-verdicts",
                    kind="approval",
                    present=bool(state and state.ids.get("servingVerdictSetRef")),
                    producer="the four signer roles over the measured serving-qualification document (ml/scripts/review_serving_scorecards.py)",
                    next_command=None
                    if (state and state.ids.get("servingVerdictSetRef"))
                    else "python ml/scripts/review_serving_scorecards.py --document <serving-qualification.json>   # each role signs; then record the verdict set ref with `promote`",
                )
            )
    elif step == "rollback":
        if real:
            report.items.extend(_gateway_items(plan, source, ("read", "rollback", "kill-switch")))
    elif step == "drain":
        if real:
            add_env(RUNPOD_KEY_ENV)
            add_env(PRIVATE_EVIDENCE_ENV)
            add_env(BALANCER_ADMIN_TOKEN_ENV)
            add(
                Prerequisite(
                    name="balancerUrls",
                    kind="gateway",
                    present=bool(plan.balancer_urls),
                    producer="platform ops (both balancer replicas, C09 admin drain endpoints)",
                    next_command=None
                    if plan.balancer_urls
                    else "set plan.balancerUrls to both balancer replica base URLs",
                )
            )
    elif step == "cleanup":
        if real:
            add_env(RUNPOD_KEY_ENV)
            add_env(PRIVATE_EVIDENCE_ENV)
    elif step in ("status", "readiness"):
        pass
    else:
        raise ValueError(f"step-unknown:{step}")
    return report


__all__ = [
    "BALANCER_ADMIN_TOKEN_ENV",
    "EVAL_GATEWAY_TOKEN_ENV",
    "EVAL_GATEWAY_URL_ENV",
    "KINDS",
    "POD_ID_ENVS",
    "PRIVATE_EVIDENCE_ENV",
    "PRODUCERS",
    "RUNPOD_KEY_ENV",
    "Prerequisite",
    "PrerequisiteReport",
    "active_signing_key_env",
    "private_evidence_dir",
    "resolve_step_prerequisites",
]
