"""Reversible boilerplate removal (CC-25): navigation, cookie banners,
Project Gutenberg packaging, licence notices that match the card, running
headers/footers, OCR noise and scraper artifacts are removed as spans over
the before-text and can be restored byte for byte; substantive text and
licence markers naming ANOTHER licence are never removed."""

from __future__ import annotations

import itertools
import json
import sys
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures" / "normalize"
sys.path.insert(0, str(FIX))

from testkit import EXPECTED, FIXTURE_LICENCE, FIXTURE_MEDIA, RAW  # noqa: E402

from aivo_ml.corpus.normalize import boilerplate  # noqa: E402
from aivo_ml.corpus.normalize.boilerplate import (  # noqa: E402
    delete_spans,
    is_noise_line,
    remove_boilerplate,
    restore,
    spans_for_removed_items,
)
from aivo_ml.corpus.normalize.parsers import select_parser  # noqa: E402
from aivo_ml.corpus.normalize.provenance import assemble_document_text  # noqa: E402


def run(name: str, licence: str | None = None):
    doc = select_parser(FIXTURE_MEDIA[name]).parse((RAW / name).read_bytes(), {})
    before = assemble_document_text(doc)
    return (
        doc,
        before,
        remove_boilerplate(doc.blocks, before, licence or FIXTURE_LICENCE[name], doc.page_count),
    )


def run_text(text: str, licence: str = "CC-BY-4.0", media: str = "text/plain"):
    doc = select_parser(media).parse(text.encode("utf-8"), {})
    before = assemble_document_text(doc)
    return before, remove_boilerplate(doc.blocks, before, licence, doc.page_count)


@pytest.mark.parametrize("name", sorted(FIXTURE_MEDIA))
def test_every_fixture_restores_byte_for_byte_and_matches_the_golden_ledger(name: str):
    _doc, before, result = run(name)
    assert restore(result.after_text, result.removals) == before
    golden = json.loads((EXPECTED / f"{name}.golden.json").read_text(encoding="utf-8"))
    assert [(r.kind, r.page, r.item_path, r.char_start, r.char_end) for r in result.removals] == [
        (r["kind"], r["page"], r["itemPath"], r["charStart"], r["charEnd"])
        for r in golden["boilerplate"]["removals"]
    ]
    assert golden["boilerplate"]["restores"] is True


def test_gutenberg_header_and_footer_are_removed_but_the_work_is_kept():
    _doc, before, result = run("gutenberg-style.txt")
    kinds = {r.kind for r in result.removals}
    assert kinds == {"project_boilerplate"}
    assert "Project Gutenberg" not in result.after_text
    assert "START OF THE PROJECT GUTENBERG" not in result.after_text
    assert "General Terms of Use" not in result.after_text
    assert "The river ran wide and slow past the mill." in result.after_text
    assert "CHAPTER II. THE MARKET" in result.after_text
    assert "four quarters make the whole loaf" in result.after_text
    assert result.kept_blocks[0].text == "THE FIXTURE READER"
    assert restore(result.after_text, result.removals) == before


def test_html_navigation_cookie_banner_and_site_chrome_go_but_content_stays():
    _doc, before, result = run("fractions-lesson.html")
    removed = {(r.kind, r.item_path) for r in result.removals}
    assert removed == {
        ("navigation", "html[1]/body[1]/header[1]/nav[1]"),
        ("cookie_banner", "html[1]/body[1]/div[1]"),
        ("site_chrome", "html[1]/body[1]/footer[1]/p[1]"),
        ("site_chrome", "html[1]/body[1]/footer[1]/p[2]"),
        ("site_chrome", "html[1]/body[1]/footer[1]/p[3]"),
    }
    after = result.after_text
    assert "We use cookies" not in after and "Home Lessons About us" not in after
    assert "Privacy policy" not in after
    assert "A fraction names part of a whole." in after
    assert "Licensed under CC BY-NC 4.0" in after, (
        "a marker for ANOTHER licence is left for exclusions"
    )
    assert "Teacher only:" in after, "boilerplate removal never drops substantive sections"
    assert restore(after, result.removals) == before


