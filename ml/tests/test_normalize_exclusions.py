"""Third-party / assessment / teacher-only / licence-marker / trademark /
PII detection and the card-scope grammar (CC-25)."""

from __future__ import annotations

import pytest

from aivo_ml.corpus.normalize import exclusions, pii
from aivo_ml.corpus.normalize.exclusions import (
    Scope,
    ScopeEntry,
    asset_matches_card,
    licence_family,
    licence_markers,
    link_descendants_to_scopes,
    marker_compatible,
    parse_scope,
    same_reference,
    scope_matches_asset,
    scope_matches_text,
    split_answer_key,
    text_findings,
)
from aivo_ml.corpus.normalize.parsers.base import AssetRef


def kinds(findings):
    return sorted((f.kind, f.disposition) for f in findings)


def test_licence_markers_report_the_most_specific_family():
    assert licence_markers("Licensed under CC BY-NC 4.0 by the society") == ["CC-BY-NC"]
    assert licence_markers("Creative Commons Attribution 4.0 International") == ["CC-BY"]
    assert licence_markers("CC BY-NC-SA 3.0") == ["CC-BY-NC-SA"]
    assert licence_markers("https://creativecommons.org/licenses/by-nc-nd/4.0/") == ["CC-BY-NC-ND"]
    assert licence_markers("Open Government Licence v3.0") == ["OGL"]
    assert licence_markers("© 2020 Someone. All rights reserved.") == ["all-rights-reserved"]
    assert licence_markers("Photograph reproduced with kind permission of X") == [
        "used-with-permission"
    ]
    assert licence_markers("Plain lesson text about halves.") == []


def test_marker_compatibility_never_widens():
    assert licence_family("CC-BY-4.0") == "CC-BY"
    assert licence_family("CC-BY-3.0-US") == "CC-BY"
    assert licence_family("CC-BY-NC-SA-4.0") == "CC-BY-NC-SA"
    assert licence_family("OGL-UK-3.0") == "OGL"
    assert marker_compatible("CC-BY", "CC-BY-4.0")
    assert not marker_compatible("CC-BY-NC", "CC-BY-4.0")
    assert not marker_compatible("CC-BY", "CC-BY-NC-4.0"), "a wider marker under a narrower card"
    assert not marker_compatible("all-rights-reserved", "CC-BY-4.0")
    assert not marker_compatible("used-with-permission", "public-domain")


def test_assessment_teacher_only_and_external_passages_are_quarantined():
    findings = text_findings(
        "1. Either half. 2. (a).", "Answer key", ("Practice",), False, "CC-BY-4.0", "does_not_apply"
    )
    assert kinds(findings) == [("assessment_or_answer_key", "quarantined")]
    assert findings[0].withheld == ("training", "reference_text")
    for heading in ("Mark scheme", "End-of-unit test", "Quiz 3", "Solutions"):
        assert any(
            f.kind == "assessment_or_answer_key"
            for f in text_findings("x", heading, (), False, "CC-BY-4.0", "does_not_apply")
        )
    teacher = text_findings(
        "Teacher only: fold strips first.",
        None,
        ("Resources",),
        False,
        "CC-BY-4.0",
        "does_not_apply",
    )
    assert kinds(teacher) == [("teacher_only", "quarantined")]
    assert any(
        f.kind == "teacher_only"
        for f in text_findings("x", "Teacher's guide", (), False, "CC-BY-4.0", "does_not_apply")
    )
    assert any(
        f.kind == "teacher_only"
        for f in text_findings(
            "Do not distribute to students.", None, (), False, "CC-BY-4.0", "does_not_apply"
        )
    )
    quoted = text_findings(
        "Half a loaf is better than none.", None, (), True, "CC-BY-4.0", "does_not_apply"
    )
    assert kinds(quoted) == [("external_passage", "quarantined")]
    marker = text_findings(
        "Excerpt from a novel by somebody else.", None, (), False, "CC-BY-4.0", "does_not_apply"
    )
    assert kinds(marker) == [("external_passage", "quarantined")]


