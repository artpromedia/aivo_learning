"""CC-07 — psychometrics and profile synthesis stay DETERMINISTIC.

Acceptance: "Deterministic computations remain deterministic." Two proofs:

  1. Static: the modules that synthesize the governed Brain (clone pipeline,
     master brain, adaptation profile, regression assessment, recommendation
     generator, consolidation, inbox adjudication, pacing/holiday planners)
     import no generation client, no provider SDK and no ``random``. The
     clone pipeline's only network use is internal-service HTTP, never a
     model.
  2. Runtime: the same inputs yield byte-identical outputs across repeated
     calls, with the process RNG re-seeded differently between calls and the
     governed client patched to EXPLODE if anything touches it. If a
     psychometric ever consulted a model or entropy, this fails.
"""

from __future__ import annotations

import ast
import json
import random
from pathlib import Path

import pytest

import brain_svc.services.ai_svc_client as ai_svc_client
from brain_svc.models.schemas import (
    DiscoveryChapterResult,
    DiscoveryResults,
    ParentAssessmentData,
)
from brain_svc.services import (
    adaptation_profile,
    clone_pipeline,
    consolidation,
    inbox,
    master_brain,
    pacing_engine,
    recommendation_generator,
    regression,
)

SRC = Path(clone_pipeline.__file__).resolve().parents[0]

DETERMINISTIC_MODULES = (
    "clone_pipeline",
    "clone_job_worker",
    "master_brain",
    "adaptation_profile",
    "regression",
    "recommendation_generator",
    "consolidation",
    "inbox",
    "outbox",
    "amendments",
    "pacing_engine",
    "holiday_planner",
    "calendar_import",
    "calendar_resolution",
    "curriculum_event_worker",
    "curriculum_resolver",
    "curriculum_validator",
    "next_grade",
)
GENERATION_MODULES = {"ai_svc_client", "llm_gateway", "curriculum_engine"}
PROVIDER_MODULES = {"litellm", "anthropic", "openai", "google"}


def _imports(path: Path) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module)
    return names


@pytest.mark.parametrize("module", DETERMINISTIC_MODULES)
def test_profile_and_psychometric_modules_import_no_generation_or_entropy(module):
    imports = _imports(SRC / f"{module}.py")
    leaves = {name.split(".")[-1] for name in imports}
    roots = {name.split(".")[0] for name in imports}
    assert leaves.isdisjoint(GENERATION_MODULES), f"{module} imports a generation module"
    assert roots.isdisjoint(PROVIDER_MODULES), f"{module} imports a provider SDK"
    assert "random" not in roots and "secrets" not in roots, f"{module} imports entropy"


def _explode(*args, **kwargs):
    raise AssertionError("a deterministic computation reached the governed generation client")


@pytest.fixture
def no_generation(monkeypatch):
    monkeypatch.setattr(ai_svc_client, "generate", _explode)
    monkeypatch.setattr(ai_svc_client, "_make_client", _explode)


def _strip_clock(value):
    """Provenance timestamps (wall clock) are not psychometrics; compare without them."""
    if isinstance(value, dict):
        return {
            k: _strip_clock(v) for k, v in value.items() if k not in ("timestamp", "created_at")
        }
    if isinstance(value, list):
        return [_strip_clock(v) for v in value]
    return value


def _twice(fn):
    random.seed(1)
    first = fn()
    random.seed(20_260_901)
    second = fn()
    assert json.dumps(_strip_clock(first), sort_keys=True, default=str) == json.dumps(
        _strip_clock(second), sort_keys=True, default=str
    )
    return first


def _discovery() -> DiscoveryResults:
    return DiscoveryResults(
        chapterResults=[
            DiscoveryChapterResult(
                chapterId="c1", domain="math", correct=7, total=10, difficulty="hard"
            ),
            DiscoveryChapterResult(
                chapterId="c2", domain="ela", correct=4, total=10, difficulty="medium"
            ),
            DiscoveryChapterResult(
                chapterId="c3", domain="science", correct=9, total=10, difficulty="easy"
            ),
        ],
        totalCorrect=20,
        totalAttempts=30,
        xpEarned=100,
        responseLatencies=[900.0, 1200.0, 1500.0],
    )


def _parent() -> ParentAssessmentData:
    return ParentAssessmentData(
        communicationMode="verbal",
        deviceInteraction="tablet",
        responseMethod="touch",
        attentionSpan="short",
        diagnoses=["ADHD", "dyslexia"],
        responses={"sound_sensitivity": "high", "reading_speed": "slow", "focus": 2},
    )


def test_clone_pipeline_profile_synthesis_is_deterministic(no_generation):
    template = dict(clone_pipeline.SEED_TEMPLATES["STANDARD"]["mastery_levels"])
    mastery = _twice(lambda: clone_pipeline._compute_mastery_from_discovery(_discovery(), template))
    assert min(mastery.values()) >= 0.0 and max(mastery.values()) <= 1.0
    signals = _twice(lambda: clone_pipeline._build_disability_signals(_parent()))
    level = _twice(lambda: list(clone_pipeline.derive_functioning_level(_parent(), "STANDARD")))
    assert level[0] in clone_pipeline.SEED_TEMPLATES
    _twice(
        lambda: clone_pipeline._build_xai_explanation(
            mastery,
            signals,
            clone_pipeline.SEED_TEMPLATES[level[0]],
            _discovery(),
            _parent(),
            level[0],
        )
    )
    _twice(lambda: clone_pipeline._compute_visual_identity(mastery, _discovery()))
    _twice(lambda: clone_pipeline._build_sensory_profile(_parent()))
    _twice(lambda: clone_pipeline._build_iep_profile(_parent(), level[0], ["extended time"]))
    _twice(lambda: clone_pipeline._build_initial_episodic(_discovery(), _parent()))


