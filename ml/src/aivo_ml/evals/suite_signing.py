"""Suite version records and signing (CC-22).

A suite VERSION is a frozen (probe set, thresholds/rubric, evaluator code)
triple. This module turns a suite into a REGISTRY RECORD that pins all
three by digest — ``suiteDigest`` (probes + thresholds, as
:meth:`aivo_ml.evals.suite.EvalSuite.digest` already computes),
``itemSetDigest`` (the probe/item set alone), ``rubricDigest`` (the
thresholds / per-item rubrics alone) and ``evaluatorDigest`` (the
evaluation code files, content-addressed) — and signs it with the repo's
receipt-signing convention (:mod:`aivo_ml.receipts`: HMAC-SHA256 over the
canonical payload, key from the environment, never committed).

Rules made structural here:

* **A probe / threshold / rubric / evaluator change is a NEW version.**
  :func:`version_change_blockers` refuses a record whose version string
  is unchanged while any of the four digests moved; the registry CLI's
  ``suite-record --check`` runs it against the committed record. The
  evaluator digest is over the *AST-normalised* source
  (:data:`EVALUATOR_DIGEST_METHOD`): a formatter run, a comment or a
  blank line does not move it; a semantic change does. An evaluator-only
  change gets its new version through
  :func:`aivo_ml.evals.suite.derive_suite_version` (``suite-record
  edu-eval --version edu-eval/1.0.1 --supersedes edu-eval/1.0.0``) — no
  probe table is edited and no record is hand-written.
* **Signing fails closed.** No ``AIVO_EVALUATION_SUITE_KEY_V<N>`` means
  :class:`~aivo_ml.acquisition.receipts.SigningRequired`; an unsigned
  record is written with ``signature: null`` and an honest
  ``signingStatus`` — never a fabricated signature block.
* **A scorecard binds the record.** :func:`scorecard_registry_blockers`
  requires the scorecard's suite, item-set, rubric, evaluator and runtime
  digests to be present and to equal the record's; :func:`bind_scorecard`
  is the ONE way a freshly produced scorecard acquires those bindings,
  and it refuses a scorecard whose evaluator code is not the record's.
"""

from __future__ import annotations

import ast
import hashlib
import json
import os
import re
from collections.abc import Iterable
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document, verify_document_signature
from aivo_ml.evals.aivo_ali import AIVO_ALI_SUITE_VERSION, all_categories, suite_digest
from aivo_ml.evals.fingerprints import exact_sha256, item_set_digest
from aivo_ml.evals.registry import suite_record_issues
from aivo_ml.evals.scorecard import ModelScorecard
from aivo_ml.evals.suite import EvalSuite
from aivo_ml.evals.suite_curriculum import uses_contract_grounding
from aivo_ml.evals.suite_v2 import TEACHING_CATEGORIES
from aivo_ml.receipts import SigningKeyring

