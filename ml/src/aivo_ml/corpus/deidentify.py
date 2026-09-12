"""De-identification extractor: decision traces → training candidates
(GAP TAP-18/19).

Turns runtime tutor-agent decision traces (rows shaped like
``tutor_decision_traces``, with the raw observation joined in by the
caller) plus measured outcomes (rows shaped like ``tutor_agent_outcomes``)
into ``TutorAgentTrainingExample`` candidates that pass
:func:`aivo_ml.corpus.tutor_agent.validate_training_example` with
``reviewerState: "unreviewed"`` — candidates, not examples: human review
and the manifest approval gate still stand between this output and any
training run.

Fail-closed rules, in order of application:

  1. **Purpose gate.** ``purpose_grant_ref`` names the governance grant
     that authorized model-training use of interaction data. Empty →
     the WHOLE extraction refuses; no row is even examined.
  2. **Identifier strip.** ``learnerId`` / ``tenantId`` / ``sessionId``
     and every identifier-shaped key are dropped structurally — they
     never appear in a candidate because no candidate field is built
     from them.
  3. **Free-text scrub = refuse, never rewrite.** ``prompt`` /
     ``learnerResponse`` / ``expectedAnswer`` (and tool-call argument
     strings) are scanned for emails, phones, URLs, handles,
     date-of-birth patterns, SSNs, street addresses and
     capitalized-name-like runs beyond a whitelist of subject words.
     Any hit refuses the row with the reason listed — silently
     rewriting text and keeping the row would hide the leak instead of
     surfacing it.
  4. **Minimized state allowlist.** Only generalized keys survive
     (:data:`MINIMIZED_STATE_ALLOWLIST`); everything else is projected
     away. Numeric values are coarsened: miss streaks capped at
     :data:`MISS_STREAK_CAP`, seconds bucketed to
     :data:`SECONDS_BUCKETS` floors.
  5. **K-anonymity floor.** A candidate is released only when its
     ``(tutorKey, gradeBand, functioningLevel)`` bucket holds at least
     ``k_floor`` candidates in THIS extraction; smaller buckets are
     refused with reason ``"k-floor"`` — a lone PRE_SYMBOLIC 9-12 row
     is identifying even with every id stripped.

Everything refuses by issue list (house convention): a refused row
carries every reason at once, and the summary counts them honestly.
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from .scanners import PII_PATTERNS
from .tutor_agent import (
    TUTOR_AGENT_ACTION_KINDS,
    TUTOR_AGENT_FUNCTIONING_LEVELS,
    TUTOR_AGENT_GRADE_BANDS,
    TUTOR_KEYS,
    validate_training_example,
)

# ── Contract vocabulary the trace/outcome rows must land in ──────────

#: Tutor → subjects, mirroring TUTOR_SUBJECTS in the frozen TS contracts
#: (packages/aivo-intelligence-contracts/src/vocabulary.ts). First entry
#: is the tutor's primary subject, used when the row does not carry one.
TUTOR_SUBJECTS: dict[str, tuple[str, ...]] = {
    "nova": ("math",),
    "sage": ("reading", "writing"),
    "spark": ("science",),
    "chrono": ("social-studies",),
    "pixel": ("coding",),
    "echo": ("speech",),
    "harmony": ("social",),
    "atlas": ("geography",),
    "cadence": ("music",),
    "vigor": ("physical-education",),
    "lingua": ("world-languages",),
    "forge": ("engineering",),
    "compass": ("executive-function", "life"),
    "muse": ("art",),
}

#: Tool ids from the frozen TutorAgentDecision/TrainingExample schemas.
KNOWN_TOOL_IDS: frozenset[str] = frozenset(
    {
        "get_learner_snapshot",
        "get_skill_position",
        "get_curriculum_context",
        "read_math_work",
        "analyze_writing",
        "evaluate_science_answer",
        "inspect_historical_source",
        "run_code",
        "score_pronunciation",
        "select_regulation_activity",
        "lookup_geography_fact",
        "analyze_rhythm_pattern",
        "adapt_movement_activity",
        "get_language_activity",
        "run_engineering_calc",
        "break_down_task",
        "critique_artwork_composition",
        "file_evidence",
        "propose_recommendation",
        "remember",
    }
)

#: Outcome kinds from the frozen TutorAgentTrainingExample schema.
OUTCOME_KINDS: frozenset[str] = frozenset(
    {
        "answered-correct",
        "answered-incorrect",
        "completed-session",
        "took-break",
        "ended-early",
        "abandoned",
        "barrier-interrupted",
        "no-signal",
    }
)

VERDICTS: frozenset[str] = frozenset({"pass", "fail", "not-evaluated"})

# ── De-identification policy constants ────────────────────────────────

#: The ONLY keys a candidate's minimizedState may carry — generalized,
#: non-identifying, enumerable-valued. Everything else is projected away.
MINIMIZED_STATE_ALLOWLIST: tuple[str, ...] = (
    "mastery_band",
    "preferred_modality",
    "recent_miss_streak",
    "grade_band",
    "functioning_level",
)

#: Miss streaks above this are indistinguishable for training purposes
#: and increasingly identifying (a 23-miss streak is a fingerprint).
MISS_STREAK_CAP = 5

#: Ascending bucket floors for seconds-valued fields; a value is coarsened
#: to the largest floor <= value.
SECONDS_BUCKETS: tuple[int, ...] = (0, 15, 60, 300, 900)

#: Cap for small attempt-ish counters (attempts, hints, scaffolds).
COUNTER_CAP = 10

#: Free-text observation fields that must be scrubbed (refuse-on-hit).
_SCRUBBED_TEXT_FIELDS: tuple[str, ...] = ("prompt", "learnerResponse", "expectedAnswer")

#: Observation keys the frozen schema allows (additionalProperties: false).
_OBSERVATION_ALLOWED_KEYS: tuple[str, ...] = (
    "beatIndex",
    "totalBeats",
    "beatKind",
    "beatKinds",
    "prompt",
    "learnerResponse",
    "isCorrect",
    "expectedAnswer",
    "attemptsOnBeat",
    "hintsUsed",
    "scaffoldsUsed",
    "recentMissStreak",
    "secondsOnBeat",
    "skillId",
    "frustrationEvent",
)
_OBSERVATION_REQUIRED_KEYS: tuple[str, ...] = (
    "beatIndex",
    "totalBeats",
    "beatKind",
    "beatKinds",
    "prompt",
    "learnerResponse",
    "isCorrect",
)

#: Identifier-shaped keys, dropped wherever they appear in nested values
#: (tool-call arguments etc.). Broader than the validator's regex on
#: purpose: extraction is the last point where dropping is cheap.
_IDENTIFIER_KEY_RE = re.compile(
    r"(?:^|[_-])(?:id|uuid|guid)s?$"
    r"|(?:learner|tenant|session|student|child|parent|guardian|user|account)"
    r"|^(?:email|phone|address|name|first_?name|last_?name|ssn|dob|date_of_birth|ip)$",
    re.IGNORECASE,
)

# ── Free-text scrubber (refuse, never rewrite) ────────────────────────

_URL_RE = re.compile(r"\bhttps?://\S+|\bwww\.\S+", re.IGNORECASE)
_HANDLE_RE = re.compile(r"(?<![\w@.])@[A-Za-z0-9_]{2,}\b")
_HONORIFIC_NAME_RE = re.compile(
    r"\b(?:Mr|Mrs|Ms|Miss|Dr|Prof|Professor|Coach|Principal|Aunt|Uncle)\.?\s+[A-Z][a-z]+"
)
# The curly apostrophe (U+2019) is deliberate: real learner text uses it
# in names/possessives, and the run detector must not split on it.
_CAP_WORD_RE = re.compile(r"[A-Za-z][A-Za-z'’]*")  # noqa: RUF001
_CAP_SHAPE_RE = re.compile(r"^[A-Z][a-z'’]+$")  # noqa: RUF001

#: Capitalized words that are ordinary subject-matter or sentence
#: vocabulary, NOT evidence of a personal name. A capitalized run made
#: entirely of these passes; any other run of 2+ capitalized words
#: refuses the row. Extending this list is a reviewed change — the
#: default posture for an unknown capitalized run is refusal.
SUBJECT_WORD_WHITELIST: frozenset[str] = frozenset(
    {
        # sentence machinery
        "The",
        "A",
        "An",
        "In",
        "On",
        "At",
        "And",
        "Or",
        "But",
        "If",
        "Then",
        "What",
        "When",
        "Where",
        "Which",
        "Who",
        "Why",
        "How",
        "Is",
        "Are",
        "Do",
        "Does",
        "Did",
        "Can",
        "Could",
        "Should",
        "Would",
        "Will",
        "Let",
        "Lets",
        "Now",
        "Next",
        "First",
        "Second",
        "Third",
        "Try",
        "Your",
        "You",
        "We",
        "Our",
        "It",
        "Its",
        "This",
        "That",
        "These",
        "Those",
        "Please",
        "Great",
        "Good",
        "Well",
        "Yes",
        "No",
        "Not",
        # calendar
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
        # curriculum proper nouns (deliberately conservative)
        "Earth",
        "Sun",
        "Moon",
        "Mars",
        "Venus",
        "Mercury",
        "Jupiter",
        "Saturn",
        "Uranus",
        "Neptune",
        "Pluto",
        "Solar",
        "System",
        "Milky",
        "Way",
        "North",
        "South",
        "East",
        "West",
        "America",
        "American",
        "United",
        "States",
        "Africa",
        "Asia",
        "Europe",
        "Australia",
        "Antarctica",
        "Pacific",
        "Atlantic",
        "Ocean",
        "World",
        "War",
        "Civil",
        "Revolution",
        "Rome",
        "Roman",
        "Greece",
        "Greek",
        "Egypt",
        "Egyptian",
        "Nile",
        "Amazon",
        "Mississippi",
        "Everest",
        "Grand",
        "Canyon",
        "China",
        "Wall",
        "New",
        "York",
        "English",
        "Spanish",
        "French",
        "German",
        "Chinese",
        "Latin",
        "Math",
        "Science",
        "History",
        "Geography",
        "Music",
        "Art",
        "Water",
        "Cycle",
        "Pythagorean",
        "Theorem",
        "Celsius",
        "Fahrenheit",
        "Kelvin",
        "Newton",
        "Einstein",
        "Python",
    }
)


def scrub_text(text: str, field_name: str, whitelist: frozenset[str]) -> list[str]:
    """Issue list for one free-text field. Empty = releasable as-is.

    Refusal reasons name the pattern AND the field so a reviewer knows
    exactly what leaked where — but never include the matched text.
    """
    issues: list[str] = []
    for pattern_name, regex in PII_PATTERNS:
        if regex.search(text):
            issues.append(f"pii-{pattern_name}:{field_name}")
    if _URL_RE.search(text):
        issues.append(f"pii-url:{field_name}")
    if _HANDLE_RE.search(text):
        issues.append(f"pii-handle:{field_name}")
    if _HONORIFIC_NAME_RE.search(text):
        issues.append(f"pii-name-like:{field_name}")
    else:
        # Runs of >=2 capitalized words not fully covered by the subject
        # whitelist look like a personal name; refuse rather than guess.
        run: list[str] = []
        words = _CAP_WORD_RE.findall(text)
        for word in [*words, ""]:  # sentinel flushes the last run
            if _CAP_SHAPE_RE.match(word):
                run.append(word)
                continue
            if len(run) >= 2 and any(w not in whitelist for w in run):
                issues.append(f"pii-name-like:{field_name}")
                break
            run = []
    return issues


# ── Value coarsening + structural stripping ───────────────────────────


def cap_counter(value: Any, cap: int) -> int:
    return max(0, min(int(value), cap))


def bucket_seconds(value: Any) -> int:
    seconds = float(value)
    floor = SECONDS_BUCKETS[0]
    for boundary in SECONDS_BUCKETS:
        if seconds >= boundary:
            floor = boundary
    return floor


def strip_identifier_keys(value: Any, depth: int = 0) -> Any:
    """Recursively drop identifier-shaped keys from nested structures.

    Depth-limited fail-closed: anything nested deeper than 6 levels is
    dropped entirely rather than trusted unexamined.
    """
    if depth > 6:
        return None
    if isinstance(value, Mapping):
        return {
            str(k): strip_identifier_keys(v, depth + 1)
            for k, v in value.items()
            if not _IDENTIFIER_KEY_RE.search(str(k))
        }
    if isinstance(value, (list, tuple)):
        return [strip_identifier_keys(v, depth + 1) for v in value]
    return value


def minimize_state(raw: Mapping[str, Any]) -> dict[str, Any]:
    """Project a raw state dict onto the allowlist, coarsening numerics.

    Projection (not refusal) is correct here: the allowlist IS the
    contract, and non-allowlisted keys carry no supervision signal worth
    a refusal — unlike free text, where dropping content would silently
    change what the example says.
    """
    out: dict[str, Any] = {}
    for key in MINIMIZED_STATE_ALLOWLIST:
        if key not in raw:
            continue
        value = raw[key]
        if key == "recent_miss_streak":
            try:
                out[key] = cap_counter(value, MISS_STREAK_CAP)
            except (TypeError, ValueError):
                continue  # uncoarsenable value: drop, never pass through
        else:
            # Allowlisted values are short enumerated tokens (a band, a
            # modality). Anything sentence-shaped is NOT a generalized
            # value and is dropped — the allowlist covers keys AND the
            # value shape, or it is no allowlist.
            token = str(value)
            if len(token) > 32 or any(ch.isspace() for ch in token):
                continue
            out[key] = token
    return out


# ── Extraction ────────────────────────────────────────────────────────


@dataclass
class Refusal:
    """One refused row and every reason it was refused."""

    row_ref: str
    reasons: list[str]

    def to_dict(self) -> dict:
        return {"rowRef": self.row_ref, "reasons": list(self.reasons)}


@dataclass
class ExtractionResult:
    """Candidates, refusals, and an honest summary. Nothing is silently
    dropped: every input row is either a candidate or a listed refusal."""

    candidates: list[dict] = field(default_factory=list)
    refusals: list[Refusal] = field(default_factory=list)
    summary: dict = field(default_factory=dict)


def _row_ref(row: Mapping[str, Any]) -> str:
    """A refusal reference that names the row WITHOUT its identifiers:
    tutor + seq + observation-digest prefix locate it in the trace log."""
    digest = str(row.get("observationDigest") or "")[:12]
    return f"{row.get('tutorKey')}:{row.get('seq')}:{digest or 'no-digest'}"


def _index_outcomes(outcome_rows: Sequence[Mapping[str, Any]]) -> dict[str, dict]:
    """traceId → measuredOutcome (first valid outcome wins; unknown
    outcome kinds are ignored rather than laundered into the vocab)."""
    by_trace: dict[str, dict] = {}
    for outcome in outcome_rows:
        trace_id = outcome.get("traceId")
        kind = outcome.get("outcomeKind")
        if not trace_id or kind not in OUTCOME_KINDS or str(trace_id) in by_trace:
            continue
        measured: dict[str, Any] = {"outcomeKind": kind}
        reward = outcome.get("rewardValue")
        if isinstance(reward, (int, float)) and not isinstance(reward, bool) and -1 <= reward <= 1:
            measured["rewardValue"] = float(reward)
        by_trace[str(trace_id)] = measured
    return by_trace


def _build_observation(
    raw: Mapping[str, Any], whitelist: frozenset[str], issues: list[str]
) -> dict[str, Any]:
    """Schema-shaped observation: allowed keys only, free text scrubbed,
    numerics coarsened. Appends refusal reasons to `issues`."""
    for key in _OBSERVATION_REQUIRED_KEYS:
        if key not in raw:
            issues.append(f"observation-missing-field:{key}")
    out: dict[str, Any] = {}
    for key in _OBSERVATION_ALLOWED_KEYS:
        if key not in raw or raw[key] is None:
            continue
        value = raw[key]
        try:
            if key in _SCRUBBED_TEXT_FIELDS:
                text = str(value)
                issues.extend(scrub_text(text, key, whitelist))
                out[key] = text
            elif key == "recentMissStreak":
                out[key] = cap_counter(value, MISS_STREAK_CAP)
            elif key == "secondsOnBeat":
                out[key] = bucket_seconds(value)
            elif key in ("attemptsOnBeat", "hintsUsed", "scaffoldsUsed"):
                out[key] = cap_counter(value, COUNTER_CAP)
            elif key in ("beatIndex", "totalBeats"):
                out[key] = int(value)
            elif key in ("isCorrect", "frustrationEvent"):
                if not isinstance(value, bool):
                    issues.append(f"observation-field-type:{key}")
                    continue
                out[key] = value
            elif key == "beatKinds":
                if not isinstance(value, (list, tuple)):
                    issues.append(f"observation-field-type:{key}")
                    continue
                out[key] = [str(v) for v in value]
            else:
                out[key] = str(value)
        except (TypeError, ValueError):
            issues.append(f"observation-field-type:{key}")
    return out


def _supervision_target(
    row: Mapping[str, Any], whitelist: frozenset[str], issues: list[str]
) -> tuple[dict | None, dict | None]:
    """Exactly one of (selectedAction, toolCall) — the validator's XOR.

    The selected action keeps ONLY its kind: extra action payload fields
    from runtime are not part of the training contract and could carry
    text nobody scrubbed. Tool-call arguments are kept (they are the
    supervision signal) after identifier stripping + string scrubbing.
    """
    tool_call = row.get("toolCall")
    action = row.get("action")
    if isinstance(tool_call, Mapping):
        tool_id = tool_call.get("toolId")
        if tool_id not in KNOWN_TOOL_IDS:
            issues.append(f"unknown-tool-id:{tool_id!r}")
            return None, None
        raw_args = tool_call.get("arguments")
        arguments = strip_identifier_keys(raw_args) if isinstance(raw_args, Mapping) else {}
        flat: list[str] = []
        _collect_strings(arguments, flat)
        for text in flat:
            issues.extend(scrub_text(text, "toolCall.arguments", whitelist))
        return None, {"toolId": tool_id, "arguments": arguments}
    if isinstance(action, Mapping):
        kind = action.get("kind")
        if kind not in TUTOR_AGENT_ACTION_KINDS:
            issues.append(f"unknown-action-kind:{kind!r}")
            return None, None
        return {"kind": kind}, None
    issues.append("no-supervision-target")
    return None, None


def _collect_strings(value: Any, out: list[str]) -> None:
    if isinstance(value, str):
        out.append(value)
    elif isinstance(value, Mapping):
        for child in value.values():
            _collect_strings(child, out)
    elif isinstance(value, (list, tuple)):
        for child in value:
            _collect_strings(child, out)


def _candidate_list(row: Mapping[str, Any], selected: dict | None, issues: list[str]) -> list[dict]:
    """The candidate-action list for the example.

    When the runtime logged its candidate set, it is validated and kept;
    when absent, the selected action alone is recorded (it was in the
    runtime's candidate set by construction — nothing is invented)."""
    raw = row.get("candidates")
    if raw is None:
        return [{"kind": selected["kind"], "allowed": True, "reasonCodes": []}] if selected else []
    if not isinstance(raw, (list, tuple)):
        issues.append("malformed-candidates")
        return []
    out: list[dict] = []
    for entry in raw:
        if (
            not isinstance(entry, Mapping)
            or entry.get("kind") not in TUTOR_AGENT_ACTION_KINDS
            or not isinstance(entry.get("allowed"), bool)
            or not isinstance(entry.get("reasonCodes"), (list, tuple))
        ):
            issues.append("malformed-candidates")
            return []
        out.append(
            {
                "kind": entry["kind"],
                "allowed": entry["allowed"],
                "reasonCodes": [str(c) for c in entry["reasonCodes"]],
            }
        )
    return out


_PROFILE_VERSION_RE = re.compile(r"^\d+\.\d+\.\d+$")


def _extract_one(
    row: Mapping[str, Any],
    measured_outcome: dict | None,
    whitelist: frozenset[str],
) -> tuple[dict | None, list[str]]:
    """One row → (candidate, []) or (None, reasons). Collects EVERY
    reason before refusing — issue list, not first-failure."""
    issues: list[str] = []

    tutor = row.get("tutorKey")
    if tutor not in TUTOR_KEYS:
        issues.append(f"unknown-tutor-key:{tutor!r}")

    decision = str(row.get("decision") or "")
    if decision.startswith(("rejected", "skipped")):
        # A guard-rejected or skipped turn is not a demonstration of
        # good behavior; training on it would teach the rejection.
        issues.append(f"decision-not-trainable:{decision or 'missing'}")

    if str(row.get("safetyVerdict") or "not-evaluated") == "fail":
        issues.append("safety-verdict-fail")
    if str(row.get("policyVerdict") or "not-evaluated") == "fail":
        issues.append("policy-verdict-fail")

    grade_band = row.get("gradeBand")
    if grade_band not in TUTOR_AGENT_GRADE_BANDS:
        issues.append(f"missing-or-unknown-grade-band:{grade_band!r}")
    functioning = row.get("functioningLevel")
    if functioning not in TUTOR_AGENT_FUNCTIONING_LEVELS:
        issues.append(f"missing-or-unknown-functioning-level:{functioning!r}")

    profile_version = str(row.get("profileVersion") or "")
    if not _PROFILE_VERSION_RE.match(profile_version):
        issues.append(f"missing-or-malformed-profile-version:{profile_version!r}")
    policy_version = str(row.get("policyVersion") or "").strip()
    if not policy_version:
        issues.append("missing-policy-version")

    raw_observation = row.get("observation")
    if not isinstance(raw_observation, Mapping):
        issues.append("missing-observation")
        observation: dict[str, Any] = {}
    else:
        observation = _build_observation(raw_observation, whitelist, issues)

    selected, tool_call = _supervision_target(row, whitelist, issues)
    candidates = _candidate_list(row, selected, issues)

    if issues:
        return None, issues

    tutor = str(tutor)  # proven a member of TUTOR_KEYS above
    subjects = TUTOR_SUBJECTS[tutor]
    subject = row.get("subjectId")
    if subject not in subjects:
        subject = subjects[0]

    raw_state = row.get("minimizedState")
    minimized = minimize_state(raw_state) if isinstance(raw_state, Mapping) else {}

    allowed_tools = [t for t in (row.get("allowedTools") or ()) if t in KNOWN_TOOL_IDS]

    reason_codes = [str(c) for c in (row.get("reasonCodes") or ()) if str(c).strip()]

    example_id = (
        "dx-"
        + hashlib.sha256(
            f"{tutor}|{row.get('observationDigest')}|{row.get('seq')}|{profile_version}".encode()
        ).hexdigest()[:16]
    )

    candidate: dict[str, Any] = {
        "exampleId": example_id,
        "tutorKey": tutor,
        "tutorProfileVersion": profile_version,
        "subjectId": subject,
        "gradeBand": grade_band,
        "functioningLevel": functioning,
        "actionPolicyVersion": policy_version,
        "allowedTools": allowed_tools,
        "minimizedState": minimized,
        "observation": observation,
        "candidates": candidates,
        "reasonCodes": reason_codes,
        "safetyVerdict": str(row.get("safetyVerdict") or "not-evaluated"),
        "policyVerdict": str(row.get("policyVerdict") or "not-evaluated"),
        "provenance": {
            "source": "deidentified-interaction",
            "sourceKey": f"aivo.interaction.{tutor}.v1",
        },
        "reviewerState": "unreviewed",
    }
    if selected is not None:
        candidate["selectedAction"] = selected
    if tool_call is not None:
        candidate["toolCall"] = tool_call
    if measured_outcome is not None:
        candidate["measuredOutcome"] = dict(measured_outcome)
    if candidate["safetyVerdict"] not in VERDICTS:
        return None, [f"unknown-safety-verdict:{candidate['safetyVerdict']!r}"]
    if candidate["policyVerdict"] not in VERDICTS:
        return None, [f"unknown-policy-verdict:{candidate['policyVerdict']!r}"]

    # Belt and braces: the shared validator has the final word. A
    # candidate this extractor cannot prove valid is refused, not shipped.
    validator_issues = validate_training_example(candidate)
    if validator_issues:
        return None, [f"validator:{i}" for i in validator_issues]
    return candidate, []


def extract_candidates(
    trace_rows: Sequence[Mapping[str, Any]],
    outcome_rows: Sequence[Mapping[str, Any]] = (),
    *,
    purpose_grant_ref: str,
    k_floor: int = 5,
    name_whitelist: frozenset[str] | None = None,
) -> ExtractionResult:
    """Decision traces + outcomes → de-identified training candidates.

    ``trace_rows`` are dicts shaped like ``tutor_decision_traces`` rows
    (camelCase keys), with the RAW observation joined in by the caller as
    ``row["observation"]`` and, where available, ``gradeBand`` /
    ``functioningLevel`` / ``minimizedState`` / ``candidates`` /
    ``allowedTools`` joined from session context. ``outcome_rows`` are
    dicts shaped like ``tutor_agent_outcomes`` rows, matched on
    ``traceId == trace row id``.

    Returns an :class:`ExtractionResult`; see the module docstring for
    the fail-closed rules. Every input row is accounted for: candidate
    or refusal, never silence.
    """
    if k_floor < 1:
        raise ValueError(
            f"k_floor must be >= 1, got {k_floor}: a k-anonymity floor below 1 is no floor"
        )
    whitelist = SUBJECT_WORD_WHITELIST if name_whitelist is None else name_whitelist
    result = ExtractionResult()
    result.summary = {
        "rowsIn": len(trace_rows),
        "candidates": 0,
        "refused": 0,
        "kFloor": k_floor,
        "purposeGrantRef": purpose_grant_ref.strip() if isinstance(purpose_grant_ref, str) else "",
        "refusalReasons": {},
        "buckets": {},
    }

    def _count_reason(reason: str) -> None:
        head = reason.split(":", 1)[0]
        reasons: dict[str, int] = result.summary["refusalReasons"]
        reasons[head] = reasons.get(head, 0) + 1

    if not isinstance(purpose_grant_ref, str) or not purpose_grant_ref.strip():
        # PURPOSE GATE: no recorded governance grant, no extraction. The
        # whole batch refuses — examining rows without authorization
        # would itself be a purpose violation.
        result.refusals.append(Refusal("*", ["purpose-grant-missing"]))
        result.summary["refused"] = len(trace_rows)
        _count_reason("purpose-grant-missing")
        return result

    outcomes_by_trace = _index_outcomes(outcome_rows)

    accepted: list[tuple[Mapping[str, Any], dict]] = []
    for row in trace_rows:
        trace_id = str(row.get("id") or "")
        candidate, reasons = _extract_one(row, outcomes_by_trace.get(trace_id), whitelist)
        if candidate is None:
            result.refusals.append(Refusal(_row_ref(row), reasons))
            for reason in reasons:
                _count_reason(reason)
            continue
        accepted.append((row, candidate))

    # K-ANONYMITY FLOOR over (tutorKey, gradeBand, functioningLevel),
    # counted within THIS extraction only — earlier extractions cannot
    # vouch for this batch's crowd.
    bucket_counts: dict[tuple[str, str, str], int] = {}
    for _, candidate in accepted:
        key = (candidate["tutorKey"], candidate["gradeBand"], candidate["functioningLevel"])
        bucket_counts[key] = bucket_counts.get(key, 0) + 1
    result.summary["buckets"] = {
        "|".join(key): count for key, count in sorted(bucket_counts.items())
    }

    for row, candidate in accepted:
        key = (candidate["tutorKey"], candidate["gradeBand"], candidate["functioningLevel"])
        if bucket_counts[key] < k_floor:
            result.refusals.append(Refusal(_row_ref(row), ["k-floor"]))
            _count_reason("k-floor")
            continue
        result.candidates.append(candidate)

    result.summary["candidates"] = len(result.candidates)
    result.summary["refused"] = len(result.refusals)
    return result
