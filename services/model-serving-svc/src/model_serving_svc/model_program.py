"""Model-program governance contracts (Phases 2-4) — Python enforcement.

Restates the vocabularies and the campaign state machine from
@aivo/aivo-intelligence-contracts (src/model-program.ts). Parity is pinned
two ways: the enum vocabularies against the generated JSON Schema
artifacts (test_contract_parity.py), and the transition MAP against a
canonical digest both literals pin (TRAINING_CAMPAIGN_TRANSITIONS_DIGEST)
— drift on either side fails that side's own suite.

Everything validates by issue list (house convention): every problem at
once, empty list = acceptable, and callers refuse on non-empty rather
than trusting the caller before them.
"""
from __future__ import annotations

import hashlib
import json
import re
from typing import Any

# ── Family members ───────────────────────────────────────────────────

#: The PLANNED subset of AIVO_MODEL_FAMILY (MODEL_FAMILY_PLAN.md). Every
#: other family id is RESERVED: a campaign naming it is refused. A name
#: existing in the family tuple is not a mandate to build a model.
PLANNED_MODEL_FAMILY_MEMBERS: tuple[str, ...] = (
    "aivo-educore",
    "aivo-embed",
    "aivo-kt",
    "aivo-policy",
)

# ── Training sources ─────────────────────────────────────────────────

TRAINING_SOURCE_CLASSES: tuple[str, ...] = (
    "synchronized_curriculum",
    "repository_owned",
    "open_license",
    "commercial_grant",
    "learner_interaction",
    "synthetic",
)

#: Source classes whose inclusion in a manifest requires a live (unrevoked,
#: unexpired) training-use grant row. repository_owned rests on an owner
#: attestation recorded as its grant; learner_interaction and synthetic
#: rest on governance decisions that are ALSO recorded as grants — only
#: nothing is exempt, which is the point.
GRANT_REQUIRED_CLASSES: frozenset[str] = frozenset(TRAINING_SOURCE_CLASSES)

#: Licenses acceptable for training use — twin of
#: ml/src/aivo_ml/corpus/manifest.py TRAINING_LICENSE_ALLOWLIST.
TRAINING_LICENSE_ALLOWLIST: frozenset[str] = frozenset(
    {
        "CC0-1.0",
        "CC-BY-4.0",
        "CC-BY-SA-4.0",
        "Apache-2.0",
        "MIT",
        "BSD-3-Clause",
        "public-domain",
        "commercial-grant",
    }
)

SYNTHETIC_REVIEWER_STATES: tuple[str, ...] = ("unreviewed", "approved", "rejected")
SYNTHETIC_SAFETY_VERDICTS: tuple[str, ...] = ("pass", "fail", "unreviewed")

# ── Dataset manifests ────────────────────────────────────────────────

TRAINING_MANIFEST_STATUSES: tuple[str, ...] = (
    "draft",
    "built",
    "approved",
    "rejected",
    "superseded",
)

TRAINING_REPORT_KINDS: tuple[str, ...] = (
    "dedup",
    "contamination",
    "quality",
    "pii",
    "distribution",
)

TRAINING_REPORT_STATUSES: tuple[str, ...] = ("clean", "findings", "resolved", "failed")

#: Report statuses that permit approval of a manifest version.
APPROVABLE_REPORT_STATUSES: frozenset[str] = frozenset({"clean", "resolved"})

DATA_ORIGINS: tuple[str, ...] = ("real", "synthetic", "mixed")

# ── Base models ──────────────────────────────────────────────────────

BASE_MODEL_STATUSES: tuple[str, ...] = ("candidate", "evaluating", "approved", "rejected")

# ── Campaigns ────────────────────────────────────────────────────────

TRAINING_CAMPAIGN_TRACKS: tuple[str, ...] = ("track-a", "track-b")

CAMPAIGN_MANIFEST_ROLES: tuple[str, ...] = (
    "pretrain",
    "sft",
    "preference",
    "distillation",
    "evaluation",
)

TRAINING_CAMPAIGN_STATES: tuple[str, ...] = (
    "draft",
    "approved",
    "queued",
    "running",
    "checkpointed",
    "completed",
    "failed",
    "evaluating",
    "qualified",
    "rejected",
    "registered",
    "shadow",
    "staging",
    "canary",
    "production",
    "cancelled",
)

#: The CLOSED transition map (twin literal of TRAINING_CAMPAIGN_TRANSITIONS
#: in model-program.ts). canary→staging / production→canary are the SLO
#: halt's rollback demotions; rejected and cancelled are terminal.
TRAINING_CAMPAIGN_TRANSITIONS: dict[str, tuple[str, ...]] = {
    "draft": ("approved", "cancelled"),
    "approved": ("queued", "cancelled"),
    "queued": ("running", "cancelled"),
    "running": ("checkpointed", "completed", "failed", "cancelled"),
    "checkpointed": ("running", "failed", "cancelled"),
    "completed": ("evaluating",),
    "failed": ("queued", "cancelled"),
    "evaluating": ("qualified", "rejected"),
    "qualified": ("registered", "cancelled"),
    "registered": ("shadow", "cancelled"),
    "shadow": ("staging", "cancelled"),
    "staging": ("canary", "cancelled"),
    "canary": ("production", "staging", "cancelled"),
    "production": ("canary",),
    "rejected": (),
    "cancelled": (),
}

