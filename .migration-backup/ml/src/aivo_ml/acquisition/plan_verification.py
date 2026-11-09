"""Signed acquisition plan — verification BEFORE any network request (CC-24).

The plan is the ONLY thing the downloader will act on. CC-23 emits it;
this module defines its contract (``schemas/acquisition_plan.schema.json``,
validated with the same fail-closed Draft-7 subset evaluator the source
cards use) and every gate that must hold before a byte moves:

  1. schema + cross-field validation (dates, budgets, connector configs,
     network policies, unique entries);
  2. the pinned digest: the operator names the digest CC-23 published and
     the plan's canonical payload must hash to it;
  3. the HMAC signature over that payload (shared keyring
     ``AIVO_TRAINING_RECEIPT_KEY_V<N>``) — no keyring means UNVERIFIABLE,
     never "assumed fine";
  4. approvals: each a signed document over the plan id + entries digest;
     a plan carrying any TRAINING acquisition needs two distinct approvers
     holding the rights-reviewer roles (mirrors the card grant rule);
  5. validity window (``issuedAtUtc <= now <= validUntilUtc``);
  6. per entry, against the LIVE source-card ledger: the card is current,
     its digest is the one the plan was approved against, its licence /
     robots snapshot digests (the terms) are the ones the reviewers saw,
     it passes :func:`raw_zone_download_blockers` (CC-11 — HOLD / REJECTED /
     undecided / revoked / robots-forbidden may not be fetched), its
     EFFECTIVE classification is admitted for the entry's purpose, and a
     training-purpose entry additionally passes the chain-aware training
     gate (two-person grant, descendants excluded by id, terms window).

Nothing here talks to the network. Stdlib-only.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.archive_guard import ArchiveBounds
from aivo_ml.acquisition.connectors import CONNECTOR_KINDS, connector_for
from aivo_ml.acquisition.receipts import (
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.acquisition.url_policy import AuthHeaderSpec, FixtureOverrides, NetworkPolicy
from aivo_ml.corpus.rights import (
    EVALUATION_PURPOSE,
    KT_POLICY_PURPOSE,
    REFERENCE_PURPOSE,
    RELEASE_PURPOSES,
    TRAINING_PURPOSE,
)
from aivo_ml.corpus.source_cards import (
    RIGHTS_REVIEWER_ROLES,
    TRAINING_GRANT_REQUIRED_APPROVALS,
    SourceCardLedger,
    card_digest,
    derived_state,
    effective_rights,
    raw_zone_download_blockers,
    schema_issues,
)
from aivo_ml.receipts import SigningKeyring

ACQUISITION_PLAN_VERSION = "1.0.0"
PLAN_SCHEMA_PATH = Path(__file__).resolve().parent / "schemas" / "acquisition_plan.schema.json"

#: Plan purposes are the release purposes of rights.py (CC-28 families);
#: the two training-like purposes map onto the card gate's purposes.
PLAN_PURPOSES: tuple[str, ...] = RELEASE_PURPOSES
TRAINING_LIKE_PURPOSES: tuple[str, ...] = (TRAINING_PURPOSE, KT_POLICY_PURPOSE)
PURPOSE_TO_CARD_PURPOSE: dict[str, str] = {
    TRAINING_PURPOSE: "generative_training",
    KT_POLICY_PURPOSE: "kt_policy_research",
}
#: Effective card classifications admitted per purpose. REFERENCE_OR_RAG_ONLY
#: and EVALUATION_ONLY can never be acquired FOR TRAINING; HOLD / REJECTED
#: are admitted for nothing (raw_zone_download_blockers refuses them first).
PURPOSE_ADMITTED_CLASSIFICATIONS: dict[str, tuple[str, ...]] = {
    TRAINING_PURPOSE: ("TRAINING_CANDIDATE",),
    KT_POLICY_PURPOSE: ("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"),
    REFERENCE_PURPOSE: (
        "TRAINING_CANDIDATE",
        "REFERENCE_OR_RAG_ONLY",
        "KT_POLICY_RESEARCH_CANDIDATE",
    ),
    EVALUATION_PURPOSE: ("EVALUATION_ONLY",),
}
PLAN_APPROVAL_ROLES: tuple[str, ...] = (*RIGHTS_REVIEWER_ROLES, "curriculum", "privacy", "ml-data")

_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


def _parse_instant(value: str) -> datetime | None:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_plan_schema(path: str | Path | None = None) -> dict[str, Any]:
    return json.loads(Path(path or PLAN_SCHEMA_PATH).read_text(encoding="utf-8"))


# ── Digests / signing ────────────────────────────────────────────────


def plan_payload(doc: Mapping[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in doc.items() if k != "signature"}


def plan_digest(doc: Mapping[str, Any]) -> str:
    """The pinned identity CC-23 publishes: digest of the canonical payload."""
    return payload_digest(plan_payload(doc))


def entries_digest(entries: list[Any]) -> str:
    return payload_digest(entries)


def approval_payload(
    plan_id: str, entries_dig: str, approver: str, role: str, at: str, rationale: str
) -> dict[str, Any]:
    return {
        "kind": "acquisition-plan-approval",
        "planId": plan_id,
        "entriesDigest": entries_dig,
        "approver": approver,
        "role": role,
        "approvedAtUtc": at,
        "rationale": rationale,
    }


def make_plan_approval(
    doc: Mapping[str, Any],
    approver: str,
    role: str,
    now_iso: str,
    rationale: str = "Reviewed the entries, budgets and decisions of this plan.",
    keyring: SigningKeyring | None = None,
) -> dict[str, Any]:
    """A SIGNED approval over (planId, entriesDigest). Fails closed without a key."""
    if role not in PLAN_APPROVAL_ROLES:
        raise ValueError(f"unknown approval role {role!r}")
    dig = entries_digest(list(doc.get("entries") or []))
    payload = approval_payload(str(doc.get("planId", "")), dig, approver, role, now_iso, rationale)
    return {
        "approver": approver,
        "role": role,
        "approvedAtUtc": now_iso,
        "entriesDigest": dig,
        "rationale": rationale,
        "signature": sign_document(payload, approver, keyring, now_iso),
    }


def sign_plan(
    doc: Mapping[str, Any],
    signer: str,
    keyring: SigningKeyring | None = None,
    signed_at: str | None = None,
) -> dict[str, Any]:
    """Attach the plan signature (CC-23's final step). Refuses to re-sign."""
    if doc.get("signature") is not None:
        raise ValueError("plan is already signed — refusing to re-sign (edits hide)")
    signed = dict(doc)
    signed["signature"] = sign_document(plan_payload(doc), signer, keyring, signed_at)
    return signed


# ── Structural validation ────────────────────────────────────────────


def validate_plan_document(doc: Any, schema: Mapping[str, Any] | None = None) -> list[str]:
    """Schema issues, then cross-field rules. Every problem at once."""
    if not isinstance(doc, Mapping):
        return ["plan:not-an-object"]
    sch = dict(schema) if schema is not None else load_plan_schema()
    issues = schema_issues(sch, dict(doc), sch)
    if issues:
        return issues
    issued, until = (
        _parse_instant(str(doc["issuedAtUtc"])),
        _parse_instant(str(doc["validUntilUtc"])),
    )
    if issued is None or until is None:
        issues.append("plan:dates-unparseable")
    elif until <= issued:
        issues.append("validUntilUtc:not-after-issuedAtUtc")
    elif (until - issued).days > 180:
        issues.append("validUntilUtc:window-exceeds-180-days")
    budgets = doc["budgets"]
    entries = doc["entries"]
    seen_ids: set[str] = set()
    seen_targets: set[tuple[str, str, str]] = set()
    training_like = False

    for i, entry in enumerate(entries):
        where = f"entries[{i}]"
        eid = str(entry["entryId"])
        if eid in seen_ids:
            issues.append(f"{where}.entryId:duplicate:{eid}")
        seen_ids.add(eid)
        target = (
            str(entry["sourceCardId"]),
            str(entry["sourceCardVersion"]),
            str(entry["purpose"]),
        )
        if target in seen_targets:
            issues.append(
                f"{where}:duplicate-source-version-purpose:{target[0]}@{target[1]}:{target[2]}"
            )
        seen_targets.add(target)
        if entry["purpose"] in TRAINING_LIKE_PURPOSES:
            training_like = True
        eb = entry["budgets"]
        if eb["maxObjectBytes"] > eb["maxBytes"]:
            issues.append(f"{where}.budgets.maxObjectBytes:exceeds-maxBytes")
        if eb["maxBytes"] > budgets["maxTotalBytes"]:
            issues.append(f"{where}.budgets.maxBytes:exceeds-plan-maxTotalBytes")
        if eb["maxDocuments"] > budgets["maxTotalDocuments"]:
            issues.append(f"{where}.budgets.maxDocuments:exceeds-plan-maxTotalDocuments")
        if eb["maxRequests"] > budgets["maxTotalRequests"]:
            issues.append(f"{where}.budgets.maxRequests:exceeds-plan-maxTotalRequests")

        connector = entry["connector"]
        kind = str(connector["kind"])
        if kind not in CONNECTOR_KINDS:
            issues.append(f"{where}.connector.kind:unknown:{kind}")
        else:
            impl = connector_for(kind)
            if str(connector["version"]) != impl.version:
                issues.append(
                    f"{where}.connector.version:not-the-deployed-connector:{connector['version']}!={impl.version}"
                )
            for problem in impl.validate_config(connector["config"]):
                issues.append(f"{where}.connector.{problem}")
        try:
            policy = network_policy_from(entry["network"], eb["maxObjectBytes"], None)
        except ValueError as exc:
            issues.append(f"{where}.network:{exc}")
        else:
            for problem in policy.validate():
                if "fixture" in problem:
                    continue
                issues.append(f"{where}.{problem}")
            issues.extend(_urls_within_policy(entry, policy, where))
        if "archiveBounds" in entry:
            for problem in archive_bounds_from(entry["archiveBounds"]).validate():
                issues.append(f"{where}.{problem}")
        if entry.get("stopConditions", {}).get("maxConsecutiveFailures", 0) > entry.get(
            "stopConditions", {}
        ).get("maxFailures", 0):
            issues.append(f"{where}.stopConditions.maxConsecutiveFailures:exceeds-maxFailures")
    approvals = doc["approvals"]
    approvers: dict[str, set[str]] = {}
    for i, approval in enumerate(approvals):
        approvers.setdefault(str(approval["approver"]), set()).add(str(approval["role"]))
        if "@" in str(approval["approver"]):
            issues.append(f"approvals[{i}].approver:email-forbidden (use an opaque id)")
    rights_approvers = [a for a, roles in approvers.items() if roles & set(RIGHTS_REVIEWER_ROLES)]
    if training_like and len(rights_approvers) < TRAINING_GRANT_REQUIRED_APPROVALS:
        issues.append(
            f"approvals:training-acquisition-needs-{TRAINING_GRANT_REQUIRED_APPROVALS}-distinct-rights-reviewers:{len(rights_approvers)}"
        )
    if not approvals:
        issues.append("approvals:empty")
    return issues


def _urls_within_policy(entry: Mapping[str, Any], policy: NetworkPolicy, where: str) -> list[str]:
    """Every URL the connector would request must already pass the entry's
    own allowlist — a plan cannot name a URL its policy would refuse."""
    from aivo_ml.acquisition.url_policy import UrlRefused, validate_url

    issues: list[str] = []
    config = entry["connector"]["config"]
    urls: list[tuple[str, str]] = []
    if entry["connector"]["kind"] == "http_bulk":
        for obj in config.get("objects") or []:
            if isinstance(obj, Mapping):
                urls.append((f"objects[{obj.get('objectRef')}].url", str(obj.get("url", ""))))
                if obj.get("checksumUrl"):
                    urls.append(
                        (f"objects[{obj.get('objectRef')}].checksumUrl", str(obj["checksumUrl"]))
                    )
                sig = obj.get("signature")
                if isinstance(sig, Mapping) and sig.get("signatureUrl"):
                    urls.append(
                        (
                            f"objects[{obj.get('objectRef')}].signature.signatureUrl",
                            str(sig["signatureUrl"]),
                        )
                    )
    elif entry["connector"]["kind"] == "api_json":
        urls.append(("endpoint", str(config.get("endpoint", ""))))
    if isinstance(entry.get("termsCheck"), Mapping):
        urls.append(("termsCheck.url", str(entry["termsCheck"]["url"])))
    for label, url in urls:
        try:
            validate_url(url, policy)
        except UrlRefused as exc:
            issues.append(f"{where}.connector.config.{label}:refused-by-own-policy:{exc.code}")
    return issues


# ── Typed views ──────────────────────────────────────────────────────


def network_policy_from(
    raw: Mapping[str, Any], max_object_bytes: int, fixture_overrides: FixtureOverrides | None
) -> NetworkPolicy:
    auth_raw = raw.get("auth")
    auth = (
        AuthHeaderSpec(str(auth_raw["headerName"]), str(auth_raw["envVar"])) if auth_raw else None
    )
    kwargs: dict[str, Any] = {
        "allowed_hosts": tuple(str(h).lower() for h in raw["allowedHosts"]),
        "allowed_path_prefixes": tuple(str(p) for p in raw["allowedPathPrefixes"]),
        "allowed_content_types": tuple(str(c).lower() for c in raw["allowedContentTypes"]),
        "allowed_schemes": tuple(str(s).lower() for s in raw["allowedSchemes"]),
        "allowed_methods": tuple(str(m).upper() for m in raw["allowedMethods"]),
        "max_redirects": int(raw["maxRedirects"]),
        "max_object_bytes": int(max_object_bytes),
        "connect_timeout_seconds": float(raw["connectTimeoutSeconds"]),
        "read_timeout_seconds": float(raw["readTimeoutSeconds"]),
        "total_timeout_seconds": float(raw["totalTimeoutSeconds"]),
        "auth": auth,
        "fixture_overrides": fixture_overrides,
    }
    if raw.get("userAgent"):
        kwargs["user_agent"] = str(raw["userAgent"])
    return NetworkPolicy(**kwargs)


def archive_bounds_from(raw: Mapping[str, Any] | None) -> ArchiveBounds:
    if not raw:
        return ArchiveBounds()
    return ArchiveBounds(
        max_decompressed_bytes=int(raw["maxDecompressedBytes"]),
        max_ratio=float(raw["maxRatio"]),
        max_members=int(raw["maxMembers"]),
        max_nesting_depth=int(raw["maxNestingDepth"]),
    )


@dataclass(frozen=True)
class EntryBudgets:
    max_documents: int
    max_bytes: int
    max_object_bytes: int
    max_requests: int
    rate_limit_per_minute: int
    concurrency: int
    max_retries: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "maxDocuments": self.max_documents,
            "maxBytes": self.max_bytes,
            "maxObjectBytes": self.max_object_bytes,
            "maxRequests": self.max_requests,
            "rateLimitPerMinute": self.rate_limit_per_minute,
            "concurrency": self.concurrency,
            "maxRetries": self.max_retries,
        }


