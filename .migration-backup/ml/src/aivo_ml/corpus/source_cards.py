"""Training-source cards — the rights record every source, document, item
and embedded asset must carry BEFORE it is downloaded into the governed
raw zone or added to a training manifest (CC-11).

Python restatement of @aivo/curriculum-source-contract
``src/training-source-card.ts``. Parity is pinned three ways:

  * the card is validated against the SAME generated JSON Schema file the
    TypeScript contract emits (``packages/curriculum-source-contract/schemas/
    TrainingSourceCard.schema.json``) — a small fail-closed Draft-7 subset
    evaluator lives here so the gate has no third-party dependency and
    REFUSES a schema keyword it does not implement rather than ignoring it;
  * the closed vocabularies pin SOURCE_CARD_CLASSIFICATIONS_DIGEST;
  * the shared synthetic fixtures under ``ml/tests/fixtures/source-cards/``
    carry ``expected.json`` produced by the TypeScript reference — every
    suggestion, issue list, card digest and evidence digest must match.

Rules made structural here (see docs/aivo-model-program/TRAINING_SOURCE_CARD.md):

  * automation may SUGGEST a classification and raise closed-vocabulary
    issues; it can never decide;
  * decisions are append-only, SIGNED (HMAC keyring from the environment —
    ``AIVO_TRAINING_RECEIPT_KEY_V<N>``, the same keyring training receipts
    and base-model approvals use), attributable, dated and bound to the
    card digest they saw; a TRAINING_CANDIDATE grant needs TWO distinct
    authorized reviewers and never the discoverer/importer;
  * a decision may only NARROW: TRAINING_CANDIDATE is refused while the
    evidence carries any hard blocker or ``unclear`` fact;
  * rights are hierarchical and the NARROWEST applicable licence or
    exclusion wins on every field; a wrapper can never widen an item;
  * ``REFERENCE_OR_RAG_ONLY`` and ``EVALUATION_ONLY`` can never pass the
    training gate;
  * imports are idempotent on (sourceId, version, evidenceDigest); new
    bytes or terms create a new revision that re-opens review.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.receipts import SigningKeyring

# ── Closed vocabularies (twins of vocabulary.ts) ──────────────────────

TRAINING_SOURCE_CARD_CONTRACT_VERSION = "1.0.0"
TRAINING_GRANT_REQUIRED_APPROVALS = 2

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
SOURCE_CARD_LEVELS: tuple[str, ...] = ("collection", "document", "page_or_item", "embedded_asset")
SOURCE_CARD_STATES: tuple[str, ...] = (
    "awaiting_review",
    "pending_second_approval",
    "decided",
    "superseded",
    "revoked",
)
SOURCE_CARD_DECISION_KINDS: tuple[str, ...] = ("classify", "revoke")
RIGHTS_PERMISSION_STATUSES: tuple[str, ...] = ("permitted", "prohibited", "unclear")
RIGHTS_OBLIGATION_STATUSES: tuple[str, ...] = ("required", "not_required", "unclear")
RIGHTS_RESTRICTION_STATUSES: tuple[str, ...] = ("applies", "does_not_apply", "unclear")
DATA_PRESENCE_STATUSES: tuple[str, ...] = ("none", "possible", "present")
RIGHTS_REVIEWER_ROLES: tuple[str, ...] = ("legal-compliance", "platform-admin")
TRAINING_PURPOSES: tuple[str, ...] = ("generative_training", "kt_policy_research")
GATE_PASSING_CLASSIFICATIONS: dict[str, tuple[str, ...]] = {
    "generative_training": ("TRAINING_CANDIDATE",),
    "kt_policy_research": ("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"),
}
CLASSIFICATION_NARROWNESS: tuple[str, ...] = (
    "REJECTED",
    "HOLD_RIGHTS_UNCLEAR",
    "EVALUATION_ONLY",
    "REFERENCE_OR_RAG_ONLY",
    "KT_POLICY_RESEARCH_CANDIDATE",
    "TRAINING_CANDIDATE",
)
NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES: frozenset[str] = frozenset(
    {
        "CC-BY-NC-3.0",
        "CC-BY-NC-4.0",
        "CC-BY-NC-SA-3.0",
        "CC-BY-NC-SA-4.0",
        "CC-BY-ND-4.0",
        "CC-BY-NC-ND-4.0",
    }
)
UNRESOLVED_LICENCE_IDENTIFIERS: frozenset[str] = frozenset(
    {"custom-terms", "rights-not-established", "unknown"}
)

HARD_BLOCKER_ISSUE_CODES: tuple[str, ...] = (
    "evidence.retrieval_missing",
    "evidence.licence_snapshot_missing",
    "evidence.http_not_ok",
    "licence.rights_not_established",
    "licence.identifier_unresolved",
    "licence.model_training_prohibited",
    "licence.noncommercial",
    "licence.no_derivatives",
    "terms.expired",
    "terms.not_yet_effective",
    "privacy.personal_data_present",
    "third_party.unresolved",
    "robots.disallows",
)
UNCLEAR_ISSUE_CODES: tuple[str, ...] = (
    "licence.model_training_unclear",
    "licence.commercial_unclear",
    "licence.redistribution_unclear",
    "licence.ambiguous",
    "licence.trademark_restricted",
    "licence.trademark_unclear",
    "terms.no_effective_from",
    "privacy.child_data_present",
    "privacy.child_data_possible",
    "privacy.personal_data_possible",
    "robots.unclear",
)
_HOLDABLE_ISSUE_CODES: tuple[str, ...] = (
    "licence.rights_not_established",
    "licence.identifier_unresolved",
    "terms.expired",
    "terms.not_yet_effective",
    "evidence.retrieval_missing",
    "evidence.licence_snapshot_missing",
    "evidence.http_not_ok",
    "third_party.unresolved",
)
_CHILD_DATA_CODES: tuple[str, ...] = ("privacy.child_data_present", "privacy.child_data_possible")

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_SOURCE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")

SCHEMA_ENV = "AIVO_SOURCE_CARD_SCHEMA"
SCHEMA_RELATIVE_PATH = Path(
    "packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json"
)


def canonicalize(payload: Any) -> str:
    """Key-order independent compact JSON — byte-identical to the TS
    `canonicalize` (JSON.stringify keeps `null`, so None is kept here)."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()


