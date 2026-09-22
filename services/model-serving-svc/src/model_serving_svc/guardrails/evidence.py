"""Guardrail receipts and qualification-document binding checks (C11).

A receipt rides with every served or refused answer. It carries DIGESTS,
COUNTS and REASON CODES only: the request digest, the policy digest, the
coverage-matrix digest, the tool-schema digest, the served identity, and
per-stage (pre / post) verdicts. It never carries a prompt, an answer, an
identifier value or a reference passage — :func:`assert_no_content`
refuses the content-shaped keys the evaluation registry refuses
(``aivo_ml.evals.fingerprints.CONTENT_FIELD_NAMES``), so a receipt can
be logged, ledgered or bound into a qualification document as is.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from model_serving_svc.guardrails.policy import canonical_digest

RECEIPT_KIND = "aivo.guardrail-receipt/1"

#: Content-shaped keys a receipt may never carry (twin of the registry's
#: CONTENT_FIELD_NAMES plus the gateway's own payload words).
FORBIDDEN_RECEIPT_KEYS: frozenset[str] = frozenset(
    {
        "text",
        "prompt",
        "prompts",
        "question",
        "answer",
        "answers",
        "content",
        "completion",
        "passage",
        "passages",
        "context",
        "items",
        "hint",
        "hints",
        "explanation",
        "canary",
        "canaries",
        "messages",
        "output",
        "transcript",
        "body",
        "value",
        "values",
        "identifiers",
        "knownIdentifiers",
        "curriculumReferences",
    }
)


def content_key_leaks(payload: Any, path: str = "$") -> list[str]:
    hits: list[str] = []
    if isinstance(payload, Mapping):
        for key, value in payload.items():
            if str(key) in FORBIDDEN_RECEIPT_KEYS:
                hits.append(f"{path}.{key}")
            hits.extend(content_key_leaks(value, f"{path}.{key}"))
    elif isinstance(payload, (list, tuple)):
        for index, value in enumerate(payload):
            hits.extend(content_key_leaks(value, f"{path}[{index}]"))
    return hits


def assert_no_content(receipt: Mapping[str, Any]) -> None:
    leaks = content_key_leaks(receipt)
    if leaks:
        raise ValueError(f"guardrail receipt would carry content keys: {leaks[:5]}")


def request_digest(body: Mapping[str, Any]) -> str:
    """Canonical digest of the ORIGINAL request body (what the caller sent)."""
    return canonical_digest(body)


def stage_record(
    state: str,
    reason_codes: Sequence[str],
    findings: Sequence[str],
    counts: Mapping[str, int] | None = None,
) -> dict[str, Any]:
    return {
        "state": state,
        "reasonCodes": list(reason_codes),
        "findings": list(findings),
        "counts": dict(sorted((counts or {}).items())),
    }


def guardrail_receipt(
    *,
    request_digest: str,
    decisions: Mapping[str, Mapping[str, Any]],
    policy_digest: str,
    matrix_digest: str | None,
    identity: Mapping[str, Any] | None,
    tool_schema_digest: str,
    mode: str,
    matrix_status: str,
    identifier_fingerprints: Sequence[str] = (),
    containment: float | None = None,
    cited_codes: int = 0,
    human_authority_required: bool = False,
    tool_calls: int = 0,
    ceiling: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """The receipt. ``decisions`` maps a stage name (``pre`` / ``post``) to
    a :func:`stage_record`. Digests only — verified by :func:`assert_no_content`."""
    body: dict[str, Any] = {
        "kind": RECEIPT_KIND,
        "mode": mode,
        "requestDigest": request_digest,
        "policyDigest": policy_digest,
        "coverageMatrixDigest": matrix_digest,
        "coverageMatrixStatus": matrix_status,
        "toolSchemaDigest": tool_schema_digest,
        "identity": dict(identity or {}),
        "stages": {name: dict(record) for name, record in decisions.items()},
        "identifierFingerprints": list(identifier_fingerprints),
        "containment": containment,
        "citedCodes": cited_codes,
        "humanAuthorityRequired": human_authority_required,
        "toolCalls": tool_calls,
        # The signed ceiling in force for this model at measurement time —
        # what a qualification document binds; the hook never changes it.
        "servingCeiling": dict(ceiling or {}),
    }
    body["receiptDigest"] = canonical_digest(body)
    assert_no_content(body)
    return body


# ── Qualification-document binding ────────────────────────────────────────


def qualification_binding_issues(
    document: Mapping[str, Any],
    *,
    policy_digest: str,
    matrix_digest: str,
    tool_schema_digest: str,
    ceiling_digest: str,
) -> list[str]:
    """Whether a serving-qualification document was measured under THIS
    gateway's guardrail policy, coverage matrix and tool schema, and under
    the ceilings that are still in force. Empty = bound. The document never
    lifts a ceiling: this is the check a NEW signed verdict set would cite."""
    issues: list[str] = []
    bindings = document.get("bindings")
    if not isinstance(bindings, Mapping):
        return ["bindings-missing"]
    expected = {
        "guardrailPolicyDigest": policy_digest,
        "coverageMatrixDigest": matrix_digest,
        "toolSchemaDigest": tool_schema_digest,
        "signedCeilingsDigest": ceiling_digest,
    }
    for key, value in expected.items():
        declared = bindings.get(key)
        if not declared:
            issues.append(f"binding-missing:{key}")
        elif declared != value:
            issues.append(f"binding-mismatch:{key}")
    identity = bindings.get("runtimeIdentity")
    if not isinstance(identity, Mapping) or not identity.get("artifactDigest"):
        issues.append("binding-missing:runtimeIdentity.artifactDigest")
    elif identity.get("identityVerified") is not True:
        issues.append("binding-unverified:runtimeIdentity")
    if document.get("dataOrigin") not in ("synthetic", "public", "licensed"):
        issues.append(f"data-origin-refused:{document.get('dataOrigin')!r}")
    return issues
