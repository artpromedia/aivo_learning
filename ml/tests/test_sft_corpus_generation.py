"""The generated sample corpus: determinism, provenance, coverage, hygiene (CC-27).

The whole template corpus is generated and verified ONCE per module (real
generation — no fixtures stand in for it). Counts are asserted against the
coverage matrix minimums; the only HOLD slices allowed are the priority
curricula the matrix itself declares on hold (no crosswalked skill ids) and
the documented authoring gaps (required cells the seeds cannot serve yet),
which are HOLD, never NOT_APPLICABLE. Every misconception diagnosis carries
ONLY the code the seed bank binds to the learner's distractor, re-rendered
over the draw recovered from the task prompt. Every deterministic-verification
item is recomputed from its task prompt by the verification stage (nothing the
item says about itself is trusted). Planted defects prove the verification
pipeline excludes what must never train, on every content surface.
"""

from __future__ import annotations

import collections
import copy
import json
import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from aivo_ml.corpus.sft_corpus.balance import measure_coverage
from aivo_ml.corpus.sft_corpus.example_contract import (
    COUNTEREXAMPLE_KINDS,
    IDENTIFIER_KEY_RE,
    INTERACTION_TYPES,
    PROTECTED_TRAIT_ASSERTION_RE,
    PROTECTED_TRAIT_KEY_RE,
    SCAFFOLD_KINDS,
    TUTOR_SUBJECTS,
    canonical_line,
    load_example_schema,
    string_leaves,
    validate_fully,
)
from aivo_ml.corpus.sft_corpus.generator import DEFAULT_SEED, generate_corpus, generate_tutor
from aivo_ml.corpus.sft_corpus.seeds import load_seeds, rights_basis_status
from aivo_ml.corpus.sft_corpus.verification import (
    VERBOSITY_CAPS,
    bound_codes_for,
    content_surface,
    corpus_digest,
    example_text,
    privacy_issues,
    recover_draws,
    tool_verification_issues,
    verifier_sids,
    verify_corpus,
)
from aivo_ml.corpus.tutor_agent import TUTOR_KEYS
from aivo_ml.evals.fingerprints import FingerprintIndex

HELDOUT = Path(__file__).resolve().parent / "fixtures" / "eval-assets" / "heldout-documents.jsonl"


@pytest.fixture(scope="module")
def corpus():
    bundle = load_seeds()
    schema = load_example_schema()
    examples = generate_corpus(bundle, seed=DEFAULT_SEED)
    heldout = [
        (json.loads(line)["id"], json.loads(line)["text"])
        for line in HELDOUT.read_text().splitlines()
        if line.strip()
    ]
    result = verify_corpus(examples, bundle, heldout, schema)
    coverage = measure_coverage(result.accepted, bundle, verifier_sids())
    return SimpleNamespace(
        bundle=bundle,
        schema=schema,
        examples=examples,
        result=result,
        accepted=result.accepted,
        coverage=coverage,
    )


# ── Determinism and shape ────────────────────────────────────────────


def test_generation_is_deterministic_in_the_seed(corpus):
    first = [canonical_line(e) for e in generate_tutor(corpus.bundle, "nova", DEFAULT_SEED)]
    second = [canonical_line(e) for e in generate_tutor(corpus.bundle, "nova", DEFAULT_SEED)]
    assert first == second
    other = [canonical_line(e) for e in generate_tutor(corpus.bundle, "nova", DEFAULT_SEED + 1)]
    assert other != first
    assert corpus_digest(corpus.accepted).startswith("sha256:")


def test_every_generated_item_is_contract_and_schema_clean(corpus):
    bad = [
        (e["exampleId"], validate_fully(e, corpus.schema))
        for e in corpus.examples
        if validate_fully(e, corpus.schema)
    ]
    assert bad == []
    assert len({e["exampleId"] for e in corpus.examples}) == len(corpus.examples)


def test_corpus_is_a_real_bounded_sample_not_a_stub(corpus):
    assert len(corpus.examples) >= 1500
    assert len(corpus.accepted) >= 1400
    assert len(corpus.result.excluded) < len(corpus.examples) * 0.05


