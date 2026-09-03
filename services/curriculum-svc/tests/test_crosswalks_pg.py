"""CC-26 — the Postgres crosswalk store DRIVER path (``PostgresCatalogueStore
.append_crosswalks`` / ``upsert`` / ``reload`` / ``crosswalk_records``)
against a REAL migrated database.

Gated exactly like ``tests/test_authoring.py::test_postgres_store_roundtrip``:
it runs whenever ``CURRICULUM_DATABASE_URL`` names a database on which
``pnpm --filter @aivo/db run db:migrate`` has been applied — CI's
Postgres-backed step provides one. Migration ``0254_curriculum_crosswalks``
must therefore be journaled: the store's ``reload()`` refuses a database
without ``curriculum_crosswalks`` by name (a missing table is never read as
"no crosswalks"). The CC-12 authority-graph rows the edition FKs point at
are imported here when absent (``scripts/import_authority_graph.py --sql``,
idempotent), so the test is self-sufficient on a freshly migrated schema.

The table is append-only, so the test never deletes: every run writes a
fresh, content-addressed lineage (unique ``generatedBy``) and asserts on its
own rows only — re-runs against the same database stay green.
"""

from __future__ import annotations

import os
import subprocess
import sys
import uuid
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path

import pytest

from curriculum_svc import store as store_module
from curriculum_svc.authority_graph import get_graph
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.crosswalk_candidates import propose_candidate
from curriculum_svc.crosswalks import (
    NO_DIFFERENCE,
    CrosswalkConflictError,
    CrosswalkLedger,
    ledger_from_records,
)

_SERVICE = Path(__file__).resolve().parents[1]
SOURCE = ("gb-eng-dfe:nc-2014", "uk-nc.math.y1.number-to-100")
TARGET = ("us-ccss:2010", "ccss.math.k.cc.a.1")

pytestmark = pytest.mark.skipif(
    not os.environ.get("CURRICULUM_DATABASE_URL"),
    reason="CURRICULUM_DATABASE_URL not set — Postgres integration test skipped",
)


def _utc(offset_seconds: int = 0) -> str:
    now = datetime.now(UTC).replace(microsecond=0)
    return now.replace(second=(now.second + offset_seconds) % 60).isoformat().replace("+00:00", "Z")


def _ensure_graph_rows(pg: store_module.PostgresCatalogueStore) -> None:
    """The edition FKs need the CC-12 graph rows; import them (idempotent)
    when the migrated database does not carry them yet."""
    with pg._connect() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM curriculum_authority_versions WHERE version_id IN (%s, %s)",
            (SOURCE[0], TARGET[0]),
        )
        row = cur.fetchone()
        if row is not None and row[0] == 2:
            return
    sql = subprocess.run(
        [sys.executable, str(_SERVICE / "scripts" / "import_authority_graph.py"), "--sql"],
        capture_output=True,
        text=True,
        check=True,
        cwd=_SERVICE,
    ).stdout
    with pg._connect() as conn:
        conn.autocommit = True  # the script carries its own BEGIN/COMMIT
        conn.execute(sql)


def _real_records(generated_by: str):
    cat, graph = get_catalogue(), get_graph()
    candidate = propose_candidate(
        cat,
        graph,
        SOURCE[0],
        SOURCE[1],
        TARGET[0],
        TARGET[1],
        proposed_by=generated_by,
        proposed_at_utc=_utc(),
        rationale="both count to 100",
    )
    approved = CrosswalkLedger([candidate]).review(
        candidate.crosswalk_id,
        reviewer="expert-1",
        reviewer_role="curriculum_expert",
        verdict="approve",
        relation="equivalent",
        rationale="same range",
        reviewed_at_utc=_utc(),
        graph=graph,
        sequence=NO_DIFFERENCE,
        depth=NO_DIFFERENCE,
        terminology="'numerals' vs 'ones and tens'",
        jurisdiction_specific=NO_DIFFERENCE,
    )
    return candidate, approved


