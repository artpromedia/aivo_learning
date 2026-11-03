"""LearnerSkillState codec parity, Python side (GL-A6-1 remainder).

Twin of ``packages/aivo-intelligence-contracts/src/codecs.ts``. mastery-svc
is the PRODUCER of the live wire form (``GET /api/mastery/{learner_id}`` →
``{p, theta, trend, n_obs, subject, recent_p}`` per skill), so the Python
side of the conversion lives here and the parity test pins it against the
frozen ``LearnerSkillState.schema.json`` artifact plus the exact fixture
values the TS test uses. There is no TS<->Python codegen — twin literals
kept in lockstep by CI parity tests are the house mechanism
(cf. brain-svc ``test_change_contract_parity.py``).

Honesty rules (identical to the TS codec):
  * Fields the wire form does not carry (channel tallies, mastery flags)
    decode as honestly absent/zero — the codec never invents data.
  * Unknown subjects return ``None`` — the caller decides; never guessed.
  * Unknown trends normalize to ``"unknown"`` — never passed through.
  * The checkpoint compact form round-trips tallies and barrier counts
    exactly; theta is re-derived via a clamped logit.
  * A checkpoint ``p`` of ``None`` means NO independent estimate (the
    monitor saw only supported / barrier evidence): it decodes to ``None``,
    never to a zero posterior.
"""
from __future__ import annotations

import math
import re
from datetime import UTC
from typing import Any

# --- canonical subject vocabulary (twin of vocabulary.ts) -----------------

SUBJECT_IDS = (
    "math",
    "reading",
    "writing",
    "science",
    "social-studies",
    "coding",
    "speech",
    "social",
    "geography",
    "music",
    "physical-education",
    "world-languages",
    "engineering",
    "executive-function",
    "life",
    "art",
)

LEGACY_SUBJECT_ALIASES = {
    "ela": "reading",
    "english": "reading",
    "sel": "social",
    "social_studies": "social-studies",
    "life-skills": "life",
    "life_skills": "life",
    "executive_function": "executive-function",
    "pe_health": "physical-education",
    "pe": "physical-education",
    "world_languages": "world-languages",
    "stem_engineering": "engineering",
    "creative_arts": "art",
    "mathematics": "math",
}


def canonicalize_subject(raw: str | None) -> str | None:
    """Resolve any known subject spelling to its canonical id; None when
    unrecognized (a caller decision, never silently invented)."""
    if raw is None:
        return None
    trimmed = raw.strip().lower()
    if not trimmed:
        return None
    if trimmed in SUBJECT_IDS:
        return trimmed
    aliased = LEGACY_SUBJECT_ALIASES.get(trimmed)
    if aliased is None:
        # TS twin: trimmed.replace(/-+/g, "_") — hyphen RUNS collapse to one.
        aliased = LEGACY_SUBJECT_ALIASES.get(re.sub(r"-+", "_", trimmed))
    return aliased


# --- trend normalization (twin of codecs.ts KNOWN_TRENDS) -----------------

KNOWN_TRENDS = ("rising", "stable", "declining", "volatile", "unknown")


def normalize_trend(raw: str | None) -> str:
    return raw if raw in KNOWN_TRENDS else "unknown"


# --- retention status vocabulary (twin of memory.ts RETENTION_STATUSES) ---
# Closed vocabulary; the memory codec REFUSES unknown statuses (a bug, never
# something to normalize away) — parity-pinned against the frozen
# LearnerSkillMemoryState.schema.json artifact when it exists.

RETENTION_STATUSES = (
    "unverified",
    "fragile",
    "scheduled",
    "retained",
    "lapsed",
    "insufficient-evidence",
)


# --- mastery-svc live wire form ------------------------------------------


def mastery_wire_from_row(row: Any) -> dict[str, Any]:
    """Encode one ``LearnerSkillMastery`` row as the live wire entry.

    This is the shape the TS codec's ``learnerSkillStateFromMasteryWire``
    decodes — keeping the encoder HERE (single source) is what pins the
    wire form against drift on the producing side. Rounding to 4dp matches
    the route's historical wire behavior exactly.
    """
    return {
        "p": round(row.p_mastery, 4),
        "theta": round(row.theta, 4),
        "trend": row.last_trend or "stable",
        "n_obs": row.n_obs or 0,
        "subject": row.subject,
        "recent_p": list(row.recent_p or []),
    }


