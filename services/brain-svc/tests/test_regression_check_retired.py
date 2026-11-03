"""E3(a) — `POST /{learner_id}/regression-check` is retired (410 Gone).

The route emitted `regression_check` signals to recommendation-svc, but
nothing in the repo or infra ever called it. Regression is now detected
continuously by recommendation-svc's Main Brain monitor (event-driven after
every lesson's evidence + an hourly fleet-safe sweep), from the lesson
evidence production always writes, with multi-session rules a single
session can never trip. A second, uncalled detector with its own (weaker,
snapshot-diff) thresholds is a competing authority, so it is retired:

  - learner scope is still enforced first (unrelated callers keep their
    403 — pinned in test_brain_access_control.py);
  - verified callers get 410 with a pointer to the monitor;
  - the route writes NOTHING: no causal_analyses rows, no outbox signal
    (the retained, gate-pinned emitter is never invoked), no commit, and no
    mastery-svc read;
  - the route-only detectors (snapshot diff, model-series scan) are gone,
    so nothing can re-wire a second detector by accident. The durable
    signal MAPPING stays (pinned by `pnpm main-brain:invariants` and
    test_regression_signal_mapping.py) for any future producer.
"""
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import brain_svc.routes.brain as brain_routes
from brain_svc.routes.brain import check_regression
from tests.test_brain_access_control import (
    ACCEPTED_TEACHER,
    LEARNER_ID,
    PARENT,
    _fake_db,
)


def _writes(db: MagicMock) -> list[str]:
    out = []
    for call in db.execute.call_args_list:
        sql = str(call.args[0]) if call.args else ""
        upper = sql.upper()
        if "INSERT" in upper or "UPDATE" in upper or "DELETE" in upper:
            out.append(sql)
    return out


@pytest.mark.asyncio
@pytest.mark.parametrize("model_on", [False, True])
@pytest.mark.parametrize("caller", [PARENT, ACCEPTED_TEACHER], ids=["parent", "teacher"])
async def test_verified_callers_get_410_and_nothing_is_written(monkeypatch, caller, model_on):
    if model_on:
        monkeypatch.setenv("AIVO_MASTERY_MODEL_ENABLED", "1")
    else:
        monkeypatch.delenv("AIVO_MASTERY_MODEL_ENABLED", raising=False)

    def _no_network(*_a, **_k):  # pragma: no cover - must never run
        raise AssertionError("retired route must not read mastery-svc")

    monkeypatch.setattr(brain_routes.httpx, "get", _no_network)

    def _no_emit(*_a, **_k):  # pragma: no cover - must never run
        raise AssertionError("retired route must not emit regression signals")

    monkeypatch.setattr(brain_routes, "_maybe_emit_regression_candidates", _no_emit)
    db = _fake_db()
    with pytest.raises(HTTPException) as exc_info:
        await check_regression(learner_id=LEARNER_ID, db=db, auth=caller)
    assert exc_info.value.status_code == 410
    detail = exc_info.value.detail
    assert detail["error"] == "regression_check_retired"
    assert "monitor" in detail["detail"].lower()
    assert _writes(db) == []
    db.commit.assert_not_called()


def test_route_only_detectors_are_removed_and_the_mapping_is_retained():
    for name in ("_detect_regressions_via_model", "_legacy_snapshot_regressions"):
        assert not hasattr(brain_routes, name), name
    # The durable, field-correct mapping stays for any future producer.
    assert callable(brain_routes.build_regression_signals)
    assert callable(brain_routes._maybe_emit_regression_candidates)
