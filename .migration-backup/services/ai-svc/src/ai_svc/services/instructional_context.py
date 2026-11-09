"""Consumer helpers for ``SubjectInstructionalContext`` (four-area Discovery
P04). ai-svc computes NO grade: the TypeScript resolver produces the context;
these helpers only READ it to derive the readability level, routing band and
prompt block, and to build a content-free provenance view for the receipt.

A present context always wins over any top-level ``brain_context.delivery_level``
(which the callers ignore and flag). An absent context keeps the legacy path.
"""
from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from typing import Any

from ai_svc.contracts.instructional_context import (
    compute_fingerprint,
    instructional_context_issues,
    parse_context as _parse_model,
)

logger = logging.getLogger(__name__)


def strict_mode() -> bool:
    """True when AIVO_REQUIRE_INSTRUCTIONAL_CONTEXT=strict — an absent context
    then fails closed (422) instead of falling back to the legacy path."""
    return os.environ.get("AIVO_REQUIRE_INSTRUCTIONAL_CONTEXT", "").strip().lower() == "strict"


@dataclass
class GateContext:
    """The resolved gate/routing levels for one turn, from the instructional
    context when present, else the legacy fallback."""

    ctx: dict[str, Any] | None
    state: str  # 'present' | 'absent' | 'invalid'
    gate_level: str | None
    routing_band: str | None
    ignored_top_level_delivery_level: bool = False
    error: str | None = None


def resolve_for_gate(
    raw: Any,
    *,
    top_level_delivery_level: Any = None,
    legacy_level: str,
) -> GateContext:
    """Resolve the readability-gate level and routing band for a turn. A present
    context wins over any ``top_level_delivery_level`` (which is ignored and
    flagged); an absent context keeps ``legacy_level``; an invalid context (a
    producer bug) is reported so the route can fail closed."""
    try:
        ctx = parse_context(raw)
    except InstructionalContextError as exc:
        logger.warning("instructional_context invalid, ignoring: %s", exc)
        return GateContext(None, "invalid", legacy_level, legacy_level, error=str(exc))
    if ctx is None:
        return GateContext(None, "absent", legacy_level, legacy_level)
    gate = gate_delivery_level(ctx) or legacy_level
    routing = routing_grade_band(ctx) or legacy_level
    delivery = ctx["operational"].get("deliveryBand")
    ignored = top_level_delivery_level is not None and str(top_level_delivery_level) != str(delivery or "")
    return GateContext(ctx, "present", gate, routing, ignored_top_level_delivery_level=ignored)


class InstructionalContextError(ValueError):
    """A present context failed structural or cross-field validation."""


def parse_context(raw: Any) -> dict[str, Any] | None:
    """Validate and return the context dict unchanged (byte-exact, so the
    fingerprint stays valid), or ``None`` when absent. Raises
    ``InstructionalContextError`` when a context is present but invalid — a
    producer bug, never silently dropped."""
    if raw is None:
        return None
    if not isinstance(raw, dict) or not raw:
        raise InstructionalContextError("instructional_context must be a non-empty object")
    try:
        _parse_model(raw)  # structural (shape / enums / types)
    except Exception as exc:  # pydantic.ValidationError
        raise InstructionalContextError(f"structural: {exc}") from exc
    issues = instructional_context_issues(raw)
    if issues:
        codes = ",".join(i["code"] for i in issues)
        raise InstructionalContextError(f"cross-field: {codes}")
    return raw


def verify_fingerprint(ctx: dict[str, Any]) -> bool:
    """True when the context's fingerprint is its own canonical digest."""
    return ctx.get("fingerprint") == compute_fingerprint(ctx)


def gate_delivery_level(ctx: dict[str, Any]) -> str | None:
    """The grade the readability / quality gate targets: the reading-demand
    band (stricter, matching the access plan's reading load) when present, else
    the operational delivery band, else the class objective. Never "12" as a
    silent default."""
    op = ctx["operational"]
    return (
        op.get("readingDemandBand")
        or op.get("deliveryBand")
        or ctx["classObjective"].get("enrolledGrade")
    )


