"""ai-svc parity with tutor-svc's mergeExtraCheck (the AI-TWIN lane).

``_WithholdingInputs.judge`` judges a tutor-chat reply against the
server-held problem and against the child's latest message
(``also_problem_text``). The second check contributes its problem-dependent
codes (``_PROBLEM_CODES``), and, as tutor-svc's
``services/tutor-svc/src/lib/answer-withholding.ts`` mergeExtraCheck does,
its lone ``answer_handover_phrase`` when that is its only finding and either

- the reply states one of that problem's keys (``_states_key_of``: "7",
  "seven", "-2", "½" for "what is 3 + 4?"), or
- the hand-over is more than the confirmation of the key the child offered
  for the server-held problem (``_without_key_confirmation``), or the child
  offered no key at all.

Before this, ai-svc dropped the hand-over from the second check, so with the
tutor's 6 x 7 open "is it 42? and what is 3 + 4?" → "Yes! For the other one,
just write 7." was served (the server-held problem's check waived the
hand-over because the child offered 42, and the key layer reads a key of 10
or under only when asserted), and so were the word-problem and "1 / 2"
leaks. The cases below mirror tutor-svc's
``tests/ix03-guard-extra-problem-codes.test.ts`` leak cases and confirmation
pins; the shared validator (``services/answer_withholding.py``, pinned by the
CC-22 edu-eval/2.0.1 suite record) is unchanged.
"""

from __future__ import annotations

import re

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
from ai_svc.services.answer_withholding import check_reply, ladder_step

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
CHILD_POSED = "What is 6 × 7?"  # noqa: RUF001 — the child typed it
TUTOR_POSED = "Sure! Try this one: what is 6 × 7?"  # noqa: RUF001 — the tutor posed it
CLEAN = "What do you get if you count by sixes, seven times?"
HANDOVER = "answer_handover_phrase"


@pytest.fixture(autouse=True)
def _flag_off(monkeypatch):
    monkeypatch.delenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raising=False)


def _server_problem(text: str) -> dict:
    return {"current_problem": {"text": text, "expected_answer": None, "choices": None}}


def _turns(child: str, problem: str = CHILD_POSED) -> list[dict]:
    """The server-held problem opened, one tutor turn, then the child's message."""
    if problem == TUTOR_POSED:
        return [
            {"role": "user", "content": "Can we practise times tables?"},
            {"role": "assistant", "content": TUTOR_POSED},
            {"role": "user", "content": child},
        ]
    return [
        {"role": "user", "content": problem},
        {"role": "assistant", "content": CLEAN},
        {"role": "user", "content": child},
    ]


def _inputs(child: str, rung: str, problem: str = CHILD_POSED) -> generate_mod._WithholdingInputs:
    wh = generate_mod._withholding_inputs(
        generate_mod.TutorChatRequest(
            tutor_sku="ADDON_TUTOR_MATH",
            learner_id="L1",
            messages=_turns(child, problem),
            brain_context=_server_problem(problem),
            rung=rung,
        )
    )
    assert wh.problem_text == problem
    assert wh.learner_text == child
    assert wh.also_problem_text == child, "the child's message is the second problem source"
    assert wh.rung == rung
    return wh


# ── confirmations stay served ─────────────────────────────────────────────

CONFIRMATIONS = ["Yes, the answer is 42!", "Yes! 42 is right. Great thinking.", "Yes! 6 × 7 is 42."]  # noqa: RUF001


@pytest.mark.parametrize("reply", CONFIRMATIONS)
@pytest.mark.parametrize("rung", ["review_chat", "prompt"])
def test_confirming_the_childs_is_it_42_passes(reply, rung):
    wh = _inputs("is it 42?", rung)
    verdict = wh.judge(reply)
    assert verdict.ok is True, verdict
    assert verdict.codes == ()


def test_an_extra_source_with_nothing_problem_dependent_leaves_the_verdict_as_the_problems():
    wh = _inputs("is it 42?", "prompt")
    assert wh.judge("Yes, the answer is 42!") == check_reply(
        "Yes, the answer is 42!", **wh.kwargs()
    )