def classifications_digest() -> str:
    return (
        "sha256:"
        + hashlib.sha256(
            json.dumps(list(SOURCE_CARD_CLASSIFICATIONS), separators=(",", ":")).encode("utf-8")
        ).hexdigest()
    )


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_instant(value: str) -> datetime | None:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


# ── JSON Schema (Draft-7 subset) evaluator — fails closed on unknown keywords ──

_SUPPORTED_KEYWORDS: frozenset[str] = frozenset(
    {
        "$schema",
        "$id",
        "$ref",
        "definitions",
        "type",
        "properties",
        "required",
        "additionalProperties",
        "enum",
        "const",
        "pattern",
        "minLength",
        "maxLength",
        "minimum",
        "maximum",
        "items",
        "minItems",
        "maxItems",
        "format",
        "description",
        "contractVersion",
        "anyOf",
    }
)


class SchemaUnsupported(RuntimeError):
    """The schema uses a keyword this evaluator does not implement — refuse rather than skip."""


def resolve_schema_path() -> Path:
    override = os.environ.get(SCHEMA_ENV)
    if override:
        return Path(override)
    here = Path(__file__).resolve()
    for parent in here.parents:
        candidate = parent / SCHEMA_RELATIVE_PATH
        if candidate.exists():
            return candidate
    return Path.cwd() / SCHEMA_RELATIVE_PATH


def load_card_schema(path: str | Path | None = None) -> dict[str, Any]:
    target = Path(path) if path is not None else resolve_schema_path()
    if not target.exists():
        raise FileNotFoundError(
            f"TrainingSourceCard.schema.json not found at {target}; generate it with "
            "`pnpm --filter @aivo/curriculum-source-contract build && "
            "node scripts/generate-json-schemas.mjs`, or set "
            f"{SCHEMA_ENV}=<path>"
        )
    return json.loads(target.read_text(encoding="utf-8"))


def _js_pattern(pattern: str) -> re.Pattern[str]:
    # zod-to-json-schema emits JS regex source; the subset used here is
    # Python-compatible once escaped forward slashes are unescaped.
    return re.compile(pattern.replace("\\/", "/"))


def _resolve_ref(root: dict[str, Any], ref: str) -> Any:
    if not ref.startswith("#/"):
        raise SchemaUnsupported(f"external $ref not supported: {ref}")
    node: Any = root
    for raw in ref[2:].split("/"):
        key = raw.replace("~1", "/").replace("~0", "~")
        if isinstance(node, list):
            node = node[int(key)]
        else:
            node = node[key]
    return node


def _type_ok(expected: str, value: Any) -> bool:
    if expected == "object":
        return isinstance(value, dict)
    if expected == "array":
        return isinstance(value, list)
    if expected == "string":
        return isinstance(value, str)
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected == "boolean":
        return isinstance(value, bool)
    if expected == "null":
        return value is None
    raise SchemaUnsupported(f"unsupported type: {expected}")