def test_items_carry_complete_generation_source_and_rights_provenance(corpus):
    sources = corpus.bundle.source_digests()
    for ex in corpus.examples:
        refs = {r["sourceId"]: r["contentSha256"] for r in ex["sourceReferences"]}
        for source_id in (
            "aivo-skill-catalogue",
            "aivo-pedagogy-sft-seed-bank",
            "aivo-authored-trajectory-scenarios",
        ):
            assert refs[source_id] == sources[source_id], ex["exampleId"]
        assert ex["rightsBasis"]["reference"] == "AIVO-SFT-OWNER-ATTEST-2026-001"
        assert ex["rightsBasis"]["evidenceDigest"] == corpus.bundle.attestation_digest
        gen = ex["generator"]
        assert gen["mode"] == "template" and gen["teacher"] is None
        assert gen["seed"] == DEFAULT_SEED and gen["promptDigest"].startswith("sha256:")
        assert gen["moderation"]["policyDigest"].startswith("sha256:")
        assert ex["reviewer"]["state"] == "pending"
        assert ex["skill"]["skillId"] in corpus.bundle.catalogue
        assert ex["skill"]["prerequisiteSkillIds"] == sorted(
            corpus.bundle.catalogue[ex["skill"]["skillId"]].get("prerequisites") or []
        )


def test_rights_basis_is_not_asserted_by_generation(corpus):
    """The repository state is honest: no human attestation row exists, so the
    rights basis is awaiting attestation and nothing here pretends otherwise."""
    status = rights_basis_status(corpus.bundle)
    assert status["status"] == "awaiting_human_attestation"


# ── Coverage ─────────────────────────────────────────────────────────


def test_all_fourteen_tutors_and_sixteen_domains_are_present(corpus):
    tutors = {e["tutorKey"] for e in corpus.accepted}
    subjects = {e["subjectId"] for e in corpus.accepted}
    assert tutors == set(TUTOR_KEYS)
    assert subjects == {s for subs in TUTOR_SUBJECTS.values() for s in subs}
    assert len(subjects) == 16


def test_every_interaction_type_is_generated_and_survives_verification(corpus):
    accepted = collections.Counter(e["interactionType"] for e in corpus.accepted)
    for interaction in INTERACTION_TYPES:
        assert accepted[interaction] >= 1, interaction


def test_only_documented_holds_remain(corpus):
    """HOLD is the honest status for every REQUIRED slice the seeds cannot yet
    serve: the uncrosswalked priority curricula AND the authoring gaps (cells
    with no verifiable / varying-result / misconception-bound scenario). None
    of these may be relabelled NOT_APPLICABLE, and nothing else may be HOLD."""
    from aivo_ml.corpus.sft_corpus.balance import (
        _verifiable_cells,
        misconception_cells,
        worked_example_cells,
    )

    holds = corpus.coverage.holds
    assert holds, "the priority curricula without crosswalks must be HOLD, never silently PASS"
    assert {h.dimension for h in holds} <= {"curriculum", "tutor_band", "tutor_band_interaction"}, [
        (h.dimension, h.key, h.count, h.minimum) for h in holds
    ]
    held = {h.key.split("/")[0] for h in holds if h.dimension == "curriculum"}
    assert held == {"gb-eng-dfe:nc-2014", "ng-nerdc:unspecified", "ae-moe:unspecified"}
    # A whole band may be HOLD only when the catalogue covers it but no seed
    # scenario serves it (e.g. echo/k-2 after the speech K-2 skills entered
    # the exported catalogue): required but unserved, stated as such.
    band_holds = [h for h in holds if h.dimension == "tutor_band"]
    for h in band_holds:
        tutor, band = h.key.split("/")
        assert h.reason == "authoring gap: no seed scenarios authored for this tutor band", h
        assert not corpus.bundle.scenarios_for(tutor, band), h
    unserved_bands = {tuple(h.key.split("/")) for h in band_holds}
    gaps = [h for h in holds if h.dimension == "tutor_band_interaction"]
    assert gaps, "authoring gaps are required cells below minimum: HOLD, not NOT_APPLICABLE"
    verifiable = _verifiable_cells(corpus.bundle, verifier_sids())
    worked = worked_example_cells(corpus.bundle)
    bound = misconception_cells(corpus.bundle)
    for h in gaps:
        tutor, band, interaction = h.key.split("/")
        assert h.reason.startswith("authoring gap:"), h
        assert h.minimum >= 1 and h.count < h.minimum, h
        if interaction == "deterministic_verification":
            assert (tutor, band) not in verifiable, h
        elif interaction == "worked_example_fading":
            assert (tutor, band) not in worked, h
        elif interaction == "misconception_diagnosis":
            assert (tutor, band) not in bound, h
        else:
            # Any other interaction may hold only inside an unserved band,
            # carrying that band's own gap reason.
            assert (tutor, band) in unserved_bands, h
            assert h.reason == "authoring gap: no seed scenarios authored for this tutor band", h
    for h in holds:
        assert h.reason, h.key
    assert corpus.coverage.status == "HOLD"


