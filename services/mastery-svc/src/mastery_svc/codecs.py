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
"""
from __future__ import annotations

import math
import re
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
) -> dict[str, Any]:
    """Decode one checkpoint ``skill_states`` entry (compact form)."""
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
