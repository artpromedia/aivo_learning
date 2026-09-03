"""Regenerate the CC-24 sample-run evidence from SYNTHETIC fixtures.

    cd ml && PYTHONPATH=src python ../docs/aivo-model-program/evidence/cc-24/generate-sample-run.py

Runs three acquisitions against a loopback fixture server with the test
harness (``ml/tests/fixtures/downloader/harness.py``) and a TEST signing key:

  1. ``run-completed``  — two objects land; receipt ``completed``;
  2. ``run-diverged``   — the publisher changed the bytes after the first
     snapshot was approved (two signed reviews): a NEW snapshot re-enters
     review, the approved one is untouched, the run is ``partial``;
  3. ``run-refused``    — a REFERENCE_OR_RAG_ONLY card planned for training,
     a HOLD card, an unapproved version and a budget-exhausted entry: every
     one refused before or during the run, nothing fetched for the refused
     entries, receipt ``partial``.

Nothing here reaches the network; nothing in the output is real: hostnames
end in ``.test``, the key is a test key, the cards are the shared synthetic
fixtures. The CLI transcripts are captured as subprocesses.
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
from aivo_ml.acquisition.plan_verification import load_plan_schema  # noqa: E402

BODY_A = b"Programme of study A (synthetic fixture)\n" * 40
BODY_B = b"Programme of study B (synthetic fixture)\n" * 40
SIGNING_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-cc24-downloader-key"}
SCRIPT = ML_ROOT / "scripts" / "acquire_licensed_corpus.py"


def scrub(path: Path, port: int) -> None:
    """Fixture ports differ per run; normalise them so the evidence is stable."""
    for file in path.rglob("*"):
        if file.is_file() and file.suffix in (".json", ".jsonl", ".txt", ".sql", ".md"):
            text = file.read_text(encoding="utf-8")
            file.write_text(text.replace(f":{port}", ":8443"), encoding="utf-8")


def options(mapping=None) -> RunOptions:
    return RunOptions(
        fixture_mode=True, fixture_overrides=hx.fixture_overrides(mapping), sleep=lambda s: None
    )


def main() -> int:
    out = HERE / "sample-run"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    work = out / "_work"
    work.mkdir()
    with hx.FixtureServer() as server:
        server.add("/asset", BODY_A, headers={"ETag": '"fx-a"'})
        server.add("/b.txt", BODY_B)
        collection = hx.bind_card_to_server(
            hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY_A, etag='"fx-a"'
        )
        ledger = hx.make_ledger([collection], {hx.COLLECTION: "TRAINING_CANDIDATE"})
        zone = LandingZone(LocalRawObjectStore(work / "zone"))
        objects = [hx.bulk_object(server, "asset", "/asset"), hx.bulk_object(server, "b", "/b.txt")]
        entry = hx.entry_for(ledger, hx.COLLECTION, hx.COLLECTION_VERSION, server, objects=objects)
        plan, digest = hx.make_plan([entry], plan_id="acq-plan-sample-fixture")
        (out / "plan.json").write_text(
            json.dumps(plan, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        (out / "plan-digest.txt").write_text(digest + "\n", encoding="utf-8")
        ledger.save(out / "registry.json")
        (out / "acquisition_plan.schema.json").write_text(
            json.dumps(load_plan_schema(), indent=2) + "\n", encoding="utf-8"
        )

        # 1. completed
        first = acquire_corpus(
            plan,
            digest,
            ledger,
            zone,
            work / "run-completed",
            keyring=hx.KEYRING,
            options=options(),
        )
        snap = first.snapshots["e-gb-dfe-nc-2014"]["snapshotId"]
        # approvals (two distinct signed reviews)
        zone.record_approval(
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            snap,
            "legal_rights",
            hx.LEGAL_A,
            "Reviewed the licence snapshot.",
            hx.NOW,
            hx.KEYRING,
        )
        zone.record_approval(
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            snap,
            "educational_data",
            hx.ADMIN_C,
            "Reviewed the educational content.",
            hx.NOW,
            hx.KEYRING,
        )
        # 2. diverged
        server.add("/asset", BODY_A + b"changed after approval\n", headers={"ETag": '"fx-a2"'})
        second = acquire_corpus(
            plan, digest, ledger, zone, work / "run-diverged", keyring=hx.KEYRING, options=options()
        )
        server.add("/asset", BODY_A, headers={"ETag": '"fx-a"'})
        # 3. refused entries
        ref_card = hx.bind_card_to_server(
            hx.load_card("oak-pre-2022-lesson"), server, "/oak", b"oak (synthetic)\n"
        )
        hold_card = hx.bind_card_to_server(
            hx.load_card("ccss-terms-ambiguous"), server, "/ccss", b"ccss (synthetic)\n"
        )
        ledger3 = hx.make_ledger(
            [collection, ref_card, hold_card],
            {
                hx.COLLECTION: "TRAINING_CANDIDATE",
                ref_card["sourceId"]: "REFERENCE_OR_RAG_ONLY",
                hold_card["sourceId"]: "HOLD_RIGHTS_UNCLEAR",
            },
        )
        server.add("/oak", b"oak (synthetic)\n")
        server.add("/ccss", b"ccss (synthetic)\n")
        good = hx.entry_for(
            ledger3,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[hx.bulk_object(server, "asset", "/asset")],
            entry_id="e-good",
        )
        ref_entry = hx.entry_for(
            ledger3,
            ref_card["sourceId"],
            ref_card["version"],
            server,
            objects=[hx.bulk_object(server, "oak", "/oak")],
            entry_id="e-reference-only-for-training",
        )
        hold_entry = hx.entry_for(
            ledger3,
            hold_card["sourceId"],
            hold_card["version"],
            server,
            objects=[hx.bulk_object(server, "ccss", "/ccss")],
            entry_id="e-hold",
            purpose="reference_retrieval",
        )
        unapproved = dict(good, entryId="e-unapproved-version", sourceCardVersion="2020-01-01")
        starved = hx.entry_for(
            ledger3,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[hx.bulk_object(server, "b", "/b.txt")],
            entry_id="e-budget",
            purpose="reference_retrieval",
            budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxBytes=16, maxObjectBytes=16),
        )
        plan3, digest3 = hx.make_plan(
            [good, ref_entry, hold_entry, unapproved, starved], plan_id="acq-plan-sample-refusals"
        )
        (out / "plan-refusals.json").write_text(
            json.dumps(plan3, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        third = acquire_corpus(
            plan3,
            digest3,
            ledger3,
            zone,
            work / "run-refused",
            keyring=hx.KEYRING,
            options=options(),
        )
        ledger3.save(out / "registry-refusals.json")

        # CLI transcripts
        cli_dir = out / "cli"
        cli_dir.mkdir()
        env = {k: v for k, v in os.environ.items() if k not in ("NODE_ENV", "ENV", "AIVO_ENV")}
        env.update(SIGNING_ENV)
        transcripts = {
            "verify-plan-valid": [
                "verify-plan",
                "--plan",
                str(out / "plan.json"),
                "--plan-digest",
                digest,
            ],
            "verify-plan-wrong-digest": [
                "verify-plan",
                "--plan",
                str(out / "plan.json"),
                "--plan-digest",
                "sha256:" + "0" * 64,
            ],
            "plan-cli-run": [
                "plan",
                "--plan",
                str(out / "plan.json"),
                "--plan-digest",
                digest,
                "--registry",
                str(out / "registry.json"),
                "--landing",
                f"local:{work / 'zone'}",
                "--out",
                str(work / "run-cli"),
                "--fixture-mode",
                "--fixture-host-address",
                f"{hx.FIXTURE_HOST}=127.0.0.1",
            ],
            "plan-without-fixture-mode": [
                "plan",
                "--plan",
                str(out / "plan.json"),
                "--plan-digest",
                digest,
                "--registry",
                str(out / "registry.json"),
                "--landing",
                f"local:{work / 'zone'}",
                "--out",
                str(work / "run-cli-refused"),
            ],
            "plan-s3-blocked-real-env": [
                "plan",
                "--plan",
                str(out / "plan.json"),
                "--plan-digest",
                digest,
                "--registry",
                str(out / "registry.json"),
                "--landing",
                "s3",
                "--out",
                str(work / "run-cli-s3"),
            ],
            "legacy-gated": ["legacy"],
        }
        exit_codes: list[str] = []
        for name, args in transcripts.items():
            proc = subprocess.run(  # noqa: S603 - our own CLI with a fixed argv
                [sys.executable, str(SCRIPT), "--json", *args],
                capture_output=True,
                text=True,
                env=env,
                check=False,
                timeout=300,
            )
            exit_codes.append(f"{name}: exit {proc.returncode}")
            body = proc.stdout.strip() or json.dumps({"stderr": proc.stderr.strip()})
            (cli_dir / f"{name}.json").write_text(
                body.replace(str(work), "<work>") + "\n", encoding="utf-8"
            )
        verify = subprocess.run(  # noqa: S603 - our own CLI with a fixed argv
            [
                sys.executable,
                str(SCRIPT),
                "--json",
                "verify-receipt",
                str(work / "run-cli" / "receipt.json"),
            ],
            capture_output=True,
            text=True,
            env=env,
            check=False,
        )
        exit_codes.append(f"verify-receipt: exit {verify.returncode}")
        (cli_dir / "verify-receipt.json").write_text(verify.stdout, encoding="utf-8")
        # the ingestion path into the 0255 ledger: RUN_DIR → register-run.sql
        # (kept inside run-cli/; applied for real by register-run-proof.sh)
        register = subprocess.run(  # noqa: S603 - our own CLI with a fixed argv
            [
                sys.executable,
                str(SCRIPT),
                "--json",
                "register-run",
                "--run-dir",
                str(work / "run-cli"),
                "--plan",
                str(out / "plan.json"),
                "--registered-by",
                "evidence:generate-sample-run",
                "--landing",
                f"local:{work / 'zone'}",
            ],
            capture_output=True,
            text=True,
            env=env,
            check=False,
        )
        exit_codes.append(f"register-run: exit {register.returncode}")
        (cli_dir / "register-run.json").write_text(
            register.stdout.replace(str(work), "<work>"), encoding="utf-8"
        )
        (cli_dir / "exit-codes.txt").write_text("\n".join(exit_codes) + "\n", encoding="utf-8")

        for run_dir in ("run-completed", "run-diverged", "run-refused", "run-cli"):
            target = out / run_dir
            shutil.copytree(work / run_dir, target)
        zone_out = out / "zone"
        shutil.copytree(work / "zone", zone_out)
        # Raw bytes stay out of Git, and NO file may sit under a content-addressed
        # key it does not hash to: the raw objects are removed and their keys are
        # listed (with sizes) in zone/raw/README.md and zone-keys.txt instead.
        raw_keys = sorted(
            (p.relative_to(zone_out).as_posix(), p.stat().st_size)
            for p in (zone_out / "raw").rglob("*")
            if p.is_file()
        )
        listing = sorted(
            p.relative_to(zone_out).as_posix() for p in zone_out.rglob("*") if p.is_file()
        )
        shutil.rmtree(zone_out / "raw")
        (zone_out / "raw").mkdir()
        (zone_out / "raw" / "README.md").write_text(
            "# raw/ — payload bytes omitted from the evidence bundle\n\n"
            "The landing zone's `raw/<source_card_id>/<version>/<sha256>` objects are the\n"
            "fixture payloads exactly as served, content-addressed (the key IS the sha256 of\n"
            "the bytes). They are not committed: corpora never enter Git, and no file may sit\n"
            "under a key it does not hash to (`LocalRawObjectStore.get` would refuse it as\n"
            "`ObjectCorrupt`). The objects this sample run landed:\n\n"
            + "".join(f"- `{key}` ({size} bytes)\n" for key, size in raw_keys)
            + "\n`../../zone-keys.txt` lists every key of the zone, these included.\n",
            encoding="utf-8",
        )
        (out / "zone-keys.txt").write_text(
            "\n".join(
                f"{key}  (payload bytes omitted; {size} bytes as served)"
                if key.startswith("raw/")
                else key
                for key in listing
                for size in [dict(raw_keys).get(key, 0)]
            )
            + "\n",
            encoding="utf-8",
        )
        summary = {
            "runs": {
                "run-completed": {
                    "outcome": first.receipt.outcome,
                    "snapshotId": snap,
                    "receiptDigest": first.receipt.digest(),
                },
                "run-diverged": {
                    "outcome": second.receipt.outcome,
                    "snapshotId": second.receipt.entries[0]["snapshotId"],
                    "reviewState": second.receipt.entries[0]["reviewState"],
                    "divergence": second.receipt.entries[0]["divergence"],
                    "supersedesSnapshotId": second.receipt.entries[0]["supersedesSnapshotId"],
                },
                "run-refused": {
                    "outcome": third.receipt.outcome,
                    "entries": {e["entryId"]: e["outcome"] for e in third.receipt.entries},
                    "exclusions": [r.reason for r in third.exclusions],
                    "requestsForRefusedEntries": {p: server.count(p) for p in ("/oak", "/ccss")},
                },
            },
            "note": "synthetic fixtures; test signing key; loopback fixture server; raw payload bytes omitted (zone/raw/README.md lists the keys)",
        }
        (out / "summary.json").write_text(
            json.dumps(summary, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        shutil.rmtree(work)
        scrub(out, server.port)
    print(json.dumps(summary["runs"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