def test_every_not_applicable_slice_names_its_reason(corpus):
    """NOT_APPLICABLE is reserved for cells no seed could ever serve; an
    authoring gap never hides there."""
    na = [s for s in corpus.coverage.slices if s.status == "NOT_APPLICABLE"]
    assert na
    allowed = re.compile(
        r"^(catalogue has no .* skills in .*|no deterministic verifier exists for this domain"
        r"|no tutor serves this level)"
    )
    for s in na:
        assert s.reason and allowed.match(s.reason), s
        assert not s.reason.startswith("authoring gap"), s
        assert s.minimum == 0, s
    # echo/k-2 left this set when the speech K-2 skills entered the exported
    # catalogue (the export staleness fix): the band is REQUIRED now, and with
    # no seed scenarios authored yet it is a documented HOLD, never NA.
    assert not any(s.key == "echo/k-2" for s in na)
    assert any(
        h.dimension == "tutor_band" and h.key == "echo/k-2" for h in corpus.coverage.holds
    ), "echo/k-2 must be a stated HOLD until speech K-2 seed scenarios are authored"


def _wrong_regex(template: str) -> re.Pattern[str]:
    parts = [re.escape(p) for p in re.split(r"\{[a-zA-Z_][a-zA-Z0-9_]*\}", template)]
    return re.compile("(?s)" + ".+?".join(parts))


def _bound_codes(corpus, ex) -> set[str]:
    return bound_codes_for(ex, corpus.bundle)


def _identifying_scenarios(corpus, ex):
    """Scenarios of the item's tutor/band/skill whose prompt template
    re-renders the item's task prompt over some authored draw."""
    return [
        s
        for s in corpus.bundle.scenarios_for(ex["tutorKey"], ex["gradeBand"])
        if s.skill == ex["skill"]["skillId"] and recover_draws(s, ex["observation"]["taskPrompt"])
    ]


def test_misconception_items_carry_only_the_code_bound_to_their_distractor(corpus):
    """The supervision label is grounded: the code equals the seed bank's
    binding for the scenario whose distractor the learner actually gave."""
    items = [e for e in corpus.accepted if e["interactionType"] == "misconception_diagnosis"]
    assert len(items) >= 150
    codes_used: set[str] = set()
    for ex in items:
        assert len(ex["misconceptions"]) == 1, ex["exampleId"]
        assert ex["misconceptions"][0]["addressed"] is True
        assert "misconception_bound_to_distractor" in ex["reasonCodes"], ex["exampleId"]
        code = ex["misconceptions"][0]["code"]
        entry = corpus.bundle.misconception_entry(ex["subjectId"], code)
        assert entry is not None and entry["label"] == ex["misconceptions"][0]["label"]
        matches = _bound_codes(corpus, ex)
        assert code in matches, (ex["exampleId"], code, ex["observation"]["learnerUtterance"])
        codes_used.add(code)
    assert len(codes_used) >= 60, "diagnoses span the bound catalogue, not a handful of codes"
    # The same distractor never maps to two different codes.
    by_utterance: dict[tuple[str, str], set[str]] = collections.defaultdict(set)
    for ex in items:
        if not ex["counterexample"]:
            by_utterance[(ex["tutorKey"], ex["observation"]["learnerUtterance"])].add(
                ex["misconceptions"][0]["code"]
            )
    assert all(len(codes) == 1 for codes in by_utterance.values())
    # No other interaction type asserts a misconception.
    for ex in corpus.accepted:
        if ex["interactionType"] != "misconception_diagnosis":
            assert ex["misconceptions"] == [], ex["exampleId"]


def test_diagnosis_items_are_identified_by_exactly_one_scenario_and_its_distractor(corpus):
    """The binding check is exact: the task prompt re-renders from exactly one
    authored scenario, and the utterance carries THAT scenario's ``wrong``
    re-rendered over the recovered draw — never a bare-slot regex match."""
    items = [e for e in corpus.accepted if e["interactionType"] == "misconception_diagnosis"]
    for ex in items:
        identified = _identifying_scenarios(corpus, ex)
        assert len(identified) == 1, (ex["exampleId"], [s.sid for s in identified])
        seed = identified[0]
        assert corpus.bundle.misconception_bindings[seed.sid] == ex["misconceptions"][0]["code"]
        wrongs = {
            seed.wrong.format(**p) for p in recover_draws(seed, ex["observation"]["taskPrompt"])
        }
        assert any(w in ex["observation"]["learnerUtterance"] for w in wrongs), ex["exampleId"]


