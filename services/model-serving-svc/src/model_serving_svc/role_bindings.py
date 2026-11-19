"""OmniEdu 9B/27B & control role-binding and teaching-action router for model-serving-svc.

Binds logical Model-Stack 2026-11 lanes to Aivo's existing canonical pools
(``aivo-tutor`` / ``default-tutoring`` and ``aivo-reasoner`` / ``advanced-reasoning``)
while preserving:
  1. All existing ``AIVO_MODEL_FAMILY`` IDs and ``serving_ceiling.SIGNED_CEILINGS``
     (every resolved invocation passes through ``serving_ceiling.invocation_issues``).
  2. Strict separation between ``eval_only`` lanes (e.g. ``gemma-4-26b-a4b-optional``)
     and learner-serving roles.
  3. Support, IEP, skill, and response-method invariance whenever a turn escalates
     from routine tutoring (OmniEdu 9B) to deeper teaching (OmniEdu 27B) or falls
     back to the reviewed authored step / incumbent control.
  4. Zero model write authority over placement, mastery, learning path, or IEP.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from model_serving_svc import serving_ceiling

ROLE_BINDINGS_SCHEMA = "aivo.model-role-bindings/1"

#: Permitted teaching actions that remain on routine tutor unless complexity/misconception escalates.
ROUTINE_TEACHING_ACTIONS: frozenset[str] = frozenset(
    {
        "explain_concept",
        "short_hint",
        "comprehension_check",
        "rephrase_direction",
        "request_response_in_approved_mode",
        "correct_single_misconception",
    }
)

#: Permitted teaching actions routed to the deeper-teaching role (OmniEdu 27B / aivo-reasoner).
DEEPER_TEACHING_ACTIONS: frozenset[str] = frozenset(
    {
        "multi_step_teaching",
        "course_grounding_bridge",
        "accessible_task_redesign",
        "persistent_misconception_reteach",
        "transfer_back_to_assigned_objective",
    }
)

#: Actions the model is NEVER permitted to perform (owned strictly by Aivo services).
FORBIDDEN_MODEL_MUTATION_ACTIONS: frozenset[str] = frozenset(
    {
        "write_placement",
        "grant_mastery",
        "modify_iep",
        "override_learning_path",
        "substitute_response_mode_without_authorization",
    }
)


@dataclass(frozen=True)
class ModelRoleBinding:
    """Immutable binding from a logical model-stack role alias to a canonical pool."""

    role_alias: str
    canonical_model_id: str | None
    canonical_pool: str | None
    candidate_slug: str
    model_ref: str
    default_thinking_mode: str
    eval_only: bool
    supports_vision: bool
    supports_audio_output: bool
    speech_route: str
    rollback_alias: str | None
    allowed_hardware_vendors: tuple[str, ...] = ("nvidia", "amd")

    def to_dict(self) -> dict[str, Any]:
        return {
            "roleAlias": self.role_alias,
            "canonicalModelId": self.canonical_model_id,
            "canonicalPool": self.canonical_pool,
            "candidateSlug": self.candidate_slug,
            "modelRef": self.model_ref,
            "defaultThinkingMode": self.default_thinking_mode,
            "evalOnly": self.eval_only,
            "supportsVision": self.supports_vision,
            "supportsAudioOutput": self.supports_audio_output,
            "speechRoute": self.speech_route,
            "rollbackAlias": self.rollback_alias,
            "allowedHardwareVendors": list(self.allowed_hardware_vendors),
        }


MODEL_STACK_ROLE_BINDINGS: dict[str, ModelRoleBinding] = {
    "omniedu-9b-routine-tutor": ModelRoleBinding(
        role_alias="omniedu-9b-routine-tutor",
        canonical_model_id="aivo-tutor",
        canonical_pool="default-tutoring",
        candidate_slug="omni-edu-9b",
        model_ref="hf:lhpku20010120/Omni-Edu-9B",
        default_thinking_mode="non_thinking",
        eval_only=False,
        supports_vision=True,
        supports_audio_output=False,
        speech_route="separate_owned_asr_tts",
        rollback_alias="qwen3.5-35b-a3b-fp8-baseline",
    ),
    "omniedu-27b-deeper-teaching": ModelRoleBinding(
        role_alias="omniedu-27b-deeper-teaching",
        canonical_model_id="aivo-reasoner",
        canonical_pool="advanced-reasoning",
        candidate_slug="omni-edu-27b",
        model_ref="hf:lhpku20010120/Omni-Edu-27B",
        default_thinking_mode="non_thinking",
        eval_only=False,
        supports_vision=True,
        supports_audio_output=False,
        speech_route="separate_owned_asr_tts",
        rollback_alias="qwen3.8-27b-comparison",
    ),
    "qwen3.5-35b-a3b-fp8-baseline": ModelRoleBinding(
        role_alias="qwen3.5-35b-a3b-fp8-baseline",
        canonical_model_id="aivo-tutor",
        canonical_pool="default-tutoring",
        candidate_slug="qwen3.5-35b-a3b-fp8",
        model_ref="hf:Qwen/Qwen3.5-35B-A3B-FP8",
        default_thinking_mode="non_thinking",
        eval_only=False,
        supports_vision=True,
        supports_audio_output=False,
        speech_route="separate_owned_asr_tts",
        rollback_alias=None,
    ),
    "qwen3.8-27b-comparison": ModelRoleBinding(
        role_alias="qwen3.8-27b-comparison",
        canonical_model_id="aivo-reasoner",
        canonical_pool="advanced-reasoning",
        candidate_slug="qwen3.8-27b",
        model_ref="hf:Qwen/Qwen3.8-27B",
        default_thinking_mode="thinking",
        eval_only=False,
        supports_vision=True,
        supports_audio_output=False,
        speech_route="separate_owned_asr_tts",
        rollback_alias=None,
    ),
    "gemma-4-26b-a4b-optional": ModelRoleBinding(
        role_alias="gemma-4-26b-a4b-optional",
        canonical_model_id=None,
        canonical_pool=None,
        candidate_slug="gemma-4-26b-a4b-it",
        model_ref="hf:google/gemma-4-26B-A4B-it",
        default_thinking_mode="non_thinking",
        eval_only=True,
        supports_vision=True,
        supports_audio_output=False,
        speech_route="separate_owned_asr_tts",
        rollback_alias=None,
    ),
}


def get_role_binding(role_alias: str) -> ModelRoleBinding:
    if role_alias not in MODEL_STACK_ROLE_BINDINGS:
        raise KeyError(f"unknown model role alias: {role_alias!r}")
    return MODEL_STACK_ROLE_BINDINGS[role_alias]


def choose_role_for_turn(
    *,
    permitted_action: str,
    persistent_misconception: bool = False,
    multi_step_scaffolding: bool = False,
    requires_audio_output: bool = False,
    prefer_omniedu: bool = True,
) -> dict[str, Any]:
    """Select the teaching model role by permitted teaching action, complexity, and modality.

    Age/grade NEVER dictates model tier by itself (e.g., an older student
    repeating a direction stays on the routine tutor; a beginning reader with
    a persistent misconception escalates to deeper teaching).
    """
    if permitted_action in FORBIDDEN_MODEL_MUTATION_ACTIONS:
        raise ValueError(
            f"forbidden-model-action:{permitted_action}: models have no write access to "
            "placement, mastery, learning path, or IEP"
        )
    if (
        permitted_action not in ROUTINE_TEACHING_ACTIONS
        and permitted_action not in DEEPER_TEACHING_ACTIONS
    ):
        raise ValueError(f"unknown-teaching-action:{permitted_action!r}")

    needs_deeper = (
        permitted_action in DEEPER_TEACHING_ACTIONS
        or persistent_misconception
        or multi_step_scaffolding
    )
    if prefer_omniedu:
        alias = "omniedu-27b-deeper-teaching" if needs_deeper else "omniedu-9b-routine-tutor"
    else:
        alias = "qwen3.8-27b-comparison" if needs_deeper else "qwen3.5-35b-a3b-fp8-baseline"

    binding = get_role_binding(alias)
    return {
        "roleAlias": binding.role_alias,
        "canonicalModelId": binding.canonical_model_id,
        "canonicalPool": binding.canonical_pool,
        "defaultThinkingMode": binding.default_thinking_mode,
        "rollbackAlias": binding.rollback_alias,
        "speechRoute": binding.speech_route if requires_audio_output else None,
        "escalated": needs_deeper,
        "permittedAction": permitted_action,
    }


def validate_escalation_preserves_supports(
    before_context: Mapping[str, Any],
    after_context: Mapping[str, Any],
) -> list[str]:
    """Ensure switching models (e.g., 9B -> 27B or fallback) preserves skill & supports."""
    issues: list[str] = []
    invariant_fields = (
        "objectiveId",
        "skillId",
        "planRevision",
        "profileRevision",
        "requiredSupports",
        "approvedResponseMethod",
        "iepGoalMode",
    )
    for field_name in invariant_fields:
        if before_context.get(field_name) != after_context.get(field_name):
            issues.append(
                f"escalation-mutated-invariant:{field_name}:"
                f"{before_context.get(field_name)!r}!={after_context.get(field_name)!r}"
            )
    return issues


def resolve_role_invocation(
    role_alias: str,
    *,
    traffic_data_class: str,
    stage: str,
    target_vendor: str = "nvidia",
    hardware_certified_vendors: tuple[str, ...] = (),
) -> dict[str, Any]:
    """Resolve a role alias and enforce serving_ceiling + hardware-vendor certification.

    Never bypasses ``serving_ceiling.invocation_issues`` and refuses ``eval_only``
    lanes on learner traffic or uncertified hardware vendors (e.g., an AMD host
    cannot serve on a CUDA-only receipt).
    """
    binding = get_role_binding(role_alias)
    issues: list[str] = []

    if binding.eval_only and (traffic_data_class != "synthetic" or stage != "shadow"):
        issues.append(
            f"eval-only-role-refused:{role_alias}:stage={stage}:dataClass={traffic_data_class}"
        )

    vendor = target_vendor.strip().lower()
    if vendor not in binding.allowed_hardware_vendors:
        issues.append(f"role-vendor-unsupported:{role_alias}:{vendor}")
    if hardware_certified_vendors and vendor not in hardware_certified_vendors:
        issues.append(
            f"vendor-lacks-hardware-certification:{vendor}:certified={list(hardware_certified_vendors)}"
        )

    if binding.canonical_model_id is not None:
        ceiling_issues = serving_ceiling.invocation_issues(
            binding.canonical_model_id,
            {serving_ceiling.TRAFFIC_DATA_CLASS_FIELD: traffic_data_class},
        )
        issues.extend(ceiling_issues)
        stage_issues = serving_ceiling.stage_issues(binding.canonical_model_id, stage)
        issues.extend(stage_issues)

    return {
        "schema": ROLE_BINDINGS_SCHEMA,
        "roleAlias": binding.role_alias,
        "canonicalModelId": binding.canonical_model_id,
        "canonicalPool": binding.canonical_pool,
        "defaultThinkingMode": binding.default_thinking_mode,
        "rollbackAlias": binding.rollback_alias,
        "targetVendor": vendor,
        "allowed": not issues,
        "issues": issues,
    }


__all__ = [
    "DEEPER_TEACHING_ACTIONS",
    "FORBIDDEN_MODEL_MUTATION_ACTIONS",
    "MODEL_STACK_ROLE_BINDINGS",
    "ROLE_BINDINGS_SCHEMA",
    "ROUTINE_TEACHING_ACTIONS",
    "ModelRoleBinding",
    "choose_role_for_turn",
    "get_role_binding",
    "resolve_role_invocation",
    "validate_escalation_preserves_supports",
]
