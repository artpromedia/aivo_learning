"""Safe PDF text extraction via ``pypdf`` (CC-25).

Reads the text layer only — never renders, never runs anything:

  * encrypted files that do not open with an empty user password are
    refused; ACTIVE CONTENT is refused (``pdf-active-content:*``) wherever
    an action dictionary can sit — the document catalog (``/Names
    /JavaScript``, ``/AA``, ``/OpenAction``), every page's ``/AA``, every
    annotation's ``/A`` / ``/AA`` (and their ``/Next`` chains) and every
    AcroForm field's ``/A`` / ``/AA`` — when the action type ``/S`` is
    ``/JavaScript``, ``/Launch``, ``/ImportData`` or ``/SubmitForm``.
    pypdf never executes any of these; the refusal is a posture, stated
    exactly so it is not overstated. Other action types (``/URI``, ``/GoTo``
    …) are accepted and never followed. Embedded files and file-attachment
    annotations are ignored and reported;
  * a page count above ``hints["maxPages"]`` is refused before any page
    is touched (decompression-bomb posture);
  * image XObjects are enumerated from each page's resources WITHOUT
    decoding them, so a 1x1 fixture and a 100 MB scan cost the same;
  * a page with images and no text layer is an OCR NEED — the pipeline
    records an ``OcrHookRecord`` with ``detector="none"`` and a review-queue
    row. No OCR engine is emulated here; the hook interface is the
    deliverable, a real engine is a separately reviewed change.

The parser identity carries the pypdf version: a library upgrade changes
extraction and therefore yields a new derived version.

1.1.0 — page / annotation / AcroForm action dictionaries inspected.
"""

from __future__ import annotations

import io
from collections.abc import Mapping
from typing import Any

from ..schemas import ParserIdentity
from .base import AssetRef, OcrNeed, ParsedBlock, ParsedDocument, ParseRefused, ParserSpec
from .text_parser import classify_paragraph

try:
    import pypdf
except ImportError:  # pragma: no cover - exercised only where pypdf is absent
    pypdf = None  # type: ignore[assignment]

PYPDF_VERSION: str | None = getattr(pypdf, "__version__", None) if pypdf is not None else None
PARSER = ParserIdentity("pdf-pypdf", f"1.1.0+pypdf{PYPDF_VERSION or '-unavailable'}")

DEFAULT_MAX_PAGES = 2000


def pypdf_available() -> bool:
    return pypdf is not None


def _catalog_issues(reader: Any) -> tuple[list[str], list[str]]:
    """(refusals, warnings) from the document catalog only."""
    refusals: list[str] = []
    warnings: list[str] = []
    try:
        root = reader.trailer["/Root"].get_object()
    except Exception as exc:
        return [f"pdf-catalog-unreadable:{type(exc).__name__}"], warnings
    names = root.get("/Names")
    if names is not None:
        try:
            names = names.get_object()
            if "/JavaScript" in names:
                refusals.append("pdf-active-content:javascript")
            if "/EmbeddedFiles" in names:
                warnings.append("embedded-files-ignored")
        except Exception as exc:
            refusals.append(f"pdf-names-unreadable:{type(exc).__name__}")
    if "/AA" in root:
        refusals.append("pdf-active-content:additional-actions")
    open_action = root.get("/OpenAction")
    if open_action is not None:
        try:
            action = open_action.get_object()
            if hasattr(action, "get") and str(action.get("/S")) == "/JavaScript":
                refusals.append("pdf-active-content:open-action-javascript")
        except Exception as exc:
            refusals.append(f"pdf-open-action-unreadable:{type(exc).__name__}")
    return refusals, warnings


#: Action types that run or launch something. pypdf never executes them;
#: the parser refuses so the derived zone never carries a file that would.
ACTIVE_ACTION_TYPES: frozenset[str] = frozenset(
    {"/JavaScript", "/Launch", "/ImportData", "/SubmitForm"}
)
_ACTION_CHAIN_LIMIT = 32


