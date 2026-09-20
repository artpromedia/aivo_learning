#!/usr/bin/env python3
"""
Deterministic supported-curriculum coverage matrix (F12 / C5).

Generates ``docs/curriculum/coverage-matrix.json`` + ``.md`` from the SAME
bundled data files the service serves — the authority graph
(``curriculum_authorities.json``), the compiled catalogue snapshot
(``skill_graphs.json``) and the committed deterministic import artifacts
(``packages/content-pack/data/*/catalogue.imported.json``). Nothing here is
hand-written: every count is derived at generation time, so the matrix can
never claim more than the data proves.

Status ladder per (authority, edition, subject, grade band, language) cell —
deliberately DIFFERENT from marketing vocabulary:

* ``registered``            — the authority/edition exists in the graph (or
                              references were ingested but nothing is served).
                              Metadata, not coverage.
* ``seed_content``          — served content exists but it is hand-authored
                              seed/sample material (the platform baseline or a
                              bespoke district seed pack). Enough to demo, not
                              a complete curriculum.
* ``imported``              — the served content comes from a committed
                              deterministic import of an official source
                              (``catalogue.imported.json``, e.g. the CCSS K-8
                              importer) with recorded provenance/license.
* ``production_qualified``  — imported/complete AND backed by task-quality
                              evidence for the cell (generation quality
                              measured against the cell's objectives). NO such
                              evidence store exists today, so NO cell may hold
                              this status — the rung is defined so a future
                              evidence record has a place to land.

``language`` is ``unattributed`` wherever the source data does not declare a
content language — the catalogue does not carry one today and guessing from
the authority's primary language would be an implied claim.

Determinism: rows are sorted, JSON uses a stable 2-space indent with a
trailing newline, and the only identity stamps are the content hashes the
inputs already carry (``curriculumVersion`` / ``graphVersion``) — never a
wall-clock time. Re-running over unchanged inputs is byte-identical, and
``--check`` fails when the committed files drift from the data.

Usage::

    python build_coverage_matrix.py            # regenerate docs/curriculum/*
    python build_coverage_matrix.py --check    # exit 1 if committed files are stale
    python build_coverage_matrix.py --out DIR  # write elsewhere (tests)
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from curriculum_svc.authority_graph import AuthorityGraph, get_graph  # noqa: E402
from curriculum_svc.catalogue import Catalogue, get_catalogue  # noqa: E402
from curriculum_svc.coverage import _attribute_packs, source_discovered  # noqa: E402

_CONTENT_PACK_DATA = _REPO_ROOT / "packages" / "content-pack" / "data"
_DEFAULT_OUT_DIR = _REPO_ROOT / "docs" / "curriculum"

MATRIX_STATUSES = ("registered", "seed_content", "imported", "production_qualified")

STATUS_DEFINITIONS = {
    "registered": (
        "The authority/edition exists in the authority graph, or references were "
        "ingested without served content. Registration is metadata, never coverage."
    ),
    "seed_content": (
        "Served content exists but is hand-authored seed/sample material (platform "
        "baseline or bespoke district seed packs). Enough to demo a flow; not a "
        "complete curriculum."
    ),
    "imported": (
        "Served content originates from a committed deterministic import of an "
        "official source (catalogue.imported.json) with recorded provenance and "
        "license. Completeness is the importer's documented scope, not universal "
        "coverage."
    ),
    "production_qualified": (
        "Imported AND backed by task-quality evidence for this exact cell "
        "(generation quality measured against the cell's objectives, per the "
        "onboarding pipeline's evaluate step). No task-quality evidence store "
        "exists today, so no cell holds this status."
    ),
}


def _load_import_provenance() -> dict[str, str]:
    """pack id → provenance string, for every pack in a committed
    deterministic import artifact. The artifact's own ``source`` field is the
    recorded provenance/license (e.g. CC BY 3.0 US for the CCSS import)."""
    out: dict[str, str] = {}
    for artifact in sorted(_CONTENT_PACK_DATA.glob("*/catalogue.imported.json")):
        raw = json.loads(artifact.read_text(encoding="utf-8"))
        provenance = str(raw.get("source") or f"imported ({artifact.parent.name})")
        for pack in raw.get("contentPacks", []):
            if pack.get("id"):
                out[str(pack["id"])] = provenance
    return out


def _cell_status(served_pack_ids: set[str], imported_ids: set[str]) -> str:
    # production_qualified requires task-quality evidence for the cell; no
    # evidence store exists, so the ladder tops out at `imported` today.
    if not served_pack_ids:
        return "registered"
    if served_pack_ids & imported_ids:
        return "imported"
    return "seed_content"


def build_matrix(catalogue: Catalogue | None = None, graph: AuthorityGraph | None = None) -> dict:
    catalogue = catalogue or get_catalogue()
    graph = graph or get_graph()
    import_provenance = _load_import_provenance()
    imported_ids = set(import_provenance)

    # ---- cells: (authority, edition, subject, band, language) --------------
    per_cell: dict[tuple, dict] = {}
    for att in _attribute_packs(catalogue, graph):
        origin = "imported" if att.pack.id in imported_ids else "seed"
        for sid in att.pack.skill_ids:
            skill = catalogue.get_skill(sid)
            if skill is None:
                continue
            bands = skill.normalized_grade_bands or (skill.grade_band,)
            for band in bands:
                # Content language is unattributed today (see module docstring).
                key = (att.owner_authority_id, att.version_id or "", skill.subject, band, None)
                cell = per_cell.setdefault(
                    key,
                    {
                        "versionAttribution": att.version_attribution,
                        "skills": set(),
                        "served_skills": set(),
                        "packs": {},
                        "served_packs": set(),
                    },
                )
                cell["skills"].add(sid)
                cell["packs"][att.pack.id] = {
                    "origin": origin,
                    "license": att.pack.license,
                    "scope": att.pack.scope,
                    "lifecycleStatus": att.pack.lifecycle_status,
                }
                if att.served:
                    cell["served_skills"].add(sid)
                    cell["served_packs"].add(att.pack.id)

    cells: list[dict] = []
    for key in sorted(per_cell, key=lambda k: (k[0], k[1], k[2], k[3])):
        authority_id, version_id, subject, band, language = key
        cell = per_cell[key]
        authority = graph.get_authority(authority_id)
        status = _cell_status(cell["served_packs"], imported_ids)
        licenses = sorted(
            {p["license"] for p in cell["packs"].values() if p["license"]}
        )
        provenance = sorted(
            {
                import_provenance[pid]
                for pid in cell["packs"]
                if pid in import_provenance
            }
        )
        cells.append(
            {
                "country": authority.country if authority else None,
                "jurisdiction": "/".join(authority.jurisdiction_path)
                if authority and authority.jurisdiction_path
                else (authority.country if authority else None),
                "authorityId": authority_id,
                "authorityName": authority.display_name if authority else None,
                "authorityType": authority.authority_type if authority else None,
                "frameworkFamilyId": authority.framework_family_id if authority else None,
                "frameworkVersionId": version_id or None,
                "versionAttribution": cell["versionAttribution"],
                "subject": subject,
                "gradeBand": band,
                # Explicit absence: the source data declares no content language.
                "language": language if language else "unattributed",
                "licenses": licenses,
                "importProvenance": provenance,
                "packs": [
                    {"id": pid, **cell["packs"][pid]} for pid in sorted(cell["packs"])
                ],
                "counts": {
                    "skillsIngested": len(cell["skills"]),
                    "skillsServed": len(cell["served_skills"]),
                    "packs": len(cell["packs"]),
                    "importedPacks": sum(
                        1 for p in cell["packs"].values() if p["origin"] == "imported"
                    ),
                    "seedPacks": sum(
                        1 for p in cell["packs"].values() if p["origin"] == "seed"
                    ),
                },
                "status": status,
            }
        )

    # ---- authorities with no cells: registered metadata only ---------------
    covered_authorities = {c["authorityId"] for c in cells}
    registered_only = [
        {
            "authorityId": a.authority_id,
            "authorityName": a.display_name,
            "authorityType": a.authority_type,
            "country": a.country,
            "editions": len(a.editions),
            "sourceDiscovered": source_discovered(a),
            "status": "registered",
        }
        for a in sorted(graph.authorities.values(), key=lambda a: a.authority_id)
        if a.authority_id not in covered_authorities
    ]

    # ---- summary (every number derived, none hand-written) -----------------
    skills = catalogue.list_skills()
    packs = catalogue.list_packs(include_unserved=True)
    countries = sorted({a.country for a in graph.authorities.values() if a.country})
    cells_by_status = dict.fromkeys(MATRIX_STATUSES, 0)
    for c in cells:
        cells_by_status[c["status"]] += 1
    authority_status: dict[str, str] = {}
    rank = {s: i for i, s in enumerate(MATRIX_STATUSES)}
    for c in cells:
        current = authority_status.get(c["authorityId"], "registered")
        if rank[c["status"]] > rank[current]:
            authority_status[c["authorityId"]] = c["status"]
        else:
            authority_status.setdefault(c["authorityId"], current)
    authorities_by_status = dict.fromkeys(MATRIX_STATUSES, 0)
    for a in graph.authorities.values():
        authorities_by_status[authority_status.get(a.authority_id, "registered")] += 1
    per_country: dict[str, dict] = {}
    for a in sorted(graph.authorities.values(), key=lambda a: a.authority_id):
        country = a.country or "(international)"
        bucket = per_country.setdefault(
            country, {"authorities": 0, **dict.fromkeys(MATRIX_STATUSES, 0)}
        )
        bucket["authorities"] += 1
        bucket[authority_status.get(a.authority_id, "registered")] += 1

    return {
        "generator": "services/curriculum-svc/scripts/build_coverage_matrix.py",
        "generatedFrom": {
            "curriculumVersion": catalogue.curriculum_version,
            "graphVersion": graph.graph_version,
            "snapshot": "services/curriculum-svc/src/curriculum_svc/data/skill_graphs.json",
            "authorityGraph": "services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json",
            "importArtifacts": sorted(
                str(p.relative_to(_REPO_ROOT))
                for p in _CONTENT_PACK_DATA.glob("*/catalogue.imported.json")
            ),
        },
        "statusDefinitions": dict(STATUS_DEFINITIONS),
        "summary": {
            "authorities": len(graph.authorities),
            "countries": len(countries),
            "countryCodes": countries,
            "contentPacks": len(packs),
            "uniqueSkills": len({s.id for s in skills}),
            "districts": len(catalogue.list_districts()),
            "cells": len(cells),
            "cellsByStatus": cells_by_status,
            "authoritiesByStatus": authorities_by_status,
            "registeredOnlyAuthorities": len(registered_only),
            "perCountry": per_country,
        },
        "cells": cells,
        "registeredOnly": registered_only,
    }


def render_markdown(matrix: dict) -> str:
    s = matrix["summary"]
    lines: list[str] = []
    a = lines.append
    a("# Supported-curriculum coverage matrix")
    a("")
    a(
        f"GENERATED by `{matrix['generator']}` from "
        f"`curriculumVersion={matrix['generatedFrom']['curriculumVersion']}` / "
        f"`graphVersion={matrix['generatedFrom']['graphVersion']}` — do not hand-edit. "
        "Regenerate with `python services/curriculum-svc/scripts/build_coverage_matrix.py`; "
        "CI-style drift check: `--check`."
    )
    a("")
    a("## Honest summary")
    a("")
    a(
        f"The bundled data registers **{s['authorities']} authorities across "
        f"{s['countries']} countries**, and serves **{s['contentPacks']} content packs** "
        f"carrying **{s['uniqueSkills']} unique skills** to {s['districts']} seeded "
        "district scopes. Those four numbers are REGISTRATION and SEED counts — "
        "they are not, and must never be quoted as, completed curriculum coverage."
    )
    a("")
    a(
        f"Of the {s['authorities']} authorities, {s['registeredOnlyAuthorities']} have "
        "no served content at all (registered metadata only). "
        f"{s['cellsByStatus']['production_qualified']} of {s['cells']} content cells are "
        "production-qualified, because no task-quality evidence store exists yet — "
        "0 is the only honest number."
    )
    a("")
    a("## Status ladder")
    a("")
    for status in MATRIX_STATUSES:
        a(f"- **{status}** — {matrix['statusDefinitions'][status]}")
    a("")
    a("## Cells by status")
    a("")
    a("| status | cells | authorities at this status |")
    a("|---|---:|---:|")
    for status in MATRIX_STATUSES:
        a(
            f"| {status} | {s['cellsByStatus'][status]} | "
            f"{s['authoritiesByStatus'][status]} |"
        )
    a("")
    a("## Per-country rollup (authorities at their highest cell status)")
    a("")
    a("| country | authorities | registered | seed_content | imported | production_qualified |")
    a("|---|---:|---:|---:|---:|---:|")
    for country in sorted(s["perCountry"]):
        row = s["perCountry"][country]
        a(
            f"| {country} | {row['authorities']} | {row['registered']} | "
            f"{row['seed_content']} | {row['imported']} | {row['production_qualified']} |"
        )
    a("")
    a("## Content cells")
    a("")
    a(
        "One row per (authority, edition, subject, grade band, language). "
        "`language=unattributed` means the source data declares no content "
        "language — never a guess. Skill counts are served/ingested."
    )
    a("")
    a("| country | authority | framework / edition | subject | band | language | skills | license | status |")
    a("|---|---|---|---|---|---|---:|---|---|")
    for c in matrix["cells"]:
        edition = c["frameworkVersionId"] or f"({c['versionAttribution']})"
        license_text = ", ".join(c["licenses"]) if c["licenses"] else (
            "CC BY 3.0 US (import source)" if c["importProvenance"] else "unspecified"
        )
        a(
            f"| {c['country']} | {c['authorityId']} | {c['frameworkFamilyId']} / {edition} "
            f"| {c['subject']} | {c['gradeBand']} | {c['language']} "
            f"| {c['counts']['skillsServed']}/{c['counts']['skillsIngested']} "
            f"| {license_text} | {c['status']} |"
        )
    a("")
    a("## Registered-only authorities (no served content)")
    a("")
    a(
        f"{len(matrix['registeredOnly'])} authorities are registered with no served "
        "content cell. Listing them here is the point: registration alone earns a "
        "row in this section, never a coverage claim."
    )
    a("")
    a("| authority | country | type | editions | source discovered |")
    a("|---|---|---|---:|---|")
    for r in matrix["registeredOnly"]:
        a(
            f"| {r['authorityId']} | {r['country']} | {r['authorityType']} | "
            f"{r['editions']} | {'yes' if r['sourceDiscovered'] else 'no'} |"
        )
    a("")
    a("## Known gaps (explicit, not implied)")
    a("")
    a("- **No cell is production_qualified.** No task-quality evidence exists for any cell.")
    a(
        "- **No completeness verification records exist** for the seed cells — a cell's "
        "`seed_content` status asserts presence, not completeness."
    )
    a(
        "- **Content language is unattributed everywhere**: the catalogue does not carry "
        "a content-language field yet, so no cell may claim a language."
    )
    a(
        "- **Grade-band labels are jurisdiction-native**; a broad label (e.g. `K-12`) on "
        "a seed pack is a span, not proof of per-grade content."
    )
    a(
        "- The onboarding path for new curricula, with its own gap list, is documented "
        "in `docs/curriculum/onboarding-pipeline.md`."
    )
    a("")
    return "\n".join(lines)


def emit(out_dir: Path) -> tuple[Path, Path]:
    matrix = build_matrix()
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "coverage-matrix.json"
    md_path = out_dir / "coverage-matrix.md"
    json_path.write_text(
        json.dumps(matrix, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    md_path.write_text(render_markdown(matrix), encoding="utf-8")
    return json_path, md_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if committed files are stale")
    parser.add_argument("--out", type=Path, default=_DEFAULT_OUT_DIR, help="output directory")
    args = parser.parse_args(argv)

    if args.check:
        matrix = build_matrix()
        want_json = json.dumps(matrix, indent=2, ensure_ascii=False) + "\n"
        want_md = render_markdown(matrix)
        stale = []
        json_path = args.out / "coverage-matrix.json"
        md_path = args.out / "coverage-matrix.md"
        if not json_path.exists() or json_path.read_text(encoding="utf-8") != want_json:
            stale.append(json_path)
        if not md_path.exists() or md_path.read_text(encoding="utf-8") != want_md:
            stale.append(md_path)
        if stale:
            for p in stale:
                print(f"STALE: {p} — regenerate with build_coverage_matrix.py", file=sys.stderr)
            return 1
        print("coverage matrix is up to date")
        return 0

    json_path, md_path = emit(args.out)
    print(f"wrote {json_path}")
    print(f"wrote {md_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