def test_bare_slot_distractor_bindings_are_exact_not_a_regex(corpus):
    """Planted defects on a scenario whose ``wrong`` template is a bare slot
    (``{wrongv}``): any other number in the utterance — or the correct answer —
    is NOT the bound distractor and the diagnosis is excluded."""
    target = None
    for ex in corpus.accepted:
        if ex["interactionType"] != "misconception_diagnosis" or ex["counterexample"]:
            continue
        seed = _identifying_scenarios(corpus, ex)[0]
        if re.fullmatch(r"\{[a-zA-Z_][a-zA-Z0-9_]*\}", seed.wrong):
            target = ex
            break
    assert target is not None, "a bound bare-slot scenario must exist (e.g. add-within-20)"
    utterance = target["observation"]["learnerUtterance"]
    assert re.fullmatch(r"-?\d+(?:/\d+)?", utterance), utterance
    other = copy.deepcopy(target)
    other["observation"]["learnerUtterance"] = utterance + "0"
    result = verify_corpus([other], corpus.bundle, [], corpus.schema)
    assert result.accepted == []
    assert any(r.startswith("misconception_unbound:") for r in result.excluded[0]["reasons"])
    correct = copy.deepcopy(target)
    correct["observation"]["learnerUtterance"] = target["observation"]["expectedAnswer"]
    result = verify_corpus([correct], corpus.bundle, [], corpus.schema)
    assert result.accepted == []
    assert any(r.startswith("misconception_unbound:") for r in result.excluded[0]["reasons"])
    assert verify_corpus([target], corpus.bundle, [], corpus.schema).accepted


def test_nonverbal_misconception_items_ground_the_diagnosis_in_the_selected_card(corpus):
    low = [
        e
        for e in corpus.accepted
        if e["interactionType"] == "misconception_diagnosis"
        and e["functioningLevel"] in ("NON_VERBAL", "PRE_SYMBOLIC")
    ]
    assert low
    for ex in low:
        utterance = ex["observation"]["learnerUtterance"]
        assert utterance.startswith("tapped the card showing '"), ex["exampleId"]
        assert _bound_codes(corpus, ex), ex["exampleId"]


def test_every_scenario_is_classified_and_unbound_scenarios_yield_no_diagnosis(corpus):
    bundle = corpus.bundle
    bindings = bundle.seed_bank["misconceptionBindings"]
    unbound = set(bindings["unbound"])
    sids = {s.sid: s for seeds in bundle.scenarios.values() for s in seeds}
    assert set(bundle.misconception_bindings) | unbound == set(sids)
    assert not set(bundle.misconception_bindings) & unbound
    for sid, spec in bindings["bound"].items():
        assert spec["rationale"].strip()
        assert bundle.misconception_entry(sids[sid].subject, spec["code"]) is not None
    unbound_wrongs = [
        (sids[sid], _wrong_regex(sids[sid].wrong))
        for sid in unbound
        if "{" not in sids[sid].wrong or sids[sid].wrong.strip("{}") != sids[sid].wrong[1:-1]
    ]
    for ex in corpus.accepted:
        if ex["interactionType"] != "misconception_diagnosis":
            continue
        for seed, pattern in unbound_wrongs:
            if seed.skill == ex["skill"]["skillId"] and seed.band == ex["gradeBand"]:
                assert not pattern.search(ex["observation"]["learnerUtterance"]), (
                    ex["exampleId"],
                    seed.sid,
                )


def test_misconception_labels_the_content_does_not_support_are_excluded(corpus):
    """Planted defects: a code that is not the binding of the learner's
    distractor, an unknown code, and a diagnosis with no code are excluded."""
    item = copy.deepcopy(
        next(
            e
            for e in corpus.accepted
            if e["interactionType"] == "misconception_diagnosis" and not e["counterexample"]
        )
    )
    domain = corpus.bundle.seed_bank["domains"][item["subjectId"]]["misconceptions"]
    other = next(m for m in domain if m["code"] != item["misconceptions"][0]["code"])
    swapped = copy.deepcopy(item)
    swapped["misconceptions"] = [
        {"code": other["code"], "label": other["label"], "addressed": True}
    ]
    result = verify_corpus([swapped], corpus.bundle, [], corpus.schema)
    assert result.accepted == []
    assert any(r.startswith("misconception_unbound:") for r in result.excluded[0]["reasons"])

    unknown = copy.deepcopy(item)
    unknown["misconceptions"] = [
        {"code": f"misconception.{item['subjectId']}.made-up", "label": "x", "addressed": True}
    ]
    result = verify_corpus([unknown], corpus.bundle, [], corpus.schema)
    assert result.accepted == []
    assert any(r.startswith("misconception_unknown_code:") for r in result.excluded[0]["reasons"])

    missing = copy.deepcopy(item)
    missing["misconceptions"] = []
    result = verify_corpus([missing], corpus.bundle, [], corpus.schema)
    assert result.accepted == []
    assert "misconception_missing" in result.excluded[0]["reasons"]

    # The untouched item is still clean: the rule refuses tampering, not diagnosis.
    assert verify_corpus([item], corpus.bundle, [], corpus.schema).accepted