def test_separately_licensed_components_and_trademarks():
    nc = text_findings(
        "Poem licensed under CC BY-NC 4.0.", None, (), False, "CC-BY-4.0", "does_not_apply"
    )
    assert kinds(nc) == [("separately_licensed_component", "quarantined")]
    assert nc[0].reason == "licence-marker:CC-BY-NC:card-licence:CC-BY-4.0"
    same = text_findings(
        "This lesson is CC BY 4.0.", None, (), False, "CC-BY-4.0", "does_not_apply"
    )
    assert same == []
    arr = text_findings(
        "Figure 3 © 2019 Someone, all rights reserved.",
        None,
        (),
        False,
        "OGL-UK-3.0",
        "does_not_apply",
    )
    assert kinds(arr) == [("separately_licensed_component", "quarantined")]
    allowed = text_findings(
        "Fixture Blocks™ are shown.", None, (), False, "CC-BY-4.0", "does_not_apply"
    )
    assert kinds(allowed) == [("trademark", "noted")] and allowed[0].withheld == ()
    restricted = text_findings(
        "Fixture Blocks(TM) are shown.", None, (), False, "CC-BY-4.0", "applies"
    )
    assert kinds(restricted) == [("trademark", "quarantined")]
    unclear = text_findings("Fixture Blocks® are shown.", None, (), False, "CC-BY-4.0", "unclear")
    assert kinds(unclear) == [("trademark", "quarantined")]


def test_media_references_in_text_are_noted_not_dropped():
    findings = text_findings(
        "Watch intro.mp4 and listen to song.mp3; see diagram.png.",
        None,
        (),
        False,
        "CC-BY-4.0",
        "does_not_apply",
    )
    assert kinds(findings) == [
        ("embedded_audio", "noted"),
        ("embedded_image", "noted"),
        ("embedded_video", "noted"),
    ]
    assert all(f.withheld == () for f in findings)


def test_answer_key_split():
    text = "Exercise 1: Shade one half. Answer: Either half."
    stem, answer, at = split_answer_key(text)
    assert stem == "Exercise 1: Shade one half." and answer == "Answer: Either half."
    assert at == text.index("Answer:") and text[at:] == answer
    assert split_answer_key("No answer here.") == ("No answer here.", None, None)
    text = "Q2 What is 1/2 + 1/2?\nSolution: 1"
    stem, answer, at = split_answer_key(text)
    assert stem == "Q2 What is 1/2 + 1/2?" and answer == "Solution: 1" and text[at:] == answer
    # the sentence form splits an exercise stem at a sentence start …
    text = "Q3. Three of four ribbon pieces are used. What is left? The answer is one quarter."
    stem, answer, at = split_answer_key(text)
    assert stem == "Q3. Three of four ribbon pieces are used. What is left?"
    assert answer == "The answer is one quarter." and text[at:] == answer
    # … but not mid-sentence, and not inside a WORKED EXAMPLE whose
    # explanation is the instruction itself
    keep = "Q4. Explain how you know the answer is correct."
    assert split_answer_key(keep) == (keep, None, None)
    example = "Example 1: A pizza is cut into four slices. The answer is one quarter."
    assert split_answer_key(example, worked_example=True) == (example, None, None)
    stem, answer, at = split_answer_key(example)
    assert answer == "The answer is one quarter." and at == example.index("The answer")
    # an explicit marker always splits, even in a worked example
    stem, answer, _ = split_answer_key("Example 2: Halve 8. Answer: 4", worked_example=True)
    assert stem == "Example 2: Halve 8." and answer == "Answer: 4"
    # an all-answer block yields an empty stem (the pipeline quarantines it whole)
    assert split_answer_key("Answers: 1. four 2. the square")[0] == ""
    assert split_answer_key("1. The answer is five.")[0] == "1."
    # the abbreviated markers split too — after a sentence or a question label
    text = "Q1. Three apples and one more apple. How many apples are there? Ans: four apples."
    stem, answer, at = split_answer_key(text)
    assert stem.endswith("are there?") and answer == "Ans: four apples." and text[at:] == answer
    assert split_answer_key("Q2 Ans: the square") == ("Q2", "Ans: the square", 3)
    assert split_answer_key("Q3. Which is longer? Key: (b)")[1] == "Key: (b)"
    assert split_answer_key("Q4. Halve eight. Ans. four")[1] == "Ans. four"


