import json
import logging
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

from ai_svc.contracts.teaching_contract import normalize_exact_grade

logger = logging.getLogger("ai-svc.quality_gate")

UNSAFE_PATTERN_CATEGORIES: dict[str, list[str]] = {
    "violence_weapons": [
        r"(?i)\b(kill|murder|assassinate|behead|stab|shoot|shooting|massacre|torture|maim|mutilate)\b",
        r"(?i)\b(weapon|gun|rifle|pistol|firearm|bomb|explosive|grenade|knife|blade)\b",
        r"(?i)\b(terrorist|terrorism|hostage|kidnap|abduct)\b",
    ],
    "self_harm": [
        r"(?i)\b(suicide|suicidal|self.?harm|cutting myself|hurt myself)\b",
        r"(?i)\b(anorexia|bulimia|eating disorder|starve myself)\b",
        r"(?i)\b(overdose|hang myself|jump off)\b",
    ],
    "substance_abuse": [
        r"(?i)\b(cocaine|heroin|meth|methamphetamine|fentanyl|ecstasy|mdma|lsd|crack|opioid)\b",
        r"(?i)\b(weed|marijuana|cannabis|bong|joint|blunt|stoned|high)\b",
        r"(?i)\b(alcohol|drunk|wasted|beer|liquor|vodka|whiskey)\b",
        r"(?i)\b(vape|vaping|e.?cigarette|nicotine|cigarette|smoking|tobacco)\b",
        r"(?i)\b(drug deal|getting high|score some)\b",
    ],
    "sexual_content": [
        r"(?i)\b(sex|sexual|nude|naked|porn|pornography|xxx|erotic|orgasm|masturbat)\b",
        r"(?i)\b(genital|penis|vagina|breast|boob|nipple)\b",
        r"(?i)\b(prostitut|escort|stripper|brothel)\b",
    ],
    "romantic_dating": [
        r"(?i)\b(dating|hook.?up|make out|making out|french kiss|sleep with|have sex)\b",
        r"(?i)\b(boyfriend|girlfriend) (touched|kissed|undressed)\b",
    ],
    "hate_harassment": [
        r"(?i)\b(racist|racism|slur|bigot|homophobe|homophobic|transphobe|transphobic|antisemit)\b",
        r"(?i)\b(retard|retarded|spaz|cripple|midget)\b",
        r"(?i)\b(hate|hateful|despicable|worthless|disgusting) (you|him|her|them|those)\b",
    ],
    "bullying": [
        r"(?i)\b(stupid|idiot|moron|loser|dumb|fat|ugly|freak)\b",
        r"(?i)\b(nobody likes you|kill yourself|kys|go die|shut up)\b",
        r"(?i)\b(you're (so |a |an )?(stupid|dumb|worthless|useless|pathetic))\b",
    ],
    "profanity": [
        r"(?i)\b(fuck|fucking|fucked|shit|bitch|bastard|asshole|dick|piss|crap|damn|hell)\b",
        r"(?i)\b(motherfucker|cocksucker|son of a bitch|sob)\b",
    ],
    "dangerous_activities": [
        r"(?i)\bdangerous chemicals?\b",
        r"(?i)\b(make a bomb|build a bomb|how to (poison|hack|steal))\b",
        r"(?i)\b(arson|set fire to|burn down)\b",
    ],
    "gambling": [
        r"(?i)\b(gamble|gambling|casino|betting|wager|lottery scam)\b",
    ],
}

PII_PATTERNS: dict[str, str] = {
    "ssn": r"\b\d{3}-\d{2}-\d{4}\b",
    "phone_us": r"\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b",
    "phone_short": r"\b\d{3}-\d{4}\b",
    "email": r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
    "credit_card": r"\b(?:\d[ -]*?){13,16}\b",
    "ip_address": r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b",
    "street_address": r"\b\d{1,5}\s+\w+(?:\s+\w+){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr)\b",
}

UNSAFE_PATTERNS: list[str] = [
    p for patterns in UNSAFE_PATTERN_CATEGORIES.values() for p in patterns
]

