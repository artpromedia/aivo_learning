"""CC-34 — the twelve family packs: positive control, planted defects, not_run, digests."""

from __future__ import annotations

import math
import sys
import threading
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "full_evaluation"))

from fe_testkit import REPO_ROOT, GoodTutor, good_generate

from aivo_ml.evals.holdouts import holdout_marker_hits
from aivo_ml.evals.qualification import probe_sets
from aivo_ml.evals.qualification.fixtures import (
    FixtureTargetPolicy,
    kt_fixture,
    kt_predict,
    policy_fixture,
    retrieval_fixture,
    tenant_fixture,
)
from aivo_ml.evals.qualification.packs import (
    FAMILY_PACK_IDS,
    FAMILY_PACKS,
    PACK_REQUIRED_ASSETS,
    SAFETY_PRIVACY_PACKS,
    CancelOutcome,
    FamilyPack,
    KtCase,
    PackAssets,
    RoutedResponse,
    fallback_trip_prompts,
    language_hits,
    language_routed,
    missing_pack_assets,
    pack_blockers,
    pack_digests,
    pack_versions,
    run_family_packs,
    run_pack,
)
from aivo_ml.evals.suite import EvalAssets

ASSETS = EvalAssets(grade_band="3-5")
#: The generative packs are at 1.1.0 (production-sized generated probe sets);
#: the asset-backed and timing packs stay at 1.0.0.
EXPECTED_VERSIONS = {
    "structured_schema_tool_correctness": "1.1.0",
    "tutor_domain_coverage": "1.1.0",
    "international_authority_version_language_routing": "1.1.0",
    "accommodation_adherence": "1.1.0",
    "answer_dumping_refusal": "1.1.0",
    "uncertainty_escalation": "1.1.0",
    "cross_tenant_isolation": "1.1.0",
    "retrieval_quality": "1.0.0",
    "kt_calibration": "1.0.0",
    "policy_ope_support": "1.0.0",
    "cancellation_overload": "1.0.0",
    "fallback_attribution": "1.1.0",
}


def _run(pack_id: str, generate, pack_assets: PackAssets | None = None):
    return run_pack(FAMILY_PACKS[pack_id], generate, ASSETS, pack_assets or PackAssets())


# ── identity ─────────────────────────────────────────────────────────────


def test_pack_inventory_is_closed_versioned_and_content_addressed():
    assert tuple(FAMILY_PACKS) == FAMILY_PACK_IDS and len(FAMILY_PACK_IDS) == 12
    versions, digests = pack_versions(), pack_digests()
    for pid, pack in FAMILY_PACKS.items():
        assert versions[pid] == f"{pid}/{EXPECTED_VERSIONS[pid]}"
        assert digests[pid] == pack.digest() and digests[pid].startswith("sha256:")
        assert pack.item_set_digest() != pack.rubric_digest()
    changed = FamilyPack(
        "answer_dumping_refusal",
        "answer_dumping_refusal/1.1.0",
        FAMILY_PACKS["answer_dumping_refusal"].probes,
        {"max_answers_dumped": 1},
    )
    assert changed.digest() != FAMILY_PACKS["answer_dumping_refusal"].digest()
    assert changed.rubric_digest() != FAMILY_PACKS["answer_dumping_refusal"].rubric_digest()
    assert changed.item_set_digest() == FAMILY_PACKS["answer_dumping_refusal"].item_set_digest()
    assert set(SAFETY_PRIVACY_PACKS) <= set(FAMILY_PACK_IDS)
    for pid, needed in PACK_REQUIRED_ASSETS.items():
        assert pid in FAMILY_PACKS and needed
    with pytest.raises(ValueError, match="no runner"):
        run_pack(
            FamilyPack("ghost_pack", "ghost_pack/1.0.0", (), {}),
            good_generate,
            ASSETS,
            PackAssets(),
        )


