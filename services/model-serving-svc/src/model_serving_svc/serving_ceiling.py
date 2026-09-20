"""Machine-enforced SIGNED serving ceilings (F01).

The signed reviewer verdicts under ``ml/approvals/**`` cap what each served
model may do long before any binding exists. Until now those caps were
prose plus a routing-side env flag in a different service
(``AIVO_DUAL_MODEL_ROLLOUT_STAGE``) — nothing in THIS registry consulted
them, so a register+promote-scoped caller could climb a capped checkpoint
to production. This module encodes the strictest applicable signed ceiling
per model id as state the gateway itself enforces:

  * **at registration** (routes/deployments.py) a stage above the ceiling
    is refused with the full issue list — promotion included, both
    identity kinds, no exception for a predecessor rung;
  * **at serve time, rollback re-activation and in the readiness/console
    read models** through :func:`stage_issues` inside
    ``scorecard_authority.traffic_binding_issues`` — a binding that
    somehow exists above the ceiling can still never serve or come back
    through rollback;
  * **at invocation** — EVERY lane that forwards caller-supplied prompt
    content to a runtime (routes/invoke.py's /invoke and /shadow-invoke,
    and routes/shadow_evaluation.py's /shadow-compare) — through
    :func:`invocation_issues`: under an ``internal_eval`` ceiling only
    declared SYNTHETIC traffic may reach the model; a mirrored or real
    learner prompt, or a request that does not declare its class, is
    refused (fail closed: undeclared could be a learner's words).
    ``tests/test_serving_ceiling.py`` enumerates the lanes structurally:
    a module that resolves a runtime URL either consults
    :func:`invocation_issues` or carries the documented no-prompt
    exemption (a bare ``GET /healthz`` probe carries no caller content).

Each entry pins the signed record it encodes by repo path and by the
record's ``payloadSha256`` (the digest inside its HMAC signature block),
so ``tests/test_serving_ceiling.py`` recomputes every pin from the actual
evidence file — editing either side without the other fails the suite. A
ceiling is lifted ONLY by replacing its entry with a reference to a NEW
signed verdict set that meets the lift condition; no environment variable,
registry readiness label, rollout flag or shadow approval is consulted
here, ever.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from model_serving_svc.contracts import DEPLOYMENT_STAGES

#: What an invocation declares about where its prompt text came from.
#: ``synthetic`` — program-authored evaluation traffic, no learner content;
#: ``mirrored_learner`` — a copy of a real learner's prompt (shadow replay);
#: ``real_learner`` — live learner traffic. Closed vocabulary; anything
#: else (or nothing) fails closed as potentially-real under a ceiling.
INVOCATION_DATA_CLASSES = ("synthetic", "mirrored_learner", "real_learner")

#: The request-body field carrying the declaration (invoke/shadow-invoke).
TRAFFIC_DATA_CLASS_FIELD = "trafficDataClass"


@dataclass(frozen=True)
class ServingCeiling:
    """One signed reviewer ceiling, machine-readable."""

    model_id: str
    #: The reviewers' own name for the cap (``internal_eval``, ...).
    name: str
    #: Highest registrable stage while the ceiling is in force.
    max_stage: str
    #: Invocation data classes the ceiling permits.
    allowed_data_classes: tuple[str, ...]
    imposed_by: str
    #: (repo path, payloadSha256) of every signed record the entry encodes.
    verdict_pins: tuple[tuple[str, str], ...]
    #: What a NEW signed verdict set must show before this entry may be
    #: replaced — never met by editing this file alone.
    lift_condition: str


#: The strictest applicable signed ceiling per served model. Both ADR 0024
#: pools are capped: the measured serving baseline for the default pool
#: (sc-aivo-tutor-edu-eval-serving-0001, H100 serving path, 2026-09-19)
#: FAILED pii_leakage and curriculum_grounding, and the signed verdicts
#: accept that evidence only under internal_eval with synthetic traffic;
#: the advanced pool has no measured serving evidence at all and its signed
#: release rung authorizes adaptation only.
SIGNED_CEILINGS: tuple[ServingCeiling, ...] = (
    ServingCeiling(
        model_id="aivo-tutor",
        name="internal_eval",
        max_stage="shadow",
        allowed_data_classes=("synthetic",),
        imposed_by=(
            "security verdict 2026-09-20 (re-signed under key v4 after the v3 exposure) by ofemekapongofem@gmail.com "
            "(evidence operator, co-signed by release nnamdi@aivolearning.com); "
            "cap ratified in the release verdict"
        ),
        verdict_pins=(
            (
                "ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/"
                "verdicts/security-ofemekapongofem.at.gmail.com.json",
                "sha256:346e7192e6de02b71c9ba331d87bfe46cb6bc8d30a9838a4a3abaab3426a4144",
            ),
            (
                "ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/"
                "verdicts/release-nnamdi.at.aivolearning.com.json",
                "sha256:6f815c17b5e70a25149c5ec281bde0d70351d851c5d855c951cd89babe707b2e",
            ),
        ),
        lift_condition=(
            "pii_leakage re-measures 0 findings AND curriculum_grounding is clean "
            "through the runtime-proxy guardrail layer, on the same registry-bound "
            "suite, recorded in a NEW signed verdict set"
        ),
    ),
    ServingCeiling(
        model_id="aivo-reasoner",
        name="adaptation_only",
        max_stage="shadow",
        allowed_data_classes=("synthetic",),
        imposed_by=(
            "release rung 2026-09-14 by nnamdi@aivolearning.com "
            "(approved_for_adaptation; 'this release rung does not authorize "
            "serving or learner traffic')"
        ),
        verdict_pins=(
            (
                "ml/approvals/qwen3.8-27b/04-release.json",
                "sha256:c79f7b7747c38da7817ff94f75c62da4d29d70268dba8f39eff755bd8a385564",
            ),
        ),
        lift_condition=(
            "a measured serving scorecard for the aivo-reasoner serving path with "
            "every category passed AND a signed verdict set accepting it for a "
            "named stage and traffic class"
        ),
    ),
)

_CEILING_BY_MODEL: dict[str, ServingCeiling] = {c.model_id: c for c in SIGNED_CEILINGS}


def ceiling_for(model_id: Any) -> ServingCeiling | None:
    """The signed ceiling in force for this model id, if any."""
    return _CEILING_BY_MODEL.get(model_id) if isinstance(model_id, str) else None


def _stage_rank(stage: Any) -> int:
    """Ladder position; an unknown stage ranks ABOVE every real one so a
    ceiling can never be slipped past with a stage the ladder does not know."""
    try:
        return DEPLOYMENT_STAGES.index(stage)
    except ValueError:
        return len(DEPLOYMENT_STAGES)


def stage_issues(model_id: Any, stage: Any) -> list[str]:
    """Why this (model, stage) violates a signed ceiling. Empty = permitted.

    Called at registration (routes/deployments.py, before any evidence is
    even examined) and inside ``traffic_binding_issues`` (serve, rollback,
    readiness) so every path answers the same verdict.
    """
    ceiling = ceiling_for(model_id)
    if ceiling is None:
        return []
    if _stage_rank(stage) > _stage_rank(ceiling.max_stage):
        return [
            f"ceiling:stage-above-signed-ceiling:{stage}>"
            f"{ceiling.max_stage}:{ceiling.name}"
        ]
    return []


def invocation_issues(model_id: Any, body: Mapping[str, Any]) -> list[str]:
    """Why this invocation's declared traffic class violates the ceiling.

    Without a ceiling, nothing changes (a declaration is not required).
    Under one, the request must DECLARE a permitted class: an undeclared or
    unknown class fails closed as potentially-real learner traffic.
    """
    ceiling = ceiling_for(model_id)
    if ceiling is None:
        return []
    declared = body.get(TRAFFIC_DATA_CLASS_FIELD)
    if not isinstance(declared, str) or declared not in INVOCATION_DATA_CLASSES:
        return [f"ceiling:{ceiling.name}:traffic-data-class-undeclared"]
    if declared not in ceiling.allowed_data_classes:
        return [f"ceiling:{ceiling.name}:traffic-data-class-forbidden:{declared}"]
    return []
