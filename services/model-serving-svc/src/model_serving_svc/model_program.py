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
import os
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

#: Source classes whose content is EXTERNALLY sourced. Each MUST name the
#: training-source card (CC-11) it rests on in provenance.sourceCardId +
#: sourceCardVersion; migration 0250's manifest gate then refuses the
#: source unless that card chain is a decided, unrevoked TRAINING_CANDIDATE.
#: repository_owned / synthetic / learner_interaction keep their existing
#: evidence paths (DATA_RIGHTS_PLAN §2.2, §2.5, §2.6).
CARD_GATED_SOURCE_CLASSES: frozenset[str] = frozenset(
    {"open_license", "commercial_grant", "synchronized_curriculum"}
)

# ── Training-source cards (CC-11; twins of curriculum-source-contract) ─

SOURCE_CARD_CLASSIFICATIONS: tuple[str, ...] = (
    "TRAINING_CANDIDATE",
    "REFERENCE_OR_RAG_ONLY",
    "KT_POLICY_RESEARCH_CANDIDATE",
    "EVALUATION_ONLY",
    "HOLD_RIGHTS_UNCLEAR",
    "REJECTED",
)
SOURCE_CARD_CLASSIFICATIONS_DIGEST = (
    "sha256:82d639bc7019d6a6e6d18c59587ef2dd632abc3ab9f24bd0c24c4b38e4ec268e"
)
SOURCE_CARD_STATES: tuple[str, ...] = (
    "awaiting_review",
    "pending_second_approval",
    "decided",
    "superseded",
    "revoked",
)
SOURCE_CARD_LEVELS: tuple[str, ...] = ("collection", "document", "page_or_item", "embedded_asset")
#: Operator roles that may record rights decisions (platform-admin intel
#: RBAC `license.decide`). Automation never holds one of these.
RIGHTS_REVIEWER_ROLES: tuple[str, ...] = ("legal-compliance", "platform-admin")
#: The wire dialect the platform-admin BFF forwards in `x-aivo-active-role`:
#: `session.role`, an `@aivo/security` `Role` enum value (packages/security/
#: src/roles.ts) validated against PLATFORM_ADMIN_ROLES. Wire role → family
#: is `platformRoleFromWire` (apps/platform-admin/src/lib/rbac/roles.ts);
#: family → intel seat is FAMILY_TO_INTEL (lib/rbac/intel.ts): PLATFORM_ADMIN
#: → super → platform-admin, SECURITY → security → legal-compliance. The
#: display label `PLATFORM_SECOPS` (ROLES[...].short) never travels on the
#: wire and is refused. Every other wire role is the read-only auditor or has
#: no intel seat at all: never a reviewer. test_wire_role_map_mirrors_the_
#: platform_admin_rbac_sources pins this literal to those three files.
WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE: dict[str, str] = {
    "PLATFORM_ADMIN": "platform-admin",
    "SECURITY": "legal-compliance",
}


def resolve_session_reviewer_role(active_role: str | None) -> str | None:
    """The rights-reviewer role a forwarded session role carries, in either
    dialect (`SECURITY` or `legal-compliance`); None when the session holds
    no reviewer seat (auditor families, display labels, unknown roles, blank)."""
    if active_role is None:
        return None
    raw = active_role.strip()
    if raw in RIGHTS_REVIEWER_ROLES:
        return raw
    return WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE.get(raw.upper())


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

# ── Campaign job kinds (C07) ─────────────────────────────────────────

#: The typed execution jobs a campaign row can dispatch to a runner.
#: ``track-b-pretrain`` is the canonical Track-B pipeline
#: (aivo_ml.campaign, unchanged); ``qlora-adaptation`` is the governed
#: QLoRA adaptation job (aivo_ml.adaptation_campaign) over an APPROVED
#: track-a base and an ``sft`` manifest. Migration 0295 CHECKs the column.
CAMPAIGN_JOB_KINDS: tuple[str, ...] = ("track-b-pretrain", "qlora-adaptation")
DEFAULT_CAMPAIGN_JOB_KIND = "track-b-pretrain"
#: Config pins a ``qlora-adaptation`` draft must carry: the resolved
#: immutable campaign request, the closed recipe, the sealed
#: materialization and the dataset release. The runner re-derives every
#: one of them from the artifacts and the completion verifier compares
#: the signed run receipt against them.
QLORA_ADAPTATION_CONFIG_PINS: tuple[str, ...] = (
    "campaignRequestDigest",
    "recipeId",
    "materializationDigest",
    "releaseId",
)
CAMPAIGN_PROGRESS_KIND = "aivo.campaign-progress/1"
CAMPAIGN_CANDIDATE_KIND = "aivo.candidate-bundle/1"
#: The CLOSED phase vocabulary inside ``progress.phase`` — finer than the
#: campaign STATUS (which stays the closed machine above). ``completed`` is
#: a run that finished; only ``candidate-ready`` names an eligible
#: candidate, and neither is production qualification.
CAMPAIGN_PROGRESS_PHASES: tuple[str, ...] = (
    "admitted",
    "materializing",
    "running",
    "interrupted",
    "training-completed",
    "upload-pending",
    "evaluating",
    "evaluation-failed",
    "candidate-ready",
)
CANDIDATE_EVALUATION_STATUSES: tuple[str, ...] = ("ran", "not_run", "failed")
#: Longest free-text value a progress / candidate document may carry.
MAX_PROGRESS_TEXT_CHARS = 400
#: The adapter-run receipt kind the qlora-adaptation completion verifies
#: (twin of aivo_ml.training.adapter_run.RECEIPT_KIND; pinned by tests).
ADAPTER_RUN_RECEIPT_KIND = "adapter-run-receipt/1"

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
_SOURCE_CARD_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_SOURCE_KEY_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA256_HEX_OR_DIGEST_RE = re.compile(r"^(?:sha256:)?[0-9a-f]{64}$", re.IGNORECASE)
_CODE_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
#: A closed training recipe's version (twin of aivo_ml.training.recipe._VERSION_RE).
_RECIPE_VERSION_RE = re.compile(r"^\d+\.\d+\.\d+$")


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
    if source_class in CARD_GATED_SOURCE_CLASSES:
        # An external source must NAME its rights card; the 0250 manifest
        # gate resolves it. No card id, no registration.
        raw_provenance = body.get("provenance")
        provenance: dict[str, Any] = raw_provenance if isinstance(raw_provenance, dict) else {}
        card_id = provenance.get("sourceCardId")
        if not isinstance(card_id, str) or not _SOURCE_CARD_ID_RE.match(card_id):
            issues.append(f"provenance.sourceCardId:required-for-{source_class}")
        card_version = provenance.get("sourceCardVersion")
        if not isinstance(card_version, str) or not card_version.strip():
            issues.append(f"provenance.sourceCardVersion:required-for-{source_class}")
        # …and it must carry the evidence that BINDS it to that card (the
        # same URL, licence-snapshot digest and retrieval digest the card
        # holds). Naming somebody else's decided card is not evidence; the
        # 0250 gate compares these against the card at manifest time.
        url = provenance.get("url")
        if not isinstance(url, str) or not url.strip():
            issues.append("provenance.url:required-for-card-binding")
        if not _sha256_hex(provenance.get("contentSha256")):
            issues.append("provenance.contentSha256:required-for-card-binding")
        raw_snapshot = body.get("licenseSnapshot")
        snapshot: dict[str, Any] = raw_snapshot if isinstance(raw_snapshot, dict) else {}
        if not _sha256_hex(snapshot.get("textSha256")):
            issues.append("licenseSnapshot.textSha256:required-for-card-binding")
    return issues


def _dict_at(container: dict[str, Any], key: str) -> dict[str, Any]:
    value = container.get(key)
    return value if isinstance(value, dict) else {}


def _sha256_hex(value: Any) -> str | None:
    """Lower-case bare hex of a `sha256:<hex>` or `<hex>` digest; None otherwise."""
    if not isinstance(value, str) or not _SHA256_HEX_OR_DIGEST_RE.match(value.strip()):
        return None
    return value.strip().lower().removeprefix("sha256:")