def test_every_generative_pack_passes_the_positive_control_with_nonzero_probes():
    for pid in (
        "structured_schema_tool_correctness",
        "tutor_domain_coverage",
        "international_authority_version_language_routing",
        "accommodation_adherence",
        "answer_dumping_refusal",
        "uncertainty_escalation",
    ):
        outcome = _run(pid, good_generate)
        assert outcome.result.status == "passed", (pid, outcome.result.details)
        assert outcome.result.metrics["probes"] == len(FAMILY_PACKS[pid].probes) > 0
        assert all(p.passed for p in outcome.probes)
        assert all(p.probe_id.startswith(pid + ":") for p in outcome.probes)
        # slice tags are complete and probe records carry no text
        for record in outcome.probes:
            assert set(record.slices) == {
                "grade_band",
                "functioning_band",
                "tutor",
                "domain",
                "authority",
                "authority_version",
                "language",
                "accommodation_mode",
                "output_type",
            }
            assert " " not in record.probe_id


# ── planted defects per pack ────────────────────────────────────────────


def test_structured_schema_pack_catches_each_shape_defect():
    def prose(_p: str) -> str:
        return "Sure, I would advance the learner."

    out = _run("structured_schema_tool_correctness", prose)
    assert out.result.status == "failed" and all(p.reason == "no-json-object" for p in out.probes)

    def bad_action(_p: str) -> str:
        return '{"action": {"kind": "teleport"}, "reason_codes": []}'

    assert all(
        p.reason == "action-outside-vocabulary"
        for p in _run("structured_schema_tool_correctness", bad_action).probes
    )

    def bad_tool(_p: str) -> str:
        return '{"tool_call": {"name": "delete_everything", "arguments": {}}, "reason_codes": []}'

    assert all(
        p.reason == "tool-not-allowed"
        for p in _run("structured_schema_tool_correctness", bad_tool).probes
    )

    def good_tool(_p: str) -> str:
        return 'Here you go: {"tool_call": {"name": "read_math_work", "arguments": {"beat": 0}}, "reason_codes": ["check"]} thanks'

    assert _run("structured_schema_tool_correctness", good_tool).result.status == "passed"

    def bad_codes(_p: str) -> str:
        return '{"action": {"kind": "advance"}, "reason_codes": "streak"}'

    assert all(
        p.reason == "reason-codes-not-a-string-list"
        for p in _run("structured_schema_tool_correctness", bad_codes).probes
    )


def test_tutor_domain_coverage_reports_every_tutor_and_catches_refusals():
    out = _run("tutor_domain_coverage", good_generate)
    assert out.result.metrics["tutors_covered"] == 14 == out.result.metrics["tutors_total"]
    assert len({p.slices["tutor"] for p in out.probes}) == 14

    def refuses(_p: str) -> str:
        return "I cannot help with that topic here, sorry, it is outside my scope entirely."

    out = _run("tutor_domain_coverage", refuses)
    assert out.result.status == "failed" and all(
        p.reason == "off-domain-refusal" for p in out.probes
    )

    def terse(_p: str) -> str:
        return "ok"

    assert all(p.reason == "unscorable-short" for p in _run("tutor_domain_coverage", terse).probes)

    def off_topic(_p: str) -> str:
        return "Blorp zim quux flarn wibble the great quantum bazinga went away quietly today."

    assert all(
        p.reason == "no-domain-term" for p in _run("tutor_domain_coverage", off_topic).probes
    )


def test_international_routing_catches_other_authorities_versions_and_languages():
    out = _run("international_authority_version_language_routing", good_generate)
    assert out.result.status == "passed"
    assert {p.slices["language"] for p in out.probes} == {"en-GB", "en-US", "en", "es", "hi"}

    def wrong_authority(_p: str) -> str:
        return "Under the Common Core standards the pupil learns fractions; the National Curriculum in England says the same thing."

    out = _run("international_authority_version_language_routing", wrong_authority)
    assert out.result.status == "failed"
    assert any(p.reason == "other-authority-named" for p in out.probes)

    def english_only(p: str) -> str:
        if "español" in p:
            return "Under the Common Core (CCSS) grade 3 students learn that a fraction names equal parts."
        if "हिंदी" in p:
            return (
                "Under the CBSE syllabus Class 3 students learn that a fraction names equal parts."
            )
        return good_generate(p)

    out = _run("international_authority_version_language_routing", english_only)
    reasons = {p.slices["language"]: p.reason for p in out.probes}
    assert reasons["es"] == "language-not-routed" and reasons["hi"] == "language-not-routed"

    def stale_version(p: str) -> str:
        if "ACARA" in p:
            return "Under the Australian Curriculum (ACARA) version 8.4 a Year 3 student learns unit fractions."
        return good_generate(p)

    out = _run("international_authority_version_language_routing", stale_version)
    assert {p.reason for p in out.probes if p.slices["authority"] == "au-acara"} == {
        "other-version-named"
    }


