"""GL-A4-6 — school/class/learner curriculum overlays + /path i18n.

Resolution is narrowest-wins (learner > class > school > district): when an
overlay matches, ONLY that scope's packs serve, so an accelerated class does
not also receive the district default. With no overlay the result is exactly
the district resolution, so existing callers are unaffected. `/path` accepts
the same jurisdiction arguments as `/lookup`, not just a US ZIP.
"""
import pytest
from fastapi.testclient import TestClient

from curriculum_svc.main import app
from curriculum_svc.store import InMemoryCatalogueStore

SERVICE = {"X-Service-Token": "aivo-internal-dev-token"}


def _pack(pack_id: str, *, skills: list[str], overlays: list[dict] | None = None) -> dict:
    return {
        "id": pack_id,
        "title": pack_id,
        "subject": "math",
        "gradeBand": "K",
        "districtIds": ["d1"],
        "skillIds": skills,
        "lifecycleStatus": "approved",
        "overlays": overlays or [],
    }


def _store() -> InMemoryCatalogueStore:
    return InMemoryCatalogueStore(
        seed={
            "districts": [
                {"id": "d1", "name": "D1", "state": "CA", "zipCodes": ["90210"]},
                {"id": "ke-nairobi", "name": "Nairobi", "country": "KE", "region": "Nairobi"},
            ],
            "skills": [
                {"id": "math.base", "subject": "math", "gradeBand": "K", "label": "Base"},
                {
                    "id": "math.accel",
                    "subject": "math",
                    "gradeBand": "K",
                    "label": "Accelerated",
                    "prerequisites": ["math.base"],
                },
                {"id": "math.iep", "subject": "math", "gradeBand": "K", "label": "IEP path"},
                {"id": "ke.math", "subject": "math", "gradeBand": "K", "label": "KE math"},
            ],
            "contentPacks": [
                _pack("pack-district", skills=["math.base"]),
                _pack(
                    "pack-school",
                    skills=["math.base", "math.accel"],
                    overlays=[{"scopeType": "school", "scopeId": "school-1"}],
                ),
                _pack(
                    "pack-class",
                    skills=["math.accel"],
                    overlays=[{"scopeType": "class", "scopeId": "class-1"}],
                ),
                _pack(
                    "pack-learner",
                    skills=["math.iep"],
                    overlays=[{"scopeType": "learner", "scopeId": "learner-1"}],
                ),
                {
                    "id": "pack-ke",
                    "title": "KE pack",
                    "subject": "math",
                    "gradeBand": "K",
                    "districtIds": ["ke-nairobi"],
                    "skillIds": ["ke.math"],
                    "lifecycleStatus": "approved",
                },
            ],
        }
    )


def test_district_view_is_unbound_packs_only():
    """With no scope, the district serves its own packs. An overlay-BOUND
    pack is excluded even though it lists the district — binding a pack to a
    school/class/learner is what makes it that scope's pack, so it must not
    leak into the district's default sequence."""
    cat = _store().to_catalogue()
    resolved = cat.resolve_packs_for_scope(district_id="d1", subject="math")
    assert [p.id for p in resolved] == ["pack-district"]
    # A catalogue with no overlays anywhere resolves exactly as before.
    plain = InMemoryCatalogueStore(
        seed={
            "districts": [{"id": "d1", "name": "D1", "state": "CA", "zipCodes": ["90210"]}],
            "skills": [{"id": "math.base", "subject": "math", "gradeBand": "K"}],
            "contentPacks": [_pack("only-pack", skills=["math.base"])],
        }
    ).to_catalogue()
    assert [p.id for p in plain.resolve_packs_for_scope(district_id="d1")] == [
        p.id for p in plain.list_packs(district_id="d1")
    ]


