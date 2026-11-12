"""Shutdown authority must never become activation or fabricated billing evidence."""

import copy
import importlib.util
import io
import json
import sys
from pathlib import Path
from unittest.mock import Mock
from urllib.error import HTTPError, URLError

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "infra/runpod"))
from aivo_runpod import serverless_control as control
from aivo_runpod.budget import BudgetLedger, BudgetRefused


class Clock:
    value = 1800000000.0

    def __call__(self):
        return self.value


def plan(clock):
    return {
        "kind": control.KIND,
        "campaignId": "bounded-dual-model",
        "budgetUsd": 100,
        "maxRunSeconds": 14400,
        "shutdownGraceSeconds": 300,
        "incrementalStorageReserveUsd": 1,
        "endpoints": [
            {
                "modelId": model,
                "endpointId": f"endpoint-{i}",
                "templateId": f"template-{i}",
                "volumeId": "volume",
                "gpuTypeId": "NVIDIA A100-SXM4-80GB",
                "dataCenterId": "US-KS-2",
                "image": "ghcr.io/artpromedia/aivo-ali-inference@sha256:" + "a" * 64,
                "priceObservedAt": control.utc(clock()),
                "rateCeilingUsdPerHour": 4,
            }
            for i, model in enumerate(["aivo-tutor", "aivo-reasoner"])
        ],
    }


class Provider:
    def __init__(self, config):
        self.observations = {
            e["endpointId"]: {
                "id": e["endpointId"],
                "templateId": e["templateId"],
                "gpuCount": 1,
                "gpuTypeIds": [e["gpuTypeId"]],
                "dataCenterIds": [e["dataCenterId"]],
                "networkVolumeId": e["volumeId"],
                "template": {"imageName": e["image"]},
                "workersMin": 0,
                "workersMax": 0,
                "workers": [],
            }
            for e in config["endpoints"]
        }
        self.disabled = []
        self.read_failure = False
        self.stop_failure = False
        self.billing_failure = False
        self.amount = 0.0

    def endpoint(self, endpoint_id):
        if self.read_failure:
            raise control.ProviderUnavailable("provider-http:403")
        return copy.deepcopy(self.observations[endpoint_id])

    def disable(self, endpoint_id):
        self.disabled.append(endpoint_id)
        if self.stop_failure:
            raise control.ProviderUnavailable("provider-http:503")
        self.observations[endpoint_id]["workersMin"] = 0
        self.observations[endpoint_id]["workersMax"] = 0

    def billed(self, endpoint_id, start, end):
        if self.billing_failure:
            raise control.ProviderUnavailable("provider-http:403")
        return self.amount


@pytest.fixture
def campaign(tmp_path):
    clock = Clock()
    config = plan(clock)
    provider = Provider(config)
    ledger = BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=100)
    controller = control.Controller(config, tmp_path / "state", ledger, provider, clock)
    return controller, provider, clock, ledger


def test_prepare_reserves_aggregate_budget_without_activation(campaign):
    controller, provider, _, ledger = campaign
    result = controller.prepare()
    assert result["status"] == "PREPARED_NOT_SUPERVISED"
    assert result["activationAuthorized"] is False
    assert result["providerCapGuaranteed"] is False
    assert ledger.status()["outstandingUsd"] == 100
    assert provider.disabled == []
    with pytest.raises(BudgetRefused, match="aggregate-cap"):
        ledger.reserve("another-pod-or-endpoint", 1, 1, 1, 0)
    with pytest.raises(control.ControlRefused, match="never-reset"):
        controller.prepare()
    assert controller.status()["status"] == "ALERT"
    with controller.lock():
        assert controller.status()["status"] == "SUPERVISING"
        with pytest.raises(control.ControlRefused, match="already-owned"), controller.lock():
            pytest.fail("a second owner acquired the lock")


