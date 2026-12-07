import contextlib
import json
import logging
import os
import uuid
from datetime import UTC, datetime
from typing import Any

import httpx
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.internal_secret import internal_sender_secret
from brain_svc.models.schemas import BrainCloneRequest
from brain_svc.services.adaptation_profile import support_profile_accommodations
from brain_svc.services.plan_tutor_entitlements import fetch_plan_tutor_entitlements

LEARNING_SVC_URL = os.environ.get("LEARNING_SVC_URL", "http://localhost:3005")


logger = logging.getLogger("brain-svc.clone-pipeline")


def _utcnow() -> datetime:
    """Naive UTC now — drop-in for the deprecated ``datetime.utcnow()``."""
    return datetime.now(UTC).replace(tzinfo=None)


def neutral_seed_template() -> dict[str, Any]:
    """The DB-16 fallback seed, independent of the historical level label."""
    return {
        "mastery_levels": {"math": 0.0, "ela": 0.0, "science": 0.0, "history": 0.0, "coding": 0.0},
        "active_accommodations": [],
        "active_tutors": ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony"],
        "functional_curriculum": {},
    }

DOMAIN_TO_MASTERY = {
    "ela": "ela",
    "math": "math",
    "science": "science",
    "sel": "social",
    "speech": "communication",
    "executive_function": "coding",
}

VALID_FUNCTIONING_LEVELS = {
    "STANDARD",
    "SUPPORTED",
    "LOW_VERBAL",
    "NON_VERBAL",
    "PRE_SYMBOLIC",
}
SEED_TEMPLATES = {level: neutral_seed_template() for level in sorted(VALID_FUNCTIONING_LEVELS)}


def derive_functioning_level(parent_data, requested_level):
    """Resolve the legacy presentation label kept for existing readers.

    The level is normally determined by assessment-svc when the parent
    assessment is submitted (services/assessment-svc level-router.ts) and
    persisted on ``learners.functioning_level`` — and an explicit non-STANDARD
    value is always trusted here. But the clone can run while that column is
    still the ``STANDARD`` default (e.g. the parent assessment was recorded
    through a path that never ran the router). In that case we back-stop by
    deriving the level from the parent assessment signals using the SAME rules
    as level-router.ts. The label records compatibility, independently of
    the seed's domains, tutor catalogue and mastery defaults.

    Returns ``(level, source)`` where ``source`` explains the decision for the
    XAI/transparency record.
    """
    if requested_level and requested_level != "STANDARD":
        level = requested_level if requested_level in VALID_FUNCTIONING_LEVELS else "STANDARD"
        return level, "explicit"

    if not parent_data:
        return (requested_level or "STANDARD"), "default"

    derived = _level_from_parent_signals(parent_data)
    if derived:
        return derived, "parent_assessment_derivation"
    return "STANDARD", "default"


def _level_from_parent_signals(parent_data) -> str | None:
    """The assessment-svc rule table (services/assessment-svc/src/services/
    legacy-functioning-level.ts, `deriveLegacyAccessCompatLevel`): map
    parent-assessment signals to a functioning level, or None when no signal
    indicates support needs. Keep the two tables identical, branch for branch;
    tests/test_clone_pipeline.py lists every signal the TypeScript table reads.

    Finding B-01: PRE_SYMBOLIC comes from the communication mode only. A
    motor-access answer ("partner_assisted", "hand_over_hand") means supported
    presentation, never PRE_SYMBOLIC."""
    comm = (parent_data.communicationMode or "")
    device = (parent_data.deviceInteraction or "")
    response = (parent_data.responseMethod or "")

    if comm == "pre_symbolic":
        return "PRE_SYMBOLIC"
    if comm == "non_verbal" or device == "eye_gaze" or response == "eye_gaze":
        return "NON_VERBAL"
    if comm == "limited_verbal" or device == "switch_access" or response == "switch_scan":
        return "LOW_VERBAL"
    if comm in ("aac_device", "sign_language") or device in (
        "guided",
        "with_prompts",
        "partner_assisted",
        "hand_over_hand",
    ):
        return "SUPPORTED"
    return None

DIFFICULTY_MULTIPLIER = {
    "easy": 0.8,
    "medium": 1.0,
    "hard": 1.2,
}

# Collaborator-insight folding (parity with web-v2 buildBrainProfile, Sprint 4).
# A perspective contributed by an accepted teacher / caregiver / therapist
# (stored in brain_insights, domain-tagged) raises the matching accommodation.
# Slugs mirror web-v2 so the two stacks
# name accommodations consistently.
INSIGHT_DOMAIN_ACCOMMODATION = {
    "communication": ("aac_communication_support", "AAC / communication support"),
    "aac": ("aac_communication_support", "AAC / communication support"),
    "speech": ("aac_communication_support", "AAC / communication support"),
    "sensory": ("sensory_breaks", "Sensory breaks"),
    "attention": ("visual_schedules", "Visual schedules"),
    "focus": ("visual_schedules", "Visual schedules"),
    "reading": ("read_aloud", "Read-aloud"),
    "literacy": ("read_aloud", "Read-aloud"),
    "writing": ("speech_to_text", "Speech-to-text"),
    "motor": ("speech_to_text", "Speech-to-text"),
}

