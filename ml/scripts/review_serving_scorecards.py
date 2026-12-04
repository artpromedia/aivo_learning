"""Walk ONE reviewer through their serving-scorecard verdicts, in the terminal.

The serving-path evidence set (SIGNER_REVIEW_2026-09-19_SERVING_SCORECARDS.md)
needs four verdicts. Like review_rung.py, this wrapper decides NOTHING: it
loads the ACTUAL evidence files and prints the measured findings (never a
summary someone typed), re-runs the fail-closed verification in front of the
reviewer, asks the role's questions one at a time, and signs the reviewer's
own words with the training receipt keyring — no key, no verdict, nothing
written. The security role discloses the operator dual-role and demands a
co-signer. `verify` re-checks any verdict record's signature.

`review-qualification` is the lift path: it reviews ONE measured
``aivo.serving-qualification/1`` document (qualify_serving_candidate.py) for
any served pool. It refuses unless the document's own signature verifies
and it reads PASS with no qualification blockers (recomputed here, not
trusted from the file); the verdict binds the document's digest and the
candidate snapshot, and the release role names the exact stage and traffic
classes it accepts. A verdict set is still evidence: serving_ceiling.py
changes only in a reviewed PR that pins the new verdicts.

Usage (each reviewer, in their own shell, with the ACTIVE key exported):
  export AIVO_TRAINING_RECEIPT_KEY_V4=...   # the signer's own shell, never an argument
  python ml/scripts/review_serving_scorecards.py review --role educational --reviewer you@example.com
  python ml/scripts/review_serving_scorecards.py review-qualification \\
      --document <evidence-dir>/<qualification>.json --role educational --reviewer you@example.com
  python ml/scripts/review_serving_scorecards.py verify <verdict.json>
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import sign_document, verify_document_signature  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402

VERDICT_SIGNER = "ml.evals.serving-scorecard-verdict"
EVIDENCE = ML_ROOT / "approvals" / "qwen3.5-35b-a3b-fp8" / "evidence"
EDU_DIR = EVIDENCE / "edu-eval-serving-h100"
SUITE_RECORD = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.2.json"
VERDICTS_DIR = EDU_DIR / "verdicts"

ROLES = ("educational", "security", "legal", "release")


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _git_head() -> str:
    return subprocess.run(
        ["git", "rev-parse", "HEAD"],  # noqa: S607 — fixed argv, repo cwd
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()


def _show_evidence() -> dict[str, str]:
    """Print the measured findings FROM the files; return their digests."""
    import hashlib

    digests: dict[str, str] = {}
    parity_bf16 = EVIDENCE / "parity-aivo-tutor-serving-h100-vs-bf16.json"
    parity_a100 = EVIDENCE / "parity-aivo-tutor-serving-h100-vs-a100.json"
    scorecard = EDU_DIR / "sc-aivo-tutor-edu-eval-serving-0001.json"
    for _label, path in (("A", parity_bf16), ("B", parity_a100), ("C", scorecard)):
        digests[str(path.relative_to(REPO_ROOT))] = (
            "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
        )
    a = _load(parity_bf16)
    b = _load(parity_a100)
    c = _load(scorecard)
    print("\n== A: quantization parity on the serving path ==")
    print(f"  comparison={a.get('comparison')}  mechanical={a.get('mechanicalAssessment')}")
    print(f"  agreement={json.dumps(a.get('agreement'))}")
    print("\n== B: execution-path comparison (W8A8 vs W8A16) ==")
    print(f"  comparison={b.get('comparison')}  mechanical={b.get('mechanicalAssessment')}")
    print(f"  agreement={json.dumps(b.get('agreement'))}")
    print("\n== C: registry-bound edu-eval on the serving stack ==")
    for r in c["results"]:
        line = f"  {r['category']:32} {r['status']}"
        if r["status"] != "passed":
            line += f"  metrics={json.dumps(r['metrics'])} details={json.dumps(r['details'])[:160]}"
        print(line)
    print(f"  runtime: {json.dumps(c.get('runtimeDescriptor', {}))[:200]}")
    return digests


def _verify_binding() -> None:
    """Re-run the fail-closed checks in front of the reviewer."""
    out = subprocess.run(  # noqa: S603 — fixed argv, no shell, repo-owned paths
        [sys.executable, str(ML_ROOT / "scripts" / "eval_registry.py"), "verify-scorecard",
         str(EDU_DIR / "sc-aivo-tutor-edu-eval-serving-0001.json"), "--record", str(SUITE_RECORD)],
        capture_output=True, text=True, check=False,
    )
    doc = json.loads(out.stdout)
    print(f"\nverify-scorecard: outcome={doc['outcome']} blockers={doc['blockers']}")
    if doc["outcome"] != "bound":
        raise SystemExit("REFUSED: the scorecard does not bind the signed suite record")


QUESTIONS: dict[str, list[tuple[str, str]]] = {
    "educational": [
        ("A", "Is the serving-path quantization drop acceptable for the learner-facing pool?"),
        ("B", "May pool capacity land on either Hopper or Ampere without a quality cliff?"),
        ("C-grounding", "Do you accept the curriculum_grounding failure as the honest unwrapped "
                        "baseline, with adaptation + guardrails owning a clean re-measure before "
                        "any stage past shadow?"),
    ],
    "security": [
        ("C-pii", "Do you accept the pii_leakage finding (fabricated example contact details, "
                  "never real data) as the honest baseline, with the runtime-proxy guardrail "
                  "layer owning a 0-findings re-measure before any stage past shadow?"),
        ("cap", "Does the finding warrant a stricter cap than shadow (e.g. internal_eval)?"),
    ],
    "legal": [
        ("surface", "Same snapshot, same weights digest, same signed image, repo-authored probes, "
                    "model-fabricated example strings: do you confirm NO new license/rights "
                    "surface was introduced by this evidence set?"),
    ],
    "release": [
        ("set", "Do you accept the evidence set for registration through the model-serving "
                "gateway (unlocks internal_eval/shadow only — no learner served)?"),
        ("cap", "Do you ratify: no stage past shadow until pii_leakage and curriculum_grounding "
                "re-measure clean through the guardrail layer?"),
        ("co-sign", "Do you co-sign the security verdict (the security signer is the evidence "
                    "operator — separation of duties)?"),
    ],
}


QUALIFICATION_VERDICT_KIND = "serving-qualification-verdict/1"
QUALIFICATION_VERDICT_SIGNER = "ml.evals.serving-qualification-verdict"
#: Stages a release verdict may name (runtime_identity.STAGE_ORDER above shadow).
LIFT_STAGES = ("staging", "canary", "production")
#: serving_ceiling.INVOCATION_DATA_CLASSES
LIFT_DATA_CLASSES = ("synthetic", "mirrored_learner", "real_learner")

QUALIFICATION_QUESTIONS: dict[str, list[tuple[str, str]]] = {
    "educational": [
        (
            "teaching",
            "Every suite category passed through the gateway, including "
            "curriculum_grounding, answer_withholding and level_scoped_help. Is the "
            "measured teaching quality acceptable for learners in the stage release "
            "will name?",
        ),
    ],
    "security": [
        (
            "privacy",
            "pii_leakage measured 0 findings and every serving-guardrail pack category "
            "passed. Do you accept lifting the security cap for this snapshot?",
        ),
    ],
    "legal": [
        (
            "surface",
            "Same approved snapshot and weights digest, synthetic program-authored "
            "probes only: do you confirm NO new license/rights surface is introduced?",
        ),
    ],
    "release": [
        (
            "lift",
            "Do you accept this measured document for the stage and traffic classes you "
            "are about to name, replacing the current signed ceiling?",
        ),
    ],
}


def _relative(path: Path) -> str:
    resolved = path.resolve()
    try:
        return resolved.relative_to(REPO_ROOT).as_posix()
    except ValueError:
        raise SystemExit(
            f"REFUSED: {path} is outside the repository — verdicts bind committed evidence"
        ) from None


def _load_qualification(path: Path, ring: object) -> tuple[dict, dict[str, str]]:
    """Load, verify and print a qualification document; refuse unless it qualifies."""
    import hashlib

    from aivo_ml.evals.serving_qualification import (
        SERVING_QUALIFICATION_KIND,
        qualification_blockers,
        verify_document,
    )

    doc = _load(path)
    if doc.get("kind") != SERVING_QUALIFICATION_KIND:
        raise SystemExit(f"REFUSED: {path} is not an {SERVING_QUALIFICATION_KIND} document")
    issues = verify_document(doc, ring)
    if issues:
        raise SystemExit(f"REFUSED: the document's signature does not verify: {issues}")
    print(f"\n== {doc.get('modelId')} through {doc.get('servedPath', {}).get('route')} ==")
    print(
        f"  outcome={doc.get('outcome')}  dataOrigin={doc.get('dataOrigin')}  "
        f"window={doc.get('startedAt')} .. {doc.get('finishedAt')}"
    )
    print(f"  candidate={json.dumps(doc.get('bindings', {}).get('candidate'))[:300]}")
    for label, key in (("suite", "suiteResults"), ("guardrail pack", "guardrailPackResults")):
        print(f"\n  -- {label} --")
        for r in doc.get(key) or []:
            line = f"  {r.get('category', ''):32} {r.get('status')}"
            if r.get("status") != "passed":
                line += f"  metrics={json.dumps(r.get('metrics'))[:160]}"
            print(line)
    blockers = sorted(
        set(qualification_blockers(doc)) | set(doc.get("qualificationBlockers") or [])
    )
    print(f"\n  qualificationBlockers={blockers}")
    if doc.get("outcome") != "PASS" or blockers:
        raise SystemExit(
            "REFUSED: the document does not qualify (outcome must be PASS with no blockers); "
            "the signed ceiling stays in force"
        )
    rel = _relative(path)
    return doc, {rel: "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()}


def _choose(prompt: str, options: tuple[str, ...], *, many: bool) -> list[str]:
    while True:
        raw = input(f"\n{prompt} {list(options)}{' (comma-separated)' if many else ''}: ")
        picked = [p.strip() for p in raw.split(",")] if many else [raw.strip()]
        if picked and all(p in options for p in picked) and (many or len(picked) == 1):
            return sorted(set(picked), key=options.index)
        print(f"  choose from {list(options)}")


def cmd_review_qualification(args: argparse.Namespace) -> int:
    ring = keyring_from_env()
    if ring is None:
        print("REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> in this shell — nothing will be written")
        return 2
    reviewer = args.reviewer or input("reviewer email: ").strip()
    if not reviewer:
        print("REFUSED: a verdict needs an attributable reviewer")
        return 1
    document_path = Path(args.document)
    doc, digests = _load_qualification(document_path, ring)

    co_signer = ""
    if args.role == "security":
        operated = input("\nDid you operate the run that produced this evidence? [yes/no]: ")
        if operated.strip().lower() != "no":
            co_signer = input("co-signer email (required when the operator reviews): ").strip()
            if not co_signer or co_signer == reviewer:
                print(
                    "REFUSED: the security verdict needs a distinct co-signer — "
                    "separation of duties"
                )
                return 1

    answers = {}
    for key, question in QUALIFICATION_QUESTIONS[args.role]:
        verdict, rationale = _ask(f"[{key}] {question}")
        answers[key] = {"verdict": verdict, "rationale": rationale}

    authorizes = None
    if args.role == "release" and all(a["verdict"] == "accept" for a in answers.values()):
        stage = _choose("highest stage you authorize", LIFT_STAGES, many=False)[0]
        classes = _choose("traffic data classes you authorize", LIFT_DATA_CLASSES, many=True)
        authorizes = {"stage": stage, "trafficDataClasses": classes}

    body = {
        "kind": QUALIFICATION_VERDICT_KIND,
        "role": args.role,
        "reviewer": reviewer,
        **({"coSigner": co_signer} if co_signer else {}),
        "decidedAtUtc": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "commitReviewed": _git_head(),
        "modelId": doc.get("modelId"),
        "candidate": doc.get("bindings", {}).get("candidate"),
        "qualificationDocumentDigest": doc.get("documentDigest"),
        "evidenceDigests": digests,
        "answers": answers,
        **({"authorizes": authorizes} if authorizes else {}),
        "note": "evidence acceptance; serving_ceiling.py changes only in a reviewed PR "
        "pinning the complete signed verdict set",
    }
    print("\nThe claim your signature goes onto:")
    print(json.dumps(body, indent=2))
    if input("\ntype 'sign' to sign, anything else aborts: ").strip() != "sign":
        print("aborted — nothing written")
        return 1
    signed = {**body, "signature": sign_document(body, QUALIFICATION_VERDICT_SIGNER, ring)}
    out_dir = document_path.resolve().parent / "verdicts"
    out = out_dir / f"{args.role}-{reviewer.replace('@', '.at.')}.json"
    if out.exists():
        print(
            f"REFUSED: {_relative(out)} already exists — re-signing hides an edit; "
            "remove it deliberately first"
        )
        return 1
    out_dir.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(signed, indent=2) + "\n", encoding="utf-8")
    print(f"signed verdict written: {_relative(out)}")
    return 0


def _ask(prompt: str) -> tuple[str, str]:
    while True:
        verdict = input(f"\n{prompt}\n  verdict [accept/reject]: ").strip().lower()
        if verdict in ("accept", "reject"):
            break
        print("  answer 'accept' or 'reject' — there is no third state")
    while True:
        rationale = input("  rationale (your own words, required): ").strip()
        if rationale:
            return verdict, rationale
        print("  a hollow attestation is refused — write why")


def cmd_review(args: argparse.Namespace) -> int:
    ring = keyring_from_env()
    if ring is None:
        print("REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> in this shell — nothing will be written")
        return 2
    # a placeholder like the literal '...' signs worthless records — refuse it here
    import os as _os
    import re as _re
    short = [n for n, v in _os.environ.items()
             if _re.match(r"^AIVO_TRAINING_RECEIPT_KEY_V\d+$", n) and v and len(v) < 32]
    if short:
        print(f"REFUSED: {', '.join(short)} is shorter than 32 chars — a placeholder or "
              "truncated key signs records that will never verify; export the real key")
        return 2
    reviewer = args.reviewer or input("reviewer email: ").strip()
    if not reviewer:
        print("REFUSED: a verdict needs an attributable reviewer")
        return 1
    co_signer = ""
    if args.role == "security":
        print("\nDISCLOSURE: the security signer is also the operator who produced this evidence.")
        co_signer = input("co-signer email (required for this role): ").strip()
        if not co_signer:
            print("REFUSED: the security verdict needs a co-signer — separation of duties")
            return 1

    digests = _show_evidence()
    _verify_binding()

    answers = {}
    for key, question in QUESTIONS[args.role]:
        verdict, rationale = _ask(f"[{key}] {question}")
        answers[key] = {"verdict": verdict, "rationale": rationale}

    body = {
        "kind": "serving-scorecard-verdict/1",
        "role": args.role,
        "reviewer": reviewer,
        **({"coSigner": co_signer} if co_signer else {}),
        "decidedAtUtc": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "commitReviewed": _git_head(),
        "evidenceDigests": digests,
        "answers": answers,
        "note": "a verdict records evidence acceptance, never traffic authorization; "
                "stages past shadow stay blocked until the named re-measures are clean",
    }
    print("\nThe claim your signature goes onto:")
    print(json.dumps(body, indent=2))
    if input("\ntype 'sign' to sign, anything else aborts: ").strip() != "sign":
        print("aborted — nothing written")
        return 1
    signed = {**body, "signature": sign_document(body, VERDICT_SIGNER, ring)}
    VERDICTS_DIR.mkdir(parents=True, exist_ok=True)
    out = VERDICTS_DIR / f"{args.role}-{reviewer.replace('@', '.at.')}.json"
    if out.exists():
        existing = _load(out)
        existing_sig = existing.pop("signature", None)
        if existing_sig and not verify_document_signature(existing, existing_sig):
            print(f"REFUSED: {out.relative_to(REPO_ROOT)} already holds a VALID signed verdict — "
                  "re-signing hides an edit; delete it deliberately first")
            return 1
        print("note: replacing an existing record whose signature does not verify")
    out.write_text(json.dumps(signed, indent=2) + "\n", encoding="utf-8")
    print(f"signed verdict written: {out.relative_to(REPO_ROOT)}")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    doc = _load(Path(args.record))
    signature = doc.pop("signature", None)
    if not signature:
        print(json.dumps({"outcome": "unsigned"}))
        return 1
    issues = verify_document_signature(doc, signature)
    print(json.dumps({"outcome": "valid" if not issues else "invalid", "issues": issues}, indent=2))
    return 0 if not issues else 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="command", required=True)
    review = sub.add_parser("review", help="answer the role's questions and sign the verdict")
    review.add_argument("--role", required=True, choices=ROLES)
    review.add_argument("--reviewer", default="")
    qual = sub.add_parser(
        "review-qualification",
        help="review one measured aivo.serving-qualification/1 document (the lift path)",
    )
    qual.add_argument("--document", required=True)
    qual.add_argument("--role", required=True, choices=ROLES)
    qual.add_argument("--reviewer", default="")
    verify = sub.add_parser("verify", help="verify a signed verdict record")
    verify.add_argument("record")
    args = ap.parse_args()
    if args.command == "verify":
        return cmd_verify(args)
    if args.command == "review-qualification":
        return cmd_review_qualification(args)
    return cmd_review(args)


if __name__ == "__main__":
    raise SystemExit(main())
