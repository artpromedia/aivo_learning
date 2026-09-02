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
    if not isinstance(body.get("config"), dict) or not body.get("config"):
        issues.append("config:required")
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
