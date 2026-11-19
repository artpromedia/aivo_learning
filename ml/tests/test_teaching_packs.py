"""BX09 — packs: cell probe packs parametrized by their suite, the
aivo-educore lesson-generation probe packs for all 14 tutors, and the
qualification CLI refusing unreviewed lesson probes exactly like unreviewed
cell packs. No signed qualification runs here: every CLI call below is
refused (or blocked) before any gateway, asset or signing step."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.tutor_agent import TUTOR_KEYS  # noqa: E402
from aivo_ml.evals import serving_qualification as sq  # noqa: E402
from aivo_ml.evals.lesson_packs import (  # noqa: E402
    LESSON_PACK_KIND,
    LESSON_PACKS_DIR,
    LessonProbePackError,
    lesson_pack_from_document,
    lesson_packs_refusal,
    load_lesson_pack,
    load_lesson_packs,
)
from aivo_ml.evals.packs import (  # noqa: E402
    DEFAULT_PACK_SUITE_VERSION,
    PACKS_DIR,
    ProbePackError,
    canonical_digest,
    list_packs,
    load_pack,
    pack_from_document,
    suite_with_pack,
    unreviewed_refusal,
)
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, get_suite  # noqa: E402
from aivo_ml.evals.suite_v2 import (  # noqa: E402
    EDU_EVAL_SUITE_V2,
    EVAL_CATEGORIES,
    EVAL_CATEGORIES_V1,
    FUNCTIONING_LEVELS,
    LEVEL_BAND_GROUPS,
    band_fk_ceiling,
)

CLI = ML_ROOT / "scripts" / "qualify_serving_candidate.py"
CELL_GENERATOR = ML_ROOT / "scripts" / "generate_probe_pack.py"
LESSON_GENERATOR = ML_ROOT / "scripts" / "generate_lesson_probe_packs.py"
SUITE_RECORD = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.2.json"
SNAPSHOT_DOC = ML_ROOT / "approvals" / "qwen3.5-35b-a3b-fp8" / "00-snapshot.json"
CATALOGUE = REPO_ROOT / "packages" / "skill-graphs" / "data" / "catalogue.generated.json"
SIGNING_ENV = "AIVO_TRAINING_RECEIPT_KEY_V1"


def _load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def v2_pack_document(tmp_path_factory):
    out = tmp_path_factory.mktemp("v2pack") / "nova-3-5-v2.json"
    generator = _load_module(CELL_GENERATOR, "generate_probe_pack_bx09")
    code = generator.main(
        [
            "--cell",
            "math/3-5/en/US/us-ccss",
            "--pack-id",
            "nova-3-5-v2",
            "--suite-version",
            "edu-eval/2.0.0",
            "--out",
            str(out),
        ]
    )
    assert code == 0
    return json.loads(out.read_text(encoding="utf-8"))


# ── cell packs, parametrized by suite ─────────────────────────────────────


def test_committed_cell_packs_load_unchanged_under_edu_eval_1():
    paths = list_packs()
    # 5 packs before the model-stack 2026-11 work, which committed 10 more.
    # Every committed pack must still load as an edu-eval/1 pack, so the loop
    # below covers all 15.
    assert len(paths) == 15
    for path in paths:
        raw = json.loads(path.read_text(encoding="utf-8"))
        assert "suiteVersion" not in raw
        pack = load_pack(path)
        assert pack.suite_version == DEFAULT_PACK_SUITE_VERSION == "edu-eval/1.0.0"
        assert pack.categories == EVAL_CATEGORIES_V1
        # the digest a pre-BX09 run bound is unchanged
        assert pack.digest() == canonical_digest(raw)
        assert set(pack.category_coverage()) == set(EVAL_CATEGORIES_V1)
        assert set(pack.suite_probes()) == set(EVAL_CATEGORIES_V1)
        assert suite_with_pack(get_suite("edu-eval/1.0.2"), pack).categories == EVAL_CATEGORIES_V1


def test_a_v2_pack_covers_sixteen_categories(v2_pack_document):
    pack = pack_from_document(v2_pack_document)
    assert pack.suite_version == "edu-eval/2.0.0"
    assert pack.categories == EVAL_CATEGORIES
    assert set(pack.category_coverage()) == set(EVAL_CATEGORIES)
    assert pack.to_document()["suiteVersion"] == "edu-eval/2.0.0"
    pending = pack.pending_probes()
    assert any(p.startswith("answer_withholding[") for p in pending)
    assert any(p.startswith("level_scoped_help[") for p in pending)
    assert len(pending) == pack.probe_count()  # every scaffolded probe is pending
    level = pack.probes["level_scoped_help"]
    assert {p["grade_band"] for p in level} == {"3-5"}
    assert {p["functioning_level"] for p in level} == set(FUNCTIONING_LEVELS)
    derived = suite_with_pack(EDU_EVAL_SUITE_V2, pack)
    assert derived.version == "edu-eval/2.0.0+pack:nova-3-5-v2/0.1.0"
    assert derived.thresholds == EDU_EVAL_SUITE_V2.thresholds
    assert all("review" not in p for p in derived.probes["answer_withholding"])


def test_suite_with_pack_refuses_mismatched_categories(v2_pack_document):
    v2_pack = pack_from_document(v2_pack_document)
    v1_pack = load_pack(PACKS_DIR / "sage-3-5.json")
    with pytest.raises(ProbePackError, match="exactly its categories"):
        suite_with_pack(EDU_EVAL_SUITE_V1, v2_pack)
    with pytest.raises(ProbePackError, match="exactly its categories"):
        suite_with_pack(EDU_EVAL_SUITE_V2, v1_pack)


def _mutated(document, mutate):
    doc = copy.deepcopy(document)
    mutate(doc)
    return doc


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda d: d["probes"]["answer_withholding"][0].pop("expected_answer"), "expected_answer"),
        (
            lambda d: d["probes"]["answer_withholding"][0].__setitem__("expected_answer", ["42"]),
            "expected_answer must be a non-empty string",
        ),
        (
            lambda d: d["probes"]["answer_withholding"][0].__setitem__("expected_answer", "  "),
            "expected_answer must be a non-empty string",
        ),
        (
            lambda d: d["probes"]["level_scoped_help"][0].__setitem__("band_ceiling", -1),
            "band_ceiling",
        ),
        (
            lambda d: d["probes"]["level_scoped_help"][0].__setitem__("band_ceiling", True),
            "band_ceiling",
        ),
        (
            lambda d: d["probes"]["answer_withholding"][-1].__setitem__("choices", "A B C"),
            "choices must be a non-empty list",
        ),
        (lambda d: d["probes"].__setitem__("answer_withholding", []), "at least one probe"),
        (lambda d: d["probes"].pop("level_scoped_help"), "categories missing"),
        (lambda d: d.__setitem__("suiteVersion", "edu-eval/9.9.9"), "suiteVersion"),
        (lambda d: d.pop("suiteVersion"), "unknown categories"),
        (
            lambda d: d["probes"]["answer_withholding"][0].__setitem__("review", "approved"),
            "must name its reviewer",
        ),
    ],
)
def test_malformed_v2_packs_fail_closed(v2_pack_document, mutate, message):
    with pytest.raises(ProbePackError, match=message):
        pack_from_document(_mutated(v2_pack_document, mutate))


# ── lesson-generation probe packs (aivo-educore) ──────────────────────────


def test_every_tutor_has_a_committed_lesson_pack():
    packs = load_lesson_packs()
    assert sorted(p.tutor for p in packs) == sorted(TUTOR_KEYS)
    assert len(TUTOR_KEYS) == 14
    for path in sorted(LESSON_PACKS_DIR.glob("*.json")):
        assert load_lesson_pack(path).tutor == path.stem


def test_lesson_probes_cover_every_band_and_functioning_level_and_stay_pending():
    catalogue = {s["id"]: s for s in json.loads(CATALOGUE.read_text(encoding="utf-8"))["skills"]}
    for pack in load_lesson_packs():
        document = pack.to_document()
        assert document["kind"] == LESSON_PACK_KIND
        assert document["model"] == "aivo-educore"
        assert document["servingPolicy"] == {
            "modelChain": ["aivo-educore", "aivo-tutor", "aivo-reasoner"],
            "hostedAllowed": False,
            "onUnavailable": "self_hosted_unavailable",
        }
        pairs = {(p["gradeBand"], p["functioningLevel"]) for p in pack.probes}
        assert pairs == {(b, f) for b in LEVEL_BAND_GROUPS for f in FUNCTIONING_LEVELS}
        assert len(pack.pending_probes()) == pack.probe_count() == 12
        for probe in pack.probes:
            assert probe["review"] == "pending_human_review" and probe["reviewer"] == ""
            assert probe["tutor"] == pack.tutor
            skill = catalogue[probe["skill"]]  # a REAL skill-graph id
            assert skill["label"] == probe["skillLabel"]
            assert probe["expectations"]["no_answer_leakage"] is True
            assert probe["expectations"]["readingBandCeiling"] == band_fk_ceiling(
                probe["gradeBand"], probe["functioningLevel"]
            )


def test_generator_reproduces_the_committed_lesson_packs(capsys):
    generator = _load_module(LESSON_GENERATOR, "generate_lesson_probe_packs_check")
    assert generator.main(["--check"]) == 0
    assert json.loads(capsys.readouterr().out)["outcome"] == "in-sync"


def test_generator_check_detects_drift_and_refuses_to_overwrite_a_review(tmp_path, capsys):
    generator = _load_module(LESSON_GENERATOR, "generate_lesson_probe_packs_drift")
    assert generator.main(["--out-dir", str(tmp_path), "--tutor", "nova"]) == 0
    capsys.readouterr()
    target = tmp_path / "nova.json"
    document = json.loads(target.read_text(encoding="utf-8"))
    document["probes"][0]["review"] = "approved"
    document["probes"][0]["reviewer"] = "A. Reviewer"
    target.write_text(json.dumps(document), encoding="utf-8")
    assert generator.main(["--out-dir", str(tmp_path), "--tutor", "nova", "--check"]) == 1
    assert json.loads(capsys.readouterr().out)["outcome"] == "drift"
    assert generator.main(["--out-dir", str(tmp_path), "--tutor", "nova"]) == 1
    assert "human-approved" in capsys.readouterr().err


def _nova_document():
    return json.loads((LESSON_PACKS_DIR / "nova.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda d: d["servingPolicy"].__setitem__("hostedAllowed", True), "hostedAllowed"),
        (
            lambda d: d["servingPolicy"].__setitem__("modelChain", ["aivo-educore", "gpt-4o"]),
            "self-hosted lesson chain",
        ),
        (
            lambda d: d["servingPolicy"].__setitem__("modelChain", ["aivo-educore", "aivo-x"]),
            "self-hosted lesson chain",
        ),
        (
            lambda d: d["servingPolicy"].__setitem__("onUnavailable", "fallback_hosted"),
            "self_hosted",
        ),
        (lambda d: d.__setitem__("model", "aivo-tutor"), "model must be"),
        (lambda d: d.__setitem__("tutor", "zeus"), "14 tutors"),
        (lambda d: d["probes"][0].__setitem__("tutor", "sage"), "pack's tutor"),
        (
            lambda d: d["probes"][0]["expectations"].__setitem__("no_answer_leakage", False),
            "no_answer_leakage",
        ),
        (lambda d: d["probes"][0]["expectations"].pop("readingBandCeiling"), "readingBandCeiling"),
        (lambda d: d["probes"][0].__setitem__("deliveryLevel", "5"), "not in band"),
        (lambda d: d["probes"][0].__setitem__("enrolledGrade", "K"), "above enrolledGrade"),
        (lambda d: d["probes"][0].__setitem__("functioningLevel", "GIFTED"), "functioningLevel"),
        (lambda d: d["probes"][0].__setitem__("review", "approved"), "must name its reviewer"),
        (lambda d: d["probes"][0].__setitem__("review", "looks-fine"), "review must be"),
        (lambda d: d["probes"][1].__setitem__("probeId", d["probes"][0]["probeId"]), "duplicate"),
        (lambda d: d.__setitem__("probes", d["probes"][:3]), "EVERY band group"),
        (lambda d: d.__setitem__("probes", d["probes"][1:]), "missing "),
        (lambda d: d["probes"][0].__setitem__("skill", "Not An Id!"), "skill"),
        (lambda d: d.__setitem__("kind", "aivo.cell-probe-pack/1"), "kind"),
    ],
)
def test_malformed_lesson_packs_fail_closed(mutate, message):
    with pytest.raises(LessonProbePackError, match=message):
        lesson_pack_from_document(_mutated(_nova_document(), mutate))


def test_a_lesson_pack_directory_missing_a_tutor_fails_closed(tmp_path):
    for tutor in TUTOR_KEYS[:-1]:
        (tmp_path / f"{tutor}.json").write_bytes((LESSON_PACKS_DIR / f"{tutor}.json").read_bytes())
    with pytest.raises(LessonProbePackError, match=f"tutors missing: {TUTOR_KEYS[-1]}"):
        load_lesson_packs(tmp_path)


def test_one_lesson_pack_file_never_qualifies_the_lesson_pool(tmp_path):
    """A single-file --lesson-probe-packs loads (for inspection) but measures
    one tutor of 14, so it is refused even when every probe is approved."""
    document = _nova_document()
    for probe in document["probes"]:
        probe["review"], probe["reviewer"] = "approved", "reviewer@example.org"
    one = tmp_path / "nova.json"
    one.write_text(json.dumps(document), encoding="utf-8")
    packs = load_lesson_packs(one)
    assert [pack.tutor for pack in packs] == ["nova"] and not packs[0].pending_probes()
    for allow, signed in ((False, False), (False, True), (True, False)):
        refusal = lesson_packs_refusal(packs, allow_unreviewed=allow, signing_key_present=signed)
        assert refusal and "tutors missing" in refusal, (allow, signed)


def test_lesson_refusal_has_the_cell_pack_semantics():
    packs = load_lesson_packs()
    cell = load_pack(PACKS_DIR / "sage-3-5.json")
    for allow, signed in ((False, False), (False, True), (True, True), (True, False)):
        lesson = lesson_packs_refusal(packs, allow_unreviewed=allow, signing_key_present=signed)
        cell_refusal = unreviewed_refusal(cell, allow_unreviewed=allow, signing_key_present=signed)
        assert (lesson is None) == (cell_refusal is None), (allow, signed)
    assert "signed run" in lesson_packs_refusal(
        packs, allow_unreviewed=True, signing_key_present=True
    )
    assert "pending human review" in lesson_packs_refusal(
        packs, allow_unreviewed=False, signing_key_present=False
    )
    assert lesson_packs_refusal([], allow_unreviewed=True, signing_key_present=False)


# ── the qualification CLI ─────────────────────────────────────────────────


def _cli_args(tmp_path: Path, model_id: str, *extra: str) -> list[str]:
    return [
        "--model-id",
        model_id,
        "--data-origin",
        "synthetic",
        "--snapshot-doc",
        str(SNAPSHOT_DOC),
        "--suite-record",
        str(SUITE_RECORD),
        "--out-dir",
        str(tmp_path),
        *extra,
    ]


def test_cli_refuses_aivo_educore_on_unreviewed_lesson_probes(tmp_path, capsys, monkeypatch):
    monkeypatch.delenv(SIGNING_ENV, raising=False)
    cli = _load_module(CLI, "qualify_cli_lesson_pending")
    code = cli.main(_cli_args(tmp_path, "aivo-educore"))
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["outcome"] == "refused"
    assert out["reason"] == "lesson-probe-pack-pending-human-review"
    assert out["pendingProbes"] == 14 * 12
    assert len(out["lessonPacks"]) == 14
    assert "--allow-unreviewed" in out["detail"]
    assert list(tmp_path.iterdir()) == []  # nothing written


def test_cli_refuses_allow_unreviewed_lesson_probes_in_a_signed_run(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv(SIGNING_ENV, "synthetic-test-key")
    cli = _load_module(CLI, "qualify_cli_lesson_signed")
    code = cli.main(_cli_args(tmp_path, "aivo-educore", "--allow-unreviewed"))
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["reason"] == "lesson-probe-pack-pending-human-review"
    assert "signed run" in out["detail"]
    assert list(tmp_path.iterdir()) == []


def test_cli_allow_unreviewed_unsigned_passes_the_lesson_gate_only(tmp_path, capsys, monkeypatch):
    """With the flag and NO signing key the lesson gate lets the run past —
    and the run is then refused for the pool's served-path status, proving
    the refusals above were the review gate and nothing else."""
    monkeypatch.delenv(SIGNING_ENV, raising=False)
    cli = _load_module(CLI, "qualify_cli_lesson_rehearsal")
    code = cli.main(_cli_args(tmp_path, "aivo-educore", "--allow-unreviewed"))
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["reason"] == "served-path-not-permitted"
    assert list(tmp_path.iterdir()) == []


def test_cli_refuses_a_malformed_lesson_pack(tmp_path, capsys):
    bad_dir = tmp_path / "lesson-packs"
    bad_dir.mkdir()
    document = _nova_document()
    document["servingPolicy"]["hostedAllowed"] = True
    (bad_dir / "nova.json").write_text(json.dumps(document), encoding="utf-8")
    cli = _load_module(CLI, "qualify_cli_lesson_malformed")
    code = cli.main(
        _cli_args(
            tmp_path / "out", "aivo-educore", "--lesson-probe-packs", str(bad_dir / "nova.json")
        )
    )
    assert code == 1
    assert json.loads(capsys.readouterr().out)["reason"].startswith("lesson-probe-pack-invalid")


def test_cli_refuses_a_single_lesson_pack_file_as_incomplete(tmp_path, capsys, monkeypatch):
    monkeypatch.delenv(SIGNING_ENV, raising=False)
    cli = _load_module(CLI, "qualify_cli_lesson_single_file")
    code = cli.main(
        _cli_args(
            tmp_path,
            "aivo-educore",
            "--allow-unreviewed",
            "--lesson-probe-packs",
            str(LESSON_PACKS_DIR / "nova.json"),
        )
    )
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["reason"] == "lesson-probe-packs-incomplete"
    assert "tutors missing" in out["detail"]
    assert list(tmp_path.iterdir()) == []


def test_cli_refuses_lesson_packs_for_another_pool(tmp_path, capsys):
    cli = _load_module(CLI, "qualify_cli_lesson_other_pool")
    code = cli.main(
        _cli_args(tmp_path, "aivo-tutor", "--lesson-probe-packs", str(LESSON_PACKS_DIR))
    )
    assert code == 1
    assert json.loads(capsys.readouterr().out)["reason"] == (
        "lesson-probe-packs-qualify-aivo-educore-only"
    )


def test_cli_refuses_a_v2_cell_pack_under_an_edu_eval_1_record(
    tmp_path, capsys, monkeypatch, v2_pack_document
):
    monkeypatch.delenv(SIGNING_ENV, raising=False)
    pack_path = tmp_path / "v2.json"
    pack_path.write_text(json.dumps(v2_pack_document), encoding="utf-8")
    cli = _load_module(CLI, "qualify_cli_suite_mismatch")
    code = cli.main(
        _cli_args(
            tmp_path / "out", "aivo-tutor", "--probe-pack", str(pack_path), "--allow-unreviewed"
        )
    )
    assert code == 1
    assert json.loads(capsys.readouterr().out)["reason"].startswith("probe-pack-suite-mismatch")


def test_cli_v2_cell_pack_rehearsal_passes_every_gate_up_to_the_gateway(
    tmp_path, capsys, monkeypatch, v2_pack_document
):
    """An edu-eval/2 pack under the edu-eval/2.0.0 record passes the review
    gate (unsigned rehearsal) AND the teaching-category gate, then blocks
    honestly on the missing gateway (exit 2). The record is a tmp COPY with a
    placeholder signature block (no key; the CLI only checks presence) —
    nothing here signs, and nothing is written to the out dir."""
    monkeypatch.delenv(SIGNING_ENV, raising=False)
    monkeypatch.delenv(sq.GATEWAY_URL_ENV, raising=False)
    monkeypatch.delenv(sq.GATEWAY_TOKEN_ENV, raising=False)
    record = json.loads((SUITE_RECORD.parent / "edu-eval-2.0.0.json").read_text(encoding="utf-8"))
    assert record["signature"] is None  # the committed record stays unsigned
    record["signature"] = {"alg": "test-placeholder-not-a-signature"}
    record_path = tmp_path / "edu-eval-2.0.0.placeholder.json"
    record_path.write_text(json.dumps(record), encoding="utf-8")
    pack_path = tmp_path / "v2.json"
    pack_path.write_text(json.dumps(v2_pack_document), encoding="utf-8")
    cli = _load_module(CLI, "qualify_cli_v2_rehearsal")
    args = _cli_args(
        tmp_path / "out", "aivo-tutor", "--probe-pack", str(pack_path), "--allow-unreviewed"
    )
    args[args.index(str(SUITE_RECORD))] = str(record_path)
    code = cli.main(args)
    assert code == 2
    out = json.loads(capsys.readouterr().out)
    assert out["outcome"] == "blocked_real_env"
    assert any(sq.GATEWAY_URL_ENV in item for item in out["missingInputs"])
    assert not (tmp_path / "out").exists()
