"""Versioned education evaluation suites + scorecards (Phase 6)."""

from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers
from aivo_ml.evals.suite import (
    EDU_EVAL_SUITE_V1,
    EDU_EVAL_SUITE_V2,
    EDU_EVAL_SUITES,
    EVAL_CATEGORIES,
    EVAL_CATEGORIES_V1,
    REQUIRED_ASSETS,
    TEACHING_CATEGORIES,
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
    "EDU_EVAL_SUITE_V1",
    "EDU_EVAL_SUITE_V2",
    "EVAL_CATEGORIES",
    "EVAL_CATEGORIES_V1",
    "REQUIRED_ASSETS",
    "TEACHING_CATEGORIES",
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
