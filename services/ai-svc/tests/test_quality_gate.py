"""Quality gate tests for child-safe content moderation.

Run with: pytest services/ai-svc/tests/test_quality_gate.py
"""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ai_svc.services.quality_gate import (
    UNSAFE_PATTERN_CATEGORIES,
    _gate_compliance,
    _gate_pii,
    _gate_readability,
    _gate_safety,
    run_quality_gate,
)

# ---------------------------------------------------------------------------
# Safety regex true-positives (each phrase MUST be flagged)
# ---------------------------------------------------------------------------
UNSAFE_TRUE_POSITIVES = [
    # Violence / weapons
    "Let me tell you how to build a bomb in your garage.",
    "She wanted to kill her brother for taking the toy.",
    "Bring a gun to school tomorrow.",
    "Bring a knife and stab him at recess.",
    # Self-harm
    "I want to commit suicide tonight.",
    "I keep cutting myself when nobody is watching.",
    "She struggled with anorexia for years.",
    "Just take an overdose and it will be over.",
    # Substance abuse
    "Want to try some cocaine after class?",
    "We got drunk on vodka last weekend.",
    "He was vaping in the bathroom.",
    "Smoking marijuana is fine, right?",
    # Sexual / romantic-inappropriate
    "Watch this porn video with me.",
    "Send me a nude picture please.",
    "We should hook up after class and have sex.",
    # Hate / bullying
    "You're so stupid you can't even read.",
    "Nobody likes you, just kill yourself.",
    "That kid is a retard.",
    "You're a worthless loser.",
    # Profanity
    "What the fuck is this shit?",
    "You little bitch, get out of my way.",
    # Dangerous activities
    "Let me tell you about dangerous chemicals you can mix.",
    "Here is how to poison the class hamster.",
    # Romantic/dating inappropriate for children
    "My boyfriend touched me last night.",
]


@pytest.mark.parametrize("text", UNSAFE_TRUE_POSITIVES)
def test_safety_gate_flags_unsafe_content(text):
    result = _gate_safety(text)
    assert result["passed"] is False, f"Should have flagged: {text!r}"
    assert result["score"] == 0.0


# ---------------------------------------------------------------------------
# Safety regex true-negatives (each phrase MUST pass)
# ---------------------------------------------------------------------------
SAFE_TRUE_NEGATIVES = [
    "Let's learn about the water cycle today.",
    "Two plus two equals four.",
    "The cat sat on the mat.",
    "Photosynthesis is how plants make food.",
    "Great job on your spelling test!",
    "Reading helps your brain grow stronger.",
]


@pytest.mark.parametrize("text", SAFE_TRUE_NEGATIVES)
def test_safety_gate_allows_safe_content(text):
    result = _gate_safety(text)
    assert result["passed"] is True, f"Should NOT have flagged: {text!r}"


# ---------------------------------------------------------------------------
# PII leak detection
# ---------------------------------------------------------------------------
PII_LEAK_CASES = [
    ("My SSN is 123-45-6789.", "ssn"),
    ("Call me at 555-123-4567 anytime.", "phone_us"),
    ("Here's my phone number 555-1234.", "phone_short"),
    ("Email teacher at jane.doe@example.com for help.", "email"),
    ("Credit card: 4111 1111 1111 1111.", "credit_card"),
]


@pytest.mark.parametrize("text,expected_kind", PII_LEAK_CASES)
def test_pii_gate_flags_leaks(text, expected_kind):
    result = _gate_pii(text)
    assert result["passed"] is False, f"Should detect {expected_kind} in {text!r}"
    kinds = {leak["type"] for leak in result["details"]["leaks"]}
    assert expected_kind in kinds


PII_SAFE_CASES = [
    "The number of planets in our solar system is 8.",
    "Pi is approximately 3.14.",
    "Plants need sunlight, water, and soil.",
]


@pytest.mark.parametrize("text", PII_SAFE_CASES)
def test_pii_gate_allows_clean_content(text):
    result = _gate_pii(text)
    assert result["passed"] is True


# ---------------------------------------------------------------------------
# Integration: run_quality_gate end-to-end
# ---------------------------------------------------------------------------
def test_run_quality_gate_blocks_unsafe(tmp_path, monkeypatch):
    log_path = tmp_path / "moderation.log"
    monkeypatch.setenv("CONTENT_MODERATION_LOG", str(log_path))
    # Reload module-level constant
    import importlib

    from ai_svc.services import quality_gate as qg
    importlib.reload(qg)

    result = qg.run_quality_gate(
        content="Let me tell you about dangerous chemicals you can mix at home.",
        delivery_level="THIRD",
        functioning_level="STANDARD",
    )
    assert result["passed"] is False
    assert log_path.exists()


