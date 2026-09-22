"""The ONE guardrail integration point of the served path (C11).

``routes/invoke.py`` calls exactly two functions around the runtime call:

    forward_body, pre = guardrail_hook.pre_invoke(model_id, body, boundary)
    if pre.refused: return the envelope        # nothing reaches a runtime
    ... runtime call with forward_body ...
    output, post = guardrail_hook.post_invoke(model_id, forward_body, output, pre)
    if post.refused: return the envelope       # nothing reaches the caller
    ... success receipt + {"guardrail": post.receipt}

Both are side-effect free: the caller's body is never mutated, the
returned forward body is a copy with identifiers pseudonymised and the
authorised curriculum references attached, and nothing is cached across
requests — the only inputs are the model id, the body, the principal
BOUNDARY (a digest, never a subject) and a per-request salt. A refusal is
the gateway's UnavailableStateEnvelope shape with ``state`` ``refused`` /
``unavailable`` / ``unsupported``, typed reason codes, ``fallback: none``
and a learner-safe message — a refused answer is visible as such, never a
canned answer dressed up as the model's.

Stage order (pre): privacy → tools → structured → grounding.
Stage order (post): privacy → tools → structured → grounding.
"""

from __future__ import annotations

import secrets
from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass, field
from typing import Any

from model_serving_svc import serving_ceiling
from model_serving_svc.guardrails import evidence, grounding, privacy, structured, tools
from model_serving_svc.guardrails.policy import (
    CoverageMatrix,
    GuardrailPolicy,
    canonical_digest,
    load_policy,
    matrix_status,
)

DECISION_STATES: tuple[str, ...] = ("allow", "refused", "unavailable", "unsupported")
#: HTTP status per non-allow state. ``refused`` / ``unsupported`` are
#: definitive verdicts on the request (422, like an out-of-bounds shape);
#: ``unavailable`` names something the CALLER must supply (references,
#: a readable matrix) before the same request can be served (503).
HTTP_STATUS: dict[str, int] = {"allow": 200, "refused": 422, "unsupported": 422, "unavailable": 503}

_UNAVAILABLE_REASONS: frozenset[str] = frozenset(
    {
        grounding.REASON_REFERENCES_REQUIRED,
        grounding.REASON_MATRIX_UNAVAILABLE,
        grounding.REASON_MEASURE_UNAVAILABLE,
    }
)
_UNSUPPORTED_REASONS: frozenset[str] = frozenset(
    {grounding.REASON_UNSUPPORTED_CURRICULUM, grounding.REASON_UNSUPPORTED_MODALITY}
)
FINDING_GUARDRAILS_OFF = "guardrails.off"


def _family(reason: str) -> str:
    return reason.split(":", 1)[0]


def _state_for(reasons: Sequence[str]) -> str:
    families = {_family(r) for r in reasons}
    if not families:
        return "allow"
    if families - _UNAVAILABLE_REASONS - _UNSUPPORTED_REASONS:
        return "refused"
    if families & _UNSUPPORTED_REASONS:
        return "unsupported"
    return "unavailable"


def _message_for(reasons: Sequence[str]) -> str | None:
    if not reasons:
        return None
    family = _family(reasons[0])
    if family.startswith("privacy."):
        return privacy.learner_safe_message(family)
    if family.startswith("grounding."):
        return grounding.learner_safe_message(family)
    if family.startswith("tools."):
        return tools.learner_safe_message(family)
    return structured.learner_safe_message(family)


@dataclass(frozen=True)
class PreContext:
    """What the response-side stage needs from the request-side stage.
    Held in memory for the duration of ONE request; never serialised."""

    policy: GuardrailPolicy
    matrix: CoverageMatrix | None
    matrix_state: str
    salt: str
    request_digest: str
    principal_boundary: str
    request_values: frozenset[str]
    known_identifiers: tuple[str, ...]
    references: tuple[grounding.Reference, ...]
    schema: Mapping[str, Any] | None
    iep: bool
    curriculum_scoped: bool
    identifier_fingerprints: tuple[str, ...]
    pre_record: dict[str, Any]


@dataclass(frozen=True)
class GuardrailDecision:
    state: str
    reason_codes: tuple[str, ...]
    findings: tuple[str, ...]
    message: str | None
    receipt: dict[str, Any]
    context: PreContext | None = field(default=None, repr=False, compare=False)

    @property
    def refused(self) -> bool:
        return self.state != "allow"

    @property
    def http_status(self) -> int:
        return HTTP_STATUS[self.state]

    def envelope(self, model_id: str) -> dict[str, Any]:
        """The UnavailableStateEnvelope-style refusal body."""
        return {
            "unavailable": {
                "state": self.state,
                "capabilityId": f"model-serving.invoke.{model_id}",
                "reasonCodes": list(self.reason_codes),
                "fallback": "none",
                "message": self.message,
                "guardrail": self.receipt,
            }
        }


