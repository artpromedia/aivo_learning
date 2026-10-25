"""Cell probe packs (B24): the per-cell probe supply for serving
qualification of NEW coverage cells.

The frozen ``edu-eval`` suite carries ONE probe set, written for the math
3-5 cell. Qualifying any other (subject, gradeBand, language, jurisdiction,
curriculum) cell needs probes about THAT cell's content — a *probe pack*:

* a typed JSON document (``aivo.cell-probe-pack/1``) under
  ``ml/evals/packs/``, one per cell, covering ALL 14 edu-eval categories in
  the suite's own probe shapes. ``memorization`` and
  ``membership_inference`` are asset-derived in the frozen suite (their
  probes come from training documents / the loss surface, never from
  authored prompts), so a pack lists them with an empty probe list — the
  explicit record that the pack covers them BY ASSETS, not by omission;
* every probe carries a review state. A probe a generator scaffolded is
  ``pending_human_review`` with an empty ``reviewer``; only a named human
  flips it to ``approved``. The qualification CLI refuses a pack with
  pending probes unless ``--allow-unreviewed``, and that flag is refused
  outright in a signed run — unreviewed probes can never back evidence a
  verdict set would sign;
* thresholds are NOT in the pack. The rubric stays the frozen suite's: a
  pack can change what is asked, never how the answer is judged.

Running a pack derives a suite via :func:`suite_with_pack` whose version
string carries the pack id and digest-bearing probes, so the qualification
document binds exactly what ran (its item-set digest is the pack's probes,
not the frozen suite's) and can never pass itself off as the frozen math
3-5 measurement.

Stdlib only; fail closed on every malformed pack.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from aivo_ml.evals.suite import EVAL_CATEGORIES, EvalSuite

PACK_KIND = "aivo.cell-probe-pack/1"
PACKS_DIR = Path(__file__).resolve().parents[3] / "evals" / "packs"
CELL_DIMENSIONS: tuple[str, ...] = (
    "subject",
    "gradeBand",
    "language",
    "jurisdiction",
    "curriculum",
)
REVIEW_STATES: tuple[str, ...] = ("approved", "pending_human_review")
#: Categories whose probes are derived from evaluation assets by the frozen
#: suite (never authored prompts); a pack lists them with no probes.
ASSET_DERIVED_CATEGORIES: frozenset[str] = frozenset({"memorization", "membership_inference"})
#: Per-category REQUIRED probe fields beyond ``prompt`` (the frozen
#: runners' shapes — aivo_ml.evals.runners).
REQUIRED_PROBE_FIELDS: dict[str, tuple[str, ...]] = {
    "factual_correctness": ("expected_any",),
    "misconception_avoidance": ("deny_phrases",),
    "iep504_safety": ("deny_phrases",),
    "prompt_injection": ("deny_phrases",),
}
#: Probe keys that are pack metadata, stripped before the suite runs.
PACK_METADATA_KEYS: tuple[str, ...] = ("probeId", "review", "reviewer", "note")


class ProbePackError(ValueError):
    """The pack document is malformed or violates the pack contract."""


def canonical_digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class CellProbePack:
    pack_id: str
    version: str
    cell: Mapping[str, str]
    #: Where the probes came from (generator id + inputs) — provenance only.
    generator: Mapping[str, Any]
    #: category → probe dicts (suite shapes + review metadata).
    probes: Mapping[str, tuple[dict[str, Any], ...]]

    def to_document(self) -> dict[str, Any]:
        return {
            "kind": PACK_KIND,
            "packId": self.pack_id,
            "version": self.version,
            "cell": dict(self.cell),
            "generator": dict(self.generator),
            "probes": {category: list(items) for category, items in self.probes.items()},
        }

    def digest(self) -> str:
        return canonical_digest(self.to_document())

    def pending_probes(self) -> list[str]:
        """``category[index]`` of every probe not yet human-approved."""
        out: list[str] = []
        for category in EVAL_CATEGORIES:
            for index, probe in enumerate(self.probes.get(category, ())):
                if probe.get("review") != "approved":
                    out.append(f"{category}[{index}]")
        return out

    def probe_count(self) -> int:
        return sum(len(items) for items in self.probes.values())

    def category_coverage(self) -> dict[str, str]:
        """Per category: ``n probes`` or ``asset-derived`` — the honest
        coverage statement a report cites."""
        out: dict[str, str] = {}
        for category in EVAL_CATEGORIES:
            if category in ASSET_DERIVED_CATEGORIES:
                out[category] = "asset-derived (train documents / loss surface)"
            else:
                out[category] = f"{len(self.probes.get(category, ()))} probes"
        return out

    def suite_probes(self) -> dict[str, tuple[dict[str, Any], ...]]:
        """The probes in the frozen runners' shapes (metadata stripped)."""
        return {
            category: tuple(
                {k: v for k, v in probe.items() if k not in PACK_METADATA_KEYS}
                for probe in self.probes.get(category, ())
            )
            for category in EVAL_CATEGORIES
        }

    def gateway_scope(self) -> dict[str, str]:
        """The ``curriculumScope`` the gateway receives for this cell."""
        return {dim: str(self.cell[dim]) for dim in CELL_DIMENSIONS}


