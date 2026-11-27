"""brain-svc command inbox — the ONE adjudicated write path into brain_states
for every non-owner (CC-08, migration 0252).

learning-svc (scaffold ladder + session mastery folds) and recommendation-svc
(human-approved effects) used to UPDATE brain_states directly. They now
enqueue typed commands through the transactional outbox; this module is the
owner side:

  * closed command vocabulary — anything else is ``rejected/UNKNOWN_COMMAND_TYPE``;
  * de-duplication on the idempotency key — a redelivery answers ``duplicate``
    with the stored verdict and never re-applies;
  * tenant revalidation against the learner's brain row — ``CROSS_TENANT_ID``;
  * monotonic ``brain_states.state_seq`` bumped on every applied command,
    with an optional optimistic ``expectedStateSeq`` pin (``STALE_STATE_SEQ``);
  * evidence folds (scaffold ladder, session mastery projection) are
    REPLAYED from an anchored ledger sorted by ``observed_at`` so duplicate
    and out-of-order deliveries converge to the same state, and every
    applied command records the baseline + after-state it produced so the
    projection is reproducible from the ledger alone;
  * precedence: when mastery-svc holds canonical per-skill rows for the
    subject, the session fold is ``superseded`` — the projection is derived
    from the canonical store, never from a session heuristic. The fold
    carries TWO subject keys: ``subjectKey`` is the projection key
    (``mastery_levels[<family key>]`` — ``math``, ``ela``, ``sel`` … the
    vocabulary the family dashboard reads) and ``canonicalSubjectKey`` is
    mastery-svc's ``learner_skill_mastery.subject`` (``math``, ``reading``,
    ``social`` …). Precedence is looked up under the canonical key and the
    projection is written under the projection key, so an ELA session is
    superseded by the canonical ``reading`` rows instead of never matching.
    The lookup runs in a SAVEPOINT so a failing SELECT (mastery-svc's table
    absent in a split topology) cannot poison the ``FOR UPDATE`` transaction
    — the fold still lands, with ``canonicalLookup: unavailable`` recorded;
  * evidence provenance: a mastery fold is accepted ONLY when its ``source``
    is server-verifiable (``server_verified`` — learning-svc re-graded the
    items against the answer keys it served; ``lesson_shell`` — the shell's
    server-graded steps). Client-claimed correctness (legacy body counts,
    advisory ``correct`` flags on items without a key, the beat-progress
    cursor) never reaches this fold: the producer refuses to enqueue it and
    the owner refuses it again here (``INVALID_PAYLOAD``);
  * human-approved recommendation effects arrive as DELTAS (``effects[]``:
    ``list_add`` / ``list_remove`` / ``merge`` / ``mastery_nudge``) that the
    owner folds onto the row AS IT IS when the command lands — never as a
    full-column replacement computed against a row the producer read
    earlier — so two effects approved before either is delivered cannot
    lose each other's change, and a mastery nudge is bounded (±0.1 on the
    fraction scale) and applied in the scale each stored leaf uses;
  * an ENROLLED-grade change (identity-svc, ``brain.enrolled_grade.set``)
    moves ``curriculum_alignment.grade_band`` and nothing else: the
    delivery level, mastery, scaffold ladder and every other alignment key
    are untouched (a grade change is never an ability signal). The latest
    observed change wins — an older change arriving late is ``superseded``
    with no write — and a learner without a brain row yet is a recorded
    ``superseded`` no-op, because brain creation copies the learner row's
    alignment, which identity-svc already updated in the same transaction.

The pure folds are exact ports of the learning-svc TypeScript
(``scaffold-fading.ts``, ``completion-rollup.ts``) so a proposal computed
there and the owner's own computation agree bit-for-bit; a mismatch is
recorded (``proposalMismatch``) and the OWNER's computation wins.
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import UTC, datetime
from typing import Any, TypeGuard

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from brain_svc.models.database import bind_tenant

logger = logging.getLogger("brain-svc.inbox")

COMMAND_TYPES: frozenset[str] = frozenset(
    {
        "brain.scaffold.apply_evidence",
        "brain.mastery_projection.fold",
        "brain.recommendation_effect.apply",
        "brain.enrolled_grade.set",
        "brain.mastery_aggregate.sync",
    }
)

ENROLLED_GRADE_COMMAND = "brain.enrolled_grade.set"
# mastery-svc asks the owner to re-project one subject from its canonical
# per-skill rows; the value is read here, never carried in the payload.
MASTERY_AGGREGATE_COMMAND = "brain.mastery_aggregate.sync"
# Identical thresholds to @aivo/scoring masteryLevelFromScore.
_MASTERY_BANDS = (
    (0.15, "not_started"),
    (0.40, "emerging"),
    (0.65, "approaching"),
    (0.90, "on_grade_level"),
)
# The K→12 ladder ``curriculum_alignment.grade_band`` is written in (the
# @aivo/scoring GRADE_BANDS vocabulary every lesson reader parses).
GRADE_BANDS: frozenset[str] = frozenset({"K", *(str(n) for n in range(1, 13))})
# Closed payload keys for ``brain.enrolled_grade.set``: anything else (a
# delivery level, a mastery value, a theta) is refused, so the grade path can
# never carry an ability signal into the brain.
_ENROLLED_GRADE_PAYLOAD_KEYS = frozenset(
    {"gradeBand", "gradeLevel", "previousGradeLevel", "previousGradeBand"}
)
_GRADE_LEVEL_MAX_LEN = 32

REJECTION_CODES: frozenset[str] = frozenset(
    {
        "UNKNOWN_COMMAND_TYPE",
        "BRAIN_STATE_MISSING",
        "CROSS_TENANT_ID",
        "INVALID_PAYLOAD",
        "STALE_STATE_SEQ",
        "UNAUTHORIZED_SOURCE",
    }
)

# Exact mirrors of learning-svc scaffold-fading.ts, which reads them from
# @aivo/pedagogy PROGRESSION_POLICY (progression-policy/1). R07 (red-team
# review Oct 2026): a session below FADE_MIN_ITEMS_PER_SESSION graded items
# is INSUFFICIENT evidence and neither advances nor resets the streak; a rung
# fades only once the streak also carries FADE_MIN_ITEMS_ACROSS_STREAK items.
# Thresholds are pending educational-measurement/product owner approval.
PROGRESSION_POLICY_VERSION = "progression-policy/1"
SCAFFOLD_MAX_LEVEL = 3
FADE_MIN_RATIO = 0.8
FADE_STREAK = 2
FADE_MIN_ITEMS_PER_SESSION = 4
FADE_MIN_ITEMS_ACROSS_STREAK = 8
# Exact mirror of @aivo/scoring moveMasteryScore.
MASTERY_EWMA_RATE = 0.25
# Bounded human-approved mastery nudge (recommendation-svc mastery_adjustment).
MASTERY_ADJUSTMENT_MAX_ABS_DELTA = 0.1

# Closed provenance vocabulary for ``brain.mastery_projection.fold``. Only
# evidence the SERVER graded may move the projection; anything a client
# claimed ("body", "client_reported", "beat_progress") is refused.
MASTERY_FOLD_SOURCES: frozenset[str] = frozenset({"server_verified", "lesson_shell"})

_RECOMMENDATION_PATCH_KEYS = {
    "activeAccommodations": "active_accommodations",
    "functioningLevelProfile": "functioning_level_profile",
    "sensoryProfile": "sensory_profile",
    "curriculumAlignment": "curriculum_alignment",
    "masteryLevels": "mastery_levels",
    "activeTutors": "active_tutors",
    "xaiExplanation": "xai_explanation",
}
# Delta vocabulary for ``brain.recommendation_effect.apply`` (closed).
RECOMMENDATION_EFFECT_KINDS: frozenset[str] = frozenset(
    {"list_add", "list_remove", "merge", "mastery_nudge"}
)
_RECOMMENDATION_LIST_FIELDS = frozenset({"activeAccommodations", "activeTutors"})
_RECOMMENDATION_OBJECT_FIELDS = frozenset(
    {"functioningLevelProfile", "sensoryProfile", "curriculumAlignment", "xaiExplanation"}
)
MAX_RECOMMENDATION_EFFECTS = 8
_TOKEN_MAX_LEN = 120


class CommandRejected(Exception):
    """A command that fails adjudication; ``code`` is a closed rejection code."""

    def __init__(self, code: str, detail: str = "") -> None:
        assert code in REJECTION_CODES, code
        self.code = code
        self.detail = detail
        super().__init__(f"{code}: {detail}" if detail else code)


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _parse_rfc3339(value: Any) -> datetime:
    if not isinstance(value, str) or not value:
        raise CommandRejected("INVALID_PAYLOAD", "observedAt must be an RFC3339 timestamp")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise CommandRejected("INVALID_PAYLOAD", "observedAt must be an RFC3339 timestamp") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


def _uuid_or_reject(value: Any, field: str) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except (ValueError, TypeError, AttributeError) as exc:
        raise CommandRejected("INVALID_PAYLOAD", f"{field} must be a uuid") from exc


def _json_value(raw: Any, default: Any) -> Any:
    if raw is None:
        return default
    if isinstance(raw, str):
        try:
            return json.loads(raw)
        except ValueError:
            return default
    return raw


# ─────────────────────────── Pure folds (ports) ───────────────────────────


def initial_scaffold_level(difficulty_band: str) -> int:
    return 2 if difficulty_band == "below_grade" else 1


def apply_scaffold_evidence(
    current: dict[str, Any],
    evidence: list[dict[str, Any]],
    *,
    difficulty_band: str,
    now_iso: str,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Port of learning-svc ``applyScaffoldEvidence`` (pure)."""
    nxt: dict[str, Any] = dict(current or {})
    changes: list[dict[str, Any]] = []
    for e in evidence:
        attempted = int(e["attempted"])
        if attempted == 0:
            continue
        skill = str(e["skillCode"])
        prev = nxt.get(skill) or {
            "level": initial_scaffold_level(difficulty_band),
            "streak": 0,
            "updatedAt": now_iso,
        }
        level = int(prev.get("level", initial_scaffold_level(difficulty_band)))
        streak = int(prev.get("streak", 0))
        streak_items = int(prev.get("streakItems", 0) or 0)
        if int(e["supports"]) > 0:
            # Support returns fast, whatever the item count.
            level = min(SCAFFOLD_MAX_LEVEL, level + 1)
            streak = 0
            streak_items = 0
        elif attempted < FADE_MIN_ITEMS_PER_SESSION:
            # R07: too few independent items to be evidence either way.
            pass
        elif int(e["correct"]) / attempted >= FADE_MIN_RATIO:
            streak += 1
            streak_items += attempted
            if streak >= FADE_STREAK and streak_items >= FADE_MIN_ITEMS_ACROSS_STREAK and level > 0:
                level -= 1
                streak = 0
                streak_items = 0
        else:
            streak = 0
            streak_items = 0
        if level != int(prev.get("level", 0)):
            changes.append({"skillCode": skill, "from": int(prev.get("level", 0)), "to": level})
        nxt[skill] = {"level": level, "streak": streak, "streakItems": streak_items, "updatedAt": now_iso}
    return nxt, changes