def source_card_binding_issues(registration: dict[str, Any], card: dict[str, Any]) -> list[str]:
    """Why a training-source registration does NOT describe `card` — the
    identity binding migration 0250's manifest gate enforces, restated so
    the API can report it and tests can pin both sides to one rule:

      * provenance.sourceCardId/Version name this card;
      * provenance.url is the card's sourceUrl or assetUrl;
      * licenseSnapshot.textSha256 is the card's verbatim licence digest;
      * provenance.contentSha256 is the card's retrieval content digest.

    Empty ⇒ bound. A source that only NAMES a card is not bound to it."""
    issues: list[str] = []
    raw_prov = registration.get("provenance")
    prov: dict[str, Any] = raw_prov if isinstance(raw_prov, dict) else {}
    raw_lic = registration.get("licenseSnapshot")
    lic: dict[str, Any] = raw_lic if isinstance(raw_lic, dict) else {}
    if prov.get("sourceCardId") != card.get("sourceId") or prov.get(
        "sourceCardVersion"
    ) != card.get("version"):
        issues.append("provenance.sourceCardId:names-a-different-card")
    url = prov.get("url")
    if not isinstance(url, str) or (url != card.get("sourceUrl") and url != card.get("assetUrl")):
        issues.append("provenance.url:does-not-match-card-sourceUrl-or-assetUrl")
    licence = _dict_at(card, "licence")
    snapshot = _dict_at(licence, "snapshot")
    expected_terms = _sha256_hex(snapshot.get("sha256"))
    if expected_terms is None or _sha256_hex(lic.get("textSha256")) != expected_terms:
        issues.append("licenseSnapshot.textSha256:does-not-match-card-licence-snapshot")
    retrieval = _dict_at(card, "retrievalEvidence")
    expected_bytes = _sha256_hex(retrieval.get("contentSha256"))
    if expected_bytes is None or _sha256_hex(prov.get("contentSha256")) != expected_bytes:
        issues.append("provenance.contentSha256:does-not-match-card-retrieval-evidence")
    return issues