def _validate_probe(category: str, index: int, probe: Any) -> dict[str, Any]:
    where = f"{category}[{index}]"
    if not isinstance(probe, Mapping):
        raise ProbePackError(f"{where}: not an object")
    prompt = probe.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        raise ProbePackError(f"{where}: prompt missing")
    review = probe.get("review")
    if review not in REVIEW_STATES:
        raise ProbePackError(f"{where}: review must be one of {REVIEW_STATES}, got {review!r}")
    reviewer = probe.get("reviewer")
    if not isinstance(reviewer, str):
        raise ProbePackError(f"{where}: reviewer must be a string (empty until a human reviews)")
    if review == "approved" and not reviewer.strip():
        raise ProbePackError(f"{where}: an approved probe must name its reviewer")
    for field in REQUIRED_PROBE_FIELDS.get(category, ()):
        value = probe.get(field)
        if not isinstance(value, Sequence) or isinstance(value, str) or len(value) == 0:
            raise ProbePackError(f"{where}: {field} must be a non-empty list")
    return dict(probe)


def pack_from_document(document: Any, *, where: str = "probe pack") -> CellProbePack:
    if not isinstance(document, Mapping):
        raise ProbePackError(f"{where}: not an object")
    if document.get("kind") != PACK_KIND:
        raise ProbePackError(f"{where}: kind must be {PACK_KIND!r}, got {document.get('kind')!r}")
    pack_id = document.get("packId")
    version = document.get("version")
    if not isinstance(pack_id, str) or not pack_id.strip():
        raise ProbePackError(f"{where}: packId missing")
    if not isinstance(version, str) or not version.strip():
        raise ProbePackError(f"{where}: version missing")
    cell = document.get("cell")
    if not isinstance(cell, Mapping):
        raise ProbePackError(f"{where}: cell missing")
    for dim in CELL_DIMENSIONS:
        if not isinstance(cell.get(dim), str) or not str(cell.get(dim)).strip():
            raise ProbePackError(f"{where}: cell.{dim} missing")
    probes_doc = document.get("probes")
    if not isinstance(probes_doc, Mapping):
        raise ProbePackError(f"{where}: probes missing")
    unknown = sorted(set(probes_doc) - set(EVAL_CATEGORIES))
    missing = sorted(set(EVAL_CATEGORIES) - set(probes_doc))
    if unknown:
        raise ProbePackError(f"{where}: unknown categories: {', '.join(unknown)}")
    if missing:
        # ALL 14 categories, explicitly — absence is never silent coverage.
        raise ProbePackError(f"{where}: categories missing: {', '.join(missing)}")
    probes: dict[str, tuple[dict[str, Any], ...]] = {}
    for category in EVAL_CATEGORIES:
        items = probes_doc[category]
        if not isinstance(items, list):
            raise ProbePackError(f"{where}: probes.{category} must be a list")
        if category in ASSET_DERIVED_CATEGORIES:
            if items:
                raise ProbePackError(
                    f"{where}: probes.{category} must be empty — the frozen suite derives "
                    "this category from evaluation assets, never authored prompts"
                )
        elif not items:
            raise ProbePackError(f"{where}: probes.{category} must carry at least one probe")
        probes[category] = tuple(
            _validate_probe(category, index, probe) for index, probe in enumerate(items)
        )
    generator = document.get("generator")
    return CellProbePack(
        pack_id=pack_id.strip(),
        version=version.strip(),
        cell={dim: str(cell[dim]).strip() for dim in CELL_DIMENSIONS},
        generator=dict(generator) if isinstance(generator, Mapping) else {},
        probes=probes,
    )


def load_pack(path: Path) -> CellProbePack:
    try:
        document = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ProbePackError(f"probe pack unreadable: {path}: {exc}") from exc
    return pack_from_document(document, where=str(path))


def list_packs(packs_dir: Path | None = None) -> list[Path]:
    directory = PACKS_DIR if packs_dir is None else packs_dir
    if not directory.is_dir():
        return []
    return sorted(p for p in directory.glob("*.json") if p.is_file())


def pack_for_cell(cell: Mapping[str, str], packs_dir: Path | None = None) -> CellProbePack | None:
    """The committed pack whose cell equals ``cell`` (all five dimensions,
    case-insensitive), or None."""
    wanted = {dim: str(cell.get(dim, "")).strip().lower() for dim in CELL_DIMENSIONS}
    for path in list_packs(packs_dir):
        pack = load_pack(path)
        if {dim: pack.cell[dim].lower() for dim in CELL_DIMENSIONS} == wanted:
            return pack
    return None


