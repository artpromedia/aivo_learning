"""Post-training quantization (Phase 5 — the missing half of "distillation
and quantization").

Dynamic int8 over the Linear layers: the standard cheap win for
CPU-serving decoder blocks. The report is content-addressed and HONEST —
it records the measured size ratio and the measured perplexity delta on
an eval token stream, because "we quantized it" without "here is what it
cost" is exactly the kind of claim this program refuses to make.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

from aivo_ml.checkpoints import load_payload, save_payload
from aivo_ml.training.config import ModelConfig
from aivo_ml.training.model import _torch, build_model
from aivo_ml.training.pretrain import artifact_digest


@dataclass(frozen=True)
class QuantizationReport:
    """What quantization did, measured — the row a scorecard can cite."""

    source_artifact_digest: str
    quantized_artifact_digest: str
    method: str
    source_bytes: int
    quantized_bytes: int
    #: Cross-entropy on the SAME eval stream, before and after. None when
    #: no eval stream was provided — which downgrades any claim to
    #: "smaller", never "as good".
    eval_loss_before: float | None
    eval_loss_after: float | None

    @property
    def size_ratio(self) -> float:
        return self.quantized_bytes / max(1, self.source_bytes)

    @property
    def eval_loss_delta(self) -> float | None:
        if self.eval_loss_before is None or self.eval_loss_after is None:
            return None
        return self.eval_loss_after - self.eval_loss_before

    def to_dict(self) -> dict:
        return {
            "sourceArtifactDigest": self.source_artifact_digest,
            "quantizedArtifactDigest": self.quantized_artifact_digest,
            "method": self.method,
            "sourceBytes": self.source_bytes,
            "quantizedBytes": self.quantized_bytes,
            "sizeRatio": round(self.size_ratio, 4),
            "evalLossBefore": self.eval_loss_before,
            "evalLossAfter": self.eval_loss_after,
            "evalLossDelta": self.eval_loss_delta,
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _eval_loss(model, token_batches) -> float | None:
    torch = _torch()
    if not token_batches:
        return None
    model.eval()
    total, count = 0.0, 0
    with torch.no_grad():
        for batch in token_batches:
            tensor = torch.tensor(batch, dtype=torch.long)
            out = model(tensor, labels=tensor)
            total += float(out["loss"].item())
            count += 1
    return total / max(1, count)


def quantize_dynamic_int8(
    artifact_path: str | Path,
    model_config: ModelConfig,
    output_path: str | Path,
    eval_batches: list[list[list[int]]] | None = None,
    expected_digest: str | None = None,
) -> QuantizationReport:
    """Quantize a trained artifact's Linear layers to dynamic int8.

    The quantized artifact is a self-contained torch export (module, not
    state dict — quantized modules do not round-trip through the fp32
    architecture). Digests bind the report to both artifacts. The source
    is read through the shared digest-verified, weights-only loader;
    ``expected_digest`` is the source receipt's ``artifactDigest``.
    """
    torch = _torch()
    source = Path(artifact_path)
    payload = load_payload(source, expected_digest)
    model = build_model(model_config)
    model.load_state_dict(payload["model"])
    model.eval()

    loss_before = _eval_loss(model, eval_batches or [])
    quantized = torch.ao.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)
    loss_after = _eval_loss(quantized, eval_batches or [])

    target = Path(output_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    # State dict, not the module: the architecture class is deliberately
    # local to build_model, so loading rebuilds fp32 → re-quantizes →
    # loads (see load_quantized) instead of unpickling arbitrary code.
    save_payload(
        target,
        {
            "config": model_config.__dict__,
            "quantization": "dynamic-int8",
            "model": quantized.state_dict(),
        },
    )
    return QuantizationReport(
        source_artifact_digest=artifact_digest(source),
        quantized_artifact_digest=artifact_digest(target),
        method="torch-dynamic-int8-linear",
        source_bytes=source.stat().st_size,
        quantized_bytes=target.stat().st_size,
        eval_loss_before=loss_before,
        eval_loss_after=loss_after,
    )


def load_quantized(
    artifact_path: str | Path, model_config: ModelConfig, expected_digest: str | None = None
):
    """Load a quantized artifact: rebuild fp32, re-apply the SAME
    quantization transform, then load the saved state (digest-verified,
    weights-only)."""
    torch = _torch()
    payload = load_payload(Path(artifact_path), expected_digest)
    if payload.get("quantization") != "dynamic-int8":
        raise ValueError(f"not a dynamic-int8 artifact: {payload.get('quantization')!r}")
    model = build_model(model_config)
    model.eval()
    quantized = torch.ao.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)
    quantized.load_state_dict(payload["model"])
    return quantized
