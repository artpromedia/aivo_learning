"""XML standards parser (CC-25).

Fail-closed against XML attacks: any ``<!DOCTYPE`` or ``<!ENTITY``
declaration in the bytes is refused before ``ElementTree`` sees them
(entity expansion bombs and external entities are impossible without a
DTD), and ``ElementTree`` never fetches anything.

A record element is one that carries a code (attribute or child element
matching the ``code`` aliases) AND a description; ``hints["recordTag"]``
pins the tag instead. Nested record elements inherit the enclosing code
as parent unless they state their own. Locators are XPath-like
(``/root[1]/standard[2]/statement[1]``); namespaces are stripped for
matching only.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from collections.abc import Mapping
from typing import Any

from ..schemas import ParserIdentity
from .base import (
    ParsedBlock,
    ParsedDocument,
    ParseRefused,
    ParserSpec,
    StructuredRecord,
    as_text,
    build_hierarchy,
    cross_references,
    field_map,
    normalize_key,
)

PARSER = ParserIdentity("xml-standards", "1.0.0")

_DTD_RE = re.compile(rb"<!\s*(?:DOCTYPE|ENTITY)", re.IGNORECASE)
MAX_DEPTH = 64


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1] if "}" in tag else tag


def _child_map(element: ET.Element) -> dict[str, ET.Element]:
    out: dict[str, ET.Element] = {}
    for child in element:
        out.setdefault(normalize_key(_local(child.tag)), child)
    return out


def _attr_map(element: ET.Element) -> dict[str, str]:
    return {normalize_key(_local(k)): v for k, v in element.attrib.items()}


def _lookup(
    element: ET.Element, target: str, aliases: dict[str, tuple[str, ...]]
) -> tuple[str | None, Any]:
    """(matched local name, value) — attribute first, then child text."""
    attrs = _attr_map(element)
    children = _child_map(element)
    for alias in aliases[target]:
        if alias in attrs:
            return alias, attrs[alias]
    for alias in aliases[target]:
        if alias in children:
            child = children[alias]
            if target == "crossReferences":
                refs: list[Any] = []
                for ref in child:
                    code = ref.attrib.get("code") or ref.attrib.get("id") or (ref.text or "")
                    refs.append(
                        {
                            "code": code.strip(),
                            "authority": ref.attrib.get("authority") or ref.attrib.get("framework"),
                            "relation": ref.attrib.get("relation") or ref.attrib.get("type"),
                            "note": ref.attrib.get("note"),
                        }
                    )
                if not refs and (child.text or "").strip():
                    refs = [child.text]
                return alias, refs
            return alias, (child.text or "")
    return None, None


class _Walker:
    def __init__(
        self, aliases: dict[str, tuple[str, ...]], doc: ParsedDocument, record_tag: str | None
    ) -> None:
        self.aliases = aliases
        self.doc = doc
        self.record_tag = normalize_key(record_tag) if record_tag else None

    def is_record(self, element: ET.Element) -> bool:
        if self.record_tag is not None:
            return normalize_key(_local(element.tag)) == self.record_tag
        code = as_text(_lookup(element, "code", self.aliases)[1])
        description = _lookup(element, "description", self.aliases)[0]
        return code is not None and description is not None

    def walk(self, element: ET.Element, path: str, parent_code: str | None, depth: int) -> None:
        if depth > MAX_DEPTH:
            raise ParseRefused([f"nesting-too-deep:{path}"])
        current_parent = parent_code
        if self.is_record(element):
            code = as_text(_lookup(element, "code", self.aliases)[1])
            if code is None:
                self.doc.warnings.append(f"record-without-code:{path}")
            else:
                desc_name, desc_value = _lookup(element, "description", self.aliases)
                description = as_text(desc_value) or ""
                explicit_parent = as_text(_lookup(element, "parent", self.aliases)[1])
                text_path = f"{path}/{desc_name}[1]" if desc_name else path
                record = StructuredRecord(
                    code=code,
                    description=description,
                    item_path=path,
                    label=as_text(_lookup(element, "label", self.aliases)[1]),
                    grade=as_text(_lookup(element, "grade", self.aliases)[1]),
                    subject=as_text(_lookup(element, "subject", self.aliases)[1]),
                    strand=as_text(_lookup(element, "strand", self.aliases)[1]),
                    parent_code=explicit_parent or parent_code,
                    notes=as_text(_lookup(element, "notes", self.aliases)[1]),
                    effective_from=as_text(_lookup(element, "effectiveFrom", self.aliases)[1]),
                    effective_until=as_text(_lookup(element, "effectiveUntil", self.aliases)[1]),
                    cross_references=cross_references(
                        _lookup(element, "crossReferences", self.aliases)[1]
                    ),
                    text_item_path=text_path,
                )
                self.doc.structured_records.append(record)
                self.doc.blocks.append(ParsedBlock("field", description or code, text_path, None))
                if record.notes:
                    self.doc.blocks.append(
                        ParsedBlock("field", record.notes, f"{path}/notes", None)
                    )
                current_parent = code
        else:
            text = (element.text or "").strip()
            if text and not list(element):
                self.doc.blocks.append(ParsedBlock("field", text, path, None))
                if doc_title_candidate(element) and self.doc.title is None:
                    self.doc.title = text
        counts: dict[str, int] = {}
        for child in element:
            name = _local(child.tag)
            counts[name] = counts.get(name, 0) + 1
            self.walk(child, f"{path}/{name}[{counts[name]}]", current_parent, depth + 1)


def doc_title_candidate(element: ET.Element) -> bool:
    return normalize_key(_local(element.tag)) in ("title", "name")


def parse(data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
    if _DTD_RE.search(data):
        raise ParseRefused(["dtd-or-entity-declaration-refused"])
    try:
        # DTD/entity declarations are refused above, so expansion attacks
        # cannot reach the parser, and ElementTree never resolves external
        # resources; the remaining surface is the bytes themselves.
        root = ET.fromstring(data)  # noqa: S314
    except ET.ParseError as exc:
        raise ParseRefused([f"invalid-xml:{exc}"]) from None
    doc = ParsedDocument(PARSER, "application/xml")
    aliases = field_map(hints)
    record_tag = hints.get("recordTag")
    _Walker(aliases, doc, str(record_tag) if record_tag else None).walk(
        root, f"/{_local(root.tag)}[1]", None, 0
    )
    build_hierarchy(doc.structured_records)
    if not doc.structured_records:
        doc.warnings.append("no-coded-records")
    return doc


SPEC = ParserSpec(PARSER, parse)
