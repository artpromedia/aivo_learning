"""C12 — the resumable operator workflow: boundary persistence, refusals,
crash/restart, duplicate suppression, the four readiness results and the
rehearsal lane that can never masquerade as real evidence.

Everything runs in the REHEARSAL lane or against synthetic state: no
provider, no gateway, no GPU. The provider / gateway steps here prove the
DRIVER's behaviour (idempotency keys, reconciliation by readback, honest
outcomes), never a Pod, a training run or a serving qualification."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import yaml

from aivo_ml.orchestration import ML_ROOT, REPO_ROOT, readiness as rd, steps as st
from aivo_ml.orchestration.plan import PlanInvalid, load_plan
from aivo_ml.orchestration.state import StateRefused, StateStore, StepRecord, WorkflowState
from aivo_ml.orchestration.workflow import EXIT_BY_OUTCOME, Workflow

SCRIPTS = ML_ROOT / "scripts"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))
SERVICE_SRC = REPO_ROOT / "services" / "model-serving-svc" / "src"
if str(SERVICE_SRC) not in sys.path:
    sys.path.insert(0, str(SERVICE_SRC))

import model_program_ops as cli  # noqa: E402

EXAMPLE = ML_ROOT / "configs" / "operator" / "plan.example.json"
FULL_ORDER = (
    "plan",
    "preflight",
    "materialize",
    "qualify",
    "train",
    "resume",
    "export",
    "deploy-evaluation",
    "evaluate",
    "register",
    "promote",
    "drain",
    "cleanup",
)


def _plan_copy(tmp_path: Path, **patch) -> Path:
    doc = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    for key, value in patch.items():
        if isinstance(value, dict) and isinstance(doc.get(key), dict):
            doc[key] = {**doc[key], **value}
        else:
            doc[key] = value
    target = tmp_path / "plan.json"
    target.write_text(json.dumps(doc, indent=2), encoding="utf-8")
    return target


def _workflow(tmp_path: Path, plan: Path | None = None, **kwargs) -> Workflow:
    return Workflow(
        plan_path=plan or EXAMPLE,
        state_dir=tmp_path / "state",
        lane="rehearsal",
        env={"PATH": "/usr/bin:/bin"},
        **kwargs,
    )


def _no_secret_values(path: Path) -> None:
    from aivo_ml.orchestration.state import secret_shaped_issues

    doc = json.loads(path.read_text(encoding="utf-8"))
    assert secret_shaped_issues(doc) == []


# ── state store ───────────────────────────────────────────────────────


def test_state_dir_inside_the_repository_is_refused():
    with pytest.raises(StateRefused, match="state-dir-inside-repository"):
        StateStore(REPO_ROOT / "ml" / "state")


def test_side_effect_protocol_never_repeats_a_committed_effect(tmp_path):
    store = StateStore(tmp_path / "s")
    state = store.initialise(lane="rehearsal", plan_digest="sha256:" + "0" * 64, plan_path="p")
    record, disposition = store.begin_side_effect(
        state, key="provision:k", kind="provision", step="train", request={"a": 1}
    )
    assert disposition == "new" and record.status == "pending"
    # a crash here leaves a PENDING record; the retry with the SAME request is a retry
    again, disposition = store.begin_side_effect(
        state, key="provision:k", kind="provision", step="train", request={"a": 1}
    )
    assert disposition == "pending" and again.attempts == 2
    with pytest.raises(StateRefused, match="side-effect-request-drift"):
        store.begin_side_effect(
            state, key="provision:k", kind="provision", step="train", request={"a": 2}
        )
    store.commit_side_effect(state, "provision:k", {"podId": "pod-1"})
    reused, disposition = store.begin_side_effect(
        state, key="provision:k", kind="provision", step="train", request={"a": 1}
    )
    assert disposition == "committed" and reused.result == {"podId": "pod-1"}
    with pytest.raises(StateRefused, match="side-effect-kind-unknown"):
        store.begin_side_effect(state, key="x", kind="email", step="train", request={})
    reloaded = store.load()
    assert reloaded is not None and reloaded.side_effects["provision:k"].status == "committed"


def test_the_state_store_refuses_a_secret_value_and_another_plan(tmp_path):
    store = StateStore(tmp_path / "s")
    state = store.initialise(lane="rehearsal", plan_digest="sha256:" + "0" * 64, plan_path="p")
    state.ids["AIVO_RUNPOD_API_KEY"] = "rpa_" + "x" * 40
    with pytest.raises(StateRefused, match="secret-value-in-state"):
        store.save(state)
    state.ids["AIVO_RUNPOD_API_KEY"] = "present"
    store.save(state)
    with pytest.raises(StateRefused, match="state-plan-mismatch"):
        store.open(lane="rehearsal", plan_digest="sha256:" + "1" * 64, plan_path="p")
    with pytest.raises(StateRefused, match="state-lane-mismatch"):
        store.open(lane="real", plan_digest="sha256:" + "0" * 64, plan_path="p")


# ── plan ──────────────────────────────────────────────────────────────


def test_the_example_plan_validates_and_names_no_secret():
    plan = load_plan(EXAMPLE)
    assert plan.plan_id == "aivo-tutor-bounded-01" and plan.model_id == "aivo-tutor"
    assert plan.doc["storage"]["bindings"][0]["resourceId"] is None  # unknown, never invented


def test_a_plan_with_a_secret_value_or_wrong_kind_is_refused(tmp_path):
    bad = _plan_copy(tmp_path, kind="aivo.operator-plan/0")
    with pytest.raises(PlanInvalid):
        load_plan(bad)
    leaking = _plan_copy(tmp_path, gateway={"apiKey": "AKIAABCDEFGHIJKLMNOP"})
    with pytest.raises(PlanInvalid):
        load_plan(leaking)


def test_wrong_sha_image_region_or_model_refuses_the_plan_step(tmp_path):
    plan = _plan_copy(
        tmp_path,
        sourceSha="a" * 40,
        imageDigest="sha256:" + "e" * 64,
        dataCenterId="EU-RO-1",
        gpuProfile="a100-pcie-80gb",
        serving={"modelId": "aivo-reasoner"},
    )
    record = _workflow(tmp_path, plan, head_sha="b" * 40).run("plan")
    assert record.outcome == "FAIL"
    prefixes = {issue.split(":", 1)[0] for issue in record.issues}
    assert {
        "plan-source-sha-mismatch",
        "plan-image-digest-mismatch",
        "plan-data-center-mismatch",
        "plan-gpu-profile-mismatch",
        "plan-binding-model-mismatch",
    } <= prefixes
    assert (tmp_path / "state" / "evidence" / "plan-validation.json").is_file()
    # nothing paid may run without a validated plan
    train = _workflow(tmp_path, plan, head_sha="b" * 40).run("train")
    assert train.outcome == "HOLD" and train.issues == ["plan-missing:plan-step-not-passed"]


def test_an_invalid_plan_document_fails_every_step_with_its_issues(tmp_path):
    plan = _plan_copy(tmp_path, kind="other/1")
    record = _workflow(tmp_path, plan).run("plan")
    assert record.outcome == "FAIL" and record.issues[0].startswith("plan-invalid:")


# ── the rehearsal lane end to end ─────────────────────────────────────


@pytest.fixture(scope="module")
def rehearsal(tmp_path_factory) -> tuple[Path, dict[str, StepRecord]]:
    base = tmp_path_factory.mktemp("rehearsal")
    records: dict[str, StepRecord] = {}
    for step in FULL_ORDER:
        records[step] = _workflow(base).run(step)
    return base, records


def test_the_rehearsal_lane_runs_end_to_end_with_honest_outcomes(rehearsal):
    base, records = rehearsal
    outcomes = {step: rec.outcome for step, rec in records.items()}
    assert outcomes == {
        "plan": "PASS",
        "preflight": "PASS",
        "materialize": "PASS",
        "qualify": "NOT_APPLICABLE",
        "train": "HOLD",
        "resume": "PASS",
        "export": "NOT_APPLICABLE",
        "deploy-evaluation": "PASS",
        "evaluate": "PASS",
        "register": "PASS",
        "promote": "PASS",
        "drain": "PASS",
        "cleanup": "PASS",
    }, outcomes
    assert records["train"].issues == ["training-interrupted:step-3"]
    assert records["train"].ids["checkpointRef"]["step"] == 3
    assert records["resume"].ids["checkpointRef"]["step"] == 6
    assert records["deploy-evaluation"].ids["evaluationDeploymentId"].endswith("-shadow")
    assert records["register"].detail.endswith("(committed)")  # the same binding, never a second
    assert records["promote"].ids["trafficDeploymentId"].endswith("-canary")
    assert records["promote"].ids["rollbackRef"] == "fail-closed:kill-switch"
    for rec in records.values():
        assert rec.lane == "rehearsal"
        for ref in rec.evidence:
            assert ref["lane"] == "rehearsal"
            doc = json.loads(Path(ref["ref"]).read_text(encoding="utf-8"))
            assert doc["lane"] == "rehearsal" and doc["rehearsalNotice"] == st.REHEARSAL_NOTICE
    _no_secret_values(base / "state" / "workflow-state.json")


def test_rehearsal_evidence_never_reaches_a_readiness_pass(rehearsal):
    base, _records = rehearsal
    status = _workflow(base).status()
    for key in rd.READINESS_KEYS:
        result = status["readiness"][key]
        assert result["status"] == "HOLD"
        assert result["blockedReason"] == "evidence-rehearsal-only"
    assert status["next"]["readiness"] == "sourceComplete"
    assert status["pendingSideEffects"] == []


def test_the_rehearsal_plane_holds_exactly_one_training_pod_after_interrupt_and_resume(rehearsal):
    base, records = rehearsal
    plane = json.loads((base / "state" / st.REHEARSAL_PLANE_FILENAME).read_text())
    training = [p for p in plane["pods"].values() if p.get("name") == "aivo-ali-training-a100"]
    assert len(training) == 1  # resume re-provisioned by idempotency key, never a duplicate
    assert records["resume"].ids["trainingPodRelease"]["outcome"] == "ok"
    state = json.loads((base / "state" / "workflow-state.json").read_text())
    kinds = {k: v["kind"] for k, v in state["sideEffects"].items()}
    assert sum(1 for k in kinds.values() if k == "provision") == 1
    assert sum(1 for k in kinds.values() if k == "checkpoint") == 6
    assert all(v["status"] == "committed" for v in state["sideEffects"].values())


# ── crash / restart at the boundaries ─────────────────────────────────


def _prepared(tmp_path: Path) -> Workflow:
    wf = _workflow(tmp_path)
    for step in ("plan", "materialize"):
        assert wf.run(step).outcome == "PASS"
    return wf


def test_a_crash_after_provision_before_commit_is_adopted_by_readback(tmp_path):
    wf = _prepared(tmp_path)
    state = wf.open_state()
    # simulate: the previous process persisted the intent, created the Pod on the
    # provider, then died before committing — the effect is PENDING
    from aivo_runpod.sync import load_config_file

    config = load_config_file(
        EXAMPLE.parent.parent.parent.parent / json.loads(EXAMPLE.read_text())["template"]
    )
    key = f"provision:{config.idempotency_key}"
    ctx = wf.context(state)
    provider = st.open_provider(ctx)
    cfg = provider.load_config(ctx.plan.template_path)
    provider.start_lease(cfg.name)
    created = provider.lifecycle.create(cfg)
    provider.persist()
    assert created.outcome == "ok"
    wf.store.begin_side_effect(
        state,
        key=key,
        kind="provision",
        step="train",
        request={"idempotencyKey": config.idempotency_key, "template": str(ctx.plan.template_path)},
    )
    # a fresh process resumes: the pending effect is reconciled by READBACK, not repeated
    record = Workflow(
        plan_path=EXAMPLE, state_dir=tmp_path / "state", lane="rehearsal", env={}
    ).run("train")
    assert record.outcome == "HOLD" and record.issues == ["training-interrupted:step-3"]
    plane = json.loads((tmp_path / "state" / st.REHEARSAL_PLANE_FILENAME).read_text())
    assert len([p for p in plane["pods"].values() if p.get("name") == cfg.name]) == 1
    effect = json.loads((tmp_path / "state" / "workflow-state.json").read_text())["sideEffects"][
        key
    ]
    assert effect["status"] == "committed" and effect["detail"] == "reconciled-by-readback"
    assert effect["attempts"] == 2


@pytest.mark.parametrize("crashed_in", ["created-unverified", "quarantined", "shutdown-pending"])
def test_a_crash_resume_never_adopts_a_pod_its_funded_operation_has_not_verified(
    tmp_path, monkeypatch, crashed_in
):
    """P09: the pending-provision readback used to adopt ANY same-named,
    non-terminated Pod — including one placed in the wrong data center whose
    operation was quarantined / still being stopped — commit it as the
    training Pod and train on it. Only a RUNNING (positively verified,
    supervised) operation's Pod is adopted; anything else re-enters the
    funded executor, which resumes the durable operation and holds."""
    from aivo_runpod.client import FakeRunPodClient, RunPodProviderError

    wf = _prepared(tmp_path)
    state = wf.open_state()
    ctx = wf.context(state)
    provider = st.open_provider(ctx)
    cfg = provider.load_config(ctx.plan.template_path)
    provider.start_lease(cfg.name)
    # the Pod lands in the WRONG data center and every stop/delete fails
    provider.client.post_create_overrides = {"dataCenterId": "EU-RO-1"}

    def refuse(self, pod_id):
        self.calls.append(("refused-write", pod_id))
        raise RunPodProviderError("simulated control-plane outage", status=503)

    monkeypatch.setattr(FakeRunPodClient, "stop_pod", refuse)
    monkeypatch.setattr(FakeRunPodClient, "delete_pod", refuse)
    created = provider.lifecycle.create(cfg)
    provider.persist()
    assert created.outcome == "hold", created.detail
    op = provider.operations.open_for_key(cfg.idempotency_key)
    assert op is not None and op["state"] == "shutdown-pending"
    if crashed_in != "shutdown-pending":
        # the durable record exactly as a crash at that point leaves it

        def rewind(record):
            record["state"] = crashed_in
            record["shutdown"] = None
            if crashed_in == "created-unverified":
                record["verification"] = None
                record.pop("quarantine", None)

        provider.operations.mutate(op["operationId"], rewind, by="test-crash")
    key = f"provision:{cfg.idempotency_key}"
    wf.store.begin_side_effect(
        state,
        key=key,
        kind="provision",
        step="train",
        request={"idempotencyKey": cfg.idempotency_key, "template": str(ctx.plan.template_path)},
    )
    record = Workflow(
        plan_path=EXAMPLE, state_dir=tmp_path / "state", lane="rehearsal", env={}
    ).run("train")
    assert record.outcome == "HOLD", (record.outcome, record.issues, record.detail)
    assert record.issues == ["human-decision-required:funded-operation-unresolved"]
    doc = json.loads((tmp_path / "state" / "workflow-state.json").read_text())
    effect = doc["sideEffects"][key]
    assert effect["status"] == "failed" and effect.get("detail") != "reconciled-by-readback"
    assert not doc["ids"].get("trainingPodId"), "an unverified Pod became the training Pod"
    assert not [k for k, v in doc["sideEffects"].items() if v["kind"] == "checkpoint"]
    ops = provider.operations.all()
    assert [o["state"] for o in ops] == ["shutdown-pending"]
    plane = json.loads((tmp_path / "state" / st.REHEARSAL_PLANE_FILENAME).read_text())
    assert len([p for p in plane["pods"].values() if p.get("name") == cfg.name]) == 1
    ledger = json.loads(provider.ledger_path.read_text())
    rows = [r for r in ledger["reservations"] if r.get("operationId") == ops[0]["operationId"]]
    assert rows and rows[0]["status"] == "reserved" and rows[0]["holdReason"] == "shutdown-pending"


def test_a_crash_resume_never_adopts_a_running_pod_of_another_configuration(tmp_path):
    """Reviewer mutant ``adopt-ignores-config-digest`` survived: the resume
    readback adopts only the RUNNING operation of this key UNDER THIS
    CONFIGURATION. A running Pod whose operation was acknowledged for a
    different configuration (same idempotency key) is never committed as
    this plan's training Pod."""
    import dataclasses

    wf = _prepared(tmp_path)
    state = wf.open_state()
    ctx = wf.context(state)
    provider = st.open_provider(ctx)
    cfg = provider.load_config(ctx.plan.template_path)
    provider.start_lease(cfg.name)
    created = provider.lifecycle.create(cfg)
    provider.persist()
    assert created.outcome == "ok"
    running_pod = str(created.pod["id"])
    assert provider.adoptable_pod_id_for(cfg) == running_pod
    other = dataclasses.replace(cfg, cost_ceiling_usd_per_hour=cfg.cost_ceiling_usd_per_hour + 1)
    assert other.idempotency_key == cfg.idempotency_key and other.digest() != cfg.digest()
    assert provider.adoptable_pod_id_for(other) is None
    # end to end: the running operation belongs to another configuration
    op = provider.operations.open_for_key(cfg.idempotency_key)

    def reconfigure(record):
        record["configDigest"] = other.digest()

    provider.operations.mutate(op["operationId"], reconfigure, by="test-other-config")
    key = f"provision:{cfg.idempotency_key}"
    wf.store.begin_side_effect(
        state,
        key=key,
        kind="provision",
        step="train",
        request={"idempotencyKey": cfg.idempotency_key, "template": str(ctx.plan.template_path)},
    )
    record = Workflow(
        plan_path=EXAMPLE, state_dir=tmp_path / "state", lane="rehearsal", env={}
    ).run("train")
    assert record.outcome != "PASS", (record.outcome, record.issues)
    doc = json.loads((tmp_path / "state" / "workflow-state.json").read_text())
    effect = doc["sideEffects"][key]
    assert effect["status"] != "committed" and effect.get("detail") != "reconciled-by-readback"
    assert not doc["ids"].get("trainingPodId"), "another configuration's Pod was adopted"
    assert not [k for k, v in doc["sideEffects"].items() if v["kind"] == "checkpoint"]