def learner_skill_state_from_mastery_wire(
    *,
    learner_id: str,
    skill_id: str,
    wire: dict[str, Any],
    computed_at: str,
    tenant_id: str | None = None,
    model_version: str | None = None,
) -> dict[str, Any] | None:
    """Decode one wire entry into the canonical LearnerSkillState shape.

    Twin of the TS ``learnerSkillStateFromMasteryWire``: fields the live
    read does not carry are honestly absent/zero; an uncanonicalizable
    subject returns None.
    """
    subject_id = canonicalize_subject(wire.get("subject"))
    if subject_id is None:
        return None
    state: dict[str, Any] = {}
    if tenant_id is not None:
        state["tenantId"] = tenant_id
    state.update(
        {
            "learnerId": learner_id,
            "subjectId": subject_id,
            "skillId": skill_id,
            "pMastery": wire["p"],
            "theta": wire["theta"],
            "nObs": wire["n_obs"],
            "independentObs": 0,
            "supportedObs": 0,
            "accessBarrierCount": 0,
            "masteredIndependently": False,
            "masteredWithSupport": False,
            "trend": normalize_trend(wire.get("trend")),
        }
    )
    if wire.get("recent_p") is not None:
        state["recentP"] = wire["recent_p"]
    state["modelVersion"] = model_version or "bkt-v1"
    state["computedAt"] = computed_at
    return state


# --- checkpoint compact form ---------------------------------------------


def _logit(p: float) -> float:
    """logit(p), clamped to keep the checkpoint round-trip finite."""
    clamped = min(1 - 1e-6, max(1e-6, p))
    return math.log(clamped / (1 - clamped))


def checkpoint_has_independent_estimate(compact: dict[str, Any]) -> bool:
    """True when a compact checkpoint entry carries an independent estimate
    (``p`` present and not ``None``; ``0.0`` is a real estimate)."""
    return compact.get("p") is not None


def learner_skill_state_from_checkpoint(
    *,
    learner_id: str,
    subject_id: str,
    skill_id: str,
    compact: dict[str, Any],
    observed_state_version: int,
    computed_at: str,
    tenant_id: str | None = None,
    model_version: str | None = None,
) -> dict[str, Any] | None:
    """Decode one checkpoint ``skill_states`` entry (compact form).

    ``p`` is ``None`` when the Main Brain monitor had NO independent session
    for the skill (lesson-evidence window with only supported / barrier
    evidence). That is "no independent estimate", not an ability of zero, and
    a canonical ``LearnerSkillState`` requires a posterior — so the decoder
    returns ``None`` rather than fabricating ``pMastery`` / ``theta``. The
    entry's tallies (supported, barrier, n) stay on the compact entry the
    caller holds. A real ``0.0`` estimate still decodes as ``0.0``.
    """
    if not checkpoint_has_independent_estimate(compact):
        return None
    state: dict[str, Any] = {}
    if tenant_id is not None:
        state["tenantId"] = tenant_id
    state.update(
        {
            "learnerId": learner_id,
            "subjectId": subject_id,
            "skillId": skill_id,
            "pMastery": compact["p"],
            "theta": _logit(compact["p"]),
            "nObs": compact["n"],
            "independentObs": compact["independent"],
            "supportedObs": compact["supported"],
            "accessBarrierCount": compact["barrier"],
        }
    )
    if compact.get("uncertainty") is not None:
        state["uncertainty"] = compact["uncertainty"]
    state.update(
        {
            "masteredIndependently": False,
            "masteredWithSupport": False,
            "trend": normalize_trend(compact.get("trend")),
            "modelVersion": model_version or "bkt-v1",
            "observedStateVersion": observed_state_version,
            "computedAt": computed_at,
        }
    )
    return state


