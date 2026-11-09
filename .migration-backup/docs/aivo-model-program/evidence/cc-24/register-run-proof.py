"""Helper of register-run-proof.sh: build SYNTHETIC runs and render their
``register-run.sql`` scripts with the real CLI.

    cd ml && PYTHONPATH=src:tests/fixtures/downloader \\
      AIVO_TRAINING_RECEIPT_KEY_V1=test-cc24-downloader-key \\
      python ../docs/aivo-model-program/evidence/cc-24/register-run-proof.py WORK_DIR

Writes under WORK_DIR:

  * ``run-completed/`` — two objects landed, receipt ``completed``; both
    approval kinds recorded in the zone by two distinct reviewers;
  * ``run-partial/``   — one object landed, one upstream failure, ``partial``;
  * ``run-forged/``    — run-partial's receipt with ``outcome`` forged to
    ``completed`` and RE-SIGNED with the test key: the CLI must refuse it
    (``receipt:outcome-overstated:completed>partial``);
  * ``run-overstated/register-run.sql`` — run-partial's rendered script with
    the outcome column AND the embedded receipt forged to ``completed`` (a
    forged script that bypasses the CLI): the DATABASE must refuse it
    (``acquisition_run_outcome_honest``);
  * ``summary.json`` — what was rendered and the CLI exit codes.

Nothing here reaches the network; every host ends in ``.test``; the key is a
test key; the cards are the shared synthetic fixtures.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ML_ROOT = HERE.parents[3] / "ml"
sys.path.insert(0, str(ML_ROOT / "src"))
sys.path.insert(0, str(ML_ROOT / "tests" / "fixtures" / "downloader"))

import harness as hx  # noqa: E402
from aivo_ml.acquisition.corpus_downloader import RunOptions, acquire_corpus  # noqa: E402
from aivo_ml.acquisition.landing_zone import LandingZone, LocalRawObjectStore  # noqa: E402
from aivo_ml.acquisition.receipts_corpus import CorpusAcquisitionReceipt  # noqa: E402

BODY_A = b"Programme of study A (synthetic fixture)\n" * 40
BODY_B = b"Programme of study B (synthetic fixture)\n" * 40
SCRIPT = ML_ROOT / "scripts" / "acquire_licensed_corpus.py"


def cli(*args: str) -> subprocess.CompletedProcess[str]:
    env = {k: v for k, v in os.environ.items() if k not in ("NODE_ENV", "ENV", "AIVO_ENV")}
    env.setdefault("AIVO_TRAINING_RECEIPT_KEY_V1", "test-cc24-downloader-key")
    return subprocess.run(  # noqa: S603 - our own CLI with a fixed argv
        [sys.executable, str(SCRIPT), "--json", *args],
        capture_output=True,
        text=True,
        env=env,
        check=False,
        timeout=300,
    )


def main(argv: list[str]) -> int:
    work = Path(argv[1]).resolve()
    work.mkdir(parents=True, exist_ok=True)
    zone_dir = work / "zone"
    summary: dict[str, object] = {}
    with hx.FixtureServer() as server:
        server.add("/asset", BODY_A, headers={"ETag": '"fx-a"'})
        server.add("/b.txt", BODY_B)
        server.add("/down", b"", fail_times=99, fail_status=500)
        collection = hx.bind_card_to_server(
            hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY_A, etag='"fx-a"'
        )
        ledger = hx.make_ledger([collection], {hx.COLLECTION: "TRAINING_CANDIDATE"})
        zone = LandingZone(LocalRawObjectStore(zone_dir))
        options = RunOptions(
            fixture_mode=True, fixture_overrides=hx.fixture_overrides(), sleep=lambda s: None
        )
        good = hx.entry_for(
            ledger,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[
                hx.bulk_object(server, "asset", "/asset"),
                hx.bulk_object(server, "b", "/b.txt"),
            ],
        )
        plan, digest = hx.make_plan([good], plan_id="acq-plan-register-proof")
        (work / "plan.json").write_text(json.dumps(plan, indent=2, sort_keys=True) + "\n")
        completed = acquire_corpus(
            plan, digest, ledger, zone, work / "run-completed", keyring=hx.KEYRING, options=options
        )
        snap = completed.snapshots["e-gb-dfe-nc-2014"]["snapshotId"]
        for kind, who, why in (
            ("legal_rights", hx.LEGAL_A, "Reviewed the licence snapshot."),
            ("educational_data", hx.ADMIN_C, "Reviewed the educational content."),
        ):
            zone.record_approval(
                hx.COLLECTION, hx.COLLECTION_VERSION, snap, kind, who, why, hx.NOW, hx.KEYRING
            )
        partial_entry = hx.entry_for(
            ledger,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[
                hx.bulk_object(server, "asset", "/asset"),
                hx.bulk_object(server, "down", "/down"),
            ],
            budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxRetries=0),
        )
        plan2, digest2 = hx.make_plan([partial_entry], plan_id="acq-plan-register-proof-partial")
        (work / "plan-partial.json").write_text(json.dumps(plan2, indent=2, sort_keys=True) + "\n")
        partial = acquire_corpus(
            plan2, digest2, ledger, zone, work / "run-partial", keyring=hx.KEYRING, options=options
        )
        summary["runs"] = {
            "run-completed": {"outcome": completed.receipt.outcome, "snapshotId": snap},
            "run-partial": {
                "outcome": partial.receipt.outcome,
                "snapshotId": partial.receipt.entries[0]["snapshotId"],
                "exclusions": [r.reason for r in partial.exclusions],
            },
        }
        exit_codes: dict[str, int] = {}
        outputs: dict[str, object] = {}
        for name, plan_file in (
            ("run-completed", "plan.json"),
            ("run-partial", "plan-partial.json"),
        ):
            proc = cli(
                "register-run",
                "--run-dir",
                str(work / name),
                "--plan",
                str(work / plan_file),
                "--registered-by",
                "evidence:register-run-proof",
                "--landing",
                f"local:{zone_dir}",
            )
            exit_codes[name] = proc.returncode
            outputs[name] = json.loads(proc.stdout) if proc.stdout.strip() else proc.stderr
        # forged receipt (re-signed with the TEST key): the CLI must refuse it
        forged_dir = work / "run-forged"
        shutil.copytree(work / "run-partial", forged_dir)
        doc = json.loads((forged_dir / "receipt.json").read_text(encoding="utf-8"))
        receipt = CorpusAcquisitionReceipt.from_dict(doc)
        receipt.outcome = "completed"
        receipt.sign("forger", hx.KEYRING)
        (forged_dir / "receipt.json").write_text(
            json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        proc = cli(
            "register-run",
            "--run-dir",
            str(forged_dir),
            "--plan",
            str(work / "plan-partial.json"),
            "--registered-by",
            "evidence:register-run-proof",
        )
        exit_codes["run-forged"] = proc.returncode
        outputs["run-forged"] = json.loads(proc.stdout) if proc.stdout.strip() else proc.stderr
        # forged SCRIPT (bypasses the CLI): the database must refuse it
        sql = (work / "run-partial" / "register-run.sql").read_text(encoding="utf-8")
        partial_digest = partial.receipt.digest()
        forged_sql = (
            sql.replace(partial_digest, "sha256:" + "f" * 64)
            .replace('"outcome":"partial"', '"outcome":"completed"')
            .replace(f"{_tag(sql)}partial{_tag(sql)}", f"{_tag(sql)}completed{_tag(sql)}")
        )
        assert forged_sql != sql, "forgery did not apply"
        (work / "run-overstated").mkdir(exist_ok=True)
        (work / "run-overstated" / "register-run.sql").write_text(forged_sql, encoding="utf-8")
        summary["cliExitCodes"] = exit_codes
        summary["cliOutputs"] = outputs
    (work / "summary.json").write_text(json.dumps(summary, indent=2, sort_keys=True) + "\n")
    print(json.dumps({"cliExitCodes": exit_codes, "runs": summary["runs"]}, indent=2))
    return 0


def _tag(sql: str) -> str:
    start = sql.index("$q")
    return sql[start : sql.index("$", start + 1) + 1]


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