def _load_collaborator_insights(db: Session, learner_id: str) -> list:
    """Accepted-collaborator insights for the learner (best-effort).

    Reads the brain_insights surface (author_role + domain + text). Returns []
    on any error so a clone never fails because the table/column is absent in
    an older database — the fold is supplementary, never load-bearing.
    """
    try:
        rows = db.execute(
            text(
                "SELECT author_role, domain, insight_text FROM brain_insights "
                "WHERE learner_id = :lid ORDER BY created_at"
            ),
            {"lid": learner_id},
        ).fetchall()
        return [
            {"author_role": r[0], "domain": r[1], "insight_text": r[2]}
            for r in rows
        ]
    except Exception:
        return []


def _fold_collaborator_insights(insights: list, accommodations: list, tutors: list, xai_explanation: dict):
    """Fold collaborator insights into accommodations and the XAI record.

    Mirrors web-v2: a therapist communication insight raises AAC/communication
    support and pins it non-removable (a clinician flagged it); a teacher /
    caregiver insight raises the same support but leaves it removable.
    The tutor list is independent of collaborator observations.
    """
    accommodations = list(accommodations)
    tutors = list(tutors)
    acc_decisions = xai_explanation.setdefault("accommodation_decisions", [])
    seen_acc = {d.get("accommodation") for d in acc_decisions}
    for ins in insights:
        domain = (ins.get("domain") or "").strip().lower()
        role = ins.get("author_role") or "collaborator"
        mapping = INSIGHT_DOMAIN_ACCOMMODATION.get(domain)
        if not mapping:
            continue
        acc, label = mapping
        removable = role != "therapist"
        snippet = " ".join((ins.get("insight_text") or "").split())[:140]
        if acc not in accommodations:
            accommodations.append(acc)
        if acc not in seen_acc:
            seen_acc.add(acc)
            acc_decisions.append({
                "accommodation": acc,
                "display_label": label,
                "reasoning": f"{role} insight ({domain}): {snippet}",
                "source": f"collaborator:{role}",
                "removable": removable,
            })
        elif not removable:
            for d in acc_decisions:
                if d.get("accommodation") == acc:
                    d["removable"] = False
    return accommodations, tutors


def _fold_informant_assessments(informants: list, accommodations: list, xai_explanation: dict):
    """ADR 0009 §6 — fold role-tagged teacher/therapist/caregiver contributions
    carried ON the clone request (InformantAssessmentData) into accommodations
    + the XAI record. Contract-first: unlike the brain_insights side-channel,
    these arrive attributed (role, discipline, relationship) and each folded
    accommodation cites its contributor. Therapist recommendations are pinned
    non-removable (clinician-flagged); teacher/caregiver ones stay removable.
    Adult input NEVER touches mastery_levels — accommodations/supports only.
    """
    accommodations = list(accommodations)
    acc_decisions = xai_explanation.setdefault("accommodation_decisions", [])
    seen_acc = {d.get("accommodation") for d in acc_decisions}
    for inf in informants or []:
        role = (getattr(inf, "role", None) or "informant").strip().lower()
        removable = role != "therapist"
        recommended = list(getattr(inf, "accommodations", None) or [])
        recommended += list(getattr(inf, "regulation_strategies", None) or [])
        for acc in recommended:
            if not isinstance(acc, str) or not acc.strip():
                continue
            if acc not in accommodations:
                accommodations.append(acc)
            if acc not in seen_acc:
                seen_acc.add(acc)
                acc_decisions.append({
                    "accommodation": acc,
                    "display_label": acc,
                    "reasoning": f"Recommended by {role}"
                    + (f" ({inf.discipline})" if getattr(inf, "discipline", None) else ""),
                    "source": f"informant:{role}",
                    "source_assessment_id": getattr(inf, "source_assessment_id", None),
                    "removable": removable,
                })
            elif not removable:
                for d in acc_decisions:
                    if d.get("accommodation") == acc:
                        d["removable"] = False
    return accommodations

def _compute_mastery_from_discovery(discovery_results, template_mastery: dict) -> dict:
    mastery = dict(template_mastery)
    for ch in discovery_results.chapterResults:
        if ch.total <= 0:
            continue
        raw_score = ch.correct / ch.total
        multiplier = DIFFICULTY_MULTIPLIER.get(ch.difficulty, 1.0)
        adjusted = min(1.0, raw_score * multiplier)

        mastery_key = DOMAIN_TO_MASTERY.get(ch.domain, ch.domain)
        if mastery_key in mastery or ch.domain in DOMAIN_TO_MASTERY:
            mastery[mastery_key] = round(adjusted, 3)
        else:
            for key in mastery:
                if ch.domain in key or key in ch.domain:
                    mastery[key] = round(adjusted, 3)
                    break
    return mastery

def _build_disability_signals(parent_data) -> dict:
    signals = {}
    if parent_data:
        if parent_data.communicationMode and parent_data.communicationMode != "verbal":
            signals["communication_mode"] = parent_data.communicationMode
            # Keep the legacy key through the transition for existing readers.
            signals["communication_needs"] = parent_data.communicationMode
        if parent_data.deviceInteraction and parent_data.deviceInteraction != "independent":
            signals["device_access"] = parent_data.deviceInteraction
        if parent_data.attentionSpan and parent_data.attentionSpan not in ("typical", "age_appropriate"):
            signals["attention"] = parent_data.attentionSpan
        if parent_data.diagnoses:
            signals["diagnoses"] = parent_data.diagnoses
        if parent_data.responseMethod and parent_data.responseMethod != "typing":
            signals["preferred_response"] = parent_data.responseMethod
    return signals

