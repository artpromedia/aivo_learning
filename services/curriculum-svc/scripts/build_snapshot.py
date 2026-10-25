#!/usr/bin/env python3
"""
Deterministic snapshot compiler for curriculum-svc.

Compiles the per-jurisdiction source data under
``packages/content-pack/data/<jurisdiction>/catalogue.json`` (US + intl)
into the single bundled snapshot
``services/curriculum-svc/src/curriculum_svc/data/skill_graphs.json``.

This replaces the hand-maintained snapshot: the source data is the thing
humans edit, and this script regenerates the snapshot reproducibly. CI
runs ``build_snapshot.py --check`` to fail the build if the committed
snapshot has drifted from the sources.

Determinism: districts/skills/contentPacks are sorted by id, JSON is
emitted with a stable 2-space indent and a trailing newline, and
``generatedAt`` is a fixed constant (bumped only when the format changes)
so re-running the build never produces spurious diffs.

BX10 additions:

* **One district id.** A US district carries its NCES ``leaid``; the
  production compile refuses a US district without a valid LEAID that the
  NCES directory knows (with the same state). ``catalogue.imported.json``
  may name LEAIDs for hand-catalogue districts in ``districtLeaids``.
* **The NCES directory copy.** ``packages/db/data/nces/nces-directory.json.gz``
  is copied byte-for-byte into the service package (the ZIP resolver reads
  it); ``--check`` fails on drift, like the band table.
* **State standards gate.** A source catalogue that declares
  ``stateStandards`` is admitted only when its source card's terms are
  RECORDED as cleared in the CC-23 registry (``state_standards.terms_verdict``)
  and every skill's text appears verbatim in the digest-pinned source
  document. Refusal is a build failure — an unrecorded state can never reach
  the served snapshot.
* **Synthetic fixture states** (``"synthetic": true`` — the us-zz test
  state) are NEVER folded into the bundled snapshot; only
  ``compile_snapshot(..., include_synthetic=True)`` (tests) folds them.

Usage::

    python build_snapshot.py            # regenerate the snapshot in place
    python build_snapshot.py --check    # exit 1 if the snapshot is stale
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

# Import the service package's band resolver without installing the service.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

# Bumped only when the snapshot *format* changes — NOT a wall-clock time,
# so `--check` stays stable across rebuilds.
SNAPSHOT_GENERATED_AT = "2026-06-06T00:00:00Z"
SCHEMA_VERSION = 2

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SOURCE_DIR = _REPO_ROOT / "packages" / "content-pack" / "data"
# GL-A4-2: the generated seed catalogue (all 16 canonical subjects) exported
# from @aivo/skill-graphs by scripts/export-catalogue.mjs. Loaded LAST at
# lower precedence: a normalized seed id that already exists in an official
# per-jurisdiction source (e.g. the CCSS import) is skipped, never an error —
# the official import outranks the seed.
_SEED_CATALOGUE = _REPO_ROOT / "packages" / "skill-graphs" / "data" / "catalogue.generated.json"
_PACKAGE_DATA_DIR = _REPO_ROOT / "services" / "curriculum-svc" / "src" / "curriculum_svc" / "data"
_SNAPSHOT_PATH = _PACKAGE_DATA_DIR / "skill_graphs.json"

# GL-A4-3: the jurisdiction band table, owned by @aivo/scoring and emitted
# by its `schemes:generate` script. Copied into the service package so the
# service resolves bands at runtime against the SAME table the snapshot was
# compiled with; `--check` gates both the copy and the snapshot.
_SCHEMES_SOURCE = _REPO_ROOT / "packages" / "scoring" / "data" / "grade-band-schemes.json"
_SCHEMES_BUNDLED = _PACKAGE_DATA_DIR / "grade_band_schemes.json"

# BX10: the NCES directory identity-svc resolves ZIPs with, copied
# byte-identically into the service package for curriculum-svc's resolver.
_NCES_SOURCE = _REPO_ROOT / "packages" / "db" / "data" / "nces" / "nces-directory.json.gz"
_NCES_BUNDLED = _PACKAGE_DATA_DIR / "nces-directory.json.gz"


class BuildError(RuntimeError):
    """Raised on a structural problem in the source data (duplicate id, …)."""


def _sync_scheme_artifact() -> str:
    """Return the band-table artifact text, and make it importable.

    The resolver reads the bundled copy, so it must be in place before
    ``curriculum_svc.grade_schemes`` is imported below.
    """
    if not _SCHEMES_SOURCE.exists():
        raise BuildError(
            f"{_SCHEMES_SOURCE.relative_to(_REPO_ROOT)} is missing — run "
            "`pnpm --filter @aivo/scoring run build && "
            "pnpm --filter @aivo/scoring run schemes:generate`"
        )
    text = _SCHEMES_SOURCE.read_text(encoding="utf-8")
    if not _SCHEMES_BUNDLED.exists() or _SCHEMES_BUNDLED.read_text(encoding="utf-8") != text:
        _SCHEMES_BUNDLED.write_text(text, encoding="utf-8")
    return text


def _sync_nces_artifact() -> bytes:
    """Return the NCES directory bytes and keep the bundled copy identical."""
    if not _NCES_SOURCE.exists():
        raise BuildError(f"{_NCES_SOURCE.relative_to(_REPO_ROOT)} is missing")
    data = _NCES_SOURCE.read_bytes()
    if not _NCES_BUNDLED.exists() or _NCES_BUNDLED.read_bytes() != data:
        _NCES_BUNDLED.write_bytes(data)
    return data


def _load_sources(source_dir: Path) -> list[tuple[str, dict]]:
    """Load every ``<jurisdiction>/catalogue.json`` AND
    ``<jurisdiction>/catalogue.imported.json`` (Wave D — machine imports,
    e.g. the official CCSS K-8 set emitted by ``import_ccss.py``) under
    ``source_dir``, sorted by path for stable iteration. Returns
    ``(name, data)`` tuples. Hand-authored and imported files share one
    id namespace — a duplicate id across them is a build error."""
    out: list[tuple[str, dict]] = []
    paths = sorted(
        list(source_dir.glob("*/catalogue.json"))
        + list(source_dir.glob("*/catalogue.imported.json"))
    )
    for catalogue_path in paths:
        data = json.loads(catalogue_path.read_text(encoding="utf-8"))
        out.append((f"{catalogue_path.parent.name}/{catalogue_path.name}", data))
    if not out:
        raise BuildError(f"no source catalogues found under {source_dir}")
    return out


def _district_record(country: str, d: dict) -> dict:
    rec = {
        "id": d["id"],
        "name": d.get("name", d["id"]),
        "state": d.get("state", ""),
        "country": country,
        "region": d.get("region") or d.get("state") or None,
        "zipCodes": [str(z) for z in d.get("zipCodes", [])],
    }
    # BX10: emitted only when present so sources without it compile
    # byte-identically.
    if d.get("leaid"):
        rec["leaid"] = str(d["leaid"])
    if d.get("synthetic"):
        rec["synthetic"] = True
    return rec


def _normalized_bands(native: str, country: str, where: str) -> list[str]:
    """AIVO bands a jurisdiction-native band label covers.

    FAIL-CLOSED (GL-A4-3). Before this gate existed, a band label the
    platform could not parse compiled into the snapshot anyway and was then
    dropped by every band-matched query — 18 international skills served to
    nobody, with the catalogue still reporting them as coverage. A band that
    cannot be resolved is now a BUILD FAILURE, so unroutable content can
    never ship silently again.
    """
    from curriculum_svc.grade_schemes import (
        BandLabelNotRecognizedError,
        SchemeNotMappedError,
        scheme_for_country,
    )

    try:
        scheme = scheme_for_country(country)
    except SchemeNotMappedError as exc:
        raise BuildError(
            f"{where}: country '{country}' has no authored grade-band table "
            f"({exc}). Author it in packages/scoring/src/grade-scheme.ts and "
            "re-run `schemes:generate` — do not ship content that cannot be "
            "routed."
        ) from exc
    try:
        return list(scheme.resolve(native).bands)
    except BandLabelNotRecognizedError as exc:
        raise BuildError(
            f"{where}: grade band '{native}' is not valid under scheme {scheme.code} ({exc})."
        ) from exc


def _skill_record(s: dict, country: str, source_name: str) -> dict:
    return {
        "id": s["id"],
        "subject": s["subject"],
        "gradeBand": s["gradeBand"],
        # The native label stays authoritative for display and provenance;
        # this is the routable projection onto the AIVO ladder.
        "normalizedGradeBands": _normalized_bands(
            s["gradeBand"], country, f"skill '{s['id']}' ({source_name})"
        ),
        "label": s.get("label", ""),
        "summary": s.get("summary", ""),
        "prerequisites": list(s.get("prerequisites", [])),
        "source": s.get("source", ""),
    } | _state_skill_fields(s)


def _state_skill_fields(s: dict) -> dict:
    """BX10: a state standard's code / published order / CCSS crosswalk.
    Emitted only when present (every non-state row compiles unchanged)."""
    out: dict = {}
    if s.get("stateCode"):
        out["stateCode"] = str(s["stateCode"])
    if s.get("stateOrder") is not None:
        out["stateOrder"] = int(s["stateOrder"])
    if s.get("crosswalk"):
        out["crosswalk"] = list(s["crosswalk"])
    if s.get("synthetic"):
        out["synthetic"] = True
    return out


def _pack_record(framework_code: str, p: dict, country: str, source_name: str) -> dict:
    record = {
        "id": p["id"],
        "title": p.get("title", p["id"]),
        "subject": p["subject"],
        "gradeBand": p["gradeBand"],
        "normalizedGradeBands": _normalized_bands(
            p["gradeBand"], country, f"content pack '{p['id']}' ({source_name})"
        ),
        "scope": p.get("scope", "district"),
        "districtIds": list(p.get("districtIds", [])),
        "skillIds": list(p.get("skillIds", [])),
        "frameworkCode": p.get("frameworkCode", framework_code),
    }
    # CC-12: an explicitly declared authority edition is carried through
    # (and verified by _check_framework_attribution). The key is emitted only
    # when declared, so sources that predate it compile byte-identically.
    if p.get("authorityVersionId"):
        record["authorityVersionId"] = str(p["authorityVersionId"])
    # BX10: standards role (ccss / ccss_proxy / state_standards), emitted
    # only when declared.
    for key in ("standardsRole", "stateCode"):
        if p.get(key):
            record[key] = str(p[key])
    if p.get("synthetic"):
        record["synthetic"] = True
    return record


def _check_framework_attribution(packs: dict[str, dict]) -> None:
    """FAIL-CLOSED (CC-12): refuse a pack whose framework code has no family
    in the authority graph, whose subject the owning authority does not
    declare (with evidence), or whose declared edition belongs to another
    authority / does not cover the subject. Attribution is what turns served
    content into an honest coverage cell; an unattributable pack must never
    compile."""
    from curriculum_svc.authority_graph import get_graph

    graph = get_graph()
    for pack in packs.values():
        if pack.get("synthetic"):
            # The synthetic fixture framework (US-ZZ-FIXTURE) has no authority
            # in the graph by design; it is admitted ONLY through the state
            # terms gate in a test compile (include_synthetic=True).
            continue
        code = pack.get("frameworkCode", "")
        family = graph.family_for_legacy_code(code)
        if family is None:
            raise BuildError(
                f"content pack '{pack['id']}': frameworkCode '{code}' names no framework family in "
                "curriculum_authorities.json — register the authority/family in "
                "scripts/build_authority_graph.py before shipping content under it."
            )
        owner = graph.authority(family.owner_authority_id)
        subject = pack.get("subject", "")
        if subject not in owner.subjects:
            # A served subject the owning authority does not evidence would
            # be coverage nobody declared. Declare it (with evidence) in
            # build_authority_graph.py or do not ship the pack.
            raise BuildError(
                f"content pack '{pack['id']}': subject '{subject}' is not among the subjects "
                f"{list(owner.subjects)} that {owner.authority_id} (owner of frameworkCode "
                f"'{code}') declares — subjectsEvidence: '{owner.subjects_evidence}'."
            )
        version_id = pack.get("authorityVersionId")
        if version_id:
            edition = graph.get_version(version_id)
            if edition is None:
                raise BuildError(
                    f"content pack '{pack['id']}': authorityVersionId '{version_id}' is not an edition "
                    "in the authority graph."
                )
            if edition.authority_id != family.owner_authority_id:
                raise BuildError(
                    f"content pack '{pack['id']}': edition '{version_id}' belongs to "
                    f"{edition.authority_id}, but frameworkCode '{code}' is owned by "
                    f"{family.owner_authority_id}."
                )
            if subject not in edition.subjects:
                raise BuildError(
                    f"content pack '{pack['id']}': edition '{version_id}' does not cover subject "
                    f"'{subject}' (edition subjects: {list(edition.subjects)})."
                )


def _gate_state_catalogue(
    name: str, data: dict, registry: dict | None, allow_synthetic: bool
) -> dict:
    """FAIL-CLOSED (BX10 / D-30): admit a state-standards source catalogue
    only under its state's RECORDED terms, with its text verbatim from a
    digest-pinned source document. Returns the terms clearance stamped onto
    every pack (the runtime refuses a state pack without it)."""
    import hashlib as _hashlib

    from curriculum_svc.state_standards import StateTermsRefused, terms_verdict

    meta = data.get("stateStandards") or {}
    card_id = str(meta.get("sourceCardId") or "")
    state = str(meta.get("stateCode") or "").upper()
    if not card_id or len(state) != 2:
        raise BuildError(f"{name}: stateStandards needs a stateCode and a sourceCardId")
    verdict = terms_verdict(registry, card_id, allow_synthetic=allow_synthetic)
    if not verdict.cleared:
        raise BuildError(f"{name}: {StateTermsRefused(verdict)}")
    doc = meta.get("sourceDocument") or {}
    doc_path = _REPO_ROOT / str(doc.get("path") or "")
    if not doc.get("path") or not doc_path.is_file():
        raise BuildError(f"{name}: stateStandards.sourceDocument.path is missing or unreadable")
    raw = doc_path.read_bytes()
    digest = _hashlib.sha256(raw).hexdigest()
    if digest != str(doc.get("sha256") or ""):
        raise BuildError(
            f"{name}: source document digest {digest} does not match the pinned "
            f"{doc.get('sha256')!r} — re-pin only after reviewing the new text"
        )
    text = raw.decode("utf-8")
    orders: list[int] = []
    for s in data.get("skills", []):
        code = s.get("stateCode")
        if not code or s.get("stateOrder") is None:
            raise BuildError(f"{name}: state skill '{s.get('id')}' lacks stateCode/stateOrder")
        if f"{code} {s.get('summary', '')}" not in text:
            raise BuildError(
                f"{name}: state skill '{s.get('id')}' text is not verbatim from the pinned source "
                "document"
            )
        orders.append(int(s["stateOrder"]))
    if len(set(orders)) != len(orders):
        raise BuildError(f"{name}: duplicate stateOrder values")
    for p in data.get("contentPacks", []):
        if p.get("standardsRole") != "state_standards" or p.get("stateCode", "").upper() != state:
            raise BuildError(
                f"{name}: pack '{p.get('id')}' must declare standardsRole 'state_standards' and "
                f"stateCode '{state}'"
            )
    return {
        "cleared": True,
        "sourceCardId": card_id,
        "classification": verdict.classification,
        "sourceDocumentSha256": digest,
    }


def _check_us_district_leaids(districts: dict[str, dict]) -> None:
    """Production invariant (BX10): every US district names a real NCES LEA in
    its own state, and no LEAID names two districts."""
    from curriculum_svc.nces_directory import is_leaid, load_directory_bytes

    directory = load_directory_bytes(_NCES_SOURCE.read_bytes())
    seen: dict[str, str] = {}
    for d in districts.values():
        if d["country"] != "US" or d.get("synthetic"):
            # A synthetic fixture district exists only in a test compile.
            continue
        leaid = d.get("leaid")
        if not is_leaid(leaid):
            raise BuildError(
                f"US district '{d['id']}' carries no NCES LEAID — ZIP resolution and district ids "
                "go through NCES; add it to the source (or import_ccss.py's hand-district table)"
            )
        row = directory.get(leaid)
        if row is None or row.state != (d.get("state") or "").upper():
            raise BuildError(
                f"US district '{d['id']}': LEAID {leaid} is not an NCES district in "
                f"{d.get('state')!r}"
            )
        if leaid in seen:
            raise BuildError(f"LEAID {leaid} names two districts: {seen[leaid]}, {d['id']}")
        seen[leaid] = d["id"]


def compile_snapshot(
    source_dir: Path = _SOURCE_DIR,
    *,
    include_synthetic: bool = False,
    source_card_registry: dict | None = None,
    require_leaids: bool | None = None,
) -> dict:
    """Merge all source catalogues into one snapshot dict.

    ``include_synthetic`` (tests only) folds synthetic fixture states, whose
    source cards are then admitted by the gate; ``source_card_registry``
    overrides the CC-23 registry the gate reads (tests). ``require_leaids``
    defaults to True for the production source tree."""
    from curriculum_svc.state_standards import (
        is_synthetic_state_catalogue,
        load_source_card_registry,
    )

    # Must precede the first band resolution: the resolver reads the copy.
    _sync_scheme_artifact()
    _sync_nces_artifact()
    if require_leaids is None:
        require_leaids = source_dir == _SOURCE_DIR
    districts: dict[str, dict] = {}
    skills: dict[str, dict] = {}
    packs: dict[str, dict] = {}
    district_leaids: dict[str, str] = {}
    registry: dict | None = source_card_registry
    registry_loaded = source_card_registry is not None

    for name, data in _load_sources(source_dir):
        synthetic = is_synthetic_state_catalogue(data)
        if synthetic and not include_synthetic:
            # Test-only fixture state: never part of the served snapshot.
            continue
        clearance: dict | None = None
        if data.get("stateStandards") is not None:
            if not registry_loaded:
                registry = load_source_card_registry()
                registry_loaded = True
            clearance = _gate_state_catalogue(name, data, registry, include_synthetic)
        for slug, leaid in (data.get("districtLeaids") or {}).items():
            if district_leaids.setdefault(slug, str(leaid)) != str(leaid):
                raise BuildError(f"conflicting LEAIDs for district '{slug}' (in {name})")
        country = (data.get("country") or "US").upper()
        framework_code = data.get("framework", "")
        for d in data.get("districts", []):
            rec = _district_record(country, d)
            if rec["id"] in districts:
                raise BuildError(f"duplicate district id '{rec['id']}' (in {name})")
            districts[rec["id"]] = rec
        for s in data.get("skills", []):
            rec = _skill_record(s, country, name)
            if rec["id"] in skills:
                raise BuildError(f"duplicate skill id '{rec['id']}' (in {name})")
            skills[rec["id"]] = rec
        for p in data.get("contentPacks", []):
            rec = _pack_record(framework_code, p, country, name)
            if clearance is not None:
                rec["termsClearance"] = dict(clearance)
            elif rec.get("standardsRole") == "state_standards":
                raise BuildError(
                    f"content pack '{rec['id']}' ({name}) claims standardsRole 'state_standards' "
                    "outside a gated stateStandards catalogue"
                )
            if rec["id"] in packs:
                raise BuildError(f"duplicate content pack id '{rec['id']}' (in {name})")
            packs[rec["id"]] = rec

    # BX10: hand-catalogue districts get their LEAID from districtLeaids.
    for slug, leaid in sorted(district_leaids.items()):
        if slug not in districts:
            raise BuildError(f"districtLeaids names unknown district '{slug}'")
        existing = districts[slug].get("leaid")
        if existing and existing != leaid:
            raise BuildError(f"district '{slug}' has LEAID {existing}, districtLeaids says {leaid}")
        districts[slug]["leaid"] = leaid
    if require_leaids:
        _check_us_district_leaids(districts)

    # Seed catalogue (GL-A4-2), lower precedence: official per-jurisdiction
    # sources win on id collision; seed-only skills fill the remaining
    # subjects so all 16 canonical subjects are served.
    if _SEED_CATALOGUE.exists():
        seed = json.loads(_SEED_CATALOGUE.read_text(encoding="utf-8"))
        seed_framework = seed.get("framework", "AIVO")
        # The seed catalogue is authored directly against the AIVO ladder,
        # so it resolves under the US scheme.
        seed_country = (seed.get("country") or "US").upper()
        for s in seed.get("skills", []):
            rec = _skill_record(s, seed_country, "seed catalogue")
            if rec["id"] not in skills:
                skills[rec["id"]] = rec
        for p in seed.get("contentPacks", []):
            rec = _pack_record(seed_framework, p, seed_country, "seed catalogue")
            if rec["id"] in packs:
                raise BuildError(f"duplicate content pack id '{rec['id']}' (seed catalogue)")
            packs[rec["id"]] = rec

    # Referential integrity: every pack skill id must exist.
    known_skills = set(skills)
    for pack in packs.values():
        missing = [sid for sid in pack["skillIds"] if sid not in known_skills]
        if missing:
            raise BuildError(f"content pack '{pack['id']}' references unknown skills: {missing}")

    # CC-12: every pack's frameworkCode must name a framework family in the
    # authority graph, and a declared authorityVersionId must be one of the
    # owning authority's editions. A code the graph does not know would be
    # served but attributed to no authority — coverage no learner can be
    # shown, exactly the served-but-invisible defect GL-A4-3 closed for bands.
    _check_framework_attribution(packs)

    body = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": SNAPSHOT_GENERATED_AT,
        "districts": [districts[k] for k in sorted(districts)],
        "skills": [skills[k] for k in sorted(skills)],
        "contentPacks": [packs[k] for k in sorted(packs)],
    }
    # GL-A4-1: the curriculumVersion pin — a deterministic content hash of
    # the compiled graph. Same sources → same version; ANY content change →
    # a new version, so a pinned decision can always name the exact graph it
    # resolved against.
    digest = hashlib.sha256(
        json.dumps(body, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()
    body["curriculumVersion"] = f"cv-{digest[:16]}"
    return body


def render(snapshot: dict) -> str:
    return json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile the curriculum snapshot.")
    parser.add_argument(
        "--check",
        action="store_true",
        help="verify the committed snapshot matches the sources (exit 1 on drift)",
    )
    args = parser.parse_args(argv)

    rendered = render(compile_snapshot())

    if args.check:
        stale = False
        current = _SNAPSHOT_PATH.read_text(encoding="utf-8") if _SNAPSHOT_PATH.exists() else ""
        if current != rendered:
            print(
                "✗ skill_graphs.json is stale — run "
                "`python services/curriculum-svc/scripts/build_snapshot.py` and commit.",
                file=sys.stderr,
            )
            stale = True
        if _NCES_BUNDLED.read_bytes() != _NCES_SOURCE.read_bytes():
            print(
                "✗ bundled nces-directory.json.gz has drifted from "
                "packages/db/data/nces/nces-directory.json.gz — re-run the build.",
                file=sys.stderr,
            )
            stale = True
        # The bundled band table must match the @aivo/scoring artifact, or the
        # service would resolve bands against a different table than the one
        # the snapshot was compiled with.
        if _SCHEMES_BUNDLED.read_text(encoding="utf-8") != _SCHEMES_SOURCE.read_text(
            encoding="utf-8"
        ):
            print(
                "✗ bundled grade_band_schemes.json has drifted from "
                "packages/scoring/data/grade-band-schemes.json — re-run the build.",
                file=sys.stderr,
            )
            stale = True
        if stale:
            return 1
        print("✓ skill_graphs.json, the bundled band table and the NCES directory copy are up to date.")
        return 0

    _SNAPSHOT_PATH.write_text(rendered, encoding="utf-8")
    snap = json.loads(rendered)
    print(
        f"✓ wrote {_SNAPSHOT_PATH.relative_to(_REPO_ROOT)} — "
        f"{len(snap['districts'])} districts, {len(snap['skills'])} skills, "
        f"{len(snap['contentPacks'])} content packs."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
