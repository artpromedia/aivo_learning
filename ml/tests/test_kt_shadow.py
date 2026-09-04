"""CC-32 — the shadow contract between ``aivo-kt`` and the deterministic
mastery owner.

Only a versioned, redacted estimate / provenance record leaves the
runner: kill switch off → abstain; stale skill-graph version / unknown
skill / schema mismatch → closed abstain codes; a runner exception →
``shadow_error`` with no text; the support flag is forced off; the same
window reproduces the same hash and estimate (replay digest); a record
with an identifier, content or free text is refused; submission without
the owner's URL and token is BLOCKED_REAL_ENV; the mastery-svc twin
carries byte-identical vocabularies and computes the same window hash;
the WHOLE loop closes against the imported twin on SQLite (the exact
body ``submit_estimate`` would POST is adjudicated ``recorded`` then
``duplicate``); and the ml module has no write path to any mastery table
(grep gate).
"""

from __future__ import annotations

import ast
import contextlib
import importlib
import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import NOW, package_fixture_artifact, train_fixture_kt

from aivo_ml.kt import features as kt_features
from aivo_ml.kt.features import FeatureWindow, window_for_next
from aivo_ml.kt.shadow import (
    COLD_START_MAX_SKILL_HISTORY,
    FORBIDDEN_KEYS,
    KILL_SWITCH_ENV,
    KILL_SWITCH_ON_VALUES,
    OUTCOMES,
    REASON_CODES,
    SHADOW_SCHEMA,
    STAGES,
    SUBMISSION_ENVELOPE_KEYS,
    T_REL_DAY_ANCHOR,
    KtShadowEstimate,
    KtShadowRunner,
    OwnerWindowEnvelope,
    ShadowRecordRefused,
    SubmissionUnavailable,
    assert_redacted,
    fetch_owner_window,
    log_line,
    shadow_enabled,
    shadow_replay,
    submission_body,
    submit_estimate,
    validate_record,
)

REPO = Path(__file__).resolve().parents[2]
TWIN = REPO / "services" / "mastery-svc" / "src" / "mastery_svc" / "services" / "kt_shadow.py"
KT_SRC = REPO / "ml" / "src" / "aivo_ml" / "kt"
ON = {KILL_SWITCH_ENV: "on"}


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("kt-shadow")
    w = train_fixture_kt(root, kinds=("baseline_logistic",), epochs=2)
    w["artifact"] = package_fixture_artifact(w, "baseline_logistic", root / "bundle")
    w["windows"] = [
        window_for_next(seq, seq.events[-1].skill_id, supported=True)
        for seq in w["dataset"].sequences[:6]
    ]
    return w


def test_kill_switch_is_off_unless_explicitly_on(world):
    assert not shadow_enabled({})
    assert not shadow_enabled({KILL_SWITCH_ENV: "off"})
    assert not shadow_enabled({KILL_SWITCH_ENV: "maybe"})
    for value in KILL_SWITCH_ON_VALUES:
        assert shadow_enabled({KILL_SWITCH_ENV: value})
    runner = KtShadowRunner(world["artifact"], env={})
    record = runner.estimate(world["windows"][0], now=NOW)
    assert record.outcome == "abstained" and record.reason_codes == ["abstained_kill_switch"]
    assert record.estimate_p is None and record.input_window_hash is None
    assert record.model_version == world["artifact"].model_version  # still version-attributed