def _build_xai_explanation(mastery_levels: dict, disability_signals: dict, template: dict, discovery_results, parent_data) -> dict:
    explanation: dict[str, Any] = {
        "summary": "Brain clone prepared from the common curriculum seed and available learner evidence.",
        "rai_compliance": {
            "data_sources": [],
            "bias_mitigations": [
                "Mastery scores derived from learner's own performance, not demographic data",
                "Accommodations follow recorded presentation and access needs",
                "Parent context treated as supplementary—never overrides learner-demonstrated ability",
            ],
            "transparency": "All decisions below include the reasoning and source data that informed them.",
            "human_oversight": "This brain clone requires parent approval before activation.",
        },
        "mastery_decisions": [],
        "accommodation_decisions": [],
        "tutor_decisions": [],
        "signal_decisions": [],
    }

    if discovery_results:
        explanation["rai_compliance"]["data_sources"].append("Learner Discovery Adventure (baseline assessment)")
    if parent_data:
        explanation["rai_compliance"]["data_sources"].append("Parent/caregiver assessment questionnaire")
    explanation["rai_compliance"]["data_sources"].append("Common curriculum seed template")

    for domain, score in mastery_levels.items():
        decision = {
            "domain": domain,
            "score": score,
            "display_label": domain.replace("_", " ").title(),
            "reasoning": "",
        }
        if discovery_results:
            ch_match = None
            for ch in discovery_results.chapterResults:
                mapped = DOMAIN_TO_MASTERY.get(ch.domain, ch.domain)
                if mapped == domain:
                    ch_match = ch
                    break
            if ch_match:
                raw = ch_match.correct / ch_match.total if ch_match.total > 0 else 0
                mult = DIFFICULTY_MULTIPLIER.get(ch_match.difficulty, 1.0)
                decision["reasoning"] = (
                    f"Scored {ch_match.correct}/{ch_match.total} ({raw:.0%}) on {ch_match.difficulty} difficulty. "
                    f"Difficulty multiplier of {mult}x applied → mastery {score:.1%}."
                )
                decision["source"] = "discovery_adventure"
                decision["raw_score"] = f"{ch_match.correct}/{ch_match.total}"
                decision["difficulty"] = ch_match.difficulty
            else:
                decision["reasoning"] = "No direct assessment evidence for this domain in the submitted baseline."
                decision["source"] = "template_default"
        else:
            decision["reasoning"] = "No new assessment evidence for this domain."
            decision["source"] = "template_default"
        explanation["mastery_decisions"].append(decision)

    for acc in template["active_accommodations"]:
        decision = {
            "accommodation": acc,
            "display_label": acc.replace("_", " ").title(),
            "reasoning": "Recorded presentation or access support.",
            "source": "learner_support_profile" if acc in template.get("profile_accommodations", []) else "parent_assessment",
            "removable": True,
        }
        explanation["accommodation_decisions"].append(decision)

    for tutor_key in template["active_tutors"]:
        decision = {
            "tutor_key": tutor_key,
            "reasoning": "Included in the curriculum catalogue, subject to plan access.",
            "source": "curriculum_catalogue",
        }
        explanation["tutor_decisions"].append(decision)

    for signal_key, signal_val in disability_signals.items():
        if (
            signal_key == "communication_mode"
            and signal_val == disability_signals.get("communication_needs")
        ):
            continue  # Keep the existing explanation for the aliased value.
        labels = {
            "communication_mode": "Communication Support",
            "communication_needs": "Communication Support",
            "device_access": "Device Interaction",
            "attention": "Attention Profile",
            "diagnoses": "Diagnosis Information",
            "preferred_response": "Response Method",
        }
        decision = {
            "signal": signal_key,
            "value": signal_val if not isinstance(signal_val, list) else ", ".join(signal_val),
            "display_label": labels.get(signal_key, signal_key.replace("_", " ").title()),
            "reasoning": "Reported by parent/caregiver during intake assessment. Used to personalize interactions, not to limit learning expectations.",
            "source": "parent_assessment",
        }
        explanation["signal_decisions"].append(decision)

    return explanation


DOMAIN_HUE_MAP = {
    "ela": "#10B981",
    "math": "#7C3AED",
    "science": "#F59E0B",
    "sel": "#8B5CF6",
    "speech": "#EC4899",
    "executive_function": "#06B6D4",
    "social": "#8B5CF6",
    "communication": "#EC4899",
    "coding": "#06B6D4",
    "history": "#6366F1",
    "daily_living": "#F97316",
    "cause_effect": "#14B8A6",
    "sensory_engagement": "#A855F7",
    "social_awareness": "#D946EF",
}


def _compute_visual_identity(mastery_levels: dict, discovery_results=None) -> dict:
    scored = sorted(mastery_levels.items(), key=lambda x: x[1], reverse=True)
    primary_domain = scored[0][0] if scored else "math"
    primary_hue = DOMAIN_HUE_MAP.get(primary_domain, "#7C3AED")
    secondary_hues = [DOMAIN_HUE_MAP.get(d, "#6366F1") for d, _ in scored[1:4]]

    avg_mastery = sum(mastery_levels.values()) / max(1, len(mastery_levels))
    pulse_rate = 0.8 + avg_mastery * 0.4

    growth_particles = []
    for domain, score in scored[:3]:
        if score > 0.5:
            growth_particles.append({
                "domain": domain,
                "color": DOMAIN_HUE_MAP.get(domain, "#7C3AED"),
                "intensity": round(score, 2),
            })

    memory_bank = []
    if discovery_results:
        for ch in discovery_results.chapterResults:
            if ch.total > 0 and ch.correct / ch.total >= 0.5:
                memory_bank.append({
                    "domain": ch.domain,
                    "type": "discovery_highlight",
                    "score": round(ch.correct / ch.total, 2),
                })

    return {
        "primaryHue": primary_hue,
        "secondaryHues": secondary_hues,
        "pulseRate": round(pulse_rate, 2),
        "growthParticles": growth_particles,
        "memoryBank": memory_bank[:5],
    }