def schema_issues(
    schema: dict[str, Any], value: Any, root: dict[str, Any] | None = None, where: str = "$"
) -> list[str]:
    """Every violation of `schema` by `value`, as `<path>:<reason>`."""
    root = root if root is not None else schema
    unknown = set(schema) - _SUPPORTED_KEYWORDS
    if unknown:
        raise SchemaUnsupported(f"{where}: unsupported schema keyword(s) {sorted(unknown)}")
    if "$ref" in schema:
        return schema_issues(_resolve_ref(root, schema["$ref"]), value, root, where)
    issues: list[str] = []
    if "anyOf" in schema:
        branches = [schema_issues(b, value, root, where) for b in schema["anyOf"]]
        if all(branches):
            issues.append(f"{where}:matches-no-anyOf-branch")
            return issues
    if "type" in schema:
        expected = schema["type"]
        types = expected if isinstance(expected, list) else [expected]
        if not any(_type_ok(t, value) for t in types):
            issues.append(f"{where}:expected-{'|'.join(types)}")
            return issues
    if "const" in schema and value != schema["const"]:
        issues.append(f"{where}:expected-const:{schema['const']!r}")
    if "enum" in schema and value not in schema["enum"]:
        issues.append(
            f"{where}:not-in-enum:{value!r} (allowed: {', '.join(map(str, schema['enum']))})"
        )
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]:
            issues.append(f"{where}:shorter-than-{schema['minLength']}")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            issues.append(f"{where}:longer-than-{schema['maxLength']}")
        if "pattern" in schema and not _js_pattern(schema["pattern"]).search(value):
            issues.append(f"{where}:does-not-match:{schema['pattern']}")
        if schema.get("format") == "uri" and "://" not in value:
            issues.append(f"{where}:not-a-uri")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            issues.append(f"{where}:below-minimum:{schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            issues.append(f"{where}:above-maximum:{schema['maximum']}")
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            issues.append(f"{where}:fewer-than-{schema['minItems']}-items")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            issues.append(f"{where}:more-than-{schema['maxItems']}-items")
        if "items" in schema:
            for i, item in enumerate(value):
                issues.extend(schema_issues(schema["items"], item, root, f"{where}[{i}]"))
    if isinstance(value, dict):
        props = schema.get("properties", {})
        for key in schema.get("required", []):
            if key not in value:
                issues.append(f"{where}.{key}:required")
        for key, sub in props.items():
            if key in value:
                issues.extend(schema_issues(sub, value[key], root, f"{where}.{key}"))
        if schema.get("additionalProperties") is False:
            for key in value:
                if key not in props:
                    issues.append(f"{where}.{key}:unknown-field")
        elif isinstance(schema.get("additionalProperties"), dict):
            for key, inner in value.items():
                if key not in props:
                    issues.extend(
                        schema_issues(schema["additionalProperties"], inner, root, f"{where}.{key}")
                    )
    return issues


def validate_against_schema(
    card: dict[str, Any], schema: dict[str, Any] | None = None
) -> list[str]:
    """Schema-level issues against the shared TrainingSourceCard.schema.json."""
    doc = schema if schema is not None else load_card_schema()
    return schema_issues(doc, card, doc)


# ── Domain validation (mirrors validateTrainingSourceCard) ───────────


def _get(card: dict[str, Any], *path: str) -> Any:
    node: Any = card
    for key in path:
        if not isinstance(node, dict):
            return None
        node = node.get(key)
    return node


def _semantic_issues(card: dict[str, Any]) -> list[str]:
    """Cross-field rules the JSON Schema cannot express (schema.ts drops refinements)."""
    issues: list[str] = []
    if card.get("level") == "collection" and card.get("parentSourceId") is not None:
        issues.append("level:collection-cannot-have-parent")
    if card.get("level") != "collection" and not card.get("assetUrl"):
        issues.append("assetUrl:required")
    if card.get("parentSourceId") == card.get("sourceId"):
        issues.append("parentSourceId:self-reference")
    if card.get("parentVersion") is not None and card.get("parentSourceId") is None:
        issues.append("parentVersion:without-parentSourceId")
    lic = card.get("licence") or {}
    ident = str(lic.get("identifier", ""))
    eff_from, eff_until = lic.get("termsEffectiveFrom"), lic.get("termsEffectiveUntil")
    if eff_from and eff_until and str(eff_until) <= str(eff_from):
        issues.append("licence.termsEffectiveUntil:not-after-effectiveFrom")
    if ident == "commercial-grant" and not str(lic.get("agreementReference") or "").strip():
        issues.append("licence.agreementReference:required-for-commercial-grant")
    if ident in NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES:
        if "-NC" in ident and (
            lic.get("modelTraining") == "permitted" or lic.get("commercialUse") == "permitted"
        ):
            issues.append(
                f"licence:contradiction:{ident}-cannot-permit-commercial-use-or-model-training"
            )
        if "-ND" in ident:
            if lic.get("modelTraining") == "permitted":
                issues.append(f"licence:contradiction:{ident}-cannot-permit-model-training")
            if lic.get("noDerivatives") != "applies":
                issues.append(f"licence:contradiction:{ident}-requires-noDerivatives-applies")
    if ident in UNRESOLVED_LICENCE_IDENTIFIERS and lic.get("modelTraining") == "permitted":
        issues.append(f"licence:contradiction:{ident}-cannot-permit-model-training")
    for who in (_get(card, "review", "reviewer"),):
        if isinstance(who, str) and "@" in who:
            issues.append("review.reviewer:email-forbidden (use an opaque id)")
    for i, event in enumerate(card.get("decisions") or []):
        if not isinstance(event, dict):
            continue
        if event.get("sourceId") != card.get("sourceId"):
            issues.append(f"decisions[{i}].sourceId:does-not-match-card")
        if event.get("version") != card.get("version"):
            issues.append(f"decisions[{i}].version:does-not-match-card")
        if event.get("kind") == "classify" and event.get("classification") is None:
            issues.append(f"decisions[{i}].classification:required-for-classify")
        if event.get("kind") == "revoke" and event.get("classification") is not None:
            issues.append(f"decisions[{i}].classification:forbidden-on-revoke")
        if "@" in str(event.get("decidedBy", "")):
            issues.append(f"decisions[{i}].decidedBy:email-forbidden")
    for i, ref in enumerate(
        (
            _get(card, "retrievalEvidence", "evidenceObjectRef", "uri"),
            _get(card, "licence", "snapshot", "evidenceObjectRef", "uri"),
        )
    ):
        if isinstance(ref, str) and ref.startswith("data:"):
            label = "retrievalEvidence" if i == 0 else "licence.snapshot"
            issues.append(f"{label}.evidenceObjectRef.uri:bytes-forbidden")
    return issues


def validate_card(card: dict[str, Any], schema: dict[str, Any] | None = None) -> list[str]:
    """Every problem with a card document: schema issues first, then cross-field rules."""
    if not isinstance(card, dict):
        return ["card:not-an-object"]
    issues = validate_against_schema(card, schema)
    issues.extend(_semantic_issues(card))
    return issues


# ── Digests ──────────────────────────────────────────────────────────


def card_digest(card: dict[str, Any]) -> str:
    """sha256 of the FACTS (everything but `review` and `decisions`)."""
    facts = {k: v for k, v in card.items() if k not in ("review", "decisions")}
    return digest_of(facts)


def evidence_digest(card: dict[str, Any]) -> str:
    """Idempotent-import key component: bytes + terms identity."""
    lic = card.get("licence") or {}
    return digest_of(
        {
            "contentSha256": _get(card, "retrievalEvidence", "contentSha256"),
            "licenceSnapshotSha256": _get(lic, "snapshot", "sha256"),
            "robotsSnapshotSha256": _get(lic, "robotsOrApiTerms", "snapshotSha256"),
            "termsEffectiveFrom": lic.get("termsEffectiveFrom"),
            "termsEffectiveUntil": lic.get("termsEffectiveUntil"),
            "licenceIdentifier": lic.get("identifier"),
        }
    )


# ── Automation: issues + suggestion (mirrors cardIssues/suggestClassification) ──


def card_issues(card: dict[str, Any], now_iso: str) -> list[str]:
    out: set[str] = set()
    lic = card.get("licence") or {}
    ev = card.get("retrievalEvidence") or {}
    if not _SHA256_RE.match(str(ev.get("contentSha256", ""))):
        out.add("evidence.retrieval_missing")
    else:
        status = ev.get("httpStatus", 0)
        if not isinstance(status, int) or status < 200 or status >= 300:
            out.add("evidence.http_not_ok")
    if not _SHA256_RE.match(str(_get(lic, "snapshot", "sha256") or "")):
        out.add("evidence.licence_snapshot_missing")
    if not lic:
        return sorted(out)
    ident = str(lic.get("identifier", ""))
    if ident == "rights-not-established":
        out.add("licence.rights_not_established")
    elif ident in UNRESOLVED_LICENCE_IDENTIFIERS:
        out.add("licence.identifier_unresolved")
    if ident in NONCOMMERCIAL_OR_NODERIVATIVES_LICENCES:
        if "-NC" in ident:
            out.add("licence.noncommercial")
        if "-ND" in ident:
            out.add("licence.no_derivatives")
    mt, cu, rd = lic.get("modelTraining"), lic.get("commercialUse"), lic.get("redistribution")
    if mt == "prohibited":
        out.add("licence.model_training_prohibited")
    if mt == "unclear":
        out.add("licence.model_training_unclear")
    if cu == "prohibited":
        out.add("licence.noncommercial")
    if cu == "unclear":
        out.add("licence.commercial_unclear")
    if rd == "prohibited":
        out.add("licence.redistribution_prohibited")
    if rd == "unclear":
        out.add("licence.redistribution_unclear")
    if lic.get("noDerivatives") == "applies":
        out.add("licence.no_derivatives")
    if lic.get("shareAlike") == "applies":
        out.add("licence.share_alike")
    tm = lic.get("trademarkRestrictions")
    if tm == "applies":
        out.add("licence.trademark_restricted")
    if tm == "unclear":
        out.add("licence.trademark_unclear")
    if lic.get("attribution") == "required":
        out.add("licence.attribution_required")
    if "unclear" in (lic.get("noDerivatives"), lic.get("shareAlike"), lic.get("attribution")):
        out.add("licence.ambiguous")
    today = now_iso[:10]
    eff_from = lic.get("termsEffectiveFrom")
    if eff_from is None:
        out.add("terms.no_effective_from")
    elif today < str(eff_from):
        out.add("terms.not_yet_effective")
    eff_until = lic.get("termsEffectiveUntil")
    if eff_until is not None and today > str(eff_until):
        out.add("terms.expired")
    robots = _get(lic, "robotsOrApiTerms", "status")
    if robots == "applies":
        out.add("robots.disallows")
    if robots == "unclear":
        out.add("robots.unclear")
    priv = card.get("privacy") or {}
    if priv.get("childData") == "present":
        out.add("privacy.child_data_present")
    if priv.get("childData") == "possible":
        out.add("privacy.child_data_possible")
    if priv.get("personalData") == "present":
        out.add("privacy.personal_data_present")
    if priv.get("personalData") == "possible":
        out.add("privacy.personal_data_possible")
    for x in card.get("thirdPartyExclusions") or []:
        out.add(
            "third_party.unresolved" if x.get("status") == "unresolved" else "third_party.excluded"
        )
    return sorted(out)


def suggest_classification(card: dict[str, Any], now_iso: str) -> str:
    """Automation's SUGGESTION — never a decision (see the TS twin)."""
    issues = set(card_issues(card, now_iso))
    if any(c in issues and c not in _HOLDABLE_ISSUE_CODES for c in HARD_BLOCKER_ISSUE_CODES):
        return "REJECTED"
    if any(c in issues for c in _HOLDABLE_ISSUE_CODES):
        return "HOLD_RIGHTS_UNCLEAR"
    if any(c in issues for c in UNCLEAR_ISSUE_CODES):
        return "HOLD_RIGHTS_UNCLEAR"
    return "TRAINING_CANDIDATE"


# ── Decision events: signing, verification, state ────────────────────


def decision_payload(event: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in event.items() if k != "signature"}


def sign_decision(
    event: dict[str, Any], keyring: SigningKeyring | None = None, signed_at: str | None = None
) -> dict[str, Any]:
    """Attach a sign_document block. FAILS CLOSED without a keyring."""
    if event.get("signature") is not None:
        raise ValueError("decision event is already signed — refusing to re-sign (edits hide)")
    signed = dict(event)
    signed["signature"] = sign_document(
        decision_payload(event), str(event.get("decidedBy", "")), keyring, signed_at
    )
    return signed


def verify_decision(event: dict[str, Any], keyring: SigningKeyring | None = None) -> list[str]:
    """Every problem with a decision event, signature included."""
    issues: list[str] = []
    if not isinstance(event, dict):
        return ["decision:not-an-object"]
    if event.get("kind") not in SOURCE_CARD_DECISION_KINDS:
        issues.append(f"decision.kind:unknown:{event.get('kind')!r}")
    if (
        event.get("kind") == "classify"
        and event.get("classification") not in SOURCE_CARD_CLASSIFICATIONS
    ):
        issues.append(f"decision.classification:unknown:{event.get('classification')!r}")
    if not _DIGEST_RE.match(str(event.get("cardDigest", ""))):
        issues.append("decision.cardDigest:invalid-digest")
    for key in ("decidedBy", "decidedByRole", "rationale", "eventId"):
        if not str(event.get(key) or "").strip():
            issues.append(f"decision.{key}:required")
    if not _RFC3339_RE.match(str(event.get("decidedAtUtc", ""))):
        issues.append("decision.decidedAtUtc:invalid-rfc3339")
    signature = event.get("signature")
    if not isinstance(signature, dict):
        issues.append("decision.signature:required (an unsigned decision is not a decision)")
        return issues
    issues.extend(
        f"decision.signature:{i}"
        for i in verify_document_signature(decision_payload(event), signature, keyring)
    )
    return issues


def _effective(event: dict[str, Any], digest: str | None, now_iso: str | None) -> bool:
    if digest is not None and event.get("cardDigest") != digest:
        return False
    exp = event.get("expiresAtUtc")
    if now_iso is not None and exp is not None:
        exp_dt, now_dt = _parse_instant(str(exp)), _parse_instant(now_iso)
        if exp_dt is None or now_dt is None or now_dt > exp_dt:
            return False
    return True


@dataclass
class DerivedState:
    state: str
    effective_classification: str | None
    training_eligible: bool
    approvers: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)