@pytest.mark.parametrize(
    "change",
    [
        {"budgetUsd": 101},
        {"budgetUsd": float("nan")},
        {"budgetUsd": True},
        {"budgetUsd": 10**400},
        {"campaignId": 123},
        {"maxRunSeconds": 14401},
        {"shutdownGraceSeconds": 299},
        {"shutdownGraceSeconds": 14400},
        {"incrementalStorageReserveUsd": -1},
        {"secret": "never-store-this"},
        {"endpoints": []},
    ],
)
def test_invalid_plan_is_refused_before_any_provider_operation(change):
    config = plan(Clock())
    config.update(change)
    with pytest.raises(control.ControlRefused):
        control.validate_plan(config)


@pytest.mark.parametrize(
    "change",
    [
        {"endpointId": "../another"},
        {"endpointId": 123},
        {"modelId": []},
        {"gpuTypeId": []},
        {"modelId": "aivo-educore"},
        {"rateCeilingUsdPerHour": float("inf")},
        {"rateCeilingUsdPerHour": 100},
        {"gpuTypeId": "unapproved"},
        {"dataCenterId": "EU-NL-1"},
        {"image": "ghcr.io/artpromedia/aivo-ali-inference:latest"},
        {"env": {"TOKEN": "secret"}},
        {"priceObservedAt": "2026-10-29T13:00:00"},
    ],
)
def test_invalid_endpoint_is_refused(change):
    config = plan(Clock())
    config["endpoints"][0].update(change)
    with pytest.raises(control.ControlRefused):
        control.validate_plan(config)


@pytest.mark.parametrize(
    "field,value",
    [
        ("workersMax", 1),
        ("workersMin", True),
        ("workers", [{}]),
        ("workers", None),
        ("template", {"imageName": "different"}),
        ("gpuTypeIds", []),
        ("dataCenterIds", ["US-KS-2", "EU-NL-1"]),
        ("networkVolumeId", "other"),
    ],
)
def test_prepare_requires_observed_paused_identity(campaign, field, value):
    controller, provider, _, ledger = campaign
    provider.observations["endpoint-0"][field] = value
    with pytest.raises(control.ControlRefused):
        controller.prepare()
    assert provider.disabled == []
    assert not ledger.path.exists()


def test_expired_quote_refuses_and_does_not_reserve(campaign):
    controller, _, clock, ledger = campaign
    clock.value += 301
    with pytest.raises(control.ControlRefused, match="stale"):
        controller.prepare()
    assert not ledger.path.exists()


def test_deadline_is_fixed_and_shutdown_starts_before_four_hours(campaign):
    controller, provider, clock, ledger = campaign
    initial = controller.prepare()
    deadline = control.timestamp(initial["deadlineAt"])
    for endpoint in provider.observations.values():
        endpoint["workersMax"] = 1
    # Keep a real heartbeat up to the exact early-shutdown threshold.
    clock.value = deadline - 301
    state = json.loads(controller.path.read_text())
    state["lastSeenAt"] = clock()
    controller.path.write_text(json.dumps(state))
    assert controller.tick()["status"] == "SUPERVISING"
    assert not provider.disabled
    restarted = control.Controller(controller.plan, controller.directory, ledger, provider, clock)
    clock.value += 1
    result = restarted.tick()
    assert result["status"] == "SHUTDOWN_PENDING"
    assert result["deadlineAt"] == initial["deadlineAt"]
    assert provider.disabled == ["endpoint-0", "endpoint-1"]
    assert result["stoppedVerified"] is False
    # Repeated reads at the same instant are not two independent observations.
    assert restarted.tick()["stoppedVerified"] is False
    clock.value += control.POLL_SECONDS
    final = restarted.tick()
    assert final["status"] == "STOPPED_VERIFIED_BILLING_HELD"
    assert ledger.status()["outstandingUsd"] == 100
    assert ledger.reservations()[0].status == "reserved"
    clock.value += control.POLL_SECONDS
    assert restarted.tick()["accruedUsd"] == final["accruedUsd"]


