"""HTML parser (CC-25) — stdlib ``html.parser``, no network, no scripts.

Produces one block per block-level element in document order with an
element path (``html[1]/body[1]/main[1]/section[2]/p[3]``) as locator.
While parsing it TAGS, never deletes: blocks inside ``nav`` / top-level
``header`` / ``footer`` / ``aside`` / ``role=navigation|banner|contentinfo``
or elements whose class/id smell of cookie banners, menus or share bars
carry ``attrs["region"]`` so ``boilerplate.py`` can remove them
reversibly; ``blockquote``/``q``/``cite`` mark quoted (external-passage)
candidates — EVERY block flushed while a ``blockquote`` or ``q`` is open
anywhere in the ancestor chain carries ``attrs["quoted"]`` (so the
standard ``<blockquote><p>…</p></blockquote>`` and ``<blockquote><ul><li>``
forms are quoted, not only bare ``<blockquote>text</blockquote>``);
``rel="license"`` links are kept for licence-marker checks. Table cells
carry the enclosing table's path (``attrs["table"]``), their row ordinal
(``attrs["row"]``) and ``attrs["header"]`` for ``th`` cells so the
pipeline can judge a table as one unit of context (an "Answer" column
makes the whole table an answer key). A ``p`` directly inside ``li`` /
``dd`` / ``dt`` keeps the list structure in its path (``ul[1]/li[2]/p[1]``)
and the list-item / definition / term KIND — ``li``, ``dt`` and ``dd``
are implicitly closed only by a sibling of their own family, never by a
nested block. ``script``/``style``/``noscript``/``template``/``svg``
content is never text. Every ``img``/``video``/``audio``/``iframe``/
``object``/``embed`` becomes an :class:`AssetRef` (URL reduced to
scheme://host/path).

1.1.0 — quoted-ness from the ancestor chain, table-cell context attrs,
list-item / definition nesting preserved.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Any

from ..schemas import ParserIdentity
from .base import AssetRef, ParsedBlock, ParsedDocument, ParserSpec, safe_reference
from .text_parser import decode

PARSER = ParserIdentity("html", "1.1.0")

HEADING_TAGS = {f"h{i}": i for i in range(1, 7)}
BLOCK_TAGS: frozenset[str] = frozenset(
    {
        *HEADING_TAGS,
        "p",
        "li",
        "td",
        "th",
        "pre",
        "blockquote",
        "dd",
        "dt",
        "figcaption",
        "caption",
        "div",
        "section",
        "article",
        "main",
        "aside",
        "nav",
        "header",
        "footer",
        "details",
        "summary",
        "tr",
        "table",
        "thead",
        "tbody",
        "tfoot",
        "ul",
        "ol",
        "dl",
        "form",
        "fieldset",
        "legend",
        "address",
        "label",
        "figure",
        "body",
        "html",
        "dialog",
    }
)
VOID_TAGS: frozenset[str] = frozenset(
    {"br", "img", "hr", "input", "meta", "link", "source", "embed", "wbr", "area", "col", "track"}
)
SKIP_TAGS: frozenset[str] = frozenset({"script", "style", "noscript", "template", "svg", "head"})
#: Elements the parser closes implicitly when a block starts while they
#: are on top of the stack: ``p`` (and ``option``) close on ANY block start;
#: ``li`` closes only on a sibling ``li``; ``dt``/``dd`` only on a sibling
#: ``dt``/``dd`` — a nested ``<p>``, ``<ul>`` or ``<div>`` inside a list
#: item is a CHILD of that item (the HTML parsing rules), so the item's
#: structure and kind survive in the block path.
IMPLICIT_CLOSE_ON_ANY_BLOCK: frozenset[str] = frozenset({"p", "option"})
IMPLICIT_CLOSE_ON_SIBLING: dict[str, frozenset[str]] = {
    "li": frozenset({"li"}),
    "dt": frozenset({"dt", "dd"}),
    "dd": frozenset({"dt", "dd"}),
}
QUOTE_TAGS: frozenset[str] = frozenset({"blockquote", "q"})
#: A ``p`` whose nearest block ancestor is one of these takes that
#: ancestor's kind (its text IS the list item / definition / term).
KIND_BY_PARENT_TAG: dict[str, str] = {"li": "list_item", "dd": "definition", "dt": "term"}
ASSET_TAGS: dict[str, str] = {
    "img": "image",
    "video": "video",
    "audio": "audio",
    "iframe": "object",
    "object": "object",
    "embed": "object",
    "svg": "svg",
}
KIND_BY_TAG: dict[str, str] = {
    "li": "list_item",
    "td": "table_cell",
    "th": "table_cell",
    "pre": "preformatted",
    "blockquote": "quote",
    "dt": "term",
    "dd": "definition",
    "figcaption": "caption",
    "caption": "caption",
}
ROLE_REGIONS: dict[str, str] = {
    "navigation": "navigation",
    "banner": "site_chrome",
    "contentinfo": "site_chrome",
    "complementary": "site_chrome",
    "dialog": "cookie_banner",
    "alertdialog": "cookie_banner",
}
COOKIE_CLASS_RE = re.compile(r"cookie|consent|gdpr|privacy-banner", re.IGNORECASE)
CHROME_CLASS_RE = re.compile(
    r"navbar|\bnav\b|nav-|menu|breadcrumb|sidebar|footer|share|social|advert|promo|skip-link|"
    r"toolbar|\bbanner\b|masthead|site-header|site-footer",
    re.IGNORECASE,
)
LOGO_RE = re.compile(r"logo", re.IGNORECASE)
_WS_RE = re.compile(r"[ \t\r\f\v]+")


@dataclass
class _Frame:
    tag: str
    path: str
    region: str | None
    boilerplate_class: str | None
    skip: bool
    child_counts: dict[str, int] = field(default_factory=dict)
    links: list[str] = field(default_factory=list)
    licence_href: str | None = None
    quoted: bool = False
    cite: bool = False
    text_parts: list[str] = field(default_factory=list)
    element_id: str | None = None
    #: ``tr`` frames: ordinal of the row within its table (1-based, counted
    #: across ``thead``/``tbody``/``tfoot``).
    row_ordinal: int | None = None


class _Extractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = _Frame("", "", None, None, False)
        self.stack: list[_Frame] = [self.root]
        self.blocks: list[ParsedBlock] = []
        self.assets: list[AssetRef] = []
        self.title: str | None = None
        self._in_title = False
        self._title_parts: list[str] = []
        self._media_frame_kind: str | None = None

    # -- helpers ----------------------------------------------------------

    def _skipping(self) -> bool:
        return any(f.skip for f in self.stack)

    def _block_frame(self) -> _Frame | None:
        for frame in reversed(self.stack):
            if frame.tag in BLOCK_TAGS:
                return frame
        return None

    def _region(self) -> str | None:
        for frame in reversed(self.stack):
            if frame.region:
                return frame.region
        return None

    def _boilerplate_class(self) -> str | None:
        for frame in reversed(self.stack):
            if frame.boilerplate_class:
                return frame.boilerplate_class
        return None

    def _quoted(self) -> bool:
        """Is a ``blockquote``/``q`` open anywhere in the ancestor chain?"""
        return any(f.tag in QUOTE_TAGS for f in self.stack)

    def _nearest(self, tags: frozenset[str] | set[str]) -> _Frame | None:
        for frame in reversed(self.stack):
            if frame.tag in tags:
                return frame
        return None

    def _parent_block_tag(self, frame: _Frame) -> str | None:
        """Tag of the nearest BLOCK ancestor of ``frame`` (not ``frame`` itself)."""
        seen = False
        for candidate in reversed(self.stack):
            if candidate is frame:
                seen = True
                continue
            if seen and candidate.tag in BLOCK_TAGS:
                return candidate.tag
        return None

    def _flush(self) -> None:
        frame = self._block_frame()
        if frame is None or not frame.text_parts:
            return
        raw = "".join(frame.text_parts)
        frame.text_parts = []
        if frame.tag == "pre":
            text = raw.strip("\n")
        else:
            text = _WS_RE.sub(" ", raw)
            text = re.sub(r" ?\n ?", "\n", text).strip()
        if not text.strip():
            return
        level: int | None = None
        if frame.tag in HEADING_TAGS:
            kind = "heading"
            level = HEADING_TAGS[frame.tag]
        elif frame.tag == "p":
            parent_tag = self._parent_block_tag(frame)
            kind = KIND_BY_PARENT_TAG.get(parent_tag or "", "paragraph")
        else:
            kind = KIND_BY_TAG.get(frame.tag, "paragraph")
        attrs: dict[str, str] = {}
        region = self._region()
        if region:
            attrs["region"] = region
        classes = self._boilerplate_class()
        if classes:
            attrs["boilerplate_class"] = classes
        if frame.links:
            attrs["links"] = " ".join(frame.links)
        if frame.licence_href:
            attrs["licence_href"] = frame.licence_href
        if frame.quoted or self._quoted():
            attrs["quoted"] = "1"
        if frame.cite:
            attrs["cite"] = "1"
        if frame.element_id:
            attrs["id"] = frame.element_id
        if frame.tag in ("td", "th"):
            table = self._nearest({"table"})
            row = self._nearest({"tr"})
            if table is not None:
                attrs["table"] = table.path
            if row is not None and row.row_ordinal is not None:
                attrs["row"] = str(row.row_ordinal)
            if frame.tag == "th":
                attrs["header"] = "1"
        self.blocks.append(ParsedBlock(kind, text, frame.path, None, level, attrs))
        frame.links = []
        frame.licence_href = None
        frame.quoted = False
        frame.cite = False

    def _push(self, tag: str, attrs: dict[str, str | None]) -> _Frame:
        parent = self.stack[-1]
        parent.child_counts[tag] = parent.child_counts.get(tag, 0) + 1
        segment = f"{tag}[{parent.child_counts[tag]}]"
        path = f"{parent.path}/{segment}" if parent.path else segment
        class_attr = " ".join(v for v in (attrs.get("class"), attrs.get("id")) if v)
        role = (attrs.get("role") or "").lower()
        region: str | None = None
        enclosing = self._block_frame()
        if tag == "nav":
            region = "navigation"
        elif (
            tag in ("header", "footer")
            and enclosing is not None
            and (enclosing.tag in ("body", "html"))
        ) or tag == "aside":
            region = "site_chrome"
        elif role in ROLE_REGIONS:
            region = ROLE_REGIONS[role]
            if region == "cookie_banner" and not COOKIE_CLASS_RE.search(class_attr):
                region = "site_chrome"
        if COOKIE_CLASS_RE.search(class_attr):
            region = "cookie_banner"
        boilerplate_class: str | None = None
        match = CHROME_CLASS_RE.search(class_attr)
        if match:
            boilerplate_class = match.group(0).lower()
            if region is None:
                region = "site_chrome"
        if "hidden" in attrs or (attrs.get("aria-hidden") or "").lower() == "true":
            region = region or "site_chrome"
        skip = tag in SKIP_TAGS
        frame = _Frame(tag, path, region, boilerplate_class, skip, element_id=attrs.get("id"))
        if tag == "tr":
            table = self._nearest({"table"})
            if table is not None:
                table.child_counts["\0rows"] = table.child_counts.get("\0rows", 0) + 1
                frame.row_ordinal = table.child_counts["\0rows"]
        self.stack.append(frame)
        return frame

    def _pop_to(self, tag: str) -> None:
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                while len(self.stack) > index:
                    frame = self.stack[-1]
                    if frame.tag in BLOCK_TAGS:
                        self._flush()
                    self.stack.pop()
                return

    # -- HTMLParser callbacks ---------------------------------------------

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        attr_map: dict[str, str | None] = {k.lower(): v for k, v in attrs}
        if tag == "title":
            self._in_title = True
            return
        if tag in ASSET_TAGS or tag == "source":
            self._asset(tag, attr_map)
            if tag != "svg":
                return
        if tag == "br":
            frame = self._block_frame()
            if frame is not None and not self._skipping():
                frame.text_parts.append("\n")
            return
        if tag in VOID_TAGS:
            return
        if tag in BLOCK_TAGS:
            top = self.stack[-1]
            if top.tag in IMPLICIT_CLOSE_ON_ANY_BLOCK or (
                tag in IMPLICIT_CLOSE_ON_SIBLING.get(top.tag, frozenset())
            ):
                self._flush()
                self.stack.pop()
            self._flush()
        frame = self._push(tag, attr_map)
        if tag == "a":
            href = attr_map.get("href")
            block = self._block_frame()
            if href and block is not None:
                block.links.append(safe_reference(href))
                rel = (attr_map.get("rel") or "").lower()
                if "license" in rel or "licence" in rel:
                    block.licence_href = safe_reference(href)
        if tag == "q":
            block = self._block_frame()
            if block is not None:
                block.quoted = True
        if tag == "cite":
            block = self._block_frame()
            if block is not None:
                block.cite = True
        if tag in ("video", "audio"):
            self._media_frame_kind = ASSET_TAGS[tag]
        del frame

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag == "title":
            self._in_title = False
            self.title = _WS_RE.sub(" ", "".join(self._title_parts)).strip() or None
            return
        if tag in VOID_TAGS or (tag in ASSET_TAGS and tag != "svg"):
            if tag in ("video", "audio"):
                self._media_frame_kind = None
            return
        if tag in BLOCK_TAGS:
            self._pop_to(tag)
            return
        self._pop_to(tag)

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self._title_parts.append(data)
            return
        if self._skipping():
            return
        frame = self._block_frame()
        if frame is None:
            return
        frame.text_parts.append(data)

    def _asset(self, tag: str, attrs: dict[str, str | None]) -> None:
        if tag == "source":
            kind = self._media_frame_kind
            if kind is None:
                return
        else:
            kind = ASSET_TAGS[tag]
        reference = attrs.get("src") or attrs.get("data") or attrs.get("poster") or ""
        alt = (attrs.get("alt") or attrs.get("title") or "").strip()
        signal = " ".join(v for v in (attrs.get("class"), attrs.get("id"), alt, reference) if v)
        if kind in ("image", "svg") and LOGO_RE.search(signal):
            kind = "logo"
        parent = self.stack[-1]
        parent.child_counts[tag] = parent.child_counts.get(tag, 0) + 1
        segment = f"{tag}[{parent.child_counts[tag]}]"
        path = f"{parent.path}/{segment}" if parent.path else segment
        self.assets.append(AssetRef(kind, safe_reference(reference), alt, path))

    def finish(self) -> None:
        while len(self.stack) > 1:
            if self.stack[-1].tag in BLOCK_TAGS:
                self._flush()
            self.stack.pop()


def parse(data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
    text = decode(data, hints)
    extractor = _Extractor()
    extractor.feed(text)
    extractor.close()
    extractor.finish()
    doc = ParsedDocument(PARSER, "text/html")
    doc.blocks = extractor.blocks
    doc.asset_refs = extractor.assets
    doc.title = extractor.title
    if doc.title is None:
        for block in doc.blocks:
            if block.kind == "heading":
                doc.title = block.text
                break
    return doc


SPEC = ParserSpec(PARSER, parse)
