"""Shadow inference contract between ``aivo-kt`` and the deterministic
mastery owner (``services/mastery-svc``) — CC-32.

The owner (BKT/DKT in mastery-svc) keeps writing official mastery. The
shadow runner estimates independent mastery for a minimized
:class:`FeatureWindow` the owner built from ITS OWN observation log and
emits ONLY a versioned estimate / provenance record: model version,
artifact + bundle digests, feature-schema version, skill-graph version,
training release id + manifest digest + receipt digest, the input window
hash, the estimate and its uncertainty width, closed reason codes, and an
opaque ``window_ref`` the owner minted (never a learner id). The owner
recomputes the window hash from its own log, validates every pin
(``services/mastery-svc/src/mastery_svc/services/kt_shadow.py`` — the
contract twin, byte-identical vocabularies) and records the estimate as
a provenance row it MAY IGNORE. Nothing in this module can reach a
mastery table.

Honesty rules (every one tested):

* kill switch ``AIVO_KT_SHADOW``: the shadow runs ONLY when it is
  explicitly ``on``; unset or ``off`` → every record is
  ``abstained_kill_switch`` (fail closed);
* a window under another skill-graph version → ``abstained_stale_skill_graph_version``;
  a skill outside the pinned vocabulary → ``abstained_unknown_skill``;
* the estimate is ALWAYS the independent-mastery query (support flag
  forced off) so a scaffolded success can never become independent
  evidence through the shadow;
* a runner exception is a record with ``shadow_error`` and no traceback
  text — invisible to the served decision;
* :func:`assert_redacted` refuses a record carrying any identifier key,
  content key, PII pattern, holdout marker or free text;
* the same window always yields the same hash and the same estimate
  (:func:`shadow_replay` returns a replay digest);
* the LOOP is one envelope: :func:`fetch_owner_window` returns an
  :class:`OwnerWindowEnvelope` (the owner's canonical window plus the
  learner / tenant / skill / ``until`` the request was made for) and
  :func:`submit_estimate` posts exactly the body the owner's
  ``adjudicate_estimate`` reads (:data:`SUBMISSION_ENVELOPE_KEYS`, twin
  constant on the owner side) — the identifiers and the prediction time
  travel with the envelope and cannot drift from the window that was
  estimated (:func:`submission_body` refuses a hash that is not the
  envelope's).
"""

from __future__ import annotations

import json
import os
import re
from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any

from aivo_ml.corpus.release_gates import LEARNER_IDENTIFIER_PATTERNS
from aivo_ml.corpus.scanners import PII_PATTERNS
from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.evals.holdouts import holdout_marker_hits
from aivo_ml.kt import KT_MODEL_ID
from aivo_ml.kt.artifact import KtArtifact
from aivo_ml.kt.features import (
    FEATURE_SCHEMA_VERSION,
    MAX_SEQUENCE_LEN,
    FeatureWindow,
    digest_of,
    uncertainty_width,
)
from aivo_ml.kt.models import KtModel