@pytest.mark.parametrize(
    "text",
    [
        "Answers: 1. four apples 2. the square 3. one quarter",
        "Solutions to the practice questions: fold along the line of symmetry; pick (a).",
        "Marking scheme: award one mark for the fraction and one for the explanation.",
        "Mark scheme for section B: one mark per correct fraction.",
        "Answer key (exercises 1-3): half, quarter, three quarters.",
        "Scoring guide: full marks need equal parts to be mentioned.",
        "The answer is five, because two and three make five.",
        "Correct answers are (a) and (c); the others show unequal parts.",
        "Look at the strip again. Answer: one half of the strip is shaded.",
        "Model answer: the parts must be equal for the shaded part to be a half.",
        # the reviewer's abbreviated shapes
        "Ans: four apples. Q2 Ans: the square.",
        "Key: 1 (b), 2 (a), 3 (d).",
        "Ans. four apples, the square, five pens.",
        "Q1. Three apples and one more apple. How many? Q2 Ans: the square.",
        "Q12 Key: the square.",
    ],
)
def test_answer_keys_are_detected_in_the_text_not_only_in_headings(text: str):
    findings = text_findings(text, None, ("Practice",), False, "CC-BY-4.0", "does_not_apply")
    assert kinds(findings) == [("assessment_or_answer_key", "quarantined")]
    assert findings[0].reason.startswith("answer-marker-in-text:")
    assert findings[0].withheld == ("training", "reference_text")


@pytest.mark.parametrize(
    "text",
    [
        "There are two solutions: fold the strip or cut it, and both give equal parts.",
        "Pupils may say the answer is two; ask them to check by folding the strip again.",
        "Answers to the practice questions are discussed together at the end of the lesson.",
        "Each solution of the equation names a fraction of the whole strip.",
        # ``Key`` without its colon, sentence-internal colons, a scripted dialogue
        "Key vocabulary: half, quarter, whole, equal parts.",
        "The key idea: equal parts make a half, unequal parts do not.",
        "Plans: fold the strip once, then cut it along the fold.",
        "Teacher: What is half of four? Pupil: two. Teacher: Show me with the counters.",
        "Il a dix ans. Elle a huit ans et demi.",
    ],
)
def test_answer_words_in_ordinary_prose_are_not_answer_keys(text: str):
    assert text_findings(text, None, ("Practice",), False, "CC-BY-4.0", "does_not_apply") == []


def test_vocabulary_terms_named_solution_or_answer_are_definitions_not_answer_keys():
    for text in (
        "Solution: a mixture in which one substance is dissolved in another.",
        "Answer: a response given to a question.",
    ):
        assert (
            text_findings(
                text, "Vocabulary", (), False, "CC-BY-4.0", "does_not_apply", unit_kind="vocabulary"
            )
            == []
        )
        assert kinds(
            text_findings(text, "Vocabulary", (), False, "CC-BY-4.0", "does_not_apply")
        ) == [("assessment_or_answer_key", "quarantined")], "any other unit kind is fail-closed"


def test_teacher_only_markers_are_found_anywhere_in_the_text():
    filler = "Pairs fold a strip and name the fraction shown while a tally keeps everyone busy. "
    late = filler * 4 + "Teacher only: the tally also shows who still confuses halves and quarters."
    assert late.index("Teacher only:") > 200
    findings = text_findings(late, None, ("Lesson flow",), False, "CC-BY-4.0", "does_not_apply")
    assert kinds(findings) == [("teacher_only", "quarantined")]
    assert findings[0].reason == "teacher-only-marker:Teacher only"
    tail = filler * 4 + "This page is for teachers only and is not for student use."
    assert [f.kind for f in text_findings(tail, None, (), False, "CC-BY-4.0", "x")] == [
        "teacher_only"
    ]
    # the reviewer's shapes: a ``For teachers:`` prefix and a teacher's answer / solution / key
    for text, marker in (
        (
            "For teachers: pupils who still count from one each time need the ten frame.",
            "For teachers:",
        ),
        ("Teacher's answer: the square has four equal sides.", "Teacher's answer"),
        ("Teacher’s solution: count on from three to reach four.", "Teacher’s solution"),  # noqa: RUF001
        ("Teachers' key is on the back page of this booklet.", "Teachers' key"),
        ("for the teacher: allow ten minutes for the folding task.", "for the teacher:"),
    ):
        found = text_findings(text, None, ("Practice",), False, "CC-BY-4.0", "does_not_apply")
        assert [(f.kind, f.reason) for f in found] == [
            ("teacher_only", f"teacher-only-marker:{marker}")
        ], text
    # a bare ``Teacher:`` names the speaker of a scripted dialogue — instructional text
    assert (
        text_findings(
            "Teacher: What is half of four? Pupil: two.",
            None,
            (),
            False,
            "CC-BY-4.0",
            "does_not_apply",
        )
        == []
    )


