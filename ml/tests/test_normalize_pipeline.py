"""The normalization pipeline end to end (CC-25).

Acceptance criteria proven here:
  * every normalized record maps back to exact approved raw bytes and a
    locator (re-parse the raw object, slice at the locator, apply the
    recorded removals, compare);
  * rights and exclusion decisions survive to item level (the licence
    decision is on every envelope; third-party components, answer keys,
    teacher-only text, PII, descendant cards and card scopes are excluded
    with exact reasons and locators);
  * parser changes produce a new derived version and a reproducible diff;
  * reference-only / KT-policy content cannot cross into training output,
    and evaluation-only / HOLD / REJECTED / undecided / revoked content
    reaches neither training nor the reference graph;
  * mixed-licence and third-party fixtures are split/quarantined —
    including answer lists, solutions, marking schemes and late
    teacher-only markers under neutral headings.
All fixtures are synthetic. The end-to-end fixture set contains a PDF, so
``pypdf`` (pinned in ml/requirements-dev.txt, installed by the CI
python-validate job) is a HARD requirement of the acceptance tests: they
fail loudly without it rather than skipping.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from dataclasses import replace
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures" / "normalize"
sys.path.insert(0, str(FIX))

from testkit import (  # noqa: E402
    BAKERY_URL,
    E2E_OBJECTS,
    HOST,
    KEYRING,
    NOW,
    RAW,
    decided_fixture_ledger,
    fixture_manifest,
    grant,
    load_fixture_ledger,
    narrow,
    raw_object,
    read_jsonl,
    revoke,
    sha256_hex,
    synthetic_object,
)

from aivo_ml.acquisition.receipts import verify_document_signature  # noqa: E402
from aivo_ml.corpus.normalize import (  # noqa: E402
    exclusions as exclusions_module,
    pipeline as pipeline_module,
)
from aivo_ml.corpus.normalize.boilerplate import delete_spans  # noqa: E402
from aivo_ml.corpus.normalize.parsers import (  # noqa: E402
    MEDIA_TYPES,
    pdf_parser,
    select_parser,
)
from aivo_ml.corpus.normalize.parsers.base import ParsedDocument, ParserSpec  # noqa: E402
from aivo_ml.corpus.normalize.pipeline import (  # noqa: E402
    NEVER_TRAINING,
    REFERENCE_GRAPH_ADMITTED,
    TRAINING_ADMITTED,
    NormalizationConfig,
    NormalizationRefused,
    RawSnapshotManifest,
    SnapshotManifestInvalid,
    compute_derived_version_id,
    normalize_snapshot,
    route_channels,
)
from aivo_ml.corpus.normalize.provenance import (  # noqa: E402
    assemble_document_text,
    diff_runs,
    file_sha256,
    verify_outputs,
)
from aivo_ml.corpus.normalize.schemas import ParserIdentity, record_issues  # noqa: E402
from aivo_ml.corpus.source_cards import SOURCE_CARD_CLASSIFICATIONS  # noqa: E402

STANDARDS_JSON = (
    '{{"title": "{title}", "standards": [{{"code": "{prefix}.1", "statement": "Count to ten.", '
    '"gradeLevel": "K", "children": [{{"code": "{prefix}.1.a", "statement": "Count objects to ten."}}]}}]}}'
)


def standards_doc(prefix: str, title: str = "Synthetic standards") -> bytes:
    return STANDARDS_JSON.format(prefix=prefix, title=title).encode("utf-8")


@pytest.fixture(scope="module")
def e2e(tmp_path_factory):
    """One golden end-to-end run over the committed fixtures."""
    if not pdf_parser.pypdf_available():
        pytest.fail(
            "pypdf is not importable: the end-to-end fixture set includes a PDF, so the "
            "acceptance tests cannot run — pin pypdf in ml/requirements-dev.txt (installed by "
            "the CI python-validate job); this is a failure, not a skip"
        )
    out = tmp_path_factory.mktemp("derived")
    ledger = decided_fixture_ledger()
    manifest = fixture_manifest()
    run = normalize_snapshot(FIX, manifest, ledger, out, now_iso=NOW, keyring=KEYRING)
    return {"run": run, "ledger": ledger, "manifest": manifest, "out": out}


def units(e2e, channel: str) -> list[dict]:
    return read_jsonl(e2e["run"].run_dir, e2e["run"].receipt, channel)


def by_card(rows: list[dict], card: str) -> list[dict]:
    return [r for r in rows if r["envelope"]["sourceCardId"] == card]


def unit_text(record: dict) -> str:
    for key in ("text", "stem", "objectiveText", "citationText"):
        if key in record:
            return record[key]
    if "term" in record:
        return f"{record['term']}: {record['definition']}"
    return ""


def test_fixture_cards_validate_and_the_builder_is_in_sync():
    load_fixture_ledger()
    proc = subprocess.run(
        [sys.executable, str(FIX / "build_fixtures.py"), "--check"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr


def test_golden_run_completes_signed_and_every_record_validates(e2e):
    receipt = e2e["run"].receipt
    assert receipt["outcome"] == "completed" and receipt["issues"] == []
    assert receipt["signature"] is not None and receipt["unsignedAllowed"] is False
    assert (
        verify_document_signature(
            {k: v for k, v in receipt.items() if k != "signature"}, receipt["signature"], KEYRING
        )
        == []
    )
    assert record_issues("NormalizationRunReceipt", receipt) == []
    assert verify_outputs(e2e["run"].run_dir, receipt) == []
    counts = receipt["counts"]
    assert counts["objects"] == 6 and counts["objectsRefused"] == 0
    assert counts["training"] > 0 and counts["referenceGraphNodes"] == 12
    assert counts["ocrHooks"] == 1
    for channel, schema in (
        ("exclusions", "ExclusionRecord"),
        ("removed_spans", "RemovedSpan"),
        ("review_queue", "ReviewQueueRecord"),
        ("ocr_hooks", "OcrHookRecord"),
        ("reference_graph_nodes", "ReferenceGraphNode"),
        ("reference_graph_edges", "ReferenceGraphEdge"),
    ):
        for row in units(e2e, channel):
            assert record_issues(schema, row) == [], (channel, row)
    assert receipt["parserVersions"][0]["name"] == "csv-standards"
    assert {d["name"] for d in receipt["detectorVersions"]} >= {
        "boilerplate",
        "exclusions",
        "pii",
        "near-dedup-minhash",
        "language",
        "quality",
    }


def test_training_channel_only_ever_carries_decided_training_candidates(e2e):
    for row in units(e2e, "training"):
        licence = row["envelope"]["licence"]
        assert licence["classification"] in TRAINING_ADMITTED
        assert licence["trainingEligible"] is True and licence["blockers"] == []
        assert row["envelope"]["channels"] == ["training", "reference_text"] or row["envelope"][
            "channels"
        ] == ["training", "reference_text", "reference_graph"]
    reference_only = by_card(units(e2e, "training"), "fx-ref-only-standards")
    assert reference_only == []
    nodes = [
        n
        for n in units(e2e, "reference_graph_nodes")
        if n["sourceCardId"] == "fx-ref-only-standards"
    ]
    assert len(nodes) == 6 and {n["licenceClassification"] for n in nodes} == {
        "REFERENCE_OR_RAG_ONLY"
    }
    ref_text = by_card(units(e2e, "reference_text"), "fx-ref-only-standards")
    assert len(ref_text) == 7 and all("training" not in r["envelope"]["channels"] for r in ref_text)
    forbid = [
        e
        for e in units(e2e, "exclusions")
        if e["sourceCardId"] == "fx-ref-only-standards"
        and e["kind"] == "licence_decision_forbids_training"
    ]
    assert len(forbid) == 1 and forbid[0]["withheldChannels"] == ["training"]
    assert "classification-never-passes-training-gate" in forbid[0]["reason"]


def test_mixed_licence_document_is_split_and_third_party_material_quarantined(e2e):
    card = "fx-oer-fractions-lesson"
    summary = next(o for o in e2e["run"].receipt["objects"] if o["sourceCardId"] == card)
    assert summary["trainingEligible"] is True
    assert summary["excludedSourceIds"] == ["fx-oer-fractions-lesson-bakery-photo"], (
        "the located ineligible descendant is what makes the collection eligible"
    )
    training = by_card(units(e2e, "training"), card)
    kinds = sorted(r["envelope"]["unitKind"] for r in training)
    assert (
        kinds
        == ["citation"]
        + ["example_exercise"] * 4
        + ["instructional_section"] * 7
        + ["vocabulary"] * 2
    )
    texts = [unit_text(r) for r in training]
    assert any(t.startswith("A fraction names part of a whole.") for t in texts)
    assert any(t.startswith("Numerator: The top number") for t in texts)
    assert any(t.startswith("Begin with the pizza picture") for t in texts)
    assert any(
        t.startswith("Example 1:") and "so one quarter of the pizza was eaten" in t for t in texts
    ), "a worked example keeps its explanation"
    for forbidden in (
        "Half a loaf",
        "Two halves make a whole",
        "Many hands make light work",
        "Fixture Proverb Collection",
        "Either half of the rectangle. 2.",
        "Teacher only",
        "tally is also a quick check",
        "Answers: 1.",
        "Solutions to the practice questions",
        "Marking scheme",
        "The answer is one quarter",
        "answer is",
        "jane.doe",
        "555-867",
        "sam.jones",
        "555-123",
    ):
        assert not any(forbidden in t for t in texts), forbidden
    exercise = next(
        r
        for r in training
        if r["envelope"]["unitKind"] == "example_exercise" and r["stem"].startswith("Exercise 1")
    )
    assert exercise["hasExcludedAnswerKey"] is True and "Answer:" not in exercise["stem"]
    q3 = next(r for r in training if r.get("stem", "").startswith("Q3."))
    assert q3["exerciseKind"] == "question" and q3["hasExcludedAnswerKey"] is True
    assert q3["stem"].endswith("What fraction of the ribbon is left?")
    options = next(r for r in training if r.get("stem", "").startswith("Exercise 2"))["options"]
    assert options == [
        "(a) one of four equal parts",
        "(b) one of three parts",
        "(c) two of four parts",
    ]
    quarantined = {
        unit_text(r)[:30]: r
        for r in by_card(units(e2e, "quarantine"), card)
        if r["envelope"]["unitKind"] != "embedded_asset"
    }
    assert sorted(quarantined) == sorted(
        t[:30]
        for t in (
            "",
            "Half a loaf is better than none",
            "Two halves make a whole, said the bowl",
            "Many hands make light work, and many halves",
            "From the Fixture Proverb Collection, all rights reserved.",
            "1. Either half of the rectangle.",
            "Teacher only: pupils who confuse halves",
            "Answers: 1. either half of the rectangle",
            "Solutions to the practice questions: fold",
            "Marking scheme: award one mark",
            "Pairs take turns folding a paper strip",
        )
    )
    reasons = {
        unit_text(r)[:12]: sorted(
            e["reason"] for e in units(e2e, "exclusions") if e["unitId"] == r["envelope"]["unitId"]
        )
        for r in quarantined.values()
    }
    assert reasons["Answers: 1. "] == ["answer-marker-in-text:Answers:"]
    assert reasons["Solutions to"] == ["answer-marker-in-text:Solutions to the practice questions:"]
    assert reasons["Marking sche"] == ["answer-marker-in-text:Marking scheme:"]
    assert reasons["Pairs take t"] == ["teacher-only-marker:Teacher only"]
    # the standard <blockquote><p>…</p></blockquote> form: every inner
    # paragraph is a quoted third-party passage with its OWN locator
    assert reasons["Many hands m"] == ["quoted-third-party-passage"]
    assert reasons["From the Fix"] == [
        "licence-marker:all-rights-reserved:card-licence:CC-BY-4.0",
        "quoted-third-party-passage",
    ]
    assert {
        r["envelope"]["locator"]["itemPath"]
        for r in quarantined.values()
        if unit_text(r)[:12] in ("Many hands m", "From the Fix")
    } == {
        "html[1]/body[1]/main[1]/blockquote[2]/p[1]",
        "html[1]/body[1]/main[1]/blockquote[2]/p[2]",
    }
    redacted = [r for r in by_card(units(e2e, "quarantine"), card) if r["envelope"]["redacted"]]
    assert (
        len(redacted) == 1
        and redacted[0]["text"] == ""
        and redacted[0]["envelope"]["locator"]["itemPath"] == "html[1]/body[1]/main[1]/p[15]"
    )
    excl = [e for e in units(e2e, "exclusions") if e["sourceCardId"] == card]
    by_kind = {}
    for e in excl:
        by_kind.setdefault(e["kind"], []).append(e)
    assert set(by_kind) == {
        "external_passage",
        "separately_licensed_component",
        "card_third_party_exclusion",
        "assessment_or_answer_key",
        "teacher_only",
        "embedded_video",
        "personal_data",
        "trademark",
        "logo",
    }
    assert (
        by_kind["separately_licensed_component"][0]["reason"]
        == "licence-marker:CC-BY-NC:card-licence:CC-BY-4.0"
    )
    assert (
        by_kind["separately_licensed_component"][0]["locator"]["itemPath"]
        == "html[1]/body[1]/main[1]/blockquote[1]"
    )
    poem = next(
        e for e in by_kind["card_third_party_exclusion"] if e["unitKind"] != "embedded_asset"
    )
    assert (
        poem["locator"]["itemPath"] == "html[1]/body[1]/main[1]/p[3]"
        and "section:Guest poem" not in poem["reason"]
    ) or "Guest poem" in poem["reason"]
    bakery = next(
        e for e in by_kind["card_third_party_exclusion"] if e["unitKind"] == "embedded_asset"
    )
    assert ":card:fx-oer-fractions-lesson-bakery-photo" in bakery["reason"]
    assert {e["disposition"] for e in by_kind["trademark"]} == {"noted"} and by_kind["trademark"][
        0
    ]["withheldChannels"] == []
    assert {e["disposition"] for e in by_kind["embedded_video"]} == {"noted"}
    unit_pii = [e for e in by_kind["personal_data"] if e["unitId"] is not None]
    assert len(unit_pii) == 1 and unit_pii[0]["reason"] == "pii-patterns:email,phone-us"
    assert unit_pii[0]["withheldChannels"] == ["training", "reference_text", "reference_graph"]
    # the footer's contact line was REMOVED as site chrome — and scanned
    # before the removed-spans ledger was written: redacted, digest kept
    span_pii = [e for e in by_kind["personal_data"] if e["unitId"] is None]
    assert len(span_pii) == 1 and span_pii[0]["disposition"] == "dropped"
    assert span_pii[0]["reason"] == "pii-patterns:email,phone-us:in-removed-span:site_chrome"
    assert span_pii[0]["locator"]["itemPath"] == "html[1]/body[1]/footer[1]/p[3]"
    footer_span = next(
        s
        for s in units(e2e, "removed_spans")
        if s["sourceCardId"] == card and s["itemPath"] == "html[1]/body[1]/footer[1]/p[3]"
    )
    assert footer_span["redacted"] is True and footer_span["removedText"] == ""
    assert all(
        s["redacted"] is False and s["removedText"]
        for s in units(e2e, "removed_spans")
        if s["sourceCardId"] == card and s["itemPath"] != "html[1]/body[1]/footer[1]/p[3]"
    )
    pii_report = json.loads((e2e["run"].run_dir / "ledgers" / "pii-report.json").read_text())
    assert pii_report["unitsWithHits"] == 1 and pii_report["removedSpansWithHits"] == 1
    assert pii_report["hitsByPattern"] == {"email": 2, "phone-us": 2}
    answer_part = [e for e in by_kind["assessment_or_answer_key"] if e["disposition"] == "dropped"]
    assert {e["unitId"] for e in answer_part} == {
        exercise["envelope"]["unitId"],
        q3["envelope"]["unitId"],
    }
    raw = next(o for o in e2e["manifest"].objects if o.source_card_id == card)
    before = assemble_document_text(
        select_parser(raw.media_type).parse((FIX / raw.path).read_bytes(), {})
    )
    dropped = {before[e["locator"]["charStart"] : e["locator"]["charEnd"]] for e in answer_part}
    assert dropped == {
        "Answer: Either of the two equal parts shaded, with the parts matching when folded.",
        "The answer is one quarter, because one of the four equal pieces remains.",
    }, "the exclusion locator names the exact dropped answer span"
    assets = [a for a in units(e2e, "embedded_assets") if a["envelope"]["sourceCardId"] == card]
    assert [
        (
            a["assetKind"],
            a["reference"],
            a["licenceStatus"],
            a["matchedCardId"],
            a["envelope"]["channels"],
        )
        for a in assets
    ] == [
        ("logo", "/static/fixture-oer-logo.svg", "unresolved", None, ["quarantine"]),
        (
            "image",
            BAKERY_URL,
            "card_excluded",
            "fx-oer-fractions-lesson-bakery-photo",
            ["quarantine"],
        ),
    ]


def test_personal_data_never_reaches_any_output_file(e2e):
    """Main-content PII (redacted unit) AND footer PII (redacted removed span)."""
    for path in e2e["run"].run_dir.rglob("*"):
        if path.is_file():
            text = path.read_text(encoding="utf-8")
            for leaked in ("jane.doe@example.com", "555-867-5309", "sam.jones", "555-123-4567"):
                assert leaked not in text, (path, leaked)


def test_every_record_maps_back_to_exact_raw_bytes_and_locator(e2e):
    manifest = e2e["manifest"]
    objects = {o.sha256: o for o in manifest.objects}
    removed = {}
    for span in units(e2e, "removed_spans"):
        removed.setdefault(span["rawObjectSha256"], []).append(span)
    before_by_sha = {}
    for sha, obj in objects.items():
        data = (FIX / obj.path).read_bytes()
        assert sha256_hex(data) == sha
        doc = select_parser(obj.media_type).parse(data, dict(obj.parser_hints))
        before_by_sha[sha] = assemble_document_text(doc)
    checked = 0
    for channel in ("training", "reference_text", "quarantine"):
        for row in units(e2e, channel):
            env = row["envelope"]
            if env["unitKind"] == "embedded_asset" or env["redacted"]:
                continue
            before = before_by_sha[env["rawObjectSha256"]]
            assert env["normalization"]["beforeSha256"] == sha256_hex(before.encode("utf-8"))
            loc = env["locator"]
            start, end = loc["charStart"], loc["charEnd"]
            inner = [
                (s["charStart"] - start, s["charEnd"] - start)
                for s in removed.get(env["rawObjectSha256"], [])
                if start <= s["charStart"] and s["charEnd"] <= end
            ]
            slice_text = delete_spans(before[start:end], inner).strip()
            text = unit_text(row)
            if env["unitKind"] == "vocabulary":
                assert slice_text.startswith(row["term"]) and slice_text.endswith(row["definition"])
            elif env["unitKind"] == "example_exercise":
                assert slice_text.startswith(row["stem"])
            else:
                assert slice_text == text, (channel, loc)
            checked += 1
    assert checked >= 35


def test_reversible_provenance_before_and_after_hashes_reconstruct(e2e):
    from aivo_ml.corpus.normalize.boilerplate import Removal, restore

    receipt = e2e["run"].receipt
    spans = units(e2e, "removed_spans")
    redacted_seen = 0
    for obj in receipt["objects"]:
        sha = obj["rawObjectSha256"]
        raw = next(o for o in e2e["manifest"].objects if o.sha256 == sha)
        doc = select_parser(raw.media_type).parse((FIX / raw.path).read_bytes(), {})
        before = assemble_document_text(doc)
        rows = [s for s in spans if s["rawObjectSha256"] == sha]
        from_ledger = [
            Removal(
                s["kind"], s["charStart"], s["charEnd"], s["page"], s["itemPath"], s["removedText"]
            )
            for s in rows
        ]
        after = delete_spans(before, [(m.char_start, m.char_end) for m in from_ledger])
        assert sha256_hex(after.encode()) == obj["documentAfterSha256"]
        assert sha256_hex(before.encode()) == obj["documentBeforeSha256"]
        if any(s["redacted"] for s in rows):
            # a REDACTED span keeps its locator + digest but not its bytes: the
            # ledger alone cannot restore the before-text (documented), while
            # the raw bytes at the locator still verify against the digest
            redacted_seen += sum(1 for s in rows if s["redacted"])
            assert restore(after, from_ledger) != before
            from_raw = [
                Removal(
                    s["kind"],
                    s["charStart"],
                    s["charEnd"],
                    s["page"],
                    s["itemPath"],
                    before[s["charStart"] : s["charEnd"]] if s["redacted"] else s["removedText"],
                )
                for s in rows
            ]
            for s in rows:
                if s["redacted"]:
                    assert s["removedText"] == ""
                    assert (
                        sha256_hex(before[s["charStart"] : s["charEnd"]].encode())
                        == s["removedSha256"]
                    )
            assert restore(after, from_raw) == before
        else:
            assert restore(after, from_ledger) == before
    assert redacted_seen == 1, "exactly the footer contact line of fractions-lesson.html"
    gutenberg = [s for s in spans if s["sourceCardId"] == "fx-pd-gutenberg-style"]
    assert {s["kind"] for s in gutenberg} == {"project_boilerplate"} and len(gutenberg) == 12
    pdf = [s for s in spans if s["sourceCardId"] == "fx-pdf-guide"]
    assert sorted((s["kind"], s["page"]) for s in pdf) == [
        ("running_footer", 1),
        ("running_footer", 2),
        ("running_header", 1),
        ("running_header", 2),
    ]


def test_standards_keep_hierarchy_grade_dates_and_official_cross_references(e2e):
    standards = {
        r["code"]: r
        for r in by_card(units(e2e, "training"), "fx-standards-json")
        if r["envelope"]["unitKind"] == "curriculum_standard"
    }
    assert set(standards) == {
        "FX.M.K.CC",
        "FX.M.K.CC.1",
        "FX.M.K.CC.2",
        "FX.M.1.NF",
        "FX.M.1.NF.1",
        "FX.M.1.NF.2",
    }
    assert standards["FX.M.K.CC.1"]["hierarchyPath"] == ["FX.M.K.CC", "FX.M.K.CC.1"]
    assert standards["FX.M.K.CC.1"]["crossReferences"] == [
        {
            "targetCode": "OTHER.K.CC.A.1",
            "targetAuthorityId": "fx-other-authority",
            "relation": "official-crosswalk",
            "note": None,
        }
    ]
    assert (
        standards["FX.M.1.NF.2"]["gradeOrPhase"] is None
        and standards["FX.M.1.NF"]["gradeOrPhase"] == "1"
    )
    assert standards["FX.M.1.NF.1"]["effectiveUntil"] == "2029-08-31"
    assert standards["FX.M.K.CC.2"]["notes"] == "Instead of having to begin at 1."
    assert standards["FX.M.K.CC"]["envelope"]["locator"]["itemPath"] == "/standards/0/statement"
    assert standards["FX.M.K.CC"]["envelope"]["authorityId"] == "fx-standards-authority"
    edges = [
        e
        for e in units(e2e, "reference_graph_edges")
        if e["fromNodeId"].startswith("fx-standards-authority@")
    ]
    assert (
        "cross_reference",
        "fx-standards-authority@2024-09-01#FX.M.K.CC.1",
        "fx-other-authority@*#OTHER.K.CC.A.1",
    ) in [(e["edgeKind"], e["fromNodeId"], e["toNodeId"]) for e in edges]
    assert all(e["official"] is True for e in edges)
    assert sum(1 for e in edges if e["edgeKind"] == "parent_of") == 4


def test_ocr_hook_routes_image_only_page_to_review_and_low_quality_scan_is_withheld(e2e):
    hooks = units(e2e, "ocr_hooks")
    assert [
        (h["page"], h["detector"], h["detectorVersion"], h["confidence"], h["disposition"])
        for h in hooks
    ] == [(3, "none", None, None, "review_queue")]
    review = [r for r in units(e2e, "review_queue") if r["kind"] == "ocr_required"]
    assert len(review) == 1 and review[0]["locator"]["page"] == 3
    ocr_training = by_card(units(e2e, "training"), "fx-ocr-scan")
    assert [unit_text(r)[:40] for r in ocr_training] == ["Pupils should be taught to recognise, fi"]
    low = [
        e
        for e in units(e2e, "exclusions")
        if e["sourceCardId"] == "fx-ocr-scan" and e["kind"] == "low_quality"
    ]
    assert len(low) == 2 and all("digit-substitutions" in e["reason"] for e in low)
    noise = [s for s in units(e2e, "removed_spans") if s["sourceCardId"] == "fx-ocr-scan"]
    assert {s["kind"] for s in noise} == {"ocr_noise"}


def test_idempotent_rerun_reuses_and_tampered_outputs_are_refused(e2e):
    again = normalize_snapshot(
        FIX, e2e["manifest"], e2e["ledger"], e2e["out"], now_iso=NOW, keyring=KEYRING
    )
    assert again.reused and again.derived_version_id == e2e["run"].derived_version_id
    copy = e2e["out"].parent / "tampered"
    shutil.copytree(e2e["out"], copy)
    target = copy / e2e["run"].derived_version_id / "training" / "units.jsonl"
    target.write_text(target.read_text(encoding="utf-8") + "{}\n", encoding="utf-8")
    with pytest.raises(NormalizationRefused, match="derived-version-exists-with-different-bytes"):
        normalize_snapshot(FIX, e2e["manifest"], e2e["ledger"], copy, now_iso=NOW, keyring=KEYRING)
    assert verify_outputs(copy / e2e["run"].derived_version_id, e2e["run"].receipt) == [
        "training:digest-mismatch"
    ]


def test_reuse_verifies_the_existing_receipt_not_only_its_output_digests(
    e2e, tmp_path, monkeypatch
):
    """The reviewer's P1 probe: an edited output whose digest was ALSO
    rewritten into the receipt used to be reused. Reuse now requires a
    schema-valid receipt bound to this run's id, versions and input
    digests, a signature that verifies (no keyring ⇒ unverifiable, never a
    silent pass), or the same explicit unsigned posture — and only then the
    output digests."""
    dv = e2e["run"].derived_version_id

    def fresh(name: str) -> tuple[Path, Path, dict]:
        copy = tmp_path / name
        shutil.copytree(e2e["out"], copy)
        receipt_path = copy / dv / "run-receipt.json"
        return copy, receipt_path, json.loads(receipt_path.read_text(encoding="utf-8"))

    def write(receipt_path: Path, receipt: dict) -> None:
        receipt_path.write_text(json.dumps(receipt, indent=2, sort_keys=True), encoding="utf-8")

    def rerun(out: Path, **over):
        args = {"now_iso": NOW, "keyring": KEYRING, **over}
        return normalize_snapshot(FIX, e2e["manifest"], e2e["ledger"], out, **args)

    # 1. output edited AND the receipt's outputs[].sha256 rewritten to match
    out, receipt_path, receipt = fresh("tampered")
    target = out / dv / "training" / "units.jsonl"
    assert "half" in target.read_text(encoding="utf-8")
    target.write_text(target.read_text(encoding="utf-8").replace("half", "HALF", 1), "utf-8")
    for output in receipt["outputs"]:
        if output["name"] == "training":
            output["sha256"] = file_sha256(target)
    write(receipt_path, receipt)
    assert verify_outputs(out / dv, receipt) == [], "the digests alone would have passed"
    with pytest.raises(NormalizationRefused, match="derived-version-exists-with-invalid-signature"):
        rerun(out)
    assert "HALF" in target.read_text(encoding="utf-8"), "refusal never rewrites the directory"
    # 2. a receipt relabelled with another derived-version id
    out, receipt_path, receipt = fresh("relabelled")
    receipt["derivedVersionId"] = "dv-" + "0" * 32
    write(receipt_path, receipt)
    with pytest.raises(
        NormalizationRefused, match="derived-version-exists-with-different-derivedVersionId"
    ):
        rerun(out)
    # 3. a receipt that no longer validates against the receipt schema
    out, receipt_path, receipt = fresh("invalid")
    receipt.pop("counts")
    write(receipt_path, receipt)
    with pytest.raises(NormalizationRefused, match="derived-version-exists-with-invalid-receipt"):
        rerun(out)
    # 4. no keyring at all: the signature cannot be checked → unverifiable,
    #    even for a run that would itself be allowed to write unsigned
    out, _, _ = fresh("nokey")
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    with pytest.raises(NormalizationRefused, match="derived-version-exists-unverifiable"):
        rerun(out, keyring=None)
    with pytest.raises(NormalizationRefused, match="derived-version-exists-unverifiable"):
        rerun(out, keyring=None, allow_unsigned=True)
    # 5. an unsigned receipt is reused only under the same explicit posture
    out, receipt_path, receipt = fresh("unsigned")
    receipt["signature"] = None
    receipt["unsignedAllowed"] = True
    write(receipt_path, receipt)
    with pytest.raises(NormalizationRefused, match="derived-version-exists-unsigned"):
        rerun(out)
    assert rerun(out, allow_unsigned=True).reused is True
    receipt["unsignedAllowed"] = False
    write(receipt_path, receipt)
    with pytest.raises(NormalizationRefused, match="derived-version-exists-unsigned"):
        rerun(out, allow_unsigned=True)
    # 6. the untouched derived version is still reused
    assert rerun(e2e["out"]).reused is True


def test_parser_change_creates_a_new_derived_version_with_a_reproducible_diff(
    e2e, tmp_path, monkeypatch
):
    manifest = fixture_manifest(("gutenberg-style.txt", "ocr-scan.txt"), snapshot_id="snap-diff")
    base = normalize_snapshot(
        FIX, manifest, e2e["ledger"], tmp_path / "a", now_iso=NOW, keyring=KEYRING
    )
    same = diff_runs(base.run_dir, base.run_dir)
    assert same["identical"] is True and same["parserVersionChanges"] == []
    original = MEDIA_TYPES["text/plain"]

    def shouting_parse(data: bytes, hints) -> ParsedDocument:
        doc = original.parse(data, hints)
        for block in doc.blocks:
            if block.kind == "paragraph":
                block.text = block.text.upper()
        return doc

    bumped_spec = ParserSpec(ParserIdentity("text", "1.1.0"), shouting_parse)
    monkeypatch.setitem(MEDIA_TYPES, "text/plain", bumped_spec)
    with pytest.raises(ValueError, match="parser-version-conflict:text"):
        normalize_snapshot(
            FIX, manifest, e2e["ledger"], tmp_path / "a", now_iso=NOW, keyring=KEYRING
        )
    monkeypatch.setitem(MEDIA_TYPES, "text/markdown", bumped_spec)
    bumped = normalize_snapshot(
        FIX, manifest, e2e["ledger"], tmp_path / "a", now_iso=NOW, keyring=KEYRING
    )
    assert bumped.derived_version_id != base.derived_version_id
    assert (tmp_path / "a" / base.derived_version_id).exists() and (
        tmp_path / "a" / bumped.derived_version_id
    ).exists()
    diff = diff_runs(base.run_dir, bumped.run_dir)
    assert diff["identical"] is False
    assert diff["parserVersionChanges"] == [{"name": "text", "from": "1.0.0", "to": "1.1.0"}]
    training = diff["channels"]["training"]
    assert training["changed"] and training["added"] == [] and training["removed"] == []
    assert training["unchanged"] == 0
    assert diff_runs(base.run_dir, bumped.run_dir) == diff, "the diff itself is reproducible"


def test_derived_version_id_depends_on_config_and_ledger(e2e):
    dv = compute_derived_version_id(e2e["manifest"], e2e["ledger"], NormalizationConfig())
    assert dv == e2e["run"].derived_version_id
    assert (
        compute_derived_version_id(
            e2e["manifest"], e2e["ledger"], NormalizationConfig(min_training_quality=0.9)
        )
        != dv
    )
    other = decided_fixture_ledger()
    assert compute_derived_version_id(e2e["manifest"], other, NormalizationConfig()) != dv, (
        "new signed events → new ledger digest"
    )


@pytest.mark.parametrize("classification", NEVER_TRAINING)
def test_non_training_classifications_never_reach_training_shards(tmp_path, classification):
    ledger = load_fixture_ledger()
    obj = synthetic_object(
        tmp_path,
        ledger,
        f"fx-{classification.lower().replace('_', '-')}",
        standards_doc("N" + classification[:3]),
        "application/json",
    )
    narrow(ledger, obj.source_card_id, obj.source_card_version, classification)
    manifest = RawSnapshotManifest(snapshot_id="snap-cls", objects=(obj,))
    run = normalize_snapshot(
        tmp_path, manifest, ledger, tmp_path / "out", now_iso=NOW, keyring=KEYRING
    )
    receipt = run.receipt
    assert receipt["counts"]["training"] == 0
    summary = receipt["objects"][0]
    assert summary["classification"] == classification and summary["trainingEligible"] is False
    nodes = read_jsonl(run.run_dir, receipt, "reference_graph_nodes")
    ref_text = read_jsonl(run.run_dir, receipt, "reference_text")
    quarantine = read_jsonl(run.run_dir, receipt, "quarantine")
    excl = read_jsonl(run.run_dir, receipt, "exclusions")
    kinds = {e["kind"] for e in excl}
    assert "licence_decision_forbids_training" in kinds
    if classification in ("REFERENCE_OR_RAG_ONLY", "KT_POLICY_RESEARCH_CANDIDATE"):
        assert len(nodes) == 2 and len(ref_text) == 3 and quarantine == []
        assert "licence_decision_forbids_reference_graph" not in kinds
    else:
        # EVALUATION_ONLY / HOLD_RIGHTS_UNCLEAR / REJECTED: nothing leaves
        # quarantine — no reference text and NO graph node (a node carries
        # the objective text; the graph feeds CC-12/CC-26)
        assert nodes == [] and ref_text == [] and receipt["counts"]["referenceGraphNodes"] == 0
        assert len(quarantine) == 3 and all(
            row["envelope"]["channels"] == ["quarantine"] for row in quarantine
        )
        forbid = [e for e in excl if e["kind"] == "licence_decision_forbids_reference_graph"]
        assert len(forbid) == 1 and forbid[0]["withheldChannels"] == ["reference_graph"]
        assert forbid[0]["reason"].startswith(f"classification:{classification}:")
        for path in run.run_dir.rglob("*.jsonl"):
            if path.parent.name != "quarantine":
                assert "Count to ten." not in path.read_text(encoding="utf-8"), path
    if classification == "EVALUATION_ONLY":
        assert "evaluation_only_text_withheld" in kinds
    if classification in ("HOLD_RIGHTS_UNCLEAR", "REJECTED"):
        assert "licence_decision_forbids_reference_text" in kinds
    for row in quarantine:
        assert row["envelope"]["licence"]["classification"] == classification


def test_undecided_pending_and_revoked_sources_reach_nothing(tmp_path):
    ledger = load_fixture_ledger()
    undecided = synthetic_object(
        tmp_path, ledger, "fx-undecided", standards_doc("UND"), "application/json"
    )
    pending = synthetic_object(
        tmp_path, ledger, "fx-pending", standards_doc("PEN"), "application/json"
    )
    ledger.decide(
        "fx-pending",
        "2026-01",
        "u-legal-a",
        "legal-compliance",
        "First approval only.",
        NOW,
        classification="TRAINING_CANDIDATE",
        keyring=KEYRING,
    )
    revoked = synthetic_object(
        tmp_path, ledger, "fx-revoked", standards_doc("REV"), "application/json"
    )
    grant(ledger, "fx-revoked", "2026-01")
    revoke(ledger, "fx-revoked", "2026-01")
    manifest = RawSnapshotManifest(snapshot_id="snap-none", objects=(undecided, pending, revoked))
    run = normalize_snapshot(
        tmp_path, manifest, ledger, tmp_path / "out", now_iso=NOW, keyring=KEYRING
    )
    counts = run.receipt["counts"]
    assert (
        counts["training"] == 0
        and counts["referenceText"] == 0
        and counts["referenceGraphNodes"] == 0
    )
    assert counts["quarantine"] == counts["units"] == 9
    states = {
        o["sourceCardId"]: (o["registryState"], o["classification"]) for o in run.receipt["objects"]
    }
    assert states == {
        "fx-undecided": ("awaiting_review", None),
        "fx-pending": ("pending_second_approval", None),
        "fx-revoked": ("revoked", None),
    }
    reasons = {
        e["sourceCardId"]: e["reason"]
        for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
        if e["kind"] == "undecided_or_revoked"
    }
    assert set(reasons) == {"fx-undecided", "fx-pending", "fx-revoked"}


def test_object_level_refusals_are_recorded_and_make_the_run_refused(tmp_path):
    ledger = decided_fixture_ledger()
    good = raw_object(*E2E_OBJECTS[1])
    wrong_digest = raw_object(*E2E_OBJECTS[2], sha256="0" * 64, object_key="raw/wrong")
    unsupported = raw_object(E2E_OBJECTS[3][0], "application/zip", *E2E_OBJECTS[3][2:])
    missing_card = raw_object(*E2E_OBJECTS[4][:2], "fx-nobody", *E2E_OBJECTS[4][3:])
    (tmp_path / "raw").mkdir()
    other = tmp_path / "raw" / "standards.xml"
    other.write_bytes((RAW / "standards.xml").read_bytes())
    shutil.copy(RAW / "standards.json", tmp_path / "raw" / "standards.json")
    shutil.copy(RAW / "gutenberg-style.txt", tmp_path / "raw" / "gutenberg-style.txt")
    shutil.copy(RAW / "ocr-scan.txt", tmp_path / "raw" / "ocr-scan.txt")
    shutil.copy(RAW / "curriculum-guide.pdf", tmp_path / "raw" / "curriculum-guide.pdf")
    # bytes that a DIFFERENT card describes: the xml bytes under the csv card
    unbound = raw_object(
        "standards.xml",
        "application/xml",
        "fx-standards-csv",
        "2024-09-01",
        "fx-standards-authority",
        "2024-09-01",
        root=tmp_path,
    )
    manifest = RawSnapshotManifest(
        snapshot_id="snap-refusals",
        objects=(good, wrong_digest, unsupported, missing_card, unbound),
    )
    run = normalize_snapshot(
        tmp_path, manifest, ledger, tmp_path / "out", now_iso=NOW, keyring=KEYRING
    )
    receipt = run.receipt
    assert receipt["outcome"] == "refused" and receipt["counts"]["objectsRefused"] == 4
    assert receipt["counts"]["training"] == 7, "the clean object still normalized"
    outcomes = {o["rawObjectKey"]: o["outcome"] for o in receipt["objects"]}
    assert list(outcomes.values()).count("refused") == 4
    kinds = {
        e["rawObjectKey"]: e["kind"]
        for e in read_jsonl(run.run_dir, receipt, "exclusions")
        if e["disposition"] == "dropped"
    }
    assert kinds["raw/wrong"] == "raw_digest_mismatch"
    assert kinds[unsupported.object_key] == "unsupported_media_type"
    assert kinds[missing_card.object_key] == "source_card_missing"
    assert kinds[unbound.object_key] == "card_binding_mismatch"
    assert len(receipt["issues"]) == 4


def test_parse_refusal_is_an_object_refusal(tmp_path):
    ledger = load_fixture_ledger()
    obj = synthetic_object(
        tmp_path, ledger, "fx-dtd", b'<!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>', "application/xml"
    )
    grant(ledger, "fx-dtd", "2026-01")
    obj = raw_object(
        "fx-dtd.bin",
        "application/xml",
        "fx-dtd",
        "2026-01",
        "fx-synthetic-authority",
        "2026-01",
        root=tmp_path,
    )
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(obj,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    assert run.receipt["outcome"] == "refused"
    assert run.receipt["objects"][0]["issues"] == ["dtd-or-entity-declaration-refused"]
    assert [e["kind"] for e in read_jsonl(run.run_dir, run.receipt, "exclusions")] == [
        "parse_refused"
    ]


def test_unlocatable_ineligible_descendant_blocks_training_but_not_reference(tmp_path):
    ledger = load_fixture_ledger()
    text = b"# Halves\n\nA half is one of two equal parts of a whole object or shape.\n\nA quarter is one of four equal parts.\n"
    doc = synthetic_object(tmp_path, ledger, "fx-parent-doc", text, "text/plain")
    photo = synthetic_object(
        tmp_path,
        ledger,
        "fx-parent-doc-photo",
        b"photo-bytes",
        "text/plain",
        licence_identifier="custom-terms",
        parent=("fx-parent-doc", "2026-01"),
        level="embedded_asset",
        asset_url=f"{HOST}/assets/nowhere.jpg",
    )
    grant(ledger, "fx-parent-doc", "2026-01")
    narrow(ledger, "fx-parent-doc-photo", "2026-01", "REJECTED")
    del photo
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(doc,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    summary = run.receipt["objects"][0]
    assert (
        summary["classification"] == "TRAINING_CANDIDATE" and summary["trainingEligible"] is False
    )
    assert summary["excludedSourceIds"] == []
    assert any(
        i.startswith("descendant-card-ineligible-and-unlocatable:fx-parent-doc-photo")
        for i in summary["issues"]
    )
    assert run.receipt["counts"]["training"] == 0 and run.receipt["counts"]["referenceText"] == 2
    kinds = {e["kind"] for e in read_jsonl(run.run_dir, run.receipt, "exclusions")}
    assert {"descendant_card_unlocatable", "licence_decision_forbids_training"} <= kinds
    assert [r["kind"] for r in read_jsonl(run.run_dir, run.receipt, "review_queue")] == [
        "descendant_card_unlocatable"
    ]


def test_unparseable_card_scope_blocks_training_fail_closed(tmp_path):
    ledger = load_fixture_ledger()
    text = b"Halves\n\nA half is one of two equal parts of a whole object or shape.\n"
    doc = synthetic_object(
        tmp_path,
        ledger,
        "fx-bad-scope",
        text,
        "text/plain",
        third_party=[
            {
                "description": "A borrowed diagram somewhere in the middle",
                "scope": "figure 2 somewhere",
                "status": "excluded",
            }
        ],
    )
    grant(ledger, "fx-bad-scope", "2026-01")
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(doc,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    summary = run.receipt["objects"][0]
    assert summary["trainingEligible"] is False and run.receipt["counts"]["training"] == 0
    assert any("scope-unparseable:figure 2 somewhere" in i for i in summary["issues"])
    assert [r["kind"] for r in read_jsonl(run.run_dir, run.receipt, "review_queue")] == [
        "card_exclusion_scope_unparseable"
    ]


def test_near_duplicates_are_dropped_deterministically_regardless_of_manifest_order(tmp_path):
    ledger = load_fixture_ledger()
    paragraph = (
        "A fraction names part of a whole. The bottom number tells how many equal parts the whole "
        "is split into, and the top number tells how many of those parts we are talking about."
    )
    a = synthetic_object(
        tmp_path, ledger, "fx-dup-a", f"Lesson A\n\n{paragraph}\n".encode(), "text/plain"
    )
    b = synthetic_object(
        tmp_path, ledger, "fx-dup-b", f"Lesson B\n\n{paragraph}\n".encode(), "text/plain"
    )
    c = synthetic_object(
        tmp_path,
        ledger,
        "fx-dup-c",
        f"Lesson C\n\n{paragraph.replace('top number', 'top numbers')}\n".encode(),
        "text/plain",
    )
    for sid in ("fx-dup-a", "fx-dup-b", "fx-dup-c"):
        grant(ledger, sid, "2026-01")
    forward = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="fwd", objects=(a, b, c)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    reverse = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="rev", objects=(c, b, a)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    for run in (forward, reverse):
        assert (
            run.receipt["counts"]["exactDuplicates"] == 1
            and run.receipt["counts"]["nearDuplicates"] == 1
        )
        assert run.receipt["counts"]["training"] == 1
        dupes = [
            e
            for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
            if e["kind"] == "near_duplicate"
        ]
        assert len(dupes) == 2 and {e["disposition"] for e in dupes} == {"dropped"}
        kept = read_jsonl(run.run_dir, run.receipt, "training")[0]["envelope"]["unitId"]
        assert all(f"duplicate-of:{kept}" in e["reason"] for e in dupes)
    assert (
        read_jsonl(forward.run_dir, forward.receipt, "training")[0]["envelope"]["unitId"]
        == read_jsonl(reverse.run_dir, reverse.receipt, "training")[0]["envelope"]["unitId"]
    )
    report = json.loads((forward.run_dir / "ledgers" / "dedup-report.json").read_text())
    assert report["nearDuplicates"] == 1 and report["exactDuplicates"] == 1


def test_secret_material_and_pii_units_are_redacted_and_language_mismatch_is_reviewed(tmp_path):
    ledger = load_fixture_ledger()
    french = "Les élèves comptent jusqu'à vingt et écrivent les nombres dans l'ordre pour la classe.\n\nUne moitié est une des deux parties égales d'un objet.\n"
    secret = "Configuration note.\n\nThe upload key is AKIAIOSFODNN7EXAMPLE and must not be shared.\n\nA half is one of two equal parts of a whole object or shape.\n"
    fr = synthetic_object(tmp_path, ledger, "fx-french", french.encode("utf-8"), "text/plain")
    sec = synthetic_object(tmp_path, ledger, "fx-secret", secret.encode("utf-8"), "text/plain")
    for sid in ("fx-french", "fx-secret"):
        grant(ledger, sid, "2026-01")
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(fr, sec)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    for path in run.run_dir.rglob("*"):
        if path.is_file():
            assert "AKIAIOSFODNN7EXAMPLE" not in path.read_text(encoding="utf-8"), path
    secret_excl = [
        e
        for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
        if e["kind"] == "secret_material"
    ]
    assert len(secret_excl) == 1 and secret_excl[0]["reason"] == "secret-pattern:aws-access-key"
    assert (
        secret_excl[0]["maskedExcerpt"].startswith("AK")
        and "IOSFODNN" not in secret_excl[0]["maskedExcerpt"]
    )
    fr_summary = next(o for o in run.receipt["objects"] if o["sourceCardId"] == "fx-french")
    assert fr_summary["language"]["detected"] == "fr" and fr_summary["language"]["mismatch"] is True
    assert any(
        r["kind"] == "language_mismatch"
        for r in read_jsonl(run.run_dir, run.receipt, "review_queue")
    )
    fr_units = [
        u
        for u in read_jsonl(run.run_dir, run.receipt, "training")
        if u["envelope"]["sourceCardId"] == "fx-french"
    ]
    assert {u["envelope"]["language"]["detected"] for u in fr_units} == {"fr"}
    assert all(u["envelope"]["language"]["declared"] == "en" for u in fr_units), "never rewritten"


def test_signing_fails_closed_without_a_key_unless_explicitly_allowed(tmp_path, monkeypatch):
    for name in list(__import__("os").environ):
        if name.startswith("AIVO_TRAINING_RECEIPT_KEY_V"):
            monkeypatch.delenv(name)
    ledger = decided_fixture_ledger()
    manifest = fixture_manifest(("gutenberg-style.txt",), snapshot_id="snap-sign")
    with pytest.raises(NormalizationRefused, match="signing-unavailable"):
        normalize_snapshot(FIX, manifest, ledger, tmp_path / "out", now_iso=NOW)
    assert not (tmp_path / "out").exists() or not any((tmp_path / "out").iterdir()), (
        "nothing partial on disk"
    )
    run = normalize_snapshot(
        FIX, manifest, ledger, tmp_path / "out", now_iso=NOW, allow_unsigned=True
    )
    assert run.receipt["signature"] is None and run.receipt["unsignedAllowed"] is True


def test_receipt_signature_detects_tampering(e2e):
    receipt = e2e["run"].receipt
    payload = {k: v for k, v in receipt.items() if k != "signature"}
    tampered = json.loads(json.dumps(payload))
    tampered["counts"]["training"] += 1
    assert "payload-digest-mismatch" in verify_document_signature(
        tampered, receipt["signature"], KEYRING
    )


def test_planted_defect_routing_bug_cannot_write_a_training_shard(tmp_path, monkeypatch):
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-ref", standards_doc("REF"), "application/json")
    narrow(ledger, "fx-ref", "2026-01", "REFERENCE_OR_RAG_ONLY")
    monkeypatch.setattr(
        pipeline_module, "route_channels", lambda kind, licence: ("training", "reference_text")
    )
    with pytest.raises(
        NormalizationRefused, match="invariant-violation:non-training-unit-routed-to-training"
    ):
        normalize_snapshot(
            tmp_path,
            RawSnapshotManifest(snapshot_id="s", objects=(obj,)),
            ledger,
            tmp_path / "out",
            now_iso=NOW,
            keyring=KEYRING,
        )
    assert not (tmp_path / "out").exists()


def test_route_channels_table():
    from aivo_ml.corpus.normalize.schemas import LicenceDecision

    def licence(cls, eligible=True, revoked=False):
        return LicenceDecision(
            cls,
            "decided",
            eligible,
            revoked,
            "CC-BY-4.0",
            "permitted",
            "permitted",
            "permitted",
            "required",
            "does_not_apply",
            "does_not_apply",
            "does_not_apply",
            "none",
            "none",
            None,
            ("x",),
            (),
        )

    assert route_channels("curriculum_standard", licence("TRAINING_CANDIDATE")) == (
        "training",
        "reference_text",
        "reference_graph",
    )
    assert route_channels(
        "instructional_section", licence("TRAINING_CANDIDATE", eligible=False)
    ) == ("reference_text",)
    assert route_channels("curriculum_standard", licence("REFERENCE_OR_RAG_ONLY")) == (
        "reference_text",
        "reference_graph",
    )
    assert route_channels("instructional_section", licence("EVALUATION_ONLY")) == ()
    assert route_channels("curriculum_standard", licence("EVALUATION_ONLY")) == ()
    assert route_channels("curriculum_standard", licence("HOLD_RIGHTS_UNCLEAR")) == ()
    assert route_channels("curriculum_standard", licence("REJECTED")) == ()
    assert route_channels("curriculum_standard", licence(None)) == ()
    assert REFERENCE_GRAPH_ADMITTED == (
        "TRAINING_CANDIDATE",
        "REFERENCE_OR_RAG_ONLY",
        "KT_POLICY_RESEARCH_CANDIDATE",
    )
    for cls in ("EVALUATION_ONLY", "HOLD_RIGHTS_UNCLEAR", "REJECTED"):
        for kind in ("curriculum_standard", "instructional_section", "vocabulary"):
            assert route_channels(kind, licence(cls)) == (), (cls, kind)
    assert route_channels("curriculum_standard", licence("TRAINING_CANDIDATE", revoked=True)) == ()
    for cls in SOURCE_CARD_CLASSIFICATIONS:
        if cls != "TRAINING_CANDIDATE":
            assert "training" not in route_channels("instructional_section", licence(cls))


def test_planted_defect_graph_routing_bug_cannot_write_a_graph_node(tmp_path, monkeypatch):
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-rej", standards_doc("REJ"), "application/json")
    narrow(ledger, "fx-rej", "2026-01", "REJECTED")
    monkeypatch.setattr(
        pipeline_module, "route_channels", lambda kind, licence: ("reference_graph",)
    )
    with pytest.raises(
        NormalizationRefused,
        match="invariant-violation:non-admitted-standard-routed-to-reference-graph",
    ):
        normalize_snapshot(
            tmp_path,
            RawSnapshotManifest(snapshot_id="s", objects=(obj,)),
            ledger,
            tmp_path / "out",
            now_iso=NOW,
            keyring=KEYRING,
        )
    assert not (tmp_path / "out").exists()


ANSWER_KEY_VARIANTS_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Adding within ten</h1>
<p>Adding two numbers means putting two groups together and counting the whole group.</p>
<h2>Worked example</h2>
<p>Example 1: Two apples and two more apples. The answer is four apples, because two and two make four.</p>
<h2>Practice</h2>
<p>Q1. Three apples and one more apple. How many apples are there?</p>
<p>Q2. Which shape has four equal sides?</p>
<p>Q3. Two pens and three pens. How many pens are there? The answer is five pens, because two and three make five.</p>
<p>Answers: 1. four apples 2. the square 3. five pens</p>
<p>Solutions to the practice questions: count on from three to reach four; the square has four equal sides; count on from two to reach five.</p>
<p>Marking scheme: award one mark for each correct total and one mark for a clear explanation.</p>
<p>Correct answer: four apples, the square, five pens.</p>
<h2>Lesson flow</h2>
<p>Start with real apples on the table so that every pupil can count the whole group, then move to drawings of apples, then to numerals only; keep the pace slow enough that the counting words and the numerals stay linked for everyone in the room. Teacher only: pupils who still count from one each time need the ten frame before the written task.</p>
<p>Finish by asking pupils to draw one addition of their own and read it aloud to a partner.</p>
</main></body></html>
"""