SHADOW_SCHEMA = "aivo.kt-shadow-estimate/1"
SHADOW_VERSION = "1.0.0"
KILL_SWITCH_ENV = "AIVO_KT_SHADOW"
KILL_SWITCH_ON_VALUES: tuple[str, ...] = ("on", "1", "true", "yes", "enabled")
SERVED_BY = "deterministic"
ESTIMATE_KIND = "independent_mastery"
STAGES: tuple[str, ...] = ("offline", "shadow")
OUTCOMES: tuple[str, ...] = ("estimated", "abstained", "error")
REASON_CODES: tuple[str, ...] = (
    "estimated",
    "cold_start",
    "history_at_cap",
    "abstained_kill_switch",
    "abstained_stale_skill_graph_version",
    "abstained_unknown_skill",
    "abstained_feature_schema_mismatch",
    "abstained_window_invalid",
    "shadow_error",
)
#: Fewer than this many prior observations on the query skill = cold start.
COLD_START_MAX_SKILL_HISTORY = 5
#: How ``tRelDay`` is anchored on BOTH sides of the seam (byte-identical to
#: mastery_svc.services.kt_shadow.T_REL_DAY_ANCHOR): whole days since the
#: first KEPT observation of the learner BEFORE ``until`` (same learner,
#: same subject filter, access-barrier rows excluded, strictly before the
#: prediction time) — computed BEFORE the history is capped to the most
#: recent :data:`MAX_SEQUENCE_LEN` events (``pre-cap``), exactly as the
#: training sequences anchor (``tRelDay`` = days since the learner
#: surrogate's first released observation; :meth:`KtSequence.capped`
#: keeps it). So the first event of a window whose history exceeded the
#: cap is NOT day 0. The CC-21 extractor (HOLD) must anchor the same way.
T_REL_DAY_ANCHOR = "whole-days-since-first-kept-observation-before-until-pre-cap"
#: The body ``submit_estimate`` POSTs — exactly the keys the owner's
#: ``adjudicate_estimate`` reads (twin constant, parity-tested both ways).
SUBMISSION_ENVELOPE_KEYS: tuple[str, ...] = (
    "estimate",
    "learnerId",
    "tenantId",
    "skillId",
    "subject",
    "until",
)

#: Keys that must never appear in an estimate record (identifiers, raw
#: history, text), on top of the house content-field list.
FORBIDDEN_KEYS: frozenset[str] = frozenset(
    {
        "learnerId",
        "learner_id",
        "studentId",
        "student_id",
        "tenantId",
        "tenant_id",
        "userId",
        "user_id",
        "sessionId",
        "session_id",
        "lessonSessionId",
        "email",
        "name",
        "familyId",
        "schoolId",
        "districtId",
        "learnerSurrogate",
        "learner_surrogate",
        "tenantSurrogate",
        "tenant_surrogate",
        "history",
        "events",
        "window",
        "observations",
        "text",
    }
)
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_WINDOW_REF_RE = re.compile(r"^wr-[0-9a-f]{16,64}$")
_MAX_WORDS = 12


class ShadowRecordRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("shadow record refused: " + "; ".join(issues))
        self.issues = list(issues)


class SubmissionUnavailable(RuntimeError):
    """No owner endpoint / credential configured (BLOCKED_REAL_ENV)."""


def shadow_enabled(env: Mapping[str, str] | None = None) -> bool:
    source = env if env is not None else os.environ
    return (source.get(KILL_SWITCH_ENV, "") or "").strip().lower() in KILL_SWITCH_ON_VALUES


@dataclass
class KtShadowEstimate:
    schema: str = SHADOW_SCHEMA
    version: str = SHADOW_VERSION
    outcome: str = "abstained"
    model_id: str = KT_MODEL_ID
    model_version: str = ""
    model_kind: str = ""
    artifact_digest: str = ""
    bundle_digest: str = ""
    feature_schema_version: str = FEATURE_SCHEMA_VERSION
    skill_graph_version: str = ""
    training_release_id: str = ""
    training_release_manifest_digest: str = ""
    training_receipt_digest: str = ""
    stage: str = "offline"
    served_by: str = SERVED_BY
    owner_may_ignore: bool = True
    estimate_kind: str = ESTIMATE_KIND
    window_ref: str | None = None
    input_window_hash: str | None = None
    window_event_count: int | None = None
    query_skill_history_count: int | None = None
    prediction_index: int | None = None
    estimate_p: float | None = None
    uncertainty: float | None = None
    reason_codes: list[str] = field(default_factory=list)
    produced_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> KtShadowEstimate:
        fields = {k: v for k, v in raw.items() if k in cls.__dataclass_fields__}
        record = cls(**fields)  # type: ignore[arg-type]
        record.reason_codes = list(record.reason_codes or [])
        return record