#: Canonical digest both twin literals pin — see model-program.test.ts.
TRAINING_CAMPAIGN_TRANSITIONS_DIGEST = (
    "sha256:dd7314b96b0080c51b66fbfc72ec11c48d621cf83d9f1d3e81650fbf43778abf"
)

#: States a runner may hold a lease in.
CAMPAIGN_RUNNER_STATES: tuple[str, ...] = ("running", "checkpointed")

#: Human-only transitions: automation (runner token) may never take these
#: edges. Approval, qualification and every serving-ladder move are dated
#: human decisions; the runner's edges are the execution loop only.
HUMAN_ONLY_TRANSITIONS: frozenset[tuple[str, str]] = frozenset(
    {
        ("draft", "approved"),
        ("evaluating", "qualified"),
        ("evaluating", "rejected"),
        ("qualified", "registered"),
        ("registered", "shadow"),
        ("shadow", "staging"),
        ("staging", "canary"),
        ("canary", "production"),
    }
)

_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,63}$")
_SOURCE_KEY_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_CODE_SHA_RE = re.compile(r"^[0-9a-f]{40}$")


def transitions_digest() -> str:
    """Recompute the canonical digest from THIS literal (test pins it)."""
    canonical = json.dumps(
        {k: sorted(v) for k, v in TRAINING_CAMPAIGN_TRANSITIONS.items()},
        sort_keys=True,
        separators=(",", ":"),
    )
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def is_transition_allowed(from_state: str, to_state: str) -> bool:
    return to_state in TRAINING_CAMPAIGN_TRANSITIONS.get(from_state, ())


# ── Validators (issue-list convention) ───────────────────────────────


def validate_source_registration(body: dict[str, Any]) -> list[str]:
    """Every problem with a training-source registration at once."""
    issues: list[str] = []
    key = body.get("sourceKey")
    if not isinstance(key, str) or not _SOURCE_KEY_RE.match(key):
        issues.append("sourceKey:invalid-format")
    source_class = body.get("sourceClass")
    if source_class not in TRAINING_SOURCE_CLASSES:
        issues.append(f"sourceClass:unknown:{source_class}")
    for field in ("title", "rightsHolder"):
        if not isinstance(body.get(field), str) or not str(body.get(field)).strip():
            issues.append(f"{field}:required")
    license_id = body.get("licenseIdentifier")
    if not isinstance(license_id, str) or not license_id.strip():
        issues.append("licenseIdentifier:required")
    elif license_id not in TRAINING_LICENSE_ALLOWLIST:
        # Fail closed: an unknown license is not a training license.
        issues.append(f"licenseIdentifier:not-approved-for-training:{license_id}")
    if not isinstance(body.get("licenseSnapshot"), dict) or not body.get("licenseSnapshot"):
        issues.append("licenseSnapshot:required")
    if not isinstance(body.get("provenance"), dict) or not body.get("provenance"):
        issues.append("provenance:required")
    origin = body.get("dataOrigin")
    if origin not in ("real", "synthetic"):
        # A single source is real or synthetic; "mixed" is a MANIFEST label.
        issues.append(f"dataOrigin:invalid:{origin}")
    if source_class in ("commercial_grant", "synchronized_curriculum"):
        ref = body.get("agreementReference")
        if not isinstance(ref, str) or not ref.strip():
            issues.append(f"agreementReference:required-for-{source_class}")
    if source_class == "synchronized_curriculum" and not body.get("curriculumSourceId"):
        issues.append("curriculumSourceId:required-for-synchronized_curriculum")
    if source_class == "synthetic" and origin == "real":
        issues.append("dataOrigin:synthetic-class-cannot-claim-real")
    return issues