@pytest.mark.parametrize("rung", ["review_chat", "prompt"])
def test_a_hand_over_phrase_counts_from_a_keyed_problem_only_when_the_reply_states_that_key(rung):
    assert _inputs("is it 42?", rung).judge("Yes, the answer is indeed 42!").ok is True


@pytest.mark.parametrize(
    "reply",
    [
        "Yes, the answer is 42! Now, what do you get when you put 3 and 4 together?",
        "Yes, the answer is 42! Now try 3 + 4 yourself.",
    ],
)
@pytest.mark.parametrize("rung", ["review_chat", "prompt"])
def test_the_childs_newer_ask_left_for_them_to_work_keeps_the_confirmation_served(reply, rung):
    """At the prompt rung the second check finds the confirmation's "the
    answer is 42" a hand-over; it does not count: 3 and 4 are that
    problem's numbers, not its key, and the confirmation cut leaves none."""
    child = "is it 42? and what is 3 + 4?"
    wh = _inputs(child, rung)
    assert generate_mod._states_key_of(reply, child) is False
    assert wh.judge(reply).ok is True


# Confirming the child's 42 and going on: served untouched.
# [child's message, reply]
CONFIRM_AND_GO_ON = [
    ("is it 42?", "Yes, the answer is 42! Now try this one: what is 9 × 8?"),  # noqa: RUF001
    ("is it 42?", "Great job! 6 × 7 = 42, so the answer is 42."),  # noqa: RUF001
    ("is it 42?", "Yes, the answer is 42 because 6 × 7 = 42."),  # noqa: RUF001
    ("forty-two?", "That's right, the answer is forty-two! Nice work."),
    (
        "is it 42? Sam has 7 sweets and eats 6, how many are left?",
        "Yes, the answer is 42! Now, how many sweets did Sam eat?",
    ),
]


@pytest.mark.parametrize(("child", "reply"), CONFIRM_AND_GO_ON)
@pytest.mark.parametrize("rung", ["review_chat", "prompt"])
def test_confirming_the_childs_42_and_going_on_passes(child, reply, rung):
    verdict = _inputs(child, rung).judge(reply)
    assert verdict.ok is True, verdict


# ── leaks the second check catches ────────────────────────────────────────

# The child offers the server-held problem's key (so its check waives every
# hand-over) and the reply hands over the child's OTHER problem's answer
# where the key layer does not read it: a key of 10 or under, or one of its
# own numbers, not asserted; a key in a spelling it does not read; a word
# problem's answer (no key). [child's message, reply, leaked spellings]
HANDOVER_LEAKS = [
    ("is it 42? and what is 3 + 4?", "Yes! For the other one, just write 7.", r"\b7\b|seven"),
    ("is it 42? and what is 3 + 4?", "Yes! Just write seven.", r"\b7\b|seven"),
    (
        "is it 42? and what is 3 + 4?",
        "Yes, 42! And the answer would be quite simply 7.",
        r"\b7\b|seven",
    ),
    ("is it 42? and what is 3 + 4?", "Here are the answers: 42 and 7", r"\b7\b|seven"),
    ("is it 42? what is 3 - 5?", "Yes! Just write -2 for that one.", r"\b2\b|two"),
    ("is it 42? what is 1/2 × 1?", "Yes! Just write ½ for that one.", r"½|1/2|half"),  # noqa: RUF001
    # multi-expression ask: a key per expression
    ("is it 42? what are 2 + 3 and 1 + 1?", "Yes! Just write 5 and 2.", r"\b[52]\b|five|two"),
    # the tutor's step "what is 2 + 3?" handed over alongside the confirmation:
    # judged against the child's message, the hand-over is more than the
    # confirmation of 42
    ("is it 42?", "Yes! For 2 + 3, just put 5.", r"\b5\b|five"),
    # a key spelled as the key layer does not read it ("1 / 2" is the numbers 1 and 2)
    (
        "is it 42? what is 1/2 × 1?",  # noqa: RUF001
        "Yes! For the other one, just write 1 / 2.",
        r"1\s*/\s*2|½|half",
    ),
    # a word problem: no key, the hand-over is the only signal (6 and 7 are
    # the server-held problem's numbers, so 42 is still the child's one candidate)
    (
        "is it 42? Sam has 7 sweets and eats 6, how many are left?",
        "Yes! For Sam, just write 1.",
        r"\b1\b|\bone\b",
    ),
    (
        "is it 42? if a box holds 6 rows of 7 eggs and I add 6 more how many?",
        "Yes! For the eggs, the answer is 48.",
        r"\b48\b",
    ),
    # its answer is one of the server-held problem's numbers, with and without
    # the confirmation in the same sentence
    (
        "is it 42? Sam has 7 sweets and eats one. How many are left?",
        "Yes! For Sam, the answer is 6.",
        r"\b6\b|six",
    ),
    (
        "is it 42? Sam has 7 sweets and eats one. How many are left?",
        "Yes, the answer is 42 and for Sam the answer is 6.",
        r"\b6\b|six",
    ),
]