def assert_redacted(record: Mapping[str, Any]) -> None:
    """Refuse a record that carries content, identifiers, PII, a holdout
    marker or free text anywhere (any depth)."""
    issues: list[str] = []
    issues.extend(f"content-field:{p}" for p in content_field_leaks(dict(record)))
    stack: list[tuple[str, Any]] = [("$", record)]
    while stack:
        path, current = stack.pop()
        if isinstance(current, Mapping):
            for key, value in current.items():
                if str(key) in FORBIDDEN_KEYS:
                    issues.append(f"forbidden-key:{path}.{key}")
                stack.append((f"{path}.{key}", value))
        elif isinstance(current, (list, tuple)):
            stack.extend((f"{path}[{i}]", v) for i, v in enumerate(current))
        elif isinstance(current, str):
            if holdout_marker_hits(current):
                issues.append(f"holdout-marker:{path}")
            for name, pattern in (*PII_PATTERNS, *LEARNER_IDENTIFIER_PATTERNS):
                if pattern.search(current):
                    issues.append(f"pii:{name}:{path}")
            if len(current.split()) > _MAX_WORDS:
                issues.append(f"free-text:{path}")
    if issues:
        raise ShadowRecordRefused(sorted(dict.fromkeys(issues)))


def validate_record(record: Mapping[str, Any]) -> list[str]:
    """Structural issues with a record (closed vocabularies, pins, hash
    shape, served_by, the estimate range, redaction)."""
    issues: list[str] = []
    if record.get("schema") != SHADOW_SCHEMA:
        issues.append(f"schema:{record.get('schema')!r}")
    if record.get("outcome") not in OUTCOMES:
        issues.append(f"outcome:{record.get('outcome')!r}")
    if record.get("model_id") != KT_MODEL_ID:
        issues.append(f"model_id-not-aivo-kt:{record.get('model_id')!r}")
    if record.get("served_by") != SERVED_BY:
        issues.append("served_by-must-be-deterministic")
    if record.get("owner_may_ignore") is not True:
        issues.append("owner_may_ignore-must-be-true")
    if record.get("stage") not in STAGES:
        issues.append(f"stage-not-offline-or-shadow:{record.get('stage')!r}")
    if record.get("estimate_kind") != ESTIMATE_KIND:
        issues.append(f"estimate_kind:{record.get('estimate_kind')!r}")
    if record.get("feature_schema_version") != FEATURE_SCHEMA_VERSION:
        issues.append(f"feature_schema_version:{record.get('feature_schema_version')!r}")
    codes = record.get("reason_codes") or []
    if not isinstance(codes, list) or not codes:
        issues.append("reason_codes-empty")
    else:
        issues.extend(f"reason-code-unknown:{c}" for c in codes if c not in REASON_CODES)
    ref = record.get("window_ref")
    if ref is not None and (not isinstance(ref, str) or not _WINDOW_REF_RE.match(ref)):
        issues.append("window_ref-invalid")
    for key in ("model_version", "skill_graph_version", "training_release_id"):
        if not str(record.get(key) or "").strip():
            issues.append(f"missing:{key}")
    for key in (
        "artifact_digest",
        "bundle_digest",
        "training_release_manifest_digest",
        "training_receipt_digest",
    ):
        if not _DIGEST_RE.match(str(record.get(key) or "")):
            issues.append(f"digest-invalid:{key}")
    hash_value = record.get("input_window_hash")
    p = record.get("estimate_p")
    if record.get("outcome") == "estimated":
        if not isinstance(hash_value, str) or not _DIGEST_RE.match(hash_value):
            issues.append("input_window_hash-invalid")
        if not isinstance(p, (int, float)) or isinstance(p, bool) or not 0.0 <= float(p) <= 1.0:
            issues.append("estimate_p-out-of-range")
        u = record.get("uncertainty")
        if not isinstance(u, (int, float)) or isinstance(u, bool) or not 0.0 <= float(u) <= 1.0:
            issues.append("uncertainty-out-of-range")
        count = record.get("window_event_count")
        if not isinstance(count, int) or isinstance(count, bool) or count < 0:
            issues.append("window_event_count-invalid")
        if "estimated" not in codes:
            issues.append("estimated-record-without-estimated-code")
    else:
        if p is not None:
            issues.append("estimate-present-on-non-estimated-record")
        if hash_value is not None:
            issues.append("input_window_hash-present-on-non-estimated-record")
    try:
        assert_redacted(record)
    except ShadowRecordRefused as exc:
        issues.extend(exc.issues)
    return sorted(dict.fromkeys(issues))