def test_a_long_lived_runner_reads_the_live_kill_switch_on_every_estimate(world, monkeypatch):
    """The runbook promises ``AIVO_KT_SHADOW=off`` stops the runner at the
    next call: the switch is read from the LIVE environment per estimate,
    never snapshotted at construction (an injected mapping is used as
    given)."""
    monkeypatch.setenv(KILL_SWITCH_ENV, "on")
    runner = KtShadowRunner(world["artifact"])  # no injected env → live os.environ
    window = world["windows"][0]
    assert runner.enabled and runner.estimate(window, now=NOW).outcome == "estimated"
    monkeypatch.setenv(KILL_SWITCH_ENV, "off")  # operator flips the switch mid-life
    assert not runner.enabled
    stopped = runner.estimate(window, now=NOW)
    assert stopped.outcome == "abstained" and stopped.reason_codes == ["abstained_kill_switch"]
    monkeypatch.delenv(KILL_SWITCH_ENV)
    assert runner.estimate(window, now=NOW).reason_codes == ["abstained_kill_switch"]
    monkeypatch.setenv(KILL_SWITCH_ENV, "on")
    assert runner.estimate(window, now=NOW).outcome == "estimated"
    # An injected mapping is a deliberate snapshot (tests / replays) and stays one.
    pinned = KtShadowRunner(world["artifact"], env={KILL_SWITCH_ENV: "on"})
    monkeypatch.setenv(KILL_SWITCH_ENV, "off")
    assert pinned.enabled and pinned.estimate(window, now=NOW).outcome == "estimated"
    assert (
        KtShadowRunner(world["artifact"], env={}).estimate(window, now=NOW).outcome == "abstained"
    )


def test_an_estimate_is_versioned_redacted_independent_and_reproducible(world):
    runner = KtShadowRunner(world["artifact"], env=ON)
    window = world["windows"][0]
    record = runner.estimate(window, window_ref="wr-" + "ab" * 8, now=NOW)
    assert record.outcome == "estimated" and "estimated" in record.reason_codes
    assert 0.0 <= record.estimate_p <= 1.0 and 0.0 <= record.uncertainty <= 1.0
    assert record.model_id == "aivo-kt" and record.served_by == "deterministic"
    assert record.owner_may_ignore is True and record.stage == "offline"
    assert record.artifact_digest == world["artifact"].artifact_digest
    assert record.bundle_digest == world["artifact"].bundle_digest
    assert record.skill_graph_version == world["artifact"].skill_graph_version
    assert record.training_release_id == world["dataset"].release_id
    assert record.training_release_manifest_digest == world["dataset"].release_manifest_digest
    assert record.training_receipt_digest == world["artifact"].receipt_digest
    assert record.feature_schema_version == kt_features.FEATURE_SCHEMA_VERSION
    # The support flag is forced OFF: the hash is that of the independent query.
    independent = FeatureWindow(**{**window.__dict__, "query_supported": False})
    assert record.input_window_hash == independent.window_hash() != window.window_hash()
    assert record.window_event_count == len(window.history)
    assert record.prediction_index == window.prediction_index
    doc = record.to_dict()
    assert validate_record(doc) == []
    assert not (set(doc) & FORBIDDEN_KEYS)
    assert json.loads(log_line(record)) == doc
    # Same window → same record; the replay digest is stable.
    again = runner.estimate(window, window_ref="wr-" + "ab" * 8, now=NOW)
    assert again.to_dict() == doc
    _, d1 = shadow_replay(runner, world["windows"], now=NOW)
    _, d2 = shadow_replay(KtShadowRunner(world["artifact"], env=ON), world["windows"], now=NOW)
    assert d1 == d2 and d1.startswith("sha256:")
    # Cold start is named when the query skill has little history.
    empty = FeatureWindow(**{**window.__dict__, "history": (), "prediction_index": 0})
    cold = runner.estimate(empty, now=NOW)
    assert "cold_start" in cold.reason_codes and cold.query_skill_history_count == 0
    assert (
        cold.uncertainty > record.uncertainty
        or record.query_skill_history_count < COLD_START_MAX_SKILL_HISTORY
    )


