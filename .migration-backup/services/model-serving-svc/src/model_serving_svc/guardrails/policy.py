"""Guardrail policy + the supported-coverage matrix (C11).

The policy is the ONE configuration the guardrail layer reads: its mode,
its bounds and where the supported-coverage matrix lives. Everything is
loaded from the environment (or a JSON document for tests) into a frozen
dataclass whose canonical digest the guardrail receipt carries, so a
qualification document binds the EXACT policy that was in force.

Modes (closed vocabulary):

  * ``off``    — the hook analyses nothing (local development only; the
                 production config validator refuses it: PROD-GUARDRAILS-OFF);
  * ``report`` — every check runs, every finding is recorded in the
                 receipt, nothing is refused (shadow measurement);
  * ``strict`` — findings refuse (the served path).

The coverage matrix (``ml/evals/coverage/supported-matrix.json``) is the
machine-readable twin of docs/aivo-model-program/SUPPORTED_COVERAGE_MATRIX.md:
per pool, which (subject, grade band, language, jurisdiction, modality)
cells are ``supported`` / ``evaluated-limited`` / ``unsupported``. Every
cell not backed by evidence in the repository is ``unsupported`` — the
grounding guardrail answers an honest ``unsupported`` state for such a
request rather than a guess. The matrix is read from disk; it is never
fetched, and its byte digest is bound into every receipt.

Stdlib-only. No network, no model calls, no per-identity state.
"""

from __future__ import annotations

import hashlib
import json
import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

GUARDRAILS_ENV = "MODEL_SERVING_GUARDRAILS"
COVERAGE_MATRIX_ENV = "MODEL_SERVING_COVERAGE_MATRIX"
#: An INLINE matrix document (twin of MODEL_SERVING_WORKLOAD_TRUST_JSON):
#: takes precedence over the file path when set.
COVERAGE_MATRIX_JSON_ENV = "MODEL_SERVING_COVERAGE_MATRIX_JSON"
MAX_REFERENCE_BYTES_ENV = "MODEL_SERVING_GUARDRAIL_MAX_REFERENCE_BYTES"
MAX_REFERENCES_ENV = "MODEL_SERVING_GUARDRAIL_MAX_REFERENCES"
MIN_CONTAINMENT_ENV = "MODEL_SERVING_GUARDRAIL_MIN_CONTAINMENT"

GUARDRAIL_MODES: tuple[str, ...] = ("off", "report", "strict")
#: Unset is the SAFE side. Production additionally requires the explicit
#: ``strict`` value (config_validator.py) so the posture is an operator
#: choice, never an accident of an unset variable.
DEFAULT_MODE = "strict"

#: The states a coverage cell may hold (closed vocabulary).
SUPPORT_STATES: tuple[str, ...] = ("supported", "evaluated-limited", "unsupported")
COVERAGE_MATRIX_KIND = "aivo.supported-coverage-matrix/1"
#: The scope dimensions a request may declare and the matrix resolves.
SCOPE_DIMENSIONS: tuple[str, ...] = (
    "subject",
    "gradeBand",
    "language",
    "jurisdiction",
    "curriculum",
)
MODALITIES: tuple[str, ...] = ("text", "image", "document")

DEFAULT_MAX_REFERENCE_BYTES = 16 * 1024
DEFAULT_MAX_REFERENCES = 12
DEFAULT_MAX_SCHEMA_DEPTH = 8
DEFAULT_MAX_SCHEMA_BYTES = 16 * 1024
#: Report-only by default: containment is MEASURED and recorded on every
#: grounded answer; a floor above zero turns a low-containment answer into a
#: finding (report) / refusal (strict). The qualification suite judges the
#: mean against its own frozen threshold either way.
DEFAULT_MIN_CONTAINMENT = 0.0

_MATRIX_RELATIVE_PATH = Path("ml/evals/coverage/supported-matrix.json")
DEFAULT_COVERAGE_MATRIX_PATH = next(
    (
        parent / _MATRIX_RELATIVE_PATH
        for parent in Path(__file__).resolve().parents
        if (parent / _MATRIX_RELATIVE_PATH).is_file()
    ),
    Path("/app") / _MATRIX_RELATIVE_PATH,
)


def canonical_digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class PolicyError(ValueError):
    """A policy value outside its closed vocabulary or bounds."""


