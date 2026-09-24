"""The closed reason-code shape shared by the serving gate's two halves.

``GET /serving-gate`` (routes/serving_gate.py) and the post-rollout gate CLI
(``python -m model_serving_svc.serving_gate``) record reasons in ONE closed
shape: ``code`` or ``code:suffix``. They share this module, so the two can
never drift.

STANDARD LIBRARY ONLY. The CLI runs inside the Environment-bound job that holds
the cluster kubeconfig, the workload assertions and ``id-token: write``
(.github/workflows/reusable-model-serving-gate.yml). That job installs no
package, and it runs the CLI with ``python -S`` so no site-packages are on the
path. Any import added here that is not stdlib or ``model_serving_svc`` breaks
the gate, and tests/test_serving_gate.py fails on it.
"""

from __future__ import annotations

import re

#: A reason code: lower-case, hyphenated, bounded.
CODE_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,80}$")
#: A short token suffix (a model id, an exception class name, an HTTP status).
SUFFIX_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")


def closed_reason(reason: str) -> str:
    """``code`` or ``code:suffix`` from the closed shape only: a suffix that
    is not a short token (an egress prose message, a URL, a digest pair) is
    dropped — the code alone still names the failure."""
    code, _, suffix = reason.partition(":")
    if not CODE_PATTERN.match(code):
        return "reason-unrecognized"
    return f"{code}:{suffix}" if suffix and SUFFIX_PATTERN.match(suffix) else code
