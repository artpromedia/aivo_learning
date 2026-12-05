"""Versioned education evaluation suites + scorecards (Phase 6)."""

from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers
from aivo_ml.evals.suite import (
    EDU_EVAL_SUITE_V1,
    EDU_EVAL_SUITES,
    REQUIRED_ASSETS,
    CategoryResult,
    EvalAssets,
    EvalAssetsError,
    EvalSuite,
    get_suite,
    missing_required_assets,
    require_assets,
)
from aivo_ml.evals.suite_curriculum import EDU_EVAL_SUITE_CURRICULUM

# BX09: importing suite_v2 registers edu-eval/2.0.0 in EDU_EVAL_SUITES. It
# lives outside suite.py because suite.py is evaluator code pinned by the
# committed edu-eval/1.0.x and aivo-ali registry records (CC-22).
from aivo_ml.evals.suite_v2 import (
    EDU_EVAL_SUITE_V2,
    EVAL_CATEGORIES,
    EVAL_CATEGORIES_V1,
    TEACHING_CATEGORIES,
)

__all__ = [
    "EDU_EVAL_SUITES",
    "EDU_EVAL_SUITE_CURRICULUM",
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