def independent_window(window: FeatureWindow) -> FeatureWindow:
    """The same window with the query support flag forced OFF — the only
    query the shadow ever estimates."""
    if not window.query_supported:
        return window
    return FeatureWindow(
        skill_graph_version=window.skill_graph_version,
        history=window.history,
        query_skill_id=window.query_skill_id,
        query_supported=False,
        prediction_index=window.prediction_index,
        feature_schema_version=window.feature_schema_version,
    )


class KtShadowRunner:
    """Estimates independent mastery for owner-built windows and emits
    ONLY the validated, redacted record. It never returns anything the
    owner could mistake for official state."""

    def __init__(
        self,
        artifact: KtArtifact,
        *,
        env: Mapping[str, str] | None = None,
        stage: str = "offline",
        model: KtModel | None = None,
    ) -> None:
        if stage not in STAGES:
            raise ShadowRecordRefused([f"stage-not-offline-or-shadow:{stage}"])
        self.artifact = artifact
        # An injected mapping is used as given (tests, replays); otherwise the
        # LIVE process environment is consulted on EVERY estimate so that
        # ``AIVO_KT_SHADOW=off`` stops a long-lived runner at the next call —
        # never a snapshot taken at construction.
        self._env: Mapping[str, str] | None = dict(env) if env is not None else None
        self.stage = stage
        self._model = model

    @property
    def env(self) -> Mapping[str, str]:
        return self._env if self._env is not None else os.environ

    @property
    def enabled(self) -> bool:
        return shadow_enabled(self._env)

    @property
    def model(self) -> KtModel:
        if self._model is None:
            self._model = self.artifact.load_model()
        return self._model

    def _base(self, window_ref: str | None, now: str) -> KtShadowEstimate:
        manifest = self.artifact.manifest
        return KtShadowEstimate(
            model_version=self.artifact.model_version,
            model_kind=self.artifact.model_kind,
            artifact_digest=self.artifact.artifact_digest,
            bundle_digest=self.artifact.bundle_digest,
            skill_graph_version=self.artifact.skill_graph_version,
            training_release_id=self.artifact.training_release_id,
            training_release_manifest_digest=self.artifact.training_release_manifest_digest,
            training_receipt_digest=str(manifest["receiptDigest"]),
            stage=self.stage,
            window_ref=window_ref,
            produced_at=now or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        )

    def estimate(
        self, window: FeatureWindow, *, window_ref: str | None = None, now: str = ""
    ) -> KtShadowEstimate:
        record = self._base(window_ref, now)
        if not self.enabled:
            record.outcome = "abstained"
            record.reason_codes = ["abstained_kill_switch"]
            return self._emit(record)
        independent = independent_window(window)
        try:
            issues = independent.issues(self.model.vocabulary)
            if issues:
                record.outcome = "abstained"
                record.reason_codes = [_abstain_code(issues)]
                return self._emit(record)
            p = self.model.predict_proba([independent])[0]
        except Exception:  # a shadow failure must be invisible to the owner's decision
            record.outcome = "error"
            record.reason_codes = ["shadow_error"]
            return self._emit(record)
        skill_history = sum(
            1 for e in independent.history if e.skill_id == independent.query_skill_id
        )
        codes = ["estimated"]
        if skill_history < COLD_START_MAX_SKILL_HISTORY:
            codes.append("cold_start")
        if len(independent.history) >= MAX_SEQUENCE_LEN:
            codes.append("history_at_cap")
        record.outcome = "estimated"
        record.input_window_hash = independent.window_hash()
        record.window_event_count = len(independent.history)
        record.query_skill_history_count = skill_history
        record.prediction_index = independent.prediction_index
        record.estimate_p = round(float(p), 6)
        record.uncertainty = uncertainty_width(float(p), skill_history)
        record.reason_codes = codes
        return self._emit(record)

    @staticmethod
    def _emit(record: KtShadowEstimate) -> KtShadowEstimate:
        issues = validate_record(record.to_dict())
        if issues:
            raise ShadowRecordRefused(issues)
        return record


