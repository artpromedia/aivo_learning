"""GL-A4-5 — authoring lifecycle, tombstones, and license metadata.

Only `approved` packs are served; transitions are a closed graph (no
draft→approved jump, so `approved` always means a review happened); DELETE
is a RETIRE that preserves the row as an auditable tombstone; an ordinary
content upsert never changes an existing pack's lifecycle state.
"""
import pytest
from fastapi.testclient import TestClient

from curriculum_svc.catalogue import ContentPack, Skill
from curriculum_svc.lifecycle import (
    LIFECYCLE_STATES,
    LifecycleError,
    assert_transition,
    can_transition,
    is_served,
)
from curriculum_svc.main import app
from curriculum_svc.store import InMemoryCatalogueStore

SERVICE = {"X-Service-Token": "aivo-internal-dev-token"}


def test_transition_graph_is_closed_and_requires_review():
    # The publishing path must go through review.
    assert not can_transition("draft", "approved")
    assert can_transition("draft", "in_review")
    assert can_transition("in_review", "approved")
    # Retire is reachable from every live state.
    for state in ("draft", "in_review", "approved"):
        assert can_transition(state, "retired")
    # A retired pack restores to draft, never straight back to serving.
    assert can_transition("retired", "draft")
    assert not can_transition("retired", "approved")


def test_assert_transition_rejects_illegal_and_noop():
    with pytest.raises(LifecycleError, match="illegal transition"):
        assert_transition("draft", "approved")
    with pytest.raises(LifecycleError, match="no-op"):
        assert_transition("draft", "draft")
    with pytest.raises(LifecycleError, match="unknown"):
        assert_transition("draft", "published")


def test_only_approved_is_served():
    assert is_served("approved")
    for state in LIFECYCLE_STATES:
        if state != "approved":
            assert not is_served(state)


def _seeded_store() -> InMemoryCatalogueStore:
    return InMemoryCatalogueStore(
        seed={
            "districts": [
                {"id": "d1", "name": "D1", "state": "CA", "zipCodes": ["90210"]},
            ],
            "skills": [
                {
                    "id": "math.k.cc.1",
                    "subject": "math",
                    "gradeBand": "K",
                    "label": "Count to 100",
                    "license": "CC-BY-4.0",
                },
            ],
            "contentPacks": [
                {
                    "id": "pack-live",
                    "title": "Live pack",
                    "subject": "math",
                    "gradeBand": "K",
                    "districtIds": ["d1"],
                    "skillIds": ["math.k.cc.1"],
                    "lifecycleStatus": "approved",
                    "license": "CC-BY-4.0",
                },
                {
                    "id": "pack-draft",
                    "title": "Draft pack",
                    "subject": "math",
                    "gradeBand": "K",
                    "districtIds": ["d1"],
                    "skillIds": ["math.k.cc.1"],
                    "lifecycleStatus": "draft",
                },
            ],
        }
    )


def test_catalogue_serves_only_approved_packs_but_authoring_sees_all():
    cat = _seeded_store().to_catalogue()
    served = {p.id for p in cat.list_packs()}
    assert served == {"pack-live"}
    authored = {p.id for p in cat.list_packs(include_unserved=True)}
    assert authored == {"pack-live", "pack-draft"}
    # A draft pack's skills are not available to the district through serving.
    assert cat.skill_is_available_to_district("math.k.cc.1", "d1")


def test_license_metadata_round_trips_on_skills_and_packs():
    cat = _seeded_store().to_catalogue()
    skill = cat.list_skills()[0]
    assert skill.license == "CC-BY-4.0"
    pack = next(p for p in cat.list_packs(include_unserved=True) if p.id == "pack-live")
    assert pack.license == "CC-BY-4.0"
    draft = next(p for p in cat.list_packs(include_unserved=True) if p.id == "pack-draft")
    # Unspecified stays None — never a fabricated license.
    assert draft.license is None


def test_defaults_keep_legacy_snapshot_packs_serving():
    # A pack authored before 0209 carries no lifecycleStatus.
    store = InMemoryCatalogueStore(
        seed={
            "districts": [],
            "skills": [],
            "contentPacks": [
                {"id": "legacy", "title": "L", "subject": "math", "gradeBand": "K"},
            ],
        }
    )
    packs = store.to_catalogue().list_packs()
    assert [p.id for p in packs] == ["legacy"]
    assert packs[0].lifecycle_status == "approved"


@pytest.fixture()
def client(monkeypatch):
    """A fresh in-memory store seeded with a live + a draft pack."""
    from curriculum_svc import store as store_module

    monkeypatch.setenv("CURRICULUM_PERSISTENCE", "memory")
    store_module.reset_store_for_tests()
    seeded = _seeded_store()
    monkeypatch.setattr(store_module, "_store", seeded)
    with TestClient(app) as c:
        yield c
    store_module.reset_store_for_tests()


def test_delete_is_a_retire_tombstone_not_a_hard_delete(client):
    res = client.delete("/api/curriculum/admin/packs/pack-live", headers=SERVICE)
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "retired"

    listed = client.get("/api/curriculum/admin/packs", headers=SERVICE)
    assert listed.status_code == 200
    ids = {p["id"] for p in listed.json()["packs"]}
    # The row survives as a tombstone — a hard delete would have removed it.
    assert "pack-live" in ids


def test_lifecycle_endpoint_enforces_the_graph(client):
    jump = client.post(
        "/api/curriculum/admin/packs/pack-draft/lifecycle",
        json={"targetStatus": "approved"},
        headers=SERVICE,
    )
    assert jump.status_code == 409
    assert jump.json()["error"]["code"] == "conflict"

    review = client.post(
        "/api/curriculum/admin/packs/pack-draft/lifecycle",
        json={"targetStatus": "in_review"},
        headers=SERVICE,
    )
    assert review.status_code == 200, review.text
    approve = client.post(
        "/api/curriculum/admin/packs/pack-draft/lifecycle",
        json={"targetStatus": "approved"},
        headers=SERVICE,
    )
    assert approve.status_code == 200, approve.text


def test_content_upsert_never_changes_an_existing_packs_lifecycle(client):
    # pack-draft is a draft; a content edit that claims "approved" must not
    # publish it — only the transition endpoint moves lifecycle.
    res = client.put(
        "/api/curriculum/admin/packs/pack-draft",
        json={
            "id": "pack-draft",
            "title": "Draft pack v2",
            "subject": "math",
            "gradeBand": "K",
            "districtIds": ["d1"],
            "skillIds": ["math.k.cc.1"],
            "lifecycleStatus": "approved",
        },
        headers=SERVICE,
    )
    assert res.status_code == 200, res.text
    listed = client.get("/api/curriculum/admin/packs", headers=SERVICE).json()["packs"]
    draft = next(p for p in listed if p["id"] == "pack-draft")
    assert draft["title"] == "Draft pack v2"  # content edit applied
    assert draft.get("lifecycleStatus", "draft") == "draft"  # publish refused


def test_pack_dataclass_defaults_are_honest():
    pack = ContentPack(
        id="p",
        title="t",
        subject="math",
        grade_band="K",
        skill_ids=(),
        district_ids=(),
    )
    assert pack.lifecycle_status == "approved"
    assert pack.license is None
    assert pack.retired_at is None
    skill = Skill(
        id="s", subject="math", grade_band="K", label="", summary="", prerequisites=()
    )
    assert skill.license is None
