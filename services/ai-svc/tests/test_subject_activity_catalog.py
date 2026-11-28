"""subject-activity-catalog/1 — one activity catalog per subject for LESSON_SHELL prompts.

Pinned here:

1. COVERAGE. The 16 subjects and 14 tutors are read from
   ``packages/billing-entitlements/src/subjects.ts`` and ``tutors.ts`` (the
   authoritative lists), and every subject has a catalog that covers every
   template ai-svc holds, so any plan learning-svc sends gets a subject line
   for each step.
2. PER SUBJECT, for each band's default plan and every fixture plan: the
   prompt carries that subject's block, names only the planned templates,
   and the example lesson (pinned to the shared fixture) is unchanged.
3. SPEECH, LISTENING, MOVEMENT, PERFORMANCE: Echo, Cadence, Vigor and Lingua
   carry those activities on supported templates, each stand-in names the
   carrier it is waiting for, and the safety rules are in the prompt.
4. FALLBACK: an unknown subject gets no block, so the generic catalog alone
   applies, exactly as before.

No model is called.
"""

from __future__ import annotations

import copy
import json
import re
from pathlib import Path

import pytest

from ai_svc.prompts.tutor_personas import TUTOR_PERSONAS
from ai_svc.services import lesson_shell_activities as lsa, subject_activity_catalog as sac
from ai_svc.services.prompt_builder import build_content_generation_prompt

ROOT = Path(__file__).resolve().parents[3]
FIXTURE = json.loads(
    (ROOT / "packages/lesson-shell/fixtures/generated-activity-contract.json").read_text("utf-8")
)


def _union_members(path: Path, type_name: str) -> list[str]:
    text = path.read_text(encoding="utf-8")
    match = re.search(rf"export type {type_name}\s*=([^;]+);", text)
    assert match, f"{type_name} not found in {path}"
    return re.findall(r'"([a-z-]+)"', match.group(1))


SUBJECT_IDS = _union_members(ROOT / "packages/billing-entitlements/src/subjects.ts", "SubjectId")
TUTOR_KEYS = _union_members(ROOT / "packages/billing-entitlements/src/tutors.ts", "TutorKey")

# The subject label each subject's requests carry (the lesson-shell registry
# label, or the persona subject), and a topic that picks the subject when the
# label is a two-subject umbrella.
REQUEST_LABELS: dict[str, tuple[str, str]] = {
    "math": ("Math", "Comparing fractions (skill 4.NF.2)"),
    "reading": ("Reading & Writing", "Finding the main idea (skill ccss-ela.3.RI.2)"),
    "writing": ("Reading & Writing", "Writing an opinion paragraph (skill ccss-ela.4.W.1)"),
    "science": ("Science", "Plant life cycles (skill 3-LS1-1)"),
    "social-studies": ("Social Studies", "Branches of government (skill civics.5.1)"),
    "geography": ("Geography", "Reading a map legend (skill geo.3.1)"),
    "coding": ("Coding", "Loops (skill cs.4.loops)"),
    "speech": ("Speech", "The s sound at the start of words (skill speech.artic.s)"),
    "social": ("Feelings & SEL", "Naming feelings (skill sel.2.1)"),
    "music": ("Music", "Steady beat and rhythm (skill music.2.rhythm)"),
    "physical-education": ("Physical Education", "Balance (skill pe.3.balance)"),
    "world-languages": ("World Languages", "Spanish greetings (skill wl.es.1)"),
    "engineering": ("Engineering", "Testing a bridge design (skill ets1.4.1)"),
    "executive-function": (
        "Executive Function & Life Skills",
        "Breaking a task into steps (skill executive-function.4.1)",
    ),
    "life": ("Executive Function & Life Skills", "Counting coins to pay (skill life-skills.3.1)"),
    "art": ("Art", "Warm and cool colours (skill art.3.color)"),
}

BAND_GRADES = {"k5": "2", "6-8": "7", "9-12": "10"}


def _prompt(subject: str, topic: str, grade: str = "4", plan: dict | None = None) -> str:
    return build_content_generation_prompt(
        subject=subject,
        topic=topic,
        grade_target=grade,
        delivery_level=grade,
        functioning_level="STANDARD",
        brain_context={},
        content_type="LESSON_SHELL",
        activity_plan=plan,
    )[1]


def _block(prompt: str) -> str:
    start = prompt.index(sac.BLOCK_OPEN)
    return prompt[start:]


# ── 1. Coverage ──────────────────────────────────────────────────────────────


def test_the_authoritative_lists_are_16_subjects_and_14_tutors():
    assert len(SUBJECT_IDS) == 16 and len(set(SUBJECT_IDS)) == 16
    assert len(TUTOR_KEYS) == 14 and len(set(TUTOR_KEYS)) == 14