def _abstain_code(issues: Sequence[str]) -> str:
    joined = " ".join(issues)
    if "stale-skill-graph-version" in joined:
        return "abstained_stale_skill_graph_version"
    if "feature-schema-version-mismatch" in joined:
        return "abstained_feature_schema_mismatch"
    if "not-in-vocabulary" in joined:
        return "abstained_unknown_skill"
    return "abstained_window_invalid"


def log_line(record: KtShadowEstimate) -> str:
    """The ONLY serialisation for logs: validated, redacted, canonical."""
    doc = record.to_dict()
    issues = validate_record(doc)
    if issues:
        raise ShadowRecordRefused(issues)
    return json.dumps(doc, sort_keys=True, separators=(",", ":"))


def shadow_replay(
    runner: KtShadowRunner, windows: Sequence[FeatureWindow], *, now: str = ""
) -> tuple[list[KtShadowEstimate], str]:
    """Estimate every window and return the records with a REPLAY digest
    over (window hash, estimate, uncertainty, reason codes) — the same
    artifact over the same windows must reproduce it byte for byte."""
    records = [runner.estimate(w, now=now) for w in windows]
    digest = digest_of(
        [
            {
                "hash": r.input_window_hash,
                "p": r.estimate_p,
                "u": r.uncertainty,
                "codes": list(r.reason_codes),
                "outcome": r.outcome,
            }
            for r in records
        ]
    )
    return records, digest


@dataclass(frozen=True)
class OwnerWindowEnvelope:
    """What one shadow-loop iteration is ABOUT: the owner-built canonical
    window and the learner / tenant / skill / prediction time it was
    requested for. The identifiers live here (the request side) and never
    in the estimate record; :func:`submit_estimate` takes the envelope so
    the body it posts names exactly the learner, tenant, skill and
    ``until`` whose window was estimated."""

    learner_id: str
    tenant_id: str
    skill_id: str
    until: str
    window: FeatureWindow
    subject: str | None = None
    #: The owner's own hash of ``window`` (``inputWindowHash``); ``None`` for
    #: an envelope assembled without the owner's document.
    input_window_hash: str | None = None
    #: The owner's full window document (no identifier inside it).
    doc: Mapping[str, Any] = field(default_factory=dict)

    def issues(self) -> list[str]:
        out: list[str] = []
        for key in ("learner_id", "tenant_id", "skill_id", "until"):
            if not str(getattr(self, key) or "").strip():
                out.append(f"envelope-missing:{key}")
        if self.input_window_hash is not None and self.input_window_hash != (
            self.window.window_hash()
        ):
            out.append("envelope-window-hash-mismatch")
        return out


def submission_body(record: KtShadowEstimate, envelope: OwnerWindowEnvelope) -> dict[str, Any]:
    """The exact JSON body the owner's intake reads: the validated record
    under ``estimate`` plus the envelope's identifiers and ``until``
    (:data:`SUBMISSION_ENVELOPE_KEYS`). Refuses an envelope that is not
    the one the record was estimated on (hash mismatch) — the ids cannot
    drift from the window."""
    payload = record.to_dict()
    issues = validate_record(payload)
    issues.extend(envelope.issues())
    if record.outcome == "estimated":
        # The runner always estimates the INDEPENDENT query (support flag
        # forced off), so the record's hash is that of the envelope window
        # with the flag off — the owner's window carries it off already.
        expected = independent_window(envelope.window).window_hash()
        if record.input_window_hash != expected:
            issues.append("record-window-hash-not-the-envelope-window")
    if issues:
        raise ShadowRecordRefused(sorted(dict.fromkeys(issues)))
    body: dict[str, Any] = {
        "estimate": payload,
        "learnerId": envelope.learner_id,
        "tenantId": envelope.tenant_id,
        "skillId": envelope.skill_id,
        "subject": envelope.subject,
        "until": envelope.until,
    }
    assert tuple(body) == SUBMISSION_ENVELOPE_KEYS
    return body