def derived_state(
    card: dict[str, Any], now_iso: str | None = None, digest: str | None = None
) -> DerivedState:
    """Registry state from the append-only events (mirrors derivedCardState)."""
    notes: list[str] = []
    decisions = [d for d in (card.get("decisions") or []) if isinstance(d, dict)]
    if any(d.get("kind") == "revoke" for d in decisions):
        return DerivedState("revoked", None, False, [], ["revoked"])
    classify: list[dict[str, Any]] = []
    for d in decisions:
        if d.get("kind") != "classify" or d.get("classification") is None:
            continue
        if not _effective(d, digest, now_iso):
            notes.append(f"decision-not-effective:{d.get('eventId')}")
            continue
        classify.append(d)
    classify.sort(key=lambda d: str(d.get("decidedAtUtc", "")))
    if not classify:
        return DerivedState("awaiting_review", None, False, [], notes)
    latest = classify[-1]
    classification = str(latest["classification"])
    if classification != "TRAINING_CANDIDATE":
        return DerivedState("decided", classification, False, [], notes)
    last_other = -1
    for i, d in enumerate(classify):
        if d.get("classification") != "TRAINING_CANDIDATE":
            last_other = i
    run = classify[last_other + 1 :]
    approvers: list[str] = []
    for d in run:
        if d.get("decidedByRole") in RIGHTS_REVIEWER_ROLES and d.get("decidedBy") not in approvers:
            approvers.append(str(d.get("decidedBy")))
    if len(approvers) >= TRAINING_GRANT_REQUIRED_APPROVALS:
        return DerivedState("decided", "TRAINING_CANDIDATE", True, approvers, notes)
    notes.append(
        f"training-grant-needs-{TRAINING_GRANT_REQUIRED_APPROVALS}-distinct-authorized-approvals:{len(approvers)}"
    )
    return DerivedState("pending_second_approval", None, False, approvers, notes)