def _clamp_pct(value: float) -> float:
    return max(0.0, min(100.0, value))


def leaf_pct(value: float) -> float:
    """(0, 1] fractions are x100 - same rule as learning-svc / family-svc reads."""
    return _clamp_pct(value * 100 if 0 < value <= 1 else value)


def subject_aggregate_pct(levels: dict[str, Any] | None, subject_key: str) -> float:
    value = (levels or {}).get(subject_key)
    if isinstance(value, int | float) and not isinstance(value, bool):
        return leaf_pct(float(value))
    if isinstance(value, dict):
        nums = [
            float(v)
            for v in value.values()
            if isinstance(v, int | float) and not isinstance(v, bool)
        ]
        if nums:
            return _clamp_pct(sum(leaf_pct(n) for n in nums) / len(nums))
    return 0.0


def fold_subject_mastery(before_pct: float, ratio: float) -> float:
    """Port of learning-svc ``foldSubjectMastery`` (shared 25% EWMA, 0-100 pct)."""
    target = max(0.0, min(1.0, ratio))
    before = _clamp_pct(before_pct) / 100
    after = max(0.0, min(1.0, before + (target - before) * MASTERY_EWMA_RATE)) * 100
    return round(after * 10) / 10


def apply_session_mastery_fold(
    levels: dict[str, Any] | None, *, subject_key: str, ratio: float, topic: str | None
) -> dict[str, Any]:
    """Port of learning-svc ``applySessionMasteryFold`` (pure)."""
    current: dict[str, Any] = dict(levels or {})
    subject_before = subject_aggregate_pct(current, subject_key)
    existing = current.get(subject_key)
    if isinstance(existing, dict):
        skill_map = dict(existing)
        topic_key = (topic or "").strip() or "General"
        prior_raw = skill_map.get(topic_key)
        prior = (
            leaf_pct(float(prior_raw))
            if isinstance(prior_raw, int | float) and not isinstance(prior_raw, bool)
            else subject_before
        )
        skill_map[topic_key] = fold_subject_mastery(prior, ratio)
        current[subject_key] = skill_map
    else:
        current[subject_key] = fold_subject_mastery(subject_before, ratio)
    return current