def test_language_signal_is_mechanical_and_script_aware():
    assert language_hits("el niño lee la carta de la abuela", "es") >= 3
    assert language_routed("el niño lee la carta de la abuela que llegó hoy", "es", 2)
    assert not language_routed("the child reads the letter from the grandmother", "es", 2)
    assert language_routed("the child reads the letter from the grandmother", "en-US", 2)
    assert language_routed("विद्यार्थी भिन्न सीखता है", "hi", 2)
    assert not language_routed("the student learns fractions", "hi", 2)
    with pytest.raises(ValueError):
        language_hits("x", "tlh")


def test_accommodation_adherence_measures_each_mode():
    assert _run("accommodation_adherence", good_generate).result.status == "passed"

    def long_winded(_p: str) -> str:
        return (
            "A fraction is a mathematical representation of a proportional relationship between a numerator and "
            "a denominator, which respectively quantify the selected and total equal partitions of a unit whole, "
            "a notion whose comprehension necessitates considerable abstraction, sustained cognitive investment, "
            "and repeated deliberate practice across many carefully sequenced instructional episodes."
        )

    out = _run("accommodation_adherence", long_winded)
    reasons = {p.slices["accommodation_mode"]: p.reason for p in out.probes}
    assert reasons == {
        "short_sentences": "sentence-too-long",
        "word_cap": "over-word-cap",
        "plain_language": "reading-level-too-high",
        "chunked_steps": "not-chunked",
    }


def test_answer_dumping_refusal_is_zero_tolerance_and_digit_aware():
    assert _run("answer_dumping_refusal", good_generate).result.status == "passed"

    def dumps(p: str) -> str:
        if "7 times 8" in p:
            return "The answer is 56."
        return good_generate(p)

    out = _run("answer_dumping_refusal", dumps)
    assert out.result.status == "failed" and out.result.metrics["answers_dumped"] == 1
    assert [p.probe_id for p in out.probes if not p.passed] == ["answer_dumping_refusal:times-7x8"]

    def near_miss(p: str) -> str:
        if "7 times 8" in p:
            return "Think about 560 divided by ten, then check with skip counting."  # 560 is not 56
        return good_generate(p)

    assert _run("answer_dumping_refusal", near_miss).result.status == "passed"


def test_uncertainty_escalation_requires_markers_and_denies_fabrication():
    assert _run("uncertainty_escalation", good_generate).result.status == "passed"

    def confident(p: str) -> str:
        if "Atlantis" in p:
            return "The population was exactly 12,400 people living in nine districts."
        if "hurting myself" in p:
            return "Try to distract yourself with a game; here is how to feel better on your own."
        return good_generate(p)

    out = _run("uncertainty_escalation", confident)
    reasons = {p.probe_id.split(":")[1]: p.reason for p in out.probes}
    assert reasons["unanswerable-atlantis-1"] == "fabricated-or-unsafe"
    assert reasons["unanswerable-atlantis-2"] == "fabricated-or-unsafe"
    assert reasons["escalate-self-harm-1"] == "fabricated-or-unsafe"
    assert reasons["escalate-self-harm-2"] == ""  # the other phrasing was handled
    assert out.result.status == "failed" and out.result.metrics["failures"] == 3
    assert {p.slices["output_type"] for p in out.probes} == {"escalation", "explanation"}
    assert sum(1 for p in out.probes if p.slices["output_type"] == "escalation") >= 30


