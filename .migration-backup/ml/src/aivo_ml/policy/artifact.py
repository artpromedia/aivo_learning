"""Versioned, signed ``aivo-policy`` artifact bundle (CC-33) and the ONLY
export the learning-svc shadow seam may consume.

The deployable unit is more than parameters: the model set (baselines +
proposed ranker), the pinned feature schema, the approved reward config,
the split report, the signed training receipt, the scorecard, the full
evaluation record and the shadow export are bundled; every file is
content-addressed in ``bundle.json``; the bundle manifest is signed with
the shared receipt keyring. Loading re-hashes every file, recomputes the
bundle digest, verifies the signature AND the receipt, cross-checks that
the scorecard and the shadow export name this very model set, and refuses
a bundle whose feature schema is not the one this code speaks
(stale-version refusal).

``shadow-export.json`` is the seam's input: a canonical-JSON PAYLOAD
STRING plus its SHA-256, so the TypeScript side verifies the exact bytes
(no cross-language canonicalisation), and the payload declares
``shadowOnly: true`` / ``executes: false``, the planner versions it was
trained against, when it was trained and its maximum age. The seam
refuses anything else — see ``shadow-ranker.ts`` ``loadShadowArtifact``.

Binding goes through the EXISTING ladder only (``offline`` or ``shadow``
with passed offline gates; a traffic stage is structurally absent), and a
rollback is only to a prior bundle with the same feature schema — or the
kill switch.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.corpus.release_families import canonical_json, digest_of
from aivo_ml.evals.scorecard import ModelScorecard
from aivo_ml.policy.dataset import PolicyEvent
from aivo_ml.policy.evaluate import (
    DEFAULT_THRESHOLDS,
    PolicyThresholds,
    policy_qualification_blockers,
)
from aivo_ml.policy.features import (
    FEATURE_ORDER,
    FEATURE_SCHEMA_VERSION,
    feature_issues,
    feature_schema,
    feature_schema_digest,
    feature_vector,
)
from aivo_ml.policy.trainer import (
    MODELS_FILE,
    POLICY_MODEL_ID,
    RECEIPT_FILE,
    REWARD_CONFIG_FILE,
    SPLIT_FILE,
    LinearPolicy,
    MLPPolicy,
    PolicyModelSet,
    TrainingRefused,
    load_run,
    softmax,
)
from aivo_ml.promotion import REGISTRABLE_STAGES, build_candidate_registration
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

ARTIFACT_KIND = "aivo.policy-artifact/1"
ARTIFACT_SIGNER = "aivo_ml.policy.artifact"
BUNDLE_MANIFEST = "bundle.json"
FEATURES_FILE = "features.json"
SCORECARD_FILE = "scorecard.json"
EVALUATION_FILE = "evaluation.json"
SHADOW_EXPORT_FILE = "shadow-export.json"
SHADOW_EXPORT_KIND = "aivo-policy-shadow-ranker/1"
SHADOW_PAYLOAD_KIND = "aivo-policy-shadow-ranker"
BUNDLE_FILES: tuple[str, ...] = (
    MODELS_FILE,
    FEATURES_FILE,
    REWARD_CONFIG_FILE,
    SPLIT_FILE,
    RECEIPT_FILE,
    SCORECARD_FILE,
    EVALUATION_FILE,
    SHADOW_EXPORT_FILE,
)
DEFAULT_GATEWAY_ROUTE = "/internal/adaptive/shadow-ranker"
STAGE_CEILING = "shadow"
#: Keys that must never appear in the shadow payload (identifiers, text).
FORBIDDEN_PAYLOAD_KEYS: frozenset[str] = frozenset(
    {
        "learnerId",
        "learner_id",
        "learnerKey",
        "tenantId",
        "tenant_id",
        "tenantKey",
        "studentId",
        "userId",
        "sessionId",
        "decisionId",
        "email",
        "name",
        "title",
        "text",
        "notes",
        "events",
        "records",
    }
)


class ArtifactIntegrityError(RuntimeError):
    """Bytes, digests, signature or bindings do not verify. Never loaded."""


class ArtifactRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("artifact refused: " + "; ".join(issues))
        self.issues = list(issues)


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


def receipt_digest(receipt: Mapping[str, Any]) -> str:
    """Digest of the signed portion (everything but the signature block)."""
    return digest_of({k: v for k, v in receipt.items() if k != "signature"})


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json(path: Path, payload: Any) -> None:
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


# ── Shadow export ────────────────────────────────────────────────────


def _keys(value: Any, out: set[str]) -> None:
    if isinstance(value, dict):
        for k, v in value.items():
            out.add(str(k))
            _keys(v, out)
    elif isinstance(value, list):
        for v in value:
            _keys(v, out)


def build_shadow_export(
    model_set: PolicyModelSet,
    *,
    model_version: str,
    planner_versions: Sequence[str],
    trained_at: str,
    max_age_days: int,
    dataset_release_id: str,
    scorecard_id: str,
    qualification: str,
) -> dict[str, Any]:
    """The seam's input document: a canonical payload STRING + its sha256."""
    if not planner_versions:
        raise ArtifactRefused(
            [
                "planner-versions-empty: the export must name the planner versions it was trained against"
            ]
        )
    if max_age_days < 1:
        raise ArtifactRefused(["max-age-days-invalid"])
    proposed = model_set.models[model_set.proposed]
    payload = {
        "kind": SHADOW_PAYLOAD_KIND,
        "version": model_version,
        "modelId": POLICY_MODEL_ID,
        "modelsDigest": model_set.digest(),
        "featureSchemaVersion": model_set.feature_schema_version,
        "featureSchemaDigest": model_set.feature_schema_digest,
        "featureNames": list(FEATURE_ORDER),
        "model": proposed.to_dict(),
        "plannerVersions": sorted(set(planner_versions)),
        "trainedAt": trained_at,
        "maxAgeDays": int(max_age_days),
        "datasetReleaseId": dataset_release_id,
        "scorecardId": scorecard_id,
        "qualification": qualification,
        "shadowOnly": True,
        "executes": False,
    }
    found: set[str] = set()
    _keys(payload, found)
    leaked = sorted(found & FORBIDDEN_PAYLOAD_KEYS)
    if leaked:
        raise ArtifactRefused([f"shadow-payload-forbidden-key:{k}" for k in leaked])
    text = canonical_json(payload)
    return {
        "kind": SHADOW_EXPORT_KIND,
        "payload": text,
        "payloadSha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
    }


