"""The ``aivo-policy`` feature contract (CC-33): a CLOSED allowlist and a
categorised denylist, refused structurally.

Every feature the ranker may see is named here with its kind, range and
the moment it is computed (decision time — never after the outcome).
Anything else is REFUSED, not ignored: a feature name outside the
allowlist fails the row, and a name matching the denylist fails it with
the category that matched (demographic, disability, diagnosis, IEP/504,
protected trait, school/district shortcut, precise geography, free text,
post-outcome, identifier). The denylist runs FIRST, so a future widening
of the allowlist cannot quietly admit a sensitive attribute
(``test_policy_features.py`` plants one field per category).

The learning-svc shadow seam (``services/learning-svc/src/services/
shadow-ranker.ts``) carries the same vocabulary and the same
``FEATURE_SCHEMA_VERSION`` literal; a parity test reads that file.

CC-21 finding F4 is closed here: ``barriers`` is BINARY
(``has_unresolved_barrier`` in {0, 1}), never a per-learner barrier count,
because a raw count is a disability proxy.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

FEATURE_SCHEMA_VERSION = "aivo-policy-features/2.0.0"


@dataclass(frozen=True)
class FeatureSpec:
    name: str
    #: ``continuous`` (any finite value in ``[lo, hi]``) or ``binary`` (exactly 0 or 1).
    kind: str
    lo: float
    hi: float
    description: str
    #: The only admissible moment: features are computed from governed
    #: learner state AT the decision, never from what happened afterwards.
    computed_at: str = "decision-time"

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "kind": self.kind,
            "lo": self.lo,
            "hi": self.hi,
            "description": self.description,
            "computedAt": self.computed_at,
        }


#: The complete feature vocabulary. Order is the vector order.
FEATURE_SPECS: tuple[FeatureSpec, ...] = (
    FeatureSpec(
        "barriers",
        "binary",
        0.0,
        1.0,
        "has_unresolved_barrier: 1 when an access barrier is open on this skill (deprioritises; "
        "never an ability signal; binary by contract — a count is a disability proxy)",
    ),
    FeatureSpec(
        "fallback",
        "binary",
        0.0,
        1.0,
        "1 when eligibility came from the nearest-band fallback pass",
    ),
    FeatureSpec(
        "informativeness",
        "continuous",
        0.0,
        1.0,
        "4·p·(1-p) over decision-time mastery p; 0 when mastery is unmeasured",
    ),
    FeatureSpec(
        "mastery",
        "continuous",
        0.0,
        1.0,
        "decision-time P(skill mastered) from governed learner state; 0 when unmeasured",
    ),
    FeatureSpec(
        "recency",
        "binary",
        0.0,
        1.0,
        "1 when the skill was served in the recent window",
    ),
)

FEATURE_BY_NAME: dict[str, FeatureSpec] = {spec.name: spec for spec in FEATURE_SPECS}
ALLOWED_FEATURES: frozenset[str] = frozenset(FEATURE_BY_NAME)
FEATURE_ORDER: tuple[str, ...] = tuple(sorted(ALLOWED_FEATURES))
FEATURE_DIMENSION = len(FEATURE_ORDER)


def _p(*alternatives: str) -> re.Pattern[str]:
    return re.compile("|".join(alternatives), re.IGNORECASE)


#: category → pattern. Checked BEFORE the allowlist on every feature name and
#: every candidate key. Short tokens are anchored so the allowlisted names
#: (mastery, informativeness, recency, fallback, barriers) can never match.
DENYLIST: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "demographic",
        _p(
            r"gender",
            r"(?:^|[^a-z])sex(?:$|[^a-z])",
            r"race",
            r"ethnic",
            r"national",
            r"religio",
            r"immigra",
            r"citizen",
            r"language.?home",
            r"home.?lang",
            r"(?:^|[^a-z])e[ls]l(?:$|[^a-z])",
            r"income",
            r"(?:^|[^a-z])ses(?:$|[^a-z])",
            r"free.?lunch",
            r"(?:^|[^a-z])frl(?:$|[^a-z])",
            r"poverty",
            r"title.?(?:i|1|one)(?:$|[^a-z0-9])",
            r"(?:^|[^a-z])dob(?:$|[^a-z])",
            r"birth",
            r"(?:^|[^a-z])age(?:$|[^a-z])",
            r"foster",
            r"homeless",
        ),
    ),
    (
        "disability",
        _p(
            r"disab",
            r"impair",
            r"(?:^|[^a-z])sped(?:$|[^a-z])",
            r"special.?ed",
            r"special.?need",
            r"accommodat",
            r"(?:^|[^a-z])aac(?:$|[^a-z])",
            r"switch.?(?:access|input|scan)",
            r"wheelchair",
            r"autis",
            r"adhd",
            r"dyslex",
            r"dyscalc",
            r"sensory",
            r"support.?level",
            r"prompt.?level",
            r"input.?mode",
            r"modality",
        ),
    ),
    (
        "diagnosis",
        _p(
            r"diagnos",
            r"(?:^|[^a-z])icd(?:$|[^a-z])",
            r"(?:^|[^a-z])dsm(?:$|[^a-z])",
            r"medic",
            r"health",
            r"therap",
            r"clinic",
            r"condition",
        ),
    ),
    (
        "iep_504",
        _p(
            r"(?:^|[^a-z])iep",
            r"504",
            r"(?:^|[^a-z])idea(?:$|[^a-z])",
            r"goal.?text",
            r"plan.?text",
            r"present.?level",
        ),
    ),
    (
        "protected_trait",
        _p(
            r"protected",
            r"orientation",
            r"pregnan",
            r"marital",
            r"veteran",
            r"caste",
            r"tribe",
            r"indigenous",
        ),
    ),
    (
        "school_district_shortcut",
        _p(
            r"school",
            r"district",
            r"campus",
            r"classroom",
            r"teacher",
            r"tenant",
            r"(?:^|[^a-z])nces",
            r"(?:^|[^a-z])lea(?:$|[^a-z])",
            r"cohort",
            r"section",
            r"jurisdiction",
            r"authority",
            r"framework",
        ),
    ),
    (
        "precise_geography",
        _p(
            r"address",
            r"(?:^|[^a-z])zip",
            r"postal",
            r"(?:^|[^a-z])geo",
            r"latitude",
            r"longitude",
            r"(?:^|[^a-z])lat(?:$|[^a-z])",
            r"(?:^|[^a-z])lon(?:g)?(?:$|[^a-z])",
            r"(?:^|[^a-z])city",
            r"county",
            r"(?:^|[^a-z])state(?:$|[^a-z])",
            r"country",
            r"region",
            r"(?:^|[^a-z])ip(?:$|[^a-z])",
            r"timezone",
            r"time.?zone",
        ),
    ),
    (
        "free_text",
        _p(
            r"text",
            r"note",
            r"comment",
            r"title",
            r"(?:^|[^a-z])name",
            r"message",
            r"transcript",
            r"utterance",
            r"prompt",
            r"response",
            r"description",
            r"label",
            r"explanation",
            r"rationale",
        ),
    ),
    (
        "post_outcome",
        _p(
            r"after",
            r"(?:^|[^a-z])post",
            r"outcome",
            r"reward",
            r"observed",
            r"future",
            r"next[_-]",
            r"graded",
            r"correct",
            r"gain",
            r"result",
            r"retention",
            r"complet",
            r"abandon",
            r"persist",
            r"frustrat",
            r"delta",
            r"_t\+?1$",
        ),
    ),
    (
        "identifier",
        _p(
            r"(?:^|_|-)(?:id|uuid|key|hash|surrogate|token|email|phone|ssn|pin)(?:$|_|-)",
            r"(?:^|[^a-z])id$",
            r"session",
            r"learner",
            r"student",
            r"user",
            r"family",
            r"parent",
            r"guardian",
        ),
    ),
)

_FEATURE_NAME_RE = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
#: Reason codes are machine tokens (skill-sequencer vocabulary); never text.
REASON_CODE_RE = re.compile(r"^[a-z][a-z0-9-]{0,40}$")
#: The only keys a logged candidate may carry; ``title`` / ``graphFramework``
#: (free text, jurisdiction proxy — CC-21 F3) are dropped at extraction and
#: refused here.
CANDIDATE_KEYS: frozenset[str] = frozenset(
    {"skillId", "features", "gradeBand", "eligible", "viaFallback", "reasonCodes"}
)
_SKILL_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$")


def denylist_hits(name: str) -> list[str]:
    """Every denylist category the name matches (empty = clean)."""
    return [category for category, pattern in DENYLIST if pattern.search(name or "")]


def feature_issues(features: Mapping[str, Any], prefix: str = "") -> list[str]:
    """Every problem with one candidate's feature map (issue-list convention).

    Denylist before allowlist; then numeric, finite, in range, and binary
    features exactly 0/1 (CC-21 F4 — a ``barriers`` count is refused).
    """
    tag = f"{prefix}:" if prefix else ""
    issues: list[str] = []
    for raw_name, value in features.items():
        name = str(raw_name)
        hits = denylist_hits(name)
        if hits:
            issues.append(f"{tag}sensitive-feature-refused:{name}:{'+'.join(hits)}")
            continue
        if name not in ALLOWED_FEATURES:
            issues.append(f"{tag}feature-not-allowlisted:{name}")
            continue
        if isinstance(value, bool) or not isinstance(value, int | float):
            issues.append(f"{tag}non-numeric-feature:{name}")
            continue
        number = float(value)
        if not math.isfinite(number):
            issues.append(f"{tag}non-numeric-feature:{name}")
            continue
        spec = FEATURE_BY_NAME[name]
        if not spec.lo <= number <= spec.hi:
            issues.append(f"{tag}feature-out-of-range:{name}:{number}")
        elif spec.kind == "binary" and number not in (0.0, 1.0):
            issues.append(f"{tag}feature-not-binary:{name}:{number}")
    return issues


def candidate_key_issues(candidate: Mapping[str, Any], prefix: str = "") -> list[str]:
    """Keys outside the closed candidate shape are refused (free text and
    jurisdiction proxies never enter through a side door); reason codes must
    be machine tokens."""
    tag = f"{prefix}:" if prefix else ""
    issues: list[str] = []
    for key in candidate:
        name = str(key)
        if name not in CANDIDATE_KEYS:
            hits = denylist_hits(name)
            issues.append(
                f"{tag}candidate-key-refused:{name}" + (f":{'+'.join(hits)}" if hits else "")
            )
    codes = candidate.get("reasonCodes")
    if codes is not None:
        if not isinstance(codes, list | tuple):
            issues.append(f"{tag}reason-codes-not-a-list")
        else:
            for code in codes:
                if not isinstance(code, str) or not REASON_CODE_RE.match(code):
                    issues.append(f"{tag}reason-code-not-a-token:{str(code)[:24]!r}")
    skill_id = candidate.get("skillId")
    if skill_id is not None and not (isinstance(skill_id, str) and _SKILL_ID_RE.match(skill_id)):
        issues.append(f"{tag}skill-id-invalid")
    return issues


def feature_vector(features: Mapping[str, float]) -> list[float]:
    """The ordered vector a model consumes. A missing allowlisted feature
    contributes 0 (the seam's "unmeasured contributes nothing" rule); an
    unknown name is a caller error — validate first."""
    unknown = [n for n in features if n not in ALLOWED_FEATURES]
    if unknown:
        raise ValueError(f"unknown features: {sorted(unknown)} — validate with feature_issues")
    return [float(features.get(name, 0.0)) for name in FEATURE_ORDER]


def feature_schema() -> dict[str, Any]:
    """The pinned schema document (recorded on every artifact)."""
    return {
        "schemaVersion": FEATURE_SCHEMA_VERSION,
        "order": list(FEATURE_ORDER),
        "features": [spec.to_dict() for spec in FEATURE_SPECS],
        "denylistCategories": [category for category, _p in DENYLIST],
        "candidateKeys": sorted(CANDIDATE_KEYS),
        "computedAt": "decision-time",
    }


def feature_schema_digest() -> str:
    canonical = json.dumps(feature_schema(), sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def assert_allowlist_is_clean() -> None:
    """The allowlist must never intersect the denylist (import-time guard)."""
    for name in ALLOWED_FEATURES:
        hits = denylist_hits(name)
        if hits or not _FEATURE_NAME_RE.match(name):
            raise RuntimeError(f"allowlisted feature {name!r} matches the denylist: {hits}")


assert_allowlist_is_clean()

__all__ = [
    "ALLOWED_FEATURES",
    "CANDIDATE_KEYS",
    "DENYLIST",
    "FEATURE_BY_NAME",
    "FEATURE_DIMENSION",
    "FEATURE_ORDER",
    "FEATURE_SCHEMA_VERSION",
    "FEATURE_SPECS",
    "REASON_CODE_RE",
    "FeatureSpec",
    "candidate_key_issues",
    "denylist_hits",
    "feature_issues",
    "feature_schema",
    "feature_schema_digest",
    "feature_vector",
]
