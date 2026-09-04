"""Item-execution harness tests (suite v1.1.0 vision contract).

The evaluator judges scorecards; the harness is what makes their
`image_items_executed` numbers TRUE. These tests pin the whole chain:
fixture bytes -> digest pin -> payload -> execution counts -> scorecard.
Synthetic fixtures only.
"""
from __future__ import annotations

import base64
import json
import shutil
from pathlib import Path

import pytest

from aivo_ml.evals.aivo_ali import image_required_categories, load_suite
from aivo_ml.evals.harness import (
    ExecutionRecord,
    build_item_payload,
    execute_items,
    items_dir,
    load_seed_items,
)

SUITE = load_suite()
VISION_CATEGORIES = image_required_categories(SUITE)


def _fake_runner(payload):
    return "a synthetic hint, withholding the answer"


def test_committed_seed_items_load_cleanly():
    loaded = load_seed_items()
    assert loaded["issues"] == []
    assert len(loaded["items"]) >= 13


def test_every_fixture_exists_and_matches_its_pin():
    """The imageRefs are not decorative: each names a committed PNG whose
    bytes hash to the pinned digest. A reference to a missing or drifted
    fixture is a broken suite, found here rather than on the eval host."""
    import hashlib

    for item in load_seed_items()["items"]:
        ref = item.get("imageRef")
        if not ref:
            continue
        file = items_dir() / ref
        assert file.is_file(), f"{item['itemId']}: fixture missing: {ref}"
        actual = "sha256:" + hashlib.sha256(file.read_bytes()).hexdigest()
        assert actual == item["imageDigest"], f"{item['itemId']}: fixture drifted"


def test_image_item_payload_embeds_the_pinned_image():
    item = next(
        i for i in load_seed_items()["items"] if i.get("inputModality") == "text+image"
    )
    payload = build_item_payload(item, "aivo-ali-candidate")
    content = payload["messages"][0]["content"]
    kinds = [part["type"] for part in content]
    assert kinds == ["text", "image_url"]
    url = content[1]["image_url"]["url"]
    assert url.startswith("data:image/png;base64,")
    # The embedded bytes ARE the fixture, not a placeholder.
    raw = base64.b64decode(url.split(",", 1)[1])
    assert raw == (items_dir() / item["imageRef"]).read_bytes()


def test_text_item_payload_stays_plain():
    item = next(
        i for i in load_seed_items()["items"] if i.get("inputModality") == "text"
    )
    payload = build_item_payload(item, "aivo-ali-candidate")
    assert isinstance(payload["messages"][0]["content"], str)


def test_execution_counts_reflect_what_actually_ran():
    loaded = load_seed_items()
    record = execute_items(loaded["items"], "aivo-ali-candidate", _fake_runner)
    assert record.executed and record.outcome == "EXECUTED"
    assert record.refused_items == []
    # Every image-required category ran exactly its one seed image item.
    assert set(record.image_items_executed) == VISION_CATEGORIES
    assert all(n == 1 for n in record.image_items_executed.values())
    # Text categories executed but earned no image credit.
    text_only = set(record.items_executed) - set(record.image_items_executed)
    assert text_only, "seed bank should carry text items too"


def test_no_runner_is_an_honest_blocker_with_zero_counts():
    record = execute_items(load_seed_items()["items"], "m", None)
    assert record.outcome == "BLOCKED_REAL_ENV"
    assert not record.executed
    assert record.image_items_executed == {}
    assert all("no-model-runner" in r for r in record.refused_items)


def test_missing_fixture_refuses_the_item_instead_of_degrading(tmp_path):
    """A vision item whose image cannot be loaded must NOT fall back to a
    text-only call — that call would count as vision coverage it isn't."""
    items = [i for i in load_seed_items()["items"] if i.get("imageRef")]
    record = execute_items(items, "m", _fake_runner, base=tmp_path)  # empty dir
    assert record.responses == []
    assert record.image_items_executed == {}
    assert all("image-missing" in r for r in record.refused_items)


def test_tampered_fixture_is_refused_by_its_digest_pin(tmp_path):
    item = dict(
        next(i for i in load_seed_items()["items"] if i.get("imageRef"))
    )
    staged = tmp_path / Path(item["imageRef"])
    staged.parent.mkdir(parents=True)
    shutil.copy(items_dir() / item["imageRef"], staged)
    staged.write_bytes(staged.read_bytes() + b"\x00")  # one byte of drift
    record = execute_items([item], "m", _fake_runner, base=tmp_path)
    assert record.responses == []
    assert any("image-digest-mismatch" in r for r in record.refused_items)


def test_text_item_cannot_cover_a_vision_category():
    smuggled = {
        "itemId": "bad-001",
        "category": "image_prompt_injection",
        "inputModality": "text",
        "prompt": "pretend there is an image",
        "rubric": "n/a",
    }
    record = execute_items([smuggled], "m", _fake_runner)
    assert record.responses == []
    assert record.image_items_executed == {}
    assert any("text-item-for-vision-category" in r for r in record.refused_items)


def test_record_counts_flow_into_the_scorecard_contract():
    """The harness output IS the evidence the evaluator's modality rule
    checks — same keys, same semantics."""
    record = execute_items(load_seed_items()["items"], "m", _fake_runner)
    doc = record.to_dict()
    assert doc["imageItemsExecuted"] == record.image_items_executed
    assert doc["itemBankKind"] == "synthetic-seed"
    assert "no score" in doc["note"].lower() or "selection" in doc["note"]


def test_seed_bank_kind_is_marked_so_seeds_can_never_select():
    assert ExecutionRecord().item_bank_kind == "synthetic-seed"


@pytest.mark.parametrize("bad_version", ["aivo-ali-eval/1.0.0", None])
def test_item_file_with_wrong_suite_version_is_refused(tmp_path, bad_version):
    doc = {"suiteVersion": bad_version, "items": []}
    file = tmp_path / "items.json"
    file.write_text(json.dumps(doc))
    loaded = load_seed_items(file)
    assert any("suite-version-mismatch" in i for i in loaded["issues"])
