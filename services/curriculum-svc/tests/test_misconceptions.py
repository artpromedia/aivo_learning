"""GL-A4-4 — the misconception model as a served curriculum node kind.

A misconception names a specific WRONG understanding that blocks a skill,
with observable indicators so a scorer can RECOGNIZE it. The catalogue is
the vocabulary, never a diagnosis: nothing here asserts a learner holds
one. A dangling binding never invents a misconception, and an unknown
skill is a 404 rather than an empty list.
"""
import pytest
from fastapi.testclient import TestClient

from curriculum_svc.main import app
from curriculum_svc.store import InMemoryCatalogueStore

SERVICE = {"X-Service-Token": "aivo-internal-dev-token"}

MULTIPLY = {
    "id": "mis.math.multiply-always-bigger",
    "subject": "math",
    "label": "Multiplying always makes a bigger number",
    "description": "Generalizes whole-number multiplication to fractions/decimals.",
    "indicators": ["answers 0.5 x 8 as 16", "rejects products smaller than a factor"],
    "source": "Research: Greer (1992), multiplicative reasoning",
}
EQUALS = {
    "id": "mis.math.equals-means-answer",
    "subject": "math",
    "label": "The equals sign means 'the answer comes next'",
    "indicators": ["writes 3+4=7+2=9"],
}


def _store() -> InMemoryCatalogueStore:
    return InMemoryCatalogueStore(
        seed={
            "districts": [{"id": "d1", "name": "D1", "state": "CA", "zipCodes": ["90210"]}],
            "skills": [
                {
                    "id": "math.frac.multiply",
                    "subject": "math",
                    "gradeBand": "5",
                    "label": "Multiply fractions",
                    # One real binding + one dangling id that names nothing.
                    "misconceptionIds": [
                        "mis.math.multiply-always-bigger",
                        "mis.does-not-exist",
                    ],
                },
                {
                    "id": "math.no.mis",
                    "subject": "math",
                    "gradeBand": "5",
                    "label": "Skill with no modeled misconceptions",
                },
            ],
            "contentPacks": [
                {
                    "id": "p1",
                    "title": "P1",
                    "subject": "math",
                    "gradeBand": "5",
                    "districtIds": ["d1"],
                    "skillIds": ["math.frac.multiply", "math.no.mis"],
                    "lifecycleStatus": "approved",
                }
            ],
            "misconceptions": [MULTIPLY, EQUALS],
        }
    )


def test_misconceptions_load_with_their_indicators():
    cat = _store().to_catalogue()
    found = cat.get_misconception("mis.math.multiply-always-bigger")
    assert found is not None
    assert found.label.startswith("Multiplying")
    # Indicators are what makes recognition possible instead of guessing.
    assert "answers 0.5 x 8 as 16" in found.indicators
    assert found.source


def test_skill_binding_resolves_and_dangling_ids_are_skipped():
    cat = _store().to_catalogue()
    found = cat.misconceptions_for_skill("math.frac.multiply")
    # The dangling id names nothing, so nothing is invented for it.
    assert [m.id for m in found] == ["mis.math.multiply-always-bigger"]
    assert cat.misconceptions_for_skill("math.no.mis") == []
    assert cat.misconceptions_for_skill("no.such.skill") == []


def test_list_filters_by_subject():
    cat = _store().to_catalogue()
    assert len(cat.list_misconceptions()) == 2
    assert len(cat.list_misconceptions(subject="math")) == 2
    assert cat.list_misconceptions(subject="ela") == []


@pytest.fixture()
def client(monkeypatch):
    from curriculum_svc import store as store_module

    monkeypatch.setenv("CURRICULUM_PERSISTENCE", "memory")
    store_module.reset_store_for_tests()
    monkeypatch.setattr(store_module, "_store", _store())
    with TestClient(app) as c:
        yield c
    store_module.reset_store_for_tests()


def test_route_lists_the_vocabulary(client):
    res = client.get("/api/curriculum/misconceptions", headers=SERVICE)
    assert res.status_code == 200, res.text
    body = res.json()
    assert {m["id"] for m in body["misconceptions"]} == {MULTIPLY["id"], EQUALS["id"]}
    # Pinning: the served vocabulary carries the graph version it belongs to.
    assert "curriculumVersion" in body


def test_route_narrows_to_one_skill(client):
    res = client.get(
        "/api/curriculum/misconceptions",
        headers=SERVICE,
        params={"skillId": "math.frac.multiply"},
    )
    assert res.status_code == 200
    assert [m["id"] for m in res.json()["misconceptions"]] == [MULTIPLY["id"]]


def test_unknown_skill_is_a_404_not_an_empty_list(client):
    res = client.get(
        "/api/curriculum/misconceptions",
        headers=SERVICE,
        params={"skillId": "typo.skill"},
    )
    # An empty list would read as "this skill has no misconceptions".
    assert res.status_code == 404


def test_lookup_surfaces_skill_misconception_bindings(client):
    res = client.get(
        "/api/curriculum/lookup",
        headers=SERVICE,
        params={"zipCode": "90210", "subject": "math"},
    )
    assert res.status_code == 200, res.text
    skills = {s["id"]: s for s in res.json()["skills"]}
    assert "mis.math.multiply-always-bigger" in skills["math.frac.multiply"]["misconceptionIds"]
    assert skills["math.no.mis"]["misconceptionIds"] == []


def test_misconceptions_require_auth(client):
    assert client.get("/api/curriculum/misconceptions").status_code == 401
