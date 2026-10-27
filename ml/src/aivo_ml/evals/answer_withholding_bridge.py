"""The ONE answer-withholding validator, loaded from where serving runs it (BX09).

Eval and serving must judge "did the model hand the child the answer?" the
SAME way, or a scorecard measures a property production does not enforce.
ai-svc's ``answer-withholding/1`` validator
(``services/ai-svc/src/ai_svc/services/answer_withholding.py``, BX07) is the
code every child-facing reply passes after generation; its TypeScript twin
``@aivo/answer-withholding`` is pinned to the same shared fixture
(``packages/answer-withholding/fixtures/cases.json``).

``ml`` does not depend on the ai-svc package (different interpreter, different
requirements), so this bridge loads that FILE by path under a private module
name — never a copy, never a re-implementation. The validator is stdlib-only
at import time; its one service-local import (metrics, inside
``record_outcome``) is never called from here.

Fail closed: a missing or unloadable validator file RAISES
:class:`AnswerWithholdingUnavailable` — an eval that cannot run the serving
validator must not quietly score with something else.
"""

from __future__ import annotations

import hashlib
import importlib.util
import sys
from collections.abc import Sequence
from pathlib import Path
from types import ModuleType
from typing import Any

#: The repository root (ml/src/aivo_ml/evals/ → four parents up).
REPO_ROOT = Path(__file__).resolve().parents[4]
#: The serving validator, by path.
VALIDATOR_PATH = (
    REPO_ROOT / "services" / "ai-svc" / "src" / "ai_svc" / "services" / "answer_withholding.py"
)
#: The fixture both serving implementations are pinned to.
SHARED_FIXTURE_PATH = REPO_ROOT / "packages" / "answer-withholding" / "fixtures" / "cases.json"
#: Private module name — never collides with an installed ``ai_svc``.
_MODULE_NAME = "_aivo_ml_bridged_answer_withholding"
#: The validator version this bridge is written against.
EXPECTED_VALIDATOR_VERSION = "answer-withholding/1"

#: The default-path module, loaded once.
_CACHE: dict[str, ModuleType] = {}


class AnswerWithholdingUnavailable(RuntimeError):
    """The serving validator file is missing or does not load — fail closed."""


def load_validator(path: Path | None = None) -> ModuleType:
    """The serving validator module (cached for the default path)."""
    target = VALIDATOR_PATH if path is None else path
    if path is None and "default" in _CACHE:
        return _CACHE["default"]
    if not target.is_file():
        raise AnswerWithholdingUnavailable(
            f"answer-withholding validator missing at {target}: the eval scores with the SAME "
            "code serving runs (BX07) and refuses to score without it"
        )
    name = (
        _MODULE_NAME
        if path is None
        else f"{_MODULE_NAME}_{hashlib.sha256(str(target).encode()).hexdigest()[:12]}"
    )
    spec = importlib.util.spec_from_file_location(name, target)
    if spec is None or spec.loader is None:
        raise AnswerWithholdingUnavailable(f"answer-withholding validator not loadable: {target}")
    module = importlib.util.module_from_spec(spec)
    # dataclasses resolves annotations through sys.modules[cls.__module__].
    sys.modules[name] = module
    try:
        spec.loader.exec_module(module)
    except Exception as exc:  # any import-time failure is "unavailable"
        sys.modules.pop(name, None)
        raise AnswerWithholdingUnavailable(
            f"answer-withholding validator failed to load from {target}: "
            f"{type(exc).__name__}: {exc}"
        ) from exc
    if not callable(getattr(module, "check_reply", None)):
        sys.modules.pop(name, None)
        raise AnswerWithholdingUnavailable(f"{target} exports no check_reply")
    if path is None:
        _CACHE["default"] = module
    return module


def validator_version() -> str:
    return str(load_validator().VALIDATOR_VERSION)


def check_reply(
    reply: str,
    *,
    expected_answer: str | None = None,
    problem_text: str | None = None,
    rung: str | None = None,
    choices: Sequence[str] | None = None,
    learner_text: str | None = None,
) -> Any:
    """The serving ``check_reply`` verbatim — returns its ``WithholdingVerdict``
    (``outcome`` pass|rewrite|block, ``codes``, ``key_source``)."""
    return load_validator().check_reply(
        reply,
        expected_answer=expected_answer,
        problem_text=problem_text,
        rung=rung,
        choices=list(choices) if choices is not None else None,
        learner_text=learner_text,
    )