def validate_campaign_draft(body: dict[str, Any]) -> list[str]:
    """Every problem with a campaign draft at once. The reserved-family
    gate lives here: this is what makes a name not a mandate."""
    issues: list[str] = []
    name = body.get("campaignName")
    if not isinstance(name, str) or not _NAME_RE.match(name):
        issues.append("campaignName:invalid-format")
    member = body.get("familyMember")
    if member not in PLANNED_MODEL_FAMILY_MEMBERS:
        issues.append(f"familyMember:model_family_member_not_planned:{member}")
    if not isinstance(body.get("modelVersion"), str) or not str(body.get("modelVersion")).strip():
        issues.append("modelVersion:required")
    track = body.get("track")
    if track not in TRAINING_CAMPAIGN_TRACKS:
        issues.append(f"track:unknown:{track}")
    base_ref = body.get("baseModelRef")
    if track == "track-a" and not base_ref:
        issues.append("baseModelRef:required-for-track-a")
    if track == "track-b" and base_ref:
        issues.append("baseModelRef:forbidden-for-track-b")
    if not isinstance(body.get("config"), dict) or not body.get("config"):
        issues.append("config:required")
    digest = body.get("configDigest")
    if not isinstance(digest, str) or not _DIGEST_RE.match(digest):
        issues.append("configDigest:invalid-format")
    if not isinstance(body.get("evalSuiteVersion"), str) or not str(
        body.get("evalSuiteVersion")
    ).strip():
        issues.append("evalSuiteVersion:required")
    code_sha = body.get("codeSha")
    if not isinstance(code_sha, str) or not _CODE_SHA_RE.match(code_sha):
        issues.append("codeSha:invalid-format")
    manifests = body.get("manifests")
    if not isinstance(manifests, list) or not manifests:
        issues.append("manifests:required")
    else:
        seen: set[tuple[str, str]] = set()
        for i, entry in enumerate(manifests):
            if not isinstance(entry, dict):
                issues.append(f"manifests[{i}]:invalid")
                continue
            role = entry.get("role")
            if role not in CAMPAIGN_MANIFEST_ROLES:
                issues.append(f"manifests[{i}].role:unknown:{role}")
            mid = entry.get("manifestId")
            if not isinstance(mid, str) or not mid.strip():
                issues.append(f"manifests[{i}].manifestId:required")
            elif (mid, str(role)) in seen:
                issues.append(f"manifests[{i}]:duplicate:{mid}:{role}")
            else:
                seen.add((mid, str(role)))
        roles = {str(e.get("role")) for e in manifests if isinstance(e, dict)}
        if not roles & {"pretrain", "sft", "preference", "distillation"}:
            issues.append("manifests:no-training-role-manifest")
    return issues


def validate_report_submission(body: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    kind = body.get("reportKind")
    if kind not in TRAINING_REPORT_KINDS:
        issues.append(f"reportKind:unknown:{kind}")
    status = body.get("status")
    if status not in TRAINING_REPORT_STATUSES:
        issues.append(f"status:unknown:{status}")
    digest = body.get("reportDigest")
    if not isinstance(digest, str) or not _DIGEST_RE.match(digest):
        issues.append("reportDigest:invalid-format")
    if not isinstance(body.get("summary"), dict):
        issues.append("summary:required")
    return issues


def scorecard_qualification_blockers(
    scorecard_raw: dict[str, Any],
    campaign: dict[str, Any],
    campaign_manifest_digests: set[str],
) -> list[str]:
    """Why this scorecard does NOT qualify this campaign's artifact.

    Two layers, both fail-closed: the scorecard against ITSELF and its
    frozen suite (aivo_ml.evals.qualification_blockers — every category
    must have run and passed), then the BINDING cross-checks against the
    campaign row — a perfect scorecard for a different artifact, receipt,
    suite, code SHA or corpus qualifies nothing here.
    """
    from aivo_ml.evals import ModelScorecard, get_suite, qualification_blockers

    scorecard = ModelScorecard.from_dict(scorecard_raw)
    try:
        suite = get_suite(scorecard.eval_suite_version)
    except KeyError:
        return [f"unknown-eval-suite:{scorecard.eval_suite_version}"]
    blockers = qualification_blockers(scorecard, suite)

    checks: tuple[tuple[str, str, str | None], ...] = (
        ("modelId", scorecard.model_id, campaign.get("family_member")),
        ("modelVersion", scorecard.model_version, campaign.get("model_version")),
        ("artifactDigest", scorecard.artifact_digest, campaign.get("artifact_digest")),
        ("receiptDigest", scorecard.receipt_digest, campaign.get("receipt_digest")),
        ("evalSuiteVersion", scorecard.eval_suite_version, campaign.get("eval_suite_version")),
        ("codeSha", scorecard.code_sha, campaign.get("code_sha")),
    )
    for name, on_scorecard, on_campaign in checks:
        if on_campaign is None or on_scorecard != on_campaign:
            blockers.append(f"binding-mismatch:{name}:{on_scorecard}!={on_campaign}")
    receipt = campaign.get("receipt") or {}
    receipt_origin = (receipt.get("inputs") or {}).get("data_origin")
    if scorecard.data_origin != receipt_origin:
        blockers.append(
            f"binding-mismatch:dataOrigin:{scorecard.data_origin}!={receipt_origin}"
        )
    for digest in scorecard.dataset_manifest_digests:
        if digest not in campaign_manifest_digests:
            blockers.append(f"dataset-manifest-not-pinned-by-campaign:{digest}")
    return blockers


def manifest_approval_blockers(
    manifest_status: str,
    manifest_digest: str | None,
    reports: dict[str, str],
) -> list[str]:
    """Why a manifest version may NOT be approved right now.

    ``reports`` maps report kind → status for the rows that exist. Every
    kind must be present with an approvable status; a missing report is a
    blocker, not a default pass.
    """
    blockers: list[str] = []
    if manifest_status != "built":
        blockers.append(f"manifest-not-built:{manifest_status}")
    if not manifest_digest:
        blockers.append("manifest-digest-missing")
    for kind in TRAINING_REPORT_KINDS:
        status = reports.get(kind)
        if status is None:
            blockers.append(f"report-missing:{kind}")
        elif status not in APPROVABLE_REPORT_STATUSES:
            blockers.append(f"report-not-approvable:{kind}:{status}")
    return blockers
