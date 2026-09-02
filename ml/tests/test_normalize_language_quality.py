"""Language/script detection, NFC, segmentation and quality scoring (CC-25)."""

from __future__ import annotations

import unicodedata

from aivo_ml.corpus.normalize.language import (
    METHOD,
    STOPWORDS,
    detect_language,
    script_profile,
)
from aivo_ml.corpus.normalize.parsers.base import ParsedBlock
from aivo_ml.corpus.normalize.parsers.text_parser import blocks_from_text
from aivo_ml.corpus.normalize.provenance import assemble_document_text
from aivo_ml.corpus.normalize.quality import measure, score_text
from aivo_ml.corpus.normalize.segmentation import segment_sections, split_sentences


def test_latin_languages_are_detected_from_stopword_tables_with_confidence():
    cases = {
        "en": "The students will count to twenty and then they will write the numbers in order.",
        "fr": "Les élèves comptent jusqu'à vingt et ils écrivent les nombres dans l'ordre pour la classe.",
        "de": "Die Schüler zählen bis zwanzig und sie schreiben die Zahlen in der richtigen Reihenfolge.",
        "es": "Los estudiantes cuentan hasta veinte y escriben los números en el orden correcto para la clase.",
        "pt": "Os alunos contam até vinte e escrevem os números na ordem correta para a turma.",
        "sw": "Wanafunzi wanahesabu hadi ishirini na wanaandika namba katika mpangilio sahihi kwa darasa.",
    }
    for expected, text in cases.items():
        result = detect_language(text, "en")
        assert result.detected == expected, (expected, result)
        assert result.script == "Latn" and result.method == METHOD
        assert 0 < result.confidence <= 1
        assert result.mismatch is (expected != "en")


def test_non_latin_scripts_map_to_a_language_or_stay_undetermined():
    assert detect_language("الطلاب يعدون إلى عشرين ويكتبون الأرقام", "ar").detected == "ar"
    assert detect_language("छात्र बीस तक गिनती करते हैं", "hi").detected == "hi"
    assert detect_language("학생들은 스무까지 셉니다", "ko").detected == "ko"
    ja = detect_language("学生は二十まで数えます。", "ja")
    assert ja.detected == "ja" and ja.script in ("Hira", "Hani")
    assert detect_language("學生數到二十", "zh").detected == "zh"
    cyr = detect_language("Ученики считают до двадцати", None)
    assert cyr.detected == "und-Cyrl" and cyr.script == "Cyrl" and not cyr.mismatch
    assert detect_language("12345 ---", "en").detected == "und"
    short = detect_language("Halves.", "en")
    assert short.detected == "und-Latn" and short.confidence == 0
    assert script_profile("abc ابت").counts == {"Latn": 3, "Arab": 3}


def test_detection_never_rewrites_text_and_declared_language_is_kept():
    text = "Les élèves comptent jusqu'à vingt et écrivent les nombres dans l'ordre."
    result = detect_language(text, "en-GB")
    assert result.declared == "en-GB" and result.detected == "fr" and result.mismatch
    assert all(len(words) >= 20 for words in STOPWORDS.values())


def test_nfc_normalization_is_applied_to_every_block_with_offsets():
    decomposed = "école"
    blocks = blocks_from_text(f"{decomposed}\n\nSecond paragraph.", None, "", 1)
    text = assemble_document_text(type("Doc", (), {"blocks": blocks})())
    assert unicodedata.is_normalized("NFC", text)
    assert blocks[0].text == "école" and (blocks[0].char_start, blocks[0].char_end) == (0, 5)
    assert (
        blocks[1].char_start == 7
        and text[blocks[1].char_start : blocks[1].char_end] == "Second paragraph."
    )


def test_sentence_segmentation_handles_abbreviations_decimals_and_other_scripts():
    sents = split_sentences(
        "Count to 20. Dr. Smith said 3.14 is pi! Is it? Yes, e.g. now. J. K. wrote it."
    )
    assert [s.text for s in sents] == [
        "Count to 20.",
        "Dr. Smith said 3.14 is pi!",
        "Is it?",
        "Yes, e.g. now.",
        "J. K. wrote it.",
    ]
    assert all(
        "Count to 20. Dr. Smith said 3.14 is pi! Is it? Yes, e.g. now. J. K. wrote it."[
            s.char_start : s.char_end
        ]
        == s.text
        for s in sents
    )
    assert [s.text for s in split_sentences("学生は数えます。次に書きます！")] == [  # noqa: RUF001
        "学生は数えます。",
        "次に書きます！",  # noqa: RUF001
    ]
    assert [s.text for s in split_sentences("هل تعد؟ نعم.")] == ["هل تعد؟", "نعم."]
    assert [s.text for s in split_sentences("1. First item is here")] == ["1. First item is here"]
    assert split_sentences("   ") == []


def test_section_segmentation_follows_heading_levels():
    blocks = [
        ParsedBlock("paragraph", "Preamble.", "p0"),
        ParsedBlock("heading", "Unit 1", "h1", level=1),
        ParsedBlock("paragraph", "a", "p1"),
        ParsedBlock("heading", "Lesson 1.1", "h2", level=2),
        ParsedBlock("paragraph", "b", "p2"),
        ParsedBlock("heading", "Unit 2", "h3", level=1),
        ParsedBlock("paragraph", "c", "p3"),
    ]
    sections = segment_sections(blocks)
    assert [(s.heading, s.path, s.block_indices) for s in sections] == [
        (None, (), (0,)),
        ("Unit 1", ("Unit 1",), (2,)),
        ("Lesson 1.1", ("Unit 1", "Lesson 1.1"), (4,)),
        ("Unit 2", ("Unit 2",), (6,)),
    ]


def test_quality_scores_separate_clean_prose_from_ocr_garbage():
    clean = score_text(
        "Recognise, find and name a half as one of two equal parts of an object, shape or quantity."
    )
    assert clean.score >= 0.95 and clean.flags == ()
    garbage = score_text(
        "Th e qu1ck br0wn f0x |||| ~~~ j u m p s ov3r � � th e l4zy d0g ;;; ,,, ^^^"
    )
    assert garbage.score < 0.3
    assert {"replacement-characters", "symbol-noise", "fragmented-tokens"} <= set(garbage.flags)
    substituted = score_text(
        "Pup1ls sh0uld be taught to rec0gnise, find and name a half as 0ne of tw0 equal parts."
    )
    assert substituted.score < 0.55 and "digit-substitutions" in substituted.flags
    assert (
        "digit-substitutions"
        not in score_text("The 1st and 2nd pupils measured 5cm and 3kg.").flags
    )
    short = score_text("Halves")
    assert "too-short" in short.flags
    repetitive = score_text("same line\n" * 12)
    assert "repetitive-lines" in repetitive.flags
    assert measure("").chars == 0
    assert score_text("").score < 1