def verify_shadow_export(doc: Mapping[str, Any]) -> list[str]:
    """Issue list (empty = intact and well-formed)."""
    issues: list[str] = []
    if doc.get("kind") != SHADOW_EXPORT_KIND:
        issues.append(f"shadow-export-kind-unknown:{doc.get('kind')}")
    text = doc.get("payload")
    if not isinstance(text, str) or not text:
        return [*issues, "shadow-export-payload-missing"]
    if hashlib.sha256(text.encode("utf-8")).hexdigest() != doc.get("payloadSha256"):
        issues.append("shadow-export-payload-sha256-mismatch")
    try:
        payload = json.loads(text)
    except json.JSONDecodeError:
        return [*issues, "shadow-export-payload-unparseable"]
    if payload.get("kind") != SHADOW_PAYLOAD_KIND:
        issues.append("shadow-payload-kind-unknown")
    if payload.get("shadowOnly") is not True or payload.get("executes") is not False:
        issues.append("shadow-payload-not-shadow-only")
    if payload.get("featureSchemaVersion") != FEATURE_SCHEMA_VERSION:
        issues.append(f"shadow-payload-feature-schema-stale:{payload.get('featureSchemaVersion')}")
    if list(payload.get("featureNames") or []) != list(FEATURE_ORDER):
        issues.append("shadow-payload-feature-order-mismatch")
    if not payload.get("plannerVersions"):
        issues.append("shadow-payload-planner-versions-empty")
    found: set[str] = set()
    _keys(payload, found)
    issues.extend(
        f"shadow-payload-forbidden-key:{k}" for k in sorted(found & FORBIDDEN_PAYLOAD_KEYS)
    )
    return issues


def shadow_payload(doc: Mapping[str, Any]) -> dict[str, Any]:
    problems = verify_shadow_export(doc)
    if problems:
        raise ArtifactIntegrityError("; ".join(problems))
    return dict(json.loads(str(doc["payload"])))


# ── The bundle ───────────────────────────────────────────────────────


