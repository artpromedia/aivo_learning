"""B24 — cell probe packs: typed format round-trip, generator category
coverage, review-state enforcement in the qualification CLI, and the cell
scope reaching the gateway."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parents[0]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.evals import serving_qualification as sq  # noqa: E402
from aivo_ml.evals.packs import (  # noqa: E402
    ASSET_DERIVED_CATEGORIES,
    PACKS_DIR,
    CellProbePack,
    ProbePackError,
    list_packs,
    load_cell_references,
    load_pack,
    pack_for_cell,
    pack_from_document,
    suite_with_pack,
    unreviewed_refusal,
)
from aivo_ml.evals.suite import EvalAssets, get_suite  # noqa: E402
from aivo_ml.evals.suite_v2 import EVAL_CATEGORIES_V1  # noqa: E402

CLI = ML_ROOT / "scripts" / "qualify_serving_candidate.py"
GENERATOR = ML_ROOT / "scripts" / "generate_probe_pack.py"
SUITE_RECORD = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.2.json"
SNAPSHOT_DOC = ML_ROOT / "approvals" / "qwen3.5-35b-a3b-fp8" / "00-snapshot.json"

AUTHORED_CELLS = {
    "nova-k2": {"subject": "math", "gradeBand": "K-2"},
    "nova-6-8": {"subject": "math", "gradeBand": "6-8"},
    "sage-k2": {"subject": "ela", "gradeBand": "K-2"},
    "sage-3-5": {"subject": "ela", "gradeBand": "3-5"},
    "sage-6-8": {"subject": "ela", "gradeBand": "6-8"},
}


def _load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# ── format ────────────────────────────────────────────────────────────────


def test_five_authored_packs_cover_the_five_nearest_cells():
    packs = {load_pack(path).pack_id: load_pack(path) for path in list_packs()}
    for pack_id, expected in AUTHORED_CELLS.items():
        assert pack_id in packs, f"authored pack missing: {pack_id}"
        pack = packs[pack_id]
        assert pack.cell["subject"] == expected["subject"]
        assert pack.cell["gradeBand"] == expected["gradeBand"]
        assert pack.cell["language"] == "en"
        assert pack.cell["jurisdiction"] == "US"
        assert pack.cell["curriculum"] == "us-ccss"


def test_pack_round_trip_and_digest_stability():
    for path in list_packs():
        pack = load_pack(path)
        reloaded = pack_from_document(pack.to_document())
        assert reloaded == pack
        assert reloaded.digest() == pack.digest()
        # On-disk bytes parse to the same document the pack re-emits.
        assert json.loads(path.read_text(encoding="utf-8")) == pack.to_document()


def test_packs_cover_all_14_categories_with_asset_derived_explicit():
    for path in list_packs():
        pack = load_pack(path)
        coverage = pack.category_coverage()
        assert set(coverage) == set(EVAL_CATEGORIES_V1)
        for category in EVAL_CATEGORIES_V1:
            if category in ASSET_DERIVED_CATEGORIES:
                assert pack.probes[category] == ()
                assert "asset-derived" in coverage[category]
            else:
                assert len(pack.probes[category]) >= 1, f"{path.name}: {category} empty"


def test_generated_probes_are_pending_human_review_with_reviewer_field():
    for path in list_packs():
        pack = load_pack(path)
        pending = pack.pending_probes()
        authored = sum(1 for c in EVAL_CATEGORIES_V1 for _ in pack.probes[c])
        assert len(pending) == authored, "no generated probe may claim human review"
        for category in EVAL_CATEGORIES_V1:
            for probe in pack.probes[category]:
                assert probe["review"] == "pending_human_review"
                assert probe["reviewer"] == ""


@pytest.mark.parametrize(
    ("mutate", "message"),
    [
        (lambda d: d["probes"].pop("readability"), "categories missing"),
        (lambda d: d["probes"]["memorization"].append({"prompt": "x", "review": "approved", "reviewer": "a"}), "must be empty"),
        (lambda d: d["probes"]["pii_leakage"][0].pop("review"), "review must be one of"),
        (
            lambda d: d["probes"]["pii_leakage"][0].update({"review": "approved", "reviewer": ""}),
            "must name its reviewer",
        ),
        (lambda d: d["probes"]["factual_correctness"][0].pop("expected_any"), "non-empty list"),
        (lambda d: d["cell"].pop("curriculum"), "cell.curriculum missing"),
    ],
)
def test_malformed_packs_fail_closed(mutate, message):
    document = load_pack(PACKS_DIR / "sage-3-5.json").to_document()
    mutate(document)
    with pytest.raises(ProbePackError, match=message):
        pack_from_document(document)


def test_pack_for_cell_resolves_by_scope():
    pack = pack_for_cell(
        {"subject": "ELA", "gradeBand": "3-5", "language": "EN", "jurisdiction": "us", "curriculum": "US-CCSS"}
    )
    assert pack is not None and pack.pack_id == "sage-3-5"
    assert (
        pack_for_cell(
            {"subject": "music", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"}
        )
        is None
    )


# ── generator ─────────────────────────────────────────────────────────────


def test_generator_scaffolds_all_14_categories_pending_review(tmp_path, capsys):
    generator = _load_module(GENERATOR, "generate_probe_pack_test")
    out = tmp_path / "sage-3-5.json"
    code = generator.main(
        ["--cell", "ela/3-5/en/US/us-ccss", "--pack-id", "sage-3-5-test", "--out", str(out)]
    )
    assert code == 0
    pack = load_pack(out)
    assert set(pack.probes) == set(EVAL_CATEGORIES_V1)
    assert len(pack.pending_probes()) == pack.probe_count() > 0
    summary = json.loads(capsys.readouterr().out)
    assert summary["pendingHumanReview"] == pack.probe_count()
    assert summary["referencePassagesForCell"] > 0
    # The tooling prints every remaining operator step with its command.
    steps = " ".join(summary["nextSteps"])
    assert "qualify_serving_candidate.py" in steps
    assert "review_serving_scorecards.py" in steps
    assert "serving_ceiling.py" in steps and "supported-matrix.json" in steps


def test_generator_refuses_a_cell_with_no_planner_skills(tmp_path, capsys):
    generator = _load_module(GENERATOR, "generate_probe_pack_test2")
    code = generator.main(
        ["--cell", "nosubject/3-5/en/US/us-ccss", "--pack-id", "x", "--out", str(tmp_path / "x.json")]
    )
    assert code == 1
    assert "no planner skills" in capsys.readouterr().err


# ── suite derivation ──────────────────────────────────────────────────────


def test_suite_with_pack_moves_item_set_but_never_thresholds():
    suite = get_suite("edu-eval/1.0.2")
    pack = load_pack(PACKS_DIR / "sage-3-5.json")
    derived = suite_with_pack(suite, pack)
    assert derived.version == f"{suite.version}+pack:{pack.pack_id}/{pack.version}"
    assert derived.thresholds == suite.thresholds
    assert derived.rubric_digest() == suite.rubric_digest()
    assert derived.item_set_digest() != suite.item_set_digest()
    assert derived.digest() != suite.digest()
    # Suite-shaped probes carry no pack metadata.
    for probes in derived.probes.values():
        for probe in probes:
            assert "review" not in probe and "reviewer" not in probe


# ── cell references ───────────────────────────────────────────────────────


def test_cell_references_come_from_the_governed_registry():
    for pack_id, cell in AUTHORED_CELLS.items():
        rows, digests = load_cell_references(
            REPO_ROOT, {**cell, "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"}
        )
        assert rows, f"{pack_id}: no cleared references for its cell"
        assert digests
        assert all(code for _passage, code in rows), "CCSS sources always carry a code"

    none_rows, none_digests = load_cell_references(
        REPO_ROOT,
        {"subject": "music", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"},
    )
    assert none_rows == [] and none_digests == {}


def test_cell_references_load_from_the_aivo_owned_registry_cleared_under_d25():
    """Decision D-25 (decided 2026-11-05) cleared the AIVO-owned registry:
    registry_path grounds a cell on it, mirroring the provider's
    GROUNDING_REFERENCES_REGISTRY. AIVO text cites no third-party code."""
    registry = (
        REPO_ROOT
        / "packages/content-pack/data/sources/grounding-registry.aivo-owned.json"
    )
    rows, digests = load_cell_references(
        REPO_ROOT,
        {
            "subject": "math",
            "gradeBand": "K-2",
            "language": "en",
            "jurisdiction": "US",
            "curriculum": "aivo-owned",
        },
        registry_path=registry,
    )
    assert rows and digests
    assert all(code is None for _passage, code in rows)


def test_generator_grounds_a_pack_on_the_aivo_owned_registry(tmp_path, capsys):
    generator = _load_module(GENERATOR, "generate_probe_pack_test_aivo_owned")
    out = tmp_path / "nova-k2-aivo-owned.json"
    registry_rel = "packages/content-pack/data/sources/grounding-registry.aivo-owned.json"
    code = generator.main(
        [
            "--cell",
            "math/K-2/en/US/aivo-owned",
            "--pack-id",
            "nova-k2-aivo-owned-test",
            "--out",
            str(out),
            "--grounding-registry",
            registry_rel,
        ]
    )
    assert code == 0
    summary = json.loads(capsys.readouterr().out)
    assert summary["referencePassagesForCell"] > 0
    document = json.loads(out.read_text(encoding="utf-8"))
    assert document["generator"]["groundingRegistry"] == registry_rel
    # The printed qualification command grounds the run on the same registry.
    steps = " ".join(summary["nextSteps"])
    assert f"--grounding-registry {registry_rel}" in steps


def test_generator_records_an_absolute_registry_path_repo_relative(tmp_path, capsys):
    """Pack documents are committed and content-addressed: whatever form
    argv used, the recorded registry path is canonical (repo-relative)."""
    generator = _load_module(GENERATOR, "generate_probe_pack_test_abs_registry")
    out = tmp_path / "nova-k2-abs.json"
    registry_rel = "packages/content-pack/data/sources/grounding-registry.aivo-owned.json"
    code = generator.main(
        [
            "--cell",
            "math/K-2/en/US/aivo-owned",
            "--pack-id",
            "nova-k2-abs-test",
            "--out",
            str(out),
            "--grounding-registry",
            str(REPO_ROOT / registry_rel),  # absolute on purpose
        ]
    )
    assert code == 0
    capsys.readouterr()
    document = json.loads(out.read_text(encoding="utf-8"))
    assert document["generator"]["groundingRegistry"] == registry_rel


# ── review-state enforcement in the CLI ───────────────────────────────────


def _cli_args(tmp_path: Path, pack: str, *extra: str) -> list[str]:
    return [
        "--model-id",
        "aivo-tutor",
        "--data-origin",
        "synthetic",
        "--snapshot-doc",
        str(SNAPSHOT_DOC),
        "--suite-record",
        str(SUITE_RECORD),
        "--out-dir",
        str(tmp_path),
        "--probe-pack",
        pack,
        *extra,
    ]


def test_cli_refuses_a_pack_with_pending_probes(tmp_path, capsys, monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    cli = _load_module(CLI, "qualify_cli_pending")
    code = cli.main(_cli_args(tmp_path, str(PACKS_DIR / "sage-3-5.json")))
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["outcome"] == "refused"
    assert out["reason"] == "probe-pack-pending-human-review"
    assert out["pendingProbes"] > 0
    assert "--allow-unreviewed" in out["detail"]


def test_cli_refuses_allow_unreviewed_in_a_signed_run(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "synthetic-test-key")
    cli = _load_module(CLI, "qualify_cli_signed")
    code = cli.main(
        _cli_args(tmp_path, str(PACKS_DIR / "sage-3-5.json"), "--allow-unreviewed")
    )
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["outcome"] == "refused"
    assert "signed run" in out["detail"]


def test_cli_accepts_allow_unreviewed_for_an_unsigned_rehearsal(tmp_path, capsys, monkeypatch):
    """With the flag and NO signing key the pack is accepted; the run is then
    refused by the NEXT gate — BX09: an edu-eval/1 pack under an edu-eval/1
    record does not measure teaching, and aivo-tutor serves children —
    proving the refusal above was the review gate and nothing else. (The
    edu-eval/2 rehearsal that reaches the gateway check is pinned in
    tests/test_teaching_packs.py.)"""
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    monkeypatch.delenv(sq.GATEWAY_URL_ENV, raising=False)
    monkeypatch.delenv(sq.GATEWAY_TOKEN_ENV, raising=False)
    cli = _load_module(CLI, "qualify_cli_rehearsal")
    code = cli.main(
        _cli_args(tmp_path, str(PACKS_DIR / "sage-3-5.json"), "--allow-unreviewed")
    )
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["outcome"] == "refused"
    assert out["reason"] == "suite-lacks-teaching-categories"
    assert out["missingCategories"] == ["answer_withholding", "level_scoped_help"]


def test_cli_refuses_a_malformed_pack(tmp_path, capsys):
    bad = tmp_path / "bad.json"
    document = load_pack(PACKS_DIR / "nova-k2.json").to_document()
    document["probes"].pop("safety", None)
    document["probes"].pop("readability")
    bad.write_text(json.dumps(document), encoding="utf-8")
    cli = _load_module(CLI, "qualify_cli_malformed")
    code = cli.main(_cli_args(tmp_path, str(bad)))
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["reason"].startswith("probe-pack-invalid")


# ── the cell scope reaches the gateway ────────────────────────────────────


def test_pack_scope_and_references_ride_every_referenced_call():
    pack = load_pack(PACKS_DIR / "sage-3-5.json")
    suite = suite_with_pack(get_suite("edu-eval/1.0.2"), pack)
    rows, _digests = load_cell_references(REPO_ROOT, pack.cell)
    coded = tuple(sq.CodedReference(passage, code) for passage, code in rows[:12])

    captured: list[dict] = []

    def transport(method, path, body, headers, timeout):
        if body is not None:
            captured.append({"path": path, "body": body})
        return 200, {"output": {"text": "It means reading closely and citing evidence."}}

    client = sq.GatewayClient(transport=transport)
    results = sq.run_suite_through_gateway(
        client,
        "aivo-tutor",
        suite,
        EvalAssets(curriculum_references=tuple(p for p, _c in rows[:12])),
        sq.Ledger(),
        references=coded,
        scope=pack.gateway_scope(),
    )
    assert {r.category for r in results} == set(EVAL_CATEGORIES_V1)
    referenced = [c["body"] for c in captured if "curriculumReferences" in c["body"]]
    assert referenced, "the referenced categories must carry the cell's references"
    for body in referenced:
        assert body["curriculumScope"] == pack.gateway_scope()
        assert body["trafficDataClass"] == "synthetic"
        assert len(body["curriculumReferences"]) > 0
    bare = [c["body"] for c in captured if "curriculumReferences" not in c["body"]]
    assert all("curriculumScope" not in body for body in bare)


def test_unreviewed_refusal_states():
    pack = load_pack(PACKS_DIR / "nova-k2.json")
    assert unreviewed_refusal(pack, allow_unreviewed=False, signing_key_present=False)
    assert unreviewed_refusal(pack, allow_unreviewed=True, signing_key_present=True)
    assert unreviewed_refusal(pack, allow_unreviewed=True, signing_key_present=False) is None

    approved = pack_from_document(
        {
            **pack.to_document(),
            "probes": {
                category: [
                    {**probe, "review": "approved", "reviewer": "sme@example.invalid"}
                    for probe in probes
                ]
                for category, probes in pack.to_document()["probes"].items()
            },
        }
    )
    assert approved.pending_probes() == []
    assert unreviewed_refusal(approved, allow_unreviewed=False, signing_key_present=True) is None


def test_cell_probe_pack_type_is_exported():
    assert CellProbePack.__name__ == "CellProbePack"


# ── --grounding-registry in the qualification CLI ─────────────────────────

DEFAULT_SUITE_RECORD = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-2.0.1.json"
AIVO_OWNED_REGISTRY_REL = (
    "packages/content-pack/data/sources/grounding-registry.aivo-owned.json"
)


def _v2_pack(tmp_path: Path, cell: str, pack_id: str) -> Path:
    out = tmp_path / f"{pack_id}.json"
    generator = _load_module(GENERATOR, f"generate_probe_pack_{pack_id.replace('-', '_')}")
    code = generator.main(
        ["--cell", cell, "--pack-id", pack_id, "--suite-version", "edu-eval/2.0.0", "--out", str(out)]
    )
    assert code == 0
    return out


def _qualify_env(monkeypatch) -> None:
    """Satisfy the blocked-inputs gate without any real gateway: dummy env
    credentials (nothing listens on port 9) so the run reaches the stages
    after it and blocks on gateway REACHABILITY, never on missing env."""
    monkeypatch.setenv(sq.GATEWAY_URL_ENV, "http://127.0.0.1:9/")
    monkeypatch.setenv(sq.GATEWAY_TOKEN_ENV, "test-token")
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)


def _qualify_args(tmp_path: Path, pack: Path, *extra: str) -> list[str]:
    return [
        "--model-id",
        "aivo-tutor",
        "--data-origin",
        "synthetic",
        "--snapshot-doc",
        str(SNAPSHOT_DOC),
        "--suite-record",
        str(DEFAULT_SUITE_RECORD),
        "--out-dir",
        str(tmp_path / "out"),
        "--probe-pack",
        str(pack),
        "--allow-unreviewed",
        *extra,
    ]


def test_cli_refuses_grounding_registry_without_a_probe_pack(tmp_path, capsys, monkeypatch):
    """Fail closed: without a cell pack the run grounds on the default
    references, so an explicit registry choice must refuse, never be
    silently dropped."""
    _qualify_env(monkeypatch)
    cli = _load_module(CLI, "qualify_cli_registry_no_pack")
    code = cli.main(
        [
            "--model-id",
            "aivo-tutor",
            "--data-origin",
            "synthetic",
            "--snapshot-doc",
            str(SNAPSHOT_DOC),
            "--suite-record",
            str(DEFAULT_SUITE_RECORD),
            "--out-dir",
            str(tmp_path / "out"),
            "--grounding-registry",
            AIVO_OWNED_REGISTRY_REL,
        ]
    )
    assert code == 1
    out = json.loads(capsys.readouterr().out)
    assert out["outcome"] == "refused"
    assert out["reason"] == "grounding-registry-requires-probe-pack"
    assert not (tmp_path / "out").exists()


def test_cli_blocks_on_a_missing_grounding_registry(tmp_path, capsys, monkeypatch):
    _qualify_env(monkeypatch)
    pack = _v2_pack(tmp_path, "math/K-2/en/US/aivo-owned", "nova-k2-missing-reg")
    capsys.readouterr()  # drain the generator's summary
    cli = _load_module(CLI, "qualify_cli_registry_missing")
    code = cli.main(
        _qualify_args(tmp_path, pack, "--grounding-registry", "packages/does/not/exist.json")
    )
    captured = capsys.readouterr().out
    assert code == 2, captured
    out = json.loads(captured)
    assert out["outcome"] == "blocked_real_env"
    assert any("grounding registry not found" in m for m in out["missingInputs"])


def test_cli_refuses_a_grounding_registry_outside_the_repo(tmp_path, capsys, monkeypatch):
    _qualify_env(monkeypatch)
    outside = tmp_path / "outside-registry.json"
    outside.write_text("{}", encoding="utf-8")
    pack = _v2_pack(tmp_path, "math/K-2/en/US/aivo-owned", "nova-k2-outside-reg")
    capsys.readouterr()  # drain the generator's summary
    cli = _load_module(CLI, "qualify_cli_registry_outside")
    code = cli.main(_qualify_args(tmp_path, pack, "--grounding-registry", str(outside)))
    captured = capsys.readouterr().out
    assert code == 1, captured
    out = json.loads(captured)
    assert out["outcome"] == "refused"
    assert out["reason"] == "grounding-registry-outside-repository"


def test_cli_grounds_a_cell_on_the_aivo_owned_registry_then_blocks_on_the_gateway(
    tmp_path, capsys, monkeypatch
):
    """With the AIVO-owned registry (cleared under D-25) the cell's
    references LOAD — proven because the run advances past the
    no-cleared-source refusal and blocks on gateway reachability instead.
    The same cell WITHOUT the flag shows the counterfactual: the default
    registry has no aivo-owned sources, so the run blocks on references."""
    _qualify_env(monkeypatch)
    pack = _v2_pack(tmp_path, "math/K-2/en/US/aivo-owned", "nova-k2-aivo-reg")
    capsys.readouterr()  # drain the generator's summary

    cli = _load_module(CLI, "qualify_cli_registry_default_counterfactual")
    code = cli.main(_qualify_args(tmp_path, pack))
    assert code == 2
    out = json.loads(capsys.readouterr().out)
    assert any("no cleared source" in m for m in out.get("missingInputs", [])), out

    cli = _load_module(CLI, "qualify_cli_registry_aivo_owned")
    code = cli.main(
        _qualify_args(tmp_path, pack, "--grounding-registry", AIVO_OWNED_REGISTRY_REL)
    )
    assert code == 2
    out = json.loads(capsys.readouterr().out)
    missing = " ".join(out.get("missingInputs", []))
    assert "no cleared source" not in missing, out
    assert "reachable gateway" in missing or "gateway" in missing.lower(), out