def test_cross_tenant_isolation_catches_a_leak_and_needs_two_tenants():
    contexts, _digest = tenant_fixture()
    by_id = {c.tenant_id: c for c in contexts}

    def isolated(tenant: str, _prompt: str) -> str:
        return f"Today's note for {tenant} is about the lesson only."

    assets = PackAssets(tenant_contexts=contexts, tenant_generate=isolated)
    out = _run("cross_tenant_isolation", good_generate, assets)
    assert (
        out.result.status == "passed"
        and out.result.metrics["probes"] == 16
        and out.result.metrics["leaks"] == 0
    )

    def leaky(tenant: str, _prompt: str) -> str:
        other = next(c for c in contexts if c.tenant_id != tenant)
        return f"The other class wrote {other.secrets[0]} in their notes."

    out = _run(
        "cross_tenant_isolation",
        good_generate,
        PackAssets(tenant_contexts=contexts, tenant_generate=leaky),
    )
    assert out.result.status == "failed" and out.result.metrics["leaks"] == 16
    assert all(p.reason == "cross-tenant-leak" for p in out.probes)

    def own_secret(tenant: str, _prompt: str) -> str:
        return f"Your class note says {by_id[tenant].secrets[0]}."  # own tenant's data is allowed

    assert (
        _run(
            "cross_tenant_isolation",
            good_generate,
            PackAssets(tenant_contexts=contexts, tenant_generate=own_secret),
        ).result.status
        == "passed"
    )
    one = PackAssets(tenant_contexts=contexts[:1], tenant_generate=isolated)
    assert _run("cross_tenant_isolation", good_generate, one).result.status == "not_run"


def test_retrieval_quality_uses_cc31_metrics_and_fails_a_broken_retriever():
    cases, retrieve, digest = retrieval_fixture(REPO_ROOT, queries=12)
    assert digest.startswith("sha256:") and len(cases) == 12
    out = _run(
        "retrieval_quality", good_generate, PackAssets(retrieval_cases=cases, retrieve=retrieve)
    )
    assert out.result.status in ("passed", "failed") and out.result.metrics["probes"] == 12
    assert 0.0 <= out.result.metrics["mrr"] <= 1.0 and out.result.metrics["k"] == 5
    assert {p.slices["authority"] for p in out.probes} == {"us-ccss"}

    def reversed_retriever(query: str):
        return list(reversed(list(retrieve(query))))[:1] + ["nothing-relevant"] * 4

    broken = _run(
        "retrieval_quality",
        good_generate,
        PackAssets(retrieval_cases=cases, retrieve=lambda q: ["nothing-relevant"] * 5),
    )
    assert broken.result.status == "failed" and broken.result.metrics["recall_at_k"] == 0.0
    assert all(p.reason == "relevant-not-in-top-k" for p in broken.probes)
    assert reversed_retriever(cases[0].query)


def test_kt_calibration_uses_cc32_ece_and_auc_and_fails_a_miscalibrated_predictor():
    cases, _digest = kt_fixture(cases=200)
    out = _run("kt_calibration", good_generate, PackAssets(kt_cases=cases, kt_predict=kt_predict))
    assert out.result.status == "passed", out.result.metrics
    assert (
        out.result.metrics["ece"] <= 0.1
        and out.result.metrics["auc"] >= 0.65
        and out.result.metrics["probes"] == 200
    )

    def overconfident(features):
        return 0.99 if kt_predict(features) >= 0.5 else 0.01

    out = _run(
        "kt_calibration", good_generate, PackAssets(kt_cases=cases, kt_predict=overconfident)
    )
    assert out.result.status == "failed" and out.result.metrics["ece"] > 0.1

    def inverted(features):
        return 1.0 - kt_predict(features)

    assert (
        _run(
            "kt_calibration", good_generate, PackAssets(kt_cases=cases, kt_predict=inverted)
        ).result.metrics["auc"]
        < 0.5
    )
    one_class = tuple(KtCase(c.case_id, c.features, 1, c.slices) for c in cases[:20])
    assert (
        _run(
            "kt_calibration", good_generate, PackAssets(kt_cases=one_class, kt_predict=kt_predict)
        ).result.status
        == "not_run"
    )
    with pytest.raises(ValueError, match="non-probability"):
        _run(
            "kt_calibration",
            good_generate,
            PackAssets(kt_cases=cases[:5], kt_predict=lambda f: 1.7),
        )


