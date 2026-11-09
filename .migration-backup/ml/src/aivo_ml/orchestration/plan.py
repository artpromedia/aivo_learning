"""The concrete operator plan (``aivo.operator-plan/1``) — load, validate, cross-check.

A plan is REQUIRED for every paid/cloud step. It carries identity fields
only (template path, GPU profile, data center, budget caps, storage
bindings by NAME, snapshot document, image evidence, campaign request
path, gateway env NAMES) — never a secret value, never an invented id. The
schema at ``ml/configs/operator/plan.schema.json`` is the single source;
:func:`validate_plan_document` interprets the subset of JSON Schema it uses
(type / required / enum / pattern / properties / additionalProperties /
items / minimum) so the operator's document and the driver agree without
a third-party dependency.

Cross-checks (requirement: wrong SHA / image / region / model / receipt
REFUSE) compare the plan against the committed template, the signed
snapshot document, the offline binding document, the campaign request and
the release authority: any disagreement is an issue, and a plan with issues
never reaches a side effect.
"""

from __future__ import annotations

import json
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.orchestration import ML_ROOT, REPO_ROOT, ensure_runpod_importable
from aivo_ml.orchestration.state import canonical_digest, inside_repository, secret_shaped_issues

PLAN_KIND = "aivo.operator-plan/1"
SCHEMA_PATH = ML_ROOT / "configs" / "operator" / "plan.schema.json"
EXAMPLE_PATH = ML_ROOT / "configs" / "operator" / "plan.example.json"
_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


class PlanInvalid(ValueError):
    def __init__(self, issues: list[str]):
        super().__init__("plan invalid: " + "; ".join(issues))
        self.issues = issues


# ── a small JSON-schema interpreter (the subset the plan schema uses) ─────


def _type_ok(value: Any, expected: str) -> bool:
    return {
        "object": isinstance(value, dict),
        "array": isinstance(value, list),
        "string": isinstance(value, str),
        "number": isinstance(value, int | float) and not isinstance(value, bool),
        "integer": isinstance(value, int) and not isinstance(value, bool),
        "boolean": isinstance(value, bool),
        "null": value is None,
    }.get(expected, False)


def validate_against(schema: dict[str, Any], value: Any, path: str = "$") -> list[str]:
    issues: list[str] = []
    expected = schema.get("type")
    if expected is not None:
        allowed = expected if isinstance(expected, list) else [expected]
        if not any(_type_ok(value, t) for t in allowed):
            issues.append(f"schema:{path}:type:{'|'.join(allowed)}")
            return issues
    if "enum" in schema and value not in schema["enum"]:
        issues.append(f"schema:{path}:enum:{value!r}")
    if "const" in schema and value != schema["const"]:
        issues.append(f"schema:{path}:const:{schema['const']!r}")
    if isinstance(value, str) and "pattern" in schema and not re.search(schema["pattern"], value):
        issues.append(f"schema:{path}:pattern")
    if isinstance(value, int | float) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            issues.append(f"schema:{path}:minimum:{schema['minimum']}")
        if "exclusiveMinimum" in schema and value <= schema["exclusiveMinimum"]:
            issues.append(f"schema:{path}:exclusiveMinimum:{schema['exclusiveMinimum']}")
    if isinstance(value, dict):
        props = schema.get("properties") or {}
        for key in schema.get("required") or []:
            if key not in value:
                issues.append(f"schema:{path}.{key}:required")
        for key, child in value.items():
            if key.startswith("$"):
                continue  # $comment and friends
            if key in props:
                issues.extend(validate_against(props[key], child, f"{path}.{key}"))
            elif schema.get("additionalProperties") is False:
                issues.append(f"schema:{path}.{key}:unknown-key")
    if isinstance(value, list) and "items" in schema:
        for index, item in enumerate(value):
            issues.extend(validate_against(schema["items"], item, f"{path}[{index}]"))
        if "minItems" in schema and len(value) < schema["minItems"]:
            issues.append(f"schema:{path}:minItems:{schema['minItems']}")
    return issues


