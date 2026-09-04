"""Deterministic parsers (CC-25): golden page/item-level output for every
fixture format, cross-format equality of standards records, and the
fail-closed refusals (DTD, encrypted/active PDFs, missing columns)."""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures" / "normalize"
sys.path.insert(0, str(FIX))

from testkit import EXPECTED, FIXTURE_MEDIA, RAW, golden_view  # noqa: E402

from aivo_ml.corpus.normalize.parsers import (  # noqa: E402
    MEDIA_TYPES,
    ParseRefused,
    UnsupportedMediaType,
    normalize_media_type,
    parser_identities,
    pdf_parser,
    safe_reference,
    select_parser,
)
from aivo_ml.corpus.normalize.parsers.base import (  # noqa: E402
    StructuredRecord,
    build_hierarchy,
)
from aivo_ml.corpus.normalize.parsers.text_parser import classify_paragraph  # noqa: E402

#: The PDF parser needs ``pypdf`` (pinned in ml/requirements-dev.txt, which
#: the CI python-validate job installs). Only the PDF-specific cases below
#: skip — visibly, with this reason — when it is absent; every other parser
#: test runs regardless.
PYPDF_REASON = (
    "pypdf is not importable: the PDF parser refuses (pin pypdf in ml/requirements-dev.txt)"
)


def require_pypdf():
    return pytest.importorskip("pypdf", reason=PYPDF_REASON)