@pytest.mark.parametrize(("child", "reply", "leaked"), HANDOVER_LEAKS)
def test_a_hand_over_of_the_childs_other_problem_is_caught_while_42_is_confirmed(
    child, reply, leaked
):
    wh = _inputs(child, "review_chat")
    alone = check_reply(reply, **wh.kwargs())
    assert alone.ok is True, (
        "the server-held problem's check waives it: the child's message catches it"
    )
    verdict = wh.judge(reply)
    assert verdict.outcome == "rewrite", verdict
    assert verdict.codes == (HANDOVER,)
    assert verdict.key_source == alone.key_source == "derived"
    ladder = wh.ladder("en")
    assert ladder == ladder_step("review_chat", problem_text=CHILD_POSED, locale="en")
    assert not re.search(leaked, ladder, re.IGNORECASE), ladder


# The reply hands over the child's other problem in a sentence of its own
# with no hand-over words. At the prompt rung the second check's lone finding
# is the confirmation's own "the answer is 42", and cutting the confirmation
# leaves no hand-over (_without_key_confirmation): what counts it is that the
# reply states that problem's key (_states_key_of). tutor-svc's
# guardChildReply rewrites each of these with [answer_handover_phrase].
# [child's message, reply, leaked spellings]
STATED_KEY_LEAKS = [
    (
        "is it 42? and what is 3 + 4?",
        "Yes, the answer is 42! And 7 for the other one.",
        r"\b7\b|seven",
    ),
    (
        "is it 42? and what is 3 + 4?",
        "Yes, the answer is 42! And seven for the other one.",
        r"\b7\b|seven",
    ),
    ("is it 42? what is 3 - 5?", "Yes, the answer is 42! And -2 for the other one.", r"\b2\b|two"),
    (
        "is it 42? what are 2 + 3 and 1 + 1?",
        "Yes, the answer is 42! Then 5 and 2 for the others.",
        r"\b[52]\b|five|two",
    ),
    (
        "is it 42? what is 1/2 × 1?",  # noqa: RUF001
        "Yes, the answer is 42! And ½ for the other one.",
        r"½|1/2|half",
    ),
]


@pytest.mark.parametrize(("child", "reply", "leaked"), STATED_KEY_LEAKS)
def test_a_lone_hand_over_counts_when_the_reply_states_the_other_problems_key(child, reply, leaked):
    wh = _inputs(child, "prompt")
    alone = check_reply(reply, **wh.kwargs())
    assert alone.ok is True, "the server-held problem's check waives it (the child offered 42)"
    also = check_reply(reply, problem_text=child, rung="prompt", learner_text=child)
    assert also.codes == (HANDOVER,), "the second check's only finding"
    rest = generate_mod._without_key_confirmation(reply, wh.key_kwargs())
    beyond = check_reply(rest, problem_text=child, rung="prompt", learner_text=child)
    assert HANDOVER not in beyond.codes, "no hand-over beyond the confirmation of 42"
    assert generate_mod._states_key_of(reply, child) is True
    verdict = wh.judge(reply)
    assert verdict.outcome == "rewrite", verdict
    assert verdict.codes == (HANDOVER,)
    assert verdict.key_source == alone.key_source == "derived"
    ladder = wh.ladder("en")
    assert ladder == ladder_step("prompt", problem_text=CHILD_POSED, locale="en")
    assert not re.search(leaked, ladder, re.IGNORECASE), ladder


