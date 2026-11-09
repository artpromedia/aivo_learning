"""CC-12 — authority pins and the graph import are consistent across stores.

* In-memory store: pins are an authoring entity; the resolver honours them
  after a write and stops after a delete; the authoring API validates pins
  against the graph (unknown / non-selectable authority, foreign edition).
* Postgres (local throwaway DB, via `psql` — this environment has no
  psycopg): migration 0251 applies on top of the curriculum tables, is
  idempotent, migrates existing `curriculum_frameworks` rows into aliases
  with `lossy` NULL, refuses UPDATE/DELETE on edition rows, accepts the
  import script's SQL idempotently, and its hand-written down migration
  restores the pre-0251 schema.

The Postgres half runs only where `psql` and the local server exist; the
skip reason is explicit so a run without them is visibly not a pass.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from curriculum_svc import store as store_module
from curriculum_svc.authority_resolver import AuthorityResolver, ResolveRequest
from curriculum_svc.catalogue import (
    authority_pin_to_dict,
    get_catalogue,
    parse_authority_pin_id,
)
from curriculum_svc.main import app

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SERVICE = _REPO_ROOT / "services" / "curriculum-svc"
_DRIZZLE = _REPO_ROOT / "packages" / "db" / "drizzle"
DEV = {"X-Service-Token": "aivo-internal-dev-token"}


@pytest.fixture
def memory_store(monkeypatch):
    monkeypatch.setenv("CURRICULUM_PERSISTENCE", "memory")
    store_module.reset_store_for_tests()
    yield store_module.get_store()
    store_module.reset_store_for_tests()


# ── In-memory store ───────────────────────────────────────────────────


def test_pins_are_honoured_after_write_and_forgotten_after_delete(memory_store):
    cat = get_catalogue()
    assert cat.authority_pins() == []
    memory_store.upsert(
        "authorityPins",
        {"scopeType": "school", "scopeId": "school-A", "authorityId": "us-tx-tea"},
    )
    cat = get_catalogue()
    pins = cat.authority_pins("school", "school-A")
    assert [p.authority_id for p in pins] == ["us-tx-tea"]
    r = AuthorityResolver(catalogue=cat, pins=cat.authority_pins())
    out = r.resolve(ResolveRequest(country="US", postal_code="55104", school_id="school-A"))
    assert out["authorityId"] == "us-tx-tea" and out["evidence"] == "school_pin"
    # Same pin written twice is one row (derived identity).
    memory_store.upsert(
        "authorityPins",
        {"scopeType": "school", "scopeId": "school-A", "authorityId": "us-tx-tea"},
    )
    assert len(get_catalogue().authority_pins("school", "school-A")) == 1
    pin_id = "school:school-A:us-tx-tea:"
    assert memory_store.delete("authorityPins", pin_id) is True
    assert get_catalogue().authority_pins("school", "school-A") == []
    assert memory_store.delete("authorityPins", pin_id) is False


def test_pin_ids_with_namespaced_scope_ids_round_trip(memory_store):
    """A scope id may contain ':' (tenant-namespaced learner ids). The pin id
    is still unambiguous because the outer segments — scope type, authority
    slug, ISO date — can never contain one; the parser anchors on them."""
    scope_id = "tenant:acme:learner:42"
    memory_store.upsert(
        "authorityPins",
        {"scopeType": "learner_homeschool", "scopeId": scope_id, "authorityId": "ibo"},
    )
    pins = get_catalogue().authority_pins("learner_homeschool", scope_id)
    assert len(pins) == 1
    pin_id = authority_pin_to_dict(pins[0])["id"]
    assert pin_id == "learner_homeschool:tenant:acme:learner:42:ibo:"
    assert parse_authority_pin_id(pin_id) == ("learner_homeschool", scope_id, "ibo", None)
    assert parse_authority_pin_id("district:d:1:us-ccss:2020-08-01") == (
        "district",
        "d:1",
        "us-ccss",
        "2020-08-01",
    )
    for bad in ("planet:x:ibo:", "school:x", "school:x:ibo:yesterday", "school::ibo:", ":a:b:"):
        with pytest.raises(ValueError):
            parse_authority_pin_id(bad)
    assert memory_store.delete("authorityPins", pin_id) is True
    assert get_catalogue().authority_pins("learner_homeschool", scope_id) == []


def test_store_rejects_a_malformed_pin(memory_store):
    with pytest.raises(ValueError, match="scopeType"):
        memory_store.upsert(
            "authorityPins", {"scopeType": "planet", "scopeId": "x", "authorityId": "sa-moe"}
        )
    with pytest.raises(ValueError, match="non-empty"):
        memory_store.upsert(
            "authorityPins", {"scopeType": "school", "scopeId": "", "authorityId": "sa-moe"}
        )


def test_authoring_api_validates_pins_against_the_graph(memory_store):
    with TestClient(app) as client:
        base = "/api/curriculum/admin/authority-pins"
        ok = client.put(
            base,
            json={
                "scopeType": "district",
                "scopeId": "tx-houston-isd",
                "authorityId": "us-ccss",
                "authorityVersionId": "us-ccss:2010",
                "effectiveFrom": "2020-08-01",
            },
            headers=DEV,
        )
        assert ok.status_code == 200, ok.text
        assert ok.json()["id"] == "district:tx-houston-isd:us-ccss:2020-08-01"

        listed = client.get(base, params={"scopeType": "district"}, headers=DEV).json()["pins"]
        assert listed[0]["authorityVersionId"] == "us-ccss:2010"
        assert listed[0]["assignedBy"]

        # The resolver over the live store now uses the pin.
        r = client.get(
            "/api/curriculum/jurisdictions/resolve",
            params={"country": "US", "districtId": "tx-houston-isd"},
            headers=DEV,
        )
        assert r.status_code == 200 and r.json()["authority"]["evidence"] == "district_pin"

        for bad, field in (
            ({"scopeType": "school", "scopeId": "s", "authorityId": "nope"}, "authorityId"),
            ({"scopeType": "school", "scopeId": "s", "authorityId": "ae-du-khda"}, "authorityId"),
            (
                {
                    "scopeType": "school",
                    "scopeId": "s",
                    "authorityId": "us-tx-tea",
                    "authorityVersionId": "us-ccss:2010",
                },
                "authorityVersionId",
            ),
            ({"scopeType": "galaxy", "scopeId": "s", "authorityId": "us-tx-tea"}, "scopeType"),
            (
                {
                    "scopeType": "school",
                    "scopeId": "s",
                    "authorityId": "us-tx-tea",
                    "effectiveFrom": "2020-01-01",
                    "effectiveTo": "2019-01-01",
                },
                "effectiveTo",
            ),
        ):
            res = client.put(base, json=bad, headers=DEV)
            assert res.status_code == 422, res.text
            assert any(e["field"] == field for e in res.json()["error"]["details"]["errors"])

        gone = client.delete(f"{base}/district:tx-houston-isd:us-ccss:2020-08-01", headers=DEV)
        assert gone.status_code == 200
        assert (
            client.delete(
                f"{base}/district:tx-houston-isd:us-ccss:2020-08-01", headers=DEV
            ).status_code
            == 404
        )


def test_pins_are_read_only_in_snapshot_mode():
    with TestClient(app) as client:
        res = client.put(
            "/api/curriculum/admin/authority-pins",
            json={"scopeType": "school", "scopeId": "s", "authorityId": "sa-moe"},
            headers=DEV,
        )
        assert res.status_code == 503


def test_pack_upsert_validates_authority_version(memory_store):
    with TestClient(app) as client:
        body = {
            "id": "gb-england-y1-maths-2026",
            "title": "x",
            "subject": "math",
            "gradeBand": "Year-1",
            "frameworkCode": "UK-NC",
            "districtIds": ["gb-england"],
            "skillIds": ["uk-nc.math.y1.number-to-100"],
            "authorityVersionId": "us-ccss:2010",
        }
        res = client.put(
            "/api/curriculum/admin/packs/gb-england-y1-maths-2026", json=body, headers=DEV
        )
        assert res.status_code == 422
        assert "owned by gb-eng-dfe" in res.text
        body["authorityVersionId"] = "gb-eng-dfe:nc-2014"
        res = client.put(
            "/api/curriculum/admin/packs/gb-england-y1-maths-2026", json=body, headers=DEV
        )
        assert res.status_code == 200, res.text
        pack = get_catalogue()._packs["gb-england-y1-maths-2026"]
        assert pack.authority_version_id == "gb-eng-dfe:nc-2014"


# ── Postgres (psql-driven) ────────────────────────────────────────────

_PG_ADMIN = os.environ.get(
    "AIVO_TEST_PG_ADMIN_URL", "postgres://postgres:postgres@127.0.0.1:5432/postgres"
)


def _psql(
    url: str, sql: str | None = None, file: Path | None = None
) -> subprocess.CompletedProcess:
    cmd = ["psql", url, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-A"]
    if file is not None:
        cmd += ["-f", str(file)]
    else:
        cmd += ["-c", sql or ""]
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def _pg_available() -> bool:
    if shutil.which("psql") is None:
        return False
    return _psql(_PG_ADMIN, "SELECT 1").returncode == 0


@pytest.fixture(scope="module")
def throwaway_db():
    if not _pg_available():
        pytest.skip(
            "psql and a local PostgreSQL at 127.0.0.1:5432 are required for the migration test"
        )
    name = f"aivo_cc12_store_{uuid.uuid4().hex[:8]}"
    assert _psql(_PG_ADMIN, f'CREATE DATABASE "{name}"').returncode == 0
    url = _PG_ADMIN.rsplit("/", 1)[0] + f"/{name}"
    try:
        yield url
    finally:
        _psql(_PG_ADMIN, f'DROP DATABASE IF EXISTS "{name}"')


def _apply(url: str, path: Path) -> None:
    res = _psql(url, file=path)
    assert res.returncode == 0, f"{path.name}: {res.stderr}"


def test_migration_0251_up_import_immutability_and_down(throwaway_db):
    url = throwaway_db
    for name in (
        "0067_curriculum_catalogue.sql",
        "0209_curriculum_lifecycle.sql",
        "0210_curriculum_pack_overlays.sql",
        "0211_curriculum_misconceptions.sql",
    ):
        _apply(url, _DRIZZLE / name)
    # A pre-existing country-level row, exactly like production would have.
    assert (
        _psql(
            url,
            "INSERT INTO curriculum_frameworks (country, framework, standards_code, grade_band_scheme) "
            "VALUES ('GB', 'UK National Curriculum', 'UK-NC', 'GB-KS'), "
            "('NG', 'Nigeria NERDC Curriculum', 'NG-NERDC', 'NG-BASIC') ON CONFLICT DO NOTHING",
        ).returncode
        == 0
    )

    forward = _DRIZZLE / "0251_curriculum_authority_graph.sql"
    _apply(url, forward)
    _apply(url, forward)  # idempotent

    # Existing rows migrated verbatim into aliases with lossy UNKNOWN (NULL).
    out = _psql(
        url,
        "SELECT alias, lossy IS NULL, migrated_from_frameworks_row FROM curriculum_authority_aliases ORDER BY alias",
    )
    assert out.stdout.strip().splitlines() == ["GB|t|t", "NG|t|t"]

    # Import the graph (idempotent SQL emitted by the script).
    import_sql = Path(_SERVICE / "scripts" / "import_authority_graph.py")
    gen = subprocess.run(
        [sys.executable, str(import_sql), "--sql"],
        capture_output=True,
        text=True,
        check=False,
        cwd=_SERVICE,
    )
    assert gen.returncode == 0, gen.stderr
    sql_path = Path(os.environ.get("TMPDIR", "/tmp")) / f"cc12-import-{uuid.uuid4().hex[:8]}.sql"
    sql_path.write_text(gen.stdout, encoding="utf-8")
    try:
        _apply(url, sql_path)
        _apply(url, sql_path)  # idempotent re-import
    finally:
        sql_path.unlink(missing_ok=True)

    counts = _psql(
        url,
        "SELECT (SELECT count(*) FROM curriculum_authorities), "
        "(SELECT count(*) FROM curriculum_authority_versions), "
        "(SELECT count(*) FROM curriculum_jurisdiction_defaults), "
        "(SELECT count(*) FROM curriculum_authority_aliases)",
    ).stdout.strip()
    from curriculum_svc.authority_graph import get_graph

    g = get_graph()
    assert counts == "|".join(
        str(n)
        for n in (
            len(g.authorities),
            len(g.all_versions()),
            len(g.countries) + len(g.subdivisions),
            len(g.aliases),
        )
    )
    # The migrated rows were reconciled: GB is now lossy=true with a reason, NG exact.
    out = _psql(
        url,
        "SELECT alias, lossy, default_authority_id IS NULL FROM curriculum_authority_aliases WHERE alias IN ('GB','NG') ORDER BY alias",
    )
    assert out.stdout.strip().splitlines() == ["GB|t|t", "NG|f|f"]

    # Edition rows are append-only at the database layer.
    upd = _psql(
        url,
        "UPDATE curriculum_authority_versions SET edition = 'x' WHERE version_id = 'gb-eng-dfe:nc-2014'",
    )
    assert upd.returncode != 0 and "append-only" in upd.stderr
    dele = _psql(
        url, "DELETE FROM curriculum_authority_versions WHERE version_id = 'gb-eng-dfe:nc-2014'"
    )
    assert dele.returncode != 0 and "append-only" in dele.stderr

    # Pins: unique per (scope, authority, effective_from) with NULL folded.
    ins = (
        "INSERT INTO curriculum_authority_pins (scope_type, scope_id, authority_id) "
        "VALUES ('school', 's1', 'us-tx-tea')"
    )
    assert _psql(url, ins).returncode == 0
    assert _psql(url, ins).returncode != 0  # duplicate undated pin refused
    bad_scope = _psql(
        url,
        "INSERT INTO curriculum_authority_pins (scope_type, scope_id, authority_id) VALUES ('planet', 's', 'us-tx-tea')",
    )
    assert bad_scope.returncode != 0
    unknown_authority = _psql(
        url,
        "INSERT INTO curriculum_authority_pins (scope_type, scope_id, authority_id) VALUES ('school', 's2', 'nope')",
    )
    assert unknown_authority.returncode != 0

    # Pack attribution column exists and is FK-checked.
    assert (
        _psql(
            url,
            "INSERT INTO curriculum_content_packs (id, title, subject, grade_band, authority_version_id) VALUES ('p1','p','math','K','gb-eng-dfe:nc-2014')",
        ).returncode
        == 0
    )
    assert (
        _psql(
            url,
            "INSERT INTO curriculum_content_packs (id, title, subject, grade_band, authority_version_id) VALUES ('p2','p','math','K','gb-eng-dfe:nc-2099')",
        ).returncode
        != 0
    )

    # Down migration restores the pre-0251 schema and leaves the legacy table alone.
    _apply(url, _DRIZZLE / "down" / "0251_curriculum_authority_graph.down.sql")
    remaining = _psql(
        url,
        "SELECT count(*) FROM information_schema.tables WHERE table_name LIKE 'curriculum_authorit%' "
        "OR table_name = 'curriculum_jurisdiction_defaults'",
    ).stdout.strip()
    assert remaining == "0"
    col = _psql(
        url,
        "SELECT count(*) FROM information_schema.columns WHERE table_name='curriculum_content_packs' AND column_name='authority_version_id'",
    ).stdout.strip()
    assert col == "0"
    assert _psql(url, "SELECT count(*) FROM curriculum_frameworks").stdout.strip() == "2"
    # And the forward migration applies cleanly again after the down.
    _apply(url, forward)


def _emit(raw) -> str:
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import import_authority_graph as importer

    return importer.emit_sql(raw)


def _write_sql(text: str) -> Path:
    path = Path(os.environ.get("TMPDIR", "/tmp")) / f"cc12-drift-{uuid.uuid4().hex[:8]}.sql"
    path.write_text(text, encoding="utf-8")
    return path


def test_reimport_detects_a_drifted_edition_row_and_applies_nothing(throwaway_db):
    """Planted defect: the artifact's evidence for `gb-eng-dfe:nc-2014` is
    changed under the SAME version_id (and, in the same artifact, an
    authority's display name). The append-only table cannot update the
    edition row, so a silent re-import would leave a stale row behind a
    successful exit code. The generated SQL must instead ABORT, naming the
    drifted version — and because the check runs inside the transaction,
    the display-name change is rolled back too: nothing is applied."""
    import copy

    from curriculum_svc.authority_graph import bundled_graph_raw, get_graph

    url = throwaway_db
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import import_authority_graph as importer

    # Fresh import of the committed artifact (the previous test left the
    # forward schema re-applied and empty).
    pristine = _write_sql(importer.emit_sql())
    try:
        _apply(url, pristine)
    finally:
        pristine.unlink(missing_ok=True)
    stored = _psql(
        url,
        "SELECT record_digest FROM curriculum_authority_versions WHERE version_id = 'gb-eng-dfe:nc-2014'",
    ).stdout.strip()
    assert stored == get_graph().version("gb-eng-dfe:nc-2014").record_digest()
    before_count = _psql(url, "SELECT count(*) FROM curriculum_authority_versions").stdout.strip()

    raw = copy.deepcopy(bundled_graph_raw())
    dfe = next(a for a in raw["authorities"] if a["authorityId"] == "gb-eng-dfe")
    dfe["displayName"] = "Department for Education (England) — RENAMED"
    dfe["editions"][0]["evidence"] = "tampered: a different framework document"
    drifted = _write_sql(_emit(raw))
    try:
        res = _psql(url, file=drifted)
    finally:
        drifted.unlink(missing_ok=True)
    assert res.returncode != 0, "a drifted edition must abort the import"
    assert "drift" in res.stderr and "gb-eng-dfe:nc-2014" in res.stderr
    # Nothing was applied: the edition row is unchanged AND the rename in
    # the same transaction was rolled back.
    after = _psql(
        url,
        "SELECT record_digest FROM curriculum_authority_versions WHERE version_id = 'gb-eng-dfe:nc-2014'",
    ).stdout.strip()
    assert after == stored
    assert _psql(url, "SELECT count(*) FROM curriculum_authority_versions").stdout.strip() == (
        before_count
    )
    name = _psql(
        url, "SELECT display_name FROM curriculum_authorities WHERE authority_id = 'gb-eng-dfe'"
    ).stdout.strip()
    assert "RENAMED" not in name

    # The read-only check: passes for the committed artifact, fails for the
    # drifted one, and never writes.
    ok_check = _write_sql(importer.emit_check_sql())
    bad_check = _write_sql(importer.emit_check_sql(raw))
    try:
        assert _psql(url, file=ok_check).returncode == 0
        bad = _psql(url, file=bad_check)
        assert bad.returncode != 0 and "gb-eng-dfe:nc-2014" in bad.stderr
    finally:
        ok_check.unlink(missing_ok=True)
        bad_check.unlink(missing_ok=True)
    # The subjects columns are populated from the artifact, not placeholders.
    subj = _psql(
        url,
        "SELECT subjects::text FROM curriculum_authorities WHERE authority_id = 'us-ccss'",
    ).stdout.strip()
    assert subj == '["ela", "math"]'
    subj = _psql(
        url,
        "SELECT subjects::text FROM curriculum_authority_versions WHERE version_id = 'us-ccss:2010'",
    ).stdout.strip()
    assert subj == '["ela", "math"]'
    # A re-import of the unchanged artifact is still idempotent after all that.
    again = _write_sql(importer.emit_sql())
    try:
        _apply(url, again)
    finally:
        again.unlink(missing_ok=True)

    # The pin DELETE statement the Postgres store issues, driven with the
    # parsed identity of a namespaced scope id (the driver itself is not
    # installed here — see the evidence bundle's HOLD).
    assert (
        _psql(
            url,
            "INSERT INTO curriculum_authority_pins (scope_type, scope_id, authority_id) "
            "VALUES ('learner_homeschool', 'tenant:acme:learner:42', 'ibo')",
        ).returncode
        == 0
    )
    scope_type, scope_id, authority_id, eff = parse_authority_pin_id(
        "learner_homeschool:tenant:acme:learner:42:ibo:"
    )
    deleted = _psql(
        url,
        f"DELETE FROM curriculum_authority_pins WHERE scope_type = '{scope_type}' AND scope_id = "
        f"'{scope_id}' AND authority_id = '{authority_id}' AND "
        f"COALESCE(effective_from, DATE '1970-01-01') = COALESCE({'NULL' if eff is None else repr(eff)}::date, DATE '1970-01-01')",
    )
    assert deleted.returncode == 0
    assert _psql(url, "SELECT count(*) FROM curriculum_authority_pins").stdout.strip() == "0"