def _descendant(sid: str, licence: str | None) -> dict:
    card: dict = {"sourceId": sid, "version": "2026-01", "level": "page_or_item"}
    if licence:
        card["licence"] = {"identifier": licence}
    return card


def test_descendant_scope_link_is_strictly_one_to_one():
    """One matched card scope vouches for ONE descendant card — never for
    every card that merely shares its licence identifier (the reviewer's
    rights-widening probe). Ambiguity is recorded, not resolved."""
    rhyme, song = _descendant("fx-rhyme", "custom-terms"), _descendant("fx-song", "custom-terms")
    one = ScopeEntry(0, "section:Borrowed passage", "custom-terms", None, True)
    # 1:1 — exactly one descendant and one matched scope under the identifier
    assert link_descendants_to_scopes([rhyme], ["fx-rhyme"], set(), [one]) == (
        {"fx-rhyme": "scope-link:licenceIdentifier:section:Borrowed passage"},
        {},
    )
    # two descendants share the identifier → neither is vouched for
    assert link_descendants_to_scopes([rhyme, song], ["fx-rhyme", "fx-song"], set(), [one]) == (
        {},
        {
            "fx-rhyme": "ambiguous-licenceIdentifier-link:custom-terms:descendants:2:matched-scopes:1",
            "fx-song": "ambiguous-licenceIdentifier-link:custom-terms:descendants:2:matched-scopes:1",
        },
    )
    # an ELIGIBLE sibling under the same identifier (not needing location,
    # not located by assetUrl) still makes the link ambiguous — fail closed
    located, unlocatable = link_descendants_to_scopes([rhyme, song], ["fx-rhyme"], set(), [one])
    assert located == {} and unlocatable["fx-rhyme"].startswith("ambiguous-licenceIdentifier-link")
    # … unless an assetUrl already located that sibling
    assert link_descendants_to_scopes([rhyme, song], ["fx-rhyme"], {"fx-song"}, [one]) == (
        {"fx-rhyme": "scope-link:licenceIdentifier:section:Borrowed passage"},
        {},
    )
    # two matched scopes under one identifier for one descendant → ambiguous too
    two = ScopeEntry(1, "section:Second borrowed passage", "custom-terms", None, True)
    assert link_descendants_to_scopes([rhyme], ["fx-rhyme"], set(), [one, two]) == (
        {},
        {
            "fx-rhyme": "ambiguous-licenceIdentifier-link:custom-terms:descendants:1:matched-scopes:2"
        },
    )
    # an UNMATCHED scope vouches for nothing
    unmatched = ScopeEntry(0, "page:7", "custom-terms", None, False)
    assert link_descendants_to_scopes([rhyme], ["fx-rhyme"], set(), [unmatched]) == (
        {},
        {"fx-rhyme": "no-matched-scope-carries-licenceIdentifier:custom-terms"},
    )
    # a scope whose licence identifier differs links nothing
    other = ScopeEntry(0, "section:Borrowed passage", "all-rights-reserved", None, True)
    assert link_descendants_to_scopes([rhyme], ["fx-rhyme"], set(), [other])[0] == {}
    # a descendant without a licence identifier cannot be linked by one
    bare = _descendant("fx-bare", None)
    assert link_descendants_to_scopes([bare], ["fx-bare"], set(), [one]) == (
        {},
        {"fx-bare": "no-licence-identifier-to-link-by"},
    )
    # an explicit sourceId (thirdPartyExclusions[].sourceId in the card
    # contract) names ONE descendant; the other card under the same identifier
    # stays unlocatable — and an unmatched explicit scope locates nothing
    named = ScopeEntry(0, "section:Borrowed passage", "custom-terms", "fx-rhyme", True)
    assert link_descendants_to_scopes([rhyme, song], ["fx-rhyme", "fx-song"], set(), [named]) == (
        {"fx-rhyme": "scope-link:sourceId:section:Borrowed passage"},
        {"fx-song": "no-matched-scope-carries-licenceIdentifier:custom-terms"},
    )
    named_unmatched = ScopeEntry(0, "page:7", "custom-terms", "fx-rhyme", False)
    assert link_descendants_to_scopes([rhyme], ["fx-rhyme"], set(), [named_unmatched]) == (
        {},
        {"fx-rhyme": "scope-names-it-but-matched-nothing:page:7"},
    )
    # deterministic: the same inputs give the same answer
    assert link_descendants_to_scopes(
        [song, rhyme], ["fx-song", "fx-rhyme"], set(), [two, one]
    ) == link_descendants_to_scopes([song, rhyme], ["fx-song", "fx-rhyme"], set(), [two, one])