@dataclass(frozen=True)
class StopConditions:
    max_failures: int = 0
    max_consecutive_failures: int = 0
    stop_on_checksum_mismatch: bool = True
    stop_on_terms_change: bool = True

    def to_dict(self) -> dict[str, Any]:
        return {
            "maxFailures": self.max_failures,
            "maxConsecutiveFailures": self.max_consecutive_failures,
            "stopOnChecksumMismatch": self.stop_on_checksum_mismatch,
            "stopOnTermsChange": self.stop_on_terms_change,
        }


@dataclass(frozen=True)
class PlanBudgets:
    max_total_bytes: int
    max_total_documents: int
    max_total_requests: int
    spend_max_units: float | None = None
    spend_units_per_request: float = 0.0
    spend_units_per_mebibyte: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "maxTotalBytes": self.max_total_bytes,
            "maxTotalDocuments": self.max_total_documents,
            "maxTotalRequests": self.max_total_requests,
        }
        if self.spend_max_units is not None:
            out["spend"] = {
                "maxUnits": self.spend_max_units,
                "unitsPerRequest": self.spend_units_per_request,
                "unitsPerMebibyte": self.spend_units_per_mebibyte,
            }
        return out


@dataclass(frozen=True)
class PlanEntry:
    entry_id: str
    source_card_id: str
    source_card_version: str
    source_card_digest: str
    licence_snapshot_sha256: str
    robots_snapshot_sha256: str | None
    purpose: str
    model_families: tuple[str, ...]
    authority_id: str
    authority_version: str
    connector_kind: str
    connector_version: str
    connector_config: Mapping[str, Any]
    network: Mapping[str, Any]
    budgets: EntryBudgets
    archive_bounds: ArchiveBounds
    stop_conditions: StopConditions
    terms_check: Mapping[str, Any] | None
    expected_exclusions: tuple[str, ...]
    raw: Mapping[str, Any] = field(default_factory=dict, repr=False, compare=False)

    def network_policy(self, fixture_overrides: FixtureOverrides | None = None) -> NetworkPolicy:
        return network_policy_from(self.network, self.budgets.max_object_bytes, fixture_overrides)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> PlanEntry:
        b = raw["budgets"]
        sc = raw.get("stopConditions") or {}
        return cls(
            entry_id=str(raw["entryId"]),
            source_card_id=str(raw["sourceCardId"]),
            source_card_version=str(raw["sourceCardVersion"]),
            source_card_digest=str(raw["sourceCardDigest"]),
            licence_snapshot_sha256=str(raw["licenceSnapshotSha256"]).lower(),
            robots_snapshot_sha256=(
                str(raw["robotsSnapshotSha256"]).lower()
                if raw.get("robotsSnapshotSha256")
                else None
            ),
            purpose=str(raw["purpose"]),
            model_families=tuple(str(m) for m in raw["modelFamilies"]),
            authority_id=str(raw["authorityId"]),
            authority_version=str(raw["authorityVersion"]),
            connector_kind=str(raw["connector"]["kind"]),
            connector_version=str(raw["connector"]["version"]),
            connector_config=dict(raw["connector"]["config"]),
            network=dict(raw["network"]),
            budgets=EntryBudgets(
                max_documents=int(b["maxDocuments"]),
                max_bytes=int(b["maxBytes"]),
                max_object_bytes=int(b["maxObjectBytes"]),
                max_requests=int(b["maxRequests"]),
                rate_limit_per_minute=int(b["rateLimitPerMinute"]),
                concurrency=int(b["concurrency"]),
                max_retries=int(b["maxRetries"]),
            ),
            archive_bounds=archive_bounds_from(raw.get("archiveBounds")),
            stop_conditions=StopConditions(
                max_failures=int(sc.get("maxFailures", 0)),
                max_consecutive_failures=int(sc.get("maxConsecutiveFailures", 0)),
                stop_on_checksum_mismatch=bool(sc.get("stopOnChecksumMismatch", True)),
                stop_on_terms_change=bool(sc.get("stopOnTermsChange", True)),
            ),
            terms_check=dict(raw["termsCheck"]) if raw.get("termsCheck") else None,
            expected_exclusions=tuple(str(x) for x in raw.get("expectedExclusions") or []),
            raw=dict(raw),
        )