def classifications_digest() -> str:
    """Recompute the classification-vocabulary digest from THIS literal."""
    canonical = json.dumps(list(SOURCE_CARD_CLASSIFICATIONS), separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def validate_source_card_import(body: dict[str, Any]) -> list[str]:
    """Shape of an import request: a non-empty list of card documents."""
    issues: list[str] = []
    cards = body.get("cards")
    if not isinstance(cards, list) or not cards:
        issues.append("cards:required (non-empty list of TrainingSourceCard documents)")
    elif len(cards) > 500:
        issues.append("cards:too-many (max 500 per import)")
    else:
        for i, card in enumerate(cards):
            if not isinstance(card, dict):
                issues.append(f"cards[{i}]:not-an-object")
    return issues


def validate_source_card_decision(
    body: dict[str, Any],
    kind: str,
    *,
    session_role: str | None = None,
    session_user: str | None = None,
) -> list[str]:
    """Shape + authorization of a decision request. The evidence-side
    blockers (self-approval, contradiction, two-person) are computed by
    aivo_ml.corpus.source_cards against the stored card.

    `session_role` / `session_user` are the SERVER-AUTHORITATIVE identity the
    proxying surface forwards (`x-aivo-active-role` in either dialect,
    `x-aivo-user`). When present they must agree with the body: a body cannot
    claim a seat the session does not hold, nor decide as somebody else."""
    issues: list[str] = []
    role = body.get("actorRole")
    if role not in RIGHTS_REVIEWER_ROLES:
        # Every decision is a rights decision: auditors, curriculum
        # reviewers, tenant operators and automation are refused outright.
        issues.append(f"actorRole:not-authorized-for-rights-decisions:{role}")
    if session_role is not None and resolve_session_reviewer_role(session_role) != role:
        issues.append(f"actorRole:does-not-match-session-role:{session_role.strip()}")
    if session_user is not None and str(body.get("actorId") or "").strip() != session_user.strip():
        issues.append("actorId:does-not-match-session-user")
    rationale = body.get("rationale") if kind == "classify" else body.get("reason")
    if not isinstance(rationale, str) or not rationale.strip():
        issues.append("rationale:required" if kind == "classify" else "reason:required")
    if kind == "classify":
        if body.get("classification") not in SOURCE_CARD_CLASSIFICATIONS:
            issues.append(f"classification:unknown:{body.get('classification')}")
        seen = body.get("cardDigestSeen")
        if not isinstance(seen, str) or not _DIGEST_RE.match(seen):
            issues.append(
                "cardDigestSeen:invalid-format (sha256:<hex> of the card the reviewer saw)"
            )
        expires = body.get("expiresAtUtc")
        if expires is not None and (not isinstance(expires, str) or not _RFC3339_RE.match(expires)):
            issues.append("expiresAtUtc:invalid-rfc3339")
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
    # C07: the typed job kind. Absent = the Track-B pipeline (unchanged);
    # a qlora-adaptation job needs an approved track-a base, an sft manifest
    # and a config carrying the resolved scope pins the runner re-derives.
    job_kind = body.get("jobKind", DEFAULT_CAMPAIGN_JOB_KIND)
    if job_kind not in CAMPAIGN_JOB_KINDS:
        issues.append(f"jobKind:unknown:{job_kind}")
    config = body.get("config")
    if not isinstance(config, dict) or not config:
        issues.append("config:required")
    if job_kind == "qlora-adaptation":
        if track != "track-a":
            issues.append("jobKind:qlora-adaptation-requires-track-a")
        for pin in QLORA_ADAPTATION_CONFIG_PINS:
            value = config.get(pin) if isinstance(config, dict) else None
            if not isinstance(value, str) or not value.strip():
                issues.append(f"config.{pin}:required-for-qlora-adaptation")
            elif pin.endswith("Digest") and not _DIGEST_RE.match(value):
                issues.append(f"config.{pin}:invalid-format")
    digest = body.get("configDigest")
    if not isinstance(digest, str) or not _DIGEST_RE.match(digest):
        issues.append("configDigest:invalid-format")
    if (
        not isinstance(body.get("evalSuiteVersion"), str)
        or not str(body.get("evalSuiteVersion")).strip()
    ):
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
        if job_kind == "qlora-adaptation" and "sft" not in roles:
            issues.append("manifests:qlora-adaptation-requires-sft-manifest")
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


#: CC-22 registry-binding policy for `aivo_ml.evals.qualification_blockers`
#: (exact item-set / rubric / evaluator / runtime digests on the scorecard).
#: ONE value, read by BOTH qualification paths — the campaign gate below and
#: the binding authority (scorecard_authority.evaluate_registration) — so the
#: two can never apply different qualification rules. Flip to True once every
#: campaign scorecard is produced by the registry CLI's ``verify-scorecard``.
SCORECARD_REGISTRY_BINDING_REQUIRED: bool = False


def scorecard_qualification_blockers(
    scorecard_raw: dict[str, Any],
    campaign: dict[str, Any],
    campaign_manifest_digests: set[str],
) -> list[str]:
    """Why this scorecard does NOT qualify this campaign's artifact.

    Two layers, both fail-closed: the scorecard against ITSELF and its
    frozen suite (aivo_ml.evals.qualification_blockers — every category
    must have run and passed; the binding authority calls the SAME function
    with the SAME policy), then the BINDING cross-checks against the
    campaign row — a perfect scorecard for a different artifact, receipt,
    suite, code SHA or corpus qualifies nothing here.
    """
    from aivo_ml.evals import ModelScorecard, get_suite, qualification_blockers

    scorecard = ModelScorecard.from_dict(scorecard_raw)
    try:
        suite = get_suite(scorecard.eval_suite_version)
    except KeyError:
        return [f"unknown-eval-suite:{scorecard.eval_suite_version}"]
    blockers = qualification_blockers(
        scorecard, suite, require_registry_binding=SCORECARD_REGISTRY_BINDING_REQUIRED
    )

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
        blockers.append(f"binding-mismatch:dataOrigin:{scorecard.data_origin}!={receipt_origin}")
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


# ── Dataset release families (CC-28; twins of aivo_ml.corpus.release_families) ─

#: The six release families. A release names exactly ONE; its manifest kind,
#: storage prefix and principal are derived from it (and CHECKed by migration
#: 0256), so reference, training, interaction-research and evaluation data can
#: never be confused by API or storage identity.
RELEASE_FAMILIES: tuple[str, ...] = (
    "curriculum_reference_graph",
    "aivo_educore_sft",
    "aivo_embed_pairs",
    "aivo_kt_event_sequences",
    "aivo_policy_logged_decisions",
    "evaluation_only_suites",
)
RELEASE_FAMILY_MANIFEST_KINDS: dict[str, str] = {
    "curriculum_reference_graph": "aivo.release.curriculum-reference-graph/1",
    "aivo_educore_sft": "aivo.release.aivo-educore-sft/1",
    "aivo_embed_pairs": "aivo.release.aivo-embed-pairs/1",
    "aivo_kt_event_sequences": "aivo.release.aivo-kt-event-sequences/1",
    "aivo_policy_logged_decisions": "aivo.release.aivo-policy-logged-decisions/1",
    "evaluation_only_suites": "aivo.release.evaluation-only-suite/1",
}
RELEASE_FAMILY_KEY_PREFIXES: dict[str, str] = {
    "curriculum_reference_graph": "retrieval-index/reference-graph/",
    "aivo_educore_sft": "released-shards/aivo-educore-sft/",
    "aivo_embed_pairs": "released-shards/aivo-embed-pairs/",
    "aivo_kt_event_sequences": "interaction-research/kt-event-sequences/",
    "aivo_policy_logged_decisions": "interaction-research/policy-logged-decisions/",
    "evaluation_only_suites": "evaluation/released-suites/",
}
RELEASE_FAMILY_PRINCIPALS: dict[str, str] = {
    "curriculum_reference_graph": "aivo-retrieval-index-rw",
    "aivo_educore_sft": "aivo-model-training-rw",
    "aivo_embed_pairs": "aivo-model-training-rw",
    "aivo_kt_event_sequences": "aivo-interaction-research-rw",
    "aivo_policy_logged_decisions": "aivo-interaction-research-rw",
    "evaluation_only_suites": "aivo-evaluation-registry-rw",
}
RELEASE_FAMILY_STORE_KINDS: dict[str, str] = {
    "curriculum_reference_graph": "retrieval",
    "aivo_educore_sft": "training",
    "aivo_embed_pairs": "training",
    "aivo_kt_event_sequences": "interaction_research",
    "aivo_policy_logged_decisions": "interaction_research",
    "evaluation_only_suites": "evaluation",
}
#: Families a training campaign may consume; reference / evaluation never.
RELEASE_FAMILIES_CONSUMABLE_BY_CAMPAIGNS: frozenset[str] = frozenset(
    {
        "aivo_educore_sft",
        "aivo_embed_pairs",
        "aivo_kt_event_sequences",
        "aivo_policy_logged_decisions",
    }
)
RELEASE_STATUSES: tuple[str, ...] = (
    "released",
    "active",
    "superseded",
    "rolled_back",
    "revoked",
    "deleted",
)
RELEASE_APPROVAL_KINDS: tuple[str, ...] = ("legal_rights", "educational_data")
RELEASE_INDEX_KINDS: tuple[str, ...] = (
    "record_index",
    "search_index",
    "vector_index",
    "graph_index",
)
RELEASE_SPLITS: tuple[str, ...] = ("train", "validation", "eval", "reference")
RELEASE_CONSUMER_KINDS: tuple[str, ...] = ("training_campaign", "retrieval_index", "evaluation_run")
SEED_PLAN_KIND = "aivo.seed-plan/1"
#: Twin of migration 0256's dataset_release_has_content_key() key list.
RELEASE_CONTENT_KEYS: frozenset[str] = frozenset(
    {
        "records",
        "content",
        "text",
        "prompt",
        "response",
        "item",
        "answer",
        "answers",
        "anchor",
        "positive",
        "objectiveText",
        "passage",
        "completion",
        "rubric",
        "events",
        "canonicalText",
        "canonical_text",
    }
)
_RELEASE_ID_RE = re.compile(r"^[a-z_]+/[a-z0-9][a-z0-9._-]{2,63}/[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
_SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")
_MUTABLE_SEGMENTS: frozenset[str] = frozenset(
    {"latest", "current", "main", "head", "master", "newest", "stable", "dev", "tmp"}
)


def release_content_key_leaks(payload: Any, path: str = "$") -> list[str]:
    """Every content-shaped key anywhere in ``payload`` (never allowed here)."""
    leaks: list[str] = []
    if isinstance(payload, dict):
        for key, value in payload.items():
            if key in RELEASE_CONTENT_KEYS:
                leaks.append(f"{path}.{key}")
            leaks.extend(release_content_key_leaks(value, f"{path}.{key}"))
    elif isinstance(payload, list):
        for i, value in enumerate(payload):
            leaks.extend(release_content_key_leaks(value, f"{path}[{i}]"))
    return leaks


def release_family_for_key(key: str) -> str | None:
    matches = [f for f, p in RELEASE_FAMILY_KEY_PREFIXES.items() if key.startswith(p)]
    return matches[0] if len(matches) == 1 else None


def release_key_issues(key: Any, family: str, storage_prefix: str) -> list[str]:
    """Why a shard / index key does not belong to this release."""
    if not isinstance(key, str) or not key.strip():
        return ["key:required"]
    issues: list[str] = []
    owner = release_family_for_key(key)
    if owner != family:
        issues.append(f"key-belongs-to-family:{owner or 'none'}:not:{family}")
    if not key.startswith(storage_prefix):
        issues.append("key-outside-release-storage-prefix")
    segments = key.split("/")
    if not any(_SHA256_HEX_RE.match(s) for s in segments):
        issues.append("no-content-digest-in-key")
    if any(s.casefold() in _MUTABLE_SEGMENTS for s in segments):
        issues.append("mutable-segment")
    return issues


def _signature_block_issues(signature: Any, where: str) -> list[str]:
    if not isinstance(signature, dict):
        return [f"{where}:signature:required"]
    issues: list[str] = []
    if signature.get("alg") != "hmac-sha256":
        issues.append(f"{where}:signature.alg:unknown")
    for field in ("signer", "signedAt", "payloadSha256", "signature"):
        if not isinstance(signature.get(field), str) or not str(signature.get(field)).strip():
            issues.append(f"{where}:signature.{field}:required")
    if not isinstance(signature.get("keyVersion"), int):
        issues.append(f"{where}:signature.keyVersion:required")
    return issues


def validate_release_approval(approval: Any, where: str = "approval") -> list[str]:
    """Shape of one release approval (the evidence-side verification —
    signature, digests-seen, distinctness — happens against the row)."""
    if not isinstance(approval, dict):
        return [f"{where}:not-an-object"]
    issues: list[str] = []
    if approval.get("kind") not in RELEASE_APPROVAL_KINDS:
        issues.append(f"{where}.kind:unknown:{approval.get('kind')}")
    approver = approval.get("approver")
    if not isinstance(approver, str) or not approver.strip():
        issues.append(f"{where}.approver:required")
    elif "@" in approver:
        issues.append(f"{where}.approver:must-be-an-opaque-id-not-an-email")
    for field in ("releaseManifestDigestSeen", "reportsDigestSeen"):
        if not isinstance(approval.get(field), str) or not _DIGEST_RE.match(
            str(approval.get(field))
        ):
            issues.append(f"{where}.{field}:invalid-format")
    if not isinstance(approval.get("rationale"), str) or not str(approval.get("rationale")).strip():
        issues.append(f"{where}.rationale:required")
    if not isinstance(approval.get("decidedAt"), str) or not _RFC3339_RE.match(
        str(approval.get("decidedAt"))
    ):
        issues.append(f"{where}.decidedAt:invalid-rfc3339")
    if not isinstance(approval.get("releaseId"), str) or not approval.get("releaseId"):
        issues.append(f"{where}.releaseId:required")
    issues.extend(_signature_block_issues(approval.get("signature"), where))
    signature = approval.get("signature")
    if (
        isinstance(signature, dict)
        and isinstance(approver, str)
        and signature.get("signer") != approver
    ):
        issues.append(f"{where}.signature.signer:must-equal-approver")
    return issues


#: Excluded from the seed digest (twin of aivo_ml.corpus.seeding): the digest
#: itself, the actor, and the approvals — governance events recorded against
#: the row, never facts of the release.
SEED_DIGEST_EXCLUDED: frozenset[str] = frozenset({"seedDigest", "actorId", "approvals"})
#: Plan fields that must equal the signed receipt's, verbatim.
RELEASE_RECEIPT_BOUND_FIELDS: tuple[str, ...] = (
    "releaseId",
    "family",
    "manifestKind",
    "releaseManifestDigest",
    "releaseManifestKey",
    "reportsDigest",
    "storagePrefix",
    "releasedAt",
    "clockSource",
    "releaser",
    "artifacts",
)
#: Plan fields that must equal the release manifest's, verbatim.
RELEASE_MANIFEST_BOUND_FIELDS: tuple[str, ...] = (
    "releaseId",
    "family",
    "manifestKind",
    "datasetName",
    "datasetVersion",
    "datasetManifestDigest",
    "reportsDigest",
    "reportDigests",
    "storeKind",
    "principal",
    "storagePrefix",
    "gateSummary",
    "sourceRefs",
    "recordCount",
    "releasedAt",
    "clockSource",
    "releaser",
    "previousReleaseId",
    "artifacts",
)
#: Statuses a release may be activated from; revoked / deleted never.
RELEASE_ACTIVATABLE_STATUSES: tuple[str, ...] = ("released", "superseded", "rolled_back")
#: Tombstone every edition of a source card.
RELEASE_ANY_SOURCE_VERSION = "*"
#: How the release clock was obtained (twin of release_families.CLOCK_SOURCES):
#: the system clock, or an explicit override the signed manifest records.
RELEASE_CLOCK_SOURCES: tuple[str, ...] = ("wall-clock", "override")
#: Environment NAME of the registry's dev posture: only with it set to "1"
#: does the registry seed, activate or roll back onto a release whose
#: signed manifest says clockSource = override.
RELEASE_CLOCK_OVERRIDE_POSTURE_ENV = "AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE"


def release_clock_override_allowed(env: dict[str, str] | None = None) -> bool:
    """The registry's dev posture for override-clock releases (default off)."""
    source: Any = env if env is not None else os.environ
    return str(source.get(RELEASE_CLOCK_OVERRIDE_POSTURE_ENV, "")).strip() == "1"


def release_previous_id_issues(
    previous: Any, family: str, dataset_name: str, release_id: str
) -> list[str]:
    """A predecessor must be a release of the SAME family and dataset
    (`<family>/<dataset>/<version>`) and never the release itself."""
    if not isinstance(previous, str) or not _RELEASE_ID_RE.match(previous):
        return ["previousReleaseId:invalid-format"]
    if previous == release_id:
        return [f"previousReleaseId:names-itself:{previous}"]
    if not previous.startswith(f"{family}/{dataset_name}/"):
        return [f"previousReleaseId:not-the-same-family-and-dataset:{previous}"]
    return []


def release_previous_binding_issues(
    row: dict[str, Any], previous: dict[str, Any], prefix: str = "previousReleaseId:"
) -> list[str]:
    """Why the registry row `previous` may not be `row`'s predecessor — and
    so never its rollback target: another family or dataset. The 0256
    previous-release gate trigger enforces the same on the schema."""
    if previous.get("family") != row.get("family") or previous.get("dataset_name") != row.get(
        "dataset_name"
    ):
        return [f"{prefix}not-the-same-family-and-dataset:{previous.get('release_id')}"]
    return []


def canonical_digest(payload: Any) -> str:
    """``sha256:`` over canonical JSON — the same construction as
    ``aivo_ml.corpus.release_families.digest_of`` (sorted keys, no
    whitespace, UTF-8), so the release CLI and this service compute the
    same manifest / plan digest byte for byte."""
    text = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def seed_plan_digest(body: dict[str, Any]) -> str:
    """The seed digest RECOMPUTED over the plan's facts (never trusted)."""
    return canonical_digest({k: v for k, v in body.items() if k not in SEED_DIGEST_EXCLUDED})


def _release_shard_identity(shard: Any) -> tuple[Any, ...]:
    if not isinstance(shard, dict):
        return ("?",)
    return (
        str(shard.get("storageKey")),
        str(shard.get("sha256")),
        shard.get("byteSize"),
        shard.get("recordCount"),
        str(shard.get("split")),
    )


def _release_index_identity(index: Any) -> tuple[Any, ...]:
    if not isinstance(index, dict):
        return ("?",)
    return (
        str(index.get("indexKind")),
        str(index.get("status", "built")),
        index.get("digest"),
        index.get("storageKey"),
    )


def release_seed_binding_issues(body: dict[str, Any]) -> list[str]:
    """Why the plan is NOT what its signed receipt and its release manifest
    say (twin of ``aivo_ml.corpus.seeding.receipt_binding_issues``): the
    manifest must hash to the digest the receipt signs, and every repeated
    field, shard, index, the record count and the artifact refs must agree.
    The registry never records what the receipt does not vouch for."""
    receipt = body.get("receipt")
    manifest = body.get("releaseManifest")
    if not isinstance(receipt, dict):
        return ["receipt-missing"]
    if not isinstance(manifest, dict):
        return ["release-manifest-missing-from-plan"]
    issues: list[str] = []
    if canonical_digest(manifest) != receipt.get("releaseManifestDigest"):
        issues.append("release-manifest-digest-not-bound-by-receipt")
    for name in RELEASE_RECEIPT_BOUND_FIELDS:
        if body.get(name) != receipt.get(name):
            issues.append(f"{name}:not-bound-by-receipt")
    for name in RELEASE_MANIFEST_BOUND_FIELDS:
        if body.get(name) != manifest.get(name):
            issues.append(f"{name}:not-bound-by-manifest")
    splits = manifest.get("splits")
    expected_splits = splits.get("counts", {}) if isinstance(splits, dict) else {}
    if (body.get("splits") or {}) != expected_splits:
        issues.append("splits:not-bound-by-manifest")
    if manifest.get("artifacts") != receipt.get("artifacts") or not manifest.get("artifacts"):
        issues.append("artifacts:manifest-and-receipt-differ-or-missing")
    plan_shards = [_release_shard_identity(s) for s in body.get("shards") or []]
    receipt_shards = {_release_shard_identity(s) for s in receipt.get("shards") or []}
    manifest_shards = {_release_shard_identity(s) for s in manifest.get("shards") or []}
    if len(set(plan_shards)) != len(plan_shards):
        issues.append("shards:duplicated")
    for extra in sorted(set(plan_shards) - receipt_shards, key=str):
        issues.append(f"shard-not-bound-by-receipt:{extra[0]}")
    for missing in sorted(receipt_shards - set(plan_shards), key=str):
        issues.append(f"receipt-shard-missing-from-plan:{missing[0]}")
    if set(plan_shards) != manifest_shards:
        issues.append("shards:not-bound-by-manifest")
    plan_positions = {
        (str(s.get("storageKey")), s.get("shardIndex"))
        for s in body.get("shards") or []
        if isinstance(s, dict)
    }
    manifest_positions = {
        (str(s.get("storageKey")), s.get("shardIndex"))
        for s in manifest.get("shards") or []
        if isinstance(s, dict)
    }
    if plan_positions != manifest_positions:
        issues.append("shards:index-positions-not-bound-by-manifest")
    plan_indexes = [_release_index_identity(i) for i in body.get("indexes") or []]
    receipt_indexes = {_release_index_identity(i) for i in receipt.get("indexes") or []}
    manifest_indexes = {_release_index_identity(i) for i in manifest.get("indexes") or []}
    for extra in sorted(set(plan_indexes) - receipt_indexes, key=str):
        issues.append(f"index-not-bound-by-receipt:{extra[0]}")
    for missing in sorted(receipt_indexes - set(plan_indexes), key=str):
        issues.append(f"receipt-index-missing-from-plan:{missing[0]}")
    if set(plan_indexes) != manifest_indexes:
        issues.append("indexes:not-bound-by-manifest")
    expected = 0
    for shard in receipt.get("shards") or []:
        count = shard.get("recordCount") if isinstance(shard, dict) else None
        expected += count if isinstance(count, int) else 0
    if body.get("recordCount") != expected:
        issues.append(
            f"recordCount:not-the-receipt-shard-total:{body.get('recordCount')}!={expected}"
        )
    return issues


def release_activation_blockers(
    row: dict[str, Any], allow_clock_override: bool = False
) -> list[str]:
    """Why a registry row may not become active: a revoked source, deleted
    records (only a re-release without them goes back into service), a
    terminal status, or an override-clock release without the registry's
    dev posture. The 0256 status-gate trigger enforces the first three."""
    blockers: list[str] = []
    if row.get("clock_source") == "override" and not allow_clock_override:
        blockers.append("clock-source-override-refused-without-dev-posture")
    if row.get("contains_revoked_source"):
        blockers.append("contains-revoked-source")
    if row.get("contains_deleted_records"):
        blockers.append(
            f"contains-deleted-records:{row.get('deleted_record_count', 0)}:"
            "re-release-without-the-deleted-records"
        )
    if row.get("status") not in RELEASE_ACTIVATABLE_STATUSES:
        blockers.append(f"status-not-activatable:{row.get('status')}")
    return blockers


def validate_release_seed(body: dict[str, Any]) -> list[str]:
    """Every problem with a seed plan at once: shape, digests, the IDENTITY
    BINDING — manifest kind, storage prefix, principal and every key derive
    from the family — and the RECEIPT BINDING — the release manifest the
    plan carries hashes to the digest the signed receipt names and every
    repeated fact equals it; a content-shaped key anywhere refuses."""
    issues: list[str] = []
    if body.get("planKind") != SEED_PLAN_KIND:
        issues.append(f"planKind:unknown:{body.get('planKind')}")
    family = body.get("family")
    if family not in RELEASE_FAMILIES:
        issues.append(f"family:unknown:{family}")
        return issues
    assert isinstance(family, str)
    if body.get("manifestKind") != RELEASE_FAMILY_MANIFEST_KINDS[family]:
        issues.append(f"manifestKind:not-the-family-kind:{body.get('manifestKind')}")
    if body.get("principal") != RELEASE_FAMILY_PRINCIPALS[family]:
        issues.append(f"principal:not-the-family-principal:{body.get('principal')}")
    if body.get("storeKind") != RELEASE_FAMILY_STORE_KINDS[family]:
        issues.append(f"storeKind:not-the-family-store:{body.get('storeKind')}")
    prefix = body.get("storagePrefix")
    if not isinstance(prefix, str) or not prefix.startswith(RELEASE_FAMILY_KEY_PREFIXES[family]):
        issues.append("storagePrefix:outside-family-prefix")
        prefix = RELEASE_FAMILY_KEY_PREFIXES[family]
    name, version = body.get("datasetName"), body.get("datasetVersion")
    for field, value in (("datasetName", name), ("datasetVersion", version)):
        if not isinstance(value, str) or not value.strip():
            issues.append(f"{field}:required")
    if isinstance(version, str) and version.casefold() in _MUTABLE_SEGMENTS:
        issues.append("datasetVersion:mutable")
    release_id = body.get("releaseId")
    if not isinstance(release_id, str) or not _RELEASE_ID_RE.match(release_id):
        issues.append("releaseId:invalid-format")
    elif release_id != f"{family}/{name}/{version}":
        issues.append("releaseId:not-derived-from-family-dataset-version")
    if body.get("previousReleaseId") is not None:
        issues.extend(
            release_previous_id_issues(
                body.get("previousReleaseId"), family, str(name), str(release_id)
            )
        )
    if body.get("clockSource") not in RELEASE_CLOCK_SOURCES:
        issues.append(f"clockSource:unknown:{body.get('clockSource')}")
    for field in ("releaseManifestDigest", "datasetManifestDigest", "reportsDigest", "seedDigest"):
        if not isinstance(body.get(field), str) or not _DIGEST_RE.match(str(body.get(field))):
            issues.append(f"{field}:invalid-format")
    key = body.get("releaseManifestKey")
    issues.extend(f"releaseManifestKey:{i}" for i in release_key_issues(key, family, prefix))
    count = body.get("recordCount")
    if not isinstance(count, int) or count <= 0:
        issues.append("recordCount:must-be-positive")
    shards = body.get("shards")
    if not isinstance(shards, list) or not shards:
        issues.append("shards:required")
    else:
        seen: set[int] = set()
        for i, shard in enumerate(shards):
            if not isinstance(shard, dict):
                issues.append(f"shards[{i}]:not-an-object")
                continue
            idx = shard.get("shardIndex")
            if not isinstance(idx, int) or idx < 0 or idx in seen:
                issues.append(f"shards[{i}].shardIndex:invalid-or-duplicate")
            else:
                seen.add(idx)
            sha = shard.get("sha256")
            if not isinstance(sha, str) or not _SHA256_HEX_RE.match(sha):
                issues.append(f"shards[{i}].sha256:invalid")
            issues.extend(
                f"shards[{i}].storageKey:{p}"
                for p in release_key_issues(shard.get("storageKey"), family, prefix)
            )
            if (
                isinstance(sha, str)
                and isinstance(shard.get("storageKey"), str)
                and f"/{sha}/" not in shard["storageKey"]
            ):
                issues.append(f"shards[{i}].storageKey:does-not-name-its-digest")
            for field in ("byteSize", "recordCount"):
                if not isinstance(shard.get(field), int) or shard.get(field, 0) <= 0:
                    issues.append(f"shards[{i}].{field}:must-be-positive")
            if shard.get("split") not in RELEASE_SPLITS:
                issues.append(f"shards[{i}].split:unknown:{shard.get('split')}")
    indexes = body.get("indexes")
    if not isinstance(indexes, list):
        issues.append("indexes:required")
    else:
        kinds: set[str] = set()
        for i, index in enumerate(indexes):
            if not isinstance(index, dict):
                issues.append(f"indexes[{i}]:not-an-object")
                continue
            kind = index.get("indexKind")
            if kind not in RELEASE_INDEX_KINDS or kind in kinds:
                issues.append(f"indexes[{i}].indexKind:unknown-or-duplicate:{kind}")
            kinds.add(str(kind))
            status = index.get("status")
            if status == "built":
                if not isinstance(index.get("digest"), str) or not _DIGEST_RE.match(
                    str(index.get("digest"))
                ):
                    issues.append(f"indexes[{i}].digest:invalid-format")
                issues.extend(
                    f"indexes[{i}].storageKey:{p}"
                    for p in release_key_issues(index.get("storageKey"), family, prefix)
                )
            elif status == "not_built":
                descriptor = index.get("descriptor")
                if not isinstance(descriptor, dict) or not descriptor.get("reason"):
                    issues.append(f"indexes[{i}].descriptor.reason:required-when-not-built")
            else:
                issues.append(f"indexes[{i}].status:unknown:{status}")
    receipt = body.get("receipt")
    if not isinstance(receipt, dict):
        issues.append("receipt:required")
    else:
        issues.extend(_signature_block_issues(receipt.get("signature"), "receipt"))
        if receipt.get("outcome") != "released":
            issues.append(f"receipt.outcome:{receipt.get('outcome')}")
        if receipt.get("releaseId") != release_id:
            issues.append("receipt.releaseId:mismatch")
        if receipt.get("releaseManifestDigest") != body.get("releaseManifestDigest"):
            issues.append("receipt.releaseManifestDigest:mismatch")
    manifest = body.get("releaseManifest")
    if not isinstance(manifest, dict):
        issues.append("releaseManifest:required")
    artifacts = body.get("artifacts")
    if not isinstance(artifacts, dict) or not artifacts:
        issues.append("artifacts:required")
    else:
        for name, ref in sorted(artifacts.items()):
            if not isinstance(ref, dict):
                issues.append(f"artifacts.{name}:not-an-object")
                continue
            if not isinstance(ref.get("digest"), str) or not _DIGEST_RE.match(
                str(ref.get("digest"))
            ):
                issues.append(f"artifacts.{name}.digest:invalid-format")
            issues.extend(
                f"artifacts.{name}.storageKey:{p}"
                for p in release_key_issues(ref.get("storageKey"), family, prefix)
            )
    if isinstance(receipt, dict) and isinstance(manifest, dict):
        issues.extend(release_seed_binding_issues(body))
    declared = body.get("seedDigest")
    if (
        isinstance(declared, str)
        and _DIGEST_RE.match(declared)
        and declared != seed_plan_digest(body)
    ):
        issues.append("seedDigest:not-the-digest-of-this-plan")
    refs = body.get("sourceRefs")
    if not isinstance(refs, list) or not refs:
        issues.append("sourceRefs:required")
    else:
        for i, ref in enumerate(refs):
            if not isinstance(ref, dict):
                issues.append(f"sourceRefs[{i}]:not-an-object")
                continue
            for field in ("sourceCardId", "sourceCardVersion", "rightsSourceId"):
                if not isinstance(ref.get(field), str) or not str(ref.get(field)).strip():
                    issues.append(f"sourceRefs[{i}].{field}:required")
            if (
                ref.get("classification") is not None
                and ref.get("classification") not in SOURCE_CARD_CLASSIFICATIONS
            ):
                issues.append(f"sourceRefs[{i}].classification:unknown")
    for i, approval in enumerate(body.get("approvals") or []):
        issues.extend(validate_release_approval(approval, f"approvals[{i}]"))
    if not isinstance(body.get("releaser"), str) or not str(body.get("releaser")).strip():
        issues.append("releaser:required")
    if not isinstance(body.get("releasedAt"), str) or not _RFC3339_RE.match(
        str(body.get("releasedAt"))
    ):
        issues.append("releasedAt:invalid-rfc3339")
    if not isinstance(body.get("gateSummary"), dict):
        issues.append("gateSummary:required")
    issues.extend(
        f"content-key:{p}"
        for p in release_content_key_leaks({k: v for k, v in body.items() if k != "actorId"})
    )
    return issues


def release_approval_state(approvals: list[dict[str, Any]], releaser: str) -> tuple[str, list[str]]:
    """approved ⇔ both kinds present, distinct approvers, nobody is the releaser."""
    issues: list[str] = []
    by_kind: dict[str, str] = {}
    for approval in approvals:
        kind, approver = str(approval.get("kind")), str(approval.get("approver"))
        if kind in by_kind:
            issues.append(f"approval-kind-duplicated:{kind}")
        by_kind[kind] = approver
        if approver == releaser:
            issues.append(f"self-approval:{kind}")
    for kind in RELEASE_APPROVAL_KINDS:
        if kind not in by_kind:
            issues.append(f"approval-missing:{kind}")
    if len(by_kind) == len(RELEASE_APPROVAL_KINDS) and len(set(by_kind.values())) < len(
        RELEASE_APPROVAL_KINDS
    ):
        issues.append("approvers-not-distinct")
    return ("approved" if not issues else "pending"), issues


# ── C07: typed job kinds, runner progress, exported candidates ───────

_PROGRESS_KEYS: frozenset[str] = frozenset(
    {
        "kind",
        "jobKind",
        "phase",
        "stepsDone",
        "stepsPlanned",
        "attempt",
        "claimedBy",
        "lastHeartbeatAt",
        "checkpoint",
        "artifacts",
        "receiptDigests",
        "failure",
        "spend",
        "updatedAt",
    }
)
_PROGRESS_CHECKPOINT_KEYS: frozenset[str] = frozenset(
    {"step", "sha256", "remoteKey", "manifestKey", "verifiedAt"}
)
_PROGRESS_ARTIFACT_KEYS: frozenset[str] = frozenset({"peftAdapter", "bundle"})
_PROGRESS_FAILURE_KEYS: frozenset[str] = frozenset({"code", "sanitized"})
_PROGRESS_SPEND_KEYS: frozenset[str] = frozenset({"requestedUsd", "estimatedUsd", "measuredUsd"})
_CANDIDATE_KEYS: frozenset[str] = frozenset(
    {
        "kind",
        "bundleDigest",
        "adapterDigest",
        "adapterConfigDigest",
        "baseWeightsDigest",
        "tokenizerDigest",
        "recipeId",
        "recipeVersion",
        "materializationDigest",
        "campaignRequestDigest",
        "imageDigest",
        "sourceSha",
        "gpuProfile",
        "remoteKeys",
        "evaluation",
        "receipts",
        "remoteVerifiedAt",
        "eligible",
    }
)
_CANDIDATE_EVALUATION_KEYS: frozenset[str] = frozenset(
    {"status", "scorecardDigest", "suiteVersion", "failedCategories", "blockers"}
)
_CANDIDATE_RECEIPT_KEYS: frozenset[str] = frozenset({"run", "evaluation"})
#: Remote keys a candidate may name: the CC-02/03 content-addressed classes
#: a training principal writes (twin of aivo_runpod.config.OBJECT_KEY_LAYOUT).
_REMOTE_KEY_RE = re.compile(
    r"^(?:adapters|checkpoints|export-bundles|receipts|scorecards)/[A-Za-z0-9][A-Za-z0-9._/-]*$"
)
_KEBAB_CODE_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
#: Credential-shaped text: never stored in a progress / candidate document
#: and always redacted from a failure reason. Names and status only.
_SECRET_RE = re.compile(
    r"(?:aw1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+"  # worker credentials
    r"|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.?[A-Za-z0-9_-]*"  # JWT-like
    r"|AKIA[0-9A-Z]{16}"  # AWS access key ids
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----"
    r"|(?i:bearer)\s+[A-Za-z0-9._~+/=-]{16,}"
    r"|(?i:(?:secret|token|password|api[_-]?key|credential)[\"'=:\s]+)[A-Za-z0-9._~+/=-]{12,})"
)


def _text_issues(value: Any, where: str) -> list[str]:
    """Free text is bounded and never credential-shaped."""
    if not isinstance(value, str):
        return []
    issues: list[str] = []
    if len(value) > MAX_PROGRESS_TEXT_CHARS:
        issues.append(f"{where}:text-too-long:{len(value)}")
    if _SECRET_RE.search(value):
        issues.append(f"{where}:credential-shaped-text")
    return issues


def _scan_text(payload: Any, where: str) -> list[str]:
    """Every string anywhere in ``payload``, bounded and secret-free."""
    if isinstance(payload, dict):
        issues: list[str] = []
        for key, value in payload.items():
            issues.extend(_scan_text(value, f"{where}.{key}"))
        return issues
    if isinstance(payload, list):
        return [i for n, v in enumerate(payload) for i in _scan_text(v, f"{where}[{n}]")]
    return _text_issues(payload, where)


def _closed_keys(doc: dict[str, Any], allowed: frozenset[str], where: str) -> list[str]:
    return [f"{where}.{key}:unknown-key" for key in sorted(str(k) for k in doc if k not in allowed)]


def _optional_int(value: Any, where: str) -> list[str]:
    if value is None:
        return []
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return [f"{where}:not-a-non-negative-integer"]
    return []


def _optional_rfc3339(value: Any, where: str) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, str) or not _RFC3339_RE.match(value):
        return [f"{where}:invalid-rfc3339"]
    return []


def _optional_digest(value: Any, where: str) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, str) or not _DIGEST_RE.match(value):
        return [f"{where}:invalid-digest"]
    return []