def test_master_brain_diff_apply_classify_are_deterministic(no_generation):
    old = master_brain.default_master_templates()["STANDARD"]["template"]
    new = json.loads(json.dumps(old))
    new["mastery_levels"] = {**new["mastery_levels"], "music": 0.3}
    new["accommodations"] = [*new.get("accommodations", []), "movement breaks"]
    delta = _twice(lambda: master_brain.diff_template(old, new))
    assert not master_brain.delta_is_empty(delta)
    brain = {
        "mastery_levels": {"math": 0.5},
        "active_accommodations": ["extended time"],
        "active_tutors": ["nova"],
        "functional_curriculum": {},
    }
    applied = _twice(
        lambda: master_brain.apply_delta_to_brain(json.loads(json.dumps(brain)), delta)
    )
    assert "music" in applied["mastery_levels"]
    rows = [
        {"learner_id": "a", "approval_status": "approved"},
        {"learner_id": "b", "approval_status": "pending_parent_review"},
        {"learner_id": "c", "approval_status": "amended"},
        {"learner_id": "d", "approval_status": "declined"},
    ]
    _twice(lambda: master_brain.classify_learners_for_upgrade(rows))


def test_adaptation_profile_derivation_is_deterministic(no_generation):
    brain = {
        "mastery_levels": {"math": 0.42, "reading": 0.71},
        "active_accommodations": ["extended time", "read aloud", "reduced choices"],
        "functioning_level_profile": {"level": "SUPPORTED"},
        "sensory_profile": {"sensitivities": [{"key": "sound", "value": "high"}]},
    }
    baseline = {"subject_thetas": {"math": -0.4, "reading": 0.6}}
    profile = _twice(
        lambda: adaptation_profile.derive_adaptation_profile(
            learner_tenant_id="tenant-1",
            tutor_slug="nova",
            brain=json.loads(json.dumps(brain)),
            baseline=json.loads(json.dumps(baseline)),
        )
    )
    assert isinstance(profile, dict) and profile
    _twice(lambda: adaptation_profile.normalize_accommodations(brain["active_accommodations"]))
    _twice(
        lambda: [
            adaptation_profile.band_from_mastery(m, t)
            for m, t in ((0.1, None), (0.5, 0.2), (0.9, -1.0))
        ]
    )


def test_regression_assessment_is_deterministic(no_generation):
    cases = [
        {"p": 0.42, "trend": "declining", "n_obs": 6, "recent_p": [0.71, 0.66, 0.58, 0.5]},
        {"p": 0.9, "trend": "stable", "n_obs": 9, "recent_p": [0.9, 0.91]},
        {"p": 0.2, "trend": "declining", "n_obs": 2, "recent_p": [0.5]},
        {"p": 0.0, "trend": "declining", "n_obs": 5, "recent_p": [0.0]},
    ]
    out = _twice(lambda: [regression.assess_skill_regression(**c).__dict__ for c in cases])
    assert out[0]["flag"] is True and out[1]["flag"] is False
    assert out[2]["reason"] == "insufficient_observations" and out[3]["reason"] == "no_signal"


def test_recommendation_dedup_and_inbox_folds_are_deterministic(no_generation):
    payloads = [
        ("regression_alert", {"domain": "math"}),
        ("accommodation_add", {"accommodation": "Extended Time"}),
        ("rebaseline", {}),
    ]
    _twice(lambda: [recommendation_generator._dedup_key(t, p) for t, p in payloads])
    _twice(lambda: [inbox.fold_subject_mastery(0.4, r) for r in (0.0, 0.5, 1.0)])
    evidence = [
        {"skillCode": "math.add", "attempted": 5, "correct": 5, "supports": 0},
        {"skillCode": "math.sub", "attempted": 4, "correct": 1, "supports": 2},
    ]
    _twice(
        lambda: inbox.apply_scaffold_evidence(
            {"math.add": {"level": 1, "streak": 2, "updatedAt": "t0"}},
            evidence,
            difficulty_band="below_grade",
            now_iso="2026-09-01T00:00:00Z",
        )
    )
    _twice(lambda: inbox.initial_scaffold_level("hard"))


def test_pacing_and_consolidation_helpers_are_deterministic(no_generation):
    scope = {
        "terms": [
            {
                "term_number": 1,
                "title": "T1",
                "duration_weeks": 2,
                "units": [
                    {"title": "U1", "duration_weeks": 1, "standards_addressed": ["a"]},
                    {"title": "U2", "duration_weeks": 1, "standards_addressed": ["b"]},
                ],
            }
        ]
    }
    _twice(lambda: pacing_engine.flatten_unit_weeks(scope))
    _twice(lambda: [pacing_engine.grade_transition(g) for g in ("K", "3", "8", "12", None)])
    web_rows = [
        {
            "id": "w1",
            "learner_id": "l1",
            "tenant_id": "t",
            "approval_status": "approved",
            "approved_by_parent": True,
            "revision": 2,
        },
        {
            "id": "w2",
            "learner_id": "l2",
            "tenant_id": "t",
            "approval_status": "declined",
            "approved_by_parent": False,
            "revision": 1,
        },
    ]
    _twice(lambda: [consolidation._web_row_teachable(r) for r in web_rows])