def test_stale_version_unknown_skill_schema_mismatch_and_errors_abstain(world):
    runner = KtShadowRunner(world["artifact"], env=ON)
    window = world["windows"][0]
    stale = FeatureWindow(**{**window.__dict__, "skill_graph_version": "sha256:" + "cd" * 32})
    assert runner.estimate(stale, now=NOW).reason_codes == ["abstained_stale_skill_graph_version"]
    unknown = FeatureWindow(**{**window.__dict__, "query_skill_id": "planted.skill"})
    assert runner.estimate(unknown, now=NOW).reason_codes == ["abstained_unknown_skill"]
    schema = FeatureWindow(**{**window.__dict__, "feature_schema_version": "kt-features/0"})
    assert runner.estimate(schema, now=NOW).reason_codes == ["abstained_feature_schema_mismatch"]
    future = FeatureWindow(**{**window.__dict__, "prediction_index": 0})
    assert runner.estimate(future, now=NOW).reason_codes == ["abstained_window_invalid"]

    class _Broken:
        vocabulary = world["artifact"].load_model().vocabulary

        def predict_proba(self, windows):
            raise RuntimeError("planted: learner 12345 email a@b.co")

    broken = KtShadowRunner(world["artifact"], env=ON, model=_Broken())  # type: ignore[arg-type]
    record = broken.estimate(window, now=NOW)
    assert record.outcome == "error" and record.reason_codes == ["shadow_error"]
    assert "planted" not in log_line(record) and "12345" not in log_line(record)
    with pytest.raises(ShadowRecordRefused):
        KtShadowRunner(world["artifact"], env=ON, stage="canary")


@pytest.mark.parametrize(
    ("mutation", "needle"),
    [
        ({"learnerId": "L1"}, "forbidden-key:$.learnerId"),
        ({"history": []}, "forbidden-key:$.history"),
        ({"provenance": {"tenantSurrogate": "x"}}, "forbidden-key:$.provenance.tenantSurrogate"),
        ({"model_version": "contact me at someone@example.com"}, "pii:email"),
        ({"model_version": "a b c d e f g h i j k l m n"}, "free-text:$.model_version"),
        ({"stage": "canary"}, "stage-not-offline-or-shadow"),
        ({"served_by": "aivo-kt"}, "served_by-must-be-deterministic"),
        ({"owner_may_ignore": False}, "owner_may_ignore-must-be-true"),
        ({"model_id": "aivo-policy"}, "model_id-not-aivo-kt"),
        ({"estimate_p": 1.5}, "estimate_p-out-of-range"),
        ({"reason_codes": ["served"]}, "reason-code-unknown:served"),
        ({"artifact_digest": "abc"}, "digest-invalid:artifact_digest"),
        ({"window_ref": "learner-42"}, "window_ref-invalid"),
        ({"schema": "aivo.kt-shadow-estimate/0"}, "schema:"),
    ],
)
def test_validate_record_refuses_identifiers_content_and_open_vocabularies(world, mutation, needle):
    runner = KtShadowRunner(world["artifact"], env=ON)
    doc = runner.estimate(world["windows"][1], now=NOW).to_dict()
    doc.update(mutation)
    issues = validate_record(doc)
    assert any(i.startswith(needle) for i in issues), (needle, issues)
    if any(k in FORBIDDEN_KEYS for k in mutation) or "provenance" in mutation:
        with pytest.raises(ShadowRecordRefused):
            assert_redacted(doc)
    with pytest.raises(ShadowRecordRefused):
        log_line(KtShadowEstimate.from_dict(doc)) if set(mutation) <= set(
            KtShadowEstimate.__dataclass_fields__
        ) else (_ for _ in ()).throw(ShadowRecordRefused(["forbidden"]))


def _envelope(window: FeatureWindow, **over) -> OwnerWindowEnvelope:
    fields = {
        "learner_id": "22222222-2222-4222-8222-222222222222",
        "tenant_id": "33333333-3333-4333-8333-333333333333",
        "skill_id": window.query_skill_id,
        "until": "2026-03-02T11:00:00Z",
        "subject": "math",
        "window": window,
    }
    fields.update(over)
    return OwnerWindowEnvelope(**fields)


def test_submission_without_the_owner_url_and_token_is_blocked_never_faked(world):
    runner = KtShadowRunner(world["artifact"], env=ON)
    window = world["windows"][2]
    record = runner.estimate(window, now=NOW)
    envelope = _envelope(window)
    with pytest.raises(SubmissionUnavailable):
        submit_estimate(record, envelope, env={})
    with pytest.raises(SubmissionUnavailable):
        submit_estimate(record, envelope, env={"AIVO_MASTERY_SVC_URL": "http://owner.invalid"})
    # The READ half of the loop is blocked the same way — the runner never
    # reads an observation log itself and never fakes a window.
    for env in (
        {},
        {"AIVO_MASTERY_SVC_URL": "http://owner.invalid"},
        {"INTERNAL_SERVICE_TOKEN": "t"},
    ):
        with pytest.raises(SubmissionUnavailable):
            fetch_owner_window(
                learner_id="l", tenant_id="t", skill_id="s", until="2026-01-01T00:00:00Z", env=env
            )


