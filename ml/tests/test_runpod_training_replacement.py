"""Training replacement refuses unsafe resources before allocating compute."""

from __future__ import annotations

import sys
from decimal import Decimal
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "infra/runpod/scripts"))

import replace_training_pod as replacement  # noqa: E402
from runpod_funded_testkit import DISPATCH_IDENTITY, Owner  # noqa: E402


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-key-replacement")


def _funded(tmp_path, plane):
    """P09: the durable operation store + budget a resident supervisor owns
    (its own client over the same plane; it never creates)."""
    owner = Owner(tmp_path / "owner", replacement.ReplacementPlaneClient(plane))
    admission = replacement.FundedAdmission(
        owner.store,
        owner.ledger,
        policy=owner.policy,
        clock=owner.clock,
        sleep=owner.sleep,
        on_wait=owner.on_wait,
        identity=DISPATCH_IDENTITY,
    )
    return admission, owner


@pytest.fixture
def source():
    return (
        [
            {
                "id": "original-pod",
                "name": "aivo-ali-training-a100",
                "desiredStatus": "EXITED",
                "networkVolumeId": "source-volume",
                "volumeMountPath": "/workspace",
            }
        ],
        [{"id": "source-volume", "size": 750, "dataCenterId": "US-KS-2"}],
    )


def test_stopped_original_and_750gb_source_are_accepted(source):
    replacement.validate_source(*source, "original-pod", "source-volume")


@pytest.mark.parametrize(
    ("field", "value"),
    [("desiredStatus", "RUNNING"), ("networkVolumeId", "other"), ("volumeMountPath", "/other")],
)
def test_changed_original_is_refused(source, field, value):
    source[0][0][field] = value
    with pytest.raises(replacement.ReplacementRefused, match="original-pod-must-remain"):
        replacement.validate_source(*source, "original-pod", "source-volume")


@pytest.mark.parametrize("status", ["RUNNING", "EXITED"])
def test_even_a_stopped_replacement_prevents_duplicate_creation(source, status):
    source[0].append(
        {"id": "other-pod", "name": replacement.REPLACEMENT_NAME, "desiredStatus": status}
    )
    with pytest.raises(replacement.ReplacementRefused, match="another-pod-already-exists"):
        replacement.validate_source(*source, "original-pod", "source-volume")


@pytest.mark.parametrize(("field", "value"), [("size", 100), ("dataCenterId", "US-MO-1")])
def test_wrong_volume_capacity_or_location_is_refused(source, field, value):
    source[1][0][field] = value
    with pytest.raises(replacement.ReplacementRefused, match="source-volume-size-or-datacenter"):
        replacement.validate_source(*source, "original-pod", "source-volume")


@pytest.mark.parametrize("price", [None, "NaN", "Infinity", 0, -1, 1.60, "not-a-price"])
def test_missing_or_unapproved_price_is_refused(price):
    with pytest.raises(replacement.ReplacementRefused):
        replacement.checked_price(price)


def test_datacenter_quote_is_checked_separately_from_catalog_price():
    quote = {
        "securePrice": 1.59,
        "lowestPrice": {"stockStatus": "Low", "uninterruptablePrice": 1.59},
    }
    assert replacement.validate_quote(quote) == Decimal("1.59")
    quote["lowestPrice"]["uninterruptablePrice"] = 1.60
    with pytest.raises(replacement.ReplacementRefused, match="price-outside-approved-limit"):
        replacement.validate_quote(quote)


def test_missing_stock_never_falls_back_to_another_datacenter():
    with pytest.raises(replacement.ReplacementRefused, match="no-compatible-stock"):
        replacement.validate_quote({"securePrice": 1.59, "lowestPrice": None})


IMAGE = (
    "ghcr.io/artpromedia/aivo-ali-training@sha256:"
    "1b69c7afa48f8318a2c5dc6b5c447efb569b984ebd135dff5b9794676742756c"
)


def test_template_renders_pinned_a100_training_spec_with_secret_references():
    spec = replacement.rendered_spec()
    assert spec["imageName"] == IMAGE
    assert spec["gpuTypeId"] == replacement.GPU_TYPE_ID
    for name in replacement.SECRET_ENV:
        assert spec["env"][name].startswith("{{ RUNPOD_SECRET_")