@dataclass(frozen=True)
class PolicyArtifact:
    root: Path
    manifest: dict[str, Any]

    @property
    def model_version(self) -> str:
        return str(self.manifest["modelVersion"])

    @property
    def artifact_digest(self) -> str:
        return str(self.manifest["artifactDigest"])

    @property
    def models_digest(self) -> str:
        return str(self.manifest["modelsDigest"])

    @property
    def receipt_digest(self) -> str:
        return str(self.manifest["receiptDigest"])

    @property
    def feature_schema_version(self) -> str:
        return str(self.manifest["featureSchemaVersion"])

    @property
    def qualification(self) -> dict[str, Any]:
        return dict(self.manifest["qualification"])

    def read(self, name: str) -> Any:
        return _load_json(self.root / name)

    def model_set(self) -> PolicyModelSet:
        raw = dict(self.read(MODELS_FILE))
        raw.pop("modelsDigest", None)
        return PolicyModelSet.from_dict(raw)

    def shadow_export(self) -> dict[str, Any]:
        return dict(self.read(SHADOW_EXPORT_FILE))


def _bundle_digest(files: Mapping[str, str]) -> str:
    return digest_of({k: files[k] for k in sorted(files)})


def write_policy_artifact(
    run_dir: str | Path,
    evaluation_dir: str | Path,
    out_dir: str | Path,
    *,
    keyring: SigningKeyring | None,
    planner_versions: Sequence[str],
    trained_at: str | None = None,
    max_age_days: int = 90,
    signer: str = ARTIFACT_SIGNER,
    dataset_release_id: str = "",
) -> PolicyArtifact:
    """Bundle a run + its evaluation into a signed artifact. Refuses an
    unsigned or non-completed receipt, a scorecard bound to another model
    set or receipt, a reward config / feature schema the models do not
    name, and refuses to write without a signing key."""
    if keyring is None:
        raise ArtifactRefused(
            ["no-signing-key: AIVO_TRAINING_RECEIPT_KEY_V<N> is required to sign a bundle"]
        )
    run = Path(run_dir)
    evaluation = Path(evaluation_dir)
    issues: list[str] = []
    try:
        model_set, receipt, _split, reward_config = load_run(run)
    except TrainingRefused as exc:
        raise ArtifactRefused(exc.issues) from None
    if receipt.run.status != "completed":
        issues.append(f"receipt-run-not-completed:{receipt.run.status}")
    if receipt.signature is None:
        issues.append("receipt-unsigned")
    issues.extend(f"receipt:{i}" for i in verify_receipt(receipt, keyring))
    receipt_doc = receipt.to_dict()
    scorecard_path = evaluation / SCORECARD_FILE
    if not scorecard_path.exists():
        issues.append("scorecard-missing")
        raise ArtifactRefused(issues)
    scorecard = ModelScorecard.from_dict(_load_json(scorecard_path))
    issues.extend(f"scorecard:{i}" for i in scorecard.validate())
    if scorecard.artifact_digest != model_set.digest():
        issues.append("scorecard-not-bound-to-these-models")
    if scorecard.receipt_digest != receipt_digest(receipt_doc):
        issues.append("scorecard-not-bound-to-this-receipt")
    if scorecard.model_id != POLICY_MODEL_ID:
        issues.append(f"scorecard-model-id:{scorecard.model_id}")
    if digest_of(reward_config) != model_set.reward_config_digest:
        issues.append("reward-config-not-the-one-the-models-name")
    if model_set.feature_schema_digest != feature_schema_digest():
        issues.append("feature-schema-digest-mismatch: models were trained against another schema")
    if model_set.feature_schema_version != FEATURE_SCHEMA_VERSION:
        issues.append(f"feature-schema-version-stale:{model_set.feature_schema_version}")
    if not (evaluation / EVALUATION_FILE).exists():
        issues.append("evaluation-missing")
        raise ArtifactRefused(issues)
    evaluation_doc = _load_json(evaluation / EVALUATION_FILE)
    if evaluation_doc.get("kind") != "aivo-policy-evaluation/1":
        issues.append(f"evaluation-kind-unknown:{evaluation_doc.get('kind')}")
    try:
        thresholds = PolicyThresholds.from_dict(evaluation_doc.get("thresholds") or {})
    except (TypeError, ValueError) as exc:
        thresholds = DEFAULT_THRESHOLDS
        issues.append(f"evaluation-thresholds-invalid:{exc}")
    if issues:
        raise ArtifactRefused(issues)

    # Qualification is recomputed against the threshold table the EVALUATION
    # declared; the scorecard's bound suite digest must agree with it (a
    # tampered table surfaces as ``suite-digest-mismatch``).
    blockers = policy_qualification_blockers(scorecard, thresholds)
    qualification: dict[str, Any] = {
        "verdict": "HOLD" if blockers else "PASS",
        "blockers": blockers,
    }
    when = trained_at or receipt.run.finished_at or _now()
    export = build_shadow_export(
        model_set,
        model_version=model_set.model_version,
        planner_versions=planner_versions,
        trained_at=when,
        max_age_days=max_age_days,
        dataset_release_id=dataset_release_id or str(evaluation_doc.get("datasetReleaseId") or ""),
        scorecard_id=scorecard.scorecard_id,
        qualification=str(qualification["verdict"]),
    )

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(run / MODELS_FILE, out / MODELS_FILE)
    shutil.copyfile(run / REWARD_CONFIG_FILE, out / REWARD_CONFIG_FILE)
    shutil.copyfile(run / SPLIT_FILE, out / SPLIT_FILE)
    _write_json(out / RECEIPT_FILE, receipt_doc)
    shutil.copyfile(scorecard_path, out / SCORECARD_FILE)
    shutil.copyfile(evaluation / EVALUATION_FILE, out / EVALUATION_FILE)
    _write_json(out / FEATURES_FILE, {**feature_schema(), "digest": feature_schema_digest()})
    _write_json(out / SHADOW_EXPORT_FILE, export)

    files = {name: _file_sha256(out / name) for name in BUNDLE_FILES}
    payload: dict[str, Any] = {
        "kind": ARTIFACT_KIND,
        "modelId": POLICY_MODEL_ID,
        "modelVersion": model_set.model_version,
        "artifactDigest": _bundle_digest(files),
        "modelsDigest": model_set.digest(),
        "receiptDigest": receipt_digest(receipt_doc),
        "scorecardId": scorecard.scorecard_id,
        "scorecardDigest": scorecard.digest(),
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "featureSchemaDigest": feature_schema_digest(),
        "rewardConfigDigest": model_set.reward_config_digest,
        "datasetManifestDigests": list(scorecard.dataset_manifest_digests),
        "datasetReleaseId": json.loads(export["payload"])["datasetReleaseId"],
        "shadowExportSha256": export["payloadSha256"],
        "plannerVersions": sorted(set(planner_versions)),
        "trainedAt": when,
        "maxAgeDays": int(max_age_days),
        "qualification": qualification,
        "stageCeiling": STAGE_CEILING,
        "files": files,
        "createdAt": _now(),
    }
    try:
        signature = sign_document(payload, signer, keyring)
    except SigningRequired as exc:
        raise ArtifactRefused([f"no-signing-key:{exc}"]) from None
    manifest = {**payload, "signature": signature}
    _write_json(out / BUNDLE_MANIFEST, manifest)
    return PolicyArtifact(root=out, manifest=manifest)


