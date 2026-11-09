"""Jurisdiction grade-band schemes (GL-A4-3 — international half).

``frameworks.FRAMEWORKS`` declares a ``grade_band_scheme`` per country
("GB-KS", "NG-BASIC", "AE-CYCLE", …) but nothing ever implemented one.
The platform could parse the US ladder and nothing else, so international
catalogues — which spell their bands "Year-1", "Primary-3", "Grade-1" —
were compiled into the served snapshot and then dropped by every
band-matched query. Served-but-unroutable content is worse than missing
content: the catalogue reports coverage no learner can reach.

This module is the Python reader for the band table. The table itself is
owned by ``@aivo/scoring`` (``packages/scoring/src/grade-scheme.ts``) and
emitted to ``data/grade-band-schemes.json``; ``build_snapshot.py`` copies
that artifact into this package so the service reads the SAME table at
runtime that the snapshot was compiled against, with a ``--check`` drift
gate rather than trust.

The equivalences are **age-anchored** — a native band maps to the US band
a learner of the same typical entry age occupies. That is not a
standard-by-standard content alignment and nothing here claims one. See
the TypeScript module's header for why age is the defensible anchor.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from importlib import resources

from curriculum_svc.frameworks import get_framework

_ARTIFACT = "grade_band_schemes.json"


class SchemeNotMappedError(LookupError):
    """The country has a framework but no band table has been authored.

    Deliberately distinct from "this label is wrong": one is missing work
    with a known name, the other is a data error. Collapsing them into a
    single ``None`` is what let unroutable content ship in the first place.
    """


class BandLabelNotRecognizedError(LookupError):
    """The scheme IS mapped and this native label is not one of its bands."""

    def __init__(self, label: str, scheme_code: str, known_labels: tuple[str, ...]):
        super().__init__(
            f"'{label}' is not a band in scheme {scheme_code}; "
            f"known: {', '.join(known_labels)}"
        )
        self.label = label
        self.scheme_code = scheme_code
        self.known_labels = known_labels


@dataclass(frozen=True)
class BandEntry:
    """One native band label and the AIVO bands it covers."""

    label: str
    entry_age: int
    exit_age: int
    #: Foundational → advanced. Longer than 1 for a span (e.g. UAE "Cycle 1").
    bands: tuple[str, ...]


@dataclass(frozen=True)
class GradeScheme:
    code: str
    label: str
    source: str
    entries: tuple[BandEntry, ...]
    #: label key → entry, including alias spellings.
    _by_key: dict[str, BandEntry]

    def resolve(self, native_label: str) -> BandEntry:
        entry = self._by_key.get(label_key(native_label))
        if entry is None:
            raise BandLabelNotRecognizedError(
                native_label, self.code, tuple(e.label for e in self.entries)
            )
        return entry

    @property
    def band_vocabulary(self) -> tuple[str, ...]:
        """Native labels this scheme accepts, in ladder order."""
        return tuple(e.label for e in self.entries)


def label_key(label: str | None) -> str:
    """Case-, space-, hyphen- and underscore-insensitive comparison key.

    Spelling tolerance ONLY — it never bridges two different bands. Mirrors
    ``labelKey`` in the TypeScript source; the parity test asserts they agree.
    """
    if label is None:
        return ""
    out = []
    for ch in label.strip().lower():
        if ch in {" ", "\t", "-", "_"}:
            continue
        out.append(ch)
    return "".join(out)


@lru_cache(maxsize=1)
def _registry() -> tuple[dict[str, GradeScheme], tuple[str, ...]]:
    raw = json.loads(
        resources.files("curriculum_svc.data").joinpath(_ARTIFACT).read_text("utf-8")
    )
    schemes: dict[str, GradeScheme] = {}
    for s in raw["schemes"]:
        entries = tuple(
            BandEntry(
                label=e["label"],
                entry_age=int(e["entryAge"]),
                exit_age=int(e["exitAge"]),
                bands=tuple(e["bands"]),
            )
            for e in s["entries"]
        )
        by_key: dict[str, BandEntry] = {}
        for entry, spec in zip(entries, s["entries"], strict=True):
            by_key[label_key(entry.label)] = entry
            for alias in spec.get("aliases", []):
                by_key.setdefault(label_key(alias), entry)
        schemes[s["code"]] = GradeScheme(
            code=s["code"],
            label=s["label"],
            source=s["source"],
            entries=entries,
            _by_key=by_key,
        )
    return schemes, tuple(raw.get("unmappedSchemeCodes", []))


def get_scheme(scheme_code: str | None) -> GradeScheme:
    """The band table for ``scheme_code``.

    Raises :class:`SchemeNotMappedError` when the code is declared by the
    framework registry but has no table — a named piece of missing work,
    never silently treated as "unknown input".
    """
    schemes, _ = _registry()
    scheme = schemes.get((scheme_code or "").strip())
    if scheme is None:
        raise SchemeNotMappedError(
            f"grade band scheme '{scheme_code}' has no authored band table"
        )
    return scheme


def unmapped_scheme_codes() -> tuple[str, ...]:
    """Schemes the framework registry declares but that have no table yet."""
    return _registry()[1]


def is_scheme_mapped(scheme_code: str | None) -> bool:
    schemes, _ = _registry()
    return (scheme_code or "").strip() in schemes


def scheme_for_country(country: str | None) -> GradeScheme:
    """The band table governing ``country``.

    Raises :class:`SchemeNotMappedError` when the country has no framework
    at all, or has one whose scheme is unmapped.
    """
    framework = get_framework(country)
    if framework is None:
        raise SchemeNotMappedError(f"no framework registered for country '{country}'")
    return get_scheme(framework.grade_band_scheme)


def resolve_bands_any_scheme(native_label: str) -> tuple[str, ...] | None:
    """Bands for a native label when the jurisdiction is genuinely unknown.

    Used only where a row cannot be attributed to a country — an
    authoring-time skill not yet bound to any pack, for instance. The rule
    is consensus, not a guess: every mapped scheme that recognizes the label
    must agree on the bands, otherwise ``None``.

    "Grade-1" resolves, because every scheme that has it puts it on the same
    rung. "Year-1" does NOT, because England and New Zealand call it
    Kindergarten-equivalent while Australia calls it Grade 1 — without a
    jurisdiction that ambiguity is real, and inventing an answer would put
    content a year off for one of them.
    """
    schemes, _ = _registry()
    agreed: tuple[str, ...] | None = None
    for scheme in schemes.values():
        try:
            bands = scheme.resolve(native_label).bands
        except BandLabelNotRecognizedError:
            continue
        if agreed is None:
            agreed = bands
        elif agreed != bands:
            return None
    return agreed


def normalized_bands(native_label: str, scheme_code: str | None) -> tuple[str, ...]:
    """AIVO bands a native label covers under its scheme.

    Raises rather than returning a default: an unresolvable band must stop
    the caller, because the alternative is content that serves to nobody.
    """
    return get_scheme(scheme_code).resolve(native_label).bands