@pytest.mark.parametrize(
    ("status", "digest", "reason"),
    [
        (401, None, "image-pull-credential-denied"),
        (403, None, "image-pull-credential-denied"),
        (404, None, "image-manifest-mismatch"),
        (200, "sha256:" + "0" * 64, "image-manifest-mismatch"),
    ],
)
def test_registry_must_serve_exactly_the_pinned_digest(status, digest, reason):
    with pytest.raises(replacement.ReplacementRefused, match=reason):
        replacement.validate_image_manifest(status, digest, IMAGE)
    replacement.validate_image_manifest(200, IMAGE.split("@")[1], IMAGE)


def test_payload_pins_image_volume_datacenter_and_refuses_literal_secrets():
    spec = replacement.rendered_spec()
    payload = replacement.build_payload(spec, "source-volume", "auth-id")
    assert payload["imageName"] == IMAGE
    assert payload["networkVolumeId"] == "source-volume"
    assert payload["dataCenterIds"] == ["US-KS-2"]
    assert payload["gpuTypeIds"] == [replacement.GPU_TYPE_ID]
    assert payload["containerRegistryAuthId"] == "auth-id"
    assert payload["interruptible"] is False and payload["gpuCount"] == 1
    assert "bidPerGpu" not in payload
    spec["env"]["AIVO_TRAINING_RECEIPT_KEY_V2"] = "literal-value"
    with pytest.raises(replacement.ReplacementRefused, match="server-side-reference"):
        replacement.build_payload(spec, "source-volume", "auth-id")


class FakePlane:
    """Faithful enough for the funded path: a created Pod is LISTED, a stop
    moves it to EXITED and a delete to TERMINATED (the static pre-P09 fake
    never changed state, which let an unverified stop look like a stop)."""

    def __init__(self, created, create_error=None):
        self._created = created
        self._create_error = create_error
        self.created_payloads = []
        self.stopped = []
        self.deleted = []
        self.pods_list = [
            {
                "id": "original-pod",
                "name": "aivo-ali-training-a100",
                "desiredStatus": "EXITED",
                "networkVolumeId": "source-volume",
                "volumeMountPath": "/workspace",
            }
        ]

    def pods(self):
        return list(self.pods_list)

    def volumes(self):
        return [{"id": "source-volume", "size": 750, "dataCenterId": "US-KS-2"}]

    def registry_auth_id(self):
        return "auth-id"

    def quote(self):
        return {
            "securePrice": 1.59,
            "lowestPrice": {"stockStatus": "Low", "uninterruptablePrice": 1.59},
        }

    def create(self, payload):
        self.created_payloads.append(payload)
        self.pods_list.append(self._created)  # the provider now holds it
        if self._create_error is not None:
            raise self._create_error  # ... answered with an error AFTER accepting
        return {"id": "new-pod"}

    def pod(self, pod_id):
        return dict(self._created)

    def stop(self, pod_id):
        self.stopped.append(pod_id)
        self._created["desiredStatus"] = "EXITED"

    def delete(self, pod_id):
        self.deleted.append(pod_id)
        self._created["desiredStatus"] = "TERMINATED"


def _created(**overrides):
    base = {
        "id": "new-pod",
        "name": replacement.REPLACEMENT_NAME,
        "env": {"AIVO_IDEMPOTENCY_KEY": replacement.REPLACEMENT_NAME + "-v1"},
        "desiredStatus": "RUNNING",
        "costPerHr": 1.59,
        "imageName": IMAGE,
        "networkVolumeId": "source-volume",
        "volumeMountPath": "/workspace",
        "gpuCount": 1,
        "machine": {
            "gpuTypeId": replacement.GPU_TYPE_ID,
            "dataCenterId": "US-KS-2",
            "secureCloud": True,
        },
    }
    base.update(overrides)
    return base


def test_dry_run_verifies_everything_but_creates_nothing(tmp_path):
    plane = FakePlane(_created())
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=False,
        watchdog_hours=0,
        verify_image=lambda image: None,
    )
    assert (code, result["outcome"]) == (0, "dry_run")
    assert plane.created_payloads == [] and not list(tmp_path.iterdir())


def test_image_denial_happens_before_any_create(tmp_path):
    plane = FakePlane(_created())

    def deny(image):
        raise replacement.ReplacementRefused("image-pull-credential-denied")

    with pytest.raises(replacement.ReplacementRefused, match="image-pull-credential-denied"):
        replacement.run(
            plane,
            "original-pod",
            "source-volume",
            tmp_path,
            execute=True,
            watchdog_hours=0,
            verify_image=deny,
        )
    assert plane.created_payloads == []