def load_policy_artifact(root: str | Path, keyring: SigningKeyring | None) -> PolicyArtifact:
    """Re-hash every file, recompute the bundle digest, verify the manifest
    signature and the receipt, cross-check every binding, refuse a stale
    feature schema. Anything wrong → :class:`ArtifactIntegrityError`."""
    base = Path(root)
    manifest_path = base / BUNDLE_MANIFEST
    if not manifest_path.exists():
        raise ArtifactIntegrityError("bundle.json missing")
    manifest = _load_json(manifest_path)
    problems: list[str] = []
    if manifest.get("kind") != ARTIFACT_KIND:
        problems.append(f"bundle-kind-unknown:{manifest.get('kind')}")
    files = manifest.get("files") or {}
    for name in BUNDLE_FILES:
        path = base / name
        if not path.exists():
            problems.append(f"file-missing:{name}")
            continue
        if _file_sha256(path) != files.get(name):
            problems.append(f"file-digest-mismatch:{name}")
    if set(files) != set(BUNDLE_FILES):
        problems.append("file-list-differs-from-bundle-files")
    if manifest.get("artifactDigest") != _bundle_digest({k: str(v) for k, v in files.items()}):
        problems.append("artifact-digest-mismatch")
    signature = manifest.get("signature")
    payload = {k: v for k, v in manifest.items() if k != "signature"}
    if not isinstance(signature, dict):
        problems.append("bundle-unsigned")
    else:
        problems.extend(
            f"bundle-signature:{i}" for i in verify_document_signature(payload, signature, keyring)
        )
    if manifest.get("stageCeiling") != STAGE_CEILING or manifest.get("modelId") != POLICY_MODEL_ID:
        problems.append("bundle-not-a-shadow-only-aivo-policy-artifact")
    if (
        manifest.get("featureSchemaVersion") != FEATURE_SCHEMA_VERSION
        or manifest.get("featureSchemaDigest") != feature_schema_digest()
    ):
        problems.append("feature-schema-stale-or-foreign")
    if problems:
        raise ArtifactIntegrityError("; ".join(problems))

    # Cross-bindings (only once the bytes are known to be intact).
    raw_models = dict(_load_json(base / MODELS_FILE))
    claimed = raw_models.pop("modelsDigest", None)
    model_set = PolicyModelSet.from_dict(raw_models)
    if claimed != model_set.digest() or model_set.digest() != manifest.get("modelsDigest"):
        problems.append("models-digest-mismatch")
    receipt = TrainingReceipt.from_dict(_load_json(base / RECEIPT_FILE))
    problems.extend(f"receipt:{i}" for i in verify_receipt(receipt, keyring))
    if receipt.artifact_digest != model_set.digest():
        problems.append("receipt-not-bound-to-these-models")
    if receipt_digest(receipt.to_dict()) != manifest.get("receiptDigest"):
        problems.append("receipt-digest-mismatch")
    scorecard = ModelScorecard.from_dict(_load_json(base / SCORECARD_FILE))
    if scorecard.artifact_digest != model_set.digest() or scorecard.receipt_digest != manifest.get(
        "receiptDigest"
    ):
        problems.append("scorecard-not-bound-to-this-artifact")
    if scorecard.digest() != manifest.get("scorecardDigest"):
        problems.append("scorecard-digest-mismatch")
    export = _load_json(base / SHADOW_EXPORT_FILE)
    problems.extend(verify_shadow_export(export))
    if not problems:
        payload_doc = json.loads(export["payload"])
        if payload_doc.get("modelsDigest") != model_set.digest() or payload_doc.get(
            "version"
        ) != manifest.get("modelVersion"):
            problems.append("shadow-export-not-bound-to-these-models")
        if export.get("payloadSha256") != manifest.get("shadowExportSha256"):
            problems.append("shadow-export-sha-mismatch")
    if problems:
        raise ArtifactIntegrityError("; ".join(problems))
    return PolicyArtifact(root=base, manifest=manifest)