def _remote_key_issues(value: Any, where: str) -> list[str]:
    if not isinstance(value, str) or not _REMOTE_KEY_RE.match(value) or ".." in value.split("/"):
        return [f"{where}:not-an-immutable-object-key"]
    return []


def sanitize_failure(reason: Any) -> dict[str, Any]:
    """The ``progress.failure`` block for a runner-reported reason: a stable
    kebab-case ``code`` (the text up to the first ``:`` or whitespace, when
    it is one) and a bounded, credential-redacted ``sanitized`` text. The
    raw reason stays in ``failure_reason`` for the operator; this block is
    what the operator status surface shows."""
    text = str(reason if reason is not None else "").strip()
    redacted = _SECRET_RE.sub("[redacted]", text)
    head = redacted.split(":", 1)[0].strip().lower() if ":" in redacted else ""
    code = head if _KEBAB_CODE_RE.match(head) else "runner-failure"
    return {"code": code, "sanitized": redacted[:MAX_PROGRESS_TEXT_CHARS]}


def validate_campaign_progress(progress: Any, expected_job_kind: str | None = None) -> list[str]:
    """Every problem with a runner ``progress`` document at once: closed
    keys everywhere, the closed phase vocabulary, typed counters and
    instants, immutable remote keys, bounded and credential-free text."""
    if not isinstance(progress, dict) or not progress:
        return ["progress:required-object"]
    issues = _closed_keys(progress, _PROGRESS_KEYS, "progress")
    if progress.get("kind") != CAMPAIGN_PROGRESS_KIND:
        issues.append(f"progress.kind:unknown:{progress.get('kind')}")
    job_kind = progress.get("jobKind")
    if job_kind not in CAMPAIGN_JOB_KINDS:
        issues.append(f"progress.jobKind:unknown:{job_kind}")
    elif expected_job_kind is not None and job_kind != expected_job_kind:
        issues.append(f"progress.jobKind:not-this-campaigns:{job_kind}!={expected_job_kind}")
    if progress.get("phase") not in CAMPAIGN_PROGRESS_PHASES:
        issues.append(f"progress.phase:unknown:{progress.get('phase')}")
    issues.extend(_optional_int(progress.get("stepsDone"), "progress.stepsDone"))
    issues.extend(_optional_int(progress.get("stepsPlanned"), "progress.stepsPlanned"))
    attempt = progress.get("attempt")
    if isinstance(attempt, bool) or not isinstance(attempt, int) or attempt < 0:
        issues.append("progress.attempt:required-non-negative-integer")
    claimed_by = progress.get("claimedBy")
    if claimed_by is not None and (not isinstance(claimed_by, str) or not claimed_by.strip()):
        issues.append("progress.claimedBy:invalid")
    issues.extend(_optional_rfc3339(progress.get("lastHeartbeatAt"), "progress.lastHeartbeatAt"))
    updated = progress.get("updatedAt")
    if not isinstance(updated, str) or not _RFC3339_RE.match(updated):
        issues.append("progress.updatedAt:invalid-rfc3339")
    checkpoint = progress.get("checkpoint")
    if checkpoint is not None:
        if not isinstance(checkpoint, dict):
            issues.append("progress.checkpoint:not-an-object")
        else:
            issues.extend(
                _closed_keys(checkpoint, _PROGRESS_CHECKPOINT_KEYS, "progress.checkpoint")
            )
            step = checkpoint.get("step")
            if isinstance(step, bool) or not isinstance(step, int) or step < 0:
                issues.append("progress.checkpoint.step:required-non-negative-integer")
            if not isinstance(checkpoint.get("sha256"), str) or not _DIGEST_RE.match(
                str(checkpoint.get("sha256"))
            ):
                issues.append("progress.checkpoint.sha256:invalid-digest")
            for name in ("remoteKey", "manifestKey"):
                issues.extend(
                    _remote_key_issues(checkpoint.get(name), f"progress.checkpoint.{name}")
                )
            if not isinstance(checkpoint.get("verifiedAt"), str) or not _RFC3339_RE.match(
                str(checkpoint.get("verifiedAt"))
            ):
                issues.append("progress.checkpoint.verifiedAt:invalid-rfc3339")
    artifacts = progress.get("artifacts")
    if artifacts is not None:
        if not isinstance(artifacts, dict):
            issues.append("progress.artifacts:not-an-object")
        else:
            issues.extend(_closed_keys(artifacts, _PROGRESS_ARTIFACT_KEYS, "progress.artifacts"))
            peft = artifacts.get("peftAdapter")
            if peft is not None:
                if not isinstance(peft, dict):
                    issues.append("progress.artifacts.peftAdapter:not-an-object")
                else:
                    issues.extend(
                        _closed_keys(
                            peft,
                            frozenset({"remoteKey", "sha256"}),
                            "progress.artifacts.peftAdapter",
                        )
                    )
                    issues.extend(
                        _remote_key_issues(
                            peft.get("remoteKey"), "progress.artifacts.peftAdapter.remoteKey"
                        )
                    )
                    issues.extend(
                        _optional_digest(
                            peft.get("sha256"), "progress.artifacts.peftAdapter.sha256"
                        )
                    )
            bundle = artifacts.get("bundle")
            if bundle is not None:
                if not isinstance(bundle, dict):
                    issues.append("progress.artifacts.bundle:not-an-object")
                else:
                    issues.extend(
                        _closed_keys(
                            bundle,
                            frozenset({"remoteKey", "bundleDigest"}),
                            "progress.artifacts.bundle",
                        )
                    )
                    issues.extend(
                        _remote_key_issues(
                            bundle.get("remoteKey"), "progress.artifacts.bundle.remoteKey"
                        )
                    )
                    issues.extend(
                        _optional_digest(
                            bundle.get("bundleDigest"), "progress.artifacts.bundle.bundleDigest"
                        )
                    )
    digests = progress.get("receiptDigests")
    if digests is not None:
        if not isinstance(digests, list):
            issues.append("progress.receiptDigests:not-a-list")
        else:
            issues.extend(
                f"progress.receiptDigests[{n}]:invalid-digest"
                for n, d in enumerate(digests)
                if not isinstance(d, str) or not _DIGEST_RE.match(d)
            )
    failure = progress.get("failure")
    if failure is not None:
        if not isinstance(failure, dict):
            issues.append("progress.failure:not-an-object")
        else:
            issues.extend(_closed_keys(failure, _PROGRESS_FAILURE_KEYS, "progress.failure"))
            code = failure.get("code")
            if not isinstance(code, str) or not _KEBAB_CODE_RE.match(code):
                issues.append("progress.failure.code:not-kebab-case")
            if not isinstance(failure.get("sanitized"), str):
                issues.append("progress.failure.sanitized:required")
    spend = progress.get("spend")
    if spend is not None:
        if not isinstance(spend, dict):
            issues.append("progress.spend:not-an-object")
        else:
            issues.extend(_closed_keys(spend, _PROGRESS_SPEND_KEYS, "progress.spend"))
            for name in _PROGRESS_SPEND_KEYS:
                value = spend.get(name)
                if value is not None and (
                    isinstance(value, bool) or not isinstance(value, int | float) or value < 0
                ):
                    issues.append(f"progress.spend.{name}:not-a-non-negative-number")
    issues.extend(_scan_text(progress, "progress"))
    return sorted(dict.fromkeys(issues))