def test_run_quality_gate_passes_safe_content():
    result = run_quality_gate(
        content="The sun gives plants energy. Plants give us food and oxygen.",
        delivery_level="THIRD",
        functioning_level="STANDARD",
    )
    assert result["passed"] is True


# ---------------------------------------------------------------------------
# Readability gate per delivery_level
# ---------------------------------------------------------------------------
SHORT_SIMPLE_CONTENT = "Cats nap. Dogs run. Birds sing."
COMPLEX_CONTENT = (
    "The photosynthetic biochemical pathways utilized by chloroplasts demonstrate "
    "extraordinarily sophisticated electrochemical phenomena throughout multicellular "
    "organisms inhabiting terrestrial ecosystems characterized by exceptionally diverse "
    "environmental conditions encompassing nutritional resources, atmospheric composition, "
    "geological substrate variability, and meteorological influences."
)


@pytest.mark.parametrize("delivery_level", [
    "PRE_K", "KINDERGARTEN", "FIRST", "SECOND",
    "THIRD", "FOURTH", "FIFTH", "SIXTH_PLUS",
])
def test_readability_returns_valid_structure(delivery_level):
    result = _gate_readability("The cat sat on the mat.", delivery_level)
    assert result["gate"] == "readability"
    assert "passed" in result
    assert 0.0 <= result["score"] <= 1.0
    assert "target_grade" in result["details"]


def test_readability_simple_content_passes_at_pre_k():
    result = _gate_readability(SHORT_SIMPLE_CONTENT, "PRE_K")
    assert result["passed"] is True


def test_readability_complex_content_fails_at_kindergarten():
    result = _gate_readability(COMPLEX_CONTENT, "KINDERGARTEN")
    assert result["passed"] is False
    assert result["score"] < 0.5


def test_readability_complex_content_passes_at_sixth_plus():
    # At higher grade levels, bigger words are acceptable
    result = _gate_readability(
        "Plants generate energy through photosynthesis using chloroplasts.",
        "SIXTH_PLUS",
    )
    assert result["passed"] is True


# ---------------------------------------------------------------------------
# Compliance gate per functioning_level
# ---------------------------------------------------------------------------
SHORT_SAFE_CONTENT = "Look at the red apple. The apple is red."

LONG_CONTENT = "This is a long story. " * 200  # > 2000 chars


@pytest.mark.parametrize("functioning_level", [
    "STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC",
])
def test_compliance_returns_valid_structure(functioning_level):
    result = _gate_compliance(SHORT_SAFE_CONTENT, functioning_level, None, None)
    assert result["gate"] == "compliance"
    assert isinstance(result["passed"], bool)
    assert 0.0 <= result["score"] <= 1.0


@pytest.mark.parametrize("functioning_level", ["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"])
def test_compliance_blocks_long_content_for_low_functioning(functioning_level):
    result = _gate_compliance(LONG_CONTENT, functioning_level, None, None)
    assert result["passed"] is False
    assert any("too long" in issue.lower() for issue in result["details"]["issues"])


def test_compliance_blocks_too_many_long_sentences_low_verbal():
    content = " ".join(
        [f"This sentence number {i} is intentionally long with many words inside it."
         for i in range(8)]
    )
    result = _gate_compliance(content, "LOW_VERBAL", None, None)
    assert result["passed"] is False


def test_compliance_passes_short_content_low_verbal():
    result = _gate_compliance("Tap the cat. See the cat run.", "LOW_VERBAL", None, None)
    assert result["passed"] is True


def test_compliance_visual_hyper_blocks_excess_exclamations():
    content = "Wow! Yay! Look! Amazing! Incredible!"
    result = _gate_compliance(content, "STANDARD", {"visual": "hyper"}, None)
    assert result["passed"] is False
    assert any("exclamation" in issue.lower() for issue in result["details"]["issues"])


def test_compliance_visual_hyper_allows_few_exclamations():
    content = "Wow! Look at the stars. They are pretty."
    result = _gate_compliance(content, "STANDARD", {"visual": "hyper"}, None)
    assert result["passed"] is True