def test_the_submission_body_is_the_owners_envelope_and_cannot_drift(world):
    """The body posted to the owner carries EXACTLY the keys the owner's
    ``adjudicate_estimate`` reads (twin constant) — the record under
    ``estimate`` plus the envelope's learner / tenant / skill / until; an
    envelope for another window, or an incomplete one, is refused."""
    runner = KtShadowRunner(world["artifact"], env=ON)
    window = world["windows"][0]
    record = runner.estimate(window, now=NOW)
    body = submission_body(record, _envelope(window))
    assert tuple(body) == SUBMISSION_ENVELOPE_KEYS
    assert body["estimate"] == record.to_dict()
    assert body["learnerId"] and body["tenantId"] and body["skillId"] == window.query_skill_id
    assert body["until"] == "2026-03-02T11:00:00Z" and body["subject"] == "math"
    # The identifiers never leak INTO the record.
    assert not (set(body["estimate"]) & FORBIDDEN_KEYS)
    # An envelope whose window is not the one estimated is refused (ids cannot drift).
    other = world["windows"][1]
    with pytest.raises(ShadowRecordRefused, match="record-window-hash-not-the-envelope-window"):
        submission_body(record, _envelope(other))
    with pytest.raises(ShadowRecordRefused, match="envelope-window-hash-mismatch"):
        submission_body(record, _envelope(window, input_window_hash="sha256:" + "00" * 32))
    for missing in ("learner_id", "tenant_id", "skill_id", "until"):
        with pytest.raises(ShadowRecordRefused, match=f"envelope-missing:{missing}"):
            submission_body(record, _envelope(window, **{missing: ""}))
    # The exact body reaches the wire: httpx.post is called with json=body.
    posted: dict = {}

    class _Response:
        def raise_for_status(self):
            return None

        def json(self):
            return {"status": "recorded"}

    def _post(url, *, json, headers, timeout):
        posted.update({"url": url, "json": json, "headers": headers})
        return _Response()

    import httpx

    original = httpx.post
    httpx.post = _post
    try:
        verdict = submit_estimate(
            record, _envelope(window), owner_url="http://owner.invalid/", service_token="t"
        )
    finally:
        httpx.post = original
    assert verdict == {"status": "recorded"}
    assert posted["url"] == "http://owner.invalid/api/mastery/shadow/kt/estimates"
    assert posted["json"] == body and posted["headers"] == {"x-service-token": "t"}


# ── The mastery-svc twin ─────────────────────────────────────────────


def _twin_constants() -> dict[str, object]:
    tree = ast.parse(TWIN.read_text(encoding="utf-8"))
    out: dict[str, object] = {}
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            try:
                out[node.target.id] = ast.literal_eval(node.value)  # type: ignore[arg-type]
            except (ValueError, TypeError):
                if (
                    isinstance(node.value, ast.Call)
                    and getattr(node.value.func, "id", "") == "frozenset"
                ):
                    out[node.target.id] = frozenset(ast.literal_eval(node.value.args[0]))
        elif (
            isinstance(node, ast.Assign)
            and len(node.targets) == 1
            and isinstance(node.targets[0], ast.Name)
        ):
            with contextlib.suppress(ValueError, TypeError):
                out[node.targets[0].id] = ast.literal_eval(node.value)
    return out