def _build_initial_episodic(discovery_results, parent_data) -> list:
    events = []
    now = _utcnow().isoformat()
    if parent_data:
        events.append({
            "type": "parent_assessment_completed",
            "timestamp": now,
            "communicationMode": parent_data.communicationMode,
            "attentionSpan": parent_data.attentionSpan,
            "diagnoses": parent_data.diagnoses or [],
        })
    if discovery_results:
        avg_latency = 0
        if discovery_results.responseLatencies:
            avg_latency = round(sum(discovery_results.responseLatencies) / len(discovery_results.responseLatencies))
        events.append({
            "type": "discovery_adventure_completed",
            "timestamp": now,
            "totalCorrect": discovery_results.totalCorrect,
            "totalAttempts": discovery_results.totalAttempts,
            "xpEarned": discovery_results.xpEarned,
            "avgLatencyMs": avg_latency,
            "chapters": [
                {
                    "domain": ch.domain,
                    "correct": ch.correct,
                    "total": ch.total,
                    "difficulty": ch.difficulty,
                    "avgLatencyMs": round(ch.avgLatencyMs),
                }
                for ch in discovery_results.chapterResults
            ],
        })
    return events


def _build_iep_profile(parent_data, functioning_level: str, accommodations: list) -> dict:
    """Backfill the IEP profile shell from intake — WITHOUT converting reported
    diagnoses into disability categories (ADR 0009 rule C). A parent-reported
    diagnosis is context the team should see, not a legally operative IDEA
    category: it stays in `reportedContext` tagged unverified until a verified
    official record or the qualified-team evaluation workflow writes
    `disabilityCategories`. Only those two paths may ever populate it."""
    if not parent_data:
        return {}
    diagnoses = list(getattr(parent_data, "diagnoses", None) or [])
    relationship = getattr(parent_data, "submitterRelationship", None) or "parent"
    accommodations = list(accommodations or [])
    if not diagnoses and not accommodations:
        return {}
    return {
        # Formal categories come ONLY from verified records / the qualified
        # team — never from intake (defect #10).
        "disabilityCategories": [],
        "reportedContext": [
            {
                "label": d,
                "reportedByRole": relationship,
                "verificationStatus": "unverified_report",
            }
            for d in diagnoses
        ],
        "accommodations": accommodations,
        "functioningLevel": functioning_level,
        "source": "parent_intake",
        "goals": [],
    }


_INTEREST_KEYS = ("interests.interests", "interests", "strengths.INT-01", "preferredThemes")


def _cell(value):
    if isinstance(value, dict) and ("v" in value or "k" in value):
        return value.get("v")
    return value


def _build_interests(parent_data, signals: list[str]) -> list[dict]:
    """J4 / S3 — the brain carries the child's interests with their source:
    the parent report's interest answer, then caregiver/self interest signals."""
    out: list[dict] = []
    seen: set[str] = set()
    responses = getattr(parent_data, "responses", None) or {}
    for key in _INTEREST_KEYS:
        value = _cell(responses.get(key))
        if isinstance(value, str):
            value = [value]
        if isinstance(value, list) and value:
            for item in value:
                label = str(item).strip()
                if label and label.lower() not in seen and label != "Prefer not to say":
                    seen.add(label.lower())
                    out.append({"label": label, "source": "parent_assessment"})
            break
    for slug in signals:
        if slug.lower() not in seen:
            seen.add(slug.lower())
            out.append({"label": slug, "source": "interest_signal"})
    return out[:12]


def _build_sensory_profile(parent_data) -> dict:
    """P6 — backfill a sensory profile from intake signals (attention, communication, device, and any
    sensory-tagged questionnaire responses) instead of leaving it empty."""
    if not parent_data:
        return {}
    profile: dict = {}
    attention = getattr(parent_data, "attentionSpan", None)
    if attention and attention not in ("typical", "age_appropriate"):
        profile["attentionSpan"] = attention
    comm = getattr(parent_data, "communicationMode", None)
    if comm and comm != "verbal":
        profile["communicationMode"] = comm
    device = getattr(parent_data, "deviceInteraction", None)
    if device and device != "independent":
        profile["deviceInteraction"] = device
    responses = getattr(parent_data, "responses", None) or {}
    sensitivities = [
        {"key": k, "value": v}
        for k, v in responses.items()
        if any(t in str(k).lower() for t in ("sensor", "sound", "light", "touch", "texture", "noise"))
    ]
    if sensitivities:
        profile["sensitivities"] = sensitivities
    return profile


MASTERY_SVC_URL = os.environ.get("MASTERY_SVC_URL", "http://localhost:3067")

# Discovery chapter domain → mastery-svc canonical subject key (matches @aivo/scoring
# canonicalSubjectKey: "ela"→"reading", "sel"→"social", …).
DOMAIN_TO_CANONICAL_SUBJECT = {
    "ela": "reading",
    "math": "math",
    "science": "science",
    "sel": "social",
    "speech": "speech",
    "executive_function": "executive-function",
}


def _mastery_model_enabled() -> bool:
    return os.environ.get("AIVO_MASTERY_MODEL_ENABLED", "").strip().lower() in (
        "1", "true", "yes", "on", "enabled",
    )