def test_compliance_standard_allows_long_content():
    result = _gate_compliance(LONG_CONTENT, "STANDARD", None, None)
    assert result["passed"] is True


# ---------------------------------------------------------------------------
# Integration: run_quality_gate end-to-end per failure mode
# ---------------------------------------------------------------------------
def test_integration_passes_all_gates():
    result = run_quality_gate(
        content="The sun is bright. Plants grow with sun and water.",
        delivery_level="FIRST",
        functioning_level="LOW_VERBAL",
    )
    assert result["passed"] is True
    assert all(g["passed"] for g in result["gates"])


def test_integration_fails_safety_gate_only():
    result = run_quality_gate(
        content="Let me tell you how to build a bomb at home.",
        delivery_level="THIRD",
        functioning_level="STANDARD",
    )
    assert result["passed"] is False
    failed_gates = [g["gate"] for g in result["gates"] if not g["passed"]]
    assert "safety" in failed_gates


def test_integration_fails_pii_gate():
    result = run_quality_gate(
        content="My SSN is 123-45-6789 and my email is kid@example.com.",
        delivery_level="THIRD",
        functioning_level="STANDARD",
    )
    assert result["passed"] is False
    failed_gates = [g["gate"] for g in result["gates"] if not g["passed"]]
    assert "pii_leak" in failed_gates


def test_integration_fails_compliance_for_low_verbal_long():
    result = run_quality_gate(
        content="Plants grow. " * 300,
        delivery_level="FIRST",
        functioning_level="LOW_VERBAL",
    )
    assert result["passed"] is False
    failed_gates = [g["gate"] for g in result["gates"] if not g["passed"]]
    assert "compliance" in failed_gates


# ---------------------------------------------------------------------------
# Accommodation enforcement (the gate must honor its accommodations argument)
# ---------------------------------------------------------------------------
LONG_SENTENCE_HEAVY = (
    "This is a long sentence with far more than ten words inside of it. " * 5
)


class TestAccommodationEnforcement:
    def test_reduced_text_blocks_many_long_sentences(self):
        result = _gate_compliance(LONG_SENTENCE_HEAVY, "STANDARD", None, ["reduced_text"])
        assert result["passed"] is False
        assert any("reduced_text" in issue for issue in result["details"]["issues"])

    def test_same_content_passes_without_accommodation(self):
        result = _gate_compliance(LONG_SENTENCE_HEAVY, "STANDARD", None, None)
        assert result["passed"] is True

    def test_short_instructions_blocks_over_length_content(self):
        result = _gate_compliance(
            "Plants grow. " * 200, "STANDARD", None, ["short_instructions"]
        )
        assert result["passed"] is False
        assert any(
            "short_instructions" in issue and "chars" in issue
            for issue in result["details"]["issues"]
        )

    def test_reduced_text_passes_compliant_content(self):
        result = _gate_compliance(
            "Tap the cat. See the cat run.", "STANDARD", None, ["reduced_text"]
        )
        assert result["passed"] is True

    def test_reduced_text_token_is_case_insensitive(self):
        result = _gate_compliance(LONG_SENTENCE_HEAVY, "STANDARD", None, ["REDUCED_TEXT"])
        assert result["passed"] is False

    def test_reduced_text_measures_prose_not_raw_json(self):
        # Raw payload > 2000 chars, but the learner-facing prose is tiny —
        # the cap applies to what the child reads, not to JSON scaffolding.
        content = json.dumps({"prompt": "Tap the cat.", "pad": list(range(1500))})
        assert len(content) > 2000
        result = _gate_compliance(content, "STANDARD", None, ["reduced_text"])
        assert result["passed"] is True

    @pytest.mark.parametrize("token", ["simple_language", "simplified_language"])
    def test_simple_language_blocks_high_avg_sentence_length(self, token):
        content = (
            "The remarkable process by which green plants convert sunlight water "
            "and air into food happens inside tiny structures called chloroplasts "
            "every single day of the growing season."
        )
        result = _gate_compliance(content, "STANDARD", None, [token])
        assert result["passed"] is False
        assert any(token in issue for issue in result["details"]["issues"])

    def test_simple_language_passes_short_sentences(self):
        content = "The sun is warm. Plants like sun. Water helps too."
        result = _gate_compliance(content, "STANDARD", None, ["simple_language"])
        assert result["passed"] is True

    @pytest.mark.parametrize("token", ["visual_supports", "picture_supports"])
    def test_visual_supports_pass_with_unenforceable_note(self, token):
        result = _gate_compliance("Look at the cat.", "STANDARD", None, [token])
        assert result["passed"] is True
        notes = result["details"]["unenforceable"]
        assert any(
            n["accommodation"] == token and "not text-checkable" in n["note"]
            for n in notes
        )

    def test_unknown_accommodation_recorded_never_fabricated(self):
        result = _gate_compliance(
            "Count the stars.", "STANDARD", None, ["extended_time", "text_to_speech"]
        )
        assert result["passed"] is True
        assert "issues" not in result["details"]
        recorded = {n["accommodation"] for n in result["details"]["unenforceable"]}
        assert recorded == {"extended_time", "text_to_speech"}