@dataclass(frozen=True)
class AcquisitionPlan:
    plan_id: str
    digest: str
    issued_at: str
    valid_until: str
    issued_by: str
    budgets: PlanBudgets
    entries: tuple[PlanEntry, ...]
    approvers: tuple[str, ...]
    signer: str
    key_version: int

    @classmethod
    def from_document(cls, doc: Mapping[str, Any]) -> AcquisitionPlan:
        """Typed view of a plan that ALREADY passed :func:`verify_plan`."""
        b = doc["budgets"]
        spend = b.get("spend")
        sig = doc.get("signature") or {}
        return cls(
            plan_id=str(doc["planId"]),
            digest=plan_digest(doc),
            issued_at=str(doc["issuedAtUtc"]),
            valid_until=str(doc["validUntilUtc"]),
            issued_by=str(doc["issuedBy"]),
            budgets=PlanBudgets(
                max_total_bytes=int(b["maxTotalBytes"]),
                max_total_documents=int(b["maxTotalDocuments"]),
                max_total_requests=int(b["maxTotalRequests"]),
                spend_max_units=float(spend["maxUnits"]) if spend else None,
                spend_units_per_request=float(spend["unitsPerRequest"]) if spend else 0.0,
                spend_units_per_mebibyte=float(spend["unitsPerMebibyte"]) if spend else 0.0,
            ),
            entries=tuple(PlanEntry.from_dict(e) for e in doc["entries"]),
            approvers=tuple(sorted({str(a["approver"]) for a in doc.get("approvals") or []})),
            signer=str(sig.get("signer", "")),
            key_version=int(sig.get("keyVersion", 0) or 0),
        )


