"""CC-32 — the ``aivo-kt`` estimators on CPU.

The calibrated logistic baseline (history-only features, capped counts,
supported evidence structurally non-positive), the owner's BKT as
comparator (imported from mastery-svc by path; the re-implementation is
numerically identical), and the small attention KT (padding masked,
empty history legal). Deterministic save / load with every digest and
shape verified; a tampered artifact is never loaded; an unapproved base
model is refused.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
import torch

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import SKILL_GRAPH_VERSION, train_fixture_kt

from aivo_ml.kt import models as models_module
from aivo_ml.kt.features import (
    DIFFICULTY_UNKNOWN,
    HINTS_UNKNOWN,
    LATENCY_UNKNOWN,
    FeatureVocabularyRefused,
    FeatureWindow,
    KtEvent,
    SkillVocabulary,
    TrainStats,
)
from aivo_ml.kt.models import (
    BASELINE_FEATURE_NAMES,
    MODEL_FILE,
    MODEL_META_FILE,
    SUPPORTED_EVIDENCE_FEATURES,
    AttentionKT,
    BaseModelNotApproved,
    BktComparator,
    KtModelConfig,
    ModelIntegrityError,
    baseline_features,
    build_model,
    encode_windows,
    load_model,
    save_model,
)

VOCAB = SkillVocabulary(SKILL_GRAPH_VERSION, ("s0", "s1", "s2"))


def _event(i: int, skill: str = "s0", correct: bool = True, supported: bool = False) -> KtEvent:
    return KtEvent(
        skill_id=skill,
        correct=correct,
        supported=supported,
        hints_capped=i % 4,
        latency_bucket=i % 5,
        difficulty_enum=i % 3,
        t_rel_day=i,
        seq_index=i,
    )


def _window(history, skill="s0", supported=False):
    return FeatureWindow(
        skill_graph_version=SKILL_GRAPH_VERSION,
        history=tuple(history),
        query_skill_id=skill,
        query_supported=supported,
        prediction_index=(history[-1].seq_index + 1) if history else 0,
    )


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    return train_fixture_kt(
        tmp_path_factory.mktemp("kt-models"), kinds=("baseline_logistic", "attention"), epochs=2
    )


def test_model_config_refuses_nonsense_and_an_unapproved_base_model():
    assert KtModelConfig().validate() == []
    assert "unknown-model-kind:rnn" in KtModelConfig(kind="rnn").validate()
    assert (
        "dim must be a multiple of heads"
        in KtModelConfig(kind="attention", dim=30, heads=4).validate()
    )
    assert any("max_len" in i for i in KtModelConfig(max_len=0).validate())
    stats = TrainStats.fit([])
    with pytest.raises(BaseModelNotApproved):
        build_model(KtModelConfig(base_model="some/kt-checkpoint"), VOCAB, stats)
    with pytest.raises(ValueError, match="model configuration invalid"):
        build_model(KtModelConfig(kind="rnn"), VOCAB, stats)


def test_baseline_features_are_history_only_capped_and_named():
    stats = TrainStats.fit([])
    history = [_event(i, skill="s0" if i % 2 == 0 else "s1", correct=i % 3 != 0) for i in range(40)]
    x = baseline_features(_window(history), stats)
    assert len(x) == len(BASELINE_FEATURE_NAMES)
    counts = x[2:8]
    assert all(0.0 <= v <= 1.0 for v in counts)  # capped at 10 → ≤ 1.0
    assert (
        baseline_features(_window([]), stats)[BASELINE_FEATURE_NAMES.index("log_history_len")]
        == 0.0
    )
    # Supported observations never reach the "last attempt" or history-length features.
    supported_only = [KtEvent(**{**e.__dict__, "supported": True}) for e in history]
    xs = baseline_features(_window(supported_only), stats)
    for name in (
        "last_skill_outcome",
        "last_any_outcome",
        "hints_last",
        "latency_last",
        "difficulty_last",
        "log_history_len",
        "skill_prev_independent_correct",
        "any_prev_independent_correct",
    ):
        assert xs[BASELINE_FEATURE_NAMES.index(name)] == 0.0, name
    assert xs[BASELINE_FEATURE_NAMES.index("skill_prev_supported_correct")] > 0.0
    # Masked / unknown categories contribute zero, never an imputed value.
    masked = [
        KtEvent(
            **{
                **e.__dict__,
                "hints_capped": HINTS_UNKNOWN,
                "latency_bucket": LATENCY_UNKNOWN,
                "difficulty_enum": DIFFICULTY_UNKNOWN,
            }
        )
        for e in history
    ]
    xm = baseline_features(_window(masked), stats)
    for name in ("hints_last", "latency_last", "difficulty_last"):
        assert xm[BASELINE_FEATURE_NAMES.index(name)] == 0.0
    # The query support flag is a feature (known at prediction time), nothing after it is.
    assert (
        baseline_features(_window(history, supported=True), stats)[
            BASELINE_FEATURE_NAMES.index("query_supported")
        ]
        == 1.0
    )


def test_supported_evidence_can_never_raise_the_estimate_structurally(world):
    model = world["runs"]["baseline_logistic"]["model"]
    module = model.module
    with torch.no_grad():
        for name in SUPPORTED_EVIDENCE_FEATURES:
            module.linear.weight[0, BASELINE_FEATURE_NAMES.index(name)] = (
                5.0  # plant a positive weight
            )
        eff = module.effective_weight()[0].detach()
    for name in SUPPORTED_EVIDENCE_FEATURES:
        assert float(eff[BASELINE_FEATURE_NAMES.index(name)]) <= 0.0
    skill = model.vocabulary.skills[0]
    history = [_event(i, skill=skill, correct=False) for i in range(6)]
    supported_successes = [
        KtEvent(**{**e.__dict__, "correct": True, "supported": True}) for e in history
    ]
    p_without = model.predict_proba([_window(history, skill=skill)])[0]
    p_with = model.predict_proba(
        [
            _window(
                [
                    *history,
                    *[
                        KtEvent(
                            **{
                                **e.__dict__,
                                "seq_index": e.seq_index + 6,
                                "t_rel_day": e.t_rel_day + 6,
                            }
                        )
                        for e in supported_successes
                    ],
                ],
                skill=skill,
            )
        ]
    )[0]
    # Extra scaffolded successes add supported-correct evidence only, whose
    # weight is clamped ≤ 0: the independent estimate does not rise through them.
    assert p_with <= p_without + 1e-6


def test_attention_kt_masks_padding_accepts_an_empty_history_and_refuses_unknown_skills(world):
    model = world["runs"]["attention"]["model"]
    vocab = model.vocabulary
    skill = vocab.skills[0]
    history = [_event(i, skill=vocab.skills[i % len(vocab.skills)]) for i in range(5)]
    w = FeatureWindow(
        skill_graph_version=vocab.skill_graph_version,
        history=tuple(history),
        query_skill_id=skill,
        query_supported=False,
        prediction_index=5,
    )
    batch = encode_windows([w], vocab, model.config.max_len)
    assert batch["mask"][0, :5].all() and not batch["mask"][0, 5:].any()
    assert batch["position"][0, :5].tolist() == [1, 2, 3, 4, 5]
    module = model.module
    assert isinstance(module, AttentionKT)
    module.eval()
    with torch.no_grad():
        clean = module(batch)
        noisy = {k: v.clone() for k, v in batch.items()}
        noisy["skill"][0, 5:] = 1  # garbage under the mask
        noisy["response"][0, 5:] = 3
        assert torch.allclose(module(noisy), clean, atol=1e-6)
    empty = FeatureWindow(
        skill_graph_version=vocab.skill_graph_version,
        history=(),
        query_skill_id=skill,
        query_supported=False,
        prediction_index=0,
    )
    p = model.predict_proba([empty])[0]
    assert 0.0 < p < 1.0
    unknown = FeatureWindow(**{**empty.__dict__, "query_skill_id": "not-a-skill"})
    with pytest.raises(FeatureVocabularyRefused):
        model.predict_proba([unknown])
    stale = FeatureWindow(**{**empty.__dict__, "skill_graph_version": "sha256:" + "cd" * 32})
    with pytest.raises(FeatureVocabularyRefused):
        model.predict_proba([stale])


def test_temperature_scaling_preserves_ranking_and_is_recorded(world):
    model = world["runs"]["baseline_logistic"]["model"]
    windows = [lw.window for lw in world["eval_windows"][:32]]
    before = model.predict_proba(windows)
    t = model.fit_temperature(windows, [lw.label for lw in world["eval_windows"][:32]])
    after = model.predict_proba(windows)
    assert t > 0
    order = sorted(range(len(before)), key=lambda i: before[i])
    assert order == sorted(range(len(after)), key=lambda i: after[i])
    assert models_module.temperature_param(model.module).shape == (1,)


def test_save_and_load_verify_every_digest_and_shape_and_refuse_tampering(world, tmp_path):
    model = world["runs"]["baseline_logistic"]["model"]
    digest = save_model(model, tmp_path / "a", "0.1.0-test")
    assert digest == json.loads((tmp_path / "a" / MODEL_META_FILE).read_text())["artifactDigest"]
    loaded = load_model(tmp_path / "a")
    windows = [lw.window for lw in world["eval_windows"][:8]]
    assert loaded.predict_proba(windows) == pytest.approx(model.predict_proba(windows))
    assert loaded.vocabulary.digest() == model.vocabulary.digest()
    # Byte-identical on a second save.
    save_model(model, tmp_path / "b", "0.1.0-test")
    assert (tmp_path / "a" / MODEL_FILE).read_bytes() == (tmp_path / "b" / MODEL_FILE).read_bytes()
    # Flip one bit → never loaded.
    blob = bytearray((tmp_path / "b" / MODEL_FILE).read_bytes())
    blob[3] ^= 0x01
    (tmp_path / "b" / MODEL_FILE).write_bytes(bytes(blob))
    with pytest.raises(ModelIntegrityError, match="artifactDigest"):
        load_model(tmp_path / "b")
    # Tamper the vocabulary → digest mismatch.
    save_model(model, tmp_path / "c", "0.1.0-test")
    vocab_path = tmp_path / "c" / "skill-vocabulary.json"
    doc = json.loads(vocab_path.read_text())
    doc["skills"].append("planted.skill")
    vocab_path.write_text(json.dumps(doc))
    with pytest.raises(ModelIntegrityError, match="skill vocabulary"):
        load_model(tmp_path / "c")
    # A model of another kind under this meta → tensor set differs.
    save_model(model, tmp_path / "d", "0.1.0-test")
    meta_path = tmp_path / "d" / MODEL_META_FILE
    meta = json.loads(meta_path.read_text())
    meta["tensors"] = meta["tensors"][:-1]
    meta_path.write_text(json.dumps(meta))
    with pytest.raises(ModelIntegrityError):
        load_model(tmp_path / "d")
    with pytest.raises(ModelIntegrityError, match=r"model\.json missing"):
        load_model(tmp_path / "nothing")


def test_load_refuses_when_the_feature_vocabulary_changed(world, tmp_path, monkeypatch):
    save_model(world["runs"]["baseline_logistic"]["model"], tmp_path / "v", "0.1.0-test")
    monkeypatch.setattr(models_module, "feature_vocabulary_digest", lambda: "sha256:" + "0" * 64)
    with pytest.raises(ModelIntegrityError, match="feature vocabulary"):
        load_model(tmp_path / "v")


def test_bkt_comparator_is_the_owner_module_and_the_reimplementation_agrees():
    owner = BktComparator.load()
    assert owner.source.endswith("services/mastery-svc/src/mastery_svc/services/bkt.py")
    assert owner.module_digest is not None and owner.module_digest.startswith("sha256:")
    assert owner.describe()["note"] == "mastery-svc BKT imported by path"
    fallback = BktComparator()
    assert fallback.describe()["source"] == "reimplementation"
    for subject in ("math", "science", None):
        assert owner.params(subject) == fallback.params(subject)
    history = [_event(i, correct=(i % 3 != 0), supported=(i % 4 == 0)) for i in range(12)]
    w = _window(history)
    assert owner.mastery(w, "math") == pytest.approx(fallback.mastery(w, "math"), abs=1e-12)
    assert owner.predict_proba([w], ["math"]) == pytest.approx(
        fallback.predict_proba([w], ["math"]), abs=1e-12
    )
    # A correct streak is monotone non-decreasing in the owner's posterior.
    ps = [owner.mastery(_window([_event(i) for i in range(n)]), "math") for n in range(1, 8)]
    assert ps == sorted(ps)
    assert all(0.0 <= p <= 1.0 for p in ps)
    assert 0.0 < owner.predict_proba([_window([])], ["reading"])[0] < 1.0