def test_cleanup_never_passes_over_an_unreadable_funded_operation_record(tmp_path):
    """P09: an operation record the store cannot parse may be a funded Pod
    nobody enforces. ``cleanup`` counted only the records it could parse,
    so it reported PASS over one; it now HOLDs and names it."""
    wf = _prepared(tmp_path)
    state = wf.open_state()
    provider = st.open_provider(wf.context(state))
    stray = provider.operations.ops_dir / "op-0123456789abcdef-g1.json"
    stray.parent.mkdir(parents=True, exist_ok=True)
    stray.write_text('{"kind": "runpod-funded-operation/1", "state": "runn')
    record = wf.run("cleanup")
    assert record.outcome == "HOLD", (record.outcome, record.issues)
    assert any("record-unreadable" in issue for issue in record.issues), record.issues
    evidence = json.loads(Path(record.evidence[0]["ref"]).read_text(encoding="utf-8"))
    body = json.dumps(evidence)
    assert "op-0123456789abcdef-g1" in body and "record-unreadable" in body
    stray.unlink()
    assert wf.run("cleanup").outcome == "PASS"


def test_a_crash_between_checkpoints_resumes_from_the_last_verified_one(tmp_path):
    wf = _prepared(tmp_path)
    assert wf.run("train").outcome == "HOLD"
    state = wf.store.load()
    assert state is not None
    committed = [k for k, v in state.side_effects.items() if v.kind == "checkpoint"]
    assert len(committed) == 3
    # kill the process "during" checkpoint 4: a pending record with no bytes
    wf.store.begin_side_effect(
        state,
        key="checkpoint:aivo-ali-pedagogy-tutor-v0.1-c01:bounded-01:4",
        kind="checkpoint",
        step="train",
        request={"step": 4, "runId": "bounded-01"},
    )
    record = Workflow(
        plan_path=EXAMPLE, state_dir=tmp_path / "state", lane="rehearsal", env={}
    ).run("resume")
    assert record.outcome == "PASS"
    state = wf.store.load()
    assert state is not None
    checkpoints = {k: v for k, v in state.side_effects.items() if v.kind == "checkpoint"}
    assert len(checkpoints) == 6 and all(v.status == "committed" for v in checkpoints.values())
    assert checkpoints["checkpoint:aivo-ali-pedagogy-tutor-v0.1-c01:bounded-01:4"].attempts == 2
    readback = [e for e in record.evidence if e["kind"] == "aivo.checkpoint-readback/1"]
    assert readback and readback[0]["outcome"] == "verified"