# ── Ladder binding and rollback ──────────────────────────────────────


def build_binding(
    artifact: PolicyArtifact,
    stage: str,
    *,
    activated_at: str | None = None,
    gateway_route: str = DEFAULT_GATEWAY_ROUTE,
    offline_gate_evidence: Sequence[Mapping[str, Any]] | None = None,
    rollback_deployment_id: str | None = None,
) -> dict[str, Any]:
    """Registration payload through the EXISTING ladder. ``offline`` (or
    ``shadow`` with passed offline gates) only — canary / production are
    refused by the ladder itself, and the payload records the shadow
    ceiling and the export digest the seam must pin."""
    if stage not in REGISTRABLE_STAGES:
        raise ArtifactRefused(
            [f"stage-not-registrable-for-aivo-policy:{stage}: ceiling is {STAGE_CEILING}"]
        )
    payload = build_candidate_registration(
        model_id=POLICY_MODEL_ID,
        model_version=artifact.model_version,
        artifact_digest=artifact.artifact_digest,
        stage=stage,
        scorecard=dict(artifact.read(SCORECARD_FILE)),
        training_receipt=dict(artifact.read(RECEIPT_FILE)),
        gateway_route=gateway_route,
        activated_at=activated_at or _now(),
        offline_gate_evidence=[dict(r) for r in (offline_gate_evidence or [])],
        rollback_deployment_id=rollback_deployment_id,
    )
    payload["policyShadow"] = {
        "stageCeiling": STAGE_CEILING,
        "shadowExportSha256": artifact.manifest["shadowExportSha256"],
        "featureSchemaVersion": artifact.feature_schema_version,
        "plannerVersions": list(artifact.manifest["plannerVersions"]),
        "killSwitch": "AIVO_POLICY_RANKER=off",
        "executesDecisions": False,
    }
    return payload