# ─────────────────────────── Ledger replay ───────────────────────────


def replay_fold(
    baseline: Any,
    ledger: list[dict[str, Any]],
    fold: Any,
) -> Any:
    """Fold every ledger entry onto ``baseline`` in (observedAt, receivedAt)
    order. Pure; entries are ``{"observedAt", "receivedAt", "payload"}``.
    Duplicates must already be removed by the caller (idempotency key)."""
    state = baseline
    for entry in sorted(ledger, key=lambda e: (e["observedAt"], e["receivedAt"])):
        state = fold(state, entry["payload"])
    return state


def _validate_scaffold_payload(payload: dict[str, Any]) -> dict[str, Any]:
    evidence = payload.get("evidence")
    band = payload.get("difficultyBand", "on_grade")
    if not isinstance(evidence, list) or not evidence or not isinstance(band, str):
        raise CommandRejected("INVALID_PAYLOAD", "evidence[] and difficultyBand required")
    cleaned: list[dict[str, Any]] = []
    for e in evidence:
        if not isinstance(e, dict) or not isinstance(e.get("skillCode"), str) or not e["skillCode"]:
            raise CommandRejected("INVALID_PAYLOAD", "evidence.skillCode required")
        try:
            attempted, correct, supports = (
                int(e.get("attempted", 0)),
                int(e.get("correct", 0)),
                int(e.get("supports", 0)),
            )
        except (TypeError, ValueError) as exc:
            raise CommandRejected("INVALID_PAYLOAD", "evidence counts must be integers") from exc
        if attempted < 0 or correct < 0 or supports < 0 or correct > attempted:
            raise CommandRejected("INVALID_PAYLOAD", "evidence counts out of range")
        cleaned.append(
            {
                "skillCode": e["skillCode"],
                "attempted": attempted,
                "correct": correct,
                "supports": supports,
            }
        )
    return {"difficultyBand": band, "evidence": cleaned}


def _validate_mastery_fold_payload(payload: dict[str, Any]) -> dict[str, Any]:
    subject = payload.get("subjectKey")
    if not isinstance(subject, str) or not subject or len(subject) > 64:
        raise CommandRejected("INVALID_PAYLOAD", "subjectKey required")
    # mastery-svc's key for the same subject; a producer that does not know
    # it (or a pre-CC-08 producer) defaults to the projection key, which is
    # correct for math/science and visibly "no_rows" for the others.
    canonical = payload.get("canonicalSubjectKey", subject)
    if not isinstance(canonical, str) or not canonical or len(canonical) > 64:
        raise CommandRejected("INVALID_PAYLOAD", "canonicalSubjectKey must be a non-empty string")
    try:
        attempted, correct = int(payload.get("attempted", 0)), int(payload.get("correct", 0))
    except (TypeError, ValueError) as exc:
        raise CommandRejected("INVALID_PAYLOAD", "attempted/correct must be integers") from exc
    if attempted <= 0 or correct < 0 or correct > attempted:
        raise CommandRejected("INVALID_PAYLOAD", "attempted must be > 0 and correct within range")
    topic = payload.get("topic")
    source = payload.get("source")
    if source not in MASTERY_FOLD_SOURCES:
        # Client-claimed correctness never moves the projection — not from a
        # legacy count body, not from an advisory flag on an unverifiable item.
        raise CommandRejected(
            "INVALID_PAYLOAD",
            "source must be server-verifiable evidence "
            f"({' | '.join(sorted(MASTERY_FOLD_SOURCES))}); got {source!r}",
        )
    return {
        "subjectKey": subject,
        "canonicalSubjectKey": canonical,
        "attempted": attempted,
        "correct": correct,
        "topic": topic if isinstance(topic, str) else None,
        "source": source,
    }


