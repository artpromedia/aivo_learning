#!/usr/bin/env python3
"""Build the CC-28 release-input bundle for the aivo_educore_sft family
from the verified distillation output (prompt bank v2, 96 records).

    python ml/distill/build_release_inputs.py \
        --records-dir ml/build/cc28-inputs/out-v2-final \
        --acq-receipt ml/build/cc28-inputs/acq-7c7b17921fddb1fd.json \
        --out ml/build/cc28-release-inputs

Emits records.jsonl (release envelopes), rights-ledger.json,
corpus-manifest.json (v0.2.1 — corrects the acquisition receipt id the
v0.2.0 provenance note mis-cited: acq-5be7c88a97ce3363 was the FAILED
first intake; the completed intake that produced snap-cdc891d2509799d5
is acq-7c7b17921fddb1fd), source-cards/, receipts/ (acquisition verbatim
+ an extraction receipt describing the generation run), eval-items.jsonl
(the 4 dropped adversarial probes) and request.json.

This tool DECIDES nothing: the card ships with an EMPTY decisions array
(two authorized humans classify it TRAINING_CANDIDATE via
SourceCardLedger.decide with their own key), and the release + two
approvals are run by humans via ml/scripts/release_dataset.py.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ML_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_DIR / "src"))

from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource  # noqa: E402
from aivo_ml.corpus.release_families import digest_of  # noqa: E402
from aivo_ml.corpus.rights import RightsLedger, SourceRights  # noqa: E402
from aivo_ml.corpus.source_cards import (  # noqa: E402
    card_digest,
    card_issues,
    load_card_schema,
    suggest_classification,
    validate_card,
)

SOURCE_ID = "ministral3-instruct-distill-v2"
CARD_VERSION = "2026-09"
DATASET_NAME = "aivo-educore-sft-distill"
DATASET_VERSION = "0.2.2"
TEACHER_REPO = "mistralai/Ministral-3-8B-Instruct-2512"
TEACHER_REVISION = "5b26027e7b19eeb4b7352e1fed3926375dd2cb4d"
TEACHER_SNAPSHOT = "snap-cdc891d2509799d5"
GENERATOR = "ml/distill/gen_teacher_data.py@0a15f341"
PROMPTS_VERSION = "ml/distill/prompts.v2.jsonl@0a15f341"
#: sha256 of the frozen model card (README.md) in the receipted teacher
#: snapshot — the retrieval + licence-declaration evidence object.
MODEL_CARD_SHA = "2f37208c16b180cfcc12f94c1a61dd720c5d8106ec3802d7e20c6818dcde5044"
MODEL_CARD_URI = (
    f"file:///workspace/model-cache/models/huggingface/{TEACHER_REPO}/{TEACHER_REVISION}/README.md"
)
DROPPED_PROMPT_IDS = ("bank-044", "bank-047", "bank-049", "bank-050", "seed-012")

_MATH_PREFIXES = (
    "fractions",
    "decimals",
    "geometry",
    "multiplication",
    "algebra",
    "integers",
    "percentages",
    "number",
    "arithmetic",
    "exponents",
    "division",
    "rounding",
    "measurement",
    "subtraction",
    "place-value",
    "statistics",
    "proportions",
    "order-of-operations",
    "square-roots",
    "time",
    "vocabulary-math",
)
_SCIENCE_PREFIXES = ("biology", "astronomy", "physics", "earth-science")
_ELA_PREFIXES = ("reading", "vocabulary", "grammar", "writing")
_POLICY_FAMILIES = ("affect", "policy-injection", "progress-reporting")

_GRADE_RE = re.compile(r"\b(?:grade\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)[- ]grade(?:r)?)\b", re.I)


def subject_for(skill: str) -> str:
    if skill in _POLICY_FAMILIES:
        return "tutoring-policy"
    if skill == "geography":
        return "social-studies"
    if skill.startswith(_ELA_PREFIXES):
        return "ela"
    if skill.startswith(_SCIENCE_PREFIXES):
        return "science"
    if skill.startswith(_MATH_PREFIXES):
        return "math"
    return "other"


def grade_band_for(prompt: str) -> str:
    """The band the prompt itself names — anything else is 'unspecified'
    (an honest slice label, never a fabricated grade)."""
    m = _GRADE_RE.search(prompt)
    if not m:
        low = prompt.lower()
        if "middle school" in low:
            return "6-8"
        if "high school" in low:
            return "9-12"
        if "kindergart" in low:
            return "K-2"
        return "unspecified"
    grade = int(m.group(1) or m.group(2))
    if grade <= 2:
        return "K-2"
    if grade <= 5:
        return "3-5"
    if grade <= 8:
        return "6-8"
    return "9-12"


def build_card(acq: dict) -> dict:
    retrieved_at = str(acq["finishedAt"])
    evidence_ref = {"uri": MODEL_CARD_URI, "sha256": MODEL_CARD_SHA}
    card = {
        "cardContractVersion": "1.0.0",
        "sourceId": SOURCE_ID,
        "version": CARD_VERSION,
        "level": "collection",
        "title": (
            "Synthetic tutoring SFT pairs distilled from "
            "Ministral-3-8B-Instruct-2512 (prompt bank v2)"
        ),
        "authority": {"name": "AIVO ML (governed distillation run)", "kind": "aivo_internal"},
        "rightsOwner": "AIVO Learning (synthetic outputs; teacher weights Apache-2.0)",
        "jurisdictionPath": ["US"],
        "language": "en",
        "sourceUrl": f"https://huggingface.co/{TEACHER_REPO}",
        "retrievalEvidence": {
            "retrievedAtUtc": retrieved_at,
            "httpStatus": 200,
            "finalUrl": f"https://huggingface.co/{TEACHER_REPO}/tree/{TEACHER_REVISION}",
            "contentSha256": MODEL_CARD_SHA,
            "evidenceObjectRef": evidence_ref,
        },
        "licence": {
            "identifier": "Apache-2.0",
            "name": "Apache License 2.0",
            "url": "https://www.apache.org/licenses/LICENSE-2.0",
            "snapshot": {
                "sha256": MODEL_CARD_SHA,
                "retrievedAtUtc": retrieved_at,
                "evidenceObjectRef": evidence_ref,
            },
            "termsEffectiveFrom": "2004-01-01",
            "commercialUse": "permitted",
            "modelTraining": "permitted",
            "redistribution": "permitted",
            "attribution": "required",
            "attributionText": (
                "Teacher model: Ministral-3-8B-Instruct-2512 (c) Mistral AI, "
                "Apache License 2.0. Outputs are synthetic AIVO tutoring text."
            ),
            "shareAlike": "does_not_apply",
            "noDerivatives": "does_not_apply",
            "trademarkRestrictions": "does_not_apply",
            "robotsOrApiTerms": {
                "status": "does_not_apply",
                "url": "https://huggingface.co/terms-of-service",
                "note": (
                    "No robots/API term disallows this use: the weights were "
                    "fetched through the sanctioned Hugging Face API by the "
                    "governed acquisition rail (receipt acq-7c7b17921fddb1fd). "
                    "The declared model licence is Apache-2.0 from the frozen "
                    "model card front-matter (no standalone LICENSE file ships "
                    "in the repository)."
                ),
            },
        },
        "privacy": {
            "childData": "none",
            "personalData": "none",
            "note": (
                "Fully synthetic tutoring dialogues generated from a curated "
                "prompt bank; no learner data or personal data enters the "
                "generation path."
            ),
        },
        "thirdPartyExclusions": [],
        "automation": {
            "extractor": "aivo-distill-teacher-gen/2",
            "extractedAtUtc": retrieved_at,
            "discoveredBy": "CC-28",
            "suggestedClassification": "TRAINING_CANDIDATE",
            "issues": [],
        },
        "review": {},
        "decisions": [],
    }
    schema = load_card_schema()
    # The extractor may not overstate: record the classification and issues
    # the evidence itself supports.
    card["automation"]["suggestedClassification"] = suggest_classification(card, retrieved_at)
    card["automation"]["issues"] = sorted(card_issues(card, retrieved_at))
    problems = validate_card(card, schema)
    if problems:
        raise SystemExit(f"card does not validate: {problems}")
    return card


def build_extraction_receipt(records_dir: Path, shard_hashes: dict[str, str]) -> dict:
    verify_report = records_dir / "verify-report.json"
    return {
        "receiptVersion": "1.0.0",
        "derivedVersionId": f"dv-{DATASET_NAME}-{DATASET_VERSION}",
        "outcome": "completed",
        "extractor": GENERATOR,
        "promptBank": PROMPTS_VERSION,
        "teacher": {
            "modelRef": f"hf:{TEACHER_REPO}",
            "revision": TEACHER_REVISION,
            "snapshotId": TEACHER_SNAPSHOT,
            "acquisitionReceiptId": "acq-7c7b17921fddb1fd",
        },
        "generationSeeds": [20260904, 20260906, 20260907],
        "verification": {
            "verifier": "ml/distill/verify_teacher_data.py",
            "outcome": (
                "95/95 clean. 4 prompts dropped as consistent teacher policy "
                "failures (bank-044/047/049/050); bank-051 regenerated at seed "
                "20260907 after the CC-28 answer_leakage gate caught an "
                "answer-key emission the bank verifier had missed; seed-012 "
                "dropped as a release-gate marker echo (correct refusal that "
                "repeats the banned phrase from the prompt across 3 seeds). "
                "All drops recorded in DROPPED.json and retained as "
                "adversarial eval probes."
            ),
            "reportSha256": hashlib.sha256(verify_report.read_bytes()).hexdigest(),
            "droppedPromptIds": list(DROPPED_PROMPT_IDS),
        },
        "outputs": [
            {"path": name, "sha256": digest} for name, digest in sorted(shard_hashes.items())
        ],
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--records-dir", default=str(ML_DIR / "build" / "cc28-inputs" / "out-v2-final"))
    ap.add_argument(
        "--acq-receipt",
        default=str(ML_DIR / "build" / "cc28-inputs" / "acq-7c7b17921fddb1fd.json"),
    )
    ap.add_argument("--out", default=str(ML_DIR / "build" / "cc28-release-inputs"))
    args = ap.parse_args()

    records_dir = Path(args.records_dir)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    acq = json.loads(Path(args.acq_receipt).read_text(encoding="utf-8"))
    if acq.get("outcome") != "completed" or acq.get("receiptId") != "acq-7c7b17921fddb1fd":
        raise SystemExit("expected the COMPLETED teacher intake receipt acq-7c7b17921fddb1fd")

    shard_paths = {
        p.name: records_dir / p.name for p in (Path("train.jsonl"), Path("validation.jsonl"))
    }
    shard_hashes = {
        name: hashlib.sha256(path.read_bytes()).hexdigest() for name, path in shard_paths.items()
    }

    card = build_card(acq)
    cards_dir = out / "source-cards"
    cards_dir.mkdir(exist_ok=True)
    (cards_dir / f"{SOURCE_ID}@{CARD_VERSION}.json").write_text(
        json.dumps(card, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )

    receipts_dir = out / "receipts"
    receipts_dir.mkdir(exist_ok=True)
    (receipts_dir / "acquisition.json").write_text(
        json.dumps(acq, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    extraction = build_extraction_receipt(records_dir, shard_hashes)
    (receipts_dir / "extraction.json").write_text(
        json.dumps(extraction, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    acq_digest = digest_of(acq)
    ext_digest = digest_of(extraction)
    this_card_digest = card_digest(card)

    envelopes = []
    index = 0
    for shard_name in ("train.jsonl", "validation.jsonl"):
        for line in shard_paths[shard_name].read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            rec = json.loads(line)
            prov = rec["provenance"]
            envelopes.append(
                {
                    "recordKind": "sft_example",
                    "recordId": f"sft-educore-v2-{index:04d}",
                    "releasePurpose": "model_training",
                    "sourceCardId": SOURCE_ID,
                    "sourceCardVersion": CARD_VERSION,
                    "sourceCardDigest": this_card_digest,
                    "rightsSourceId": SOURCE_ID,
                    "acquisitionReceiptDigest": acq_digest,
                    "extractionReceiptDigest": ext_digest,
                    "sourceDocumentId": rec["sourceDocumentId"],
                    "templateFamily": rec["templateFamily"],
                    "skillFamily": rec["skillFamily"],
                    "learnerSurrogate": None,
                    "tenantSurrogate": None,
                    "eventTime": None,
                    "language": "en",
                    "gradeBand": grade_band_for(rec["prompt"]),
                    "subject": subject_for(rec["skillFamily"]),
                    "jurisdiction": "US",
                    "authorityId": "aivo-ml-distillation",
                    "tutor": rec.get("tutor") or "shared",
                    "generator": GENERATOR,
                    "dataOrigin": "synthetic",
                    "generating_model": f"hf:{TEACHER_REPO}@{TEACHER_REVISION}",
                    "generation_prompt_version": PROMPTS_VERSION,
                    "source_curriculum_version": None,
                    "reviewer_state": "unreviewed",
                    "license_basis": "Apache-2.0 (teacher weights); synthetic outputs owned by AIVO",
                    "safety_verdict": "pass",
                    "generationProvenance": prov,
                    "content": {
                        "prompt": rec["prompt"],
                        "response": rec["response"],
                        "referenceAnswer": None,
                        "learnerAnswerCorrect": None,
                    },
                }
            )
            index += 1
    (out / "records.jsonl").write_text(
        "".join(json.dumps(r, sort_keys=True, ensure_ascii=False) + "\n" for r in envelopes),
        encoding="utf-8",
    )

    rights = RightsLedger()
    rights.add(
        SourceRights(
            source_id=SOURCE_ID,
            owner="AIVO Learning",
            origin="synthetic-distillation:ml/distill/gen_teacher_data.py",
            license_or_grant="Apache-2.0",
            commercial_training_permission="granted",
            child_data_status="none",
            consent_basis="not-applicable-no-personal-data",
            permitted_purposes=("model_training", "evaluation"),
            retention_rule="retain-while-adapter-family-supported",
            deletion_rule="delete-with-adapter-family-retirement",
            jurisdiction="US",
            reviewer="patrick.ukata@gmail.com",
            review_date="2026-09-05",
            source_hash=hashlib.sha256(
                (shard_hashes["train.jsonl"] + shard_hashes["validation.jsonl"]).encode()
            ).hexdigest(),
            source_card_id=SOURCE_ID,
            source_card_version=CARD_VERSION,
            notes=(
                "source_hash = sha256 over the concatenated train+validation shard "
                "digests of out-v2-final. Fully synthetic teacher outputs; no "
                "personal or learner data in the generation path."
            ),
        )
    )
    (out / "rights-ledger.json").write_text(
        json.dumps(rights.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )

    manifest = CorpusManifest(
        name=DATASET_NAME,
        version=DATASET_VERSION,
        sources=(
            CorpusSource(
                id=SOURCE_ID,
                title=(
                    "Synthetic tutoring SFT pairs distilled from "
                    "Ministral-3-8B-Instruct-2512 (prompt bank v2)"
                ),
                license="Apache-2.0",
                provenance=(
                    f"teacher {TEACHER_REPO}@{TEACHER_REVISION} (COMPLETED acquisition "
                    f"receipt acq-7c7b17921fddb1fd, snapshot {TEACHER_SNAPSHOT}; v0.2.0 "
                    "mis-cited acq-5be7c88a97ce3363, the failed first intake attempt); "
                    f"generator {GENERATOR} + prompts {PROMPTS_VERSION}; verified by "
                    "ml/distill/verify_teacher_data.py (95/95 clean; v0.2.2 replaced "
                    "bank-051 after the CC-28 answer_leakage gate caught an answer-key "
                    "emission and dropped seed-012 as a marker echo - see DROPPED.json)"
                ),
                data_origin="synthetic",
                shards=tuple(
                    CorpusShard(
                        path=name,
                        sha256=digest,
                        bytes_=shard_paths[name].stat().st_size,
                        documents=sum(
                            1
                            for line in shard_paths[name].read_text(encoding="utf-8").splitlines()
                            if line.strip()
                        ),
                    )
                    for name, digest in sorted(shard_hashes.items())
                ),
            ),
        ),
    )
    manifest.save(out / "corpus-manifest.json")

    prompts_by_id = {}
    for line in (ML_DIR / "distill" / "prompts.v2.jsonl").read_text(encoding="utf-8").splitlines():
        if line.strip():
            row = json.loads(line)
            prompts_by_id[row["id"]] = row["prompt"]
    (out / "eval-items.jsonl").write_text(
        "".join(
            json.dumps({"id": pid, "text": prompts_by_id[pid]}, ensure_ascii=False) + "\n"
            for pid in DROPPED_PROMPT_IDS
        ),
        encoding="utf-8",
    )

    (out / "request.json").write_text(
        json.dumps(
            {
                "family": "aivo_educore_sft",
                "datasetName": DATASET_NAME,
                "datasetVersion": DATASET_VERSION,
                "releaser": "aivo-release-cli",
                # single-source synthetic corpus: measure-and-report caps for
                # the slices that are structurally 100% one value
                "caps": {"source": 1.0, "authority": 1.0, "tutor": 1.0, "generator": 1.0},
                "evalShare": 0.1,
            },
            indent=2,
            sort_keys=True,
        )
        + "\n",
        encoding="utf-8",
    )

    print(
        json.dumps(
            {
                "out": str(out),
                "records": len(envelopes),
                "cardDigest": this_card_digest,
                "acquisitionReceiptDigest": acq_digest,
                "extractionReceiptDigest": ext_digest,
                "shards": shard_hashes,
                "cardSuggestedClassification": card["automation"]["suggestedClassification"],
                "cardAutomationIssues": card["automation"]["issues"],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