def test_the_mastery_svc_twin_carries_the_same_contract():
    twin = _twin_constants()
    assert twin["SHADOW_SCHEMA"] == SHADOW_SCHEMA
    assert twin["SHADOW_MODEL_ID"] == "aivo-kt"
    assert twin["FEATURE_SCHEMA_VERSION"] == kt_features.FEATURE_SCHEMA_VERSION
    assert twin["KILL_SWITCH_ENV"] == KILL_SWITCH_ENV
    assert tuple(twin["KILL_SWITCH_ON_VALUES"]) == KILL_SWITCH_ON_VALUES
    assert tuple(twin["STAGES"]) == STAGES
    assert tuple(twin["OUTCOMES"]) == OUTCOMES
    assert tuple(twin["REASON_CODES"]) == REASON_CODES
    assert twin["FORBIDDEN_KEYS"] == FORBIDDEN_KEYS
    assert twin["MAX_SEQUENCE_LEN"] == kt_features.MAX_SEQUENCE_LEN
    assert tuple(twin["LATENCY_BUCKET_FLOORS_S"]) == kt_features.LATENCY_BUCKET_FLOORS_S
    assert twin["HINTS_CAP"] == kt_features.HINTS_CAP
    assert twin["DIFFICULTY_ENUM"] == kt_features.DIFFICULTY_ENUM
    assert twin["OWNER_DISPOSITION"] == "ignored"
    # tRelDay anchoring is a pin of the seam: both sides name the same rule.
    assert twin["T_REL_DAY_ANCHOR"] == T_REL_DAY_ANCHOR
    assert twin["WINDOW_ENDPOINT"].startswith("GET /api/mastery/shadow/kt/window/")
    # The submission envelope is the same on both sides.
    assert tuple(twin["SUBMISSION_ENVELOPE_KEYS"]) == SUBMISSION_ENVELOPE_KEYS


def _load_twin():
    # The owner's module imports its ORM models; import the service package itself.
    svc_src = REPO / "services" / "mastery-svc" / "src"
    if str(svc_src) not in sys.path:
        sys.path.insert(0, str(svc_src))
    module = importlib.import_module("mastery_svc.services.kt_shadow")
    assert Path(module.__file__).resolve() == TWIN.resolve()
    return module


def test_the_owner_rebuilt_window_hashes_exactly_like_the_ml_window(world):
    twin = _load_twin()
    seq = world["dataset"].sequences[0]
    canonical_events = [e.to_dict() for e in seq.events]
    owner = twin.OwnerWindow.from_events(
        canonical_events,
        skill_id=seq.events[-1].skill_id,
        skill_graph_version=seq.skill_graph_version,
        subject=seq.subject,
        until=__import__("datetime").datetime(2026, 9, 1),
    )
    ml_window = window_for_next(seq, seq.events[-1].skill_id)
    assert owner.hash == ml_window.window_hash()
    assert owner.canonical == ml_window.to_canonical()
    assert FeatureWindow.from_canonical(owner.canonical).window_hash() == owner.hash
    # The window endpoint's document round-trips into the runner's FeatureWindow
    # under the pinned anchoring rule (what fetch_owner_window does after the GET).
    assert twin.T_REL_DAY_ANCHOR == T_REL_DAY_ANCHOR
    # The numeric anchoring rule itself (day 0 = the first KEPT observation of
    # the window) is proven on the owner's side (services/mastery-svc/tests/
    # test_kt_shadow.py::test_t_rel_day_is_anchored_on_the_first_kept_observation…);
    # the SYNTHETIC fixture here is not an extractor output and pins nothing.
    # Encodings agree on every value.
    for raw in (None, 0, 4_999, 5_000, 60_000, 300_000, -1):
        assert twin.latency_bucket(raw) == kt_features.latency_bucket(raw)
    for raw in (None, 0, 2, 3, 9, -1):
        assert twin.hints_capped(raw) == kt_features.hints_capped(raw)
    for raw in (None, "easy", "Medium", "hard", "x"):
        assert twin.difficulty_enum(raw) == kt_features.difficulty_enum(raw)
    # The owner validates the runner's record with the same verdicts.
    runner = KtShadowRunner(world["artifact"], env=ON)
    doc = runner.estimate(world["windows"][0], now=NOW).to_dict()
    assert twin.validate_estimate_record(doc) == []
    assert twin.validate_estimate_record({**doc, "stage": "canary"}) != []


