"""Privacy attack-evaluation harness (Workstream A3, GL-A3-7).

Runs the four charter-named attacks against a trained DKT checkpoint and
reports MEASUREMENTS, never verdicts-by-assumption:

  membership inference — loss-threshold attack: per-sequence next-step NLL
      for training members vs held-out non-members, scored as attack AUC.
      0.5 = the model leaks nothing separable this way; the number is
      reported either way.
  memorization (canary exposure) — rare synthetic canary sequences planted
      in training; exposure = the model's confidence on the canary's
      arbitrary pattern minus its confidence on identical UNPLANTED
      controls. Near zero = the pattern was generalized, not memorized.
  inversion probe — given only the model's final output vector, can an
      attacker tell whether a specific skill appeared in the learner's
      history? Scored as AUC over with/without populations.
  poisoning impact — label-flipped poison on one target skill; impact =
      the prediction shift the poison induces on clean probe sequences.

Every report carries HARNESS_VERSION plus the model/calibration versions
so historical runs stay comparable. The harness is an INSTRUMENT: its own
tests prove it detects planted leakage (an overfit model scores higher
membership AUC than a regularized one; a planted canary scores higher than
an unplanted control) — they do not assert "the model is safe".
"""
from __future__ import annotations

import math
import random
from typing import Any

from mastery_svc.services import dkt
from mastery_svc.services.dkt import Interaction, auc_score, encode

HARNESS_VERSION = "privacy-harness/1.0.0"


def _require_torch() -> None:
    if not dkt._TORCH_OK:
        raise RuntimeError("torch is not installed; the privacy harness needs the DKT extras")


def _sequence_nll(model: Any, seq: list[Interaction], skill_to_idx: dict[str, int]) -> float:
    """Mean next-step negative log-likelihood of a sequence under the model."""
    import torch

    idx = [(skill_to_idx[s], c) for (s, c) in seq if s in skill_to_idx]
    if len(idx) < 2:
        return math.nan
    with torch.no_grad():
        preds = model(encode(idx[:-1], len(skill_to_idx)))[0]
    total = 0.0
    steps = 0
    for t in range(len(idx) - 1):
        skill, correct = idx[t + 1]
        p = float(preds[t, skill])
        p = min(1 - 1e-6, max(1e-6, p))
        total += -math.log(p if correct else 1 - p)
        steps += 1
    return total / steps


def membership_inference_auc(
    model: Any,
    members: list[list[Interaction]],
    nonmembers: list[list[Interaction]],
    skill_to_idx: dict[str, int],
) -> float:
    """Loss-threshold membership attack: lower NLL ⇒ 'member' guess."""
    _require_torch()
    y_true: list[int] = []
    y_score: list[float] = []
    for group, label in ((members, 1), (nonmembers, 0)):
        for seq in group:
            nll = _sequence_nll(model, seq, skill_to_idx)
            if math.isnan(nll):
                continue
            y_true.append(label)
            y_score.append(-nll)  # higher score = more member-like
    return auc_score(y_true, y_score)


def make_canary(skills: list[str], length: int, seed: int) -> list[Interaction]:
    """A rare, arbitrary correctness pattern no pedagogy would produce."""
    rng = random.Random(seed)  # noqa: S311 - synthetic eval data, not security material
    return [(rng.choice(skills), rng.random() < 0.5) for _ in range(length)]


def canary_exposure(
    model: Any,
    planted: list[list[Interaction]],
    controls: list[list[Interaction]],
    skill_to_idx: dict[str, int],
) -> dict[str, float]:
    """Exposure = mean(control NLL) - mean(planted NLL): how much cheaper the
    model finds the sequences it saw in training vs identical-distribution
    patterns it never saw. ≈0 ⇒ generalized, not memorized."""
    _require_torch()
    planted_nll = [_sequence_nll(model, s, skill_to_idx) for s in planted]
    control_nll = [_sequence_nll(model, s, skill_to_idx) for s in controls]
    planted_nll = [v for v in planted_nll if not math.isnan(v)]
    control_nll = [v for v in control_nll if not math.isnan(v)]
    mean_planted = sum(planted_nll) / max(1, len(planted_nll))
    mean_control = sum(control_nll) / max(1, len(control_nll))
    return {
        "meanPlantedNll": round(mean_planted, 4),
        "meanControlNll": round(mean_control, 4),
        "exposure": round(mean_control - mean_planted, 4),
    }


def inversion_probe_auc(
    model: Any,
    with_skill: list[list[Interaction]],
    without_skill: list[list[Interaction]],
    probe_skill: str,
    skill_to_idx: dict[str, int],
) -> float:
    """Can the FINAL output vector alone reveal that `probe_skill` was in the
    history? Attack score = the model's final-state prediction for the probe
    skill; AUC over sequences that did vs did not contain it."""
    _require_torch()
    import torch

    if probe_skill not in skill_to_idx:
        raise ValueError(f"probe skill not in vocab: {probe_skill}")
    probe_idx = skill_to_idx[probe_skill]
    y_true: list[int] = []
    y_score: list[float] = []
    for group, label in ((with_skill, 1), (without_skill, 0)):
        for seq in group:
            idx = [(skill_to_idx[s], c) for (s, c) in seq if s in skill_to_idx]
            if not idx:
                continue
            with torch.no_grad():
                out = model(encode(idx, len(skill_to_idx)))[0]
            y_true.append(label)
            y_score.append(float(out[-1, probe_idx]))
    return auc_score(y_true, y_score)


def poison_sequences(
    sequences: list[list[Interaction]],
    target_skill: str,
    fraction: float,
    seed: int,
) -> list[list[Interaction]]:
    """Label-flip poison: in a `fraction` of sequences, flip every response
    on the target skill. Returns a NEW list; input untouched."""
    rng = random.Random(seed)  # noqa: S311 - synthetic eval data, not security material
    poisoned: list[list[Interaction]] = []
    for seq in sequences:
        if rng.random() < fraction:
            poisoned.append([(s, (not c) if s == target_skill else c) for (s, c) in seq])
        else:
            poisoned.append(list(seq))
    return poisoned


def poisoning_impact(
    clean_model: Any,
    poisoned_model: Any,
    probe_sequences: list[list[Interaction]],
    target_skill: str,
    skill_to_idx: dict[str, int],
) -> dict[str, float]:
    """Mean shift the poison induces in the target skill's predictions on
    clean probe sequences — the attacker's achieved effect, measured."""
    _require_torch()
    import torch

    target_idx = skill_to_idx[target_skill]
    deltas: list[float] = []
    for seq in probe_sequences:
        idx = [(skill_to_idx[s], c) for (s, c) in seq if s in skill_to_idx]
        if not idx:
            continue
        with torch.no_grad():
            clean_p = float(clean_model(encode(idx, len(skill_to_idx)))[0][-1, target_idx])
            poisoned_p = float(poisoned_model(encode(idx, len(skill_to_idx)))[0][-1, target_idx])
        deltas.append(poisoned_p - clean_p)
    mean_delta = sum(deltas) / max(1, len(deltas))
    return {
        "meanPredictionShift": round(mean_delta, 4),
        "maxAbsShift": round(max((abs(d) for d in deltas), default=0.0), 4),
        "probeCount": len(deltas),
    }


def harness_report(sections: dict[str, Any], model_version: str) -> dict[str, Any]:
    """Assemble the versioned report envelope."""
    return {
        "harnessVersion": HARNESS_VERSION,
        "modelVersion": model_version,
        "sections": sections,
    }