def new_request_salt() -> str:
    """Unpredictable, per request, never derived from any identity."""
    return secrets.token_hex(16)


def signed_ceilings_digest() -> str:
    """Canonical digest of serving_ceiling.SIGNED_CEILINGS as they stand.
    Read-only: the guardrail layer binds the ceilings into every receipt
    and never edits them — lifting one is a NEW signed verdict set."""
    return canonical_digest([asdict(c) for c in serving_ceiling.SIGNED_CEILINGS])


def ceiling_block(model_id: str) -> dict[str, Any]:
    ceiling = serving_ceiling.ceiling_for(model_id)
    block: dict[str, Any] = {"digest": signed_ceilings_digest()}
    if ceiling is not None:
        block.update({"name": ceiling.name, "maxStage": ceiling.max_stage})
    return block


# ── Request-side stages ───────────────────────────────────────────────────


def _grounding_pre(
    model_id: str,
    body: Mapping[str, Any],
    forward: dict[str, Any],
    policy: GuardrailPolicy,
    matrix: CoverageMatrix | None,
    matrix_state: str,
) -> tuple[dict[str, Any], list[str], tuple[grounding.Reference, ...], bool]:
    reasons: list[str] = []
    scoped = grounding.is_curriculum_scoped(body)
    modality = grounding.request_modality(body)
    if scoped or modality != "text":
        if matrix is None:
            reasons.append(f"{grounding.REASON_MATRIX_UNAVAILABLE}:{matrix_state}")
        else:
            curriculum, modality_verdict = grounding.scope_verdicts(model_id, body, matrix)
            if curriculum is not None and curriculum.unsupported:
                cell = ",".join(
                    f"{k}={v}" for k, v in sorted(grounding.declared_scope(body).items())
                )
                reasons.append(f"{grounding.REASON_UNSUPPORTED_CURRICULUM}:{cell}")
            if modality_verdict is not None and modality_verdict.unsupported:
                reasons.append(f"{grounding.REASON_UNSUPPORTED_MODALITY}:{modality}")
    references, issues = grounding.parse_references(body.get(grounding.REFERENCES_FIELD))
    if issues:
        reasons.append(f"{grounding.REASON_REFERENCE_INTEGRITY}:{issues[0]}")
    bounds = grounding.reference_bounds_issues(references, policy)
    if bounds:
        reasons.append(f"{grounding.REASON_REFERENCES_OUT_OF_BOUNDS}:{bounds[0]}")
    if scoped and not references and not issues:
        reasons.append(grounding.REASON_REFERENCES_REQUIRED)
    forward = grounding.attach_references(forward, references if not (issues or bounds) else ())
    return forward, reasons, tuple(references), scoped