def test_the_whole_shadow_loop_closes_against_the_imported_owner_on_sqlite(world, monkeypatch):
    """fetch_owner_window → KtShadowRunner.estimate → submit_estimate, with
    the OWNER's own functions behind the two HTTP calls (monkeypatched
    ``httpx.get`` / ``httpx.post`` hand the exact request to the imported
    twin on a SQLite session seeded with an observation log): the window
    document round-trips, the record's hash is the owner's, the exact
    body ``submit_estimate`` builds is adjudicated ``recorded``, a replay
    is ``duplicate``, and the canonical mastery rows are untouched."""
    from datetime import datetime, timedelta

    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    twin = _load_twin()
    from mastery_svc.models import shadow_estimates, tables  # noqa: F401 — register on Base
    from mastery_svc.models.database import Base
    from mastery_svc.models.tables import LearnerSkillMastery, MasteryObservation

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine)()
    artifact = world["artifact"]
    skills = list(artifact.load_model().vocabulary.skills)[:3]
    learner = "22222222-2222-4222-8222-222222222222"
    tenant = "33333333-3333-4333-8333-333333333333"
    t0 = datetime(2026, 3, 1, 10, 0, 0)
    for i in range(7):
        db.add(
            MasteryObservation(
                learner_id=learner,
                tenant_id=tenant,
                skill_id=skills[i % len(skills)],
                subject="math",
                correct=i % 3 != 0,
                difficulty=["easy", "medium", "hard", None][i % 4],
                latency_ms=3_000 * (i + 1),
                supported=i == 2,
                hints_used=i % 3,
                event_id=f"loop-e{i}",
                model_version="bkt-v1",
                created_at=t0 + timedelta(hours=i),
            )
        )
    db.add(
        LearnerSkillMastery(
            learner_id=learner,
            tenant_id=tenant,
            skill_id=skills[0],
            subject="math",
            p_mastery=0.4,
            n_obs=3,
            model_version="bkt-v1",
        )
    )
    db.commit()
    canonical_before = [
        (r.learner_id, r.skill_id, r.p_mastery, r.model_version, r.n_obs, r.updated_at)
        for r in db.query(LearnerSkillMastery).all()
    ]
    monkeypatch.setenv(KILL_SWITCH_ENV, "on")
    monkeypatch.setenv(twin.SKILL_GRAPH_VERSION_ENV, artifact.skill_graph_version)
    until = (t0 + timedelta(hours=6, minutes=30)).isoformat() + "Z"
    owner_now = datetime(2026, 3, 2, 12, 0, 0)
    import httpx

    class _Response:
        def __init__(self, payload):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    calls: list[dict] = []

    def _get(url, *, params, headers, timeout):
        assert headers == {"x-service-token": "t"}
        _, tail = url.split("/api/mastery/shadow/kt/window/")
        learner_id, skill_id = tail.split("/")
        calls.append({"get": url, "params": dict(params)})
        return _Response(
            twin.owner_window_for_runner(
                db,
                learner_id=learner_id,
                tenant_id=params.get("tenantId"),
                skill_id=skill_id,
                subject=params.get("subject"),
                until_raw=params.get("until"),
                now=owner_now,
            )
        )

    def _post(url, *, json, headers, timeout):
        assert url.endswith("/api/mastery/shadow/kt/estimates")
        calls.append({"post": url, "json": json})
        return _Response(twin.adjudicate_estimate(db, json, now=owner_now))

    monkeypatch.setattr(httpx, "get", _get)
    monkeypatch.setattr(httpx, "post", _post)
    common = {"owner_url": "http://owner.invalid", "service_token": "t"}
    envelope = fetch_owner_window(
        learner_id=learner,
        tenant_id=tenant,
        skill_id=skills[0],
        until=until,
        subject="math",
        **common,
    )
    assert envelope.window.window_hash() == envelope.input_window_hash
    assert envelope.doc["tRelDayAnchor"] == T_REL_DAY_ANCHOR and len(envelope.window.history) == 7
    assert "learnerId" not in str(envelope.doc["window"]) and learner not in str(envelope.doc)
    assert [e.t_rel_day for e in envelope.window.history] == [0] * 7  # first kept obs = day 0
    runner = KtShadowRunner(artifact, env=ON)
    record = runner.estimate(envelope.window, now=NOW)
    assert record.outcome == "estimated" and record.input_window_hash == envelope.input_window_hash
    verdict = submit_estimate(record, envelope, **common)
    assert verdict["status"] == "recorded" and verdict["recorded"] is True
    assert verdict["ownerDisposition"] == "ignored" and verdict["servedBy"] == "deterministic"
    assert verdict["comparison"]["deterministicP"] == 0.4
    assert tuple(calls[-1]["json"]) == SUBMISSION_ENVELOPE_KEYS
    assert (
        calls[-1]["json"]["until"] == envelope.until and calls[-1]["json"]["learnerId"] == learner
    )
    replay = submit_estimate(record, envelope, **common)
    assert replay["status"] == "duplicate" and replay["recorded"] is False
    from mastery_svc.models.shadow_estimates import ShadowModelEstimate

    rows = db.query(ShadowModelEstimate).all()
    assert len(rows) == 1 and rows[0].artifact_digest == artifact.artifact_digest
    assert rows[0].input_window_hash == envelope.input_window_hash and rows[0].tenant_id == tenant
    assert rows[0].estimate_p == record.estimate_p and rows[0].owner_disposition == "ignored"
    # Nothing canonical moved.
    assert [
        (r.learner_id, r.skill_id, r.p_mastery, r.model_version, r.n_obs, r.updated_at)
        for r in db.query(LearnerSkillMastery).all()
    ] == canonical_before
    # The owner refuses the same body under another tenant, and the kill
    # switch stops both halves of the loop at the next call.
    with pytest.raises(twin.ShadowEstimateRejected) as exc:
        twin.adjudicate_estimate(db, {**calls[-1]["json"], "tenantId": "6" * 8}, now=owner_now)
    assert exc.value.code == "CROSS_TENANT_ID"
    monkeypatch.setenv(KILL_SWITCH_ENV, "off")
    with pytest.raises(twin.ShadowEstimateRejected) as exc:
        fetch_owner_window(
            learner_id=learner, tenant_id=tenant, skill_id=skills[0], until=until, **common
        )
    assert exc.value.code == "SHADOW_DISABLED"
    assert KtShadowRunner(artifact).estimate(envelope.window, now=NOW).reason_codes == [
        "abstained_kill_switch"
    ]
    db.close()