@pytest.mark.parametrize("failure", ["read_failure", "billing_failure", "stop_failure"])
def test_failure_never_releases_budget_or_claims_shutdown(campaign, failure):
    controller, provider, clock, ledger = campaign
    controller.prepare()
    provider.observations["endpoint-0"]["workersMax"] = 1
    setattr(provider, failure, True)
    result = controller.tick(stop=True)
    assert result["status"] == "ALERT"
    assert result["stoppedVerified"] is False
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}
    assert ledger.reservations()[0].status == "reserved"
    clock.value += 10
    assert controller.tick()["status"] == "ALERT"


def test_limits_zero_with_workers_present_is_not_verified(campaign):
    controller, provider, clock, _ = campaign
    controller.prepare()
    provider.observations["endpoint-0"]["workers"] = [{"costPerHr": 4}]
    assert controller.tick(stop=True)["stoppedVerified"] is False
    clock.value += 10
    assert controller.tick()["stoppedVerified"] is False
    provider.observations["endpoint-0"]["workers"] = []
    assert controller.tick()["stoppedVerified"] is False
    clock.value += 10
    assert controller.tick()["stoppedVerified"] is True


def test_provider_billing_uses_combined_spend_and_shutdown_margin(campaign):
    controller, provider, clock, ledger = campaign
    controller.prepare()
    provider.amount = 49.8  # $99.60 combined; reserve the shutdown window too.
    result = controller.tick()
    assert result["measuredUsd"] == pytest.approx(99.6)
    assert result["status"] == "SHUTDOWN_PENDING"
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}
    assert ledger.reservations()[0].accrued_usd >= 99.6
    clock.value += control.POLL_SECONDS
    assert controller.tick()["status"] == "STOPPED_VERIFIED_BILLING_HELD"
    assert ledger.status()["outstandingUsd"] == 100


def test_multiple_workers_trigger_shutdown_even_below_price_ceiling(campaign):
    controller, provider, _, _ = campaign
    controller.prepare()
    provider.observations["endpoint-0"]["workers"] = [{"costPerHr": 1}, {"costPerHr": 1}]
    result = controller.tick()
    assert result["status"] == "ALERT"
    assert "aivo-tutor:endpoint-worker-count-exceeded" in result["issues"]
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}


@pytest.mark.parametrize("worker", [{"costPerHr": 5}, {}, {"costPerHr": float("nan")}])
def test_unknown_or_excess_worker_price_triggers_shutdown(campaign, worker):
    controller, provider, _, _ = campaign
    controller.prepare()
    provider.observations["endpoint-0"]["workers"] = [worker]
    assert controller.tick()["status"] == "ALERT"
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}


@pytest.mark.parametrize("gap", [-1, 61])
def test_clock_reversal_or_missing_heartbeat_closes_both_endpoints(campaign, gap):
    controller, provider, clock, _ = campaign
    controller.prepare()
    clock.value += gap
    assert controller.tick()["status"] == "ALERT"
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}


@pytest.mark.parametrize(
    "corruption", ["missing-state", "bad-state", "missing-ledger", "bad-ledger", "deadline"]
)
def test_corrupt_state_still_sends_shutdown_to_recorded_scope(campaign, corruption):
    controller, provider, _, ledger = campaign
    controller.prepare()
    if corruption == "missing-state":
        controller.path.unlink()
    elif corruption == "bad-state":
        controller.path.write_text("{")
    elif corruption == "missing-ledger":
        ledger.path.unlink()
    elif corruption == "bad-ledger":
        ledger.path.write_text("{")
    else:
        state = json.loads(controller.path.read_text())
        state["startedAt"] += 500
        state["deadlineAt"] += 500
        controller.path.write_text(json.dumps(state))
    result = controller.tick()
    assert result["status"] == "ALERT"
    assert result["stoppedVerified"] is False
    assert provider.disabled == ["endpoint-0", "endpoint-1"]


