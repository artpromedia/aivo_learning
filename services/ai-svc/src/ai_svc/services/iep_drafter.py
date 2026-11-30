"""Sprint 6 — Baseline → IEP draft pipeline.

Consumes the learner profile produced by the adaptive baseline (theta
placement, modality fit, frustration tolerance) + the parent assessment
+ per-subject baseline scores, and produces a draft IEP that a teacher
or therapist can review and finalise. Output conforms to
``IEPDraftPayload`` (pydantic) so the route layer can validate strictly
and the audit trail can store the structured object.

The draft itself is decision-SUPPORT, not a decision: every goal,
accommodation, and service minute lands in the draft as ``status =
ai_draft``. The team reviews + edits before the IEP is finalised.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field, ValidationError

from .baseline_schemas import REQUIRED_SUBJECTS

# ── Pydantic output schema ─────────────────────────────────────────


ALLOWED_DOMAINS = (
    "math", "ela", "science", "speech",
    "sel", "life_skills", "executive_function",
    "behaviour", "motor", "adaptive",
)

ALLOWED_ACCOMMODATION_TYPES = (
    "presentation", "response", "setting", "timing", "behavioural",
)

ALLOWED_SERVICE_TYPES = (
    "SPED", "SLP", "OT", "PT", "COUNSELING", "ABA", "BEHAVIOUR_SUPPORT",
)


class IepDraftGoal(BaseModel):
    domain: str = Field(min_length=1, max_length=64)
    goalText: str = Field(min_length=10, max_length=600)
    baseline: str = Field(default="", max_length=400)
    targetCriteria: str = Field(default="", max_length=400)
    measurableCriteria: str = Field(default="", max_length=400)
    evidence: list[str] = Field(default_factory=list)


class IepDraftAccommodation(BaseModel):
    type: str = Field(min_length=1, max_length=32)
    description: str = Field(min_length=4, max_length=400)
    frequency: str = Field(default="as_needed", max_length=32)
    rationale: str = Field(default="", max_length=400)
    priority: int = Field(default=2, ge=1, le=5)


class IepDraftService(BaseModel):
    serviceType: str = Field(min_length=1, max_length=32)
    minutesPerWeek: int = Field(ge=0, le=600)
    frequency: str = Field(default="weekly", max_length=32)
    location: str = Field(default="school", max_length=64)
    rationale: str = Field(default="", max_length=400)


class IepDraftPayload(BaseModel):
    summary: str = Field(min_length=20, max_length=1500)
    goals: list[IepDraftGoal] = Field(min_length=3, max_length=24)
    accommodations: list[IepDraftAccommodation] = Field(min_length=1, max_length=12)
    services: list[IepDraftService] = Field(default_factory=list, max_length=8)
    risks: list[str] = Field(default_factory=list)
    """Short, plain-language items the team should verify (e.g. "draft
    inferred SLP minutes from speech score alone — confirm with SLP
    evaluation")."""


# ── Prompt construction ────────────────────────────────────────────


def _format_profile(profile: dict[str, Any] | None) -> str:
    if not profile:
        return "## Learner Profile\n(No baseline profile on file — calibrate broadly to the parent assessment.)"
    theta = profile.get("thetaPlacement")
    proc = profile.get("processingSpeedMs")
    frust = profile.get("frustrationRate")
    tol = profile.get("frustrationTolerance")
    attn = profile.get("attentionRunLength")
    modality = profile.get("modalityFit") or []
    mod_lines: list[str] = []
    if isinstance(modality, list):
        for m in modality[:6]:
            if not isinstance(m, dict):
                continue
            mod_lines.append(
                f"  - {m.get('modality', '?')}: accuracy {m.get('accuracy', 0):.0%} "
                f"(n={m.get('n') if m.get('n') is not None else '?'})"
            )
    mod_block = "\n".join(mod_lines) if mod_lines else "  - (no modality breakdown)"
    return f"""## Learner Profile (from completed baseline)
- Theta placement (logit scale): {theta if theta is not None else 'unknown'}
- Processing speed: {proc if proc is not None else 'unknown'} ms (median, correct items)
- Frustration rate: {frust if frust is not None else 'unknown'}
- Frustration tolerance: {tol or 'unknown'}
- Sustained attention run length: {attn if attn is not None else 'unknown'} items

### Modality fit
{mod_block}"""


def _format_domain_scores(scores: dict[str, Any] | None) -> str:
    if not isinstance(scores, dict) or not scores:
        return "## Baseline Domain Scores\n(no per-subject scores recorded)"
    lines: list[str] = []
    for subj in REQUIRED_SUBJECTS:
        row = scores.get(subj)
        if not isinstance(row, dict):
            continue
        correct, total, diff, lat = (
            "?" if row.get(key) is None else row.get(key)
            for key in ("correct", "total", "difficulty", "avgLatencyMs")
        )
        lines.append(
            f"  - {subj}: {correct}/{total} correct (avg difficulty {diff}, "
            f"avg latency {lat} ms)"
        )
    if not lines:
        return "## Baseline Domain Scores\n(no per-subject scores recorded)"
    return "## Baseline Domain Scores\n" + "\n".join(lines)


# ── BE-10: one minimized, allow-listed legacy payload ────────────────
#
# The legacy route used to screen only ``parent_assessment`` for prompt
# injection while the prompt builder ALSO interpolated free text from
# ``learning_profile`` (modality names, frustration tolerance), ``iep``
# (disability categories, grade level) and ``domain_scores``. Every field the
# prompt can carry is now copied, type-checked and length-capped into ONE
# object here; the route screens exactly that object and the builder reads
# nothing else. Anything not listed below (names, ids, notes, contact data,
# free-form extra keys) never reaches the model.

_MAX_LIST_ITEMS = 12
_MAX_ITEM_CHARS = 120
_MAX_LABEL_CHARS = 32


def _num(value: Any) -> float | int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value


def _label(value: Any, cap: int = _MAX_LABEL_CHARS) -> str | None:
    if not isinstance(value, str):
        return None
    text = " ".join(value.split())[:cap]
    return text or None


def _labels(value: Any, *, items: int = _MAX_LIST_ITEMS, cap: int = _MAX_ITEM_CHARS) -> list[str]:
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value[:items]:
        text = _label(item, cap)
        if text:
            out.append(text)
    return out


def minimize_iep_draft_inputs(
    *,
    parent_assessment: dict[str, Any] | None,
    learning_profile: dict[str, Any] | None,
    domain_scores: dict[str, Any] | None,
    iep_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Return the ONLY data the legacy IEP prompt may carry (BE-10).

    The result is what the route screens and what
    :func:`build_iep_draft_prompt_from_minimized` renders — nothing else from
    the request is read for the prompt.
    """
    pa: dict[str, Any] = parent_assessment if isinstance(parent_assessment, dict) else {}
    raw_responses = pa.get("responses")
    responses: dict[str, Any] = raw_responses if isinstance(raw_responses, dict) else {}
    minimized: dict[str, Any] = {
        "parentAssessment": {
            "functioningLevel": _label(pa.get("functioningLevel")) or "STANDARD",
            "diagnoses": _labels(pa.get("diagnoses")),
            "strengths": _labels(responses.get("str-1")),
            "challenges": _labels(responses.get("ch-1")),
            "interests": _labels(responses.get("pref-1")),
        },
        "learningProfile": None,
        "domainScores": None,
        "iepContext": None,
    }

    if isinstance(learning_profile, dict) and learning_profile:
        modality: list[dict[str, Any]] = []
        raw_modality = learning_profile.get("modalityFit")
        if isinstance(raw_modality, list):
            for m in raw_modality[:6]:
                if not isinstance(m, dict):
                    continue
                modality.append(
                    {
                        "modality": _label(m.get("modality")) or "?",
                        "accuracy": _num(m.get("accuracy")) or 0,
                        "n": _num(m.get("n")),
                    }
                )
        minimized["learningProfile"] = {
            "thetaPlacement": _num(learning_profile.get("thetaPlacement")),
            "processingSpeedMs": _num(learning_profile.get("processingSpeedMs")),
            "frustrationRate": _num(learning_profile.get("frustrationRate")),
            "frustrationTolerance": _label(learning_profile.get("frustrationTolerance")),
            "attentionRunLength": _num(learning_profile.get("attentionRunLength")),
            "modalityFit": modality,
        }

    if isinstance(domain_scores, dict) and domain_scores:
        scores: dict[str, dict[str, Any]] = {}
        for subj in REQUIRED_SUBJECTS:
            row = domain_scores.get(subj)
            if not isinstance(row, dict):
                continue
            scores[subj] = {
                key: _num(row.get(key)) for key in ("correct", "total", "difficulty", "avgLatencyMs")
            }
        minimized["domainScores"] = scores or None

    if isinstance(iep_context, dict) and iep_context:
        accom = iep_context.get("accommodations")
        minimized["iepContext"] = {
            "disabilityCategories": _labels(iep_context.get("disabilityCategories"), cap=64),
            "accommodationsOnFile": len(accom) if isinstance(accom, list) else 0,
            "gradeLevel": _label(iep_context.get("gradeLevel"), 16),
        }

    return minimized


def build_iep_draft_prompt(
    *,
    parent_assessment: dict[str, Any],
    learning_profile: dict[str, Any] | None,
    domain_scores: dict[str, Any] | None,
    iep_context: dict[str, Any] | None = None,
) -> tuple[str, str]:
    """Return ``(system_prompt, user_prompt)`` for the IEP drafter.

    Kept for existing callers: it minimizes first (BE-10), so no caller can
    reach the prompt with un-minimized fields.
    """
    return build_iep_draft_prompt_from_minimized(
        minimize_iep_draft_inputs(
            parent_assessment=parent_assessment,
            learning_profile=learning_profile,
            domain_scores=domain_scores,
            iep_context=iep_context,
        )
    )


def build_iep_draft_prompt_from_minimized(minimized: dict[str, Any]) -> tuple[str, str]:
    """Render the prompt pair from :func:`minimize_iep_draft_inputs` output.

    The system prompt orients the model around its role (decision
    SUPPORT, not decision-making). The user prompt embeds the
    strict JSON output contract.
    """

    pa = minimized.get("parentAssessment") or {}
    functioning_level = pa.get("functioningLevel") or "STANDARD"
    diagnoses = pa.get("diagnoses") or []
    strengths = pa.get("strengths") or []
    challenges = pa.get("challenges") or []
    interests = pa.get("interests") or []

    iep_block = ""
    iep_context = minimized.get("iepContext")
    if isinstance(iep_context, dict) and iep_context:
        disability = iep_context.get("disabilityCategories") or []
        iep_block = f"""
## Existing IEP Context
- Disability categories: {', '.join(disability) if disability else 'none recorded'}
- Existing accommodations on file: {iep_context.get('accommodationsOnFile') or 0}
- Grade level (IEP): {iep_context.get('gradeLevel') or 'unspecified'}
"""
    learning_profile = minimized.get("learningProfile")
    domain_scores = minimized.get("domainScores")

    system_prompt = f"""You are AIVO's IEP drafter. Your job is to synthesize a learner's
parent intake, completed adaptive baseline, and (when present) existing
IEP context into a draft IEP that a special-education team will REVIEW
and edit before finalising.

You are decision-SUPPORT, not the decision. Every output is provisional.
Never invent diagnoses, never imply a placement decision. Tag every
service-minute recommendation with a rationale grounded in the inputs.

## Learner — High Level
- Functioning level: {functioning_level}
- Diagnoses reported: {', '.join(diagnoses) if diagnoses else 'none'}
- Strengths (parent-reported): {', '.join(strengths) if strengths else 'not specified'}
- Challenges (parent-reported): {', '.join(challenges) if challenges else 'not specified'}
- Interests (parent-reported): {', '.join(interests) if interests else 'not specified'}
{iep_block}
{_format_profile(learning_profile)}

{_format_domain_scores(domain_scores)}

## Output Rules
- Return ONE JSON object exactly matching the schema in the user prompt.
- Goals must be SMART (specific, measurable, achievable, relevant, time-bound).
  Avoid vague verbs like "will understand"; prefer "will demonstrate",
  "will produce", "will complete".
- Each goal MUST include a measurableCriteria (e.g. "4 of 5 trials across
  3 sessions" or "80 percent accuracy over 2 weeks").
- Accommodations: rank by priority (1 = most impactful) and provide a
  short rationale referencing the input that motivated the choice.
- Services: only recommend service minutes you can JUSTIFY from the
  inputs. If you cannot justify a service, omit it. NEVER recommend
  >300 minutes per week for any single service. Use SPED for general
  special-ed minutes, SLP for speech-language, OT for occupational
  therapy, PT for physical therapy, COUNSELING for SEL/mental health,
  ABA / BEHAVIOUR_SUPPORT only when behaviour is the documented driver.
- Add risks[] entries for ANY recommendation where the evidence is
  thin — the IEP team needs to verify those before signing.
- Do not include code fences in your output. Return ONLY the JSON object."""

    user_prompt = """Draft the IEP now. Return ONLY a JSON object with this exact shape:
{
  "summary": "2-4 sentence executive summary grounded in the inputs.",
  "goals": [
    {
      "domain": "math|ela|science|speech|sel|life_skills|executive_function|behaviour|motor|adaptive",
      "goalText": "SMART annual goal sentence.",
      "baseline": "Current performance level (1 sentence, concrete).",
      "targetCriteria": "What success looks like (1 sentence).",
      "measurableCriteria": "Data collection method + threshold.",
      "evidence": ["short reason from inputs", "another reason"]
    }
  ],
  "accommodations": [
    {
      "type": "presentation|response|setting|timing|behavioural",
      "description": "What the accommodation IS.",
      "frequency": "always|daily|weekly|as_needed",
      "rationale": "Why this learner — cite a strength / challenge / score.",
      "priority": 1-5
    }
  ],
  "services": [
    {
      "serviceType": "SPED|SLP|OT|PT|COUNSELING|ABA|BEHAVIOUR_SUPPORT",
      "minutesPerWeek": 0-300,
      "frequency": "weekly|biweekly|monthly",
      "location": "school|home|telehealth|community",
      "rationale": "Short justification from the inputs."
    }
  ],
  "risks": ["short risk #1", "short risk #2"]
}

Rules summary:
  - 3-5 goals per active domain (math + ela + at least 1 SEL or speech goal
    when those signals are weak in the baseline). Total goals 3-24.
  - 1-12 accommodations, with priority 1 reserved for "if this isn't in
    place the learner can't access the curriculum".
  - services is OPTIONAL; only include items you can justify.
  - risks SHOULD be present for any low-evidence recommendation."""

    return system_prompt, user_prompt


# ── Validation ─────────────────────────────────────────────────────


def validate_iep_draft(raw: dict[str, Any]) -> tuple[IepDraftPayload | None, list[str]]:
    try:
        payload = IepDraftPayload.model_validate(raw)
    except ValidationError as exc:
        errors: list[str] = []
        for err in exc.errors():
            loc = ".".join(str(x) for x in err.get("loc", ()))
            msg = err.get("msg", "validation error")
            errors.append(f"{loc}: {msg}")
        return None, errors

    # Domain whitelist (we allow ALLOWED_DOMAINS only — anything else
    # marks a hallucinated domain).
    bad_domains: list[str] = []
    for idx, g in enumerate(payload.goals):
        if g.domain not in ALLOWED_DOMAINS:
            bad_domains.append(f"goals[{idx}].domain={g.domain}")
    if bad_domains:
        return None, ["unknown goal domains: " + ", ".join(bad_domains)]

    # Service type whitelist.
    bad_services: list[str] = []
    for idx, s in enumerate(payload.services):
        if s.serviceType not in ALLOWED_SERVICE_TYPES:
            bad_services.append(f"services[{idx}].serviceType={s.serviceType}")
    if bad_services:
        return None, ["unknown service types: " + ", ".join(bad_services)]

    # Accommodation type whitelist.
    bad_accoms: list[str] = []
    for idx, a in enumerate(payload.accommodations):
        if a.type not in ALLOWED_ACCOMMODATION_TYPES:
            bad_accoms.append(f"accommodations[{idx}].type={a.type}")
    if bad_accoms:
        return None, ["unknown accommodation types: " + ", ".join(bad_accoms)]

    return payload, []


# ── ADR 0010 — evidence-snapshot contract ──────────────────────────


def build_iep_draft_prompt_from_snapshot(snapshot: dict[str, Any]) -> tuple[str, str]:
    """Prompt pair for the immutable evidence-snapshot contract (ADR 0010).

    The snapshot is the web BFF's frozen ``EvidenceSnapshotPayload``: role
    assessments with ids + submission versions, the learner baseline with
    per-domain scores, learning-profile and existing-IEP versions, field
    provenance, and evidence that is missing / waived / conflicting. Rules
    mirror the web drafter: decision support only, never state eligibility /
    diagnosis / placement, conflicts stay ranges, every recommendation cites
    snapshot source ids.
    """

    learner = snapshot.get("learner") or {}
    baseline = snapshot.get("baseline") or {}
    domain_scores = baseline.get("domainScores") or {}
    assessments = snapshot.get("assessments") or []
    existing = snapshot.get("existingIep")
    conflicts = snapshot.get("conflicts") or []
    missing = snapshot.get("missingEvidence") or []

    score_lines = [
        f"  - {subj}: {row.get('correct', '?')}/{row.get('total', '?')} correct"
        for subj, row in domain_scores.items()
        if isinstance(row, dict)
    ] or ["  - (no per-domain baseline scores in the snapshot)"]
    assessment_lines = [
        f"  - {a.get('respondentRole', '?')} (id {a.get('id', '?')}, submission v{a.get('submissionVersion', '?')}): "
        + ", ".join(f"{k}={v!r}" for k, v in list((a.get("responses") or {}).items())[:12])
        for a in assessments
        if isinstance(a, dict)
    ] or ["  - (no completed team assessments)"]
    conflict_lines = [
        f"  - {c.get('field', '?')}: " + "; ".join(
            f"{v.get('role', '?')} reported {v.get('value')!r}" for v in (c.get("values") or []) if isinstance(v, dict)
        )
        for c in conflicts
        if isinstance(c, dict)
    ]
    missing_lines = [
        f"  - {m.get('evidenceType', '?')}: {m.get('status', '?')}" for m in missing if isinstance(m, dict)
    ]
    existing_block = ""
    if isinstance(existing, dict):
        existing_block = (
            "\n## Existing IEP (version "
            + str(existing.get("versionNumber"))
            + ")\n"
            + "\n".join(
                f"  - goal {g.get('id', '?')} [{g.get('domain', '?')}]: {g.get('text', '')[:160]}"
                for g in (existing.get("goals") or [])
                if isinstance(g, dict)
            )
        )

    system_prompt = f"""You are AIVO's IEP drafter operating on a FROZEN evidence snapshot.
You are decision-SUPPORT, not the decision. Hard rules:
- Never state or imply eligibility, a diagnosis, or a placement decision.
- Conflicting evidence is presented as a conditioned range and flagged for
  the team — never averaged, never silently resolved.
- Every goal, accommodation, and service must cite snapshot source ids in
  its evidence list; omit anything you cannot justify from the snapshot.
- Anything uncertain belongs in risks[] for the human team.

## Learner
- Grade: {learner.get('grade', 'unspecified')} · Functioning level: {learner.get('functioningLevel', 'unspecified')}

## Baseline domain scores
{chr(10).join(score_lines)}

## Team assessments (frozen submissions)
{chr(10).join(assessment_lines)}
{existing_block}

## Conflicting evidence (present as ranges; list in risks[])
{chr(10).join(conflict_lines) if conflict_lines else '  - none recorded'}

## Missing / waived evidence (acknowledge in risks[])
{chr(10).join(missing_lines) if missing_lines else '  - none recorded'}

## Output rules
Return ONE JSON object exactly matching the schema in the user prompt. No code fences."""

    # The output schema is identical to the legacy path — reuse its user prompt.
    _, user_prompt = build_iep_draft_prompt_from_minimized(
        minimize_iep_draft_inputs(
            parent_assessment=None, learning_profile=None, domain_scores=None, iep_context=None
        )
    )
    return system_prompt, user_prompt
