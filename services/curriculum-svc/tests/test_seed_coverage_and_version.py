"""GL-A4-1 / GL-A4-2 — the curriculum authority serves all 16 canonical
subjects and pins a real curriculumVersion.

Pins:
  * the compiled snapshot carries every canonical subject id (the seed
    catalogue exported from @aivo/skill-graphs fills the 14 subjects the
    official imports did not cover);
  * aivo_global packs provide the US platform baseline while district packs
    stay scoped and non-US districts serve their own jurisdiction packs;
  * grade-scoped skill lookups still see seed skills (availability derives
    from per-skill gradeBand, not the pack's coarse "K-12" label);
  * curriculumVersion is non-empty, deterministic, and served by /lookup and
    /version — the producer VersionPins.curriculumVersion was missing.
"""
from fastapi.testclient import TestClient

from curriculum_svc.catalogue import Catalogue, ContentPack, District, Skill, get_catalogue
from curriculum_svc.main import app

CANONICAL_SUBJECTS = {
    "math", "reading", "writing", "science", "social-studies", "coding",
    "speech", "social", "geography", "music", "physical-education",
    "world-languages", "engineering", "executive-function", "life", "art",
}


def _client() -> TestClient:
    return TestClient(app)


AUTH = {"x-service-token": "aivo-internal-dev-token", "x-internal-service": "test"}


class TestSnapshotCoverage:
    def test_snapshot_serves_all_16_canonical_subjects(self):
        cat = get_catalogue()
        served = {s.subject for s in cat.list_skills()}
        missing = CANONICAL_SUBJECTS - served
        assert not missing, f"subjects with no served skills: {sorted(missing)}"

    def test_curriculum_version_is_pinned_and_deterministic(self):
        cat = get_catalogue()
        assert cat.curriculum_version.startswith("cv-")
        assert len(cat.curriculum_version) == 3 + 16


class TestGlobalPackVisibility:
    def _catalogue(self) -> Catalogue:
        skills = [
            Skill(id="aivo.music.rhythm.1", subject="music", grade_band="3",
                  label="Keep a steady beat", summary="", prerequisites=()),
            Skill(id="district.math.1", subject="math", grade_band="3",
                  label="District math", summary="", prerequisites=()),
        ]
        packs = [
            ContentPack(id="aivo-seed-music", title="AIVO baseline — music",
                        subject="music", grade_band="K-12", skill_ids=("aivo.music.rhythm.1",),
                        district_ids=(), scope="aivo_global"),
            ContentPack(id="d1-math", title="District 1 math", subject="math",
                        grade_band="3", skill_ids=("district.math.1",),
                        district_ids=("d1",)),
        ]
        districts = [District(id="d1", name="One", state="CA", zip_codes=("90001",)),
                     District(id="d2", name="Two", state="NY", zip_codes=("10001",)),
                     District(id="d3", name="Three", state="", zip_codes=(), country="NG")]
        return Catalogue(skills, packs, districts, curriculum_version="cv-test")

    def test_global_pack_visible_to_us_districts(self):
        cat = self._catalogue()
        assert cat.skill_is_available_to_district("aivo.music.rhythm.1", "d1")
        assert cat.skill_is_available_to_district("aivo.music.rhythm.1", "d2")

    def test_global_pack_is_not_served_as_international_jurisdiction_content(self):
        cat = self._catalogue()
        assert any(p.id == "aivo-seed-music" for p in cat.list_packs())
        assert cat.resolve_packs_for_scope(district_id="d3", subject="music") == []
        assert not cat.skill_is_available_to_district("aivo.music.rhythm.1", "d3")

    def test_district_pack_stays_scoped(self):
        cat = self._catalogue()
        assert cat.skill_is_available_to_district("district.math.1", "d1")
        assert not cat.skill_is_available_to_district("district.math.1", "d2")

    def test_grade_scoped_lookup_sees_seed_skills(self):
        # The pack label is "K-12"; the skill's own gradeBand is "3" — a
        # grade-3 lookup must still see it (per-skill filtering is the truth).
        cat = self._catalogue()
        found = cat.list_skills(subject="music", grade_band="3", district_id="d2")
        assert [s.id for s in found] == ["aivo.music.rhythm.1"]


class TestVersionApi:
    def test_lookup_carries_curriculum_version(self):
        with _client() as client:
            res = client.get(
                "/api/curriculum/lookup",
                params={"subject": "math", "zipCode": "36618"},
                headers=AUTH,
            )
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["curriculumVersion"].startswith("cv-")

    def test_version_endpoint_reports_identity_and_coverage(self):
        with _client() as client:
            res = client.get("/api/curriculum/version", headers=AUTH)
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["curriculumVersion"].startswith("cv-")
        assert body["skills"] > 1500
        assert CANONICAL_SUBJECTS.issubset(set(body["subjects"]))