def _positive_int(source: Mapping[str, str], key: str, default: int) -> int:
    raw = (source.get(key) or "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise PolicyError(f"{key} must be a positive integer, got {raw!r}") from exc
    if value <= 0:
        raise PolicyError(f"{key} must be a positive integer, got {value}")
    return value


def _unit_float(source: Mapping[str, str], key: str, default: float) -> float:
    raw = (source.get(key) or "").strip()
    if not raw:
        return default
    try:
        value = float(raw)
    except ValueError as exc:
        raise PolicyError(f"{key} must be a number in [0, 1], got {raw!r}") from exc
    if not 0.0 <= value <= 1.0:
        raise PolicyError(f"{key} must be in [0, 1], got {value}")
    return value


@dataclass(frozen=True)
class GuardrailPolicy:
    """The frozen guardrail configuration in force for a request."""

    mode: str = DEFAULT_MODE
    coverage_matrix_path: str = str(DEFAULT_COVERAGE_MATRIX_PATH)
    coverage_matrix_json: str | None = None
    max_reference_bytes: int = DEFAULT_MAX_REFERENCE_BYTES
    max_references: int = DEFAULT_MAX_REFERENCES
    max_schema_depth: int = DEFAULT_MAX_SCHEMA_DEPTH
    max_schema_bytes: int = DEFAULT_MAX_SCHEMA_BYTES
    min_containment: float = DEFAULT_MIN_CONTAINMENT

    def __post_init__(self) -> None:
        if self.mode not in GUARDRAIL_MODES:
            raise PolicyError(f"unknown guardrail mode {self.mode!r}; allowed: {GUARDRAIL_MODES}")
        for name in (
            "max_reference_bytes",
            "max_references",
            "max_schema_depth",
            "max_schema_bytes",
        ):
            if int(getattr(self, name)) <= 0:
                raise PolicyError(f"{name} must be positive")
        if not 0.0 <= self.min_containment <= 1.0:
            raise PolicyError("min_containment must be in [0, 1]")

    @property
    def enabled(self) -> bool:
        return self.mode != "off"

    @property
    def strict(self) -> bool:
        return self.mode == "strict"

    def semantics(self) -> dict[str, Any]:
        """What the digest covers: the policy's BEHAVIOUR, not where its
        matrix file happens to live on this host (the matrix binds by its
        own content digest)."""
        return {
            "kind": "aivo.guardrail-policy/1",
            "mode": self.mode,
            "maxReferenceBytes": self.max_reference_bytes,
            "maxReferences": self.max_references,
            "maxSchemaDepth": self.max_schema_depth,
            "maxSchemaBytes": self.max_schema_bytes,
            "minContainment": self.min_containment,
        }

    def digest(self) -> str:
        return canonical_digest(self.semantics())

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> GuardrailPolicy:
        source = os.environ if env is None else env
        mode = (source.get(GUARDRAILS_ENV) or DEFAULT_MODE).strip().lower()
        matrix = (source.get(COVERAGE_MATRIX_ENV) or "").strip() or str(
            DEFAULT_COVERAGE_MATRIX_PATH
        )
        inline = (source.get(COVERAGE_MATRIX_JSON_ENV) or "").strip() or None
        return cls(
            mode=mode,
            coverage_matrix_path=matrix,
            coverage_matrix_json=inline,
            max_reference_bytes=_positive_int(
                source, MAX_REFERENCE_BYTES_ENV, DEFAULT_MAX_REFERENCE_BYTES
            ),
            max_references=_positive_int(source, MAX_REFERENCES_ENV, DEFAULT_MAX_REFERENCES),
            min_containment=_unit_float(source, MIN_CONTAINMENT_ENV, DEFAULT_MIN_CONTAINMENT),
        )

    @classmethod
    def from_document(cls, document: Mapping[str, Any]) -> GuardrailPolicy:
        """A policy from a JSON document (tests, offline verification)."""
        return cls(
            mode=str(document.get("mode", DEFAULT_MODE)),
            coverage_matrix_path=str(
                document.get("coverageMatrixPath", DEFAULT_COVERAGE_MATRIX_PATH)
            ),
            coverage_matrix_json=(
                str(document["coverageMatrixJson"]) if document.get("coverageMatrixJson") else None
            ),
            max_reference_bytes=int(document.get("maxReferenceBytes", DEFAULT_MAX_REFERENCE_BYTES)),
            max_references=int(document.get("maxReferences", DEFAULT_MAX_REFERENCES)),
            max_schema_depth=int(document.get("maxSchemaDepth", DEFAULT_MAX_SCHEMA_DEPTH)),
            max_schema_bytes=int(document.get("maxSchemaBytes", DEFAULT_MAX_SCHEMA_BYTES)),
            min_containment=float(document.get("minContainment", DEFAULT_MIN_CONTAINMENT)),
        )


# ── The supported-coverage matrix ─────────────────────────────────────────


def _language_key(value: Any) -> str:
    """``en-US`` and ``en`` are the same primary language for matrix
    purposes (the evidence never distinguishes regional variants)."""
    return str(value or "").strip().lower().split("-", 1)[0]


def _norm(value: Any) -> str:
    return str(value or "").strip().lower()


def coverage_matrix_issues(document: Mapping[str, Any]) -> list[str]:
    """Every structural problem with a matrix document (issue-list
    convention). A matrix with issues is never consulted."""
    issues: list[str] = []
    if document.get("kind") != COVERAGE_MATRIX_KIND:
        issues.append(f"kind:{document.get('kind')!r}")
    states = document.get("states")
    if not isinstance(states, Mapping) or set(states) != set(SUPPORT_STATES):
        issues.append("states:must-define-exactly-the-closed-vocabulary")
    pools = document.get("pools")
    if not isinstance(pools, Mapping) or not pools:
        issues.append("pools:missing")
        return issues
    for pool_id, pool in pools.items():
        if not isinstance(pool, Mapping):
            issues.append(f"pool:{pool_id}:not-an-object")
            continue
        if pool.get("defaultState") not in SUPPORT_STATES:
            issues.append(f"pool:{pool_id}:defaultState:{pool.get('defaultState')!r}")
        if pool.get("defaultState") != "unsupported":
            # Anything not backed by evidence is unsupported, by construction.
            issues.append(f"pool:{pool_id}:defaultState-must-be-unsupported")
        modalities = pool.get("modalities")
        if not isinstance(modalities, Mapping):
            issues.append(f"pool:{pool_id}:modalities:missing")
        else:
            for modality in MODALITIES:
                entry = modalities.get(modality)
                if not isinstance(entry, Mapping) or entry.get("state") not in SUPPORT_STATES:
                    issues.append(f"pool:{pool_id}:modality:{modality}:missing-or-invalid-state")
        cells = pool.get("cells")
        if not isinstance(cells, list):
            issues.append(f"pool:{pool_id}:cells:not-a-list")
            continue
        seen_scopes: set[tuple[str, ...]] = set()
        for index, cell in enumerate(cells):
            if not isinstance(cell, Mapping):
                issues.append(f"pool:{pool_id}:cell[{index}]:not-an-object")
                continue
            if cell.get("state") not in SUPPORT_STATES:
                issues.append(f"pool:{pool_id}:cell[{index}]:state:{cell.get('state')!r}")
            if cell.get("state") != "unsupported" and not cell.get("evidence"):
                # A supported / evaluated-limited claim without evidence is
                # a marketing claim, not a coverage cell.
                issues.append(f"pool:{pool_id}:cell[{index}]:claim-without-evidence")
            if not any(cell.get(dim) for dim in SCOPE_DIMENSIONS):
                issues.append(f"pool:{pool_id}:cell[{index}]:no-scope-dimension")
            scope_key = tuple(str(cell.get(dim, "")) for dim in SCOPE_DIMENSIONS)
            if scope_key in seen_scopes:
                issues.append(f"pool:{pool_id}:cell[{index}]:duplicate-scope")
            seen_scopes.add(scope_key)
            if cell.get("state") == "supported":
                evidence = cell.get("evidence")
                records = document.get("evidence", [])
                if not isinstance(evidence, list) or not isinstance(records, list):
                    issues.append(f"pool:{pool_id}:cell[{index}]:invalid-evidence")
                    continue
                for ref in evidence:
                    matches = [e for e in records if isinstance(e, Mapping) and e.get("path") == ref]
                    if len(matches) != 1:
                        issues.append(f"pool:{pool_id}:cell[{index}]:unresolved-evidence")
                        continue
                    record = matches[0]
                    total = record.get("categoriesTotal")
                    if (
                        type(total) is not int or total <= 0
                        or record.get("categoriesPassed") != total
                        or record.get("failedCategories") != []
                    ):
                        issues.append(f"pool:{pool_id}:cell[{index}]:failed-or-incomplete-evidence")
    return issues


@dataclass(frozen=True)
class SupportVerdict:
    state: str
    reason: str
    #: The matching cell's scope (dimension → value), empty for the default.
    cell: dict[str, str]

    @property
    def unsupported(self) -> bool:
        return self.state == "unsupported"


@dataclass(frozen=True)
class CoverageMatrix:
    """A loaded, validated matrix plus the byte digest a receipt binds."""

    document: Mapping[str, Any]
    digest: str
    source: str

    @classmethod
    def from_document(
        cls, document: Mapping[str, Any], source: str = "<document>"
    ) -> CoverageMatrix:
        issues = coverage_matrix_issues(document)
        if issues:
            raise PolicyError("coverage matrix invalid: " + "; ".join(issues))
        return cls(document=document, digest=canonical_digest(document), source=source)

    @classmethod
    def load(cls, path: str | Path) -> CoverageMatrix:
        file = Path(path)
        raw = file.read_bytes()  # OSError propagates: the caller renders it
        try:
            document = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise PolicyError(f"coverage matrix unparsable: {file}: {exc}") from exc
        if not isinstance(document, dict):
            raise PolicyError(f"coverage matrix is not an object: {file}")
        issues = coverage_matrix_issues(document)
        if issues:
            raise PolicyError("coverage matrix invalid: " + "; ".join(issues))
        return cls(
            document=document,
            digest="sha256:" + hashlib.sha256(raw).hexdigest(),
            source=str(file),
        )

    def pools(self) -> tuple[str, ...]:
        return tuple(sorted(self.document["pools"]))

    def modality_state(self, pool: str, modality: str) -> SupportVerdict:
        pool_doc = self.document["pools"].get(pool)
        if pool_doc is None:
            return SupportVerdict("unsupported", f"pool-not-in-matrix:{pool}", {})
        entry = pool_doc["modalities"].get(modality)
        if entry is None:
            return SupportVerdict("unsupported", f"modality-not-in-matrix:{modality}", {})
        return SupportVerdict(
            str(entry["state"]), str(entry.get("reason", "")), {"modality": modality}
        )

    def support_state(self, pool: str, scope: Mapping[str, Any]) -> SupportVerdict:
        """Only the measured scope qualifies; absent dimensions never
        borrow a cell's grade, locale or curriculum."""
        pool_doc = self.document["pools"].get(pool)
        if pool_doc is None:
            return SupportVerdict("unsupported", f"pool-not-in-matrix:{pool}", {})
        declared = {dim: scope[dim] for dim in SCOPE_DIMENSIONS if scope.get(dim) not in (None, "")}
        if not declared:
            return SupportVerdict(str(pool_doc["defaultState"]), "scope-declares-no-dimension", {})
        best: SupportVerdict | None = None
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
                    else _norm(cell_value) == _norm(value)
                )
                if not same:
                    matched = False
                    break
                specificity += 1
            if matched and specificity > best_specificity:
                best_specificity = specificity
                best = SupportVerdict(
                    str(cell["state"]),
                    str(cell.get("reason", "")),
                    {dim: str(cell[dim]) for dim in SCOPE_DIMENSIONS if cell.get(dim)},
                )
        if best is None or best_specificity == 0:
            return SupportVerdict(
                str(pool_doc["defaultState"]),
                str(pool_doc.get("defaultReason", "no evidence for this cell")),
                {},
            )
        return best


