"""Training replacement refuses unsafe resources before allocating compute."""

from __future__ import annotations

import sys
from decimal import Decimal
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "infra/runpod/scripts"))

import replace_training_pod as replacement  # noqa: E402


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
    "85d42ec0b9ad506c86582fa8c69d04b06567badb6bbadd620a3ebc5734b3e83d"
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
    def __init__(self, created):
        self._created = created
        self.created_payloads = []
        self.stopped = []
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
        return {"id": "new-pod"}

    def pod(self, pod_id):
        return dict(self._created)

    def stop(self, pod_id):
        self.stopped.append(pod_id)


def _created(**overrides):
    base = {
        "id": "new-pod",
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


def test_execute_records_redacted_receipt_outside_repository(tmp_path):
    plane = FakePlane(_created())
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
    )
    assert (code, result["outcome"], plane.stopped) == (0, "created", [])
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
    code, result = replacement.run(
        plane,
        "original-pod",
        "source-volume",
        tmp_path,
        execute=True,
        watchdog_hours=0,
        verify_image=lambda image: None,
    )
    assert code == 1 and result["outcome"] == "created-then-stopped"
    assert reason in result["drift"] and plane.stopped == ["new-pod"]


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