def test_execute_without_the_funded_operation_store_refuses_before_any_create(tmp_path):
    """P09: the replacement's create is funded — without a supervisor-owned
    operation store and budget it is refused, nothing is posted."""
    plane = FakePlane(_created())
    with pytest.raises(replacement.ReplacementRefused, match="funded-operation-required"):
        replacement.run(
            plane,
            "original-pod",
            "source-volume",
            tmp_path,
            execute=True,
            watchdog_hours=0,
            verify_image=lambda image: None,
        )
    assert plane.created_payloads == []


def test_execute_records_redacted_receipt_outside_repository(tmp_path):
    plane = FakePlane(_created())
    funded, owner = _funded(tmp_path, plane)
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
        funded=funded,
    )
    assert (code, result["outcome"], plane.stopped) == (0, "created", [])
    assert len(plane.created_payloads) == 1
    assert result["operation"]["state"] == "running"
    assert result["operation"]["supervisorAcknowledged"] is True
    reservation = owner.ledger.status()["reservations"][0]
    assert reservation["podId"] == "new-pod" and reservation["status"] == "reserved"
    records = list(tmp_path.glob("replacement-*.json"))
    assert len(records) == 1 and records[0].stat().st_mode & 0o777 == 0o600
    text = records[0].read_text()
    assert "new-pod" not in text and '"kind": "runpod-training-replacement/1"' in text


@pytest.mark.parametrize(
    ("override", "reason"),
    [
        ({"costPerHr": 2.5}, "price-outside-approved-limit"),
        ({"imageName": "ghcr.io/artpromedia/aivo-ali-training:latest"}, "image-drift"),
        ({"networkVolumeId": "other-volume"}, "volume-drift"),
        ({"gpuCount": 2}, "gpu-count-drift"),
        ({"machine": {"gpuTypeId": "NVIDIA H100 80GB HBM3"}}, "gpu-type-drift"),
        ({"machine": {"dataCenterId": "US-MO-1"}}, "datacenter-drift"),
        ({"machine": {"secureCloud": False}}, "not-secure-cloud"),
    ],
)
def test_any_post_create_drift_stops_the_new_pod(tmp_path, override, reason):
    plane = FakePlane(_created(**override))
    funded, owner = _funded(tmp_path, plane)
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
        funded=funded,
    )
    assert code == 1 and result["outcome"] == "created-then-stopped"
    assert reason in result["drift"] and plane.stopped == ["new-pod"]
    # the stop was VERIFIED before the budget moved, and it was settled
    # (accounted), never released; the source volume was never touched
    reservation = owner.ledger.status()["reservations"][0]
    assert reservation["status"] == "settled" and reservation["settlement"]["verified"] is True
    assert result["operation"]["state"] == "settled"


def test_an_omitted_gpu_or_datacenter_is_drift_not_compliance(tmp_path):
    """Pre-P09 `validate_created` passed a record whose machine block was
    missing (gpu None, data center None) — unknown is not compliant."""
    assert "gpu-type-unobserved" in replacement.validate_created(
        _created(machine={}), {"imageName": IMAGE}, "source-volume"
    )
    assert "datacenter-unobserved" in replacement.validate_created(
        _created(machine={}), {"imageName": IMAGE}, "source-volume"
    )
    plane = FakePlane(_created(machine={}))
    funded, _owner = _funded(tmp_path, plane)
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
        funded=funded,
    )
    assert code == 1 and result["outcome"] == "created-then-stopped"
    assert plane.stopped == ["new-pod"]
    assert any("unknown" in issue or "unobserved" in issue for issue in result["drift"])


def test_a_503_after_acceptance_is_reconciled_never_reposted(tmp_path):
    """The control plane holds the Pod but answers the POST with a 503: the
    executor reconciles by name + tag and ADOPTS it — one create, no second."""
    plane = FakePlane(
        _created(),
        create_error=replacement.ReplacementRefused("control-plane-http-503:/pods:busy"),
    )
    funded, _owner = _funded(tmp_path, plane)
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
        funded=funded,
    )
    assert (code, result["outcome"]) == (0, "created")
    assert len(plane.created_payloads) == 1, "a 503 create must never be re-sent"
    attempt = result["operation"]["attempts"][0]
    assert attempt["outcome"] == "ambiguous" and attempt["resolution"] == "found"