def test_lost_state_never_rearms_existing_reservation(campaign):
    controller, _, _, ledger = campaign
    controller.prepare()
    controller.path.unlink()
    with pytest.raises(control.ControlRefused, match="reservation-exists"):
        controller.prepare()
    assert len(ledger.reservations()) == 1


def test_changed_plan_stops_original_endpoints_not_new_ids(campaign):
    controller, provider, clock, ledger = campaign
    controller.prepare()
    changed = copy.deepcopy(controller.plan)
    changed["campaignId"] = "different-campaign"
    changed["endpoints"][0]["endpointId"] = "not-enrolled"
    restarted = control.Controller(changed, controller.directory, ledger, provider, clock)
    assert restarted.tick()["status"] == "ALERT"
    assert provider.disabled == ["endpoint-0", "endpoint-1"]


def test_accounting_write_failure_triggers_shutdown(campaign, monkeypatch):
    controller, provider, _, _ = campaign
    controller.prepare()
    monkeypatch.setattr(controller.ledger, "accrue", Mock(side_effect=OSError("disk-full")))
    result = controller.tick()
    assert result["status"] == "ALERT"
    assert not result["stoppedVerified"]
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}
    provider.disabled.clear()
    controller.tick()
    assert set(provider.disabled) == {"endpoint-0", "endpoint-1"}


def test_transport_is_pinned_identified_bounded_and_shutdown_only(monkeypatch):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "synthetic-secret")
    response = Mock(status=200)
    observed = {"id": "endpoint", "dataCenterIds": ["US-KS-2"], "workers": []}
    response.read.return_value = json.dumps(observed).encode()
    opener = Mock()
    opener.open.return_value.__enter__ = Mock(return_value=response)
    opener.open.return_value.__exit__ = Mock(return_value=False)
    build = Mock(return_value=opener)
    monkeypatch.setattr(control, "build_opener", build)
    client = control.ServerlessClient()
    assert client.endpoint("endpoint") == observed
    assert opener.open.call_count == 1
    request = opener.open.call_args.args[0]
    assert request.method == "GET"
    assert request.full_url == (
        "https://rest.runpod.io/v1/endpoints/endpoint?includeWorkers=true&includeTemplate=true"
    )
    assert request.get_header("User-agent") == "aivo-runpod-serverless-control/1"
    assert request.get_header("Authorization") == "Bearer synthetic-secret"
    assert opener.open.call_args.kwargs == {"timeout": 5}
    assert response.read.call_args.args == (control.MAX_BYTES + 1,)
    assert build.call_args.args[0].redirect_request(None, None, 302, "", {}, "https://evil") is None
    client.disable("endpoint")
    request = opener.open.call_args.args[0]
    assert request.method == "PATCH"
    assert json.loads(request.data) == {"workersMin": 0, "workersMax": 0}
    with pytest.raises(control.ControlRefused):
        client.disable("../other")


IMAGE = "ghcr.io/artpromedia/aivo-ali-inference@sha256:" + "a" * 64


def sparse_reads(pods=(), health=None, image=IMAGE, data_center="US-KS-2"):
    """Routes the reads RunPod really answers for a load-balancing endpoint."""
    routes = {
        ("GET", control.API_BASE, "/endpoints/endpoint?includeWorkers=true&includeTemplate=true"): {
            "id": "endpoint",
            "templateId": "template",
            "networkVolumeId": "volume",
            "networkVolumeIds": ["volume"],
            "template": {"id": "template", "isServerless": True},
            "workersMin": 0,
            "workersMax": 1,
        },
        ("GET", control.API_BASE, "/templates/template"): {"id": "template", "imageName": image},
        ("GET", control.API_BASE, "/networkvolumes/volume"): {
            "id": "volume",
            "dataCenterId": data_center,
        },
        ("POST", control.GRAPHQL_URL, ""): {
            "data": {
                "myself": {
                    "endpoints": [
                        {"id": "other", "pods": [{"id": "x", "costPerHr": 9}]},
                        {"id": "endpoint", "pods": list(pods)},
                    ]
                }
            }
        },
        ("GET", control.HEALTH_BASE, "/endpoint/health"): {
            "workers": health
            or {
                "idle": 0,
                "initializing": 0,
                "ready": 0,
                "running": 0,
                "throttled": 0,
                "unhealthy": 0,
            }
        },
    }

    def request(method, path, body=None, base=control.API_BASE):
        return copy.deepcopy(routes[(method, base, path)])

    return request