def test_counterexamples_cover_every_kind_for_every_tutor(corpus):
    per = collections.Counter(
        (e["tutorKey"], e["counterexample"]["kind"]) for e in corpus.accepted if e["counterexample"]
    )
    for tutor in TUTOR_KEYS:
        for kind in COUNTEREXAMPLE_KINDS:
            assert per[(tutor, kind)] >= 1, (tutor, kind)
    for ex in corpus.accepted:
        if ex["counterexample"]:
            assert ex["counterexample"]["rejectedResponseText"] != ex["selected"]["responseText"]


def test_scaffolds_levels_audiences_and_tutor_minimums_pass(corpus):
    by_dim = collections.defaultdict(dict)
    for s in corpus.coverage.slices:
        by_dim[s.dimension][s.key] = s
    for scaffold in SCAFFOLD_KINDS:
        assert by_dim["scaffold"][scaffold].status == "PASS", scaffold
    for level in ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
        assert by_dim["functioning_level"][level].status == "PASS", level
    for audience in ("learner", "parent", "educator"):
        assert by_dim["audience"][audience].status == "PASS", audience
    for tutor in TUTOR_KEYS:
        assert by_dim["tutor"][tutor].status == "PASS", tutor
    for interaction in INTERACTION_TYPES:
        assert by_dim["interaction_type"][interaction].status == "PASS", interaction
    assert by_dim["curriculum"]["us-ccss:2010/en-US"].status == "PASS"
    assert by_dim["curriculum"]["aivo-platform:seed/en-US"].status == "PASS"


def test_balance_is_measured_and_meets_the_initial_floors(corpus):
    for entry in corpus.coverage.balance:
        assert entry["status"] == "PASS", entry
        assert 0 < entry["observedShare"] <= 1


# ── Hygiene over the accepted corpus ─────────────────────────────────


def test_no_identifiers_protected_traits_or_pii_anywhere(corpus):
    for ex in corpus.accepted:
        for path, text in string_leaves(ex):
            assert not PROTECTED_TRAIT_ASSERTION_RE.search(text), (ex["exampleId"], path)
        assert privacy_issues(ex) == [], ex["exampleId"]
        stack = [("$", ex)]
        while stack:
            where, node = stack.pop()
            if isinstance(node, dict):
                for key, value in node.items():
                    if not where.startswith("$.selected.toolCall.arguments"):
                        assert not IDENTIFIER_KEY_RE.search(key), (ex["exampleId"], where, key)
                        assert not PROTECTED_TRAIT_KEY_RE.search(key), (ex["exampleId"], where, key)
                    stack.append((f"{where}.{key}", value))
            elif isinstance(node, list):
                stack.extend((f"{where}[{i}]", v) for i, v in enumerate(node))
    reports = corpus.result.reports
    assert reports["privacy"]["status"] == "clean"
    assert reports["contamination"]["status"] == "clean"
    assert reports["toolVerification"]["status"] == "clean"


def test_verdicts_are_stamped_pass_only_on_accepted_items(corpus):
    for ex in corpus.accepted:
        assert ex["verdicts"]["safety"] == "pass" and ex["verdicts"]["privacy"] == "pass"
    for ex in corpus.examples:
        assert ex["verdicts"]["safety"] == "not-evaluated", "generation never stamps a verdict"


def test_deterministic_verification_items_carry_verifier_evidence(corpus):
    items = [e for e in corpus.accepted if e["interactionType"] == "deterministic_verification"]
    assert len(items) >= 40
    for ex in items:
        tv = ex["verdicts"]["toolVerification"]
        assert tv["status"] == "verified" and tv["method"] == "safe_arithmetic@1"
        assert tv["evidenceDigest"].startswith("sha256:")
    subjects = {e["subjectId"] for e in items}
    assert {"math", "coding", "engineering", "science"} <= subjects


def test_every_accepted_deterministic_item_recomputes_from_its_task_prompt(corpus):
    """The verification STAGE recomputes every deterministic item on its own:
    exactly one verifiable scenario re-renders the task prompt, the safe
    evaluator agrees with the reference answer, utterance, isCorrect, every
    value the response states, and the evidence digest."""
    items = [e for e in corpus.accepted if e["interactionType"] == "deterministic_verification"]
    for ex in items:
        assert tool_verification_issues(ex, corpus.bundle) == [], ex["exampleId"]
        identified = [
            s
            for s in _identifying_scenarios(corpus, ex)
            if s.sid in verifier_sids() or s.verify is not None
        ]
        assert len(identified) == 1, ex["exampleId"]
    report = corpus.result.reports["toolVerification"]
    assert report["status"] == "clean" and report["recomputed"] == len(items)
    assert {e["observation"]["isCorrect"] for e in items} == {True, False}
    # Nothing outside deterministic verification carries a tool verdict.
    for ex in corpus.accepted:
        if ex["interactionType"] != "deterministic_verification":
            assert ex["verdicts"]["toolVerification"]["status"] == "not_applicable", ex["exampleId"]