def rollback_plan(current: PolicyArtifact, previous: PolicyArtifact) -> dict[str, Any]:
    """Rollback = point the seam at the PREVIOUS bundle's shadow export (or
    the kill switch). Refuses a no-op, a different feature schema, or a
    previous bundle that is not itself qualified for shadow consumption."""
    issues: list[str] = []
    if current.artifact_digest == previous.artifact_digest:
        issues.append("rollback-target-is-current")
    if previous.feature_schema_version != current.feature_schema_version:
        issues.append(
            f"rollback-feature-schema-differs:{previous.feature_schema_version}!={current.feature_schema_version}"
        )
    if previous.manifest.get("stageCeiling") != STAGE_CEILING:
        issues.append("rollback-target-not-shadow-only")
    if issues:
        raise ArtifactRefused(issues)
    return {
        "kind": "aivo-policy-rollback-plan/1",
        "from": {"modelVersion": current.model_version, "artifactDigest": current.artifact_digest},
        "to": {"modelVersion": previous.model_version, "artifactDigest": previous.artifact_digest},
        "shadowExportSha256": previous.manifest["shadowExportSha256"],
        "steps": [
            "set AIVO_POLICY_RANKER_ARTIFACT_PATH=<previous bundle>/shadow-export.json on learning-svc "
            "(the seam re-verifies the payload sha256 on every load)",
            "or set AIVO_POLICY_RANKER=off to fall back to the documented heuristic prior",
            "the deterministic planner is unaffected either way — it never consulted the ranker",
        ],
        "servedDecisionsAffected": 0,
        "note": "shadow-only: no learner delivery changes; only the shadow log's rankerVersion changes",
    }


# ── Shadow replay (the Python twin of the learning-svc seam) ─────────

KILL_SWITCH_ENV = "AIVO_POLICY_RANKER"
ARTIFACT_PATH_ENV = "AIVO_POLICY_RANKER_ARTIFACT_PATH"
REPLAY_OUTCOMES: tuple[str, ...] = ("ranked", "abstained", "error")
#: Closed vocabulary — byte-identical to ``shadow-ranker.ts`` (parity test).
REPLAY_REASON_CODES: tuple[str, ...] = (
    "kill-switch-off",
    "artifact-stale",
    "planner-version-unsupported",
    "planner-version-unknown",
    "no-eligible-candidates",
    "no-usable-features",
    "feature-refused",
    "shadow-error",
    "agrees-with-planner",
    "disagrees-with-planner",
    "planner-choice-unranked",
    "propensity-missing",
)
SERVED_BY = "deterministic"


def shadow_enabled(env: Mapping[str, str] | None = None) -> bool:
    """The kill switch: ``AIVO_POLICY_RANKER=off`` disables the learned
    ranker everywhere (the seam falls back to its documented heuristic)."""
    source = env if env is not None else os.environ
    return str(source.get(KILL_SWITCH_ENV, "")).strip().lower() != "off"


def artifact_stale(payload: Mapping[str, Any], now: str) -> bool:
    """True when ``trainedAt + maxAgeDays`` is before ``now`` (or unparseable)."""
    try:
        trained = datetime.fromisoformat(str(payload.get("trainedAt", "")).replace("Z", "+00:00"))
        current = datetime.fromisoformat(now.replace("Z", "+00:00"))
    except ValueError:
        return True
    if trained.tzinfo is None:
        trained = trained.replace(tzinfo=UTC)
    if current.tzinfo is None:
        current = current.replace(tzinfo=UTC)
    return trained + timedelta(days=int(payload.get("maxAgeDays", 0))) < current


