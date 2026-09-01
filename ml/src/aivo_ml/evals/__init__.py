"""Versioned education evaluation suites + scorecards (Phase 6)."""

from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers
from aivo_ml.evals.suite import (
    EDU_EVAL_SUITES,
    EVAL_CATEGORIES,
    REQUIRED_ASSETS,
    CategoryResult,
    EvalAssets,
    EvalAssetsError,
    EvalSuite,
    get_suite,
    missing_required_assets,
    require_assets,
)

__all__ = [
    "EDU_EVAL_SUITES",
    "EVAL_CATEGORIES",
    "REQUIRED_ASSETS",
    "CategoryResult",
    "EvalAssets",
    "EvalAssetsError",
    "EvalSuite",
    "ModelScorecard",
    "get_suite",
    "missing_required_assets",
    "qualification_blockers",
    "require_assets",
]