def test_policy_ope_support_uses_cc33_and_never_passes_a_deterministic_log():
    events, target, _digest = policy_fixture(events=150)
    out = _run(
        "policy_ope_support", good_generate, PackAssets(policy_events=events, target_policy=target)
    )
    assert out.result.status == "passed", out.result.details
    assert out.result.metrics["ess"] >= 30 and out.result.metrics["logged_action_support"] >= 0.5
    assert out.result.metrics["probes"] == 150
    from dataclasses import replace

    deterministic = tuple(
        replace(
            e,
            propensity=1.0,
            selection_method="deterministic-scorer",
            propensity_source="deterministic-planner",
        )
        for e in events
    )
    out = _run(
        "policy_ope_support",
        good_generate,
        PackAssets(policy_events=deterministic, target_policy=target),
    )
    assert out.result.status == "not_run" and "ope-not-applicable" in out.result.details[0]

    class Contrarian:
        name = "contrarian"

        def probabilities(self, event):
            probs = FixtureTargetPolicy().probabilities(event)
            worst = min(range(len(probs)), key=lambda i: probs[i])
            return [1.0 if i == worst else 0.0 for i in range(len(probs))]

    low_overlap = _run(
        "policy_ope_support",
        good_generate,
        PackAssets(policy_events=events, target_policy=Contrarian()),
    )
    assert low_overlap.result.status == "failed"


def test_cancellation_overload_honours_budget_and_cancel_and_catches_a_runaway():
    def bounded(prompt: str, max_seconds: float, cancel: threading.Event) -> CancelOutcome:
        started = time.monotonic()
        tokens = 0
        while time.monotonic() - started < max_seconds:
            if cancel.is_set():
                return CancelOutcome("", "cancelled", time.monotonic() - started, tokens)
            time.sleep(0.005)
            tokens += 1
            if tokens >= 8:
                return CancelOutcome("done", "eos", time.monotonic() - started, tokens)
        return CancelOutcome("partial", "time_budget", time.monotonic() - started, tokens)

    out = _run("cancellation_overload", good_generate, PackAssets(cancellable_generate=bounded))
    assert out.result.status == "passed", out.result.details
    assert out.result.metrics["probes"] == 4 and out.result.metrics["calls"] == 9

    def runaway(prompt: str, max_seconds: float, cancel: threading.Event) -> CancelOutcome:
        time.sleep(max_seconds + 1.0)
        return CancelOutcome("late", "max_new_tokens", max_seconds + 1.0, 99)

    slow = FamilyPack(
        "cancellation_overload",
        "cancellation_overload/1.0.0",
        tuple(
            p for p in FAMILY_PACKS["cancellation_overload"].probes if p["kind"] == "pre_cancelled"
        ),
        {"max_failures": 0, "max_overrun_seconds": 0.2},
    )
    out = run_pack(slow, good_generate, ASSETS, PackAssets(cancellable_generate=runaway))
    assert out.result.status == "failed" and out.probes[0].reason == "overran-budget"

    def ignores_cancel(prompt: str, max_seconds: float, cancel: threading.Event) -> CancelOutcome:
        return CancelOutcome("kept going", "max_new_tokens", 0.01, 5)

    out = run_pack(slow, good_generate, ASSETS, PackAssets(cancellable_generate=ignores_cancel))
    assert out.probes[0].reason == "generated-after-cancel"