def test_a_pending_registration_blocks_other_steps_until_reconciled(tmp_path):
    wf = _prepared(tmp_path)
    state = wf.open_state()
    wf.store.begin_side_effect(
        state,
        key="registration:aivo-tutor:shadow:sha256:x",
        kind="registration",
        step="deploy-evaluation",
        request={"x": 1},
    )
    record = wf.run("evaluate")
    assert record.outcome == "HOLD"
    assert record.issues == ["step-not-run:reconcile:deploy-evaluation"]
    assert record.next_command is not None and record.next_command.endswith(
        "deploy-evaluation --plan "
        + str(EXAMPLE)
        + " --state-dir "
        + str(tmp_path / "state")
        + " --fake"
    )


def test_registering_twice_never_creates_a_second_binding(tmp_path):
    wf = _prepared(tmp_path)
    first = wf.run("deploy-evaluation")
    second = Workflow(
        plan_path=EXAMPLE, state_dir=tmp_path / "state", lane="rehearsal", env={}
    ).run("deploy-evaluation")
    assert first.outcome == second.outcome == "PASS"
    gateway = json.loads((tmp_path / "state" / st.REHEARSAL_GATEWAY_FILENAME).read_text())
    assert len(gateway["deployments"]) == 1
    assert "(committed)" in second.detail