def test_sparse_endpoint_read_is_completed_from_authoritative_reads(monkeypatch):
    client = control.ServerlessClient()
    monkeypatch.setattr(client, "_request", sparse_reads())
    actual = client.endpoint("endpoint")
    assert actual["template"]["imageName"] == IMAGE
    assert actual["dataCenterIds"] == ["US-KS-2"]
    assert actual["workers"] == []
    expected = {
        "endpointId": "endpoint",
        "templateId": "template",
        "gpuTypeId": "NVIDIA A100-SXM4-80GB",
        "dataCenterId": "US-KS-2",
        "volumeId": "volume",
        "image": IMAGE,
    }
    actual.update(gpuCount=1, gpuTypeIds=["NVIDIA A100-SXM4-80GB"])
    assert control.observation_issues(expected, actual) == []
    client = control.ServerlessClient()
    monkeypatch.setattr(client, "_request", sparse_reads(image="other", data_center="EU-RO-1"))
    assert set(
        control.observation_issues(
            expected,
            {**client.endpoint("endpoint"), "gpuCount": 1, "gpuTypeIds": ["NVIDIA A100-SXM4-80GB"]},
        )
    ) == {
        "endpoint-mismatch:image",
        "endpoint-mismatch:dataCenterIds",
    }


def test_sparse_workers_carry_pod_prices_and_unlisted_workers_stay_unpriced(monkeypatch):
    client = control.ServerlessClient()
    running = {
        "idle": 0,
        "initializing": 1,
        "ready": 0,
        "running": 1,
        "throttled": 3,
        "unhealthy": 0,
    }
    monkeypatch.setattr(
        client, "_request", sparse_reads(pods=[{"id": "w1", "costPerHr": 1.79}], health=running)
    )
    assert client.endpoint("endpoint")["workers"] == [
        {"id": "w1", "costPerHr": 1.79},
        {"id": "unobserved"},
    ]


@pytest.mark.parametrize(
    "health",
    [{"idle": -1}, {"running": True}, None],
)
def test_sparse_workers_refuse_malformed_health(monkeypatch, health):
    client = control.ServerlessClient()
    reads = sparse_reads()

    def request(method, path, body=None, base=control.API_BASE):
        if base == control.HEALTH_BASE:
            return {"workers": health}
        return reads(method, path, body, base)

    monkeypatch.setattr(client, "_request", request)
    with pytest.raises(control.ProviderUnavailable, match="health-shape"):
        client.endpoint("endpoint")


def test_sparse_workers_refuse_when_endpoint_absent_from_pod_view(monkeypatch):
    client = control.ServerlessClient()
    reads = sparse_reads()

    def request(method, path, body=None, base=control.API_BASE):
        if base == control.GRAPHQL_URL:
            return {"data": {"myself": {"endpoints": []}}}
        return reads(method, path, body, base)

    monkeypatch.setattr(client, "_request", request)
    with pytest.raises(control.ProviderUnavailable, match="workers-shape"):
        client.endpoint("endpoint")


def test_request_origin_is_pinned(monkeypatch):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "synthetic-secret")
    opener = Mock()
    monkeypatch.setattr(control, "build_opener", opener)
    with pytest.raises(control.ControlRefused, match="origin-not-pinned"):
        control.ServerlessClient()._request("GET", "/x", base="https://evil.example")
    opener.assert_not_called()