def test_licence_notice_is_removed_only_when_it_matches_the_card():
    text = (
        "Fractions\n\nA fraction names part of a whole and is written with two numbers.\n\n"
        "This work is licensed under a Creative Commons Attribution-NonCommercial 4.0 licence.\n"
    )
    _before, mismatch = run_text(text, licence="CC-BY-4.0")
    assert mismatch.removals == [], "CC BY-NC notice under a CC BY card stays for exclusions.py"
    _before, match = run_text(text, licence="CC-BY-NC-4.0")
    assert [r.kind for r in match.removals] == ["licence_boilerplate"]
    _before, generic = run_text(
        "Title\n\nBody text that says something substantive about halves.\n\n© 2024 Fixture Ministry. Crown copyright.\n",
        licence="OGL-UK-3.0",
    )
    assert [r.kind for r in generic.removals] == ["licence_boilerplate"]


def test_running_headers_footers_and_page_numbers_on_paginated_sources():
    _doc, before, result = run("curriculum-guide.pdf")
    assert sorted((r.kind, r.page) for r in result.removals) == [
        ("running_footer", 1),
        ("running_footer", 2),
        ("running_header", 1),
        ("running_header", 2),
    ]
    assert "Fixture Curriculum Guide - Draft 2024" not in result.after_text
    assert "Page 1 of 3" not in result.after_text
    assert "This guide explains how the fixture standards are organised" in result.after_text
    assert restore(result.after_text, result.removals) == before
    _before, paged = run_text("Intro text here.\n\n1\n\fMore text here.\n\n2\n\f3\n\nThe end.\n")
    assert sorted((r.kind, r.page) for r in paged.removals) == [
        ("page_number", 3),
        ("running_footer", 1),
        ("running_footer", 2),
    ]


def test_ocr_noise_lines_are_removed_inside_a_block_and_restored_exactly():
    text = (
        "Fractions are parts of a whole.\n"
        "|||| ~~~ ;;; ,,, ^^^ |||| ~~~ ;;;\n"
        "They are written with a numerator and a denominator.\n"
    )
    before, result = run_text(text)
    assert [r.kind for r in result.removals] == ["ocr_noise"]
    assert result.kept_blocks[0].text == (
        "Fractions are parts of a whole.\nThey are written with a numerator and a denominator."
    )
    assert result.kept_blocks[0].char_start == 0, "locator still addresses the whole block"
    assert restore(result.after_text, result.removals) == before
    assert (
        is_noise_line("l l l l l l l l") and is_noise_line("� � � �") and is_noise_line("--- ---")
    )
    assert not is_noise_line("A normal line with words.")
    assert not is_noise_line("3 + 4 = 7")


def test_scraper_artifacts_and_short_nav_labels_are_removed_but_long_prose_is_not():
    prose = (
        "We use cookies to teach fractions in this lesson because a cookie can be broken into "
        "halves and quarters in front of the class, and every pupil can see that the two halves "
        "are equal; we then move on to the privacy policy of the classroom, which is a joke the "
        "pupils enjoy, before returning to the maths that the lesson is about, so that the idea "
        "of equal parts is anchored in something they have handled."
    )
    before, result = run_text(
        f"[edit]\n\nJump to navigation\n\nSkip to main content\n\n{prose}\n\nRetrieved from https://x.example/y\n\nBack to top\n"
    )
    assert prose in result.after_text
    assert sorted(r.kind for r in result.removals) == [
        "navigation",
        "navigation",
        "scraper_artifact",
        "scraper_artifact",
        "scraper_artifact",
    ]
    assert restore(result.after_text, result.removals) == before


def test_span_arithmetic_deletes_exactly_the_removed_items():
    items = ["alpha", "beta", "gamma", "delta", "epsilon"]
    sep = "\n\n"
    joined = sep.join(items)
    offsets = []
    cursor = 0
    for item in items:
        offsets.append((cursor, cursor + len(item)))
        cursor += len(item) + len(sep)
    for size in range(len(items) + 1):
        for removed in itertools.combinations(range(len(items)), size):
            spans = spans_for_removed_items(offsets, set(removed), len(sep))
            expected = sep.join(it for i, it in enumerate(items) if i not in removed)
            assert delete_spans(joined, spans) == expected, removed
            pieces = [
                boilerplate.Removal("navigation", s, e, None, "x", joined[s:e]) for s, e in spans
            ]
            assert restore(expected, pieces) == joined, removed
