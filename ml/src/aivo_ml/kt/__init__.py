"""``aivo-kt`` — the knowledge-tracing mastery-evidence estimator (CC-32).

A small, calibrated sequence estimator over MINIMIZED learner
interactions (CC-21 ``KT_POLICY_DATA_CONTRACT.md`` §3). It estimates
mastery evidence; it never writes official state and never makes a
next-action decision. Its only training input is a CC-28 released
``aivo_kt_event_sequences`` manifest read through CC-28's own
verification (:mod:`.dataset`).

Modules:

* :mod:`.features` — the exact event vocabulary as code (allowlist,
  denylist, future-leaking names), ordering, masking, time bucketing,
  skill/version mapping, cold start and missing-data semantics, and the
  content-addressed input window;
* :mod:`.splits` — learner-disjoint, tenant-aware, temporal splits with an
  enforced gap and truncation (no event after the cutoff in a train
  sequence, no label before the cutoff in eval);
* :mod:`.models` — a calibrated logistic baseline, the existing mastery-svc
  BKT as comparator, and a small attention KT (torch, CPU, deterministic);
* :mod:`.train` — the training loop with a signed receipt written from
  its own outcome;
* :mod:`.evaluate` — AUC / PR-AUC / log loss / Brier / ECE / calibration
  curves / temporal stability / cold start / long sequences / slices /
  drift / counterfactual + sensitive-proxy checks with cohort minimums,
  the selection rule and the scorecard;
* :mod:`.artifact` — the signed bundle, ladder binding (``offline`` /
  ``shadow`` only), rollback plan and deletion / retraining lineage;
* :mod:`.shadow` — the versioned estimate / provenance record handed to
  the deterministic mastery owner (``services/mastery-svc``), which may
  ignore it. The model has NO write path to Brain / mastery tables.
* :mod:`.diagnostics` — offline, reporting-only learning-curve (power law
  of practice) and forgetting-curve (retention decay) diagnostics over
  released sequences: fitted (never hard-coded) parameters with quality
  warnings, a descriptive plateau summary, a retention-sensitivity sweep
  and seeded bootstrap intervals, under the same independent-evidence and
  k-floor rules as the evaluator. Pure stdlib; writes nothing.
"""

from __future__ import annotations

KT_MODULE_VERSION = "1.0.0"
KT_MODEL_ID = "aivo-kt"

__all__ = ["KT_MODEL_ID", "KT_MODULE_VERSION"]