def test_scope_grammar_is_closed_and_unparseable_scopes_are_none():
    assert parse_scope("all") == Scope("all")
    assert parse_scope("page:12") == Scope("page", page=12)
    assert parse_scope("page:12/figure:2") == Scope("figure", page=12, figure=2)
    assert parse_scope("url:https://x.example/a.jpg") == Scope(
        "url", value="https://x.example/a.jpg"
    )
    assert parse_scope("section:Guest poem") == Scope("section", value="Guest poem")
    assert parse_scope("item:FX.M.1.NF.1") == Scope("item", value="FX.M.1.NF.1")
    assert parse_scope("path:html[1]/body[1]/main[1]/p[3]") == Scope(
        "path", value="html[1]/body[1]/main[1]/p[3]"
    )
    for bad in ("", "figure 2 somewhere", "page:x", "url:", "pages:1-3"):
        assert parse_scope(bad) is None, bad


def test_scope_matching_for_text_and_assets():
    assert scope_matches_text(Scope("page", page=3), 3, "page:3/line:1-1", (), None, None)
    assert not scope_matches_text(Scope("page", page=3), 4, "page:4/line:1-1", (), None, None)
    assert scope_matches_text(
        Scope("section", value="guest poem"), None, "p", ("Intro", "Guest poem"), None, None
    )
    assert scope_matches_text(
        Scope("section", value="Guest poem"), None, "p", (), "Guest poem", None
    )
    assert scope_matches_text(Scope("item", value="A.1"), None, "p", (), None, "A.1")
    assert not scope_matches_text(Scope("item", value="A.1"), None, "p", (), None, "A.2")
    assert scope_matches_text(
        Scope("path", value="html[1]/body[1]/main[1]/p[3]"),
        None,
        "html[1]/body[1]/main[1]/p[3]",
        (),
        None,
        None,
    )
    assert scope_matches_text(Scope("all"), None, "x", (), None, None)
    asset = AssetRef("image", "https://x.example/a.jpg", "", "html[1]/body[1]/img[1]", None)
    assert scope_matches_asset(Scope("url", value="https://x.example/a.jpg?sig=1"), asset, 1)
    paged = AssetRef("image", "page:12/xobject:/Im3", "", "page:12/xobject:/Im3", 12)
    assert scope_matches_asset(Scope("figure", page=12, figure=2), paged, 2)
    assert not scope_matches_asset(Scope("figure", page=12, figure=2), paged, 1)
    assert scope_matches_asset(Scope("page", page=12), paged, 5)
    assert not scope_matches_text(Scope("url", value="x"), None, "p", (), None, None)