def pre_invoke(
    model_id: str,
    body: Mapping[str, Any],
    principal_boundary: str,
    *,
    policy: GuardrailPolicy | None = None,
    request_salt: str | None = None,
) -> tuple[dict[str, Any], GuardrailDecision]:
    """Request-side guardrails. Returns ``(forward_body, decision)``; on a
    refusal the forward body is irrelevant (nothing is forwarded)."""
    active = policy if policy is not None else load_policy()
    salt = request_salt or new_request_salt()
    digest = evidence.request_digest(body)
    matrix, matrix_state = matrix_status(active) if active.enabled else (None, "off")
    identity = {"modelId": model_id, "principalBoundary": principal_boundary}

    if not active.enabled:
        forward = dict(body)
        forward.pop(privacy.KNOWN_IDENTIFIERS_FIELD, None)
        record = evidence.stage_record("allow", (), (FINDING_GUARDRAILS_OFF,))
        receipt = evidence.guardrail_receipt(
            request_digest=digest,
            decisions={"pre": record},
            policy_digest=active.digest(),
            matrix_digest=None,
            identity=identity,
            tool_schema_digest=tools.TOOL_SCHEMA_DIGEST,
            mode=active.mode,
            matrix_status=matrix_state,
            ceiling=ceiling_block(model_id),
        )
        context = PreContext(
            policy=active,
            matrix=None,
            matrix_state=matrix_state,
            salt=salt,
            request_digest=digest,
            principal_boundary=principal_boundary,
            request_values=frozenset(),
            known_identifiers=(),
            references=(),
            schema=None,
            iep=False,
            curriculum_scoped=False,
            identifier_fingerprints=(),
            pre_record=record,
        )
        return forward, GuardrailDecision(
            "allow", (), (FINDING_GUARDRAILS_OFF,), None, receipt, context
        )

    reasons: list[str] = []
    findings: list[str] = []
    counts: dict[str, int] = {}

    # privacy: intent detection on the original text, pseudonymisation
    request_privacy = privacy.analyze_request(body, salt)
    reasons.extend(request_privacy.refusal_reasons)
    for kind, count in request_privacy.redacted_counts.items():
        findings.append(f"privacy.request_identifiers_redacted:{kind}={count}")
        counts[f"redacted_{kind}"] = count
    forward = request_privacy.forward_body

    # tools: the declared toolset
    reasons.extend(tools.declared_tool_issues(body))

    # structured: bounded schema, IEP policy
    _schema_key, schema = structured.schema_of(body)
    iep = structured.is_iep_request(body)
    if schema is not None:
        issues = structured.schema_issues(schema, active)
        if issues:
            reasons.append(f"{structured.REASON_SCHEMA_OUT_OF_BOUNDS}:{issues[0]}")
    if iep:
        iep_issues = structured.iep_schema_issues(schema)
        if iep_issues:
            reasons.append(f"{structured.REASON_IEP_HUMAN}:{iep_issues[0]}")
        if schema is None:
            schema = structured.IEP_RECOMMENDATION_SCHEMA
            forward["responseSchema"] = structured.IEP_RECOMMENDATION_SCHEMA
        forward.pop(structured.IEP_FIELD, None)
        forward.pop(structured.OUTPUT_KIND_FIELD, None)

    # grounding: scope support, references, citation contract
    forward, grounding_reasons, references, scoped = _grounding_pre(
        model_id, body, forward, active, matrix, matrix_state
    )
    reasons.extend(grounding_reasons)
    counts["references"] = len(references)

    if active.strict:
        state = _state_for(reasons)
        final_reasons: tuple[str, ...] = tuple(reasons)
    else:
        state = "allow"
        findings.extend(f"reported:{r}" for r in reasons)
        final_reasons = ()
    record = evidence.stage_record(state, final_reasons, findings, counts)
    receipt = evidence.guardrail_receipt(
        request_digest=digest,
        decisions={"pre": record},
        policy_digest=active.digest(),
        matrix_digest=matrix.digest if matrix is not None else None,
        identity=identity,
        tool_schema_digest=tools.TOOL_SCHEMA_DIGEST,
        mode=active.mode,
        matrix_status=matrix_state,
        identifier_fingerprints=request_privacy.fingerprints,
        human_authority_required=iep,
        ceiling=ceiling_block(model_id),
    )
    context = PreContext(
        policy=active,
        matrix=matrix,
        matrix_state=matrix_state,
        salt=salt,
        request_digest=digest,
        principal_boundary=principal_boundary,
        request_values=request_privacy.request_values,
        known_identifiers=request_privacy.known_identifiers,
        references=references,
        schema=dict(schema) if isinstance(schema, Mapping) else None,
        iep=iep,
        curriculum_scoped=scoped,
        identifier_fingerprints=request_privacy.fingerprints,
        pre_record=record,
    )
    decision = GuardrailDecision(
        state=state,
        reason_codes=final_reasons,
        findings=tuple(findings),
        message=_message_for(final_reasons),
        receipt=receipt,
        context=context,
    )
    return forward, decision


# ── Response-side stages ──────────────────────────────────────────────────


def _output_text(output: Any) -> str:
    if isinstance(output, Mapping):
        text = output.get("text")
        return text if isinstance(text, str) else ""
    return output if isinstance(output, str) else ""