# ── Verification (signature, digest pin, approvals, window) ──────────


def verify_plan(
    doc: Any,
    expected_digest: str | None,
    now_iso: str | None = None,
    keyring: SigningKeyring | None = None,
    schema: Mapping[str, Any] | None = None,
) -> list[str]:
    """Every reason this plan may NOT drive an acquisition. Empty = go.

    ``expected_digest`` is the digest the operator was handed out of band
    (CC-23's evidence); ``None`` is itself a refusal — a plan without a
    pinned digest is a plan nobody vouched for.

    Structural problems never hide a tamper: the pinned-digest and
    signature checks need only the payload, so a document that is BOTH
    invalid and altered after signing reports ``plan-invalid:*`` AND
    ``plan-digest-mismatch`` / ``plan-signature:*`` (the window and
    approval checks, which need well-typed fields, run only on a
    structurally valid plan).
    """
    structural = validate_plan_document(doc, schema)
    issues = [f"plan-invalid:{i}" for i in structural]
    if not isinstance(doc, Mapping):
        return issues
    now = now_iso or _now()
    try:
        digest = plan_digest(doc)
    except (TypeError, ValueError):
        issues.append("plan-digest-uncomputable: payload is not canonical JSON")
        return list(dict.fromkeys(issues))
    if expected_digest is None or not _DIGEST_RE.match(expected_digest):
        issues.append("plan-digest-not-pinned: pass the digest CC-23 published")
    elif digest != expected_digest:
        issues.append(f"plan-digest-mismatch:{digest}!={expected_digest}")
    signature = doc.get("signature")
    if not isinstance(signature, Mapping):
        issues.append("plan-unsigned: an unsigned plan is not a plan")
    else:
        for problem in verify_document_signature(plan_payload(doc), dict(signature), keyring):
            issues.append(f"plan-signature:{problem}")
    if structural:
        return list(dict.fromkeys(issues))
    issued, until, at = (
        _parse_instant(str(doc["issuedAtUtc"])),
        _parse_instant(str(doc["validUntilUtc"])),
        _parse_instant(now),
    )
    if issued is None or until is None or at is None:
        issues.append("plan-window:unparseable")
    else:
        if at < issued:
            issues.append(f"plan-not-yet-valid:{doc['issuedAtUtc']}")
        if at > until:
            issues.append(f"plan-expired:{doc['validUntilUtc']}")
    dig = entries_digest(list(doc["entries"]))
    for i, approval in enumerate(doc["approvals"]):
        where = f"approvals[{i}]"
        if approval["entriesDigest"] != dig:
            issues.append(f"{where}:entries-digest-mismatch (entries changed after approval)")
        payload = approval_payload(
            str(doc["planId"]),
            str(approval["entriesDigest"]),
            str(approval["approver"]),
            str(approval["role"]),
            str(approval["approvedAtUtc"]),
            str(approval.get("rationale", "")),
        )
        for problem in verify_document_signature(payload, dict(approval["signature"]), keyring):
            issues.append(f"{where}.signature:{problem}")
        if approval["signature"].get("signer") != approval["approver"]:
            issues.append(f"{where}.signature.signer:not-the-approver")
    return list(dict.fromkeys(issues))


