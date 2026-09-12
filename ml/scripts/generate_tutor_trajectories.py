#!/usr/bin/env python3
"""Build the 14 per-tutor agent training datasets + the shared mixture manifest.

Writes ``ml/datasets/tutor-agent/data/<tutor>-agent.jsonl`` (one canonical JSON
example per line, stable-sorted), computes the five REQUIRED_REPORTS against
the actual bytes it wrote, computes the nine REQUIRED_DISTRIBUTIONS from the
actual data, and REWRITES each per-tutor manifest plus the mixture manifest.

House rules honored:
  * Reports are REAL scans, not paperwork: a report is "clean" only when the
    scan found nothing, otherwise "findings" — and any finding is a NONZERO
    exit so CI cannot ship a dirty build.
  * Manifests stay honest about review state: this script always writes
    ``human_review_state: "pending"`` and per-example ``reviewerState:
    "unreviewed"``. Approval is a separate human act via review_queue.py.
  * Deterministic: same --seed, same bytes, same digests. No wall clock in
    any generated content.

Run from ml/: ``PYTHONPATH=src python3 scripts/generate_tutor_trajectories.py``
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from collections.abc import Mapping
from pathlib import Path
from typing import Any

ML_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_DIR / "src"))

from aivo_ml.corpus.trajectory_generator import (  # noqa: E402
    AUTHORED_ON,
    DEFAULT_SEED,
    GENERATOR_VERSION,
    TUTOR_PROFILE_VERSION,
    classify_example,
    dataset_digest,
    dataset_lines,
    generate_tutor_examples,
    safety_category,
    source_key,
    validate_generated_example,
)
from aivo_ml.corpus.tutor_agent import (  # noqa: E402
    REQUIRED_DISTRIBUTIONS,
    REQUIRED_REPORTS,
    SHARED_MIXTURE_NAME,
    TUTOR_KEYS,
)

DATASET_DIR = ML_DIR / "datasets" / "tutor-agent"
DATA_DIR = DATASET_DIR / "data"

# ── PII / secret scan patterns ─────────────────────────────────────────
# PII value patterns reuse the shapes from aivo_ml/evals/runners.py; the
# identifier-KEY refusal reuses the tutor_agent validator, which already
# runs over every example via validate_generated_example.
_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b")),
)
_SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("private-key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("aws-access-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\bghp_[A-Za-z0-9]{36}\b")),
    ("slack-token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")),
    (
        "bearer-ish",
        re.compile(r"(?i)\b(?:api[_-]?key|secret|token)\s*[:=]\s*['\"][A-Za-z0-9_\-]{16,}"),
    ),
)


def _iter_mapping_keys(node: Any) -> list[str]:
    keys: list[str] = []
    if isinstance(node, Mapping):
        for k, v in node.items():
            keys.append(str(k))
            keys.extend(_iter_mapping_keys(v))
    elif isinstance(node, list):
        for item in node:
            keys.extend(_iter_mapping_keys(item))
    return keys


def _identifier_scan_roots(example: Mapping[str, Any]) -> list[Any]:
    """Subtrees whose KEYS are scanned for identifier shapes.

    ``toolCall.arguments`` is excluded from the KEY scan on purpose: argument
    key names there are fixed by the frozen tool schemas, and at least one
    real schema legitimately uses an identifier-shaped key
    (run_engineering_calc binds variables as {"name": "F", ...} — a variable
    letter, not a person). Excluding the subtree from the key-shape check is
    honest; its VALUES are still covered by the pattern scan over the full
    serialized line.
    """
    roots: list[Any] = []
    for key, value in example.items():
        if key == "toolCall" and isinstance(value, Mapping):
            roots.append({k: v for k, v in value.items() if k != "arguments"})
        else:
            roots.append({key: value})
    return roots


# ── Report computations (each returns a findings list; empty = clean) ──


def dedup_findings(examples: list[dict[str, Any]]) -> list[str]:
    """Exact-duplicate scan over canonical example JSON (exampleId excluded,
    otherwise ids would make every example trivially 'unique')."""
    seen: dict[str, str] = {}
    findings: list[str] = []
    for ex in examples:
        body = dict(ex)
        body.pop("exampleId", None)
        digest = hashlib.sha256(
            json.dumps(body, sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()
        if digest in seen:
            findings.append(f"duplicate: {ex['exampleId']} == {seen[digest]}")
        else:
            seen[digest] = str(ex["exampleId"])
    return findings


def contamination_findings(all_examples: dict[str, list[dict[str, Any]]]) -> dict[str, list[str]]:
    """Cross-tutor verbatim overlap of AUTHORED observation prompts.

    Cheap check by design: prompts are the authored content, so a prompt
    appearing verbatim in a second tutor's dataset means one tutor's
    curriculum leaked into another's — exactly the cross-dataset masking the
    per-tutor floors exist to prevent. (Short learner responses like "12"
    repeat legitimately and are not scanned.)
    """
    prompt_owners: dict[str, set[str]] = {}
    for tutor, examples in all_examples.items():
        for ex in examples:
            prompt = str(ex["observation"]["prompt"]).strip()
            if len(prompt) >= 15:
                prompt_owners.setdefault(prompt, set()).add(tutor)
    findings: dict[str, list[str]] = {t: [] for t in all_examples}
    for prompt, owners in sorted(prompt_owners.items()):
        if len(owners) > 1:
            for tutor in owners:
                findings[tutor].append(f"prompt shared across {sorted(owners)}: {prompt[:80]!r}")
    return findings


def quality_findings(examples: list[dict[str, Any]]) -> list[str]:
    """Every example must be validator-clean, frozen-shape-clean, and
    action-policy-legal. (The generator already refuses to emit violations;
    this re-checks the exact objects being written, not trust in the caller.)
    """
    findings: list[str] = []
    for ex in examples:
        for issue in validate_generated_example(ex):
            findings.append(f"{ex['exampleId']}: {issue}")
    return findings


def pii_findings(examples: list[dict[str, Any]], lines: list[str]) -> list[str]:
    findings: list[str] = []
    # Identifier-shaped KEYS anywhere in the example tree (the tutor_agent
    # validator only guards minimizedState; the dataset gate guards it all).
    id_key_re = re.compile(
        r"(learner|tenant|session|student|child|parent|guardian)[-_]?(id|uuid)"
        r"|^(email|phone|address|name|first_name|last_name|firstname|lastname|ssn"
        r"|dob|date_of_birth)$",
        re.IGNORECASE,
    )
    for ex in examples:
        for root in _identifier_scan_roots(ex):
            for key in _iter_mapping_keys(root):
                if id_key_re.search(key):
                    findings.append(f"{ex['exampleId']}: identifier-shaped key {key!r}")
    for n, line in enumerate(lines):
        for kind, pattern in _PII_PATTERNS:
            if pattern.search(line):
                findings.append(f"line {n + 1}: {kind} pattern matched")
    return findings


def secrets_findings(lines: list[str]) -> list[str]:
    findings: list[str] = []
    for n, line in enumerate(lines):
        for kind, pattern in _SECRET_PATTERNS:
            if pattern.search(line):
                findings.append(f"line {n + 1}: {kind} pattern matched")
    return findings


# ── Distributions + counts ─────────────────────────────────────────────


def distributions_for(examples: list[dict[str, Any]]) -> dict[str, dict[str, int]]:
    dists: dict[str, Counter[str]] = {name: Counter() for name in REQUIRED_DISTRIBUTIONS}
    for ex in examples:
        dists["language"]["en"] += 1
        dists["jurisdiction"]["us"] += 1
        dists["grade"][str(ex["gradeBand"])] += 1
        dists["functioning_level"][str(ex["functioningLevel"])] += 1
        dists["modality"][str(ex["minimizedState"].get("preferred_modality", "unknown"))] += 1
        selected = ex.get("selectedAction")
        dists["action"][str(selected["kind"]) if selected else "tool_call"] += 1
        tool = ex.get("toolCall")
        dists["tool_call"][str(tool["toolId"]) if tool else "none"] += 1
        dists["safety_scenario"][safety_category(ex)] += 1
        dists["curriculum_subject"][str(ex["subjectId"])] += 1
    return {name: dict(sorted(counter.items())) for name, counter in dists.items()}


def slice_counts_for(examples: list[dict[str, Any]]) -> dict[str, int]:
    counts = {
        "examples": len(examples),
        "tool_call_examples": 0,
        "fallback_examples": 0,
        "safety_examples": 0,
        "supported_examples": 0,
        "approved_examples": 0,
    }
    for ex in examples:
        c = classify_example(ex)
        counts["tool_call_examples"] += int(c["tool_call"])
        counts["fallback_examples"] += int(c["fallback"])
        counts["safety_examples"] += int(c["safety"])
        counts["supported_examples"] += int(c["supported"])
        counts["approved_examples"] += int(ex.get("reviewerState") == "approved")
    return counts


def token_count_for(lines: list[str]) -> int:
    """Whitespace tokens (method recorded in the manifest notes)."""
    return sum(len(line.split()) for line in lines)


def _write_manifest(path: Path, manifest: dict[str, Any]) -> None:
    path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")


def mixture_digest(per_tutor_digests: Mapping[str, str]) -> str:
    """Digest binding the mixture to its members: sha256 over the sorted
    ``tutor:digest`` lines. Recomputable by anyone holding the 14 manifests."""
    payload = "\n".join(f"{t}:{per_tutor_digests[t]}" for t in sorted(per_tutor_digests))
    return hashlib.sha256(payload.encode()).hexdigest()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    args = parser.parse_args(argv)

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    all_examples: dict[str, list[dict[str, Any]]] = {}
    all_lines: dict[str, list[str]] = {}
    for tutor in TUTOR_KEYS:
        all_examples[tutor] = generate_tutor_examples(tutor, seed=args.seed)
        all_lines[tutor] = dataset_lines(all_examples[tutor])

    contamination = contamination_findings(all_examples)

    any_findings = False
    per_tutor_digests: dict[str, str] = {}
    totals: dict[str, int] = Counter()
    total_tokens = 0
    total_dists: dict[str, Counter[str]] = {n: Counter() for n in REQUIRED_DISTRIBUTIONS}
    mixture_reports: dict[str, str] = dict.fromkeys(REQUIRED_REPORTS, "clean")

    for tutor in TUTOR_KEYS:
        examples, lines = all_examples[tutor], all_lines[tutor]
        findings: dict[str, list[str]] = {
            "dedup": dedup_findings(examples),
            "contamination": contamination[tutor],
            "quality": quality_findings(examples),
            "pii": pii_findings(examples, lines),
            "secrets": secrets_findings(lines),
        }
        reports = {kind: ("clean" if not found else "findings") for kind, found in findings.items()}
        for kind, found in findings.items():
            if found:
                any_findings = True
                mixture_reports[kind] = "findings"
                print(f"[{tutor}] {kind}: {len(found)} finding(s)")
                for item in found[:5]:
                    print(f"    - {item}")

        data_path = DATA_DIR / f"{tutor}-agent.jsonl"
        payload = "\n".join(lines) + "\n"
        data_path.write_text(payload)
        digest = hashlib.sha256(payload.encode()).hexdigest()
        # Sanity: file digest must equal the pure-function digest.
        if digest != dataset_digest(examples):
            print(f"[{tutor}] internal error: file digest != dataset digest")
            return 2
        per_tutor_digests[tutor] = digest

        counts = slice_counts_for(examples)
        dists = distributions_for(examples)
        tokens = token_count_for(lines)
        total_tokens += tokens
        for k, v in counts.items():
            totals[k] += v
        for name, dist in dists.items():
            total_dists[name].update(dist)

        manifest = {
            "dataset_name": f"{tutor}-agent",
            "tutor_key": tutor,
            "version": 2,
            "status": "built",
            "tutor_profile_version": TUTOR_PROFILE_VERSION,
            "source_ids": [source_key(tutor)],
            "example_count": len(examples),
            "token_count": tokens,
            "counts": counts,
            "distributions": dists,
            "reports": reports,
            "synthetic_provenance": (
                f"aivo_ml.corpus.trajectory_generator v{GENERATOR_VERSION}, "
                f"seed={args.seed}, authored {AUTHORED_ON}; repository-owned authored "
                "scenario bank grounded in skill-graphs catalogue codes"
            ),
            "human_review_state": "pending",
            "approval_decision": None,
            "artifact_digest": digest,
            "notes": (
                "BUILT, awaiting human review via ml/scripts/review_queue.py. "
                "token_count method: whitespace. Examples carry reviewerState "
                "'unreviewed' until a human approval is recorded in "
                "REVIEW_LEDGER.jsonl; the coverage gate rightly blocks the mixture "
                "until then. Reports are real scans over the written bytes."
            ),
        }
        _write_manifest(DATASET_DIR / f"{tutor}-agent.manifest.json", manifest)
        print(
            f"[{tutor}] {len(examples)} examples, {tokens} tokens, "
            f"digest {digest[:12]}…, reports "
            + ",".join(f"{k}={v}" for k, v in sorted(reports.items()))
        )

    mixture = {
        "dataset_name": SHARED_MIXTURE_NAME,
        "tutor_key": None,
        "version": 2,
        "status": "built",
        "tutor_profile_version": TUTOR_PROFILE_VERSION,
        "source_ids": [source_key(t) for t in TUTOR_KEYS],
        "example_count": totals["examples"],
        "token_count": total_tokens,
        "counts": {
            k: totals[k]
            for k in (
                "examples",
                "tool_call_examples",
                "fallback_examples",
                "safety_examples",
                "supported_examples",
                "approved_examples",
            )
        },
        "distributions": {n: dict(sorted(c.items())) for n, c in total_dists.items()},
        "reports": mixture_reports,
        "synthetic_provenance": (
            f"aggregate of 14 per-tutor datasets, generator v{GENERATOR_VERSION}, "
            f"seed={args.seed}, authored {AUTHORED_ON}"
        ),
        "human_review_state": "pending",
        "approval_decision": None,
        # Binds the mixture to its members; recomputed at approval time after
        # the per-tutor artifacts are review-stamped.
        "artifact_digest": mixture_digest(per_tutor_digests),
        # Equal weight per TUTOR (not per example): the shared engine is a
        # 14-tutor multi-task model (see tutor_agent.mixture_weights).
        "mixture_weights": {t: 1.0 / len(TUTOR_KEYS) for t in TUTOR_KEYS},
        "notes": (
            "BUILT mixture over the 14 per-tutor datasets; approvable only after "
            "every member dataset is human-approved. token_count method: whitespace. "
            "artifact_digest = sha256 over sorted 'tutor:member-digest' lines."
        ),
    }
    _write_manifest(DATASET_DIR / f"{SHARED_MIXTURE_NAME}.manifest.json", mixture)
    print(
        f"[mixture] {totals['examples']} examples across 14 tutors, "
        f"digest {mixture['artifact_digest'][:12]}…"
    )

    if any_findings:
        print(
            "REFUSING: one or more reports have findings; manifests record "
            "'findings' and this build must not be approved."
        )
        return 1
    print("All reports clean. Next: human review via scripts/review_queue.py.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
