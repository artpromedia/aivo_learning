"""CC-07 — the analysis routes build a full governance scope BEFORE any
outbound call, send a minimized context, and return the central receipt.

Against a SQL-dispatching fake session (real access-control queries run):
an unrelated caller is refused with no request; a missing Brain is 404 only
after access is verified; missing consent, an unapproved/declined Brain and
a cross-tenant admin are refused with closed codes and NO request; the
served path carries the learner's tenant as the asserted tenant, the
learner id, the versioned prompt id, and a context with the child's name /
parent id / zip scrubbed; the response exposes the AIVO family (never a
vendor id) plus the receipt reference.
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from brain_svc.routes.analysis import analyze_regression, generate_brain_summary
from brain_svc.services.access_control import minimize_context
from brain_svc.services.ai_svc_client import PURPOSES
from tests._governed_fakes import VENDOR_MODEL_ID

LEARNER, TENANT = "lr_1", "t_1"
PARENT = SimpleNamespace(sub="parent_1", role="PARENT", tenant_id=TENANT)
STRANGER = SimpleNamespace(sub="parent_2", role="PARENT", tenant_id=TENANT)
SERVICE = SimpleNamespace(sub="service", role="service", tenant_id=None)
CROSS_TENANT_ADMIN = SimpleNamespace(sub="admin_x", role="PLATFORM_ADMIN", tenant_id="t_other")
SECRET_NAME = "Liam Secretname"
SECRET_ZIP = "94110"


def _result(first=None, mfirst=None, mall=None):
    res = MagicMock()
    res.first.return_value = first
    res.mappings.return_value.first.return_value = mfirst
    res.mappings.return_value.all.return_value = mall if mall is not None else []
    return res


def _fake_db(*, approval_status="approved", consent=True, brain=True, regressions=True):
    db = MagicMock()
    db.statements = []

    def execute(stmt, params=None):
        sql = " ".join(str(stmt).split())
        db.statements.append(sql)
        if "SELECT parent_id FROM learners" in sql:
            return _result(first=("parent_1",))
        if "SELECT tenant_id FROM learners" in sql:
            return _result(first=(TENANT,))
        if "FROM consents" in sql:
            return _result(first=(1,) if consent else None)
        if "FROM brain_states" in sql:
            if not brain:
                return _result(mfirst=None)
            return _result(
                mfirst={
                    "id": "bs_lr_1",
                    "learner_id": LEARNER,
                    "version": 3,
                    "approval_status": approval_status,
                    "mastery_levels": json.dumps({"math": 0.5}),
                    "disability_signals": "{}",
                    "active_accommodations": json.dumps(["extended time"]),
                    "active_tutors": json.dumps(["nova"]),
                    "episodic_memory": json.dumps([{"type": "session", "parent_email": "p@x.io"}]),
                    "sensory_profile": "{}",
                    "iep_profile": "{}",
                    "functioning_level_profile": json.dumps({"level": "STANDARD"}),
                    "visual_identity": None,
                }
            )
        if "FROM learners WHERE id" in sql:
            return _result(
                mfirst={
                    "name": SECRET_NAME,
                    "grade_level": "3",
                    "communication_mode": "verbal",
                    "diagnoses": ["ADHD"],
                    "parent_id": "parent_1",
                    "zip_code": SECRET_ZIP,
                }
            )
        if "FROM iep_goals" in sql:
            return _result(
                mall=[
                    {
                        "goal_area": "reading",
                        "description": "decode CVC words",
                        "status": "active",
                        "progress_percent": 40,
                    }
                ]
            )
        if "FROM causal_analyses" in sql:
            return _result(
                mall=[
                    {
                        "domain": "math",
                        "mastery_drop": 0.2,
                        "previous_mastery": 0.7,
                        "current_mastery": 0.5,
                        "hypothesis": None,
                    }
                ]
                if regressions
                else []
            )
        if "FROM parent_reported_events" in sql:
            return _result(
                mall=[
                    {
                        "event_type": "move",
                        "description": "new house",
                        "occurred_at": "2026-08-01",
                        "parent_email": "p@x.io",
                    }
                ]
            )
        return _result()

    db.execute.side_effect = execute
    return db


# ── gates: refused with NO request ───────────────────────────────────────


@pytest.mark.asyncio
async def test_unrelated_caller_is_refused_before_any_request(fake_ai_svc):
    for route in (generate_brain_summary, analyze_regression):
        with pytest.raises(HTTPException) as err:
            await route(LEARNER, db=_fake_db(), auth=STRANGER)
        assert err.value.status_code == 403
    assert fake_ai_svc.requests == []


@pytest.mark.asyncio
async def test_missing_brain_is_404_only_after_access_is_verified(fake_ai_svc):
    db = _fake_db(brain=False)
    with pytest.raises(HTTPException) as err:
        await generate_brain_summary(LEARNER, db=db, auth=PARENT)
    assert err.value.status_code == 404
    assert any("SELECT parent_id FROM learners" in s for s in db.statements)
    with pytest.raises(HTTPException) as err:
        await generate_brain_summary(LEARNER, db=_fake_db(brain=False), auth=STRANGER)
    assert err.value.status_code == 403
    assert fake_ai_svc.requests == []


@pytest.mark.parametrize(
    ("kwargs", "code", "status"),
    [
        ({"consent": False}, "consent-missing", 403),
        ({"approval_status": "pending_parent_review"}, "brain_not_approved", 403),
        ({"approval_status": "declined"}, "brain_not_approved", 403),
        ({"approval_status": None}, "brain_not_approved", 403),
    ],
)
@pytest.mark.asyncio
async def test_consent_and_readiness_gates_refuse_with_no_request(
    fake_ai_svc, kwargs, code, status
):
    for route in (generate_brain_summary, analyze_regression):
        with pytest.raises(HTTPException) as err:
            await route(LEARNER, db=_fake_db(**kwargs), auth=PARENT)
        assert err.value.status_code == status
        assert err.value.detail["code"] == code
        assert err.value.detail["retryable"] is False
    assert fake_ai_svc.requests == []
    refused = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_REFUSED"]
    assert not refused or all(a["details"]["code"] == code for a in refused)


@pytest.mark.asyncio
async def test_cross_tenant_admin_is_refused_even_with_platform_role(fake_ai_svc):
    with pytest.raises(HTTPException) as err:
        await generate_brain_summary(LEARNER, db=_fake_db(), auth=CROSS_TENANT_ADMIN)
    assert err.value.status_code == 403
    assert err.value.detail["code"] == "tenant-scope-violation"
    assert fake_ai_svc.requests == []


@pytest.mark.asyncio
async def test_regression_route_with_nothing_detected_never_generates(fake_ai_svc):
    out = await analyze_regression(LEARNER, db=_fake_db(regressions=False), auth=PARENT)
    assert out == {"learnerId": LEARNER, "message": "No regressions detected", "analyses": []}
    assert fake_ai_svc.requests == []


# ── served path ──────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_summary_sends_a_minimized_context_and_returns_the_receipt(fake_ai_svc):
    fake_ai_svc.text = json.dumps({"summary": "Doing well", "strengths": ["math"]})
    out = await generate_brain_summary(LEARNER, db=_fake_db(), auth=PARENT)
    (req,) = fake_ai_svc.requests
    body = req["body"]
    assert req["headers"]["x-tenant-id"] == TENANT
    assert body["tenant_id"] == TENANT and body["learner_id"] == LEARNER
    assert body["prompt_version"] == PURPOSES["brain_analysis_summary"]
    assert body["surface"] == "brain-svc"
    assert body["max_tokens"] == 1500
    # Minimized context: identity scrubbed, profile signal kept.
    assert SECRET_NAME not in body["prompt"] and SECRET_ZIP not in body["prompt"]
    assert "parent_1" not in body["prompt"] and "p@x.io" not in body["prompt"]
    assert '"label": "Learner"' in body["prompt"]
    assert '"math": 0.5' in body["prompt"] and "extended time" in body["prompt"]
    assert "decode CVC words" in body["prompt"]
    assert out["analysis"] == {"summary": "Doing well", "strengths": ["math"]}
    assert out["model"] == "aivo-educore" and out["route"] == "self-hosted"
    assert out["tokens"] == 150
    assert out["receipt"]["receiptId"] == "rcpt-0001"
    assert out["receipt"]["receiptHash"].startswith("sha256:")
    assert out["receipt"]["promptVersion"] == PURPOSES["brain_analysis_summary"]
    assert VENDOR_MODEL_ID not in json.dumps(out)
    served = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]
    assert (
        served and served[0]["learner_id"] == LEARNER and served[0]["actor_user_id"] == "parent_1"
    )


@pytest.mark.asyncio
async def test_regression_analysis_served_with_scrubbed_events(fake_ai_svc):
    fake_ai_svc.text = "```json\n" + json.dumps({"overall_assessment": "fine"}) + "\n```"
    out = await analyze_regression(LEARNER, db=_fake_db(), auth=SERVICE)
    body = fake_ai_svc.last_body
    assert body["prompt_version"] == PURPOSES["brain_regression_analysis"]
    assert body["tenant_id"] == TENANT  # resolved from the learner for a service caller
    assert "p@x.io" not in body["prompt"] and "new house" in body["prompt"]
    assert out["analysis"] == {"overall_assessment": "fine"}
    assert out["receipt"]["receiptId"] == "rcpt-0001"


@pytest.mark.asyncio
async def test_unparseable_model_output_is_returned_verbatim_not_persisted(fake_ai_svc):
    fake_ai_svc.text = "not json at all"
    db = _fake_db()
    out = await generate_brain_summary(LEARNER, db=db, auth=PARENT)
    assert out["analysis"] == {"summary": "not json at all"}
    assert not any(s.upper().startswith(("INSERT", "UPDATE", "DELETE")) for s in db.statements)
    assert db.commit.call_count == 0


def test_minimize_context_is_recursive_and_idempotent():
    raw = {
        "learner": {
            "name": "Liam",
            "grade_level": "3",
            "Parent_Email": "p@x.io",
            "nested": {"dob": "2017-01-01", "ok": 1},
        },
        "events": [{"description": "moved", "guardian_name": "Ann"}, ("tuple", {"zip": "1"})],
        "mastery_levels": {"math": 0.5},
    }
    out = minimize_context(raw)
    assert out == {
        "learner": {"grade_level": "3", "nested": {"ok": 1}},
        "events": [{"description": "moved"}, ["tuple", {}]],
        "mastery_levels": {"math": 0.5},
    }
    assert minimize_context(out) == out
    assert raw["learner"]["name"] == "Liam"  # input untouched