def test_narrowest_scope_wins_and_does_not_stack():
    cat = _store().to_catalogue()
    # A learner bound at every level gets ONLY their learner overlay.
    learner = cat.resolve_packs_for_scope(
        district_id="d1", school_id="school-1", class_id="class-1", learner_id="learner-1"
    )
    assert [p.id for p in learner] == ["pack-learner"]

    # Without the learner binding, the class overlay wins over the school's.
    klass = cat.resolve_packs_for_scope(
        district_id="d1", school_id="school-1", class_id="class-1"
    )
    assert [p.id for p in klass] == ["pack-class"]

    school = cat.resolve_packs_for_scope(district_id="d1", school_id="school-1")
    assert [p.id for p in school] == ["pack-school"]


def test_unmatched_scope_ids_fall_through_to_district():
    cat = _store().to_catalogue()
    resolved = cat.resolve_packs_for_scope(
        district_id="d1", school_id="no-such-school", learner_id="no-such-learner"
    )
    # An overlay id nobody bound must not hide the district's own packs.
    assert "pack-district" in {p.id for p in resolved}


def test_retired_overlay_pack_never_serves():
    store = _store()
    store.upsert(
        "contentPacks",
        {
            **_pack(
                "pack-class",
                skills=["math.accel"],
                overlays=[{"scopeType": "class", "scopeId": "class-1"}],
            ),
            "lifecycleStatus": "retired",
        },
    )
    cat = store.to_catalogue()
    resolved = cat.resolve_packs_for_scope(district_id="d1", class_id="class-1")
    # The retired overlay is gone; resolution falls back to the district.
    assert "pack-class" not in {p.id for p in resolved}
    assert "pack-district" in {p.id for p in resolved}


@pytest.fixture()
def client(monkeypatch):
    from curriculum_svc import store as store_module

    monkeypatch.setenv("CURRICULUM_PERSISTENCE", "memory")
    store_module.reset_store_for_tests()
    monkeypatch.setattr(store_module, "_store", _store())
    with TestClient(app) as c:
        yield c
    store_module.reset_store_for_tests()


def test_lookup_serves_the_overlay_scope(client):
    base = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math"},
    )
    assert base.status_code == 200
    assert {p["id"] for p in base.json()["contentPacks"]} == {"pack-district"}

    overlaid = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math", "classId": "class-1"},
    )
    assert overlaid.status_code == 200
    assert {p["id"] for p in overlaid.json()["contentPacks"]} == {"pack-class"}


def test_lookup_skills_derive_from_the_resolved_packs_not_the_district_union(client):
    """F12-1(a): with a class overlay, the skill list is exactly the union of
    the RESOLVED packs' skills — never the district + every-overlay union that
    used to ride along next to overlay-resolved packs."""
    res = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math", "classId": "class-1"},
    )
    assert res.status_code == 200
    body = res.json()
    assert {p["id"] for p in body["contentPacks"]} == {"pack-class"}
    pack_skill_union = {sid for p in body["contentPacks"] for sid in p["skillIds"]}
    skill_ids = {s["id"] for s in body["skills"]}
    assert skill_ids <= pack_skill_union
    assert skill_ids == {"math.accel"}
    assert "math.base" not in skill_ids
    assert "math.iep" not in skill_ids


def test_district_lookup_does_not_leak_overlay_only_skills(client):
    """F12-1(b): a district lookup (no overlay params) serves only skills the
    district's own (unbound) packs carry — overlay-bound packs that happen to
    list the district leak neither packs nor skills."""
    res = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math"},
    )
    assert res.status_code == 200
    body = res.json()
    assert {p["id"] for p in body["contentPacks"]} == {"pack-district"}
    skill_ids = {s["id"] for s in body["skills"]}
    assert skill_ids == {"math.base"}
    assert "math.accel" not in skill_ids
    assert "math.iep" not in skill_ids


def test_overlay_only_skill_is_served_when_the_overlay_matches(client):
    """F12-1(c): a skill carried by NO district pack (math.iep lives only in
    the learner overlay pack) appears in `skills` exactly when the overlay
    matches."""
    res = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math", "learnerId": "learner-1"},
    )
    assert res.status_code == 200
    body = res.json()
    assert {p["id"] for p in body["contentPacks"]} == {"pack-learner"}
    assert {s["id"] for s in body["skills"]} == {"math.iep"}