def _action_types(action: Any) -> list[str]:
    """Every ``/S`` in an action dictionary and its ``/Next`` chain (bounded)."""
    found: list[str] = []
    seen = 0
    queue: list[Any] = [action]
    while queue and seen < _ACTION_CHAIN_LIMIT:
        seen += 1
        current = queue.pop(0)
        try:
            current = current.get_object()
        except Exception:
            return ["/<unreadable>"]
        if isinstance(current, (list, tuple)):
            queue.extend(current)
            continue
        if not hasattr(current, "get"):
            continue
        kind = current.get("/S")
        if kind is not None:
            found.append(str(kind))
        nxt = current.get("/Next")
        if nxt is not None:
            queue.append(nxt)
    return found


def _active_types_in(holder: Any) -> list[str]:
    """Active action types under a dictionary's ``/A`` and ``/AA`` entries."""
    active: list[str] = []
    action = holder.get("/A")
    if action is not None:
        active.extend(t for t in _action_types(action) if t in ACTIVE_ACTION_TYPES or "<" in t)
    aa = holder.get("/AA")
    if aa is not None:
        try:
            aa = aa.get_object()
        except Exception:
            return [*active, "/<unreadable>"]
        if hasattr(aa, "values"):
            for trigger in aa.values():
                active.extend(
                    t for t in _action_types(trigger) if t in ACTIVE_ACTION_TYPES or "<" in t
                )
    return active


def _page_and_form_issues(reader: Any, page_count: int) -> tuple[list[str], list[str]]:
    """(refusals, warnings) from page ``/AA``, annotation ``/A``/``/AA`` and
    AcroForm field actions. Dictionaries only — no content stream is read."""
    refusals: list[str] = []
    warnings: list[str] = []
    for number in range(1, page_count + 1):
        try:
            page = reader.pages[number - 1]
        except Exception as exc:
            refusals.append(f"pdf-page-unreadable:{number}:{type(exc).__name__}")
            continue
        for kind in _active_types_in(page):
            refusals.append(f"pdf-active-content:page:{number}:{kind.lstrip('/').lower()}")
        annots = page.get("/Annots")
        if annots is None:
            continue
        try:
            annots = annots.get_object()
        except Exception as exc:
            refusals.append(f"pdf-annotations-unreadable:{number}:{type(exc).__name__}")
            continue
        for index, ref in enumerate(annots if isinstance(annots, (list, tuple)) else []):
            try:
                annot = ref.get_object()
            except Exception as exc:
                refusals.append(f"pdf-annotation-unreadable:{number}:{index}:{type(exc).__name__}")
                continue
            if not hasattr(annot, "get"):
                continue
            if str(annot.get("/Subtype")) == "/FileAttachment":
                warnings.append(f"page:{number}:file-attachment-annotation-ignored")
            for kind in _active_types_in(annot):
                refusals.append(
                    f"pdf-active-content:page:{number}:annotation:{index}:{kind.lstrip('/').lower()}"
                )
    try:
        root = reader.trailer["/Root"].get_object()
        form = root.get("/AcroForm")
    except Exception as exc:
        return [*refusals, f"pdf-catalog-unreadable:{type(exc).__name__}"], warnings
    if form is not None:
        try:
            form = form.get_object()
            fields = list(form.get("/Fields") or [])
        except Exception as exc:
            return [*refusals, f"pdf-acroform-unreadable:{type(exc).__name__}"], warnings
        seen = 0
        while fields and seen < 10000:
            seen += 1
            try:
                field_obj = fields.pop(0).get_object()
            except Exception as exc:
                refusals.append(f"pdf-acroform-field-unreadable:{type(exc).__name__}")
                continue
            if not hasattr(field_obj, "get"):
                continue
            for kind in _active_types_in(field_obj):
                refusals.append(f"pdf-active-content:acroform-field:{kind.lstrip('/').lower()}")
            kids = field_obj.get("/Kids")
            if kids is not None:
                try:
                    fields.extend(list(kids.get_object()))
                except Exception as exc:
                    refusals.append(f"pdf-acroform-kids-unreadable:{type(exc).__name__}")
    return refusals, warnings


def _image_xobjects(page: Any) -> list[str]:
    resources = page.get("/Resources")
    if resources is None:
        return []
    resources = resources.get_object()
    xobjects = resources.get("/XObject")
    if xobjects is None:
        return []
    xobjects = xobjects.get_object()
    names: list[str] = []
    for name in sorted(str(k) for k in xobjects):
        obj = xobjects[name].get_object()
        if str(obj.get("/Subtype")) == "/Image":
            names.append(name)
    return names


