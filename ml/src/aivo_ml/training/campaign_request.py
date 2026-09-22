"""The immutable campaign request (C06): one document, one digest, the
full effective scope of a training run.

The release authority used to be signed over the ``QLoRAConfig`` digest
alone: steps, stage, campaign, spend / wall caps, recipe, base snapshot,
dataset release, Pod profile and output targets were all outside the signed
scope (a probe changed ``maxSteps`` 1,000 → 10,000,000 and every cap with
no drift issue). :class:`ImmutableCampaignRequest` (``aivo.campaign-request/1``)
resolves everything into one content-addressed record:

  source SHA, container digest, base weights / tokenizer digests, dataset
  release + manifest digests, the materialization descriptor digest, the
  measured Pod profile, the FULL experiment plan, the optimizer settings,
  stage, campaign id, run id, the caps (max steps, wall seconds, spend
  ceiling, hourly rate, checkpoint interval), the output key prefixes and
  the recipe id + version.

``digest()`` covers everything EXCEPT ``sourceSha``: the source SHA is
recorded as a sibling field so the authority document committed in the
tree never has to pin the SHA of the commit that contains it (the circular
pin). :func:`bind_to_release_authority` places ``campaignRequestDigest``
next to ``configDigest`` on the authority document and leaves the human
signature exactly as it was (a null signature stays null): a changed scope
changes the digest and therefore needs a new signature; an unchanged scope
keeps the prior approval valid. Every field the request binds is
re-derived at run time and compared (``campaign-request-drift:<field>``).

Stdlib only; no import of the loop or preflight modules (they import this).
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

CAMPAIGN_REQUEST_KIND = "aivo.campaign-request/1"
OPTIMIZER_SCHEDULE = "linear-warmup-then-constant"
CAP_KEYS: tuple[str, ...] = (
    "maxSteps",
    "maxWallSeconds",
    "spendCeilingUsd",
    "hourlyRateUsd",
    "checkpointEvery",
)
OPTIMIZER_KEYS: tuple[str, ...] = (
    "learningRate",
    "warmupSteps",
    "weightDecay",
    "gradClip",
    "schedule",
)
#: Fields whose absence makes the request INCOMPLETE (a real run refuses).
REQUIRED_FOR_EXECUTION: tuple[str, ...] = (
    "campaignId",
    "runId",
    "stage",
    "adapterName",
    "configDigest",
    "baseWeightsDigest",
    "baseTokenizerDigest",
    "datasetReleaseId",
    "datasetManifestDigest",
    "releaseManifestDigest",
    "materializationDigest",
    "containerDigest",
    "recipeId",
    "recipeVersion",
)
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
_SEG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def _same_number(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a == b
    if isinstance(a, int | float) and isinstance(b, int | float):
        return float(a) == float(b)
    return a == b


def output_targets_for(adapter_name: str, campaign_id: str, run_id: str) -> dict[str, str]:
    """The immutable object-key prefixes (adapter_run.OBJECT_KEY_PATTERNS)
    this run may write under."""
    return {
        "adapterKeyPrefix": f"adapters/{adapter_name}/",
        "checkpointKeyPrefix": f"checkpoints/{campaign_id}/{run_id}/",
        "receiptKeyPrefix": "receipts/adapter-run/",
    }


def caps_from_plan(plan: Mapping[str, Any]) -> dict[str, Any]:
    raw_stop = plan.get("stopPolicy")
    stop: Mapping[str, Any] = raw_stop if isinstance(raw_stop, Mapping) else {}
    return {
        "maxSteps": plan.get("maxSteps"),
        "maxWallSeconds": stop.get("maxWallSeconds"),
        "spendCeilingUsd": stop.get("spendCeilingUsd"),
        "hourlyRateUsd": stop.get("hourlyRateUsd"),
        "checkpointEvery": plan.get("checkpointEvery"),
    }


def optimizer_from_plan(plan: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "learningRate": plan.get("learningRate"),
        "warmupSteps": plan.get("warmupSteps"),
        "weightDecay": plan.get("weightDecay"),
        "gradClip": plan.get("gradClip"),
        "schedule": OPTIMIZER_SCHEDULE,
    }


def pod_profile_from(
    qualification: Mapping[str, Any] | None, environment_probe: Mapping[str, Any] | None
) -> dict[str, Any]:
    """The measured Pod profile: the signed qualification summary's identity
    and decision plus the GPU facts the environment probe measured. Nothing
    is inferred — an absent measurement is null with ``measured: false``."""
    profile: dict[str, Any] = {
        "qualificationKind": None,
        "qualificationDecision": None,
        "qualificationHostRole": None,
        "qualificationSummaryDigest": None,
        "gpuName": None,
        "gpuCount": None,
        "vramMiB": None,
        "driverVersion": None,
        "datacenter": None,
        "measured": False,
    }
    if isinstance(qualification, Mapping):
        payload = {k: v for k, v in qualification.items() if k != "signature"}
        profile.update(
            {
                "qualificationKind": qualification.get("kind"),
                "qualificationDecision": qualification.get("decision"),
                "qualificationHostRole": qualification.get("hostRole"),
                "qualificationSummaryDigest": digest_of(payload),
            }
        )
    if isinstance(environment_probe, Mapping):
        raw_gpu = environment_probe.get("gpu")
        gpu: Mapping[str, Any] = raw_gpu if isinstance(raw_gpu, Mapping) else {}
        devices = gpu.get("devices")
        first = devices[0] if isinstance(devices, list) and devices else None
        if isinstance(first, Mapping) and gpu.get("status") == "measured":
            profile.update(
                {
                    "gpuName": first.get("name"),
                    "gpuCount": gpu.get("count"),
                    "vramMiB": first.get("memoryTotalMiB"),
                    "driverVersion": first.get("driverVersion") or gpu.get("driverVersion"),
                    "measured": True,
                }
            )
        for key in ("datacenter", "dataCenterId", "datacenterId"):
            if environment_probe.get(key):
                profile["datacenter"] = str(environment_probe[key])
                break
    return profile


@dataclass(frozen=True)
class ImmutableCampaignRequest:
    campaign_id: str
    run_id: str
    stage: str
    adapter_name: str
    config_digest: str | None
    base_weights_digest: str | None
    base_tokenizer_digest: str | None
    base_snapshot_id: str | None
    dataset_release_id: str | None
    dataset_manifest_digest: str | None
    release_manifest_digest: str | None
    materialization_digest: str | None
    container_digest: str | None
    recipe_id: str | None
    recipe_version: str | None
    pod_profile: dict[str, Any] = field(default_factory=dict)
    experiment_plan: dict[str, Any] = field(default_factory=dict)
    optimizer: dict[str, Any] = field(default_factory=dict)
    caps: dict[str, Any] = field(default_factory=dict)
    output_targets: dict[str, str] = field(default_factory=dict)
    #: Recorded, never digested (see the module docstring).
    source_sha: str | None = None

    def scope(self) -> dict[str, Any]:
        """Everything the digest covers — sourceSha excluded by design."""
        return {
            "kind": CAMPAIGN_REQUEST_KIND,
            "campaignId": self.campaign_id,
            "runId": self.run_id,
            "stage": self.stage,
            "adapterName": self.adapter_name,
            "configDigest": self.config_digest,
            "baseWeightsDigest": self.base_weights_digest,
            "baseTokenizerDigest": self.base_tokenizer_digest,
            "baseSnapshotId": self.base_snapshot_id,
            "datasetReleaseId": self.dataset_release_id,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "releaseManifestDigest": self.release_manifest_digest,
            "materializationDigest": self.materialization_digest,
            "containerDigest": self.container_digest,
            "recipeId": self.recipe_id,
            "recipeVersion": self.recipe_version,
            "podProfile": dict(self.pod_profile),
            "experimentPlan": dict(self.experiment_plan),
            "optimizer": dict(self.optimizer),
            "caps": dict(self.caps),
            "outputTargets": dict(self.output_targets),
        }

    def digest(self) -> str:
        return digest_of(self.scope())

    def to_dict(self) -> dict[str, Any]:
        return {**self.scope(), "sourceSha": self.source_sha, "digest": self.digest()}

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> ImmutableCampaignRequest:
        if raw.get("kind") not in (None, CAMPAIGN_REQUEST_KIND):
            raise ValueError(f"campaign request refused: kind:{raw.get('kind')!r}")

        def text(key: str) -> str | None:
            value = raw.get(key)
            return None if value is None else str(value)

        def block(key: str) -> dict[str, Any]:
            value = raw.get(key)
            return dict(value) if isinstance(value, Mapping) else {}

        return cls(
            campaign_id=str(raw.get("campaignId", "")),
            run_id=str(raw.get("runId", "")),
            stage=str(raw.get("stage", "")),
            adapter_name=str(raw.get("adapterName", "")),
            config_digest=text("configDigest"),
            base_weights_digest=text("baseWeightsDigest"),
            base_tokenizer_digest=text("baseTokenizerDigest"),
            base_snapshot_id=text("baseSnapshotId"),
            dataset_release_id=text("datasetReleaseId"),
            dataset_manifest_digest=text("datasetManifestDigest"),
            release_manifest_digest=text("releaseManifestDigest"),
            materialization_digest=text("materializationDigest"),
            container_digest=text("containerDigest"),
            recipe_id=text("recipeId"),
            recipe_version=text("recipeVersion"),
            pod_profile=block("podProfile"),
            experiment_plan=block("experimentPlan"),
            optimizer=block("optimizer"),
            caps=block("caps"),
            output_targets={str(k): str(v) for k, v in block("outputTargets").items()},
            source_sha=text("sourceSha"),
        )

    def validate(self) -> list[str]:
        """Shape issues; ``campaign-request-incomplete:<field>`` for every
        field a real run needs that is still unresolved."""
        issues: list[str] = []
        doc = self.scope()
        for name in REQUIRED_FOR_EXECUTION:
            if doc.get(name) in (None, ""):
                issues.append(f"campaign-request-incomplete:{name}")
        for name in (
            "configDigest",
            "baseWeightsDigest",
            "baseTokenizerDigest",
            "datasetManifestDigest",
            "releaseManifestDigest",
            "materializationDigest",
            "containerDigest",
        ):
            value = doc.get(name)
            if value is not None and not _DIGEST_RE.match(str(value)):
                issues.append(f"campaign-request-malformed:{name}")
        if self.source_sha is not None and not _SHA_RE.match(self.source_sha):
            issues.append("campaign-request-malformed:sourceSha")
        for name in ("campaignId", "runId"):
            if not _SEG_RE.match(str(doc.get(name) or "")):
                issues.append(f"campaign-request-malformed:{name}")
        if self.stage not in ("bounded", "matrix"):
            issues.append(f"campaign-request-stage-unknown:{self.stage}")
        for name in CAP_KEYS:
            if name not in self.caps:
                issues.append(f"campaign-request-cap-missing:{name}")
        for name in OPTIMIZER_KEYS:
            if name not in self.optimizer:
                issues.append(f"campaign-request-optimizer-missing:{name}")
        if not self.experiment_plan:
            issues.append("campaign-request-plan-missing")
        if self.output_targets != output_targets_for(
            self.adapter_name, self.campaign_id, self.run_id
        ):
            issues.append("campaign-request-output-targets-not-derived")
        if not self.pod_profile.get("measured"):
            issues.append("campaign-request-pod-profile-unmeasured")
        return issues


def build_campaign_request(
    *,
    plan: Mapping[str, Any],
    config_digest: str | None,
    base_weights_digest: str | None,
    base_tokenizer_digest: str | None,
    base_snapshot_id: str | None,
    dataset_release_id: str | None,
    dataset_manifest_digest: str | None,
    release_manifest_digest: str | None,
    materialization_digest: str | None,
    container_digest: str | None,
    recipe_id: str | None,
    recipe_version: str | None,
    pod_qualification: Mapping[str, Any] | None,
    environment_probe: Mapping[str, Any] | None,
    source_sha: str | None,
) -> ImmutableCampaignRequest:
    """Resolve the request from the run's inputs — every bound field comes
    from the artifact that owns it, never from a hand-typed value."""
    adapter_name = str(plan.get("adapterName") or "")
    campaign_id = str(plan.get("campaignId") or "")
    run_id = str(plan.get("runId") or "")
    return ImmutableCampaignRequest(
        campaign_id=campaign_id,
        run_id=run_id,
        stage=str(plan.get("stage") or ""),
        adapter_name=adapter_name,
        config_digest=config_digest,
        base_weights_digest=base_weights_digest,
        base_tokenizer_digest=base_tokenizer_digest,
        base_snapshot_id=base_snapshot_id,
        dataset_release_id=dataset_release_id,
        dataset_manifest_digest=dataset_manifest_digest,
        release_manifest_digest=release_manifest_digest,
        materialization_digest=materialization_digest,
        container_digest=container_digest,
        recipe_id=recipe_id,
        recipe_version=recipe_version,
        pod_profile=pod_profile_from(pod_qualification, environment_probe),
        experiment_plan=dict(plan),
        optimizer=optimizer_from_plan(plan),
        caps=caps_from_plan(plan),
        output_targets=output_targets_for(adapter_name, campaign_id, run_id),
        source_sha=source_sha if source_sha and source_sha != "unknown" else None,
    )


def campaign_request_drift_issues(
    request: ImmutableCampaignRequest,
    *,
    plan: Mapping[str, Any] | None = None,
    config_digest: str | None = None,
    base_weights_digest: str | None = None,
    base_tokenizer_digest: str | None = None,
    dataset_release_id: str | None = None,
    dataset_manifest_digest: str | None = None,
    release_manifest_digest: str | None = None,
    materialization_digest: str | None = None,
    container_digest: str | None = None,
    recipe_id: str | None = None,
    recipe_version: str | None = None,
) -> list[str]:
    """``campaign-request-drift:<field>:<actual>!=<bound>`` for every value
    the run would use that differs from the signed request. A ``None``
    argument means "not checked here", never "matches"."""
    issues: list[str] = []
    bound_scalars = {
        "configDigest": (config_digest, request.config_digest),
        "baseWeightsDigest": (base_weights_digest, request.base_weights_digest),
        "baseTokenizerDigest": (base_tokenizer_digest, request.base_tokenizer_digest),
        "datasetReleaseId": (dataset_release_id, request.dataset_release_id),
        "datasetManifestDigest": (dataset_manifest_digest, request.dataset_manifest_digest),
        "releaseManifestDigest": (release_manifest_digest, request.release_manifest_digest),
        "materializationDigest": (materialization_digest, request.materialization_digest),
        "containerDigest": (container_digest, request.container_digest),
        "recipeId": (recipe_id, request.recipe_id),
        "recipeVersion": (recipe_version, request.recipe_version),
    }
    for name, (actual, bound) in bound_scalars.items():
        if actual is not None and actual != bound:
            issues.append(f"campaign-request-drift:{name}:{actual}!={bound}")
    if plan is not None:
        for name in ("campaignId", "runId", "stage", "adapterName"):
            actual = plan.get(name)
            bound = request.scope().get(name)
            if actual != bound:
                issues.append(f"campaign-request-drift:{name}:{actual!r}!={bound!r}")
        caps = caps_from_plan(plan)
        for name in CAP_KEYS:
            if not _same_number(caps.get(name), request.caps.get(name)):
                issues.append(
                    f"campaign-request-drift:{name}:{caps.get(name)!r}!={request.caps.get(name)!r}"
                )
        optimizer = optimizer_from_plan(plan)
        for name in OPTIMIZER_KEYS:
            if not _same_number(optimizer.get(name), request.optimizer.get(name)):
                issues.append(
                    f"campaign-request-drift:{name}:{optimizer.get(name)!r}!="
                    f"{request.optimizer.get(name)!r}"
                )
        if digest_of(dict(plan)) != digest_of(request.experiment_plan):
            drifted = sorted(
                k
                for k in set(plan) | set(request.experiment_plan)
                if not _same_number(plan.get(k), request.experiment_plan.get(k))
            )
            issues.append(f"campaign-request-drift:experimentPlan:{','.join(drifted) or '?'}")
        targets = output_targets_for(
            str(plan.get("adapterName") or ""),
            str(plan.get("campaignId") or ""),
            str(plan.get("runId") or ""),
        )
        if targets != request.output_targets:
            issues.append("campaign-request-drift:outputTargets")
    return sorted(dict.fromkeys(issues))


def bind_to_release_authority(
    request: ImmutableCampaignRequest, authority_doc: Mapping[str, Any]
) -> dict[str, Any]:
    """A COPY of the authority document carrying ``campaignRequestDigest``
    beside ``configDigest`` (filled from the request when null). The
    signature field is untouched: null stays null, and an existing
    signature no longer verifies over the changed payload — exactly the
    point (a changed scope needs a new human signature)."""
    bound = dict(authority_doc)
    bound["campaignRequestDigest"] = request.digest()
    if bound.get("configDigest") in (None, "") and request.config_digest:
        bound["configDigest"] = request.config_digest
    if "campaignId" in bound and bound.get("campaignId") in (None, ""):
        bound["campaignId"] = request.campaign_id
    return bound


def release_authority_binding_issues(
    authority_doc: Mapping[str, Any], request_digest: str | None
) -> list[str]:
    """Why the authority does not cover this request."""
    bound = authority_doc.get("campaignRequestDigest")
    if bound in (None, ""):
        return [
            "release-authority-campaign-request-unbound: the authority carries no "
            "campaignRequestDigest (bind_to_release_authority, then sign)"
        ]
    if not _DIGEST_RE.match(str(bound)):
        return ["release-authority-campaign-request-digest-malformed"]
    if request_digest is None:
        return ["release-authority-campaign-request-unverifiable:no-campaign-request"]
    if bound != request_digest:
        return [
            "release-authority-campaign-request-digest-mismatch: the signed scope is another "
            "campaign request (steps, caps, stage, campaign, optimizer, recipe or inputs changed)"
        ]
    return []


__all__ = [
    "CAMPAIGN_REQUEST_KIND",
    "CAP_KEYS",
    "OPTIMIZER_KEYS",
    "OPTIMIZER_SCHEDULE",
    "REQUIRED_FOR_EXECUTION",
    "ImmutableCampaignRequest",
    "bind_to_release_authority",
    "build_campaign_request",
    "campaign_request_drift_issues",
    "caps_from_plan",
    "digest_of",
    "optimizer_from_plan",
    "output_targets_for",
    "pod_profile_from",
    "release_authority_binding_issues",
]
