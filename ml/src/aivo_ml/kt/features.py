"""The ``aivo-kt`` feature / event vocabulary AS CODE (CC-32, from CC-21
``KT_POLICY_DATA_CONTRACT.md`` §3.2-§3.5 and ``privacy-threat-model.json``).

Everything a KT model may see is enumerated here and nothing else is
tolerated:

* **allowlist** — the closed set of event keys a released
  ``kt_event_sequence`` record may carry (``skillId``, ``correct``,
  ``supported``, ``latencyMs`` / ``latencyBucket``, ``hintsUsed`` /
  ``hintsCapped``, ``difficulty`` / ``difficultyEnum``, ``tRelDay``,
  ``seqIndex``). An unknown key REFUSES the record — it is never ignored;
* **denylist** — the CC-21 §3.3 columns (support / prompt level, modality,
  input mode, source, raw identifiers, absolute timestamps, every
  accommodation / profile / readability field, free text) refused by
  name before the allowlist is even consulted, plus the sensitive-name
  patterns of the CC-21 threat model (pinned HERE so the KT vocabulary
  cannot drift with another model's denylist);
* **future-leaking names** — anything shaped like a label, an "after"
  value, a running / cumulative / total count or a next-step field is
  refused: an extractor cannot be trusted to have computed it from the
  past only;
* **ordering** — events are ordered by ``seqIndex`` (strictly increasing)
  with ``tRelDay`` non-decreasing; a sequence out of order is refused;
* **time bucketing** — ``tRelDay`` (days since the learner-surrogate's
  first observation, never an absolute time) is bucketed on fixed floors;
  latency on the contract's floors; hints capped at 3; difficulty is a
  closed enum. Missing values map to an explicit ``unknown`` category —
  never imputed, never inferred from later events;
* **skill / version mapping** — skill ids map through a
  :class:`SkillVocabulary` pinned to the release's ``skillGraphVersion``;
  a skill outside the vocabulary or a window under another skill-graph
  version is refused (stale-version refusal);
* **masking / windows** — the model input for observation *i* is the
  :class:`FeatureWindow` over observations strictly before *i* (capped at
  :data:`MAX_SEQUENCE_LEN`, oldest dropped first), the query skill and the
  query support flag. Its canonical JSON is content-addressed
  (:meth:`FeatureWindow.window_hash`) — the ``input_window_hash`` the
  shadow record carries and the mastery owner recomputes;
* **cold start** — an empty history is a legal window; the prior comes
  from :class:`TrainStats` (fitted on the TRAIN split only) and the
  uncertainty width widens with fewer observations.

Partition keys (``learnerSurrogate``, ``tenantSurrogate``, ``gradeBand``)
ride on the sequence, never inside a window.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

FEATURE_SCHEMA_VERSION = "kt-features/1"
CONTRACT_VERSION = "kt-policy-data-contract/1.0.0"

#: Sequences are capped at 512 observations (contract §3.5): older
#: observations are dropped, never future ones.
MAX_SEQUENCE_LEN = 512

#: Closed vocabulary of raw event keys a released record may carry. Raw
#: (``latencyMs`` / ``hintsUsed`` / ``difficulty``) and pre-bucketed
#: (``latencyBucket`` / ``hintsCapped`` / ``difficultyEnum``) forms are
#: both admitted so the loader can consume an extract at either stage.
EVENT_KEY_ALLOWLIST: frozenset[str] = frozenset(
    {
        "skillId",
        "correct",
        "supported",
        "latencyMs",
        "latencyBucket",
        "hintsUsed",
        "hintsCapped",
        "difficulty",
        "difficultyEnum",
        "tRelDay",
        "seqIndex",
    }
)
#: Keys a record's ``content`` object may carry besides ``events``.
CONTENT_KEY_ALLOWLIST: frozenset[str] = frozenset({"events", "subject", "skillGraphVersion"})
#: Partition keys — never features (contract §3.2).
PARTITION_KEYS: tuple[str, ...] = ("learnerSurrogate", "tenantSurrogate", "gradeBand")

#: CC-21 §3.3 denylist, matched on the snake_case form of a key.
DENYLISTED_NAMES: frozenset[str] = frozenset(
    {
        "support_level",
        "prompt_level",
        "modality",
        "input_mode",
        "source",
        "source_surface",
        "source_service",
        "event_id",
        "tenant_id",
        "learner_id",
        "student_id",
        "user_id",
        "lesson_session_id",
        "session_id",
        "created_at",
        "updated_at",
        "timestamp",
        "observed_at",
        "decided_at",
        "event_time",
        "access_barrier",
        "access_profile",
        "cognitive_profile",
        "accommodations",
        "accommodation",
        "prerequisite_gaps",
        "synthesis_profile",
        "field_provenance",
        "target_curriculum_grade",
        "enrolled_grade",
        "reading_demand",
        "actual_readability",
        "readability_band",
        "sensory_profile",
        "language_profile",
        "interest_signals",
        "guardian",
        "reviewer",
        "explanation",
        "notes",
        "text",
        "answer_text",
        "response_text",
        "actions",
        "affect",
        "email",
        "name",
    }
)
_DENYLIST_PREFIXES: tuple[str, ...] = ("iep", "sped", "sensory", "guardian", "accommod")

#: Sensitive-attribute name patterns (CC-21 ``privacy-threat-model.json``;
#: the same list the policy dataset carried at the audited base SHA). A key
#: matching any of them is refused by name — defence in depth over the
#: allowlist, pinned in this module so it is part of the feature digest.
SENSITIVE_NAME_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p, re.IGNORECASE)
    for p in (
        r"iep",
        r"504",
        r"disab",
        r"diagnos",
        r"gender",
        r"\bsex\b",
        r"race",
        r"ethnic",
        r"income",
        r"\bses\b",
        r"free.?lunch",
        r"address",
        r"zip",
        r"postal",
        r"\bdob\b",
        r"birth",
        r"religion",
        r"immigra",
        r"language.?home",
    )
)

#: A key shaped like a label or a quantity computed over the whole
#: sequence is refused: it cannot be shown to come from the past only.
FUTURE_LEAKING_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p)
    for p in (
        r"^next_",
        r"^future_",
        r"_after$",
        r"^after_",
        r"^label$",
        r"^y$",
        r"^target$",
        r"^will_",
        r"^final_",
        r"^total_",
        r"_total$",
        r"^mastered",
        r"^p_mastery",
        r"^theta",
        r"outcome",
        r"^cumulative",
        r"^running_",
        r"_at_end$",
        r"^is_correct_next",
    )
)

# ── Closed encodings ─────────────────────────────────────────────────

#: Latency floors in seconds (contract §3.2): 0..4; missing → 5.
LATENCY_BUCKET_FLOORS_S: tuple[int, ...] = (0, 5, 15, 60, 300)
LATENCY_UNKNOWN = len(LATENCY_BUCKET_FLOORS_S)
LATENCY_CATEGORIES = LATENCY_UNKNOWN + 1

#: Hints capped at 3 (0..3); missing → 4.
HINTS_CAP = 3
HINTS_UNKNOWN = HINTS_CAP + 1
HINTS_CATEGORIES = HINTS_UNKNOWN + 1

DIFFICULTY_ENUM: dict[str, int] = {"easy": 0, "medium": 1, "hard": 2}
DIFFICULTY_UNKNOWN = len(DIFFICULTY_ENUM)
DIFFICULTY_CATEGORIES = DIFFICULTY_UNKNOWN + 1

#: Relative-day floors: 0..6; missing → 7.
TIME_BUCKET_FLOORS_DAYS: tuple[int, ...] = (0, 1, 3, 7, 14, 30, 90)
TIME_UNKNOWN = len(TIME_BUCKET_FLOORS_DAYS)
TIME_CATEGORIES = TIME_UNKNOWN + 1

#: (correct, supported) → 0..3.
RESPONSE_CATEGORIES = 4

#: Skill index 0 is the padding / "no history" slot.
SKILL_PAD = 0

_CAMEL_RE = re.compile(r"(?<!^)(?=[A-Z])")
_SKILL_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@#+/-]{0,199}$")
_VERSION_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$")


class FeatureVocabularyRefused(ValueError):
    """Fail-closed refusal; carries the full issue list."""

    def __init__(self, issues: Sequence[str]):
        super().__init__("kt features refused: " + "; ".join(issues))
        self.issues = list(issues)


def snake_name(key: str) -> str:
    return _CAMEL_RE.sub("_", str(key)).replace("-", "_").lower()


def key_issues(key: str, allowlist: frozenset[str], where: str) -> list[str]:
    """Why ``key`` may not appear at ``where`` (denylist first, then
    future-leak / sensitive patterns, then the allowlist)."""
    name = snake_name(key)
    if name in DENYLISTED_NAMES or any(name.startswith(p) for p in _DENYLIST_PREFIXES):
        return [f"{where}:denylisted-field:{key}"]
    for pattern in FUTURE_LEAKING_PATTERNS:
        if pattern.search(name):
            return [f"{where}:future-leaking-field:{key}"]
    for pattern in SENSITIVE_NAME_PATTERNS:
        if pattern.search(name):
            return [f"{where}:sensitive-field:{key}"]
    if key not in allowlist:
        return [f"{where}:unknown-field:{key}"]
    return []


def latency_bucket(latency_ms: int | float | None) -> int:
    if latency_ms is None:
        return LATENCY_UNKNOWN
    try:
        seconds = float(latency_ms) / 1000.0
    except (TypeError, ValueError):
        return LATENCY_UNKNOWN
    if math.isnan(seconds) or seconds < 0:
        return LATENCY_UNKNOWN
    bucket = 0
    for i, floor in enumerate(LATENCY_BUCKET_FLOORS_S):
        if seconds >= floor:
            bucket = i
    return bucket


def hints_capped(hints_used: int | float | None) -> int:
    if hints_used is None:
        return HINTS_UNKNOWN
    try:
        n = int(hints_used)
    except (TypeError, ValueError):
        return HINTS_UNKNOWN
    return HINTS_UNKNOWN if n < 0 else min(n, HINTS_CAP)


def difficulty_enum(difficulty: str | None) -> int:
    if not isinstance(difficulty, str):
        return DIFFICULTY_UNKNOWN
    return DIFFICULTY_ENUM.get(difficulty.strip().lower(), DIFFICULTY_UNKNOWN)


def time_bucket(t_rel_day: int | float | None) -> int:
    if t_rel_day is None:
        return TIME_UNKNOWN
    try:
        day = float(t_rel_day)
    except (TypeError, ValueError):
        return TIME_UNKNOWN
    if math.isnan(day) or day < 0:
        return TIME_UNKNOWN
    bucket = 0
    for i, floor in enumerate(TIME_BUCKET_FLOORS_DAYS):
        if day >= floor:
            bucket = i
    return bucket


def response_category(correct: bool, supported: bool) -> int:
    return (2 if correct else 0) + (1 if supported else 0)


# ── Events and sequences ─────────────────────────────────────────────


@dataclass(frozen=True)
class KtEvent:
    """One minimized observation. Every field is a closed category or a
    bool; nothing here identifies a learner or a moment in time."""

    skill_id: str
    correct: bool
    supported: bool
    hints_capped: int
    latency_bucket: int
    difficulty_enum: int
    t_rel_day: int | None
    seq_index: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "skillId": self.skill_id,
            "correct": self.correct,
            "supported": self.supported,
            "hintsCapped": self.hints_capped,
            "latencyBucket": self.latency_bucket,
            "difficultyEnum": self.difficulty_enum,
            "tRelDay": self.t_rel_day,
            "seqIndex": self.seq_index,
        }

    @property
    def time_bucket(self) -> int:
        return time_bucket(self.t_rel_day)

    @property
    def response(self) -> int:
        return response_category(self.correct, self.supported)


def _bool_field(raw: Mapping[str, Any], key: str, where: str, issues: list[str]) -> bool:
    value = raw.get(key)
    if not isinstance(value, bool):
        issues.append(f"{where}:missing-or-non-boolean:{key}")
        return False
    return value


def event_from_raw(raw: Mapping[str, Any], *, where: str, seq_index: int | None = None) -> KtEvent:
    """A :class:`KtEvent` from a released record event, or refusal. Unknown,
    denylisted, future-leaking and sensitive keys refuse; ``skillId``,
    ``correct`` and ``supported`` are mandatory (a missing support flag is
    never assumed to mean independent); everything else has an explicit
    ``unknown`` category."""
    issues: list[str] = []
    if not isinstance(raw, Mapping):
        raise FeatureVocabularyRefused([f"{where}:event-not-an-object"])
    for key in raw:
        issues.extend(key_issues(str(key), EVENT_KEY_ALLOWLIST, where))
    skill_id = raw.get("skillId")
    if not isinstance(skill_id, str) or not _SKILL_ID_RE.match(skill_id):
        issues.append(f"{where}:invalid-skill-id")
        skill_id = ""
    correct = _bool_field(raw, "correct", where, issues)
    supported = _bool_field(raw, "supported", where, issues)
    if "latencyBucket" in raw:
        lb = raw.get("latencyBucket")
        if not isinstance(lb, int) or isinstance(lb, bool) or not 0 <= lb <= LATENCY_UNKNOWN:
            issues.append(f"{where}:invalid-latency-bucket")
            lb = LATENCY_UNKNOWN
    else:
        lb = latency_bucket(raw.get("latencyMs"))
    if "hintsCapped" in raw:
        hc = raw.get("hintsCapped")
        if not isinstance(hc, int) or isinstance(hc, bool) or not 0 <= hc <= HINTS_UNKNOWN:
            issues.append(f"{where}:invalid-hints-capped")
            hc = HINTS_UNKNOWN
    else:
        hc = hints_capped(raw.get("hintsUsed"))
    if "difficultyEnum" in raw:
        de = raw.get("difficultyEnum")
        if not isinstance(de, int) or isinstance(de, bool) or not 0 <= de <= DIFFICULTY_UNKNOWN:
            issues.append(f"{where}:invalid-difficulty-enum")
            de = DIFFICULTY_UNKNOWN
    else:
        de = difficulty_enum(raw.get("difficulty"))
    t_rel = raw.get("tRelDay")
    if t_rel is not None and (isinstance(t_rel, bool) or not isinstance(t_rel, int) or t_rel < 0):
        issues.append(f"{where}:invalid-t-rel-day")
        t_rel = None
    idx = raw.get("seqIndex", seq_index)
    if isinstance(idx, bool) or not isinstance(idx, int) or idx < 0:
        issues.append(f"{where}:invalid-seq-index")
        idx = -1
    if issues:
        raise FeatureVocabularyRefused(issues)
    return KtEvent(
        skill_id=str(skill_id),
        correct=correct,
        supported=supported,
        hints_capped=int(hc),
        latency_bucket=int(lb),
        difficulty_enum=int(de),
        t_rel_day=t_rel,
        seq_index=int(idx),
    )


@dataclass(frozen=True)
class KtSequence:
    """One (learner surrogate, subject) sequence with its partition keys.
    ``anchor_day`` is the day number of the sequence's first observation —
    used by the temporal split ONLY, never by a window."""

    record_id: str
    learner_surrogate: str
    tenant_surrogate: str
    subject: str
    grade_band: str
    skill_graph_version: str
    events: tuple[KtEvent, ...]
    anchor_day: int | None = None
    data_origin: str = "synthetic"
    release_split: str = ""

    def issues(self) -> list[str]:
        out: list[str] = []
        where = f"sequence:{self.record_id or '?'}"
        for name in ("record_id", "learner_surrogate", "tenant_surrogate", "subject"):
            if not str(getattr(self, name) or "").strip():
                out.append(f"{where}:missing:{name}")
        if not _VERSION_RE.match(self.skill_graph_version or ""):
            out.append(f"{where}:invalid-skill-graph-version")
        if not self.events:
            out.append(f"{where}:no-events")
        last_idx = -1
        last_day = -1
        for ev in self.events:
            if ev.seq_index <= last_idx:
                out.append(f"{where}:seq-index-not-strictly-increasing:{ev.seq_index}")
            last_idx = ev.seq_index
            if ev.t_rel_day is not None:
                if ev.t_rel_day < last_day:
                    out.append(f"{where}:t-rel-day-decreasing:{ev.seq_index}")
                last_day = ev.t_rel_day
        if len(self.events) > MAX_SEQUENCE_LEN:
            out.append(f"{where}:longer-than-{MAX_SEQUENCE_LEN}")
        return out

    def event_day(self, event: KtEvent) -> int | None:
        if self.anchor_day is None or event.t_rel_day is None:
            return None
        return self.anchor_day + event.t_rel_day

    def truncated_before_day(self, day: int) -> KtSequence:
        """The sequence with every event on or after ``day`` REMOVED (a
        train sequence never contains a future observation)."""
        kept = tuple(ev for ev in self.events if (d := self.event_day(ev)) is not None and d < day)
        return KtSequence(
            record_id=self.record_id,
            learner_surrogate=self.learner_surrogate,
            tenant_surrogate=self.tenant_surrogate,
            subject=self.subject,
            grade_band=self.grade_band,
            skill_graph_version=self.skill_graph_version,
            events=kept,
            anchor_day=self.anchor_day,
            data_origin=self.data_origin,
            release_split=self.release_split,
        )

    def capped(self, max_len: int = MAX_SEQUENCE_LEN) -> KtSequence:
        """Keep the MOST RECENT ``max_len`` observations (contract §3.5)."""
        if len(self.events) <= max_len:
            return self
        return KtSequence(
            record_id=self.record_id,
            learner_surrogate=self.learner_surrogate,
            tenant_surrogate=self.tenant_surrogate,
            subject=self.subject,
            grade_band=self.grade_band,
            skill_graph_version=self.skill_graph_version,
            events=self.events[-max_len:],
            anchor_day=self.anchor_day,
            data_origin=self.data_origin,
            release_split=self.release_split,
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "recordId": self.record_id,
            "learnerSurrogate": self.learner_surrogate,
            "tenantSurrogate": self.tenant_surrogate,
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "skillGraphVersion": self.skill_graph_version,
            "anchorDay": self.anchor_day,
            "dataOrigin": self.data_origin,
            "releaseSplit": self.release_split,
            "events": [e.to_dict() for e in self.events],
        }


def events_from_content(content: Mapping[str, Any], *, where: str) -> tuple[KtEvent, ...]:
    """The events of a released record's ``content``, validated in order."""
    issues: list[str] = []
    for key in content:
        issues.extend(key_issues(str(key), CONTENT_KEY_ALLOWLIST, where))
    raw_events = content.get("events")
    if not isinstance(raw_events, list) or not raw_events:
        issues.append(f"{where}:events-missing-or-empty")
        raise FeatureVocabularyRefused(issues)
    events: list[KtEvent] = []
    for i, raw in enumerate(raw_events):
        try:
            events.append(event_from_raw(raw, where=f"{where}:event[{i}]", seq_index=i))
        except FeatureVocabularyRefused as exc:
            issues.extend(exc.issues)
    if issues:
        raise FeatureVocabularyRefused(issues)
    return tuple(events)