def golden(name: str) -> dict:
    return json.loads((EXPECTED / f"{name}.golden.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("name", sorted(FIXTURE_MEDIA))
def test_golden_page_and_item_level_output_is_pinned(name: str):
    if name.endswith(".pdf"):
        require_pypdf()
    data = (RAW / name).read_bytes()
    expected = golden(name)
    assert expected["rawSha256"] == golden_view(name, data)["rawSha256"], "fixture bytes changed"
    assert golden_view(name, data) == expected, (
        f"{name}: parser/boilerplate output drifted from the reviewed golden "
        "(regenerate with build_fixtures.py only after review)"
    )


@pytest.mark.parametrize("name", sorted(FIXTURE_MEDIA))
def test_parsing_is_deterministic(name: str):
    if name.endswith(".pdf"):
        require_pypdf()
    data = (RAW / name).read_bytes()
    assert golden_view(name, data) == golden_view(name, data)


def test_html_parser_tags_regions_quotes_licence_links_and_assets():
    doc = select_parser("text/html; charset=utf-8").parse(
        (RAW / "fractions-lesson.html").read_bytes(), {}
    )
    assert doc.title == "Fractions: parts of a whole — Fixture OER"
    by_path = {b.item_path: b for b in doc.blocks}
    assert by_path["html[1]/body[1]/header[1]/nav[1]"].attrs["region"] == "navigation"
    assert by_path["html[1]/body[1]/div[1]"].attrs["region"] == "cookie_banner"
    assert by_path["html[1]/body[1]/footer[1]/p[1]"].attrs["region"] == "site_chrome"
    quote = by_path["html[1]/body[1]/main[1]/blockquote[1]"]
    assert quote.kind == "quote" and quote.attrs["quoted"] == "1"
    assert "Licensed under CC BY-NC 4.0" in quote.text
    assert by_path["html[1]/body[1]/main[1]/h1[1]"].kind == "heading"
    assert by_path["html[1]/body[1]/main[1]/h1[1]"].level == 1
    assert by_path["html[1]/body[1]/main[1]/dl[1]/dt[1]"].kind == "term"
    assert by_path["html[1]/body[1]/main[1]/dl[1]/dd[1]"].kind == "definition"
    assert "region" not in by_path["html[1]/body[1]/main[1]/p[1]"].attrs
    assert by_path["html[1]/body[1]/footer[1]/p[2]"].attrs["links"] == "/privacy /terms /sitemap"
    assert "links" not in by_path["html[1]/body[1]/main[1]/p[17]"].attrs, "a bare URL is text"
    kinds = [(a.kind, a.reference, a.alt_text) for a in doc.asset_refs]
    assert kinds == [
        ("logo", "/static/fixture-oer-logo.svg", "Fixture OER logo"),
        (
            "image",
            "https://fixture.example.invalid/assets/bakery.jpg",
            "A tray of bread rolls at a bakery",
        ),
    ]
    texts = " ".join(b.text for b in doc.blocks)
    assert "dataLayer" not in texts and "tracker" not in texts, "script content is never text"


def _records(name: str) -> list[StructuredRecord]:
    return (
        select_parser(FIXTURE_MEDIA[name]).parse((RAW / name).read_bytes(), {}).structured_records
    )


def _core(record: StructuredRecord) -> tuple:
    return (
        record.code,
        record.hierarchy_path,
        record.parent_code,
        record.grade,
        record.subject,
        record.strand,
        record.description,
        record.notes,
        record.effective_from,
        record.effective_until,
        tuple(r["targetCode"] for r in record.cross_references),
    )


def test_json_xml_and_csv_exports_yield_the_same_standards_records():
    json_records = [_core(r) for r in _records("standards.json")]
    assert [_core(r) for r in _records("standards.xml")] == json_records
    assert [_core(r) for r in _records("standards.csv")] == json_records
    by_code = {r[0]: r for r in json_records}
    assert set(by_code) == {
        "FX.M.K.CC",
        "FX.M.K.CC.1",
        "FX.M.K.CC.2",
        "FX.M.1.NF",
        "FX.M.1.NF.1",
        "FX.M.1.NF.2",
    }
    assert by_code["FX.M.K.CC.1"][1] == ("FX.M.K.CC", "FX.M.K.CC.1")
    assert by_code["FX.M.K.CC.1"][10] == ("OTHER.K.CC.A.1",), "official cross-reference kept"
    assert by_code["FX.M.K.CC.2"][7] == "Instead of having to begin at 1."
    assert by_code["FX.M.1.NF.1"][9] == "2029-08-31"
    assert by_code["FX.M.1.NF.2"][3] is None, "a missing grade is NOT inferred from the parent"
    assert by_code["FX.M.1.NF"][3] == "1"


def test_json_cross_reference_authority_survives_where_the_format_carries_it():
    json_refs = _records("standards.json")[1].cross_references
    assert json_refs == [
        {
            "targetCode": "OTHER.K.CC.A.1",
            "targetAuthorityId": "fx-other-authority",
            "relation": "official-crosswalk",
            "note": None,
        }
    ]
    xml_refs = _records("standards.xml")[1].cross_references
    assert xml_refs == json_refs


def test_json_parser_never_invents_a_code_and_honours_hints():
    parser = select_parser("application/json")
    doc = parser.parse(
        b'{"items": [{"statement": "orphan"}, {"code": "A", "statement": "ok"}]}', {}
    )
    assert doc.warnings == ["record-without-code:/items/0"]
    assert [r.code for r in doc.structured_records] == ["A"]
    doc = parser.parse(
        b'{"payload": {"rows": [{"ref": "B.1", "desc": "Text", "yeargroup": "3"}]}}',
        {
            "recordsPath": "/payload/rows",
            "fieldMap": {"code": "ref", "description": "desc", "grade": "yearGroup"},
        },
    )
    record = doc.structured_records[0]
    assert (record.code, record.description, record.grade) == ("B.1", "Text", "3")
    assert record.item_path == "/payload/rows/0"
    assert record.text_item_path == "/payload/rows/0/desc"
    with pytest.raises(ParseRefused, match="fieldMap:unknown-target"):
        parser.parse(b"[]", {"fieldMap": {"mood": "x"}})
    with pytest.raises(ParseRefused, match="no-records-list"):
        parser.parse(b'{"meta": 1}', {})
    with pytest.raises(ParseRefused, match="invalid-json"):
        parser.parse(b"{", {})


def test_json_explicit_parent_wins_over_nesting_and_cycles_are_cut():
    doc = select_parser("application/json").parse(
        b'[{"code": "X", "statement": "x", "children": [{"code": "Y", "statement": "y", "parent": "Z"}]},'
        b' {"code": "Z", "statement": "z", "parent": "Y"}]',
        {},
    )
    by_code = {r.code: r for r in doc.structured_records}
    assert by_code["Y"].parent_code == "Z"
    assert by_code["Y"].hierarchy_path[-1] == "Y"
    assert len(by_code["Y"].hierarchy_path) <= 4, "cycle Y→Z→Y is cut, not walked forever"


def test_xml_parser_refuses_dtd_and_entities_and_bad_xml():
    parser = select_parser("text/xml")
    with pytest.raises(ParseRefused, match="dtd-or-entity-declaration-refused"):
        parser.parse(b'<!DOCTYPE x [<!ENTITY a "aaaa">]><x>&a;</x>', {})
    with pytest.raises(ParseRefused, match="dtd-or-entity-declaration-refused"):
        parser.parse(b'<x><!ENTITY b "b"></x>', {})
    with pytest.raises(ParseRefused, match="invalid-xml"):
        parser.parse(b"<x><y></x>", {})


def test_xml_parser_strips_namespaces_and_uses_record_tag_hint():
    doc = select_parser("application/xml").parse(
        b'<f:root xmlns:f="urn:fx"><f:item f:code="Q.1"><f:statement>Hello</f:statement></f:item></f:root>',
        {},
    )
    assert [(r.code, r.description, r.item_path) for r in doc.structured_records] == [
        ("Q.1", "Hello", "/root[1]/item[1]")
    ]
    doc = select_parser("application/xml").parse(
        b"<r><std id='S'><text>T</text></std><note id='N'><text>ignored</text></note></r>",
        {"recordTag": "std"},
    )
    assert [r.code for r in doc.structured_records] == ["S"]


def test_csv_parser_refuses_without_code_or_description_columns_and_reports_blank_rows():
    parser = select_parser("text/csv")
    with pytest.raises(ParseRefused, match="no-code-column"):
        parser.parse(b"Name,Description\nx,y\n", {})
    with pytest.raises(ParseRefused, match="no-description-column"):
        parser.parse(b"Code,Grade\nA,1\n", {})
    with pytest.raises(ParseRefused, match="missing-header-row"):
        parser.parse(b"", {})
    doc = parser.parse(b"Code,Statement\nA,first\n,\n,second-without-code\n", {})
    assert doc.warnings == ["blank-row:row:3", "record-without-code:row:4"]
    assert [r.item_path for r in doc.structured_records] == ["row:2"]
    tsv = select_parser("text/tab-separated-values").parse(b"Code\tStatement\nA\tone\n", {})
    assert tsv.structured_records[0].description == "one"


def test_text_parser_pages_lines_headings_and_lists():
    doc = select_parser("text/markdown").parse(
        b"# Title\n\nCHAPTER ONE\n\nA sentence. Another one.\n\n- alpha\n- beta\n\n\fPage two.\n",
        {},
    )
    assert doc.page_count == 2
    assert [(b.kind, b.level, b.page, b.item_path) for b in doc.blocks] == [
        ("heading", 1, 1, "page:1/line:1-1"),
        ("heading", 1, 1, "page:1/line:3-3"),
        ("paragraph", None, 1, "page:1/line:5-5"),
        ("list_item", None, 1, "page:1/line:7-7"),
        ("list_item", None, 1, "page:1/line:8-8"),
        ("paragraph", None, 2, "page:2/line:10-10"),
    ]
    assert doc.blocks[0].text == "Title"
    assert classify_paragraph("2.3 Reading a code")[:2] == ("heading", 2)
    assert classify_paragraph("Lesson 4: Fractions")[:2] == ("heading", 2)
    assert classify_paragraph("This is a sentence.")[0] == "paragraph"
    with pytest.raises(ParseRefused, match="undecodable"):
        select_parser("text/plain").parse(b"\xff\xfe", {})


def test_pdf_parser_extracts_pages_enumerates_images_and_flags_ocr_needs():
    pypdf = require_pypdf()
    doc = select_parser("application/pdf").parse((RAW / "curriculum-guide.pdf").read_bytes(), {})
    assert doc.page_count == 3
    assert doc.parser.name == "pdf-pypdf"
    assert doc.parser.version == f"1.1.0+pypdf{pypdf.__version__}"
    assert {b.page for b in doc.blocks} == {1, 2}
    first_lines = [b.text for b in doc.blocks if b.item_path.endswith("/line:1-1")]
    assert first_lines == ["Fixture Curriculum Guide - Draft 2024"] * 2
    assert [b.text for b in doc.blocks if b.kind == "heading"] == [
        "1. Purpose",
        "2. Reading a code",
    ]
    assert [(a.kind, a.page, a.item_path) for a in doc.asset_refs] == [
        ("image", 3, "page:3/xobject:/Im1")
    ]
    assert [(o.page, o.reason) for o in doc.ocr_needs] == [(3, "no-text-layer-image-only-page")]


def _pdf_with(extra_catalog: bytes = b"", encrypt_password: str | None = None) -> bytes:
    pypdf = require_pypdf()
    writer = pypdf.PdfWriter()
    writer.add_blank_page(width=200, height=200)
    if encrypt_password is not None:
        writer.encrypt(encrypt_password, algorithm="RC4-128")
    buffer = io.BytesIO()
    writer.write(buffer)
    data = buffer.getvalue()
    if extra_catalog:
        data = data.replace(b"/Type /Catalog", b"/Type /Catalog " + extra_catalog, 1)
    return data


def test_pdf_parser_refuses_encrypted_active_and_oversized_documents():
    require_pypdf()
    parser = select_parser("application/pdf")
    with pytest.raises(ParseRefused, match="encrypted"):
        parser.parse(_pdf_with(encrypt_password="secret"), {})
    with pytest.raises(ParseRefused, match="pdf-active-content:open-action-javascript"):
        parser.parse(_pdf_with(b"/OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >>"), {})
    with pytest.raises(ParseRefused, match="pdf-active-content:additional-actions"):
        parser.parse(_pdf_with(b"/AA << >>"), {})
    with pytest.raises(ParseRefused, match="too-many-pages:3>1"):
        parser.parse((RAW / "curriculum-guide.pdf").read_bytes(), {"maxPages": 1})
    with pytest.raises(ParseRefused, match="invalid-pdf"):
        parser.parse(b"%PDF-1.4 garbage", {})
    assert pdf_parser.pypdf_available()


def test_media_type_registry_and_safe_references():
    assert normalize_media_type("Text/HTML; charset=UTF-8") == "text/html"
    assert select_parser("application/xhtml+xml").identity.name == "html"
    with pytest.raises(UnsupportedMediaType):
        select_parser("application/zip")
    names = [p.name for p in parser_identities()]
    assert names == sorted(names)
    assert {"csv-standards", "html", "json-standards", "pdf-pypdf", "text", "xml-standards"} == set(
        names
    )
    assert set(MEDIA_TYPES) >= {"application/json", "text/csv", "text/html", "application/pdf"}
    assert safe_reference("https://user:pw@host.example/path/x.jpg?sig=1#frag") == (
        "https://host.example/path/x.jpg"
    )
    assert safe_reference("/relative/img.png?token=abc") == "/relative/img.png"


def test_build_hierarchy_keeps_stated_parents_even_when_absent():
    records = [StructuredRecord("C", "c", "/0", parent_code="B")]
    build_hierarchy(records)
    assert records[0].hierarchy_path == ("B", "C")


def test_html_blockquote_and_q_ancestors_mark_every_inner_block_quoted():
    """The standard ``<blockquote><p>…</p></blockquote>`` (and ``<blockquote>
    <ul><li>``) forms: quoted-ness comes from the ancestor chain, not only
    from the flushed frame being the blockquote itself."""
    doc = select_parser("text/html").parse(
        b"""<html><body><main>
<blockquote><p>Half a loaf is better than none.</p><p>Second paragraph.</p></blockquote>
<blockquote><ul><li>quoted item</li></ul></blockquote>
<blockquote>bare text<p>nested after bare</p></blockquote>
<p>Plain <q>inline quote</q> text.</p>
<p>Not quoted at all.</p>
</main></body></html>""",
        {},
    )
    quoted = {b.item_path: b.kind for b in doc.blocks if b.attrs.get("quoted") == "1"}
    assert quoted == {
        "html[1]/body[1]/main[1]/blockquote[1]/p[1]": "paragraph",
        "html[1]/body[1]/main[1]/blockquote[1]/p[2]": "paragraph",
        "html[1]/body[1]/main[1]/blockquote[2]/ul[1]/li[1]": "list_item",
        "html[1]/body[1]/main[1]/blockquote[3]": "quote",
        "html[1]/body[1]/main[1]/blockquote[3]/p[1]": "paragraph",
        "html[1]/body[1]/main[1]/p[1]": "paragraph",
    }
    plain = {b.item_path: b for b in doc.blocks}["html[1]/body[1]/main[1]/p[2]"]
    assert "quoted" not in plain.attrs and plain.text == "Not quoted at all."
    assert doc.parser.version == "1.1.0"


def test_html_list_items_and_definitions_keep_structure_when_wrapping_paragraphs():
    """``li``/``dt``/``dd`` are closed only by a sibling of their family; a
    nested ``p`` keeps the list path and takes the item's kind."""
    doc = select_parser("text/html").parse(
        b"""<html><body><main>
<ul><li><p>Alpha</p></li><li><p>Beta</p><p>Beta two</p></li><li>Gamma<ul><li>Nested</li></ul></li><li>Delta<li>Epsilon</ul>
<dl><dt>Term</dt><dd><p>Definition</p></dd><dt>T2<dd>D2</dl>
<p>one<p>two
</main></body></html>""",
        {},
    )
    assert [(b.kind, b.item_path, b.text) for b in doc.blocks] == [
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[1]/p[1]", "Alpha"),
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[2]/p[1]", "Beta"),
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[2]/p[2]", "Beta two"),
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[3]", "Gamma"),
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[3]/ul[1]/li[1]", "Nested"),
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[4]", "Delta"),
        ("list_item", "html[1]/body[1]/main[1]/ul[1]/li[5]", "Epsilon"),
        ("term", "html[1]/body[1]/main[1]/dl[1]/dt[1]", "Term"),
        ("definition", "html[1]/body[1]/main[1]/dl[1]/dd[1]/p[1]", "Definition"),
        ("term", "html[1]/body[1]/main[1]/dl[1]/dt[2]", "T2"),
        ("definition", "html[1]/body[1]/main[1]/dl[1]/dd[2]", "D2"),
        ("paragraph", "html[1]/body[1]/main[1]/p[1]", "one"),
        ("paragraph", "html[1]/body[1]/main[1]/p[2]", "two"),
    ]


def test_html_table_cells_carry_table_path_row_ordinal_and_header_flag():
    doc = select_parser("text/html").parse(
        b"""<html><body><main>
<table><thead><tr><th>Question</th><th>Answer</th></tr></thead><tbody><tr><td>1</td><td>four</td></tr></tbody></table>
<table><tr><td>a</td></tr><tr><td>b</td></tr></table>
</main></body></html>""",
        {},
    )
    t1, t2 = "html[1]/body[1]/main[1]/table[1]", "html[1]/body[1]/main[1]/table[2]"
    assert [
        (b.kind, b.text, b.attrs.get("table"), b.attrs.get("row"), b.attrs.get("header"))
        for b in doc.blocks
    ] == [
        ("table_cell", "Question", t1, "1", "1"),
        ("table_cell", "Answer", t1, "1", "1"),
        ("table_cell", "1", t1, "2", None),
        ("table_cell", "four", t1, "2", None),
        ("table_cell", "a", t2, "1", None),
        ("table_cell", "b", t2, "2", None),
    ]


def _pdf_with_actions(
    page_aa: str | None = None, annot_action: str | None = None, field_action: str | None = None
) -> bytes:
    """A one-page PDF built with pypdf's object API (pinned 6.16.2) carrying
    an action where the reviewer's probe put them: page ``/AA``, a Link
    annotation's ``/A``, an AcroForm field's ``/AA``."""
    pypdf = require_pypdf()
    from pypdf.generic import (
        ArrayObject,
        DictionaryObject,
        NameObject,
        NumberObject,
        TextStringObject,
    )

    writer = pypdf.PdfWriter()
    page = writer.add_blank_page(width=200, height=200)
    if page_aa:
        page[NameObject("/AA")] = DictionaryObject(
            {
                NameObject("/O"): DictionaryObject(
                    {
                        NameObject("/S"): NameObject(page_aa),
                        NameObject("/JS"): TextStringObject("app.alert(1)"),
                    }
                )
            }
        )
    if annot_action:
        annot = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Annot"),
                NameObject("/Subtype"): NameObject("/Link"),
                NameObject("/Rect"): ArrayObject([NumberObject(0)] * 4),
                NameObject("/A"): DictionaryObject(
                    {
                        NameObject("/S"): NameObject(annot_action),
                        NameObject("/F"): TextStringObject("x"),
                    }
                ),
            }
        )
        page[NameObject("/Annots")] = ArrayObject([writer._add_object(annot)])
    if field_action:
        field = DictionaryObject(
            {
                NameObject("/FT"): NameObject("/Btn"),
                NameObject("/T"): TextStringObject("b"),
                NameObject("/AA"): DictionaryObject(
                    {
                        NameObject("/U"): DictionaryObject(
                            {NameObject("/S"): NameObject(field_action)}
                        )
                    }
                ),
            }
        )
        writer._root_object[NameObject("/AcroForm")] = DictionaryObject(
            {NameObject("/Fields"): ArrayObject([writer._add_object(field)])}
        )
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def test_pdf_parser_refuses_page_annotation_and_form_actions_but_accepts_links():
    require_pypdf()
    parser = select_parser("application/pdf")
    for kwargs, reason in (
        ({"page_aa": "/JavaScript"}, "pdf-active-content:page:1:javascript"),
        ({"annot_action": "/JavaScript"}, "pdf-active-content:page:1:annotation:0:javascript"),
        ({"annot_action": "/Launch"}, "pdf-active-content:page:1:annotation:0:launch"),
        ({"annot_action": "/ImportData"}, "pdf-active-content:page:1:annotation:0:importdata"),
        ({"field_action": "/SubmitForm"}, "pdf-active-content:acroform-field:submitform"),
    ):
        with pytest.raises(ParseRefused) as info:
            parser.parse(_pdf_with_actions(**kwargs), {})
        assert info.value.issues == [reason], kwargs
    # a plain link is not active content: accepted, never followed
    doc = parser.parse(_pdf_with_actions(annot_action="/URI"), {})
    assert doc.warnings == ["page:1:blank"] and doc.blocks == []
    assert doc.parser.version.startswith("1.1.0+pypdf")
    assert (
        frozenset({"/JavaScript", "/Launch", "/ImportData", "/SubmitForm"})
        == pdf_parser.ACTIVE_ACTION_TYPES
    )