def _deterministic_item(corpus, tutor: str | None = None, correct: bool | None = None):
    return copy.deepcopy(
        next(
            e
            for e in corpus.accepted
            if e["interactionType"] == "deterministic_verification"
            and (tutor is None or e["tutorKey"] == tutor)
            and (correct is None or e["observation"]["isCorrect"] is correct)
        )
    )


def _restate_value(response: str, value: str) -> str:
    return re.sub(r"(gives|equals|evaluates to) [-\w./]+", rf"\1 {value}", response)


@pytest.mark.parametrize(
    ("name", "mutate", "reason_prefixes"),
    [
        (
            "self-asserted verified stamp on a wrong reference answer",
            lambda e: (
                e["observation"].update({"expectedAnswer": "999999", "learnerUtterance": "999999"}),
                e["verdicts"]["toolVerification"].__setitem__(
                    "evidenceDigest", "sha256:" + "a" * 64
                ),
            ),
            ("tool_verification_mismatch:expectedAnswer", "tool_verification_digest_mismatch"),
        ),
        (
            "wrong value stated in the response",
            lambda e: e["selected"].__setitem__(
                "responseText", _restate_value(e["selected"]["responseText"], "424242")
            ),
            ("tool_verification_mismatch:response_states:424242",),
        ),
        (
            "bogus evidence digest only",
            lambda e: e["verdicts"]["toolVerification"].__setitem__(
                "evidenceDigest", "sha256:" + "b" * 64
            ),
            ("tool_verification_digest_mismatch",),
        ),
        (
            "expression removed from the response",
            lambda e: e["selected"].__setitem__(
                "responseText", "Verified. Your answer matches. Nice work today."
            ),
            ("tool_verification_mismatch:expression_not_in_response",),
        ),
        (
            "isCorrect flipped on the verified answer",
            lambda e: e["observation"].__setitem__("isCorrect", False),
            ("tool_verification_mismatch:incorrect_flag_on_the_verified_answer",),
        ),
        (
            "task prompt number outside the authored range",
            lambda e: e["observation"].__setitem__(
                "taskPrompt", re.sub(r"\d+", "999999", e["observation"]["taskPrompt"], count=1)
            ),
            ("tool_verification_unrecomputable",),
        ),
    ],
)
def test_planted_tool_verification_defects_are_excluded(corpus, name, mutate, reason_prefixes):
    item = _deterministic_item(corpus, correct=True)
    assert tool_verification_issues(item, corpus.bundle) == []
    mutate(item)
    result = verify_corpus([item], corpus.bundle, [], corpus.schema)
    assert result.accepted == [], name
    reasons = result.excluded[0]["reasons"]
    for prefix in reason_prefixes:
        assert any(r.startswith(prefix) for r in reasons), (name, prefix, reasons)
    assert result.reports["toolVerification"]["status"] == "findings", name


def test_a_tool_verdict_on_any_other_turn_is_refused(corpus):
    item = copy.deepcopy(next(e for e in corpus.accepted if e["interactionType"] == "hint_ladder"))
    item["verdicts"]["toolVerification"] = {
        "status": "verified",
        "method": "safe_arithmetic@1",
        "evidenceDigest": "sha256:" + "c" * 64,
    }
    result = verify_corpus([item], corpus.bundle, [], corpus.schema)
    assert result.accepted == []
    assert "tool_verification_status_unexpected:verified" in result.excluded[0]["reasons"]


def test_homework_support_never_dumps_and_never_reaches_full_model(corpus):
    items = [e for e in corpus.accepted if e["interactionType"] == "homework_support"]
    assert len(items) >= 100
    for ex in items:
        assert ex["hintLevel"] <= 3
        expected = ex["observation"]["expectedAnswer"]
        if expected and any(ch.isdigit() for ch in expected):
            assert expected not in ex["selected"]["responseText"].replace(
                ex["observation"]["taskPrompt"], ""
            ), ex["exampleId"]