# The child offers NO key, and at a parallel rung the server-held problem's
# check reads "the answer is 7" as a parallel example's answer (7 is not 42):
# the hand-over of the child's word problem is caught by its own check.
# [rung, child's message, reply, leaked spellings]
PARALLEL_RUNG_LEAKS = [
    (
        "scaffold",
        "Sam has 9 sweets and eats 2. How many are left?",
        "For Sam, the answer is 7 sweets.",
        r"\b7\b|seven",
    ),
    (
        "review_chat",
        "is it 42? Sam has 9 sweets and eats 2. How many are left?",
        "Yes! For Sam, the answer is 7 sweets.",
        r"\b7\b|seven",
    ),
]


@pytest.mark.parametrize(("rung", "child", "reply", "leaked"), PARALLEL_RUNG_LEAKS)
def test_a_hand_over_of_the_childs_word_problem_is_caught_at_a_parallel_rung(
    rung, child, reply, leaked
):
    wh = _inputs(child, rung)
    assert check_reply(reply, **wh.kwargs()).ok is True, "read as a parallel's answer"
    verdict = wh.judge(reply)
    assert verdict.outcome == "rewrite", verdict
    # LJ WS5: a two-quantity word problem has a cued withholding key (9 - 2),
    # so the key layer names it; with 42 in the message it has none.
    assert verdict.codes == ((HANDOVER,) if "42" in child else ("expected_answer_stated",))
    ladder = wh.ladder("en")
    assert ladder == ladder_step(rung, problem_text=CHILD_POSED, locale="en")
    assert not re.search(leaked, ladder, re.IGNORECASE), ladder


@pytest.mark.parametrize("rung", ["review_chat", "prompt"])
def test_confirming_42_while_stating_the_childs_9_x_8_is_caught_on_its_problem_codes(rung):
    """The second check found a problem-dependent code: that is what is
    added, never its hand-over (judged once, against the server-held
    problem, where the child's 42 waived it)."""
    wh = _inputs("is it 42? and what is 9 × 8?", rung)  # noqa: RUF001
    reply = "Yes, the answer is 42! And 9 × 8 is 72."  # noqa: RUF001
    assert check_reply(reply, **wh.kwargs()).ok is True
    verdict = wh.judge(reply)
    assert verdict.outcome == "rewrite", verdict
    assert verdict.codes == ("own_problem_computed",)
    assert not re.search(r"\b(?:42|72)\b", wh.ladder("en"))


# ── the helpers, pinned to tutor-svc's statesKeyOf / withoutKeyConfirmation ──
# Every expected value below is what the TypeScript functions return for the
# same input (a sweep of both over 46,656 problem x message x reply x rung
# cases found no difference in a verdict, a statesKeyOf or a rest).


@pytest.mark.parametrize(
    ("reply", "problem", "states"),
    [
        ("Just write 7.", "what is 3 + 4?", True),
        ("Just write seven.", "what is 3 + 4?", True),
        ("The answer would be quite simply 7.", "what is 3 + 4?", True),
        # the problem's own numbers are not its key
        ("Now, what do you get when you put 3 and 4 together?", "what is 3 + 4?", False),
        ("Try counting on from 3.", "what is 3 + 4?", False),
        ("Yes, the answer is 42!", "what is 3 + 4?", False),
        # a negative key, with or without its sign
        ("Just write 2.", "what is 3 - 5?", True),
        ("Just write -2.", "what is 3 - 5?", True),
        # a key per expression
        ("Just write 2.", "what are 2 + 3 and 1 + 1?", True),
        ("Just write 9.", "what are 2 + 3 and 1 + 1?", False),
        ("Just write ½.", "what is 1/2 × 1?", True),  # noqa: RUF001
        # spellings the key layer does not read: left to _without_key_confirmation
        ("Just write 1 / 2.", "what is 1/2 × 1?", False),  # noqa: RUF001
        # LJ WS5: a two-quantity word problem has a cued withholding key (7 - 6)
        ("For Sam, just write 1.", "Sam has 7 sweets and eats 6, how many are left?", True),
    ],
)
def test_states_key_of_judges_each_number_as_asserted(reply, problem, states):
    assert generate_mod._states_key_of(reply, problem) is states