# ── Skill vocabulary (pinned to a skill-graph version) ───────────────


@dataclass(frozen=True)
class SkillVocabulary:
    skill_graph_version: str
    skills: tuple[str, ...]

    def __post_init__(self) -> None:
        if len(set(self.skills)) != len(self.skills):
            raise FeatureVocabularyRefused(["skill-vocabulary-has-duplicates"])

    @property
    def size(self) -> int:
        return len(self.skills) + 1  # + PAD

    def index(self, skill_id: str) -> int:
        try:
            return self.skills.index(skill_id) + 1
        except ValueError:
            raise FeatureVocabularyRefused([f"skill-not-in-vocabulary:{skill_id}"]) from None

    def contains(self, skill_id: str) -> bool:
        return skill_id in self.skills

    def to_dict(self) -> dict[str, Any]:
        return {
            "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
            "skillGraphVersion": self.skill_graph_version,
            "skills": list(self.skills),
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> SkillVocabulary:
        return cls(
            skill_graph_version=str(raw.get("skillGraphVersion", "")),
            skills=tuple(str(s) for s in raw.get("skills") or ()),
        )

    @classmethod
    def from_sequences(cls, sequences: Iterable[KtSequence]) -> SkillVocabulary:
        versions: set[str] = set()
        skills: set[str] = set()
        for seq in sequences:
            versions.add(seq.skill_graph_version)
            skills.update(e.skill_id for e in seq.events)
        if len(versions) != 1:
            raise FeatureVocabularyRefused(
                [f"skill-graph-version-not-unique:{sorted(versions) or 'none'}"]
            )
        return cls(skill_graph_version=versions.pop(), skills=tuple(sorted(skills)))


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def feature_vocabulary_digest() -> str:
    """Content identity of THIS vocabulary (the receipt's ``tokenizer``
    digest): a change to any floor, cap, enum or list changes it."""
    return digest_of(
        {
            "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
            "contractVersion": CONTRACT_VERSION,
            "eventKeyAllowlist": sorted(EVENT_KEY_ALLOWLIST),
            "contentKeyAllowlist": sorted(CONTENT_KEY_ALLOWLIST),
            "partitionKeys": list(PARTITION_KEYS),
            "denylistedNames": sorted(DENYLISTED_NAMES),
            "denylistPrefixes": list(_DENYLIST_PREFIXES),
            "futureLeakingPatterns": [p.pattern for p in FUTURE_LEAKING_PATTERNS],
            "sensitiveNamePatterns": [p.pattern for p in SENSITIVE_NAME_PATTERNS],
            "latencyFloorsS": list(LATENCY_BUCKET_FLOORS_S),
            "hintsCap": HINTS_CAP,
            "difficultyEnum": dict(DIFFICULTY_ENUM),
            "timeFloorsDays": list(TIME_BUCKET_FLOORS_DAYS),
            "maxSequenceLen": MAX_SEQUENCE_LEN,
        }
    )


# ── Windows ──────────────────────────────────────────────────────────


@dataclass(frozen=True)
class FeatureWindow:
    """The model input for one prediction: history strictly BEFORE the
    prediction index, the query skill and the query support flag. Its
    canonical form carries no identifier and no absolute time."""

    skill_graph_version: str
    history: tuple[KtEvent, ...]
    query_skill_id: str
    query_supported: bool
    prediction_index: int
    feature_schema_version: str = FEATURE_SCHEMA_VERSION

    def to_canonical(self) -> dict[str, Any]:
        return {
            "featureSchemaVersion": self.feature_schema_version,
            "skillGraphVersion": self.skill_graph_version,
            "predictionIndex": self.prediction_index,
            "query": {"skillId": self.query_skill_id, "supported": self.query_supported},
            "history": [e.to_dict() for e in self.history],
        }

    def window_hash(self) -> str:
        return digest_of(self.to_canonical())

    def issues(self, vocabulary: SkillVocabulary | None = None) -> list[str]:
        out: list[str] = []
        if self.feature_schema_version != FEATURE_SCHEMA_VERSION:
            out.append(f"feature-schema-version-mismatch:{self.feature_schema_version}")
        if len(self.history) > MAX_SEQUENCE_LEN:
            out.append(f"history-longer-than-{MAX_SEQUENCE_LEN}")
        if not _SKILL_ID_RE.match(self.query_skill_id or ""):
            out.append("invalid-query-skill-id")
        for ev in self.history:
            if ev.seq_index >= self.prediction_index:
                out.append(f"history-event-not-before-prediction:{ev.seq_index}")
        if vocabulary is not None:
            if vocabulary.skill_graph_version != self.skill_graph_version:
                out.append(
                    "stale-skill-graph-version:"
                    f"{self.skill_graph_version}!={vocabulary.skill_graph_version}"
                )
            if not vocabulary.contains(self.query_skill_id):
                out.append(f"skill-not-in-vocabulary:{self.query_skill_id}")
            out.extend(
                f"history-skill-not-in-vocabulary:{e.skill_id}"
                for e in self.history
                if not vocabulary.contains(e.skill_id)
            )
        return out

    @classmethod
    def from_canonical(cls, raw: Mapping[str, Any]) -> FeatureWindow:
        query = raw.get("query") or {}
        history = tuple(
            event_from_raw(e, where=f"window:history[{i}]")
            for i, e in enumerate(raw.get("history") or [])
        )
        return cls(
            skill_graph_version=str(raw.get("skillGraphVersion", "")),
            history=history,
            query_skill_id=str(query.get("skillId", "")),
            query_supported=bool(query.get("supported", False)),
            prediction_index=int(raw.get("predictionIndex", len(history))),
            feature_schema_version=str(raw.get("featureSchemaVersion", "")),
        )


@dataclass(frozen=True)
class LabeledWindow:
    window: FeatureWindow
    label: bool
    learner_surrogate: str
    tenant_surrogate: str
    subject: str
    grade_band: str
    #: Absolute day of the labeled observation (split bookkeeping only).
    day: int | None
    record_id: str = ""

    @property
    def history_len(self) -> int:
        return len(self.window.history)

    @property
    def skill_history_len(self) -> int:
        """Prior observations on the QUERY skill (the plan's "first n
        observations per learner-skill" cold-start cohort)."""
        return sum(1 for e in self.window.history if e.skill_id == self.window.query_skill_id)


def build_windows(
    sequence: KtSequence,
    *,
    max_len: int = MAX_SEQUENCE_LEN,
    label_from_day: int | None = None,
    label_before_day: int | None = None,
) -> list[LabeledWindow]:
    """Every (window, label) pair of ``sequence``. The label of observation
    *i* uses observations ``< i`` only (contract §3.5). ``label_from_day``
    keeps only labels on/after that day (eval after the cutoff);
    ``label_before_day`` keeps only labels before it (train before the
    gap)."""
    out: list[LabeledWindow] = []
    events = sequence.events
    for i, ev in enumerate(events):
        day = sequence.event_day(ev)
        if label_from_day is not None and (day is None or day < label_from_day):
            continue
        if label_before_day is not None and (day is None or day >= label_before_day):
            continue
        start = max(0, i - max_len)
        window = FeatureWindow(
            skill_graph_version=sequence.skill_graph_version,
            history=events[start:i],
            query_skill_id=ev.skill_id,
            query_supported=ev.supported,
            prediction_index=ev.seq_index,
        )
        out.append(
            LabeledWindow(
                window=window,
                label=ev.correct,
                learner_surrogate=sequence.learner_surrogate,
                tenant_surrogate=sequence.tenant_surrogate,
                subject=sequence.subject,
                grade_band=sequence.grade_band,
                day=day,
                record_id=sequence.record_id,
            )
        )
    return out


def window_for_next(
    sequence: KtSequence, skill_id: str, *, supported: bool = False
) -> FeatureWindow:
    """The window for estimating the NEXT observation on ``skill_id`` (the
    shadow query): the whole capped history, no label."""
    capped = sequence.capped()
    return FeatureWindow(
        skill_graph_version=sequence.skill_graph_version,
        history=capped.events,
        query_skill_id=skill_id,
        query_supported=supported,
        prediction_index=(capped.events[-1].seq_index + 1) if capped.events else 0,
    )


# ── Train-only statistics (normalisation, priors) ───────────────────


@dataclass
class TrainStats:
    """Per-skill base rates and counts fitted on the TRAIN split only.
    ``fitted_on`` records the split digest so a leak is visible."""

    global_rate: float = 0.5
    skill_rate: dict[str, float] = field(default_factory=dict)
    skill_count: dict[str, int] = field(default_factory=dict)
    independent_rate: dict[str, float] = field(default_factory=dict)
    fitted_on: str = ""
    smoothing: float = 1.0

    @classmethod
    def fit(cls, sequences: Iterable[KtSequence], *, fitted_on: str = "") -> TrainStats:
        correct: dict[str, int] = {}
        total: dict[str, int] = {}
        ind_correct: dict[str, int] = {}
        ind_total: dict[str, int] = {}
        all_correct = 0
        all_total = 0
        for seq in sequences:
            for ev in seq.events:
                total[ev.skill_id] = total.get(ev.skill_id, 0) + 1
                correct[ev.skill_id] = correct.get(ev.skill_id, 0) + (1 if ev.correct else 0)
                all_total += 1
                all_correct += 1 if ev.correct else 0
                if not ev.supported:
                    ind_total[ev.skill_id] = ind_total.get(ev.skill_id, 0) + 1
                    ind_correct[ev.skill_id] = ind_correct.get(ev.skill_id, 0) + (
                        1 if ev.correct else 0
                    )
        smoothing = 1.0
        global_rate = (all_correct + smoothing) / (all_total + 2 * smoothing)
        stats = cls(global_rate=global_rate, fitted_on=fitted_on, smoothing=smoothing)
        for skill, n in total.items():
            stats.skill_count[skill] = n
            stats.skill_rate[skill] = (correct[skill] + smoothing * global_rate) / (n + smoothing)
            n_ind = ind_total.get(skill, 0)
            stats.independent_rate[skill] = (
                ind_correct.get(skill, 0) + smoothing * global_rate
            ) / (n_ind + smoothing)
        return stats

    def prior(self, skill_id: str) -> float:
        return self.skill_rate.get(skill_id, self.global_rate)

    def independent_prior(self, skill_id: str) -> float:
        return self.independent_rate.get(skill_id, self.global_rate)

    def to_dict(self) -> dict[str, Any]:
        return {
            "globalRate": round(self.global_rate, 8),
            "skillRate": {k: round(v, 8) for k, v in sorted(self.skill_rate.items())},
            "skillCount": dict(sorted(self.skill_count.items())),
            "independentRate": {k: round(v, 8) for k, v in sorted(self.independent_rate.items())},
            "fittedOn": self.fitted_on,
            "smoothing": self.smoothing,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> TrainStats:
        return cls(
            global_rate=float(raw.get("globalRate", 0.5)),
            skill_rate={str(k): float(v) for k, v in (raw.get("skillRate") or {}).items()},
            skill_count={str(k): int(v) for k, v in (raw.get("skillCount") or {}).items()},
            independent_rate={
                str(k): float(v) for k, v in (raw.get("independentRate") or {}).items()
            },
            fitted_on=str(raw.get("fittedOn", "")),
            smoothing=float(raw.get("smoothing", 1.0)),
        )


def uncertainty_width(p: float, n_observations: int) -> float:
    """Heuristic credible width — the SAME binomial approximation the
    mastery owner reports (``2·sqrt(p(1-p)/(n+1))``): it widens as the
    history shortens. Not a posterior; labelled as such everywhere."""
    p = min(1.0 - 1e-6, max(1e-6, p))
    return round(2.0 * math.sqrt(p * (1.0 - p) / (max(0, n_observations) + 1)), 6)