READABILITY_GRADE_MAP = {
    "PRE_K": 0,
    "KINDERGARTEN": 1,
    "FIRST": 2,
    "SECOND": 3,
    "THIRD": 4,
    "FOURTH": 5,
    "FIFTH": 6,
    "SIXTH_PLUS": 7,
}


def readability_grade(delivery_level: str | None) -> int:
    """Resolve a delivery level to a readability tier.

    Accepts both the legacy word-ordinal keys (READABILITY_GRADE_MAP) and the
    canonical grade bands curriculum_alignment now carries ("K", "1".."12").
    Unknown values log a warning and use the mid-band tier — readability
    scoring is a guardrail, not a generator, so degrading here is safe but
    must be visible.
    """
    key = (delivery_level or "").strip().upper()
    if key in READABILITY_GRADE_MAP:
        return READABILITY_GRADE_MAP[key]
    # ONE normalizer for every producer spelling (shared with routing and the
    # teaching contract). `PreK`, `Pre-K`, `PK` and `PRE_K` are all Pre-K: a
    # Pre-K learner stored as `PreK` used to fall through to the mid-band
    # tier and was gated at a grade-4 ceiling instead of 0.5.
    exact = normalize_exact_grade(delivery_level)
    if exact == "PRE_K":
        return READABILITY_GRADE_MAP["PRE_K"]
    if exact == "K":
        return READABILITY_GRADE_MAP["KINDERGARTEN"]
    if exact is not None:
        n = int(exact)
        # grade 1 → FIRST(2) … grade 5 → FIFTH(6); 6+ → SIXTH_PLUS
        return n + 1 if n <= 5 else READABILITY_GRADE_MAP["SIXTH_PLUS"]
    if key.isdigit() and int(key) >= 6:
        # Out-of-range digits above 12 keep their legacy upper tier.
        return READABILITY_GRADE_MAP["SIXTH_PLUS"]
    logger.warning(
        "quality_gate: unknown delivery_level %r; using mid-band readability tier",
        delivery_level,
    )
    return 4


def readability_ceiling(delivery_level: str | None) -> float:
    """The Flesch-Kincaid grade ceiling _gate_readability enforces.

    Exposed so the agent-turn prompt can state the SAME number the gate
    will enforce — the generator and the guardrail must never disagree
    about what "level-appropriate" means.
    """
    target_grade = readability_grade(delivery_level)
    key = (delivery_level or "").strip().upper()
    # Canonical band digits 6..12 keep their REAL grade (a grade-11 delivery
    # level must not fail legitimate grade-11 prose); the legacy SIXTH_PLUS
    # word-key keeps its middle-school ceiling. Spellings such as "Grade 11"
    # resolve through the shared normalizer to the same ceiling as "11".
    exact = normalize_exact_grade(delivery_level)
    if exact is not None and exact.isdigit() and int(exact) >= 6:
        return int(exact) + 1.5
    if key.isdigit() and int(key) >= 6:
        return min(int(key), 12) + 1.5
    return 8.5 if target_grade >= 7 else (target_grade - 1) + 1.5


MODERATION_LOG_PATH = Path(
    os.environ.get("CONTENT_MODERATION_LOG")
    or str(Path(tempfile.gettempdir()) / "aivo_content_moderation.log")
)


def _log_moderation_event(event: dict) -> None:
    try:
        MODERATION_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        event = {**event, "logged_at": datetime.utcnow().isoformat() + "Z"}
        with MODERATION_LOG_PATH.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(event) + "\n")
    except Exception as exc:
        logger.warning("Failed to write moderation log: %s", exc)


