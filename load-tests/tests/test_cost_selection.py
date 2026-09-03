"""CC-36 — cost-per-successful-interaction arithmetic (proved with the
local fake runtime) and hardware selection that REFUSES estimates."""

from __future__ import annotations

import cost_model
import fake_cluster
import matrix
import pytest
import success_criteria as sc

DIGEST = "sha256:" + "e" * 64


def _sample(request_id: str, ok: bool = True, *, measured: bool, gpu_seconds: float = 1.0):
    verdicts = fake_cluster.fake_interaction_verdicts(
        request_id, fail_dimension=None if ok else "safety"
    )
    if measured:
        verdicts = [
            sc.DimensionVerdict(v.dimension, v.verdict, v.detail, measured=True) for v in verdicts
        ]
    outcome = sc.evaluate_interaction(request_id, verdicts)
    return cost_model.InteractionSample(
        request_id=request_id,
        dimensions=outcome.dimension_bools(),
        latency_ms=500.0,
        gpu_seconds=gpu_seconds,
        measured=outcome.measured,
    )


def test_fake_runtime_proves_the_cost_arithmetic_exactly():
    """100 fake interactions, 80 successful, 100 GPU-seconds at $3.60/h:
    total $0.10, $0.001/request, $0.00125 per SUCCESSFUL interaction —
    the failures' GPU seconds are charged to the successes."""
    samples = [_sample(f"r{i}", ok=i % 5 != 0, measured=False) for i in range(100)]
    report = cost_model.cost_per_successful_interaction(samples, gpu_usd_per_hour=3.6)
    assert report["samples"] == 100
    assert report["successfulInteractions"] == 80
    assert report["totalCostUsd"] == pytest.approx(0.1)
    assert report["costPerRequestUsd"] == pytest.approx(0.001)
    assert report["costPerSuccessfulInteractionUsd"] == pytest.approx(0.00125)
    assert report["perDimensionFailures"]["safety"] == 20
    # And the report says what it is: NOT measured (fake evaluators).
    assert report["measured"] is False


def test_measured_flag_is_sticky_false_across_the_sample_set():
    samples = [_sample(f"r{i}", measured=True) for i in range(100)]
    assert cost_model.cost_per_successful_interaction(samples, 3.6)["measured"] is True
    samples[3] = _sample("r3", measured=False)
    assert cost_model.cost_per_successful_interaction(samples, 3.6)["measured"] is False


def _rate(profile: str = "l40s-48gb") -> cost_model.GpuRateEvidence:
    return cost_model.GpuRateEvidence(
        gpu_profile=profile,
        usd_per_hour=1.1,
        source="runpod-billing-export",
        evidence_digest=DIGEST,
    )


def _report(measured: bool, cost: float | None = 0.002) -> dict:
    return {"measured": measured, "costPerSuccessfulInteractionUsd": cost}


def test_selection_refuses_estimates_and_fake_runtime_rows():
    """The heart of CC-36: hardware is NEVER selected on estimates."""
    with pytest.raises(cost_model.SelectionRefused, match="BLOCKED_REAL_ENV"):
        cost_model.select_hardware({"l40s-48gb": _report(measured=False)}, {"l40s-48gb": _rate()})
    # A pre-CC-36 report without the `measured` key is an estimate too.
    with pytest.raises(cost_model.SelectionRefused):
        cost_model.select_hardware(
            {"l40s-48gb": {"costPerSuccessfulInteractionUsd": 0.001}},
            {"l40s-48gb": _rate()},
        )
    # And rows produced by the FAKE runtime end-to-end are refused.
    samples = [_sample(f"r{i}", measured=False) for i in range(100)]
    report = cost_model.cost_per_successful_interaction(samples, 3.6)
    with pytest.raises(cost_model.SelectionRefused):
        cost_model.select_hardware({"l40s-48gb": report}, {"l40s-48gb": _rate()})


def test_selection_refuses_a_rate_without_admissible_provenance():
    typed_in = cost_model.GpuRateEvidence("l40s-48gb", 1.1, "pricing-page", DIGEST)
    assert any("rate-source-not-admissible" in i for i in typed_in.validate())
    with pytest.raises(cost_model.SelectionRefused):
        cost_model.select_hardware({"l40s-48gb": _report(True)}, {"l40s-48gb": typed_in})
    with pytest.raises(cost_model.SelectionRefused):
        cost_model.select_hardware({"l40s-48gb": _report(True)}, {})  # no rate evidence at all


def test_selection_ranks_only_measured_profiles_and_names_every_refusal():
    result = cost_model.select_hardware(
        {
            "l40s-48gb": _report(True, 0.002),
            "rtx-6000-ada-48gb": _report(True, 0.001),
            "a100-pcie-80gb": _report(False, 0.0005),  # cheapest but an estimate
        },
        {
            "l40s-48gb": _rate("l40s-48gb"),
            "rtx-6000-ada-48gb": _rate("rtx-6000-ada-48gb"),
            "a100-pcie-80gb": _rate("a100-pcie-80gb"),
        },
    )
    assert result["selected"] == "rtx-6000-ada-48gb"
    assert [r["gpuProfile"] for r in result["ranking"]] == ["rtx-6000-ada-48gb", "l40s-48gb"]
    assert "a100-pcie-80gb" in result["refused"]
    assert any("not-measured" in r for r in result["refused"]["a100-pcie-80gb"])


def test_matrix_selection_rows_exclude_fake_partial_and_failed_cells():
    cells = matrix.build_matrix(
        ("l40s-48gb",), ("aivo-educore",), ("bf16",), workloads=("safety_refusal",)
    )
    results = matrix.run_matrix(cells, fake_cluster.fake_matrix_runner())
    assert all(r.measured is False for r in results if r.outcome == "PASS")
    assert matrix.selection_rows(results) == []
    # A PASS row missing part of the measurement schema is ineligible too.
    full = dict.fromkeys(matrix.MEASUREMENTS, 1.0)
    complete = matrix.CellResult(cells[0], "PASS", measurements=full, measured=True)
    partial = matrix.CellResult(
        cells[1], "PASS", measurements={"latency_p95_ms": 1.0}, measured=True
    )
    failed = matrix.CellResult(cells[2], "FAIL", measurements=full, measured=True)
    assert matrix.selection_rows([complete, partial, failed]) == [complete]
    assert matrix.measurement_gaps(partial)
    assert matrix.measurement_gaps(complete) == []


def test_without_a_gpu_every_cell_is_still_blocked_and_selection_impossible():
    cells = matrix.build_matrix(
        ("rtx-6000-ada-48gb", "l40s-48gb", "a100-pcie-80gb"),
        ("aivo-educore",),
        ("bf16",),
        workloads=("general_tutor_conversation",),
    )
    results = matrix.run_matrix(cells, runner=None)
    assert matrix.summarize(results)["verdict"] == "BLOCKED_REAL_ENV"
    assert matrix.selection_rows(results) == []
