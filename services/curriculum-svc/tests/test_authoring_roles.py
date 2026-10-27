"""G-018: global catalogue authoring is platform-staff only.

Tenant administrators (district / school, in identity-svc's upper-case role
names and the legacy lower-case spellings) must not mutate the catalogue
every tenant resolves against. The internal service token (admin-svc's
platform-admin console path) and platform roles keep working.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from curriculum_svc import store
from curriculum_svc.main import app

client = TestClient(app)
SERVICE = {"X-Service-Token": "aivo-internal-dev-token"}
SKILL = {"id": "roles.skill.1", "subject": "math", "gradeBand": "K", "label": "v1"}


@pytest.fixture(autouse=True)
def memory_store(monkeypatch):
    monkeypatch.setenv("CURRICULUM_PERSISTENCE", "memory")
    store.reset_store_for_tests()
    client.post("/api/curriculum/admin/skills", headers=SERVICE, json=SKILL)
    yield
    store.reset_store_for_tests()


def _bearer(sign_token, role: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign_token({'role': role, 'tenantId': 'tenant-district-1'})}"}


@pytest.mark.parametrize(
    "role",
    ["district_admin", "school_admin", "admin", "DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER", "SPED_LEAD"],
)
def test_tenant_roles_cannot_delete_a_global_skill(jwt_public_key_env, sign_token, role):
    r = client.delete(f"/api/curriculum/admin/skills/{SKILL['id']}", headers=_bearer(sign_token, role))
    assert r.status_code == 403, (role, r.text)
    # The skill survived: the service caller can still delete it.
    again = client.delete(f"/api/curriculum/admin/skills/{SKILL['id']}", headers=SERVICE)
    assert again.status_code == 200


@pytest.mark.parametrize("role", ["district_admin", "school_admin", "DISTRICT_ADMIN"])
def test_tenant_roles_cannot_write_packs_or_pins(jwt_public_key_env, sign_token, role):
    headers = _bearer(sign_token, role)
    pack = client.post(
        "/api/curriculum/admin/packs",
        headers=headers,
        json={"id": "roles.pack", "title": "P", "subject": "math", "gradeBand": "K", "skillIds": [SKILL["id"]]},
    )
    assert pack.status_code == 403
    reload = client.post("/api/curriculum/admin/reload", headers=headers)
    assert reload.status_code == 403


def test_service_token_can_delete_a_skill():
    r = client.delete(f"/api/curriculum/admin/skills/{SKILL['id']}", headers=SERVICE)
    assert r.status_code == 200


@pytest.mark.parametrize("role", ["PLATFORM_ADMIN", "ENGINEERING"])
def test_platform_roles_can_delete_a_skill(jwt_public_key_env, sign_token, role):
    r = client.delete(f"/api/curriculum/admin/skills/{SKILL['id']}", headers=_bearer(sign_token, role))
    assert r.status_code == 200, r.text