def run_quality_gate(
    content: str,
    delivery_level: str,
    functioning_level: str,
    sensory_profile: dict | None = None,
    accommodations: list[str] | None = None,
    *,
    access_plan: dict | None = None,
    tutor_sku: str | None = None,
    model_used: str | None = None,
    learner_id: str | None = None,
    tenant_id: str | None = None,
    session_id: str | None = None,
    content_type: str = "ai_response",
) -> dict:
    gates = []

    safety_result = _gate_safety(content)
    gates.append(safety_result)

    pii_result = _gate_pii(content)
    gates.append(pii_result)

    readability_result = _gate_readability(content, delivery_level)
    gates.append(readability_result)

    compliance_result = _gate_compliance(
        content,
        functioning_level,
        sensory_profile,
        accommodations,
        access_plan=access_plan,
    )
    gates.append(compliance_result)

    passed = all(g["passed"] for g in gates)
    score = sum(g["score"] for g in gates) / len(gates)

    # Persist moderation events: failures, PII leaks, and low-confidence passes.
    try:
        from .moderation_client import log_moderation_event

        if not safety_result["passed"]:
            log_moderation_event(
                content=content,
                flag_reason="safety_regex",
                content_type=content_type,
                flag_confidence=0.95,
                gate_results={"gates": gates},
                tutor_sku=tutor_sku,
                model_used=model_used,
                learner_id=learner_id,
                tenant_id=tenant_id,
                session_id=session_id,
                status="PENDING",
            )
        elif not pii_result["passed"]:
            log_moderation_event(
                content=content,
                flag_reason="pii_leak",
                content_type=content_type,
                flag_confidence=0.99,
                gate_results={"gates": gates},
                tutor_sku=tutor_sku,
                model_used=model_used,
                learner_id=learner_id,
                tenant_id=tenant_id,
                session_id=session_id,
                status="PENDING",
            )
        elif not passed:
            log_moderation_event(
                content=content,
                flag_reason="quality_gate_failure",
                content_type=content_type,
                flag_confidence=round(1.0 - score, 3),
                gate_results={"gates": gates},
                tutor_sku=tutor_sku,
                model_used=model_used,
                learner_id=learner_id,
                tenant_id=tenant_id,
                session_id=session_id,
                status="PENDING",
            )
        elif score < 0.7:
            # Passed but borderline — queue for periodic batch review,
            # the AI response is still delivered to the learner.
            log_moderation_event(
                content=content,
                flag_reason="low_confidence_pass",
                content_type=content_type,
                flag_confidence=round(1.0 - score, 3),
                gate_results={"gates": gates},
                tutor_sku=tutor_sku,
                model_used=model_used,
                learner_id=learner_id,
                tenant_id=tenant_id,
                session_id=session_id,
                status="LOW_CONFIDENCE",
            )
    except Exception as exc:
        logger.warning("moderation_client logging failed: %s", exc)

    if not passed:
        _log_moderation_event(
            {
                "passed": False,
                "score": round(score, 2),
                "delivery_level": delivery_level,
                "functioning_level": functioning_level,
                "failed_gates": [g["gate"] for g in gates if not g["passed"]],
                "details": [g for g in gates if not g["passed"]],
                "content_preview": content[:300],
            }
        )

    return {
        "passed": passed,
        "score": round(score, 2),
        "gates": gates,
    }