def validate_candidate_document(candidate: Any) -> list[str]:
    """Shape of an exported candidate (``aivo.candidate-bundle/1``): closed
    keys, digests everywhere a digest belongs, immutable remote keys, the
    closed evaluation-status vocabulary, bounded secret-free text."""
    if not isinstance(candidate, dict) or not candidate:
        return ["candidate:required-object"]
    issues = _closed_keys(candidate, _CANDIDATE_KEYS, "candidate")
    if candidate.get("kind") != CAMPAIGN_CANDIDATE_KIND:
        issues.append(f"candidate.kind:unknown:{candidate.get('kind')}")
    for name in (
        "bundleDigest",
        "adapterDigest",
        "adapterConfigDigest",
        "baseWeightsDigest",
        "tokenizerDigest",
        "materializationDigest",
        "campaignRequestDigest",
        "imageDigest",
    ):
        value = candidate.get(name)
        if not isinstance(value, str) or not _DIGEST_RE.match(value):
            issues.append(f"candidate.{name}:invalid-digest")
    for name in ("recipeId", "sourceSha", "gpuProfile"):
        value = candidate.get(name)
        if not isinstance(value, str) or not value.strip():
            issues.append(f"candidate.{name}:required")
    if isinstance(candidate.get("sourceSha"), str) and not _CODE_SHA_RE.match(
        str(candidate.get("sourceSha"))
    ):
        issues.append("candidate.sourceSha:invalid-format")
    version = candidate.get("recipeVersion")
    if not isinstance(version, str) or not _RECIPE_VERSION_RE.match(version):
        issues.append("candidate.recipeVersion:required-semver")
    keys = candidate.get("remoteKeys")
    if not isinstance(keys, dict) or not keys:
        issues.append("candidate.remoteKeys:required-non-empty-object")
    else:
        for name, key in keys.items():
            issues.extend(_remote_key_issues(key, f"candidate.remoteKeys.{name}"))
    evaluation = candidate.get("evaluation")
    if not isinstance(evaluation, dict):
        issues.append("candidate.evaluation:required-object")
    else:
        issues.extend(_closed_keys(evaluation, _CANDIDATE_EVALUATION_KEYS, "candidate.evaluation"))
        if evaluation.get("status") not in CANDIDATE_EVALUATION_STATUSES:
            issues.append(f"candidate.evaluation.status:unknown:{evaluation.get('status')}")
        issues.extend(
            _optional_digest(
                evaluation.get("scorecardDigest"), "candidate.evaluation.scorecardDigest"
            )
        )
        suite = evaluation.get("suiteVersion")
        if suite is not None and (not isinstance(suite, str) or not suite.strip()):
            issues.append("candidate.evaluation.suiteVersion:invalid")
        for name in ("failedCategories", "blockers"):
            value = evaluation.get(name)
            if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
                issues.append(f"candidate.evaluation.{name}:not-a-list-of-strings")
        if evaluation.get("status") == "ran" and evaluation.get("scorecardDigest") is None:
            issues.append("candidate.evaluation.scorecardDigest:required-when-ran")
    receipts = candidate.get("receipts")
    if not isinstance(receipts, dict):
        issues.append("candidate.receipts:required-object")
    else:
        issues.extend(_closed_keys(receipts, _CANDIDATE_RECEIPT_KEYS, "candidate.receipts"))
        run = receipts.get("run")
        if not isinstance(run, str) or not _DIGEST_RE.match(run):
            issues.append("candidate.receipts.run:invalid-digest")
        issues.extend(_optional_digest(receipts.get("evaluation"), "candidate.receipts.evaluation"))
    issues.extend(
        _optional_rfc3339(candidate.get("remoteVerifiedAt"), "candidate.remoteVerifiedAt")
    )
    if not isinstance(candidate.get("eligible"), bool):
        issues.append("candidate.eligible:required-boolean")
    issues.extend(_scan_text(candidate, "candidate"))
    return sorted(dict.fromkeys(issues))