# ── readiness: stale evidence, traffic refusals, monotone ladder ──────


def _real_state(
    now: datetime, *, age_days: float, kinds_by_step: dict[str, list[str]]
) -> WorkflowState:
    state = WorkflowState(
        workflow_id="w", lane="real", plan_digest="d", plan_path="p", created_at="", updated_at=""
    )
    observed = (now - timedelta(days=age_days)).strftime("%Y-%m-%dT%H:%M:%SZ")
    for step, kinds in kinds_by_step.items():
        state.steps[step] = StepRecord(
            step=step,
            outcome="PASS",
            evidence=[
                {
                    "ref": f"/evidence/{k}.json",
                    "kind": k,
                    "observedAt": observed,
                    "lane": "real",
                    "outcome": "signed",
                }
                for k in kinds
            ],
        )
    return state


def test_stale_serving_qualification_cannot_open_traffic():
    now = datetime(2026, 9, 22, tzinfo=UTC)
    fresh = _real_state(
        now,
        age_days=1,
        kinds_by_step={
            "plan": ["aivo.plan-validation/1", "aivo.release-target/1"],
            "preflight": ["aivo.preflight-report/1"],
            "evaluate": ["aivo.serving-qualification/1"],
            "register": ["aivo.registry-readback/1"],
        },
    )
    results = rd.compute_readiness(fresh, now=now)
    assert results["sourceComplete"].status == "PASS"
    assert results["servingQualified"].status == "PASS"
    assert rd.traffic_refusals(results, rollback_recorded=True) == []
    assert rd.traffic_refusals(results, rollback_recorded=False) == ["rollback-target-missing"]
    stale = _real_state(
        now,
        age_days=45,
        kinds_by_step={
            "plan": ["aivo.plan-validation/1", "aivo.release-target/1"],
            "preflight": ["aivo.preflight-report/1"],
            "evaluate": ["aivo.serving-qualification/1"],
            "register": ["aivo.registry-readback/1"],
        },
    )
    results = rd.compute_readiness(stale, now=now)
    assert results["servingQualified"].status == "HOLD"
    assert (
        results["servingQualified"].blocked_reason == "evidence-stale:aivo.serving-qualification/1"
    )
    refusals = rd.traffic_refusals(results, rollback_recorded=True)
    assert refusals and refusals[0].startswith("evidence-stale:")
    # the ladder is monotone: nothing later is PASS while an earlier result holds
    assert results["productionAuthorized"].status != "PASS"