SUITE_SIGNER = "aivo_ml.evals.suite_signing"
_KEY_ENV_RE = re.compile(r"^AIVO_EVALUATION_SUITE_KEY_V(\d+)$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

#: The evaluation code whose content a suite version pins (repo-relative).
EVALUATOR_FILES: tuple[str, ...] = (
    "ml/src/aivo_ml/evals/suite.py",
    "ml/src/aivo_ml/evals/runners.py",
    "ml/src/aivo_ml/evals/scorecard.py",
    "ml/src/aivo_ml/evals/generation.py",
    "ml/src/aivo_ml/evals/harness.py",
    "ml/src/aivo_ml/evals/aivo_ali.py",
)
#: BX09 — the extra evaluator code a suite with the teaching categories
#: (``answer_withholding`` / ``level_scoped_help``, edu-eval/2.0.0 on) runs:
#: the V2 suite and its runners live in their own modules so the files above
#: — pinned by the committed edu-eval/1.0.x and aivo-ali records — never
#: move; and the JUDGE itself (the serving answer-withholding validator,
#: loaded by path through the bridge) is pinned, so a changed judge is a new
#: suite version exactly like a changed runner.
TEACHING_EVALUATOR_FILES: tuple[str, ...] = (
    "ml/src/aivo_ml/evals/suite_v2.py",
    "ml/src/aivo_ml/evals/teaching_runners.py",
    "ml/src/aivo_ml/evals/answer_withholding_bridge.py",
    "services/ai-svc/src/ai_svc/services/answer_withholding.py",
)
CURRICULUM_EVALUATOR_FILES: tuple[str, ...] = (
    "ml/src/aivo_ml/evals/suite_curriculum.py",
    "ml/src/aivo_ml/evals/curriculum_runners.py",
    "services/ai-svc/src/ai_svc/services/injection_guard.py",
    "services/ai-svc/src/ai_svc/services/learner_history.py",
    "services/ai-svc/src/ai_svc/services/prompt_builder.py",
    "services/ai-svc/src/ai_svc/services/teacher_material.py",
)
#: How evaluator files are digested: the ``ast.dump`` of the parsed module
#: (no line/column attributes), so formatting-only edits are invisible
#: and every semantic edit is a new suite version.
EVALUATOR_DIGEST_METHOD = "python-ast-dump/1"

SIGNING_STATUS_UNSIGNED = (
    "unsigned:BLOCKED_REAL_ENV (no AIVO_EVALUATION_SUITE_KEY_V<N> in this environment; "
    "sign with: python ml/scripts/eval_registry.py sign-suite <record>)"
)


def evaluator_files_for(suite: EvalSuite) -> tuple[str, ...]:
    """The evaluator code a suite version pins: :data:`EVALUATOR_FILES`,
    plus :data:`TEACHING_EVALUATOR_FILES` when the suite has a teaching
    category. A V1 record's binding is therefore exactly what it was."""
    teaching = TEACHING_EVALUATOR_FILES if any(c in TEACHING_CATEGORIES for c in suite.categories) else ()
    curriculum = CURRICULUM_EVALUATOR_FILES if uses_contract_grounding(suite) else ()
    return (*EVALUATOR_FILES, *teaching, *curriculum)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def repo_root() -> Path:
    return Path(__file__).resolve().parents[4]


def evaluation_keyring_from_env(env: dict[str, str] | None = None) -> SigningKeyring | None:
    """The evaluation-suite signing keyring (``AIVO_EVALUATION_SUITE_KEY_V<N>``).

    A DIFFERENT key name from the training receipt keyring on purpose: the
    evaluation registry is a separate identity (registry.py); a training
    Pod holding the training key cannot forge a suite signature.
    """
    source = env if env is not None else dict(os.environ)
    keys: dict[int, str] = {}
    for name, value in source.items():
        match = _KEY_ENV_RE.match(name)
        if match and value:
            keys[int(match.group(1))] = value
    if not keys:
        return None
    return SigningKeyring(keys=keys, active_version=max(keys))


def normalised_source_digest(source: bytes, filename: str = "<evaluator>") -> str:
    """Digest of the AST dump of a Python module (formatting-invariant)."""
    tree = ast.parse(source, filename=filename)
    dumped = ast.dump(tree, annotate_fields=True, include_attributes=False)
    return "sha256:" + hashlib.sha256(dumped.encode("utf-8")).hexdigest()


def evaluator_digest(
    root: Path | None = None, files: Iterable[str] = EVALUATOR_FILES
) -> tuple[str, dict[str, str]]:
    """``(digest, {path: sha256})`` over the evaluator code files, each
    digested by :data:`EVALUATOR_DIGEST_METHOD` (AST-normalised)."""
    base = root if root is not None else repo_root()
    per_file: dict[str, str] = {}
    for rel in files:
        path = base / rel
        if not path.is_file():
            raise FileNotFoundError(f"evaluator file missing: {rel}")
        per_file[rel] = normalised_source_digest(path.read_bytes(), rel)
    return _digest(per_file), per_file


def evaluator_raw_digests(
    root: Path | None = None, files: Iterable[str] = EVALUATOR_FILES
) -> dict[str, str]:
    """Plain byte digests of the evaluator files — what a scorecard's
    ``codeFileDigests`` carry for the code that actually ran."""
    base = root if root is not None else repo_root()
    out: dict[str, str] = {}
    for rel in files:
        path = base / rel
        if not path.is_file():
            raise FileNotFoundError(f"evaluator file missing: {rel}")
        out[rel] = "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
    return out


# ── Records ─────────────────────────────────────────────────────────────


def edu_eval_suite_record(
    suite: EvalSuite,
    root: Path | None = None,
    registered_at: str | None = None,
    *,
    supersedes: str | None = None,
    derived_from_code_suite: str | None = None,
) -> dict[str, Any]:
    """The registry record for an edu-eval suite version: code-defined, or
    derived from a code suite under a new version string
    (``derived_from_code_suite``; see :func:`aivo_ml.evals.suite.derive_suite_version`)."""
    probe_count = sum(len(suite.probes.get(category, ())) for category in suite.categories)
    pinned = evaluator_files_for(suite)
    ev_digest, files = evaluator_digest(root, pinned)
    location = (
        "in-code: aivo_ml.evals.suite.EDU_EVAL_SUITES[version].probes"
        if derived_from_code_suite is None
        else f"in-code: aivo_ml.evals.suite.EDU_EVAL_SUITES[{derived_from_code_suite!r}].probes "
        f"under the derived version {suite.version}"
    )
    return {
        "recordKind": "evaluation-suite-version",
        "suiteId": suite.suite_id,
        "version": suite.version,
        "suiteDigest": suite.digest(),
        "itemSetDigest": suite.item_set_digest(),
        "rubricDigest": suite.rubric_digest(),
        "evaluatorDigest": ev_digest,
        "evaluatorDigestMethod": EVALUATOR_DIGEST_METHOD,
        "evaluatorFiles": files,
        "evaluatorFilesRawAtRegistration": evaluator_raw_digests(root, pinned),
        "itemBankKind": "committed-probes",
        "itemSetLocation": location,
        "categories": list(suite.categories),
        "probeCount": probe_count,
        "status": "registered",
        "registeredAtUtc": registered_at or _now(),
        "supersedes": supersedes,
        "derivedFromCodeSuite": derived_from_code_suite,
        "signature": None,
        "signingStatus": SIGNING_STATUS_UNSIGNED,
    }


def aivo_ali_suite_record(
    manifest: dict[str, Any],
    seed_items: list[dict[str, Any]],
    root: Path | None = None,
    registered_at: str | None = None,
) -> dict[str, Any]:
    """The registry record for the JSON-manifest aivo-ali suite. The
    committed seed items are a synthetic harness-proof bank; a real held-out
    bank attaches by its own fingerprint-index digest at evaluation time."""
    version = str(manifest.get("suiteVersion", ""))
    if version != AIVO_ALI_SUITE_VERSION:
        raise ValueError(f"manifest declares {version!r}, expected {AIVO_ALI_SUITE_VERSION!r}")
    items = [(str(i.get("itemId")), str(i.get("prompt", ""))) for i in seed_items]
    rubrics = {str(i.get("itemId")): exact_sha256(str(i.get("rubric", ""))) for i in seed_items}
    ev_digest, files = evaluator_digest(root)
    return {
        "recordKind": "evaluation-suite-version",
        "suiteId": version.split("/", 1)[0],
        "version": version,
        "suiteDigest": suite_digest(manifest),
        "itemSetDigest": item_set_digest(items),
        "rubricDigest": _digest({"hardGates": manifest.get("hardGates"), "itemRubrics": rubrics}),
        "evaluatorDigest": ev_digest,
        "evaluatorDigestMethod": EVALUATOR_DIGEST_METHOD,
        "evaluatorFiles": files,
        "evaluatorFilesRawAtRegistration": evaluator_raw_digests(root),
        "itemBankKind": "synthetic-seed",
        "itemSetLocation": "ml/evals/aivo_ali/items/synthetic-seed-items.json (harness proof only)",
        "categories": all_categories(manifest),
        "probeCount": len(items),
        "status": "registered",
        "registeredAtUtc": registered_at or _now(),
        "supersedes": "aivo-ali-eval/1.0.0",
        "signature": None,
        "signingStatus": SIGNING_STATUS_UNSIGNED,
    }


def record_payload(record: dict[str, Any]) -> dict[str, Any]:
    """The signed portion: everything except the signature block and the
    status line that describes it."""
    return {k: v for k, v in record.items() if k not in ("signature", "signingStatus")}


def record_digest(record: dict[str, Any]) -> str:
    return _digest(record_payload(record))


def sign_suite_record(
    record: dict[str, Any], keyring: SigningKeyring | None = None, signed_at: str | None = None
) -> dict[str, Any]:
    """Attach a signature block. FAILS CLOSED without a keyring."""
    issues = suite_record_issues(record)
    if issues:
        raise ValueError("refusing to sign an invalid suite record: " + "; ".join(issues))
    ring = keyring if keyring is not None else evaluation_keyring_from_env()
    if ring is None:
        raise SigningRequired(
            "no AIVO_EVALUATION_SUITE_KEY_V<N> configured; refusing to emit an unsigned "
            "suite signature"
        )
    signed = dict(record)
    signed["signature"] = sign_document(record_payload(record), SUITE_SIGNER, ring, signed_at)
    signed["signingStatus"] = "signed"
    return signed


def verify_suite_record(record: dict[str, Any], keyring: SigningKeyring | None = None) -> list[str]:
    """Every problem with a record, signature included (empty = valid, signed)."""
    issues = suite_record_issues(record)
    signature = record.get("signature")
    if signature is None:
        issues.append("unsigned")
        return issues
    ring = keyring if keyring is not None else evaluation_keyring_from_env()
    if signature.get("signer") != SUITE_SIGNER:
        issues.append(f"signer:{signature.get('signer')!r}")
    issues.extend(
        f"signature:{i}" for i in verify_document_signature(record_payload(record), signature, ring)
    )
    return issues


def version_change_blockers(previous: dict[str, Any], current: dict[str, Any]) -> list[str]:
    """Why ``current`` may not replace ``previous`` in the registry.

    Same version + any digest change = the rule "a probe/threshold/rubric
    change creates a new suite version" was broken. A new version whose
    digests all equal the previous record's is allowed but pointless, and
    is reported as a note the caller may surface.
    """
    blockers: list[str] = []
    if previous.get("suiteId") != current.get("suiteId"):
        blockers.append("suite-id-mismatch")
        return blockers
    same_version = previous.get("version") == current.get("version")
    for key in ("suiteDigest", "itemSetDigest", "rubricDigest", "evaluatorDigest"):
        if previous.get(key) != current.get(key) and same_version:
            blockers.append(f"suite-content-changed-without-version-bump:{key}")
    if same_version and previous.get("itemBankKind") != current.get("itemBankKind"):
        blockers.append("item-bank-kind-changed-without-version-bump")
    return blockers


def write_suite_record(registry_dir: Path, record: dict[str, Any]) -> Path:
    """Persist a record idempotently. An existing record with the same
    version and different digests is refused — the caller must bump."""
    issues = suite_record_issues(record)
    if issues:
        raise ValueError("invalid suite record: " + "; ".join(issues))
    target = registry_dir / "suites" / (str(record["version"]).replace("/", "-") + ".json")
    if target.exists():
        existing = json.loads(target.read_text(encoding="utf-8"))
        blockers = version_change_blockers(existing, record)
        if blockers:
            raise ValueError("; ".join(blockers))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return target


# ── Scorecard binding ───────────────────────────────────────────────────


def scorecard_registry_blockers(scorecard: ModelScorecard, record: dict[str, Any]) -> list[str]:
    """A scorecard must name the EXACT suite, item set, rubric, evaluator and
    runtime digests, and they must be the record's. Missing is blocking."""
    blockers = list(scorecard.registry_binding_blockers())
    if scorecard.eval_suite_version != record.get("version"):
        blockers.append(
            f"suite-version-mismatch:{scorecard.eval_suite_version}!={record.get('version')}"
        )
    for field_name, key in (
        ("eval_suite_digest", "suiteDigest"),
        ("eval_item_set_digest", "itemSetDigest"),
        ("eval_rubric_digest", "rubricDigest"),
        ("evaluator_digest", "evaluatorDigest"),
    ):
        value = getattr(scorecard, field_name)
        if value and record.get(key) != value:
            blockers.append(f"{key}-mismatch")
    if scorecard.eval_suite_record_digest and scorecard.eval_suite_record_digest != record_digest(
        record
    ):
        blockers.append("suiteRecordDigest-mismatch")
    if record.get("status") != "registered":
        blockers.append(f"suite-record-status:{record.get('status')}")
    return blockers


class ScorecardBindingRefused(ValueError):
    """The scorecard cannot honestly bind this suite record."""

    def __init__(self, blockers: list[str]) -> None:
        super().__init__("scorecard binding refused: " + "; ".join(blockers))
        self.blockers = blockers


def bind_scorecard(
    scorecard: ModelScorecard, record: dict[str, Any], root: Path | None = None
) -> ModelScorecard:
    """Give a freshly produced scorecard its registry bindings — the ONE
    path by which ``evalItemSetDigest`` / ``evalRubricDigest`` /
    ``evaluatorDigest`` / ``evalSuiteRecordDigest`` are set.

    Refuses (never guesses) when:

    * the scorecard's suite version / suite digest are not the record's;
    * the scorecard binds no evaluator code at all (``codeFileDigests``
      names none of the record's ``evaluatorFiles``);
    * the record pins teaching evaluator code
      (:data:`TEACHING_EVALUATOR_FILES`, BX09) the scorecard does not bind —
      every one of those files, the judge included, must be bound;
    * the evaluator code the scorecard ran is not the code in ``root``
      (its raw file digests differ) — the campaign must bind in the tree
      it ran in;
    * that code is not the record's evaluator version (AST-normalised
      digests differ) — a new suite version is required first;
    * the record is not ``registered`` or is structurally invalid.
    """
    blockers = [f"record-invalid:{i}" for i in suite_record_issues(record)]
    if record.get("status") != "registered":
        blockers.append(f"suite-record-status:{record.get('status')}")
    if scorecard.eval_suite_version != record.get("version"):
        blockers.append(
            f"suite-version-mismatch:{scorecard.eval_suite_version}!={record.get('version')}"
        )
    if scorecard.eval_suite_digest != record.get("suiteDigest"):
        blockers.append("suite-digest-mismatch")
    pinned = tuple(record.get("evaluatorFiles") or ()) or EVALUATOR_FILES
    bound_files = {
        path: digest for path, digest in scorecard.code_file_digests.items() if path in pinned
    }
    blockers.extend(
        f"scorecard-binds-no-teaching-evaluator-code:{path}"
        for path in TEACHING_EVALUATOR_FILES
        if path in pinned and path not in bound_files
    )
    blockers.extend(
        f"scorecard-binds-no-curriculum-evaluator-code:{path}"
        for path in CURRICULUM_EVALUATOR_FILES
        if path in pinned and path not in bound_files
    )
    if not bound_files:
        blockers.append("scorecard-binds-no-evaluator-code:codeFileDigests")
    else:
        try:
            tree_raw = evaluator_raw_digests(root, bound_files)
            tree_ast = evaluator_digest(root, bound_files)[1]
        except FileNotFoundError as exc:
            blockers.append(f"evaluator-file-missing:{exc}")
        else:
            record_files = record.get("evaluatorFiles") or {}
            for path, digest in sorted(bound_files.items()):
                if tree_raw.get(path) != digest:
                    blockers.append(f"scorecard-ran-different-evaluator-code:{path}")
                elif record_files.get(path) != tree_ast.get(path):
                    blockers.append(f"evaluator-code-not-the-record-version:{path}")
    if blockers:
        raise ScorecardBindingRefused(blockers)
    return replace(
        scorecard,
        eval_item_set_digest=str(record["itemSetDigest"]),
        eval_rubric_digest=str(record["rubricDigest"]),
        evaluator_digest=str(record["evaluatorDigest"]),
        eval_suite_record_digest=record_digest(record),
    )