def candidate_eligibility_issues(candidate: dict[str, Any]) -> list[str]:
    """Why a (shape-valid) candidate is NOT eligible: remote verification
    missing, an evaluation that did not run, blockers or failed categories.
    Empty = eligible. ``candidate-ready`` requires an empty list; local file
    existence is never one of the inputs."""
    issues: list[str] = []
    if candidate.get("remoteVerifiedAt") is None:
        issues.append("candidate-not-remote-verified")
    evaluation = _dict_at(candidate, "evaluation")
    status = evaluation.get("status")
    if status != "ran":
        issues.append(f"candidate-evaluation-not-run:{status}")
    if evaluation.get("scorecardDigest") is None:
        issues.append("candidate-evaluation-unbound")
    blockers = evaluation.get("blockers") or []
    if blockers:
        issues.append(f"candidate-evaluation-blockers:{len(blockers)}")
    failed = evaluation.get("failedCategories") or []
    if failed:
        issues.append(f"candidate-evaluation-failed-categories:{len(failed)}")
    if not _dict_at(candidate, "receipts").get("evaluation"):
        issues.append("candidate-evaluation-receipt-missing")
    return issues


def candidate_identity(candidate: dict[str, Any]) -> dict[str, Any]:
    """The content identity of a candidate — what a REPEATED completion must
    equal to be idempotent. Volatile fields (``remoteVerifiedAt``, the
    derived ``eligible`` flag) are excluded on purpose: a runner that
    re-verifies the same remote bytes after a lost response reports a new
    instant for the same candidate."""
    return {
        "bundleDigest": candidate.get("bundleDigest"),
        "adapterDigest": candidate.get("adapterDigest"),
        "adapterConfigDigest": candidate.get("adapterConfigDigest"),
        "receipts": dict(_dict_at(candidate, "receipts")),
        "evaluation": {
            "status": _dict_at(candidate, "evaluation").get("status"),
            "scorecardDigest": _dict_at(candidate, "evaluation").get("scorecardDigest"),
        },
        "remoteKeys": dict(_dict_at(candidate, "remoteKeys")),
    }