def test_every_subject_has_a_catalog_and_every_tutor_is_covered():
    assert sorted(sac.SUBJECT_CATALOGS) == sorted(SUBJECT_IDS)
    assert sorted({c.tutor for c in sac.SUBJECT_CATALOGS.values()}) == sorted(TUTOR_KEYS)
    assert sorted(REQUEST_LABELS) == sorted(SUBJECT_IDS)


@pytest.mark.parametrize("key", sorted(sac.SUBJECT_CATALOGS))
def test_each_catalog_covers_every_template_and_names_a_real_persona(key):
    catalog = sac.SUBJECT_CATALOGS[key]
    assert catalog.key == key
    assert sorted(catalog.guidance) == sorted(lsa.TEMPLATES)
    for tag, line in catalog.guidance.items():
        assert line.strip() and len(line) <= 320, (key, tag)
    persona = TUTOR_PERSONAS[catalog.persona_sku]
    assert persona["name"].lower() == catalog.tutor
    assert catalog.native, f"{key} has no native activity"
    for activity in catalog.native:
        assert activity.template in lsa.TEMPLATES, (key, activity.id)
        assert activity.mode in sac.MODES, (key, activity.id)
        assert activity.missing_kind is None or activity.missing_kind in sac.MISSING_KINDS


def test_two_subjects_differ_on_every_template():
    """A catalog that copies another subject's lines is the generic list again."""
    lines = {tag: [c.guidance[tag] for c in sac.SUBJECT_CATALOGS.values()] for tag in lsa.TEMPLATES}
    for tag, values in lines.items():
        assert len(set(values)) == len(values), tag


# ── 2. Per subject, in the prompt ────────────────────────────────────────────


@pytest.mark.parametrize("key", sorted(REQUEST_LABELS))
def test_a_request_label_resolves_to_its_subject(key):
    label, topic = REQUEST_LABELS[key]
    assert sac.resolve_subject_key(label, topic) == key
    assert sac.resolve_subject_key(key) == key


@pytest.mark.parametrize("key", sorted(REQUEST_LABELS))
@pytest.mark.parametrize("band", sorted(BAND_GRADES))
def test_each_subject_gets_its_block_for_each_band_and_the_example_is_unchanged(key, band):
    label, topic = REQUEST_LABELS[key]
    grade = BAND_GRADES[band]
    plan = lsa.default_activity_plan(grade, grade)
    prompt = _prompt(label, topic, grade)
    catalog = sac.SUBJECT_CATALOGS[key]
    block = _block(prompt)
    assert f"({catalog.label}, taught by " in block
    assert sac.SUBJECT_ACTIVITY_CATALOG_VERSION in block
    planned = {lsa.template_tag(s["template"]) for s in plan["slots"] if s["template"]}
    for tag in planned:
        assert f"- {tag}: {catalog.guidance[tag]}" in block, (key, tag)
    for tag in set(lsa.TEMPLATES) - planned:
        assert f"- {tag}: " not in block, (key, tag)
    # The subject block sits after the example, which stays the fixture-pinned one.
    assert prompt.index(sac.BLOCK_OPEN) > prompt.index(lsa.EXAMPLE_CLOSE)
    assert lsa.extract_lesson_example(prompt) == lsa.lesson_example(plan)


@pytest.mark.parametrize("key", sorted(REQUEST_LABELS))
def test_every_fixture_plan_renders_for_every_subject(key):
    label, topic = REQUEST_LABELS[key]
    for case in FIXTURE["cases"]:
        plan = copy.deepcopy(case["plan"])
        block = sac.build_subject_activity_block(label, plan, topic)
        tags = {lsa.template_tag(s["template"]) for s in plan["slots"] if s["template"]}
        named = set(re.findall(r"^- ([a-z-]+@\d+): ", block, re.M))
        assert named == tags, (key, case["name"])
        example = lsa.extract_lesson_example(_prompt(label, topic, plan=plan))
        assert example == case["example"], (key, case["name"])


def test_subject_block_comes_before_the_learner_profile_and_access_rules():
    prompt = build_content_generation_prompt(
        subject="Speech",
        topic="The s sound (skill speech.artic.s)",
        grade_target="2",
        delivery_level="2",
        functioning_level="STANDARD",
        brain_context={"access_plan": {"choiceCount": 2}},
        content_type="LESSON_SHELL",
    )[1]
    assert prompt.index(sac.BLOCK_OPEN) < prompt.index("Access-plan hard rules")


# ── 3. Speech, listening, movement and performance ──────────────────────────


def _native_modes(key: str) -> set[str]:
    return {a.mode for a in sac.SUBJECT_CATALOGS[key].native}


def test_echo_speaks_and_listens_cadence_listens_and_performs_vigor_moves():
    assert {"speak", "listen"} <= _native_modes("speech")
    assert {"listen", "perform"} <= _native_modes("music")
    assert "move" in _native_modes("physical-education")
    assert {"converse", "listen"} <= _native_modes("world-languages")