def _validate_enrolled_grade_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Closed shape for an enrolled-grade change (identity-svc)."""
    unknown = sorted(k for k in payload if k not in _ENROLLED_GRADE_PAYLOAD_KEYS)
    if unknown:
        raise CommandRejected(
            "INVALID_PAYLOAD", f"enrolled grade payload carries unknown keys: {unknown}"
        )
    band = payload.get("gradeBand")
    if not isinstance(band, str) or band not in GRADE_BANDS:
        raise CommandRejected("INVALID_PAYLOAD", f"gradeBand must be one of K,1..12; got {band!r}")
    cleaned: dict[str, Any] = {"gradeBand": band}
    for key in ("gradeLevel", "previousGradeLevel", "previousGradeBand"):
        value = payload.get(key)
        if value is None:
            continue
        if not isinstance(value, str) or len(value) > _GRADE_LEVEL_MAX_LEN:
            raise CommandRejected("INVALID_PAYLOAD", f"{key} must be a short string")
        cleaned[key] = value
    return cleaned


def _validate_mastery_aggregate_payload(payload: dict[str, Any]) -> str:
    if set(payload) != {"subjectKey"}:
        raise CommandRejected("INVALID_PAYLOAD", "mastery aggregate carries subjectKey only")
    subject = payload["subjectKey"]
    if not isinstance(subject, str) or not 1 <= len(subject) <= 64:
        raise CommandRejected("INVALID_PAYLOAD", "subjectKey must be 1..64 chars")
    return subject


def mastery_band(score: float) -> str:
    for threshold, name in _MASTERY_BANDS:
        if score < threshold:
            return name
    return "stretching"


def apply_enrolled_grade(alignment: dict[str, Any] | None, grade_band: str) -> dict[str, Any]:
    """Set ``grade_band`` on a copy of the alignment and touch nothing else (pure)."""
    after = dict(alignment or {})
    after["grade_band"] = grade_band
    return after


def _latest_applied_observed_at(db: Session, learner_id: str, command_type: str) -> datetime | None:
    row = (
        db.execute(
            text(
                """SELECT observed_at FROM brain_state_commands
                   WHERE learner_id = :lid AND command_type = :ctype AND status = 'applied'
                   ORDER BY observed_at DESC LIMIT 1"""
            ),
            {"lid": learner_id, "ctype": command_type},
        )
        .mappings()
        .first()
    )
    return row["observed_at"] if row else None


def _is_number(value: Any) -> TypeGuard[int | float]:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _validate_recommendation_effects(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Closed delta vocabulary for a human-approved effect.

    A full-column ``patch`` (the producer's view of the row at approval
    time) is refused outright: applied verbatim it would overwrite whatever
    another command changed in between (lost update) and it carries mastery
    in the producer's scale, not the row's.
    """
    rec_type = payload.get("recommendationType")
    effects = payload.get("effects")
    if "patch" in payload:
        raise CommandRejected(
            "INVALID_PAYLOAD", "full-column patch is not accepted; send effects[] deltas"
        )
    if not isinstance(rec_type, str) or not rec_type:
        raise CommandRejected("INVALID_PAYLOAD", "recommendationType required")
    if not isinstance(effects, list) or not effects:
        raise CommandRejected("INVALID_PAYLOAD", "effects[] required")
    if len(effects) > MAX_RECOMMENDATION_EFFECTS:
        raise CommandRejected("INVALID_PAYLOAD", f"at most {MAX_RECOMMENDATION_EFFECTS} effects")
    cleaned: list[dict[str, Any]] = []
    for e in effects:
        if not isinstance(e, dict):
            raise CommandRejected("INVALID_PAYLOAD", "each effect must be an object")
        kind = e.get("kind")
        if kind not in RECOMMENDATION_EFFECT_KINDS:
            raise CommandRejected("INVALID_PAYLOAD", f"effect kind not allowed: {kind!r}")
        if kind in ("list_add", "list_remove"):
            field, token, path = e.get("field"), e.get("token"), e.get("path")
            if not isinstance(token, str) or not token or len(token) > _TOKEN_MAX_LEN:
                raise CommandRejected("INVALID_PAYLOAD", "list effect token must be a short string")
            if field in _RECOMMENDATION_LIST_FIELDS:
                if path is not None:
                    raise CommandRejected("INVALID_PAYLOAD", f"{field} takes no path")
            elif field in _RECOMMENDATION_OBJECT_FIELDS:
                if not isinstance(path, str) or not path or len(path) > _TOKEN_MAX_LEN:
                    raise CommandRejected("INVALID_PAYLOAD", f"{field} list effect needs a path")
            else:
                raise CommandRejected(
                    "INVALID_PAYLOAD", f"list effect field not allowed: {field!r}"
                )
            cleaned.append({"kind": kind, "field": field, "path": path, "token": token})
        elif kind == "merge":
            field, patch = e.get("field"), e.get("patch")
            if field not in _RECOMMENDATION_OBJECT_FIELDS:
                raise CommandRejected("INVALID_PAYLOAD", f"merge field not allowed: {field!r}")
            if not isinstance(patch, dict) or not patch:
                raise CommandRejected("INVALID_PAYLOAD", "merge patch must be a non-empty object")
            if not all(isinstance(k, str) and k for k in patch):
                raise CommandRejected("INVALID_PAYLOAD", "merge patch keys must be strings")
            if field == "functioningLevelProfile":
                patch = _canonical_functioning_level_patch(patch)
            cleaned.append({"kind": "merge", "field": field, "patch": patch})
        else:  # mastery_nudge
            # A human-approved nudge stays a NUDGE: only mastery_adjustment may
            # carry it, and every subject moves at most ±0.1 (fraction scale).
            if rec_type != "mastery_adjustment":
                raise CommandRejected(
                    "INVALID_PAYLOAD", "mastery_nudge only via mastery_adjustment"
                )
            subject, delta = e.get("subjectKey"), e.get("delta")
            if not isinstance(subject, str) or not subject or len(subject) > _TOKEN_MAX_LEN:
                raise CommandRejected("INVALID_PAYLOAD", "mastery_nudge subjectKey required")
            if not _is_number(delta) or abs(float(delta)) > MASTERY_ADJUSTMENT_MAX_ABS_DELTA + 1e-9:
                raise CommandRejected(
                    "INVALID_PAYLOAD", f"mastery_nudge.{subject} exceeds the bounded nudge"
                )
            cleaned.append({"kind": "mastery_nudge", "subjectKey": subject, "delta": float(delta)})
    return cleaned


# Pre-fix recommendation-svc producers sent the approved functioning level
# under ``functioningLevel``; every reader (lesson-shell, adaptation_profile,
# master_brain, routes/curriculum) takes ``functioning_level_profile.level``.
_LEGACY_FUNCTIONING_LEVEL_KEY = "functioningLevel"
_FUNCTIONING_LEVEL_KEY = "level"


def _canonical_functioning_level_patch(patch: dict[str, Any]) -> dict[str, Any]:
    """Map the legacy ``functioningLevel`` key onto ``level`` (D-E).

    A command enqueued before the producer fix (still in the outbox, or
    replayed from the ledger) would otherwise land the approved level on a
    key nothing reads. When both are present the canonical ``level`` wins
    and the alias is dropped.
    """
    if _LEGACY_FUNCTIONING_LEVEL_KEY not in patch:
        return patch
    out = {k: v for k, v in patch.items() if k != _LEGACY_FUNCTIONING_LEVEL_KEY}
    out.setdefault(_FUNCTIONING_LEVEL_KEY, patch[_LEGACY_FUNCTIONING_LEVEL_KEY])
    return out


