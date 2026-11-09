"""Contrastive trainer for ``aivo-embed`` (CC-31) — REAL code, CPU-runnable.

A tiny bag-of-hashed-n-grams encoder (EmbeddingBag → LayerNorm → tanh →
Linear → L2-normalise) trained with a symmetric InfoNCE objective over
(anchor, positive) pairs, in-batch negatives and the deterministically
mined hard negatives. It is the from-scratch ("track-b") member: no base
checkpoint is adapted because none is approved
(:data:`aivo_ml.training.config.APPROVED_BASE_MODELS` is empty), and a
config that names one is refused until it appears there.

What the trainer guarantees, and the tests prove:

  * every pair is checked for the ``train`` use — reference-only content,
    a wrong family or an undecided card refuses the whole run;
  * the validation split is DISJOINT from training on source card,
    authority, skill family and template family (whole connected
    components move together; a set too entangled to split is refused,
    never silently split by row) — and that disjointness covers the
    HARD NEGATIVES too: a mined negative whose node belongs to a
    held-out source card / authority / skill family / template family
    is dropped before the loss ever sees it (counted per field in the
    telemetry), so the weights never touch held-out text;
  * every negative is re-checked for the ``train`` use from the binding
    it carries (source / version / rights / classification / family /
    purpose) AND that binding is verified against the release the pair
    set came from (:class:`aivo_ml.embed.pairs.ReleaseBinding`): a
    negative from a card the manifest does not name, with a digest /
    rights source / classification the manifest did not record, from a
    node the release never carried, or with text the release never
    carried for that node, refuses the run by name — self-declared
    bindings never count;
  * no private evaluation item enters the loss through ANY door: the
    folded exact-overlap check runs over anchors, positives and the hard
    negatives the loss will see, and a hit refuses the run;
  * every mined negative that survives those checks enters the loss
    (the policy's ``per_pair`` is a cap PER KIND, applied by the miner),
    and the telemetry records the DISTINCT negatives used per kind — the
    recorded policy is what trained;
  * seeds are fixed, threads pinned to one, so the same inputs produce a
    byte-identical ``model.bin`` (the artifact digest is reproducible);
  * the receipt is written by the loop from its own outcome: a crash
    yields ``failed`` with a reason and no signature, a finished run
    yields ``completed`` and is signed only when a key is present;
  * embedding dimension, normalisation, batch construction, temperature,
    hard-negative policy, peak memory, throughput and a cost estimate
    (``None`` with its reason when no hourly rate is known — never an
    invented number) are recorded in the telemetry the receipt digests.
"""

from __future__ import annotations

import hashlib
import json
import random
import resource
import struct
import time
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import torch
from torch import nn
from torch.nn import functional as F

from aivo_ml.corpus.release_families import digest_of
from aivo_ml.embed import EMBED_MODEL_ID
from aivo_ml.embed.hard_negatives import (
    HardNegative,
    HardNegativePolicy,
    hard_negative_release_issues,
    hard_negative_use_blockers,
)
from aivo_ml.embed.pairs import (
    EmbedPair,
    PairSet,
    PairSetRefused,
    ReleaseBinding,
    private_evaluation_item_hits,
    use_blockers,
)
from aivo_ml.receipts import (
    SigningKeyring,
    TrainingInputs,
    TrainingReceipt,
    TrainingRun,
    sign_receipt,
)
from aivo_ml.training.config import APPROVED_BASE_MODELS

TRAINER_VERSION = "1.2.0"
TRACK = "track-b"
OBJECTIVE = "symmetric-infonce/1"
TRAINER_SIGNER = "aivo_ml.embed.trainer"
MODEL_FILE = "model.bin"
MODEL_META_FILE = "model.json"
TOKENIZER_FILE = "tokenizer.json"
RECEIPT_FILE = "receipt.json"
TELEMETRY_FILE = "training-telemetry.json"
SPLIT_FILE = "split.json"

#: Bucket 0 is reserved for an empty text so a zero bag never normalises
#: to NaN.
_EMPTY_BUCKET = 0


class BaseModelNotApproved(PermissionError):
    """A base/encoder was named that is not on the approved list (HOLD)."""