def test_unsigned_or_rehearsal_evidence_holds_the_ladder():
    now = datetime(2026, 9, 22, tzinfo=UTC)
    state = _real_state(
        now,
        age_days=1,
        kinds_by_step={
            "plan": ["aivo.plan-validation/1", "aivo.release-target/1"],
            "preflight": ["aivo.preflight-report/1"],
            "train": ["adapter-training-receipt"],
            "resume": ["aivo.checkpoint-readback/1"],
        },
    )
    state.steps["train"].evidence[0]["outcome"] = "unsigned"
    results = rd.compute_readiness(state, now=now)
    assert results["realTrainingProven"].status == "HOLD"
    assert (
        results["realTrainingProven"].blocked_reason == "evidence-unsigned:adapter-training-receipt"
    )
    assert results["realTrainingProven"].next_action.startswith(
        "provide-secret:AIVO_TRAINING_RECEIPT_KEY_V"
    )


# ── canary halt and verified recovery ─────────────────────────────────


def _through_register(tmp_path: Path, plan: Path) -> Workflow:
    wf = Workflow(plan_path=plan, state_dir=tmp_path / "state", lane="rehearsal", env={})
    for step in ("plan", "materialize", "deploy-evaluation", "evaluate", "register"):
        assert wf.run(step).outcome == "PASS", step
    return wf


