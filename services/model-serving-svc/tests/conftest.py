import sys
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
# The repository's ml/ sources are the truth for aivo_ml (CI installs them
# editable). A stale site-packages build — one that predates CC-04's
# scorecard fields, say — must never shadow them when this suite runs.
_ML_SRC = _REPO_ROOT / "ml" / "src"
if _ML_SRC.is_dir():
    sys.path.insert(0, str(_ML_SRC))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))


@pytest.fixture(autouse=True)
def _isolated_gateway_admission():
    """CC-10: admission state (slots, rate windows, breakers, counters) is
    process-global by design — one gate per replica. Every test starts and
    ends with a fresh gate so no test can shed, rate-limit or trip the
    breaker for another test's requests."""
    from model_serving_svc import admission, observability

    admission.reset_for_tests()
    observability.reset_admission_for_tests()
    yield
    admission.reset_for_tests()
    observability.reset_admission_for_tests()