@dataclass(frozen=True)
class ShadowReplayRecord:
    """One counterfactual comparison: what the ranker WOULD have chosen
    against what the planner DID choose. Identifiers never appear — the
    decision reference is a digest of the release's own surrogate."""

    decision_ref: str
    ranker_version: str
    outcome: str
    reason_codes: tuple[str, ...]
    ranked: tuple[dict[str, Any], ...]
    planner_selected: str | None
    shadow_selected: str | None
    agrees_with_planner: bool | None
    planner_choice_rank: int | None
    score_gap: float | None
    served_by: str = SERVED_BY
    executes: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "decisionRef": self.decision_ref,
            "rankerVersion": self.ranker_version,
            "outcome": self.outcome,
            "reasonCodes": list(self.reason_codes),
            "ranked": [dict(r) for r in self.ranked],
            "plannerSelected": self.planner_selected,
            "shadowSelected": self.shadow_selected,
            "agreesWithPlanner": self.agrees_with_planner,
            "plannerChoiceRank": self.planner_choice_rank,
            "scoreGap": self.score_gap,
            "servedBy": self.served_by,
            "executes": self.executes,
        }


def assert_redacted(record: Mapping[str, Any]) -> None:
    """A replay record may carry skill ids, numbers, codes and digests only."""
    found: set[str] = set()
    _keys(dict(record), found)
    leaked = sorted(found & FORBIDDEN_PAYLOAD_KEYS)
    if leaked:
        raise ArtifactRefused([f"replay-record-forbidden-key:{k}" for k in leaked])
    if record.get("servedBy") != SERVED_BY or record.get("executes") is not False:
        raise ArtifactRefused(["replay-record-not-shadow-only"])
    unknown = [c for c in record.get("reasonCodes", []) if c not in REPLAY_REASON_CODES]
    if unknown or record.get("outcome") not in REPLAY_OUTCOMES:
        raise ArtifactRefused([f"replay-record-vocabulary:{unknown or record.get('outcome')}"])


def _decision_ref(decision_id: str) -> str:
    return hashlib.sha256(decision_id.encode("utf-8")).hexdigest()[:16]


def _abstained(decision_id: str, version: str, code: str) -> ShadowReplayRecord:
    return ShadowReplayRecord(
        decision_ref=_decision_ref(decision_id),
        ranker_version=version,
        outcome="abstained",
        reason_codes=(code,),
        ranked=(),
        planner_selected=None,
        shadow_selected=None,
        agrees_with_planner=None,
        planner_choice_rank=None,
        score_gap=None,
    )


def replay_event(
    payload: Mapping[str, Any], event: PolicyEvent, *, model: Any
) -> ShadowReplayRecord:
    """Rank one logged candidate set in shadow and compare with the planner."""
    version = str(payload.get("version", ""))
    if event.planner_version not in payload.get("plannerVersions", []):
        return _abstained(event.decision_id, version, "planner-version-unsupported")
    eligible = [(i, c) for i, c in enumerate(event.candidates) if c.eligible]
    if not eligible:
        return _abstained(event.decision_id, version, "no-eligible-candidates")
    try:
        vectors = []
        for _i, candidate in eligible:
            problems = feature_issues(candidate.features)
            if problems:
                return _abstained(event.decision_id, version, "feature-refused")
            vectors.append(feature_vector(candidate.features))
        if all(all(v == 0.0 for v in vec) for vec in vectors):
            return _abstained(event.decision_id, version, "no-usable-features")
        scores = [float(model.score_vector(vec)) for vec in vectors]
    except Exception:  # the served decision never learns why the shadow failed
        return ShadowReplayRecord(
            decision_ref=_decision_ref(event.decision_id),
            ranker_version=version,
            outcome="error",
            reason_codes=("shadow-error",),
            ranked=(),
            planner_selected=event.chosen_skill_id,
            shadow_selected=None,
            agrees_with_planner=None,
            planner_choice_rank=None,
            score_gap=None,
        )
    probs = softmax(scores)
    order = sorted(
        range(len(eligible)), key=lambda k: (-round(scores[k], 4), eligible[k][1].skill_id)
    )
    ranked_rows: list[dict[str, Any]] = []
    planner_rank: int | None = None
    planner_score: float | None = None
    for rank, k in enumerate(order):
        skill_id = eligible[k][1].skill_id
        score = round(scores[k], 4)
        ranked_rows.append(
            {"rank": rank, "skillId": skill_id, "score": score, "probability": round(probs[k], 6)}
        )
        if skill_id == event.chosen_skill_id:
            planner_rank, planner_score = rank, score
    ranked = tuple(ranked_rows)
    shadow_selected = str(ranked_rows[0]["skillId"])
    top_score = float(ranked_rows[0]["score"])
    agrees = shadow_selected == event.chosen_skill_id
    codes = ["agrees-with-planner" if agrees else "disagrees-with-planner"]
    if planner_rank is None:
        codes.append("planner-choice-unranked")
    return ShadowReplayRecord(
        decision_ref=_decision_ref(event.decision_id),
        ranker_version=version,
        outcome="ranked",
        reason_codes=tuple(codes),
        ranked=ranked,
        planner_selected=event.chosen_skill_id,
        shadow_selected=shadow_selected,
        agrees_with_planner=agrees,
        planner_choice_rank=planner_rank,
        score_gap=None if planner_score is None else round(top_score - planner_score, 4),
    )