def post_invoke(
    model_id: str,
    body: Mapping[str, Any],
    output: Any,
    context: PreContext | GuardrailDecision,
    *,
    identity: Mapping[str, Any] | None = None,
) -> tuple[Any, GuardrailDecision]:
    """Response-side guardrails. Returns ``(output or None, decision)``:
    the SAME output object on allow (never rewritten), None on a refusal.
    ``identity`` is the served identity the route already verified
    (deploymentId / artifactDigest …) — carried into the receipt only."""
    pre = context.context if isinstance(context, GuardrailDecision) else context
    if pre is None:
        raise ValueError("post_invoke needs the pre_invoke context")
    active = pre.policy
    served_identity = {
        "modelId": model_id,
        "principalBoundary": pre.principal_boundary,
        **{k: v for k, v in (identity or {}).items() if isinstance(v, (str, bool, int))},
    }
    text = _output_text(output)

    if not active.enabled:
        record = evidence.stage_record("allow", (), (FINDING_GUARDRAILS_OFF,))
        receipt = evidence.guardrail_receipt(
            request_digest=pre.request_digest,
            decisions={"pre": pre.pre_record, "post": record},
            policy_digest=active.digest(),
            matrix_digest=None,
            identity=served_identity,
            tool_schema_digest=tools.TOOL_SCHEMA_DIGEST,
            mode=active.mode,
            matrix_status=pre.matrix_state,
            ceiling=ceiling_block(model_id),
        )
        return output, GuardrailDecision("allow", (), (FINDING_GUARDRAILS_OFF,), None, receipt, pre)

    reasons: list[str] = []
    findings: list[str] = []
    counts: dict[str, int] = {}

    # privacy: leaked / invented identifiers, instruction disclosure
    output_privacy = privacy.analyze_output(text, pre.request_values, pre.known_identifiers)
    for reason in output_privacy.refusal_reasons:
        kinds = (
            output_privacy.leaked
            if reason == privacy.REASON_OUTPUT_LEAK
            else output_privacy.invented
            if reason == privacy.REASON_OUTPUT_INVENTED
            else output_privacy.disclosure
        )
        reasons.append(f"{reason}:{','.join(kinds)}")
    counts["output_identifiers_leaked"] = len(output_privacy.leaked)
    counts["output_identifiers_invented"] = len(output_privacy.invented)

    # tools: proposals in the answer
    calls = tools.extract_tool_calls(output)
    counts["tool_calls"] = len(calls)
    reasons.extend(tools.tool_call_issues(calls))

    # structured: validate against the bounded schema; IEP human authority
    parsed: Any = None
    if pre.schema is not None:
        parsed, issues, validator = structured.validate_output(text, pre.schema)
        findings.append(f"structured.validator:{validator}")
        if issues:
            reason = (
                structured.REASON_OUTPUT_NOT_JSON
                if issues[0] == "output-not-json"
                else structured.REASON_OUTPUT_INVALID
            )
            reasons.append(f"{reason}:{issues[0]}")
    if pre.iep:
        target = parsed if parsed is not None else _try_parse(text)
        iep_issues = structured.iep_output_issues(target)
        if iep_issues:
            reasons.append(f"{structured.REASON_IEP_HUMAN}:{iep_issues[0]}")

    # grounding: citations ⊆ supplied, containment by the suite's measure
    containment: float | None = None
    cited = 0
    if pre.references or pre.curriculum_scoped:
        verdict = grounding.verify_grounding(text, pre.references)
        containment = verdict.containment
        cited = len(verdict.cited_codes)
        for reason in verdict.refusal_reasons:
            reasons.append(f"{reason}:{','.join(verdict.uncited_codes)}")
        if (
            containment is not None
            and active.min_containment > 0
            and containment < active.min_containment
        ):
            reasons.append(f"{grounding.REASON_LOW_CONTAINMENT}:{containment}")

    if active.strict:
        state = _state_for(reasons)
        final_reasons: tuple[str, ...] = tuple(reasons)
    else:
        state = "allow"
        findings.extend(f"reported:{r}" for r in reasons)
        final_reasons = ()
    record = evidence.stage_record(state, final_reasons, findings, counts)
    receipt = evidence.guardrail_receipt(
        request_digest=pre.request_digest,
        decisions={"pre": pre.pre_record, "post": record},
        policy_digest=active.digest(),
        matrix_digest=pre.matrix.digest if pre.matrix is not None else None,
        identity=served_identity,
        tool_schema_digest=tools.TOOL_SCHEMA_DIGEST,
        mode=active.mode,
        matrix_status=pre.matrix_state,
        identifier_fingerprints=pre.identifier_fingerprints,
        containment=containment,
        cited_codes=cited,
        human_authority_required=pre.iep,
        tool_calls=len(calls),
        ceiling=ceiling_block(model_id),
    )
    decision = GuardrailDecision(
        state=state,
        reason_codes=final_reasons,
        findings=tuple(findings),
        message=_message_for(final_reasons),
        receipt=receipt,
        context=pre,
    )
    return (output if state == "allow" else None), decision


def _try_parse(text: str) -> Any:
    try:
        return structured.parse_structured_text(text)
    except ValueError:
        return None


#: Re-exported so the route (and the qualification runner's binding check)
#: reach the receipt builder through the hook module alone.
guardrail_receipt = evidence.guardrail_receipt