def checkpoint_from_learner_skill_state(state: dict[str, Any]) -> dict[str, Any]:
    """Encode a canonical state as the checkpoint compact form."""
    return {
        "p": state["pMastery"],
        "n": state["nObs"],
        "independent": state["independentObs"],
        "supported": state["supportedObs"],
        "trend": state["trend"],
        "barrier": state["accessBarrierCount"],
        "uncertainty": state.get("uncertainty"),
    }


# --- LearnerSkillMemoryState wire form (Workstream 3) ---------------------
#
# Twin of ``LearnerSkillMemoryState`` in
# ``packages/aivo-intelligence-contracts/src/memory.ts`` — mastery-svc is the
# PRODUCER, so the encoder lives here and the parity test pins it against the
# generated ``LearnerSkillMemoryState.schema.json`` artifact (skipping with a
# named reason while the artifact has not been generated yet).
#
# Honesty rules:
#   * Every estimate the engine cannot defend is None ON THE WIRE — the codec
#     never substitutes defaults for pRetention/stability/forgetting/etc.
#   * ``pCorrectNext`` is a next-observation prediction, NEVER a mastery
#     value; the codec keeps the two in separate keys by construction.
#   * Unknown subjects return None (caller decides); unknown retention
#     statuses RAISE — the vocabulary is closed and produced only by our own
#     scheduler, so an unknown value is a bug, not input to normalize.


def _rfc3339(dt: Any) -> str | None:
    """Naive-UTC datetime → RFC3339 ``Z`` string (str passes through)."""
    if dt is None:
        return None
    if isinstance(dt, str):
        return dt
    if dt.tzinfo is not None:
        dt = dt.astimezone(UTC).replace(tzinfo=None)
    return dt.isoformat() + "Z"


def learner_skill_memory_state_wire(
    *,
    learner_id: str,
    skill_id: str,
    subject: str | None,
    p_mastery: float,
    p_correct_next: float | None,
    p_retention: dict[str, Any] | None,
    uncertainty: float | None,
    memory_stability_days: float | None,
    forgetting_rate: float | None,
    retention_status: str,
    last_independent_retrieval_at: Any = None,
    last_supported_retrieval_at: Any = None,
    last_delayed_probe_at: Any = None,
    next_review_at: Any = None,
    review_priority: float | None = None,
    independent_obs: int = 0,
    supported_obs: int = 0,
    barrier_count: int = 0,
    model_version: str,
    calibration_version: str | None,
    policy_version: str,
    observed_state_version: int,
    computed_at: Any,
    tenant_id: str | None = None,
) -> dict[str, Any] | None:
    """Encode one memory state as the canonical LearnerSkillMemoryState."""
    subject_id = canonicalize_subject(subject)
    if subject_id is None:
        return None
    if retention_status not in RETENTION_STATUSES:
        raise ValueError(f"unknown retention status: {retention_status}")
    state: dict[str, Any] = {}
    if tenant_id is not None:
        state["tenantId"] = tenant_id
    state.update(
        {
            "learnerId": learner_id,
            "subjectId": subject_id,
            "skillId": skill_id,
            "pMastery": round(p_mastery, 4),
            "pCorrectNext": round(p_correct_next, 4) if p_correct_next is not None else None,
            "pRetention": p_retention,
            "uncertainty": round(uncertainty, 4) if uncertainty is not None else None,
            "memoryStabilityDays": memory_stability_days,
            "forgettingRate": forgetting_rate,
            "retentionStatus": retention_status,
            "lastIndependentRetrievalAt": _rfc3339(last_independent_retrieval_at),
            "lastSupportedRetrievalAt": _rfc3339(last_supported_retrieval_at),
            "lastDelayedProbeAt": _rfc3339(last_delayed_probe_at),
            "nextReviewAt": _rfc3339(next_review_at),
            "reviewPriority": review_priority,
            "independentObs": independent_obs,
            "supportedObs": supported_obs,
            "barrierCount": barrier_count,
            "modelVersion": model_version,
            "calibrationVersion": calibration_version,
            "policyVersion": policy_version,
            "observedStateVersion": observed_state_version,
            "computedAt": _rfc3339(computed_at),
        }
    )
    return state
