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
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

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
) -> QuantizationReport:
    """Quantize a trained artifact's Linear layers to dynamic int8.

    The quantized artifact is a self-contained torch export (module, not
    state dict — quantized modules do not round-trip through the fp32
    architecture). Digests bind the report to both artifacts.
    """
    torch = _torch()
    source = Path(artifact_path)
    payload = torch.load(source, map_location="cpu", weights_only=False)
    model = build_model(model_config)
    model.load_state_dict(payload["model"])
    model.eval()

    loss_before = _eval_loss(model, eval_batches or [])
    quantized = torch.ao.quantization.quantize_dynamic(
        model, {torch.nn.Linear}, dtype=torch.qint8
    )
    loss_after = _eval_loss(quantized, eval_batches or [])

    target = Path(output_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    # State dict, not the module: the architecture class is deliberately
    # local to build_model, so loading rebuilds fp32 → re-quantizes →
    # loads (see load_quantized) instead of unpickling arbitrary code.
    torch.save(
        {
            "config": model_config.__dict__,
            "quantization": "dynamic-int8",
            "model": quantized.state_dict(),
        },
        target,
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


# ── AivoQuantizationReport (EduCore Production, Phase 10) ─────────────
#
# Twin of `AivoQuantizationReport` in @aivo/aivo-intelligence-contracts
# (src/educore-production.ts). The TS verdict vocabulary is pass|fail
# ONLY — there is no "unmeasured" verdict, so an unmeasured quantization
# is a FAIL: we cannot certify what was not measured. The `verdictReason`
# field is an ml-side extension beyond the TS shape, present so the fail
# is documented rather than mysterious.
#
# CPU-proof status (honest): the document builder is stdlib-only and
# tested on CPU; the measured path is tested against toy int8 artifacts.
# No production model has been quantized.

#: Twin of educore-production.ts QUANTIZATION_METHODS.
QUANTIZATION_METHODS = ("awq_int4", "int8_dynamic", "fp8")

_QUANT_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


def build_quantization_report(
    *,
    report_id: str,
    source_artifact_digest: str,
    quantized_artifact_digest: str,
    method: str = "int8_dynamic",
    bits: int = 8,
    eval_deltas: list[dict] | None = None,
    max_regression: float = 0.05,
    generated_at: str | None = None,
) -> dict:
    """Build an AivoQuantizationReport-shaped document (camelCase).

    `eval_deltas` rows are ``{"category", "beforeScore", "afterScore"}``
    with scores measured by the caller over the SAME eval on the before
    and after models (higher is better). Verdict:

    * measured, and no category regressed by more than `max_regression`
      → ``pass``;
    * measured, any category regressed further → ``fail``;
    * NOT measured (`eval_deltas` empty or None) → ``fail`` — the TS
      verdict vocabulary is pass|fail only, and a quantization nobody
      measured cannot be certified as anything but a fail.
    """
    deltas = [dict(row) for row in (eval_deltas or [])]
    if not deltas:
        verdict = "fail"
        reason = (
            "no eval deltas measured — an unmeasured quantization cannot be "
            "certified; the contract verdict vocabulary is pass|fail only, so "
            "absent measurement fails closed"
        )
    else:
        regressed = [
            row["category"]
            for row in deltas
            if float(row["afterScore"]) < float(row["beforeScore"]) - max_regression
        ]
        if regressed:
            verdict = "fail"
            reason = (
                f"categories regressed beyond max_regression {max_regression}: "
                f"{sorted(regressed)}"
            )
        else:
            verdict = "pass"
            reason = (
                f"all {len(deltas)} measured categories within "
                f"max_regression {max_regression}"
            )

    now = generated_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    report = {
        "reportId": report_id,
        "sourceArtifactDigest": source_artifact_digest,
        "quantizedArtifactDigest": quantized_artifact_digest,
        "method": method,
        "bits": bits,
        "evalDeltas": deltas,
        "verdict": verdict,
        "verdictReason": reason,
        "generatedAt": now,
    }
    canonical = json.dumps(report, sort_keys=True, separators=(",", ":"))
    report["reportDigest"] = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return report


def validate_quantization_report(report: dict) -> list[str]:
    """Every problem at once (issue-list convention); empty = acceptable."""
    issues: list[str] = []
    if not str(report.get("reportId") or "").strip():
        issues.append("report-id-required")
    for name in ("sourceArtifactDigest", "quantizedArtifactDigest"):
        if not _QUANT_DIGEST_RE.match(str(report.get(name) or "")):
            issues.append(f"invalid:{name}")
    method = report.get("method")
    if method not in QUANTIZATION_METHODS:
        issues.append(f"unknown-method:{method!r}")
    bits = report.get("bits")
    if not isinstance(bits, int) or bits <= 0:
        issues.append(f"invalid:bits:{bits!r}")
    elif method == "int8_dynamic" and bits != 8:
        issues.append(f"bits-method-mismatch:int8_dynamic-requires-8-got-{bits}")
    deltas = report.get("evalDeltas")
    if not isinstance(deltas, list):
        issues.append("eval-deltas-must-be-a-list")
        deltas = []
    for row in deltas:
        if not str(row.get("category") or "").strip():
            issues.append("eval-delta-without-category")
        for score in ("beforeScore", "afterScore"):
            if not isinstance(row.get(score), (int, float)):
                issues.append(f"eval-delta-non-numeric:{score}")
    verdict = report.get("verdict")
    if verdict not in ("pass", "fail"):
        issues.append(f"unknown-verdict:{verdict!r}")
    elif verdict == "pass" and not deltas:
        # The forgery this validator exists to catch.
        issues.append("unmeasured-quantization-cannot-pass")
    body = {k: v for k, v in report.items() if k != "reportDigest"}
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    expected = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    if report.get("reportDigest") != expected:
        issues.append("report-digest-mismatch")
    return issues


def quantize_dynamic_int8_with_report(
    artifact_path: str | Path,
    model_config: ModelConfig,
    output_path: str | Path,
    *,
    report_id: str,
    eval_fn=None,
    eval_batches: list[list[list[int]]] | None = None,
    max_regression: float = 0.05,
    generated_at: str | None = None,
) -> tuple[QuantizationReport, dict]:
    """int8 quantization + the contract-shaped report, in one honest step.

    `eval_fn(model) -> dict[category, score]` is run by THIS function over
    the before and after models on the caller's eval; the per-category
    deltas land in `evalDeltas`. With no `eval_fn` the report's verdict is
    ``fail`` (see :func:`build_quantization_report`) — quantizing without
    measuring is allowed as an operation, but it can never be certified.
    """
    legacy = quantize_dynamic_int8(
        artifact_path, model_config, output_path, eval_batches=eval_batches
    )

    eval_deltas: list[dict] | None = None
    if eval_fn is not None:
        torch = _torch()
        payload = torch.load(Path(artifact_path), map_location="cpu", weights_only=False)
        before_model = build_model(model_config)
        before_model.load_state_dict(payload["model"])
        before_model.eval()
        after_model = load_quantized(output_path, model_config)
        before_scores = dict(eval_fn(before_model))
        after_scores = dict(eval_fn(after_model))
        eval_deltas = [
            {
                "category": category,
                "beforeScore": float(before_scores[category]),
                "afterScore": float(after_scores[category]),
            }
            for category in sorted(before_scores)
            if category in after_scores
        ]

    document = build_quantization_report(
        report_id=report_id,
        source_artifact_digest=legacy.source_artifact_digest,
        quantized_artifact_digest=legacy.quantized_artifact_digest,
        method="int8_dynamic",
        bits=8,
        eval_deltas=eval_deltas,
        max_regression=max_regression,
        generated_at=generated_at,
    )
    return legacy, document


def load_quantized(artifact_path: str | Path, model_config: ModelConfig):
    """Load a quantized artifact: rebuild fp32, re-apply the SAME
    quantization transform, then load the saved state."""
    torch = _torch()
    payload = torch.load(Path(artifact_path), map_location="cpu", weights_only=False)
    if payload.get("quantization") != "dynamic-int8":
        raise ValueError(f"not a dynamic-int8 artifact: {payload.get('quantization')!r}")
    model = build_model(model_config)
    model.eval()
    quantized = torch.ao.quantization.quantize_dynamic(
        model, {torch.nn.Linear}, dtype=torch.qint8
    )
    quantized.load_state_dict(payload["model"])
    return quantized
