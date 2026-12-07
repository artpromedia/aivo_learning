"""The ONE promotion authority for AIVO model traffic (CC-10).

Three scorecard stores grew independently:

  * the binding-side ``ModelScorecardRef`` embedded in
    ``model_deployment_bindings.scorecard`` (contracts.py; 6 keys, exactly —
    a self-declared ``dataOrigin`` with no evidence behind it);
  * the campaign scorecard document (``aivo_ml.evals.ModelScorecard``: the
    content-addressed record that pins artifact, receipt, manifests, eval
    suite, code SHA and runtime image) stored on ``training_campaigns``;
  * the legacy ``model_scorecards`` table (migration 0176): pass/fail rows
    that the mastery and recommendation planes gate decisions on, with no
    data origin and no pins.

This module makes the binding-side REGISTRATION path the only authority
that can justify a traffic stage, and makes the other two feed it:

  * **At registration** (routes/deployments.py) a canary/production binding
    MUST carry the full scorecard document. :func:`evaluate_registration`
    verifies it against the binding (scorecard id, model, version, exact
    artifact digest), against the SIGNED receipt that the receipt gate just
    verified (receipt digest, data origin), against the frozen eval suite
    through the SAME rule the campaign gate applies
    (``aivo_ml.evals.qualification_blockers`` — never a second hand-written
    copy), resolves every manifest id the ref names to a digest the document
    pins, and — the results dimension — requires the document to be
    digest-identical to the scorecard stored on the artifact's QUALIFIED
    campaign (``training_campaigns.scorecard``, written only by the
    ``evaluating → qualified`` transition in routes/model_program.py: a
    ``program-govern``-scoped edge — a different scope from register and
    promote — gated by ``scorecard_qualification_blockers`` and, since F20,
    by its own two-person rule: the qualifier must differ from both the
    campaign's author and its training approver). A caller holding the
    promote scope therefore cannot promote an artifact that never
    qualified by presenting a self-consistent all-passed document: the
    per-category results are bound to the evaluation this service already
    holds under a scope the caller does not have. Any drift refuses.
  * **The verified record is written to ``model_scorecards``** (migration
    0249 adds ``data_origin``, the pins and ``verification_state``) with
    ``verification_state = 'verified'``. Rows that predate the authority are
    ``unverified_legacy``; a scorecard id can never carry two contents.
  * **At serve time and at rollback** (routes/invoke.py, deployments.py)
    :func:`traffic_binding_issues` re-resolves the ledger row for the active
    binding: not verified, not real, digest drift, not passed, or missing all
    refuse — a planted drift after registration cannot serve. The verdict
    also applies the signed serving ceiling (serving_ceiling.py), so a
    binding above a reviewer's cap never serves, rolls back into traffic or
    reads as servable.
  * **Legacy readers** get :func:`legacy_row_traffic_issues`, the Python twin
    of the 0249 CHECK, so a reader can refuse exactly what the database
    refuses.

**Approved stock (F01).** An unmodified upstream checkpoint has acquisition
provenance instead of a training receipt — but acquisition provenance is
NOT serving qualification. :func:`evaluate_stock_registration` is the
serving-qualification authority for `identityKind: approved_stock`: a
traffic stage requires the full MEASURED serving scorecard document (the
`sc-*-serving-*` kind the H100 serving-path runs produce), pinned to the
binding, to the acquisition digest the binding stores as its receipt
digest, to the frozen suite through the SAME `qualification_blockers`
rule, and — the results dimension — digest-identical to the scorecard on
the SIGNED stock serving-qualification record resolved by artifact +
acquisition digest (stock_qualification.py; the program-governed twin of
the qualified-campaign cross-link, since no training campaign exists to
hold the evaluation). The verified record lands in the same
`model_scorecards` ledger, so the serve-time checks above apply to stock
rows unchanged: there is no identity kind the ledger exempts.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from model_serving_svc import serving_ceiling
from model_serving_svc.contracts import (
    EVALUATION_DATA_ORIGINS,
    SCORECARD_VERIFICATION_STATES,
    TRAFFIC_STAGES,
)

PROMOTION_AUTHORITY = "model-serving-svc:binding-registration"
STOCK_SERVING_AUTHORITY = "model-serving-svc:stock-serving-qualification"
SCORECARD_LEDGER_TABLE = "model_scorecards"
VERIFIED = "verified"
UNVERIFIED_LEGACY = "unverified_legacy"

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_CODE_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
_UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


class ScorecardLedgerUnavailable(RuntimeError):
    """The ledger table/columns are not provisioned (0176 + 0249)."""


class ScorecardTamper(ValueError):
    """The same scorecard id already exists with different content."""


class ManifestRegistryUnavailable(RuntimeError):
    """A manifest id must be resolved but the registry is not reachable."""


class CampaignRegistryUnavailable(RuntimeError):
    """A traffic stage must be cross-checked against its qualified campaign
    but ``training_campaigns`` is not reachable (fail closed)."""


class StockQualificationRegistryUnavailable(RuntimeError):
    """A stock traffic stage must be cross-checked against its signed
    serving-qualification record but the record store cannot be read or
    verified (fail closed)."""


class ScorecardAuthorityUnavailable(RuntimeError):
    """The installed aivo_ml cannot express the pinned scorecard (predates
    CC-04's ModelScorecard fields): the authority refuses rather than
    verifying a weaker document shape."""


#: ModelScorecard fields the authority reads; an aivo_ml build without them
#: is refused (fail closed), never accommodated.
_REQUIRED_SCORECARD_FIELDS: tuple[str, ...] = (
    "runtime_descriptor",
    "code_file_digests",
    "scorecard_revision",
)


def _require_current_scorecard_shape(model_scorecard: Any) -> None:
    fields = getattr(model_scorecard, "__dataclass_fields__", {})
    missing = [f for f in _REQUIRED_SCORECARD_FIELDS if f not in fields]
    if missing:
        raise ScorecardAuthorityUnavailable(
            "aivo_ml.evals.ModelScorecard lacks " + ", ".join(missing) + " — install the "
            "repository's ml/ package (the authority cannot verify an older scorecard shape)"
        )


@dataclass(frozen=True)
class ScorecardVerdict:
    issues: tuple[str, ...]
    #: The model_scorecards row to record; None when no document was given.
    ledger_row: dict[str, Any] | None
    passed: bool | None
    #: The qualified campaign the document was bound to (derivative traffic).
    campaign_id: str | None = None
    #: The signed stock serving-qualification record it was bound to instead
    #: (approved_stock traffic).
    qualification_id: str | None = None

    @property
    def accepted(self) -> bool:
        return not self.issues


def _str(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


# ── Registration-time verification ────────────────────────────────────────

#: Campaign states that imply the program-govern-scoped, blocker-gated
#: ``evaluating → qualified`` decision was taken on the stored scorecard:
#: ``qualified`` and every serving-ladder state, each reachable only from
#: ``qualified`` (model_program.TRAINING_CAMPAIGN_TRANSITIONS). ``rejected``,
#: ``cancelled`` and every pre-evaluation state can justify nothing.
QUALIFIED_CAMPAIGN_STATES: frozenset[str] = frozenset(
    {"qualified", "registered", "shadow", "staging", "canary", "production"}
)

#: (artifact_digest, receipt_digest) → the campaign record for that trained
#: artifact (``id``, ``status``, ``scorecard``, ``family_member``,
#: ``model_version``) or None. May raise CampaignRegistryUnavailable.
CampaignResolver = Callable[[str, str], Mapping[str, Any] | None]

#: (artifact_digest, acquisition_digest) → the SIGNED stock serving-
#: qualification record for that pinned checkpoint under exactly that
#: acquisition scope (``qualificationId``, ``status``, ``modelId``,
#: ``modelVersion``, ``scorecard``, ``expiresAtUtc``) or None. May raise
#: StockQualificationRegistryUnavailable. stock_qualification.py builds the
#: production resolver over the signed record store.
StockQualificationResolver = Callable[[str, str], Mapping[str, Any] | None]


def _document_pin_issues(
    scorecard: Any, binding: Mapping[str, Any], ref: Mapping[str, Any], receipt_digest: str
) -> list[str]:
    """The pins EVERY identity kind must satisfy: the document must be THE
    scorecard the binding cites, for THIS model, version and exact artifact,
    bound to the evidence digest registration stores (the SIGNED training
    receipt's digest for a derivative, the canonical acquisition digest for
    approved stock — the same value either way as the row's receipt_digest
    column, so the serve-time drift check re-verifies the same bind)."""
    issues: list[str] = []
    if scorecard.scorecard_id != _str(ref.get("scorecardId")):
        issues.append("scorecard-id-mismatch")
    if scorecard.model_id != _str(binding.get("modelId")):
        issues.append("model-id-mismatch")
    if scorecard.model_version != _str(binding.get("modelVersion")):
        issues.append("model-version-mismatch")
    if scorecard.artifact_digest != _str(binding.get("artifactDigest")):
        issues.append("artifact-digest-drift")
    if scorecard.evaluated_at != _str(ref.get("evaluatedAt")):
        issues.append("evaluated-at-mismatch")
    if scorecard.data_origin != _str(ref.get("dataOrigin")):
        issues.append("data-origin-mismatch")
    if scorecard.receipt_digest != receipt_digest:
        issues.append("receipt-digest-drift")
    return issues


def _manifest_pin_issues(
    ref: Mapping[str, Any],
    scorecard: Any,
    resolve_manifest_digest: Callable[[str], str | None] | None,
) -> list[str]:
    """Every manifest the ref names must be a digest the document pins."""
    issues: list[str] = []
    manifest_ids = ref.get("datasetManifestIds")
    pinned = set(scorecard.dataset_manifest_digests)
    for manifest_id in manifest_ids if isinstance(manifest_ids, list) else []:
        mid = _str(manifest_id)
        if _DIGEST_RE.match(mid):
            if mid not in pinned:
                issues.append("manifest-not-pinned")
        elif _UUID_RE.match(mid):
            if resolve_manifest_digest is None:
                issues.append("manifest-registry-unavailable")
                continue
            digest = resolve_manifest_digest(mid)
            if digest is None:
                issues.append("manifest-unknown")
            elif digest not in pinned:
                issues.append("manifest-not-pinned")
        else:
            issues.append("manifest-id-unresolvable")
    return issues


def _suite_verdict(scorecard: Any, traffic: bool) -> tuple[list[str], bool | None, str | None]:
    """The frozen suite and the qualification rule: ONE function decides
    what qualifies (aivo_ml.evals.qualification_blockers — the campaign gate
    in model_program.scorecard_qualification_blockers calls the same one
    with the same registry-binding policy). Structural and suite-identity
    blockers refuse at every stage; result blockers refuse at traffic and
    are recorded honestly (passed=False) below it. Returns
    ``(issues, passed, suite_version)``."""
    from aivo_ml.evals import get_suite, qualification_blockers

    from model_serving_svc.model_program import SCORECARD_REGISTRY_BINDING_REQUIRED

    issues: list[str] = []
    try:
        suite = get_suite(scorecard.eval_suite_version)
    except KeyError:
        issues.append("unknown-eval-suite")
        issues.extend(f"document-invalid:{i}" for i in scorecard.validate())
        return issues, None, None
    structural = set(scorecard.validate())
    blockers = qualification_blockers(
        scorecard, suite, require_registry_binding=SCORECARD_REGISTRY_BINDING_REQUIRED
    )
    for blocker in blockers:
        if blocker in structural:
            issues.append(f"document-invalid:{blocker}")
        elif blocker == "suite-digest-mismatch" or blocker.startswith("suite-version-mismatch"):
            issues.append(blocker)
        elif traffic:
            issues.append(f"blocker:{blocker}")
    if traffic and scorecard.data_origin != "real":
        issues.append("traffic-stage-requires-real-scorecard")
    return issues, not blockers, suite.version


def evaluate_registration(
    binding: Mapping[str, Any],
    document: Any,
    receipt: Mapping[str, Any],
    receipt_digest: str,
    *,
    resolve_manifest_digest: Callable[[str], str | None] | None = None,
    resolve_campaign: CampaignResolver | None = None,
) -> ScorecardVerdict:
    """Verify the scorecard document against binding + receipt + suite +
    the qualified campaign (identityKind ``aivo_derivative``).

    ``binding`` has already passed contracts.validate_binding; ``receipt``
    is the receipt dict the receipt gate verified and ``receipt_digest`` its
    canonical digest. ``resolve_manifest_digest`` maps a manifest registry
    id (uuid) to its manifest digest and ``resolve_campaign`` maps the
    artifact + receipt digests to the campaign that produced them — both
    injected so the rule is testable without a database; either may raise
    its ``*Unavailable`` error. At a traffic stage a missing resolver is
    itself a refusal (``manifest-registry-unavailable`` /
    ``campaign-registry-unavailable``): the authority never decides on
    evidence it could not consult.

    A traffic stage without a document is refused outright. Below traffic a
    document is optional; when present it is verified the same way (minus
    the campaign cross-link — evaluation and qualification come before any
    traffic rung, offline/shadow/staging registrations precede them) and
    recorded, with ``passed`` reflecting the honest suite result.
    """
    from aivo_ml.evals import ModelScorecard

    _require_current_scorecard_shape(ModelScorecard)
    stage = _str(binding.get("stage"))
    traffic = stage in TRAFFIC_STAGES
    if document is None:
        if traffic:
            return ScorecardVerdict(("document-required-for-traffic-stage",), None, None)
        return ScorecardVerdict((), None, None)
    if not isinstance(document, dict) or not document:
        return ScorecardVerdict(("document-not-object",), None, None)

    scorecard = ModelScorecard.from_dict(document)
    ref_raw = binding.get("scorecard")
    ref: Mapping[str, Any] = ref_raw if isinstance(ref_raw, dict) else {}

    issues = _document_pin_issues(scorecard, binding, ref, receipt_digest)

    # ...and bound to the SIGNED receipt's own data origin (an acquisition
    # record has no trained-on corpus, so this check is derivative-only).
    receipt_inputs = receipt.get("inputs") if isinstance(receipt, Mapping) else None
    receipt_origin = (
        _str(receipt_inputs.get("data_origin")) if isinstance(receipt_inputs, Mapping) else ""
    )
    if scorecard.data_origin != receipt_origin:
        issues.append("data-origin-receipt-mismatch")

    issues.extend(_manifest_pin_issues(ref, scorecard, resolve_manifest_digest))
    suite_issues, passed, suite_version = _suite_verdict(scorecard, traffic)
    issues.extend(suite_issues)

    # The results dimension: at a traffic stage the document must be THE
    # scorecard on which this artifact's campaign was qualified.
    campaign_id: str | None = None
    if traffic:
        campaign_issues, campaign_id = _campaign_issues(
            scorecard, binding, receipt_digest, resolve_campaign
        )
        issues.extend(campaign_issues)

    if issues:
        return ScorecardVerdict(tuple(dict.fromkeys(issues)), None, passed, campaign_id)
    assert suite_version is not None and passed is not None  # every failure path returned above
    return ScorecardVerdict(
        (), _ledger_row(scorecard, stage, passed, suite_version), passed, campaign_id
    )


def evaluate_stock_registration(
    binding: Mapping[str, Any],
    document: Any,
    acquisition_digest: str,
    *,
    resolve_manifest_digest: Callable[[str], str | None] | None = None,
    resolve_stock_qualification: StockQualificationResolver | None = None,
) -> ScorecardVerdict:
    """The serving-qualification authority for ``identityKind:
    approved_stock`` (F01).

    Acquisition provenance (contracts.validate_stock_acquisition — the
    binding's own gate) says WHERE the checkpoint came from; it says nothing
    about how the checkpoint SERVES. A traffic stage therefore requires the
    full MEASURED serving scorecard document, verified exactly like a
    derivative's — same pins, same frozen-suite rule — with two deliberate
    differences: no ``data-origin-receipt-mismatch`` (an acquisition record
    binds no training corpus; the traffic real-data rule still applies) and
    the results dimension binds to the SIGNED stock serving-qualification
    record (resolved by artifact + acquisition digest) instead of a
    training campaign, which definitionally does not exist here. A missing
    resolver, a missing/revoked/expired record, or ANY content drift from
    the record's scorecard refuses — a promote-scoped caller can never
    self-author its own results. ``document.receiptDigest`` must equal the
    canonical acquisition digest (what registration stores in the binding's
    ``receipt_digest`` column), so the serve-time
    ``scorecard-receipt-digest-drift`` check re-verifies the same bind and
    a widened ``certifiedTaskClasses`` scope invalidates the evidence.

    Never invents training evidence: no training receipt is consulted,
    required or accepted anywhere on this path.
    """
    from aivo_ml.evals import ModelScorecard

    _require_current_scorecard_shape(ModelScorecard)
    stage = _str(binding.get("stage"))
    traffic = stage in TRAFFIC_STAGES
    if document is None:
        if traffic:
            return ScorecardVerdict(("document-required-for-traffic-stage",), None, None)
        return ScorecardVerdict((), None, None)
    if not isinstance(document, dict) or not document:
        return ScorecardVerdict(("document-not-object",), None, None)

    scorecard = ModelScorecard.from_dict(document)
    ref_raw = binding.get("scorecard")
    ref: Mapping[str, Any] = ref_raw if isinstance(ref_raw, dict) else {}

    issues = _document_pin_issues(scorecard, binding, ref, acquisition_digest)
    issues.extend(_manifest_pin_issues(ref, scorecard, resolve_manifest_digest))
    suite_issues, passed, suite_version = _suite_verdict(scorecard, traffic)
    issues.extend(suite_issues)

    qualification_id: str | None = None
    if traffic:
        qualification_issues, qualification_id = _stock_qualification_issues(
            scorecard, binding, acquisition_digest, resolve_stock_qualification
        )
        issues.extend(qualification_issues)

    if issues:
        return ScorecardVerdict(tuple(dict.fromkeys(issues)), None, passed, None, qualification_id)
    assert suite_version is not None and passed is not None  # every failure path returned above
    return ScorecardVerdict(
        (),
        _ledger_row(scorecard, stage, passed, suite_version, verified_by=STOCK_SERVING_AUTHORITY),
        passed,
        None,
        qualification_id,
    )


def _campaign_issues(
    scorecard: Any,
    binding: Mapping[str, Any],
    receipt_digest: str,
    resolve_campaign: CampaignResolver | None,
) -> tuple[list[str], str | None]:
    """Why the document is NOT the scorecard the artifact qualified on.

    The campaign is resolved by the pins the receipt gate already verified
    (exact artifact digest + signed-receipt digest), so a promote-scoped
    caller cannot point the authority at somebody else's campaign. The
    stored document and the presented one are compared by content digest
    (``ModelScorecard.digest``): a flipped category status, an edited
    metric, a different note — anything — refuses.
    """
    from aivo_ml.evals import ModelScorecard

    if resolve_campaign is None:
        return ["campaign-registry-unavailable"], None
    record = resolve_campaign(_str(binding.get("artifactDigest")), receipt_digest)
    if record is None:
        return ["no-qualified-campaign"], None
    issues: list[str] = []
    campaign_id = _str(record.get("id")) or None
    status = _str(record.get("status"))
    if status not in QUALIFIED_CAMPAIGN_STATES:
        issues.append(f"campaign-not-qualified:{status or 'unknown'}")
    if _str(record.get("family_member")) != _str(binding.get("modelId")) or _str(
        record.get("model_version")
    ) != _str(binding.get("modelVersion")):
        issues.append("campaign-identity-mismatch")
    stored = record.get("scorecard")
    if not isinstance(stored, Mapping) or not stored:
        issues.append("campaign-scorecard-missing")
        return issues, campaign_id
    try:
        stored_digest = ModelScorecard.from_dict(dict(stored)).digest()
    except (TypeError, ValueError, KeyError, AttributeError):
        issues.append("campaign-scorecard-unparseable")
        return issues, campaign_id
    if stored_digest != scorecard.digest():
        issues.append("campaign-scorecard-digest-mismatch")
    return issues, campaign_id


def _expired(expires_at: Any) -> bool:
    """True when the record's expiry has passed — or cannot be read (an
    unparseable expiry binds nothing, so it fails closed)."""
    if not isinstance(expires_at, str) or not expires_at.strip():
        return True
    try:
        parsed = datetime.fromisoformat(expires_at.strip().replace("Z", "+00:00"))
    except ValueError:
        return True
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed <= datetime.now(UTC)


def _stock_qualification_issues(
    scorecard: Any,
    binding: Mapping[str, Any],
    acquisition_digest: str,
    resolve_stock_qualification: StockQualificationResolver | None,
) -> tuple[list[str], str | None]:
    """Why the document is NOT the measured serving evidence the program
    qualified for this checkpoint — the stock twin of :func:`_campaign_issues`.

    The record is resolved by the pins registration itself established
    (exact artifact digest + canonical acquisition digest), so a caller
    cannot point the authority at another checkpoint's qualification. The
    record's stored scorecard and the presented one are compared by content
    digest: a flipped category, an edited metric, a different runtime image
    — anything — refuses.
    """
    from aivo_ml.evals import ModelScorecard

    if resolve_stock_qualification is None:
        # No qualification store is provisioned/configured: refuse, exactly
        # like a missing campaign resolver — the authority never passes on
        # evidence it could not consult.
        return ["stock-qualification-registry-unavailable"], None
    record = resolve_stock_qualification(_str(binding.get("artifactDigest")), acquisition_digest)
    if record is None:
        return ["no-stock-serving-qualification"], None
    issues: list[str] = []
    qualification_id = _str(record.get("qualificationId")) or None
    status = _str(record.get("status"))
    if status != "qualified":
        # `revoked` lands here by name: revocation is a first-class refusal.
        issues.append(f"stock-qualification-not-qualified:{status or 'unknown'}")
    if _str(record.get("modelId")) != _str(binding.get("modelId")) or _str(
        record.get("modelVersion")
    ) != _str(binding.get("modelVersion")):
        issues.append("stock-qualification-identity-mismatch")
    expires_at = record.get("expiresAtUtc")
    if expires_at is not None and _expired(expires_at):
        issues.append(f"stock-qualification-expired:{_str(expires_at) or 'unreadable'}")
    stored = record.get("scorecard")
    if not isinstance(stored, Mapping) or not stored:
        issues.append("stock-qualification-scorecard-missing")
        return issues, qualification_id
    try:
        stored_digest = ModelScorecard.from_dict(dict(stored)).digest()
    except (TypeError, ValueError, KeyError, AttributeError):
        issues.append("stock-qualification-scorecard-unparseable")
        return issues, qualification_id
    if stored_digest != scorecard.digest():
        issues.append("stock-qualification-scorecard-digest-mismatch")
    return issues, qualification_id


def _ledger_row(
    scorecard: Any,
    stage: str,
    passed: bool,
    suite_version: str,
    *,
    verified_by: str = PROMOTION_AUTHORITY,
) -> dict[str, Any]:
    categories = {
        r.category: {"status": r.status, "metrics": dict(r.metrics)} for r in scorecard.results
    }
    statuses = [r.status for r in scorecard.results]
    return {
        "model_id": scorecard.model_id,
        "model_version": scorecard.model_version,
        "artifact_digest": scorecard.artifact_digest,
        "stage": stage,
        "environment": _str(scorecard.runtime_descriptor.get("kind")) or None,
        "metrics": {
            "categories": categories,
            "passed": statuses.count("passed"),
            "failed": statuses.count("failed"),
            "notRun": statuses.count("not_run"),
        },
        "thresholds": {
            "evalSuiteVersion": suite_version,
            "evalSuiteDigest": scorecard.eval_suite_digest,
            "rule": "every suite category passed on a container-image runtime",
        },
        "passed": passed,
        "git_sha": scorecard.code_sha,
        "evaluated_at": scorecard.evaluated_at,
        "data_origin": scorecard.data_origin,
        "scorecard_id": scorecard.scorecard_id,
        "scorecard_digest": scorecard.digest(),
        "dataset_manifest_digests": list(scorecard.dataset_manifest_digests),
        "eval_suite_version": scorecard.eval_suite_version,
        "eval_suite_digest": scorecard.eval_suite_digest,
        "receipt_digest": scorecard.receipt_digest,
        "code_sha": scorecard.code_sha,
        "runtime_image_digest": scorecard.runtime_image_digest,
        "verification_state": VERIFIED,
        "verified_by": verified_by,
    }


# ── Ledger writes ──────────────────────────────────────────────────────────

_LEDGER_LOOKUP = text(
    """SELECT scorecard_digest, verification_state FROM model_scorecards
        WHERE scorecard_id = :sid AND stage = :stage
        ORDER BY verified_at DESC NULLS LAST, created_at DESC LIMIT 1"""
)

_LEDGER_INSERT = text(
    """INSERT INTO model_scorecards
        (model_id, model_version, artifact_digest, stage, environment, metrics, thresholds,
         passed, git_sha, evaluated_at, data_origin, scorecard_id, scorecard_digest,
         dataset_manifest_digests, eval_suite_version, eval_suite_digest, receipt_digest,
         code_sha, runtime_image_digest, verification_state, verified_at, verified_by)
       VALUES (:model_id, :model_version, :artifact_digest, :stage, :environment,
               CAST(:metrics AS jsonb), CAST(:thresholds AS jsonb), :passed, :git_sha,
               CAST(:evaluated_at AS timestamptz) AT TIME ZONE 'UTC', :data_origin,
               :scorecard_id, :scorecard_digest, CAST(:dataset_manifest_digests AS jsonb),
               :eval_suite_version, :eval_suite_digest, :receipt_digest, :code_sha,
               :runtime_image_digest, :verification_state, now(), :verified_by)"""
)


def record_verified_scorecard(session: Session, row: Mapping[str, Any]) -> str:
    """Write the verified record inside the caller's transaction.

    Returns ``"recorded"`` or ``"existing"`` (same id + stage + digest —
    idempotent re-registration). A different digest under the same id and
    stage raises :class:`ScorecardTamper`; a ledger without the 0176/0249
    shape raises :class:`ScorecardLedgerUnavailable`.
    """
    import json

    try:
        existing = session.execute(
            _LEDGER_LOOKUP, {"sid": row["scorecard_id"], "stage": row["stage"]}
        ).first()
        if existing is not None:
            if str(existing[0]).strip() != row["scorecard_digest"]:
                raise ScorecardTamper(
                    f"scorecard {row['scorecard_id']} already recorded at {row['stage']} "
                    "with different content"
                )
            return "existing"
        params = dict(row)
        params["metrics"] = json.dumps(row["metrics"], sort_keys=True)
        params["thresholds"] = json.dumps(row["thresholds"], sort_keys=True)
        params["dataset_manifest_digests"] = json.dumps(row["dataset_manifest_digests"])
        session.execute(_LEDGER_INSERT, params)
    except ProgrammingError as exc:
        raise ScorecardLedgerUnavailable(
            "model_scorecards ledger is not provisioned with migrations 0176 + 0249"
        ) from exc
    return "recorded"


# ── Serve-time / rollback-time resolution ──────────────────────────────────

#: Columns the serve-time query must carry for the active binding joined to
#: its latest ledger row (LEFT JOIN — a missing row is an explicit refusal).
TRAFFIC_BINDING_SQL = """
    SELECT b.deployment_id, b.model_id, b.model_version, b.artifact_digest, b.stage,
           b.receipt_status, b.receipt_digest, b.scorecard, b.gateway_route,
           COALESCE(b.receipt ->> 'identityKind', 'aivo_derivative') AS identity_kind,
           s.verification_state AS sc_state, s.data_origin AS sc_origin,
           s.artifact_digest AS sc_artifact, s.model_id AS sc_model,
           s.model_version AS sc_version, s.passed AS sc_passed,
           s.receipt_digest AS sc_receipt
      FROM model_deployment_bindings b
      LEFT JOIN LATERAL (
            SELECT verification_state, data_origin, artifact_digest, model_id, model_version,
                   passed, receipt_digest
              FROM model_scorecards s
             WHERE s.scorecard_id = b.scorecard->>'scorecardId' AND s.stage = b.stage
             ORDER BY s.verified_at DESC NULLS LAST, s.created_at DESC
             LIMIT 1
      ) s ON true
"""

#: Which active traffic binding serves when several exist (F7): the most
#: recently activated one, and when two were activated at the SAME instant
#: the production rung outranks canary. ONE clause appended by every
#: TRAFFIC_BINDING_SQL reader (invoke, readiness) so the console can never
#: pick a different binding than the gateway does.
TRAFFIC_BINDING_ORDER_SQL = (
    " ORDER BY b.activated_at DESC, CASE b.stage WHEN 'production' THEN 0 ELSE 1 END"
)


#: Stages the C11 internal-eval lane may serve: the ceiling's own re-measure
#: runs SYNTHETIC traffic against a shadow-capped pool through the real
#: gateway/guardrail/runtime path; every ledger check below still applies.
INTERNAL_EVAL_STAGES: tuple[str, ...] = ("shadow", *TRAFFIC_STAGES)
BINDING_LANES: tuple[str, ...] = ("traffic", "internal-eval")


def traffic_binding_issues(row: Mapping[str, Any], *, lane: str = "traffic") -> list[str]:
    """Why this active traffic binding may NOT serve — the authority's
    serve-time reading of a binding row joined to its ledger row
    (TRAFFIC_BINDING_SQL columns). Empty = serve.

    ``lane`` (C11): ``traffic`` (learner traffic — canary/production only) or
    ``internal-eval`` (synthetic evaluation — shadow admitted as well). The
    lane changes the stage rule and ONE ledger rule: a SHADOW binding whose
    verified ledger row honestly records ``passed = false`` may still be
    re-measured on the internal-eval lane. Without that exception the
    ceiling's own lift condition (a re-measure through this path) could
    never run for a pool whose only measured scorecard failed. Canary and
    production still require a passed scorecard on every lane; the signed
    ceiling and every other ledger check are identical on both lanes.

    The ledger checks apply to EVERY identity kind. An approved_stock row
    earns its ledger row from the measured serving scorecard
    (evaluate_stock_registration), never from a training receipt — the row
    is the proof that MEASURED serving evidence justified this stage, so a
    binding without one (including any registered before F01 closed the
    exemption) is refused ``scorecard-not-in-ledger``, not served on
    caller-declared acquisition JSON. The signed serving ceiling
    (serving_ceiling.py) is re-applied here too: a binding above a
    reviewer's cap never serves, whatever its ledger says.
    """
    issues: list[str] = []
    if lane not in BINDING_LANES:
        issues.append(f"binding-lane-unknown:{lane}")
    if lane == "internal-eval":
        if row.get("stage") not in INTERNAL_EVAL_STAGES:
            issues.append("binding-not-evaluation-stage")
    elif row.get("stage") not in TRAFFIC_STAGES:
        issues.append("binding-not-traffic-stage")
    issues.extend(serving_ceiling.stage_issues(row.get("model_id"), row.get("stage")))
    if row.get("receipt_status") != VERIFIED:
        issues.append("binding-receipt-unverified")
    scorecard_raw = row.get("scorecard")
    ref: Mapping[str, Any] = scorecard_raw if isinstance(scorecard_raw, Mapping) else {}
    if not ref:
        issues.append("binding-scorecard-missing")
    origin = ref.get("dataOrigin")
    if origin != "real":
        issues.append(
            "scorecard-origin-not-real"
            if origin in EVALUATION_DATA_ORIGINS
            else "scorecard-origin-unknown"
        )
    state = row.get("sc_state")
    if state is None:
        issues.append("scorecard-not-in-ledger")
        return issues
    if state != VERIFIED:
        issues.append(
            "scorecard-unverified-legacy"
            if state == UNVERIFIED_LEGACY
            else "scorecard-state-unknown"
        )
    if row.get("sc_origin") != "real":
        issues.append("scorecard-ledger-origin-not-real")
    if _strip(row.get("sc_artifact")) != _strip(row.get("artifact_digest")):
        issues.append("scorecard-artifact-digest-drift")
    if row.get("sc_model") != row.get("model_id") or row.get("sc_version") != row.get(
        "model_version"
    ):
        issues.append("scorecard-identity-drift")
    if _strip(row.get("sc_receipt")) != _strip(row.get("receipt_digest")):
        issues.append("scorecard-receipt-digest-drift")
    if row.get("sc_passed") is not True and not (
        lane == "internal-eval" and row.get("stage") == "shadow"
    ):
        issues.append("scorecard-not-passed")
    return issues


def _strip(value: Any) -> str:
    return str(value).strip() if value is not None else ""


# ── Legacy-table reader predicate (twin of the 0249 CHECK) ─────────────────


def legacy_row_traffic_issues(row: Mapping[str, Any]) -> list[str]:
    """Why a ``model_scorecards`` row may NOT justify a traffic decision.

    Twin of migration 0249's ``model_scorecards_traffic_verified_real_ck``
    + ``model_scorecards_verified_pins_ck``: a row at canary/production with
    ``passed`` must be ``verified`` on ``real`` data and carry every pin.
    Readers outside this service (the mastery and recommendation planes)
    apply the same predicate in SQL: ``verification_state = 'verified' AND
    data_origin = 'real'``. Non-traffic rows are never traffic-eligible.
    """
    issues: list[str] = []
    stage = row.get("stage")
    if stage not in TRAFFIC_STAGES:
        issues.append("not-a-traffic-stage")
    if row.get("passed") is not True:
        issues.append("not-passed")
    state = row.get("verification_state")
    if state not in SCORECARD_VERIFICATION_STATES:
        issues.append("verification-state-unknown")
    elif state != VERIFIED:
        issues.append("unverified-legacy")
    origin = row.get("data_origin")
    if origin != "real":
        issues.append("origin-not-real" if origin in EVALUATION_DATA_ORIGINS else "origin-unknown")
    issues.extend(pin_issues(row))
    return issues


def pin_issues(row: Mapping[str, Any]) -> list[str]:
    """Missing/malformed pins — twin of model_scorecard_pins_complete."""
    issues: list[str] = []
    if row.get("data_origin") not in EVALUATION_DATA_ORIGINS:
        issues.append("pin-missing:data_origin")
    if not _strip(row.get("scorecard_id")):
        issues.append("pin-missing:scorecard_id")
    for column in (
        "scorecard_digest",
        "artifact_digest",
        "eval_suite_digest",
        "receipt_digest",
        "runtime_image_digest",
    ):
        if not _DIGEST_RE.match(_strip(row.get(column))):
            issues.append(f"pin-missing:{column}")
    manifests = row.get("dataset_manifest_digests")
    if (
        not isinstance(manifests, list)
        or not manifests
        or any(not _DIGEST_RE.match(_strip(m)) for m in manifests)
    ):
        issues.append("pin-missing:dataset_manifest_digests")
    if not _strip(row.get("eval_suite_version")):
        issues.append("pin-missing:eval_suite_version")
    if not _CODE_SHA_RE.match(_strip(row.get("code_sha"))):
        issues.append("pin-missing:code_sha")
    if row.get("verified_at") is None:
        issues.append("pin-missing:verified_at")
    if not _strip(row.get("verified_by")):
        issues.append("pin-missing:verified_by")
    return issues


# ── Manifest resolution against the registry ───────────────────────────────


def manifest_digest_resolver(session: Session) -> Callable[[str], str | None]:
    """A resolver over training_dataset_manifests for evaluate_registration."""

    def resolve(manifest_id: str) -> str | None:
        try:
            row = session.execute(
                text(
                    "SELECT manifest_digest FROM training_dataset_manifests "
                    "WHERE CAST(id AS text) = :mid LIMIT 1"
                ),
                {"mid": manifest_id},
            ).first()
        except ProgrammingError as exc:
            session.rollback()
            raise ManifestRegistryUnavailable(
                "training_dataset_manifests is not provisioned"
            ) from exc
        if row is None or row[0] is None:
            return None
        return str(row[0]).strip()

    return resolve


# ── Campaign resolution against the registry ───────────────────────────────

_CAMPAIGN_LOOKUP = text(
    """SELECT CAST(id AS text) AS id, status, scorecard, family_member, model_version
         FROM training_campaigns
        WHERE artifact_digest = :artifact AND receipt_digest = :receipt
        ORDER BY CASE WHEN status = ANY(CAST(:qualified AS text[])) THEN 0 ELSE 1 END,
                 updated_at DESC
        LIMIT 1"""
)


def campaign_resolver(session: Session) -> CampaignResolver:
    """A resolver over training_campaigns for evaluate_registration: the
    campaign whose trained artifact and signed receipt these are, preferring
    one in a qualified state so a stale rejected attempt for the same
    artifact never masks the qualified one (and vice versa is reported as
    ``campaign-not-qualified:<status>``)."""

    def resolve(artifact_digest: str, receipt_digest: str) -> Mapping[str, Any] | None:
        try:
            row = (
                session.execute(
                    _CAMPAIGN_LOOKUP,
                    {
                        "artifact": artifact_digest,
                        "receipt": receipt_digest,
                        "qualified": sorted(QUALIFIED_CAMPAIGN_STATES),
                    },
                )
                .mappings()
                .first()
            )
        except ProgrammingError as exc:
            session.rollback()
            raise CampaignRegistryUnavailable("training_campaigns is not provisioned") from exc
        return dict(row) if row is not None else None

    return resolve