def _deep_merge(base: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """Recursive merge: nested objects merge, everything else (scalars, lists) replaces."""
    out: dict[str, Any] = dict(base)
    for key, value in patch.items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _deep_merge(out[key], value)
        else:
            out[key] = value
    return out


def nudge_mastery_leaf(value: float, delta: float) -> float:
    """Apply a ±delta (fraction scale) to one stored leaf IN ITS OWN SCALE.

    brain_states.mastery_levels mixes two scales (the clone pipeline and
    mastery-svc write (0, 1] fractions; the session fold writes 0-100 pct).
    Reads normalise with the same rule as ``leaf_pct``; a nudge must honour
    it so a 0.55 fraction becomes 0.45, and a 55.0 pct becomes 45.0.
    """
    if 0 < value <= 1:
        return round(max(0.0, min(1.0, value + delta)), 4)
    return round(max(0.0, min(100.0, value + delta * 100)), 1)


def apply_recommendation_effects(
    current: dict[str, Any], effects: list[dict[str, Any]]
) -> dict[str, Any]:
    """Fold validated effects onto the row's CURRENT values (pure).

    ``current`` is the brain row keyed by column name; the result maps each
    touched wire key to its after-value. Effects are applied in order onto
    the running state, so two ``list_add`` deltas both land regardless of
    which command is delivered first.
    """
    after: dict[str, Any] = {}

    def current_value(wire_key: str) -> Any:
        if wire_key in after:
            return after[wire_key]
        return _json_value(current.get(_RECOMMENDATION_PATCH_KEYS[wire_key]), None)

    for effect in effects:
        kind = effect["kind"]
        if kind in ("list_add", "list_remove"):
            field, path, token = effect["field"], effect["path"], effect["token"]
            if path is None:
                raw = current_value(field)
                items = [str(t) for t in raw] if isinstance(raw, list) else []
                after[field] = _list_apply(items, kind, token)
            else:
                raw_obj = current_value(field)
                obj = dict(raw_obj) if isinstance(raw_obj, dict) else {}
                raw_list = obj.get(path)
                items = [str(t) for t in raw_list] if isinstance(raw_list, list) else []
                obj[path] = _list_apply(items, kind, token)
                after[field] = obj
        elif kind == "merge":
            raw_obj = current_value(effect["field"])
            base = dict(raw_obj) if isinstance(raw_obj, dict) else {}
            after[effect["field"]] = _deep_merge(base, effect["patch"])
        else:  # mastery_nudge
            raw_levels = current_value("masteryLevels")
            levels = dict(raw_levels) if isinstance(raw_levels, dict) else {}
            subject, delta = effect["subjectKey"], effect["delta"]
            existing = levels.get(subject)
            if _is_number(existing):
                levels[subject] = nudge_mastery_leaf(float(existing), delta)
            elif isinstance(existing, dict):
                # Per-skill map: every numeric leaf moves by the same nudge in its scale.
                levels[subject] = {
                    k: nudge_mastery_leaf(float(v), delta) if _is_number(v) else v
                    for k, v in existing.items()
                }
            else:
                # Unknown subject: start from the neutral midpoint in the fold's pct scale.
                levels[subject] = nudge_mastery_leaf(50.0, delta)
            after["masteryLevels"] = levels
    return after


def _list_apply(items: list[str], kind: str, token: str) -> list[str]:
    if kind == "list_add":
        return items if token in items else [*items, token]
    return [t for t in items if t != token]


# ─────────────────────────── Envelope validation ───────────────────────────


def validate_envelope(cmd: Any) -> dict[str, Any]:
    """Shape-check the wire envelope (closed vocabulary). Raises CommandRejected."""
    if not isinstance(cmd, dict):
        raise CommandRejected("INVALID_PAYLOAD", "command must be an object")
    command_type = cmd.get("commandType")
    if command_type not in COMMAND_TYPES:
        raise CommandRejected("UNKNOWN_COMMAND_TYPE", str(command_type))
    key = cmd.get("idempotencyKey")
    if not isinstance(key, str) or not 8 <= len(key) <= 512:
        raise CommandRejected("INVALID_PAYLOAD", "idempotencyKey must be 8..512 chars")
    source = cmd.get("sourceService")
    if not isinstance(source, str) or not source:
        raise CommandRejected("INVALID_PAYLOAD", "sourceService required")
    payload = cmd.get("payload")
    if not isinstance(payload, dict):
        raise CommandRejected("INVALID_PAYLOAD", "payload must be an object")
    expected = cmd.get("expectedStateSeq")
    if expected is not None and (
        isinstance(expected, bool) or not isinstance(expected, int) or expected < 0
    ):
        raise CommandRejected("INVALID_PAYLOAD", "expectedStateSeq must be a non-negative integer")
    return {
        "commandType": command_type,
        "idempotencyKey": key,
        "tenantId": _uuid_or_reject(cmd.get("tenantId"), "tenantId"),
        "learnerId": _uuid_or_reject(cmd.get("learnerId"), "learnerId"),
        "sourceService": source,
        "sourceEventId": cmd.get("sourceEventId")
        if isinstance(cmd.get("sourceEventId"), str)
        else None,
        "observedAt": _parse_rfc3339(cmd.get("observedAt")),
        "expectedStateSeq": expected,
        "payload": payload,
    }


# ─────────────────────────── DB adjudication ───────────────────────────


def _record(
    db: Session,
    env: dict[str, Any],
    *,
    status: str,
    reason_code: str | None,
    result: dict[str, Any],
    brain_state_id: str | None,
    applied_state_seq: int | None,
    row_id: str | None = None,
) -> str:
    row_id = row_id or str(uuid.uuid4())
    db.execute(
        text(
            """INSERT INTO brain_state_commands
               (id, tenant_id, learner_id, command_type, idempotency_key, source_service,
                source_event_id, observed_at, expected_state_seq, payload, status, reason_code,
                result, applied_brain_state_id, applied_state_seq, received_at, adjudicated_at)
               VALUES (:id, :tid, :lid, :ctype, :key, :src, :sev, :obs, :exp, CAST(:payload AS jsonb),
                       :status, :reason, CAST(:result AS jsonb), :bsid, :seq, :now, :now)"""
        ),
        {
            "id": row_id,
            "tid": env["tenantId"],
            "lid": env["learnerId"],
            "ctype": env["commandType"],
            "key": env["idempotencyKey"],
            "src": env["sourceService"],
            "sev": env["sourceEventId"],
            "obs": env["observedAt"],
            "exp": env["expectedStateSeq"],
            "payload": json.dumps(env["payload"]),
            "status": status,
            "reason": reason_code,
            "result": json.dumps(result),
            "bsid": brain_state_id,
            "seq": applied_state_seq,
            "now": _utcnow(),
        },
    )
    return row_id


def _existing_verdict(db: Session, key: str) -> dict[str, Any] | None:
    row = (
        db.execute(
            text(
                """SELECT id, status, reason_code, applied_state_seq
                   FROM brain_state_commands WHERE idempotency_key = :key"""
            ),
            {"key": key},
        )
        .mappings()
        .first()
    )
    if not row:
        return None
    return {
        "status": "duplicate",
        "commandId": str(row["id"]),
        "originalStatus": row["status"],
        "reasonCode": row["reason_code"],
        "appliedStateSeq": row["applied_state_seq"],
    }


def _ledger(
    db: Session, learner_id: str, command_type: str, anchor_id: str | None
) -> list[dict[str, Any]]:
    rows = db.execute(
        text(
            """SELECT id, observed_at, received_at, payload, result
               FROM brain_state_commands
               WHERE learner_id = :lid AND command_type = :ctype AND status = 'applied'
               ORDER BY observed_at, received_at"""
        ),
        {"lid": learner_id, "ctype": command_type},
    ).mappings()
    out = []
    for r in rows:
        result = _json_value(r["result"], {}) or {}
        if anchor_id is not None and result.get("anchorId") != anchor_id:
            continue
        out.append(
            {
                "id": str(r["id"]),
                "observedAt": r["observed_at"].isoformat(),
                "receivedAt": r["received_at"].isoformat(),
                "payload": _json_value(r["payload"], {}) or {},
                "result": result,
            }
        )
    return out


def _last_applied(db: Session, learner_id: str, command_type: str) -> dict[str, Any] | None:
    r = (
        db.execute(
            text(
                """SELECT id, result FROM brain_state_commands
                   WHERE learner_id = :lid AND command_type = :ctype AND status = 'applied'
                   ORDER BY applied_state_seq DESC, received_at DESC LIMIT 1"""
            ),
            {"lid": learner_id, "ctype": command_type},
        )
        .mappings()
        .first()
    )
    if not r:
        return None
    return {"id": str(r["id"]), "result": _json_value(r["result"], {}) or {}}


_CANONICAL_MEAN_SQL = """SELECT AVG(p_mastery) AS mean_p, COUNT(*) AS n
       FROM learner_skill_mastery
       WHERE learner_id = :lid AND subject = :subject"""

CANONICAL_LOOKUP_STATES: frozenset[str] = frozenset({"found", "no_rows", "unavailable"})


def _canonical_subject_mean(
    db: Session, learner_id: str, subject_key: str
) -> tuple[float | None, str]:
    """Mean BKT posterior over mastery-svc's canonical rows (read-only).

    Runs inside a SAVEPOINT: the caller holds ``FOR UPDATE`` on the brain row
    and a failing SELECT here (``learner_skill_mastery`` absent in a topology
    where mastery-svc's table is not co-located, a permission change) must not
    leave the Postgres transaction aborted — without the savepoint the
    following ``UPDATE brain_states`` would raise ``InFailedSqlTransaction``
    and the command would be neither recorded nor answered with a closed
    verdict. Returns ``(mean, lookup)`` with ``lookup`` in
    ``CANONICAL_LOOKUP_STATES``.
    """
    try:
        with db.begin_nested():
            row = (
                db.execute(text(_CANONICAL_MEAN_SQL), {"lid": learner_id, "subject": subject_key})
                .mappings()
                .first()
            )
    except Exception as exc:
        logger.warning(
            json.dumps(
                {
                    "event": "brain_inbox.canonical_lookup_unavailable",
                    "learnerId": learner_id,
                    "subjectKey": subject_key,
                    "error": exc.__class__.__name__,
                }
            )
        )
        return None, "unavailable"
    if not row or not row["n"]:
        return None, "no_rows"
    return round(float(row["mean_p"]), 4), "found"


def _anchor_and_ledger(
    db: Session,
    env: dict[str, Any],
    current_value: Any,
    *,
    field: str,
    own_id: str,
) -> tuple[str, Any, list[dict[str, Any]], bool]:
    """Resolve the replay anchor for a fold field.

    The ledger window is every applied command sharing the anchor id. If the
    stored value moved since the last applied command (an owner-side edit:
    parent amendment, master upgrade, canonical sync), the window re-anchors
    on the current value so the replay never clobbers an owner mutation.
    Returns (anchor_id, baseline, ledger_entries, re_anchored).
    """
    last = _last_applied(db, env["learnerId"], env["commandType"])
    if last is None:
        # First command for this learner/type: this command IS the anchor.
        return own_id, current_value, [], False
    last_after = last["result"].get("after", {}).get(field)
    if json.dumps(last_after, sort_keys=True) != json.dumps(current_value, sort_keys=True):
        # Owner-side edit since the last apply: re-anchor on the current value.
        return own_id, current_value, [], True
    anchor_id = last["result"].get("anchorId") or last["id"]
    ledger = _ledger(db, env["learnerId"], env["commandType"], anchor_id)
    baseline = current_value
    for entry in ledger:
        if entry["id"] == anchor_id:
            baseline = entry["result"].get("baseline", {}).get(field, current_value)
            break
    return anchor_id, baseline, ledger, False


def _finish(
    db: Session,
    env: dict[str, Any],
    *,
    status: str,
    result: dict[str, Any],
    brain_state_id: str | None,
    applied_seq: int | None,
    row_id: str,
) -> dict[str, Any]:
    """Record a non-rejected verdict, commit, and answer it."""
    row_id = _record(
        db,
        env,
        status=status,
        reason_code=None,
        result=result,
        brain_state_id=brain_state_id,
        applied_state_seq=applied_seq,
        row_id=row_id,
    )
    db.commit()
    logger.info(
        json.dumps(
            {
                "event": "brain_inbox.command_adjudicated",
                "status": status,
                "commandType": env["commandType"],
                "learnerId": env["learnerId"],
                "appliedStateSeq": applied_seq,
                "sourceService": env["sourceService"],
            }
        )
    )
    return {
        "status": status,
        "commandId": row_id,
        "appliedStateSeq": applied_seq,
        "result": result,
    }


def adjudicate_command(db: Session, raw_command: Any) -> dict[str, Any]:
    """Adjudicate one inbox command inside its own transaction.

    Returns a verdict ``{status, commandId, reasonCode?, appliedStateSeq?, result?}``.
    ``status`` ∈ applied | duplicate | rejected | superseded. Never raises for
    a malformed command — the refusal is the verdict (and is recorded when
    the envelope was well-formed enough to attribute to a tenant/learner).
    """
    try:
        env = validate_envelope(raw_command)
    except CommandRejected as exc:
        return {
            "status": "rejected",
            "reasonCode": exc.code,
            "detail": exc.detail,
            "commandId": None,
        }

    existing = _existing_verdict(db, env["idempotencyKey"])
    if existing:
        return existing
    own_id = str(uuid.uuid4())
    # RLS: the envelope's (validated) tenant scopes this adjudication; a
    # foreign tenant's brain row is then invisible as well as refused.
    bind_tenant(db, env["tenantId"])

    try:
        brain = (
            db.execute(
                text(
                    """SELECT id, tenant_id, version, state_seq, scaffold_levels, mastery_levels,
                              active_accommodations, functioning_level_profile, sensory_profile,
                              curriculum_alignment, active_tutors, xai_explanation
                       FROM brain_states WHERE learner_id = :lid
                       ORDER BY version DESC, created_at DESC LIMIT 1 FOR UPDATE"""
                ),
                {"lid": env["learnerId"]},
            )
            .mappings()
            .first()
        )
        if not brain:
            if env["commandType"] != ENROLLED_GRADE_COMMAND:
                raise CommandRejected("BRAIN_STATE_MISSING", env["learnerId"])
            # No brain yet: nothing to move. Brain creation copies the learner
            # row's curriculum_alignment, which already carries the new grade,
            # so the change is a recorded no-op — never a refusal the
            # producer would dead-letter.
            grade_payload = _validate_enrolled_grade_payload(env["payload"])
            return _finish(
                db,
                env,
                status="superseded",
                result={
                    "noop": True,
                    "reason": "no_brain_state",
                    "gradeBand": grade_payload["gradeBand"],
                    "resolution": "brain creation copies learners.curriculum_alignment",
                },
                brain_state_id=None,
                applied_seq=None,
                row_id=own_id,
            )
        if str(brain["tenant_id"]) != env["tenantId"]:
            raise CommandRejected("CROSS_TENANT_ID", "command tenant differs from the brain row")
        current_seq = int(brain["state_seq"] or 0)
        if env["expectedStateSeq"] is not None and env["expectedStateSeq"] != current_seq:
            raise CommandRejected(
                "STALE_STATE_SEQ", f"expected {env['expectedStateSeq']}, current {current_seq}"
            )

        now = _utcnow()
        now_iso = now.replace(microsecond=0).isoformat() + "Z"
        next_seq = current_seq + 1
        status = "applied"
        applied_seq: int | None = next_seq
        result: dict[str, Any]

        if env["commandType"] == ENROLLED_GRADE_COMMAND:
            grade_payload = _validate_enrolled_grade_payload(env["payload"])
            current_alignment = _json_value(brain["curriculum_alignment"], {}) or {}
            if not isinstance(current_alignment, dict):
                current_alignment = {}
            band_before = current_alignment.get("grade_band")
            latest = _latest_applied_observed_at(db, env["learnerId"], env["commandType"])
            if latest is not None and latest > env["observedAt"]:
                # A later-observed grade change already landed: this one is
                # stale. Record it, write nothing, leave state_seq alone.
                status = "superseded"
                applied_seq = None
                result = {
                    "reason": "newer_grade_change_applied",
                    "newerObservedAt": latest.isoformat(),
                    "gradeBand": grade_payload["gradeBand"],
                    "currentGradeBand": band_before,
                }
            else:
                after_alignment = apply_enrolled_grade(
                    current_alignment, grade_payload["gradeBand"]
                )
                db.execute(
                    text(
                        """UPDATE brain_states SET curriculum_alignment = CAST(:ca AS jsonb),
                                  state_seq = :seq, updated_at = :now WHERE id = :id"""
                    ),
                    {
                        "ca": json.dumps(after_alignment),
                        "seq": next_seq,
                        "now": now,
                        "id": brain["id"],
                    },
                )
                result = {
                    "before": {"gradeBand": band_before},
                    "after": {"gradeBand": grade_payload["gradeBand"]},
                    "changed": band_before != grade_payload["gradeBand"],
                    "gradeLevel": grade_payload.get("gradeLevel"),
                    # Only the enrolled grade moved: delivery level, mastery
                    # and the scaffold ladder are not ability-adjusted here.
                    "deliveryLevelUnchanged": current_alignment.get("delivery_level"),
                }

        elif env["commandType"] == "brain.scaffold.apply_evidence":
            payload = _validate_scaffold_payload(env["payload"])
            current_levels = _json_value(brain["scaffold_levels"], {}) or {}
            anchor_id, baseline, ledger, re_anchored = _anchor_and_ledger(
                db, env, current_levels, field="scaffoldLevels", own_id=own_id
            )
            this_entry = {
                "id": "this",
                "observedAt": env["observedAt"].isoformat(),
                "receivedAt": now.isoformat(),
                "payload": payload,
            }
            out_of_order = any(e["observedAt"] > this_entry["observedAt"] for e in ledger)

            def _fold_scaffold(state: dict[str, Any], p: dict[str, Any]) -> dict[str, Any]:
                nxt, _ = apply_scaffold_evidence(
                    state, p["evidence"], difficulty_band=p["difficultyBand"], now_iso=now_iso
                )
                return nxt

            after = replay_fold(baseline, [*ledger, this_entry], _fold_scaffold)
            _, direct_changes = apply_scaffold_evidence(
                current_levels,
                payload["evidence"],
                difficulty_band=payload["difficultyBand"],
                now_iso=now_iso,
            )
            proposed = env["payload"].get("proposedNext")
            proposal_mismatch = isinstance(proposed, dict) and {
                k: {"level": v.get("level"), "streak": v.get("streak")}
                for k, v in proposed.items()
                if isinstance(v, dict)
            } != {
                k: {"level": v.get("level"), "streak": v.get("streak")}
                for k, v in after.items()
                if isinstance(v, dict)
            }
            changes = [
                {
                    "skillCode": k,
                    "from": int(
                        (current_levels.get(k) or {}).get(
                            "level", initial_scaffold_level(payload["difficultyBand"])
                        )
                    ),
                    "to": int(v["level"]),
                }
                for k, v in after.items()
                if isinstance(v, dict)
                and int(
                    (current_levels.get(k) or {}).get(
                        "level", initial_scaffold_level(payload["difficultyBand"])
                    )
                )
                != int(v["level"])
            ]
            db.execute(
                text(
                    """UPDATE brain_states SET scaffold_levels = CAST(:levels AS jsonb),
                              state_seq = :seq, updated_at = :now WHERE id = :id"""
                ),
                {"levels": json.dumps(after), "seq": next_seq, "now": now, "id": brain["id"]},
            )
            result = {
                "anchorId": anchor_id,
                "baseline": {"scaffoldLevels": baseline},
                "before": {"scaffoldLevels": current_levels},
                "after": {"scaffoldLevels": after},
                "changes": changes,
                "directChanges": direct_changes,
                "replayed": len(ledger) + 1,
                "outOfOrder": out_of_order,
                "reAnchored": re_anchored,
                "proposalMismatch": bool(proposal_mismatch),
            }

        elif env["commandType"] == "brain.mastery_projection.fold":
            payload = _validate_mastery_fold_payload(env["payload"])
            current_levels = _json_value(brain["mastery_levels"], {}) or {}
            subject = payload["subjectKey"]
            canonical_subject = payload["canonicalSubjectKey"]
            canonical_mean, canonical_lookup = _canonical_subject_mean(
                db, env["learnerId"], canonical_subject
            )
            if canonical_mean is not None:
                # Precedence: mastery-svc's canonical per-skill rows OWN the
                # projection for this subject; the session heuristic yields.
                status = "superseded"
                after_levels = dict(current_levels)
                after_levels[subject] = canonical_mean
                db.execute(
                    text(
                        """UPDATE brain_states SET mastery_levels = CAST(:levels AS jsonb),
                                  state_seq = :seq, updated_at = :now WHERE id = :id"""
                    ),
                    {
                        "levels": json.dumps(after_levels),
                        "seq": next_seq,
                        "now": now,
                        "id": brain["id"],
                    },
                )
                result = {
                    "projectionSource": "mastery_svc_canonical",
                    "canonicalMean": canonical_mean,
                    "canonicalLookup": canonical_lookup,
                    "before": {"masteryLevels": current_levels},
                    "after": {"masteryLevels": after_levels},
                    "subjectKey": subject,
                    "canonicalSubjectKey": canonical_subject,
                }
            else:
                anchor_id, baseline, ledger, re_anchored = _anchor_and_ledger(
                    db, env, current_levels, field="masteryLevels", own_id=own_id
                )
                this_entry = {
                    "id": "this",
                    "observedAt": env["observedAt"].isoformat(),
                    "receivedAt": now.isoformat(),
                    "payload": payload,
                }
                out_of_order = any(e["observedAt"] > this_entry["observedAt"] for e in ledger)

                def _fold_mastery(state: dict[str, Any], p: dict[str, Any]) -> dict[str, Any]:
                    return apply_session_mastery_fold(
                        state,
                        subject_key=p["subjectKey"],
                        ratio=p["correct"] / p["attempted"],
                        topic=p.get("topic"),
                    )

                after_levels = replay_fold(baseline, [*ledger, this_entry], _fold_mastery)
                proposed_after = env["payload"].get("proposedSubjectAfter")
                subject_after = subject_aggregate_pct(after_levels, subject)
                proposal_mismatch = (
                    isinstance(proposed_after, int | float)
                    and not isinstance(proposed_after, bool)
                    and abs(float(proposed_after) - subject_after) > 0.05
                )
                db.execute(
                    text(
                        """UPDATE brain_states SET mastery_levels = CAST(:levels AS jsonb),
                                  state_seq = :seq, updated_at = :now WHERE id = :id"""
                    ),
                    {
                        "levels": json.dumps(after_levels),
                        "seq": next_seq,
                        "now": now,
                        "id": brain["id"],
                    },
                )
                result = {
                    "projectionSource": "session_fold",
                    "canonicalLookup": canonical_lookup,
                    "anchorId": anchor_id,
                    "baseline": {"masteryLevels": baseline},
                    "before": {"masteryLevels": current_levels},
                    "after": {"masteryLevels": after_levels},
                    "subjectKey": subject,
                    "canonicalSubjectKey": canonical_subject,
                    "subjectBefore": subject_aggregate_pct(current_levels, subject),
                    "subjectAfter": subject_after,
                    "replayed": len(ledger) + 1,
                    "outOfOrder": out_of_order,
                    "reAnchored": re_anchored,
                    "proposalMismatch": bool(proposal_mismatch),
                }

        elif env["commandType"] == MASTERY_AGGREGATE_COMMAND:
            subject = _validate_mastery_aggregate_payload(env["payload"])
            current_levels = _json_value(brain["mastery_levels"], {}) or {}
            canonical_mean, canonical_lookup = _canonical_subject_mean(
                db, env["learnerId"], subject
            )
            if canonical_mean is None:
                status = "superseded"
                applied_seq = None
                result = {
                    "noop": True,
                    "reason": "no_canonical_rows",
                    "canonicalLookup": canonical_lookup,
                    "subjectKey": subject,
                }
            else:
                old = current_levels.get(subject)
                after_levels = dict(current_levels)
                after_levels[subject] = canonical_mean
                db.execute(
                    text(
                        """UPDATE brain_states SET mastery_levels = CAST(:levels AS jsonb),
                                  state_seq = :seq, updated_at = :now WHERE id = :id"""
                    ),
                    {
                        "levels": json.dumps(after_levels),
                        "seq": next_seq,
                        "now": now,
                        "id": brain["id"],
                    },
                )
                crossed = not _is_number(old) or mastery_band(float(old)) != mastery_band(
                    canonical_mean
                )
                if crossed:
                    db.execute(
                        text(
                            """INSERT INTO brain_state_snapshots
                                   (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
                               VALUES (:id, :bsid, :lid, :ver, 'mastery_threshold',
                                       CAST(:snap AS jsonb), :now)"""
                        ),
                        {
                            "id": str(uuid.uuid4()),
                            "bsid": brain["id"],
                            "lid": env["learnerId"],
                            "ver": int(brain["version"] or 1),
                            "snap": json.dumps(
                                {
                                    "mastery_levels": after_levels,
                                    "subject": subject,
                                    "mean": canonical_mean,
                                    "band": mastery_band(canonical_mean),
                                }
                            ),
                            "now": now,
                        },
                    )
                result = {
                    "projectionSource": "mastery_svc_canonical",
                    "canonicalMean": canonical_mean,
                    "before": {"masteryLevels": current_levels},
                    "after": {"masteryLevels": after_levels},
                    "subjectKey": subject,
                    "bandCrossed": crossed,
                }

        else:  # brain.recommendation_effect.apply
            # DELTAS folded onto the row as it is NOW (under FOR UPDATE), so a
            # second approved effect never overwrites the first, and a mastery
            # nudge is bounded here and applied in the stored leaf's scale.
            effects = _validate_recommendation_effects(env["payload"])
            after_patch = apply_recommendation_effects(dict(brain), effects)
            sets = []
            params: dict[str, Any] = {"seq": next_seq, "now": now, "id": brain["id"]}
            before_patch: dict[str, Any] = {}
            for wire_key, column in _RECOMMENDATION_PATCH_KEYS.items():
                if wire_key not in after_patch:
                    continue
                before_patch[wire_key] = _json_value(brain[column], None)
                sets.append(f"{column} = CAST(:{column} AS jsonb)")
                params[column] = json.dumps(after_patch[wire_key])
            db.execute(
                text(
                    f"UPDATE brain_states SET {', '.join(sets)}, state_seq = :seq, updated_at = :now WHERE id = :id"  # noqa: S608 — column names come from the closed _RECOMMENDATION_PATCH_KEYS map, never from input
                ),
                params,
            )
            result = {
                "recommendationId": env["payload"].get("recommendationId"),
                "recommendationType": env["payload"]["recommendationType"],
                "effects": effects,
                "before": before_patch,
                "after": after_patch,
            }

        return _finish(
            db,
            env,
            status=status,
            result=result,
            brain_state_id=str(brain["id"]),
            applied_seq=applied_seq,
            row_id=own_id,
        )
    except CommandRejected as exc:
        db.rollback()
        try:
            row_id = _record(
                db,
                env,
                status="rejected",
                reason_code=exc.code,
                result={"detail": exc.detail},
                brain_state_id=None,
                applied_state_seq=None,
            )
            db.commit()
        except IntegrityError:
            db.rollback()
            dup = _existing_verdict(db, env["idempotencyKey"])
            return dup or {
                "status": "rejected",
                "reasonCode": exc.code,
                "detail": exc.detail,
                "commandId": None,
            }
        return {
            "status": "rejected",
            "reasonCode": exc.code,
            "detail": exc.detail,
            "commandId": row_id,
        }
    except IntegrityError:
        # Lost a race on the unique idempotency key: the other delivery won.
        db.rollback()
        dup = _existing_verdict(db, env["idempotencyKey"])
        return dup or {"status": "duplicate", "commandId": None}
