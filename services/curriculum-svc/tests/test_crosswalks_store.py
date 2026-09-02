"""CC-26 — migration 0254 and the Postgres crosswalk ledger against a
THROWAWAY local database: the SQL layer through `psql` (records the real
domain produced against the bundled graph) AND the store's driver path
(`PostgresCatalogueStore`) when `psycopg` is importable.

Proves: the forward migration applies on top of 0067..0211 + 0251 + the
imported authority graph and is idempotent; a real candidate and a real
reviewed record insert; every CHECK constraint refuses what the domain
refuses (a candidate dressed as an equivalence, a reviewed band on a
candidate, a learner-facing candidate, a reviewer equal to the generator, a
non-expert reviewer, a training flag in the record, an id that is not the
content address, an unknown edition, a second successor, a successor from
another lineage or with a skipped version — the chain-link row trigger);
UPDATE / DELETE are refused by the trigger; the hand-written down migration
removes everything and the forward migration re-applies.

The suite runs only where `psql` and the local server exist. Where the
environment declares that Postgres IS available (`CURRICULUM_DATABASE_URL`,
`AIVO_TEST_PG_ADMIN_URL` or `AIVO_REQUIRE_POSTGRES_TESTS=1` set — CI's
Postgres-backed step sets the first) a missing `psql` / server / `psycopg`
is a FAILURE, never a skip; elsewhere (the infra-free python-validate
matrix) the skip reason is explicit so a run without them is visibly not a
pass.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import uuid
from pathlib import Path

import pytest

from curriculum_svc.authority_graph import get_graph
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.crosswalk_candidates import propose_candidate
from curriculum_svc.crosswalks import NO_DIFFERENCE, CrosswalkLedger

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SERVICE = _REPO_ROOT / "services" / "curriculum-svc"
_DRIZZLE = _REPO_ROOT / "packages" / "db" / "drizzle"
FORWARD = _DRIZZLE / "0254_curriculum_crosswalks.sql"
DOWN = _DRIZZLE / "down" / "0254_curriculum_crosswalks.down.sql"
BASE_MIGRATIONS = (
    "0067_curriculum_catalogue.sql",
    "0209_curriculum_lifecycle.sql",
    "0210_curriculum_pack_overlays.sql",
    "0211_curriculum_misconceptions.sql",
    "0251_curriculum_authority_graph.sql",
)


def _admin_url() -> str:
    """Superuser DSN for CREATE/DROP DATABASE: explicit, else derived from
    the service DSN CI provides, else the documented local default."""
    explicit = os.environ.get("AIVO_TEST_PG_ADMIN_URL")
    if explicit:
        return explicit
    service_dsn = os.environ.get("CURRICULUM_DATABASE_URL")
    if service_dsn:
        return service_dsn.rsplit("/", 1)[0] + "/postgres"
    return "postgres://postgres:postgres@127.0.0.1:5432/postgres"


_PG_ADMIN = _admin_url()


def _postgres_declared_available() -> bool:
    """True when the environment says a Postgres is provided — then a
    missing psql / server / driver is a failure, not a skip. Keyed on the
    explicit DSN variables (never on a bare ``CI`` flag: the infra-free
    python-validate matrix runs under ``CI=true`` with no database)."""
    return bool(
        os.environ.get("CURRICULUM_DATABASE_URL")
        or os.environ.get("AIVO_TEST_PG_ADMIN_URL")
        or os.environ.get("AIVO_REQUIRE_POSTGRES_TESTS")
    )


def _driver_available() -> bool:
    try:
        import psycopg  # noqa: F401
    except ImportError:
        return False
    return True


def _psql(
    url: str, sql: str | None = None, file: Path | None = None
) -> subprocess.CompletedProcess:
    cmd = ["psql", url, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-A"]
    cmd += ["-f", str(file)] if file is not None else ["-c", sql or ""]
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def _pg_available() -> bool:
    return shutil.which("psql") is not None and _psql(_PG_ADMIN, "SELECT 1").returncode == 0


def _require_pg() -> None:
    if _pg_available():
        return
    reason = "psql and a reachable PostgreSQL (AIVO_TEST_PG_ADMIN_URL) are required"
    if _postgres_declared_available():
        pytest.fail(f"{reason}; the environment declares Postgres available")
    pytest.skip(f"{reason} for the migration test")


def _create_throwaway(purpose: str):
    name = f"aivo_cc26_{purpose}_{uuid.uuid4().hex[:8]}"
    assert _psql(_PG_ADMIN, f'CREATE DATABASE "{name}"').returncode == 0
    return name, _PG_ADMIN.rsplit("/", 1)[0] + f"/{name}"


@pytest.fixture(scope="module")
def throwaway_db():
    _require_pg()
    name, url = _create_throwaway("xwalk")
    try:
        yield url
    finally:
        _psql(_PG_ADMIN, f'DROP DATABASE IF EXISTS "{name}"')


@pytest.fixture
def driver_db():
    """A fresh database carrying the pre-0254 schema + the imported graph,
    for the driver-path test (function-scoped: it applies 0254 itself)."""
    _require_pg()
    name, url = _create_throwaway("driver")
    try:
        _base_schema(url)
        yield url
    finally:
        _psql(_PG_ADMIN, f'DROP DATABASE IF EXISTS "{name}"')


def _apply(url: str, path: Path) -> None:
    res = _psql(url, file=path)
    assert res.returncode == 0, f"{path.name}: {res.stderr}"


def _base_schema(url: str) -> None:
    """0067..0211 + 0251, then the CC-12 authority graph import so the
    edition FKs of 0254 have targets."""
    for name in BASE_MIGRATIONS:
        _apply(url, _DRIZZLE / name)
    gen = subprocess.run(
        [sys.executable, str(_SERVICE / "scripts" / "import_authority_graph.py"), "--sql"],
        capture_output=True,
        text=True,
        check=False,
        cwd=_SERVICE,
    )
    assert gen.returncode == 0, gen.stderr
    sql_path = Path(os.environ.get("TMPDIR", "/tmp")) / f"cc26-import-{uuid.uuid4().hex[:8]}.sql"
    sql_path.write_text(gen.stdout, encoding="utf-8")
    try:
        _apply(url, sql_path)
    finally:
        sql_path.unlink(missing_ok=True)


def _sql_literal(value) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, dict | list):
        text = json.dumps(value, ensure_ascii=False)
        assert "$j$" not in text
        return f"$j${text}$j$::jsonb"
    return "'" + str(value).replace("'", "''") + "'"


def insert_sql(record) -> str:
    """The same column list and values `PostgresCatalogueStore._upsert_crosswalk`
    binds, rendered as literals for psql."""
    review = record.review
    values = [
        record.crosswalk_id,
        record.lineage_id,
        record.record_version,
        record.source.authority_id,
        record.source.authority_version_id,
        record.source.standard_id,
        record.target.authority_id,
        record.target.authority_version_id,
        record.target.standard_id,
        record.relation,
        record.status,
        record.confidence_band,
        record.algorithm_version,
        record.model_version,
        record.generated_by,
        record.generated_at_utc,
        review.reviewer if review else None,
        review.reviewer_role if review else None,
        review.reviewed_at_utc if review else None,
        record.supersedes_crosswalk_id,
        record.stale_reason.to_dict() if record.stale_reason else None,
        record.learner_facing_eligible,
        record.to_dict(),
        record.record_digest,
    ]
    return (
        "INSERT INTO curriculum_crosswalks (crosswalk_id, lineage_id, record_version, "
        "source_authority_id, source_authority_version_id, source_standard_id, "
        "target_authority_id, target_authority_version_id, target_standard_id, relation, "
        "status, confidence_band, algorithm_version, model_version, generated_by, generated_at, "
        "reviewer, reviewer_role, reviewed_at, supersedes_crosswalk_id, stale_reason, "
        "learner_facing_eligible, record, record_digest) VALUES ("
        + ", ".join(_sql_literal(v) for v in values)
        + ") ON CONFLICT (crosswalk_id) DO NOTHING"
    )


def _real_records():
    cat, graph = get_catalogue(), get_graph()
    candidate = propose_candidate(
        cat,
        graph,
        "gb-eng-dfe:nc-2014",
        "uk-nc.math.y1.number-to-100",
        "us-ccss:2010",
        "ccss.math.k.cc.a.1",
        proposed_by="svc:generator",
        proposed_at_utc="2026-09-01T20:00:00Z",
        rationale="both count to 100",
    )
    ledger = CrosswalkLedger([candidate])
    approved = ledger.review(
        candidate.crosswalk_id,
        reviewer="expert-1",
        reviewer_role="curriculum_expert",
        verdict="approve",
        relation="equivalent",
        rationale="same range",
        reviewed_at_utc="2026-09-01T20:05:00Z",
        graph=graph,
        sequence=NO_DIFFERENCE,
        depth=NO_DIFFERENCE,
        terminology="'numerals' vs 'ones and tens'",
        jurisdiction_specific=NO_DIFFERENCE,
    )
    return candidate, approved


def test_migration_0254_up_constraints_trigger_and_down(throwaway_db):
    url = throwaway_db
    _base_schema(url)
    _apply(url, FORWARD)
    _apply(url, FORWARD)  # idempotent

    candidate, approved = _real_records()
    assert _psql(url, insert_sql(candidate)).returncode == 0
    assert _psql(url, insert_sql(candidate)).returncode == 0  # ON CONFLICT DO NOTHING
    assert _psql(url, insert_sql(approved)).returncode == 0
    from dataclasses import replace

    counts = _psql(
        url,
        "SELECT count(*), sum(CASE WHEN learner_facing_eligible THEN 1 ELSE 0 END), "
        "sum(CASE WHEN status = 'candidate' THEN 1 ELSE 0 END) FROM curriculum_crosswalks",
    ).stdout.strip()
    assert counts == "2|1|1"
    # The stored record reads back byte-equal to the domain's wire shape.
    stored = _psql(
        url,
        f"SELECT record::text FROM curriculum_crosswalks WHERE crosswalk_id = '{approved.crosswalk_id}'",
    ).stdout.strip()
    assert json.loads(stored) == approved.to_dict()

    # A second successor of the same predecessor is refused (partial unique index).
    rival = replace(approved, generated_at_utc="2026-09-01T20:00:01Z")
    assert rival.crosswalk_id != approved.crosswalk_id
    res = _psql(url, insert_sql(rival))
    assert res.returncode != 0 and "curriculum_crosswalks_supersedes_uq" in res.stderr

    # A successor continues ITS OWN chain (row trigger, SQLSTATE class 23,
    # constraint named): a row from a DIFFERENT lineage (source/target
    # swapped) naming `approved` as predecessor, and a successor that skips a
    # version, are both refused at the database layer — not only by the
    # service's pre-check.
    swapped = replace(
        candidate,
        source=candidate.target,
        target=candidate.source,
        supersedes_crosswalk_id=approved.crosswalk_id,
        record_version=3,
    )
    assert swapped.lineage_id != approved.lineage_id
    res = _psql(url, insert_sql(swapped))
    assert res.returncode != 0 and "curriculum_crosswalks_chain_link" in res.stderr
    assert "cannot supersede" in res.stderr
    abstained = CrosswalkLedger([candidate, approved]).review(
        approved.crosswalk_id,
        reviewer="expert-2",
        reviewer_role="curriculum_expert",
        verdict="abstain",
        rationale="not my phase",
        reviewed_at_utc="2026-09-01T20:07:00Z",
    )
    res = _psql(url, insert_sql(replace(abstained, record_version=4)))
    assert res.returncode != 0 and "curriculum_crosswalks_chain_link" in res.stderr
    assert "does not continue" in res.stderr
    sqlstate = _psql(
        url,
        "DO $x$ BEGIN "
        + insert_sql(swapped).replace("$x$", "")
        + "; EXCEPTION WHEN integrity_constraint_violation THEN "
        "RAISE NOTICE 'sqlstate=%', SQLSTATE; END $x$",
    )
    assert sqlstate.returncode == 0 and "sqlstate=23000" in sqlstate.stderr

    # Every CHECK refuses what the domain refuses. Each row is the candidate
    # with ONE column (and, where the content-address check would otherwise
    # trip first, the matching record key) altered.
    def mutated(**cols) -> str:
        base = insert_sql(candidate)
        rec = candidate.to_dict()
        for key, value in cols.pop("record_overrides", {}).items():
            rec[key] = value
        base = base.replace(_sql_literal(candidate.to_dict()), _sql_literal(rec))
        for col, value in cols.items():
            old = {
                "relation": _sql_literal(candidate.relation),
                "status": _sql_literal(candidate.status),
                "confidence_band": _sql_literal(candidate.confidence_band),
                "reviewer": "NULL, NULL, NULL",
                "learner_facing_eligible": "false, $j$",
                "crosswalk_id": _sql_literal(candidate.crosswalk_id) + ", ",
                "target_authority_version_id": _sql_literal(candidate.target.authority_version_id),
            }[col]
            assert old in base, col
            base = base.replace(old, value, 1)
        return base

    cases = {
        "candidate dressed as an equivalence": mutated(
            relation="'equivalent'", record_overrides={"relation": "equivalent"}
        ),
        "reviewed band on a candidate": mutated(
            confidence_band="'reviewed_confirmed'",
            record_overrides={"confidenceBand": "reviewed_confirmed"},
        ),
        "learner-facing candidate": mutated(learner_facing_eligible="true, $j$"),
        "reviewer on a candidate": mutated(
            reviewer="'expert-1', 'curriculum_expert', '2026-09-01T20:05:00Z'"
        ),
        "training flag in the record": mutated(record_overrides={"trainingEligible": True}),
        "id is not the content address": mutated(crosswalk_id="'cw-" + "0" * 32 + "', "),
        "unknown status": mutated(status="'approved'", record_overrides={"status": "approved"}),
    }
    for label, sql in cases.items():
        res = _psql(url, sql)
        assert res.returncode != 0, f"{label} was accepted"
    # An edition the graph does not know: a NEW record (its own content
    # address) whose target edition has no row — the FK refuses it.
    from dataclasses import replace

    foreign = replace(
        candidate, target=replace(candidate.target, authority_version_id="us-ccss:2099")
    )
    assert foreign.crosswalk_id != candidate.crosswalk_id
    res = _psql(url, insert_sql(foreign))
    assert (
        res.returncode != 0
        and "curriculum_crosswalks_target_authority_version_id_fkey" in res.stderr
    )
    # Reviewer == generator, and a non-expert reviewer, on a reviewed row.
    approved_sql = insert_sql(approved)
    self_review = approved_sql.replace("'expert-1'", "'svc:generator'", 1).replace(
        _sql_literal(approved.crosswalk_id), "'cw-" + "1" * 32 + "'", 1
    )
    res = _psql(url, self_review)
    assert res.returncode != 0
    admin_review = approved_sql.replace("'curriculum_expert'", "'admin'", 1).replace(
        _sql_literal(approved.crosswalk_id), "'cw-" + "2" * 32 + "'", 1
    )
    res = _psql(url, admin_review)
    assert res.returncode != 0
    assert _psql(url, "SELECT count(*) FROM curriculum_crosswalks").stdout.strip() == "2"

    # Append-only at the database layer.
    upd = _psql(
        url,
        f"UPDATE curriculum_crosswalks SET status = 'reviewed_approved' WHERE crosswalk_id = '{candidate.crosswalk_id}'",
    )
    assert upd.returncode != 0 and "append-only" in upd.stderr
    dele = _psql(
        url, f"DELETE FROM curriculum_crosswalks WHERE crosswalk_id = '{candidate.crosswalk_id}'"
    )
    assert dele.returncode != 0 and "append-only" in dele.stderr
    trunc = _psql(url, "TRUNCATE curriculum_crosswalks")
    assert trunc.returncode != 0 and "append-only" in trunc.stderr

    # The read the Postgres store issues on reload.
    ordered = (
        _psql(
            url,
            "SELECT record ->> 'crosswalkId' FROM curriculum_crosswalks ORDER BY record_version, created_at, crosswalk_id",
        )
        .stdout.strip()
        .splitlines()
    )
    assert ordered == [candidate.crosswalk_id, approved.crosswalk_id]

    # Down restores the pre-0254 schema; the graph tables are untouched; re-up works.
    _apply(url, DOWN)
    remaining = _psql(
        url,
        "SELECT count(*) FROM information_schema.tables WHERE table_name = 'curriculum_crosswalks'",
    ).stdout.strip()
    assert remaining == "0"
    fn = _psql(
        url,
        "SELECT count(*) FROM pg_proc WHERE proname IN "
        "('curriculum_crosswalks_no_mutate', 'curriculum_crosswalks_chain_link')",
    ).stdout.strip()
    assert fn == "0"
    assert (
        int(_psql(url, "SELECT count(*) FROM curriculum_authority_versions").stdout.strip()) > 100
    )
    _apply(url, FORWARD)
    assert _psql(url, insert_sql(candidate)).returncode == 0


def test_postgres_store_driver_path_on_a_throwaway_db(driver_db):
    """The store's REAL driver path (`psycopg`): a database without 0254 is
    refused by name; a batch of domain records is ONE transaction + ONE
    reload; the rows read back byte-equal and rebuild the chain; a rival
    successor is refused by `curriculum_crosswalks_supersedes_uq` and
    surfaces as the domain conflict (409); a batch is all-or-nothing;
    delete is refused; a second store instance reads the same rows."""
    if not _driver_available():
        reason = "psycopg is not importable — the Postgres driver path was NOT executed"
        if _postgres_declared_available():
            pytest.fail(f"{reason}; the environment declares Postgres available")
        pytest.skip(f"{reason} (recorded HOLD; see evidence/cc-26/verification.md)")
    from dataclasses import replace

    from curriculum_svc.crosswalks import CrosswalkConflictError, ledger_from_records
    from curriculum_svc.store import PostgresCatalogueStore

    url = driver_db
    # 1. The pre-0254 schema is refused with the migration named.
    with pytest.raises(RuntimeError, match="0254_curriculum_crosswalks"):
        PostgresCatalogueStore(url)
    _apply(url, FORWARD)

    # 2. Batch write: one transaction, one reload.
    pg = PostgresCatalogueStore(url)
    assert pg.crosswalk_records() == []
    candidate, approved = _real_records()
    reloads = {"n": 0}
    real_reload = pg.reload

    def counted_reload() -> None:
        reloads["n"] += 1
        real_reload()

    pg.reload = counted_reload  # type: ignore[method-assign]
    pg.append_crosswalks([candidate.to_dict(), approved.to_dict()])
    assert reloads["n"] == 1
    assert pg.crosswalk_records() == [candidate.to_dict(), approved.to_dict()]
    pg.append_crosswalks([candidate.to_dict(), approved.to_dict()])  # idempotent
    assert reloads["n"] == 2 and len(pg.crosswalk_records()) == 2
    assert _psql(url, "SELECT count(*) FROM curriculum_crosswalks").stdout.strip() == "2"

    # 3. The chain rebuilds from the stored wire shape.
    ledger = ledger_from_records(pg.crosswalk_records())
    assert [r.crosswalk_id for r in ledger.chain(approved.crosswalk_id)] == [
        candidate.crosswalk_id,
        approved.crosswalk_id,
    ]
    assert [r.crosswalk_id for r in ledger.learner_facing(get_graph())] == [approved.crosswalk_id]

    # 4. Immutability and validation on the driver path.
    with pytest.raises(ValueError, match="altered under its id"):
        pg.upsert("crosswalks", {**approved.to_dict(), "relation": "broader"})
    with pytest.raises(ValueError, match="unknown crosswalk record keys"):
        pg.upsert("crosswalks", {**candidate.to_dict(), "trainingEligible": True})
    with pytest.raises(ValueError, match="append-only"):
        pg.delete("crosswalks", candidate.crosswalk_id)

    # 5. A rival successor → the database's partial unique index → 409 conflict.
    rival = replace(approved, generated_at_utc="2026-09-01T20:00:01Z")
    with pytest.raises(CrosswalkConflictError, match="curriculum_crosswalks_supersedes_uq"):
        pg.append_crosswalks([rival.to_dict()])
    # ...and an FK the graph cannot satisfy is the same domain conflict.
    foreign = replace(
        candidate, target=replace(candidate.target, authority_version_id="us-ccss:2099")
    )
    with pytest.raises(CrosswalkConflictError, match="target_authority_version_id_fkey"):
        pg.append_crosswalks([foreign.to_dict()])
    # ...and a successor that does not continue its predecessor's own chain
    #    (different lineage; skipped version) is refused inside the
    #    transaction before the INSERT — the same domain conflict.
    swapped = replace(
        candidate,
        source=candidate.target,
        target=candidate.source,
        supersedes_crosswalk_id=approved.crosswalk_id,
        record_version=3,
    )
    with pytest.raises(CrosswalkConflictError, match=r"does not share .* lineage"):
        pg.append_crosswalks([swapped.to_dict()])
    abstained = CrosswalkLedger([candidate, approved]).review(
        approved.crosswalk_id,
        reviewer="expert-2",
        reviewer_role="curriculum_expert",
        verdict="abstain",
        rationale="not my phase",
        reviewed_at_utc="2026-09-01T20:07:00Z",
    )
    with pytest.raises(CrosswalkConflictError, match="does not continue"):
        pg.append_crosswalks([replace(abstained, record_version=4).to_dict()])
    # 6. All-or-nothing: a fresh candidate batched with the rival is not written.
    fresh = replace(candidate, generated_at_utc="2026-09-01T20:00:02Z")
    with pytest.raises(CrosswalkConflictError):
        pg.append_crosswalks([fresh.to_dict(), rival.to_dict()])
    assert _psql(url, "SELECT count(*) FROM curriculum_crosswalks").stdout.strip() == "2"
    assert reloads["n"] == 2  # no reload after a refused batch

    # 7. Durable: a second instance reads the same two rows.
    assert PostgresCatalogueStore(url).crosswalk_records() == [
        candidate.to_dict(),
        approved.to_dict(),
    ]
