"""CC-05 — the shared-state DDL is the single source of both the migration
file and the tables the DB-gated suite creates (no database needed here)."""

from __future__ import annotations

from pathlib import Path

from model_serving_svc import shared_state

REPO_ROOT = Path(__file__).resolve().parents[3]
EVIDENCE_SQL = REPO_ROOT / "docs/aivo-model-program/evidence/cc-05/sql"
DRIZZLE = REPO_ROOT / "packages/db/drizzle"


def test_migration_files_match_the_module_ddl() -> None:
    """The forward/down files the orchestrator places under packages/db/drizzle
    (and their evidence copies) must be byte-for-byte what the module
    renders — the code and the migration cannot drift."""
    tag = shared_state.MIGRATION_TAG
    forward_candidates = [DRIZZLE / f"{tag}.sql", EVIDENCE_SQL / f"{tag}.sql"]
    down_candidates = [DRIZZLE / "down" / f"{tag}.down.sql", EVIDENCE_SQL / f"{tag}.down.sql"]
    forward_present = [p for p in forward_candidates if p.exists()]
    down_present = [p for p in down_candidates if p.exists()]
    assert forward_present, f"no migration file found at {forward_candidates}"
    assert down_present, f"no down-migration file found at {down_candidates}"
    for path in forward_present:
        assert path.read_text(encoding="utf-8") == shared_state.render_migration_sql(), path
    for path in down_present:
        assert path.read_text(encoding="utf-8") == shared_state.render_down_migration_sql(), path


def test_forward_ddl_is_idempotent_and_down_drops_every_object() -> None:
    forward = shared_state.render_migration_sql()
    assert forward.count("CREATE TABLE IF NOT EXISTS") == 2
    assert forward.count("CREATE INDEX IF NOT EXISTS") == 1
    assert (
        forward.count("--> statement-breakpoint") == len(shared_state.SHARED_STATE_STATEMENTS) - 1
    )
    down = shared_state.render_down_migration_sql()
    for name in (
        shared_state.CONSUMED_JTI_TABLE,
        shared_state.KILL_SWITCH_TABLE,
        "model_serving_consumed_jti_expires_idx",
    ):
        assert f'"{name}"' in forward and f'IF EXISTS "{name}"' in down
    # A consumed jti is keyed by (issuer, jti): one issuer's ids never collide with another's.
    assert 'PRIMARY KEY ("issuer", "jti")' in forward


def test_db_error_classification() -> None:
    class Orig:
        pgcode = "42P01"

    class Wrapped(Exception):
        orig = Orig()

    assert shared_state.classify_db_error(Wrapped("x")) == "unprovisioned"
    assert (
        shared_state.classify_db_error(
            RuntimeError('relation "model_serving_consumed_jti" does not exist')
        )
        == "unprovisioned"
    )
    assert shared_state.classify_db_error(ConnectionRefusedError("refused")) == "unavailable"
    assert shared_state.classify_db_error(RuntimeError("permission denied")) == "unavailable"


def test_probe_without_a_registry_is_process_local_and_says_so() -> None:
    probe = shared_state.probe(None)
    assert probe["store"] == "process-local" and probe["status"] == "process-local"
    assert any("PROD-AUTH-SHARED-STATE" in p for p in probe["problems"])