def _seed_mastery_model(learner_id: str, tenant_id: str | None, discovery_results) -> None:
    """P0 — cold-start the local knowledge-tracing model (mastery-svc) from the discovery
    baseline: replay each chapter's correct/incorrect items as BKT observations so the model's
    per-skill mastery reflects the learner's own demonstrated ability from day one. Flag-gated and
    fire-and-forget — a clone never fails because mastery-svc is unreachable."""
    if not _mastery_model_enabled() or not discovery_results:
        return
    token = internal_sender_secret("INTERNAL_SERVICE_TOKEN")
    headers = {
        "x-internal-service": "brain-svc",
        "x-service-token": token,
        "content-type": "application/json",
    }
    for ch in discovery_results.chapterResults:
        total = max(0, int(ch.total))
        correct = max(0, min(total, int(ch.correct)))
        subject = DOMAIN_TO_CANONICAL_SUBJECT.get(ch.domain, ch.domain)
        skill_id = f"{subject}.baseline"
        sequence = [True] * correct + [False] * (total - correct)
        for i, was_correct in enumerate(sequence):
            # Fire-and-forget by design: a clone never fails (or stalls) because
            # mastery-svc dropped one replayed observation.
            with contextlib.suppress(Exception):
                httpx.post(
                    f"{MASTERY_SVC_URL}/api/mastery/observe",
                    json={
                        "learner_id": learner_id,
                        "tenant_id": tenant_id,
                        "skill_id": skill_id,
                        "subject": subject,
                        "correct": was_correct,
                        "difficulty": ch.difficulty,
                        "source": "discovery_clone",
                        "event_id": f"clone:{learner_id}:{ch.domain}:{i}",
                    },
                    headers=headers,
                    timeout=5.0,
                )


def _fold_iep_accommodations(accommodations: list, iep_accommodations: list, xai_explanation: dict) -> list:
    """J4: the finalised IEP's accommodations are active supports from the
    first build. They are team-agreed, so they are not removable here."""
    accommodations = list(accommodations)
    decisions = xai_explanation.setdefault("accommodation_decisions", [])
    seen = {d.get("accommodation") for d in decisions if d.get("source") == "iep_profile"}
    for acc in iep_accommodations or []:
        if not isinstance(acc, str) or not acc.strip():
            continue
        if acc not in accommodations:
            accommodations.append(acc)
        if acc not in seen:
            decisions.append({"accommodation": acc, "source": "iep_profile", "removable": False})
            seen.add(acc)
    return accommodations


def _fold_evidence_supports(request: BrainCloneRequest, accommodations: list, xai_explanation: dict) -> list:
    """J4: IEP supports and the baseline result, recorded on the XAI record."""
    sources = xai_explanation.setdefault("rai_compliance", {}).setdefault("data_sources", [])
    if request.iep_accommodations:
        accommodations = _fold_iep_accommodations(accommodations, request.iep_accommodations, xai_explanation)
        sources.append("Finalised IEP accommodations")
    if request.baseline_placement:
        sources.append("Baseline placement (theta and per-subject results)")
        xai_explanation["baseline_placement"] = request.baseline_placement
    if request.parent_adjustment_note:
        sources.append("Parent adjustment note")
        xai_explanation["parent_adjustment"] = {"note": request.parent_adjustment_note}
    return accommodations


def _profile_or_intake_accommodations(profile: object, parent_data) -> dict[str, list[str]]:
    if isinstance(profile, str):
        with contextlib.suppress(json.JSONDecodeError):
            profile = json.loads(profile)
    if isinstance(profile, dict) and profile:
        accommodations = support_profile_accommodations(profile)
        return {"active_accommodations": accommodations, "profile_accommodations": accommodations}
    if not parent_data:
        return {"active_accommodations": []}
    access = {
        "eye_gaze": "eye_gaze", "switch_access": "switch_scanning", "switch_scan": "switch_scanning",
        "partner_assisted": "partner_assisted", "hand_over_hand": "partner_assisted",
    }
    communication = {"aac_device": "aac_integration", "sign_language": "sign_language"}
    return {"active_accommodations": list(dict.fromkeys(value for value in (
        access.get(parent_data.deviceInteraction), access.get(parent_data.responseMethod),
        communication.get(parent_data.communicationMode),
    ) if value is not None))}