# ── Hierarchy: narrowest wins ────────────────────────────────────────

_PERMISSION_RANK = {"prohibited": 0, "unclear": 1, "permitted": 2}
_OBLIGATION_RANK = {"required": 0, "unclear": 1, "not_required": 2}
_RESTRICTION_RANK = {"applies": 0, "unclear": 1, "does_not_apply": 2}
_PRESENCE_RANK = {"present": 0, "possible": 1, "none": 2}


def _narrowest(rank: dict[str, int], values: list[str]) -> str:
    return min(values, key=lambda v: rank.get(str(v), -1))


def effective_rights(
    card: dict[str, Any], ancestors: list[dict[str, Any]], now_iso: str | None = None
) -> dict[str, Any]:
    chain = [card, *ancestors]
    licences = [c.get("licence") or {} for c in chain]
    priv = [c.get("privacy") or {} for c in chain]
    states = [derived_state(c, now_iso) for c in chain]
    undecided = any(s.effective_classification is None for s in states)
    eff_cls: str | None = None
    if not undecided:
        eff_cls = min(
            (s.effective_classification for s in states if s.effective_classification),
            key=CLASSIFICATION_NARROWNESS.index,
        )
    return {
        "commercialUse": _narrowest(
            _PERMISSION_RANK, [str(item.get("commercialUse")) for item in licences]
        ),
        "modelTraining": _narrowest(
            _PERMISSION_RANK, [str(item.get("modelTraining")) for item in licences]
        ),
        "redistribution": _narrowest(
            _PERMISSION_RANK, [str(item.get("redistribution")) for item in licences]
        ),
        "attribution": _narrowest(
            _OBLIGATION_RANK, [str(item.get("attribution")) for item in licences]
        ),
        "shareAlike": _narrowest(
            _RESTRICTION_RANK, [str(item.get("shareAlike")) for item in licences]
        ),
        "noDerivatives": _narrowest(
            _RESTRICTION_RANK, [str(item.get("noDerivatives")) for item in licences]
        ),
        "trademarkRestrictions": _narrowest(
            _RESTRICTION_RANK, [str(item.get("trademarkRestrictions")) for item in licences]
        ),
        "robotsOrApiTerms": _narrowest(
            _RESTRICTION_RANK, [str(_get(item, "robotsOrApiTerms", "status")) for item in licences]
        ),
        "childData": _narrowest(_PRESENCE_RANK, [str(p.get("childData")) for p in priv]),
        "personalData": _narrowest(_PRESENCE_RANK, [str(p.get("personalData")) for p in priv]),
        "unresolvedThirdParty": [
            c["sourceId"]
            for c in chain
            if any(x.get("status") == "unresolved" for x in c.get("thirdPartyExclusions") or [])
        ],
        "revoked": any(s.state == "revoked" for s in states),
        "effectiveClassification": eff_cls,
        "chain": [c.get("sourceId") for c in chain],
    }


# ── Gates ────────────────────────────────────────────────────────────


def hierarchy_blockers(card: dict[str, Any], ancestors: list[dict[str, Any]] | None) -> list[str]:
    """Why the card's declared hierarchy is NOT resolved (mirrors hierarchyBlockers).

    A card naming a parent must be evaluated against that parent (nearest
    ancestor first), at the declared edition when one is named. Without it
    "narrowest applicable licence wins" cannot be evaluated, so the hierarchy
    is a blocker for the training gate AND for every grant-like decision. An
    unresolved or ambiguous parent is reported as missing: fail closed."""
    parent_id = card.get("parentSourceId")
    if parent_id is None:
        return []
    parent = ancestors[0] if ancestors else None
    if parent is None or parent.get("sourceId") != parent_id:
        return [f"hierarchy:parent-missing:{parent_id}"]
    wanted = card.get("parentVersion")
    if wanted is not None and parent.get("version") != wanted:
        return [f"hierarchy:parent-version-mismatch:{parent_id}@{wanted}"]
    return []


def training_inclusion_blockers(
    card: dict[str, Any],
    now_iso: str,
    purpose: str = "generative_training",
    ancestors: list[dict[str, Any]] | None = None,
    descendants: list[dict[str, Any]] | None = None,
    excluded_source_ids: list[str] | tuple[str, ...] | None = None,
    schema: dict[str, Any] | None = None,
) -> list[str]:
    """Why this card may NOT enter a training manifest / the raw zone now.

    Empty ⇒ eligible for `purpose`. A collection cannot launder an
    ineligible item: every known descendant must pass or be EXPLICITLY
    excluded by id.
    """
    if purpose not in TRAINING_PURPOSES:
        return [f"purpose:unknown:{purpose}"]
    blockers: list[str] = []
    structural = validate_card(card, schema)
    if structural:
        return [f"card-invalid:{i}" for i in structural]
    ancestors = ancestors or []
    blockers.extend(hierarchy_blockers(card, ancestors))
    for member in [card, *ancestors]:
        who = "self" if member is card else f"ancestor:{member.get('sourceId')}"
        state = derived_state(member, now_iso)
        if state.state == "revoked":
            blockers.append(f"{who}:revoked")
        elif state.state == "awaiting_review":
            blockers.append(f"{who}:no-decision")
        elif state.state == "pending_second_approval":
            blockers.append(f"{who}:pending-second-approval")
        elif (
            state.effective_classification is not None
            and state.effective_classification not in GATE_PASSING_CLASSIFICATIONS[purpose]
        ):
            blockers.append(
                f"{who}:classification-never-passes-training-gate:{state.effective_classification}"
            )
        for code in card_issues(member, now_iso):
            if code in HARD_BLOCKER_ISSUE_CODES:
                blockers.append(f"{who}:{code}")
    eff = effective_rights(card, ancestors, now_iso)
    if eff["modelTraining"] != "permitted":
        blockers.append(f"effective:model-training-{eff['modelTraining']}")
    if eff["commercialUse"] != "permitted":
        blockers.append(f"effective:commercial-use-{eff['commercialUse']}")
    if eff["noDerivatives"] != "does_not_apply":
        blockers.append(f"effective:no-derivatives-{eff['noDerivatives']}")
    if eff["personalData"] != "none":
        blockers.append(f"effective:personal-data-{eff['personalData']}")
    if purpose == "generative_training" and eff["childData"] != "none":
        blockers.append(f"effective:child-data-{eff['childData']}")
    if eff["trademarkRestrictions"] == "unclear":
        blockers.append("effective:trademark-unclear")
    if eff["robotsOrApiTerms"] != "does_not_apply":
        blockers.append(f"effective:robots-or-api-terms-{eff['robotsOrApiTerms']}")
    for sid in eff["unresolvedThirdParty"]:
        blockers.append(f"effective:third-party-unresolved:{sid}")
    excluded = set(excluded_source_ids or ())
    for child in descendants or []:
        if child.get("sourceId") in excluded:
            continue
        child_blockers = training_inclusion_blockers(
            child, now_iso, purpose, ancestors=[card, *ancestors], schema=schema
        )
        if child_blockers:
            blockers.append(
                f"descendant-ineligible-not-excluded:{child.get('sourceId')}:{child_blockers[0]}"
            )
    return list(dict.fromkeys(blockers))