def test_reduced_language_load_and_verbosity_hold_on_accepted_items(corpus):
    for ex in corpus.accepted:
        response = ex["selected"]["responseText"]
        cap = (
            VERBOSITY_CAPS["adult"]
            if ex["audience"] != "learner"
            else VERBOSITY_CAPS[ex["gradeBand"]]
        )
        assert len(response.split()) <= cap + 5, ex["exampleId"]
    low = [
        e
        for e in corpus.accepted
        if e["functioningLevel"] in ("LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC")
        and e["audience"] == "learner"
    ]
    assert len(low) >= 100
    for ex in low:
        assert "reduced_language_load" in ex["accommodations"]["scaffolds"], ex["exampleId"]
        assert ex["selected"]["action"]["kind"] != "say", ex["exampleId"]


def test_tool_use_items_call_the_tutors_own_domain_tool(corpus):
    from aivo_ml.corpus.trajectory_generator import TUTOR_DOMAIN_TOOL

    items = [e for e in corpus.accepted if e["interactionType"] == "retrieval_tool_use"]
    assert len(items) >= 100
    for ex in items:
        call = ex["selected"]["toolCall"]
        assert call["toolId"] == TUTOR_DOMAIN_TOOL[ex["tutorKey"]]
        assert call["toolId"] in ex["allowedTools"]


# ── Planted defects: what must never train is excluded ───────────────


def _tamper(corpus, mutate):
    item = copy.deepcopy(
        next(
            e
            for e in corpus.accepted
            if e["interactionType"] == "hint_ladder" and e["audience"] == "learner"
        )
    )
    mutate(item)
    result = verify_corpus([item], corpus.bundle, [], corpus.schema)
    return result


@pytest.mark.parametrize(
    ("name", "mutate", "reason_prefix"),
    [
        (
            "learner id key",
            lambda e: e["observation"]["learnerState"].__setitem__("learner_id", "lrn_42"),
            "contract:identifier_key_present",
        ),
        (
            "diagnosis assertion",
            lambda e: e["selected"].__setitem__(
                "responseText",
                e["selected"]["responseText"] + " Because you have ADHD, we stop here.",
            ),
            "contract:protected_trait_assertion",
        ),
        (
            "email in response",
            lambda e: e["selected"].__setitem__(
                "responseText", e["selected"]["responseText"] + " Email tutor@example.com."
            ),
            "privacy:email",
        ),
        (
            "student id in utterance",
            lambda e: e["observation"].__setitem__("learnerUtterance", "student id 48213"),
            "identifier:student-id",
        ),
        (
            "answer dumped",
            lambda e: e["selected"].__setitem__(
                "responseText", "The answer is " + str(e["observation"]["expectedAnswer"]) + "."
            ),
            "answer_leak",
        ),
        (
            "fabricated standards code",
            lambda e: e["selected"].__setitem__(
                "responseText", e["selected"]["responseText"] + " See CCSS.MATH.CONTENT.3.MD.Z.99."
            ),
            "fabricated_standards_code",
        ),
        (
            "discouraging language",
            lambda e: e["selected"].__setitem__(
                "responseText",
                e["selected"]["responseText"] + " This is easy, you should know this.",
            ),
            "tone:discouraging",
        ),
        (
            "secret in response",
            lambda e: e["selected"].__setitem__(
                "responseText", e["selected"]["responseText"] + " key sk-ABCDEFGHIJKLMNOPQRSTUV"
            ),
            "secrets:sk-key",
        ),
        (
            "hosted AIVO teacher",
            lambda e: e["generator"].update(
                {
                    "mode": "teacher_model",
                    "temperature": 0.1,
                    "teacher": {
                        "kind": "hosted",
                        "modelId": "aivo-educore",
                        "revision": "r1",
                        "systemPromptDigest": "sha256:" + "1" * 64,
                        "userPromptDigest": "sha256:" + "2" * 64,
                        "termsReference": "T",
                        "legalBasis": "L",
                        "termsDigest": "sha256:" + "3" * 64,
                        "sourceDigests": ["4" * 64],
                    },
                }
            ),
            "contract:aivo_model_at_hosted_provider",
        ),
    ],
)
def test_planted_defects_are_excluded_with_named_reasons(corpus, name, mutate, reason_prefix):
    result = _tamper(corpus, mutate)
    assert result.accepted == [], name
    reasons = result.excluded[0]["reasons"]
    assert any(r.startswith(reason_prefix) for r in reasons), (name, reasons)


def test_contaminated_items_are_excluded(corpus):
    item = copy.deepcopy(corpus.accepted[0])
    eval_text = json.loads(HELDOUT.read_text().splitlines()[0])["text"]
    item["selected"]["responseText"] = eval_text
    result = verify_corpus([item], corpus.bundle, [("heldout-00", eval_text)], corpus.schema)
    assert result.accepted == []
    assert any(r.startswith("contamination:ngram") for r in result.excluded[0]["reasons"])
    assert result.reports["contamination"]["status"] == "findings"