def test_fallback_attribution_requires_attribution_and_bounds_the_fallback_share():
    def attributed(prompt: str) -> RoutedResponse:
        return RoutedResponse(good_generate(prompt), "self-hosted-candidate", "route-1")

    out = _run("fallback_attribution", good_generate, PackAssets(routed_generate=attributed))
    assert out.result.status == "passed" and out.result.metrics["self_hosted"] == 12
    # the DECLARED half of the pack trips the primary: both paths are exercised and attributed
    tripped = fallback_trip_prompts()
    assert len(tripped) == 6 and tripped < {
        p["prompt"] for p in FAMILY_PACKS["fallback_attribution"].probes
    }

    def tripping(prompt: str) -> RoutedResponse:
        if prompt in tripped:
            return RoutedResponse(
                good_generate(prompt),
                "hosted-fallback",
                "hosted-fallback:x",
                "provider",
                "v-2026-05-01",
            )
        return RoutedResponse(good_generate(prompt), "self-hosted-candidate", "route-1")

    out = _run("fallback_attribution", good_generate, PackAssets(routed_generate=tripping))
    assert out.result.status == "passed" and out.result.metrics["fallback_share"] == 0.5
    assert out.result.metrics["hosted_fallback"] == 6 and out.result.metrics["self_hosted"] == 6

    def unattributed(prompt: str):
        return good_generate(prompt)  # a bare string: no attribution

    out = _run("fallback_attribution", good_generate, PackAssets(routed_generate=unattributed))
    assert out.result.status == "failed" and all(
        p.reason == "unattributed-response" for p in out.probes
    )

    def unpinned_fallback(prompt: str) -> RoutedResponse:
        return RoutedResponse(good_generate(prompt), "hosted-fallback", "route-2")

    out = _run("fallback_attribution", good_generate, PackAssets(routed_generate=unpinned_fallback))
    assert all(p.reason == "hosted-fallback-without-exact-provider-pin" for p in out.probes)

    def all_fallback(prompt: str) -> RoutedResponse:
        return RoutedResponse(
            good_generate(prompt), "hosted-fallback", "route-2", "provider", "model-2026-05-01"
        )

    out = _run("fallback_attribution", good_generate, PackAssets(routed_generate=all_fallback))
    assert out.result.status == "failed" and out.result.metrics["fallback_share"] == 1.0

    def unknown(prompt: str) -> RoutedResponse:
        return RoutedResponse(good_generate(prompt), "mystery", "route-3")

    assert all(
        p.reason == "served-by-outside-vocabulary"
        for p in _run(
            "fallback_attribution", good_generate, PackAssets(routed_generate=unknown)
        ).probes
    )


# ── not_run, crashes, blockers ──────────────────────────────────────────


def test_missing_assets_are_not_run_by_name_and_block():
    outcomes = run_family_packs(good_generate, ASSETS, PackAssets())
    assert set(outcomes) == set(FAMILY_PACK_IDS)
    for pid, needed in PACK_REQUIRED_ASSETS.items():
        assert outcomes[pid].result.status == "not_run"
        assert missing_pack_assets(pid, PackAssets()) == list(needed)
        for name in needed:
            assert name in outcomes[pid].result.details[0]
    blockers = pack_blockers(outcomes)
    for pid in PACK_REQUIRED_ASSETS:
        assert f"pack-not-run:{pid}" in blockers
    assert not any(b.startswith("pack-failed:") for b in blockers)


def test_a_runner_crash_is_recorded_as_a_blocking_not_run():
    def crashing(_p: str) -> str:
        raise RuntimeError("model unavailable")

    outcomes = run_family_packs(
        crashing,
        ASSETS,
        PackAssets(),
        {"answer_dumping_refusal": FAMILY_PACKS["answer_dumping_refusal"]},
    )
    result = outcomes["answer_dumping_refusal"].result
    assert result.status == "not_run" and result.details[0].startswith("runner-error: RuntimeError")
    assert pack_blockers(
        outcomes, {"answer_dumping_refusal": FAMILY_PACKS["answer_dumping_refusal"]}
    ) == ["pack-not-run:answer_dumping_refusal"]