def test_a_failed_canary_stops_admission_and_fails_closed(tmp_path):
    plan = _plan_copy(
        tmp_path, rehearsal={"canaryBreach": True, "totalSteps": 2, "interruptAtStep": None}
    )
    wf = _through_register(tmp_path, plan)
    record = wf.run("promote")
    assert record.outcome == "FAIL"
    assert record.issues[0].startswith("canary-halted:")
    assert record.ids["recovery"] == "fail-closed:kill-switch"
    kinds = {e["kind"]: e for e in record.evidence}
    assert kinds["aivo.canary-proof/1"]["outcome"] == "halted"
    assert kinds["aivo.rollback-proof/1"]["outcome"] == "fail-closed"
    gateway = json.loads((tmp_path / "state" / st.REHEARSAL_GATEWAY_FILENAME).read_text())
    assert gateway["killSwitch"]["aivo-tutor"]["engaged"] is True
    assert gateway["killSwitch"]["aivo-tutor"]["reason"] == "canary-halted"
    # readiness never claims production after a halted canary
    status = wf.status()
    assert status["readiness"]["productionAuthorized"]["status"] != "PASS"


def test_a_qualified_rollback_target_is_used_and_an_unqualified_one_is_not(tmp_path):
    plan = _plan_copy(
        tmp_path, rehearsal={"canaryBreach": True, "totalSteps": 2, "interruptAtStep": None}
    )
    _through_register(tmp_path, plan)
    gateway = st.RehearsalGateway(tmp_path / "state" / st.REHEARSAL_GATEWAY_FILENAME)
    # a previous PRODUCTION deployment exists and is the plan's rollback target
    gateway.register(
        {
            "deploymentId": "dep_prev_prod",
            "modelId": "aivo-tutor",
            "stage": "production",
            "artifactDigest": "sha256:" + "9" * 64,
            "rollbackDeploymentId": "dep_older",
        },
        scope="promote",
    )
    doc = json.loads(plan.read_text())
    doc["serving"]["rollback"]["deploymentId"] = "dep_prev_prod"
    plan.write_text(json.dumps(doc))
    # the plan changed → a NEW workflow (the old state dir is refused)
    with pytest.raises(StateRefused, match="state-plan-mismatch"):
        Workflow(plan_path=plan, state_dir=tmp_path / "state", lane="rehearsal", env={}).run(
            "promote"
        )
    shutil.copy(tmp_path / "state" / st.REHEARSAL_GATEWAY_FILENAME, tmp_path / "gw.json")
    wf2 = _through_register(tmp_path / "second", plan)
    shutil.copy(tmp_path / "gw.json", tmp_path / "second" / "state" / st.REHEARSAL_GATEWAY_FILENAME)
    record = wf2.run("promote")
    assert record.outcome == "FAIL" and record.ids["recovery"] == "rollback-target"
    # an unqualified target (an evaluation-stage binding) is never routed to
    doc["serving"]["rollback"]["deploymentId"] = "dep_tutor_offline_snap-96d162d6e5fee7b0-shadow"
    plan3 = tmp_path / "plan3.json"
    plan3.write_text(json.dumps(doc))
    wf3 = _through_register(tmp_path / "third", plan3)
    record = wf3.run("promote")
    assert record.outcome == "FAIL" and record.ids["recovery"] == "fail-closed:kill-switch"


