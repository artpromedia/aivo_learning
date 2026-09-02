"""``aivo-kt`` estimators (CC-32): a calibrated logistic baseline, the
existing mastery-svc BKT as comparator, and a small attention KT.

* :class:`BaselineLogisticKT` — logistic regression over a fixed,
  named feature vector computed from the window's history only (counts
  capped at 10, last INDEPENDENT outcome, hints / latency / difficulty of
  the last independent attempt, recency bucket, train-only skill priors)
  with a fitted temperature; scaffolded successes enter only through
  non-positive weights. Interpretable, cheap, the model to beat.
* :class:`BktComparator` — the mastery owner's own BKT
  (``services/mastery-svc/src/mastery_svc/services/bkt.py``) imported by
  path when the checkout has it; otherwise a faithful re-implementation
  of the same two-step posterior, and the comparator SAYS which one ran.
* :class:`AttentionKT` — a SAKT-style single-block attention model: the
  query skill (+ support flag) attends over embedded history
  observations (skill, response, latency, hints, difficulty, time
  bucket, position) behind a padding mask, with a learned start token so
  an empty history is a legal input; temperature-calibrated.

All torch work is CPU, single-threaded and seeded; weights are saved as
a float32 little-endian blob in a fixed tensor order so the same inputs
produce a byte-identical artifact, and loading re-hashes the blob and
checks every shape before a weight is used. A base checkpoint may be
named only if it is on ``APPROVED_BASE_MODELS`` (empty → refused).
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import math
import random
import struct
import sys
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, cast

import torch
from torch import nn

from aivo_ml.kt import KT_MODEL_ID
from aivo_ml.kt.features import (
    DIFFICULTY_CATEGORIES,
    DIFFICULTY_UNKNOWN,
    FEATURE_SCHEMA_VERSION,
    HINTS_CATEGORIES,
    HINTS_UNKNOWN,
    LATENCY_CATEGORIES,
    LATENCY_UNKNOWN,
    MAX_SEQUENCE_LEN,
    RESPONSE_CATEGORIES,
    TIME_CATEGORIES,
    TIME_UNKNOWN,
    FeatureVocabularyRefused,
    FeatureWindow,
    KtEvent,
    SkillVocabulary,
    TrainStats,
    digest_of,
    feature_vocabulary_digest,
    time_bucket,
)
from aivo_ml.training.config import APPROVED_BASE_MODELS

MODELS_VERSION = "1.0.0"
MODEL_KINDS: tuple[str, ...] = ("baseline_logistic", "attention")
MODEL_FILE = "model.bin"
MODEL_META_FILE = "model.json"
STATS_FILE = "train-stats.json"
VOCAB_FILE = "skill-vocabulary.json"
MODEL_KIND_TAG = "aivo.kt-model/1"

_COUNT_CAP = 10
_LOGIT_CLAMP = 12.0


class BaseModelNotApproved(PermissionError):
    """A base checkpoint was named that is not on the approved list (HOLD)."""


class ModelIntegrityError(RuntimeError):
    """The model bytes do not match their manifest. Never loaded."""


def set_seeds(seed: int) -> None:
    random.seed(seed)
    torch.manual_seed(seed)
    torch.set_num_threads(1)


def _logit(p: float) -> float:
    p = min(1.0 - 1e-6, max(1e-6, p))
    return math.log(p / (1.0 - p))


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-_LOGIT_CLAMP, min(_LOGIT_CLAMP, x))))


@dataclass(frozen=True)
class KtModelConfig:
    kind: str = "baseline_logistic"
    dim: int = 32
    heads: int = 2
    ffn: int = 64
    #: Attention window (most recent observations the model attends to).
    max_len: int = 64
    seed: int = 20260901
    #: A base checkpoint to adapt. Refused unless approved (none is).
    base_model: str | None = None

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.kind not in MODEL_KINDS:
            issues.append(f"unknown-model-kind:{self.kind}")
        if self.dim <= 0 or self.heads <= 0 or self.ffn <= 0:
            issues.append("dim, heads and ffn must be positive")
        elif self.dim % self.heads != 0:
            issues.append("dim must be a multiple of heads")
        if not 1 <= self.max_len <= MAX_SEQUENCE_LEN:
            issues.append(f"max_len must be in [1, {MAX_SEQUENCE_LEN}]")
        if self.base_model is not None and self.base_model not in APPROVED_BASE_MODELS:
            issues.append(
                f"base-model-not-approved:{self.base_model} (APPROVED_BASE_MODELS is "
                f"{sorted(APPROVED_BASE_MODELS) or 'empty'})"
            )
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {**asdict(self), "modelsVersion": MODELS_VERSION, "modelId": KT_MODEL_ID}

    def digest(self) -> str:
        return digest_of(self.to_dict())


# ── Baseline features ────────────────────────────────────────────────

BASELINE_FEATURE_NAMES: tuple[str, ...] = (
    "prior_logit",
    "independent_prior_logit",
    "skill_prev_independent_correct",
    "skill_prev_incorrect",
    "skill_prev_supported_correct",
    "any_prev_independent_correct",
    "any_prev_supported_correct",
    "any_prev_incorrect",
    "last_skill_outcome",
    "last_any_outcome",
    "query_supported",
    "hints_last",
    "latency_last",
    "difficulty_last",
    "recency_bucket",
    "log_history_len",
)


def baseline_features(window: FeatureWindow, stats: TrainStats) -> list[float]:
    """The named feature vector for one window — history only, train-only
    priors, every count capped (contract §9.3).

    Scaffolded success is never independent evidence (CC-21 §3.2), by
    construction: a SUPPORTED correct observation reaches the vector ONLY
    through the two ``*_prev_supported_correct`` counts, whose weights are
    clamped non-positive (:data:`SUPPORTED_EVIDENCE_FEATURES`). Every
    "last attempt" feature, the recency bucket and the history-length
    feature are computed over INDEPENDENT observations, so adding
    scaffolded successes can never raise the estimate. A supported
    INCORRECT answer counts as an incorrect answer (failure with support is
    still failure)."""
    skill = window.query_skill_id
    independent = [e for e in window.history if not e.supported]
    same = [e for e in window.history if e.skill_id == skill]
    same_independent = [e for e in same if not e.supported]
    skill_correct = sum(1 for e in same_independent if e.correct)
    skill_incorrect = sum(1 for e in same if not e.correct)
    skill_sup_correct = sum(1 for e in same if e.correct and e.supported)
    any_correct = sum(1 for e in independent if e.correct)
    any_sup_correct = sum(1 for e in window.history if e.correct and e.supported)
    any_incorrect = sum(1 for e in window.history if not e.correct)
    last_skill = same_independent[-1] if same_independent else None
    last_any = independent[-1] if independent else None
    recency = TIME_UNKNOWN
    if (
        last_skill is not None
        and last_any is not None
        and last_skill.t_rel_day is not None
        and last_any.t_rel_day is not None
    ):
        recency = time_bucket(max(0, last_any.t_rel_day - last_skill.t_rel_day))
    return [
        _logit(stats.prior(skill)),
        _logit(stats.independent_prior(skill)),
        min(skill_correct, _COUNT_CAP) / _COUNT_CAP,
        min(skill_incorrect, _COUNT_CAP) / _COUNT_CAP,
        min(skill_sup_correct, _COUNT_CAP) / _COUNT_CAP,
        min(any_correct, _COUNT_CAP) / _COUNT_CAP,
        min(any_sup_correct, _COUNT_CAP) / _COUNT_CAP,
        min(any_incorrect, _COUNT_CAP) / _COUNT_CAP,
        0.0 if last_skill is None else (1.0 if last_skill.correct else -1.0),
        0.0 if last_any is None else (1.0 if last_any.correct else -1.0),
        1.0 if window.query_supported else 0.0,
        0.0
        if last_skill is None or last_skill.hints_capped == HINTS_UNKNOWN
        else last_skill.hints_capped / 3.0,
        0.0
        if last_skill is None or last_skill.latency_bucket == LATENCY_UNKNOWN
        else last_skill.latency_bucket / 4.0,
        0.0
        if last_skill is None or last_skill.difficulty_enum == DIFFICULTY_UNKNOWN
        else last_skill.difficulty_enum / 2.0,
        recency / float(TIME_UNKNOWN),
        math.log1p(len(independent)) / math.log1p(MAX_SEQUENCE_LEN),
    ]


#: Features whose weight is CONSTRAINED to be non-positive: a scaffolded
#: success can never raise the independent-mastery estimate (CC-21 §3.2:
#: "scaffolded success is never counted as independent mastery"). The
#: constraint is structural, not learned.
SUPPORTED_EVIDENCE_FEATURES: tuple[str, ...] = (
    "skill_prev_supported_correct",
    "any_prev_supported_correct",
)


def temperature_param(module: nn.Module) -> torch.Tensor:
    """The calibration temperature parameter every KT module carries."""
    return cast(torch.Tensor, module.log_temperature)


class BaselineLogisticKT(nn.Module):
    non_positive_mask: torch.Tensor

    def __init__(self, n_features: int = len(BASELINE_FEATURE_NAMES)) -> None:
        super().__init__()
        self.linear = nn.Linear(n_features, 1)
        self.log_temperature = nn.Parameter(torch.zeros(1))
        mask = torch.zeros(n_features, dtype=torch.bool)
        for name in SUPPORTED_EVIDENCE_FEATURES:
            if name in BASELINE_FEATURE_NAMES:
                mask[BASELINE_FEATURE_NAMES.index(name)] = True
        self.register_buffer("non_positive_mask", mask)

    def effective_weight(self) -> torch.Tensor:
        weight = self.linear.weight
        return torch.where(self.non_positive_mask, torch.clamp(weight, max=0.0), weight)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        logits = x @ self.effective_weight().T + self.linear.bias
        return logits.squeeze(-1) / torch.exp(self.log_temperature)

    def representation(self, x: torch.Tensor) -> torch.Tensor:
        return x


# ── Attention KT ─────────────────────────────────────────────────────


class AttentionKT(nn.Module):
    def __init__(self, vocab_size: int, config: KtModelConfig) -> None:
        super().__init__()
        dim = config.dim
        self.max_len = config.max_len
        self.skill = nn.Embedding(vocab_size, dim, padding_idx=0)
        # +1: index 0 is the learned start token's response slot.
        self.response = nn.Embedding(RESPONSE_CATEGORIES + 1, dim)
        self.latency = nn.Embedding(LATENCY_CATEGORIES + 1, dim)
        self.hints = nn.Embedding(HINTS_CATEGORIES + 1, dim)
        self.difficulty = nn.Embedding(DIFFICULTY_CATEGORIES + 1, dim)
        self.time = nn.Embedding(TIME_CATEGORIES + 1, dim)
        self.position = nn.Embedding(config.max_len + 1, dim)
        self.query_supported = nn.Embedding(2, dim)
        self.start = nn.Parameter(torch.zeros(dim))
        self.attn = nn.MultiheadAttention(dim, config.heads, batch_first=True)
        self.norm1 = nn.LayerNorm(dim)
        self.norm2 = nn.LayerNorm(dim)
        self.ffn = nn.Sequential(nn.Linear(dim, config.ffn), nn.ReLU(), nn.Linear(config.ffn, dim))
        self.out = nn.Linear(dim, 1)
        self.log_temperature = nn.Parameter(torch.zeros(1))
        nn.init.normal_(self.start, std=0.02)

    def _encode(self, batch: dict[str, torch.Tensor]) -> tuple[torch.Tensor, torch.Tensor]:
        x = (
            self.skill(batch["skill"])
            + self.response(batch["response"])
            + self.latency(batch["latency"])
            + self.hints(batch["hints"])
            + self.difficulty(batch["difficulty"])
            + self.time(batch["time"])
            + self.position(batch["position"])
        )
        b = x.shape[0]
        start = self.start.expand(b, 1, -1)
        keys = torch.cat([start, x], dim=1)
        valid = torch.cat([torch.ones(b, 1, dtype=torch.bool), batch["mask"]], dim=1)
        q = self.skill(batch["query_skill"]) + self.query_supported(batch["query_supported"])
        q = q.unsqueeze(1)
        attn_out, _ = self.attn(q, keys, keys, key_padding_mask=~valid)
        h = self.norm1(q + attn_out)
        h = self.norm2(h + self.ffn(h))
        return h.squeeze(1), x

    def forward(self, batch: dict[str, torch.Tensor]) -> torch.Tensor:
        h, _ = self._encode(batch)
        return self.out(h).squeeze(-1) / torch.exp(self.log_temperature)

    def representation(self, batch: dict[str, torch.Tensor]) -> torch.Tensor:
        h, _ = self._encode(batch)
        return h


def encode_windows(
    windows: Sequence[FeatureWindow], vocabulary: SkillVocabulary, max_len: int
) -> dict[str, torch.Tensor]:
    """Right-padded category tensors for the MOST RECENT ``max_len``
    history events of each window (mask True = real event)."""
    b = len(windows)
    skill = torch.zeros(b, max_len, dtype=torch.long)
    response = torch.zeros(b, max_len, dtype=torch.long)
    latency = torch.zeros(b, max_len, dtype=torch.long)
    hints = torch.zeros(b, max_len, dtype=torch.long)
    difficulty = torch.zeros(b, max_len, dtype=torch.long)
    time_t = torch.zeros(b, max_len, dtype=torch.long)
    position = torch.zeros(b, max_len, dtype=torch.long)
    mask = torch.zeros(b, max_len, dtype=torch.bool)
    q_skill = torch.zeros(b, dtype=torch.long)
    q_sup = torch.zeros(b, dtype=torch.long)
    for i, window in enumerate(windows):
        history = window.history[-max_len:]
        for j, ev in enumerate(history):
            skill[i, j] = vocabulary.index(ev.skill_id)
            response[i, j] = ev.response + 1
            latency[i, j] = ev.latency_bucket + 1
            hints[i, j] = ev.hints_capped + 1
            difficulty[i, j] = ev.difficulty_enum + 1
            time_t[i, j] = ev.time_bucket + 1
            position[i, j] = j + 1
            mask[i, j] = True
        q_skill[i] = vocabulary.index(window.query_skill_id)
        q_sup[i] = 1 if window.query_supported else 0
    return {
        "skill": skill,
        "response": response,
        "latency": latency,
        "hints": hints,
        "difficulty": difficulty,
        "time": time_t,
        "position": position,
        "mask": mask,
        "query_skill": q_skill,
        "query_supported": q_sup,
    }


# ── The loaded model ─────────────────────────────────────────────────


@dataclass
class KtModel:
    config: KtModelConfig
    module: nn.Module
    vocabulary: SkillVocabulary
    stats: TrainStats
    meta: dict[str, Any]
    #: Where the module's parameters live; inputs are moved there. ``cpu``
    #: unless the trainer resolved a real accelerator (never assumed).
    device: str = "cpu"

    @property
    def kind(self) -> str:
        return self.config.kind

    def to(self, device: str) -> KtModel:
        """Move the module to ``device`` (the trainer's resolved device)."""
        self.module.to(torch.device(device))
        self.device = device
        return self

    @property
    def artifact_digest(self) -> str:
        return str(self.meta.get("artifactDigest", ""))

    def _inputs(self, windows: Sequence[FeatureWindow]) -> Any:
        for window in windows:
            issues = window.issues(self.vocabulary)
            if issues:
                raise FeatureVocabularyRefused(issues)
        device = torch.device(self.device)
        if self.kind == "baseline_logistic":
            return torch.tensor(
                [baseline_features(w, self.stats) for w in windows], dtype=torch.float32
            ).to(device)
        encoded = encode_windows(windows, self.vocabulary, self.config.max_len)
        return {k: v.to(device) for k, v in encoded.items()}

    def logits(self, windows: Sequence[FeatureWindow]) -> torch.Tensor:
        if not windows:
            return torch.zeros(0)
        return self.module(self._inputs(windows))

    def predict_proba(self, windows: Sequence[FeatureWindow], batch_size: int = 512) -> list[float]:
        self.module.eval()
        out: list[float] = []
        with torch.no_grad():
            for start in range(0, len(windows), batch_size):
                logits = self.logits(windows[start : start + batch_size])
                out.extend(float(v) for v in torch.sigmoid(logits).tolist())
        return out

    def representations(
        self, windows: Sequence[FeatureWindow], batch_size: int = 512
    ) -> list[list[float]]:
        self.module.eval()
        out: list[list[float]] = []
        with torch.no_grad():
            for start in range(0, len(windows), batch_size):
                chunk = windows[start : start + batch_size]
                if not chunk:
                    continue
                rep = self.module.representation(self._inputs(chunk))  # type: ignore[operator]
                out.extend([[float(v) for v in row] for row in rep.tolist()])
        return out

    def fit_temperature(
        self, windows: Sequence[FeatureWindow], labels: Sequence[bool], steps: int = 40
    ) -> float:
        """Temperature scaling on a CALIBRATION set (learner-disjoint from
        the fit set; never the eval split): a deterministic one-dimensional
        search over ``log T ∈ [-2.5, 2.5]`` (coarse grid, then ``steps``
        rounds of ternary refinement) minimising the calibration BCE. It
        can never leave the calibration set worse than ``T = 1`` and, unlike
        a quasi-Newton step on a tiny set, cannot overshoot."""
        if not windows:
            return float(torch.exp(temperature_param(self.module)).item())
        self.module.eval()
        with torch.no_grad():
            inputs = self._inputs(windows)
            temperature_param(self.module).zero_()
            raw = self.module(inputs).detach()
            y = torch.tensor([1.0 if v else 0.0 for v in labels], device=raw.device)
            bce = nn.BCEWithLogitsLoss()

            def loss_at(log_t: float) -> float:
                return float(bce(raw / math.exp(log_t), y).item())

            lo, hi = -2.5, 2.5
            grid = [lo + (hi - lo) * i / 50 for i in range(51)]
            best = min(grid, key=lambda v: (loss_at(v), abs(v)))
            lo, hi = best - 0.1, best + 0.1
            for _ in range(steps):
                m1 = lo + (hi - lo) / 3
                m2 = hi - (hi - lo) / 3
                if loss_at(m1) <= loss_at(m2):
                    hi = m2
                else:
                    lo = m1
            value = (lo + hi) / 2
            if loss_at(value) > loss_at(0.0):
                value = 0.0  # never worse than the uncalibrated model on its own set
            temperature_param(self.module).copy_(
                torch.tensor([value], device=temperature_param(self.module).device)
            )
        return math.exp(value)


def build_model(config: KtModelConfig, vocabulary: SkillVocabulary, stats: TrainStats) -> KtModel:
    issues = config.validate()
    if issues:
        if any(i.startswith("base-model-not-approved") for i in issues):
            raise BaseModelNotApproved("; ".join(issues))
        raise ValueError("model configuration invalid: " + "; ".join(issues))
    set_seeds(config.seed)
    module: nn.Module
    if config.kind == "baseline_logistic":
        module = BaselineLogisticKT()
    else:
        module = AttentionKT(vocabulary.size, config)
    return KtModel(config=config, module=module, vocabulary=vocabulary, stats=stats, meta={})


# ── Deterministic save / load ────────────────────────────────────────


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


def save_model(model: KtModel, run_dir: str | Path, model_version: str) -> str:
    """``model.bin`` = every state tensor as float32 little-endian in
    sorted-name order (byte-deterministic); ``model.json`` names the
    artifact digest, config, vocabulary and stats digests."""
    root = Path(run_dir)
    root.mkdir(parents=True, exist_ok=True)
    state = model.module.state_dict()
    blob = bytearray()
    tensors: list[dict[str, Any]] = []
    for name in sorted(state):
        tensor = state[name].detach().to("cpu", torch.float32).contiguous()
        values = tensor.flatten().tolist()
        start = len(blob)
        blob.extend(struct.pack(f"<{len(values)}f", *values))
        tensors.append(
            {
                "name": name,
                "shape": list(tensor.shape),
                "dtype": "float32",
                "offset": start,
                "length": len(blob) - start,
            }
        )
    (root / MODEL_FILE).write_bytes(bytes(blob))
    digest = _sha256_file(root / MODEL_FILE)
    (root / VOCAB_FILE).write_text(
        json.dumps(model.vocabulary.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    (root / STATS_FILE).write_text(
        json.dumps(model.stats.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    meta = {
        "kind": MODEL_KIND_TAG,
        "modelId": KT_MODEL_ID,
        "modelVersion": model_version,
        "modelsVersion": MODELS_VERSION,
        "modelKind": model.config.kind,
        "config": model.config.to_dict(),
        "configDigest": model.config.digest(),
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "featureVocabularyDigest": feature_vocabulary_digest(),
        "skillGraphVersion": model.vocabulary.skill_graph_version,
        "skillVocabularyDigest": model.vocabulary.digest(),
        "trainStatsDigest": model.stats.digest(),
        "tensors": tensors,
        "artifactDigest": digest,
        "temperature": round(float(torch.exp(temperature_param(model.module)).item()), 8),
    }
    (root / MODEL_META_FILE).write_text(
        json.dumps(meta, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    model.meta = meta
    return digest


def load_model(run_dir: str | Path) -> KtModel:
    """Load, verifying the artifact digest, the config / vocabulary / stats
    digests and every tensor shape before a single weight is used."""
    root = Path(run_dir)
    meta_path = root / MODEL_META_FILE
    if not meta_path.exists():
        raise ModelIntegrityError("model.json missing")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    if meta.get("kind") != MODEL_KIND_TAG or meta.get("modelId") != KT_MODEL_ID:
        raise ModelIntegrityError(f"not an aivo-kt model: {meta.get('kind')!r}")
    blob_path = root / MODEL_FILE
    if not blob_path.exists():
        raise ModelIntegrityError("model.bin missing")
    if _sha256_file(blob_path) != meta.get("artifactDigest"):
        raise ModelIntegrityError("model.bin does not match artifactDigest")
    if meta.get("featureVocabularyDigest") != feature_vocabulary_digest():
        raise ModelIntegrityError("feature vocabulary digest mismatch (feature schema changed)")
    config = KtModelConfig(
        **{k: v for k, v in meta["config"].items() if k in KtModelConfig.__dataclass_fields__}
    )
    if config.digest() != meta.get("configDigest"):
        raise ModelIntegrityError("model config digest mismatch")
    vocabulary = SkillVocabulary.from_dict(
        json.loads((root / VOCAB_FILE).read_text(encoding="utf-8"))
    )
    if vocabulary.digest() != meta.get("skillVocabularyDigest"):
        raise ModelIntegrityError("skill vocabulary digest mismatch")
    if vocabulary.skill_graph_version != meta.get("skillGraphVersion"):
        raise ModelIntegrityError("skill graph version mismatch")
    stats = TrainStats.from_dict(json.loads((root / STATS_FILE).read_text(encoding="utf-8")))
    if stats.digest() != meta.get("trainStatsDigest"):
        raise ModelIntegrityError("train stats digest mismatch")
    set_seeds(config.seed)
    module: nn.Module = (
        BaselineLogisticKT()
        if config.kind == "baseline_logistic"
        else AttentionKT(vocabulary.size, config)
    )
    blob = blob_path.read_bytes()
    state = module.state_dict()
    seen: set[str] = set()
    for entry in meta["tensors"]:
        name = entry["name"]
        if name not in state:
            raise ModelIntegrityError(f"unexpected tensor {name}")
        count = entry["length"] // 4
        values = struct.unpack_from(f"<{count}f", blob, entry["offset"])
        tensor = torch.tensor(values, dtype=torch.float32).reshape(entry["shape"])
        if tuple(tensor.shape) != tuple(state[name].shape):
            raise ModelIntegrityError(f"tensor {name} shape mismatch")
        state[name] = tensor
        seen.add(name)
    if seen != set(state):
        raise ModelIntegrityError("tensor set differs from the module's state")
    module.load_state_dict(state)
    module.eval()
    return KtModel(config=config, module=module, vocabulary=vocabulary, stats=stats, meta=meta)


# ── BKT comparator ───────────────────────────────────────────────────


def _mastery_svc_bkt_path() -> Path | None:
    here = Path(__file__).resolve()
    for ancestor in here.parents:
        candidate = ancestor / "services" / "mastery-svc" / "src" / "mastery_svc" / "services"
        if (candidate / "bkt.py").is_file():
            return candidate
    return None


def _load_module(name: str, path: Path) -> Any:
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        return None
    module = importlib.util.module_from_spec(spec)
    # Registered BEFORE execution: the owner's dataclasses resolve their
    # postponed annotations through sys.modules.
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def _fallback_posterior(p_l: float, correct: bool, p_slip: float, p_guess: float) -> float:
    if correct:
        num = p_l * (1.0 - p_slip)
        den = p_l * (1.0 - p_slip) + (1.0 - p_l) * p_guess
    else:
        num = p_l * p_slip
        den = p_l * p_slip + (1.0 - p_l) * (1.0 - p_guess)
    return p_l if den <= 0.0 else num / den


_FALLBACK_PARAMS: dict[str, dict[str, float]] = {
    "math": {"p_init": 0.20, "p_transit": 0.12, "p_slip": 0.10, "p_guess": 0.20},
    "reading": {"p_init": 0.25, "p_transit": 0.12, "p_slip": 0.10, "p_guess": 0.25},
    "writing": {"p_init": 0.20, "p_transit": 0.11, "p_slip": 0.12, "p_guess": 0.20},
    "science": {"p_init": 0.18, "p_transit": 0.11, "p_slip": 0.11, "p_guess": 0.22},
    "social": {"p_init": 0.22, "p_transit": 0.11, "p_slip": 0.12, "p_guess": 0.22},
    "speech": {"p_init": 0.15, "p_transit": 0.10, "p_slip": 0.14, "p_guess": 0.18},
    "DEFAULT": {"p_init": 0.20, "p_transit": 0.10, "p_slip": 0.12, "p_guess": 0.22},
}
_FALLBACK_DIFFICULTY_DELTA: dict[int, float] = {0: 0.05, 1: 0.0, 2: -0.05}


@dataclass
class BktComparator:
    """The owner's BKT walked over each window's history for the query
    skill; the prediction is ``P(next correct)`` (slip / guess weighted).
    ``source`` says whether the mastery-svc module or the
    re-implementation ran."""

    source: str = "reimplementation"
    module_digest: str | None = None
    _bkt: Any = None
    _config: Any = None

    @classmethod
    def load(cls) -> BktComparator:
        services = _mastery_svc_bkt_path()
        if services is None:
            return cls()
        try:
            bkt = _load_module("aivo_kt_comparator_bkt", services / "bkt.py")
            config = _load_module("aivo_kt_comparator_config", services.parent / "config.py")
        except Exception:  # an unimportable owner module → the documented fallback
            return cls()
        if bkt is None or config is None:
            return cls()
        return cls(
            source="services/mastery-svc/src/mastery_svc/services/bkt.py",
            module_digest=_sha256_file(services / "bkt.py"),
            _bkt=bkt,
            _config=config,
        )

    def params(self, subject: str | None) -> dict[str, float]:
        if self._config is not None:
            return dict(self._config.params_for_subject(subject))
        return dict(_FALLBACK_PARAMS.get(subject or "", _FALLBACK_PARAMS["DEFAULT"]))

    def _update(self, p_l: float, correct: bool, params: dict[str, float]) -> float:
        if self._bkt is not None:
            return float(self._bkt.bkt_update(p_l, correct, self._bkt.BktParams.from_dict(params)))
        conditioned = _fallback_posterior(p_l, correct, params["p_slip"], params["p_guess"])
        transitioned = conditioned + (1.0 - conditioned) * params["p_transit"]
        return min(1.0 - 1e-4, max(1e-4, transitioned))

    def _predict(self, p_l: float, params: dict[str, float]) -> float:
        if self._bkt is not None:
            return float(self._bkt.predicted_p_correct(p_l, self._bkt.BktParams.from_dict(params)))
        return p_l * (1.0 - params["p_slip"]) + (1.0 - p_l) * params["p_guess"]

    def _prior(self, params: dict[str, float], first: KtEvent | None) -> float:
        delta = 0.0 if first is None else _FALLBACK_DIFFICULTY_DELTA.get(first.difficulty_enum, 0.0)
        if self._bkt is not None:
            return float(self._bkt.cold_start_prior(self._bkt.BktParams.from_dict(params), delta))
        return min(1.0 - 1e-4, max(1e-4, params["p_init"] + delta))

    def mastery(self, window: FeatureWindow, subject: str | None) -> float:
        """P(skill mastered) after walking the window's history."""
        params = self.params(subject)
        same = [e for e in window.history if e.skill_id == window.query_skill_id]
        p_l = self._prior(params, same[0] if same else None)
        for ev in same:
            p_l = self._update(p_l, ev.correct, params)
        return p_l

    def predict_proba(
        self, windows: Sequence[FeatureWindow], subjects: Sequence[str]
    ) -> list[float]:
        return [
            self._predict(self.mastery(w, s), self.params(s))
            for w, s in zip(windows, subjects, strict=True)
        ]

    def describe(self) -> dict[str, Any]:
        return {
            "comparator": "bkt",
            "source": self.source,
            "moduleDigest": self.module_digest,
            "note": (
                "mastery-svc BKT imported by path"
                if self._bkt is not None
                else "faithful re-implementation of mastery-svc bkt.py (owner module not importable here)"
            ),
        }


__all__ = [
    "BASELINE_FEATURE_NAMES",
    "MODEL_FILE",
    "MODEL_KINDS",
    "MODEL_META_FILE",
    "STATS_FILE",
    "VOCAB_FILE",
    "AttentionKT",
    "BaseModelNotApproved",
    "BaselineLogisticKT",
    "BktComparator",
    "KtModel",
    "KtModelConfig",
    "ModelIntegrityError",
    "baseline_features",
    "build_model",
    "encode_windows",
    "load_model",
    "save_model",
    "set_seeds",
]