#: Matrix cache keyed by FILE identity (path, mtime, size) — never by a
#: request, tenant, learner or workload identity. One entry per configured
#: path; the digest is recomputed whenever the file changes.
_MATRIX_CACHE: dict[str, tuple[float, int, CoverageMatrix]] = {}


def load_coverage_matrix(path: str | Path) -> CoverageMatrix:
    file = Path(path)
    stat = file.stat()  # OSError propagates
    key = str(file)
    cached = _MATRIX_CACHE.get(key)
    if cached is not None and cached[0] == stat.st_mtime and cached[1] == stat.st_size:
        return cached[2]
    matrix = CoverageMatrix.load(file)
    _MATRIX_CACHE.clear()  # one configured matrix per process; bounded by construction
    _MATRIX_CACHE[key] = (stat.st_mtime, stat.st_size, matrix)
    return matrix


def matrix_status(policy: GuardrailPolicy) -> tuple[CoverageMatrix | None, str]:
    """``(matrix, status)`` — ``ok`` or the reason it cannot be consulted
    (``missing:<path>``, ``invalid:<detail>``). Never raises."""
    if policy.coverage_matrix_json:
        try:
            document = json.loads(policy.coverage_matrix_json)
            if not isinstance(document, dict):
                return None, "invalid:inline matrix is not an object"
            return CoverageMatrix.from_document(document, source="inline"), "ok"
        except (json.JSONDecodeError, PolicyError) as exc:
            return None, f"invalid:{exc}"
    try:
        return load_coverage_matrix(policy.coverage_matrix_path), "ok"
    except OSError as exc:
        return None, f"missing:{policy.coverage_matrix_path}:{type(exc).__name__}"
    except PolicyError as exc:
        return None, f"invalid:{exc}"


def load_policy(env: Mapping[str, str] | None = None) -> GuardrailPolicy:
    return GuardrailPolicy.from_env(env)