_SENTENCE_END = ".!?:;"


def blocks_from_page_text(text: str, page: int) -> list[ParsedBlock]:
    """Blocks for one page of a text layer, which carries no paragraph
    breaks: the first and last non-blank lines of a page stand alone
    (running header / footer candidates), heading-shaped lines stand
    alone, and other lines accumulate until one ends a sentence or a
    blank line intervenes. Locators are ``page:N/line:A-B`` (page-local)."""
    lines = text.split("\n")
    indexed = [(i + 1, ln.rstrip()) for i, ln in enumerate(lines)]
    non_blank = [i for i, ln in indexed if ln.strip()]
    if not non_blank:
        return []
    first, last = non_blank[0], non_blank[-1]
    blocks: list[ParsedBlock] = []
    run: list[tuple[int, str]] = []

    def flush() -> None:
        if not run:
            return
        body = "\n".join(ln for _, ln in run)
        kind, level, cleaned = classify_paragraph(body)
        blocks.append(
            ParsedBlock(
                kind, cleaned.strip(), f"page:{page}/line:{run[0][0]}-{run[-1][0]}", page, level
            )
        )
        run.clear()

    for number, line in indexed:
        if not line.strip():
            flush()
            continue
        standalone = number in (first, last) and first != last
        kind, _level, _cleaned = classify_paragraph(line.strip())
        if standalone or kind == "heading":
            flush()
            run.append((number, line))
            flush()
            continue
        run.append((number, line))
        if line.strip()[-1] in _SENTENCE_END:
            flush()
    flush()
    return blocks


def parse(data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
    if pypdf is None:
        raise ParseRefused(["pypdf-not-importable"])
    max_pages = int(hints.get("maxPages", DEFAULT_MAX_PAGES))
    try:
        reader = pypdf.PdfReader(io.BytesIO(data), strict=False)
    except Exception as exc:
        raise ParseRefused([f"invalid-pdf:{type(exc).__name__}"]) from None
    if reader.is_encrypted:
        try:
            opened = reader.decrypt("")
        except Exception as exc:
            raise ParseRefused([f"encrypted:{type(exc).__name__}"]) from None
        if not opened:
            raise ParseRefused(["encrypted:no-empty-user-password"])
    refusals, warnings = _catalog_issues(reader)
    if refusals:
        raise ParseRefused(refusals)
    try:
        page_count = len(reader.pages)
    except Exception as exc:
        raise ParseRefused([f"invalid-pdf:pages:{type(exc).__name__}"]) from None
    if page_count > max_pages:
        raise ParseRefused([f"too-many-pages:{page_count}>{max_pages}"])
    action_refusals, action_warnings = _page_and_form_issues(reader, page_count)
    if action_refusals:
        raise ParseRefused(action_refusals)
    doc = ParsedDocument(PARSER, "application/pdf", page_count=page_count)
    doc.warnings.extend(warnings)
    doc.warnings.extend(action_warnings)
    for number in range(1, page_count + 1):
        page = reader.pages[number - 1]
        try:
            text = page.extract_text() or ""
        except Exception as exc:
            doc.warnings.append(f"page:{number}:text-extraction-failed:{type(exc).__name__}")
            text = ""
        try:
            images = _image_xobjects(page)
        except Exception as exc:
            doc.warnings.append(f"page:{number}:image-enumeration-failed:{type(exc).__name__}")
            images = []
        for name in images:
            path = f"page:{number}/xobject:{name}"
            doc.asset_refs.append(AssetRef("image", path, "", path, number))
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        if text.strip():
            doc.blocks.extend(blocks_from_page_text(text, number))
        elif images:
            doc.ocr_needs.append(OcrNeed(number, "no-text-layer-image-only-page"))
        else:
            doc.warnings.append(f"page:{number}:blank")
    for block in doc.blocks:
        if block.kind == "heading":
            doc.title = block.text
            break
    return doc


SPEC = ParserSpec(PARSER, parse)
