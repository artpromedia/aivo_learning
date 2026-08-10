"""Knowledge distillation (Workstream A8, GL-A8-7 — Track A).

Track A ends at "distillation and quantization ... fully local inference":
a large teacher is compressed into a student small enough to serve on
AIVO's own hardware. That is the step that makes the hosted-provider exit
(GL-A8-2) economically possible, so it belongs in the pipeline rather than
in a future plan.

The loss is the standard combination:

    L = alpha * T^2 * KL(student_T || teacher_T)  +  (1 - alpha) * CE(student, labels)

Two details that are easy to get wrong and expensive to debug:

  * **the T^2 factor.** Softening logits by temperature T shrinks their
    gradients by 1/T^2. Without the compensating T^2 the distillation term
    quietly vanishes as T rises, and the run looks like it is distilling
    while it is really just doing supervised training.
  * **KL direction.** `KL(student || teacher)` with student as the input of
    `kl_div` is what makes the student cover the teacher's distribution.
    Reversing it trains mode-seeking behaviour instead, which produces a
    confident student that has dropped most of what the teacher knew.

The hard-label term is kept because a teacher is not ground truth. Pure
distillation inherits every one of the teacher's mistakes with no signal
that could correct them.

A distilled student gets its own training receipt naming the teacher, so
"what is this model derived from" stays answerable after compression.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from aivo_ml.training.model import _torch

logger = logging.getLogger("aivo-ml.distill")


@dataclass(frozen=True)
class DistillationConfig:
    """Distillation hyperparameters."""

    #: Softmax temperature. >1 exposes the teacher's relative ranking of
    #: wrong answers, which is the information distillation transfers.
    temperature: float = 2.0
    #: Weight on the distillation term; the remainder goes to hard labels.
    alpha: float = 0.5

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.temperature <= 0:
            issues.append("temperature must be positive")
        if not 0.0 <= self.alpha <= 1.0:
            issues.append("alpha must be in [0, 1]")
        return issues


#: Shared default so the config is not constructed in argument defaults.
DEFAULT_DISTILLATION = DistillationConfig()


def distillation_loss(
    student_logits: Any,
    teacher_logits: Any,
    labels: Any,
    config: DistillationConfig = DEFAULT_DISTILLATION,
) -> dict[str, Any]:
    """Combined distillation + hard-label loss.

    Returns the components alongside the total, so a run can show that the
    distillation term is actually contributing rather than being swamped —
    a soft-loss that sits at zero is the signature of a teacher and student
    whose vocabularies do not line up.
    """
    issues = config.validate()
    if issues:
        raise ValueError("invalid distillation config: " + "; ".join(issues))

    torch = _torch()
    functional = torch.nn.functional

    if student_logits.shape != teacher_logits.shape:
        # Almost always a tokenizer mismatch. Caught loudly, because the
        # broadcast alternative would silently train against garbage.
        raise ValueError(
            f"student logits {tuple(student_logits.shape)} and teacher logits "
            f"{tuple(teacher_logits.shape)} must match — a shape mismatch here "
            "usually means the two models do not share a tokenizer"
        )

    temperature = config.temperature
    student_log_probs = functional.log_softmax(student_logits / temperature, dim=-1)
    # The teacher is a fixed target: no gradient flows back into it.
    teacher_probs = functional.softmax(teacher_logits.detach() / temperature, dim=-1)

    soft_loss = functional.kl_div(
        student_log_probs, teacher_probs, reduction="batchmean"
    ) * (temperature**2)

    hard_loss = functional.cross_entropy(
        student_logits.reshape(-1, student_logits.size(-1)), labels.reshape(-1)
    )

    total = config.alpha * soft_loss + (1.0 - config.alpha) * hard_loss
    return {"loss": total, "soft_loss": soft_loss, "hard_loss": hard_loss}


def agreement_rate(student_logits: Any, teacher_logits: Any) -> float:
    """Fraction of positions where student and teacher pick the same token.

    The headline number for a distillation run — and a check on the loss:
    a falling loss with a flat agreement rate means the student is fitting
    the temperature-softened tail rather than learning the teacher's
    decisions.
    """
    torch = _torch()
    with torch.no_grad():
        student_choice = student_logits.argmax(dim=-1)
        teacher_choice = teacher_logits.argmax(dim=-1)
        return float((student_choice == teacher_choice).float().mean().item())


@dataclass
class DistillStepResult:
    loss: float
    soft_loss: float
    hard_loss: float
    agreement: float


def distill_step(
    student: Any,
    teacher: Any,
    batch: Any,
    optimizer: Any,
    config: DistillationConfig = DEFAULT_DISTILLATION,
    grad_clip: float = 1.0,
) -> DistillStepResult:
    """One distillation step. The teacher stays in eval mode, always.

    Leaving a teacher in train mode would let dropout perturb the targets
    and would update its batch-norm statistics — producing a moving target
    and a quietly mutated teacher.
    """
    torch = _torch()
    teacher.eval()
    student.train()

    optimizer.zero_grad(set_to_none=True)
    with torch.no_grad():
        teacher_out = teacher(batch)
    student_out = student(batch)

    losses = distillation_loss(
        student_out["logits"], teacher_out["logits"], batch, config
    )
    losses["loss"].backward()
    torch.nn.utils.clip_grad_norm_(student.parameters(), grad_clip)
    optimizer.step()

    return DistillStepResult(
        loss=float(losses["loss"].item()),
        soft_loss=float(losses["soft_loss"].item()),
        hard_loss=float(losses["hard_loss"].item()),
        agreement=agreement_rate(student_out["logits"], teacher_out["logits"]),
    )


def compression_ratio(teacher: Any, student: Any) -> float:
    """Teacher parameters per student parameter.

    Reported rather than targeted: the useful question after distillation
    is what the compression COST in agreement, and that trade-off is only
    visible with both numbers side by side.
    """
    from aivo_ml.training.model import count_parameters

    student_params = count_parameters(student)
    if student_params == 0:
        raise ValueError("student has no parameters")
    return count_parameters(teacher) / student_params