def clone_brain(db: Session, request: BrainCloneRequest) -> dict:
    existing = db.execute(
        text("SELECT id FROM brain_states WHERE learner_id = :lid"),
        {"lid": request.learner_id}
    ).first()

    if existing:
        return {"error": "Brain state already exists", "brain_state_id": existing[0]}

    # Preserve the old label for compatibility. It doesn't select curriculum.
    functioning_level, functioning_level_source = derive_functioning_level(
        request.parent_assessment_data, request.functioning_level
    )
    request.functioning_level = functioning_level

    # P3 — derive from the central master brain (versioned store); fall back to the in-code seed when
    # the store is unseeded or in mock-db tests. `master_version` records the lineage on the brain.
    from brain_svc.services.master_brain import (
        load_master_template,
    )

    store_template, master_version = load_master_template(db, "STANDARD")
    template = dict(store_template or neutral_seed_template())
    if request.tenant_id:
        entitled = fetch_plan_tutor_entitlements(str(request.tenant_id), request.learner_id)
        if entitled is not None:
            common_tutors = template["active_tutors"]
            template["active_tutors"] = [key for key in common_tutors if key in entitled] + sorted(
                entitled.difference(common_tutors)
            )

    brain_state_id = str(uuid.uuid4())
    now = _utcnow()

    learner_row = db.execute(
        text("SELECT curriculum_alignment, curriculum_framework, district_name, district_id, zip_code, country, support_profile FROM learners WHERE id = :lid"),
        {"lid": request.learner_id}
    ).first()
    support_profile = learner_row[6] if learner_row and len(learner_row) > 6 else None
    template.update(_profile_or_intake_accommodations(support_profile, request.parent_assessment_data))

    # Accepted-collaborator perspectives (best-effort) — folded below so the
    # pre-build invite step measurably shapes the brain.
    collaborator_insights = _load_collaborator_insights(db, request.learner_id)

    curriculum_alignment: dict[str, Any] = {}
    if learner_row and learner_row[0]:
        try:
            curriculum_alignment = learner_row[0] if isinstance(learner_row[0], dict) else json.loads(learner_row[0])
        except (json.JSONDecodeError, TypeError):
            curriculum_alignment = {}

    mastery_levels = dict.fromkeys(template["mastery_levels"], 0.0)
    if request.discovery_results:
        mastery_levels = _compute_mastery_from_discovery(request.discovery_results, mastery_levels)

    disability_signals = {}
    if request.parent_assessment_data:
        disability_signals = _build_disability_signals(request.parent_assessment_data)

    episodic_memory = _build_initial_episodic(request.discovery_results, request.parent_assessment_data)

    xai_explanation = _build_xai_explanation(
        mastery_levels, disability_signals, template,
        request.discovery_results, request.parent_assessment_data,
    )

    # Accepted collaborator observations add presentation supports only.
    active_accommodations, active_tutors = _fold_collaborator_insights(
        collaborator_insights,
        template["active_accommodations"],
        template["active_tutors"],
        xai_explanation,
    )
    if collaborator_insights:
        xai_explanation["rai_compliance"]["data_sources"].append("Accepted collaborator insights")
        xai_explanation["summary"] += (
            f" Incorporated {len(collaborator_insights)} collaborator insight(s)."
        )

    # ADR 0009 §6 — role-tagged informant contributions carried ON the request
    # (teacher/therapist/caregiver). Contract-first; supports only, never theta.
    if request.informant_assessments:
        active_accommodations = _fold_informant_assessments(
            request.informant_assessments, active_accommodations, xai_explanation
        )
        xai_explanation["rai_compliance"]["data_sources"].append(
            "Role-tagged informant assessments (teacher/therapist/caregiver)"
        )
        xai_explanation["summary"] += (
            f" Incorporated {len(request.informant_assessments)} informant assessment(s)."
        )
    active_accommodations = _fold_evidence_supports(request, active_accommodations, xai_explanation)

    visual_identity = _compute_visual_identity(mastery_levels, request.discovery_results)

    brain_data = {
        "mastery_levels": mastery_levels,
        "disability_signals": disability_signals,
        "functioning_level_profile": {
            "level": functioning_level,
            "determined_at": now.isoformat(),
            "source": functioning_level_source,
            "master_brain_version": master_version,  # P3 lineage (None until the master store is seeded)
            "seed_generation": "support_profile_v1",
            "seed_level": "STANDARD",
            **({"baseline": request.baseline_placement} if request.baseline_placement else {}),
            "interests": _build_interests(request.parent_assessment_data, request.interest_signals),
        },
        "iep_profile": _build_iep_profile(request.parent_assessment_data, functioning_level, active_accommodations),
        "sensory_profile": _build_sensory_profile(request.parent_assessment_data),
        "active_accommodations": active_accommodations,
        "curriculum_alignment": curriculum_alignment,
        "active_tutors": active_tutors,
        "functional_curriculum": template.get("functional_curriculum", {}),
        "episodic_memory": episodic_memory,
        "visual_identity": visual_identity,
        # ADR 0009 §6 — profile-revision pin, carried into every snapshot.
        "learning_profile_revision_id": request.learning_profile_revision_id,
        "learning_profile_version": request.learning_profile_version,
        "bundle_snapshot_id": request.bundle_snapshot_id,
    }

    db.execute(
        text("""INSERT INTO brain_states
            (id, tenant_id, learner_id, mastery_levels, disability_signals,
             functioning_level_profile, iep_profile, sensory_profile,
             active_accommodations, curriculum_alignment, active_tutors,
             functional_curriculum, episodic_memory, visual_identity,
             approval_status, xai_explanation, version,
             learning_profile_revision_id, learning_profile_version, bundle_snapshot_id,
             created_at, updated_at)
            VALUES (:id, :tid, :lid, :ml, :ds, :flp, :ip, :sp, :aa, :ca, :at, :fc, :em, :vi,
                    'pending_parent_review', :xai, 1, :lpr, :lpv, :bsid, :now, :now)"""),
        {
            "id": brain_state_id,
            "tid": request.tenant_id,
            "lid": request.learner_id,
            "ml": json.dumps(brain_data["mastery_levels"]),
            "ds": json.dumps(brain_data["disability_signals"]),
            "flp": json.dumps(brain_data["functioning_level_profile"]),
            "ip": json.dumps(brain_data["iep_profile"]),
            "sp": json.dumps(brain_data["sensory_profile"]),
            "aa": json.dumps(brain_data["active_accommodations"]),
            "ca": json.dumps(brain_data["curriculum_alignment"]),
            "at": json.dumps(brain_data["active_tutors"]),
            "fc": json.dumps(brain_data["functional_curriculum"]),
            "em": json.dumps(brain_data["episodic_memory"]),
            "vi": json.dumps(visual_identity),
            "xai": json.dumps(xai_explanation),
            # ADR 0009 §6 — pin the approved profile revision consumed.
            "lpr": request.learning_profile_revision_id,
            "lpv": request.learning_profile_version,
            "bsid": request.bundle_snapshot_id,
            "now": now,
        }
    )

    snapshot_id = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO brain_state_snapshots
            (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
            VALUES (:id, :bsid, :lid, 1, 'initial_clone', :snap, :now)"""),
        {
            "id": snapshot_id,
            "bsid": brain_state_id,
            "lid": request.learner_id,
            "snap": json.dumps(brain_data),
            "now": now,
        }
    )

    db.commit()

    try:
        subjects = list(brain_data["mastery_levels"].keys())
        internal_token = internal_sender_secret("INTERNAL_SERVICE_TOKEN")
        headers = {
            "x-internal-service": "brain-svc",
            "x-service-token": internal_token,
        }
        for subject in subjects:
            httpx.post(
                f"{LEARNING_SVC_URL}/api/learning/path/{request.learner_id}/{subject}/init",
                json={"functioning_level": request.functioning_level},
                headers=headers,
                timeout=5.0,
            )
    except Exception as exc:  # best-effort by design — the clone itself succeeded
        logger.warning("learning-path init failed for %s: %s", request.learner_id, exc)

    # P0 — seed the local mastery model from the discovery baseline (flag-gated, fire-and-forget).
    _seed_mastery_model(request.learner_id, request.tenant_id, request.discovery_results)

    return {
        "brain_state_id": brain_state_id,
        "snapshot_id": snapshot_id,
        "version": 1,
        "functioning_level": request.functioning_level,
        "active_tutors": brain_data["active_tutors"],
        "active_accommodations": brain_data["active_accommodations"],
        "visual_identity": visual_identity,
        # ADR 0009 §6 — the approved profile revision this clone consumed.
        "learning_profile_revision_id": request.learning_profile_revision_id,
        "learning_profile_version": request.learning_profile_version,
        "bundle_snapshot_id": request.bundle_snapshot_id,
    }


# ---------------------------------------------------------------------------
# Rebuild on newer authorized evidence (GL-A1-8 — the state machine's missing
# `approved | amended --(new authorized evidence)--> superseded` edge).
# ---------------------------------------------------------------------------

# Stamped onto brain_clone_jobs.generator_version on every completed build so
# a job row always says WHICH generator produced its output.
GENERATOR_VERSION = "brain-clone-pipeline/1.0.0"


def rebuild_brain_from_new_evidence(db: Session, request: BrainCloneRequest) -> dict:
    """Refresh an EXISTING brain from a newer approved profile revision.

    The previously approved revision is superseded in place: the row's version
    bumps, profile-derived fields (functioning level, disability signals,
    IEP/sensory profiles, accommodations, tutors, XAI) are recomputed from the
    new evidence, and approval_status returns to 'pending_parent_review' — the
    human gate decides again, exactly like the web regenerate flow. History is
    preserved: the prior revision remains readable in brain_state_snapshots.

    OBSERVED learner state is deliberately NOT reset: mastery_levels (evolved
    from lesson evidence via mastery-svc), episodic_memory, and
    curriculum_alignment survive the rebuild — new evidence refreshes the
    governed profile, never erases what the learner demonstrably did.
    """
    existing = db.execute(
        text(
            """SELECT b.*, l.support_profile FROM brain_states b
               JOIN learners l ON l.id = b.learner_id AND l.tenant_id = b.tenant_id
               WHERE b.learner_id = :lid ORDER BY b.version DESC LIMIT 1"""
        ),
        {"lid": request.learner_id},
    ).mappings().first()
    if not existing:
        return {"error": "No brain state to rebuild", "learner_id": request.learner_id}

    now = _utcnow()

    functioning_level, functioning_level_source = derive_functioning_level(
        request.parent_assessment_data, request.functioning_level
    )
    request.functioning_level = functioning_level

    template = neutral_seed_template()
    # Governed restoration of older brains goes through D12 approval.
    prior_tutors = existing.get("active_tutors") or []
    if isinstance(prior_tutors, str):
        with contextlib.suppress(json.JSONDecodeError):
            prior_tutors = json.loads(prior_tutors)
    template["active_tutors"] = prior_tutors if isinstance(prior_tutors, list) else []
    template.update(_profile_or_intake_accommodations(existing.get("support_profile"), request.parent_assessment_data))

    collaborator_insights = _load_collaborator_insights(db, request.learner_id)

    disability_signals = {}
    if request.parent_assessment_data:
        disability_signals = _build_disability_signals(request.parent_assessment_data)

    # Preserved observed state: parse the LIVE mastery levels for the XAI
    # narrative instead of re-seeding from the template.
    live_mastery = existing.get("mastery_levels") or {}
    if isinstance(live_mastery, str):
        with contextlib.suppress(json.JSONDecodeError, TypeError):
            live_mastery = json.loads(live_mastery)
    if not isinstance(live_mastery, dict) or not live_mastery:
        live_mastery = dict(template["mastery_levels"])

    xai_explanation = _build_xai_explanation(
        live_mastery, disability_signals, template,
        request.discovery_results, request.parent_assessment_data,
    )
    xai_explanation["summary"] = (
        "Rebuilt from newly approved evidence "
        f"(profile revision v{request.learning_profile_version}). " + xai_explanation["summary"]
    )

    active_accommodations, active_tutors = _fold_collaborator_insights(
        collaborator_insights,
        template["active_accommodations"],
        template["active_tutors"],
        xai_explanation,
    )
    if request.informant_assessments:
        active_accommodations = _fold_informant_assessments(
            request.informant_assessments, active_accommodations, xai_explanation
        )
    active_accommodations = _fold_evidence_supports(request, active_accommodations, xai_explanation)

    new_version = int(existing["version"] or 0) + 1
    prior_profile = existing.get("functioning_level_profile") or {}
    if isinstance(prior_profile, str):
        with contextlib.suppress(json.JSONDecodeError):
            prior_profile = json.loads(prior_profile)
    prior_profile = prior_profile if isinstance(prior_profile, dict) else {}
    functioning_level_profile = {
        **prior_profile,
        "seed_level": prior_profile.get("seed_level") or prior_profile.get("level"),
        "level": functioning_level,
        "determined_at": now.isoformat(),
        "source": functioning_level_source,
    }
    iep_profile = _build_iep_profile(
        request.parent_assessment_data, functioning_level, active_accommodations
    )
    sensory_profile = _build_sensory_profile(request.parent_assessment_data)

    db.execute(
        text(
            """UPDATE brain_states SET
                disability_signals = :ds, functioning_level_profile = :flp,
                iep_profile = :ip, sensory_profile = :sp,
                active_accommodations = :aa, active_tutors = :at,
                approval_status = 'pending_parent_review',
                xai_explanation = :xai, version = :v,
                learning_profile_revision_id = :lpr,
                learning_profile_version = :lpv,
                bundle_snapshot_id = :bsid,
                updated_at = :now
               WHERE id = :bid AND version = :expected_version"""
        ),
        {
            "ds": json.dumps(disability_signals),
            "flp": json.dumps(functioning_level_profile),
            "ip": json.dumps(iep_profile),
            "sp": json.dumps(sensory_profile),
            "aa": json.dumps(active_accommodations),
            "at": json.dumps(active_tutors),
            "xai": json.dumps(xai_explanation),
            "v": new_version,
            "lpr": request.learning_profile_revision_id,
            "lpv": request.learning_profile_version,
            "bsid": request.bundle_snapshot_id,
            "now": now,
            "bid": existing["id"],
            "expected_version": existing["version"],
        },
    )

    snapshot_payload = {
        "mastery_levels": live_mastery,
        "disability_signals": disability_signals,
        "functioning_level_profile": functioning_level_profile,
        "iep_profile": iep_profile,
        "sensory_profile": sensory_profile,
        "active_accommodations": active_accommodations,
        "active_tutors": active_tutors,
        "learning_profile_revision_id": request.learning_profile_revision_id,
        "learning_profile_version": request.learning_profile_version,
        "bundle_snapshot_id": request.bundle_snapshot_id,
        **({"parent_adjustment_note": request.parent_adjustment_note} if request.parent_adjustment_note else {}),
    }
    snapshot_id = str(uuid.uuid4())
    db.execute(
        text(
            """INSERT INTO brain_state_snapshots
                (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
               VALUES (:id, :bsid, :lid, :v, :trigger, :snap, :now)"""
        ),
        {
            "trigger": "parent_adjustment" if request.parent_adjustment_note else "rebuild_new_evidence",
            "id": snapshot_id,
            "bsid": existing["id"],
            "lid": request.learner_id,
            "v": new_version,
            "snap": json.dumps(snapshot_payload),
            "now": now,
        },
    )

    # Structural change record (Sprint C-13 shared shape): supports, tutors
    # and functioning level can all shift, so the parent must re-acknowledge.
    # Best-effort by the same contract as _emit_brain_change — a
    # change-capture failure must never break the rebuild itself.
    from brain_svc.contracts.change_contract import (
        BrainProfileChangeRecord,
        change_requires_ack,
    )

    record = BrainProfileChangeRecord(
        id=str(uuid.uuid4()),
        tenantId=str(request.tenant_id or ""),
        learnerId=str(request.learner_id),
        brainProfileId=str(existing["id"]),
        revision=new_version,
        kind="structural",
        fields=["activeAccommodations", "activeTutors", "functioningLevel"],
        summary=(
            "Brain rebuilt from newly approved evidence "
            f"(profile revision v{request.learning_profile_version}); "
            "previous revision superseded and guardian review required again."
        ),
        source="brain-svc:clone-job-worker",
        requiresAck=change_requires_ack("structural"),
        ackedAt=None,
        reminderSentAt=None,
        createdAt=now.isoformat(),
    )
    try:
        db.execute(
            text(
                """INSERT INTO brain_profile_changes
                    (id, tenant_id, learner_id, brain_profile_id, revision, kind,
                     fields, summary, source, requires_ack, acked_at,
                     reminder_sent_at, created_at)
                   VALUES (:id, :tid, :lid, :bpid, :rev, :kind, :fields, :summary,
                           :source, :ack, NULL, NULL, :now)"""
            ),
            {
                "id": record.id,
                "tid": record.tenantId,
                "lid": record.learnerId,
                "bpid": record.brainProfileId,
                "rev": record.revision,
                "kind": record.kind,
                "fields": json.dumps(record.fields),
                "summary": record.summary,
                "source": record.source,
                "ack": record.requiresAck,
                "now": now,
            },
        )
    except Exception:
        logger.warning("brain_profile_changes insert failed during rebuild (non-fatal)")

    db.commit()

    return {
        "brain_state_id": existing["id"],
        "snapshot_id": snapshot_id,
        "version": new_version,
        "rebuilt": True,
        "functioning_level": request.functioning_level,
        "learning_profile_revision_id": request.learning_profile_revision_id,
        "learning_profile_version": request.learning_profile_version,
        "bundle_snapshot_id": request.bundle_snapshot_id,
    }
