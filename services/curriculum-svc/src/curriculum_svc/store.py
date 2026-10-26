"""
Mutable catalogue store — the write target for the authoring/CMS path.

The bundled ``skill_graphs.json`` snapshot is a read-only, build-time
artifact. To let admins maintain the catalogue at scale (Sprint 4) the
service can instead read from a mutable store and accept create/update/
delete writes against it.

``CURRICULUM_PERSISTENCE`` selects the backend:

- ``snapshot`` (default) — read-only bundled snapshot; authoring disabled.
- ``memory``   — in-process mutable store seeded from the snapshot. Real
  and fully functional (used in dev and tests); state is per-process.
- ``postgres`` — durable store backed by the ``curriculum_*`` tables
  (Drizzle schema + migration 0047/0067). Requires ``CURRICULUM_DATABASE_URL``.

Both stores expose the same interface and build the same immutable
:class:`~curriculum_svc.catalogue.Catalogue` read model via
``load_catalogue_from_dict``, so the read path is identical regardless of
backend. Writes invalidate a cached read model; ``reload()`` rebuilds it
from the backing store.
"""

from __future__ import annotations

import copy
import os
import threading
from functools import lru_cache
from importlib import resources
from typing import Protocol

from curriculum_svc.catalogue import Catalogue, load_catalogue_from_dict


def persistence_mode() -> str:
    return (os.environ.get("CURRICULUM_PERSISTENCE", "snapshot").strip().lower()) or "snapshot"


def store_enabled() -> bool:
    """True when reads/writes go through a mutable store rather than the
    immutable bundled snapshot."""
    return persistence_mode() in {"memory", "postgres"}


def _bundled_raw() -> dict:
    import json

    pkg = resources.files("curriculum_svc.data")
    return json.loads((pkg / "skill_graphs.json").read_text(encoding="utf-8"))


# Entity kinds the authoring path can mutate. ``authorityPins`` (CC-12) are
# the explicit school / district / homeschool-learner authority assignments
# the resolver honours; the bundled snapshot carries none. ``crosswalks``
# (CC-26) are the APPEND-ONLY, content-addressed crosswalk records
# (``curriculum_crosswalks``): an upsert of an existing id is a no-op when
# the content is identical and an error otherwise, and delete is refused —
# a change is always a new record naming its predecessor.
ENTITY_KINDS = (
    "districts",
    "skills",
    "contentPacks",
    "misconceptions",
    "authorityPins",
    "crosswalks",
)

#: Entity kinds whose rows are immutable once written (no in-place update,
#: no delete). Enforced here for every backend and again by the database
#: trigger for Postgres.
IMMUTABLE_KINDS = frozenset({"crosswalks"})


class CatalogueStore(Protocol):
    """Common interface for catalogue backends."""

    def to_catalogue(self) -> Catalogue: ...

    def upsert(self, kind: str, record: dict) -> None: ...

    def delete(self, kind: str, record_id: str) -> bool: ...

    def reload(self) -> None: ...

    def crosswalk_records(self) -> list[dict]: ...

    def append_crosswalks(self, records: list[dict]) -> None: ...