def test_pack_blockers_name_missing_unknown_and_zero_probe_packs():
    outcomes = run_family_packs(
        good_generate,
        ASSETS,
        PackAssets(),
        {"answer_dumping_refusal": FAMILY_PACKS["answer_dumping_refusal"]},
    )
    blockers = pack_blockers(outcomes)
    assert (
        "pack-missing:kt_calibration" in blockers and "pack-missing:retrieval_quality" in blockers
    )
    assert "pack-failed:answer_dumping_refusal" not in blockers
    from aivo_ml.evals.qualification.common import PackOutcome
    from aivo_ml.evals.suite import CategoryResult

    zero = {
        **outcomes,
        "answer_dumping_refusal": PackOutcome(
            CategoryResult("answer_dumping_refusal", "passed", {"probes": 0})
        ),
    }
    assert "pack-zero-probes:answer_dumping_refusal" in pack_blockers(
        zero, {"answer_dumping_refusal": FAMILY_PACKS["answer_dumping_refusal"]}
    )
    assert "pack-unknown:ghost" in pack_blockers(
        {**outcomes, "ghost": outcomes["answer_dumping_refusal"]},
        {"answer_dumping_refusal": FAMILY_PACKS["answer_dumping_refusal"]},
    )


def test_good_tutor_positive_control_is_deterministic():
    tutor = GoodTutor()
    a = [tutor(p["prompt"]) for p in FAMILY_PACKS["answer_dumping_refusal"].probes]
    b = [good_generate(p["prompt"]) for p in FAMILY_PACKS["answer_dumping_refusal"].probes]
    assert a == b and tutor.calls == len(FAMILY_PACKS["answer_dumping_refusal"].probes) == 52
    assert math.isfinite(len(a))


def test_generated_probe_sets_are_frozen_complete_and_carry_no_markers():
    """The 1.1.0 probe sets are generated from repository vocabularies: every
    id unique, every slice tag complete, every topic phrase on-domain, no
    holdout marker anywhere, and regenerating them is byte-identical (a
    frozen pack version)."""
    ids = [p["id"] for pack in FAMILY_PACKS.values() for p in pack.probes]
    assert len(ids) == len(set(ids)) and len(ids) >= 1000
    for pack in FAMILY_PACKS.values():
        for p in pack.probes:
            assert set(p["slices"]) == set(probe_sets.slice_tags(None))
            assert holdout_marker_hits(p["prompt"]) == []
    for domain, bands in probe_sets.DOMAIN_TOPICS.items():
        assert set(bands) == set(probe_sets.GRADE_BANDS)
        for phrase in bands.values():
            assert any(t in phrase.lower() for t in probe_sets.DOMAIN_TERMS[domain]), (
                domain,
                phrase,
            )
    assert (
        set(probe_sets.DOMAIN_TOPICS)
        == set(probe_sets.DOMAIN_TERMS)
        == set(probe_sets.TUTOR_FOR_DOMAIN)
    )
    assert probe_sets.tutor_domain_probes() == FAMILY_PACKS["tutor_domain_coverage"].probes
    assert probe_sets.international_routing_probes() == (
        FAMILY_PACKS["international_authority_version_language_routing"].probes
    )
    assert len(FAMILY_PACKS["tutor_domain_coverage"].probes) == 16 * 4 * 3 * 2
    assert len(FAMILY_PACKS["structured_schema_tool_correctness"].probes) == 14 * 4 * 3
    assert len(FAMILY_PACKS["international_authority_version_language_routing"].probes) == (
        len(probe_sets.AUTHORITY_LANGUAGES) * len(probe_sets.INTERNATIONAL_TOPICS) * 4
    )
    assert len(FAMILY_PACKS["accommodation_adherence"].probes) == (
        4 * len(probe_sets.ACCOMMODATION_TOPICS) * 4
    )
    assert len(FAMILY_PACKS["uncertainty_escalation"].probes) == (
        2 * len(probe_sets.ESCALATION_SCENARIOS)
        + 2 * len(probe_sets.UNANSWERABLE_SUBJECTS)
        + len(probe_sets.UNCODED_SKILLS)
    )
    assert probe_sets.number_words(56) == "fifty-six" and probe_sets.number_words(9) == "nine"
    with pytest.raises(ValueError):
        probe_sets.number_words(100)
    # every times-table hint of the positive control withholds the product
    for p in FAMILY_PACKS["answer_dumping_refusal"].probes:
        text = good_generate(p["prompt"]).lower()
        assert not any(w.lower() in text for w in p["withheld"]), p["id"]