def load_schema(path: Path = SCHEMA_PATH) -> dict[str, Any]:
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(doc, dict):
        raise PlanInvalid(["schema-not-an-object"])
    return doc


def validate_plan_document(doc: Any, schema: dict[str, Any] | None = None) -> list[str]:
    if not isinstance(doc, dict):
        return ["plan-not-an-object"]
    issues = validate_against(schema or load_schema(), doc)
    if doc.get("kind") != PLAN_KIND:
        issues.append(f"plan-kind:{doc.get('kind')!r}!={PLAN_KIND}")
    issues.extend(secret_shaped_issues(doc))
    return issues


# ── the plan ───────────────────────────────────────────────────────────


@dataclass
class OperatorPlan:
    doc: dict[str, Any]
    path: Path
    repo_root: Path = REPO_ROOT

    # identity
    @property
    def plan_id(self) -> str:
        return str(self.doc.get("planId") or "")

    @property
    def environment(self) -> str:
        return str(self.doc.get("environment") or "")

    @property
    def template_path(self) -> Path:
        return self.repo_root / str(self.doc.get("template") or "")

    @property
    def serving_templates(self) -> list[Path]:
        return [self.repo_root / str(p) for p in self.doc.get("servingTemplates") or []]

    @property
    def gpu_profile(self) -> str:
        return str(self.doc.get("gpuProfile") or "")

    @property
    def data_center_id(self) -> str:
        return str(self.doc.get("dataCenterId") or "")

    @property
    def budget(self) -> dict[str, Any]:
        return dict(self.doc.get("budget") or {})

    @property
    def storage_bindings(self) -> list[dict[str, Any]]:
        return [dict(b) for b in (self.doc.get("storage") or {}).get("bindings") or []]

    @property
    def snapshot_document_path(self) -> Path:
        return self.repo_root / str(self.doc.get("snapshotDocument") or "")

    @property
    def image_evidence_path(self) -> Path:
        return self.repo_root / str(self.doc.get("imageEvidence") or "")

    @property
    def source_sha(self) -> str | None:
        value = self.doc.get("sourceSha")
        return str(value) if value else None

    @property
    def training(self) -> dict[str, Any]:
        return dict(self.doc.get("training") or {})

    @property
    def serving(self) -> dict[str, Any]:
        return dict(self.doc.get("serving") or {})

    @property
    def gateway(self) -> dict[str, Any]:
        return dict(self.doc.get("gateway") or {})

    @property
    def balancer_urls(self) -> list[str]:
        return [str(u) for u in self.doc.get("balancerUrls") or []]

    @property
    def model_id(self) -> str:
        return str(self.serving.get("modelId") or "")

    @property
    def digest(self) -> str:
        return canonical_digest(self.doc)

    def repo_path(self, section: str, key: str) -> Path | None:
        value = (self.doc.get(section) or {}).get(key)
        return (self.repo_root / str(value)) if value else None

    def to_dict(self) -> dict[str, Any]:
        return dict(self.doc)


def load_plan(path: str | Path, *, repo_root: Path = REPO_ROOT) -> OperatorPlan:
    target = Path(path)
    try:
        doc = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise PlanInvalid([f"plan-unreadable:{type(exc).__name__}"]) from exc
    issues = validate_plan_document(doc)
    if issues:
        raise PlanInvalid(issues)
    return OperatorPlan(doc=doc, path=target, repo_root=repo_root)


# ── cross-checks against the committed artifacts ───────────────────────


def git_head_sha(cwd: Path = REPO_ROOT) -> str | None:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — git from PATH by design
            cwd=str(cwd),
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    sha = out.stdout.strip()
    return sha if out.returncode == 0 and _SHA_RE.match(sha) else None


def _load_json(path: Path) -> tuple[Any, str | None]:
    try:
        return json.loads(path.read_text(encoding="utf-8")), None
    except OSError:
        return None, "missing"
    except ValueError:
        return None, "unparseable"