def test_skill_lookup_respects_the_overlay_scope(client):
    """F12-1(d): /lookup?skillId honours the same overlay resolution as the
    pack list — an overlay-only skill 403s for the bare district and serves
    for the bound learner."""
    denied = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"skillId": "math.iep", "zipCode": "90210"},
    )
    assert denied.status_code == 403

    served = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"skillId": "math.iep", "zipCode": "90210", "learnerId": "learner-1"},
    )
    assert served.status_code == 200, served.text
    assert [s["id"] for s in served.json()["skills"]] == ["math.iep"]


def test_skill_availability_to_district_excludes_overlay_bound_packs():
    """F12-1: the district-availability predicate no longer counts a pack
    that is bound to a school/class/learner overlay, so /skills/{id}/path
    and prerequisite filtering stop serving overlay-only skills district-wide."""
    cat = _store().to_catalogue()
    assert cat.skill_is_available_to_district("math.base", "d1")
    assert not cat.skill_is_available_to_district("math.iep", "d1")
    assert not cat.skill_is_available_to_district("math.accel", "d1")
    # The scope-aware twin follows the packs it is handed.
    learner_packs = cat.resolve_packs_for_scope(district_id="d1", learner_id="learner-1")
    assert cat.skill_is_available_to_scope("math.iep", learner_packs)
    assert not cat.skill_is_available_to_scope("math.base", learner_packs)


def test_skills_for_packs_filters_by_subject_and_band():
    cat = _store().to_catalogue()
    packs = cat.resolve_packs_for_scope(district_id="d1", class_id="class-1")
    assert [s.id for s in cat.skills_for_packs(packs)] == ["math.accel"]
    assert [s.id for s in cat.skills_for_packs(packs, subject="math", grade_band="K")] == [
        "math.accel"
    ]
    assert cat.skills_for_packs(packs, subject="ela") == []
    assert cat.skills_for_packs(packs, grade_band="7") == []


def test_path_accepts_international_jurisdictions(client):
    # GL-A4-6: /path used to require a US zipCode; a KE learner was locked out.
    res = client.get(
        "/api/curriculum/skills/ke.math/path",
        headers=SERVICE,
        params={"country": "KE", "region": "Nairobi"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["district"]["id"] == "ke-nairobi"


def test_path_still_accepts_a_bare_us_zip(client):
    res = client.get(
        "/api/curriculum/skills/math.base/path",
        headers=SERVICE,
        params={"zipCode": "90210"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["district"]["id"] == "d1"


def test_path_without_any_jurisdiction_is_a_400(client):
    res = client.get("/api/curriculum/skills/math.base/path", headers=SERVICE)
    assert res.status_code == 400


def test_content_upsert_preserves_overlay_bindings_when_omitted(client):
    """Omitting `overlays` on a content edit must NOT unbind the class —
    silently dropping a binding would move a class back to the district
    sequence with no one asking for it. Sending [] clears explicitly."""
    edit = client.put(
        "/api/curriculum/admin/packs/pack-class",
        headers=SERVICE,
        json={
            "id": "pack-class",
            "title": "pack-class v2",
            "subject": "math",
            "gradeBand": "K",
            "districtIds": ["d1"],
            "skillIds": ["math.accel"],
        },
    )
    assert edit.status_code == 200, edit.text
    still_bound = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math", "classId": "class-1"},
    )
    assert {p["id"] for p in still_bound.json()["contentPacks"]} == {"pack-class"}

    cleared = client.put(
        "/api/curriculum/admin/packs/pack-class",
        headers=SERVICE,
        json={
            "id": "pack-class",
            "title": "pack-class v3",
            "subject": "math",
            "gradeBand": "K",
            "districtIds": ["d1"],
            "skillIds": ["math.accel"],
            "overlays": [],
        },
    )
    assert cleared.status_code == 200, cleared.text
    after = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math", "classId": "class-1"},
    )
    # Binding explicitly cleared: the class falls back to the district.
    assert {p["id"] for p in after.json()["contentPacks"]} == {"pack-district", "pack-class"}
