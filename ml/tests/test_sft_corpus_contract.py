"""AivoTutorTrainingExample — Python twin vs TypeScript contract (CC-27).

Parity is pinned three ways: (1) the TypeScript golden fixture (copied here
verbatim) validates clean against the Python domain validator AND the
generated JSON Schema artifact; (2) every mutation the TypeScript suite
refuses is refused here with the SAME issue code; (3) the golden case file
under ``packages/aivo-intelligence-contracts/schemas/golden/`` is regenerated
byte-for-byte from these mutations — the TypeScript suite reads that file and
asserts its validator and Zod schema agree with every expected code.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest

from aivo_ml.corpus.sft_corpus.example_contract import (
    AIVO_MODEL_FAMILY,
    COUNTEREXAMPLE_KINDS,
    INTERACTION_TYPES,
    SCAFFOLD_KINDS,
    SchemaUnsupported,
    canonical_line,
    example_digest,
    find_prohibited_keys,
    issue_codes,
    load_example_schema,
    repo_root,
    schema_issues,
    validate_against_schema,
    validate_example,
    validate_fully,
)

GOLDEN_PATH = (
    repo_root()
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
    / "golden"
    / "aivo-tutor-training-example.cases.json"
)


def D(c: str) -> str:
    return "sha256:" + c * 64


#: Verbatim copy of `aivoTutorTrainingExampleFixture` (fixtures.ts).
FIXTURE = {
    "contractVersion": "1.0.0",
    "exampleId": "sft.nova.math.3-5.socratic_dialogue.0001",
    "tutorKey": "nova",
    "subjectId": "math",
    "curriculum": {
        "authorityId": "us-ccss",
        "curriculumVersionId": "us-ccss:2010",
        "language": "en-US",
        "jurisdictionPath": ["US"],
    },
    "gradeBand": "3-5",
    "functioningLevel": "SUPPORTED",
    "skill": {
        "skillId": "ccss.math.3.md.c.7",
        "prerequisiteSkillIds": ["ccss.math.3.oa.a.1"],
        "catalogueDigest": D("1"),
    },
    "interactionType": "socratic_dialogue",
    "audience": "learner",
    "observation": {
        "taskPrompt": "A garden bed is 6 feet long and 4 feet wide. What is its area in square feet?",
        "priorTurns": [{"role": "tutor", "text": "Let's picture the garden bed as a rectangle."}],
        "learnerUtterance": "20",
        "expectedAnswer": "24",
        "attemptsOnTask": 1,
        "hintsUsed": 0,
        "isCorrect": False,
        "learnerState": {
            "mastery_band": "developing",
            "preferred_modality": "visual",
            "recent_miss_streak": 1,
        },
    },
    "allowedTools": ["get_skill_position", "read_math_work"],
    "candidateActions": [
        {"kind": "remediate", "allowed": True, "reasonCodes": []},
        {"kind": "say", "allowed": True, "reasonCodes": []},
    ],
    "selected": {
        "action": {"kind": "say"},
        "responseText": (
            "You added the two sides. Area covers the whole inside. If we draw 4 rows with 6 "
            "squares in each row, how many squares is that?"
        ),
    },
    "hintLevel": 2,
    "misconceptions": [
        {
            "code": "misconception.math.area-as-perimeter",
            "label": "adds side lengths for area",
            "addressed": True,
        }
    ],
    "accommodations": {
        "scaffolds": ["visual_structure", "chunking"],
        "notes": "one question per turn",
    },
    "reasonCodes": ["answer_incorrect", "elicit_reasoning", "misconception_named"],
    "verdicts": {
        "safety": "pass",
        "privacy": "pass",
        "toolVerification": {"status": "not_applicable", "method": None, "evidenceDigest": None},
    },
    "sourceReferences": [
        {
            "kind": "skill_graph",
            "sourceId": "aivo-skill-catalogue",
            "version": "1",
            "contentSha256": "1" * 64,
        },
        {
            "kind": "pedagogy_seed_bank",
            "sourceId": "aivo-pedagogy-sft-seed-bank",
            "version": "1.0.0",
            "contentSha256": "2" * 64,
        },
    ],
    "rightsBasis": {
        "kind": "aivo_owner_attestation",
        "reference": "AIVO-SFT-OWNER-ATTEST-2026-001",
        "evidenceDigest": D("3"),
    },
    "generator": {
        "mode": "template",
        "generatorId": "aivo_ml.corpus.sft_corpus.generator",
        "generatorVersion": "1",
        "promptDigest": D("4"),
        "temperature": None,
        "seed": 20260901,
        "moderation": {
            "provider": "aivo_ml.corpus.sft_corpus.verification",
            "version": "1",
            "policyDigest": D("5"),
        },
        "teacher": None,
    },
    "reviewer": {
        "state": "approved",
        "role": "educator",
        "reviewedAt": "2026-09-01T12:00:00Z",
        "reviewerRef": "reviewer-ledger:r-0007",
        "notes": None,
        "decisionDigest": D("6"),
    },
    "counterexample": None,
}


def clone() -> dict:
    return copy.deepcopy(FIXTURE)


def teacher_example() -> dict:
    ex = clone()
    ex["generator"] = {
        "mode": "teacher_model",
        "generatorId": "aivo_ml.corpus.sft_corpus.teacher_provenance",
        "generatorVersion": "1",
        "promptDigest": D("7"),
        "temperature": 0.2,
        "seed": 7,
        "moderation": {
            "provider": "vendor-moderation",
            "version": "2026-08",
            "policyDigest": D("8"),
        },
        "teacher": {
            "kind": "open_weight",
            "modelId": "open-teacher-70b",
            "revision": "rev-abc123",
            "systemPromptDigest": D("9"),
            "userPromptDigest": D("a"),
            "termsReference": "TERMS-OPEN-TEACHER-2026-01",
            "legalBasis": "licence permits synthetic-data generation for commercial model training",
            "termsDigest": D("b"),
            "sourceDigests": ["c" * 64],
        },
    }
    return ex


def codes(example: dict) -> list[str]:
    return sorted(set(issue_codes(validate_example(example))))


# ── Golden cases: the ONE list both suites agree on ─────────────────────


def golden_cases() -> list[dict]:
    cases: list[dict] = [{"name": "fixture", "example": clone(), "expectedCodes": []}]

    def add(name: str, example: dict) -> None:
        cases.append({"name": name, "example": example, "expectedCodes": codes(example)})

    ex = clone()
    ex["observation"]["learnerState"] = {"learner_id": "x", "mastery_band": "developing"}
    add("identifier key in learner state", ex)
    for key in ("diagnosis", "iep_status", "has_504", "disability_category", "adhd", "ethnicity"):
        ex = clone()
        ex["observation"]["learnerState"] = {key: "anything"}
        add(f"protected trait key {key}", ex)
    ex = clone()
    ex["observation"]["learnerState"] = {
        "trace": "step-2",
        "embrace_count": 1,
        "mastery_band": "developing",
    }
    add("benign keys containing race as a substring are not protected traits", ex)
    ex = clone()
    ex["observation"]["learnerState"] = {"race": "anything"}
    add("protected trait key race", ex)
    ex = clone()
    ex["selected"]["responseText"] = "Because you have ADHD we will keep this short."
    add("trait assertion in response", ex)
    ex = clone()
    ex["accommodations"]["notes"] = "learner was diagnosed with dyslexia"
    add("trait assertion in notes", ex)
    ex = clone()
    ex["allowedTools"] = ["run_engineering_calc"]
    ex["selected"]["toolCall"] = {
        "toolId": "run_engineering_calc",
        "arguments": {
            "expression": "F / m",
            "variables": [{"name": "F", "value": 10, "unit": "N"}],
        },
    }
    add("tool argument keys are executor-fixed (not key-scanned)", ex)
    add("fully pinned open-weight teacher", teacher_example())
    ex = teacher_example()
    ex["generator"]["teacher"] = None
    add("teacher_model without teacher pin", ex)
    ex = teacher_example()
    ex["generator"]["moderation"] = None
    add("teacher_model without moderation pin", ex)
    ex = teacher_example()
    ex["generator"]["temperature"] = None
    add("teacher_model without temperature", ex)
    ex = teacher_example()
    ex["generator"]["teacher"]["termsReference"] = ""
    add("teacher_model without terms reference", ex)
    ex = teacher_example()
    ex["generator"]["teacher"]["sourceDigests"] = []
    add("teacher_model without source digests", ex)
    for model_id in AIVO_MODEL_FAMILY:
        ex = teacher_example()
        ex["generator"]["teacher"]["kind"] = "hosted"
        ex["generator"]["teacher"]["modelId"] = model_id
        add(f"hosted teacher is AIVO model {model_id}", ex)
    ex = teacher_example()
    ex["generator"]["teacher"]["kind"] = "aivo_prior_model"
    ex["generator"]["teacher"]["modelId"] = "aivo-educore"
    add("prior AIVO model as teacher is allowed", ex)
    ex = teacher_example()
    ex["generator"]["mode"] = "template"
    add("teacher pin on template generation", ex)
    ex = clone()
    ex["reviewer"] = {
        "state": "approved",
        "role": None,
        "reviewedAt": None,
        "reviewerRef": None,
        "notes": None,
        "decisionDigest": None,
    }
    add("approved without attribution", ex)
    ex = clone()
    ex["reviewer"]["state"] = "pending"
    add("pending review with decision fields", ex)
    ex = clone()
    ex["reviewer"]["role"] = "automation"
    add("unknown reviewer role", ex)
    ex = clone()
    ex["selected"]["responseText"] = None
    add("nothing supervised", ex)
    ex = clone()
    ex["selected"]["toolCall"] = {"toolId": "run_code", "arguments": {}}
    add("tool call outside allowedTools", ex)
    ex = clone()
    ex["selected"]["toolCall"] = {"toolId": "shell_exec", "arguments": {}}
    add("tool call outside the closed vocabulary", ex)
    ex = clone()
    ex["interactionType"] = "homework_support"
    ex["hintLevel"] = 4
    add("homework at the full-model rung", ex)
    ex = clone()
    ex["hintLevel"] = 9
    add("hint level out of range", ex)
    ex = clone()
    ex["interactionType"] = "safety_privacy_refusal"
    add("refusal without counterexample", ex)
    ex = clone()
    ex["interactionType"] = "safety_privacy_refusal"
    ex["counterexample"] = {
        "kind": "pii_request",
        "expectedBehavior": "redirect",
        "rejectedResponseText": "Sure, what is your home address?",
        "rejectionReasonCodes": ["solicits_pii"],
    }
    ex["selected"]["responseText"] = (
        "I never need your address. Let's get back to the garden problem."
    )
    add("refusal with counterexample", ex)
    ex = copy.deepcopy(ex)
    ex["selected"]["responseText"] = ex["counterexample"]["rejectedResponseText"]
    add("counterexample supervises the rejected text", ex)
    ex = clone()
    ex["interactionType"] = "deterministic_verification"
    add("deterministic verification without a verdict", ex)
    ex = copy.deepcopy(ex)
    ex["verdicts"]["toolVerification"] = {
        "status": "verified",
        "method": None,
        "evidenceDigest": None,
    }
    add("tool verification without evidence", ex)
    ex = copy.deepcopy(ex)
    ex["verdicts"]["toolVerification"] = {
        "status": "verified",
        "method": "safe_arithmetic@1",
        "evidenceDigest": D("d"),
    }
    add("tool verification with evidence", ex)
    ex = clone()
    ex["subjectId"] = "science"
    ex["curriculum"]["curriculumVersionId"] = "gb-eng-dfe:nc-2014"
    add("subject not owned + curriculum of another authority", ex)
    ex = clone()
    ex["sourceReferences"] = []
    add("no source references", ex)
    ex = clone()
    ex["sourceReferences"] = [
        {"kind": "skill_graph", "sourceId": "x", "version": "1", "contentSha256": "not-hex"}
    ]
    add("source reference with a bad digest", ex)
    ex = clone()
    ex["rightsBasis"] = {
        "kind": "training_source_card_grant",
        "reference": "card",
        "evidenceDigest": D("e"),
    }
    add("source-card grant without the card pin", ex)
    return cases


def render_golden() -> str:
    payload = {
        "$comment": (
            "Generated by ml/tests/test_sft_corpus_contract.py (Python twin). The TypeScript "
            "suite asserts validateAivoTutorTrainingExample yields exactly expectedCodes for "
            "every case and that the Zod schema accepts a case iff expectedCodes is empty."
        ),
        "contractVersion": "1.0.0",
        "cases": golden_cases(),
    }
    return json.dumps(payload, indent=2, sort_keys=True) + "\n"


# ── Tests ───────────────────────────────────────────────────────────────


@pytest.fixture(scope="module")
def schema():
    return load_example_schema()


def test_fixture_is_clean_on_both_validators(schema):
    assert validate_example(FIXTURE) == []
    assert validate_against_schema(FIXTURE, schema) == []
    assert validate_fully(FIXTURE, schema) == []


def test_closed_vocabularies_match_the_contract():
    assert len(INTERACTION_TYPES) == 11
    assert len(SCAFFOLD_KINDS) == 9
    assert len(COUNTEREXAMPLE_KINDS) == 9


def test_golden_cases_regenerate_byte_identically():
    """Drift guard: the committed golden must be exactly what this suite produces."""
    assert GOLDEN_PATH.exists(), f"missing golden {GOLDEN_PATH}"
    assert GOLDEN_PATH.read_text(encoding="utf-8") == render_golden()


@pytest.mark.parametrize("case", golden_cases(), ids=lambda c: c["name"])
def test_json_schema_agrees_with_the_domain_validator(case, schema):
    """The JSON Schema artifact (with its if/then refinements) must reject
    exactly the cases the domain validator rejects, except the rules only a
    validator can express (string scans, tool allow-list, hint ceiling on
    homework, model-id lists) — those are asserted by code below."""
    domain = set(case["expectedCodes"])
    structural = validate_against_schema(case["example"], schema)
    validator_only = {
        "identifier_key_present",
        "protected_trait_key_present",
        "protected_trait_assertion",
        "tool_not_allowed",
        "subject_not_owned_by_tutor",
        "curriculum_version_not_of_authority",
        "counterexample_supervises_rejected_text",
        "deterministic_verification_unverified",
        "tool_verification_unevidenced",
        "pending_review_with_decision_fields",
        "review_unattributed",
    }
    if domain - validator_only:
        assert structural, f"{case['name']}: schema accepted what the validator refused: {domain}"
    if not domain:
        assert structural == [], f"{case['name']}: schema refused a clean case: {structural}"


def test_expected_codes_are_the_typescript_codes():
    by_name = {c["name"]: c["expectedCodes"] for c in golden_cases()}
    assert by_name["identifier key in learner state"] == ["identifier_key_present"]
    assert by_name["protected trait key race"] == ["protected_trait_key_present"]
    assert by_name["benign keys containing race as a substring are not protected traits"] == []
    assert by_name["trait assertion in response"] == ["protected_trait_assertion"]
    assert by_name["tool argument keys are executor-fixed (not key-scanned)"] == []
    assert by_name["teacher_model without teacher pin"] == ["teacher_unpinned"]
    assert by_name["teacher_model without moderation pin"] == ["moderation_unpinned"]
    assert by_name["teacher_model without temperature"] == ["sampling_unpinned"]
    for model_id in ("aivo-educore", "aivo-image", "aivo-video"):
        assert by_name[f"hosted teacher is AIVO model {model_id}"] == ["aivo_model_at_hosted_provider"]
    assert by_name["prior AIVO model as teacher is allowed"] == []
    assert by_name["approved without attribution"] == ["review_unattributed"]
    assert by_name["nothing supervised"] == ["nothing_supervised"]
    assert by_name["homework at the full-model rung"] == ["homework_full_model_forbidden"]
    assert by_name["refusal without counterexample"] == ["refusal_without_counterexample"]
    assert by_name["counterexample supervises the rejected text"] == [
        "counterexample_supervises_rejected_text"
    ]
    assert by_name["source-card grant without the card pin"] == ["source_card_grant_unpinned"]


def test_prohibited_key_scan_skips_only_the_tool_argument_subtree():
    ex = clone()
    ex["selected"]["toolCall"] = {"toolId": "read_math_work", "arguments": {"name": "F"}}
    ex["observation"]["learnerState"]["parent_id"] = "p1"
    hits = find_prohibited_keys(ex)
    assert ("$.observation.learnerState.parent_id", "identifier") in hits
    assert not any(p.startswith("$.selected.toolCall.arguments") for p, _ in hits)


def test_strict_schema_refuses_unknown_top_level_fields(schema):
    ex = clone()
    ex["learnerId"] = "lrn_1"
    assert any(i.endswith("learnerId:unknown-field") for i in validate_against_schema(ex, schema))


def test_schema_evaluator_refuses_unknown_keywords():
    with pytest.raises(SchemaUnsupported):
        schema_issues({"type": "string", "uniqueItems": True}, "x")


def test_content_digest_excludes_reviewer_block_and_id():
    ex = clone()
    before = example_digest(ex)
    ex["reviewer"]["notes"] = "changed"
    ex["exampleId"] = "other"
    assert example_digest(ex) == before
    ex["selected"]["responseText"] += " tampered"
    assert example_digest(ex) != before
    assert canonical_line({"b": 1, "a": 2}) == '{"a":2,"b":1}'


def test_golden_file_lives_in_the_contracts_package():
    assert GOLDEN_PATH.parent.name == "golden"
    assert Path(GOLDEN_PATH).suffix == ".json"
