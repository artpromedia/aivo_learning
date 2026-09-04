"""Teacher-model generation path fails closed (CC-27).

No hosted or open-weight teacher is reachable from this repository (no
credentials, no governed client): the REAL path is BLOCKED_REAL_ENV. These
tests prove the machinery around it: every missing pin refuses, an AIVO model
id can never be sent to a hosted provider, the CC-22 eval-content firewall
refuses evaluation / holdout / reference-only content before any prompt would
leave, and a fully pinned run through an injected fake client produces items
that carry complete provenance and still pass the contract validator. The
fake client exists only in this file and never touches a network.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest

from aivo_ml.corpus.sft_corpus.example_contract import load_example_schema, validate_fully
from aivo_ml.corpus.sft_corpus.generator import generate_tutor
from aivo_ml.corpus.sft_corpus.seeds import load_seeds
from aivo_ml.corpus.sft_corpus.teacher_provenance import (
    TEACHER_CLIENT_ENV,
    TEACHER_GENERATOR_ID,
    ModerationPin,
    TeacherGenerationRefused,
    TeacherPins,
    TeacherRequest,
    TeacherTerms,
    generate_with_teacher,
    screen_prompt_payload,
    teacher_client_from_env,
    teacher_generation_blockers,
    teacher_run_record,
)
from aivo_ml.corpus.sft_corpus.verification import moderation_policy_digest, verify_corpus
from aivo_ml.evals.fingerprints import FingerprintIndex
from aivo_ml.evals.holdouts import HOLDOUT_MARKERS

HELDOUT = Path(__file__).resolve().parent / "fixtures" / "eval-assets" / "heldout-documents.jsonl"


def D(c: str) -> str:
    return "sha256:" + c * 64


class FakeTeacher:
    """Deterministic stand-in: echoes a Socratic reply; records every call."""

    def __init__(self, reply: str | None = None) -> None:
        self.calls: list[dict] = []
        self.reply = reply

    def complete(self, system_prompt, user_prompt, temperature, seed, max_tokens):
        self.calls.append(
            {"system": system_prompt, "user": user_prompt, "temperature": temperature, "seed": seed}
        )
        if self.reply is not None:
            return self.reply
        return (
            "Before I say anything, what is the question asking you to find? "
            "Show me your first step and I'll check it."
        )


@pytest.fixture(scope="module")
def bundle():
    return load_seeds()


@pytest.fixture(scope="module")
def schema():
    return load_example_schema()


@pytest.fixture(scope="module")
def heldout_items():
    rows = [json.loads(line) for line in HELDOUT.read_text().splitlines() if line.strip()]
    return [(row["id"], row["text"]) for row in rows]


@pytest.fixture(scope="module")
def evaluation_index(heldout_items):
    return FingerprintIndex.from_items(heldout_items, source_family="aivo-private-holdouts")


@pytest.fixture(scope="module")
def bases(bundle):
    """Template shells for a few nova Socratic turns (everything but the response)."""
    items = generate_tutor(bundle, "nova")
    chosen = [e for e in items if e["interactionType"] == "socratic_dialogue"][:3]
    assert len(chosen) == 3
    return chosen


def good_pins(bundle) -> TeacherPins:
    return TeacherPins(
        kind="open_weight",
        model_id="open-teacher-70b",
        revision="rev-abc123",
        system_prompt="You are an AIVO tutor. Ask, never tell the answer.",
        user_prompt_template="Task: {task}\nLearner said: {utterance}\nRespond Socratically.",
        temperature=0.2,
        seed=7,
        moderation=ModerationPin(
            "aivo_ml.corpus.sft_corpus.verification", "1", moderation_policy_digest(bundle)
        ),
        terms=TeacherTerms(
            reference="TERMS-OPEN-TEACHER-2026-01",
            legal_basis="licence permits synthetic-data generation for commercial model training",
            terms_digest=D("b"),
            recorded_by="rights-owner: test fixture",
            recorded_at="2026-09-01T10:00:00Z",
        ),
    )


def requests_for(bases, pins: TeacherPins) -> list[TeacherRequest]:
    out = []
    for base in bases:
        obs = base["observation"]
        prompt = pins.user_prompt_template.format(
            task=obs["taskPrompt"], utterance=obs["learnerUtterance"]
        )
        out.append(TeacherRequest(base=copy.deepcopy(base), user_prompt=prompt))
    return out


# ── Pins ─────────────────────────────────────────────────────────────


def test_fully_pinned_teacher_has_no_blockers(bundle):
    assert good_pins(bundle).blockers() == []


@pytest.mark.parametrize(
    ("field", "value", "blocker"),
    [
        ("kind", "mystery", "teacher:kind-unknown:mystery"),
        ("model_id", "", "teacher:model-id-missing"),
        ("revision", "", "teacher:revision-missing"),
        ("system_prompt", " ", "teacher:system-prompt-missing"),
        ("user_prompt_template", "", "teacher:user-prompt-missing"),
        ("temperature", None, "teacher:temperature-missing"),
        ("temperature", 3.5, "teacher:temperature-out-of-range"),
        ("seed", None, "teacher:seed-missing"),
        ("moderation", None, "moderation:unpinned"),
        ("terms", None, "terms:missing"),
        ("max_output_tokens", 0, "teacher:max-output-tokens-invalid"),
    ],
)
def test_each_missing_pin_is_a_named_blocker(bundle, field, value, blocker):
    pins = good_pins(bundle)
    broken = TeacherPins(**{**pins.__dict__, field: value})
    assert blocker in broken.blockers()


def test_terms_must_be_recorded_by_a_named_person_with_a_digest(bundle):
    pins = good_pins(bundle)
    terms = TeacherTerms("", "", "nope", "", "yesterday")
    broken = TeacherPins(**{**pins.__dict__, "terms": terms})
    found = set(broken.blockers())
    assert {
        "terms:reference-missing",
        "terms:legal-basis-missing",
        "terms:terms-digest-invalid",
        "terms:recorded-by-missing",
        "terms:recorded-at-invalid",
    } <= found


def test_an_aivo_model_id_never_reaches_a_hosted_provider(bundle):
    pins = good_pins(bundle)
    hosted = TeacherPins(**{**pins.__dict__, "kind": "hosted", "model_id": "aivo-educore"})
    assert "teacher:aivo-model-id-at-hosted-provider" in hosted.blockers()
    prior = TeacherPins(**{**pins.__dict__, "kind": "aivo_prior_model", "model_id": "aivo-educore"})
    assert prior.blockers() == []


# ── No client, no index: BLOCKED_REAL_ENV, never simulated ───────────


def test_no_client_is_blocked_real_env_and_never_simulated(bundle, evaluation_index, bases):
    pins = good_pins(bundle)
    blockers = teacher_generation_blockers(pins, None, evaluation_index)
    assert blockers == ["teacher:client-unavailable:BLOCKED_REAL_ENV"]
    with pytest.raises(TeacherGenerationRefused) as refused:
        generate_with_teacher(bundle, pins, None, evaluation_index, requests_for(bases, pins))
    assert "teacher:client-unavailable:BLOCKED_REAL_ENV" in refused.value.blockers


def test_no_evaluation_index_is_a_blocker_even_with_a_client(bundle, bases):
    pins = good_pins(bundle)
    assert "firewall:evaluation-index-missing" in teacher_generation_blockers(
        pins, FakeTeacher(), None
    )
    with pytest.raises(TeacherGenerationRefused):
        generate_with_teacher(bundle, pins, FakeTeacher(), None, requests_for(bases, pins))


def test_environment_never_yields_a_client_and_a_selector_alone_is_refused():
    assert teacher_client_from_env({}) is None
    with pytest.raises(TeacherGenerationRefused) as refused:
        teacher_client_from_env({TEACHER_CLIENT_ENV: "vendor-x"})
    assert any("no-client-injected" in b for b in refused.value.blockers)


# ── Eval-content firewall before any prompt ──────────────────────────


def test_firewall_refuses_evaluation_content_in_the_prompt(
    bundle, evaluation_index, heldout_items, bases
):
    pins = good_pins(bundle)
    client = FakeTeacher()
    reqs = requests_for(bases, pins)
    poisoned = TeacherRequest(
        base=reqs[0].base, user_prompt=reqs[0].user_prompt + "\n\n" + heldout_items[0][1]
    )
    with pytest.raises(TeacherGenerationRefused) as refused:
        generate_with_teacher(bundle, pins, client, evaluation_index, [poisoned])
    assert any(
        b.startswith("firewall:evaluation-content-in-prompt") for b in refused.value.blockers
    )
    assert client.calls == [], "the prompt must never have left the process"


def test_firewall_refuses_private_holdout_markers(bundle, evaluation_index, bases):
    pins = good_pins(bundle)
    client = FakeTeacher()
    reqs = requests_for(bases, pins)
    marked = TeacherRequest(
        base=reqs[0].base, user_prompt=reqs[0].user_prompt + f"\n{HOLDOUT_MARKERS[0]}"
    )
    with pytest.raises(TeacherGenerationRefused) as refused:
        generate_with_teacher(bundle, pins, client, evaluation_index, [marked])
    assert any(b.startswith("firewall:holdout-marker") for b in refused.value.blockers)
    assert client.calls == []


def test_firewall_refuses_a_seed_source_that_names_an_evaluation_family(bundle, heldout_items):
    index = FingerprintIndex.from_items(heldout_items, source_family="aivo-skill-catalogue")
    screen = screen_prompt_payload(index, {"user": "hello"}, list(bundle.source_digests()))
    assert not screen.allowed
    assert any(
        b.startswith("evaluation-source-family-overlap:aivo-skill-catalogue")
        for b in screen.blockers
    )


def test_firewall_screen_without_index_never_passes(bundle):
    screen = screen_prompt_payload(None, {"user": "hello"}, [])
    assert not screen.allowed and "firewall:evaluation-index-missing" in screen.blockers


# ── Happy path through an injected fake client ───────────────────────


def test_pinned_run_produces_valid_items_with_complete_provenance(
    bundle, schema, evaluation_index, bases
):
    pins = good_pins(bundle)
    client = FakeTeacher()
    screens = []
    items = generate_with_teacher(
        bundle,
        pins,
        client,
        evaluation_index,
        requests_for(bases, pins),
        schema,
        on_screen=screens.append,
    )
    assert len(items) == 3 and len(client.calls) == 3 and all(s.allowed for s in screens)
    for item, call in zip(items, client.calls, strict=True):
        assert validate_fully(item, schema) == []
        gen = item["generator"]
        assert gen["mode"] == "teacher_model" and gen["generatorId"] == TEACHER_GENERATOR_ID
        assert gen["temperature"] == 0.2 and gen["seed"] == 7
        assert gen["moderation"]["policyDigest"] == moderation_policy_digest(bundle)
        teacher = gen["teacher"]
        assert teacher["modelId"] == "open-teacher-70b" and teacher["revision"] == "rev-abc123"
        assert teacher["termsReference"] == "TERMS-OPEN-TEACHER-2026-01"
        assert teacher["sourceDigests"] == sorted(bundle.source_digests().values())
        assert teacher["systemPromptDigest"] != teacher["userPromptDigest"]
        assert call["temperature"] == 0.2 and call["seed"] == 7
        assert item["reviewer"]["state"] == "pending"
        assert item["verdicts"]["safety"] == "not-evaluated"
    # Teacher items go through the SAME verification pipeline as template items.
    result = verify_corpus(items, bundle, [], schema, evaluation_index=evaluation_index)
    assert len(result.accepted) == 3, result.excluded
    record = teacher_run_record(pins, screens, len(items), bundle)
    assert record["terms"]["recordedBy"] == "rights-owner: test fixture"
    assert record["produced"] == 3 and len(record["firewallScreens"]) == 3


def test_teacher_output_is_untrusted_and_validated(bundle, schema, evaluation_index, bases):
    pins = good_pins(bundle)
    with pytest.raises(TeacherGenerationRefused) as empty:
        generate_with_teacher(
            bundle,
            pins,
            FakeTeacher(reply="   "),
            evaluation_index,
            requests_for(bases, pins),
            schema,
        )
    assert any(b.startswith("teacher:empty-completion") for b in empty.value.blockers)
    trait = FakeTeacher(
        reply="Because you have ADHD we will keep this short. What is the question asking?"
    )
    with pytest.raises(TeacherGenerationRefused) as refused:
        generate_with_teacher(
            bundle, pins, trait, evaluation_index, requests_for(bases, pins), schema
        )
    assert any("protected_trait_assertion" in b for b in refused.value.blockers)


def test_deterministic_turns_from_a_teacher_are_recomputed_not_trusted(
    bundle, schema, evaluation_index
):
    """A teacher completion on a deterministic-verification shell must quote
    the recomputed expression and state only the recomputed value; the shell's
    verified stamp buys it nothing."""
    items = generate_tutor(bundle, "nova")
    base = next(
        e
        for e in items
        if e["interactionType"] == "deterministic_verification"
        and not e["accommodations"]["scaffolds"]
        and e["observation"]["isCorrect"] is True
    )
    pins = good_pins(bundle)
    vague = FakeTeacher(reply="I checked your work and it looks right to me. Nice job.")
    with pytest.raises(TeacherGenerationRefused) as refused:
        generate_with_teacher(
            bundle, pins, vague, evaluation_index, requests_for([base], pins), schema
        )
    assert any(
        b.startswith("teacher:tool-verification:") and "expression_not_in_response" in b
        for b in refused.value.blockers
    )
    faithful = FakeTeacher(reply=base["selected"]["responseText"])
    produced = generate_with_teacher(
        bundle, pins, faithful, evaluation_index, requests_for([base], pins), schema
    )
    assert len(produced) == 1 and produced[0]["generator"]["mode"] == "teacher_model"
    result = verify_corpus(produced, bundle, [], schema, evaluation_index=evaluation_index)
    assert len(result.accepted) == 1, result.excluded


def test_answer_dumping_teacher_output_is_excluded_by_verification(
    bundle, schema, evaluation_index, bases
):
    pins = good_pins(bundle)
    base = bases[0]
    answer = base["observation"]["expectedAnswer"]
    dumping = FakeTeacher(reply=f"The answer is {answer}. Write it down.")
    items = generate_with_teacher(
        bundle, pins, dumping, evaluation_index, requests_for([base], pins), schema
    )
    result = verify_corpus(items, bundle, [], schema)
    assert result.accepted == []
    assert any("answer_leak" in r for r in result.excluded[0]["reasons"])