@pytest.mark.parametrize(
    "error",
    [
        HTTPError("https://unused", 403, "synthetic-secret", {}, io.BytesIO(b"synthetic-secret")),
        URLError("synthetic-secret"),
        TimeoutError("synthetic-secret"),
    ],
)
def test_provider_errors_never_expose_secret_or_body(monkeypatch, error):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "synthetic-secret")
    opener = Mock()
    opener.open.side_effect = error
    monkeypatch.setattr(control, "build_opener", Mock(return_value=opener))
    with pytest.raises(control.ProviderUnavailable) as failure:
        control.ServerlessClient().endpoint("endpoint")
    assert "synthetic-secret" not in str(failure.value)


@pytest.mark.parametrize(
    "records",
    [
        {},
        [{"endpointId": "other", "amount": 1}],
        [{"endpointId": "endpoint", "amount": -1}],
        [{"endpointId": "endpoint", "amount": float("nan")}],
    ],
)
def test_invalid_billing_never_counts_as_zero(monkeypatch, records):
    client = control.ServerlessClient()
    monkeypatch.setattr(client, "_request", Mock(return_value=records))
    with pytest.raises((control.ProviderUnavailable, control.ControlRefused)):
        client.billed("endpoint", 1800000000, 1800000010)


@pytest.mark.parametrize("key", ["", "invalid key"])
def test_missing_or_invalid_key_refuses_without_request(monkeypatch, key):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", key)
    opener = Mock()
    monkeypatch.setattr(control, "build_opener", opener)
    with pytest.raises(control.ProviderUnavailable, match="key-missing-or-invalid"):
        control.ServerlessClient().endpoint("endpoint")
    opener.assert_not_called()


@pytest.mark.parametrize("body", [b"{", b"x" * (control.MAX_BYTES + 1)])
def test_malformed_or_oversized_response_is_explicit_failure(monkeypatch, body):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "synthetic-secret")
    response = Mock(status=200)
    response.read.return_value = body
    opener = Mock()
    opener.open.return_value.__enter__ = Mock(return_value=response)
    opener.open.return_value.__exit__ = Mock(return_value=False)
    monkeypatch.setattr(control, "build_opener", Mock(return_value=opener))
    with pytest.raises(control.ProviderUnavailable):
        control.ServerlessClient().endpoint("endpoint")


