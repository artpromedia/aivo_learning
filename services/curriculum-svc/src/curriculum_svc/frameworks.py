"""
Legacy country-level framework view — an ALIAS layer over the authority graph.

Until CC-12 this module WAS the registry: 19 country codes, one framework
each ("GB" → "UK National Curriculum", "IN" → "Indian CBSE/ICSE", "US" →
one CCSS row for fifty-one state authorities). That shape could not say
that Scotland is not England, that a Texas district does not follow TEKS
because a CCSS pack is served there, or that a Dubai private school may
deliver a British curriculum under KHDA. The registry now lives in
``data/curriculum_authorities.json`` (see :mod:`curriculum_svc.authority_graph`
and :mod:`curriculum_svc.authority_resolver`).

What remains here is the alias view those old codes resolve to, kept so
that existing callers (grade-scheme lookup by country, snapshot compilation,
the admin district list) keep working unchanged:

* :func:`get_framework` returns the legacy ``Framework`` row for a legacy
  code — the SAME name/code/scheme it always returned — so nothing that
  depended on those strings changes behaviour;
* :func:`legacy_alias` exposes what that code actually maps to in the
  graph: a default authority when the country is genuinely national, or
  ``lossy=True`` with the candidate authorities when the old row collapsed
  several (US, GB, CA_INT, AU, IN, DE, AE). A lossy alias never resolves to
  an authority by itself — the resolver returns ``selection_required``.

A code being present here has never meant curriculum is seeded for it, and
still does not: coverage is derived from the catalogue by
:mod:`curriculum_svc.coverage`.
"""

from __future__ import annotations

from dataclasses import dataclass

from curriculum_svc.authority_graph import AuthorityAlias, get_graph


@dataclass(frozen=True)
class Framework:
    """A legacy country-level framework row (alias view)."""

    country: str
    framework: str  # human-readable name
    standards_code: str  # canonical code prefix, e.g. "NG-NERDC"
    grade_band_scheme: str  # how grade bands are named in this framework
    #: True when this single row stood in for several authorities.
    lossy: bool = False
    #: The graph authority this code resolves to by default, or None when a
    #: selection is required (every lossy alias).
    default_authority_id: str | None = None


def normalize_country(country: str | None) -> str:
    """Uppercase + trim a country code. Returns ``""`` for empty input."""
    return (country or "").strip().upper()


def _framework_from_alias(alias: AuthorityAlias) -> Framework:
    return Framework(
        country=alias.alias,
        framework=alias.legacy_framework_name,
        standards_code=alias.legacy_framework_code,
        grade_band_scheme=alias.legacy_grade_scheme,
        lossy=alias.lossy,
        default_authority_id=alias.default_authority_id,
    )


def _legacy_view() -> dict[str, Framework]:
    """The 19 legacy rows, keyed by legacy code, rebuilt from the graph's
    aliases. ``CA`` (the ISO code) is deliberately excluded here so this
    view is exactly the historical table."""
    return {
        alias.alias: _framework_from_alias(alias)
        for alias in get_graph().aliases.values()
        if alias.alias_kind == "legacy_country_code"
    }


#: Legacy code → alias row. Read-only in intent: the graph is the registry.
FRAMEWORKS: dict[str, Framework] = _legacy_view()


def get_framework(country: str | None) -> Framework | None:
    """Return the legacy framework row for a legacy country code
    (case-insensitive), or ``None`` if no alias is registered for it.

    The row is an ALIAS: for a lossy code (``US``, ``GB``, ``IN`` …) it
    reproduces what the old registry said, and ``Framework.lossy`` tells the
    caller that the code stood in for several authorities.
    """
    code = normalize_country(country)
    alias = get_graph().alias(code)
    if alias is None:
        return None
    return _framework_from_alias(alias)


def legacy_alias(country: str | None) -> AuthorityAlias | None:
    """The full alias record (candidates, loss reason) for a legacy code."""
    return get_graph().alias(normalize_country(country))