def routing_grade_band(ctx: dict[str, Any]) -> str | None:
    """The grade band routing keys on: the operational delivery band (what the
    lesson is delivered at), else the class objective."""
    return ctx["operational"].get("deliveryBand") or ctx["classObjective"].get("enrolledGrade")


def receipt_view(ctx: dict[str, Any]) -> dict[str, Any]:
    """A content-free provenance view for ``ai_routing_receipts.gates`` — closed
    keys, no learner content, so a receipt proves which context a turn used."""
    op = ctx["operational"]
    return {
        "contractVersion": ctx["contractVersion"],
        "fingerprint": ctx["fingerprint"],
        "governedProfileRevisionId": ctx["governedProfileRevisionId"],
        "subjectCanonical": ctx["subjectCanonical"],
        "deliveryBand": op["deliveryBand"],
        "deliveryBandSource": op["deliveryBandSource"],
        "readingDemandBand": op["readingDemandBand"],
        "academicState": ctx["academic"]["state"],
    }


def _grade_label(band: str | None) -> str:
    if band is None:
        return "not assessed"
    return "Kindergarten" if band == "K" else f"Grade {band}"


def render_prompt_block(ctx: dict[str, Any]) -> str:
    """The system-prompt block. Renders the class objective (never lowered), the
    instructional band and its source, the reading demand, the measured level or
    'not assessed', and the communication / SEL supports. Speech and SEL never
    get a grade."""
    obj = ctx["classObjective"]
    op = ctx["operational"]
    academic = ctx["academic"]
    lines: list[str] = ["## Instructional Context (governed profile)"]

    fw = f", {obj['curriculumFramework']}" if obj.get("curriculumFramework") else ""
    lines.append(
        f"Class objective: {_grade_label(obj.get('targetCurriculumGrade'))}{fw}. "
        "This is the standard to teach — never lower it."
    )

    area = ctx["area"]
    subject = ctx["subjectCanonical"] or ctx["subjectRequested"]
    if area in ("math", "ela"):
        state = academic["state"]
        if state in ("measured", "provisional", "legacy_uncalibrated"):
            note = {
                "measured": "measured",
                "provisional": "provisional (still firming up)",
                "legacy_uncalibrated": "from an earlier uncalibrated record",
            }[state]
            lines.append(
                f"Measured {subject} level ({note}): instructional {_grade_label(academic['instructionalBand'])}, "
                f"independent {_grade_label(academic['independentBand'])}, "
                f"supported {_grade_label(academic['supportedBand'])}."
            )
        else:
            lines.append(
                f"Measured {subject} level: not assessed. Teach at the class objective and "
                "do not infer a grade from other subjects."
            )
    else:
        lines.append(
            f"{subject} is not on the Discovery academic scale — it has no measured grade. "
            "Use the delivery band below for pacing and keep the class objective."
        )

    lines.append(
        f"Deliver at: {_grade_label(op['deliveryBand'])} (source: {op['deliveryBandSource']})."
    )
    if op.get("readingDemandBand"):
        lines.append(
            f"Reading demand: keep all text at or below {_grade_label(op['readingDemandBand'])} "
            "reading level, even when the concept is higher."
        )
    if op.get("languageComplexity"):
        lines.append(f"Language complexity: write at {_grade_label(op['languageComplexity'])} language level.")

    comm = ctx["communication"]
    if comm["state"] != "not_assessed":
        parts = []
        if comm.get("accessMode"):
            parts.append(f"access mode {comm['accessMode']}")
        if comm.get("supports"):
            parts.append("supports: " + "; ".join(comm["supports"]))
        detail = f" ({'; '.join(parts)})" if parts else ""
        lines.append(f"Communication: {comm['state']}{detail}. Access method never implies ability.")

    sel = ctx["sel"]
    if sel["state"] != "not_assessed":
        parts = []
        if sel.get("supports"):
            parts.append("supports: " + "; ".join(sel["supports"]))
        if sel.get("strengths"):
            parts.append("strengths: " + "; ".join(sel["strengths"]))
        detail = f" ({'; '.join(parts)})" if parts else ""
        lines.append(f"SEL: {sel['state']}{detail}. Never assign SEL a grade.")

    return "\n".join(lines)