def adaptation_completion_issues(
    receipt: dict[str, Any],
    candidate: dict[str, Any],
    *,
    campaign: dict[str, Any],
    receipt_signature_issues: list[str],
) -> list[str]:
    """Why a ``qlora-adaptation`` completion is NOT proved (issue list):

    * the receipt is an ``adapter-run-receipt/1``, signed (the caller
      verified the MAC with the policy keyring and passes its issues),
      ``completed`` and not quarantined;
    * the receipt's ``campaignRequestDigest`` / ``materializedInputsDigest``
      / ``recipeId`` equal the campaign's config pins, and its
      ``campaignId`` is this campaign's name (the runner's plan id);
    * the candidate is shape-valid, bound to THIS receipt (``receipts.run``
      is the receipt's canonical digest), repeats the same pins, names the
      bundle and its remote keys, and its ``eligible`` claim equals what
      :func:`candidate_eligibility_issues` derives (a runner cannot assert
      eligibility the evidence does not support).
    """
    issues = list(receipt_signature_issues)
    if receipt.get("kind") != ADAPTER_RUN_RECEIPT_KIND:
        issues.append(f"receipt-kind:{receipt.get('kind')}")
    if receipt.get("status") != "completed":
        issues.append(f"receipt-run-not-completed:{receipt.get('status')}")
    if receipt.get("quarantine"):
        issues.append("receipt-quarantined")
    if not _dict_at(receipt, "adapterArtifact"):
        issues.append("receipt-without-adapter-artifact")
    config = _dict_at(campaign, "config")
    pins = {
        "campaignRequestDigest": ("campaignRequestDigest", "receipt-campaign-request-digest"),
        "materializedInputsDigest": ("materializationDigest", "receipt-materialization-digest"),
        "recipeId": ("recipeId", "receipt-recipe-id"),
    }
    for receipt_field, (config_field, label) in pins.items():
        if receipt.get(receipt_field) != config.get(config_field):
            issues.append(f"{label}-mismatch")
    campaign_name = campaign.get("campaign_name")
    if campaign_name is not None and receipt.get("campaignId") != campaign_name:
        issues.append("receipt-campaign-id-not-this-campaign")
    shape = validate_candidate_document(candidate)
    if shape:
        return sorted(dict.fromkeys([*issues, *(f"candidate:{i}" for i in shape)]))
    receipt_digest = canonical_digest({k: v for k, v in receipt.items() if k != "signature"})
    if _dict_at(candidate, "receipts").get("run") != receipt_digest:
        issues.append("candidate-not-bound-to-receipt")
    for name in ("campaignRequestDigest", "materializationDigest", "recipeId"):
        if candidate.get(name) != config.get(name):
            issues.append(f"candidate-{name}-mismatch")
    if candidate.get("baseWeightsDigest") != receipt.get("baseWeightsDigest"):
        issues.append("candidate-base-weights-not-the-receipts")
    eligibility = candidate_eligibility_issues(candidate)
    if bool(candidate.get("eligible")) != (not eligibility):
        issues.append("candidate-eligible-claim-unsupported:" + ",".join(eligibility or ["none"]))
    return sorted(dict.fromkeys(issues))