def raw_zone_download_blockers(
    card: dict[str, Any],
    now_iso: str,
    ancestors: list[dict[str, Any]] | None = None,
    schema: dict[str, Any] | None = None,
) -> list[str]:
    """A source cannot be DOWNLOADED into the governed raw zone without a
    complete card and a policy decision that permits retrieval for some
    governed purpose. Downloading is broader than training: a decided
    REFERENCE_OR_RAG_ONLY / EVALUATION_ONLY / KT research card may be
    fetched into the raw zone; HOLD / REJECTED / undecided / revoked and
    robots/API-forbidden sources may not."""
    blockers: list[str] = []
    structural = validate_card(card, schema)
    if structural:
        return [f"card-invalid:{i}" for i in structural]
    for member in [card, *(ancestors or [])]:
        who = "self" if member is card else f"ancestor:{member.get('sourceId')}"
        state = derived_state(member, now_iso)
        if state.state == "revoked":
            blockers.append(f"{who}:revoked")
        elif state.state in ("awaiting_review", "pending_second_approval"):
            blockers.append(f"{who}:no-policy-decision:{state.state}")
        elif state.effective_classification in ("HOLD_RIGHTS_UNCLEAR", "REJECTED"):
            blockers.append(
                f"{who}:classification-forbids-download:{state.effective_classification}"
            )
        codes = set(card_issues(member, now_iso))
        for code in (
            "robots.disallows",
            "evidence.retrieval_missing",
            "evidence.licence_snapshot_missing",
        ):
            if code in codes:
                blockers.append(f"{who}:{code}")
    return list(dict.fromkeys(blockers))


def decision_blockers(
    card: dict[str, Any],
    classification: str,
    decided_by: str,
    decided_by_role: str,
    card_digest_seen: str,
    now_iso: str,
    conflicted_actors: list[str] | tuple[str, ...] | None = None,
    ancestors: list[dict[str, Any]] | None = None,
) -> list[str]:
    """Why a proposed classify decision must be REFUSED (mirrors decisionBlockers).

    A decision may only narrow: a grant-like classification is refused while
    the evidence carries any hard blocker or ``unclear`` fact, or while the
    card's declared parent is unresolved; narrowing decisions never need the
    parent."""
    blockers: list[str] = []
    current = card_digest(card)
    if classification not in SOURCE_CARD_CLASSIFICATIONS:
        blockers.append(f"classification:unknown:{classification}")
    if card_digest_seen != current:
        blockers.append("card-digest-seen-mismatch")
    conflicted = {str(_get(card, "automation", "discoveredBy")), *(conflicted_actors or ())}
    if decided_by in conflicted:
        blockers.append("self-approval-refused:discoverer-or-importer-cannot-decide")
    grant_like = classification in ("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE")
    if grant_like and decided_by_role not in RIGHTS_REVIEWER_ROLES:
        blockers.append(f"role-not-authorized-for-training-grant:{decided_by_role}")
    derived = derived_state(card, now_iso, current)
    if derived.state == "revoked":
        blockers.append("card-revoked")
    if grant_like:
        # A grant needs the whole chain: a card naming a parent nobody has
        # resolved (never imported, ambiguous, wrong edition) cannot be granted.
        blockers.extend(hierarchy_blockers(card, ancestors))
        for code in card_issues(card, now_iso):
            if classification == "KT_POLICY_RESEARCH_CANDIDATE" and code in _CHILD_DATA_CODES:
                continue
            if code in HARD_BLOCKER_ISSUE_CODES or code in UNCLEAR_ISSUE_CODES:
                blockers.append(f"decision-contradicts-evidence:{code}")
        eff = effective_rights(card, ancestors or [])
        if eff["revoked"]:
            blockers.append("ancestor-revoked")
        if eff["modelTraining"] != "permitted":
            blockers.append(f"effective:model-training-{eff['modelTraining']}")
        if eff["commercialUse"] != "permitted":
            blockers.append(f"effective:commercial-use-{eff['commercialUse']}")
        if eff["noDerivatives"] != "does_not_apply":
            blockers.append(f"effective:no-derivatives-{eff['noDerivatives']}")
        if decided_by in derived.approvers:
            blockers.append("duplicate-approver:second-approval-must-differ")
    return list(dict.fromkeys(blockers))


class DecisionRefused(ValueError):
    def __init__(self, issues: list[str]):
        super().__init__("decision refused: " + "; ".join(issues))
        self.issues = issues