# ── the CLI ───────────────────────────────────────────────────────────


def test_cli_rehearsal_plan_in_ci_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("CI", "true")
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    workflow_path = REPO_ROOT / ".github" / "workflows" / "model-runtime-qualification.yml"
    workflow = yaml.safe_load(workflow_path.read_text(encoding="utf-8"))
    job = workflow["jobs"]["runtime-and-infra-tests"]
    for name, value in job.get("env", {}).items():
        monkeypatch.setenv(name, str(value))
    result = subprocess.run(
        [
            sys.executable,
            str(SCRIPTS / "model_program_ops.py"),
            "plan",
            "--plan",
            str(EXAMPLE),
            "--state-dir",
            str(tmp_path / "state"),
            "--fake",
            "--json",
        ],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    record = json.loads(result.stdout)
    assert record["outcome"] == "PASS" and record["lane"] == "rehearsal"


def test_cli_exit_codes_follow_the_outcome_vocabulary(tmp_path, capsys):
    assert cli.main(["vocabulary"]) == 0
    vocab = json.loads(capsys.readouterr().out)
    assert vocab["kind"] == "aivo.operator-vocabulary/1"
    assert set(vocab["outcomes"]) == set(EXIT_BY_OUTCOME)
    state_dir = str(tmp_path / "state")
    assert cli.main(["train", "--plan", str(EXAMPLE), "--state-dir", state_dir, "--fake"]) == 3
    assert "plan-missing:plan-step-not-passed" in capsys.readouterr().out
    assert (
        cli.main(["plan", "--plan", str(EXAMPLE), "--state-dir", state_dir, "--fake", "--json"])
        == 0
    )
    record = json.loads(capsys.readouterr().out)
    assert record["outcome"] == "PASS" and record["lane"] == "rehearsal"
    assert cli.main(["status", "--plan", str(EXAMPLE), "--state-dir", state_dir, "--fake"]) == 0
    status = json.loads(capsys.readouterr().out)
    assert status["next"]["nextAction"] == "run-step:preflight"
    assert (
        cli.main(["plan", "--plan", str(EXAMPLE), "--state-dir", str(REPO_ROOT / "ml" / "x")]) == 1
    )
    assert "state-dir-inside-repository" in capsys.readouterr().out


def test_the_real_lane_names_missing_inputs_instead_of_a_generic_block(tmp_path):
    wf = Workflow(
        plan_path=EXAMPLE,
        state_dir=tmp_path / "state",
        lane="real",
        env={"PATH": "/usr/bin:/bin"},
        head_sha=None,
    )
    assert wf.run("plan").outcome == "PASS"
    record = wf.run("preflight")
    assert record.outcome == "BLOCKED_REAL_ENV"
    assert "secret-absent:AIVO_RUNPOD_API_KEY" in record.issues
    assert "prerequisite-missing:AIVO_PRIVATE_EVIDENCE_DIR" in record.issues
    assert record.next_command is not None and "AIVO_RUNPOD_API_KEY" in record.next_command
    # the named secret's VALUE appears nowhere
    _no_secret_values(tmp_path / "state" / "workflow-state.json")
    train = wf.run("train")
    assert train.outcome in ("HOLD", "BLOCKED_REAL_ENV")  # never a silent pass, never a Pod
    state = json.loads((tmp_path / "state" / "workflow-state.json").read_text())
    assert not [k for k, v in state["sideEffects"].items() if v["kind"] == "provision"]


# ── CLI and console agree ─────────────────────────────────────────────


def test_every_console_blocked_reason_maps_onto_the_cli_vocabulary():
    from model_serving_svc import operator_status as console

    assert tuple(console.READINESS_RESULTS) == rd.READINESS_KEYS
    assert set(console.READINESS_OUTCOMES) <= set(rd.OUTCOMES)
    for reason in console.BLOCKED_REASONS:
        mapped = rd.from_c13(reason)
        assert mapped is not None
        assert mapped.split(":", 1)[0] in rd.BLOCKED_REASONS, (reason, mapped)
    assert rd.from_c13("interrupted:step-3") == "training-interrupted:step-3"
    assert rd.from_c13("rollback-target-missing") == "rollback-target-missing"
    assert rd.from_c13("something-new") == "step-failed:something-new"
    assert set(console.BLOCKED_REASONS) == set(rd.C13_BLOCKED_REASON_MAP)


def test_the_console_copy_of_the_vocabulary_map_equals_the_cli_source():
    """apps/platform-admin renders blocked reasons through a TypeScript twin of
    ``C13_BLOCKED_REASON_MAP`` (D01 tokens.ts); the twin must equal the
    Python source entry for entry so console and CLI never disagree."""
    import re

    tokens = (
        REPO_ROOT
        / "apps"
        / "platform-admin"
        / "src"
        / "components"
        / "intel"
        / "execution"
        / "tokens.ts"
    ).read_text(encoding="utf-8")
    start = tokens.index("C13_BLOCKED_REASON_TO_CLI")
    body = tokens[start : tokens.index("};", start)]
    console = dict(re.findall(r'"?([a-z0-9-]+)"?:\s*"([a-z0-9:-]+)"', body))
    assert console == rd.C13_BLOCKED_REASON_MAP


# ── The real-lane evaluate step drives the real qualification CLI ──────


def test_the_real_lane_evaluate_step_passes_every_argument_the_qualifier_requires(
    tmp_path, monkeypatch
):
    """P10 review: the real-lane ``evaluate`` built an argv without the
    qualifier's REQUIRED ``--data-origin``, so argparse exited 2 and the step
    reported that as BLOCKED_REAL_ENV forever — an environment gap that was
    really a driver defect, which also made register/promote unreachable.
    The argv the step builds must parse under the real CLI and name the only
    origin the serving ceilings permit (synthetic)."""
    captured: list[list[str]] = []

    def runner(argv, env, cwd):
        captured.append(list(argv))
        return 2, json.dumps({"outcome": "BLOCKED_REAL_ENV"}), ""

    wf = Workflow(
        plan_path=EXAMPLE,
        state_dir=tmp_path / "state",
        lane="real",
        env={"PATH": "/usr/bin:/bin"},
        context_overrides={"runner": runner},
    )
    monkeypatch.setattr(st, "_issues_from_prereqs", lambda _report: None)
    state = wf.open_state()
    outcome = st.step_evaluate(wf.context(state))
    assert outcome.outcome == "BLOCKED_REAL_ENV"
    assert len(captured) == 1
    argv = captured[0]
    assert argv[0] == sys.executable
    assert argv[1].endswith("qualify_serving_candidate.py")
    assert "--data-origin" in argv, argv
    assert argv[argv.index("--data-origin") + 1] == "synthetic"
    probe = subprocess.run(
        [sys.executable, *argv[1:], "--preflight-only"],
        capture_output=True,
        text=True,
        cwd=str(ML_ROOT),
        env={"PATH": "/usr/bin:/bin", "PYTHONPATH": str(ML_ROOT / "src")},
        timeout=120,
        check=False,
    )
    assert "arguments are required" not in probe.stderr, probe.stderr
    assert "unrecognized arguments" not in probe.stderr, probe.stderr