def _owner_endpoint(
    *,
    what: str,
    owner_url: str | None,
    service_token: str | None,
    env: Mapping[str, str] | None,
) -> tuple[str, str]:
    source = env if env is not None else os.environ
    url = owner_url or source.get("AIVO_MASTERY_SVC_URL", "")
    token = service_token or source.get("INTERNAL_SERVICE_TOKEN", "")
    if not url or not token:
        raise SubmissionUnavailable(
            f"AIVO_MASTERY_SVC_URL and INTERNAL_SERVICE_TOKEN are required to {what} "
            "(BLOCKED_REAL_ENV here)"
        )
    return url.rstrip("/"), token


def fetch_owner_window(
    *,
    learner_id: str,
    tenant_id: str,
    skill_id: str,
    until: str,
    subject: str | None = None,
    owner_url: str | None = None,
    service_token: str | None = None,
    env: Mapping[str, str] | None = None,
    timeout_seconds: float = 10.0,
) -> OwnerWindowEnvelope:
    """The READ half of the shadow loop: ask the mastery owner for ITS
    canonical minimized window (``GET /api/mastery/shadow/kt/window/…``)
    and return it as an :class:`OwnerWindowEnvelope` — the runner never
    reads an observation log itself. The learner / tenant identifiers
    travel in the request and the envelope only; the window carries none.
    Without the owner URL and the service token this is BLOCKED_REAL_ENV
    and raises — nothing is faked."""
    url, token = _owner_endpoint(
        what="fetch an owner window from the mastery owner",
        owner_url=owner_url,
        service_token=service_token,
        env=env,
    )
    import httpx

    response = httpx.get(
        url + f"/api/mastery/shadow/kt/window/{learner_id}/{skill_id}",
        params={"until": until, "tenantId": tenant_id, **({"subject": subject} if subject else {})},
        headers={"x-service-token": token},
        timeout=timeout_seconds,
    )
    response.raise_for_status()
    doc = dict(response.json())
    if doc.get("tRelDayAnchor") != T_REL_DAY_ANCHOR:
        raise ShadowRecordRefused([f"t-rel-day-anchor-mismatch:{doc.get('tRelDayAnchor')}"])
    window = FeatureWindow.from_canonical(doc.get("window") or {})
    if window.window_hash() != doc.get("inputWindowHash"):
        raise ShadowRecordRefused(["owner-window-hash-mismatch"])
    return OwnerWindowEnvelope(
        learner_id=learner_id,
        tenant_id=tenant_id,
        skill_id=skill_id,
        until=str(doc.get("until") or until),
        subject=subject,
        window=window,
        input_window_hash=str(doc["inputWindowHash"]),
        doc=doc,
    )


def submit_estimate(
    record: KtShadowEstimate,
    envelope: OwnerWindowEnvelope,
    *,
    owner_url: str | None = None,
    service_token: str | None = None,
    env: Mapping[str, str] | None = None,
    timeout_seconds: float = 10.0,
) -> dict[str, Any]:
    """POST :func:`submission_body` to the mastery owner's shadow intake
    (``POST /api/mastery/shadow/kt/estimates``). Without the owner URL and
    the service token this is BLOCKED_REAL_ENV and raises — nothing is
    faked."""
    url, token = _owner_endpoint(
        what="submit a shadow estimate to the mastery owner",
        owner_url=owner_url,
        service_token=service_token,
        env=env,
    )
    body = submission_body(record, envelope)
    import httpx

    response = httpx.post(
        url + "/api/mastery/shadow/kt/estimates",
        json=body,
        headers={"x-service-token": token},
        timeout=timeout_seconds,
    )
    response.raise_for_status()
    return dict(response.json())