def test_answer_keys_solutions_marking_schemes_and_late_teacher_markers_never_reach_training(
    tmp_path,
):
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-adding", ANSWER_KEY_VARIANTS_HTML, "text/html")
    grant(ledger, "fx-adding", "2026-01")
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(obj,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    assert run.receipt["objects"][0]["trainingEligible"] is True
    training = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "training")]
    reference = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "reference_text")]
    for leaked in (
        "Answers:",
        "Solutions to the practice questions",
        "Marking scheme",
        "Correct answer:",
        "answer is five",
        "five pens",
        "the square",
        "Teacher only",
        "ten frame",
    ):
        assert not any(leaked in t for t in training + reference), leaked
    assert sorted(training) == sorted(
        [
            "Adding two numbers means putting two groups together and counting the whole group.",
            "Example 1: Two apples and two more apples. The answer is four apples, because two and "
            "two make four.",
            "Q1. Three apples and one more apple. How many apples are there?",
            "Q2. Which shape has four equal sides?",
            "Q3. Two pens and three pens. How many pens are there?",
            "Finish by asking pupils to draw one addition of their own and read it aloud to a "
            "partner.",
        ]
    ), (
        "the worked example keeps its explanation; every assessment-like block and the "
        "paragraph with the late teacher-only marker are withheld"
    )
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    answer_keys = [e for e in excl if e["kind"] == "assessment_or_answer_key"]
    assert sorted((e["disposition"], e["reason"]) for e in answer_keys) == sorted(
        [
            ("dropped", "answer-key-part-of-exercise-dropped"),
            ("quarantined", "answer-marker-in-text:Answers:"),
            ("quarantined", "answer-marker-in-text:Solutions to the practice questions:"),
            ("quarantined", "answer-marker-in-text:Marking scheme:"),
            ("quarantined", "answer-marker-in-text:Correct answer:"),
        ]
    )
    assert all(
        e["locator"]["itemPath"].startswith("html[1]/body[1]/main[1]/p[") for e in answer_keys
    )
    teacher = [e for e in excl if e["kind"] == "teacher_only"]
    assert (
        len(teacher) == 1 and teacher[0]["locator"]["itemPath"] == "html[1]/body[1]/main[1]/p[10]"
    )
    before = assemble_document_text(select_parser("text/html").parse(ANSWER_KEY_VARIANTS_HTML, {}))
    dropped = next(e for e in answer_keys if e["disposition"] == "dropped")
    assert (
        before[dropped["locator"]["charStart"] : dropped["locator"]["charEnd"]]
        == "The answer is five pens, because two and three make five."
    )
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert len(quarantine) == 5 and all(
        r["envelope"]["channels"] == ["quarantine"] for r in quarantine
    )