def test_descendant_asset_card_is_located_by_asset_url():
    asset = AssetRef("image", "https://fixture.example.invalid/assets/bakery.jpg", "", "p", None)
    assert asset_matches_card(
        asset, {"assetUrl": "https://fixture.example.invalid/assets/bakery.jpg?x=1"}
    )
    assert not asset_matches_card(
        asset, {"assetUrl": "https://fixture.example.invalid/assets/other.jpg"}
    )
    assert not asset_matches_card(asset, {})


def test_reference_matching_is_exact_never_a_suffix():
    # two assets sharing a filename suffix are different assets
    assert not same_reference("/img/a.jpg", "https://x.example.invalid/other/img/a.jpg")
    assert not same_reference("https://a.example.invalid/x/photo.jpg", "photo.jpg")
    assert not same_reference("https://a.example.invalid/x/photo.jpg", "/x/photo.jpg")
    assert not same_reference("", "")
    # exact after normalization (query, fragment, userinfo dropped)
    assert same_reference(
        "https://x.example.invalid/img/a.jpg?sig=1#f", "https://u:p@x.example.invalid/img/a.jpg"
    )
    # a relative reference resolves against the DOCUMENT's own URL only
    base = "https://x.example.invalid/lessons/l1.html"
    assert same_reference("/img/a.jpg", "https://x.example.invalid/img/a.jpg", base)
    assert same_reference("img/a.jpg", "https://x.example.invalid/lessons/img/a.jpg", base)
    assert not same_reference("/img/a.jpg", "https://x.example.invalid/other/img/a.jpg", base)
    assert not same_reference("img/a.jpg", "https://x.example.invalid/img/a.jpg", base)
    assert not same_reference("/img/a.jpg", "https://x.example.invalid/img/a.jpg", None), (
        "an unresolvable relative reference never matches an absolute card URL"
    )
    other = AssetRef("image", "/other/img/a.jpg", "", "html[1]/body[1]/img[2]", None)
    wanted = AssetRef("image", "/img/a.jpg", "", "html[1]/body[1]/img[1]", None)
    card = {"assetUrl": "https://x.example.invalid/img/a.jpg"}
    assert asset_matches_card(wanted, card, base) and not asset_matches_card(other, card, base)
    scope = Scope("url", value="https://x.example.invalid/img/a.jpg")
    assert scope_matches_asset(scope, wanted, 1, base) and not scope_matches_asset(
        scope, other, 2, base
    )


def test_pii_scanner_reuses_house_patterns_but_not_bare_dates():
    hits = pii.scan_text("Contact jane.doe@example.com or 555-867-5309; SSN 123-45-6789.")
    assert sorted({h.pattern for h in hits}) == ["email", "phone-us", "ssn"]
    assert all(not h.indirect for h in hits)
    assert all("jane" not in h.masked_excerpt and "6789" not in h.masked_excerpt for h in hits)
    assert pii.scan_text("Standards effective from 2024-09-01 until 2029-08-31.") == []
    assert [h.pattern for h in pii.scan_text("Her date of birth is in March.")] == ["dob-phrase"]
    indirect = pii.scan_text("The pupil was diagnosed with dyslexia last term.")
    assert [(h.pattern, h.indirect) for h in indirect] == [("diagnosis-identifiable", True)]
    assert "dob-date" in pii.EXCLUDED_DIRECT_PATTERNS
    summary = pii.summarize({"u1": hits, "u2": []})
    assert summary["unitsWithHits"] == 1 and summary["hitsByPattern"] == {
        "email": 1,
        "phone-us": 1,
        "ssn": 1,
    }
    assert "jane" not in str(summary)


def test_detector_identity_is_pinned():
    assert exclusions.DETECTOR.name == "exclusions" and exclusions.DETECTOR.version == "1.3.0"
    assert pii.DETECTOR.version == "1.1.0"
    assert pii.DETECTOR.name == "pii"


@pytest.mark.parametrize(
    "text",
    [
        "Recognise, find and name a half as one of two equal parts of an object.",
        "Count to 20 by ones and by tens.",
        "The bottom number of a fraction counts the equal parts in the whole.",
    ],
)
def test_ordinary_curriculum_prose_raises_no_finding(text: str):
    assert (
        text_findings(
            text, "Learning objectives", ("Fractions",), False, "CC-BY-4.0", "does_not_apply"
        )
        == []
    )
    assert pii.scan_text(text) == []