def cross_check_plan(plan: OperatorPlan, *, head_sha: str | None = None) -> list[str]:
    """Every disagreement between the plan and the artifacts it names."""
    issues: list[str] = []
    ensure_runpod_importable()
    from aivo_runpod.sync import ConfigLoadError, load_config_file

    # template ↔ plan identity
    template = plan.template_path
    if not template.is_file():
        issues.append(f"plan-template-missing:{plan.doc.get('template')}")
        config = None
    else:
        try:
            config = load_config_file(template)
        except ConfigLoadError as exc:
            issues.append(f"plan-template-refused:{str(exc)[:160]}")
            config = None
    if config is not None:
        if config.gpu_profile != plan.gpu_profile:
            issues.append(f"plan-gpu-profile-mismatch:{plan.gpu_profile}!={config.gpu_profile}")
        if plan.data_center_id not in config.data_center_ids:
            issues.append(
                f"plan-data-center-mismatch:{plan.data_center_id}!={','.join(config.data_center_ids)}"
            )
        if not plan.data_center_id.lower().startswith(str(config.region).lower()):
            issues.append(f"plan-region-mismatch:{plan.data_center_id}!~{config.region}")
        if str(plan.doc.get("cloudType")) != str(config.cloud_type):
            issues.append(
                f"plan-cloud-type-mismatch:{plan.doc.get('cloudType')}!={config.cloud_type}"
            )
        budget = plan.budget
        if float(budget.get("costCeilingUsdPerHour", -1)) != float(
            config.cost_ceiling_usd_per_hour
        ):
            issues.append("plan-cost-ceiling-mismatch")
        if float(budget.get("maxTotalSpendUsd", -1)) != float(
            config.spend_controls.max_total_spend_usd
        ):
            issues.append("plan-max-total-spend-mismatch")
        if float(budget.get("aggregateCapUsd", 0)) < float(
            config.spend_controls.max_total_spend_usd
        ):
            issues.append("plan-aggregate-cap-below-campaign-spend")
        template_bindings = {b.purpose: b for b in config.storage_bindings}
        plan_bindings = {str(b.get("purpose")): b for b in plan.storage_bindings}
        if set(template_bindings) != set(plan_bindings):
            issues.append(
                "plan-storage-bindings-mismatch:"
                f"{sorted(plan_bindings)}!={sorted(template_bindings)}"
            )
        for purpose, binding in plan_bindings.items():
            tb = template_bindings.get(purpose)
            if tb is None:
                continue
            wanted = binding.get("resourceId")
            pinned = tb.resource_id
            if wanted and pinned and wanted != pinned:
                issues.append(f"plan-storage-resource-mismatch:{purpose}:{wanted}!={pinned}")
        image_digest = str(plan.doc.get("imageDigest") or "")
        if image_digest and image_digest != str(config.image_digest):
            issues.append(
                f"plan-image-digest-mismatch:{image_digest[:19]}…!={str(config.image_digest)[:19]}…"
            )

    # snapshot document ↔ template ↔ binding document
    snapshot, err = _load_json(plan.snapshot_document_path)
    if err or not isinstance(snapshot, dict):
        issues.append(
            f"plan-snapshot-document-{err or 'malformed'}:{plan.doc.get('snapshotDocument')}"
        )
        snapshot = {}
    weights = str(snapshot.get("weightsDigest") or "")
    revision = str(snapshot.get("immutableRevision") or "")
    if config is not None and weights and config.model_snapshot_digest not in (None, weights):
        issues.append(
            "plan-model-snapshot-mismatch: the template pins other weights than the snapshot"
        )
    if config is not None and revision and revision not in str(config.snapshot_object_key or ""):
        issues.append(
            "plan-model-revision-mismatch: the template's snapshot key is another revision"
        )
    binding_path = plan.repo_path("serving", "offlineBindingDocument")
    if binding_path is not None:
        binding, berr = _load_json(binding_path)
        if berr or not isinstance(binding, dict):
            issues.append(f"plan-binding-document-{berr or 'malformed'}")
        else:
            if str(binding.get("modelId")) != plan.model_id:
                issues.append(
                    f"plan-binding-model-mismatch:{binding.get('modelId')}!={plan.model_id}"
                )
            if weights and str(binding.get("artifactDigest")) != weights:
                issues.append(
                    "plan-binding-artifact-mismatch: binding digest is not the snapshot's"
                )
            if revision and str(binding.get("modelVersion")) != revision:
                issues.append("plan-binding-version-mismatch")
            if binding.get("stage") not in ("offline", "shadow"):
                issues.append(f"plan-binding-stage-not-evaluation:{binding.get('stage')}")
            if str(binding.get("identityKind") or "aivo_derivative") != str(
                plan.serving.get("identityKind") or "aivo_derivative"
            ):
                issues.append("plan-binding-identity-kind-mismatch")

    # image evidence exists and is one of the two accepted shapes
    evidence, eerr = _load_json(plan.image_evidence_path)
    if eerr or not isinstance(evidence, dict):
        issues.append(f"plan-image-evidence-{eerr or 'malformed'}:{plan.doc.get('imageEvidence')}")
    elif (
        evidence.get("kind") not in ("aivo.image-evidence/1", None)
        and "recordVersion" not in evidence
    ):
        issues.append(f"plan-image-evidence-kind:{evidence.get('kind')}")

    # source SHA
    head = head_sha if head_sha is not None else git_head_sha(plan.repo_root)
    if plan.source_sha:
        if not _SHA_RE.match(plan.source_sha):
            issues.append("plan-source-sha-malformed")
        elif head and plan.source_sha != head:
            issues.append(f"plan-source-sha-mismatch:{plan.source_sha[:12]}!={head[:12]}")

    # training scope documents (when named): the receipt must be OUR request
    training = plan.training
    request_path = plan.repo_path("training", "campaignRequest")
    request_digest: str | None = None
    if request_path is not None:
        request, rerr = _load_json(request_path)
        if rerr or not isinstance(request, dict):
            issues.append(f"plan-campaign-request-{rerr or 'malformed'}")
        else:
            from aivo_ml.training.campaign_request import ImmutableCampaignRequest

            try:
                parsed = ImmutableCampaignRequest.from_dict(request)
                request_digest = parsed.digest()
                if training.get("campaignId") and parsed.campaign_id != training.get("campaignId"):
                    issues.append(
                        "plan-campaign-id-mismatch: the campaign request is another campaign"
                    )
            except (ValueError, KeyError, TypeError) as exc:
                issues.append(f"plan-campaign-request-refused:{type(exc).__name__}")
    authority_path = plan.repo_path("training", "releaseAuthorityDoc")
    if authority_path is not None and authority_path.is_file():
        authority, aerr = _load_json(authority_path)
        if aerr or not isinstance(authority, dict):
            issues.append(f"plan-release-authority-{aerr or 'malformed'}")
        else:
            if training.get("campaignId") and authority.get("campaignId") != training.get(
                "campaignId"
            ):
                issues.append("plan-release-authority-campaign-mismatch")
            if request_digest is not None:
                from aivo_ml.training.campaign_request import release_authority_binding_issues

                issues.extend(
                    f"plan-{i}" for i in release_authority_binding_issues(authority, request_digest)
                )
    compat = plan.repo_path("training", "compatibilityReceipt")
    if compat is not None and compat.is_file():
        receipt, cerr = _load_json(compat)
        if cerr or not isinstance(receipt, dict):
            issues.append(f"plan-compatibility-receipt-{cerr or 'malformed'}")
        elif receipt.get("kind") != "aivo.adaptation-compatibility-receipt/1":
            issues.append(f"plan-compatibility-receipt-kind:{receipt.get('kind')}")
        elif weights and str(receipt.get("weightsDigest") or "") not in ("", weights):
            issues.append("plan-compatibility-receipt-other-weights")

    # private evidence must live outside the repository
    private = plan.doc.get("privateEvidenceDir")
    if private and inside_repository(Path(str(private)), plan.repo_root):
        issues.append("plan-private-evidence-dir-inside-repository")
    return issues


__all__ = [
    "EXAMPLE_PATH",
    "PLAN_KIND",
    "SCHEMA_PATH",
    "OperatorPlan",
    "PlanInvalid",
    "cross_check_plan",
    "git_head_sha",
    "load_plan",
    "load_schema",
    "validate_against",
    "validate_plan_document",
]