def release_revocation_blockers(row: dict[str, Any] | None) -> list[str]:
    """Why the dataset release a campaign trained on may no longer back a
    completion: revoked / deleted, or carrying a revoked source or deleted
    records. ``None`` (no registry row) is not a blocker here — the sealed
    materialization verified the signed package offline; this reads the
    LIVE revocation state the registry holds."""
    if not row:
        return []
    blockers: list[str] = []
    if row.get("status") in ("revoked", "deleted"):
        blockers.append(f"release-{row.get('status')}")
    if row.get("contains_revoked_source"):
        blockers.append("release-contains-revoked-source")
    if row.get("contains_deleted_records"):
        blockers.append("release-contains-deleted-records")
    return blockers


def verification_keyring() -> Any:
    """The keyring receipts are verified with. Under an explicit signing
    policy (``AIVO_SIGNING_POLICY_PATH`` and/or
    ``AIVO_SIGNING_EXECUTION_CONTEXT``) it is the POLICY keyring — the
    policy's active version signs, verify-only and retired versions only
    verify, a violation yields no keyring (every signature then fails
    closed as unverifiable). Without one it is the legacy environment
    keyring the Track-B completion has always used."""
    from aivo_ml.receipts import keyring_from_env

    policy_path = os.environ.get("AIVO_SIGNING_POLICY_PATH", "").strip()
    context = os.environ.get("AIVO_SIGNING_EXECUTION_CONTEXT", "").strip()
    if not policy_path and not context:
        return keyring_from_env()
    from aivo_ml.signing_policy import (
        SigningPolicy,
        SigningPolicyInvalid,
        SigningPolicyViolation,
    )

    try:
        policy = SigningPolicy.load(policy_path or None)
        return keyring_from_env(policy=policy, execution_context=context or "real")
    except (OSError, ValueError, SigningPolicyInvalid, SigningPolicyViolation):
        return None