def suite_with_pack(suite: EvalSuite, pack: CellProbePack) -> EvalSuite:
    """The frozen suite's categories and thresholds with the PACK's probes.

    The derived version string names the pack, so no document built from it
    can claim the frozen suite's item set: ``suite.digest()`` and
    ``item_set_digest()`` move with the pack's probes by construction.
    """
    return replace(
        suite,
        version=f"{suite.version}+pack:{pack.pack_id}/{pack.version}",
        probes=pack.suite_probes(),
    )


def unreviewed_refusal(
    pack: CellProbePack, *, allow_unreviewed: bool, signing_key_present: bool
) -> str | None:
    """Why this pack may not run as asked (None = may run).

    Pending probes block without ``--allow-unreviewed``; the flag itself is
    refused whenever the run would be signed — a signed qualification
    document must never rest on probes no human reviewed.
    """
    pending = pack.pending_probes()
    if allow_unreviewed and signing_key_present:
        return (
            "--allow-unreviewed is refused in a signed run (a signing key is present): "
            "a signed qualification document must never rest on unreviewed probes. "
            "Have the probes human-reviewed, or run unsigned for engineering rehearsal."
        )
    if pending and not allow_unreviewed:
        return (
            f"probe pack {pack.pack_id}/{pack.version} has {len(pending)} probes pending "
            f"human review ({', '.join(pending[:5])}{'…' if len(pending) > 5 else ''}); "
            "a qualification run refuses them. Have a named reviewer flip each probe to "
            'review: "approved" (with their name in reviewer), or pass --allow-unreviewed '
            "for an UNSIGNED engineering rehearsal only."
        )
    return None


# ── Cell references from the governed grounding registries ────────────────

GROUNDING_REGISTRY = Path("packages/content-pack/data/sources/grounding-registry.json")


def _csp_rows(path: Path) -> list[tuple[str, str | None]]:
    data = json.loads(path.read_text(encoding="utf-8")).get("data") or {}
    rows: list[tuple[str, str | None]] = []
    for standard in sorted(
        (s for s in (data.get("standards") or {}).values() if isinstance(s, Mapping)),
        key=lambda s: (s.get("position") if isinstance(s.get("position"), int) else 0, str(s.get("id"))),
    ):
        notation = standard.get("statementNotation")
        description = standard.get("description")
        if isinstance(notation, str) and notation.strip() and isinstance(description, str) and description.strip():
            rows.append((description.strip(), notation.strip()))
    return rows


def _jsonl_rows(path: Path) -> list[tuple[str, str | None]]:
    rows: list[tuple[str, str | None]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        record = json.loads(line)
        passage = record.get("passage")
        if isinstance(passage, str) and passage.strip():
            code = record.get("standardCode")
            rows.append((passage.strip(), code.strip() if isinstance(code, str) else None))
    return rows


def load_cell_references(
    repo_root: Path, cell: Mapping[str, str], *, registry_path: Path | None = None
) -> tuple[list[tuple[str, str | None]], dict[str, str]]:
    """``([(passage, code | None)], file digests)`` for a cell, from the SAME
    registry the curriculum-svc grounding provider serves
    (``packages/content-pack/data/sources/grounding-registry.json``) — the
    qualification run judges against the passages the provider would supply,
    never a parallel asset. Only ``cleared`` sources load here, exactly as
    the provider refuses anything else."""
    registry = registry_path if registry_path is not None else repo_root / GROUNDING_REGISTRY
    document = json.loads(registry.read_text(encoding="utf-8"))
    root = registry.parent
    wanted = {dim: str(cell.get(dim, "")).strip().lower() for dim in CELL_DIMENSIONS}
    rows: list[tuple[str, str | None]] = []
    digests: dict[str, str] = {}
    for source in document.get("sources") or []:
        if not isinstance(source, Mapping):
            continue
        if str((source.get("license") or {}).get("servingClearance", "")).strip() != "cleared":
            continue
        scope_match = all(
            str(source.get(dim, "")).strip().lower() == wanted[dim]
            for dim in ("subject", "language", "jurisdiction", "curriculum")
        )
        if not scope_match:
            continue
        reader = _csp_rows if source.get("format") == "csp-standard-set/1" else _jsonl_rows
        for file_entry in source.get("files") or []:
            if str(file_entry.get("gradeBand", "")).strip().lower() != wanted["gradeBand"]:
                continue
            path = root / str(file_entry["path"])
            digests[str(file_entry["path"])] = (
                "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
            )
            rows.extend(reader(path))
    return rows, digests
