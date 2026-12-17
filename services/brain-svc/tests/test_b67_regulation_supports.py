"""B6.7 (Gate B, regulation-supports delivery): projection parity with TS.

The Python twin of packages/lesson-shell/tests/b67-regulation-supports.test.ts.
Both read the same fixture, so ``support_profile_accommodations`` and the
render flags it turns on cannot drift between brain-svc and the in-engine
fallback. ``None`` in the fixture means the flag is absent from the profile.

Run with: pytest services/brain-svc/tests/test_b67_regulation_supports.py -v
"""

import json
from pathlib import Path

import pytest

from brain_svc.services.adaptation_profile import (
    derive_adaptation_profile,
    support_profile_accommodations,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE = REPO_ROOT / "packages" / "lesson-shell" / "tests" / "fixtures" / "support-profile-projection.json"
CASES = json.loads(FIXTURE.read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_projection_matches_the_shared_fixture(case):
    assert support_profile_accommodations(case["supportProfile"]) == case["accommodations"]
    profile = derive_adaptation_profile(
        learner_tenant_id="t", tutor_slug="nova", brain=None, support_profile=case["supportProfile"],
    )
    rp = profile["renderProfile"]
    for flag, value in case["renderFlags"].items():
        if value is None:
            assert flag not in rp, flag
        else:
            assert rp[flag] is value, flag


def test_stored_tokens_reach_the_widget_flags():
    profile = derive_adaptation_profile(
        learner_tenant_id="t", tutor_slug="nova",
        brain={"active_accommodations": ["first_then", "visual_timer"]},
    )
    assert profile["renderProfile"]["firstThen"] is True
    assert profile["renderProfile"]["visualTimer"] is True
    # No new learner chip: the widgets themselves are the support.
    assert profile["renderProfile"]["supports"] == []