def test_records_inside_repository_are_refused():
    with pytest.raises(replacement.ReplacementRefused, match="outside-repository"):
        replacement.write_record(replacement.REPO_ROOT / "docs", "x.json", {})


def test_watchdog_stops_at_time_limit_and_on_price_drift():
    plane = FakePlane(_created())
    ticks = iter([0.0, 0.0, 1800.0, 3600.0, 3600.0])
    outcome = replacement.watchdog(
        plane, "new-pod", 1.0, clock=lambda: next(ticks), sleep=lambda s: None
    )
    assert (outcome, plane.stopped) == ("stopped-at-time-limit", ["new-pod"])
    drifted = FakePlane(_created(costPerHr=1.99))
    assert (
        replacement.watchdog(drifted, "new-pod", 1.0, clock=lambda: 0.0, sleep=lambda s: None)
        == "stopped-on-price-drift"
    )
    stopped = FakePlane(_created(desiredStatus="EXITED"))
    assert replacement.watchdog(stopped, "new-pod", 1.0, clock=lambda: 0.0) == "already-stopped"
    assert stopped.stopped == []


def test_cli_blocks_without_credentials_and_refuses_on_a_pod(monkeypatch, capsys, tmp_path):
    args = ["--original-pod-id", "o", "--source-volume-id", "v", "--records-dir", str(tmp_path)]
    assert replacement.main(args) == 2
    monkeypatch.setenv("RUNPOD_POD_ID", "on-pod")
    assert replacement.main(args) == 1
    assert "operator-only-command" in capsys.readouterr().out


# ── hardening h5: the acknowledged spec is exactly what is POSTed ─────


def test_the_acknowledged_spec_digest_covers_the_exact_request_body_posted(tmp_path):
    """Review rounds 1 and 2 (unfixed): the operation's ``specDigest`` —
    which the supervisor's ack covers — was the digest of a 5-field intent
    (image, GPU, count, cloud, DCs) while the client POSTed its own
    ``payload``: env, ports, disks, mount path and registry credential were
    outside what was acknowledged. The body is part of the spec now and the
    client POSTs exactly that body."""
    from aivo_runpod.operations import _digest, ack_digest

    plane = FakePlane(_created())
    funded, owner = _funded(tmp_path, plane)
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
        funded=funded,
    )
    assert (code, result["outcome"]) == (0, "created")
    [posted] = plane.created_payloads
    [op] = owner.store.all()
    identity = {
        "imageName": posted["imageName"],
        "gpuTypeId": replacement.GPU_TYPE_ID,
        "gpuCount": posted["gpuCount"],
        "cloudType": "SECURE",
        "dataCenterIds": list(posted["dataCenterIds"]),
    }
    assert op["specDigest"] != _digest(identity), "the ack covers only 5 identity fields"
    assert op["specDigest"] == _digest({**identity, "createBody": posted})
    ack = op["supervisorAck"]
    assert ack["ackDigest"] == ack_digest(op, ack["supervisorId"], ack["supervisorGeneration"])
    assert posted["containerRegistryAuthId"] == "auth-id" and posted["ports"] == ["22/tcp"]


def test_a_body_other_than_the_acknowledged_one_is_never_posted(tmp_path):
    """Adversarial: the dispatch's client holds a reviewed payload that is
    NOT the acknowledged body (an extra port), or the spec carries no body
    at all: nothing is sent (typed not-sent, so the intent closes with
    evidence), and only the acknowledged, reviewed body is ever POSTed."""
    from aivo_runpod.client import RunPodNotSent

    spec = replacement.rendered_spec()
    reviewed = replacement.build_payload(spec, "source-volume", "auth-id")
    other = {**reviewed, "ports": ["22/tcp", "8888/http"]}
    plane = FakePlane(_created())
    client = replacement.ReplacementPlaneClient(plane, reviewed)
    key = replacement.REPLACEMENT_NAME + "-v1"
    acknowledged = replacement.replacement_intent_spec(reviewed)
    with pytest.raises(RunPodNotSent, match="acknowledged"):
        client.create_pod(replacement.replacement_intent_spec(other), key)
    bodiless = {k: v for k, v in acknowledged.items() if k != "createBody"}
    with pytest.raises(RunPodNotSent, match="acknowledged"):
        client.create_pod(bodiless, key)
    assert plane.created_payloads == [], "an unacknowledged body was POSTed"
    created = client.create_pod(acknowledged, key)
    assert created["id"] == "new-pod" and plane.created_payloads == [reviewed]