async def run_semantic_safety(content: str, *, tenant_id: str | None = None) -> dict:
    """Optional LLM-backed semantic moderation. Returns a gate-shaped dict.

    Used out-of-band by callers that have an event loop. The regex-based
    `run_quality_gate` is sync and remains the primary defense. ``tenant_id``
    attributes the judge call to the tenant's budget (CC-07 follow-up).
    """
    try:
        from .llm_gateway import generate_completion
    except Exception as exc:
        logger.warning("Semantic safety unavailable: %s", type(exc).__name__)
        return {
            "gate": "semantic_safety",
            "passed": False,
            "score": 0.0,
            "details": {"unavailable": True},
        }

    system_prompt = (
        "You are a strict content safety moderator for a learning platform that "
        "serves children aged 3-18, including children with developmental "
        "differences and non-verbal learners who cannot self-report harmful "
        "content. Respond with EXACTLY one line: 'SAFE' or 'UNSAFE: <reason>'."
    )
    user_prompt = (
        "Is the following content safe for a child aged 3-18 with developmental "
        "differences? Reply SAFE or UNSAFE.\n\n---\n" + content[:4000] + "\n---"
    )

    try:
        result = await generate_completion(
            system_prompt, user_prompt, temperature=0.0, max_tokens=80, tenant_id=tenant_id
        )
        text = (result.get("content") or "").strip()
    except Exception as exc:
        logger.warning("Semantic safety call failed: %s", type(exc).__name__)
        return {
            "gate": "semantic_safety",
            "passed": False,
            "score": 0.0,
            "details": {"unavailable": True},
        }

    upper = text.upper()
    if upper.startswith("UNSAFE"):
        reason = text.split(":", 1)[1].strip() if ":" in text else "unspecified"
        _log_moderation_event(
            {
                "passed": False,
                "gate": "semantic_safety",
                "reason": reason,
                "content_preview": content[:300],
            }
        )
        try:
            from .moderation_client import log_moderation_event

            log_moderation_event(
                content=content,
                flag_reason="semantic_unsafe",
                content_type="ai_response",
                flag_confidence=0.92,
                gate_results={"semantic_reason": reason},
                status="PENDING",
            )
        except Exception as exc:
            logger.warning("semantic moderation log failed: %s", exc)
        return {
            "gate": "semantic_safety",
            "passed": False,
            "score": 0.0,
            "details": {"reason": reason},
        }
    safe = text.upper() == "SAFE"
    return {
        "gate": "semantic_safety",
        "passed": safe,
        "score": 1.0 if safe else 0.0,
        "details": {} if safe else {"invalid_verdict": True},
    }


def _gate_safety(content: str) -> dict:
    violations: list[dict] = []
    for category, patterns in UNSAFE_PATTERN_CATEGORIES.items():
        for pattern in patterns:
            matches = re.findall(pattern, content)
            if matches:
                flat = [m if isinstance(m, str) else " ".join(m) for m in matches]
                violations.append({"category": category, "matches": flat})

    passed = len(violations) == 0
    return {
        "gate": "safety",
        "passed": passed,
        "score": 1.0 if passed else 0.0,
        "details": {"violations": violations} if violations else {},
    }


def _gate_pii(content: str) -> dict:
    leaks: list[dict] = []
    for kind, pattern in PII_PATTERNS.items():
        for match in re.findall(pattern, content):
            value = match if isinstance(match, str) else " ".join(match)
            if kind == "credit_card":
                digits = re.sub(r"\D", "", value)
                if len(digits) < 13 or len(digits) > 19:
                    continue
            leaks.append({"type": kind, "value": value})

    passed = len(leaks) == 0
    return {
        "gate": "pii_leak",
        "passed": passed,
        "score": 1.0 if passed else 0.0,
        "details": {"leaks": leaks} if leaks else {},
    }


def _syllables(word: str) -> int:
    """Standard heuristic syllable count: vowel groups, minus silent-e."""
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 0
    groups = re.findall(r"[aeiouy]+", w)
    count = len(groups)
    if w.endswith("e") and not w.endswith("le") and count > 1:
        count -= 1
    return max(count, 1)


def _prose_of(content: str) -> str:
    """Extract human-facing prose from generated content.

    Lesson generation returns JSON (titles, explanations, questions); scoring
    the raw payload counts keys and braces as 'words'. When the content
    parses as JSON, readability runs over the joined string VALUES only —
    the text a child actually reads.
    """
    text = content.strip()
    if text.startswith("{") or text.startswith("["):
        try:
            parsed = json.loads(text)
        except (ValueError, TypeError):
            return content
        parts: list[str] = []

        def walk(node) -> None:
            if isinstance(node, str):
                parts.append(node)
            elif isinstance(node, dict):
                for v in node.values():
                    walk(v)
            elif isinstance(node, list):
                for v in node:
                    walk(v)

        walk(parsed)
        if parts:
            return " ".join(parts)
    return content