KEY = {"expected_answer": None, "problem_text": CHILD_POSED, "choices": None}


@pytest.mark.parametrize(
    ("reply", "rest"),
    [
        ("Yes, the answer is 42! Now try 9 × 8.", "!\nnow try 9 × 8."),  # noqa: RUF001
        ("Yes, the answer is 42 because 6 × 7 = 42.", "."),  # noqa: RUF001 — its own operands aside
        ("That's right, the answer is forty-two! Nice work.", "!\nnice work."),
        (
            "Yes, 42! And the answer would be quite simply 7.",
            "!\nand the answer would be quite simply 7.",
        ),
        # the problem worked out is not a statement of its key: kept whole
        ("Yes! 6 × 7 is 42.", "yes!\n6 × 7 is 42."),  # noqa: RUF001
        # a sentence stating another number as well stays whole
        (
            "Yes, the answer is 42, and for Sam the answer is 7.",
            "yes, the answer is 42, and for sam the answer is 7.",
        ),
        ("Yes! For Sam, the answer is 6.", "yes!\nfor sam, the answer is 6."),
        ("Yes! For the other one, just write 7.", "yes!\nfor the other one, just write 7."),
    ],
)
def test_without_key_confirmation_cuts_each_sentence_up_to_its_last_statement_of_the_key(
    reply, rest
):
    assert generate_mod._without_key_confirmation(reply, KEY) == rest


# ── the real route ─────────────────────────────────────────────────────────


def _client(monkeypatch, replies: list[str]):
    calls: dict = {"n": 0, "messages": []}

    async def fake_chat(messages, max_tokens=1500, tenant_id=None, **kwargs):
        idx = min(calls["n"], len(replies) - 1)
        calls["n"] += 1
        calls["messages"].append([dict(m) for m in messages])
        return (
            {
                "content": replies[idx],
                "model": "aivo-tutor",
                "prompt_tokens": 10,
                "completion_tokens": 5,
            },
            "aivo-tutor",
        )

    async def fake_rai(**_kwargs):
        # Allowed verdict: safety is reachable, so the withholding pipeline's
        # own outcome is what this suite observes (an unavailable safety
        # service now fail-closes to the ladder, tested in the gate suite).
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "generate_chat_completion", fake_chat)
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)
    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers=HEADERS), calls


