"""Resumable operator orchestration over the repaired model-program modules (C12).

One workflow — plan → preflight → materialize → qualify → train → resume /
cancel → evaluate → export → register → deploy-evaluation → promote →
rollback → drain → cleanup — driven by ``ml/scripts/model_program_ops.py``
over the modules the other slices repaired:

* provider control plane: ``aivo_runpod`` (C01 release-target compiler and
  REST v2 client, C03 storage bindings, C04 drain / watchdog / budget);
* training inputs and scope: ``aivo_ml.training`` (C05 materialization,
  C06 campaign request) through ``ml/scripts/train_qlora.py``;
* candidate export and registry payloads: ``aivo_ml.bundle`` through
  ``ml/scripts/export_bundle.py``;
* serving qualification: ``ml/scripts/qualify_serving_candidate.py`` (C11);
* the authenticated gateway (model-serving-svc): deployments, rollback,
  kill switch, campaigns.

Nothing here reimplements those modules. Every boundary with a side effect
(provision, claim, checkpoint, upload, registration, rollout) is written to
the durable state store BEFORE and AFTER the effect under an idempotency
key, so a restart after a lost response resumes without a duplicate Pod,
run, upload or binding. Prerequisites resolve to exact NAMES (environment
variables, files, endpoints, approval documents) and the next command —
never a generic permanent BLOCKED_REAL_ENV. The ``rehearsal`` lane runs the
same driver against the in-memory fakes and marks every artifact it writes
``lane: rehearsal`` so it can never be read as a real qualification receipt.

Stdlib + existing ``aivo_ml`` / ``aivo_runpod`` imports only; third-party
packages are imported lazily inside functions, never at import time.
"""

from __future__ import annotations

import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[3]
REPO_ROOT = ML_ROOT.parent
RUNPOD_PACKAGE_DIR = REPO_ROOT / "infra" / "runpod"
RUNPOD_SCRIPTS_DIR = RUNPOD_PACKAGE_DIR / "scripts"


class OrchestrationError(RuntimeError):
    """A refusal the driver raises before any side effect (issue-list text)."""


def ensure_runpod_importable() -> None:
    """``aivo_runpod`` lives under infra/runpod (stdlib-only); make it
    importable exactly the way the test suites and scripts already do."""
    for extra in (RUNPOD_PACKAGE_DIR,):
        if str(extra) not in sys.path:
            sys.path.insert(0, str(extra))


__all__ = [
    "ML_ROOT",
    "REPO_ROOT",
    "RUNPOD_PACKAGE_DIR",
    "RUNPOD_SCRIPTS_DIR",
    "OrchestrationError",
    "ensure_runpod_importable",
]