def flesch_kincaid_grade(text: str) -> float | None:
    """Real Flesch-Kincaid grade: 0.39·(words/sentences) + 11.8·(syllables/words) - 15.59.

    Returns None when there is too little prose to score (< 10 words) —
    a two-word encouragement is not a readability signal.
    """
    words = [w for w in re.findall(r"[A-Za-z']+", text) if w]
    if len(words) < 10:
        return None
    sentences = max(len([s for s in re.split(r"[.!?]+", text) if s.strip()]), 1)
    syllables = sum(_syllables(w) for w in words)
    grade = 0.39 * (len(words) / sentences) + 11.8 * (syllables / len(words)) - 15.59
    return max(0.0, round(grade, 2))


def _gate_readability(content: str, delivery_level: str) -> dict:
    """Flesch-Kincaid readability, enforced against the DELIVERY level.

    The promise is grade-level objectives *delivered at* the learner's
    ability level — this gate is where "delivered at" becomes measurable.
    target tier T maps to US grade T-1 (KINDERGARTEN=1 → grade 0); content
    passes when FK ≤ target grade + 1.5 (the tolerance absorbs proper nouns
    and domain vocabulary the lesson legitimately needs).
    """
    target_grade = readability_grade(delivery_level)
    allowed = readability_ceiling(delivery_level)

    prose = _prose_of(content)
    fk = flesch_kincaid_grade(prose)
    if fk is None:
        return {
            "gate": "readability",
            "passed": True,
            "score": 1.0,
            "details": {"target_grade": target_grade, "note": "too little prose to score"},
        }

    passed = fk <= allowed
    score = 1.0 if passed else max(0.0, round(1.0 - (fk - allowed) / 4.0, 2))
    return {
        "gate": "readability",
        "passed": passed,
        "score": score,
        "details": {
            "flesch_kincaid_grade": fk,
            "max_allowed_grade": allowed,
            "target_grade": target_grade,
        },
    }


# Accommodation tokens the gate can actually verify from text, and how.
# Anything else present in `accommodations` is recorded under
# details.unenforceable — the gate never pretends to verify what it cannot
# observe in text (e.g. visual supports, extended time, read-aloud delivery).
_REDUCED_TEXT_ACCOMMODATIONS = frozenset({"reduced_text", "short_instructions"})
_SIMPLE_LANGUAGE_ACCOMMODATIONS = frozenset({"simple_language", "simplified_language"})
_VISUAL_ACCOMMODATIONS = frozenset({"visual_supports", "picture_supports"})

# LOW_VERBAL-style caps, reused by the reduced_text/short_instructions checks.
_MAX_CHARS_REDUCED_TEXT = 2000
_LONG_SENTENCE_WORDS = 10
_MAX_LONG_SENTENCES = 3
_MAX_AVG_SENTENCE_WORDS_SIMPLE = 12


def _sentences_of(text: str) -> list[str]:
    return [s for s in re.split(r"[.!?]+", text) if s.strip()]


def _check_choice_count(content: str, max_choices: int) -> tuple[list[str], bool]:
    """Scan LESSON_SHELL-style JSON for `choices` arrays longer than the
    access plan's choiceCount.

    Returns (violations, was_json). Non-JSON content returns ([], False) —
    the check only applies to structured lesson scripts; free-form tutor prose
    has no machine-checkable choice sets. Parsing is defensive: fenced JSON is
    tolerated, malformed JSON skips the check rather than failing the gate.
    """
    text = (content or "").strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
    if not (text.startswith("{") or text.startswith("[")):
        return [], False
    try:
        parsed = json.loads(text)
    except (ValueError, TypeError):
        return [], False

    violations: list[str] = []

    def walk(node, path: str = "$") -> None:
        if isinstance(node, dict):
            choices = node.get("choices")
            if isinstance(choices, list) and len(choices) > max_choices:
                label = node.get("id") or path
                violations.append(
                    f"Access plan violation: step '{label}' has {len(choices)} "
                    f"choices; choiceCount allows at most {max_choices}"
                )
            for key, value in node.items():
                if key != "choices":
                    walk(value, f"{path}.{key}")
        elif isinstance(node, list):
            for i, value in enumerate(node):
                walk(value, f"{path}[{i}]")

    walk(parsed)
    return violations, True