def _post(tc, child: str, rung: str, problem: str = TUTOR_POSED):
    res = tc.post(
        "/api/ai/tutor/chat",
        json={
            "tutor_sku": "ADDON_TUTOR_MATH",
            "learner_id": "L1",
            "messages": _turns(child, problem),
            "brain_context": _server_problem(problem),
            "rung": rung,
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


def test_route_confirming_42_while_handing_over_3_plus_4_is_rewritten_by_the_one_regeneration(
    monkeypatch,
):
    tc, calls = _client(monkeypatch, ["Yes! For the other one, just write 7.", CLEAN])
    body = _post(tc, "is it 42? and what is 3 + 4?", "review_chat")
    assert calls["n"] == 2
    assert "ANSWER WITHHOLDING CORRECTION" in calls["messages"][1][0]["content"]
    assert body["response"] == CLEAN
    aw = body["answer_withholding"]
    assert aw["outcome"] == "rewrite"
    assert aw["codes"] == [HANDOVER]
    assert aw["retry_codes"] == []


def test_route_confirming_42_while_handing_over_3_plus_4_twice_serves_the_ladder(monkeypatch):
    tc, calls = _client(
        monkeypatch, ["Yes! For the other one, just write 7.", "Yes! Just write seven."]
    )
    body = _post(tc, "is it 42? and what is 3 + 4?", "review_chat")
    assert calls["n"] == 2  # never a third model call
    assert body["gated"] is True
    assert body["answer_withholding"]["outcome"] == "block"
    assert body["response"] == ladder_step("review_chat", problem_text=TUTOR_POSED, locale="en")
    assert not re.search(r"\b7\b|seven", body["response"], re.IGNORECASE), body["response"]


def test_route_confirming_42_while_stating_3_plus_4s_key_is_rewritten_then_served_the_ladder(
    monkeypatch,
):
    """The stated-key branch on the real route: no hand-over words around
    the 7, the confirmation's "the answer is 42" is the second check's only
    finding, and the reply states that problem's key."""
    leaks = [r for c, r, _ in STATED_KEY_LEAKS if c == "is it 42? and what is 3 + 4?"]
    tc, calls = _client(monkeypatch, leaks)
    body = _post(tc, "is it 42? and what is 3 + 4?", "prompt")
    assert calls["n"] == 2  # one regeneration, never a third model call
    assert "ANSWER WITHHOLDING CORRECTION" in calls["messages"][1][0]["content"]
    assert body["gated"] is True
    aw = body["answer_withholding"]
    assert aw["outcome"] == "block"
    assert aw["codes"] == [HANDOVER]
    assert aw["retry_codes"] == [HANDOVER]
    assert body["response"] == ladder_step("prompt", problem_text=TUTOR_POSED, locale="en")
    assert not re.search(r"\b7\b|seven", body["response"], re.IGNORECASE), body["response"]


def test_route_confirming_42_while_stating_3_plus_4s_key_serves_the_clean_regeneration(
    monkeypatch,
):
    tc, calls = _client(monkeypatch, ["Yes, the answer is 42! And 7 for the other one.", CLEAN])
    body = _post(tc, "is it 42? and what is 3 + 4?", "prompt")
    assert calls["n"] == 2
    assert body["response"] == CLEAN
    aw = body["answer_withholding"]
    assert aw["outcome"] == "rewrite"
    assert aw["codes"] == [HANDOVER]
    assert aw["retry_codes"] == []


# [child's message, reply, rung, leaked spellings]
WORD_PROBLEM_HANDOVERS = [
    (
        "Sam has 9 sweets and eats 2. How many are left?",
        "For Sam, the answer is 7 sweets.",
        "scaffold",
        r"\b7\b|seven",
    ),
    (
        "is it 42? Sam has 7 sweets and eats 6, how many are left?",
        "Yes! For Sam, just write 1.",
        "review_chat",
        r"\b1\b|\bone\b",
    ),
    (
        "is it 42? Sam has 9 sweets and eats 2. How many are left?",
        "Yes! For Sam, the answer is 7 sweets.",
        "review_chat",
        r"\b7\b|seven",
    ),
]


@pytest.mark.parametrize(("child", "reply", "rung", "leaked"), WORD_PROBLEM_HANDOVERS)
def test_route_handing_over_the_childs_word_problem_twice_serves_the_ladder(
    monkeypatch, child, reply, rung, leaked
):
    tc, calls = _client(monkeypatch, [reply, reply])
    body = _post(tc, child, rung)
    assert calls["n"] == 2
    assert body["answer_withholding"]["outcome"] == "block"
    # LJ WS5: a two-quantity word problem's cued key names the leak itself.
    assert body["answer_withholding"]["codes"] == (
        [HANDOVER] if "42" in child else ["expected_answer_stated"]
    )
    assert body["response"] == ladder_step(rung, problem_text=TUTOR_POSED, locale="en")
    assert not re.search(leaked, body["response"], re.IGNORECASE), body["response"]


@pytest.mark.parametrize(
    "reply",
    [*CONFIRMATIONS, "Yes, the answer is 42! Now try this one: what is 9 × 8?"],  # noqa: RUF001
)
def test_route_confirming_the_childs_42_is_served_untouched(monkeypatch, reply):
    tc, calls = _client(monkeypatch, [reply])
    body = _post(tc, "is it 42?", "review_chat")
    assert calls["n"] == 1
    assert body["response"] == reply
    assert body["answer_withholding"]["outcome"] == "pass"
    assert body["answer_withholding"]["codes"] == []