def test_postgres_crosswalk_store_roundtrip():
    dsn = os.environ["CURRICULUM_DATABASE_URL"]
    pg = store_module.PostgresCatalogueStore(dsn)  # reload(): requires migration 0254
    _ensure_graph_rows(pg)
    candidate, approved = _real_records(f"svc:generator-{uuid.uuid4().hex[:8]}")

    reloads = {"n": 0}
    real_reload = pg.reload

    def counted_reload() -> None:
        reloads["n"] += 1
        real_reload()

    pg.reload = counted_reload  # type: ignore[method-assign]

    # ONE batch → one transaction, one reload; the same rows again are a no-op.
    pg.append_crosswalks([candidate.to_dict(), approved.to_dict()])
    assert reloads["n"] == 1
    pg.upsert("crosswalks", candidate.to_dict())
    assert reloads["n"] == 2
    rows = {r["crosswalkId"]: r for r in pg.crosswalk_records()}
    assert rows[candidate.crosswalk_id] == candidate.to_dict()
    assert rows[approved.crosswalk_id] == approved.to_dict()

    # The ledger rebuilds the chain from the stored wire shape.
    ledger = ledger_from_records(pg.crosswalk_records())
    assert [r.crosswalk_id for r in ledger.chain(approved.crosswalk_id)] == [
        candidate.crosswalk_id,
        approved.crosswalk_id,
    ]
    assert ledger.get(candidate.crosswalk_id).superseded_by_crosswalk_id == approved.crosswalk_id
    assert approved.crosswalk_id in {r.crosswalk_id for r in ledger.learner_facing(get_graph())}

    # Immutable: altered content under a known id, and a smuggled training flag.
    with pytest.raises(ValueError, match="altered under its id"):
        pg.upsert("crosswalks", {**approved.to_dict(), "relation": "broader"})
    with pytest.raises(ValueError, match="unknown crosswalk record keys"):
        pg.upsert("crosswalks", {**candidate.to_dict(), "trainingEligible": True})
    with pytest.raises(ValueError, match="invalid crosswalk record"):
        dressed = {
            k: v for k, v in candidate.to_dict().items() if k not in ("crosswalkId", "recordDigest")
        }
        pg.upsert("crosswalks", {**dressed, "relation": "equivalent"})

    # A rival successor of the same predecessor (a concurrent reviewer on
    # another worker): the database's partial unique index refuses it and
    # the driver error is the domain conflict the routes map to 409.
    rival = replace(approved, generated_at_utc=_utc(1))
    assert rival.crosswalk_id != approved.crosswalk_id
    with pytest.raises(CrosswalkConflictError, match="curriculum_crosswalks_supersedes_uq"):
        pg.append_crosswalks([rival.to_dict()])
    # A successor from a DIFFERENT lineage (source/target swapped) naming
    # `approved` as its predecessor is refused in the same transaction — the
    # ledger rebuild can never see a cross-lineage row.
    swapped = replace(
        candidate,
        source=candidate.target,
        target=candidate.source,
        supersedes_crosswalk_id=approved.crosswalk_id,
        record_version=3,
    )
    with pytest.raises(CrosswalkConflictError, match=r"does not share .* lineage"):
        pg.append_crosswalks([swapped.to_dict()])
    # All-or-nothing: a fresh candidate batched with the rival is not written.
    fresh = replace(candidate, generated_at_utc=_utc(2))
    with pytest.raises(CrosswalkConflictError):
        pg.append_crosswalks([fresh.to_dict(), rival.to_dict()])
    pg.reload()
    ids = {r["crosswalkId"] for r in pg.crosswalk_records()}
    assert rival.crosswalk_id not in ids and fresh.crosswalk_id not in ids
    assert {candidate.crosswalk_id, approved.crosswalk_id} <= ids

    # Append-only: delete is refused before any SQL runs.
    with pytest.raises(ValueError, match="append-only"):
        pg.delete("crosswalks", candidate.crosswalk_id)

    # Durable: a fresh store instance reads the same rows back.
    again = store_module.PostgresCatalogueStore(dsn)
    assert {candidate.crosswalk_id, approved.crosswalk_id} <= {
        r["crosswalkId"] for r in again.crosswalk_records()
    }