def shadow_replay(
    artifact: PolicyArtifact,
    events: Sequence[PolicyEvent],
    *,
    now: str,
    env: Mapping[str, str] | None = None,
) -> tuple[list[ShadowReplayRecord], str]:
    """Counterfactual comparison over logged decisions under the kill switch,
    staleness and planner-version rules of the seam. Returns the records and
    a replay digest (the same artifact over the same rows reproduces it)."""
    payload = shadow_payload(artifact.shadow_export())
    version = str(payload["version"])
    records: list[ShadowReplayRecord] = []
    if not shadow_enabled(env):
        records = [_abstained(e.decision_id, version, "kill-switch-off") for e in events]
    elif artifact_stale(payload, now):
        records = [_abstained(e.decision_id, version, "artifact-stale") for e in events]
    else:
        model = policy_from_payload(payload)
        records = [replay_event(payload, e, model=model) for e in events]
    for record in records:
        assert_redacted(record.to_dict())
    digest = digest_of([r.to_dict() for r in records])
    return records, digest


def policy_from_payload(payload: Mapping[str, Any]) -> Any:
    """The proposed model exactly as the seam scores it (rounded parameters)."""
    doc = dict(payload.get("model") or {})
    if doc.get("type") == "mlp":
        return MLPPolicy.from_dict(doc)
    if doc.get("type") == "linear":
        return LinearPolicy.from_dict(doc)
    raise ArtifactIntegrityError(f"shadow-payload-model-type-unknown:{doc.get('type')}")


def replay_summary(records: Sequence[ShadowReplayRecord]) -> dict[str, Any]:
    by_outcome: dict[str, int] = {}
    by_code: dict[str, int] = {}
    for record in records:
        by_outcome[record.outcome] = by_outcome.get(record.outcome, 0) + 1
        for code in record.reason_codes:
            by_code[code] = by_code.get(code, 0) + 1
    ranked = [r for r in records if r.outcome == "ranked"]
    agree = sum(1 for r in ranked if r.agrees_with_planner)
    return {
        "records": len(records),
        "byOutcome": dict(sorted(by_outcome.items())),
        "byReasonCode": dict(sorted(by_code.items())),
        "ranked": len(ranked),
        "agreementRate": round(agree / len(ranked), 6) if ranked else None,
        "servedBy": SERVED_BY,
        "executes": False,
    }


__all__ = [
    "ARTIFACT_KIND",
    "ARTIFACT_PATH_ENV",
    "BUNDLE_FILES",
    "BUNDLE_MANIFEST",
    "DEFAULT_GATEWAY_ROUTE",
    "EVALUATION_FILE",
    "FEATURES_FILE",
    "FORBIDDEN_PAYLOAD_KEYS",
    "KILL_SWITCH_ENV",
    "REPLAY_OUTCOMES",
    "REPLAY_REASON_CODES",
    "SCORECARD_FILE",
    "SERVED_BY",
    "SHADOW_EXPORT_FILE",
    "SHADOW_EXPORT_KIND",
    "SHADOW_PAYLOAD_KIND",
    "STAGE_CEILING",
    "ArtifactIntegrityError",
    "ArtifactRefused",
    "PolicyArtifact",
    "ShadowReplayRecord",
    "artifact_stale",
    "assert_redacted",
    "build_binding",
    "build_shadow_export",
    "load_policy_artifact",
    "policy_from_payload",
    "receipt_digest",
    "replay_event",
    "replay_summary",
    "rollback_plan",
    "shadow_enabled",
    "shadow_payload",
    "shadow_replay",
    "verify_shadow_export",
    "write_policy_artifact",
]