ABBREVIATED_ANSWERS_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Adding</h1>
<p>Adding two numbers means putting two groups together and counting the whole group.</p>
<h2>Practice</h2>
<p>Q1. Three apples and one more apple. How many apples are there?</p>
<p>Ans: four apples. Q2 Ans: the square.</p>
<p>Key: 1 (b), 2 (a), 3 (d).</p>
<p>Solution 1: count on from three to reach four.</p>
<p>For teachers: pupils who still count from one each time need the ten frame.</p>
<p>Teacher's answer: the square has four equal sides.</p>
<p>Q3. Two pens and three pens. How many pens are there? Ans. five pens.</p>
<p>Key vocabulary: sum, total, altogether.</p>
</main></body></html>
"""


def test_abbreviated_answer_markers_and_teacher_prefixes_never_reach_training(tmp_path):
    """The reviewer's P1 probe: ``Ans:`` / ``Q2 Ans:`` / ``Key:`` /
    ``Teacher's answer:`` / ``For teachers:`` reached ``training/``. Each is
    now an item-level exclusion with its locator; ``Key vocabulary:`` (no
    colon after ``Key``) is ordinary lesson text and stays."""
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-abbrev", ABBREVIATED_ANSWERS_HTML, "text/html")
    grant(ledger, "fx-abbrev", "2026-01")
    run = _run_one(tmp_path, ledger, obj)
    assert run.receipt["objects"][0]["trainingEligible"] is True
    training = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "training")]
    reference = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "reference_text")]
    for leaked in (
        "Ans:",
        "Ans.",
        "four apples",
        "the square",
        "Key:",
        "(b)",
        "Solution 1",
        "ten frame",
        "For teachers",
        "Teacher's answer",
        "four equal sides",
        "five pens",
    ):
        assert not any(leaked in t for t in training + reference), leaked
    assert (
        sorted(training)
        == sorted(reference)
        == sorted(
            [
                "Adding two numbers means putting two groups together and counting the whole group.",
                "Q1. Three apples and one more apple. How many apples are there?",
                "Q3. Two pens and three pens. How many pens are there?",
                "Key vocabulary: sum, total, altogether.",
            ]
        )
    )
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    answer_keys = [e for e in excl if e["kind"] == "assessment_or_answer_key"]
    assert sorted((e["disposition"], e["reason"]) for e in answer_keys) == sorted(
        [
            ("quarantined", "answer-marker-in-text:Ans:"),
            ("quarantined", "answer-marker-in-text:Key:"),
            ("quarantined", "answer-marker-in-text:Solution:"),
            ("dropped", "answer-key-part-of-exercise-dropped"),
        ]
    )
    teacher = sorted(
        (e["locator"]["itemPath"], e["reason"]) for e in excl if e["kind"] == "teacher_only"
    )
    assert teacher == [
        ("html[1]/body[1]/main[1]/p[6]", "teacher-only-marker:For teachers:"),
        ("html[1]/body[1]/main[1]/p[7]", "teacher-only-marker:Teacher's answer"),
    ]
    before = assemble_document_text(select_parser("text/html").parse(ABBREVIATED_ANSWERS_HTML, {}))
    dropped = next(e for e in answer_keys if e["disposition"] == "dropped")
    assert before[dropped["locator"]["charStart"] : dropped["locator"]["charEnd"]] == (
        "Ans. five pens."
    )
    assert all(len(e["maskedExcerpt"]) <= 40 for e in answer_keys)
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert len(quarantine) == 5 and all(
        r["envelope"]["channels"] == ["quarantine"] for r in quarantine
    )


SUFFIX_ASSETS_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Sharing bread</h1>
<p>A loaf can be shared into two equal halves or four equal quarters.</p>
<figure><img src="/other/img/photo.jpg" alt="A different photograph"></figure>
<figure><img src="/img/photo.jpg" alt="The third-party photograph"></figure>
</main></body></html>
"""


