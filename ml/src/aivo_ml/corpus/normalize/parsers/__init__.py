"""Parser registry (CC-25): media type → deterministic parser.

Every parser is a pure function of ``(bytes, hints)`` and carries a
pinned ``ParserIdentity``; the tuple of identities is part of the
derived-version id, so changing any parser (or the pypdf the PDF parser
rides on) yields a new derived version rather than silently overwriting
records produced by the old one.
"""

from __future__ import annotations

from ..schemas import ParserIdentity
from . import csv_parser, html_parser, json_parser, pdf_parser, text_parser, xml_parser
from .base import (
    AssetRef,
    OcrNeed,
    ParsedBlock,
    ParsedDocument,
    ParseRefused,
    ParserSpec,
    StructuredRecord,
    safe_reference,
)

__all__ = [
    "MEDIA_TYPES",
    "AssetRef",
    "OcrNeed",
    "ParseRefused",
    "ParsedBlock",
    "ParsedDocument",
    "ParserSpec",
    "StructuredRecord",
    "UnsupportedMediaType",
    "normalize_media_type",
    "parser_identities",
    "safe_reference",
    "select_parser",
]


class UnsupportedMediaType(ValueError):
    pass


MEDIA_TYPES: dict[str, ParserSpec] = {
    "application/json": json_parser.SPEC,
    "text/json": json_parser.SPEC,
    "application/ld+json": json_parser.SPEC,
    "application/xml": xml_parser.SPEC,
    "text/xml": xml_parser.SPEC,
    "text/csv": csv_parser.SPEC,
    "text/tab-separated-values": csv_parser.TSV_SPEC,
    "text/html": html_parser.SPEC,
    "application/xhtml+xml": html_parser.SPEC,
    "text/plain": text_parser.SPEC,
    "text/markdown": text_parser.SPEC,
    "application/pdf": pdf_parser.SPEC,
}


def normalize_media_type(media_type: str) -> str:
    return media_type.split(";", 1)[0].strip().lower()


def select_parser(media_type: str) -> ParserSpec:
    key = normalize_media_type(media_type)
    spec = MEDIA_TYPES.get(key)
    if spec is None:
        raise UnsupportedMediaType(key or "<empty>")
    return spec


def parser_identities() -> tuple[ParserIdentity, ...]:
    """Every registered parser's identity, sorted — derived-version input."""
    seen: dict[str, ParserIdentity] = {}
    for spec in MEDIA_TYPES.values():
        known = seen.get(spec.identity.name)
        if known is not None and known.version != spec.identity.version:
            raise ValueError(
                f"parser-version-conflict:{spec.identity.name}:{known.version}!={spec.identity.version}"
            )
        seen[spec.identity.name] = spec.identity
    return tuple(seen[name] for name in sorted(seen))
