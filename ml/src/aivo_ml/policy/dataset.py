"""Policy-ranker training data (MTO Phase 9, extended by CC-33).

The training source is the platform's OWN decision log
(`adaptive_next_action_decisions` ⋈ `adaptive_policy_outcomes`), released
through the CC-28 family ``aivo_policy_logged_decisions`` under the rules of
``KT_POLICY_DATA_CONTRACT.md`` §4: opaque tenant/learner surrogates, NO free
text, a feature vocabulary that is a closed ALLOWLIST with a categorised
DENYLIST (``aivo_ml.policy.features``), and — for off-policy claims — a
COMPLETE row: the full candidate set, the selected action, the logged
behaviour propensity and its source, planner/sequencer/policy versions,
the feature-schema version, the outcome definition and window, and the
tenant/learner/time keys the split needs.

Two validation modes coexist so the existing linear trainer keeps working:

* ``validate_event(event)`` — the original shape checks (still fail closed
  on sensitive / unallowlisted features, bad propensity, chosen action
  outside the candidate set);
* ``validate_event(event, contract=PolicyLogContract())`` — the CC-33
  contract: every §4.2 field present and pinned, propensity SOURCE
  recorded, outcome window inside ``(0, W]``, reward kinds from the closed
  vocabulary (banned proxies refused by name), no truncated candidate set,
  rows whose selection method has no behaviour policy (learner choice,
  adult override) marked descriptive-only — ``ope_admissible`` is False —
  never silently trained on.

Splits are leakage-safe TEMPORAL splits (train strictly precedes eval by a
recorded gap, every train outcome CLOSED before the cutoff) with learner
disjointness on top (optionally tenant disjointness), and every decision
the split makes is written into a ``SplitReport`` — recorded, not assumed.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.policy.features import (
    ALLOWED_FEATURES,
    DENYLIST,
    FEATURE_SCHEMA_VERSION,
    candidate_key_issues,
    feature_issues,
)

#: Defense in depth (kept for callers of the original module): the flattened
#: denylist. ``aivo_ml.policy.features.DENYLIST`` carries the categories.
SENSITIVE_FEATURE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(p for _c, p in DENYLIST)

_KEY_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,63}$")
_VERSION_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._+-]{0,120}/[A-Za-z0-9][A-Za-z0-9._+-]{0,80}$")
_TOKEN_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,80}$")

# ── Closed vocabularies (mirrors packages/aivo-intelligence-contracts/src/policy.ts) ──

SELECTION_METHODS: tuple[str, ...] = (
    "deterministic-scorer",
    "learned-ranker-shadow",
    "learned-ranker-active",
    "learner-choice",
    "adult-override",
)
#: Selection methods that HAVE a behaviour policy with a propensity. The
#: others are descriptive rows: kept for agreement metrics, never for OPE.
OPE_SELECTION_METHODS: frozenset[str] = frozenset({"deterministic-scorer", "learned-ranker-shadow"})
PROPENSITY_SOURCES: tuple[str, ...] = (
    "deterministic-planner",
    "epsilon-greedy-explorer",
    "softmax-explorer",
    "learned-ranker-shadow",
)
REWARD_SIGNAL_KINDS: tuple[str, ...] = (
    "mastery-gain",
    "goal-progress",
    "retention",
    "productive-engagement",
    "learner-agency",
    "regulation-recovery",
)
EXCLUDED_REWARD_PROXIES: tuple[str, ...] = (
    "explainer-engagement",
    "compliance",
    "masking",
    "eye-contact",
    "stillness",
    "reduced-aac-use",
    "fewer-breaks",
    "reduced-accommodation",
    "caregiver-convenience",
    "seat-time",
)
OUTCOME_KINDS: tuple[str, ...] = (
    "completed",
    "partially-completed",
    "abandoned",
    "barrier-interrupted",
    "declined-by-learner",
    "superseded",
)
POLICY_RELEASE_FAMILY = "aivo_policy_logged_decisions"
POLICY_RELEASE_PURPOSE = "kt_policy_research"
POLICY_RECORD_KIND = "policy_logged_decision"


@dataclass(frozen=True)
class PolicyCandidate:
    skill_id: str
    features: dict[str, float] = field(default_factory=dict)
    #: Hard-constraint result: an ineligible candidate may be RANKED (it is
    #: part of the logged set) but a policy that would CHOOSE it violates a
    #: constraint (constraint-compliance evaluation).
    eligible: bool = True
    via_fallback: bool = False
    grade_band: str = ""
    reason_codes: tuple[str, ...] = ()


@dataclass(frozen=True)
class PolicyEvent:
    """One logged decision with its outcome. Surrogate keys only."""

    decision_id: str
    tenant_key: str
    learner_key: str
    #: ISO-8601; ordering key for the temporal split.
    decided_at: str
    candidates: tuple[PolicyCandidate, ...]
    chosen_skill_id: str
    #: Logged probability the behavior policy chose this action (the
    #: deterministic planner logs 1.0; a stochastic explorer logs its own).
    propensity: float
    reward: float
    # ── CC-33 contract fields (defaults keep the original shape loadable) ──
    selection_method: str = "deterministic-scorer"
    propensity_source: str = ""
    planner_version: str = ""
    sequencer_version: str = ""
    policy_version: str = ""
    feature_version: str = ""
    outcome_kind: str = ""
    outcome_definition: str = ""
    #: ``observed_at - decided_at``; None when the row carries no outcome timing.
    outcome_window_seconds: float | None = None
    reward_signals: tuple[tuple[str, float], ...] = ()
    subject: str = ""
    grade_band: str = ""
    candidate_detail_truncated: bool = False

    @property
    def ope_admissible(self) -> bool:
        """A behaviour policy exists for this row (a logged propensity from a
        method that has one) and the candidate set is complete."""
        return (
            self.selection_method in OPE_SELECTION_METHODS
            and not self.candidate_detail_truncated
            and 0.0 < self.propensity <= 1.0
        )

    @property
    def chosen_index(self) -> int:
        for i, c in enumerate(self.candidates):
            if c.skill_id == self.chosen_skill_id:
                return i
        raise ValueError(f"{self.decision_id}: chosen action not in candidates")

    @property
    def outcome_at(self) -> datetime | None:
        if self.outcome_window_seconds is None:
            return None
        return parse_iso(self.decided_at) + _seconds(self.outcome_window_seconds)


def _seconds(value: float) -> Any:
    from datetime import timedelta

    return timedelta(seconds=float(value))


def _iso_utc(value: datetime) -> str:
    """Render an aware instant as UTC ISO-8601 with a ``Z`` suffix, so a
    recorded cutoff is unambiguous whatever offsets the log used."""
    utc = value.astimezone(UTC)
    if utc.microsecond == 0:
        return utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    return utc.isoformat().replace("+00:00", "Z")


def parse_iso(value: str) -> datetime:
    """Strict-enough ISO-8601 parser (``Z`` or offset) → aware UTC datetime."""
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    parsed = datetime.fromisoformat(text)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


@dataclass(frozen=True)
class PolicyLogContract:
    """The §4 rules a row must meet before it may carry an off-policy claim.
    Every value is recorded on the split / receipt so a claim is auditable
    against the exact bar it cleared."""

    contract_version: str = "kt-policy-data-contract/1.0.0"
    feature_version: str = FEATURE_SCHEMA_VERSION
    #: W — outcome window ceiling (contract default 7 days).
    max_outcome_window_seconds: float = 7 * 86400.0
    require_propensity_source: bool = True
    require_pinned_versions: bool = True
    require_outcome_window: bool = True
    min_candidates: int = 2

    def to_dict(self) -> dict[str, Any]:
        return {
            "contractVersion": self.contract_version,
            "featureVersion": self.feature_version,
            "maxOutcomeWindowSeconds": self.max_outcome_window_seconds,
            "requirePropensitySource": self.require_propensity_source,
            "requirePinnedVersions": self.require_pinned_versions,
            "requireOutcomeWindow": self.require_outcome_window,
            "minCandidates": self.min_candidates,
        }


def _pinned(version: str) -> bool:
    return bool(_VERSION_RE.match(version or "")) and not version.lower().endswith("/unpinned")


def validate_event(event: PolicyEvent, contract: PolicyLogContract | None = None) -> list[str]:
    """Every problem with one event (issue-list convention)."""
    issues: list[str] = []
    prefix = f"{event.decision_id or '?'}"
    if not event.decision_id.strip():
        issues.append("missing:decision_id")
    for name, value in (("tenant_key", event.tenant_key), ("learner_key", event.learner_key)):
        if not _KEY_RE.match(value or ""):
            issues.append(f"{prefix}:invalid:{name}")
    if not event.decided_at.strip():
        issues.append(f"{prefix}:missing:decided_at")
    else:
        try:
            parse_iso(event.decided_at)
        except ValueError:
            issues.append(f"{prefix}:invalid:decided_at")
    if not event.candidates:
        issues.append(f"{prefix}:no-candidates")
    if not 0.0 < event.propensity <= 1.0 or not math.isfinite(event.propensity):
        issues.append(f"{prefix}:invalid:propensity:{event.propensity}")
    if not math.isfinite(event.reward):
        issues.append(f"{prefix}:invalid:reward")
    chosen_present = False
    seen: set[str] = set()
    for candidate in event.candidates:
        if candidate.skill_id == event.chosen_skill_id:
            chosen_present = True
        if candidate.skill_id in seen:
            issues.append(f"{prefix}:duplicate-candidate:{candidate.skill_id}")
        seen.add(candidate.skill_id)
        issues.extend(feature_issues(candidate.features, prefix))
        for code in candidate.reason_codes:
            issues.extend(candidate_key_issues({"reasonCodes": [code]}, prefix))
    if not chosen_present:
        issues.append(f"{prefix}:chosen-not-in-candidates:{event.chosen_skill_id}")

    if contract is None:
        return issues

    # ── CC-33 contract (KT_POLICY_DATA_CONTRACT §4.2 / §4.3) ──
    if event.selection_method not in SELECTION_METHODS:
        issues.append(f"{prefix}:selection-method-unknown:{event.selection_method}")
    if contract.require_propensity_source:
        if event.propensity_source not in PROPENSITY_SOURCES:
            issues.append(f"{prefix}:missing-propensity-source:{event.propensity_source or '-'}")
        elif event.propensity_source == "deterministic-planner" and event.propensity != 1.0:
            issues.append(f"{prefix}:deterministic-planner-propensity-not-one:{event.propensity}")
    if contract.require_pinned_versions:
        for name, value in (
            ("planner_version", event.planner_version),
            ("sequencer_version", event.sequencer_version),
            ("policy_version", event.policy_version),
        ):
            if not _pinned(value):
                issues.append(f"{prefix}:unpinned:{name}:{value or '-'}")
    if event.feature_version != contract.feature_version:
        issues.append(
            f"{prefix}:feature-version-mismatch:{event.feature_version or '-'}"
            f"!={contract.feature_version}"
        )
    if event.outcome_kind not in OUTCOME_KINDS:
        issues.append(f"{prefix}:outcome-kind-unknown:{event.outcome_kind or '-'}")
    if not _TOKEN_RE.match(event.outcome_definition or ""):
        issues.append(f"{prefix}:missing:outcome_definition")
    if contract.require_outcome_window:
        window = event.outcome_window_seconds
        if window is None:
            issues.append(f"{prefix}:missing:outcome_window")
        elif not (0.0 < window <= contract.max_outcome_window_seconds):
            issues.append(
                f"{prefix}:outcome-window-out-of-range:{window}:(0,{contract.max_outcome_window_seconds}]"
            )
    if not event.reward_signals:
        issues.append(f"{prefix}:missing:reward_signals")
    for kind, signal_value in event.reward_signals:
        if kind in EXCLUDED_REWARD_PROXIES:
            issues.append(f"{prefix}:banned-reward-proxy:{kind}")
        elif kind not in REWARD_SIGNAL_KINDS:
            issues.append(f"{prefix}:reward-kind-unknown:{kind}")
        if not (
            isinstance(signal_value, int | float)
            and math.isfinite(signal_value)
            and -1.0 <= signal_value <= 1.0
        ):
            issues.append(f"{prefix}:reward-signal-out-of-range:{kind}")
    if event.candidate_detail_truncated:
        issues.append(f"{prefix}:candidate-set-truncated")
    if len(event.candidates) < contract.min_candidates:
        issues.append(f"{prefix}:too-few-candidates:{len(event.candidates)}")
    for name, value in (("subject", event.subject), ("grade_band", event.grade_band)):
        if not _TOKEN_RE.match(value or ""):
            issues.append(f"{prefix}:missing:{name}")
    return issues


class PolicyDatasetRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("policy dataset rejected: " + "; ".join(issues[:20]))
        self.issues = issues


def _float_or_none(value: Any) -> float | None:
    if value is None or value == "":
        return None
    return float(value)


def event_from_dict(raw: Mapping[str, Any]) -> PolicyEvent:
    """The JSON row shape (camelCase, contract §4.2) → ``PolicyEvent``."""
    candidates: list[PolicyCandidate] = []
    for c in raw.get("candidates") or []:
        candidates.append(
            PolicyCandidate(
                skill_id=str(c.get("skillId", "")),
                features={str(k): float(v) for k, v in (c.get("features") or {}).items()},
                eligible=bool(c.get("eligible", True)),
                via_fallback=bool(c.get("viaFallback", False)),
                grade_band=str(c.get("gradeBand", "") or ""),
                reason_codes=tuple(str(x) for x in (c.get("reasonCodes") or [])),
            )
        )
    signals = tuple(
        (str(s.get("kind", "")), float(s.get("value", 0.0)))
        for s in (raw.get("rewardSignals") or [])
    )
    return PolicyEvent(
        decision_id=str(raw.get("decisionId", "")),
        tenant_key=str(raw.get("tenantKey", "")),
        learner_key=str(raw.get("learnerKey", "")),
        decided_at=str(raw.get("decidedAt", "")),
        candidates=tuple(candidates),
        chosen_skill_id=str(raw.get("chosenSkillId", "")),
        propensity=float(raw.get("propensity", 0.0)),
        reward=float(raw.get("reward", 0.0)),
        selection_method=str(raw.get("selectionMethod", "deterministic-scorer")),
        propensity_source=str(raw.get("propensitySource", "") or ""),
        planner_version=str(raw.get("plannerVersion", "") or ""),
        sequencer_version=str(raw.get("sequencerVersion", "") or ""),
        policy_version=str(raw.get("policyVersion", "") or ""),
        feature_version=str(raw.get("featureVersion", "") or ""),
        outcome_kind=str(raw.get("outcomeKind", "") or ""),
        outcome_definition=str(raw.get("outcomeDefinition", "") or ""),
        outcome_window_seconds=_float_or_none(raw.get("outcomeWindowSeconds")),
        reward_signals=signals,
        subject=str(raw.get("subject", "") or ""),
        grade_band=str(raw.get("gradeBand", "") or ""),
        candidate_detail_truncated=bool(raw.get("candidateDetailTruncated", False)),
    )


def event_to_dict(event: PolicyEvent) -> dict[str, Any]:
    return {
        "decisionId": event.decision_id,
        "tenantKey": event.tenant_key,
        "learnerKey": event.learner_key,
        "decidedAt": event.decided_at,
        "candidates": [
            {
                "skillId": c.skill_id,
                "features": dict(c.features),
                "eligible": c.eligible,
                "viaFallback": c.via_fallback,
                "gradeBand": c.grade_band,
                "reasonCodes": list(c.reason_codes),
            }
            for c in event.candidates
        ],
        "chosenSkillId": event.chosen_skill_id,
        "propensity": event.propensity,
        "reward": event.reward,
        "selectionMethod": event.selection_method,
        "propensitySource": event.propensity_source,
        "plannerVersion": event.planner_version,
        "sequencerVersion": event.sequencer_version,
        "policyVersion": event.policy_version,
        "featureVersion": event.feature_version,
        "outcomeKind": event.outcome_kind,
        "outcomeDefinition": event.outcome_definition,
        "outcomeWindowSeconds": event.outcome_window_seconds,
        "rewardSignals": [{"kind": k, "value": v} for k, v in event.reward_signals],
        "subject": event.subject,
        "gradeBand": event.grade_band,
        "candidateDetailTruncated": event.candidate_detail_truncated,
    }


def _raw_row_issues(raw: Mapping[str, Any], line_no: int) -> list[str]:
    """Shape-level refusals BEFORE parsing: candidate keys outside the closed
    shape (free text, jurisdiction proxies) are refused by name."""
    issues: list[str] = []
    decision_id = str(raw.get("decisionId") or f"line-{line_no}")
    for c in raw.get("candidates") or []:
        if isinstance(c, Mapping):
            issues.extend(candidate_key_issues(c, decision_id))
    return issues


def load_policy_events(
    path: str | Path, contract: PolicyLogContract | None = None
) -> list[PolicyEvent]:
    """Load and VALIDATE an extracted decision log. Any invalid event
    rejects the whole file — a partially-trusted training set is not a
    training set."""
    events: list[PolicyEvent] = []
    issues: list[str] = []
    for line_no, raw_line in enumerate(
        Path(path).read_text(encoding="utf-8").splitlines(), start=1
    ):
        line = raw_line.strip()
        if not line:
            continue
        try:
            raw = json.loads(line)
        except json.JSONDecodeError:
            issues.append(f"line-{line_no}:unparseable")
            continue
        if not isinstance(raw, dict):
            issues.append(f"line-{line_no}:not-an-object")
            continue
        row_issues = _raw_row_issues(raw, line_no)
        try:
            event = event_from_dict(raw)
        except (TypeError, ValueError):
            issues.append(f"line-{line_no}:unparseable-fields")
            continue
        event_issues = row_issues + validate_event(event, contract)
        if event_issues:
            issues.extend(event_issues)
        else:
            events.append(event)
    if issues:
        raise PolicyDatasetRejected(issues)
    return events


# ── The released log ─────────────────────────────────────────────────


@dataclass
class PolicyLog:
    """A verified, contract-validated decision log with its provenance."""

    events: list[PolicyEvent]
    contract: PolicyLogContract
    release_id: str
    dataset_manifest_digest: str
    release_manifest_digest: str
    data_origin: str
    #: recordId → split the RELEASE assigned (train | validation).
    release_splits: dict[str, str] = field(default_factory=dict)
    source: str = "released"

    def digest(self) -> str:
        return dataset_digest(self.events)

    @property
    def ope_admissible_events(self) -> list[PolicyEvent]:
        return [e for e in self.events if e.ope_admissible]

    def to_dict(self) -> dict[str, Any]:
        return {
            "releaseId": self.release_id,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "releaseManifestDigest": self.release_manifest_digest,
            "dataOrigin": self.data_origin,
            "events": len(self.events),
            "opeAdmissibleEvents": len(self.ope_admissible_events),
            "datasetDigest": self.digest(),
            "contract": self.contract.to_dict(),
            "source": self.source,
        }


def dataset_digest(events: Sequence[PolicyEvent]) -> str:
    """Content digest of the exact outcome dataset: every decision id,
    timestamp, chosen action, reward and propensity, order-independent."""
    lines = sorted(
        f"{e.decision_id}|{e.decided_at}|{e.chosen_skill_id}|{e.reward:.8f}|{e.propensity:.8f}"
        for e in events
    )
    return "sha256:" + hashlib.sha256("\n".join(lines).encode()).hexdigest()


class PolicyReleaseRefused(PolicyDatasetRejected):
    """The release did not verify, is not approved, or is the wrong family."""


DATA_ORIGINS: tuple[str, ...] = ("real", "synthetic", "mixed")


def narrow_data_origin(origin: str, override: str | None) -> str:
    """An operator may only NARROW a data origin (real -> synthetic or
    mixed; synthetic -> mixed); widening towards ``real`` is refused."""
    if override is None:
        return origin
    if override not in DATA_ORIGINS:
        raise PolicyReleaseRefused([f"data-origin-invalid:{override}"])
    if origin == "real" or override in (origin, "mixed"):
        return override
    raise PolicyReleaseRefused([f"data-origin-cannot-widen:{origin}->{override}"])


def load_released_policy_log(
    release_dir: str | Path,
    store: Any,
    keyring: Any,
    *,
    contract: PolicyLogContract | None = None,
    require_approvals: bool = True,
    data_origin_override: str | None = None,
) -> PolicyLog:
    """Events from a CC-28 released ``aivo_policy_logged_decisions`` manifest.

    Reads ONLY through CC-28's verification: receipt signature, every shard
    re-read from the store and re-hashed, bound artifacts, both signed
    approvals (distinct approvers) and the record index. A corrupted shard,
    a forged receipt, a missing approval, no keyring or a wrong family
    loads nothing. Every record's content is then validated against the
    contract; one bad row refuses the whole log.
    """
    from aivo_ml.corpus.release_families import (
        RELEASE_FAMILIES,
        ShardCorrupt,
        approvals_issues,
        digest_of,
        load_approvals,
        load_release,
        principal_for_family,
        verify_release,
    )
    from aivo_ml.corpus.shards import RecordShardRef, verify_record_shard_bytes

    contract = contract or PolicyLogContract()
    manifest, receipt = load_release(release_dir)
    issues = verify_release(store, manifest, receipt, keyring, release_dir)
    if issues:
        raise PolicyReleaseRefused([f"release-not-verified:{i}" for i in issues])
    if require_approvals:
        approvals = load_approvals(release_dir)
        problems = approvals_issues(
            approvals,
            digest_of(manifest),
            str(manifest.get("reportsDigest")),
            str(manifest.get("releaser")),
            keyring,
        )
        if problems:
            raise PolicyReleaseRefused([f"release-not-approved:{i}" for i in problems])
    family_id = str(manifest.get("family"))
    if family_id != POLICY_RELEASE_FAMILY:
        raise PolicyReleaseRefused([f"family-not-policy-logged-decisions:{family_id}"])
    if str(manifest.get("releasePurpose")) != POLICY_RELEASE_PURPOSE:
        raise PolicyReleaseRefused(
            [f"release-purpose-not-kt-policy-research:{manifest.get('releasePurpose')}"]
        )
    family = RELEASE_FAMILIES[family_id]
    principal = principal_for_family(family, "ro")

    # Record index → release split per record (the manifest's own split).
    splits: dict[str, str] = {}
    for index in manifest.get("indexes", []):
        if index.get("indexKind") != "record_index":
            continue
        key = index.get("storageKey")
        if not key:
            raise PolicyReleaseRefused(["index-not-built:record_index"])
        data = store.get(principal, str(key))
        digest = "sha256:" + hashlib.sha256(data).hexdigest()
        if digest != index.get("digest"):
            raise PolicyReleaseRefused(["index-digest-mismatch:record_index"])
        doc = json.loads(data.decode("utf-8"))
        splits = {rid: str(row.get("split")) for rid, row in doc.get("records", {}).items()}
    if not splits:
        raise PolicyReleaseRefused(["index-missing:record_index"])

    events: list[PolicyEvent] = []
    event_issues: list[str] = []
    origins: set[str] = set()
    for row in manifest.get("shards", []):
        ref = RecordShardRef.from_dict(row)
        try:
            data = store.get(principal, str(row["storageKey"]))
        except ShardCorrupt as exc:
            raise PolicyReleaseRefused([f"shard-corrupt:{exc}"]) from None
        problems = verify_record_shard_bytes(data, ref)
        if problems:
            raise PolicyReleaseRefused([f"shard-not-verified:{p}" for p in problems])
        for line_no, line in enumerate(data.decode("utf-8").split("\n"), start=1):
            if not line.strip():
                continue
            record = json.loads(line)
            if str(record.get("recordKind")) != POLICY_RECORD_KIND:
                event_issues.append(f"{record.get('recordId')}:record-kind-not-policy")
                continue
            origins.add(str(record.get("dataOrigin") or ""))
            content = record.get("content") if isinstance(record.get("content"), dict) else {}
            raw = {
                **content,
                "tenantKey": record.get("tenantSurrogate"),
                "learnerKey": record.get("learnerSurrogate"),
                "decidedAt": record.get("eventTime"),
            }
            raw.setdefault("decisionId", record.get("recordId"))
            event_issues.extend(_raw_row_issues(raw, line_no))
            try:
                event = event_from_dict(raw)
            except (TypeError, ValueError):
                event_issues.append(f"{record.get('recordId')}:unparseable-fields")
                continue
            event_issues.extend(validate_event(event, contract))
            events.append(event)
    if event_issues:
        raise PolicyDatasetRejected(event_issues)
    if not events:
        raise PolicyDatasetRejected(["release-has-no-policy-records"])
    origin = narrow_data_origin(
        "real" if origins == {"real"} else ("synthetic" if origins == {"synthetic"} else "mixed"),
        data_origin_override,
    )
    return PolicyLog(
        events=events,
        contract=contract,
        release_id=str(manifest.get("releaseId")),
        dataset_manifest_digest=str(manifest.get("datasetManifestDigest")),
        release_manifest_digest=digest_of(manifest),
        data_origin=origin,
        release_splits=splits,
    )


# ── Splits ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class SplitReport:
    """What the split actually did — recorded, not assumed."""

    train_events: int
    eval_events: int
    cutoff_decided_at: str
    #: Eval events dropped because their learner appears in train.
    leakage_dropped: int
    train_learners: int
    eval_learners: int
    #: CC-33 additions (defaults keep older artifacts loadable).
    gap_seconds: float = 0.0
    #: Train events dropped because their OUTCOME closed at/after cutoff - gap.
    outcome_closure_dropped: int = 0
    #: Train events dropped because they fall inside the gap before the cutoff.
    gap_dropped: int = 0
    tenant_disjoint: bool = False
    #: Eval events dropped because their tenant appears in train.
    tenant_leakage_dropped: int = 0
    train_digest: str = ""
    eval_digest: str = ""

    def to_dict(self) -> dict:
        return {
            "trainEvents": self.train_events,
            "evalEvents": self.eval_events,
            "cutoffDecidedAt": self.cutoff_decided_at,
            "leakageDropped": self.leakage_dropped,
            "trainLearners": self.train_learners,
            "evalLearners": self.eval_learners,
            "gapSeconds": self.gap_seconds,
            "outcomeClosureDropped": self.outcome_closure_dropped,
            "gapDropped": self.gap_dropped,
            "tenantDisjoint": self.tenant_disjoint,
            "tenantLeakageDropped": self.tenant_leakage_dropped,
            "trainDigest": self.train_digest,
            "evalDigest": self.eval_digest,
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> SplitReport:
        return cls(
            train_events=int(raw.get("trainEvents", 0)),
            eval_events=int(raw.get("evalEvents", 0)),
            cutoff_decided_at=str(raw.get("cutoffDecidedAt", "")),
            leakage_dropped=int(raw.get("leakageDropped", 0)),
            train_learners=int(raw.get("trainLearners", 0)),
            eval_learners=int(raw.get("evalLearners", 0)),
            gap_seconds=float(raw.get("gapSeconds", 0.0)),
            outcome_closure_dropped=int(raw.get("outcomeClosureDropped", 0)),
            gap_dropped=int(raw.get("gapDropped", 0)),
            tenant_disjoint=bool(raw.get("tenantDisjoint", False)),
            tenant_leakage_dropped=int(raw.get("tenantLeakageDropped", 0)),
            train_digest=str(raw.get("trainDigest", "")),
            eval_digest=str(raw.get("evalDigest", "")),
        )


def temporal_split(
    events: list[PolicyEvent],
    eval_fraction: float = 0.2,
    learner_disjoint: bool = True,
    *,
    gap_seconds: float = 0.0,
    tenant_disjoint: bool = False,
    outcome_closure: bool = False,
) -> tuple[list[PolicyEvent], list[PolicyEvent], SplitReport]:
    """Leakage-safe temporal split: train strictly precedes eval (an event
    whose instant EQUALS the cutoff is eval, never train), and (by default)
    a learner never appears on both sides.

    CC-33 extensions (all off by default so the original callers see the
    original split): ``gap_seconds`` removes train events decided inside
    the gap before the cutoff; ``outcome_closure`` removes train events
    whose outcome was observed at or after ``cutoff - gap`` (no outcome
    observed in the eval period leaks into training); ``tenant_disjoint``
    removes eval events whose tenant appears in train.
    """
    if not events:
        raise ValueError("no events to split")
    if not 0.0 < eval_fraction < 1.0:
        raise ValueError("eval_fraction must be in (0, 1)")
    if gap_seconds < 0:
        raise ValueError("gap_seconds must be >= 0")
    # Order by INSTANT, never by the raw timestamp string: a log whose rows
    # carry mixed UTC offsets ("14:00:00+02:00" is 12:00Z) would otherwise be
    # split lexically and put later decisions into train (review F11).
    ordered = sorted(
        ((parse_iso(e.decided_at), e) for e in events),
        key=lambda pair: (pair[0], pair[1].decision_id),
    )
    cutoff_index = max(1, int(len(ordered) * (1.0 - eval_fraction)))
    if cutoff_index >= len(ordered):
        raise ValueError("split produced an empty eval set — need more events")
    # Ties AT the cutoff instant go to the eval side: "train strictly precedes
    # eval" is an instant invariant, and a same-second tie straddling the
    # boundary would otherwise sit on both sides (review round 3). The cutoff
    # steps back to the first row sharing the eval side's earliest instant.
    cutoff = ordered[cutoff_index][0]
    while cutoff_index > 0 and ordered[cutoff_index - 1][0] == cutoff:
        cutoff_index -= 1
    if cutoff_index == 0:
        raise ValueError(
            "split produced an empty train set — every event shares the cutoff instant"
        )
    train_raw = ordered[:cutoff_index]
    eval_raw = [e for _, e in ordered[cutoff_index:]]
    # The invariant this function EXISTS for: nothing in train happened at or
    # after anything in eval — checked on instants and refused, not assumed.
    if max(instant for instant, _ in train_raw) >= cutoff:
        raise ValueError("temporal order violated after instant ordering — split refused")
    boundary = cutoff - _seconds(gap_seconds)

    train: list[PolicyEvent] = []
    gap_dropped = 0
    closure_dropped = 0
    for instant, e in train_raw:
        if gap_seconds and instant >= boundary:
            gap_dropped += 1
            continue
        if outcome_closure:
            observed = e.outcome_at
            if observed is None or observed >= boundary:
                closure_dropped += 1
                continue
        train.append(e)
    if not train:
        raise ValueError("split produced an empty train set after gap / closure — need more events")

    dropped = 0
    tenant_dropped = 0
    if learner_disjoint:
        train_learners = {e.learner_key for e in train}
        eval_events = [e for e in eval_raw if e.learner_key not in train_learners]
        dropped = len(eval_raw) - len(eval_events)
    else:
        eval_events = list(eval_raw)
    if tenant_disjoint:
        train_tenants = {e.tenant_key for e in train}
        kept = [e for e in eval_events if e.tenant_key not in train_tenants]
        tenant_dropped = len(eval_events) - len(kept)
        eval_events = kept
    if not eval_events:
        raise ValueError(
            "split produced an empty eval set after learner/tenant disjointness "
            f"(learner-dropped={dropped}, tenant-dropped={tenant_dropped}) — a tenant or "
            "learner straddles the cutoff; the split is refused, not silently emptied"
        )
    report = SplitReport(
        train_events=len(train),
        eval_events=len(eval_events),
        cutoff_decided_at=_iso_utc(cutoff),
        leakage_dropped=dropped,
        train_learners=len({e.learner_key for e in train}),
        eval_learners=len({e.learner_key for e in eval_events}),
        gap_seconds=float(gap_seconds),
        outcome_closure_dropped=closure_dropped,
        gap_dropped=gap_dropped,
        tenant_disjoint=tenant_disjoint,
        tenant_leakage_dropped=tenant_dropped,
        train_digest=dataset_digest(train),
        eval_digest=dataset_digest(eval_events),
    )
    return train, eval_events, report


def leakage_issues(
    train: Sequence[PolicyEvent],
    eval_events: Sequence[PolicyEvent],
    *,
    gap_seconds: float = 0.0,
    tenant_disjoint: bool = False,
    outcome_closure: bool = False,
) -> list[str]:
    """Independent re-check of a split (the trainer runs it before training
    and the evaluator before any claim): temporal order with gap, learner
    (and optionally tenant) disjointness, outcome closure, and no decision
    id on both sides."""
    issues: list[str] = []
    if not train or not eval_events:
        return ["split-empty"]
    cutoff = min(parse_iso(e.decided_at) for e in eval_events)
    boundary = cutoff - _seconds(gap_seconds)
    late = [e.decision_id for e in train if parse_iso(e.decided_at) >= boundary]
    if late:
        issues.append(f"train-event-inside-gap-or-after-cutoff:{len(late)}")
    train_learners = {e.learner_key for e in train}
    shared = sorted({e.learner_key for e in eval_events} & train_learners)
    if shared:
        issues.append(f"learner-on-both-sides:{len(shared)}")
    if tenant_disjoint:
        shared_t = {e.tenant_key for e in eval_events} & {e.tenant_key for e in train}
        if shared_t:
            issues.append(f"tenant-on-both-sides:{len(shared_t)}")
    if outcome_closure:
        open_rows = [
            e.decision_id for e in train if e.outcome_at is None or e.outcome_at >= boundary
        ]
        if open_rows:
            issues.append(f"train-outcome-not-closed-before-cutoff:{len(open_rows)}")
    ids = {e.decision_id for e in train} & {e.decision_id for e in eval_events}
    if ids:
        issues.append(f"decision-on-both-sides:{len(ids)}")
    return issues


__all__ = [
    "ALLOWED_FEATURES",
    "EXCLUDED_REWARD_PROXIES",
    "OPE_SELECTION_METHODS",
    "OUTCOME_KINDS",
    "POLICY_RECORD_KIND",
    "POLICY_RELEASE_FAMILY",
    "POLICY_RELEASE_PURPOSE",
    "PROPENSITY_SOURCES",
    "REWARD_SIGNAL_KINDS",
    "SELECTION_METHODS",
    "SENSITIVE_FEATURE_PATTERNS",
    "PolicyCandidate",
    "PolicyDatasetRejected",
    "PolicyEvent",
    "PolicyLog",
    "PolicyLogContract",
    "PolicyReleaseRefused",
    "SplitReport",
    "dataset_digest",
    "event_from_dict",
    "event_to_dict",
    "leakage_issues",
    "load_policy_events",
    "load_released_policy_log",
    "narrow_data_origin",
    "parse_iso",
    "temporal_split",
    "validate_event",
]