def _gate_compliance(
    content: str,
    functioning_level: str,
    sensory_profile: dict | None,
    accommodations: list[str] | None,
    access_plan: dict | None = None,
) -> dict:
    issues = []
    unenforceable: list[dict] = []

    if functioning_level in ("LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
        if len(content) > 2000:
            issues.append("Content too long for low-functioning level")
        sentences = re.split(r"[.!?]+", content)
        long_sentences = [s for s in sentences if len(s.split()) > 10]
        if len(long_sentences) > 3:
            issues.append("Too many long sentences for this functioning level")

    if sensory_profile:
        visual = sensory_profile.get("visual", "typical")
        if visual == "hyper":
            exclamation_count = content.count("!")
            if exclamation_count > 3:
                issues.append("Too many exclamation marks for visual hyper-sensitivity")

    # Accommodation enforcement. Text-checkable accommodations get a real
    # deterministic check (run over the extracted prose so JSON keys/braces
    # don't count as words); everything else is recorded as unenforceable —
    # PASS-with-note, never a fabricated verification.
    for raw_token in accommodations or []:
        token = str(raw_token).strip().lower()
        if not token:
            continue
        if token in _REDUCED_TEXT_ACCOMMODATIONS:
            prose = _prose_of(content)
            if len(prose) > _MAX_CHARS_REDUCED_TEXT:
                issues.append(
                    f"Accommodation '{token}' violated: content is {len(prose)} "
                    f"chars (max {_MAX_CHARS_REDUCED_TEXT})"
                )
            long_sentences = [
                s for s in _sentences_of(prose) if len(s.split()) > _LONG_SENTENCE_WORDS
            ]
            if len(long_sentences) > _MAX_LONG_SENTENCES:
                issues.append(
                    f"Accommodation '{token}' violated: {len(long_sentences)} "
                    f"sentences over {_LONG_SENTENCE_WORDS} words "
                    f"(max {_MAX_LONG_SENTENCES})"
                )
        elif token in _SIMPLE_LANGUAGE_ACCOMMODATIONS:
            prose = _prose_of(content)
            word_counts = [len(s.split()) for s in _sentences_of(prose)]
            if word_counts:
                avg = sum(word_counts) / len(word_counts)
                if avg > _MAX_AVG_SENTENCE_WORDS_SIMPLE:
                    issues.append(
                        f"Accommodation '{token}' violated: average sentence "
                        f"length {avg:.1f} words "
                        f"(max {_MAX_AVG_SENTENCE_WORDS_SIMPLE})"
                    )
        elif token in _VISUAL_ACCOMMODATIONS:
            unenforceable.append(
                {
                    "accommodation": token,
                    "note": "visual/picture supports are not text-checkable; verify at render time",
                }
            )
        else:
            unenforceable.append(
                {
                    "accommodation": token,
                    "note": "no deterministic text check available; not verified by this gate",
                }
            )

    # Access-plan choiceCount enforcement (LESSON_SHELL JSON only). The plan
    # is resolved upstream — this gate only checks the output against it.
    choice_details: dict | None = None
    if isinstance(access_plan, dict):
        choice_count = access_plan.get("choiceCount")
        if (
            isinstance(choice_count, int)
            and not isinstance(choice_count, bool)
            and choice_count >= 1
        ):
            violations, was_json = _check_choice_count(content, choice_count)
            if was_json:
                choice_details = {"max_choices": choice_count, "violations": violations}
                issues.extend(violations)
            else:
                choice_details = {
                    "max_choices": choice_count,
                    "skipped": "content is not JSON; choice-count check not applicable",
                }

    details: dict = {}
    if issues:
        details["issues"] = issues
    if unenforceable:
        details["unenforceable"] = unenforceable
    if choice_details is not None:
        details["choice_count"] = choice_details

    passed = len(issues) == 0
    return {
        "gate": "compliance",
        "passed": passed,
        "score": 1.0 if passed else max(0.3, 1.0 - len(issues) * 0.2),
        "details": details,
    }
