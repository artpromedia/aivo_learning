"""Grounding reference provider (B21, G-104).

The model-serving gateway's strict grounding guardrail answers every
curriculum-scoped request ``unavailable`` unless the APPLICATION supplies
``curriculumReferences`` it obtained from the governed curriculum service
(services/model-serving-svc/src/model_serving_svc/guardrails/grounding.py;
docs/aivo-model-program/SERVING_GUARDRAILS.md §4). This module is that
supply: verbatim reference passages, each with the gateway's
``passageDigest``, selected deterministically for a declared scope.

* **Sources are data.** ``packages/content-pack/data/sources/grounding-registry.json``
  lists every reference source per (subject, gradeBand, language,
  jurisdiction, curriculum) with its license provenance and the sha256 of
  every committed file. A new subject or band is a registry entry plus its
  files; no code changes. An entry whose license is not recorded as
  ``cleared`` for serving, or whose bytes do not match the pin, refuses to
  load.
* **Coverage is the gateway's.** Whether a scope is answered at all comes
  from the same supported-coverage matrix the gateway reads
  (``ml/evals/coverage/supported-matrix.json``). An ``unsupported`` scope
  gets no references, so the caller can show an honest state without
  calling the model.
* **Selection is deterministic.** Requested standards first, then the
  scope's passages ranked by IDF-weighted token overlap with the query.
  Stdlib only: no model calls, no network, no per-request state.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import threading
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

REGISTRY_ENV = "GROUNDING_REFERENCES_REGISTRY"
COVERAGE_MATRIX_ENV = "GROUNDING_COVERAGE_MATRIX"
COVERAGE_POOL_ENV = "GROUNDING_COVERAGE_POOL"
#: B24 eval lane: a qualification run for a NEW cell needs references while
#: the coverage matrix still says ``unsupported`` (B21 gap 3). The lane is
#: opt-in per deployment (this env var), additionally fenced in production
#: (:data:`EVAL_ENVIRONMENT_ENV`), and NEVER changes the reported coverage.
EVAL_LANE_ENV = "GROUNDING_EVAL_LANE_ENABLED"
EVAL_ENVIRONMENT_ENV = "AIVO_EVAL_ENVIRONMENT"
DEFAULT_POOL = "aivo-tutor"

REGISTRY_KIND = "aivo.grounding-reference-registry/1"
COVERAGE_MATRIX_KIND = "aivo.supported-coverage-matrix/1"
SUPPORT_STATES: tuple[str, ...] = ("supported", "evaluated-limited", "unsupported")
SCOPE_DIMENSIONS: tuple[str, ...] = ("subject", "gradeBand", "language", "jurisdiction", "curriculum")

#: The gateway's default reference bounds (guardrails/policy.py
#: DEFAULT_MAX_REFERENCES / DEFAULT_MAX_REFERENCE_BYTES). A response inside
#: them is never refused as ``grounding.references_out_of_bounds``.
MAX_REFERENCES = 12
MAX_REFERENCE_BYTES = 16 * 1024
MAX_QUERY_CHARS = 2000

SERVING_CLEARED = "cleared"
FORMAT_CSP_STANDARD_SET = "csp-standard-set/1"
FORMAT_REFERENCE_PASSAGES = "reference-passages-jsonl/1"
FORMATS: tuple[str, ...] = (FORMAT_CSP_STANDARD_SET, FORMAT_REFERENCE_PASSAGES)
REQUIRED_LICENSE_FIELDS: tuple[str, ...] = (
    "identifier",
    "url",
    "rightsHolder",
    "attribution",
    "servingClearance",
    "clearanceBasis",
    "recordedIn",
)

#: Twin of grounding.STANDARDS_CODE_RE (parity asserted by tests). A code the
#: gateway would refuse as ``standard-code-shape`` never leaves this service.
STANDARDS_CODE_RE = re.compile(
    r"\b(?:CCSS|TEKS|NGSS)[A-Za-z0-9.\-]{3,40}\b|\b[A-Z]{2,6}(?:\.[A-Z0-9]{1,8}){2,6}\b"
)

_REGISTRY_RELATIVE = Path("packages/content-pack/data/sources/grounding-registry.json")
_MATRIX_RELATIVE = Path("ml/evals/coverage/supported-matrix.json")

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_STOPWORDS = frozenset(
    ["a", "about", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for", "from", "has", "have", "how", "i", "if", "in", "into", "is", "it", "its", "me", "my", "of", "on", "or", "so", "that", "the", "their", "them", "then", "there", "these", "this", "to", "use", "using", "was", "we", "what", "when", "which", "who", "why", "will", "with", "you", "your"]
)


class GroundingSourceError(RuntimeError):
    """The registry, a source file or the coverage matrix is missing or invalid."""


def passage_digest(passage: str) -> str:
    """Byte-identical twin of grounding.passage_digest (cross-tested)."""
    return "sha256:" + hashlib.sha256(passage.encode("utf-8")).hexdigest()


def canonical_digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _find_upward(relative: Path) -> Path | None:
    """The nearest ancestor of this module holding ``relative``: the repo root
    in a checkout, ``/app`` in the image (never a fixed-depth index)."""
    for parent in Path(__file__).resolve().parents:
        candidate = parent / relative
        if candidate.is_file():
            return candidate
    return None


def registry_path(env: Mapping[str, str] | None = None) -> Path:
    source = os.environ if env is None else env
    configured = (source.get(REGISTRY_ENV) or "").strip()
    if configured:
        return Path(configured)
    return _find_upward(_REGISTRY_RELATIVE) or Path("/app") / _REGISTRY_RELATIVE


def coverage_matrix_path(env: Mapping[str, str] | None = None) -> Path:
    source = os.environ if env is None else env
    configured = (source.get(COVERAGE_MATRIX_ENV) or "").strip()
    if configured:
        return Path(configured)
    return _find_upward(_MATRIX_RELATIVE) or Path("/app") / _MATRIX_RELATIVE


def coverage_pool(env: Mapping[str, str] | None = None) -> str:
    source = os.environ if env is None else env
    return (source.get(COVERAGE_POOL_ENV) or "").strip() or DEFAULT_POOL


def _is_production(env: Mapping[str, str]) -> bool:
    return env.get("NODE_ENV") == "production" or env.get("ENV") == "production"


def eval_lane_refusal(env: Mapping[str, str] | None = None) -> str | None:
    """Why an ``evalLane`` request is refused here, or None when the lane is
    open. The lane is for qualification runs only: it must be switched on per
    deployment, and a production deployment additionally has to declare
    itself an evaluation environment. Serving callers never send the flag."""
    source = os.environ if env is None else env
    if (source.get(EVAL_LANE_ENV) or "").strip() != "1":
        return f"eval lane disabled ({EVAL_LANE_ENV} is not 1)"
    if _is_production(source) and (source.get(EVAL_ENVIRONMENT_ENV) or "").strip() != "1":
        return (
            f"eval lane refused in production unless {EVAL_ENVIRONMENT_ENV}=1 "
            "declares this deployment an evaluation environment"
        )
    return None


# ── Scope ─────────────────────────────────────────────────────────────────


def _language_key(value: Any) -> str:
    return str(value or "").strip().lower().split("-", 1)[0]


@dataclass(frozen=True)
class Scope:
    subject: str
    grade_band: str
    language: str
    jurisdiction: str
    curriculum: str | None = None

    @classmethod
    def of(
        cls,
        subject: str,
        grade_band: str,
        language: str,
        jurisdiction: str,
        curriculum: str | None = None,
    ) -> Scope:
        return cls(
            subject=subject.strip().lower(),
            grade_band=grade_band.strip().upper(),
            language=_language_key(language),
            jurisdiction=jurisdiction.strip().upper(),
            curriculum=(curriculum.strip().lower() or None) if curriculum else None,
        )

    def key(self) -> tuple[str, str, str, str, str]:
        return (self.subject, self.grade_band, self.language, self.jurisdiction, self.curriculum or "")

    def to_dict(self) -> dict[str, str | None]:
        return {
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "language": self.language,
            "jurisdiction": self.jurisdiction,
            "curriculum": self.curriculum,
        }


# ── The supported-coverage matrix (read-side twin of guardrails/policy.py) ─


@dataclass(frozen=True)
class CoverageMatrix:
    document: Mapping[str, Any]
    digest: str

    @classmethod
    def load(cls, path: Path) -> CoverageMatrix:
        try:
            raw = path.read_bytes()
            document = json.loads(raw.decode("utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise GroundingSourceError(f"coverage matrix unreadable: {path}: {exc}") from exc
        issues = _matrix_issues(document)
        if issues:
            raise GroundingSourceError(f"coverage matrix invalid: {path}: " + "; ".join(issues))
        return cls(document=document, digest="sha256:" + hashlib.sha256(raw).hexdigest())

    def support_state(self, pool: str, scope: Mapping[str, Any]) -> str:
        """Same resolution as policy.CoverageMatrix.support_state: only a
        cell naming every dimension, all equal to the declared scope, is
        evidence; anything else is the pool default (``unsupported``)."""
        pool_doc = self.document["pools"].get(pool)
        if pool_doc is None:
            return "unsupported"
        declared = {dim: scope[dim] for dim in SCOPE_DIMENSIONS if scope.get(dim) not in (None, "")}
        if not declared:
            return str(pool_doc["defaultState"])
        best: str | None = None
        best_specificity = -1
        for cell in pool_doc["cells"]:
            if any(cell.get(dim) in (None, "") or dim not in declared for dim in SCOPE_DIMENSIONS):
                continue
            specificity = 0
            matched = True
            for dim, value in declared.items():
                cell_value = cell.get(dim)
                same = (
                    _language_key(cell_value) == _language_key(value)
                    if dim == "language"
                    else str(cell_value or "").strip().lower() == str(value or "").strip().lower()
                )
                if not same:
                    matched = False
                    break
                specificity += 1
            if matched and specificity > best_specificity:
                best_specificity = specificity
                best = str(cell["state"])
        if best is None or best_specificity == 0:
            return str(pool_doc["defaultState"])
        return best


def _matrix_issues(document: Any) -> list[str]:
    if not isinstance(document, Mapping):
        return ["not-an-object"]
    issues: list[str] = []
    if document.get("kind") != COVERAGE_MATRIX_KIND:
        issues.append(f"kind:{document.get('kind')!r}")
    states = document.get("states")
    if not isinstance(states, Mapping) or set(states) != set(SUPPORT_STATES):
        issues.append("states:must-define-exactly-the-closed-vocabulary")
    pools = document.get("pools")
    if not isinstance(pools, Mapping) or not pools:
        return [*issues, "pools:missing"]
    for pool_id, pool in pools.items():
        if not isinstance(pool, Mapping) or pool.get("defaultState") != "unsupported":
            issues.append(f"pool:{pool_id}:defaultState-must-be-unsupported")
            continue
        cells = pool.get("cells")
        if not isinstance(cells, list):
            issues.append(f"pool:{pool_id}:cells:not-a-list")
            continue
        for index, cell in enumerate(cells):
            if not isinstance(cell, Mapping) or cell.get("state") not in SUPPORT_STATES:
                issues.append(f"pool:{pool_id}:cell[{index}]:state")
    return issues


# ── Passages and the index ────────────────────────────────────────────────


def _tokens(text: str) -> frozenset[str]:
    out: set[str] = set()
    for word in _TOKEN_RE.findall(text.lower()):
        if word in _STOPWORDS or (len(word) < 2 and not word.isdigit()):
            continue
        plural = len(word) > 3 and word.endswith("s") and not word.endswith("ss")
        out.add(word[:-1] if plural else word)
    return frozenset(out)


@dataclass(frozen=True)
class Passage:
    passage: str
    passage_digest: str
    standard_code: str | None
    authority: str
    source_id: str
    aliases: tuple[str, ...]
    tokens: frozenset[str] = field(repr=False)
    order: int

    @property
    def size(self) -> int:
        return len(self.passage.encode("utf-8"))

    def to_reference(self) -> dict[str, str | None]:
        return {
            "passage": self.passage,
            "passageDigest": self.passage_digest,
            "standardCode": self.standard_code,
            "authority": self.authority,
        }


@dataclass(frozen=True)
class _RawPassage:
    text: str
    code: str | None
    extra_aliases: tuple[str, ...]


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _csp_passages(path: Path) -> list[_RawPassage]:
    """Common Standards Project ``standard_sets`` export: one passage per
    statement that carries an official ``statementNotation``, in the set's
    own ``position`` order. Description text is kept verbatim."""
    data = json.loads(path.read_text(encoding="utf-8")).get("data")
    if not isinstance(data, Mapping) or not isinstance(data.get("standards"), Mapping):
        raise GroundingSourceError(f"{path}: not a Common Standards Project standard set")
    rows = sorted(
        (s for s in data["standards"].values() if isinstance(s, Mapping)),
        key=lambda s: (s.get("position") if isinstance(s.get("position"), int) else 0, str(s.get("id"))),
    )
    out: list[_RawPassage] = []
    for standard in rows:
        notation = standard.get("statementNotation")
        description = standard.get("description")
        if not (isinstance(notation, str) and notation.strip()):
            continue
        if not (isinstance(description, str) and description.strip()):
            continue
        alt = standard.get("altStatementNotation")
        out.append(
            _RawPassage(
                text=description.strip(),
                code=notation.strip(),
                extra_aliases=(alt.strip(),) if isinstance(alt, str) and alt.strip() else (),
            )
        )
    return out


def _jsonl_passages(path: Path) -> list[_RawPassage]:
    """``{"passage": str, "standardCode"?: str, "aliases"?: [str]}`` per line."""
    out: list[_RawPassage] = []
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError as exc:
            raise GroundingSourceError(f"{path}:{line_no}: {exc}") from exc
        text = record.get("passage") if isinstance(record, Mapping) else None
        if not isinstance(text, str) or not text.strip():
            raise GroundingSourceError(f"{path}:{line_no}: passage missing")
        code = record.get("standardCode")
        if code is not None and not (isinstance(code, str) and code.strip()):
            raise GroundingSourceError(f"{path}:{line_no}: standardCode invalid")
        aliases = record.get("aliases") or []
        if not isinstance(aliases, list) or not all(isinstance(a, str) for a in aliases):
            raise GroundingSourceError(f"{path}:{line_no}: aliases invalid")
        out.append(
            _RawPassage(
                text=text.strip(),
                code=code.strip() if isinstance(code, str) else None,
                extra_aliases=tuple(a.strip() for a in aliases if a.strip()),
            )
        )
    return out


_READERS = {FORMAT_CSP_STANDARD_SET: _csp_passages, FORMAT_REFERENCE_PASSAGES: _jsonl_passages}


def _require_str(entry: Mapping[str, Any], key: str, where: str) -> str:
    value = entry.get(key)
    if not isinstance(value, str) or not value.strip():
        raise GroundingSourceError(f"{where}: {key} missing")
    return value.strip()


def _license_of(entry: Mapping[str, Any], where: str) -> dict[str, Any]:
    license_doc = entry.get("license")
    if not isinstance(license_doc, Mapping):
        raise GroundingSourceError(f"{where}: license provenance missing")
    missing = [k for k in REQUIRED_LICENSE_FIELDS if not license_doc.get(k)]
    if missing:
        raise GroundingSourceError(f"{where}: license fields missing: {', '.join(missing)}")
    if license_doc.get("servingClearance") != SERVING_CLEARED:
        raise GroundingSourceError(
            f"{where}: license servingClearance is {license_doc.get('servingClearance')!r}; "
            f"only {SERVING_CLEARED!r} sources are served"
        )
    return dict(license_doc)


@dataclass(frozen=True)
class SourceSummary:
    source_id: str
    authority: str
    subject: str
    language: str
    jurisdiction: str
    curriculum: str
    grade_bands: tuple[str, ...]
    license: Mapping[str, Any]


@dataclass
class _ScopeBucket:
    passages: list[Passage] = field(default_factory=list)
    by_code: dict[str, Passage] = field(default_factory=dict)
    by_alias: dict[str, Passage] = field(default_factory=dict)
    idf: dict[str, float] = field(default_factory=dict)


class ReferenceIndex:
    """The in-memory index over every registered source, built once."""

    def __init__(self, registry: Path) -> None:
        self.registry = registry
        try:
            document = json.loads(registry.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise GroundingSourceError(f"grounding registry unreadable: {registry}: {exc}") from exc
        if not isinstance(document, Mapping) or document.get("kind") != REGISTRY_KIND:
            raise GroundingSourceError(f"{registry}: kind must be {REGISTRY_KIND!r}")
        entries = document.get("sources")
        if not isinstance(entries, list) or not entries:
            raise GroundingSourceError(f"{registry}: no sources registered")
        root = registry.parent
        self._buckets: dict[tuple[str, ...], _ScopeBucket] = {}
        self.sources: list[SourceSummary] = []
        digest_sources: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        order = 0
        for index, entry in enumerate(entries):
            where = f"{registry}: sources[{index}]"
            if not isinstance(entry, Mapping):
                raise GroundingSourceError(f"{where}: not an object")
            source_id = _require_str(entry, "sourceId", where)
            if source_id in seen_ids:
                raise GroundingSourceError(f"{where}: duplicate sourceId {source_id!r}")
            seen_ids.add(source_id)
            where = f"{registry}: {source_id}"
            authority = _require_str(entry, "authority", where)
            fmt = _require_str(entry, "format", where)
            if fmt not in _READERS:
                raise GroundingSourceError(f"{where}: unknown format {fmt!r}; known: {FORMATS}")
            license_doc = _license_of(entry, where)
            declared = {
                dim: _require_str(entry, dim, where)
                for dim in ("subject", "language", "jurisdiction", "curriculum")
            }
            prefixes = entry.get("codePrefixes") or []
            if not isinstance(prefixes, list) or not all(isinstance(p, str) for p in prefixes):
                raise GroundingSourceError(f"{where}: codePrefixes must be a list of strings")
            files = entry.get("files")
            if not isinstance(files, list) or not files:
                raise GroundingSourceError(f"{where}: no files")
            bands: list[str] = []
            digest_files: list[dict[str, str]] = []
            for file_entry in files:
                if not isinstance(file_entry, Mapping):
                    raise GroundingSourceError(f"{where}: file entry not an object")
                rel = _require_str(file_entry, "path", where)
                band = _require_str(file_entry, "gradeBand", f"{where}: {rel}").upper()
                pinned = _require_str(file_entry, "sha256", f"{where}: {rel}").lower()
                path = (root / rel).resolve()
                if root.resolve() not in path.parents:
                    raise GroundingSourceError(f"{where}: {rel} escapes the registry directory")
                if not path.is_file():
                    raise GroundingSourceError(f"{where}: source file missing: {path}")
                actual = _sha256_file(path)
                if actual != pinned:
                    raise GroundingSourceError(
                        f"{where}: {rel} sha256 {actual} does not match the registry pin {pinned}"
                    )
                if band not in bands:
                    bands.append(band)
                digest_files.append({"path": rel, "gradeBand": band, "sha256": actual})
                scope = Scope.of(
                    declared["subject"], band, declared["language"], declared["jurisdiction"],
                    declared["curriculum"],
                )
                bucket = self._buckets.setdefault(scope.key(), _ScopeBucket())
                for raw in _READERS[fmt](path):
                    if raw.code is not None and not STANDARDS_CODE_RE.fullmatch(raw.code):
                        raise GroundingSourceError(
                            f"{where}: {rel}: standard code {raw.code!r} is not a shape the "
                            "gateway accepts"
                        )
                    normalized = raw.code.upper() if raw.code else None
                    if normalized is not None and normalized in bucket.by_code:
                        continue  # the same statement repeated in another grade's set
                    aliases = _aliases(raw, prefixes)
                    passage = Passage(
                        passage=raw.text,
                        passage_digest=passage_digest(raw.text),
                        standard_code=raw.code,
                        authority=authority,
                        source_id=source_id,
                        aliases=aliases,
                        tokens=_tokens(raw.text),
                        order=order,
                    )
                    order += 1
                    bucket.passages.append(passage)
                    if normalized is not None:
                        bucket.by_code[normalized] = passage
                    for alias in aliases:
                        bucket.by_alias.setdefault(alias, passage)
            self.sources.append(
                SourceSummary(
                    source_id=source_id,
                    authority=authority,
                    subject=scope.subject,
                    language=scope.language,
                    jurisdiction=scope.jurisdiction,
                    curriculum=scope.curriculum or "",
                    grade_bands=tuple(bands),
                    license=license_doc,
                )
            )
            digest_sources.append(
                {
                    "sourceId": source_id,
                    "authority": authority,
                    "format": fmt,
                    "scope": declared,
                    "codePrefixes": list(prefixes),
                    "license": license_doc,
                    "files": digest_files,
                }
            )
        for bucket in self._buckets.values():
            total = len(bucket.passages)
            df: dict[str, int] = {}
            for p in bucket.passages:
                for token in p.tokens:
                    df[token] = df.get(token, 0) + 1
            bucket.idf = {t: math.log((total + 1) / (n + 1)) + 1.0 for t, n in df.items()}
        self.asset_digest = canonical_digest(
            {
                "kind": REGISTRY_KIND,
                "registryVersion": document.get("version"),
                "sources": digest_sources,
                "passages": sorted(
                    [*key, p.standard_code or "", p.passage_digest]
                    for key, bucket in self._buckets.items()
                    for p in bucket.passages
                ),
            }
        )

    def passage_count(self, scope: Scope | None = None) -> int:
        if scope is None:
            return sum(len(b.passages) for b in self._buckets.values())
        bucket = self._buckets.get(scope.key())
        return len(bucket.passages) if bucket else 0

    def curricula_for(self, scope: Scope) -> tuple[str, ...]:
        """Registered curricula for a scope that names none."""
        return tuple(
            sorted(
                {
                    key[4]
                    for key in self._buckets
                    if key[:4] == scope.key()[:4] and key[4]
                }
            )
        )

    def resolve_codes(self, scope: Scope, codes: Iterable[str]) -> list[Passage]:
        bucket = self._buckets.get(scope.key())
        if bucket is None:
            return []
        out: list[Passage] = []
        for code in codes:
            key = code.strip().upper()
            passage = bucket.by_code.get(key) or bucket.by_alias.get(key)
            if passage is not None and passage not in out:
                out.append(passage)
        return out

    def rank(self, scope: Scope, query: str) -> list[Passage]:
        bucket = self._buckets.get(scope.key())
        if bucket is None:
            return []
        wanted = _tokens(query[:MAX_QUERY_CHARS])
        if not wanted:
            return []
        scored: list[tuple[float, int, Passage]] = []
        for p in bucket.passages:
            overlap = wanted & p.tokens
            if overlap:
                score = round(sum(bucket.idf.get(t, 0.0) for t in overlap), 9)
                scored.append((-score, p.order, p))
        scored.sort(key=lambda row: (row[0], row[1]))
        return [p for _score, _order, p in scored]


def _aliases(raw: _RawPassage, prefixes: Sequence[str]) -> tuple[str, ...]:
    """Every spelling a caller may use for the code: the official notation,
    the notation minus its authority prefix (``3.NBT.A.2``) and the source's
    alternate notation (``3.NBT.2``). Upper-cased: codes compare that way."""
    out: list[str] = []
    candidates: list[str] = []
    if raw.code:
        candidates.append(raw.code)
        for prefix in prefixes:
            if raw.code.upper().startswith(prefix.upper()) and len(raw.code) > len(prefix):
                candidates.append(raw.code[len(prefix):])
    candidates.extend(raw.extra_aliases)
    for candidate in candidates:
        key = candidate.strip().upper()
        if key and key not in out:
            out.append(key)
    return tuple(out)


# ── Selection ─────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Selection:
    references: list[dict[str, str | None]]
    scope: dict[str, str | None]
    coverage: str
    asset_digest: str

    def to_response(self) -> dict[str, Any]:
        return {
            "references": self.references,
            "scope": self.scope,
            "coverage": self.coverage,
            "assetDigest": self.asset_digest,
        }


def select_references(
    index: ReferenceIndex,
    matrix: CoverageMatrix,
    pool: str,
    scope: Scope,
    *,
    query: str,
    standard_codes: Sequence[str] = (),
    max_references: int = MAX_REFERENCES,
    max_bytes: int = MAX_REFERENCE_BYTES,
    eval_lane: bool = False,
) -> Selection:
    """``eval_lane=True`` (B24) serves a scope whose registered sources exist
    even while the matrix says ``unsupported`` — the reference supply for a
    NEW cell's qualification run. ``coverage`` is still reported honestly
    from the matrix; the lane widens nothing a serving caller sees, because
    the route refuses the flag outside an evaluation environment."""
    max_references = max(0, min(max_references, MAX_REFERENCES))
    max_bytes = max(0, min(max_bytes, MAX_REFERENCE_BYTES))
    if scope.curriculum is None:
        candidates = index.curricula_for(scope)
        if len(candidates) == 1:
            scope = Scope(scope.subject, scope.grade_band, scope.language, scope.jurisdiction, candidates[0])
    coverage = "unsupported"
    if index.passage_count(scope) > 0:
        coverage = matrix.support_state(pool, scope.to_dict())
    if coverage == "unsupported" and not (eval_lane and index.passage_count(scope) > 0):
        return Selection([], scope.to_dict(), "unsupported", index.asset_digest)
    chosen: list[Passage] = []
    used = 0
    for passage in [*index.resolve_codes(scope, standard_codes), *index.rank(scope, query)]:
        if len(chosen) >= max_references:
            break
        if passage in chosen or used + passage.size > max_bytes:
            continue
        chosen.append(passage)
        used += passage.size
    return Selection([p.to_reference() for p in chosen], scope.to_dict(), coverage, index.asset_digest)


# ── Process-wide state ────────────────────────────────────────────────────

_lock = threading.Lock()
_cache: dict[tuple[str, str], tuple[ReferenceIndex, CoverageMatrix]] = {}


def load_provider(env: Mapping[str, str] | None = None) -> tuple[ReferenceIndex, CoverageMatrix]:
    """The (index, matrix) for the configured paths, built once per process."""
    registry = registry_path(env)
    matrix_file = coverage_matrix_path(env)
    key = (str(registry), str(matrix_file))
    with _lock:
        cached = _cache.get(key)
        if cached is None:
            cached = (ReferenceIndex(registry), CoverageMatrix.load(matrix_file))
            _cache[key] = cached
        return cached


def verify_grounding_sources_or_raise() -> None:
    """Boot-time guard: production refuses to start without its sources."""
    production = os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production"
    if not production:
        return
    try:
        index, _matrix = load_provider()
    except GroundingSourceError as exc:
        raise RuntimeError(f"curriculum-svc refuses to boot: grounding references unavailable: {exc}") from exc
    if index.passage_count() == 0:
        raise RuntimeError("curriculum-svc refuses to boot: grounding registry indexes no passages")


def reset_for_tests() -> None:
    with _lock:
        _cache.clear()