def test_findings_on_a_curriculum_standard_withhold_the_reference_graph_too():
    """A standard's text is republished on its graph node, so every
    quarantining finding must withhold the graph — not only the text shards."""
    for text in (
        "Recite the poem, licensed under CC BY-NC 4.0 by the Fixture Poetry Society.",
        "Excerpt from a commercial workbook: count the apples on the page.",
        "Teacher only: use the ten frame before the written task.",
        "Answers: ten, nine, eight.",
    ):
        prose = text_findings(
            text, None, (), False, "CC-BY-4.0", "does_not_apply", unit_kind="instructional_section"
        )
        standard = text_findings(
            text, None, (), False, "CC-BY-4.0", "does_not_apply", unit_kind="curriculum_standard"
        )
        assert [f.kind for f in prose] == [f.kind for f in standard] and prose, text
        assert {f.withheld for f in prose} == {("training", "reference_text")}
        assert {f.withheld for f in standard} == {("training", "reference_text", "reference_graph")}
    restricted = text_findings(
        "Fixture Blocks(TM) are shown.",
        None,
        (),
        False,
        "CC-BY-4.0",
        "applies",
        unit_kind="curriculum_standard",
    )
    assert restricted[0].withheld == exclusions.ALL_CHANNELS
    noted = text_findings(
        "Fixture Blocks(TM) are shown.",
        None,
        (),
        False,
        "CC-BY-4.0",
        "does_not_apply",
        unit_kind="curriculum_standard",
    )
    assert noted[0].withheld == ()
    assert exclusions.withheld_channels_for("curriculum_standard") == exclusions.ALL_CHANNELS
    for kind in ("instructional_section", "example_exercise", "vocabulary", "citation", None):
        assert exclusions.withheld_channels_for(kind) == exclusions.TEXT_CHANNELS


def test_table_headers_that_name_answers_make_the_whole_table_an_answer_key():
    from aivo_ml.corpus.normalize.exclusions import table_header_is_assessment

    assert table_header_is_assessment(["Question", "Answer"]) == "Answer"
    assert table_header_is_assessment(["Q", "Solutions"]) == "Solutions"
    assert table_header_is_assessment(["Item", "Marks"]) == "Marks"
    assert table_header_is_assessment(["Question", "Mark scheme"]) == "Mark scheme"
    assert table_header_is_assessment(["Exercise", "Answer key: unit 3"]) == "Answer key"
    assert table_header_is_assessment(["Correct answer", "Reason"]) == "Correct answer"
    assert table_header_is_assessment(["Word", "Meaning"]) is None
    assert table_header_is_assessment(["Fraction", "Picture", "Name"]) is None
    assert table_header_is_assessment([]) is None


def test_answer_marker_reason_never_carries_an_address_or_number():
    from aivo_ml.corpus.normalize.exclusions import answer_marker_reason

    assert answer_marker_reason("Answers:") == "answer-marker-in-text:Answers:"
    assert (
        answer_marker_reason("Solutions to the practice questions:")
        == "answer-marker-in-text:Solutions to the practice questions:"
    )
    assert answer_marker_reason("Mark scheme for section B:") == (
        "answer-marker-in-text:Mark scheme for section B:"
    )
    assert (
        answer_marker_reason("Answer key (exercises 1-3):") == "answer-marker-in-text:Answer key:"
    )
    assert (
        answer_marker_reason("Answers from sam.jones@example.com or 555-123-4567:")
        == "answer-marker-in-text:Answers from:"
    )
    findings = text_findings(
        "Answers from sam.jones@example.com or 555-123-4567: 1. four 2. the square",
        None,
        ("Practice",),
        False,
        "CC-BY-4.0",
        "does_not_apply",
    )
    reasons = [f.reason for f in findings if f.kind == "assessment_or_answer_key"]
    assert reasons == ["answer-marker-in-text:Answers from:"]
    assert all("sam" not in f.reason and "555" not in f.reason for f in findings)