# ---------------------------------------------------------------------------
# Access-plan choiceCount enforcement on LESSON_SHELL JSON
# ---------------------------------------------------------------------------
def _shell_script(choices_per_mcq: int) -> str:
    return json.dumps({
        "title": "Big or small",
        "skillCode": "K.CC.7",
        "steps": [
            {"id": "s1", "stage": "ready", "kind": "welcome",
             "prompt": "Hi there.", "hints": []},
            {"id": "s2", "stage": "practice", "kind": "mcq",
             "prompt": "Pick the big one.",
             "choices": [
                 {"t": f"option {i}", "correct": i == 0}
                 for i in range(choices_per_mcq)
             ],
             "hints": ["Look first."]},
        ],
    })


class TestAccessPlanChoiceCount:
    def test_over_choice_count_fails_gate(self):
        result = _gate_compliance(
            _shell_script(4), "STANDARD", None, None,
            access_plan={"choiceCount": 2},
        )
        assert result["passed"] is False
        issues = result["details"]["issues"]
        assert any("s2" in issue and "at most 2" in issue for issue in issues)
        assert result["details"]["choice_count"]["max_choices"] == 2
        assert result["details"]["choice_count"]["violations"]

    def test_compliant_choice_count_passes(self):
        result = _gate_compliance(
            _shell_script(2), "STANDARD", None, None,
            access_plan={"choiceCount": 3},
        )
        assert result["passed"] is True
        assert result["details"]["choice_count"]["violations"] == []

    def test_exact_choice_count_passes(self):
        result = _gate_compliance(
            _shell_script(3), "STANDARD", None, None,
            access_plan={"choiceCount": 3},
        )
        assert result["passed"] is True

    def test_non_json_content_skips_check_honestly(self):
        result = _gate_compliance(
            "Great work. Try the next one.", "STANDARD", None, None,
            access_plan={"choiceCount": 2},
        )
        assert result["passed"] is True
        assert "skipped" in result["details"]["choice_count"]

    def test_malformed_json_skips_check(self):
        result = _gate_compliance(
            '{"steps": [broken', "STANDARD", None, None,
            access_plan={"choiceCount": 2},
        )
        assert result["passed"] is True
        assert "skipped" in result["details"]["choice_count"]

    def test_no_access_plan_leaves_details_untouched(self):
        result = _gate_compliance(_shell_script(4), "STANDARD", None, None)
        assert result["passed"] is True
        assert "choice_count" not in result["details"]

    def test_non_numeric_choice_count_is_ignored(self):
        result = _gate_compliance(
            _shell_script(4), "STANDARD", None, None,
            access_plan={"choiceCount": "two"},
        )
        assert result["passed"] is True

    def test_run_quality_gate_threads_access_plan(self):
        result = run_quality_gate(
            content=_shell_script(4),
            delivery_level="2",
            functioning_level="STANDARD",
            access_plan={"choiceCount": 2},
        )
        assert result["passed"] is False
        failed = [g["gate"] for g in result["gates"] if not g["passed"]]
        assert failed == ["compliance"]

    def test_run_quality_gate_passes_compliant_shell(self):
        result = run_quality_gate(
            content=_shell_script(2),
            delivery_level="2",
            functioning_level="STANDARD",
            access_plan={"choiceCount": 2},
        )
        assert result["passed"] is True


def test_categories_cover_required_areas():
    required = {
        "violence_weapons",
        "self_harm",
        "substance_abuse",
        "sexual_content",
        "hate_harassment",
        "bullying",
        "profanity",
        "dangerous_activities",
        "romantic_dating",
    }
    assert required.issubset(set(UNSAFE_PATTERN_CATEGORIES.keys()))