def test_descendant_card_is_located_only_on_the_exactly_matching_asset(tmp_path):
    ledger = load_fixture_ledger()
    doc = synthetic_object(tmp_path, ledger, "fx-bread", SUFFIX_ASSETS_HTML, "text/html")
    photo = synthetic_object(
        tmp_path,
        ledger,
        "fx-bread-photo",
        b"photo-bytes",
        "text/plain",
        licence_identifier="custom-terms",
        parent=("fx-bread", "2026-01"),
        level="embedded_asset",
        asset_url=f"{HOST}/img/photo.jpg",
    )
    del photo
    grant(ledger, "fx-bread", "2026-01")
    narrow(ledger, "fx-bread-photo", "2026-01", "REJECTED")
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(doc,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    summary = run.receipt["objects"][0]
    assert summary["trainingEligible"] is True
    assert summary["excludedSourceIds"] == ["fx-bread-photo"]
    assets = read_jsonl(run.run_dir, run.receipt, "embedded_assets")
    assert [(a["reference"], a["licenceStatus"], a["matchedCardId"]) for a in assets] == [
        ("/other/img/photo.jpg", "unresolved", None),
        ("/img/photo.jpg", "card_ineligible", "fx-bread-photo"),
    ], "the card is located on the exactly matching asset, never on a filename-suffix match"


def test_descendant_card_on_a_suffix_only_match_stays_unlocatable_and_blocks_training(tmp_path):
    ledger = load_fixture_ledger()
    html = SUFFIX_ASSETS_HTML.replace(
        b'<figure><img src="/img/photo.jpg" alt="The third-party photograph"></figure>\n', b""
    )
    doc = synthetic_object(tmp_path, ledger, "fx-bread2", html, "text/html")
    photo = synthetic_object(
        tmp_path,
        ledger,
        "fx-bread2-photo",
        b"photo-bytes-2",
        "text/plain",
        licence_identifier="custom-terms",
        parent=("fx-bread2", "2026-01"),
        level="embedded_asset",
        asset_url=f"{HOST}/img/photo.jpg",
    )
    del photo
    grant(ledger, "fx-bread2", "2026-01")
    narrow(ledger, "fx-bread2-photo", "2026-01", "REJECTED")
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(doc,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    summary = run.receipt["objects"][0]
    assert summary["trainingEligible"] is False and summary["excludedSourceIds"] == []
    assert run.receipt["counts"]["training"] == 0
    assets = read_jsonl(run.run_dir, run.receipt, "embedded_assets")
    assert [(a["reference"], a["licenceStatus"], a["matchedCardId"]) for a in assets] == [
        ("/other/img/photo.jpg", "unresolved", None)
    ]
    assert "descendant_card_unlocatable" in {
        e["kind"] for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
    }


def test_snapshot_manifest_validation_fails_closed():
    good = fixture_manifest(("gutenberg-style.txt",))
    assert good.validate() == []
    dup = RawSnapshotManifest(snapshot_id="s", objects=good.objects + good.objects)
    assert any("duplicate" in i for i in dup.validate())
    with pytest.raises(SnapshotManifestInvalid, match="path:must-be-relative-and-contained"):
        RawSnapshotManifest.from_dict(
            {"snapshotId": "s", "objects": [{**good.objects[0].to_dict(), "path": "../x"}]}
        )
    with pytest.raises(SnapshotManifestInvalid, match="sourceCardId:invalid"):
        RawSnapshotManifest.from_dict(
            {
                "snapshotId": "s",
                "objects": [{**good.objects[0].to_dict(), "sourceCardId": "Bad Id"}],
            }
        )
    with pytest.raises(SnapshotManifestInvalid, match="objects:empty"):
        RawSnapshotManifest.from_dict({"snapshotId": "s", "objects": []})
    with pytest.raises(NormalizationRefused, match="snapshot-manifest"):
        normalize_snapshot(
            FIX, dup, load_fixture_ledger(), FIX / "never", now_iso=NOW, keyring=KEYRING
        )
    round_trip = RawSnapshotManifest.from_dict(good.to_dict())
    assert round_trip == good and round_trip.digest() == good.digest()


# ── Review-fix pass 2: probes beyond the committed fixtures ─────────────

NESTED_QUOTE_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Sharing a loaf</h1>
<p>A loaf can be shared into two equal halves or four equal quarters.</p>
<blockquote><p>Half a loaf is better than none, half a sky still holds the sun; share the loaf and share the light.</p></blockquote>
<blockquote><ul><li>Many hands make light work, and many halves make many wholes.</li></ul></blockquote>
<p>Fold the strip in half and name each part <q>one half of the strip</q> as you fold.</p>
<p>Finish by drawing a loaf cut into quarters and labelling every part.</p>
</main></body></html>
"""


def _run_one(tmp_path, ledger, obj):
    return normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(obj,)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )


def _no_leak(run, *needles: str) -> None:
    for path in run.run_dir.rglob("*"):
        if path.is_file():
            text = path.read_text(encoding="utf-8")
            for needle in needles:
                assert needle not in text, (path, needle)


def test_blockquote_paragraphs_and_list_items_are_external_passages_and_never_reach_training(
    tmp_path,
):
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-loaf", NESTED_QUOTE_HTML, "text/html")
    grant(ledger, "fx-loaf", "2026-01")
    run = _run_one(tmp_path, ledger, obj)
    assert run.receipt["objects"][0]["trainingEligible"] is True
    training = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "training")]
    reference = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "reference_text")]
    for leaked in ("Half a loaf", "Many hands", "one half of the strip"):
        assert not any(leaked in t for t in training + reference), leaked
    assert (
        sorted(training)
        == sorted(reference)
        == [
            "A loaf can be shared into two equal halves or four equal quarters.",
            "Finish by drawing a loaf cut into quarters and labelling every part.",
        ]
    )
    passages = [
        e
        for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
        if e["kind"] == "external_passage"
    ]
    assert sorted((e["reason"], e["locator"]["itemPath"]) for e in passages) == [
        ("quoted-third-party-passage", "html[1]/body[1]/main[1]/blockquote[1]/p[1]"),
        ("quoted-third-party-passage", "html[1]/body[1]/main[1]/blockquote[2]/ul[1]/li[1]"),
        ("quoted-third-party-passage", "html[1]/body[1]/main[1]/p[2]"),
    ]
    assert all(e["withheldChannels"] == ["training", "reference_text"] for e in passages)
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert len(quarantine) == 3
    assert all(r["envelope"]["channels"] == ["quarantine"] for r in quarantine)
    assert {e["unitId"] for e in passages} == {r["envelope"]["unitId"] for r in quarantine}


PII_CHROME_HTML = b"""<!DOCTYPE html><html lang="en"><body>
<header class="site-header"><nav aria-label="Main"><a href="/">Home</a> <a href="/help">Help desk: helpdesk.person@example.com</a></nav></header>
<div id="cookie-banner" role="dialog">We use cookies to improve your experience. <button>Accept all cookies</button></div>
<main>
<h1>Halves</h1>
<p>A half is one of two equal parts of a whole object or shape.</p>
<p>A quarter is one of four equal parts of a whole object or shape.</p>
</main>
<footer>
<p>Contact the webmaster: sam.jones@example.com or 555-123-4567 for accessibility requests about this page.</p>
<p>Deploy token for the editors: AKIAIOSFODNN7EXAMPLE (do not share).</p>
</footer>
</body></html>
"""
PII_GUTENBERG_TXT = b"""The Project Gutenberg eBook of The Fixture Primer, by Anonymous

Produced by Jane Roe (jane.roe@example.com) and the online distributed proofreading team.

*** START OF THE PROJECT GUTENBERG EBOOK THE FIXTURE PRIMER ***

THE FIXTURE PRIMER

A half is one of two equal parts of a whole loaf, and a quarter is one of four.

*** END OF THE PROJECT GUTENBERG EBOOK THE FIXTURE PRIMER ***
"""


def test_personal_data_and_secrets_in_removed_boilerplate_are_redacted_from_the_ledger(tmp_path):
    """Site chrome, navigation and project headers are exactly where contact
    details live: every removed span is scanned BEFORE the removed-spans
    ledger is written. A hit keeps the span's locator and digest (the raw
    bytes stay addressable and verifiable) but not its bytes."""
    ledger = load_fixture_ledger()
    html = synthetic_object(tmp_path, ledger, "fx-chrome", PII_CHROME_HTML, "text/html")
    txt = synthetic_object(
        tmp_path,
        ledger,
        "fx-primer",
        PII_GUTENBERG_TXT,
        "text/plain",
        licence_identifier="public-domain",
    )
    for sid in ("fx-chrome", "fx-primer"):
        grant(ledger, sid, "2026-01")
    run = normalize_snapshot(
        tmp_path,
        RawSnapshotManifest(snapshot_id="s", objects=(html, txt)),
        ledger,
        tmp_path / "out",
        now_iso=NOW,
        keyring=KEYRING,
    )
    assert run.receipt["outcome"] == "completed"
    _no_leak(
        run, "helpdesk.person", "sam.jones", "555-123-4567", "AKIAIOSFODNN7EXAMPLE", "jane.roe"
    )
    training = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "training")]
    assert sorted(training) == [
        "A half is one of two equal parts of a whole loaf, and a quarter is one of four.",
        "A half is one of two equal parts of a whole object or shape.",
        "A quarter is one of four equal parts of a whole object or shape.",
    ]
    spans = read_jsonl(run.run_dir, run.receipt, "removed_spans")
    html_spans = {s["itemPath"]: s for s in spans if s["sourceCardId"] == "fx-chrome"}
    assert {p: (s["kind"], s["redacted"]) for p, s in html_spans.items()} == {
        "html[1]/body[1]/header[1]/nav[1]": ("navigation", True),
        "html[1]/body[1]/div[1]": ("cookie_banner", False),
        "html[1]/body[1]/footer[1]/p[1]": ("site_chrome", True),
        "html[1]/body[1]/footer[1]/p[2]": ("site_chrome", True),
    }
    assert html_spans["html[1]/body[1]/div[1]"]["removedText"].startswith("We use cookies")
    before = assemble_document_text(select_parser("text/html").parse(PII_CHROME_HTML, {}))
    for s in html_spans.values():
        if s["redacted"]:
            assert s["removedText"] == ""
            raw_slice = before[s["charStart"] : s["charEnd"]]
            assert sha256_hex(raw_slice.encode("utf-8")) == s["removedSha256"]
            assert "@" in raw_slice or "AKIA" in raw_slice
    primer = [s for s in spans if s["sourceCardId"] == "fx-primer"]
    assert {s["kind"] for s in primer} == {"project_boilerplate"}
    assert [s["redacted"] for s in primer].count(True) == 1
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    span_excl = [e for e in excl if e["kind"] in ("personal_data", "secret_material")]
    assert sorted((e["sourceCardId"], e["kind"], e["reason"]) for e in span_excl) == [
        ("fx-chrome", "personal_data", "pii-patterns:email,phone-us:in-removed-span:site_chrome"),
        ("fx-chrome", "personal_data", "pii-patterns:email:in-removed-span:navigation"),
        (
            "fx-chrome",
            "secret_material",
            "secret-pattern:aws-access-key:in-removed-span:site_chrome",
        ),
        ("fx-primer", "personal_data", "pii-patterns:email:in-removed-span:project_boilerplate"),
    ]
    assert all(
        e["unitId"] is None
        and e["disposition"] == "dropped"
        and e["withheldChannels"] == ["training", "reference_text", "reference_graph"]
        and e["detector"]["name"] == "pii"
        for e in span_excl
    )
    locators = {e["reason"]: e["locator"]["itemPath"] for e in span_excl}
    assert locators["pii-patterns:email:in-removed-span:navigation"] == (
        "html[1]/body[1]/header[1]/nav[1]"
    )
    assert locators["secret-pattern:aws-access-key:in-removed-span:site_chrome"] == (
        "html[1]/body[1]/footer[1]/p[2]"
    )
    assert locators["pii-patterns:email:in-removed-span:project_boilerplate"] == "line:3-3"
    secret = next(e for e in span_excl if e["kind"] == "secret_material")
    assert secret["maskedExcerpt"].startswith("AK") and "IOSFODNN" not in secret["maskedExcerpt"]
    report = json.loads((run.run_dir / "ledgers" / "pii-report.json").read_text(encoding="utf-8"))
    assert report["removedSpansWithHits"] == 3 and report["unitsWithHits"] == 0
    assert report["hitsByPattern"] == {"email": 3, "phone-us": 1}
    assert read_jsonl(run.run_dir, run.receipt, "review_queue") == []


TAINTED_STANDARDS_JSON = json.dumps(
    {
        "title": "Tainted standards",
        "standards": [
            {"code": "T.1", "statement": "Count to ten by ones.", "gradeLevel": "K"},
            {
                "code": "T.2",
                "statement": "Recite the counting rhyme, licensed under CC BY-NC 4.0 by the "
                "Fixture Poetry Society.",
                "gradeLevel": "K",
            },
            {
                "code": "T.3",
                "statement": "Excerpt from a commercial workbook: count the apples on the page.",
                "gradeLevel": "K",
            },
            {
                "code": "T.4",
                "statement": "Compare two groups of objects by matching.",
                "notes": "Teacher only: use the ten frame before the written task.",
                "gradeLevel": "K",
            },
            {
                "code": "T.5",
                "statement": "Order the numbers to ten.",
                "label": "Answer key: ten, nine, eight",
                "gradeLevel": "K",
            },
        ],
    }
).encode("utf-8")


@pytest.mark.parametrize("classification", ["TRAINING_CANDIDATE", "REFERENCE_OR_RAG_ONLY"])
def test_item_level_exclusions_on_a_standard_withhold_the_reference_graph_too(
    tmp_path, classification
):
    """A node republishes objectiveText, label and notes: a separately
    licensed, quoted, teacher-only or answer-key statement — in ANY of the
    three fields — never becomes a node, whatever the source's classification."""
    ledger = load_fixture_ledger()
    obj = synthetic_object(
        tmp_path, ledger, "fx-tainted", TAINTED_STANDARDS_JSON, "application/json"
    )
    if classification == "TRAINING_CANDIDATE":
        grant(ledger, "fx-tainted", "2026-01")
    else:
        narrow(ledger, "fx-tainted", "2026-01", classification)
    run = _run_one(tmp_path, ledger, obj)
    nodes = read_jsonl(run.run_dir, run.receipt, "reference_graph_nodes")
    assert [n["code"] for n in nodes] == ["T.1"]
    assert run.receipt["counts"]["referenceGraphNodes"] == 1
    for path in run.run_dir.rglob("*.jsonl"):
        if path.parent.name != "quarantine":
            text = path.read_text(encoding="utf-8")
            for tainted in (
                "Fixture Poetry Society",
                "commercial workbook",
                "ten frame",
                "ten, nine, eight",
            ):
                assert tainted not in text, (path, tainted)
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert sorted(r["code"] for r in quarantine) == ["T.2", "T.3", "T.4", "T.5"]
    assert all(r["envelope"]["channels"] == ["quarantine"] for r in quarantine)
    by_unit = {r["envelope"]["unitId"]: r["code"] for r in quarantine}
    item_excl = [e for e in read_jsonl(run.run_dir, run.receipt, "exclusions") if e["unitId"]]
    assert sorted((by_unit[e["unitId"]], e["kind"]) for e in item_excl) == [
        ("T.2", "separately_licensed_component"),
        ("T.3", "external_passage"),
        ("T.4", "teacher_only"),
        ("T.5", "assessment_or_answer_key"),
    ]
    assert all(
        e["withheldChannels"] == ["training", "reference_text", "reference_graph"]
        for e in item_excl
    )
    kept = next(
        r for r in read_jsonl(run.run_dir, run.receipt, "reference_text") if r["code"] == "T.1"
    )
    assert "reference_graph" in kept["envelope"]["channels"]


def test_planted_defect_text_only_withholding_on_a_standard_cannot_write_a_graph_node(
    tmp_path, monkeypatch
):
    ledger = load_fixture_ledger()
    obj = synthetic_object(
        tmp_path, ledger, "fx-tainted2", TAINTED_STANDARDS_JSON, "application/json"
    )
    grant(ledger, "fx-tainted2", "2026-01")
    real = exclusions_module.text_findings

    def text_channels_only(*args, **kwargs):
        return [
            replace(f, withheld=exclusions_module.TEXT_CHANNELS) if f.withheld else f
            for f in real(*args, **kwargs)
        ]

    monkeypatch.setattr(exclusions_module, "text_findings", text_channels_only)
    with pytest.raises(
        NormalizationRefused,
        match="invariant-violation:excluded-standard-routed-to-reference-graph",
    ):
        _run_one(tmp_path, ledger, obj)
    assert not (tmp_path / "out").exists()


BORROWED_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Sharing bread</h1>
<p>A loaf can be shared into two equal halves or four equal quarters.</p>
<h2>Borrowed passage</h2>
<p>The baker's rhyme: cut it once for two, cut it twice for four, share it round the table and there is always more.</p>
<h2>Practice</h2>
<p>Q1. Cut a paper loaf into quarters and name each part.</p>
</main></body></html>
"""


def _borrowed_lesson(tmp_path, ledger, scope: str):
    """A CC BY lesson whose card declares a borrowed, custom-terms passage at
    ``scope`` and carries a REJECTED text descendant card for it."""
    doc = synthetic_object(
        tmp_path,
        ledger,
        "fx-borrowed",
        BORROWED_HTML,
        "text/html",
        third_party=[
            {
                "description": "Borrowed rhyme from a commercial reader",
                "scope": scope,
                "licenceIdentifier": "custom-terms",
                "status": "excluded",
            }
        ],
    )
    rhyme = synthetic_object(
        tmp_path,
        ledger,
        "fx-borrowed-rhyme",
        b"rhyme-bytes",
        "text/plain",
        licence_identifier="custom-terms",
        parent=("fx-borrowed", "2026-01"),
        level="page_or_item",
    )
    del rhyme
    grant(ledger, "fx-borrowed", "2026-01")
    narrow(ledger, "fx-borrowed-rhyme", "2026-01", "REJECTED")
    return doc


def test_card_scope_that_matches_nothing_blocks_training_and_locates_no_descendant(tmp_path):
    """The reviewer's probe: an unpaginated HTML lesson, a ``page:7`` scope
    with the descendant's licence identifier. The scope matches nothing, so
    it excluded nothing — it cannot vouch for the descendant, the object is
    withheld from training and both facts go to the review queue."""
    ledger = load_fixture_ledger()
    doc = _borrowed_lesson(tmp_path, ledger, "page:7")
    run = _run_one(tmp_path, ledger, doc)
    summary = run.receipt["objects"][0]
    assert summary["trainingEligible"] is False and summary["excludedSourceIds"] == []
    assert run.receipt["counts"]["training"] == 0
    assert any("scope-matches-nothing:page:7" in i for i in summary["issues"])
    assert any(
        i.startswith("descendant-card-ineligible-and-unlocatable:fx-borrowed-rhyme")
        for i in summary["issues"]
    )
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    kinds = {e["kind"] for e in excl}
    assert {
        "card_exclusion_scope_unmatched",
        "descendant_card_unlocatable",
        "licence_decision_forbids_training",
    } <= kinds
    assert "card_third_party_exclusion" not in kinds
    unmatched = next(e for e in excl if e["kind"] == "card_exclusion_scope_unmatched")
    assert unmatched["withheldChannels"] == ["training"] and unmatched["locator"] is None
    assert [r["kind"] for r in read_jsonl(run.run_dir, run.receipt, "review_queue")] == [
        "card_exclusion_scope_unmatched",
        "descendant_card_unlocatable",
    ]
    assert "baker" not in (run.run_dir / "training" / "units.jsonl").read_text(encoding="utf-8")
    assert all(
        "training" not in u["envelope"]["channels"]
        for u in read_jsonl(run.run_dir, run.receipt, "reference_text")
    )


def test_card_scope_that_matches_content_locates_the_descendant_and_excludes_exactly_it(
    tmp_path,
):
    ledger = load_fixture_ledger()
    doc = _borrowed_lesson(tmp_path, ledger, "section:Borrowed passage")
    run = _run_one(tmp_path, ledger, doc)
    summary = run.receipt["objects"][0]
    assert summary["trainingEligible"] is True
    assert summary["excludedSourceIds"] == ["fx-borrowed-rhyme"] and summary["issues"] == []
    training = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "training")]
    reference = [unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "reference_text")]
    assert (
        sorted(training)
        == sorted(reference)
        == [
            "A loaf can be shared into two equal halves or four equal quarters.",
            "Q1. Cut a paper loaf into quarters and name each part.",
        ]
    )
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    scoped = [e for e in excl if e["kind"] == "card_third_party_exclusion"]
    assert len(scoped) == 1 and scoped[0]["locator"]["itemPath"] == "html[1]/body[1]/main[1]/p[2]"
    assert scoped[0]["withheldChannels"] == ["training", "reference_text", "reference_graph"]
    assert "card_exclusion_scope_unmatched" not in {e["kind"] for e in excl}
    assert read_jsonl(run.run_dir, run.receipt, "review_queue") == []
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert [unit_text(r)[:17] for r in quarantine] == ["The baker's rhyme"]


TWO_BORROWED_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Sharing bread</h1>
<p>A loaf can be shared into two equal halves or four equal quarters.</p>
<h2>Borrowed passage</h2>
<p>The baker's rhyme: cut it once for two, cut it twice for four.</p>
<h2>Second borrowed passage</h2>
<p>The miller's song: grind it fine, grind it slow, half for you and half to go.</p>
</main></body></html>
"""


def _two_borrowed_lesson(tmp_path, ledger, scopes: list[str]):
    """A CC BY lesson with TWO rejected custom-terms text descendants and the
    given card scopes (each carrying the descendants' licence identifier)."""
    doc = synthetic_object(
        tmp_path,
        ledger,
        "fx-two",
        TWO_BORROWED_HTML,
        "text/html",
        third_party=[
            {
                "description": f"Borrowed component {i + 1}",
                "scope": scope,
                "licenceIdentifier": "custom-terms",
                "status": "excluded",
            }
            for i, scope in enumerate(scopes)
        ],
    )
    for sid in ("fx-two-rhyme", "fx-two-song"):
        synthetic_object(
            tmp_path,
            ledger,
            sid,
            sid.encode(),
            "text/plain",
            licence_identifier="custom-terms",
            parent=("fx-two", "2026-01"),
            level="page_or_item",
        )
    grant(ledger, "fx-two", "2026-01")
    narrow(ledger, "fx-two-rhyme", "2026-01", "REJECTED")
    narrow(ledger, "fx-two-song", "2026-01", "REJECTED")
    return doc


@pytest.mark.parametrize(
    "scopes",
    [["section:Borrowed passage"], ["section:Borrowed passage", "section:Second borrowed passage"]],
    ids=["one-scope", "two-scopes"],
)
def test_one_matched_scope_cannot_vouch_for_two_descendants_sharing_its_licence(tmp_path, scopes):
    """The reviewer's P0 probe: two REJECTED ``custom-terms`` descendants and
    a single matched ``section:Borrowed passage`` scope used to yield
    ``excludedSourceIds == [both]``, ``trainingEligible == True`` and the
    second borrowed passage in ``training/``. The scope link is one-to-one:
    with two descendants under one licence identifier neither is vouched
    for (even with two scopes — the pipeline never guesses which is which),
    the object is withheld from training, and because the unlocated
    descendants are TEXT (not embedded assets) nothing of the object leaves
    quarantine at all."""
    ledger = load_fixture_ledger()
    doc = _two_borrowed_lesson(tmp_path, ledger, scopes)
    run = _run_one(tmp_path, ledger, doc)
    summary = run.receipt["objects"][0]
    assert summary["classification"] == "TRAINING_CANDIDATE"
    assert summary["trainingEligible"] is False and summary["excludedSourceIds"] == []
    for sid in ("fx-two-rhyme", "fx-two-song"):
        assert any(
            i.startswith(
                f"descendant-card-ineligible-and-unlocatable:{sid}@2026-01:"
                f"ambiguous-licenceIdentifier-link:custom-terms:descendants:2:"
                f"matched-scopes:{len(scopes)}"
            )
            for i in summary["issues"]
        ), summary["issues"]
    counts = run.receipt["counts"]
    assert counts["training"] == 0 and counts["referenceText"] == 0
    assert counts["referenceGraphNodes"] == 0 and counts["quarantine"] == 3
    for name in ("training", "reference_text"):
        assert read_jsonl(run.run_dir, run.receipt, name) == []
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert sorted(unit_text(r)[:16] for r in quarantine) == [
        "A loaf can be sh",
        "The baker's rhym",
        "The miller's son",
    ]
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    unlocatable = [e for e in excl if e["kind"] == "descendant_card_unlocatable"]
    assert len(unlocatable) == 2 and all(
        e["withheldChannels"] == ["training", "reference_text", "reference_graph"]
        and e["disposition"] == "quarantined"
        for e in unlocatable
    )
    scoped = sorted(
        e["locator"]["itemPath"] for e in excl if e["kind"] == "card_third_party_exclusion"
    )
    assert scoped == [f"html[1]/body[1]/main[1]/p[{i + 2}]" for i in range(len(scopes))], (
        "the matched scopes still exclude exactly what they name"
    )
    assert "card_exclusion_scope_unmatched" not in {e["kind"] for e in excl}
    assert sorted(r["kind"] for r in read_jsonl(run.run_dir, run.receipt, "review_queue")) == [
        "descendant_card_unlocatable",
        "descendant_card_unlocatable",
    ]
    for path in (
        "training/units.jsonl",
        "reference/text/units.jsonl",
        "reference/graph/nodes.jsonl",
    ):
        assert (run.run_dir / path).read_text(encoding="utf-8") == ""


def test_planted_defect_widening_scope_linker_cannot_unblock_training(tmp_path, monkeypatch):
    """If the linker ever regresses to the pre-1.3.0 behaviour — one matched
    scope vouches for EVERY descendant sharing its licence identifier (the
    reviewer's P0) — or vouches through a scope that matched nothing, or
    for a card that never needed locating, the pipeline's own cross-check
    (`_assert_one_to_one_scope_links`) refuses the whole run and nothing is
    written. Rights can only narrow through this path, never widen."""

    def widening(descendants, needing, asset_located, entries):
        located = {}
        for sid in needing:
            card = next(d for d in descendants if str(d.get("sourceId")) == sid)
            identifier = (card.get("licence") or {}).get("identifier")
            for entry in entries:
                if entry.matched and entry.licence_identifier == identifier:
                    located[sid] = f"scope-link:licenceIdentifier:{entry.scope_text}"
                    break
        return located, {}

    monkeypatch.setattr(exclusions_module, "link_descendants_to_scopes", widening)
    ledger = load_fixture_ledger()
    doc = _two_borrowed_lesson(tmp_path, ledger, ["section:Borrowed passage"])
    with pytest.raises(
        NormalizationRefused,
        match=r"invariant-violation:scope-link-vouches-for-multiple-descendants:.*:"
        r"section:Borrowed passage:fx-two-rhyme,fx-two-song",
    ):
        _run_one(tmp_path, ledger, doc)
    assert not (tmp_path / "out").exists()

    # a linker that vouches through a scope that matched NOTHING (page:7 on
    # an unpaginated lesson) is refused as well
    monkeypatch.setattr(
        exclusions_module,
        "link_descendants_to_scopes",
        lambda *a: ({"fx-borrowed-rhyme": "scope-link:licenceIdentifier:page:7"}, {}),
    )
    unmatched_root = tmp_path / "unmatched"
    ledger = load_fixture_ledger()
    doc = _borrowed_lesson(unmatched_root, ledger, "page:7")
    with pytest.raises(
        NormalizationRefused, match="invariant-violation:scope-link-to-unmatched-scope"
    ):
        _run_one(unmatched_root, ledger, doc)
    assert not (unmatched_root / "out").exists()

    # … and one that "locates" a card nobody asked about, or answers with
    # something that is not a scope link at all
    for bogus, code in (
        ({"fx-nobody": "scope-link:licenceIdentifier:section:Borrowed passage"}, "unknown"),
        ({"fx-borrowed-rhyme": "assetUrl-match:html[1]/body[1]/main[1]/p[2]"}, "malformed"),
    ):
        monkeypatch.setattr(
            exclusions_module, "link_descendants_to_scopes", lambda *a, b=bogus: (b, {})
        )
        root = tmp_path / code
        ledger = load_fixture_ledger()
        doc = _borrowed_lesson(root, ledger, "section:Borrowed passage")
        expected = {
            "unknown": "invariant-violation:scope-link-for-unknown-descendant",
            "malformed": "invariant-violation:scope-link-malformed",
        }[code]
        with pytest.raises(NormalizationRefused, match=expected):
            _run_one(root, ledger, doc)
        assert not (root / "out").exists()

    # the real linker still passes the same cross-check (1:1 link honoured)
    monkeypatch.undo()
    honest_root = tmp_path / "honest"
    ledger = load_fixture_ledger()
    doc = _borrowed_lesson(honest_root, ledger, "section:Borrowed passage")
    run = _run_one(honest_root, ledger, doc)
    summary = run.receipt["objects"][0]
    assert summary["trainingEligible"] is True
    assert summary["excludedSourceIds"] == ["fx-borrowed-rhyme"]


def test_planted_defect_scope_hit_count_divergence_refuses_the_run(tmp_path, monkeypatch):
    """The licence decision trusts the dry run; if unit construction ever saw
    different scope matches the decision could be wrong — refuse everything."""
    ledger = load_fixture_ledger()
    doc = _borrowed_lesson(tmp_path, ledger, "section:Borrowed passage")
    real = pipeline_module._scope_hit_counts
    monkeypatch.setattr(
        pipeline_module, "_scope_hit_counts", lambda *a, **k: [0 for _ in real(*a, **k)]
    )
    with pytest.raises(
        NormalizationRefused, match="invariant-violation:card-scope-hit-count-divergence"
    ):
        _run_one(tmp_path, ledger, doc)
    assert not (tmp_path / "out").exists()


TABLE_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Adding within ten</h1>
<p>Adding two numbers means putting two groups together and counting the whole group.</p>
<h2>Practice</h2>
<p>Q1. Three apples and one more apple. How many apples are there?</p>
<table><tr><th>Question</th><th>Answer</th></tr><tr><td>1</td><td>four apples</td></tr><tr><td>2</td><td>the square</td></tr></table>
<h2>Number words</h2>
<table><tr><td>one</td><td>two</td></tr><tr><td>three</td><td>four</td></tr></table>
<h2>Vocabulary table</h2>
<table><tr><th>Word</th><th>Meaning</th></tr><tr><td>sum</td><td>The whole group you get by putting two groups together.</td></tr></table>
</main></body></html>
"""


def test_table_form_answer_keys_and_bare_cells_never_reach_training(tmp_path):
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-tables", TABLE_HTML, "text/html")
    grant(ledger, "fx-tables", "2026-01")
    run = _run_one(tmp_path, ledger, obj)
    training = sorted(unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "training"))
    reference = sorted(unit_text(r) for r in read_jsonl(run.run_dir, run.receipt, "reference_text"))
    assert (
        training
        == reference
        == [
            "Adding two numbers means putting two groups together and counting the whole group.",
            "Q1. Three apples and one more apple. How many apples are there?",
            "The whole group you get by putting two groups together.",
        ]
    )
    excl = read_jsonl(run.run_dir, run.receipt, "exclusions")
    table_key = [e for e in excl if e["kind"] == "assessment_or_answer_key"]
    assert {e["reason"] for e in table_key} == {"table-header-matches-assessment:Answer"}
    t1 = "html[1]/body[1]/main[1]/table[1]"
    assert {e["locator"]["itemPath"] for e in table_key} == {
        f"{t1}/tr[1]/th[1]",
        f"{t1}/tr[1]/th[2]",
        f"{t1}/tr[2]/td[1]",
        f"{t1}/tr[2]/td[2]",
        f"{t1}/tr[3]/td[1]",
        f"{t1}/tr[3]/td[2]",
    }
    bare = [
        e
        for e in excl
        if e["kind"] == "low_quality" and e["reason"].startswith("table-cell-single-token")
    ]
    assert len(bare) == 11, "Question Answer 1 2 one two three four Word Meaning sum"
    assert all(e["detector"]["name"] == "quality" for e in bare)
    quarantine = read_jsonl(run.run_dir, run.receipt, "quarantine")
    assert len(quarantine) == 13 and all(
        r["envelope"]["channels"] == ["quarantine"] for r in quarantine
    )


ALT_TEXT_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Our class</h1>
<p>A half is one of two equal parts of a whole object or shape.</p>
<figure><img src="/img/strips.jpg" alt="Paper strips folded in half"></figure>
<figure><img src="/img/class.jpg" alt="The class with their teacher, jane.doe@example.com, holding paper strips"></figure>
</main></body></html>
"""


def test_personal_data_in_asset_alt_text_is_redacted_and_the_asset_quarantined(tmp_path):
    ledger = load_fixture_ledger()
    doc = synthetic_object(tmp_path, ledger, "fx-class", ALT_TEXT_HTML, "text/html")
    for name in ("strips", "class"):
        photo = synthetic_object(
            tmp_path,
            ledger,
            f"fx-class-{name}",
            f"photo-{name}".encode(),
            "text/plain",
            parent=("fx-class", "2026-01"),
            level="embedded_asset",
            asset_url=f"{HOST}/img/{name}.jpg",
        )
        del photo
        grant(ledger, f"fx-class-{name}", "2026-01")
    grant(ledger, "fx-class", "2026-01")
    run = _run_one(tmp_path, ledger, doc)
    _no_leak(run, "jane.doe")
    assets = {a["reference"]: a for a in read_jsonl(run.run_dir, run.receipt, "embedded_assets")}
    strips, klass = assets["/img/strips.jpg"], assets["/img/class.jpg"]
    assert strips["licenceStatus"] == klass["licenceStatus"] == "card_approved"
    assert strips["envelope"]["channels"] == ["reference_text"]
    assert strips["altText"] == "Paper strips folded in half" and not strips["envelope"]["redacted"]
    assert klass["envelope"]["channels"] == ["quarantine"]
    assert klass["envelope"]["redacted"] is True and klass["altText"] == ""
    pii_excl = [
        e
        for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
        if e["kind"] == "personal_data"
    ]
    assert len(pii_excl) == 1 and pii_excl[0]["unitId"] == klass["envelope"]["unitId"]
    assert pii_excl[0]["reason"] == "pii-patterns:email:in-asset-alt-text"
    assert pii_excl[0]["locator"]["itemPath"] == "html[1]/body[1]/main[1]/figure[2]/img[1]"
    report = json.loads((run.run_dir / "ledgers" / "pii-report.json").read_text(encoding="utf-8"))
    assert report["unitsWithHits"] == 1 and report["hitsByPattern"] == {"email": 1}


HEADING_PII_HTML = b"""<!DOCTYPE html><html lang="en"><body><main>
<h1>Halves</h1>
<p>A half is one of two equal parts of a whole object or shape.</p>
<h2>Questions? Email jane.doe@example.com</h2>
<p>Fold the strip in half and check that the two parts match exactly.</p>
</main></body></html>
"""


def test_personal_data_in_a_section_heading_is_masked_on_every_unit(tmp_path):
    ledger = load_fixture_ledger()
    obj = synthetic_object(tmp_path, ledger, "fx-heading", HEADING_PII_HTML, "text/html")
    grant(ledger, "fx-heading", "2026-01")
    run = _run_one(tmp_path, ledger, obj)
    _no_leak(run, "jane.doe")
    training = read_jsonl(run.run_dir, run.receipt, "training")
    fold = next(r for r in training if r["text"].startswith("Fold the strip"))
    assert fold["heading"] == "[redacted]" and fold["sectionPath"] == ["Halves", "[redacted]"]
    half = next(r for r in training if r["text"].startswith("A half"))
    assert half["heading"] == "Halves" and half["sectionPath"] == ["Halves"]
    pii_excl = [
        e
        for e in read_jsonl(run.run_dir, run.receipt, "exclusions")
        if e["kind"] == "personal_data"
    ]
    assert len(pii_excl) == 1 and pii_excl[0]["unitId"] is None
    assert pii_excl[0]["reason"] == "pii-patterns:email:in-section-heading"
    assert pii_excl[0]["locator"]["itemPath"] == "html[1]/body[1]/main[1]/h2[1]"
    report = json.loads((run.run_dir / "ledgers" / "pii-report.json").read_text(encoding="utf-8"))
    assert report["headingsWithHits"] == 1 and report["unitsWithHits"] == 0