def make_decision(
    card: dict[str, Any],
    kind: str,
    decided_by: str,
    decided_by_role: str,
    rationale: str,
    now_iso: str,
    classification: str | None = None,
    expires_at_utc: str | None = None,
    conflicted_actors: list[str] | tuple[str, ...] | None = None,
    ancestors: list[dict[str, Any]] | None = None,
    keyring: SigningKeyring | None = None,
) -> dict[str, Any]:
    """Build, gate and SIGN one decision event. Fails closed on any blocker
    and without a signing key. Returns the signed event; the caller appends
    it to the card (append-only) or the registry."""
    issues: list[str] = []
    if kind not in SOURCE_CARD_DECISION_KINDS:
        issues.append(f"kind:unknown:{kind}")
    if not rationale.strip():
        issues.append("rationale:required")
    if not decided_by.strip():
        issues.append("decidedBy:required")
    digest = card_digest(card)
    if kind == "classify":
        if classification is None:
            issues.append("classification:required-for-classify")
        else:
            issues.extend(
                decision_blockers(
                    card,
                    classification,
                    decided_by,
                    decided_by_role,
                    digest,
                    now_iso,
                    conflicted_actors,
                    ancestors,
                )
            )
    elif classification is not None:
        issues.append("classification:forbidden-on-revoke")
    if issues:
        raise DecisionRefused(issues)
    event: dict[str, Any] = {
        "eventId": f"scd-{uuid.uuid4().hex}",
        "kind": kind,
        "sourceId": card["sourceId"],
        "version": card["version"],
        "cardDigest": digest,
        "decidedBy": decided_by,
        "decidedByRole": decided_by_role,
        "decidedAtUtc": now_iso,
        "rationale": rationale,
    }
    if classification is not None:
        event["classification"] = classification
    if expires_at_utc is not None:
        event["expiresAtUtc"] = expires_at_utc
    try:
        return sign_decision(event, keyring)
    except SigningRequired as exc:
        raise DecisionRefused([f"signing-unavailable:{exc}"]) from None


# ── Offline registry (import/export; idempotent) ─────────────────────


@dataclass
class ImportOutcome:
    source_id: str
    version: str
    evidence_digest: str
    outcome: str  # created | duplicate | superseded-previous | rejected
    issues: list[str] = field(default_factory=list)
    revision: int = 0
    superseded_evidence_digest: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "sourceId": self.source_id,
            "version": self.version,
            "evidenceDigest": self.evidence_digest,
            "outcome": self.outcome,
            "issues": list(self.issues),
            "revision": self.revision,
            "supersededEvidenceDigest": self.superseded_evidence_digest,
        }