class _BaseStore:
    """Shared raw-dict bookkeeping + cached read model. Subclasses provide
    how the raw dict is loaded and persisted."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._raw: dict = {
            "districts": [],
            "skills": [],
            "contentPacks": [],
            "misconceptions": [],
            "authorityPins": [],
            "crosswalks": [],
        }
        self._cache: Catalogue | None = None

    # -- read model --
    def to_catalogue(self) -> Catalogue:
        with self._lock:
            if self._cache is None:
                self._cache = load_catalogue_from_dict(copy.deepcopy(self._raw))
            return self._cache

    def _invalidate(self) -> None:
        self._cache = None

    @staticmethod
    def _id_of(kind: str, record: dict) -> str:
        if kind == "authorityPins" and not record.get("id"):
            # A pin's identity is its (scope, authority, effective_from)
            # tuple — derived so two writes of the same pin are one row.
            from curriculum_svc.catalogue import authority_pin_to_dict, parse_authority_pin

            record["id"] = authority_pin_to_dict(parse_authority_pin(record))["id"]
        rid = record.get("id")
        if not isinstance(rid, str) or not rid:
            raise ValueError(f"{kind} record requires a non-empty 'id'")
        return rid

    # -- CC-26 crosswalk records (append-only) --
    def crosswalk_records(self) -> list[dict]:
        """Every stored crosswalk record in insertion order (wire shape).
        The bundled snapshot carries none; the crosswalk domain rebuilds its
        ledger from these rows on every read."""
        with self._lock:
            return copy.deepcopy(list(self._raw.get("crosswalks", [])))

    @staticmethod
    def _parse_crosswalk(record: dict):
        """The validated domain record of a row about to be stored. The
        content address is recomputed (a row can never be stored under an
        id that is not its content address) and every structural invariant
        is checked on EVERY backend — the store refuses a candidate dressed
        as an equivalence exactly as the ledger and the Postgres CHECKs do,
        so a stored row can never poison the ledger rebuild."""
        from curriculum_svc.crosswalks import assert_valid, record_from_dict

        return assert_valid(record_from_dict(record))

    @staticmethod
    def _assert_chain_link(parsed, predecessor_row: dict) -> None:
        """A successor continues ITS OWN chain: the same lineage (source /
        target pair) as its predecessor and the next record version — the
        store twin of the ``curriculum_crosswalks_chain_link`` row trigger.
        Enforced on every backend so a row written through the store API
        (an import script, an admin tool) can never poison the ledger
        rebuild with a cross-lineage successor."""
        from curriculum_svc.crosswalks import CrosswalkConflictError, record_from_dict

        pred_lineage = predecessor_row.get("lineageId")
        pred_version = predecessor_row.get("recordVersion")
        if pred_lineage is None or pred_version is None:
            pred = record_from_dict(predecessor_row)
            pred_lineage, pred_version = pred.lineage_id, pred.record_version
        pid = predecessor_row.get("crosswalkId") or parsed.supersedes_crosswalk_id
        if pred_lineage != parsed.lineage_id:
            raise CrosswalkConflictError(
                f"{parsed.crosswalk_id} does not share {pid}'s lineage "
                f"({parsed.lineage_id} vs {pred_lineage}); a successor continues its own chain"
            )
        if parsed.record_version != int(pred_version) + 1:
            raise CrosswalkConflictError(
                f"{parsed.crosswalk_id} (recordVersion {parsed.record_version}) does not "
                f"continue {pid} (recordVersion {pred_version})"
            )

    def _apply_append_crosswalks(self, records: list[dict]) -> list[dict]:
        """Append a batch of crosswalk rows to the raw dict, all-or-nothing.
        Mirrors the ``curriculum_crosswalks`` constraints for the in-memory
        backend: a known id with identical content is a no-op, a known id
        with different content is refused, a predecessor must exist (in the
        store or earlier in the batch), has at most ONE successor, and that
        successor continues the predecessor's own chain (same lineage, next
        record version). Returns the rows actually appended."""
        from curriculum_svc.crosswalks import CrosswalkConflictError

        items = self._raw["crosswalks"]
        by_id: dict[str, dict] = {row["crosswalkId"]: row for row in items}
        successor: dict[str, str] = {
            row["supersedesCrosswalkId"]: row["crosswalkId"]
            for row in items
            if row.get("supersedesCrosswalkId")
        }
        staged: list[dict] = []
        for raw in records:
            parsed = self._parse_crosswalk(raw)
            cid, digest = parsed.crosswalk_id, parsed.record_digest
            existing = by_id.get(cid)
            if existing is not None:
                if existing.get("recordDigest") != digest:
                    raise CrosswalkConflictError(
                        f"crosswalks records are immutable: {cid} already exists with "
                        "different content"
                    )
                continue
            pred = parsed.supersedes_crosswalk_id
            if pred is not None:
                if pred not in by_id:
                    raise CrosswalkConflictError(f"{cid} supersedes unknown record {pred}")
                if pred in successor:
                    raise CrosswalkConflictError(
                        f"{pred} is already superseded by {successor[pred]}; "
                        "review the current record"
                    )
                self._assert_chain_link(parsed, by_id[pred])
                successor[pred] = cid
            row = {**raw, "crosswalkId": cid, "recordDigest": digest}
            by_id[cid] = row
            staged.append(row)
        items.extend(staged)
        return staged

    # -- mutations on the in-memory raw dict (subclasses persist + invalidate) --
    def _apply_upsert(self, kind: str, record: dict) -> None:
        items = self._raw[kind]
        if kind in IMMUTABLE_KINDS:
            self._apply_append_crosswalks([record])
            return
        rid = self._id_of(kind, record)
        for i, existing in enumerate(items):
            if existing.get("id") == rid:
                items[i] = record
                return
        items.append(record)

    def _apply_delete(self, kind: str, record_id: str) -> bool:
        if kind in IMMUTABLE_KINDS:
            raise ValueError(
                f"{kind} records are append-only and cannot be deleted; "
                "supersede them with a new record instead"
            )
        items = self._raw[kind]
        for i, existing in enumerate(items):
            if existing.get("id") == record_id:
                del items[i]
                return True
        return False


class InMemoryCatalogueStore(_BaseStore):
    """A real, fully-functional in-process store seeded from the snapshot."""

    def __init__(self, seed: dict | None = None) -> None:
        super().__init__()
        raw = copy.deepcopy(seed if seed is not None else _bundled_raw())
        self._raw = {k: list(raw.get(k, [])) for k in ENTITY_KINDS}

    def upsert(self, kind: str, record: dict) -> None:
        if kind not in ENTITY_KINDS:
            raise ValueError(f"unknown entity kind: {kind}")
        with self._lock:
            self._apply_upsert(kind, record)
            self._invalidate()

    def append_crosswalks(self, records: list[dict]) -> None:
        """Append a batch of crosswalk rows under ONE lock acquisition with
        ONE read-model invalidation (a candidate run writes hundreds)."""
        with self._lock:
            if self._apply_append_crosswalks(list(records)):
                self._invalidate()

    def delete(self, kind: str, record_id: str) -> bool:
        if kind not in ENTITY_KINDS:
            raise ValueError(f"unknown entity kind: {kind}")
        with self._lock:
            removed = self._apply_delete(kind, record_id)
            if removed:
                self._invalidate()
            return removed

    def reload(self) -> None:
        # The in-memory raw dict IS the source of truth — reload just rebuilds
        # the cached read model from current (authored) state. (Re-seeding from
        # the snapshot would discard writes; that is `reset_to_snapshot`.)
        with self._lock:
            self._invalidate()

    def reset_to_snapshot(self) -> None:
        with self._lock:
            raw = _bundled_raw()
            self._raw = {k: list(raw.get(k, [])) for k in ENTITY_KINDS}
            self._invalidate()


@lru_cache(maxsize=1)
def _bundled_bx10_index() -> tuple[dict[str, str], dict[str, tuple[str, str | None]]]:
    raw = _bundled_raw()
    leaid_by_id = {d["id"]: d["leaid"] for d in raw.get("districts", []) if d.get("leaid")}
    role_by_id = {
        p["id"]: (p["standardsRole"], p.get("stateCode"))
        for p in raw.get("contentPacks", [])
        if p.get("standardsRole")
    }
    return leaid_by_id, role_by_id


def _carry_bx10_fields_from_snapshot(districts: list[dict], packs: list[dict]) -> None:
    """BX10 bridge: the ``curriculum_jurisdictions`` / ``curriculum_content_packs``
    tables have no ``leaid`` / ``standards_role`` columns yet, so a row seeded
    from the bundled snapshot gets them back from the snapshot by id (an
    authored row with no snapshot twin keeps none — it then binds its own
    ZIPs, exactly as before BX10). Never overrides a value the row carries."""
    leaid_by_id, role_by_id = _bundled_bx10_index()
    for d in districts:
        if not d.get("leaid") and d["id"] in leaid_by_id:
            d["leaid"] = leaid_by_id[d["id"]]
    for p in packs:
        if not p.get("standardsRole") and p["id"] in role_by_id:
            role, state = role_by_id[p["id"]]
            p["standardsRole"] = role
            if state:
                p["stateCode"] = state


class PostgresCatalogueStore(_BaseStore):
    """Durable store backed by the ``curriculum_*`` tables. Writes go to
    Postgres; the read model is rebuilt from the DB on :meth:`reload` and
    after each write."""

    def __init__(self, dsn: str) -> None:
        super().__init__()
        import psycopg  # imported here so the module loads without psycopg

        self._psycopg = psycopg
        self._dsn = dsn
        self.reload()

    def _connect(self):
        return self._psycopg.connect(self._dsn)

    # -- load DB -> raw dict --
    def reload(self) -> None:
        with self._lock, self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT id, name, state, country, region, zip_codes FROM curriculum_jurisdictions"
            )
            districts = [
                {
                    "id": r[0],
                    "name": r[1],
                    "state": r[2] or "",
                    "country": r[3] or "US",
                    "region": r[4],
                    "zipCodes": list(r[5] or []),
                }
                for r in cur.fetchall()
            ]

            cur.execute(
                "SELECT id, subject, grade_band, label, summary, source, license "
                "FROM curriculum_skills"
            )
            skill_rows = cur.fetchall()
            cur.execute("SELECT skill_id, prereq_skill_id FROM curriculum_skill_prereqs")
            prereqs: dict[str, list[str]] = {}
            for skill_id, prereq_id in cur.fetchall():
                prereqs.setdefault(skill_id, []).append(prereq_id)
            skills = [
                {
                    "id": r[0],
                    "subject": r[1],
                    "gradeBand": r[2],
                    "label": r[3] or "",
                    "summary": r[4] or "",
                    "source": r[5] or "",
                    "license": r[6],
                    "prerequisites": sorted(prereqs.get(r[0], [])),
                }
                for r in skill_rows
            ]

            cur.execute(
                "SELECT id, title, subject, grade_band, framework_code, district_ids, "
                "skill_ids, lifecycle_status, license, retired_at, authority_version_id "
                "FROM curriculum_content_packs"
            )
            packs = [
                {
                    "id": r[0],
                    "title": r[1] or r[0],
                    "subject": r[2],
                    "gradeBand": r[3],
                    "frameworkCode": r[4] or "",
                    "districtIds": list(r[5] or []),
                    "skillIds": list(r[6] or []),
                    "lifecycleStatus": r[7] or "approved",
                    "license": r[8],
                    "retiredAt": r[9].isoformat() if r[9] else None,
                    # CC-12: exact edition attribution (migration 0251); NULL = unattributed.
                    "authorityVersionId": r[10],
                }
                for r in cur.fetchall()
            ]

            # CC-12: explicit authority pins (school / district / homeschool
            # learner), read as the resolver's evidence rows.
            cur.execute(
                "SELECT scope_type, scope_id, authority_id, authority_version_id, "
                "effective_from, effective_to, assigned_by, evidence_ref "
                "FROM curriculum_authority_pins"
            )
            authority_pins = [
                {
                    "scopeType": r[0],
                    "scopeId": r[1],
                    "authorityId": r[2],
                    "authorityVersionId": r[3],
                    "effectiveFrom": r[4].isoformat() if r[4] else None,
                    "effectiveTo": r[5].isoformat() if r[5] else None,
                    "assignedBy": r[6],
                    "evidenceRef": r[7],
                }
                for r in cur.fetchall()
            ]
            from curriculum_svc.catalogue import authority_pin_to_dict, parse_authority_pin

            for pin in authority_pins:
                pin["id"] = authority_pin_to_dict(parse_authority_pin(pin))["id"]

            # GL-A4-6: school/class/learner overlay bindings, attached to
            # their pack so the read model resolves narrowest-wins.
            cur.execute("SELECT pack_id, scope_type, scope_id FROM curriculum_pack_overlays")
            overlays_by_pack: dict[str, list[dict]] = {}
            for pack_id, scope_type, scope_id in cur.fetchall():
                overlays_by_pack.setdefault(pack_id, []).append(
                    {"scopeType": scope_type, "scopeId": scope_id}
                )
            for pack in packs:
                pack["overlays"] = overlays_by_pack.get(pack["id"], [])

            # GL-A4-4: the misconception vocabulary + its skill bindings.
            cur.execute(
                "SELECT id, subject, label, description, indicators, source "
                "FROM curriculum_misconceptions"
            )
            misconceptions = [
                {
                    "id": r[0],
                    "subject": r[1],
                    "label": r[2],
                    "description": r[3] or "",
                    "indicators": list(r[4] or []),
                    "source": r[5] or "",
                }
                for r in cur.fetchall()
            ]
            cur.execute("SELECT skill_id, misconception_id FROM curriculum_skill_misconceptions")
            misconceptions_by_skill: dict[str, list[str]] = {}
            for skill_id, misconception_id in cur.fetchall():
                misconceptions_by_skill.setdefault(skill_id, []).append(misconception_id)
            for skill in skills:
                skill["misconceptionIds"] = sorted(misconceptions_by_skill.get(skill["id"], []))

            # CC-26: append-only crosswalk records (migration 0254). The
            # stored JSON is the wire shape; the ledger re-derives ids and
            # digests and refuses a row whose content drifted from its id.
            # A database without the table is refused with the migration
            # named — never read as "no crosswalks".
            cur.execute("SELECT to_regclass('curriculum_crosswalks')")
            present = cur.fetchone()
            if present is None or present[0] is None:
                raise RuntimeError(
                    "table curriculum_crosswalks is missing: apply migration "
                    "0254_curriculum_crosswalks (packages/db/drizzle, journal entry required) "
                    "before running curriculum-svc with CURRICULUM_PERSISTENCE=postgres"
                )
            cur.execute(
                "SELECT record FROM curriculum_crosswalks ORDER BY record_version, created_at, crosswalk_id"
            )
            crosswalks = [dict(r[0]) for r in cur.fetchall()]

            _carry_bx10_fields_from_snapshot(districts, packs)
            self._raw = {
                "districts": districts,
                "skills": skills,
                "contentPacks": packs,
                "misconceptions": misconceptions,
                "authorityPins": authority_pins,
                "crosswalks": crosswalks,
            }
            self._invalidate()

    def upsert(self, kind: str, record: dict) -> None:
        if kind not in ENTITY_KINDS:
            raise ValueError(f"unknown entity kind: {kind}")
        if kind == "crosswalks":
            self.append_crosswalks([record])
            return
        with self._lock, self._connect() as conn, conn.cursor() as cur:
            if kind == "districts":
                self._upsert_district(cur, record)
            elif kind == "skills":
                self._upsert_skill(cur, record)
            elif kind == "misconceptions":
                self._upsert_misconception(cur, record)
            elif kind == "authorityPins":
                self._upsert_pin(cur, record)
            else:
                self._upsert_pack(cur, record)
            conn.commit()
        self.reload()

    def append_crosswalks(self, records: list[dict]) -> None:
        """Append a batch of crosswalk rows in ONE transaction followed by
        ONE reload (a candidate run between real editions writes hundreds of
        rows; one transaction + one full-catalogue reload per row would be
        hundreds of reloads per request). Every row is parsed and validated
        before the first INSERT; a constraint the database refuses — a
        second successor of the same predecessor written by a concurrent
        worker (``curriculum_crosswalks_supersedes_uq``), a duplicate id, a
        CHECK or an FK — rolls the whole batch back and surfaces as
        :class:`~curriculum_svc.crosswalks.CrosswalkConflictError` (HTTP
        409), never as an unhandled driver error."""
        from curriculum_svc.crosswalks import CrosswalkConflictError

        parsed = [self._parse_crosswalk(r) for r in records]
        if not parsed:
            return
        try:
            with self._lock, self._connect() as conn, conn.cursor() as cur:
                for record in parsed:
                    self._insert_crosswalk(cur, record)
                conn.commit()
        except self._psycopg.errors.IntegrityError as exc:
            constraint = getattr(getattr(exc, "diag", None), "constraint_name", None) or "?"
            raise CrosswalkConflictError(
                f"curriculum_crosswalks refused the write (constraint {constraint}): a "
                "concurrent write already superseded the record or an equivalent row exists; "
                "re-read the current record"
            ) from exc
        self.reload()

    def delete(self, kind: str, record_id: str) -> bool:
        if kind not in ENTITY_KINDS:
            raise ValueError(f"unknown entity kind: {kind}")
        if kind in IMMUTABLE_KINDS:
            raise ValueError(
                f"{kind} records are append-only and cannot be deleted; "
                "supersede them with a new record instead"
            )
        with self._lock, self._connect() as conn, conn.cursor() as cur:
            if kind == "authorityPins":
                removed = self._delete_pin(cur, record_id)
            else:
                table = {
                    "districts": "curriculum_jurisdictions",
                    "skills": "curriculum_skills",
                    "contentPacks": "curriculum_content_packs",
                    "misconceptions": "curriculum_misconceptions",
                }[kind]
                if kind == "skills":
                    cur.execute(
                        "DELETE FROM curriculum_skill_prereqs WHERE skill_id = %s OR prereq_skill_id = %s",
                        (record_id, record_id),
                    )
                cur.execute(f"DELETE FROM {table} WHERE id = %s", (record_id,))  # noqa: S608 (table from fixed map)
                removed = cur.rowcount > 0
            conn.commit()
        if removed:
            self.reload()
        return removed

    # -- CC-12 authority pins --
    @staticmethod
    def _upsert_pin(cur, record: dict) -> None:
        from curriculum_svc.catalogue import parse_authority_pin

        pin = parse_authority_pin(record)
        # The unique index is on COALESCE(effective_from, DATE '1970-01-01') so
        # an undated pin is one row; NULL is stored as NULL and reads back as
        # None, which keeps the derived id identical to the in-memory store.
        cur.execute(
            "INSERT INTO curriculum_authority_pins "
            "(scope_type, scope_id, authority_id, authority_version_id, effective_from, "
            "effective_to, assigned_by, evidence_ref) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (scope_type, scope_id, authority_id, "
            "(COALESCE(effective_from, DATE '1970-01-01'))) DO UPDATE SET "
            "authority_version_id = EXCLUDED.authority_version_id, "
            "effective_to = EXCLUDED.effective_to, assigned_by = EXCLUDED.assigned_by, "
            "evidence_ref = EXCLUDED.evidence_ref",
            (
                pin.scope_type,
                pin.scope_id,
                pin.authority_id,
                pin.authority_version_id,
                pin.effective_from,
                pin.effective_to,
                pin.assigned_by,
                pin.evidence_ref,
            ),
        )

    @staticmethod
    def _delete_pin(cur, record_id: str) -> bool:
        # Derived id "<scope_type>:<scope_id>:<authority_id>:<effective_from|''>";
        # scope ids may contain ':' (namespaced learner ids), so the parser
        # anchors on the outer segments rather than splitting on every colon.
        from curriculum_svc.catalogue import parse_authority_pin_id

        try:
            scope_type, scope_id, authority_id, effective_from = parse_authority_pin_id(record_id)
        except ValueError:
            return False
        cur.execute(
            "DELETE FROM curriculum_authority_pins WHERE scope_type = %s AND scope_id = %s "
            "AND authority_id = %s AND COALESCE(effective_from, DATE '1970-01-01') = "
            "COALESCE(%s::date, DATE '1970-01-01')",
            (scope_type, scope_id, authority_id, effective_from),
        )
        return cur.rowcount > 0

    # -- CC-26 crosswalk records --
    @staticmethod
    def _insert_crosswalk(cur, parsed) -> None:
        """INSERT-only, for one already-validated domain record inside the
        caller's transaction. An existing id with identical content is a
        no-op (``ON CONFLICT DO NOTHING``), an existing id with different
        content is refused before the INSERT, a successor must continue its
        predecessor's own chain (same lineage, next version — checked here
        in the same transaction AND by the ``curriculum_crosswalks_chain_link``
        row trigger), and the table's trigger refuses UPDATE/DELETE anyway."""
        from psycopg.types.json import Json

        from curriculum_svc.crosswalks import CrosswalkConflictError

        cur.execute(
            "SELECT record_digest FROM curriculum_crosswalks WHERE crosswalk_id = %s",
            (parsed.crosswalk_id,),
        )
        row = cur.fetchone()
        if row is not None:
            if row[0] != parsed.record_digest:
                raise CrosswalkConflictError(
                    f"crosswalks records are immutable: {parsed.crosswalk_id} already exists "
                    "with different content"
                )
            return
        if parsed.supersedes_crosswalk_id is not None:
            cur.execute(
                "SELECT lineage_id, record_version FROM curriculum_crosswalks "
                "WHERE crosswalk_id = %s",
                (parsed.supersedes_crosswalk_id,),
            )
            pred = cur.fetchone()
            if pred is None:
                raise CrosswalkConflictError(
                    f"{parsed.crosswalk_id} supersedes unknown record "
                    f"{parsed.supersedes_crosswalk_id}"
                )
            _BaseStore._assert_chain_link(
                parsed,
                {
                    "crosswalkId": parsed.supersedes_crosswalk_id,
                    "lineageId": pred[0],
                    "recordVersion": pred[1],
                },
            )
        review = parsed.review
        cur.execute(
            "INSERT INTO curriculum_crosswalks "
            "(crosswalk_id, lineage_id, record_version, source_authority_id, "
            "source_authority_version_id, source_standard_id, target_authority_id, "
            "target_authority_version_id, target_standard_id, relation, status, "
            "confidence_band, algorithm_version, model_version, generated_by, generated_at, "
            "reviewer, reviewer_role, reviewed_at, supersedes_crosswalk_id, stale_reason, "
            "learner_facing_eligible, record, record_digest) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, "
            "%s, %s, %s, %s, %s, %s) ON CONFLICT (crosswalk_id) DO NOTHING",
            (
                parsed.crosswalk_id,
                parsed.lineage_id,
                parsed.record_version,
                parsed.source.authority_id,
                parsed.source.authority_version_id,
                parsed.source.standard_id,
                parsed.target.authority_id,
                parsed.target.authority_version_id,
                parsed.target.standard_id,
                parsed.relation,
                parsed.status,
                parsed.confidence_band,
                parsed.algorithm_version,
                parsed.model_version,
                parsed.generated_by,
                parsed.generated_at_utc,
                review.reviewer if review else None,
                review.reviewer_role if review else None,
                review.reviewed_at_utc if review else None,
                parsed.supersedes_crosswalk_id,
                Json(parsed.stale_reason.to_dict()) if parsed.stale_reason else None,
                parsed.learner_facing_eligible,
                Json(parsed.to_dict()),
                parsed.record_digest,
            ),
        )

    # -- per-entity SQL (psycopg adapts list -> array/jsonb) --
    @staticmethod
    def _upsert_district(cur, d: dict) -> None:
        from psycopg.types.json import Json

        cur.execute(
            "INSERT INTO curriculum_jurisdictions (id, name, state, country, region, zip_codes) "
            "VALUES (%s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, state = EXCLUDED.state, "
            "country = EXCLUDED.country, region = EXCLUDED.region, zip_codes = EXCLUDED.zip_codes",
            (
                d["id"],
                d.get("name", d["id"]),
                d.get("state", ""),
                (d.get("country") or "US").upper(),
                d.get("region"),
                Json(list(d.get("zipCodes", []))),
            ),
        )

    @staticmethod
    def _upsert_skill(cur, s: dict) -> None:
        cur.execute(
            "INSERT INTO curriculum_skills "
            "(id, subject, grade_band, label, summary, source, license) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id) DO UPDATE SET subject = EXCLUDED.subject, "
            "grade_band = EXCLUDED.grade_band, label = EXCLUDED.label, "
            "summary = EXCLUDED.summary, source = EXCLUDED.source, "
            "license = EXCLUDED.license",
            (
                s["id"],
                s["subject"],
                s["gradeBand"],
                s.get("label", ""),
                s.get("summary", ""),
                s.get("source", ""),
                s.get("license"),
            ),
        )
        # GL-A4-4: omitting `misconceptionIds` preserves existing bindings —
        # a content edit never silently unbinds a misconception.
        misconception_ids = s.get("misconceptionIds")
        if misconception_ids is not None:
            cur.execute(
                "DELETE FROM curriculum_skill_misconceptions WHERE skill_id = %s", (s["id"],)
            )
            for misconception_id in misconception_ids:
                cur.execute(
                    "INSERT INTO curriculum_skill_misconceptions (skill_id, misconception_id) "
                    "VALUES (%s, %s) ON CONFLICT DO NOTHING",
                    (s["id"], misconception_id),
                )
        cur.execute("DELETE FROM curriculum_skill_prereqs WHERE skill_id = %s", (s["id"],))
        for prereq in s.get("prerequisites", []):
            cur.execute(
                "INSERT INTO curriculum_skill_prereqs (skill_id, prereq_skill_id) VALUES (%s, %s) "
                "ON CONFLICT DO NOTHING",
                (s["id"], prereq),
            )

    @staticmethod
    def _upsert_misconception(cur, m: dict) -> None:
        from psycopg.types.json import Json

        cur.execute(
            "INSERT INTO curriculum_misconceptions "
            "(id, subject, label, description, indicators, source) "
            "VALUES (%s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id) DO UPDATE SET subject = EXCLUDED.subject, "
            "label = EXCLUDED.label, description = EXCLUDED.description, "
            "indicators = EXCLUDED.indicators, source = EXCLUDED.source",
            (
                m["id"],
                m.get("subject", ""),
                m.get("label", ""),
                m.get("description", ""),
                Json(list(m.get("indicators", []))),
                m.get("source", ""),
            ),
        )

    @staticmethod
    def _upsert_pack(cur, p: dict) -> None:
        from psycopg.types.json import Json

        cur.execute(
            "INSERT INTO curriculum_content_packs "
            "(id, title, subject, grade_band, framework_code, district_ids, skill_ids, "
            "lifecycle_status, license, retired_at, retired_by, authority_version_id) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, subject = EXCLUDED.subject, "
            "grade_band = EXCLUDED.grade_band, framework_code = EXCLUDED.framework_code, "
            "district_ids = EXCLUDED.district_ids, skill_ids = EXCLUDED.skill_ids, "
            "lifecycle_status = EXCLUDED.lifecycle_status, license = EXCLUDED.license, "
            "retired_at = EXCLUDED.retired_at, retired_by = EXCLUDED.retired_by, "
            "authority_version_id = EXCLUDED.authority_version_id",
            (
                p["id"],
                p.get("title", p["id"]),
                p["subject"],
                p["gradeBand"],
                p.get("frameworkCode", ""),
                Json(list(p.get("districtIds", []))),
                Json(list(p.get("skillIds", []))),
                p.get("lifecycleStatus", "approved"),
                p.get("license"),
                p.get("retiredAt"),
                p.get("retiredBy"),
                # CC-12: exact edition attribution; NULL stays unattributed.
                p.get("authorityVersionId") or None,
            ),
        )
        # GL-A4-6: overlays are replaced wholesale with the pack's declared
        # set — an upsert that OMITS `overlays` leaves them untouched, so a
        # content edit never silently unbinds a school/class/learner.
        overlays = p.get("overlays")
        if overlays is not None:
            cur.execute("DELETE FROM curriculum_pack_overlays WHERE pack_id = %s", (p["id"],))
            for overlay in overlays:
                cur.execute(
                    "INSERT INTO curriculum_pack_overlays (pack_id, scope_type, scope_id) "
                    "VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
                    (p["id"], overlay["scopeType"], overlay["scopeId"]),
                )


# ── Process-wide store singleton ──────────────────────────────────────

_store_lock = threading.Lock()
_store: CatalogueStore | None = None


def get_store() -> CatalogueStore:
    """Return the process-wide store for the configured persistence mode.

    Raises ``RuntimeError`` in ``snapshot`` mode (authoring disabled) and
    when ``postgres`` mode is selected without ``CURRICULUM_DATABASE_URL``.
    """
    global _store  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    with _store_lock:
        if _store is not None:
            return _store
        mode = persistence_mode()
        if mode == "memory":
            _store = InMemoryCatalogueStore()
        elif mode == "postgres":
            dsn = os.environ.get("CURRICULUM_DATABASE_URL")
            if not dsn:
                raise RuntimeError(
                    "CURRICULUM_PERSISTENCE=postgres requires CURRICULUM_DATABASE_URL"
                )
            _store = PostgresCatalogueStore(dsn)
        else:
            raise RuntimeError(
                f"authoring is disabled in persistence mode '{mode}'; "
                "set CURRICULUM_PERSISTENCE=memory or postgres"
            )
        return _store


def reset_store_for_tests() -> None:
    """Drop the cached singleton so the next ``get_store`` re-reads env."""
    global _store  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    with _store_lock:
        _store = None