class PlanRefused(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("acquisition plan refused: " + "; ".join(issues))
        self.issues = issues


def load_verified_plan(
    doc: Any,
    expected_digest: str | None,
    now_iso: str | None = None,
    keyring: SigningKeyring | None = None,
    schema: Mapping[str, Any] | None = None,
) -> AcquisitionPlan:
    issues = verify_plan(doc, expected_digest, now_iso, keyring, schema)
    if issues:
        raise PlanRefused(issues)
    return AcquisitionPlan.from_document(doc)


# ── Source-card gate per entry ───────────────────────────────────────


def entry_card_blockers(
    entry: PlanEntry, ledger: SourceCardLedger, now_iso: str
) -> tuple[list[str], dict[str, Any] | None]:
    """Why this entry may NOT be fetched now, judged against the LIVE ledger.

    Returns (blockers, card). The card is returned even when blocked so the
    exclusion ledger can name what was refused. Empty blockers = fetchable.
    """
    sid, ver = entry.source_card_id, entry.source_card_version
    stored = ledger.current(sid, ver)
    if stored is None:
        return [f"source-card-missing-or-ambiguous:{sid}@{ver}"], None
    card = stored["card"]
    registry = stored["registry"]
    blockers: list[str] = []
    live_digest = card_digest(card)
    if live_digest != entry.source_card_digest:
        blockers.append(
            f"source-card-digest-mismatch:{sid}@{ver}: the plan was approved against another card revision"
        )
    lic = card.get("licence") or {}
    terms = str((lic.get("snapshot") or {}).get("sha256") or "").lower()
    if terms != entry.licence_snapshot_sha256:
        blockers.append(
            f"terms-digest-mismatch:{sid}@{ver}: licence snapshot differs from the one the plan names"
        )
    robots = str((lic.get("robotsOrApiTerms") or {}).get("snapshotSha256") or "").lower()
    if entry.robots_snapshot_sha256 is not None and robots != entry.robots_snapshot_sha256:
        blockers.append(
            f"terms-digest-mismatch:{sid}@{ver}: robots/API terms snapshot differs from the plan"
        )
    if registry.get("state") == "revoked":
        via = registry.get("revokedViaAncestor")
        blockers.append(f"revoked:{sid}@{ver}" + (f":via:{via}" if via else ""))
    ancestors = ledger.ancestors(card)
    for problem in raw_zone_download_blockers(card, now_iso, ancestors, schema=ledger.schema):
        blockers.append(f"raw-zone:{problem}")
    state = derived_state(card, now_iso, live_digest)
    eff = effective_rights(card, ancestors, now_iso)
    cls = eff.get("effectiveClassification") or state.effective_classification
    admitted = PURPOSE_ADMITTED_CLASSIFICATIONS[entry.purpose]
    if cls is None:
        blockers.append(f"no-effective-classification:{sid}@{ver}")
    elif cls not in admitted:
        blockers.append(f"classification-not-admitted-for-purpose:{entry.purpose}:{cls}")
    if entry.purpose in TRAINING_LIKE_PURPOSES:
        for problem in ledger.inclusion_blockers(
            sid,
            ver,
            now_iso,
            purpose=PURPOSE_TO_CARD_PURPOSE[entry.purpose],
            excluded_source_ids=entry.expected_exclusions,
        ):
            blockers.append(f"training-gate:{problem}")
    return list(dict.fromkeys(blockers)), card
