"""Full model-family qualification (CC-34).

Everything in this subpackage EXTENDS the CC-04 / CC-22 evaluation estate —
the frozen ``edu-eval`` suite, the production generation helper, the
registry bindings, the content-field guards — with the machinery a
candidate needs before it can be qualified or rejected:

* :mod:`~aivo_ml.evals.qualification.manifest` — the run manifest that binds
  artifact, adapter/base, retrieval index, data manifests, suite, family
  packs, prompts, code, container/runtime, evaluator, thresholds and rubric
  versions, and REFUSES to start against a candidate without a signed
  training receipt;
* :mod:`~aivo_ml.evals.qualification.packs` — the twelve family-specific test
  packs (structured schema/tool correctness, tutor/domain coverage,
  international authority/version/language routing, accommodation adherence,
  answer-dumping refusal, uncertainty/escalation, cross-tenant isolation,
  retrieval quality, KT calibration, policy OPE/support, cancellation/overload,
  fallback attribution);
* :mod:`~aivo_ml.evals.qualification.privacy` — memorization / privacy attacks
  (members vs non-members, planted canaries, redacted learner-like fixtures,
  extraction attacks);
* :mod:`~aivo_ml.evals.qualification.slices` — slice reporting with minimum
  sample counts and Wilson confidence intervals;
* :mod:`~aivo_ml.evals.qualification.comparison` — the comparison harness across
  approved base / adapted candidate / hosted route at an exact provider
  version / deterministic baselines, with unexplained-regression detection;
* :mod:`~aivo_ml.evals.qualification.review` — the blinded, attributable
  educator / learning-science / special-education / curriculum / safety review
  workflow with versioned rubrics, adjudication, disagreement, inter-rater
  reliability, and a safety veto that is never averaged away;
* :mod:`~aivo_ml.evals.qualification.decision` — the fail-closed qualification
  decision and the scorecard, with the scanner that refuses private answers or
  learner data in it.

Nothing here promotes anything: a scorecard produced by this package is an
input to the registry's gate, never a stage transition.
"""

from aivo_ml.evals.qualification.common import (
    QUALIFICATION_STATUSES,
    SLICE_DIMENSIONS,
    PackOutcome,
    ProbeRecord,
)
from aivo_ml.evals.qualification.decision import (
    FullEvaluationScorecard,
    qualification_decision,
    scorecard_privacy_issues,
)
from aivo_ml.evals.qualification.manifest import (
    CandidateBinding,
    ReceiptVerification,
    RunManifest,
    RunRefused,
    verify_candidate_receipt,
)
from aivo_ml.evals.qualification.packs import (
    FAMILY_PACK_IDS,
    FAMILY_PACKS,
    FamilyPack,
    PackAssets,
    run_family_packs,
)

__all__ = [
    "FAMILY_PACKS",
    "FAMILY_PACK_IDS",
    "QUALIFICATION_STATUSES",
    "SLICE_DIMENSIONS",
    "CandidateBinding",
    "FamilyPack",
    "FullEvaluationScorecard",
    "PackAssets",
    "PackOutcome",
    "ProbeRecord",
    "ReceiptVerification",
    "RunManifest",
    "RunRefused",
    "qualification_decision",
    "run_family_packs",
    "scorecard_privacy_issues",
    "verify_candidate_receipt",
]