# ── Structural: no write path from the model to any mastery table ────

_FORBIDDEN_TOKENS = (
    "mastery_store",
    "learner_skill_mastery",
    "brain_states",
    "mastery_observations",
    "sqlalchemy",
    "psycopg",
    "INSERT INTO",
    "UPDATE ",
    "db.add(",
    "db.commit(",
    "session.commit(",
)


def test_the_kt_package_has_no_write_path_to_brain_or_mastery_tables():
    offenders: list[str] = []
    for path in sorted(KT_SRC.glob("*.py")):
        text = path.read_text(encoding="utf-8")
        code = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("#"))
        for token in _FORBIDDEN_TOKENS:
            for match in re.finditer(re.escape(token), code):
                line = code[: match.start()].count("\n") + 1
                # Prose in docstrings that NAMES the rule is allowed; code is not.
                snippet = code.splitlines()[line - 1]
                if '"""' in snippet or snippet.lstrip().startswith(("*", "-", "(")):
                    continue
                if token in (
                    "mastery_store",
                    "learner_skill_mastery",
                    "brain_states",
                    "mastery_observations",
                ) and (
                    "withdraw" in snippet
                    or "never" in snippet
                    or "only" in snippet
                    or "recomputes" in snippet
                ):
                    continue
                offenders.append(f"{path.name}:{line}:{token}")
    assert offenders == [], offenders
    # The comparator imports the owner's BKT by path for READ-ONLY numerics; nothing else of the owner.
    models_text = (KT_SRC / "models.py").read_text(encoding="utf-8")
    assert "bkt.py" in models_text and "mastery_store" not in models_text
    shadow_text = (KT_SRC / "shadow.py").read_text(encoding="utf-8")
    assert "httpx.post" in shadow_text and "/api/mastery/shadow/kt/estimates" in shadow_text
    assert (
        "/api/mastery/observe" not in shadow_text and "/api/mastery/observations" not in shadow_text
    )