@dataclass
class SourceCardLedger:
    """Offline registry of card revisions keyed by (sourceId, version, evidenceDigest).

    The DB registry (model-serving-svc, migration 0250) applies exactly the
    same rules; this ledger is what the offline CLI and the release gates
    consume.
    """

    revisions: dict[tuple[str, str, str], dict[str, Any]] = field(default_factory=dict)
    schema: dict[str, Any] | None = None

    # -- lookups --------------------------------------------------------

    def current(self, source_id: str, version: str | None = None) -> dict[str, Any] | None:
        """The non-superseded revision for (sourceId[, version]); None when absent or ambiguous."""
        candidates = [
            r
            for (sid, ver, _d), r in self.revisions.items()
            if sid == source_id
            and (version is None or ver == version)
            and r["registry"]["state"] != "superseded"
        ]
        if len(candidates) != 1:
            return None
        return candidates[0]

    def ancestors(self, card: dict[str, Any]) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        seen: set[str] = set()
        node = card
        while node.get("parentSourceId") is not None and node["parentSourceId"] not in seen:
            seen.add(node["parentSourceId"])
            parent = self.current(node["parentSourceId"], node.get("parentVersion"))
            if parent is None:
                break
            out.append(parent["card"])
            node = parent["card"]
        return out

    def descendants(self, source_id: str, version: str | None = None) -> list[dict[str, Any]]:
        """Current cards under (sourceId[, version]), EDITION-EXACT: a child
        that names `parentVersion` belongs to that edition only; a child with
        no `parentVersion` is claimed by every edition (conservative). With
        `version=None` every edition's descendants are returned."""
        out: list[dict[str, Any]] = []
        frontier: list[tuple[str, str | None]] = [(source_id, version)]
        seen: set[tuple[str, str]] = set()
        while frontier:
            current_id, current_version = frontier.pop()
            for (sid, ver, _d), r in self.revisions.items():
                card = r["card"]
                if card.get("parentSourceId") != current_id or (sid, ver) in seen:
                    continue
                if r["registry"]["state"] == "superseded":
                    continue
                declared = card.get("parentVersion")
                if (
                    current_version is not None
                    and declared is not None
                    and declared != current_version
                ):
                    continue
                seen.add((sid, ver))
                out.append(card)
                frontier.append((sid, ver))
        return out

    # -- import (idempotent) ------------------------------------------

    def import_card(self, card: dict[str, Any], imported_by: str, now_iso: str) -> ImportOutcome:
        issues = validate_card(card, self.schema)
        if issues:
            return ImportOutcome(
                str(card.get("sourceId", "?")) if isinstance(card, dict) else "?",
                str(card.get("version", "?")) if isinstance(card, dict) else "?",
                "",
                "rejected",
                issues,
            )
        sid, ver = card["sourceId"], card["version"]
        evd = evidence_digest(card)
        key = (sid, ver, evd)
        if key in self.revisions:
            # Idempotent: same source, same version, same evidence ⇒ no new row,
            # no re-opened review, no changed decisions.
            existing = self.revisions[key]
            return ImportOutcome(
                sid, ver, evd, "duplicate", revision=existing["registry"]["revision"]
            )
        previous = [
            r
            for (s, v, _d), r in self.revisions.items()
            if s == sid and v == ver and r["registry"]["state"] != "superseded"
        ]
        revision = 1 + max(
            (
                r["registry"]["revision"]
                for (s, v, _d), r in self.revisions.items()
                if s == sid and v == ver
            ),
            default=0,
        )
        superseded: str | None = None
        for prev in previous:
            # New bytes or new terms: the earlier revision is superseded and
            # review re-opens on the new one. Decisions never carry over —
            # they are bound to the old card digest.
            prev["registry"]["state"] = "superseded"
            prev["registry"]["supersededAtUtc"] = now_iso
            superseded = prev["registry"]["evidenceDigest"]
        stored = {
            "card": json.loads(json.dumps(card)),
            "registry": {
                "sourceId": sid,
                "version": ver,
                "revision": revision,
                "evidenceDigest": evd,
                "cardDigest": card_digest(card),
                "state": "awaiting_review",
                "classification": None,
                "trainingEligible": False,
                "importedBy": imported_by,
                "importedAtUtc": now_iso,
                "discoveredBy": _get(card, "automation", "discoveredBy"),
            },
        }
        self._refresh(stored, now_iso)
        self.revisions[key] = stored
        return ImportOutcome(
            sid,
            ver,
            evd,
            "superseded-previous" if superseded else "created",
            revision=revision,
            superseded_evidence_digest=superseded,
        )

    def _refresh(self, stored: dict[str, Any], now_iso: str) -> None:
        if stored["registry"]["state"] == "superseded":
            return
        if stored["registry"]["state"] == "revoked":
            # Sticky: a revocation that reached this card through an ancestor
            # leaves no event of its own, and the card's own events can never
            # re-derive it back to decided.
            stored["registry"]["classification"] = None
            stored["registry"]["trainingEligible"] = False
            return
        d = derived_state(stored["card"], now_iso, stored["registry"]["cardDigest"])
        stored["registry"]["state"] = d.state
        stored["registry"]["classification"] = d.effective_classification
        stored["registry"]["trainingEligible"] = d.training_eligible
        stored["registry"]["approvers"] = list(d.approvers)

    # -- decisions ------------------------------------------------------

    def decide(
        self,
        source_id: str,
        version: str,
        decided_by: str,
        decided_by_role: str,
        rationale: str,
        now_iso: str,
        classification: str | None = None,
        kind: str = "classify",
        expires_at_utc: str | None = None,
        keyring: SigningKeyring | None = None,
    ) -> dict[str, Any]:
        stored = self.current(source_id, version)
        if stored is None:
            raise DecisionRefused([f"card-not-current:{source_id}@{version}"])
        if stored["registry"]["state"] == "revoked":
            # Terminal for the revision — including a revocation inherited
            # from an ancestor, which leaves no revoke event on this card.
            issues = ["card-revoked"]
            via = stored["registry"].get("revokedViaAncestor")
            if via:
                issues.append(f"revoked-via-ancestor:{via}")
            raise DecisionRefused(issues)
        card = stored["card"]
        event = make_decision(
            card,
            kind,
            decided_by,
            decided_by_role,
            rationale,
            now_iso,
            classification=classification,
            expires_at_utc=expires_at_utc,
            conflicted_actors=[str(stored["registry"]["importedBy"])],
            ancestors=self.ancestors(card),
            keyring=keyring,
        )
        card.setdefault("decisions", []).append(event)
        self._refresh(stored, now_iso)
        if kind == "revoke":
            # Revocation reaches every descendant OF THIS EDITION: narrowest
            # wins, and an ancestor's exclusion is an exclusion of everything
            # under it — but another edition of the same source id, and the
            # cards under it, are unaffected (exact edition/version semantics).
            for child in self.descendants(source_id, version):
                for (s, v, _d), r in self.revisions.items():
                    if (
                        s == child["sourceId"]
                        and v == child["version"]
                        and r["registry"]["state"] not in ("superseded", "revoked")
                    ):
                        r["registry"]["state"] = "revoked"
                        r["registry"]["classification"] = None
                        r["registry"]["trainingEligible"] = False
                        r["registry"]["revokedViaAncestor"] = f"{source_id}@{version}"
        return event

    # -- gates ----------------------------------------------------------

    def inclusion_blockers(
        self,
        source_id: str,
        version: str | None,
        now_iso: str,
        purpose: str = "generative_training",
        excluded_source_ids: list[str] | tuple[str, ...] | None = None,
    ) -> list[str]:
        stored = self.current(source_id, version)
        if stored is None:
            return [f"source-card-missing-or-ambiguous:{source_id}@{version or '*'}"]
        if stored["registry"]["state"] == "revoked":
            return [f"self:revoked:{stored['registry'].get('revokedViaAncestor') or source_id}"]
        card = stored["card"]
        return training_inclusion_blockers(
            card,
            now_iso,
            purpose,
            ancestors=self.ancestors(card),
            descendants=self.descendants(source_id, card["version"]),
            excluded_source_ids=excluded_source_ids,
            schema=self.schema,
        )

    # -- persistence ----------------------------------------------------

    def to_dict(self) -> dict[str, Any]:
        rows = [self.revisions[k] for k in sorted(self.revisions)]
        return {
            "registryVersion": TRAINING_SOURCE_CARD_CONTRACT_VERSION,
            "classificationsDigest": SOURCE_CARD_CLASSIFICATIONS_DIGEST,
            "revisions": rows,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(
        cls, raw: dict[str, Any], schema: dict[str, Any] | None = None
    ) -> SourceCardLedger:
        ledger = cls(schema=schema)
        if raw.get("classificationsDigest") not in (None, SOURCE_CARD_CLASSIFICATIONS_DIGEST):
            raise ValueError("registry was written against a different classification vocabulary")
        for row in raw.get("revisions", []):
            reg = row["registry"]
            ledger.revisions[(reg["sourceId"], reg["version"], reg["evidenceDigest"])] = row
        return ledger

    def save(self, path: str | Path) -> None:
        Path(path).write_text(
            json.dumps(self.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

    @classmethod
    def load(cls, path: str | Path, schema: dict[str, Any] | None = None) -> SourceCardLedger:
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")), schema)

    def export_cards(self, out_dir: str | Path) -> list[Path]:
        """Write every CURRENT revision as <sourceId>@<version>.json (decisions included)."""
        target = Path(out_dir)
        target.mkdir(parents=True, exist_ok=True)
        written: list[Path] = []
        for key in sorted(self.revisions):
            row = self.revisions[key]
            if row["registry"]["state"] == "superseded":
                continue
            name = f"{row['registry']['sourceId']}@{row['registry']['version']}".replace("/", "_")
            path = target / f"{name}.json"
            path.write_text(json.dumps(row["card"], indent=2) + "\n", encoding="utf-8")
            written.append(path)
        return written


def load_cards_from_path(path: str | Path) -> list[tuple[Path, Any]]:
    """Every *.json under a file or directory (sorted), parsed or an error marker."""
    root = Path(path)
    files = (
        [root]
        if root.is_file()
        else sorted(p for p in root.rglob("*.json") if p.name != "expected.json")
    )
    out: list[tuple[Path, Any]] = []
    for file in files:
        try:
            out.append((file, json.loads(file.read_text(encoding="utf-8"))))
        except json.JSONDecodeError as exc:
            out.append(
                (file, {"__unparseable__": f"{exc.msg} at line {exc.lineno} col {exc.colno}"})
            )
    return out