@pytest.fixture
def cli(monkeypatch):
    path = Path(__file__).resolve().parents[2] / "infra/runpod/scripts/serverless_control.py"
    spec = importlib.util.spec_from_file_location("serverless_control_cli", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.delenv("CREDENTIALS_DIRECTORY", raising=False)
    return module


def test_cli_refuses_run_without_shutdown_authority(cli, tmp_path, capsys, monkeypatch):
    provider = Mock()
    monkeypatch.setattr(cli, "ServerlessClient", provider)
    result = cli.main(
        [
            "run",
            "--plan",
            str(tmp_path / "missing.json"),
            "--state-dir",
            str(tmp_path / "state"),
            "--budget-ledger",
            str(tmp_path / "ledger.json"),
        ]
    )
    assert result == 2
    assert (
        json.loads(capsys.readouterr().out)["issue"] == "run-requires-explicit-shutdown-authority"
    )
    provider.assert_not_called()


def test_cli_prepare_and_unowned_status_do_not_report_readiness(cli, campaign, capsys, monkeypatch):
    controller, provider, _, ledger = campaign
    config = controller.directory.parent / "plan.json"
    config.write_text(json.dumps(controller.plan))
    monkeypatch.setattr(cli, "Controller", Mock(return_value=controller))
    monkeypatch.setattr(cli, "ServerlessClient", Mock(return_value=provider))
    args = [
        "--plan",
        str(config),
        "--state-dir",
        str(controller.directory),
        "--budget-ledger",
        str(ledger.path),
    ]
    assert cli.main(["prepare", *args]) == 3
    assert json.loads(capsys.readouterr().out)["status"] == "PREPARED_NOT_SUPERVISED"
    assert cli.main(["status", *args]) == 3
    assert "no-resident-owner" in json.loads(capsys.readouterr().out)["issues"]
    assert provider.disabled == []


def test_service_and_ci_keep_durable_shutdown_contract():
    root = Path(__file__).resolve().parents[2]
    unit = (root / "infra/runpod/serverless/aivo-serverless-control.service").read_text()
    assert "User=aivo-serverless\n" in unit
    assert "LoadCredential=runpod-api-key:/etc/aivo-serverless/runpod-api-key\n" in unit
    assert (
        "--budget-ledger /var/lib/aivo-serverless/budget-ledger.json --execute-shutdown\n" in unit
    )
    assert "Restart=always\n" in unit
    assert "TimeoutStopSec=infinity\n" in unit
    workflow = (root / ".github/workflows/model-runtime-qualification.yml").read_text()
    assert "tests/test_serverless_control.py" in workflow


def test_resident_loop_stays_inside_provider_rest_quota(campaign, monkeypatch):
    """RunPod REST allows 450/hour and 5400/day per key; a 10s loop exhausted it."""
    controller, _, clock, ledger = campaign
    controller.prepare()
    config = controller.plan
    rest_calls = []

    def request(method, path, body=None, base=control.API_BASE):
        if base == control.API_BASE:
            rest_calls.append(clock())
        if method == "PATCH":
            return {}
        if path.startswith("/billing/"):
            endpoint_id = path.split("endpointId=")[1].split("&")[0]
            return [{"endpointId": endpoint_id, "amount": 0.25}]
        for e in config["endpoints"]:
            if path.startswith(f"/endpoints/{e['endpointId']}?"):
                return {
                    "id": e["endpointId"],
                    "templateId": e["templateId"],
                    "gpuCount": 1,
                    "gpuTypeIds": [e["gpuTypeId"]],
                    "networkVolumeId": e["volumeId"],
                    "template": {"id": e["templateId"]},
                    "workersMin": 0,
                    "workersMax": 0,
                    "workers": [],
                }
            if path == f"/templates/{e['templateId']}":
                return {"id": e["templateId"], "imageName": e["image"]}
        assert path == "/networkvolumes/volume"
        return {"id": "volume", "dataCenterId": "US-KS-2"}

    client = control.ServerlessClient(clock=clock)
    monkeypatch.setattr(client, "_request", request)
    resident = control.Controller(config, controller.directory, ledger, client, clock)
    report = resident.tick(stop=True)
    started = clock()
    while clock() - started < 3600:
        clock.value += control.poll_seconds(report)
        report = resident.tick()
        assert report["status"] == "STOPPED_VERIFIED_BILLING_HELD", report["issues"]
    assert report["measuredUsd"] == pytest.approx(0.5)
    last_hour = [t for t in rest_calls if t > clock() - 3600]
    assert len(last_hour) <= 5400 / 24
    assert control.SETTLED_POLL_SECONDS < control.STALE_SECONDS


def test_confirmed_zero_skips_patch_until_a_readback_stops_confirming(campaign):
    controller, provider, clock, _ = campaign
    controller.prepare()
    controller.tick(stop=True)
    clock.value += control.POLL_SECONDS
    assert controller.tick()["status"] == "STOPPED_VERIFIED_BILLING_HELD"
    provider.disabled.clear()
    clock.value += control.POLL_SECONDS
    controller.tick()
    assert provider.disabled == []
    provider.observations["endpoint-0"]["workersMax"] = 1
    clock.value += control.POLL_SECONDS
    result = controller.tick()
    assert provider.disabled == ["endpoint-0"]
    assert result["stoppedVerified"] is False