class SplitNotDisjoint(ValueError):
    """The pair set cannot be split disjointly on every group field."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


# ── Tokenizer ───────────────────────────────────────────────────────


@dataclass(frozen=True)
class HashedNgramTokenizer:
    """Deterministic feature hashing of casefolded character n-grams (and
    word unigrams) into ``buckets``. Language-agnostic by construction —
    no vocabulary to learn, nothing to leak — and content-addressed."""

    buckets: int = 8192
    ngram_min: int = 3
    ngram_max: int = 5
    word_unigrams: bool = True
    version: str = "hashed-char-ngram/1"

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.buckets < 16:
            issues.append("buckets must be at least 16")
        if not 1 <= self.ngram_min <= self.ngram_max:
            issues.append("1 <= ngram_min <= ngram_max is required")
        return issues

    def features(self, text: str) -> list[str]:
        normalized = " ".join((text or "").casefold().split())
        if not normalized:
            return []
        padded = f" {normalized} "
        out: list[str] = []
        for n in range(self.ngram_min, self.ngram_max + 1):
            for i in range(len(padded) - n + 1):
                gram = padded[i : i + n]
                if gram.strip():
                    out.append(f"c{n}:{gram}")
        if self.word_unigrams:
            out.extend(f"w:{w}" for w in normalized.split())
        return out

    def encode(self, text: str) -> list[int]:
        feats = self.features(text)
        if not feats:
            return [_EMPTY_BUCKET]
        span = self.buckets - 1
        return [
            1
            + int.from_bytes(hashlib.blake2b(f.encode("utf-8"), digest_size=8).digest(), "big")
            % span
            for f in feats
        ]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> HashedNgramTokenizer:
        return cls(**{k: v for k, v in raw.items() if k in cls.__dataclass_fields__})

    def digest(self) -> str:
        return digest_of(self.to_dict())

    def save(self, path: str | Path) -> None:
        Path(path).write_text(
            json.dumps(self.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

    @classmethod
    def load(cls, path: str | Path) -> HashedNgramTokenizer:
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


# ── Model ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class EmbedModelConfig:
    buckets: int = 8192
    hidden: int = 64
    dim: int = 32
    normalize: bool = True
    ngram_min: int = 3
    ngram_max: int = 5
    word_unigrams: bool = True
    seed: int = 20260901
    #: A base encoder to adapt. Refused unless approved (none is).
    base_model: str | None = None

    def validate(self) -> list[str]:
        issues = self.tokenizer().validate()
        if self.hidden <= 0 or self.dim <= 0:
            issues.append("hidden and dim must be positive")
        if self.dim > self.hidden:
            issues.append("dim must not exceed hidden")
        if self.base_model is not None and self.base_model not in APPROVED_BASE_MODELS:
            issues.append(
                f"base-model-not-approved:{self.base_model} (APPROVED_BASE_MODELS is "
                f"{sorted(APPROVED_BASE_MODELS) or 'empty'})"
            )
        return issues

    def tokenizer(self) -> HashedNgramTokenizer:
        return HashedNgramTokenizer(
            buckets=self.buckets,
            ngram_min=self.ngram_min,
            ngram_max=self.ngram_max,
            word_unigrams=self.word_unigrams,
        )

    def to_dict(self) -> dict[str, Any]:
        return {**asdict(self), "architecture": "bag-of-hashed-ngrams/1", "track": TRACK}

    def digest(self) -> str:
        return digest_of(self.to_dict())


class BagOfNgramEncoder(nn.Module):
    def __init__(self, config: EmbedModelConfig) -> None:
        super().__init__()
        self.config = config
        self.bag = nn.EmbeddingBag(config.buckets, config.hidden, mode="sum")
        self.norm = nn.LayerNorm(config.hidden)
        self.proj = nn.Linear(config.hidden, config.dim)

    def forward(self, ids: torch.Tensor, offsets: torch.Tensor) -> torch.Tensor:
        hidden = torch.tanh(self.norm(self.bag(ids, offsets)))
        out = self.proj(hidden)
        return F.normalize(out, dim=-1) if self.config.normalize else out


def batch_tensors(
    tokenizer: HashedNgramTokenizer, texts: Sequence[str]
) -> tuple[torch.Tensor, torch.Tensor]:
    ids: list[int] = []
    offsets: list[int] = []
    for text in texts:
        offsets.append(len(ids))
        ids.extend(tokenizer.encode(text))
    return torch.tensor(ids, dtype=torch.long), torch.tensor(offsets, dtype=torch.long)


_TENSOR_ORDER = ("bag.weight", "norm.weight", "norm.bias", "proj.weight", "proj.bias")


def save_model(
    model: BagOfNgramEncoder, run_dir: Path, tokenizer: HashedNgramTokenizer, model_version: str
) -> str:
    """``model.bin`` = the state tensors as float32 little-endian in a
    fixed order (byte-deterministic); ``model.json`` describes them and
    names the artifact digest. Returns the artifact digest."""
    state = model.state_dict()
    blob = bytearray()
    tensors: list[dict[str, Any]] = []
    for name in _TENSOR_ORDER:
        tensor = state[name].detach().to(torch.float32).contiguous()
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
    (run_dir / MODEL_FILE).write_bytes(bytes(blob))
    digest = _sha256_file(run_dir / MODEL_FILE)
    meta = {
        "kind": "aivo.embed-model/1",
        "modelId": EMBED_MODEL_ID,
        "modelVersion": model_version,
        "trainerVersion": TRAINER_VERSION,
        "config": model.config.to_dict(),
        "configDigest": model.config.digest(),
        "tokenizerDigest": tokenizer.digest(),
        "tensors": tensors,
        "artifactDigest": digest,
        "embeddingDim": model.config.dim,
        "normalized": model.config.normalize,
    }
    (run_dir / MODEL_META_FILE).write_text(
        json.dumps(meta, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return digest


class ModelIntegrityError(RuntimeError):
    """The model bytes do not match their manifest. Never loaded."""


def load_model(
    run_dir: str | Path,
) -> tuple[BagOfNgramEncoder, HashedNgramTokenizer, dict[str, Any]]:
    """Load a saved encoder, verifying the artifact digest and every
    tensor shape before a single weight is used."""
    root = Path(run_dir)
    meta = json.loads((root / MODEL_META_FILE).read_text(encoding="utf-8"))
    if meta.get("kind") != "aivo.embed-model/1":
        raise ModelIntegrityError(f"not an aivo-embed model: {meta.get('kind')!r}")
    blob_path = root / MODEL_FILE
    if not blob_path.exists():
        raise ModelIntegrityError("model.bin missing")
    if _sha256_file(blob_path) != meta.get("artifactDigest"):
        raise ModelIntegrityError("model.bin does not match artifactDigest")
    config = EmbedModelConfig(
        **{k: v for k, v in meta["config"].items() if k in EmbedModelConfig.__dataclass_fields__}
    )
    if config.digest() != meta.get("configDigest"):
        raise ModelIntegrityError("model config digest mismatch")
    tokenizer = HashedNgramTokenizer.load(root / TOKENIZER_FILE)
    if tokenizer.digest() != meta.get("tokenizerDigest"):
        raise ModelIntegrityError("tokenizer digest mismatch")
    model = BagOfNgramEncoder(config)
    blob = blob_path.read_bytes()
    state = model.state_dict()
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
    model.load_state_dict(state)
    model.eval()
    return model, tokenizer, meta


@dataclass
class EmbedEncoder:
    """A loaded encoder: what the index builder, the evaluator and the
    shadow runner call. ``artifact_digest`` names the exact weights."""

    model: BagOfNgramEncoder
    tokenizer: HashedNgramTokenizer
    meta: dict[str, Any]

    @property
    def artifact_digest(self) -> str:
        return str(self.meta["artifactDigest"])

    @property
    def tokenizer_digest(self) -> str:
        return str(self.meta["tokenizerDigest"])

    @property
    def config_digest(self) -> str:
        return str(self.meta["configDigest"])

    @property
    def dim(self) -> int:
        return int(self.meta["embeddingDim"])

    @property
    def embedding_hook_id(self) -> str:
        return f"{EMBED_MODEL_ID}/{self.artifact_digest}"

    @classmethod
    def load(cls, run_dir: str | Path) -> EmbedEncoder:
        model, tokenizer, meta = load_model(run_dir)
        return cls(model=model, tokenizer=tokenizer, meta=meta)

    def encode(self, texts: Sequence[str], batch_size: int = 256) -> list[list[float]]:
        self.model.eval()
        out: list[list[float]] = []
        with torch.no_grad():
            for start in range(0, len(texts), batch_size):
                ids, offsets = batch_tensors(self.tokenizer, texts[start : start + batch_size])
                out.extend(self.model(ids, offsets).tolist())
        return out


# ── Training configuration ──────────────────────────────────────────


@dataclass(frozen=True)
class TrainConfig:
    epochs: int = 6
    batch_size: int = 8
    learning_rate: float = 5e-3
    weight_decay: float = 0.0
    temperature: float = 0.05
    max_steps: int = 0
    validation_fraction: float = 0.25
    seed: int = 20260901
    grad_clip: float = 1.0
    hard_negative_policy: HardNegativePolicy = field(default_factory=HardNegativePolicy)

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.epochs <= 0 or self.batch_size <= 0:
            issues.append("epochs and batch_size must be positive")
        if self.learning_rate <= 0:
            issues.append("learning_rate must be positive")
        if not 0 < self.temperature <= 1:
            issues.append("temperature must be in (0, 1]")
        if not 0 < self.validation_fraction < 1:
            issues.append("validation_fraction must be in (0, 1)")
        if self.max_steps < 0:
            issues.append("max_steps must be >= 0")
        issues.extend(self.hard_negative_policy.validate())
        return issues

    def to_dict(self) -> dict[str, Any]:
        raw = asdict(self)
        raw["hard_negative_policy"] = self.hard_negative_policy.to_dict()
        raw["objective"] = OBJECTIVE
        raw["trainerVersion"] = TRAINER_VERSION
        return raw

    def digest(self) -> str:
        return digest_of(self.to_dict())


# ── Disjoint split ──────────────────────────────────────────────────

SPLIT_GROUP_FIELDS: tuple[str, ...] = (
    "source_card",
    "authority",
    "skill_family",
    "template_family",
)


@dataclass
class SplitReport:
    scheme: str = "group-disjoint/1"
    group_fields: tuple[str, ...] = SPLIT_GROUP_FIELDS
    train: int = 0
    validation: int = 0
    components: int = 0
    validation_components: int = 0
    disjoint: dict[str, bool] = field(default_factory=dict)
    held_out: dict[str, list[str]] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "scheme": self.scheme,
            "groupFields": list(self.group_fields),
            "train": self.train,
            "validation": self.validation,
            "components": self.components,
            "validationComponents": self.validation_components,
            "disjoint": dict(self.disjoint),
            "heldOut": {k: list(v) for k, v in self.held_out.items()},
        }


def _keys(pair: EmbedPair) -> dict[str, set[str]]:
    """Split-group values of a pair — BOTH sides: the positive's source
    card, authority and skill family take part exactly like the anchor's,
    so a cross-family positive can never sit on the training side of a
    held-out family."""
    return {
        "source_card": {pair.source_card_id, pair.positive_source_card_id},
        "authority": {pair.authority_id, pair.positive_authority_id},
        "skill_family": {pair.skill_family, pair.positive_skill_family or pair.skill_family},
        "template_family": {pair.template_family},
    }


def disjoint_split(
    pairs: Sequence[EmbedPair], fraction: float, seed: int
) -> tuple[list[EmbedPair], list[EmbedPair], SplitReport]:
    """Whole connected components (pairs linked by ANY shared source card,
    authority, skill family or template family) go to validation until
    ``fraction`` is reached. Disjointness is then re-verified field by
    field; a set that cannot be split is refused."""
    if not pairs:
        raise SplitNotDisjoint("no pairs to split")
    parent: dict[str, str] = {}

    def find(x: str) -> str:
        while parent.setdefault(x, x) != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: str, b: str) -> None:
        parent[find(a)] = find(b)

    for pair in pairs:
        pid = f"pair:{pair.pair_id}"
        for fld, values in _keys(pair).items():
            for value in values:
                union(pid, f"{fld}:{value}")
    components: dict[str, list[EmbedPair]] = {}
    for pair in sorted(pairs, key=lambda p: p.pair_id):
        components.setdefault(find(f"pair:{pair.pair_id}"), []).append(pair)
    if len(components) < 2:
        raise SplitNotDisjoint(
            "every pair shares a source card, authority, skill family or template family with "
            "every other; a disjoint validation split is impossible"
        )

    def tie_break(component: list[EmbedPair]) -> str:
        return hashlib.sha256(f"{seed}|{component[0].pair_id}".encode()).hexdigest()

    ordered = sorted(components.values(), key=lambda c: (len(c), tie_break(c)))
    target = max(1, round(fraction * len(pairs)))
    validation: list[EmbedPair] = []
    train: list[EmbedPair] = []
    for component in ordered:
        # Smallest components first, never overshooting the target by more
        # than one component, never emptying the training side.
        fits = len(validation) + len(component) <= max(target, len(component))
        if len(validation) < target and fits and len(validation) + len(component) < len(pairs):
            validation.extend(component)
        else:
            train.extend(component)
    if not validation or not train:
        raise SplitNotDisjoint("split produced an empty side")
    report = SplitReport(train=len(train), validation=len(validation), components=len(components))
    report.validation_components = len({find(f"pair:{p.pair_id}") for p in validation})
    for fld in SPLIT_GROUP_FIELDS:
        train_values = {v for p in train for v in _keys(p)[fld]}
        val_values = {v for p in validation for v in _keys(p)[fld]}
        report.disjoint[fld] = not (train_values & val_values)
        report.held_out[fld] = sorted(val_values)
    if not all(report.disjoint.values()):
        raise SplitNotDisjoint(
            f"split not disjoint on {[k for k, v in report.disjoint.items() if not v]}"
        )
    return (
        sorted(train, key=lambda p: p.pair_id),
        sorted(validation, key=lambda p: p.pair_id),
        report,
    )


@dataclass
class NegativeSelection:
    """What the loss will actually see, and what was kept out of it."""

    used: list[HardNegative] = field(default_factory=list)
    dropped_held_out: list[HardNegative] = field(default_factory=list)
    dropped_held_out_by_field: dict[str, int] = field(default_factory=dict)
    dropped_not_in_train_split: int = 0

    def used_by_kind(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for neg in self.used:
            out[neg.kind] = out.get(neg.kind, 0) + 1
        return dict(sorted(out.items()))


def _held_out_fields(neg: HardNegative, held_out: Mapping[str, set[str]]) -> list[str]:
    """The split fields on which ``neg`` belongs to the held-out side. A
    pair's template family is ``<relation kind>@<edition>`` (see
    ``pairs._make_pair``), so a NODE matches a held-out template family
    when its edition is that family's edition — the declared node
    template family alone would make the check vacuous."""
    violated: list[str] = []
    for fld, value in neg.group_keys().items():
        values = held_out.get(fld, set())
        if fld == "template_family":
            edition = neg.authority_version_id
            # ``<kind>@<edition>`` — the edition itself contains an ``@``
            hit = bool(value and value in values) or any(
                "@" in v and v.split("@", 1)[1] == edition for v in values
            )
        else:
            hit = bool(value) and value in values
        if hit:
            violated.append(fld)
    return violated


def select_training_negatives(
    negatives: Iterable[HardNegative], train_pairs: Sequence[EmbedPair], split: SplitReport
) -> NegativeSelection:
    """Keep only negatives attached to a TRAIN pair whose node shares no
    split-group value with the held-out side. A negative is counted under
    every field it violates; nothing is silently kept."""
    train_ids = {p.pair_id for p in train_pairs}
    held_out = {fld: set(values) for fld, values in split.held_out.items()}
    selection = NegativeSelection(dropped_held_out_by_field=dict.fromkeys(SPLIT_GROUP_FIELDS, 0))
    seen: set[tuple[str, str]] = set()
    for neg in sorted(negatives, key=lambda n: (n.pair_id, n.kind, n.negative_node_id)):
        if neg.pair_id not in train_ids:
            selection.dropped_not_in_train_split += 1
            continue
        key = (neg.pair_id, neg.negative_node_id)
        if key in seen:
            continue
        seen.add(key)
        violated = _held_out_fields(neg, held_out)
        if violated:
            for fld in violated:
                selection.dropped_held_out_by_field[fld] += 1
            selection.dropped_held_out.append(neg)
        else:
            selection.used.append(neg)
    return selection


def negative_leakage_issues(negatives: Iterable[HardNegative], split: SplitReport) -> list[str]:
    """Every negative that belongs to a held-out group (empty = none)."""
    held_out = {fld: set(values) for fld, values in split.held_out.items()}
    issues: list[str] = []
    for neg in negatives:
        for fld in _held_out_fields(neg, held_out):
            value = neg.group_keys()[fld] or f"*@{neg.authority_version_id}"
            issues.append(f"{neg.pair_id}:{neg.negative_node_id}:held-out-{fld}:{value}")
    return sorted(issues)


# ── Training ────────────────────────────────────────────────────────


def set_seeds(seed: int) -> None:
    random.seed(seed)
    torch.manual_seed(seed)
    torch.set_num_threads(1)


def cost_estimate(wall_seconds: float, usd_per_hour: float | None) -> dict[str, Any]:
    if usd_per_hour is None:
        return {
            "usd": None,
            "basis": "unavailable: no hourly rate supplied (RunPod Pod pricing is BLOCKED_REAL_ENV here)",
            "wallSeconds": round(wall_seconds, 3),
        }
    return {
        "usd": round(wall_seconds / 3600.0 * usd_per_hour, 6),
        "basis": f"wall-clock {wall_seconds:.1f}s x operator-supplied {usd_per_hour} USD/h",
        "wallSeconds": round(wall_seconds, 3),
    }


def _infonce(
    anchors: torch.Tensor,
    positives: torch.Tensor,
    negatives: torch.Tensor | None,
    temperature: float,
    in_batch: bool,
) -> torch.Tensor:
    batch = anchors.shape[0]
    labels = torch.arange(batch)
    candidates = (
        positives
        if negatives is None or negatives.shape[0] == 0
        else torch.cat([positives, negatives], dim=0)
    )
    logits = anchors @ candidates.T / temperature
    if not in_batch:
        mask = torch.zeros_like(logits, dtype=torch.bool)
        mask[:, :batch] = ~torch.eye(batch, dtype=torch.bool)
        logits = logits.masked_fill(mask, float("-inf"))
    loss_ap = F.cross_entropy(logits, labels)
    back = positives @ anchors.T / temperature
    if not in_batch:
        back = back.masked_fill(~torch.eye(batch, dtype=torch.bool), float("-inf"))
    loss_pa = F.cross_entropy(back, labels)
    return (loss_ap + loss_pa) / 2


@dataclass
class TrainingResult:
    receipt: TrainingReceipt
    telemetry: dict[str, Any]
    run_dir: Path
    split_report: SplitReport
    #: The negatives the loss actually saw (distinct per pair), and what was dropped.
    negatives: NegativeSelection = field(default_factory=NegativeSelection)

    @property
    def status(self) -> str:
        return self.receipt.run.status


def train_embedder(
    pair_set: PairSet,
    negatives: Iterable[HardNegative],
    model_config: EmbedModelConfig,
    train_config: TrainConfig,
    out_dir: str | Path,
    *,
    keyring: SigningKeyring | None = None,
    signer: str = TRAINER_SIGNER,
    model_version: str = "0.1.0-fixture",
    dedup_report_digest: str | None = None,
    contamination_report_digest: str | None = None,
    usd_per_hour: float | None = None,
    fail_at_step: int | None = None,
    evaluation_texts: Iterable[str] = (),
) -> TrainingResult:
    """Train, evaluate the validation loss, save, receipt. Fail closed on
    inputs; a crash is recorded, never hidden. ``evaluation_texts`` are
    the private evaluation items that must not appear in ANY text the
    loss sees (anchor, positive or hard negative)."""
    issues = [*model_config.validate(), *train_config.validate()]
    if issues:
        if any(i.startswith("base-model-not-approved") for i in issues):
            raise BaseModelNotApproved("; ".join(issues))
        raise ValueError("configuration invalid: " + "; ".join(issues))
    if pair_set.use != "train":
        raise PairSetRefused([f"pair-set-use-is-not-train:{pair_set.use}"])
    blockers: list[str] = []
    for pair in pair_set.pairs:
        blockers.extend(use_blockers(pair, "train"))
    if blockers:
        raise PairSetRefused(blockers)
    if not pair_set.pairs:
        raise PairSetRefused(["no-pairs"])

    # The verified release as facts: every negative must be bound to it,
    # not merely declare a binding. A pair set without source rows cannot
    # bind anything and is refused.
    if not pair_set.source_refs:
        raise PairSetRefused(["release-has-no-source-refs: negatives cannot be bound"])
    binding = ReleaseBinding.from_pair_set(pair_set)
    negatives = list(negatives)
    neg_blockers: list[str] = []
    for neg in negatives:
        neg_blockers.extend(hard_negative_use_blockers(neg, "train"))
        neg_blockers.extend(hard_negative_release_issues(neg, binding))
    if neg_blockers:
        raise PairSetRefused(neg_blockers)

    train_pairs, val_pairs, split = disjoint_split(
        pair_set.pairs, train_config.validation_fraction, train_config.seed
    )
    selection = select_training_negatives(negatives, train_pairs, split)
    leaked = negative_leakage_issues(selection.used, split)
    if leaked:  # defence in depth: the selection above must have removed these
        raise SplitNotDisjoint(f"hard negatives leak held-out groups: {leaked[:5]}")
    evaluation_texts = [t for t in evaluation_texts if t and t.strip()]
    private_hits = private_evaluation_item_hits(
        [
            *(
                (f"private-evaluation-item-in-training-pair:{p.pair_id}", t)
                for p in pair_set.pairs
                for t in (p.anchor, p.positive)
            ),
            *(
                (
                    f"private-evaluation-item-in-hard-negative:{n.pair_id}:{n.negative_node_id}",
                    n.text,
                )
                for n in selection.used
            ),
        ],
        evaluation_texts,
    )
    if private_hits:
        raise PairSetRefused(private_hits)
    run_dir = Path(out_dir)
    run_dir.mkdir(parents=True, exist_ok=True)
    negs_by_pair: dict[str, list[HardNegative]] = {}
    for neg in selection.used:
        negs_by_pair.setdefault(neg.pair_id, []).append(neg)
    policy = train_config.hard_negative_policy
    # CC-28's record-index split is governance metadata for the release; the
    # trainer supersedes it with the group-disjoint scheme and records how
    # many released ``validation`` rows that put on the training side.
    released_split: dict[str, int] = {}
    for pair in pair_set.pairs:
        released_split[pair.split] = released_split.get(pair.split, 0) + 1
    released_validation_in_training = sum(1 for p in train_pairs if p.split == "validation")

    set_seeds(train_config.seed)
    tokenizer = model_config.tokenizer()
    model = BagOfNgramEncoder(model_config)
    optimizer = torch.optim.AdamW(
        model.parameters(), lr=train_config.learning_rate, weight_decay=train_config.weight_decay
    )
    steps_per_epoch = (len(train_pairs) + train_config.batch_size - 1) // train_config.batch_size
    planned = steps_per_epoch * train_config.epochs
    if train_config.max_steps:
        planned = min(planned, train_config.max_steps)

    started = _now()
    clock = time.perf_counter()
    # Batch shuffling only — a reproducible order, not a security primitive.
    rng = random.Random(train_config.seed)  # noqa: S311
    step = 0
    tokens_seen = 0
    epoch_losses: list[float] = []
    final_loss: float | None = None
    status = "running"
    failure: str | None = None
    negatives_used = 0
    try:
        for _epoch in range(train_config.epochs):
            order = list(train_pairs)
            rng.shuffle(order)
            model.train()
            losses: list[float] = []
            for start in range(0, len(order), train_config.batch_size):
                if step >= planned:
                    break
                if fail_at_step is not None and step == fail_at_step:
                    raise RuntimeError(f"planted-failure-at-step-{step}")
                batch = order[start : start + train_config.batch_size]
                anchors_t = [p.anchor for p in batch]
                positives_t = [p.positive for p in batch]
                neg_texts: list[str] = []
                for p in batch:
                    for neg in negs_by_pair.get(p.pair_id, []):
                        neg_texts.append(neg.text)
                negatives_used += len(neg_texts)
                a_ids, a_off = batch_tensors(tokenizer, anchors_t)
                p_ids, p_off = batch_tensors(tokenizer, positives_t)
                tokens_seen += int(a_ids.numel() + p_ids.numel())
                anchors = model(a_ids, a_off)
                positives = model(p_ids, p_off)
                negs: torch.Tensor | None = None
                if neg_texts:
                    n_ids, n_off = batch_tensors(tokenizer, neg_texts)
                    tokens_seen += int(n_ids.numel())
                    negs = model(n_ids, n_off)
                loss = _infonce(
                    anchors, positives, negs, train_config.temperature, policy.in_batch_negatives
                )
                if not torch.isfinite(loss):
                    raise RuntimeError("non-finite loss")
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                if train_config.grad_clip > 0:
                    nn.utils.clip_grad_norm_(model.parameters(), train_config.grad_clip)
                optimizer.step()
                losses.append(float(loss.item()))
                step += 1
            if losses:
                epoch_losses.append(sum(losses) / len(losses))
                final_loss = epoch_losses[-1]
            if step >= planned:
                break
        status = "completed"
    except Exception as exc:  # the receipt must record ANY failure, never hide one
        status = "failed"
        failure = f"{type(exc).__name__}: {exc}"
    wall = time.perf_counter() - clock
    finished = _now()

    val_loss: float | None = None
    artifact_digest = ""
    if status == "completed":
        model.eval()
        with torch.no_grad():
            v_a = model(*batch_tensors(tokenizer, [p.anchor for p in val_pairs]))
            v_p = model(*batch_tensors(tokenizer, [p.positive for p in val_pairs]))
            val_loss = float(_infonce(v_a, v_p, None, train_config.temperature, True).item())
        tokenizer.save(run_dir / TOKENIZER_FILE)
        artifact_digest = save_model(model, run_dir, tokenizer, model_version)

    peak_rss_mb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0
    telemetry: dict[str, Any] = {
        "trainerVersion": TRAINER_VERSION,
        "objective": OBJECTIVE,
        "track": TRACK,
        "modelId": EMBED_MODEL_ID,
        "modelVersion": model_version,
        "embeddingDim": model_config.dim,
        "normalized": model_config.normalize,
        "temperature": train_config.temperature,
        "batchConstruction": {
            "batchSize": train_config.batch_size,
            "inBatchNegatives": policy.in_batch_negatives,
            "hardNegativesPerPairPerKind": policy.per_pair,
            "hardNegativeBudget": "every mined negative that passes the held-out and rights checks enters the loss; per_pair caps each KIND at mining time",
            "hardNegativeKinds": list(policy.kinds),
            "hardNegativeKindsUsed": sorted(selection.used_by_kind()),
            "hardNegativesUsedByKind": selection.used_by_kind(),
            "hardNegativesUsedDistinct": len(selection.used),
            "hardNegativesUsed": negatives_used,
            "hardNegativeOccurrencesNote": "hardNegativesUsed counts loss-time occurrences (epoch-multiplied); hardNegativesUsedDistinct / ByKind count distinct (pair, node) negatives",
            "hardNegativesDroppedHeldOut": dict(selection.dropped_held_out_by_field),
            "hardNegativesDroppedHeldOutDistinct": len(selection.dropped_held_out),
            "hardNegativesDroppedNotInTrainSplit": selection.dropped_not_in_train_split,
            "hardNegativesOffered": len(negatives),
            "hardNegativesReleaseBound": True,
            "hardNegativeTextSource": (
                f"verified-release-records ({pair_set.release_id}): every negative's card row, "
                "node, authority, edition, language and text were checked against the release"
            ),
            "shuffle": f"seeded-random/{train_config.seed}",
        },
        "privateEvaluationItems": {
            "itemsChecked": len(evaluation_texts),
            "trainingTextsChecked": 2 * len(pair_set.pairs) + len(selection.used),
            "scope": "anchors + positives + hard negatives the loss sees (folded exact overlap)",
            "hits": 0,
        },
        "hardNegativePolicyDigest": policy.digest(),
        "pairSetDigest": pair_set.digest(),
        "releaseId": pair_set.release_id,
        "releaseManifestDigest": pair_set.release_manifest_digest,
        "dataOrigin": pair_set.data_origin,
        "split": {
            **split.to_dict(),
            "hardNegativesDisjoint": not negative_leakage_issues(selection.used, split),
            "releasedSplit": {
                "scheme": "cc-28-record-index",
                "counts": dict(sorted(released_split.items())),
                "supersededBy": split.scheme,
                "releasedValidationRowsInTraining": released_validation_in_training,
                "note": "the release's record-index split is governance metadata; the trainer re-splits on group disjointness so held-out groups never share a source card, authority, skill family or template family with training",
            },
        },
        "stepsPlanned": planned,
        "stepsCompleted": step,
        "epochLosses": [round(x, 6) for x in epoch_losses],
        "finalTrainLoss": round(final_loss, 6) if final_loss is not None else None,
        "validationLoss": round(val_loss, 6) if val_loss is not None else None,
        "featuresSeen": tokens_seen,
        "wallSeconds": round(wall, 3),
        "throughputPairsPerSecond": round(step * train_config.batch_size / wall, 3)
        if wall > 0
        else None,
        "peakRssMb": round(peak_rss_mb, 1),
        "device": "cpu",
        "threads": torch.get_num_threads(),
        "torchVersion": torch.__version__,
        "cost": cost_estimate(wall, usd_per_hour),
        "environment": "cpu-fixture (a CPU run over a tiny fixture is never a PASS for a GPU/production gate)",
        "status": status,
        "failureReason": failure,
        "seed": train_config.seed,
    }
    (run_dir / SPLIT_FILE).write_text(
        json.dumps(
            {
                "scheme": split.scheme,
                "train": sorted(p.pair_id for p in train_pairs),
                "validation": sorted(p.pair_id for p in val_pairs),
            },
            indent=2,
            sort_keys=True,
        )
        + "\n",
        encoding="utf-8",
    )
    (run_dir / TELEMETRY_FILE).write_text(
        json.dumps(telemetry, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    telemetry_digest = digest_of(telemetry)

    receipt = TrainingReceipt(
        model_id=EMBED_MODEL_ID,
        model_version=model_version,
        track=TRACK,
        artifact_digest=artifact_digest,
        inputs=TrainingInputs(
            corpus_manifest_digest=pair_set.dataset_manifest_digest,
            tokenizer_digest=tokenizer.digest(),
            config_digest=digest_of(
                {
                    "model": model_config.to_dict(),
                    "train": train_config.to_dict(),
                    "pairSetDigest": pair_set.digest(),
                    "releaseManifestDigest": pair_set.release_manifest_digest,
                }
            ),
            dedup_report_digest=dedup_report_digest,
            contamination_report_digest=contamination_report_digest,
            data_origin=pair_set.data_origin,
            base_model=None,
            base_model_license=None,
        ),
        run=TrainingRun(
            status=status,
            started_at=started,
            finished_at=finished,
            steps_completed=step,
            steps_planned=planned,
            tokens_seen=tokens_seen,
            final_loss=final_loss,
            failure_reason=failure,
            world_size=1,
        ),
        notes=(
            f"aivo-embed telemetry {telemetry_digest}; environment cpu-fixture; "
            f"released split superseded by {split.scheme} "
            f"({released_validation_in_training} released-validation rows trained on); "
            f"hard negatives used {len(selection.used)} distinct across "
            f"{len(selection.used_by_kind())} kinds, {len(selection.dropped_held_out)} dropped as held-out"
        ),
    )
    if status == "completed" and keyring is not None:
        sign_receipt(receipt, signer, keyring, finished)
    (run_dir / RECEIPT_FILE).write_text(
        json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return TrainingResult(
        receipt=receipt,
        telemetry=telemetry,
        run_dir=run_dir,
        split_report=split,
        negatives=selection,
    )