def test_speech_prompt_asks_for_spoken_practice_and_never_claims_a_check():
    plan = lsa.default_activity_plan("10", "10")  # the 9-12 plan has the speak step
    block = _block(_prompt("Speech", REQUEST_LABELS["speech"][1], "10"))
    assert "SAY IT ALOUD" in block
    assert "say-it-aloud (as explain-your-thinking@1)" in block
    assert "never tell the learner that their voice" in block
    assert lsa.validate_activity_plan(plan) == []


def test_music_prompt_rebuilds_and_performs_the_pattern_with_a_quiet_option():
    block = _block(_prompt("Music", REQUEST_LABELS["music"][1], "7"))  # 6-8 plan has order
    assert "CLAP THE PATTERN" in block
    assert "clap-the-pattern (as put-in-order@1)" in block
    assert "quiet way to perform" in block


def test_pe_prompt_moves_safely_off_screen_and_answers_on_screen():
    block = _block(_prompt("Physical Education", REQUEST_LABELS["physical-education"][1], "7"))
    assert "MOVE THEN ORDER" in block
    assert "move-then-order (as put-in-order@1)" in block
    assert "seated or adapted version" in block
    assert "Never ask for weight" in block


def test_every_stand_in_names_the_carrier_it_waits_for():
    requests = sac.missing_kind_requests()
    assert sorted(requests) == sorted(sac.MISSING_KINDS)
    assert "speech" in requests["listen"] and "music" in requests["listen"]
    assert requests["move"] == ["physical-education"]
    assert requests["perform"] == ["music"]
    assert {"speech", "world-languages", "reading"} <= set(requests["speak-scored"])
    for kind, subjects in requests.items():
        assert subjects, f"no subject waits for {kind}; drop it from MISSING_KINDS"


def test_native_activities_are_shown_only_when_their_template_is_planned():
    k5 = lsa.default_activity_plan("2", "2")  # no put-in-order, no speak
    block = sac.build_subject_activity_block("Physical Education", k5)
    assert "move-then-order" not in block and "move-and-tell" not in block
    assert "show-the-position (as draw-to-show@1)" in block


def test_sel_and_life_skills_never_ask_for_private_details():
    sel = sac.build_subject_activity_block("Feelings & SEL", lsa.default_activity_plan("4", "4"))
    assert "never ask about the learner's own family" in sel
    life = sac.build_subject_activity_block(
        "Executive Function & Life Skills",
        lsa.default_activity_plan("4", "4"),
        "Counting coins (skill life-skills.3.1)",
    )
    assert "(Life Skills, taught by Compass" in life
    assert "real address" in life


# ── 4. Fallback ──────────────────────────────────────────────────────────────


@pytest.mark.parametrize("subject", ["Underwater basket weaving", "", None, "Any subject"])
def test_an_unknown_subject_keeps_the_generic_catalog_only(subject):
    plan = lsa.default_activity_plan("4", "4")
    assert sac.resolve_subject_key(subject) is None
    assert sac.build_subject_activity_block(subject, plan) == ""
    prompt = _prompt(subject or "General", "Something (skill x.1)")
    assert sac.BLOCK_OPEN not in prompt
    assert "Template rules:" in prompt
    assert lsa.extract_lesson_example(prompt) == lsa.lesson_example(plan)


def test_umbrella_labels_default_to_the_tutor_s_authored_subject():
    assert sac.resolve_subject_key("Reading & Writing") == "reading"
    assert sac.resolve_subject_key("Executive Function & Life Skills") == "executive-function"
    assert sac.resolve_subject_key("Life Skills & Executive Function", "Making a budget") == "life"
    assert sac.resolve_subject_key("Reading & Writing", "Write a narrative") == "writing"


@pytest.mark.parametrize(
    ("label", "key"),
    [
        (TUTOR_PERSONAS[sku]["subject"], key)
        for sku, key in [
            ("ADDON_TUTOR_MATH", "math"),
            ("ADDON_TUTOR_ELA", "reading"),
            ("ADDON_TUTOR_SCIENCE", "science"),
            ("ADDON_TUTOR_HISTORY", "social-studies"),
            ("ADDON_TUTOR_CODING", "coding"),
            ("ADDON_TUTOR_SPEECH", "speech"),
            ("ADDON_TUTOR_SEL", "social"),
            ("ADDON_TUTOR_SOCIAL_STUDIES", "geography"),
            ("ADDON_TUTOR_ARTS", "music"),
            ("ADDON_TUTOR_PE_HEALTH", "physical-education"),
            ("ADDON_TUTOR_LANGUAGES", "world-languages"),
            ("ADDON_TUTOR_STEM_DESIGN", "engineering"),
            ("ADDON_TUTOR_LIFE_SKILLS", "executive-function"),
            ("ADDON_TUTOR_CREATIVE_WRITING", "art"),
        ]
    ],
)
def test_persona_subject_labels_resolve(label, key):
    assert sac.resolve_subject_key(label) == key
