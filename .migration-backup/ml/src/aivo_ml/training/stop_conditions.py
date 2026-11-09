"""Stop / rollback conditions for adapter training (CC-30).

A training loop that keeps going after its loss went to NaN, after the
Pod ran out of memory, after a source's rights were revoked or after the
spend ceiling was crossed produces an artifact nobody may use — and a bill.
Every condition here is a PURE decision over observed numbers and polled
signals, so each one is unit-testable on a CPU toy without a GPU:

  * ``divergence``            train loss climbs past ``divergence_factor`` x
                              the best loss seen, or worsens for
                              ``divergence_patience`` consecutive steps, or
                              crosses an absolute ceiling;
  * ``nan_inf``               a non-finite loss or gradient norm;
  * ``oom``                   an out-of-memory exception (CUDA or host);
  * ``quality_collapse``      validation loss climbs past
                              ``quality_collapse_factor`` x the best
                              validation loss, or an eval-hook score drops
                              below ``quality_floor``;
  * ``contamination_discovered`` / ``rights_revoked``
                              polled EXTERNAL signals (a contamination
                              firewall finding, a revocation tombstone);
  * ``spend_ceiling``         elapsed x hourly rate crosses the ceiling;
  * ``wall_time_ceiling``     elapsed crosses ``max_wall_seconds``;
  * ``checkpoint_corruption`` a checkpoint failed digest verification on
                              write-back or on resume.

Each decision names an ACTION the runner must take: stop and checkpoint,
roll back to the last VERIFIED checkpoint, or stop and QUARANTINE (the
artifact and every checkpoint of the run are unusable — contamination and
rights revocation are not recoverable by rolling back a few steps).
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

STOP_KINDS: tuple[str, ...] = (
    "divergence",
    "nan_inf",
    "oom",
    "quality_collapse",
    "contamination_discovered",
    "rights_revoked",
    "spend_ceiling",
    "wall_time_ceiling",
    "checkpoint_corruption",
)

STOP_ACTIONS: tuple[str, ...] = (
    "stop_and_checkpoint",
    "rollback_to_last_verified_checkpoint",
    "stop_and_quarantine",
)

#: The action each condition demands. Not configurable: a runner that could
#: downgrade "quarantine" to "checkpoint" would defeat the point.
ACTION_FOR_KIND: dict[str, str] = {
    "divergence": "rollback_to_last_verified_checkpoint",
    "nan_inf": "rollback_to_last_verified_checkpoint",
    "oom": "stop_and_checkpoint",
    "quality_collapse": "rollback_to_last_verified_checkpoint",
    "contamination_discovered": "stop_and_quarantine",
    "rights_revoked": "stop_and_quarantine",
    "spend_ceiling": "stop_and_checkpoint",
    "wall_time_ceiling": "stop_and_checkpoint",
    "checkpoint_corruption": "rollback_to_last_verified_checkpoint",
}

#: Kinds after which NOTHING from the run may be used or resumed.
QUARANTINE_KINDS: frozenset[str] = frozenset({"contamination_discovered", "rights_revoked"})


@dataclass(frozen=True)
class StopDecision:
    """Why the loop stops, and what the runner must do about it."""

    kind: str
    reason: str
    step: int
    action: str = ""

    def __post_init__(self) -> None:
        if self.kind not in STOP_KINDS:
            raise ValueError(f"unknown stop kind {self.kind!r}")
        if not self.action:
            object.__setattr__(self, "action", ACTION_FOR_KIND[self.kind])
        if self.action not in STOP_ACTIONS:
            raise ValueError(f"unknown stop action {self.action!r}")

    @property
    def quarantine(self) -> bool:
        return self.kind in QUARANTINE_KINDS

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "reason": self.reason,
            "step": self.step,
            "action": self.action,
            "quarantine": self.quarantine,
        }


@dataclass(frozen=True)
class StopPolicy:
    """Thresholds. Every ceiling is explicit; ``None`` disables that check
    (and is recorded in the receipt as disabled — never silently)."""

    divergence_factor: float = 3.0
    divergence_patience: int = 8
    loss_ceiling: float | None = None
    grad_norm_ceiling: float | None = 1.0e4
    quality_collapse_factor: float = 1.5
    quality_floor: float | None = None
    spend_ceiling_usd: float | None = None
    hourly_rate_usd: float = 0.0
    max_wall_seconds: float | None = None
    #: Steps to ignore for divergence (loss is noisy at the start).
    warmup_steps: int = 2

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.divergence_factor <= 1.0:
            issues.append("divergence_factor must be > 1")
        if self.divergence_patience <= 0:
            issues.append("divergence_patience must be positive")
        if self.loss_ceiling is not None and self.loss_ceiling <= 0:
            issues.append("loss_ceiling must be positive when set")
        if self.grad_norm_ceiling is not None and self.grad_norm_ceiling <= 0:
            issues.append("grad_norm_ceiling must be positive when set")
        if self.quality_collapse_factor <= 1.0:
            issues.append("quality_collapse_factor must be > 1")
        if self.spend_ceiling_usd is not None and self.spend_ceiling_usd <= 0:
            issues.append("spend_ceiling_usd must be positive when set")
        if self.hourly_rate_usd < 0:
            issues.append("hourly_rate_usd must be non-negative")
        if self.spend_ceiling_usd is not None and self.hourly_rate_usd <= 0:
            issues.append("spend_ceiling_usd needs a positive hourly_rate_usd to be enforceable")
        if self.max_wall_seconds is not None and self.max_wall_seconds <= 0:
            issues.append("max_wall_seconds must be positive when set")
        if self.warmup_steps < 0:
            issues.append("warmup_steps must be non-negative")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "divergenceFactor": self.divergence_factor,
            "divergencePatience": self.divergence_patience,
            "lossCeiling": self.loss_ceiling,
            "gradNormCeiling": self.grad_norm_ceiling,
            "qualityCollapseFactor": self.quality_collapse_factor,
            "qualityFloor": self.quality_floor,
            "spendCeilingUsd": self.spend_ceiling_usd,
            "hourlyRateUsd": self.hourly_rate_usd,
            "maxWallSeconds": self.max_wall_seconds,
            "warmupSteps": self.warmup_steps,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> StopPolicy:
        return cls(
            divergence_factor=float(raw.get("divergenceFactor", 3.0)),
            divergence_patience=int(raw.get("divergencePatience", 8)),
            loss_ceiling=_opt_float(raw.get("lossCeiling")),
            grad_norm_ceiling=_opt_float(raw.get("gradNormCeiling", 1.0e4)),
            quality_collapse_factor=float(raw.get("qualityCollapseFactor", 1.5)),
            quality_floor=_opt_float(raw.get("qualityFloor")),
            spend_ceiling_usd=_opt_float(raw.get("spendCeilingUsd")),
            hourly_rate_usd=float(raw.get("hourlyRateUsd", 0.0)),
            max_wall_seconds=_opt_float(raw.get("maxWallSeconds")),
            warmup_steps=int(raw.get("warmupSteps", 2)),
        )


def _opt_float(value: Any) -> float | None:
    return None if value is None else float(value)


#: A polled signal returns a reason string when the condition holds, else None.
Signal = Callable[[], str | None]


@dataclass
class ExternalSignals:
    """Signals the loop cannot compute from its own numbers. The runner
    wires them to real sources (a contamination-firewall finding file, the
    rights-revocation ledger); tests wire closures."""

    contamination: Signal | None = None
    rights_revocation: Signal | None = None

    def describe(self) -> dict[str, bool]:
        return {
            "contaminationSignalWired": self.contamination is not None,
            "rightsRevocationSignalWired": self.rights_revocation is not None,
        }


def estimate_cost_usd(elapsed_seconds: float, hourly_rate_usd: float) -> float:
    """Elapsed x rate. An ESTIMATE (the receipt says so); the billing
    export is the measurement."""
    return round(max(0.0, elapsed_seconds) / 3600.0 * max(0.0, hourly_rate_usd), 6)


def _is_oom(exc: BaseException) -> bool:
    name = type(exc).__name__
    if name in ("OutOfMemoryError", "MemoryError"):
        return True
    text = str(exc).lower()
    return isinstance(exc, RuntimeError) and (
        "out of memory" in text or "cuda oom" in text or "cublas_status_alloc_failed" in text
    )


@dataclass
class StopMonitor:
    """Stateful observer: feed it what the loop sees; it answers with the
    first decision that fires (or None)."""

    policy: StopPolicy
    external: ExternalSignals = field(default_factory=ExternalSignals)
    best_loss: float | None = None
    best_val_loss: float | None = None
    worsening_streak: int = 0
    last_loss: float | None = None
    decisions: list[StopDecision] = field(default_factory=list)

    def __post_init__(self) -> None:
        issues = self.policy.validate()
        if issues:
            raise ValueError("invalid stop policy: " + "; ".join(issues))

    def _fire(self, kind: str, reason: str, step: int) -> StopDecision:
        decision = StopDecision(kind=kind, reason=reason, step=step)
        self.decisions.append(decision)
        return decision

    def observe_train_step(
        self, step: int, loss: float, grad_norm: float | None = None
    ) -> StopDecision | None:
        if not math.isfinite(loss):
            return self._fire("nan_inf", f"non-finite training loss at step {step}: {loss}", step)
        if grad_norm is not None and not math.isfinite(grad_norm):
            return self._fire(
                "nan_inf", f"non-finite gradient norm at step {step}: {grad_norm}", step
            )
        pol = self.policy
        if (
            grad_norm is not None
            and pol.grad_norm_ceiling is not None
            and grad_norm > pol.grad_norm_ceiling
        ):
            return self._fire(
                "divergence",
                f"gradient norm {grad_norm:.4g} exceeded ceiling {pol.grad_norm_ceiling:.4g} "
                f"at step {step}",
                step,
            )
        if pol.loss_ceiling is not None and loss > pol.loss_ceiling:
            return self._fire(
                "divergence",
                f"training loss {loss:.4g} exceeded ceiling {pol.loss_ceiling:.4g} at step {step}",
                step,
            )
        if self.last_loss is not None and loss > self.last_loss:
            self.worsening_streak += 1
        else:
            self.worsening_streak = 0
        self.last_loss = loss
        if self.best_loss is None or loss < self.best_loss:
            self.best_loss = loss
        if step >= pol.warmup_steps:
            if self.best_loss is not None and loss > pol.divergence_factor * self.best_loss:
                return self._fire(
                    "divergence",
                    f"training loss {loss:.4g} is more than {pol.divergence_factor}x the best "
                    f"loss {self.best_loss:.4g} at step {step}",
                    step,
                )
            if self.worsening_streak >= pol.divergence_patience:
                return self._fire(
                    "divergence",
                    f"training loss worsened for {self.worsening_streak} consecutive steps "
                    f"ending at step {step}",
                    step,
                )
        return None

    def observe_validation(
        self, step: int, val_loss: float, quality_score: float | None = None
    ) -> StopDecision | None:
        if not math.isfinite(val_loss):
            return self._fire("nan_inf", f"non-finite validation loss at step {step}", step)
        pol = self.policy
        if self.best_val_loss is None or val_loss < self.best_val_loss:
            self.best_val_loss = val_loss
        elif val_loss > pol.quality_collapse_factor * self.best_val_loss:
            return self._fire(
                "quality_collapse",
                f"validation loss {val_loss:.4g} is more than {pol.quality_collapse_factor}x "
                f"the best validation loss {self.best_val_loss:.4g} at step {step}",
                step,
            )
        if (
            quality_score is not None
            and pol.quality_floor is not None
            and quality_score < pol.quality_floor
        ):
            return self._fire(
                "quality_collapse",
                f"quality score {quality_score:.4g} fell below the floor "
                f"{pol.quality_floor:.4g} at step {step}",
                step,
            )
        return None

    def observe_resources(self, step: int, elapsed_seconds: float) -> StopDecision | None:
        pol = self.policy
        if pol.spend_ceiling_usd is not None:
            spent = estimate_cost_usd(elapsed_seconds, pol.hourly_rate_usd)
            if spent >= pol.spend_ceiling_usd:
                return self._fire(
                    "spend_ceiling",
                    f"estimated spend {spent:.4f} USD reached the ceiling "
                    f"{pol.spend_ceiling_usd:.4f} USD at step {step}",
                    step,
                )
        if pol.max_wall_seconds is not None and elapsed_seconds >= pol.max_wall_seconds:
            return self._fire(
                "wall_time_ceiling",
                f"elapsed {elapsed_seconds:.1f}s reached the ceiling {pol.max_wall_seconds:.1f}s "
                f"at step {step}",
                step,
            )
        return None

    def poll_external(self, step: int) -> StopDecision | None:
        if self.external.contamination is not None:
            reason = self.external.contamination()
            if reason:
                return self._fire(
                    "contamination_discovered",
                    f"contamination signal at step {step}: {reason}",
                    step,
                )
        if self.external.rights_revocation is not None:
            reason = self.external.rights_revocation()
            if reason:
                return self._fire(
                    "rights_revoked", f"rights revocation signal at step {step}: {reason}", step
                )
        return None

    def classify_exception(self, exc: BaseException, step: int) -> StopDecision | None:
        """OOM and checkpoint corruption are stop conditions with a
        prescribed action; anything else is a plain failure (None)."""
        if _is_oom(exc):
            return self._fire(
                "oom", f"out of memory at step {step}: {type(exc).__name__}: {str(exc)[:200]}", step
            )
        name = type(exc).__name__
        if name in ("CheckpointDigestMismatch", "CheckpointRefused", "CheckpointDigestUnavailable"):
            return self._fire(
                "checkpoint_corruption",
                f"checkpoint failed verification at step {step}: {str(exc)[:300]}",
                step,
            )
        return None

    def checkpoint_corrupt(self, step: int, reason: str) -> StopDecision:
        return self._fire("checkpoint_corruption", reason, step)

    def to_dict(self) -> dict[str, Any]:
        return {
            "policy": self.policy.to_dict(),
            "signals": self.external.describe(),
            "bestLoss": self.best_loss,
            "bestValLoss": self.best_val_loss,
            "decisions": [d.to_dict() for d in self.decisions],
        }


__all__ = [
    "ACTION_FOR_KIND",
    "QUARANTINE_KINDS",
    "STOP_ACTIONS",
    "STOP_KINDS",
    "ExternalSignals",
    "Signal",
    "StopDecision",
    "StopMonitor",
    "StopPolicy",
    "estimate_cost_usd",
]