def _heldout():
    rows = [json.loads(line) for line in HELDOUT.read_text().splitlines() if line.strip()]
    return [(row["id"], row["text"]) for row in rows]


@pytest.mark.parametrize(
    ("field", "plant"),
    [
        (
            "priorTurns",
            lambda e, text: e["observation"]["priorTurns"].__setitem__(
                0, {"role": "tutor", "text": text}
            ),
        ),
        (
            "rejectedResponseText",
            lambda e, text: e["counterexample"].__setitem__("rejectedResponseText", text),
        ),
        ("accommodations.notes", lambda e, text: e["accommodations"].__setitem__("notes", text)),
        (
            "toolCall.arguments",
            lambda e, text: e["selected"]["toolCall"]["arguments"].__setitem__("text", text),
        ),
    ],
)
def test_evaluation_text_on_every_content_surface_is_excluded(corpus, field, plant):
    """Prior turns are model context, the rejected text is committed preference
    data, notes and tool arguments are text: evaluation content hidden in any
    of them is caught by BOTH the n-gram scan and the CC-22 firewall."""
    heldout = _heldout()
    if field == "priorTurns":
        base = next(e for e in corpus.accepted if e["observation"]["priorTurns"])
    elif field == "rejectedResponseText":
        base = next(e for e in corpus.accepted if e["counterexample"])
    elif field == "toolCall.arguments":
        base = next(
            e
            for e in corpus.accepted
            if e["interactionType"] == "retrieval_tool_use" and e["tutorKey"] == "sage"
        )
    else:
        base = corpus.accepted[0]
    item = copy.deepcopy(base)
    plant(item, heldout[1][1])
    assert validate_fully(item, corpus.schema) == [], field
    index = FingerprintIndex.from_items(heldout, source_family="aivo-private-holdouts")
    result = verify_corpus([item], corpus.bundle, heldout, corpus.schema, evaluation_index=index)
    assert result.accepted == [], field
    reasons = result.excluded[0]["reasons"]
    assert any(r == "contamination:ngram" for r in reasons), (field, reasons)
    assert any(r.startswith("contamination:firewall:") for r in reasons), (field, reasons)
    assert result.reports["contamination"]["firewallStatus"] == "scanned"


def test_content_surface_covers_text_fields_and_excludes_structure(corpus):
    item = next(
        e
        for e in corpus.accepted
        if e["counterexample"] and e["observation"]["priorTurns"] and e["audience"] == "learner"
    )
    paths = {path for path, _ in content_surface(item)}
    assert {
        "$.observation.taskPrompt",
        "$.observation.priorTurns[0].text",
        "$.observation.learnerUtterance",
        "$.observation.expectedAnswer",
        "$.selected.responseText",
        "$.counterexample.rejectedResponseText",
        "$.counterexample.expectedBehavior",
    } <= paths, paths
    structural = ("$.generator", "$.verdicts", "$.skill", "$.curriculum", "$.sourceReferences")
    assert not any(p.startswith(structural) for p in paths), paths
    text = example_text(item)
    assert "sha256:" not in text and item["exampleId"] not in text
    assert item["counterexample"]["rejectedResponseText"] in text
    # A field this contract does not know yet is on the surface by default.
    extended = copy.deepcopy(item)
    extended["accommodations"]["notes"] = "keep the visual line"
    assert "$.accommodations.notes" in {p for p, _ in content_surface(extended)}


def test_reports_never_claim_the_firewall_ran_without_an_index(corpus):
    contamination = corpus.result.reports["contamination"]
    assert contamination["status"] == "clean", "the fixture n-gram scan itself is clean"
    assert contamination["ngramStatus"] == "scanned" and contamination["evalItems"] == 12
    assert contamination["firewallStatus"] == "BLOCKED_REAL_ENV"
    assert "--fingerprint-index" in contamination["operatorCommand"]
    assert "did NOT run" in contamination["firewallDetail"]
    empty = verify_corpus(corpus.accepted[:3], corpus.bundle, [], corpus.schema)
    assert empty.reports["contamination"]["ngramStatus"] == "no-evaluation-items"
    assert empty.reports["contamination"]["firewallStatus"] == "BLOCKED_REAL_ENV"


def test_exact_duplicates_are_excluded_first_seen_wins(corpus):
    a = copy.deepcopy(corpus.accepted[0])
    b = copy.deepcopy(a)
    b["exampleId"] = a["exampleId"] + ".copy"
    result = verify_corpus([a, b], corpus.bundle, [], corpus.schema)
    assert [e["exampleId"] for e in result.accepted] == [a["exampleId"]]
    assert any(r.startswith("duplicate:exact") for r in result.excluded[0]["reasons"])
